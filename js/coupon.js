// Coupons and refer-and-earn.
// - coupons/{CODE}: made by the shop admin — % or ৳ off, optional cap, minimum order, end date.
// - A student's own refer code (R + 6 letters, from their student ID) is also a coupon: a friend who
//   uses it gets ৳ off, and when that order is delivered the student gets ৳ in their wallet.
// The database checks the discount again (firestore.rules), so a changed page cannot give more.
import { esc, toBn, toast, ic } from './ui.js';
import { hit, isOurAd, lastSource, setSource } from './analytics.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
export const isReferCode = (code) => /^R[0-9A-Z]{6}$/.test(code || '');
export const referCodeOf = (sid) => 'R' + String(sid || '').replace(/^OA-/, '').padStart(6, '0').slice(-6);

// the same sum as the database rule; [discount, why-not]
// a coupon limited to some products (pids) counts only those lines; without pids, the whole subtotal
export const eligSub = (c, sub, items) => (c && c.pids && c.pids.length && items ? items.filter((x) => c.pids.includes(x.id)).reduce((a, x) => a + (x.price || 0) * (x.qty || 1), 0) : sub);
export function discountOf(c, sub0, uid, items) {
  const sub = eligSub(c, sub0, items);
  if (!c || c.active !== true) return [0, 'কোডটা চালু নেই'];
  if (c.until && Date.now() > c.until) return [0, 'এই কোডের মেয়াদ শেষ'];
  if (c.single && c.used) return [0, 'এই ভাউচার আগেই ব্যবহার হয়েছে'];
  if (sub < (c.min || 0)) return [0, `কমপক্ষে ${fmtTk(c.min)} টাকার অর্ডারে এই কোড চলে`];
  if (c.ref && uid && c.ref === uid) return [0, 'নিজের রেফার কোড নিজে ব্যবহার করা যায় না — বন্ধুদের দাও!'];
  const raw = c.kind === 'pct' ? Math.floor((sub * c.value) / 100) : c.value;
  const capped = c.max > 0 && raw > c.max ? c.max : raw;
  const d = Math.min(capped, sub);
  return d > 0 ? [d, ''] : [0, c.pids && c.pids.length && !sub ? 'এই কোড তোমার বাছাই করা প্রোডাক্টে খাটে না' : 'এই অর্ডারে কোডটা খাটে না'];
}

// ---------- influencers: their link and their code ----------
// A waiting order never hangs on these reads: after 3 seconds it goes on without them.
const soon = (pr) => Promise.race([pr, new Promise((ok) => { setTimeout(() => ok(null), 3000); })]);
const infOf = async (S, code) => { const c = await soon(S.getOne('coupons', code)); return c && c.inf && c.active === true ? c : null; };
// a link with ?c=CODE&vd=2 on any page: remembered on this device for 7 days, the visit counted once a session
export async function clickOf(code, url, S = null) {
  if (isReferCode(code)) return;
  if (S && !(await infOf(S, code).catch(() => null))) return; // the shop's own coupon, or a wrong code
  const n = Number((String(url).match(/[?&]vd=(\d{1,2})(?!\d)/) || [])[1]) || 0;
  setSource(code, url, n);
  if (isOurAd(url)) { hit(`inf_${code}_ad`); return; } // our own ad's visitors are not the influencer's
  hit([`inf_${code}`, ...(n ? [`inf_${code}_v${n}`] : [])]);
}
// Whose sale is it? { code, by: 'code' | 'link', pv, oad } or null.
// An influencer's code typed on the order always wins; without one, the influencer whose link was opened last.
export async function sellerOf(S, coupon = '') {
  const s = lastSource();
  const from = (x) => (!x ? {} : x.own ? { oad: true } : x.n > 0 ? { pv: x.n } : {});
  if (!s && !coupon) return null;
  try {
    if (coupon && !isReferCode(coupon)) {
      const c = await soon(S.getOne('coupons', coupon));
      if (c && c.inf) return { code: coupon, by: 'code', ...from(s && s.code === coupon ? s : null) };
    }
    return s && await infOf(S, s.code) ? { code: s.code, by: 'link', ...from(s) } : null;
  } catch { return null; }
}
// the fields an order carries for it: aff = the link's influencer (the order has no influencer code of its own)
export async function creditOf(S, coupon = '') {
  const x = await sellerOf(S, coupon); if (!x) return {};
  const { code, by, ...rest } = x;
  return by === 'link' ? { aff: code, ...rest } : rest;
}
// a course bought in the app is not an order: its sale is noted by itself, once the course is paid
export async function courseSale(S, { uid, name, cid, ref, title, coupon }) {
  const x = await sellerOf(S, coupon); if (!x) return null;
  const { code, ...rest } = x;
  return { uid, name: String(name || '').slice(0, 80), cid, ref, title: String(title || '').slice(0, 120), aff: code, ...rest };
}

