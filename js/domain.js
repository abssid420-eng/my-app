// The site's home is orbitacademyonline.com. Old links (GitHub Pages copy, web.app address) are sent there,
// keeping the page and the #/ route. Firebase's own /__/ paths (sign-in handler) are never touched.
(function () {
  var h = location.hostname;
  if (h !== 'abssid420-eng.github.io' && h !== 'orbit-academy-4f898.web.app') return;
  var p = location.pathname.replace(/^\/my-app(?=\/|$)/, '') || '/';
  if (p.indexOf('/__/') === 0) return;
  location.replace('https://orbitacademyonline.com' + p + location.search + location.hash);
})();
