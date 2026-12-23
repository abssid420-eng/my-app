// Our own light visit and sales counters (no personal data): one small document per day,
// stats/{YYYY-MM-DD}, holding counts like "sessions", "came from Facebook", "opened a book page",
// "put book X in the cart", "started the order form", "ordered", "money". The admin analytics page
// turns them into the funnel, sources, Pixel results and per-book numbers.
// Each count is sent once per browser session (a reload does not count twice).
let S = null;
export const setAnalyticsStore = (store) => { S = store; };
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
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

let queue = {};
let timer = null;
function flush() {
  timer = null;
  const q = queue; queue = {};
  if (!S || !S.bumpStats || !Object.keys(q).length) return;
  S.bumpStats(day(), q).catch(() => { /* not counted, no harm */ });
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
