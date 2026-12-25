// ÜHTNE ALLIKAS (koostatud fail, genereeritud build-unified.py-ga):
// ERR Jupiter + droonivideod, Duoplay ja Go3 ühes Grayjay plugina skriptis.
// Ära muuda seda faili käsitsi — muuda allikafaile ja käivita build-unified.py,
// siis allkirjasta uuesti (sama võtmega mis Duoplay) ja tõsta UnifiedConfig versiooni.

function createJupiterDroneSource(source) {
var BASE_URL = "https://jupiter.err.ee";
var SERVICES_URL = "https://services.err.ee";
var PLUGIN_ID = "8f4e2a1b-9c3d-4e5f-a1b2-c3d4e5f6a7b8";

var API_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Referer": "https://jupiter.err.ee/",
  "Origin": "https://jupiter.err.ee",
  "Accept": "application/json, text/plain, */*"
};

var JUPITER_URL_REGEX = /^https?:\/\/([a-z0-9-]+\.)?err\.ee\/(\d+)(\/[^/?#]+)?/i;

source.enable = function (conf, settings, savedState) {};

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

function extractErrPhoto(item) {
  var url = "";
  if (item.horizontalPhotos && item.horizontalPhotos.length > 0) {
    var pt = item.horizontalPhotos[0].photoTypes;
    if (pt) {
      url = (pt["26"] && pt["26"].url) || (pt["17"] && pt["17"].url) || (pt["34"] && pt["34"].url) || "";
    }
    if (!url) url = item.horizontalPhotos[0].photoUrlBase || "";
  }
  if (!url && item.photos && item.photos.length > 0) {
    url = item.photos[0].photoUrlBase || item.photos[0].photoUrlOriginal || "";
  }
  if (url.indexOf("//") === 0) url = "https:" + url;
  return url;
}

function stripHtmlTags(str) {
  if (!str) return "";
  return str.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}


var ERR_LIVE_CHANNELS = [
  {
    id: "etv",
    name: "OTSE: ETV",
    url: "https://jupiter.err.ee/live/etv",
    streamUrl: "https://live.err.ee/live/etv.m3u8",
    thumb: "https://jupiter.err.ee/assets/icons/etv.svg"
  },
  {
    id: "etv2",
    name: "OTSE: ETV2",
    url: "https://jupiter.err.ee/live/etv2",
    streamUrl: "https://live.err.ee/live/etv2.m3u8",
    thumb: "https://jupiter.err.ee/assets/icons/etv2.svg"
  },
  {
    id: "etvpluss",
    name: "OTSE: ETV+",
    url: "https://jupiter.err.ee/live/etvpluss",
    streamUrl: "https://live.err.ee/live/etvpluss.m3u8",
    thumb: "https://jupiter.err.ee/assets/icons/etvpluss.svg"
  }
];

function getLiveChannelVideos() {
  var list = [];
  for (var i = 0; i < ERR_LIVE_CHANNELS.length; i++) {
    var ch = ERR_LIVE_CHANNELS[i];
    var sched = (typeof getLiveScheduleInfo === "function") ? getLiveScheduleInfo(ch.id) : null;
    var displayTitle = (sched && sched.currentShow)
      ? ch.name + " — " + sched.currentShow
      : ch.name;
    var thumbToUse = (sched && sched.currentThumb) ? sched.currentThumb : ch.thumb;

    list.push(new PlatformVideo({
      id: new PlatformID("Jupiter", "live_" + ch.id, PLUGIN_ID),
      name: displayTitle,
      thumbnails: new Thumbnails([new Thumbnail(thumbToUse, 720)]),
      author: new PlatformAuthorLink(
        new PlatformID("Jupiter", "err_live", PLUGIN_ID),
        (sched && sched.currentShow) ? "Hetkel: " + sched.currentShow : "ERR Otse",
        "https://err.ee",
        "https://err.ee"
      ),
      uploadDate: Math.floor(Date.now() / 1000),
      duration: 0,
      viewCount: 0,
      url: ch.url,
      isLive: true
    }));
  }
  return list;
}

source.getHome = function () {
  return createJupiterSearchPager("", 1);
};

source.search = function (query, type, order, filters) {
  return createJupiterSearchPager(query, 1);
};

function createJupiterSearchPager(query, page) {
  var limit = 24;
  var offset = (page - 1) * limit;
  var hasQuery = query && query.trim().length > 0;
  var opts = {
    page: page,
    limit: limit,
    offset: offset,
    category: 3905,
    phrase: hasQuery ? query.trim() : "",
    types: ["media"],
    searchTypes: ["video"],
    viewTypes: hasQuery ? ["series", "movie", "episode", "clip"] : ["series", "movie"],
    now: 0
  };

  var url = SERVICES_URL + "/api/search/getVodContents2/?type=&options=" + encodeURIComponent(JSON.stringify(opts));
  var resp = http.GET(url, API_HEADERS, false);
  if (!resp.isOk) {
    return new VideoPager((!hasQuery && page === 1) ? getLiveChannelVideos() : [], false, {});
  }

  var json = JSON.parse(resp.body);
  var videoBlock = json.video || {};
  var items = videoBlock.contents || [];
  var totalFound = videoBlock.totalFound || 0;
  var results = (!hasQuery && page === 1) ? getLiveChannelVideos() : [];

  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    if (!item || !item.id || !item.heading) continue;

    var itemUrl = item.url || (BASE_URL + "/" + item.id + "/" + (item.fancyUrl || "saade"));
    var thumbUrl = extractErrPhoto(item);
    var seriesId = String(item.rootContentId || item.id);
    var seriesTitle = item.heading.split("|").shift().trim();

    results.push(new PlatformVideo({
      id: new PlatformID("Jupiter", String(item.id), PLUGIN_ID),
      name: item.heading,
      thumbnails: new Thumbnails(thumbUrl ? [new Thumbnail(thumbUrl, 225)] : []),
      author: new PlatformAuthorLink(
        new PlatformID("Jupiter", seriesId, PLUGIN_ID),
        seriesTitle,
        BASE_URL + "/" + seriesId + "/" + (item.fancyUrl || "saade"),
        thumbUrl || "https://err.ee"
      ),
      uploadDate: item.publicStart || Math.floor(Date.now() / 1000),
      duration: 0,
      viewCount: 0,
      url: itemUrl,
      isLive: false
    }));
  }

  var hasMore = (offset + items.length) < totalFound;
  return new VideoPager(
    results,
    hasMore,
    { query: query, page: page + 1 },
    function (ctx) {
      return createJupiterSearchPager(ctx.query, ctx.page);
    }
  );
}

// Ühtse (ERR + Duoplay) allika liides: leheloendurite ühendamiseks
source._jupCreateSearchPager = createJupiterSearchPager;

function shiftVttTimestamps(text, deltaMs) {
  function pad(n, l) { var x = String(n); while (x.length < l) x = "0" + x; return x; }
  function fmt(t) {
    t = Math.max(0, t);
    var h = Math.floor(t / 3600000);
    var mi = Math.floor((t % 3600000) / 60000);
    var s = Math.floor((t % 60000) / 1000);
    var ms = t % 1000;
    return pad(h, 2) + ":" + pad(mi, 2) + ":" + pad(s, 2) + "." + pad(ms, 3);
  }
  return String(text).replace(/(\d\d):(\d\d):(\d\d)\.(\d{3}) --> (\d\d):(\d\d):(\d\d)\.(\d{3})/g, function (m2, h1, mi1, s1, ms1, h2, mi2, s2, ms2) {
    var a = ((+h1) * 3600 + (+mi1) * 60 + (+s1)) * 1000 + (+ms1) + deltaMs;
    var b = ((+h2) * 3600 + (+mi2) * 60 + (+s2)) * 1000 + (+ms2) + deltaMs;
    return fmt(a) + " --> " + fmt(b);
  });
}
source._errShiftVtt = shiftVttTimestamps;

// DRM-manifesti tekstiraja subtiitrifail otse manifestist.
// ERR-i välised subtiitrifailid (media.subtitles) on DRM-versiooni ("PGEST")
// suhtes 8 sekundit ees — manifesti oma sub-fail on õiges ajas.
function getManifestSubtitleSource(dashUrl) {
  try {
    var resp = http.GET(dashUrl, API_HEADERS, false);
    if (!resp || !resp.isOk) return null;
    var asMatch = String(resp.body).match(/<AdaptationSet[^>]*mimeType="text\/vtt"[^>]*>[\s\S]*?<\/AdaptationSet>/);
    if (!asMatch) return null;
    var asTag = asMatch[0].match(/<AdaptationSet[^>]*>/)[0];
    var baseMatch = asMatch[0].match(/<BaseURL>([^<]+)<\/BaseURL>/);
    if (!baseMatch) return null;
    var langM = asTag.match(/\blang="([^"]+)"/);
    var labelM = asTag.match(/\blabel="([^"]+)"/);
    var u = baseMatch[1];
    if (u.indexOf("//") === 0) u = "https:" + u;
    return {
      name: (labelM && labelM[1]) || (langM && langM[1]) || "eesti",
      url: u,
      format: "text/vtt",
      language: (langM && langM[1]) ? String(langM[1]).toLowerCase() : "et"
    };
  } catch (e) {
    return null;
  }
}

source.isChannelUrl = function (url) {
  return JUPITER_URL_REGEX.test(url);
};

source.getChannel = function (url) {
  var match = url.match(JUPITER_URL_REGEX);
  if (!match) throw new ScriptException("Vigane Jupiteri URL");

  var contentId = match[2];
  var apiUrl = SERVICES_URL + "/api/v2/vodContent/getContentPageData?contentId=" + contentId + "&rootId=3905&page=web";
  var resp = http.GET(apiUrl, API_HEADERS, false);
  if (!resp.isOk) throw new ScriptException("Saate andmete laadimine ebaõnnestus");

  var data = JSON.parse(resp.body).data || {};
  var target = data.rootContent || data.mainContent || {};
  var thumbUrl = extractErrPhoto(target);

  return new PlatformChannel({
    id: new PlatformID("Jupiter", String(target.id || contentId), PLUGIN_ID),
    name: target.heading || "ERR Jupiter",
    thumbnail: thumbUrl || "https://err.ee",
    banner: thumbUrl || "https://err.ee",
    subscribers: 0,
    description: stripHtmlTags(target.lead || ""),
    url: url,
    links: {}
  });
};

source.getChannelContents = function (url, type, order, filters) {
  var match = url.match(JUPITER_URL_REGEX);
  if (!match) throw new ScriptException("Vigane Jupiteri URL");

  var contentId = match[2];
  var apiUrl = SERVICES_URL + "/api/v2/vodContent/getContentPageData?contentId=" + contentId + "&rootId=3905&page=web";
  var resp = http.GET(apiUrl, API_HEADERS, false);
  if (!resp.isOk) return new VideoPager([], false, {});

  var data = JSON.parse(resp.body).data || {};
  var root = data.rootContent || data.mainContent || {};
  var seriesId = String(root.id || contentId);
  var seriesTitle = root.heading || "ERR Jupiter";
  var defaultThumb = extractErrPhoto(root);
  var fancySlug = root.url || "saade";

  var seasons = (data.seasonList && data.seasonList.items) ? data.seasonList.items : [];
  if (seasons.length === 0) {
    return new VideoPager([], false, {});
  }

  // Alustame esimesest hooajast (indeks 0) ja liigume kerimisel vanemate hooaegadeni
  return buildSeasonPager(seasons, 0, data, seriesId, seriesTitle, defaultThumb, fancySlug);
};

