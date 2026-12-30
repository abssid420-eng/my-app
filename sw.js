// Offline support: the app's own files are always checked with the server when online (so a reload
// shows the newest version at once) and served from cache only when offline. Firebase traffic is not touched (it has its own offline cache).
const CACHE = 'orbit-v454';
const SHELL = [
  './', 'index.html', 'admin.html', 'teacher.html', 'css/app.css', 'css/theme.css', 'css/landing-page.css', 'css/book-page.css', 'css/dashboard.css', 'css/classroom.css', 'css/polish.css', 'css/game.css', 'css/admin-nav.css', 'manifest.json', 'icons/logo.png', 'icons/logo-192.png', 'icons/icon-192.png', 'icons/apple-180.png',
  'js/i18n.js', 'i18n/en.json', 'js/hm-offer.js',
  'js/app.js', 'js/store.js', 'js/config.js', 'js/curriculum.js', 'js/ui.js', 'js/mathfix.js', 'js/course-room.js', 'js/course-quiz.js', 'js/testimonials.js', 'js/course-maketest.js', 'js/course-path.js', 'js/iconize.js', 'js/sources.js', 'js/battle.js', 'js/arcade.js', 'js/sound.js', 'js/weak.js', 'js/modes.js', 'js/lab.js', 'js/gems.js', 'js/game-lobby.js', 'js/game-art.js', 'js/calm.js', 'js/daily.js', 'js/fx.js', 'js/trophies.js', 'js/fast.js', 'js/course-card.js', 'js/form.js', 'js/cdn.js', 'js/rules.js',
  'js/student-plus.js', 'js/campaigns.js', 'js/study.js', 'js/shop.js', 'js/notes.js', 'js/bookshop.js', 'js/fullbook.js', 'js/texam.js', 'js/landing.js', 'js/pixel.js', 'js/admin-pay.js', 'js/admin-sms.js', 'js/pages.js', 'js/directpay.js', 'js/playapp.js', 'js/home-tools.js', 'js/plan.js', 'js/engage.js', 'js/honest.js', 'js/revise.js', 'js/counsel.js', 'js/arena.js', 'js/today.js', 'js/mock.js', 'js/ask.js', 'js/extras.js', 'js/ranking.js', 'js/weekly.js', 'js/admin-exams.js', 'js/weekly.js', 'js/admin-nav.js', 'js/admin-advice.js', 'js/admin-pages.js', 'js/admin-smslog.js', 'js/reset-sms.js', 'js/push.js', 'js/lpage.js', 'js/lp-book.js', 'js/redx.js', 'js/pdfpages.js', 'js/invoice.js', 'js/course-dash.js', 'js/course-preview.js', 'js/early.js', 'js/hm-shell.js', 'js/password.js', 'js/perks.js', 'js/cards.js', 'js/leads.js', 'js/admin-course-hub.js', 'js/admin-ads.js', 'js/admin-landings.js', 'js/admin-hmreport.js', 'js/celebrate.js', 'js/analytics.js', 'js/coupon.js', 'js/shopx.js', 'js/growth.js', 'js/growth-more.js', 'js/trust.js', 'js/parent.js', 'js/giftcode.js', 'js/course.js', 'js/course-data.js', 'js/course-extra.js', 'js/course-more.js', 'js/install.js', 'js/install-video.js', 'js/motion.js', 'js/lp-course.js', 'js/admin-landing.js', 'js/admin-course-make.js', 'js/admin-accounts.js', 'js/admin-ledger.js',
];

// every file of one version goes into one cache at install; a file that fails does not stop the others
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// no network: the saved copy of the same page. The student's page stands in only for the student's
// own address — the admin and teacher pages must never turn into it.
async function offline(req, url) {
  const hit = await caches.match(req) || (req.mode === 'navigate' ? await caches.match(req, { ignoreSearch: true }) : null);
  if (hit) return hit;
  if (req.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname)) return caches.match('index.html');
  return new Response('<meta charset="utf-8"><meta name="viewport" content="width=device-width"><p style="font-family:sans-serif;text-align:center;margin-top:60px">ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। একটু পরে আবার লোড করুন।</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const cdn = url.hostname === 'www.gstatic.com' || url.hostname === 'cdnjs.cloudflare.com';
  if (!sameOrigin && !cdn) return;
  if (sameOrigin && url.pathname.includes('/_test/')) return;
  // the search-engine pages come from the server, never from the app's saved files
  if (sameOrigin && /^\/(classes|about|contact|free-test|sitemap\.xml|start\.json|og|item)(\/|$)/.test(url.pathname)) return;

  if (cdn) {
    // versioned library files never change: cache first
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    })));
    return;
  }
  // the version number file is always asked of the server: the page compares it to find out about a new version
  if (sameOrigin && /\/sw\.js$/.test(url.pathname)) return;
  // own files that belong to this version come from the phone at once (the page opens in a blink);
  // a new version replaces the whole set together (see 'install'), and every open page then reloads itself
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit && !hit.redirected) return hit;
    return fetchAndKeep(req, url, cache);
  }));
});

function fetchAndKeep(req, url, cache) {
  return fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
    // an address the server sends on (/hm -> /hm/): the browser refuses a page that a worker answers with
    // an already-followed redirect (ERR_FAILED), so the redirect itself is passed on, and never kept
    if (res.redirected) return req.mode === 'navigate' ? Response.redirect(res.url, 302) : res;
    if (res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => offline(req, url));
}

// push notifications sent by the server (functions/index.js)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json().data || {}; } catch { /* a push without our data shows the plain notice */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Orbit Academy', { body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: d.id || undefined, data: { link: d.link || '' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // only pages of this app are opened from a notice
  const link = String((e.notification.data && e.notification.data.link) || '');
  const admin = !!link && !link.startsWith('#'); // a plain word is a tab of the admin page (owner notices)
  const url = new URL(admin ? 'admin.html' : link ? `index.html${link}` : 'index.html', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => /\/(admin|teacher)\.html/.test(c.url) === admin);
    return open ? open.focus().then((c) => c.navigate(url)).catch(() => self.clients.openWindow(url)) : self.clients.openWindow(url);
  }));
});
