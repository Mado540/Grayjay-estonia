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
  // API-DeviceUid lisab Grayjay autentimine (authentication.domainHeadersToFind),
  // et see vastaks selle login-sessiooni uid küpsisele.
  "API-AppVersion": "d3dc66c"
};

var GO3_LICENSE_HEADERS = {
  "User-Agent": GO3_UA,
  "Accept": "*/*",
  "Referer": "https://go3.ee/",
  "Origin": "https://go3.ee",
  "Content-Type": "application/octet-stream"
};

source.enable = function (conf, settings, savedState) {};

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
  var resp = null;
  try {
    resp = http.GET(url, GO3_API_HEADERS, useAuth !== false, false);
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
  var m = s.match(/([^\/?#]+),(live|vod|episode|clip|serial|movie|programme)-(\d+)/i);
  if (!m) return null;
  var kind = m[2].toLowerCase();
  if (kind === "movie") kind = "vod";
  return { slug: m[1], kind: kind, id: m[3] };
}

function go3WatchUrl(kind, slug, id) {
  var k = String(kind || "").toLowerCase();
  if (k === "live") return GO3_BASE + "/watch/" + slug + ",live-" + id;
  if (k === "serial") return GO3_BASE + "/series/" + slug + ",serial-" + id;
  if (k === "movie") k = "vod";
  if (k === "programme") k = "episode";
  return GO3_BASE + "/watch/" + slug + "," + k + "-" + id;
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
  var thumb = go3PickImage(item);
  var authorName = opts.authorName || "Go3";
  var authorUrl = opts.authorUrl || GO3_BASE + "/";
  var isLive = opts.isLive || type === "LIVE";
  return new PlatformVideo({
    id: new PlatformID("Go3", type.toLowerCase() + "_" + id, GO3_PLUGIN_ID),
    name: title,
    thumbnails: new Thumbnails(thumb ? [new Thumbnail(thumb, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Go3", "go3", GO3_PLUGIN_ID),
      authorName,
      authorUrl,
      GO3_BASE + "/"
    ),
    uploadDate: isLive ? Math.floor(Date.now() / 1000) : go3Date(item.since || item.createdAt || item.modifiedAt),
    duration: Number(item.duration || 0) || 0,
    viewCount: 0,
    url: url,
    isLive: isLive
  });
}

// --- OTSEKANALID (Go3 Go = freemium kanalid) ---
function go3FetchLiveChannels() {
  var res = go3RequestJson("/api/products/lives?platform=BROWSER&lang=ET&tenant=OM_EE", false);
  if (!res.ok || !res.json || !res.json.length) return [];
  var list = [];
  for (var i = 0; i < res.json.length; i++) {
    var ch = res.json[i];
    if (!ch || !ch.id || ch.active === false) continue;
    if (!ch.freemium) continue;
    list.push({
      rank: Number(ch.rank || 9999),
      order: i,
      video: go3MakeVideo({
        id: ch.id,
        type: "LIVE",
        title: ch.title || ("Kanal " + ch.id),
        slug: ch.slug || ("live-" + ch.id),
        images: ch.images,
        artworks: ch.artworks,
        since: ch.since
      }, { isLive: true })
    });
  }
  list.sort(function (a, b) {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.order - b.order;
  });
  var out = [];
  for (var j = 0; j < list.length; j++) out.push(list[j].video);
  return out;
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
  try {
    results = results.concat(go3FetchRecentFree(24));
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
    if (!it || !it.id || it.active === false) continue;
    var t = String(it.type || "").toUpperCase();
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

// --- SARJAD (kanal + hooajad/osad) ---
source.isChannelUrl = function (url) {
  var info = go3ParseUrl(url);
  return !!(info && info.kind === "serial");
};

source.getChannel = function (url) {
  var info = go3ParseUrl(url);
  if (!info || info.kind !== "serial") throw new ScriptException("Vigane Go3 sarja URL");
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

source.getChannelContents = function (url, type, order, filters) {
  var info = go3ParseUrl(url);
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

// --- MÄNGITAV SISU (otse + VOD/osa) ---
source.isContentDetailsUrl = function (url) {
  var info = go3ParseUrl(url);
  return !!(info && info.kind !== "serial");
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
            resp = http.POST(licenseUrl, licenseRequestData, GO3_LICENSE_HEADERS, true, true);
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
  var title = detail.title || info.slug || "Go3 otse";
  var thumb = go3PickImage(detail) || "";
  var description = go3StripHtml(detail.description || detail.lead || "") || "Go3 otsekanal.";
  var widevine = go3BuildWidevineSource(stream.dashUrl, stream.licenseUrl, 0);
  return new PlatformVideoDetails({
    id: new PlatformID("Go3", "live_" + info.id, GO3_PLUGIN_ID),
    name: title,
    thumbnails: new Thumbnails(thumb ? [new Thumbnail(thumb, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Go3", "go3", GO3_PLUGIN_ID),
      "Go3",
      GO3_BASE + "/",
      GO3_BASE + "/"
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

source.getContentDetails = function (url) {
  var info = go3ParseUrl(url);
  if (!info) throw new ScriptException("Vigane Go3 URL");
  if (info.kind === "serial") return go3SerialFirstEpisodeDetails(info, url);
  if (info.kind === "live") return go3LiveDetails(info, url);
  if (info.kind === "programme") {
    throw new ScriptException("Go3 järelvaadatav saade pole selles pluginas veel toetatud.");
  }
  return go3VodDetails(info, url);
};