function buildSeasonPager(seasons, seasonIndex, preloadedData, seriesId, seriesTitle, defaultThumb, fancySlug) {
  if (seasonIndex >= seasons.length) {
    return new VideoPager([], false, {});
  }

  var seasonObj = seasons[seasonIndex];
  var epList = [];

  // Kui episoodid on juba olemas (nt 1. hooaeg esimesel päringul), kasuta neid kohe
  if (seasonObj.contents && seasonObj.contents.length > 0) {
    epList = seasonObj.contents;
  } else if (seasonObj.firstContentId) {
    // Muidu päri vanema hooaja andmed selle hooaja esimese episoodi ID järgi
    var sUrl = SERVICES_URL + "/api/v2/vodContent/getContentPageData?contentId=" + seasonObj.firstContentId + "&rootId=3905&page=web";
    var sResp = http.GET(sUrl, API_HEADERS, false);
    if (sResp.isOk) {
      var sData = JSON.parse(sResp.body).data || {};
      var sItems = (sData.seasonList && sData.seasonList.items) ? sData.seasonList.items : [];
      for (var k = 0; k < sItems.length; k++) {
        if (sItems[k].id === seasonObj.id && sItems[k].contents) {
          epList = sItems[k].contents;
          break;
        }
      }
    }
  }

  var videos = [];
  for (var e = 0; e < epList.length; e++) {
    var ep = epList[e];
    var epThumb = extractErrPhoto(ep) || defaultThumb;
    var epTitle = ep.heading || seriesTitle;
    if (ep.season && ep.episode) {
      epTitle += " | " + ep.season + ". hooaeg, " + ep.episode + ". osa";
    } else if (seasonObj.name) {
      epTitle += " | " + seasonObj.name + ". hooaeg";
    }

    videos.push(new PlatformVideo({
      id: new PlatformID("Jupiter", String(ep.id), PLUGIN_ID),
      name: epTitle,
      thumbnails: new Thumbnails(epThumb ? [new Thumbnail(epThumb, 225)] : []),
      author: new PlatformAuthorLink(
        new PlatformID("Jupiter", seriesId, PLUGIN_ID),
        seriesTitle,
        BASE_URL + "/" + seriesId + "/" + fancySlug,
        defaultThumb || "https://err.ee"
      ),
      uploadDate: ep.publicStart || Math.floor(Date.now() / 1000),
      duration: 0,
      viewCount: 0,
      url: ep.url || (BASE_URL + "/" + ep.id + "/" + fancySlug),
      isLive: false
    }));
  }

  var nextIndex = seasonIndex + 1;
  var hasMore = nextIndex < seasons.length;

  return new VideoPager(
    videos,
    hasMore,
    { nextIndex: nextIndex },
    function (ctx) {
      var idx = (ctx && ctx.nextIndex !== undefined) ? ctx.nextIndex : nextIndex;
      return buildSeasonPager(seasons, idx, null, seriesId, seriesTitle, defaultThumb, fancySlug);
    }
  );
}

source.isChannelUrl = function (url) {
  return JUPITER_URL_REGEX.test(url);
};

source.getChannel = function (url) {
  if (!JUPITER_URL_REGEX.test(url)) throw new ScriptException("Vigane Jupiteri URL");

  var contentId = url.replace(JUPITER_URL_REGEX, "$2").split("/").shift().split("?").shift();
  var apiUrl = SERVICES_URL + "/api/v2/vodContent/getContentPageData?contentId=" + contentId + "&rootId=3905&page=web";
  var resp = http.GET(apiUrl, API_HEADERS, false);
  if (!resp.isOk) throw new ScriptException("Saate andmete laadimine ebaõnnestus");

  var data = JSON.parse(resp.body).data || {};
  var target = data.rootContent || data.mainContent || {};
  var thumbUrl = extractErrPhoto(target);

  return new PlatformChannel({
    id: new PlatformID("Jupiter", String(target.id || contentId), PLUGIN_ID),
    name: target.heading || "ERR Jupiter",
    thumbnail: thumbUrl || "https://err.ee",
    banner: thumbUrl || "https://err.ee",
    subscribers: 0,
    description: stripHtmlTags(target.lead || ""),
    url: url,
    links: {}
  });
};

source.getChannelContents = function (url, type, order, filters) {
  if (!JUPITER_URL_REGEX.test(url)) throw new ScriptException("Vigane Jupiteri URL");

  var contentId = url.replace(JUPITER_URL_REGEX, "$2").split("/").shift().split("?").shift();
  var apiUrl = SERVICES_URL + "/api/v2/vodContent/getContentPageData?contentId=" + contentId + "&rootId=3905&page=web";
  var resp = http.GET(apiUrl, API_HEADERS, false);
  if (!resp.isOk) return new VideoPager([], false, {});

  var data = JSON.parse(resp.body).data || {};
  var root = data.rootContent || data.mainContent || {};
  var seriesId = String(root.id || contentId);
  var seriesTitle = root.heading || "ERR Jupiter";
  var defaultThumb = extractErrPhoto(root);
  var fancySlug = root.url || "saade";

  var seasons = (data.seasonList && data.seasonList.items) ? data.seasonList.items : [];
  if (seasons.length === 0) {
    return new VideoPager([], false, {});
  }

  return buildSeasonPager(seasons, 0, data, seriesId, seriesTitle, defaultThumb, fancySlug);
};

function buildSeasonPager(seasons, seasonIndex, preloadedData, seriesId, seriesTitle, defaultThumb, fancySlug) {
  if (seasonIndex >= seasons.length) {
    return new VideoPager([], false, {});
  }

  var seasonObj = seasons[seasonIndex];
  var epList = [];

  if (seasonObj.contents && seasonObj.contents.length > 0) {
    epList = seasonObj.contents;
  } else if (seasonObj.firstContentId) {
    var sUrl = SERVICES_URL + "/api/v2/vodContent/getContentPageData?contentId=" + seasonObj.firstContentId + "&rootId=3905&page=web";
    var sResp = http.GET(sUrl, API_HEADERS, false);
    if (sResp.isOk) {
      var sData = JSON.parse(sResp.body).data || {};
      var sItems = (sData.seasonList && sData.seasonList.items) ? sData.seasonList.items : [];
      for (var k = 0; k < sItems.length; k++) {
        if (sItems[k].id === seasonObj.id && sItems[k].contents) {
          epList = sItems[k].contents;
          break;
        }
      }
    }
  }

  var videos = [];
  for (var e = 0; e < epList.length; e++) {
    var ep = epList[e];
    var epThumb = extractErrPhoto(ep) || defaultThumb;
    var epTitle = ep.heading || seriesTitle;
    if (ep.season && ep.episode) {
      epTitle += " | " + ep.season + ". hooaeg, " + ep.episode + ". osa";
    } else if (seasonObj.name) {
      epTitle += " | " + seasonObj.name + ". hooaeg";
    }

    videos.push(new PlatformVideo({
      id: new PlatformID("Jupiter", String(ep.id), PLUGIN_ID),
      name: epTitle,
      thumbnails: new Thumbnails(epThumb ? [new Thumbnail(epThumb, 225)] : []),
      author: new PlatformAuthorLink(
        new PlatformID("Jupiter", seriesId, PLUGIN_ID),
        seriesTitle,
        BASE_URL + "/" + seriesId + "/" + fancySlug,
        defaultThumb || "https://err.ee"
      ),
      uploadDate: ep.publicStart || Math.floor(Date.now() / 1000),
      duration: 0,
      viewCount: 0,
      url: ep.url || (BASE_URL + "/" + ep.id + "/" + fancySlug),
      isLive: false
    }));
  }

  var nextIndex = seasonIndex + 1;
  var hasMore = nextIndex < seasons.length;

  return new VideoPager(
    videos,
    hasMore,
    { nextIndex: nextIndex },
    function (ctx) {
      var idx = (ctx && ctx.nextIndex !== undefined) ? ctx.nextIndex : nextIndex;
      return buildSeasonPager(seasons, idx, null, seriesId, seriesTitle, defaultThumb, fancySlug);
    }
  );
}

function resolveErrLiveStreamUrl(liveId, fallbackUrl) {
  try {
    var otseBase = "https://otse.err.ee/k/";
    var pageMap = {
      "etv": otseBase + "etv",
      "etv2": otseBase + "etv2",
      "etvpluss": otseBase + "etvpluss"
    };
    var pageUrl = pageMap[String(liveId).toLowerCase()];
    if (!pageUrl) return fallbackUrl;

    var resp = http.GET(pageUrl, {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Referer": "https://jupiter." + "err.ee/"
    }, false);

    if (resp.isOk && resp.body) {
      var match = resp.body.match(/https?:\/\/[^"'\s\\]+\.m3u8[^"'\s\\]*/i);
      if (match && match[0]) {
        return match[0].replace(/\\\//g, "/");
      }
    }
  } catch (e) {}
  return fallbackUrl;
}

function getLiveDrmConfig(liveId) {
  try {
    var slugMap = { "etv": "etv", "etv2": "etv2", "etvpluss": "etvpluss" };
    var slug = slugMap[String(liveId).toLowerCase()] || String(liveId).toLowerCase();
    var headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "Referer": "https://otse.err.ee/k/" + slug
    };
    var pageResp = http.GET("https://otse.err.ee/k/" + slug, headers, false);
    if (!pageResp || !pageResp.isOk || !pageResp.body) return null;
    var m = String(pageResp.body).match(/var liveMedia = (\{[\s\S]*?\});/);
    if (!m) return null;
    var lm = JSON.parse(m[1]);
    var drm = lm && lm.config && lm.config.drm;
    if (!drm || !drm.srcs || !drm.srcs.dash || !drm.licenseServerUrls || !drm.licenseServerUrls.widevine || !drm.jwt) return null;
    var schedResp = http.GET("https://otse.err.ee/api/tvSchedule/getExactSchedules?type=player&channel=" + encodeURIComponent(slug), headers, false);
    if (!schedResp || !schedResp.isOk || !schedResp.body) return null;
    var arr = JSON.parse(schedResp.body);
    var now = Math.floor(Date.now() / 1000);
    var active = false;
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (it && it.startTime <= now && now < it.endTime) {
        active = Number(it.drm) === 1;
        break;
      }
    }
    if (!active) return null;
    var sessionHash = Math.round(Math.random() * 1e14);
    return {
      dashUrl: String(drm.srcs.dash).replace(".ee", ".ee/" + sessionHash),
      licenseUrl: String(drm.licenseServerUrls.widevine),
      jwt: String(drm.jwt)
    };
  } catch (e) {
    return null;
  }
}

var SCHEDULE_CACHE = { date: "", data: null };

function getLiveScheduleInfo(liveId) {
  var dNow = new Date();
  var yyyy = dNow.getFullYear();
  var mm = ("0" + (dNow.getMonth() + 1)).slice(-2);
  var dd = ("0" + dNow.getDate()).slice(-2);
  var todayStr = yyyy + "-" + mm + "-" + dd;

  var slugMap = { "etv": "etv", "etv2": "etv2", "etvpluss": "etvplus" };
  var slug = slugMap[String(liveId).toLowerCase()] || String(liveId).toLowerCase();

  var candidates = [
    SERVICES_URL + "/api/v2/schedule/getSchedule?date=" + todayStr,
    SERVICES_URL + "/api/v2/schedule/getSchedule?channel=" + slug + "&date=" + todayStr,
    SERVICES_URL + "/api/v2/schedule/getSchedule?channels=" + slug + "&date=" + todayStr
  ];

  var debugLog = [];

  for (var c = 0; c < candidates.length; c++) {
    try {
      var json = null;
      if (c === 0 && SCHEDULE_CACHE.date === todayStr && SCHEDULE_CACHE.data) {
        json = SCHEDULE_CACHE.data;
      } else {
        var resp = http.GET(candidates[c], API_HEADERS, false);
        if (!resp.isOk) {
          debugLog.push(candidates[c] + " -> HTTP " + resp.code);
          continue;
        }
        json = JSON.parse(resp.body);
        if (c === 0) {
          SCHEDULE_CACHE = { date: todayStr, data: json };
        }
      }

      var rawData = json.data || json;
      var items = rawData[slug] || rawData.schedule || rawData.items || rawData.shows || (Array.isArray(rawData) ? rawData : null);

      if (!items && rawData.channels && rawData.channels[slug]) {
        items = rawData.channels[slug];
      }

      if (!items || !Array.isArray(items) || items.length === 0) {
        debugLog.push(candidates[c] + " -> OK, tühi");
        continue;
      }

      var now = Math.floor(Date.now() / 1000);
      var currentShow = "";
      var currentThumb = "";
      var upcomingList = [];

      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        var start = item.startTime || item.start || 0;
        var end = item.endTime || item.end || 0;
        var title = item.programName || item.heading || item.title || "";

        if (start <= now && end > now) {
          currentShow = title;
          if (typeof extractErrPhoto === "function") {
            currentThumb = extractErrPhoto(item) || "";
          }
          if (!currentThumb && item.photoUrl) {
            currentThumb = item.photoUrl;
          }
          if (!currentThumb && item.image) {
            currentThumb = item.image;
          }
        }
        if (end > now && upcomingList.length < 12) {
          var d = new Date(start * 1000);
          var hh = ("0" + d.getHours()).slice(-2);
          var min = ("0" + d.getMinutes()).slice(-2);
          var prefix = (start <= now && end > now) ? "▶ " : "";
          upcomingList.push(prefix + hh + ":" + min + " - " + title);
        }
      }

      if (upcomingList.length > 0) {
        return {
          currentShow: currentShow,
          currentThumb: currentThumb,
          currentLead: "",
          scheduleText: upcomingList.join("\n")
        };
      }
    } catch (e) {
      debugLog.push(candidates[c] + " -> viga: " + e.message);
    }
  }

  return {
    currentShow: "",
    currentThumb: "",
    currentLead: "",
    scheduleText: "API kontroll:\n" + debugLog.join("\n")
  };
}

