// Our own light visit and sales counters (no personal data): one small document per day,
// stats/{YYYY-MM-DD}, holding counts like "sessions", "came from Facebook", "opened a book page",
// "put book X in the cart", "started the order form", "ordered", "money". The admin analytics page
// turns them into the funnel, sources, Pixel results and per-book numbers.
// Each count is sent once per browser session (a reload does not count twice).
let S = null;
export const setAnalyticsStore = (store) => { S = store; flush(); };
const day = () => new Date(Date.now() + 216e5).toISOString().slice(0, 10); // Bangladesh date
const safe = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
const staffSeen = () => localStorage.getItem('orbit_is_staff') === '1';
export const markStaff = (on) => { if (on) localStorage.setItem('orbit_is_staff', '1'); else localStorage.removeItem('orbit_is_staff'); };

// where this visit came from, fixed for the whole session
export function channel() {
  let ch = sessionStorage.getItem('orbit_ch');
  if (ch) return ch;
  const u = (location.search + location.hash).toLowerCase();
  const ref = (document.referrer || '').toLowerCase();
  const src = (u.match(/utm_source=([a-z0-9_-]+)/) || [])[1] || '';
  if (/[?&]c=r[0-9a-z]{6}\b/.test(u)) ch = 'refer';
  else if (/fbclid=/.test(u) || /^(fb|facebook|ig|instagram|meta)/.test(src)) ch = /utm_/.test(u) ? 'fbad' : 'fb';
  else if (/gclid=/.test(u) || src === 'google') ch = 'google';
  else if (/facebook\.|instagram\.|fb\.com|m\.me/.test(ref)) ch = 'fb';
  else if (/google\.|bing\.|yahoo\./.test(ref)) ch = 'search';
  else if (/youtube\./.test(ref)) ch = 'youtube';
  else if (src) ch = 'other';
  else ch = 'direct';
  sessionStorage.setItem('orbit_ch', ch);
  return ch;
}

// The influencer whose link (or whose video in our own ad) this device opened last: { code, own, n, at }, for 7 days.
// own = 1: our ad running that influencer's video (…?c=CODE&utm_medium=paid), n = which of their videos.
// Only js/coupon.js writes it, after checking that the code is an influencer's.
const SRC = 'orbit_src';
export const isOurAd = (u) => /[?&]utm_medium=paid\b/i.test(u) || /[?&]gclid=/i.test(u);
export function lastSource() {
  try { const x = JSON.parse(localStorage.getItem(SRC) || 'null'); return x && x.code && Date.now() - x.at < 7 * 864e5 ? x : null; } catch { return null; }
}
export function setSource(code, url, n = 0) {
  try { localStorage.setItem(SRC, JSON.stringify({ code, own: isOurAd(url) ? 1 : 0, n, at: Date.now() })); } catch { /* private mode */ }
}
// our ad with any other video is nobody's sale: it ends what an earlier ad of ours gave an influencer.
// Their own link keeps its 7 days.
function plainAd(u) {
  const s = lastSource(); if (!isOurAd(u) || !s || !s.own) return;
  if (new RegExp(`[?&]c=${s.code}(?![A-Za-z0-9-])`, 'i').test(u)) return;
  try { localStorage.removeItem(SRC); if (sessionStorage.getItem('orbit_coupon') === s.code) sessionStorage.removeItem('orbit_coupon'); } catch { /* private mode */ }
}
plainAd(location.search + location.hash);

let queue = {};
let timer = null;
function flush() {
  timer = null;
  if (!S || !S.bumpStats) return; // kept until the database is ready
  const q = queue; queue = {};
  const ks = Object.keys(q);
  // the database takes up to 12 keys at once
  for (let i = 0; i < ks.length; i += 10) S.bumpStats(day(), Object.fromEntries(ks.slice(i, i + 10).map((k) => [k, q[k]]))).catch(() => { /* not counted, no harm */ });
}
// add n to each key (once per session unless always=true); sent together a moment later
export function hit(keys, { n = 1, always = false } = {}) {
  if (staffSeen()) return; // the team's own visits do not count
  const sent = JSON.parse(sessionStorage.getItem('orbit_hits') || '{}');
  for (const k0 of [].concat(keys)) {
    const k = safe(k0); if (!k) continue;
    if (!queue[k] && Object.keys(queue).length >= 10) flush(); // the database takes up to 12 at once
    if (!always) { if (sent[k]) continue; sent[k] = 1; }
    queue[k] = (queue[k] || 0) + n;
  }
  sessionStorage.setItem('orbit_hits', JSON.stringify(sent));
  // a session can add at most a handful of keys at once (the database checks that too)
  if (Object.keys(queue).length >= 10) flush();
  else if (!timer) timer = setTimeout(flush, 1500);
}
window.addEventListener('pagehide', flush);