// an influencer's promo code (functions/promo.js) works even with no discount: the student may get a gift,
// or nothing, and the order still counts for the influencer. { ok, d, why, gift }
export function promoOf(c, sub, uid, items) {
  const [d, why] = discountOf(c, sub, uid, items);
  if (d) return { ok: true, d, why: '', gift: (c.inf && c.pgift) || '', ship: !!c.ship };
  // free delivery only (no taka off): the code must still be live, and its products in the order
  if (c && c.ship && c.active === true && !(c.until && Date.now() > c.until) && !(c.single && c.used) && eligSub(c, sub, items) > 0 && eligSub(c, sub, items) >= (c.min || 0)) return { ok: true, d: 0, why: '', gift: '', ship: true };
  const live = c && c.inf && c.active === true && !(c.until && Date.now() > c.until) && sub > 0 && sub >= (c.min || 0) && !(Number(c.value) > 0);
  return live ? { ok: true, d: 0, why: '', gift: c.pgift || '' } : { ok: false, d: 0, why, gift: '' };
}

// "কুপন/রেফার কোড আছে?" box. getSub() gives the current subtotal; onChange(discount) redraws totals.
export function couponBox(box, { S, uid, getSub, getItems = () => null, onChange }) {
  let applied = null; // { code, c, d }
  const draw = (open) => {
    if (applied) {
      box.innerHTML = `<div class="cpn-on"><span>🎟️ <b>${esc(applied.code)}</b> — ${[applied.d ? `${fmtTk(applied.d)} ছাড়` : '', applied.ship ? '🚚 ফ্রি ডেলিভারি' : '', applied.gift ? `🎁 ${esc(applied.gift)} ফ্রি` : ''].filter(Boolean).join(' + ') || 'কোড যোগ হয়েছে'}${applied.c.ref ? ' (বন্ধুর রেফার)' : ''}</span><button class="linkbtn small" type="button" data-cx>সরাও</button></div>`;
      box.querySelector('[data-cx]').onclick = () => { applied = null; sessionStorage.removeItem('orbit_coupon'); draw(true); onChange(0); };
    } else if (open) {
      box.innerHTML = `<div class="cpn-in"><input class="input" data-ci placeholder="কোড লেখো" maxlength="20" autocapitalize="characters"><button class="btn ghost" type="button" data-cg>Apply</button></div><p class="small bad-text" data-ce></p>`;
      const inp = box.querySelector('[data-ci]');
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(inp.value); } };
      box.querySelector('[data-cg]').onclick = () => apply(inp.value);
    } else {
      box.innerHTML = `<button class="linkbtn cpn-open" type="button">কুপন বা বন্ধুর রেফার কোড আছে?</button>`;
      box.querySelector('.cpn-open').onclick = () => { draw(true); box.querySelector('[data-ci]').focus(); };
    }
  };
  const apply = async (raw, quiet) => {
    const code = String(raw || '').trim().toUpperCase().replace(/\s/g, '');
    if (!code) return;
    const err = (m) => { if (quiet) return; const e = box.querySelector('[data-ce]'); if (e) e.textContent = m; else toast(m, 'bad'); };
    let c = null;
    try { c = await S.getOne('coupons', code); } catch { c = null; }
    if (!c) return err('এই কোড পাওয়া যায়নি — বানান দেখো');
    const { ok, d, why, gift, ship } = promoOf(c, getSub(), uid, getItems());
    if (!ok) return err(why);
    applied = { code, c, d, gift, ship: !!ship };
    sessionStorage.setItem('orbit_coupon', code);
    draw();
    if (!quiet) toast(d ? `🎉 ${fmtTk(d)} ছাড় পেলে!` : ship ? '🚚 ডেলিভারি ফ্রি পেলে!' : gift ? `🎁 ${gift} ফ্রি পাবে!` : 'কোড যোগ হয়েছে', 'ok');
    onChange(d);
  };
  draw(false);
  const saved = sessionStorage.getItem('orbit_coupon');
  if (saved) apply(saved, true);
  return {
    // the subtotal changed (more books, fewer books): work the discount out again
    refresh() { if (!applied) return 0; const { ok, d } = promoOf(applied.c, getSub(), uid, getItems()); if (!ok) { applied = null; draw(true); toast('কুপনটা এই অর্ডারে আর খাটছে না', 'bad'); return 0; } applied.d = d; draw(); return d; },
    get() { return applied ? { coupon: applied.code, discount: applied.d, single: !!applied.c.single, pgift: applied.gift || '' } : { coupon: '', discount: 0, single: false, pgift: '' }; },
    // the code gives free delivery (the fee is worked out with it)
    ship() { return !!(applied && applied.ship); },
  };
}

