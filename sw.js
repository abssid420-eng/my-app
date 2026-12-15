// Offline support: the app's own files are always checked with the server when online (so a reload
// shows the newest version at once) and served from cache only when offline. Firebase traffic is not touched (it has its own offline cache).
const CACHE = 'orbit-v60';
const SHELL = [
  './', 'index.html', 'css/app.css', 'css/theme.css', 'css/landing-page.css', 'css/book-page.css', 'css/dashboard.css', 'manifest.json', 'icons/logo.png', 'icons/icon-192.png',
  'js/app.js', 'js/store.js', 'js/config.js', 'js/curriculum.js', 'js/ui.js', 'js/sources.js',
  'js/student-plus.js', 'js/campaigns.js', 'js/study.js', 'js/shop.js', 'js/notes.js', 'js/bookshop.js', 'js/fullbook.js', 'js/texam.js', 'js/landing.js', 'js/pixel.js', 'js/lpage.js', 'js/lp-book.js', 'js/redx.js', 'js/pdfpages.js', 'js/invoice.js', 'js/course-dash.js', 'js/course-preview.js', 'js/early.js', 'js/password.js', 'js/admin-course-hub.js', 'js/admin-ads.js', 'js/celebrate.js', 'js/analytics.js', 'js/coupon.js', 'js/shopx.js', 'js/growth.js', 'js/growth-more.js', 'js/trust.js', 'js/parent.js', 'js/giftcode.js', 'js/course.js', 'js/course-data.js', 'js/course-extra.js', 'js/course-more.js', 'js/install.js', 'js/motion.js', 'js/lp-course.js', 'js/admin-landing.js', 'js/admin-course-make.js', 'js/admin-accounts.js', 'js/admin-ledger.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const cdn = url.hostname === 'www.gstatic.com' || url.hostname === 'cdnjs.cloudflare.com';
  if (!sameOrigin && !cdn) return;
  if (sameOrigin && url.pathname.includes('/_test/')) return;

  if (cdn) {
    // versioned library files never change: cache first
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    })));
    return;
  }
  // own files: network first, cache as fallback. 'no-cache' asks the server every time (an unchanged
  // file costs almost nothing); without it the browser may reuse a ten-minute-old copy
  e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || caches.match('index.html'))));
});
