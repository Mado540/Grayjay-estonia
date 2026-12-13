// DRM TEST ONLY: laadib tavalise Jupiteri plugina ja asendab ainult filmi
// "Ämblikmees: Kodust kaugel" (1610020172) voo DashWidevineSource-iga.
// Kõik muu käitub nagu tavaline Jupiter.
//
// NB: wrapper on defineeritud väljaspool eval() Jupiteri faile, seega EI tohi
// ta kasutada eval()'i skoobis olevaid nimesid (JUPITER_URL_REGEX, SERVICES_URL,
// API_HEADERS, BASE_URL, PLUGIN_ID, extractErrPhoto, stripHtmlTags) — Grayjay
// V8-s need peaskripti ei leki. Kõik vajalik on allpool lokaalselt kopeeritud.

var DRM_TEST_PLUGIN_ID = "95965a92-f79d-439e-8c06-d7d310ce918b";
var DRM_TEST_BASE_URL = "https://jupiter.err.ee";
var DRM_TEST_SERVICES_URL = "https://services.err.ee";
var DRM_TEST_URL_REGEX = /^https?:\/\/([a-z0-9-]+\.)?err\.ee\/(\d+)(\/[^/?#]+)?/i;
var DRM_TEST_API_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Referer": "https://jupiter.err.ee/",
  "Origin": "https://jupiter.err.ee",
  "Accept": "application/json, text/plain, */*"
};

function drmTestExtractErrPhoto(item) {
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

function drmTestStripHtmlTags(str) {
  if (!str) return "";
  return str.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

var files = [
  "https://raw.githubusercontent.com/Mado540/Grayjay-estonia/refs/heads/main/JupiterMain.js",
  "https://raw.githubusercontent.com/Mado540/Grayjay-estonia/refs/heads/main/JupiterSearch.js",
  "https://raw.githubusercontent.com/Mado540/Grayjay-estonia/refs/heads/main/JupiterVideo.js"
];

var fullScript = "";
for (var i = 0; i < files.length; i++) {
  var res = http.GET(files[i], {}, false);
  if (res.isOk) {
    fullScript += res.body + "\n";
  }
}

eval(fullScript);

var originalGetContentDetails = source.getContentDetails;
source.getContentDetails = function (url) {
  var contentId = null;
  if (DRM_TEST_URL_REGEX.test(url)) {
    contentId = url.replace(DRM_TEST_URL_REGEX, "$2").split("/").shift().split("?").shift();
  }
  if (contentId !== "1610020172") {
    return originalGetContentDetails(url);
  }
  if (typeof DashWidevineSource === "undefined") {
    throw new ScriptException("Selles Grayjay versioonis puudub DashWidevineSource konstruktor");
  }

  var apiUrl = DRM_TEST_SERVICES_URL + "/api/v2/vodContent/getContentPageData?contentId=" + contentId + "&rootId=3905&page=web";
  var resp = http.GET(apiUrl, DRM_TEST_API_HEADERS, false);
  if (!resp.isOk) throw new ScriptException("Video laadimine ebaõnnestus: " + resp.code);

  var data = JSON.parse(resp.body).data || {};
  var main = data.mainContent;
  if (!main || !main.medias || main.medias.length === 0) {
    throw new ScriptException("Sellel sisul puudub mängitav videovoog.");
  }

  var media = main.medias[0];
  var src = media.src || {};
  var dashUrl = src.dashNew || src.dash || "";
  if (!dashUrl) throw new ScriptException("DRM test: DASH manifesti ei leitud.");
  if (dashUrl.indexOf("//") === 0) dashUrl = "https:" + dashUrl;

  var licenseUri = (media.licenseServerUrl && media.licenseServerUrl.widevine)
    ? media.licenseServerUrl.widevine
    : "https://drm-widevine-licensing.axprod.net/AcquireLicense";
  var licenseJwt = media.jwt || "";
  var duration = (media.mediaInfo && media.mediaInfo.duration) ? parseInt(media.mediaInfo.duration, 10) : 0;

  var root = data.rootContent || main;
  var seriesId = String(root.id || main.id);
  var seriesTitle = root.heading || main.heading || "ERR Jupiter";
  var thumbUrl = drmTestExtractErrPhoto(main) || drmTestExtractErrPhoto(root);

  return new PlatformVideoDetails({
    id: new PlatformID("Jupiter", String(main.id), DRM_TEST_PLUGIN_ID),
    name: (data.statsHeading || main.heading || "ERR Jupiter video") + " [DRM TEST]",
    thumbnails: new Thumbnails(thumbUrl ? [new Thumbnail(thumbUrl, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Jupiter", seriesId, DRM_TEST_PLUGIN_ID),
      seriesTitle,
      DRM_TEST_BASE_URL + "/" + seriesId + "/" + (root.url || "saade"),
      thumbUrl || "https://err.ee"
    ),
    uploadDate: main.publicStart || Math.floor(Date.now() / 1000),
    duration: duration,
    viewCount: 0,
    url: url,
    isLive: false,
    description: drmTestStripHtmlTags(main.lead || ""),
    video: new VideoSourceDescriptor([
      new DashWidevineSource({
        name: "DASH Widevine DRM test",
        url: dashUrl,
        duration: duration,
        licenseUri: licenseUri,
        // ERR-i veebipleier lisab litsentsipäringule päise X-AxDRM-Message
        // koos media.jwt-ga (Axinom DRM). Ilma selleta litsentsiserver
        // keeldub ja mängija jääb laadima.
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
    ])
  });
};
