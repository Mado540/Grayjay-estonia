var PLUGIN_ID = "b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e";
var DRONE_SERVER_URL = "https://youth-providers-improve-pleasant.trycloudflare.com";
var DRONE_MEM_KEY = "";

// --- Jupiter baas (sisse liidetud snapshot, eval-it ei kasutata) ---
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
      video: new VideoSourceDescriptor([
        new HLSSource({
          name: "OTSE HLS",
          url: realStreamUrl,
          duration: 0,
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "Referer": "https://jupiter.err.ee/",
            "Origin": "https://jupiter.err.ee"
          }
        })
      ])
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
  if (!hlsUrl) {
    throw new ScriptException("Mängitavat videovoogu ei leitud.");
  }

  if (hlsUrl.indexOf("//") === 0) hlsUrl = "https:" + hlsUrl;

  var root = data.rootContent || main;
  var seriesId = String(root.id || main.id);
  var seriesTitle = root.heading || main.heading || "ERR Jupiter";
  var thumbUrl = extractErrPhoto(main) || extractErrPhoto(root);
  var duration = (media.mediaInfo && media.mediaInfo.duration) ? parseInt(media.mediaInfo.duration, 10) : 0;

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
    video: new VideoSourceDescriptor([
      new HLSSource({
        name: "HLS Auto",
        url: hlsUrl,
        duration: duration,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Referer": "https://err.ee"
        }
      })
    ])
  });
};
PLUGIN_ID = "b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e";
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
        container: isMov ? "video/quicktime" : "video/mp4",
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
