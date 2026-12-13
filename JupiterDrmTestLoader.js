// DRM TEST ONLY: laadib tavalise Jupiteri plugina ja asendab ainult filmi
// "Ämblikmees: Kodust kaugel" (1610020172) voo DashWidevineSource-iga.
// Kõik muu käitub nagu tavaline Jupiter.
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

// Testplugina eraldi ID, et see ei asendaks tavalist Jupiteri pluginat.
// NB: paljast PLUGIN_ID omistamist ei tohi teha — eval()'iga laetud muutujad
// ei leki Grayjay V8-s peaskripti ja see annab ReferenceErrori installimisel.
var DRM_TEST_PLUGIN_ID = "95965a92-f79d-439e-8c06-d7d310ce918b";

var originalGetContentDetails = source.getContentDetails;
source.getContentDetails = function (url) {
  var contentId = null;
  if (JUPITER_URL_REGEX.test(url)) {
    contentId = url.replace(JUPITER_URL_REGEX, "$2").split("/").shift().split("?").shift();
  }
  if (contentId !== "1610020172") {
    return originalGetContentDetails(url);
  }
  if (typeof DashWidevineSource === "undefined") {
    throw new ScriptException("Selles Grayjay versioonis puudub DashWidevineSource konstruktor");
  }

  var apiUrl = SERVICES_URL + "/api/v2/vodContent/getContentPageData?contentId=" + contentId + "&rootId=3905&page=web";
  var resp = http.GET(apiUrl, API_HEADERS, false);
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
  var duration = (media.mediaInfo && media.mediaInfo.duration) ? parseInt(media.mediaInfo.duration, 10) : 0;

  var root = data.rootContent || main;
  var seriesId = String(root.id || main.id);
  var seriesTitle = root.heading || main.heading || "ERR Jupiter";
  var thumbUrl = extractErrPhoto(main) || extractErrPhoto(root);

  return new PlatformVideoDetails({
    id: new PlatformID("Jupiter", String(main.id), DRM_TEST_PLUGIN_ID),
    name: (data.statsHeading || main.heading || "ERR Jupiter video") + " [DRM TEST]",
    thumbnails: new Thumbnails(thumbUrl ? [new Thumbnail(thumbUrl, 720)] : []),
    author: new PlatformAuthorLink(
      new PlatformID("Jupiter", seriesId, DRM_TEST_PLUGIN_ID),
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
      new DashWidevineSource({
        name: "DASH Widevine DRM test",
        url: dashUrl,
        duration: duration,
        licenseUri: licenseUri
      })
    ])
  });
};
