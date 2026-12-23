var BASE_URL = "https://duoplay.ee";
var API_URL = "https://tigu.kanal2.ee/duoplay/ee/et";
var PLUGIN_ID = "2c8b9e1a-4f3d-4a2b-9c1e-8d7f6a5b4c3d";

var HTML_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Referer": "https://duoplay.ee",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
};

var API_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Referer": "https://duoplay.ee",
  "Origin": "https://duoplay.ee",
  "Accept": "application/json, text/plain, */*"
};

var SHOW_URL_REGEX = /^https?:\/\/(www\.)?duoplay\.ee\/(\d+)\/([^/?#]+)(\?ep=(\d+))?/i;

source.enable = function (conf, settings, savedState) {};

// --- AVALEHT ---
source.getHome = function () {
  var apiShows = fetchAllFromApi("");
  if (apiShows.length > 0) {
    return new VideoPager(apiShows, false, {}, function () {
      return new VideoPager([], false, {});
    });
  }
  return scrapeShowsFromHtml(BASE_URL, "");
};

// --- TÄIELIK OTSING ÜLE KOGU ARHIIVI ---
source.search = function (query, type, order, filters) {
  var apiShows = fetchAllFromApi(query);
  if (apiShows.length > 0) {
    return new VideoPager(apiShows, false, {}, function () {
      return new VideoPager([], false, {});
    });
  }
  return scrapeShowsFromHtml(BASE_URL, query);
};

source.searchSuggestions = function (query) {
  return [];
};

source.getSearchCapabilities = function () {
  return {
    types: [Type.Feed.Mixed],
    sorts: [Type.Order.Chronological],
    filters: []
  };
};

// --- KANAL (SAATE LEHT KOOS KÕIGI OSADEGA) ---
source.isChannelUrl = function (url) {
  return SHOW_URL_REGEX.test(url);
};

source.getChannel = function (url) {
  var cleanUrl = url.split("?")[0];
  var match = cleanUrl.match(SHOW_URL_REGEX);
  if (!match) {
    throw new ScriptException("Vigane saate URL");
  }

  var showId = String(match[2]);
  var resp = http.GET(cleanUrl, HTML_HEADERS, false);
  if (!resp.isOk) {
    throw new ScriptException("Saate lehe laadimine ebaõnnestus: " + resp.code);
  }

  var doc = domParser.parseFromString(resp.body, "text/html");
  var ogTitle = doc.querySelector('meta[property="og:title"]');
  var showTitle = ogTitle ? ogTitle.getAttribute("content").replace(/\s*-\s*Duoplay$/i, "").trim() : "Duoplay saade";

  var ogDesc = doc.querySelector('meta[property="og:description"]');
  var description = ogDesc ? ogDesc.getAttribute("content") : "";

  var player = doc.querySelector("video-player");
  var posterUrl = player ? (player.getAttribute("poster-url") || "https://duoplay.ee") : "https://duoplay.ee";

  return new PlatformChannel({
    id: new PlatformID("Duoplay", showId, PLUGIN_ID),
    name: showTitle,
    thumbnail: posterUrl,
    banner: posterUrl,
    subscribers: 0,
    description: description,
    url: cleanUrl,
    links: {}
  });
};

source.getChannelContents = function (url, type, order, filters) {
  var cleanUrl = url.split("?")[0];
  var match = cleanUrl.match(SHOW_URL_REGEX);
  if (!match) {
    throw new ScriptException("Vigane saate URL");
  }

  var showId = String(match[2]);

  // API tee: catchup hooajad/episoodid
  try {
    var apiResp = http.GET(API_URL + "/catchup/" + showId, API_HEADERS, false);
    if (apiResp && apiResp.isOk) {
      var cj = JSON.parse(apiResp.body);
      var apiTitle = cj && cj.title ? String(cj.title).trim() : "";
      var apiVideos = [];
      var seenApiEps = {};
      var seasons = (cj && cj.seasons) || [];
      var apiEntries = [];
      for (var si = 0; si < seasons.length; si++) {
        var eps = seasons[si].episodes || [];
        var seasonInfo = seasonLabelsForEpisodes(seasons[si]);
        for (var ei = 0; ei < eps.length; ei++) {
          var ep = eps[ei];
          if (!ep || !ep.episode_id || seenApiEps[ep.episode_id]) continue;
          seenApiEps[ep.episode_id] = true;
          apiEntries.push({
            ep: ep,
            seasonNumber: parseInt(seasonInfo.labels[ep.episode_id] || seasons[si].number, 10) || 0,
            seasonCount: seasonInfo.count > 1 ? seasonInfo.count : seasons.length,
            epNr: parseInt(ep.episode_nr, 10) || 0
          });
        }
      }
      var sortedApiEntries = sortDuoplayEpisodeEntries(apiEntries);
      for (var k = 0; k < sortedApiEntries.length; k++) {
        apiVideos.push(buildApiEpisodeVideo(showId, apiTitle || "Duoplay saade", cleanUrl, sortedApiEntries[k].ep, sortedApiEntries[k].seasonNumber, sortedApiEntries[k].seasonCount));
      }
      if (apiVideos.length > 0) {
        return new VideoPager(apiVideos, false, {}, function () { return new VideoPager([], false, {}); });
      }
    }
  } catch (e) {}

  var resp = http.GET(cleanUrl, HTML_HEADERS, false);
  if (!resp.isOk) {
    throw new ScriptException("Episoodide laadimine ebaõnnestus: " + resp.code);
  }

  var html = resp.body;
  var doc = domParser.parseFromString(html, "text/html");
  var ogTitle = doc.querySelector('meta[property="og:title"]');
  var showTitle = ogTitle ? ogTitle.getAttribute("content").replace(/\s*-\s*Duoplay$/i, "").trim() : "Duoplay saade";

  var player = doc.querySelector("video-player");
  var defaultPoster = player ? (player.getAttribute("poster-url") || "") : "";

  var videos = [];
  var seenEps = {};

  // 1. Proovi lugeda HTML-ist kõik ?ep= viited ja pealkirjad
  var episodeEls = doc.querySelectorAll("a.show-seasons__episode");
  for (var i = 0; i < episodeEls.length; i++) {
    var el = episodeEls[i];
    var href = el.getAttribute("href") || "";
    var epMatch = href.match(/ep=(\d+)/i);
    if (!epMatch) continue;

    var epNum = parseInt(epMatch[1], 10);
    if (seenEps[epNum]) continue;
    seenEps[epNum] = true;

    var seasonEl = el.querySelector(".show-seasons__headline-season");
    var seasonText = seasonEl ? seasonEl.textContent.replace(/\s+/g, " ").trim() : "";

    var descEl = el.querySelector(".show-seasons__description");
    var epName = descEl ? descEl.textContent.replace(/\s+/g, " ").trim() : "";

    var fullEpTitle = showTitle + " – Osa " + epNum;
    if (seasonText && epName) {
      fullEpTitle = seasonText + " – " + epName;
    } else if (seasonText) {
      fullEpTitle = showTitle + " (" + seasonText + ")";
    }

    var imgEl = el.querySelector("img");
    var thumbUrl = imgEl ? (imgEl.getAttribute("data-src") || imgEl.getAttribute("src") || defaultPoster) : defaultPoster;
    if (thumbUrl.indexOf("//") === 0) thumbUrl = "https:" + thumbUrl;

    videos.push(buildEpisodeVideo(showId, showTitle, cleanUrl, epNum, fullEpTitle, thumbUrl, i));
  }

  // 2. Kui Vue hoiab episoode dünaamiliselt, leia suurim osa number ja genereeri nimekiri
  if (videos.length === 0) {
    var epRegex = /\?ep=(\d+)/g;
    var m;
    var maxEp = 0;
    while ((m = epRegex.exec(html)) !== null) {
      var num = parseInt(m[1], 10);
      if (num > maxEp && num < 5000) maxEp = num;
    }

    if (maxEp > 0) {
      for (var ep = maxEp; ep >= 1; ep--) {
        videos.push(buildEpisodeVideo(
          showId,
          showTitle,
          cleanUrl,
          ep,
          showTitle + " – Osa " + ep,
          defaultPoster,
          maxEp - ep
        ));
      }
    } else {
      videos.push(buildEpisodeVideo(showId, showTitle, cleanUrl, 1, showTitle + " (Viimane osa)", defaultPoster, 0));
    }
  }

  return new VideoPager(videos, false, {}, function () {
    return new VideoPager([], false, {});
  });
};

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

function buildEpisodeVideo(showId, showTitle, cleanUrl, epNum, title, thumbUrl, indexOffset) {
  return new PlatformVideo({
    id: new PlatformID("Duoplay", showId + "_ep_" + epNum, PLUGIN_ID),
    name: title,
    thumbnails: new Thumbnails(thumbUrl ? [new Thumbnail(thumbUrl, 225)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Duoplay", showId, PLUGIN_ID),
      showTitle,
      cleanUrl,
      thumbUrl || "https://duoplay.ee"
    ),
    uploadDate: Math.floor(Date.now() / 1000) - indexOffset * 60,
    duration: 0,
    viewCount: 0,
    url: cleanUrl + "?ep=" + epNum,
    isLive: false
  });
}

// --- ÜKSIK VIDEO / EPISOOD ---
source.isContentDetailsUrl = function (url) {
  return SHOW_URL_REGEX.test(url);
};

source.getContentDetails = function (url) {
  var resp = http.GET(url, HTML_HEADERS, false);
  if (!resp.isOk) {
    throw new ScriptException("Lehe laadimine ebaõnnestus: " + resp.code);
  }

  var doc = domParser.parseFromString(resp.body, "text/html");
  var ogTitle = doc.querySelector('meta[property="og:title"]');
  var showTitle = ogTitle ? ogTitle.getAttribute("content").replace(/\s*-\s*Duoplay$/i, "").trim() : "Duoplay video";

  var ogDesc = doc.querySelector('meta[property="og:description"]');
  var description = ogDesc ? ogDesc.getAttribute("content") : "";

  var player = doc.querySelector("video-player");
  if (!player) {
    throw new ScriptException("Seda osa ei leitud või pole see enam järelvaadatav.");
  }

  // Pealkiri video-playeri :episode JSON-ist (subtitle / episode_nr).
  // Üldist h1/h2 skannimist EI tohi kasutada: lehe ainus h2 on soovitusploki
  // pealkiri "Mida veel põnevat vaadata?", mis sattus varem osa pealkirjaks.
  var fullTitle = showTitle;
  var epInfo = null;
  try {
    var epAttr = player.getAttribute(":episode");
    if (epAttr) epInfo = JSON.parse(epAttr);
  } catch (e) {}
  if (epInfo) {
    if (epInfo.title && String(epInfo.title).trim()) fullTitle = String(epInfo.title).trim();
    if (epInfo.subtitle && String(epInfo.subtitle).trim()) {
      fullTitle += " – " + String(epInfo.subtitle).trim();
    } else if (epInfo.episode_nr) {
      fullTitle += " – " + epInfo.episode_nr + ". osa";
    }
    if (epInfo.synopsis && String(epInfo.synopsis).trim()) {
      description = String(epInfo.synopsis).trim();
    }
  }
  if (fullTitle === showTitle) {
    var headlineEl = doc.querySelector(".view-show__headline");
    if (headlineEl) {
      var headlineText = headlineEl.textContent.replace(/\s+/g, " ").trim();
      if (headlineText && headlineText !== showTitle && headlineText.length > 2 && headlineText.length < 150) {
        fullTitle = showTitle + " – " + headlineText;
      }
    }
  }

  var manifestUrl = player.getAttribute("manifest-url");
  var posterUrl = player.getAttribute("poster-url") || "";

  if (!manifestUrl) {
    throw new ScriptException("Video voogu ei leitud.");
  }

  // Grayjay Chromecast HLS-proksy lahendab suhtelised playlisti-URL-id
  // algse URL-i vastu, kuid Duoplay manifest teeb 307 redirecti teisele
  // hostile (ode*.euddn.net). Lahenda redirect siin, et cast saaks lõpliku
  // playlisti URL-i.
  try {
    var manResp = http.GET(manifestUrl, HTML_HEADERS, false);
    if (manResp && manResp.isOk && manResp.url) {
      manifestUrl = manResp.url;
    }
  } catch (e) {}

  // Chromecast ei mängi Duoplay eraldi raw-AAC audiorada ilma saatja
  // hlsSegmentFormat=AAC päiseta (Grayjay ei saada seda). Kasuta
  // remux-proksyt, mis teeb video+audiradad üheks muxitud TS HLS-iks.
  var remuxSubtitles = [];
  try {
    var remuxBase = (typeof globalThis !== "undefined" && globalThis.__DRONE_SERVER_URL)
      ? String(globalThis.__DRONE_SERVER_URL).replace(/\/+$/, "")
      : "";
    if (remuxBase) {
      var remuxResp = http.GET(remuxBase + "/remux/duo/prepare?url=" + encodeURIComponent(manifestUrl), {}, false);
      if (remuxResp && remuxResp.isOk && remuxResp.body) {
        var remuxJson = JSON.parse(remuxResp.body);
        if (remuxJson && remuxJson.playlist) {
          manifestUrl = remuxBase + remuxJson.playlist;
        }
        if (remuxJson && remuxJson.subtitles && remuxJson.subtitles.length) {
          for (var rsi = 0; rsi < remuxJson.subtitles.length; rsi++) {
            var rsub = remuxJson.subtitles[rsi];
            if (!rsub || !rsub.path) continue;
            remuxSubtitles.push({
              name: rsub.name || "Subtiitrid",
              url: remuxBase + rsub.path,
              format: "text/vtt",
              language: rsub.language ? String(rsub.language).toLowerCase() : ""
            });
          }
        }
      }
    }
  } catch (e) {}

  var cleanUrl = url.split("?")[0];
  var match = url.match(SHOW_URL_REGEX);
  var showId = match ? String(match[2]) : String(cleanUrl);
  var epId = match && match[5] ? String(match[5]) : "latest";

  return new PlatformVideoDetails({
    id: new PlatformID("Duoplay", showId + "_" + epId, PLUGIN_ID),
    name: fullTitle,
    thumbnails: new Thumbnails(posterUrl ? [new Thumbnail(posterUrl, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Duoplay", showId, PLUGIN_ID),
      showTitle,
      cleanUrl,
      posterUrl || "https://duoplay.ee"
    ),
    uploadDate: Math.floor(Date.now() / 1000),
    duration: 0,
    viewCount: 0,
    url: url,
    isLive: false,
    description: description,
    subtitles: remuxSubtitles,
    video: new VideoSourceDescriptor([
      new HLSSource({
        name: "HLS Auto",
        url: manifestUrl,
        duration: 0
      })
    ])
  });
};

// --- ABIFUNKTSIOONID: API JA HTML OTSING ---
function fetchAllFromApi(query) {
  try {
    var apiUrl = query && query.trim()
      ? API_URL + "/telecasts/search?q=" + encodeURIComponent(query.trim()) + "&page=1"
      : API_URL + "/telecasts/latest?limit=100&page=1";
    var resp = http.GET(apiUrl, API_HEADERS, false);
    if (!resp.isOk) return [];

    var json = JSON.parse(resp.body);
    var items = json.data || [];
    var results = [];
    var q = query ? query.trim().toLowerCase() : "";

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (!item || !item.title || !item.id || !item.slug) continue;

      if (q && item.title.toLowerCase().indexOf(q) === -1) {
        continue;
      }

      var showUrl = BASE_URL + "/" + item.id + "/" + item.slug;
      var thumbUrl = (item.images && (item.images["400x225"] || item.images["270x180"])) || item.image || "";
      if (thumbUrl.indexOf("//") === 0) {
        thumbUrl = "https:" + thumbUrl;
      }

      results.push(new PlatformVideo({
        id: new PlatformID("Duoplay", String(item.id), PLUGIN_ID),

        name: item.title,
        thumbnails: new Thumbnails(thumbUrl ? [new Thumbnail(thumbUrl, 225)] : []),
        author: new PlatformAuthorLink(
          new PlatformID("Duoplay", String(item.id), PLUGIN_ID),
          item.title,
          showUrl,
          item.channel_logo || thumbUrl || "https://duoplay.ee"
        ),
        uploadDate: Math.floor(Date.now() / 1000),
        duration: 0,
        viewCount: 0,
        url: showUrl,
        isLive: false
      }));
    }

    return results;
  } catch (e) {
    return [];
  }
}

function scrapeShowsFromHtml(pageUrl, query) {
  var resp = http.GET(pageUrl, HTML_HEADERS, false);
  if (!resp.isOk) {
    throw new ScriptException("Duoplay lehe laadimine ebaõnnestus: " + resp.code);
  }

  var doc = domParser.parseFromString(resp.body, "text/html");
  var links = doc.querySelectorAll("a[href]");
  var results = [];
  var seenIds = {};
  var q = query ? query.trim().toLowerCase() : "";

  for (var i = 0; i < links.length; i++) {
    var a = links[i];
    var href = a.getAttribute("href");
    if (!href) continue;

    var fullUrl = href.indexOf("http") === 0 ? href.replace(/^http:\/\//i, "https://") : BASE_URL + (href.indexOf("/") === 0 ? href : "/" + href);
    var cleanUrl = fullUrl.split("?")[0];
    var match = cleanUrl.match(SHOW_URL_REGEX);
    if (!match) continue;

    var showId = String(match[2]);
    if (seenIds[showId]) continue;

    var img = a.querySelector("img");
    var title = "";
    if (img && img.getAttribute("alt")) {
      title = img.getAttribute("alt").trim();
    }
    if (!title) {
      title = a.textContent.replace(/\s+/g, " ").trim();
    }
    if (!title || title.length < 2) continue;

    if (q && title.toLowerCase().indexOf(q) === -1) {
      continue;
    }

    seenIds[showId] = true;

    var thumbUrl = a.getAttribute("data-lazy-src") || "";
    if (!thumbUrl && img) {
      thumbUrl = img.getAttribute("data-src") || img.getAttribute("src") || "";
    }
    if (thumbUrl.indexOf("//") === 0) {
      thumbUrl = "https:" + thumbUrl;
    } else if (thumbUrl.indexOf("/") === 0) {
      thumbUrl = BASE_URL + thumbUrl;
    }

    results.push(new PlatformVideo({
      id: new PlatformID("Duoplay", showId, PLUGIN_ID),
      name: title,
      thumbnails: new Thumbnails(thumbUrl ? [new Thumbnail(thumbUrl, 225)] : []),
      author: new PlatformAuthorLink(
        new PlatformID("Duoplay", showId, PLUGIN_ID),
        title,
        cleanUrl,
        thumbUrl || "https://duoplay.ee"
      ),
      uploadDate: Math.floor(Date.now() / 1000),
      duration: 0,
      viewCount: 0,
      url: cleanUrl,
      isLive: false
    }));
  }

  return new VideoPager(results, false, {}, function () {
    return new VideoPager([], false, {});
  });
}

// --- DuoplaySearch (sisse liidetud) ---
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

function alternateHyphenQuery(query) {
  if (!query) return null;
  var t = query.trim().replace(/\s+-\s+/g, "-").replace(/\s+/g, "-");
  return t !== query.trim() ? t : null;
}

function createTiguPager(query, page) {
  var data = fetchTiguPage(query, page);
  // Mõned saated on nimekirjas sidekriipsuga (nt "A-Rühm") — API ei leia
  // neid tühikuga ("a rühm") kirjutades. Tühja tulemuse korral proovi
  // ka sidekriipsuga varianti.
  if (page === 1 && query && data.results.length === 0) {
    var altQuery = alternateHyphenQuery(query);
    if (altQuery) {
      var altData = fetchTiguPage(altQuery, page);
      if (altData.results.length > 0) data = altData;
    }
  }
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

// Ühtse (ERR + Duoplay) allika liides: leheloendurite ühendamiseks
source._duoCreateTiguPager = createTiguPager;


