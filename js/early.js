// Runs before the app: the browser offers "install" only once, often before the app has loaded,
// so the offer is kept here. Also handles the link that brings a visitor out of Facebook's browser.
// the page the visitor first opened (analytics.js times how long an ad's landing page takes to show)
window.__startHash = location.hash;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__install = e; window.dispatchEvent(new Event('orbit-install')); });
window.addEventListener('appinstalled', function () { window.__install = null; });
if (/[?&]go=app\b/.test(location.search) && !location.hash) location.replace(location.pathname + location.search + '#/app');
// A visitor who has never logged in on this phone: the home page's data is asked for now, in one request
// (index.html has already started it), so fast.js can draw the page without waiting for the database.
try {
  var hash = location.hash.replace(/^#\/?/, '').split('?')[0];
  var page = hash.match(/^(course|book)\/([\w-]+)$/);
  if (!localStorage.getItem('orbit_seen_user') && (!hash || page)) {
    var get = function (u) { return fetch(u, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    // the home page's data (and the settings every visitor's page needs)
    if (!(navigator.serviceWorker && navigator.serviceWorker.controller) || page) window.__start = get('/start.json');
    // a course or a book opened from an ad or a shared link
    if (page) window.__item = { key: (page[1] === 'course' ? 'c/' : 'b/') + page[2], p: get('/item/' + (page[1] === 'course' ? 'c/' : 'b/') + page[2] + '.json') };
  }
} catch (e) { /* private mode: the app draws the page itself */ }
// The fonts load without holding up the first screen (the text shows at once in the phone's own font, then switches).
(function () {
  var l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@600..800&family=Hind+Siliguri:wght@600;700&family=Noto+Sans+Bengali:wght@400..700&display=swap';
  // the ad's offer page (#/hm) brings its own fonts; the site's set comes once that page is drawn, so the two do not share the bandwidth
  if (!/^#\/hm(?:[\/?]|$)/.test(location.hash)) return document.head.appendChild(l);
  var t0 = Date.now();
  (function wait() { if (document.querySelector('.hmo [data-k]') || Date.now() - t0 > 8000) document.head.appendChild(l); else setTimeout(wait, 250); })();
})();

// the styles that the first screen does not use (games, classroom, dashboard) are asked for only once the page
// has loaded (or after 4 s), so on a slow connection they do not take the bandwidth the first screen needs
(function () {
  var late = function () { document.querySelectorAll('link[data-late-href]').forEach(function (l) { if (!l.getAttribute('href')) l.href = l.getAttribute('data-late-href'); }); };
  if (document.readyState === 'complete') late(); else { addEventListener('load', late); setTimeout(late, 4000); }
})();

// A loading card with a percentage (logo, bar, "লোড হচ্ছে ৪৫%"), shown over the page only if the first
// screen takes more than 0.4 s; the page's own text stays underneath for search engines.
(function () {
  var root = document.getElementById('root');
  if (!root) return;
  var done = function () {
    var only = root.children.length === 1 ? root.firstElementChild : null;
    return !root.querySelector(':scope > .boot') && !(only && only.classList.contains('spinner'));
  };
  var card = null, fill = null, txt = null, pct = 0, timer = 0;
  var en = false; try { en = localStorage.getItem('orbit-lang') === 'en'; } catch (e) { /* private mode */ }
  var bn = function (n) { return en ? String(n) : String(n).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); };
  var show = function (p) { fill.style.width = p + '%'; txt.textContent = (en ? 'Loading ' : 'লোড হচ্ছে ') + bn(p) + '%'; };
  var finish = function () {
    clearInterval(timer);
    if (!card) return;
    show(100);
    setTimeout(function () { card.style.opacity = '0'; }, 200);
    setTimeout(function () { card.remove(); }, 600);
  };
  var tick = function () {
    if (done()) { finish(); return; }
    // files arrived so far, against the number a first visit needs; never claims to be finished
    var got = performance.getEntriesByType('resource').filter(function (r) { return r.responseEnd > 0; }).length;
    var want = Math.max(8, Math.min(95, Math.round(100 * (1 - Math.exp(-got / 30)))));
    pct = Math.max(pct + 1 > 95 ? 95 : pct + 1, Math.min(95, want));
    show(pct);
  };
  setTimeout(function () {
    if (done()) return;
    var t = document.documentElement.getAttribute('data-theme');
    var dark = t === 'dark' || (!t && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    card = document.createElement('div');
    card.setAttribute('role', 'progressbar');
    card.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;transition:opacity .35s;font-family:system-ui,sans-serif;background:' + (dark ? '#0e0c1a' : '#f6f5fb');
    card.innerHTML = '<div style="width:min(300px,82vw);padding:26px 24px 22px;border-radius:22px;text-align:center;background:' + (dark ? '#1d1934' : '#fff') + ';box-shadow:0 24px 60px -24px rgba(23,20,42,.45);border:1px solid ' + (dark ? 'rgba(255,255,255,.08)' : 'rgba(23,20,42,.06)') + '">'
      + '<img src="icons/logo-192.png" alt="" width="64" height="64" style="display:block;margin:0 auto 10px;border-radius:16px">'
      + '<div style="font-weight:700;font-size:17px;color:' + (dark ? '#fff' : '#17142a') + '">Orbit Academy</div>'
      + '<div style="margin:16px 0 9px;height:8px;border-radius:99px;overflow:hidden;background:' + (dark ? 'rgba(255,255,255,.1)' : '#eeecf8') + '"><i style="display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#6d5df6,#9a8cff);transition:width .3s"></i></div>'
      + '<b style="font-size:14px;font-weight:600;color:' + (dark ? '#c9c3ef' : '#5a5470') + '"></b></div>';
    fill = card.querySelector('i'); txt = card.querySelector('b');
    document.body.appendChild(card);
    tick();
    timer = setInterval(tick, 120);
  }, 400);
  // stop watching after a while in any case
  setTimeout(function () { if (card) finish(); }, 30000);
})();