// a student's own refer card (wallet page): the code is made the first time they see it
export async function referCard(el, { S, user, sid, settings }) {
  const cfg = settings || {};
  if (cfg.refOn === false || !user) { el.remove(); return; }
  const code = referCodeOf(sid);
  const give = Math.round(cfg.refDisc ?? 30), get = Math.round(cfg.refReward ?? 30);
  let c = await S.getOne('coupons', code).catch(() => null);
  if (!c) {
    try { await S.setOne('coupons', code, { ref: user.uid, kind: 'flat', value: give, active: true, min: 0, createdAt: Date.now() }, false); c = { ref: user.uid, value: give }; } catch { el.remove(); return; }
  }
  const freeN = Math.round(cfg.refFree ?? 2);
  // the link opens sign-up and keeps the code: a new account gets free chapters, a book order gets the discount
  const link = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#/signup?c=${code}`;
  const msg = `আমি Orbit Academy-তে পড়ি — দারুণ! এই লিংকে অ্যাকাউন্ট খুললে তুমি ${freeN ? `আরও ${toBn(freeN)}টি ফ্রি অধ্যায় পাবে, ` : ''}আর বই কিনতে আমার কোড ${code} দিলে ${fmtTk(c.value || give)} ছাড়: ${link}`;
  el.innerHTML = `<div class="ref-card"><div class="ref-top"><span class="ref-gift">🎁</span><div><h3>বন্ধুকে বলো, আয় করো!</h3><p>তোমার কোডে বন্ধু বই কিনলে সে পাবে <b>${fmtTk(c.value || give)} ছাড়</b>, আর বই পৌঁছালে তুমি পাবে <b>${fmtTk(get)}</b> ওয়ালেটে।</p></div></div>
    ${Number(cfg.refPct) > 0 ? `<p class="small">কোর্সে তোমার কোড দিলে বন্ধু পাবে <b>${toBn(cfg.refPct)}% ছাড়</b>, আর তুমিও পাবে <b>${toBn(cfg.refPct)}%</b> ওয়ালেটে।</p>` : ''}<div class="ref-code"><span>তোমার কোড</span><b>${esc(code)}</b><button class="btn small ghost" type="button" data-rc>${ic('copy')} কপি</button></div>
    ${freeN ? `<p class="small ref-free">🎁 বন্ধু তোমার লিংকে অ্যাপে নতুন অ্যাকাউন্ট খুললে <b>দুজনেই আরও ${toBn(freeN)}টি ফ্রি অধ্যায়</b> পাবে।${c.refJoined ? ` এ পর্যন্ত যোগ দিয়েছে <b>${toBn(c.refJoined)}</b> জন।` : ''}</p>` : ''}
    <div class="ref-share"><a class="btn small" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">WhatsApp-এ পাঠাও</a><a class="btn small ghost" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}">Facebook-এ শেয়ার</a>${navigator.share ? '<button class="btn small ghost" type="button" data-rs>অন্যভাবে শেয়ার</button>' : ''}</div>
    <div class="ref-stats"><span><b>${toBn(c.refCount || 0)}</b> জন বন্ধু কিনেছে</span><span><b>${fmtTk(c.refEarned || 0)}</b> আয় হয়েছে</span></div></div>`;
  el.querySelector('[data-rc]').onclick = async () => { try { await navigator.clipboard.writeText(code); toast('কোড কপি হয়েছে', 'ok'); } catch { toast(code); } };
  const sh = el.querySelector('[data-rs]');
  if (sh) sh.onclick = () => navigator.share({ title: 'Orbit Academy', text: msg }).catch(() => {});
}

