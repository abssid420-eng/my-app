// The Higher Math offer page on its own (/hm, the link in the ads). Only the offer's code and the styles of
// its screen come first; the database, the Pixel's settings and the full styles load behind it. Any other
// page (terms, orders, login …) opens in the full app at /#/…
import { setCtx } from './shop-ctx.js';
import { ic } from './ui.js';
import * as an from './analytics.js';
import * as pixel from './pixel.js';

const q = location.search;
const toApp = (h, keep) => { const u = '/' + q + (h || '#/hm'); if (keep) location.href = u; else location.replace(u); };
let en = false;
try { en = localStorage.getItem('orbit-lang') === 'en'; } catch { /* private mode */ }
if (en) toApp(); // the English page is drawn by the full app's translator
else start();

function start() {
  try { const t = localStorage.getItem('mcqpro_theme'); if (t) document.documentElement.dataset.theme = t; } catch { /* light */ }
  window.__startHash = '#/hm'; // the ad's landing time is measured from here (analytics.js)
  // a page link that changes the address in place opens the full app
  addEventListener('hashchange', () => { if (location.hash && !/^#\/hm(\?|$)/.test(location.hash)) toApp(location.hash, true); });
  const root = document.getElementById('root');
  const title = document.getElementById('title');
  const back = document.getElementById('backBtn');
  const home = document.getElementById('homeBtn');
  back.innerHTML = ic('back'); home.innerHTML = ic('home');
  back.onclick = () => (history.length > 1 ? history.back() : toApp('#/', true));
  home.onclick = () => toApp('#/', true);

  let S = null; let settings = {};
  const ctx = {
    get S() { return S; }, user: null, cur: null, profile: {}, root, get settings() { return settings; }, staff: false,
    streak: () => 0, go: (h) => toApp(h, true), setTop: (t) => { title.textContent = t; }, wallet: () => null, refreshWallet: () => {},
    needLogin: (b) => { toApp(b || '#/login', true); return true; },
  };
  setCtx(ctx);
  an.page(['hm']);

  const offer = import('./hm-offer.js');
  const draw = () => offer.then((m) => m.renderHmOffer()).catch(() => {});
  // the Pixel starts from the offer file's copy of its id (the first file to arrive, preloaded by the page)
  fetch('hm/offer.json', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.px) pixel.initPixel(d.px.id, { am: !!d.px.am, now: true }); }).catch(() => {});
  // the Pixel's id and the shop's settings (online payment on or off), from the small file the CDN keeps
  const settled = fetch('/start.json', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
    settings = (d && d.settings) || {};
    window.__startSettings = settings;
    pixel.initPixel(settings.metaPixel, { am: !!settings.pxAM, now: true });
  });
  const store = import('./store.js').then((m) => m.initStore()).then((s) => { S = s; an.setAnalyticsStore(s); }).catch(() => {});
  draw().then(() => {
    // the rest of the site's styles (pop-ups, the book reader, the order's receipt): same final look as the app
    for (const n of ['app', 'theme', 'landing-page', 'book-page', 'polish']) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `css/${n}.css`; document.head.appendChild(l);
    }
  });
  // drawn again once the database and the settings are in: the call list watches the number, online payment shows
  Promise.all([settled, store]).then(() => draw()).then(() => {
    // the order's code (and the shop it needs), ready before the visitor taps "order"
    setTimeout(() => { import('./shop.js').then((m) => m.setShopCtx(ctx)).catch(() => {}); import('./bookshop.js').catch(() => {}); }, 1500);
  });
}