source.isContentDetailsUrl = function (url) {
  return url.indexOf("/live/") !== -1 || JUPITER_URL_REGEX.test(url);
};

source.getContentDetails = function (url) {
  if (url.indexOf("/live/") !== -1) {
    var liveId = url.split("/live/").pop().split("?").shift();
    var liveInfo = null;
    for (var i = 0; i < ERR_LIVE_CHANNELS.length; i++) {
      if (ERR_LIVE_CHANNELS[i].id === liveId) {
        liveInfo = ERR_LIVE_CHANNELS[i];
        break;
      }
    }
    if (!liveInfo) throw new ScriptException("Tundmatu otsekanal: " + liveId);

    var realStreamUrl = resolveErrLiveStreamUrl(liveInfo.id, liveInfo.streamUrl);
    var useRemuxLive = false;
    var liveVideoSources = null;
    var liveDrm = getLiveDrmConfig(liveInfo.id);
    if (liveDrm && typeof DashWidevineSource !== "undefined") {
      var liveDrmJwt = liveDrm.jwt;
      liveVideoSources = [
        new DashWidevineSource({
          name: "OTSE DASH Widevine",
          url: liveDrm.dashUrl,
          duration: 0,
          licenseUri: liveDrm.licenseUrl,
          getLicenseRequestExecutor: function () {
            return {
              executeRequest: function (licenseUrl, headers, method, licenseRequestData) {
                var response = http.POST(
                  licenseUrl,
                  licenseRequestData,
                  {
                    "X-AxDRM-Message": liveDrmJwt,
                    "Content-Type": "application/octet-stream"
                  },
                  false,
                  true
                );
                if (!response || !response.body) {
                  throw new ScriptException("DRM litsents ebaõnnestus (HTTP " + (response ? response.code : "puudub") + ")");
                }
                return response.body;
              }
            };
          }
        })
      ];
    } else {
      try {
        var liveRemuxBase = (typeof DRONE_SERVER_URL !== "undefined" && DRONE_SERVER_URL)
          ? String(DRONE_SERVER_URL).replace(/\/+$/, "")
          : ((typeof globalThis !== "undefined" && globalThis.__DRONE_SERVER_URL)
            ? String(globalThis.__DRONE_SERVER_URL).replace(/\/+$/, "")
            : "");
        if (liveRemuxBase) {
          var livePrep = http.GET(liveRemuxBase + "/remux/live/" + String(liveInfo.id).toLowerCase() + "/prepare", {}, false);
          if (livePrep && livePrep.isOk && livePrep.body) {
            var livePrepJson = JSON.parse(livePrep.body);
            if (livePrepJson && livePrepJson.playlist) {
              realStreamUrl = liveRemuxBase + livePrepJson.playlist;
              useRemuxLive = true;
            }
          }
        }
      } catch (e) {}
    }
    var sched = getLiveScheduleInfo(liveInfo.id);
    var videoTitle = (sched && sched.currentShow)
      ? liveInfo.name + " | Hetkel eetris: " + sched.currentShow
      : liveInfo.name;

    var descParts = [];
    if (sched && sched.currentShow) {
      descParts.push("HETKEL EETRIS: " + sched.currentShow);
    }
    if (sched && sched.scheduleText) {
      descParts.push("TÄNANE SAATEKAVA:\n" + sched.scheduleText);
    }
    var videoDesc = descParts.length > 0
      ? descParts.join("\n\n")
      : liveInfo.name + " otseülekanne ERR-i serverist.";

    return new PlatformVideoDetails({
      id: new PlatformID("Jupiter", "live_" + liveInfo.id, PLUGIN_ID),
      name: videoTitle,
      thumbnails: new Thumbnails([new Thumbnail(liveInfo.thumb, 720)]),
      author: new PlatformAuthorLink(
        new PlatformID("Jupiter", "err_live", PLUGIN_ID),
        "ERR Otse",
        "https://jupiter.err.ee",
        "https://jupiter.err.ee"
      ),
      uploadDate: Math.floor(Date.now() / 1000),
      duration: 0,
      viewCount: 0,
      url: url,
      isLive: true,
      description: videoDesc,
      video: new VideoSourceDescriptor(
        liveVideoSources
          ? liveVideoSources
          : [
              useRemuxLive
                ? new HLSSource({
                    name: "OTSE HLS",
                    url: realStreamUrl,
                    duration: 0
                  })
                : new HLSSource({
                    name: "OTSE HLS",
                    url: realStreamUrl,
                    duration: 0,
                    // Grayjay HLSSource ei rakenda vana "headers" välja (JSHLSManifestSource
                    // loeb ainult requestModifier'it). Kasutame requestModifier'i, et
                    // ExoPlayer saadaks ERR-i voolule samad päised nagu brauser.
                    requestModifier: {
                      headers: {
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                        "Referer": "https://jupiter.err.ee/",
                        "Origin": "https://jupiter.err.ee"
                      },
                      options: { applyOtherHeaders: true }
                    }
                  })
            ]
      )
    });
  }

  if (!JUPITER_URL_REGEX.test(url)) throw new ScriptException("Vigane Jupiteri video URL");

  var contentId = url.replace(JUPITER_URL_REGEX, "$2").split("/").shift().split("?").shift();
  var apiUrl = SERVICES_URL + "/api/v2/vodContent/getContentPageData?contentId=" + contentId + "&rootId=3905&page=web";
  var resp = http.GET(apiUrl, API_HEADERS, false);
  if (!resp.isOk) throw new ScriptException("Video laadimine ebaõnnestus: " + resp.code);

  var data = JSON.parse(resp.body).data || {};
  var main = data.mainContent;
  if (!main || !main.medias || main.medias.length === 0) {
    throw new ScriptException("Sellel sisul puudub mängitav videovoog.");
  }

  var media = main.medias.shift();
  var src = media.src || {};
  var hlsUrl = src.hls || src.hls2 || src.hlsNew || "";
  var dashUrl = src.dashNew || src.dash || "";
  var mp4Url = src.file || "";
  if (dashUrl.indexOf("//") === 0) dashUrl = "https:" + dashUrl;
  if (mp4Url.indexOf("//") === 0) mp4Url = "https:" + mp4Url;

  // DRM-sisu (nt välismaa filmid) on ainult DASH Widevine kujul (/drm/ tee).
  // ERR-i litsentsiserver (Axinom) nõuab päist X-AxDRM-Message koos
  // media.jwt tokeniga — ilma selleta mängija keeldub.
  var isDrmContent = !!(media.restrictions && media.restrictions.drm)
    || dashUrl.indexOf("/drm/") !== -1
    || mp4Url.indexOf("/drm/") !== -1
    || hlsUrl.indexOf("/drm/") !== -1;
  var useWidevineDash = isDrmContent
    && dashUrl.indexOf("/drm/") !== -1
    && media.licenseServerUrl && media.licenseServerUrl.widevine
    && typeof DashWidevineSource !== "undefined";

  if (!hlsUrl && !mp4Url && !useWidevineDash) {
    throw new ScriptException("Mängitavat videovoogu ei leitud.");
  }

  if (hlsUrl.indexOf("//") === 0) hlsUrl = "https:" + hlsUrl;

  // Grayjay Chromecast HLS-proksy kaotab fMP4 otsevoogudel EXT-X-MAP
  // init-segmendi, seega kasutame mitte-DRM sisul ERR-i otsest MP4 faili
  // (src.file). See mängib nii telefonis kui Chromecastis ilma proksy HLS-i
  // vigadeta; kui MP4 puudub, jääb varuks HLS. DRM-sisu ei tohi kunagi
  // MP4 otsevoogu panna (ERR /file/drm/...mp4 annab 403 ja vajab litsentsi).
  var useMp4Source = !isDrmContent && !useWidevineDash && !!mp4Url;

  var root = data.rootContent || main;
  var seriesId = String(root.id || main.id);
  var seriesTitle = root.heading || main.heading || "ERR Jupiter";
  var thumbUrl = extractErrPhoto(main) || extractErrPhoto(root);
  var duration = (media.mediaInfo && media.mediaInfo.duration) ? parseInt(media.mediaInfo.duration, 10) : 0;

  // DRM/DASH tee puhul anna subtiitrid ka välise loendina — Grayjay näitab
  // subtiitri valikut details.subtitles järgi, manifesti oma tekstirada
  // DRM-voo pealt kasutajale nähtav ei pruugi olla.
  var subtitleSources = [];
  if (useWidevineDash) {
    var manifestSub = getManifestSubtitleSource(dashUrl);
    if (manifestSub) {
      subtitleSources = [manifestSub];
    } else if (media.subtitles) {
      // Varuvariant: ERR-i välised subtiitrid on DRM-versiooni suhtes
      // 8 sekundit ees, nihutame ajastuse getSubtitles()-ega õigeks.
      for (var si = 0; si < media.subtitles.length; si++) {
        var sub = media.subtitles[si];
        if (!sub || !sub.src || sub.exported === 0) continue;
        (function (capturedSub) {
          subtitleSources.push({
            name: capturedSub.name || capturedSub.srclang || "Subtiitrid",
            url: capturedSub.src,
            format: "text/vtt",
            language: capturedSub.srclang ? String(capturedSub.srclang).toLowerCase() : "",
            getSubtitles: function () {
              var r = http.GET(capturedSub.src, API_HEADERS, false);
              if (!r || !r.isOk) return "";
              return shiftVttTimestamps(r.body || "", 8000);
            }
          });
        })(sub);
      }
    }
  } else if (useMp4Source && media.subtitles) {
    // MP4 otsevoog ei kanna HLS-manifesti subtiitreid; lisa ERR-i välised VTT-d.
    for (var sj = 0; sj < media.subtitles.length; sj++) {
      var subj = media.subtitles[sj];
      if (!subj || !subj.src || subj.exported === 0) continue;
      (function (capturedSub) {
        subtitleSources.push({
          name: capturedSub.name || capturedSub.srclang || "Subtiitrid",
          url: capturedSub.src,
          format: "text/vtt",
          language: capturedSub.srclang ? String(capturedSub.srclang).toLowerCase() : "",
          getSubtitles: function () {
            var r = http.GET(capturedSub.src, API_HEADERS, false);
            if (!r || !r.isOk) return "";
            return r.body || "";
          }
        });
      })(subj);
    }
  }

  var videoSources;
  if (useWidevineDash) {
    var licenseJwt = media.jwt || "";
    videoSources = [
      new DashWidevineSource({
        name: "DASH Widevine",
        url: dashUrl,
        duration: duration,
        licenseUri: media.licenseServerUrl.widevine,
        getLicenseRequestExecutor: function () {
          return {
            executeRequest: function (licenseUrl, headers, method, licenseRequestData) {
              var response = http.POST(
                licenseUrl,
                licenseRequestData,
                {
                  "X-AxDRM-Message": licenseJwt,
                  "Content-Type": "application/octet-stream"
                },
                false,
                true
              );
              if (!response || !response.body) {
                throw new ScriptException("DRM litsents ebaõnnestus (HTTP " + (response ? response.code : "puudub") + ")");
              }
              return response.body;
            }
          };
        }
      })
    ];
  } else if (useMp4Source) {
    videoSources = [
      new VideoUrlSource({
        name: "MP4",
        url: mp4Url,
        container: "video/mp4",
        codec: "avc1",
        width: 1280,
        height: 720,
        bitrate: 0,
        duration: duration
      })
    ];
  } else {
    videoSources = [
      new HLSSource({
        name: "HLS Auto",
        url: hlsUrl,
        duration: duration,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Referer": "https://err.ee"
        }
      })
    ];
  }

  return new PlatformVideoDetails({
    id: new PlatformID("Jupiter", String(main.id), PLUGIN_ID),
    name: data.statsHeading || main.heading || "ERR Jupiter video",
    thumbnails: new Thumbnails(thumbUrl ? [new Thumbnail(thumbUrl, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Jupiter", seriesId, PLUGIN_ID),
      seriesTitle,
      BASE_URL + "/" + seriesId + "/" + (root.url || "saade"),
      thumbUrl || "https://err.ee"
    ),
    uploadDate: main.publicStart || Math.floor(Date.now() / 1000),
    duration: duration,
    viewCount: 0,
    url: url,
    isLive: false,
    description: stripHtmlTags(main.lead || ""),
    subtitles: subtitleSources,
    video: new VideoSourceDescriptor(videoSources)
  });
};


// Droonivideote lisad Jupiteri peale (väljavõte DroneScript.js-st; Jupiteri snapshoti asemel kasutatakse päris Jupiteri faile).
// See kood eeldab samas skoobis olevaid Jupiteri globaale (source, PLUGIN_ID, http, Platform*).
var DRONE_SERVER_URL = "https://youth-providers-improve-pleasant.trycloudflare.com";
try {
  var _dsResp = http.GET("https://raw.githubusercontent.com/Mado540/Grayjay-estonia/refs/heads/main/DroneScript.js", {}, false);
  var _dsMatch = _dsResp && _dsResp.body ? String(_dsResp.body).match(/var DRONE_SERVER_URL = "([^"]+)"/) : null;
  if (_dsMatch && _dsMatch[1]) DRONE_SERVER_URL = _dsMatch[1];
} catch (e) {}
if (typeof globalThis !== "undefined") { globalThis.__DRONE_SERVER_URL = DRONE_SERVER_URL; }
var DRONE_MEM_KEY = "";

