var TIGU_SEARCH_URL = "https://tigu.kanal2.ee/duoplay/ee/et/telecasts/search";
var TIGU_LATEST_URL = "https://tigu.kanal2.ee/duoplay/ee/et/telecasts/latest";


// --- AVALEHT (KOOS LEHEKÜLGEDE KERIMISEGA) ---
source.getHome = function () {
  return createTiguPager("", 1);
};

// --- OTSING (KOOS LEHEKÜLGEDE KERIMISEGA) ---
source.search = function (query, type, order, filters) {
  return createTiguPager(query, 1);
};

function createTiguPager(query, page) {
  var data = fetchTiguPage(query, page);
  var hasMore = data.currentPage < data.lastPage;

  return new VideoPager(
    data.results,
    hasMore,
    { query: query, page: page + 1 },
    function (ctx) {
      var nextQuery = (ctx && ctx.query !== undefined) ? ctx.query : query;
      var nextPage = (ctx && ctx.page) ? ctx.page : (page + 1);
      return createTiguPager(nextQuery, nextPage);
    }
  );
}

function fetchTiguPage(query, page) {
  var empty = { results: [], currentPage: page, lastPage: page };
  try {
    var q = query ? encodeURIComponent(query.trim()) : "";
    var url = q
      ? TIGU_SEARCH_URL + "?q=" + q + "&page=" + (page || 1)
      : TIGU_LATEST_URL + "?limit=24&page=" + (page || 1);

    var resp = http.GET(url, API_HEADERS, false);
    if (!resp.isOk) return empty;

    var json = JSON.parse(resp.body);
    var items = json.data || [];
    var shows = [];

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (!item || !item.title || !item.id || !item.slug) continue;
      shows.push(item);
    }

    // Otsingus (kuni 5 saadet lehel) tagasta kohe episoodid, muidu
    // vajutamine mängiks saate lehe vaikosa ilma osade valikuta. Rohkemate
    // saatete korral ja avalehel jäävad tulemusteks saated (kanali vaatest
    // saab samad episoodid).
    var expandToEpisodes = !!q && shows.length > 0 && shows.length <= 5;
    var results = [];

    for (var j = 0; j < shows.length; j++) {
      var show = shows[j];
      var showUrl = BASE_URL + "/" + show.id + "/" + show.slug;
      var thumbUrl = "";
      if (show.images) {
        thumbUrl = show.images["400x225"] || show.images["270x180"] || "";
      }
      if (!thumbUrl && show.image) {
        thumbUrl = show.image;
      }
      if (thumbUrl.indexOf("//") === 0) {
        thumbUrl = "https:" + thumbUrl;
      }

      if (expandToEpisodes) {
        var epVideos = fetchCatchupEpisodeVideos(String(show.id), show.title, showUrl);
        if (epVideos.length > 0) {
          results = results.concat(epVideos);
          continue;
        }
      }

      results.push(new PlatformVideo({
        id: new PlatformID("Duoplay", String(show.id), PLUGIN_ID),
        name: show.title,
        thumbnails: new Thumbnails(thumbUrl ? [new Thumbnail(thumbUrl, 225)] : []),
        author: new PlatformAuthorLink(
          new PlatformID("Duoplay", String(show.id), PLUGIN_ID),
          show.title,
          showUrl,
          show.channel_logo || thumbUrl || "https://duoplay.ee"
        ),
        uploadDate: Math.floor(Date.now() / 1000),
        duration: 0,
        viewCount: 0,
        url: showUrl,
        isLive: false
      }));
    }

    return {
      results: results,
      currentPage: json.current_page || page,
      lastPage: json.last_page || page
    };
  } catch (e) {
    return empty;
  }
}

// --- EPISOODIDE ABIFUNKTSIOONID (API: catchup) ---
function duoplayEpisodeTitle(showTitle, seasonNumber, seasonCount, ep) {
  var title = showTitle;
  var parts = [];
  if (seasonCount > 1 && seasonNumber) parts.push(seasonNumber + ". hooaeg");
  if (ep && ep.episode_nr) parts.push(ep.episode_nr + ". osa");
  if (parts.length > 0) title += " – " + parts.join(", ");
  var displayTitle = ep && ep.display_title ? String(ep.display_title).trim() : "";
  if (displayTitle && displayTitle !== String(ep.episode_nr)) {
    title += " (" + displayTitle + ")";
  } else if (ep && ep.subtitle) {
    title += " – " + String(ep.subtitle).trim();
  }
  return title;
}