// ---------------- prices and delivery (the database rule works the same out) ----------------
// a flash sale: the product has salePrice for saleFrom..saleUntil
export const saleOn = (p) => !!p && p.salePrice > 0 && (p.saleFrom || 0) <= Date.now() && Date.now() < (p.saleUntil || 0);
export const effective = (p) => (saleOn(p) ? { ...p, mrp: Math.max(p.mrp || 0, p.price), price: p.salePrice, onSale: true } : p);
// delivery: free over a set amount, or free when paid in advance (if the shop turned that on)
export const inDhaka = (d) => /ঢাকা|dhaka/i.test(String(d || ''));
export function feeFor(sub, cfg, payment, district, cpn) {
  const c = cfg || {};
  if (cpn && cpn.ship) return 0;
  if (c.freeOver > 0 && sub >= c.freeOver) return 0;
  if (payment === 'advance' && c.advOn && c.advFreeShip) return 0;
  if (c.feeIn > 0 && inDhaka(district)) return Number(c.feeIn);
  return Number(c.deliveryFee ?? 60);
}
// "আর ৳X হলে ফ্রি ডেলিভারি" bar
export function freeShipBar(sub, cfg) {
  const over = (cfg || {}).freeOver || 0;
  if (!over) return '';
  if (sub >= over) return '<div class="fs-bar done"><span>ফ্রি ডেলিভারি পেয়ে গেছ!</span><i><em style="width:100%"></em></i></div>';
  return `<div class="fs-bar"><span>আর <b>${fmtTk(over - sub)}</b>-এর বই নিলে ডেলিভারি <b>ফ্রি</b></span><i><em style="width:${Math.round((sub / over) * 100)}%"></em></i></div>`;
}
// any element with data-until="<ms>" shows the time left, every second
const leftTxt = (ms) => { const s = Math.floor(ms / 1000); const d = Math.floor(s / 86400); const h = Math.floor(s / 3600) % 24; const m = Math.floor(s / 60) % 60; const x = s % 60; const p = (n) => toBn(String(n).padStart(2, '0')); return d ? `${toBn(d)} দিন ${p(h)}:${p(m)}:${p(x)}` : `${p(h)}:${p(m)}:${p(x)}`; };
setInterval(() => document.querySelectorAll('[data-until]').forEach((el) => { const ms = +el.dataset.until - Date.now(); el.textContent = ms <= 0 ? 'শেষ' : leftTxt(ms); }), 1000);

// ---------------- combo, cashback ----------------
// "any N books → X% off" (the database works it out the same way); used only when no coupon is applied
export function comboOf(lines, cfg) {
  const c = (cfg || {}).combo || {};
  if (!c.on || !(c.n > 1) || !(c.pct > 0)) return 0;
  const qty = lines.reduce((a, x) => a + (x.qty || 0), 0);
  const sub = lines.reduce((a, x) => a + (x.price || 0) * (x.qty || 0), 0);
  return qty >= c.n ? Math.floor((sub * c.pct) / 100) : 0;
}
export function comboHint(lines, cfg) {
  const c = (cfg || {}).combo || {};
  if (!c.on || !(c.n > 1)) return '';
  const qty = lines.reduce((a, x) => a + (x.qty || 0), 0);
  return qty >= c.n ? `<div class="fs-bar done"><span>কম্বো ছাড় পেয়ে গেছ — ${toBn(c.pct)}%!</span></div>` : `<div class="fs-bar"><span>আর <b>${toBn(c.n - qty)}টি</b> বই নিলে পুরো অর্ডারে <b>${toBn(c.pct)}% ছাড়</b></span><i><em style="width:${Math.round((qty / c.n) * 100)}%"></em></i></div>`;
}
export function cashbackOf(sub, cfg) {
  const c = (cfg || {}).cashback || {};
  if (!c.on || !(c.pct > 0)) return 0;
  const v = Math.floor((sub * c.pct) / 100);
  return c.max > 0 ? Math.min(v, c.max) : v;
}

