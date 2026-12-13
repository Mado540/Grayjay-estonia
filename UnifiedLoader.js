// ÜHTNE ALLIKAS: ERR Jupiter (+ droonivideod) ja Duoplay ühes Grayjay allikas.
// Alampistikud laetakse eraldi skoobidesse, et nende globaalid (BASE_URL,
// PLUGIN_ID, API_HEADERS jms) omavahel kokku ei põrku. Avaleht ja otsing
// ühendavad mõlema alampistiku tulemused; kanalid ja videod suunatakse
// aadressi järgi õigele alampistikule.
var UNIFIED_RAW = "https://raw.githubusercontent.com/Mado540/Grayjay-estonia/refs/heads/main/";

function fetchCode(file) {
  try {
    var resp = http.GET(UNIFIED_RAW + file, {}, false);
    return (resp && resp.isOk) ? (resp.body || "") : "";
  } catch (e) {
    return "";
  }
}

function loadSubSource(code) {
  if (!code) return {};
  return (function (source) {
    eval(code);
    return source;
  })({});
}

// Drooniserveri aadress: tunneli taaskäivituse automaatika mad-serveris
// uuendab iga kord GitHubi DroneScript.js-is olevat DRONE_SERVER_URL-i.
// Loeme elava aadressi sealt ja asendame sellega DroneAdditions.js-i oma,
// nii ei jää ühtse plugina drooniaadress pärast tunnelitaaskäivitust vanaks.
var droneAdditionsCode = fetchCode("DroneAdditions.js");
try {
  var droneScriptText = fetchCode("DroneScript.js");
  var liveUrlMatch = droneScriptText.match(/var DRONE_SERVER_URL = "([^"]+)"/);
  if (liveUrlMatch && liveUrlMatch[1]) {
    droneAdditionsCode = droneAdditionsCode.replace(
      /var DRONE_SERVER_URL = ".*?";/,
      'var DRONE_SERVER_URL = "' + liveUrlMatch[1] + '";'
    );
  }
} catch (e) {}

var jupiterDroneCode = [
  fetchCode("JupiterMain.js"),
  fetchCode("JupiterSearch.js"),
  fetchCode("JupiterVideo.js"),
  droneAdditionsCode
].join("\n");
var duoplayCode = fetchCode("DuoplayScript.js");

var subA = {};
var subB = {};
try { subA = loadSubSource(jupiterDroneCode); } catch (e) {}
try { subB = loadSubSource(duoplayCode); } catch (e) {}

function emptyPager() {
  return { results: [], hasMore: false, nextPage: function () { return emptyPager(); } };
}

function pagerResults(pager) {
  return (pager && pager.results) ? pager.results : [];
}

function callSubPagerNext(pager) {
  try { return pager.nextPage(); } catch (e) { return emptyPager(); }
}

function makeMergedPager(pagerA, pagerB, mode, query, pageA, pageB) {
  var results = pagerResults(pagerA).concat(pagerResults(pagerB));
  var hasMore = !!((pagerA && pagerA.hasMore) || (pagerB && pagerB.hasMore));
  var merged = new VideoPager(results, hasMore, {});
  merged.nextPage = function () {
    var nextA = emptyPager();
    var nextB = emptyPager();
    var npA = pageA;
    var npB = pageB;
    if (pagerA && pagerA.hasMore) {
      npA = pageA + 1;
      if (subA._jupCreateSearchPager) {
        nextA = subA._jupCreateSearchPager(mode === "home" ? "" : query, npA);
      } else {
        nextA = callSubPagerNext(pagerA);
      }
    }
    if (pagerB && pagerB.hasMore) {
      npB = pageB + 1;
      if (subB._duoCreateTiguPager) {
        nextB = subB._duoCreateTiguPager(mode === "home" ? "" : query, npB);
      } else {
        nextB = callSubPagerNext(pagerB);
      }
    }
    return makeMergedPager(nextA, nextB, mode, query, npA, npB);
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
  try { if (subA.getHome) pagerA = subA.getHome(); } catch (e) {}
  try { if (subB.getHome) pagerB = subB.getHome(); } catch (e) {}
  return makeMergedPager(pagerA, pagerB, "home", "", 1, 1);
};

source.search = function (query, type, order, filters) {
  var pagerA = emptyPager();
  var pagerB = emptyPager();
  try { if (subA.search) pagerA = subA.search(query, type, order, filters); } catch (e) {}
  try { if (subB.search) pagerB = subB.search(query, type, order, filters); } catch (e) {}
  return makeMergedPager(pagerA, pagerB, "search", query, 1, 1);
};

source.isChannelUrl = function (url) {
  return subIsChannelUrl(subB, url) || subIsChannelUrl(subA, url);
};

source.getChannel = function (url) {
  if (subIsChannelUrl(subB, url) && subB.getChannel) return subB.getChannel(url);
  return subA.getChannel(url);
};

source.getChannelContents = function (url, type, order, filters) {
  if (subIsChannelUrl(subB, url) && subB.getChannelContents) {
    return subB.getChannelContents(url, type, order, filters);
  }
  return subA.getChannelContents(url, type, order, filters);
};

source.isContentDetailsUrl = function (url) {
  return subIsContentDetailsUrl(subB, url) || subIsContentDetailsUrl(subA, url);
};

source.getContentDetails = function (url) {
  if (subIsContentDetailsUrl(subB, url)) return subB.getContentDetails(url);
  return subA.getContentDetails(url);
};
