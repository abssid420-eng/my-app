// Runs before the app: the browser offers "install" only once, often before the app has loaded,
// so the offer is kept here. Also handles the link that brings a visitor out of Facebook's browser.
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
  document.head.appendChild(l);
})();

// the styles that the first screen does not use (games, classroom, dashboard) load without holding it up
document.querySelectorAll('link[data-late]').forEach(function (l) { l.media = 'all'; });

// A loading bar with a percentage, shown only if the first screen takes more than half a second
(function () {
  var root = document.getElementById('root');
  if (!root) return;
  var done = function () {
    var only = root.children.length === 1 ? root.firstElementChild : null;
    return !root.querySelector(':scope > .boot') && !(only && only.classList.contains('spinner'));
  };
  var bar = null, pct = 0, timer = 0;
  var finish = function () {
    clearInterval(timer);
    if (!bar) return;
    bar.firstChild.style.width = '100%';
    bar.lastChild.textContent = '১০০%';
    setTimeout(function () { bar.style.opacity = '0'; }, 250);
    setTimeout(function () { bar.remove(); }, 700);
  };
  var bn = function (n) { return String(n).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); };
  var tick = function () {
    if (done()) { finish(); return; }
    // files arrived so far, against the number a first visit needs; never claims to be finished
    var got = performance.getEntriesByType('resource').filter(function (r) { return r.responseEnd > 0; }).length;
    var want = Math.max(10, Math.min(95, Math.round(100 * (1 - Math.exp(-got / 30)))));
    pct = Math.max(pct + 1 > 95 ? 95 : pct, Math.min(95, want));
    bar.firstChild.style.width = pct + '%';
    bar.lastChild.textContent = 'লোড হচ্ছে ' + bn(pct) + '%';
  };
  setTimeout(function () {
    if (done()) return;
    bar = document.createElement('div');
    bar.setAttribute('role', 'progressbar');
    bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:9999;transition:opacity .4s;pointer-events:none';
    bar.innerHTML = '<i style="display:block;height:3px;width:0;background:#f2b63d;transition:width .3s;box-shadow:0 0 8px #f2b63d"></i><b style="position:absolute;right:10px;top:6px;font:600 12px system-ui,sans-serif;color:#062b58;background:#fff;padding:2px 8px;border-radius:9px;box-shadow:0 1px 4px rgba(0,0,0,.15)"></b>';
    document.body.appendChild(bar);
    tick();
    timer = setInterval(tick, 120);
  }, 500);
  // stop watching after a while in any case
  setTimeout(function () { if (bar) finish(); }, 30000);
})();
