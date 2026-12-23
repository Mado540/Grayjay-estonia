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
