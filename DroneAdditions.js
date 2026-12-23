// Droonivideote lisad Jupiteri peale (väljavõte DroneScript.js-st; Jupiteri snapshoti asemel kasutatakse päris Jupiteri faile).
// See kood eeldab samas skoobis olevaid Jupiteri globaale (source, PLUGIN_ID, http, Platform*).
var DRONE_SERVER_URL = "https://youth-providers-improve-pleasant.trycloudflare.com";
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