PLUGIN_ID = "5e353067-61ea-4bc3-99a5-870cef799677";
if (false) {
}

function getSessionKey() {
  var sources = [
    function() { return typeof source !== "undefined" && typeof source.getState === "function" ? source.getState() : ""; },
    function() { return typeof bridge !== "undefined" && typeof bridge.getState === "function" ? bridge.getState() : ""; },
    function() { return typeof localStorage !== "undefined" ? localStorage.getItem("drone_key") : ""; }
  ];
  for (var i = 0; i < sources.length; i++) {
    try {
      var raw = sources[i]();
      if (raw && typeof raw === "object") {
        if (raw.key && raw.key.length > 5) return raw.key;
      } else if (raw) {
        if (raw.indexOf("{") === 0) {
          var st = JSON.parse(raw);
          if (st && st.key && st.key.length > 5) return st.key;
        } else if (raw.length > 5) {
          return raw;
        }
      }
    } catch (e) {}
  }
  if (typeof globalThis !== "undefined" && globalThis.__DRONE_KEY) return globalThis.__DRONE_KEY;
  if (DRONE_MEM_KEY && DRONE_MEM_KEY.length > 5) return DRONE_MEM_KEY;
  return "";
}


function setSessionKey(tok) {
  DRONE_MEM_KEY = tok || "";
  if (typeof globalThis !== "undefined") globalThis.__DRONE_KEY = DRONE_MEM_KEY;
  var payload = JSON.stringify({ key: tok || "" });
  try { if (typeof bridge !== "undefined" && typeof bridge.saveState === "function") bridge.saveState(payload); } catch (e) {}
  try { if (typeof localStorage !== "undefined") localStorage.setItem("drone_key", DRONE_MEM_KEY); } catch (e) {}
}

var origEnable = source.enable;
var origGetHome = source.getHome;
var origSearch = source.search;
var origGetContentDetails = source.getContentDetails;
var origIsContentDetailsUrl = source.isContentDetailsUrl;

source.enable = function (conf, settings, savedState) {
  if (savedState) {
    try {
      var st = (typeof savedState === "object") ? savedState : JSON.parse(savedState);
      if (st && st.key) DRONE_MEM_KEY = st.key;
    } catch (e) {}
  }
  if (typeof origEnable === "function") {
    try { origEnable.apply(this, arguments); } catch (e) {}
  }
};

// Grayjay host kutsub seda koopiate tegemisel ja annab tagastatud stringi enable-le
source.saveState = function () {
  return JSON.stringify({ key: DRONE_MEM_KEY || "" });
};

function fetchPrivatePager() {
  var key = getSessionKey() || "";
  var headers = { "X-Drone-Key": key };
  try {
    var resp = http.GET(DRONE_SERVER_URL + "/api/videos", headers, false);
    if (!resp) return new VideoPager([], false, {});
    if (resp.code === 404) {
      // Ära kustuta salvestatud võtit: Home võib küsida enne oleku taastamist.
      return null;
    }
    if (!resp.isOk) return new VideoPager([], false, {});

    var items = JSON.parse(resp.body);
    var videos = [];
    for (var i = 0; i < items.length; i++) {
      var v = items[i];
      var mb = Math.round(v.size / (1024 * 1024));
      var fullVideoUrl = DRONE_SERVER_URL + v.url;

      var d = new Date(v.mtime * 1000);
      var pad = function (n) { return n < 10 ? "0" + n : n; };
      var dateStr = pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear();
      var numMatch = v.name.match(/^VID0*(\d+)/i);
      var shortLabel = numMatch ? ("#" + numMatch[1]) : v.name.replace(/\.(mov|mp4)$/i, "");
      var displayTitle = shortLabel + " — " + dateStr + " (" + mb + " MB)";

      videos.push(new PlatformVideo({
        id: new PlatformID("Jupiter", "drone_" + v.name, PLUGIN_ID),
        name: displayTitle,
        thumbnails: new Thumbnails(v.thumb ? [new Thumbnail(DRONE_SERVER_URL + v.thumb, 720)] : []),
        author: new PlatformAuthorLink(new PlatformID("Jupiter", "err_archive", PLUGIN_ID), "ERR Arhiiv", "https://err.ee", ""),
        uploadDate: v.mtime,
        duration: v.duration || 0,
        viewCount: 0,
        url: fullVideoUrl,
        isLive: false
      }));
    }
    return new VideoPager(videos, false, {}, function () { return new VideoPager([], false, {}); });
  } catch (e) {
    return new VideoPager([], false, {});
  }
}

source.getHome = function () {
  var pager = fetchPrivatePager();
  if (pager) return pager;
  return typeof origGetHome === "function" ? origGetHome.apply(this, arguments) : new VideoPager([], false, {}, function () { return new VideoPager([], false, {}); });
};

source.search = function (query, type, order, filters) {
  var qClean = String(query || "").replace(/^[^a-zA-Z0-9ÄÖÜÕäöüõ]+/, "").trim();
  if (qClean === "lukku") {
    var oldKey = getSessionKey();
    setSessionKey("");
    try { http.GET(DRONE_SERVER_URL + "/api/lock", oldKey ? { "X-Drone-Key": oldKey } : {}, false); } catch (e) {}
    return typeof origSearch === "function" ? origSearch.apply(this, arguments) : new VideoPager([], false, {});
  }

  var unlockDone = false;
  var knockDone = false;
  if (qClean.length >= 4) {
    try {
      var uResp = http.GET(DRONE_SERVER_URL + "/api/unlock", { "X-Drone-Key": encodeURIComponent(qClean) }, false);
      if (uResp && uResp.isOk) {
        var tok = JSON.parse(uResp.body).token;
        setSessionKey(tok);
        unlockDone = true;
      } else {
        var kResp = http.GET(DRONE_SERVER_URL + "/api/knock", { "X-Drone-Key": encodeURIComponent(qClean) }, false);
        if (kResp && kResp.isOk) knockDone = true;
      }
    } catch (e) {}
  }
  var pager = fetchPrivatePager();
  if (pager) return pager;
  // Õige parooli korral näita tavalist ERR sisu, parooli ERR-i otsingusse saatmata
  if (unlockDone || knockDone) {
    if (typeof origSearch === "function") {
      var coverArgs = Array.prototype.slice.call(arguments);
      coverArgs[0] = "";
      return origSearch.apply(this, coverArgs);
    }
    return new VideoPager([], false, {});
  }
  return typeof origSearch === "function" ? origSearch.apply(this, arguments) : new VideoPager([], false, {});
};

source.isContentDetailsUrl = function (url) {
  if (!url) return false;
  if (url.indexOf(DRONE_SERVER_URL + "/files/") === 0) return true;
  if (url.indexOf(".err.ee") >= 0) return true;
  if (typeof origIsContentDetailsUrl === "function") {
    return origIsContentDetailsUrl.apply(this, arguments);
  }
  return false;
};

source.getContentDetails = function (url) {
  if (url && url.indexOf(DRONE_SERVER_URL + "/files/") === 0) {
    var key = getSessionKey();
    var headers = key ? { "X-Drone-Key": key } : {};
    var dName = decodeURIComponent(url.split("?")[0].split("/").pop());
    var isMov = dName.toLowerCase().endsWith(".mov");
    return new PlatformVideoDetails({
      id: new PlatformID("Jupiter", "drone_" + dName, PLUGIN_ID),
      name: dName,
      thumbnails: new Thumbnails([]),
      author: new PlatformAuthorLink(new PlatformID("Jupiter", "err_archive", PLUGIN_ID), "ERR Arhiiv", "https://err.ee", ""),
      uploadDate: Math.floor(Date.now() / 1000),
      duration: 0,
      viewCount: 0,
      url: url,
      isLive: false,
      description: dName,
      video: new VideoSourceDescriptor([new VideoUrlSource({
        name: isMov ? "Originaal MOV" : "Originaal MP4",
        url: url,
        headers: headers,
        getRequestModifier: function () {
          return {
            modifyRequest: function (reqUrl, reqHeaders) {
              var h = {};
              for (var k in reqHeaders) h[k] = reqHeaders[k];
              var kk = "";
              try { kk = getSessionKey() || ""; } catch (e) {}
              if (kk) h["X-Drone-Key"] = kk;
              return { url: reqUrl, headers: h };
            }
          };
        },
        // Chromecast ei toeta video/quicktime'i; QuickTime MOV on täidetud
        // sama H.264/AAC vooga nagu MP4, seega anname MIME-iks video/mp4.
        container: "video/mp4",
        codec: "avc1",
        width: 1280,
        height: 720,
        bitrate: 0,
        duration: 0
      })])
    });
  }
  return typeof origGetContentDetails === "function" ? origGetContentDetails.apply(this, arguments) : null;
};


// --- KANALI TUGI (et Home vaade uueneks) ---
var DRONE_CHANNEL_URL = "https://err.ee";

var origIsChannelUrl = source.isChannelUrl;
var origGetChannel = source.getChannel;
var origGetChannelContents = source.getChannelContents;

source.isChannelUrl = function (url) {
  if (url === DRONE_CHANNEL_URL) return true;
  return typeof origIsChannelUrl === "function" ? origIsChannelUrl.apply(this, arguments) : false;
};

source.getChannel = function (url) {
  if (url === DRONE_CHANNEL_URL) {
    return new PlatformChannel({
      id: new PlatformID("Jupiter", "err_archive", PLUGIN_ID),
      name: "ERR Arhiiv",
      thumbnail: "https://err.ee",
      banner: "",
      subscribers: 0,
      description: "Arhiiv",
      url: DRONE_CHANNEL_URL,
      links: {}
    });
  }
  return typeof origGetChannel === "function" ? origGetChannel.apply(this, arguments) : null;
};

source.getChannelContents = function (url, type, order, filters) {
  if (url === DRONE_CHANNEL_URL) {
    var pager = fetchPrivatePager();
    return pager ? pager : new VideoPager([], false, {});
  }
  return typeof origGetChannelContents === "function" ? origGetChannelContents.apply(this, arguments) : new VideoPager([], false, {});
};

}

function createDuoplaySource(source) {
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



}