// the page a visit ends on: counted once, the first time the tab is closed or put in the background
let lastPage = '';
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden' || !lastPage || sessionStorage.getItem('orbit_exit')) return;
  sessionStorage.setItem('orbit_exit', '1');
  hit('ex_' + lastPage, { always: true });
  flush();
});
// called on every page change
export function page(parts) {
  const ch = channel();
  if (!sessionStorage.getItem('orbit_ses')) {
    sessionStorage.setItem('orbit_ses', '1');
    const isNew = !localStorage.getItem('orbit_seen');
    localStorage.setItem('orbit_seen', '1');
    hit(['ses', 'ch_' + ch, isNew ? 'newv' : 'retv', /Mobi|Android|iPhone/.test(navigator.userAgent) ? 'dev_m' : 'dev_d']);
  }
  const cm = campaign(); if (cm) hit('cv_' + cmpKey(cm));
  const p = parts[0] || 'home';
  const map = { '': 'home', home: 'home', shop: 'shop', book: 'book', lp: 'lp', cart: 'cart', courses: 'courses', course: 'course', login: 'login', signup: 'signup', track: 'track' };
  if (map[p]) hit('pv_' + map[p]);
  lastPage = p;
  hit('pa_' + p);
  if ((p === 'book' || p === 'lp' || p === 'course') && parts[1]) hit(`${p === 'book' ? 'b' : p === 'lp' ? 'l' : 'k'}_${parts[1]}`);
}
// shop steps
export const addedToCart = (pid) => hit(['add', 'a_' + pid]);
export const checkoutStarted = () => hit(['chk', 'chk_' + channel()]);
export function ordered(total, items, extra = []) {
  hit(['ord', 'ord_' + channel(), ...extra], { always: true });
  hit(['rev', 'rev_' + channel()], { n: Math.round(total || 0), always: true });
  for (const it of items || []) hit('o_' + it.id, { n: it.qty || 1, always: true });
  const cm = campaign(); if (cm) { hit('co_' + cmpKey(cm), { always: true }); hit('cr_' + cmpKey(cm), { n: Math.round(total || 0), always: true }); }
}
export const pixelSent = () => hit('px'); // sessions in which the Pixel ran

