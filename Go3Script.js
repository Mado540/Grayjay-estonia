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