function createGo3Source(source) {
// Go3 (go3.ee) — Go3 Go otsekanalid ja tasuta VOD (Widevine DASH).
// Sisselogimine käib Grayjay autentimisteenuse kaudu (authentication plokk
// UnifiedConfig.json-is); http päringud kasutavad useAuth=true, et Grayjay
// lisaks Go3 sessiooniküpsised ise. Parooli ega küpsiseid skriptis ei hoita.

var GO3_BASE = "https://go3.ee";
var GO3_PLUGIN_ID = "b7a1c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
var GO3_UA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";

var GO3_API_HEADERS = {
  "User-Agent": GO3_UA,
  "Accept": "application/json, text/plain, */*",
  "Referer": "https://go3.ee/",
  "Origin": "https://go3.ee",
  // Go3 veebileht saadab igal API-päringul ka korrelatsiooni-ID;
  // API-DeviceUid lisab Grayjay autentimine (authentication.domainHeadersToFind),
  // et see vastaks selle login-sessiooni uid küpsisele.
  "API-AppVersion": "d3dc66c",
  "API-CorrelationId": "client-go3-" + Date.now().toString(36)
};

var GO3_LICENSE_HEADERS = {
  "User-Agent": GO3_UA,
  "Accept": "*/*",
  "Referer": "https://go3.ee/",
  "Origin": "https://go3.ee",
  "Content-Type": "application/octet-stream"
};

source.enable = function (conf, settings, savedState) {};

// --- Autentimisega HTTP-klient + Go3 sessiooni pikendus ---
// Grayjay hoiab login'i hetkel püütud küpsiseid ja plugin'i uuesti laadimisel
// taandub mällu salvestatud uuendused login-aegsele seisu. Go3 veebileht
// uuendab lühiealist sessiooni PUT /api/subscribers/httpsession kaudu
// (refresh_token küpsisest); päringul on samad lang/tenant/platvorm parameetrid
// ja API-CorrelationId päis nagu veebilehe apiAdapter-il. Teeme sama: oma
// auth-klient (http.newClient, kui olemas) ja httpsession PUT enne autentitud
// päringuid.
var go3AuthClient = null;
var go3SessionRefreshAt = 0;
var GO3_SESSION_REFRESH_MS = 10 * 60 * 1000;
var GO3_SESSION_URL = GO3_BASE +
  "/api/subscribers/httpsession?platform=BROWSER&lang=ET&tenant=OM_EE";

function go3RefreshSession() {
  try {
    var resp = null;
    if (go3AuthClient) {
      resp = go3AuthClient.request("PUT", GO3_SESSION_URL, GO3_API_HEADERS);
    } else if (typeof http.request === "function") {
      resp = http.request("PUT", GO3_SESSION_URL, GO3_API_HEADERS, true);
    } else {
      return false;
    }
    var ok = !!(resp && (resp.isOk || (resp.code >= 200 && resp.code < 300)));
    if (!ok) return false;
    var nowMs = Date.now();
    go3SessionRefreshAt = nowMs + GO3_SESSION_REFRESH_MS;
    try {
      // Go3 veebileht uuendab sessiooni poole kehtivusaja peal:
      // PUT vastus sisaldab { now, till } (ms või s).
      var j = JSON.parse(resp.body || "null");
      if (j && typeof j.now === "number" && typeof j.till === "number" && j.till > j.now) {
        var n = j.now, t = j.till;
        if (t < 1e12) { n *= 1000; t *= 1000; }
        var half = Math.floor((t - n) / 2);
        if (half >= 60000) go3SessionRefreshAt = nowMs + half;
      }
    } catch (e) {}
    return true;
  } catch (e) { return false; }
}

function go3GetAuthClient() {
  if (go3AuthClient) {
    if (Date.now() >= go3SessionRefreshAt) go3RefreshSession();
    return go3AuthClient;
  }
  if (typeof http.newClient !== "function") return null;
  try {
    go3AuthClient = http.newClient(true);
  } catch (e) { go3AuthClient = null; return null; }
  go3RefreshSession();
  return go3AuthClient;
}

function go3RawGet(url, wantAuth) {
  if (wantAuth) {
    var cl = go3GetAuthClient();
    return cl ? cl.GET(url, GO3_API_HEADERS) : http.GET(url, GO3_API_HEADERS, true, false);
  }
  return http.GET(url, GO3_API_HEADERS, false, false);
}

function go3FullUrl(url) {
  var s = String(url || "");
  if (s.indexOf("https://") === 0 || s.indexOf("http://") === 0) return s;
  if (s.indexOf("//") === 0) return "https:" + s;
  if (s.indexOf("/") === 0) return GO3_BASE + s;
  return GO3_BASE + "/" + s;
}

function go3AbsImage(url) {
  var s = String(url || "");
  if (!s) return "";
  if (s.indexOf("//") === 0) return "https:" + s;
  return s;
}

function go3RequestJson(path, useAuth) {
  var url = path.indexOf("http") === 0 ? path : GO3_BASE + path;
  var wantAuth = useAuth !== false;
  var resp = null;
  try {
    resp = go3RawGet(url, wantAuth);
    // Aegunud Go3 sessioon annab 403/401: pikenda sessiooni ja korda päringut
    // (sama teeb Go3 veebileht ise enne autentitud API-kutseid).
    if (wantAuth && resp && !resp.isOk && (resp.code === 403 || resp.code === 401)) {
      if (go3RefreshSession()) resp = go3RawGet(url, wantAuth);
    }
  } catch (e) {
    return { ok: false, code: 0, json: null, error: String(e) };
  }
  if (!resp) return { ok: false, code: 0, json: null, body: "" };
  if (!resp.isOk) return { ok: false, code: resp.code, json: null, body: resp.body || "" };
  try {
    return { ok: true, code: resp.code, json: JSON.parse(resp.body || "null"), body: resp.body || "" };
  } catch (e) {
    return { ok: false, code: resp.code, json: null, error: "JSON parse: " + e };
  }
}

function go3ImageFromList(list) {
  if (!list || !list.length) return "";
  for (var i = 0; i < list.length; i++) {
    var img = list[i];
    if (!img) continue;
    var u = img.mainUrl || img.url || img.miniUrl || "";
    if (u) return go3AbsImage(u);
  }
  return "";
}

function go3PickImage(item) {
  if (!item) return "";
  var maps = [item.images, item.artworks, item.logo && item.logo.images];
  var keys = ["16x9", "main", "pc", "android_tv", "3x4", "1x1", "vertical"];
  for (var m = 0; m < maps.length; m++) {
    var map = maps[m];
    if (!map) continue;
    for (var k = 0; k < keys.length; k++) {
      var u = go3ImageFromList(map[keys[k]]);
      if (u) return u;
    }
  }
  return "";
}

function go3Date(value) {
  if (value) {
    var t = Date.parse(value);
    if (!isNaN(t)) return Math.floor(t / 1000);
  }
  return Math.floor(Date.now() / 1000);
}

function go3StripHtml(text) {
  if (!text) return "";
  return String(text).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function go3ParseUrl(url) {
  var s = String(url || "");
  if (s.indexOf("go3.ee") === -1) return null;
  var m = s.match(/([^\/?#]+),(live|vod|episode|clip|serial|movie|programme|catchup)-(\d+)/i);
  if (!m) return null;
  var kind = m[2].toLowerCase();
  if (kind === "movie") kind = "vod";
  return {
    slug: m[1],
    kind: kind,
    id: m[3],
    isChannel: /\/channel\//i.test(s)
  };
}

function go3WatchUrl(kind, slug, id) {
  var k = String(kind || "").toLowerCase();
  if (k === "live") return GO3_BASE + "/watch/" + slug + ",live-" + id;
  if (k === "serial") return GO3_BASE + "/series/" + slug + ",serial-" + id;
  if (k === "movie") k = "vod";
  if (k === "programme") k = "episode";
  return GO3_BASE + "/watch/" + slug + "," + k + "-" + id;
}

function go3ChannelUrl(slug, id) {
  return GO3_BASE + "/channel/" + (slug || ("live-" + id)) + ",live-" + id;
}

function go3QueryParam(url, name) {
  var s = String(url || "");
  var qi = s.indexOf("?");
  if (qi === -1) return "";
  var q = s.substring(qi + 1).split("#")[0];
  var parts = q.split("&");
  for (var i = 0; i < parts.length; i++) {
    var eq = parts[i].indexOf("=");
    if (eq <= 0) continue;
    if (parts[i].substring(0, eq) === name) {
      try { return decodeURIComponent(parts[i].substring(eq + 1).replace(/\+/g, " ")); }
      catch (e) { return parts[i].substring(eq + 1); }
    }
  }
  return "";
}

function go3ItemUrl(item) {
  var type = String((item && item.type) || "").toUpperCase();
  var id = String(item.id);
  var slug = item.slug || ("item-" + id);
  if (type === "LIVE") return go3WatchUrl("live", slug, id);
  if (type === "SERIAL") return go3WatchUrl("serial", slug, id);
  if (type === "EPISODE") return go3WatchUrl("episode", slug, id);
  if (type === "CLIP") return go3WatchUrl("clip", slug, id);
  return go3WatchUrl("vod", slug, id);
}

function go3MakeVideo(item, opts) {
  opts = opts || {};
  var type = String((item && item.type) || opts.type || "").toUpperCase();
  var id = String(item.id);
  var url = opts.url || go3ItemUrl(item);
  var title = opts.title || item.title || item.fullTitle || item.name || ("Go3 " + id);
  var thumb = opts.thumbnail || go3PickImage(item);
  var authorName = opts.authorName || "Go3";
  var authorUrl = opts.authorUrl || GO3_BASE + "/";
  var authorId = opts.authorId || "go3";
  var authorThumb = opts.authorThumbnail || GO3_BASE + "/";
  var isLive = opts.isLive || type === "LIVE";
  return new PlatformVideo({
    id: new PlatformID("Go3", type.toLowerCase() + "_" + id, GO3_PLUGIN_ID),
    name: title,
    thumbnails: new Thumbnails(thumb ? [new Thumbnail(thumb, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Go3", authorId, GO3_PLUGIN_ID),
      authorName,
      authorUrl,
      authorThumb
    ),
    uploadDate: isLive ? Math.floor(Date.now() / 1000) : go3Date(item.since || item.createdAt || item.modifiedAt),
    duration: Number(item.duration || 0) || 0,
    viewCount: 0,
    url: url,
    isLive: isLive
  });
}

// --- OTSEKANALID (Go3 Go = freemium kanalid) + EPG ---
function go3Pad2(n) {
  n = String(n);
  return n.length < 2 ? "0" + n : n;
}

function go3LocalTime(iso) {
  var d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return go3Pad2(d.getHours()) + ":" + go3Pad2(d.getMinutes());
}

function go3LocalDateTime(iso) {
  var d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return go3Pad2(d.getDate()) + "." + go3Pad2(d.getMonth() + 1) + " " + go3LocalTime(iso);
}

function go3FormatLocalApiTime(d) {
  var y = d.getFullYear();
  var mo = go3Pad2(d.getMonth() + 1);
  var da = go3Pad2(d.getDate());
  var hh = go3Pad2(d.getHours());
  var mm = go3Pad2(d.getMinutes());
  var off = -d.getTimezoneOffset();
  var sign = off >= 0 ? "+" : "-";
  var a = Math.abs(off);
  return y + "-" + mo + "-" + da + "T" + hh + ":" + mm + sign + go3Pad2(Math.floor(a / 60)) + go3Pad2(a % 60);
}

function go3FetchProgrammesOnce(ids, sinceDate, tillDate) {
  var qs = "";
  for (var i = 0; i < ids.length; i++) {
    qs += (qs ? "&" : "") + "liveId[]=" + encodeURIComponent(String(ids[i]));
  }
  var path = "/api/products/lives/programmes?" + qs +
    "&since=" + encodeURIComponent(go3FormatLocalApiTime(sinceDate)) +
    "&till=" + encodeURIComponent(go3FormatLocalApiTime(tillDate)) +
    "&platform=BROWSER&lang=ET&tenant=OM_EE";
  var res = go3RequestJson(path, false);
  if (!res.ok || !res.json || !res.json.length) return [];
  return res.json;
}

function go3FetchProgrammesRange(ids, sinceDate, tillDate) {
  var map = {};
  if (!ids || !ids.length) return map;
  var start = sinceDate.getTime();
  var endAll = tillDate.getTime();
  // Go3 EPG API lubab korraga kuni ~24h vahemikku; küsi 7 päeva 24h tükkidena.
  var step = 24 * 3600 * 1000;
  var seen = {};
  while (start < endAll) {
    var end = Math.min(start + step, endAll);
    var arr = go3FetchProgrammesOnce(ids, new Date(start), new Date(end));
    for (var j = 0; j < arr.length; j++) {
      var p = arr[j];
      if (!p) continue;
      var cid = (p.live && p.live.id) ? String(p.live.id) : "";
      if (!cid) continue;
      var key = cid + ":" + (p.id || p.programRecordingId || (p.since + "|" + p.title));
      if (seen[key]) continue;
      seen[key] = true;
      if (!map[cid]) map[cid] = [];
      map[cid].push(p);
    }
    start = end;
  }
  for (var k in map) {
    if (!map.hasOwnProperty(k)) continue;
    map[k].sort(function (a, b) {
      return Date.parse(a.since || 0) - Date.parse(b.since || 0);
    });
  }
  return map;
}

function go3FetchProgrammes(ids) {
  var now = Date.now();
  return go3FetchProgrammesRange(ids, new Date(now - 2 * 3600 * 1000), new Date(now + 4 * 3600 * 1000));
}

function go3CurrentProgramme(list, nowMs) {
  if (!list || !list.length) return null;
  if (!nowMs) nowMs = Date.now();
  for (var i = 0; i < list.length; i++) {
    var s = Date.parse(list[i].since || "");
    var e = Date.parse(list[i].till || "");
    if (!isNaN(s) && !isNaN(e) && s <= nowMs && nowMs < e) return list[i];
  }
  return null;
}

function go3NextProgrammes(list, nowMs, max) {
  if (!list || !list.length) return [];
  if (!nowMs) nowMs = Date.now();
  var out = [];
  for (var i = 0; i < list.length && out.length < (max || 3); i++) {
    var s = Date.parse(list[i].since || "");
    if (!isNaN(s) && s > nowMs) out.push(list[i]);
  }
  return out;
}

function go3FetchLiveChannels() {
  var res = go3RequestJson("/api/products/lives?platform=BROWSER&lang=ET&tenant=OM_EE", false);
  if (!res.ok || !res.json || !res.json.length) return [];
  var raw = [];
  var ids = [];
  for (var i = 0; i < res.json.length; i++) {
    var ch = res.json[i];
    if (!ch || !ch.id || ch.active === false) continue;
    if (!ch.freemium) continue;
    raw.push({ ch: ch, order: i });
    ids.push(ch.id);
  }
  var epg = go3FetchProgrammes(ids);
  var nowMs = Date.now();
  var list = [];
  for (var j = 0; j < raw.length; j++) {
    var c = raw[j].ch;
    var progs = epg[String(c.id)] || [];
    var cur = go3CurrentProgramme(progs, nowMs);
    var title = c.title || ("Kanal " + c.id);
    if (cur && cur.title) title += " — " + cur.title;
    var thumb = (cur && go3PickImage(cur)) || go3PickImage(c);
    var video = go3MakeVideo({
      id: c.id,
      type: "LIVE",
      title: title,
      slug: c.slug || ("live-" + c.id),
      images: c.images,
      artworks: c.artworks,
      since: c.since
    }, {
      isLive: true,
      title: title,
      thumbnail: thumb,
      authorName: c.title || "Go3",
      authorUrl: go3ChannelUrl(c.slug, c.id),
      authorThumbnail: go3PickImage(c) || GO3_BASE + "/",
      authorId: "channel_" + c.id
    });
    list.push({ rank: Number(c.rank || 9999), order: raw[j].order, video: video });
  }
  list.sort(function (a, b) {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.order - b.order;
  });
  var out = [];
  for (var k = 0; k < list.length; k++) out.push(list[k].video);
  return out;
}

// --- JÄRELVAAATAV SAADE OTSINGUTULEMUSEST ---
// Go3 otsing tagastab ka PROGRAMME kirjeid (eetris olnud saated), aga sageli
// mitte-freemium kanalivariandi (nt "TV6 EE" id 4298785) programRecordingId-ga,
// mis Go3 Go paketis 403 ITEM_NOT_PAID annab. Seetõttu otsime kanali
// freemium-vaste (sama slug/pealkiri, nt "TV6" id 11693243) ja selle EPG-st
// õige programRecordingId, mis on Go3 Go-s mängitav.
var go3LiveChannelsCache = null;
var go3EpgDayCache = {};

function go3GetLiveChannels() {
  if (go3LiveChannelsCache) return go3LiveChannelsCache;
  var res = go3RequestJson("/api/products/lives?platform=BROWSER&lang=ET&tenant=OM_EE", false);
  go3LiveChannelsCache = (res.ok && res.json && res.json.length) ? res.json : [];
  return go3LiveChannelsCache;
}

function go3NormChannelTitle(t) {
  return String(t || "").toLowerCase().replace(/\s+ee$/, "").replace(/\s+/g, " ").trim();
}

function go3FindFreemiumChannel(live) {
  if (!live) return null;
  var channels = go3GetLiveChannels();
  var i, c;
  for (i = 0; i < channels.length; i++) {
    c = channels[i];
    if (!c || c.active === false || !c.freemium) continue;
    if (String(c.id) === String(live.id)) return c;
  }
  var wantSlug = String(live.slug || "").toLowerCase();
  var wantTitle = go3NormChannelTitle(live.title);
  var slugMatch = null;
  for (i = 0; i < channels.length; i++) {
    c = channels[i];
    if (!c || c.active === false || !c.freemium) continue;
    if (String(c.slug || "").toLowerCase() !== wantSlug) continue;
    if (go3NormChannelTitle(c.title) === wantTitle) return c;
    if (!slugMatch) slugMatch = c;
  }
  return slugMatch;
}

function go3FindFreemiumProgramme(item, channel) {
  if (!item || !channel || !item.since) return null;
  var s = Date.parse(item.since);
  if (isNaN(s)) return null;
  var d = new Date(s);
  var y = d.getFullYear(), mo = d.getMonth(), da = d.getDate();
  var key = String(channel.id) + ":" + y + "-" + mo + "-" + da;
  var list = go3EpgDayCache[key];
  if (!list) {
    var dayStart = new Date(y, mo, da, 0, 0, 0);
    var dayEnd = new Date(y, mo, da, 23, 59, 0);
    list = go3FetchProgrammesOnce([channel.id], dayStart, dayEnd);
    go3EpgDayCache[key] = list || [];
  }
  var title = String(item.title || "");
  var fallback = null;
  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    if (!p || !p.programRecordingId) continue;
    if (Date.parse(p.since || "") !== s) continue;
    if (!title || p.title === title) return p;
    if (!fallback) fallback = p;
  }
  return fallback;
}

function go3CatchupVideoFromProgramme(p, fallbackChannel) {
  if (!p || !p.programRecordingId) return null;
  var nowMs = Date.now();
  var s = Date.parse(p.since || "");
  var e = Date.parse(p.till || "");
  if (isNaN(s) || isNaN(e) || e > nowMs) return null;
  if (p.available === false) return null;
  if (p.catchupTill) {
    var cu = Date.parse(p.catchupTill);
    if (!isNaN(cu) && cu <= nowMs) return null;
  }
  var live = p.live || {};
  var channelId = live.id || (fallbackChannel && fallbackChannel.id) || "";
  var channelTitle = live.title || (fallbackChannel && fallbackChannel.title) || "Go3";
  var channelSlug = live.slug || (fallbackChannel && fallbackChannel.slug) || "";
  var dur = Math.max(0, Math.round((e - s) / 1000));
  var ptitle = p.title || "Go3 saade";
  var img = go3PickImage(p) || "";
  var url = GO3_BASE + "/watch/" + encodeURIComponent(p.slug || ("saade-" + p.id)) +
    ",catchup-" + encodeURIComponent(String(p.programRecordingId)) +
    "?t=" + encodeURIComponent(ptitle) +
    "&d=" + dur +
    "&s=" + encodeURIComponent(p.since || "") +
    "&ch=" + encodeURIComponent(channelTitle) +
    "&cid=" + encodeURIComponent(String(channelId)) +
    "&cslug=" + encodeURIComponent(channelSlug) +
    "&img=" + encodeURIComponent(img);
  return new PlatformVideo({
    id: new PlatformID("Go3", "catchup_" + p.programRecordingId, GO3_PLUGIN_ID),
    name: go3LocalDateTime(p.since) + " — " + ptitle,
    thumbnails: new Thumbnails(img ? [new Thumbnail(img, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Go3", channelId ? ("channel_" + channelId) : "go3", GO3_PLUGIN_ID),
      channelTitle,
      channelId ? go3ChannelUrl(channelSlug, channelId) : GO3_BASE + "/",
      GO3_BASE + "/"
    ),
    uploadDate: Math.floor(s / 1000),
    duration: dur,
    viewCount: 0,
    url: url,
    isLive: false
  });
}

// --- VÄRSKED TASUTA VOD-ID (Go3 Go) ---
function go3FetchRecentFree(limit) {
  var res = go3RequestJson("/api/products/vods/filtering?platform=BROWSER&lang=ET&tenant=OM_EE", true);
  if (!res.ok || !res.json) return [];
  var items = res.json.items || [];
  var out = [];
  var seen = {};
  for (var i = 0; i < items.length && out.length < (limit || 30); i++) {
    var it = items[i];
    if (!it || !it.id || it.active === false) continue;
    var type = String(it.type || "").toUpperCase();
    if (type !== "VOD" && type !== "EPISODE" && type !== "CLIP") continue;
    if (it.payable === true) continue;
    var key = type + ":" + it.id;
    if (seen[key]) continue;
    seen[key] = true;
    out.push(go3MakeVideo(it));
  }
  return out;
}

source.getSearchCapabilities = function () {
  return {
    types: [Type.Feed.Mixed],
    sorts: [Type.Order.Chronological],
    filters: []
  };
};

source.searchSuggestions = function (query) {
  return [];
};

source.getHome = function () {
  var results = [];
  try {
    results = results.concat(go3FetchLiveChannels());
  } catch (e) {}
  return new VideoPager(results, false, {}, function () {
    return new VideoPager([], false, {});
  });
};

source.search = function (query, type, order, filters) {
  var q = query ? String(query).trim() : "";
  if (!q) return new VideoPager([], false, {});
  var res = go3RequestJson(
    "/api/items/search?keyword=" + encodeURIComponent(q) + "&platform=BROWSER&lang=ET&tenant=OM_EE",
    true
  );
  if (!res.ok || !res.json) return new VideoPager([], false, {});
  var items = res.json.items || [];
  var results = [];
  var seen = {};
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it || !it.id) continue;
    var t = String(it.type || "").toUpperCase();
    if (t === "PROGRAMME") {
      // Otsinguindeksis on eetris olnud saated active=false (arhiivikirjed),
      // kuid järelvaatamine toimib programRecordingId + catchupTill järgi.
      if (!it.programRecordingId) continue;
      var itEnd = Date.parse(it.till || "");
      if (!isNaN(itEnd) && itEnd > Date.now()) continue;
      if (it.catchupTill) {
        var itCatchupTill = Date.parse(it.catchupTill);
        if (!isNaN(itCatchupTill) && itCatchupTill <= Date.now()) continue;
      }
      var freeChannel = go3FindFreemiumChannel(it.live);
      if (!freeChannel) continue;
      var playable = it;
      if (String((it.live && it.live.id) || "") !== String(freeChannel.id)) {
        playable = go3FindFreemiumProgramme(it, freeChannel);
        if (!playable) continue;
      }
      var pkey = "catchup:" + playable.programRecordingId;
      if (seen[pkey]) continue;
      var catchupVideo = go3CatchupVideoFromProgramme(playable, freeChannel);
      if (!catchupVideo) continue;
      seen[pkey] = true;
      results.push(catchupVideo);
      continue;
    }
    if (it.active === false) continue;
    if (t !== "VOD" && t !== "EPISODE" && t !== "SERIAL" && t !== "CLIP") continue;
    if (it.payable === true) continue;
    var key = t + ":" + it.id;
    if (seen[key]) continue;
    seen[key] = true;
    results.push(go3MakeVideo(it));
  }
  return new VideoPager(results, false, {}, function () {
    return new VideoPager([], false, {});
  });
};

// --- SARJAD + GO3 KANALITE JÄRELVaatAMINE (7 päeva) ---
function go3IsChannelInfo(info) {
  return !!(info && (info.kind === "serial" || (info.kind === "live" && info.isChannel)));
}

source.isChannelUrl = function (url) {
  return go3IsChannelInfo(go3ParseUrl(url));
};

source.getChannel = function (url) {
  var info = go3ParseUrl(url);
  if (!go3IsChannelInfo(info)) throw new ScriptException("Vigane Go3 kanali URL");
  if (info.kind === "live") {
    var liveRes = go3RequestJson("/api/products/lives/" + info.id + "?platform=BROWSER&lang=ET&tenant=OM_EE", false);
    if (!liveRes.ok || !liveRes.json) {
      throw new ScriptException("Go3 kanali andmete laadimine ebaõnnestus (HTTP " + liveRes.code + ")");
    }
    var ch = liveRes.json;
    var chThumb = go3PickImage(ch) || GO3_BASE;
    return new PlatformChannel({
      id: new PlatformID("Go3", "channel_" + info.id, GO3_PLUGIN_ID),
      name: ch.title || info.slug || "Go3 kanal",
      thumbnail: chThumb,
      banner: chThumb,
      subscribers: 0,
      description: "Go3 otsekanal ja viimase 7 päeva järelvaatamine.",
      url: url,
      links: {}
    });
  }
  var res = go3RequestJson("/api/products/vods/serials/" + info.id + "?platform=BROWSER&lang=ET&tenant=OM_EE", true);
  if (!res.ok || !res.json) {
    throw new ScriptException("Go3 sarja andmete laadimine ebaõnnestus (HTTP " + res.code + ")");
  }
  var json = res.json;
  var thumb = go3PickImage(json) || GO3_BASE;
  return new PlatformChannel({
    id: new PlatformID("Go3", "serial_" + info.id, GO3_PLUGIN_ID),
    name: json.title || "Go3 sari",
    thumbnail: thumb,
    banner: thumb,
    subscribers: 0,
    description: go3StripHtml(json.lead || json.description || ""),
    url: url,
    links: {}
  });
};

function go3SeasonPager(serialId, serialTitle, seasons, seasonIndex) {
  if (!seasons || seasonIndex >= seasons.length) {
    return new VideoPager([], false, {});
  }
  var season = seasons[seasonIndex] || {};
  var seasonDisplay = season.display || season.number || (seasonIndex + 1);
  var res = go3RequestJson(
    "/api/products/vods/serials/" + serialId + "/seasons/" + season.id + "/episodes?platform=BROWSER&lang=ET&tenant=OM_EE",
    true
  );
  var eps = (res.ok && res.json && res.json.length) ? res.json : [];
  var videos = [];
  for (var i = 0; i < eps.length; i++) {
    var ep = eps[i];
    if (!ep || !ep.id) continue;
    if (ep.payable === true) continue;
    var epNum = ep.episode || ep.episodeNumber || (i + 1);
    var baseTitle = ep.title || ("Osa " + epNum);
    var title = baseTitle;
    if (serialTitle && baseTitle.toLowerCase().indexOf(serialTitle.toLowerCase()) === -1) {
      title = serialTitle + " — S" + seasonDisplay + "E" + epNum + " — " + baseTitle;
    } else {
      title = baseTitle + " — S" + seasonDisplay + "E" + epNum;
    }
    videos.push(go3MakeVideo({
      id: ep.id,
      type: "EPISODE",
      title: title,
      slug: ep.slug || ("osa-" + epNum),
      images: ep.images,
      artworks: ep.artworks,
      duration: ep.duration,
      since: ep.since
    }, {
      title: title,
      authorName: serialTitle || "Go3",
      authorUrl: GO3_BASE + "/series/serial,serial-" + String(serialId)
    }));
  }
  var nextIndex = seasonIndex + 1;
  var pager = new VideoPager(videos, nextIndex < seasons.length, { seasonIndex: nextIndex });
  pager.nextPage = function () {
    return go3SeasonPager(serialId, serialTitle, seasons, nextIndex);
  };
  return pager;
}

function go3CatchupPager(channelId, channelTitle, channelSlug, channelThumb) {
  var nowMs = Date.now();
  var since = new Date(nowMs - 7 * 24 * 3600 * 1000);
  var till = new Date(nowMs);
  var epg = go3FetchProgrammesRange([channelId], since, till);
  var progs = epg[String(channelId)] || [];
  var videos = [];
  for (var i = progs.length - 1; i >= 0 && videos.length < 240; i--) {
    var p = progs[i];
    if (!p || !p.programRecordingId) continue;
    var s = Date.parse(p.since || "");
    var e = Date.parse(p.till || "");
    if (isNaN(s) || isNaN(e) || e > nowMs) continue;
    if (p.available === false) continue;
    if (p.catchupTill) {
      var cu = Date.parse(p.catchupTill);
      if (!isNaN(cu) && cu <= nowMs) continue;
    }
    var dur = Math.max(0, Math.round((e - s) / 1000));
    var ptitle = p.title || "Go3 saade";
    var img = go3PickImage(p) || channelThumb || "";
    var url = GO3_BASE + "/watch/" + encodeURIComponent(p.slug || ("saade-" + p.id)) +
      ",catchup-" + p.programRecordingId +
      "?t=" + encodeURIComponent(ptitle) +
      "&d=" + dur +
      "&s=" + encodeURIComponent(p.since || "") +
      "&ch=" + encodeURIComponent(channelTitle || "") +
      "&cid=" + encodeURIComponent(String(channelId)) +
      "&cslug=" + encodeURIComponent(channelSlug || "") +
      "&img=" + encodeURIComponent(img);
    videos.push(new PlatformVideo({
      id: new PlatformID("Go3", "catchup_" + p.programRecordingId, GO3_PLUGIN_ID),
      name: go3LocalDateTime(p.since) + " — " + ptitle,
      thumbnails: new Thumbnails(img ? [new Thumbnail(img, 720)] : []),
      author: new PlatformAuthorLink(
        new PlatformID("Go3", "channel_" + channelId, GO3_PLUGIN_ID),
        channelTitle || "Go3",
        go3ChannelUrl(channelSlug, channelId),
        channelThumb || GO3_BASE + "/"
      ),
      uploadDate: Math.floor(s / 1000),
      duration: dur,
      viewCount: 0,
      url: url,
      isLive: false
    }));
  }
  return new VideoPager(videos, false, {}, function () {
    return new VideoPager([], false, {});
  });
}

source.getChannelContents = function (url, type, order, filters) {
  var info = go3ParseUrl(url);
  if (info && info.kind === "live" && info.isChannel) {
    var liveRes = go3RequestJson("/api/products/lives/" + info.id + "?platform=BROWSER&lang=ET&tenant=OM_EE", false);
    var ch = (liveRes.ok && liveRes.json) ? liveRes.json : {};
    return go3CatchupPager(
      String(info.id),
      ch.title || info.slug || "Go3 kanal",
      info.slug || ch.slug || "",
      go3PickImage(ch) || ""
    );
  }
  if (!info || info.kind !== "serial") throw new ScriptException("Vigane Go3 sarja URL");
  var detail = go3RequestJson("/api/products/vods/serials/" + info.id + "?platform=BROWSER&lang=ET&tenant=OM_EE", true);
  var serialTitle = (detail.ok && detail.json && detail.json.title) ? detail.json.title : "Go3 sari";
  var seasonsRes = go3RequestJson(
    "/api/products/vods/serials/" + info.id + "/seasons?platform=BROWSER&lang=ET&tenant=OM_EE",
    true
  );
  var seasons = (seasonsRes.ok && seasonsRes.json && seasonsRes.json.length) ? seasonsRes.json : [];
  return go3SeasonPager(String(info.id), serialTitle, seasons, 0);
};

// --- MÄNGITAV SISU (otse + VOD/osa + järelvaatamine) ---
source.isContentDetailsUrl = function (url) {
  var info = go3ParseUrl(url);
  return !!(info && info.kind !== "serial" && !(info.kind === "live" && info.isChannel));
};

function go3BuildWidevineSource(dashUrl, licenseUrl, duration) {
  var licenseUri = go3FullUrl(licenseUrl);
  return new DashWidevineSource({
    name: "Go3 DASH Widevine",
    url: go3FullUrl(dashUrl),
    duration: duration || 0,
    licenseUri: licenseUri,
    getLicenseRequestExecutor: function () {
      return {
        executeRequest: function (licenseUrl, headers, method, licenseRequestData) {
          var resp = null;
          try {
            var cl2 = go3GetAuthClient();
            if (cl2) resp = cl2.POST(licenseUrl, licenseRequestData, GO3_LICENSE_HEADERS, true);
            else resp = http.POST(licenseUrl, licenseRequestData, GO3_LICENSE_HEADERS, true, true);
            if ((!resp || !resp.isOk) && go3RefreshSession()) {
              cl2 = go3GetAuthClient();
              if (cl2) resp = cl2.POST(licenseUrl, licenseRequestData, GO3_LICENSE_HEADERS, true);
              else resp = http.POST(licenseUrl, licenseRequestData, GO3_LICENSE_HEADERS, true, true);
            }
          } catch (e) {
            throw new ScriptException("Go3 DRM litsentsi päring ebaõnnestus: " + e);
          }
          if (!resp || !resp.isOk || !resp.body) {
            throw new ScriptException("Go3 DRM litsents ebaõnnestus (HTTP " + (resp ? resp.code : "puudub") + ")");
          }
          return resp.body;
        }
      };
    }
  });
}

function go3LoadStream(productId, videoType) {
  var cfgPath = "/api/products/" + productId + "/videos/player/configuration?platform=BROWSER&videoType=" +
    videoType + "&dai=true&firstInSession=true&lang=ET&tenant=OM_EE";
  var cfgRes = go3RequestJson(cfgPath, true);
  if (!cfgRes.ok || !cfgRes.json) {
    if (cfgRes.code === 403) {
      var errCode = "";
      try {
        var errJson = JSON.parse(cfgRes.body || "{}");
        errCode = errJson.code || errJson.id || "";
      } catch (e) {}
      if (errCode && errCode !== "ITEM_NOT_PAID") {
        throw new ScriptException("Go3 sessioon ei ole kehtiv või puudub juurdepääs (HTTP 403 " + errCode + "). Logi allikas uuesti sisse.");
      }
      var authDiag = "";
      try {
        var detRes = go3RequestJson("/api/subscribers/detail?platform=BROWSER&lang=ET&tenant=OM_EE", true);
        if (detRes.ok && detRes.json && detRes.json.id) {
          authDiag = " [Go3 auth OK, tier " + (detRes.json.tier || "?") +
            ", status " + (detRes.json.subscriberStatus || "?") + "]";
        } else {
          authDiag = " [Go3 auth puudub või ei kehti, detail HTTP " + detRes.code + "]";
        }
      } catch (e) {}
      throw new ScriptException("See sisu ei kuulu Go3 Go paketti või Go3 sessioon on aegunud (HTTP 403" +
        (errCode ? " " + errCode : "") + ")." + authDiag);
    }
    throw new ScriptException("Go3 voo konfiguratsioon ebaõnnestus (HTTP " + cfgRes.code + ").");
  }
  var playlistPath = cfgRes.json.playlistUrl ||
    ("/api/products/" + productId + "/videos/playlist?videoType=" + videoType + "&platform=BROWSER&lang=ET&tenant=OM_EE");
  var plRes = go3RequestJson(playlistPath, true);
  if (!plRes.ok || !plRes.json) {
    throw new ScriptException("Go3 esitusloendi laadimine ebaõnnestus (HTTP " + plRes.code + ").");
  }
  var playlist = plRes.json;
  var sources = playlist.sources || {};
  var dashList = sources.DASH || sources.DASH_HEVC || [];
  var dashUrl = (dashList.length && dashList[0].src) ? dashList[0].src : "";
  var drm = playlist.drm || {};
  var licenseUrl = (drm.WIDEVINE && drm.WIDEVINE.src) ? drm.WIDEVINE.src : "";
  if (!dashUrl || !licenseUrl) {
    throw new ScriptException("Go3 voog või Widevine litsentsi URL puudub.");
  }
  return { dashUrl: dashUrl, licenseUrl: licenseUrl, playlist: playlist };
}

function go3LiveDetails(info, url) {
  var detailRes = go3RequestJson("/api/products/lives/" + info.id + "?platform=BROWSER&lang=ET&tenant=OM_EE", true);
  var detail = (detailRes.ok && detailRes.json) ? detailRes.json : {};
  var stream = go3LoadStream(info.id, "LIVE");
  var epg = {};
  try {
    epg = go3FetchProgrammes([info.id]);
  } catch (e) {}
  var progs = epg[String(info.id)] || [];
  var nowMs = Date.now();
  var cur = go3CurrentProgramme(progs, nowMs);
  var nextList = go3NextProgrammes(progs, nowMs, 3);
  var baseTitle = detail.title || info.slug || "Go3 otse";
  var title = baseTitle + (cur && cur.title ? " — " + cur.title : "");
  var thumb = (cur && go3PickImage(cur)) || go3PickImage(detail) || "";
  var descParts = [];
  if (cur && cur.title) {
    descParts.push("Hetkel eetris: " + cur.title +
      (cur.since && cur.till ? " (" + go3LocalTime(cur.since) + "–" + go3LocalTime(cur.till) + ")" : ""));
    var curDesc = go3StripHtml(cur.description || cur.lead || "");
    if (curDesc) descParts.push(curDesc);
  }
  if (nextList.length) {
    var rows = [];
    for (var i = 0; i < nextList.length; i++) {
      rows.push(go3LocalTime(nextList[i].since) + " — " + (nextList[i].title || ""));
    }
    descParts.push("Järgmised saated:\n" + rows.join("\n"));
  }
  descParts.push("7 päeva järelvaatamine: puuduta kanali nime \"" + baseTitle + "\".");
  var description = descParts.join("\n\n") ||
    go3StripHtml(detail.description || detail.lead || "") || "Go3 otsekanal.";
  var widevine = go3BuildWidevineSource(stream.dashUrl, stream.licenseUrl, 0);
  return new PlatformVideoDetails({
    id: new PlatformID("Go3", "live_" + info.id, GO3_PLUGIN_ID),
    name: title,
    thumbnails: new Thumbnails(thumb ? [new Thumbnail(thumb, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Go3", "channel_" + info.id, GO3_PLUGIN_ID),
      baseTitle,
      go3ChannelUrl(info.slug, info.id),
      go3PickImage(detail) || GO3_BASE + "/"
    ),
    uploadDate: Math.floor(Date.now() / 1000),
    duration: 0,
    viewCount: 0,
    url: url,
    isLive: true,
    description: description,
    video: new VideoSourceDescriptor([widevine])
  });
}

function go3VodDetails(info, url) {
  var productRes = go3RequestJson("/api/products/vods/" + info.id + "?platform=BROWSER&lang=ET&tenant=OM_EE", true);
  if (!productRes.ok || !productRes.json) {
    throw new ScriptException("Go3 sisu andmete laadimine ebaõnnestus (HTTP " + productRes.code + ").");
  }
  var product = productRes.json;
  var stream = go3LoadStream(info.id, "MOVIE");
  var title = product.title || info.slug || ("Go3 " + info.id);
  var thumb = go3PickImage(product) || "";
  var description = go3StripHtml(product.description || product.lead || "");
  var duration = Number(product.duration || 0) || 0;
  var authorName = "Go3";
  var authorUrl = GO3_BASE + "/";
  if (product.serial && product.serial.title) {
    authorName = product.serial.title;
    if (product.serial.slug) {
      authorUrl = go3WatchUrl("serial", product.serial.slug, String(product.serial.id || ""));
    }
  }
  var widevine = go3BuildWidevineSource(stream.dashUrl, stream.licenseUrl, duration);
  return new PlatformVideoDetails({
    id: new PlatformID("Go3", String(info.kind || "vod") + "_" + info.id, GO3_PLUGIN_ID),
    name: title,
    thumbnails: new Thumbnails(thumb ? [new Thumbnail(thumb, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Go3", "go3", GO3_PLUGIN_ID),
      authorName,
      authorUrl,
      GO3_BASE + "/"
    ),
    uploadDate: go3Date(product.since || product.payableSince || product.createdAt),
    duration: duration,
    viewCount: 0,
    url: url,
    isLive: false,
    description: description,
    video: new VideoSourceDescriptor([widevine])
  });
}

function go3SerialFirstEpisodeDetails(info, url) {
  var detailRes = go3RequestJson("/api/products/vods/serials/" + info.id + "?platform=BROWSER&lang=ET&tenant=OM_EE", true);
  var seasonsRes = go3RequestJson(
    "/api/products/vods/serials/" + info.id + "/seasons?platform=BROWSER&lang=ET&tenant=OM_EE",
    true
  );
  var seasons = (seasonsRes.ok && seasonsRes.json && seasonsRes.json.length) ? seasonsRes.json : [];
  for (var s = 0; s < seasons.length; s++) {
    var season = seasons[s];
    if (!season || !season.id) continue;
    var epsRes = go3RequestJson(
      "/api/products/vods/serials/" + info.id + "/seasons/" + season.id + "/episodes?platform=BROWSER&lang=ET&tenant=OM_EE",
      true
    );
    var eps = (epsRes.ok && epsRes.json && epsRes.json.length) ? epsRes.json : [];
    for (var e = 0; e < eps.length; e++) {
      var ep = eps[e];
      if (!ep || !ep.id || ep.payable === true) continue;
      var watchUrl = go3WatchUrl("episode", ep.slug || ("osa-" + (ep.episode || (e + 1))), String(ep.id));
      return go3VodDetails({ slug: ep.slug || "", kind: "episode", id: String(ep.id) }, watchUrl);
    }
  }
  throw new ScriptException("Sellel Go3 sarjal pole saadaolevaid osi.");
}

function go3CatchupDetails(info, url) {
  var recId = String(info.id);
  var stream = go3LoadStream(recId, "CATCHUP");
  var title = go3QueryParam(url, "t") || info.slug || "Go3 järelvaatamine";
  var dur = Number(go3QueryParam(url, "d") || 0) || 0;
  var since = go3QueryParam(url, "s") || "";
  var channelTitle = go3QueryParam(url, "ch") || "Go3";
  var channelId = go3QueryParam(url, "cid") || "";
  var channelSlug = go3QueryParam(url, "cslug") || "";
  var thumb = go3QueryParam(url, "img") || "";
  var authorUrl = channelId ? go3ChannelUrl(channelSlug, channelId) : GO3_BASE + "/";
  var widevine = go3BuildWidevineSource(stream.dashUrl, stream.licenseUrl, dur);
  var desc = channelTitle + (since ? " — järelvaatamine (" + go3LocalDateTime(since) + ")" : " — järelvaatamine");
  return new PlatformVideoDetails({
    id: new PlatformID("Go3", "catchup_" + recId, GO3_PLUGIN_ID),
    name: title,
    thumbnails: new Thumbnails(thumb ? [new Thumbnail(thumb, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Go3", channelId ? "channel_" + channelId : "go3", GO3_PLUGIN_ID),
      channelTitle,
      authorUrl,
      thumb || GO3_BASE + "/"
    ),
    uploadDate: since ? go3Date(since) : Math.floor(Date.now() / 1000),
    duration: dur,
    viewCount: 0,
    url: url,
    isLive: false,
    description: desc,
    video: new VideoSourceDescriptor([widevine])
  });
}

source.getContentDetails = function (url) {
  var info = go3ParseUrl(url);
  if (!info) throw new ScriptException("Vigane Go3 URL");
  if (info.kind === "serial") return go3SerialFirstEpisodeDetails(info, url);
  if (info.kind === "live") return go3LiveDetails(info, url);
  if (info.kind === "catchup") return go3CatchupDetails(info, url);
  if (info.kind === "programme") {
    throw new ScriptException("Go3 järelvaadatav saade pole selles pluginas veel toetatud.");
  }
  return go3VodDetails(info, url);
};

}

var subA = {};
createJupiterDroneSource(subA);
var subB = {};
createDuoplaySource(subB);
var subC = {};
createGo3Source(subC);

function emptyPager() {
  return { results: [], hasMore: false, nextPage: function () { return emptyPager(); } };
}

function pagerResults(pager) {
  return (pager && pager.results) ? pager.results : [];
}

function callSubPagerNext(pager) {
  try { return pager.nextPage(); } catch (e) { return emptyPager(); }
}

function makeMergedPager(pagerA, pagerB, pagerC, mode, query, pageA, pageB, pageC) {
  // Avalehel näita kõiki otsekanaleid (Go3 + ERR) kõige üleval ja alles
  // siis ülejäänud VOD/sisulist (Go3 oma esimesena).
  var results;
  if (mode === "home") {
    var all = pagerResults(pagerC).concat(pagerResults(pagerA)).concat(pagerResults(pagerB));
    var live = [];
    var other = [];
    for (var li = 0; li < all.length; li++) {
      if (all[li] && all[li].isLive) live.push(all[li]);
      else other.push(all[li]);
    }
    results = live.concat(other);
  } else {
    results = pagerResults(pagerA).concat(pagerResults(pagerB)).concat(pagerResults(pagerC));
  }
  var hasMore = !!((pagerA && pagerA.hasMore) || (pagerB && pagerB.hasMore) || (pagerC && pagerC.hasMore));
  var merged = new VideoPager(results, hasMore, {});
  merged.nextPage = function () {
    var nextA = emptyPager();
    var nextB = emptyPager();
    var nextC = emptyPager();
    var npA = pageA;
    var npB = pageB;
    var npC = pageC;
    var q = mode === "home" ? "" : query;
    if (pagerA && pagerA.hasMore) {
      npA = pageA + 1;
      if (subA._jupCreateSearchPager) {
        nextA = subA._jupCreateSearchPager(q, npA);
      } else {
        nextA = callSubPagerNext(pagerA);
      }
    }
    if (pagerB && pagerB.hasMore) {
      npB = pageB + 1;
      if (subB._duoCreateTiguPager) {
        nextB = subB._duoCreateTiguPager(q, npB);
      } else {
        nextB = callSubPagerNext(pagerB);
      }
    }
    if (pagerC && pagerC.hasMore) {
      npC = pageC + 1;
      if (subC._go3CreateSearchPager) {
        nextC = subC._go3CreateSearchPager(q, npC);
      } else {
        nextC = callSubPagerNext(pagerC);
      }
    }
    return makeMergedPager(nextA, nextB, nextC, mode, query, npA, npB, npC);
  };
  return merged;
}

function subIsChannelUrl(sub, url) {
  try { return !!(sub.isChannelUrl && sub.isChannelUrl(url)); } catch (e) { return false; }
}

function subIsContentDetailsUrl(sub, url) {
  try { return !!(sub.isContentDetailsUrl && sub.isContentDetailsUrl(url)); } catch (e) { return false; }
}

source.enable = function (conf, settings, savedState) {
  try { if (subA.enable) subA.enable(conf, settings, savedState); } catch (e) {}
  try { if (subB.enable) subB.enable(conf, settings, savedState); } catch (e) {}
  try { if (subC.enable) subC.enable(conf, settings, savedState); } catch (e) {}
};

source.saveState = function () {
  try { if (subA.saveState) return subA.saveState(); } catch (e) {}
  return "";
};

source.getSearchCapabilities = function () {
  return {
    types: [Type.Feed.Mixed],
    sorts: [Type.Order.Chronological],
    filters: []
  };
};

source.searchSuggestions = function (query) {
  return [];
};

source.getHome = function () {
  var pagerA = emptyPager();
  var pagerB = emptyPager();
  var pagerC = emptyPager();
  try { if (subA.getHome) pagerA = subA.getHome(); } catch (e) {}
  try { if (subB.getHome) pagerB = subB.getHome(); } catch (e) {}
  try { if (subC.getHome) pagerC = subC.getHome(); } catch (e) {}
  return makeMergedPager(pagerA, pagerB, pagerC, "home", "", 1, 1, 1);
};

source.search = function (query, type, order, filters) {
  var pagerA = emptyPager();
  var pagerB = emptyPager();
  var pagerC = emptyPager();
  try { if (subA.search) pagerA = subA.search(query, type, order, filters); } catch (e) {}
  try { if (subB.search) pagerB = subB.search(query, type, order, filters); } catch (e) {}
  try { if (subC.search) pagerC = subC.search(query, type, order, filters); } catch (e) {}
  return makeMergedPager(pagerA, pagerB, pagerC, "search", query, 1, 1, 1);
};

source.isChannelUrl = function (url) {
  return subIsChannelUrl(subC, url) || subIsChannelUrl(subB, url) || subIsChannelUrl(subA, url);
};

source.getChannel = function (url) {
  if (subIsChannelUrl(subC, url) && subC.getChannel) return subC.getChannel(url);
  if (subIsChannelUrl(subB, url) && subB.getChannel) return subB.getChannel(url);
  return subA.getChannel(url);
};

source.getChannelContents = function (url, type, order, filters) {
  if (subIsChannelUrl(subC, url) && subC.getChannelContents) {
    return subC.getChannelContents(url, type, order, filters);
  }
  if (subIsChannelUrl(subB, url) && subB.getChannelContents) {
    return subB.getChannelContents(url, type, order, filters);
  }
  return subA.getChannelContents(url, type, order, filters);
};

source.isContentDetailsUrl = function (url) {
  return subIsContentDetailsUrl(subC, url) || subIsContentDetailsUrl(subB, url) || subIsContentDetailsUrl(subA, url);
};

source.getContentDetails = function (url) {
  if (subIsContentDetailsUrl(subC, url)) return subC.getContentDetails(url);
  if (subIsContentDetailsUrl(subB, url)) return subB.getContentDetails(url);
  return subA.getContentDetails(url);
};