// ---------------- which ad campaign / ad brought the visit (utm_campaign, utm_content) ----------------
// Ads Manager → "URL parameters": utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}
const pick = (re) => { const m = (location.search + location.hash).match(re); try { return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')).trim().slice(0, 60) : ''; } catch { return ''; } };
export function campaign() {
  let c = sessionStorage.getItem('orbit_cmp');
  if (c === null) { c = pick(/[?&]utm_campaign=([^&#]+)/i); sessionStorage.setItem('orbit_cmp', c); sessionStorage.setItem('orbit_ad', pick(/[?&]utm_content=([^&#]+)/i)); }
  return c;
}
export const adName = () => { campaign(); return sessionStorage.getItem('orbit_ad') || ''; };
// a short key for any campaign name (Bangla too): the counters store numbers under it
export function cmpKey(name) { let h = 5381; for (const ch of String(name)) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0; return h.toString(36); }

// ---------------- an ad landing page: people, devices, hours, how far they read, which ad ----------------
// Counters under a short page prefix p (hm = the Higher Math offer), all per Bangladesh day:
//  {p}u_d  a person (this browser) seen today, once a day   {p}u_n  first time ever   {p}u_r  came back on a new day
//  {p}v_mob/desk, {p}v_and/ios/oth, {p}v_fbapp/web          the device, once a session
//  {p}h_00..23                                              the hour the visit started
//  {p}s_25/50/75/100, {p}t_10/30/60/180                     how far down they scrolled, how long the page stayed open
//  {p}c_<campaign>, {p}a_<ad>, {p}p_<placement>             from the ad link (utm_campaign, utm_content, utm_term)
// A campaign or ad name of plain letters is kept readable (spaces become _); any other name becomes a short code.
export const landKey = (name) => { const t = String(name || '').trim().replace(/\s+/g, '_'); return /^[A-Za-z0-9_-]{1,28}$/.test(t) ? t : 'x' + cmpKey(name); };
export const placement = () => { campaign(); let v = sessionStorage.getItem('orbit_pl'); if (v === null) { v = pick(/[?&]utm_term=([^&#]+)/i); sessionStorage.setItem('orbit_pl', v); } return v; };
export function trackLanding(p, ready = '') {
  if (staffSeen()) return;
  const d = day();
  const K = `orbit_lv_${p}`;
  let s = {}; try { s = JSON.parse(localStorage.getItem(K) || '{}'); } catch { s = {}; }
  if (s.last !== d) {
    hit([`${p}u_d`, s.first ? `${p}u_r` : `${p}u_n`], { always: true });
    if (!s.first) s.first = d;
    s.last = d; s.days = (s.days || 0) + 1;
    try { localStorage.setItem(K, JSON.stringify(s)); } catch { /* private mode */ }
  }
  const ua = navigator.userAgent || '';
  const hr = String(new Date(Date.now() + 216e5).getUTCHours()).padStart(2, '0');
  hit([`${p}v_${/Mobi|Android|iPhone|iPad/i.test(ua) ? 'mob' : 'desk'}`, `${p}v_${/iPhone|iPad|iPod/i.test(ua) ? 'ios' : /Android/i.test(ua) ? 'and' : 'oth'}`, `${p}v_${/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(ua) ? 'fbapp' : 'web'}`, `${p}h_${hr}`]);
  const cm = campaign(); const ad = adName(); const pl = placement();
  const tags = [cm && `${p}c_${landKey(cm)}`, ad && `${p}a_${landKey(ad)}`, pl && `${p}p_${landKey(pl)}`].filter(Boolean);
  if (tags.length) hit(tags);
  // how far down: the deepest quarter reached, once a session each
  const mark = { 25: 0, 50: 0, 75: 0, 100: 0 };
  const onScroll = () => {
    const h = document.documentElement.scrollHeight - innerHeight; if (h <= 0) return;
    const at = (scrollY / h) * 100;
    for (const q of [25, 50, 75, 100]) if (!mark[q] && at >= q - 2) { mark[q] = 1; hit(`${p}s_${q}`); }
    if (mark[100]) removeEventListener('scroll', onScroll);
  };
  addEventListener('scroll', onScroll, { passive: true });
  // how long the page stays open and in front
  let shown = 0; let last = Date.now();
  const tick = setInterval(() => {
    if (!location.hash.startsWith(`#/${p}`) && !location.pathname.startsWith(`/${p}`)) { clearInterval(tick); removeEventListener('scroll', onScroll); return; }
    if (document.visibilityState === 'visible') shown += (Date.now() - last) / 1000;
    last = Date.now();
    for (const sec of [10, 30, 60, 180]) if (shown >= sec) hit(`${p}t_${sec}`);
    if (shown >= 180) clearInterval(tick);
  }, 2000);
  timeLoad(p, ready, ua);
}
// How long the page took to show its offer, from the tap on the ad (only when the site was opened on this
// page: one reached by a tap inside the site was already loaded). Kept as counts per range of seconds, by
// phone or computer, plus the sum of milliseconds (sum ÷ count = the average) and the network type.
//  {p}lt_n measured  {p}lt_1/2/3/5/8/9 up to 1, 2, 3, 5, 8 s and more   {p}lt_m#/d# the same on phones / computers
//  {p}lt_ms (+ lt_mms/lt_dms) the milliseconds added up   {p}lt_q left before it showed   {p}ln_4g/3g/2g/x the network
function timeLoad(p, ready, ua) {
  if (!ready || window.__lpTimed) return;
  const first = String(window.__startHash || '').replace(/^#\/?/, '').split(/[/?]/)[0];
  if (first !== p) return;
  window.__lpTimed = 1;
  const mob = /Mobi|Android|iPhone|iPad/i.test(ua);
  let done = false;
  const quit = () => { if (!done) { done = true; hit(`${p}lt_q`); flush(); } };
  addEventListener('pagehide', quit);
  const t0 = Date.now();
  (function wait() {
    if (done) return;
    if (!document.querySelector(ready)) { if (Date.now() - t0 < 60000) setTimeout(wait, 100); return; }
    done = true; removeEventListener('pagehide', quit);
    const ms = Math.min(60000, Math.round(performance.now()));
    const b = ms <= 1000 ? 1 : ms <= 2000 ? 2 : ms <= 3000 ? 3 : ms <= 5000 ? 5 : ms <= 8000 ? 8 : 9;
    const et = (navigator.connection && navigator.connection.effectiveType) || '';
    const net = et === '4g' ? '4g' : et === '3g' ? '3g' : /2g/.test(et) ? '2g' : 'x';
    hit([`${p}lt_n`, `${p}lt_${b}`, `${p}lt_${mob ? 'm' : 'd'}${b}`, `${p}ln_${net}`]);
    hit([`${p}lt_ms`, `${p}lt_${mob ? 'mms' : 'dms'}`], { n: ms });
  })();
}
// a lead or an order from a landing page, by campaign and ad
export function landingGoal(p, kind, total) {
  const cm = campaign(); const ad = adName();
  const ks = [cm && `${p}c${kind}_${landKey(cm)}`, ad && `${p}a${kind}_${landKey(ad)}`].filter(Boolean);
  if (ks.length) hit(ks, { always: kind === 'o' });
  if (kind === 'o' && total && cm) hit(`${p}cr_${landKey(cm)}`, { n: Math.round(total), always: true });
}