function buildApiEpisodeVideo(showId, showTitle, cleanShowUrl, ep, seasonNumber, seasonCount) {
  var epTitle = duoplayEpisodeTitle(showTitle, seasonNumber, seasonCount, ep);
  var epThumb = "";
  if (ep.image && typeof ep.image === "object") epThumb = ep.image["214x120"] || ep.image["original"] || "";
  else if (typeof ep.image === "string") epThumb = ep.image;
  if (epThumb && epThumb.indexOf("//") === 0) epThumb = "https:" + epThumb;
  var ad = String(ep.airdate || "");
  var epDate = ad.length === 8 ? Math.floor(Date.UTC(parseInt(ad.slice(0, 4), 10), parseInt(ad.slice(4, 6), 10) - 1, parseInt(ad.slice(6, 8), 10)) / 1000) : 0;
  return new PlatformVideo({
    id: new PlatformID("Duoplay", showId + "_ep_" + ep.episode_id, PLUGIN_ID),
    name: epTitle,
    thumbnails: new Thumbnails(epThumb ? [new Thumbnail(epThumb, 225)] : []),
    author: new PlatformAuthorLink(new PlatformID("Duoplay", showId, PLUGIN_ID), showTitle || "Duoplay saade", cleanShowUrl, epThumb || "https://duoplay.ee"),
    uploadDate: epDate || Math.floor(Date.now() / 1000),
    duration: 0,
    viewCount: 0,
    url: cleanShowUrl + "?ep=" + ep.episode_id,
    isLive: false
  });
}

// Määrab iga episoodi hooaja sildi. API annab mõne saate puhul päris
// hooajanumbri (nt "5"), paljudel aga 0 ja kõik episoodid ühes plokis, kus
// episode_nr hakkab uue hooaja alguses uuesti 1-st peale (nt Monk: kaks eri
// "1. osa"). Sellisel juhul grupeerime episoodid osa-numbri lähtestamise
// järgi ja nummerdame plokid järjest (1., 2., 3. ...).
function seasonLabelsForEpisodes(seasonObj) {
  var out = { labels: {}, count: 1 };
  if (!seasonObj) return out;
  var eps = seasonObj.episodes || [];
  var apiNumber = parseInt(seasonObj.number, 10);
  if (apiNumber > 0) {
    for (var i = 0; i < eps.length; i++) {
      if (eps[i] && eps[i].episode_id) out.labels[eps[i].episode_id] = apiNumber;
    }
    return out;
  }
  if (eps.length < 2) return out;

  function assign(reverse) {
    var labels = {};
    var group = 1;
    var prevNr = null;
    var groups = 1;
    for (var k = 0; k < eps.length; k++) {
      var ep = eps[reverse ? eps.length - 1 - k : k];
      var nr = ep && ep.episode_nr ? parseInt(ep.episode_nr, 10) : null;
      if (nr !== null && nr > 0 && prevNr !== null && nr <= prevNr) {
        group++;
        groups = group;
      }
      if (nr !== null && nr > 0) prevNr = nr;
      if (ep && ep.episode_id) labels[ep.episode_id] = group;
    }
    return { labels: labels, count: groups };
  }

  var rev = assign(true);
  var fwd = assign(false);
  var chosen = rev.count <= fwd.count ? rev : fwd;
  if (chosen.count > 1) out = chosen;
  return out;
}

// Järjestus: uusim hooaeg kõige ees, iga hooaja sees osad kasvavalt (1..n).
function sortDuoplayEpisodeEntries(entries) {
  entries.sort(function (a, b) {
    if (a.seasonNumber !== b.seasonNumber) return b.seasonNumber - a.seasonNumber;
    if (a.epNr !== b.epNr) return a.epNr - b.epNr;
    return (a.ep.episode_id || 0) - (b.ep.episode_id || 0);
  });
  return entries;
}

function fetchCatchupEpisodeVideos(showId, showTitle, cleanShowUrl) {
  var videos = [];
  try {
    var resp = http.GET(API_URL + "/catchup/" + showId, API_HEADERS, false);
    if (!resp || !resp.isOk) return videos;
    var cj = JSON.parse(resp.body);
    var title = showTitle || (cj && cj.title ? String(cj.title).trim() : "Duoplay saade");
    var seasons = (cj && cj.seasons) || [];
    var seen = {};
    var entries = [];
    for (var si = 0; si < seasons.length; si++) {
      var eps = seasons[si].episodes || [];
      var seasonInfo = seasonLabelsForEpisodes(seasons[si]);
      for (var ei = 0; ei < eps.length; ei++) {
        var ep = eps[ei];
        if (!ep || !ep.episode_id || seen[ep.episode_id]) continue;
        seen[ep.episode_id] = true;
        entries.push({
          ep: ep,
          seasonNumber: parseInt(seasonInfo.labels[ep.episode_id] || seasons[si].number, 10) || 0,
          seasonCount: seasonInfo.count > 1 ? seasonInfo.count : seasons.length,
          epNr: parseInt(ep.episode_nr, 10) || 0
        });
      }
    }
    var sorted = sortDuoplayEpisodeEntries(entries);
    for (var k = 0; k < sorted.length; k++) {
      videos.push(buildApiEpisodeVideo(showId, title, cleanShowUrl, sorted[k].ep, sorted[k].seasonNumber, sorted[k].seasonCount));
    }
  } catch (e) {}
  return videos;
}