// "tell a friend" on a result: a picture of the score (when `card` is given), the site and, when referrals
// are on, the student's own link — a friend who signs up through it gets free chapters, so does the student
export async function shareResult({ S, user, sid, settings }, line, card) {
  const cfg = settings || {};
  let link = `${location.origin}/`, code = '';
  if (cfg.refOn !== false && user && sid) {
    code = referCodeOf(sid);
    let c = await S.getOne('coupons', code).catch(() => null);
    if (!c) {
      const value = Math.round(cfg.refDisc ?? 30);
      try { await S.setOne('coupons', code, { ref: user.uid, kind: 'flat', value, active: true, min: 0, createdAt: Date.now() }, false); c = { value }; } catch { c = null; }
    }
    if (c) link = `${location.origin}/#/signup?c=${code}`; else code = '';
  }
  const freeN = Math.round(cfg.refFree ?? 2);
  let text = `${line} তুমিও Orbit Academy-তে প্র্যাকটিস করো: ${link}`;
  if (code) text += freeN > 0 ? `\nএই লিংকে অ্যাকাউন্ট খুললে আরও ${toBn(freeN)}টি অধ্যায় ফ্রি।` : `\nআমার কোড ${code} দিলে বই বা কোর্সে ছাড় পাবে।`;
  if (card) {
    try {
      const file = await cardImage(card, code, freeN);
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      // a computer: save the picture, then open WhatsApp with the text
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch { /* no picture: the text alone still goes */ }
  } else if (navigator.share) { try { await navigator.share({ title: 'Orbit Academy', text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

// the result picture, 1080 x 1080, in the site's colours (lavender, butter, ink)
async function cardImage({ title, big, sub }, code, freeN) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1080;
  const g = c.getContext('2d');
  try { await document.fonts.load('700 60px "Hind Siliguri"'); } catch { /* the plain font will do */ }
  const bg = g.createLinearGradient(0, 0, 1080, 1080); bg.addColorStop(0, '#7b6cf8'); bg.addColorStop(1, '#4a3bd0');
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1080);
  // soft rings for depth
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 60;
  g.beginPath(); g.arc(940, 150, 220, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(120, 980, 260, 0, Math.PI * 2); g.stroke();
  const text = (s, y, size, color, weight = 700) => {
    g.fillStyle = color; g.textAlign = 'center';
    let px = size; do { g.font = `${weight} ${px}px "Hind Siliguri", sans-serif`; px -= 4; } while (g.measureText(s).width > 920 && px > 24);
    g.fillText(s, 540, y);
  };
  text('Orbit Academy', 140, 52, '#ffd66b');
  text(title || 'আমার ফল', 290, 64, '#ffffff');
  // the score in a butter disc
  g.fillStyle = '#ffd66b'; g.beginPath(); g.arc(540, 530, 190, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#17142a'; g.textAlign = 'center';
  let px = 150; do { g.font = `700 ${px}px "Hind Siliguri", sans-serif`; px -= 6; } while (g.measureText(big).width > 330 && px > 40);
  g.textBaseline = 'middle'; g.fillText(big, 540, 540); g.textBaseline = 'alphabetic';
  if (sub) text(sub, 800, 40, 'rgba(255,255,255,.9)', 500);
  // the invitation strip
  g.fillStyle = 'rgba(23,20,42,.35)'; g.fillRect(0, 880, 1080, 200);
  text(code && freeN > 0 ? `আমার লিংকে যোগ দিলে ${toBn(freeN)}টি অধ্যায় ফ্রি` : 'তুমিও প্র্যাকটিস করো', 960, 44, '#ffffff');
  text(location.host + (code ? `  ·  কোড ${code}` : ''), 1030, 36, '#ffd66b', 500);
  const blob = await new Promise((done) => c.toBlob(done, 'image/png'));
  return new File([blob], 'orbit-result.png', { type: 'image/png' });
}
