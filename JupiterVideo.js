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

