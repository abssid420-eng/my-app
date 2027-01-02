import { onlineBonus } from './ui.js';
// Student side of the bookshop: a store front with search, categories and sorting; a page for each
// book with "look inside" pages, details, price and discount; a cart and one checkout for up to
// four different books (paid from the wallet, or cash on delivery).
import { $, $$, esc, toBn, toast, ic, icon, once, openVideo, confirmBox, smallImg } from './ui.js';
import { agreeHtml, agreed, bindAgree } from './agree.js';
import { normalizePhone } from './store.js';
import { watchLead } from './leads.js';
import { isEn } from './i18n.js';
import { shopCtx, visible, demoTag } from './shop.js';
import { freeDays, freeDaysLine, catOf, catTabs, bySection } from './perks.js';
import * as pixel from './pixel.js';
import * as an from './analytics.js';
import { couponBox, effective, feeFor, freeShipBar, saleOn, comboOf, comboHint, cashbackOf, creditOf } from './coupon.js';
import { askRestock, drawReviews, askBulk, watchPrice, showChat } from './shopx.js';
import { buyNote } from './trust.js';
import { giftText } from './giftcode.js';
import { itemJson, startJson } from './cdn.js';
// the gift code card comes inside printed books, sets, notes and test papers (not stationery)
// (a book from another publisher has no Orbit code inside: its free days are set to 0)
const hasGift = (p) => freeDays(p) > 0 && ['book', 'bundle', 'notes', 'paper'].includes((p && p.type) || 'book');
const giftLine = (txt) => `<div class="bk-gift">🎁 <span>${esc(txt)}</span></div>`;

const C = () => shopCtx();
// a book that comes with app practice: say which subjects open (after the book is delivered)
function unlockBox(p) {
  const keys = p.unlocks || [];
  if (!keys.length) return '';
  const cur = C().cur;
  const name = (k) => { const [lv, sid] = k.split('_'); const sub = cur && cur.levels && cur.levels[lv] && cur.levels[lv].subjects.find((x) => x.id === sid); return sub ? `${lv.toUpperCase()} ${sub.name}` : k.toUpperCase(); };
  return `<div class="bk-unl">${ic('unlock')}<div><b>এই বইয়ের সাথে অ্যাপে ফ্রি</b><span>${keys.map((k) => esc(name(k))).join(', ')} — সব অধ্যায়ের MCQ প্র্যাকটিস ও মডেল টেস্ট। বই হাতে পৌঁছানোর পর তোমার অ্যাকাউন্টে খুলে যাবে।</span></div></div>`;
}
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const TYPES = { book: 'বই', bundle: 'বইয়ের সেট', notes: 'নোট/শীট', paper: 'মডেল টেস্ট পেপার', accessory: 'স্টেশনারি ও এক্সেসরিজ', other: 'অন্যান্য' };
const offPct = (p) => (p.mrp > p.price ? Math.round((p.mrp - p.price) / p.mrp * 100) : 0);
const coverOf = (p) => p.cover || p.image || '';
const coverSm = (p) => smallImg(coverOf(p)); // for cards, cart rows and suggestions
const ytId = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ''; };
const MAX_ITEMS = 4; // different books in one order (the database checks each one's price)
let cache = null; // products, kept while moving between shop pages
let state = { q: '', type: '', subj: '', sort: 'pop' };

async function products(force) {
  if (!cache || force) {
    // a visitor browsing gets the list from the CDN (covers by address); the cart and orders read the database
    const fast = !force && !C().user && !C().staff ? await startJson() : null;
    const all = fast && fast.products ? fast.products : await C().S.listCached('products', 'published', true);
    // every class is listed; the student's own comes first (perks.js sections)
    cache = all.filter(visible).map(effective).map((p) => (p.preorder ? { ...p, stock: -1 } : p)); // a pre-order book can always be ordered
    // a set is sold out when any of its books is
    cache = cache.map((p) => (p.type === 'bundle' && (p.includes || []).some((x) => { const q = all.find((y) => y.id === x); return !q || q.stock === 0; }) ? { ...p, stock: 0 } : p));
  }
  return cache;
}

// ---------------- cart ----------------
// a visitor's cart is kept as "guest" and joins their own cart when they log in
const cartKey = () => 'orbit_cart_' + (C().user ? C().user.uid : 'guest');
let hooks = {};
export const setGuestHooks = (h) => { hooks = h; };
export function mergeGuestCart() {
  let guest = [];
  try { guest = JSON.parse(localStorage.getItem('orbit_cart_guest') || '[]'); } catch { /* none */ }
  if (!guest.length) return;
  const mine = getCart();
  for (const g of guest) { const it = mine.find((x) => x.id === g.id); if (it) it.qty = Math.min(20, Math.max(it.qty, g.qty)); else if (mine.length < MAX_ITEMS) mine.push(g); }
  localStorage.removeItem('orbit_cart_guest');
  setCart(mine);
}
export const getCart = () => { try { return JSON.parse(localStorage.getItem(cartKey()) || '[]'); } catch { return []; } };
const setCart = (c) => { localStorage.setItem(cartKey(), JSON.stringify(c)); drawFab(); snapCart(c); };
// a logged-in student's cart is also kept on the server for a while, so the shop can call a student
// who left books in the cart ("ফেলে রাখা কার্ট" in admin); emptied when they order
let snapT = null;
function snapCart(c) {
  if (!C().user || C().staff) return;
  clearTimeout(snapT);
  snapT = setTimeout(async () => {
    try {
      if (!c.length) { await C().S.delOne('carts', C().user.uid); return; }
      const list = cache || [];
      const items = c.map((x) => { const p = list.find((q) => q.id === x.id) || {}; return { id: x.id, title: p.title || '', qty: x.qty, price: p.price || 0 }; });
      const prof = C().profile || {};
      await C().S.setOne('carts', C().user.uid, { uid: C().user.uid, name: prof.name || '', phone: prof.phone || '', items, value: items.reduce((a, x) => a + x.price * x.qty, 0), at: Date.now() }, false);
    } catch { /* not kept, no harm */ }
  }, 2500);
}
const cartCount = () => getCart().reduce((a, x) => a + x.qty, 0);
function addToCart(p, qty = 1) {
  if (p.demo) { toast('নমুনা পণ্য — শুধু দেখার জন্য, কেনা যাবে না', 'bad'); return false; }
  const c = getCart();
  const it = c.find((x) => x.id === p.id);
  if (!it && c.length >= MAX_ITEMS) { toast(`একটা অর্ডারে সর্বোচ্চ ${toBn(MAX_ITEMS)} রকম বই — আগে এগুলো অর্ডার করো`, 'bad'); return false; }
  const max = p.stock >= 0 ? p.stock : 20;
  if (it) it.qty = Math.min(max, Math.min(20, it.qty + qty)); else c.push({ id: p.id, qty: Math.min(max, qty) });
  setCart(c);
  pixel.addToCart(p, qty);
  an.addedToCart(p.id);
  return true;
}
function drawFab() {
  let f = $('#cartFab');
  const n = cartCount();
  const onShop = /^#\/(shop|book)/.test(location.hash);
  if (!n || !onShop) { if (f) f.remove(); return; }
  if (!f) { f = document.createElement('button'); f.id = 'cartFab'; f.className = 'cart-fab'; f.onclick = () => C().go('#/cart'); document.body.appendChild(f); }
  f.innerHTML = `${ic('cart')}<span>কার্ট</span><b>${toBn(n)}</b>`;
}
window.addEventListener('hashchange', () => setTimeout(drawFab, 0));

// ---------------- a book card ----------------
const card = (p) => { const off = offPct(p); return `<button class="bk-card" data-b="${esc(p.id)}">${off ? `<span class="bk-off">${toBn(off)}%<br>ছাড়</span>` : ''}
  <span class="bk-cover" style="${coverOf(p) ? `background-image:url('${esc(coverSm(p))}')` : ''}">${coverOf(p) ? '' : icon('book')}${p.previewCount || p.previewPdf ? '<span class="bk-peek">একটু পড়ে দেখুন</span>' : ''}${p.video ? `<span class="bk-vid">${icon('play')}</span>` : ''}${demoTag(p)}</span>
  <span class="bk-info"><b class="bk-title">${esc(p.title)}</b><span class="bk-author">${esc(p.author || TYPES[p.type] || '')}</span>
  ${p.preorder ? '<span class="bk-flash pre">প্রি-অর্ডার</span>' : ''}${p.onSale ? '<span class="bk-flash">ফ্ল্যাশ সেল</span>' : ''}<span class="bk-price">${off ? `<s>${fmtTk(p.mrp)}</s> ` : ''}<b>${fmtTk(p.price)}</b></span>${p.stock === 0 ? '<span class="bk-out">স্টক শেষ</span>' : ''}</span>${p.type === 'bundle' ? `<span class="bun-tag">📦 ${toBn((p.includes || []).length)}টি বইয়ের সেট</span>` : ''}</button>`; };

// ---------------- store front ----------------
export async function renderShop() {
  C().setTop('বই ও ম্যাটেরিয়াল', true);
  C().root.innerHTML = '<div class="spinner"></div>';
  showChat();
  let list;
  try { list = await products(true); } catch (e) { C().root.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const subjects = [...new Set(list.map((p) => p.subject).filter(Boolean))];
  const types = Object.keys(TYPES).filter((t) => list.some((p) => p.type === t));
  C().root.innerHTML = `<div class="shop-top"><label class="shop-search">${ic('search')}<input id="sq" placeholder="বই, লেখক বা বিষয় খোঁজো" value="${esc(state.q)}"></label>
      <button class="btn ghost" id="toOrders">${ic("truck")} <span class="hide-sm">${C().user ? "আমার অর্ডার" : "অর্ডার ট্র্যাক"}</span></button><button class="btn ghost" id="toBulk" title="স্কুল/কোচিং-এর জন্য বেশি কপি">🏫 <span class="hide-sm">বেশি কপি</span></button></div>
    ${catTabs(list, (C().profile || {}).level, state.cat || '')}
    ${types.length > 1 ? `<div class="pills days subj-pills"><button data-ty="" class="${state.type ? '' : 'on'}">সব</button>${types.map((t) => `<button data-ty="${t}" class="${state.type === t ? 'on' : ''}">${TYPES[t]}</button>`).join('')}</div>` : ''}
    <div class="row-between" style="margin:8px 2px">${subjects.length > 1 ? `<select class="input" id="ssj" style="width:auto"><option value="">সব বিষয়</option>${subjects.map((x) => `<option ${state.subj === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : '<span></span>'}
      <select class="input" id="sso" style="width:auto">${[['pop', 'জনপ্রিয়'], ['new', 'নতুন আগে'], ['low', 'দাম: কম থেকে বেশি'], ['high', 'দাম: বেশি থেকে কম'], ['off', 'সবচেয়ে বেশি ছাড়']].map(([k, n]) => `<option value="${k}" ${state.sort === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    ${flashBanner()}<div id="shopBody"></div>`;
  const draw = () => {
    const q = state.q.trim().toLowerCase();
    let shown = list.filter((p) => (!state.cat || catOf(p) === state.cat) && (!state.type || p.type === state.type) && (!state.subj || p.subject === state.subj)
      && (!q || `${p.title} ${p.author || ''} ${p.subject || ''} ${p.publisher || ''}`.toLowerCase().includes(q)));
    const by = { pop: (a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0), new: (a, b) => (b.createdAt || 0) - (a.createdAt || 0), low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price, off: (a, b) => offPct(b) - offPct(a) };
    shown = shown.sort(by[state.sort]);
    const feat = !q && !state.cat && !state.type && !state.subj ? list.filter((p) => p.featured) : [];
    $('#shopBody').innerHTML = (feat.length ? `<div class="section-h"><h3>${ic('star')} বিশেষ ও বেস্টসেলার</h3></div><div class="bk-row-scroll">${feat.map(card).join('')}</div><div class="section-h"><h3>সব বই ও ম্যাটেরিয়াল</h3></div>` : '')
      + (shown.length ? (!state.cat ? bySection(shown,(C().profile || {}).level, 'bk-grid', card) : `<div class="bk-grid">${shown.map(card).join('')}</div>`) : `<div class="card empty-state"><div class="big">${icon('book')}</div>${list.length ? 'কিছু মেলেনি — অন্যভাবে খোঁজো।' : 'শিগগিরই বই ও ম্যাটেরিয়াল আসছে!'}</div>`);
    $$('[data-b]').forEach((b) => b.onclick = () => C().go('#/book/' + b.dataset.b));
  };
  let sqT = null;
  $('#sq').oninput = (e) => { state.q = e.target.value; draw(); clearTimeout(sqT); sqT = setTimeout(() => pixel.search(state.q), 1200); };
  $$('[data-cat]').forEach((b) => b.onclick = () => { state.cat = b.dataset.cat; $$('[data-cat]').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
  $$('[data-ty]').forEach((b) => b.onclick = () => { state.type = b.dataset.ty; $$('[data-ty]').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
  if ($('#ssj')) $('#ssj').onchange = (e) => { state.subj = e.target.value; draw(); };
  $('#sso').onchange = (e) => { state.sort = e.target.value; draw(); };
  $('#toOrders').onclick = () => C().go(C().user ? '#/orders' : '#/track'); // visitors track by order number
  $('#toBulk').onclick = () => askBulk(list.filter((p) => !p.demo && p.type !== 'accessory'));
  draw();
  drawFab();
}

// ---------------- one book ----------------
export async function renderBook(id) {
  C().setTop('বই', true);
  C().root.innerHTML = '<div class="spinner"></div>';
  const guest = !C().user && !C().staff;
  const [list, ready] = await Promise.all([products().catch(() => []), guest ? itemJson('b', id) : null]);
  const p = ready && ready.item ? effective(ready.item) : guest ? effective(await C().S.getOne('products', id).catch(() => null)) : list.find((x) => x.id === id) || effective(await C().S.getOne('products', id).catch(() => null));
  if (!p || (!p.published && !C().staff)) { C().root.innerHTML = '<div class="card">বইটা পাওয়া যায়নি।</div>'; return; }
  C().setTop(TYPES[p.type] || 'বই', true);
  pixel.viewProduct(p);
  // product details in the page (schema.org) — Facebook's Pixel reads them to match the catalog
  try { document.getElementById('ldp')?.remove(); const s = document.createElement('script'); s.type = 'application/ld+json'; s.id = 'ldp'; s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', productID: p.id, sku: p.id, name: p.title, description: String(p.desc || p.title).slice(0, 500), brand: { '@type': 'Brand', name: p.publisher || 'Orbit Academy' }, ...(/^https?:/.test(coverOf(p)) ? { image: coverOf(p) } : {}), offers: { '@type': 'Offer', price: p.price, priceCurrency: 'BDT', availability: p.stock === 0 ? 'https://schema.org/OutOfStock' : p.preorder ? 'https://schema.org/PreOrder' : 'https://schema.org/InStock', url: location.href } }); document.head.appendChild(s); } catch { /* not needed */ }
  const off = offPct(p);
  const fee = Number((C().settings || {}).deliveryFee ?? 60);
  const related = list.filter((x) => x.id !== p.id && ((p.subject && x.subject === p.subject) || x.type === p.type)).slice(0, 8);
  const spec = [['নাম', p.title], [p.type === 'accessory' ? 'ব্র্যান্ড' : 'লেখক', p.author], ['প্রকাশনী', p.publisher], ['সংস্করণ', p.edition], ['পৃষ্ঠা', p.pages ? toBn(p.pages) : ''], ['ISBN', p.isbn], ['ভাষা', p.language], ['বাঁধাই', p.type === 'book' ? p.binding : ''], ['লেভেল', p.level ? p.level.toUpperCase() : ''], ['বিষয়', p.subject]].filter(([, x]) => x);
  const hasPeek = p.previewCount || p.previewPdf;
  let qty = 1;
  C().root.innerHTML = `<div class="bk-page">
    <div class="bk-gallery">${p.previewCount || p.previewPdf ? '<button type="button" class="peek-tag">একটু পড়ে দেখুন <span>⤵</span></button>' : ''}<div class="bk-big ${p.previewCount || p.previewPdf ? 'can-read' : ''}" style="${coverOf(p) ? `background-image:url('${esc(coverOf(p))}')` : ''}">${coverOf(p) ? '' : icon('book')}${off ? `<span class="bk-off big">${toBn(off)}%<br>ছাড়</span>` : ''}</div>
      ${p.video ? `<button class="btn block vid-btn" id="pvid">${ic('play')} ভিডিওতে দেখুন</button>` : ''}
      ${hasPeek ? `<button class="btn block ghost peek-btn" id="peek">${ic('eye')} একটু পড়ে দেখুন${p.previewCount ? ` (${toBn(p.previewCount)} পৃষ্ঠা)` : ''}</button>` : ''}</div>
    <div class="bk-main">
      <h1 class="bk-h">${esc(p.title)} ${demoTag(p)}</h1>
      ${p.author ? `<p class="bk-by">${p.type === 'accessory' ? 'ব্র্যান্ড' : 'লেখক'}: <b>${esc(p.author)}</b></p>` : ''}
      <p class="small muted">${[TYPES[p.type], p.publisher, p.edition].filter(Boolean).map(esc).join(' · ')}</p>
      ${p.type !== 'accessory' && (p.level || p.subject) ? `<p class="bk-tags">${p.level ? `<span>${esc(String(p.level).toUpperCase())}</span>` : ''}${p.subject ? `<span>${esc(p.subject)}</span>` : ''}<span>${esc(p.language || 'বাংলা')}</span></p>` : ''}
      ${p.preorder ? `<div class="pre-chip">প্রি-অর্ডার চলছে${p.release ? ' — বই আসবে ' + esc(p.release) : ''}। এখন অর্ডার দিলে বই বের হলেই প্রথমে তোমার কাছে যাবে।</div>` : ''}${p.onSale ? `<div class="flash-chip">ফ্ল্যাশ সেল চলছে — শেষ হবে <b data-until="${p.saleUntil}"></b></div>` : ''}<div class="bk-pricebox"><div><b class="bk-now">${fmtTk(p.price)}</b>${off ? ` <s class="muted">${fmtTk(p.mrp)}</s><br><span class="off-chip">${toBn(off)}% ছাড়</span> <span class="small ok-text">${fmtTk(p.mrp - p.price)} সাশ্রয়</span>` : ''}</div>
        <span class="small ${p.stock === 0 ? 'bad-text' : 'ok-text'}">${p.stock === 0 ? `${ic('xCircle')} স্টক শেষ` : p.stock > 0 && p.stock <= ((C().settings || {}).lowShow || 10) ? `${ic('alert')} মাত্র ${toBn(p.stock)}টি বাকি` : `${ic('check')} স্টকে আছে`}</span></div>${hasGift(p) ? giftLine(giftText(C().settings)) : ''}
      ${!p.published ? '<div class="card demo-note">ড্রাফট — শুধু আপনি দেখছেন। অ্যাডমিন থেকে পাবলিশ করলে সবাই দেখবে ও কিনতে পারবে।</div>' : p.demo ? '<div class="card demo-note">এটা <b>নমুনা</b> — দেখতে কেমন হয় বোঝার জন্য। শুধু আপনি (অ্যাডমিন/শিক্ষক) দেখছেন, ছাত্ররা দেখবে না, কেনাও যাবে না।</div>' : p.stock === 0 ? `<button class="btn big block restock-btn" id="wantBk">স্টকে এলে আমাকে জানাও</button>` : `<div class="bk-buy"><div class="qty"><button id="qm" aria-label="কমাও">${ic('minus')}</button><b id="qv">১</b><button id="qp" aria-label="বাড়াও">${ic('plus')}</button></div>
        <button class="btn ghost big grow" id="addC">${ic('cart')} কার্টে যোগ করো</button><button class="btn big grow" id="buyNow">${p.preorder ? "📅 প্রি-অর্ডার করো" : "এখনই কিনুন"}</button></div>`}
      ${p.demo || p.stock === 0 ? "" : `<button class="linkbtn small pw-btn" id="pwBtn" ${localStorage.getItem("orbit_pw_" + p.id) ? "disabled" : ""}>${localStorage.getItem("orbit_pw_" + p.id) ? "✅ দাম কমলে জানাব" : "🔔 দাম কমলে বা সেল এলে জানাও"}</button>`}
      ${unlockBox(p)}
      ${freeDays(p) ? `<p class="sub-perk">${ic('gift')} ${freeDaysLine(p, 'বই হাতে পাওয়ার পর')}</p>` : ''}
      <div class="bk-ship">${ic('truck')}<div><b>ডেলিভারি চার্জ</b>${Number((C().settings || {}).feeIn) > 0 ? `<span>ঢাকার ভেতরে <em>${fmtTk(Number((C().settings || {}).feeIn))}</em></span><span>ঢাকার বাইরে <em>${fmtTk(fee)}</em></span>` : `<span>সারাদেশে <em>${fmtTk(fee)}</em></span>`}${(C().settings || {}).freeOver > 0 ? `<span class="ok-text">${fmtTk((C().settings || {}).freeOver)} বা বেশি কিনলে ডেলিভারি ফ্রি</span>` : ''}</div></div>
      <div class="bk-trust"><span>${ic('lock')}<b>নিরাপদ পেমেন্ট</b><small>বিকাশ, নগদ, কার্ড</small></span><span>${ic('wallet')}<b>ক্যাশ অন ডেলিভারি</b><small>বা অনলাইন পেমেন্ট</small></span><span>${ic('send')}<b>অর্ডার ট্র্যাক</b><small>কুরিয়ারে কোথায় দেখো</small></span><span>${ic('chat')}<b>সাহায্য</b><small>WhatsApp-এ জিজ্ঞেস করো</small></span></div>
    </div></div>
    ${p.video ? `<div class="card vid-card" id="pvid2"><span class="vid-thumb" style="${ytId(p.video) ? `background-image:url('https://img.youtube.com/vi/${ytId(p.video)}/hqdefault.jpg')` : ''}"><span class="vid-play">${icon('play')}</span></span><div><h3 style="margin:0 0 4px">ভিডিওতে বুঝে নাও</h3><p class="small muted" style="margin:0">এই ${TYPES[p.type] || 'পণ্য'}-এ কী আছে, কীভাবে ব্যবহার করবে — এক ভিডিওতে।</p></div></div>` : ''}
    ${p.desc ? `<div class="card"><h3>বিবরণ</h3><p class="bk-desc">${esc(p.desc)}</p><button type="button" class="linkbtn bk-more" hidden>আরও পড়ুন</button></div>` : ''}
    ${p.type === 'bundle' && (p.includes || []).length ? `<div class="card bun-box"><h3>এই সেটে যা যা পাবে</h3><div class="bun-items">${p.includes.map((x) => list.find((q) => q.id === x)).filter(Boolean).map((q) => `<button class="bun-item" data-b="${esc(q.id)}"><span class="bk-thumb" style="${coverOf(q) ? `background-image:url('${esc(coverSm(q))}')` : ''}">${coverOf(q) ? '' : icon('book')}</span><span class="grow"><b>${esc(q.title)}</b><span class="small muted">আলাদা দাম ${fmtTk(q.price)}</span></span></button>`).join('')}</div>${p.mrp > p.price ? `<div class="bun-save">আলাদা কিনলে <s>${fmtTk(p.mrp)}</s> → সেটে <b>${fmtTk(p.price)}</b> · তুমি বাঁচাচ্ছ <b>${fmtTk(p.mrp - p.price)}</b> 🎉</div>` : ''}</div>` : ''}
    ${(p.highlights || []).length ? `<div class="card"><h3>যা থাকছে</h3><ul class="bk-hl">${p.highlights.map((h) => `<li>${ic('check')} ${esc(h)}</li>`).join('')}</ul></div>` : ''}
    <div class="card"><h3>${p.type === 'accessory' ? 'পণ্যের তথ্য' : 'বইয়ের তথ্য'}</h3><table class="spec">${spec.map(([k, x]) => `<tr><th>${k}</th><td>${esc(String(x))}</td></tr>`).join('')}</table></div>
    <div id="togBox"></div>
    <div id="rvBox"></div>
    ${related.length ? `<div class="section-h"><h3>এগুলোও দেখতে পারো</h3></div><div class="bk-row-scroll">${related.map(card).join('')}</div>` : ''}`;
  if ($('#buyNow') && !p.demo) stickyBuy(p);
  // a long description shows its beginning first
  const about = $('.bk-desc', C().root);
  if (about && about.scrollHeight > about.clientHeight + 4) { const more = $('.bk-more', C().root); more.hidden = false; more.onclick = () => { about.classList.toggle('open'); more.textContent = about.classList.contains('open') ? 'কম দেখাও' : 'আরও পড়ুন'; }; }
  if ($('#wantBk')) $('#wantBk').onclick = () => askRestock(p);
  if ($('#pwBtn')) $('#pwBtn').onclick = () => watchPrice(p);
  drawReviews(p);
  pageTabs(p);
  showChat();
  drawTogether(p, list);
  if ($('#peek')) $('#peek').onclick = () => openReader(p);
  $$('.peek-tag, .bk-big.can-read').forEach((b) => { b.onclick = () => openReader(p); });
  if ($('#pvid')) $('#pvid').onclick = () => openVideo(p.video, p.title);
  if ($('#pvid2')) $('#pvid2').onclick = () => openVideo(p.video, p.title);
  const setQ = (n) => { const max = p.stock >= 0 ? p.stock : 20; qty = Math.max(1, Math.min(max, Math.min(20, n))); $('#qv').textContent = toBn(qty); };
  if ($('#qm')) { $('#qm').onclick = () => setQ(qty - 1); $('#qp').onclick = () => setQ(qty + 1); }
  if ($('#addC')) $('#addC').onclick = () => { if (addToCart(p, qty)) toast('কার্টে যোগ হয়েছে', 'ok'); };
  if ($('#buyNow')) $('#buyNow').onclick = () => { if (addToCart(p, qty) || getCart().some((x) => x.id === p.id)) C().go('#/cart'); };
  $$('[data-b]').forEach((b) => b.onclick = () => C().go('#/book/' + b.dataset.b));
  drawFab();
}

// short tabs that jump to the parts of a product page, and a share button
function pageTabs(p) {
  const top = $('.bk-page', C().root);
  if (!top) return;
  const cards = [...C().root.querySelectorAll(':scope > .card, :scope > #rvBox')];
  const byTitle = (re) => cards.find((c) => re.test(c.querySelector('h3')?.textContent || ''));
  const parts = [['বিবরণ', byTitle(/বিবরণ/)], ['যা থাকছে', byTitle(/যা থাকছে/)], ['তথ্য', byTitle(/তথ্য/)], ['মতামত', $('#rvBox', C().root)]].filter((x) => x[1]);
  const nav = document.createElement('nav');
  nav.className = 'bk-tabs';
  nav.innerHTML = `${p.previewCount || p.previewPdf ? `<button type="button" class="bk-read">${ic('book')} পড়ে দেখুন</button>` : ''}${parts.map(([n], i) => `<button type="button" data-j="${i}">${n}</button>`).join('')}<button type="button" class="bk-share" aria-label="শেয়ার">${ic('send')} শেয়ার</button>`;
  top.after(nav);
  $$('[data-j]', nav).forEach((b) => b.onclick = () => { const el = parts[+b.dataset.j][1]; window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 112, behavior: 'smooth' }); });
  if ($('.bk-read', nav)) $('.bk-read', nav).onclick = () => openReader(p);
  if (C().staff && p.type !== 'accessory' && !p.previewCount && !p.previewPdf) nav.insertAdjacentHTML('afterend', '<p class="small muted bk-nopeek">"একটু পড়ে দেখুন" বোতাম আনতে অ্যাডমিনে এই বইয়ের সূচিপত্র বা নমুনা পাতা আপলোড করুন (শুধু আপনি এই লেখা দেখছেন)।</p>');
  $('.bk-share', nav).onclick = async () => {
    const url = `${location.origin}${location.pathname}#/book/${p.id}`;
    try { if (navigator.share) await navigator.share({ title: p.title, url }); else { await navigator.clipboard.writeText(url); toast('লিংক কপি হয়েছে', 'ok'); } } catch (e) { /* closed without sharing */ }
  };
}

// shown once the page's own buy buttons have scrolled away (phones)
function stickyBuy(p) {
  const n = String((C().settings || {}).waNumber || '').replace(/\D/g, '').replace(/^88/, '');
  const bar = document.createElement('div');
  bar.className = 'bk-buybar';
  bar.innerHTML = `<div class="grow"><b>${fmtTk(p.price)}</b>${p.mrp > p.price ? ` <s>${fmtTk(p.mrp)}</s>` : ''}</div>${/^01\d{9}$/.test(n) ? `<a class="btn lp-wa" href="https://wa.me/88${n}?text=${encodeURIComponent(`${p.title} — এই বইটা সম্পর্কে জানতে চাই`)}" target="_blank" rel="noopener" aria-label="WhatsApp">${ic('chat')}</a>` : ''}<button class="btn">${ic('cart')} এখনই কিনুন</button>`;
  const cartBtn = document.createElement('button');
  cartBtn.type = 'button';
  cartBtn.className = 'btn ghost bar-cart';
  cartBtn.setAttribute('aria-label', 'কার্টে যোগ করো');
  cartBtn.innerHTML = ic('cart');
  bar.querySelector('button').before(cartBtn);
  cartBtn.onclick = () => $('#addC') && $('#addC').click();
  bar.querySelector('button:not(.bar-cart)').onclick = () => $('#buyNow') && $('#buyNow').click();
  C().root.appendChild(bar);
  const nav = document.querySelector('.bnav');
  if (nav && nav.offsetHeight) bar.style.bottom = `${nav.offsetHeight + 6}px`;
  // (stops listening by itself once the page is left)
  const look = () => { const b = $('#buyNow'); if (!bar.isConnected || !b) return window.removeEventListener('scroll', look); return bar.classList.toggle('show', b.getBoundingClientRect().bottom < 0); };
  window.addEventListener('scroll', look, { passive: true });
}

// ---------------- "look inside" reader ----------------
// The sample reads like a PDF: every page one under the other, scrolled down; the page number in the
// top bar follows the scroll; a blank page of the print file (bookprev/blank.json) is left out.
let blankList = null;
const blanks = () => (blankList = blankList || fetch('bookprev/blank.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
  .then((o) => new Set(Object.entries(o).flatMap(([d, fs]) => fs.map((f) => `bookprev/${d}/${f}`)))));
export async function openReader(p) {
  if (!p.previewCount && p.previewPdf) { window.open(p.previewPdf, '_blank', 'noopener'); return; }
  const ov = document.createElement('div');
  ov.className = 'reader rd-scroll';
  ov.innerHTML = `<div class="rd-top"><b>${esc(p.title)}</b><span id="rdN"></span><button id="rdZ" aria-label="বড় করো">${ic('search')}</button><button id="rdX" aria-label="বন্ধ">${ic('close')}</button></div>
    <div class="rd-stage" id="rdS"><div class="spinner"></div></div>`;
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';
  let io = null;
  const close = () => { if (io) io.disconnect(); ov.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', key); };
  const st = $('#rdS', ov);
  const key = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); st.scrollBy({ top: st.clientHeight * .85, behavior: 'smooth' }); }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); st.scrollBy({ top: -st.clientHeight * .85, behavior: 'smooth' }); }
  };
  document.addEventListener('keydown', key);
  $('#rdX', ov).onclick = close;
  let pages = [];
  try {
    const [list, skip] = await Promise.all([C().S.listCached('productPages', 'pid', p.id), blanks()]);
    pages = list.sort((x, y) => x.i - y.i).filter((pg) => ![...skip].some((b) => String(pg.img || '').split('?')[0].endsWith(b)));
  } catch (e) { st.innerHTML = `<p style="color:#fff">খোলা গেল না: ${esc(e.message)}</p>`; return; }
  const n = pages.length;
  st.innerHTML = `${pages.map((pg, k) => `<figure class="rd-pg" data-k="${k}"><img src="${esc(pg.img)}" alt="পৃষ্ঠা ${k + 1}" ${k > 1 ? 'loading="lazy"' : ''} decoding="async"><figcaption>${toBn(k + 1)} / ${toBn(n)}</figcaption></figure>`).join('')}
    <div class="rd-end">${icon('book')}<h2>পুরো বইটা পড়তে চাও?</h2><p>${esc(p.title)} — ${fmtTk(p.price)}</p><button class="btn big gold" id="rdBuy">${ic('cart')} কার্টে যোগ করো</button><button class="btn ghost" id="rdAgain">আবার প্রথম থেকে</button></div>`;
  const num = $('#rdN', ov);
  num.textContent = n ? `পৃষ্ঠা ১ / ${toBn(n)}` : '';
  // the page that fills most of the screen is the one being read
  io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) num.textContent = `পৃষ্ঠা ${toBn(+e.target.dataset.k + 1)} / ${toBn(n)}`;
  }, { root: st, rootMargin: '-45% 0px -45% 0px' });
  $$('.rd-pg', st).forEach((f) => io.observe(f));
  let zoom = false;
  $('#rdZ', ov).onclick = () => {
    // zoom keeps the reader on the same page
    const at = st.scrollTop / Math.max(1, st.scrollHeight);
    zoom = !zoom; st.classList.toggle('zoom', zoom);
    st.scrollTop = at * st.scrollHeight;
  };
  if ($('#rdBuy', ov)) $('#rdBuy', ov).onclick = () => { if (addToCart(p, 1)) { toast('কার্টে যোগ হয়েছে', 'ok'); close(); } };
  $('#rdAgain', ov).onclick = () => st.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------------- cart & checkout ----------------
export async function renderCart() {
  C().setTop('আমার কার্ট', true);
  C().root.innerHTML = '<div class="spinner"></div>';
  const list = await products(true).catch(() => []);
  const cfg = C().settings || {};
  // drop what is no longer sold, keep counts within stock
  const cart = getCart().map((x) => ({ ...x, p: list.find((p) => p.id === x.id) })).filter((x) => x.p && x.p.stock !== 0)
    .map((x) => ({ ...x, qty: Math.max(1, Math.min(x.p.stock >= 0 ? x.p.stock : 20, x.qty)) }));
  setCart(cart.map(({ id, qty }) => ({ id, qty })));
  if (!cart.length) { C().root.innerHTML = `<div class="card empty-state"><div class="big">${icon('cart')}</div>কার্ট খালি।<div class="spacer"></div><button class="btn" id="toShop">বই দেখো</button></div>`; $('#toShop').onclick = () => C().go('#/shop'); return; }
  const prof = C().profile;
  const last = JSON.parse(localStorage.getItem('orbit_addr') || '{}');
  const sub = cart.reduce((a, x) => a + x.p.price * x.qty, 0);
  const save = cart.reduce((a, x) => a + Math.max(0, (x.p.mrp || 0) - x.p.price) * x.qty, 0);
  // books often bought with these (worked out from orders in the admin analytics) — not already in the cart
  const inCart = new Set(cart.map((x) => x.id));
  const sugg = [...new Set(cart.flatMap((x) => x.p.pairs || []))].filter((id) => !inCart.has(id)).map((id) => list.find((p) => p.id === id)).filter((p) => p && p.stock !== 0).slice(0, 4);
  // "pay first" is paid right here through the gateway
  const online = !!(cfg.advOn && cfg.sslOn && C().S.startOrderPay);
  const payOpt = (v, ico, t, s, on) => `<label><input type="radio" name="pay" value="${v}" ${on ? 'checked' : ''}><span>${ic(ico)} ${t}<small>${s}</small></span></label>`;
  C().root.innerHTML = `<div class="cart-list">${cart.map((x) => `<div class="cart-row" data-id="${esc(x.id)}"><span class="bk-thumb" style="${coverOf(x.p) ? `background-image:url('${esc(coverSm(x.p))}')` : ''}">${coverOf(x.p) ? '' : icon('book')}</span>
      <div class="grow"><b>${esc(x.p.title)}</b><span class="small muted">${esc(x.p.author || TYPES[x.p.type] || '')}</span><span>${x.p.onSale ? '⚡ ' : ''}${fmtTk(x.p.price)}${offPct(x.p) ? ` <s class="small muted">${fmtTk(x.p.mrp)}</s>` : ''}</span></div>
      <div class="qty small"><button data-m="${esc(x.id)}">${ic('minus')}</button><b>${toBn(x.qty)}</b><button data-p="${esc(x.id)}">${ic('plus')}</button></div>
      <button class="linkbtn" data-x="${esc(x.id)}" aria-label="সরাও">${ic('trash')}</button></div>`).join('')}</div>
    ${cart.some((x) => hasGift(x.p)) ? giftLine(giftText(cfg)) : ''}${freeShipBar(sub, cfg)}${comboHint(cart.map((x) => ({ qty: x.qty })), cfg)}
    ${sugg.length ? `<div class="card sugg-card"><h3>এগুলোও অনেকে একসাথে নেয়</h3><div class="sugg-row">${sugg.map((p) => `<div class="sugg"><span class="bk-thumb" style="${coverOf(p) ? `background-image:url('${esc(coverSm(p))}')` : ''}">${coverOf(p) ? '' : icon('book')}</span><b>${esc(p.title)}</b><span>${fmtTk(p.price)}</span><button class="btn small" data-add="${esc(p.id)}">${ic('plus')} যোগ করো</button></div>`).join('')}</div></div>` : ''}
    <div class="card"><h3>${ic('truck')} কোথায় পাঠাব?</h3>
      <div class="form-row"><label class="field"><span>নাম</span><input id="on" value="${esc(last.name || prof.name || '')}"></label><label class="field"><span>মোবাইল</span><input id="oph" type="tel" value="${esc(last.phone || prof.phone || '')}"></label></div>
      <label class="field"><span>জেলা</span><input id="od" value="${esc(last.district || '')}"></label>
      <label class="field"><span>পূর্ণ ঠিকানা (বাড়ি, রোড, এলাকা, থানা)</span><textarea id="oa" rows="2">${esc(last.address || '')}</textarea></label>
      <div class="pay-pick">${payOpt('cod', 'truck', 'ক্যাশ অন ডেলিভারি', C().user ? 'বই হাতে পেয়ে টাকা দাও' : 'লগইন লাগবে না — বই হাতে পেয়ে টাকা দিন', true)}
        ${online ? payOpt('advance', 'send', `অনলাইনে আগে পেমেন্ট${cfg.advFreeShip ? ' — ডেলিভারি ফ্রি!' : ''}${onlineBonus(cfg) ? ` · ${toBn(Number(cfg.onlineBonusPct ?? 2) || 0)}% কম` : ''}`, `বিকাশ · নগদ · রকেট · কার্ড${onlineBonus(cfg) ? ` — অনলাইন পেমেন্ট বোনাস: মোট থেকে ${toBn(Number(cfg.onlineBonusPct ?? 2) || 0)}% কম` : ''}`, false) : ''}</div>
      </div>
    <div class="card cpn-card" id="cpnBox"></div>
    <div class="card order-sum" id="osum"></div>
    ${agreeHtml()}
    <button class="btn block big" id="oGo">${ic('check')} অর্ডার কনফার্ম করো</button>`;
  let disc = 0;
  let cp = null;
  const payNow = () => ($('input[name=pay]:checked') || {}).value || 'cod';
  const feeNow = () => feeFor(sub, cfg, payNow(), ($('#od') || {}).value, { ship: !!(cp && cp.ship()) });
  // combo discount applies only when no coupon/voucher is used (one discount per order)
  const lines = cart.map((x) => ({ qty: x.qty, price: x.p.price }));
  const cmbNow = () => (disc || (cp && cp.get().coupon) ? 0 : comboOf(lines, cfg));
  const cb = C().user ? cashbackOf(sub, cfg) : 0;
  const drawSum = (d) => {
    if (d !== undefined) disc = d;
    const fee = feeNow();
    const cmb = cmbNow();
    const pay = sub + fee - disc - cmb;
    $('#osum').innerHTML = `<div><span>${toBn(cart.reduce((a, x) => a + x.qty, 0))}টি বই</span><span>${fmtTk(sub)}</span></div>${save ? `<div class="ok-text"><span>মোট সাশ্রয়</span><span>${fmtTk(save)}</span></div>` : ''}${disc ? `<div class="ok-text"><span>কুপন ছাড়</span><span>−${fmtTk(disc)}</span></div>` : ''}${cmb ? `<div class="ok-text"><span>কম্বো ছাড়</span><span>−${fmtTk(cmb)}</span></div>` : ''}<div><span>ডেলিভারি</span><span>${fee ? fmtTk(fee) : '<b class="ok-text">ফ্রি</b>'}</span></div><div><span>মোট</span><span>${fmtTk(pay)}</span></div>${cb ? `<div class="ok-text small"><span>বই পৌঁছালে ওয়ালেটে ক্যাশব্যাক</span><span>+${fmtTk(cb)}</span></div>` : ''}${!C().user && cashbackOf(sub, cfg) ? `<div class="small muted"><span>অ্যাকাউন্ট খুলে কিনলে ${fmtTk(cashbackOf(sub, cfg))} ক্যাশব্যাক পেতে</span></div>` : ''}`;
  };
  drawSum(0);
  $('#od').addEventListener('input', () => drawSum());
  $$('input[name=pay]').forEach((r) => r.onchange = () => { drawSum(); if (r.value === 'advance' && r.checked) pixel.payInfo(sub); });
  cp = couponBox($('#cpnBox'), { S: C().S, uid: C().user && C().user.uid, getSub: () => sub, getItems: () => cart.map((x) => ({ id: x.id, qty: x.qty, price: x.p.price })), onChange: drawSum });
  ['#on', '#oph', '#od', '#oa'].forEach((s) => $(s).addEventListener('focus', () => an.checkoutStarted(), { once: true }));
  // a right number on the checkout form is enough: it reaches the call list even if the order is never placed
  if ($('#oph') && $('#on')) watchLead(C().S, $('#on'), $('#oph'), () => ({ title: cart.map((x) => x.p.title).join(', '), value: sub, src: 'cart' }), null, { addr: $('#oa'), dist: $('#od') });
  const change = (id, d) => { const c = getCart(); const it = c.find((x) => x.id === id); const p = list.find((x) => x.id === id); it.qty = Math.max(1, Math.min(p.stock >= 0 ? p.stock : 20, Math.min(20, it.qty + d))); setCart(c); renderCart(); };
  $$('[data-m]').forEach((b) => b.onclick = () => change(b.dataset.m, -1));
  $$('[data-p]').forEach((b) => b.onclick = () => change(b.dataset.p, 1));
  $$('[data-x]').forEach((b) => b.onclick = () => { setCart(getCart().filter((x) => x.id !== b.dataset.x)); renderCart(); });
  $$('[data-add]').forEach((b) => b.onclick = () => { const p = list.find((x) => x.id === b.dataset.add); if (p && addToCart(p, 1)) { an.hit('sugg_add', { always: true }); renderCart(); } });
  pixel.checkout(cart.map((x) => ({ id: x.id, qty: x.qty, price: x.p.price })), sub + feeNow());
  // visitors (often from a Facebook ad) order without an account
  if ($('#oLogin')) $('#oLogin').onclick = () => hooks.needLogin && hooks.needLogin('#/cart', 'লগইন করো — তোমার কার্ট রাখা থাকবে');
  bindAgree(document);
  $('#oGo').onclick = once($('#oGo'), async () => {
    if (!agreed(document, toast)) return;
    let payment = payNow();
    // not enough in the wallet: pay the order directly instead, leaving the wallet as it is
    if (payment === 'wallet' && online && (((C().wallet() || {}).balance) || 0) < sub + feeNow() - disc - cmbNow()) {
      if (!(await confirmBox('ওয়ালেটে যথেষ্ট টাকা নেই। সরাসরি পেমেন্ট করবে? তোমার ওয়ালেটের টাকা যেমন আছে তেমনই থাকবে।', 'পেমেন্ট করো', 'না'))) return;
      payment = 'advance';
    }
    const fee = feeFor(sub, cfg, payment, ($('#od') || {}).value, { ship: cp.ship() });
    let advData = {};
    if (payment === 'advance' && online) advData = { trx: 'ONLINE', payFrom: 'SSLCommerz' };
    const items = cart.map((x) => ({ id: x.id, title: x.p.title, qty: x.qty, price: x.p.price }));
    if (!C().user) {
      const f = { name: $('#on').value.trim(), phone: normalizePhone($('#oph').value), district: $('#od').value.trim(), address: $('#oa').value.trim() };
      const done = await placeGuestOrder({ ...f, items, fee, payment, ...advData, ...cp.get(), combo: cmbNow(), preorder: cart.some((x) => x.p.preorder) });
      if (done) { setCart([]); if (payment === 'advance' && online && await goPay('guestOrders', done.id)) return; orderDone(done); }
      return;
    }
    const name = $('#on').value.trim();
    const phone = normalizePhone($('#oph').value);
    const district = $('#od').value.trim();
    const address = $('#oa').value.trim();
    if (!name || !phone || !district || address.length < 8) return toast('নাম, সঠিক মোবাইল, জেলা ও পূর্ণ ঠিকানা দাও', 'bad');
    localStorage.setItem('orbit_addr', JSON.stringify({ name, phone, district, address }));
    const { coupon, discount: cd, single, pgift } = cp.get();
    const cmb = coupon ? 0 : cmbNow();
    const discount = cd || cmb;
    const pct = Number((C().settings || {}).onlineBonusPct ?? 2) || 0;
    const onlineOff = payment === 'advance' && online && pct > 0 ? Math.floor((sub + fee - discount) * pct / 100) : 0;
    const total = sub + fee - discount - onlineOff;
    const title = items.length > 1 ? `${items[0].title} + আরও ${toBn(items.length - 1)}টি` : items[0].title;
    const id = C().S.newId('orders');
    const pre = cart.some((x) => x.p.preorder);
    const seller = await creditOf(C().S, coupon);
    const data = { uid: C().user.uid, name, phone, district, address, items, title, qty: items.reduce((a, x) => a + x.qty, 0), subtotal: sub, delivery: fee, total, payment, ...(onlineOff ? { onlineOff, trx: 'ONLINE', payFrom: 'SSLCommerz' } : {}), status: 'new', ch: an.channel(), ...(an.campaign() ? { cmp: an.campaign(), ad: an.adName() } : {}), ...advData, ...(coupon ? { coupon, discount, ...(pgift ? { pgift } : {}) } : cmb ? { combo: true, discount } : {}), ...seller, ...(pre ? { preorder: true } : {}), ...(cashbackOf(sub, cfg) ? { cashback: cashbackOf(sub, cfg) } : {}) };
    // a gift voucher works once: it is marked used in the same step as the order
    const update = coupon && single ? [{ col: 'coupons', id: coupon, data: { used: true, usedBy: id, usedCol: 'orders' } }] : [];
    try {
      if (payment === 'wallet') {
        const w = C().wallet();
        if (!w || w.balance < total) { toast(`ওয়ালেটে ${fmtTk(total - ((w && w.balance) || 0))} কম আছে। রিচার্জ করো বা অন্যভাবে দাও।`, 'bad'); return; }
        await C().S.purchase({ uid: C().user.uid, ref: 'order_' + id, price: total, note: `অর্ডার: ${title}`, create: [{ col: 'orders', id, data }, { col: 'buys', id: C().S.newId('buys'), data: buyNote(name, district, title) }], update });
        await C().refreshWallet();
      } else await C().S.createWithLocks({ create: [{ col: 'orders', id, data }, { col: 'buys', id: C().S.newId('buys'), data: buyNote(name, district, title) }], update });
      pixel.setUser({ phone, name, district, uid: C().user.uid });
      pixel.purchase(items, total);
      an.ordered(total, items, [...(coupon ? ['cpn_' + coupon] : []), 'pay_' + payment]);
      sessionStorage.removeItem('orbit_coupon');
      setCart([]);
      if (payment === 'advance' && online && await goPay('orders', id)) return;
      toast('অর্ডার হয়েছে! অবস্থা "আমার অর্ডার"-এ দেখবে।', 'ok');
      C().go('#/orders');
    } catch (e) { toast(e.message, 'bad'); }
  });
}


// sends the buyer to the payment page; false (with the reason shown) if it could not open
export async function goPay(col, id) {
  try { location.href = await C().S.startOrderPay(col, id); return true; } catch (e) { toast(`${e.message} অর্ডারটি রাখা হয়েছে।`, 'bad'); return false; }
}

// ---------------- cash on delivery without an account ----------------
// Used by the cart for visitors and by the product landing pages (Facebook ads). The database
// checks every price, the delivery charge and the total, so a changed page cannot order cheaper.
export async function placeGuestOrder({ name, phone, district, address, items, fee, src = '', coupon = '', discount: cd = 0, payment = 'cod', trx = '', payFrom = '', single = false, pgift = '', combo = 0, preorder = false, distOptional = false }) {
  const discount = coupon ? cd : combo;
  const pct = Number((C().settings || {}).onlineBonusPct ?? 2) || 0;
  if (!name || name.length > 80 || !phone || (!district && !distOptional) || address.length < 8 || address.length > 300) { toast(distOptional ? 'নাম, সঠিক মোবাইল নম্বর ও পূর্ণ ঠিকানা দিন' : 'নাম, সঠিক মোবাইল নম্বর, জেলা ও পূর্ণ ঠিকানা দিন', 'bad'); return null; }
  localStorage.setItem('orbit_addr', JSON.stringify({ name, phone, district, address }));
  const sub = items.reduce((a, x) => a + x.price * x.qty, 0);
  const onlineOff = payment === 'advance' && payFrom === 'SSLCommerz' && pct > 0 ? Math.floor((sub + fee - discount) * pct / 100) : 0;
  const total = sub + fee - discount - onlineOff;
  const title = items.length > 1 ? `${items[0].title} + আরও ${toBn(items.length - 1)}টি` : items[0].title;
  const id = C().S.newId('guestOrders');
  // the order number is also the key to its public tracking page (no name/phone/address there)
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = 'OA' + Array.from(crypto.getRandomValues(new Uint8Array(7)), (b) => A[b % A.length]).join('');
  const seller = await creditOf(C().S, coupon);
  const data = { name, phone, district, address, items, title, qty: items.reduce((a, x) => a + x.qty, 0), subtotal: sub, delivery: fee, total, payment, ...(payment === 'advance' ? { trx, payFrom } : {}), ...(onlineOff ? { onlineOff } : {}), status: 'new', guest: true, src: String(src).slice(0, 40), code, ch: an.channel(), ...(an.campaign() ? { cmp: an.campaign(), ad: an.adName() } : {}), ...(coupon ? { coupon, discount, ...(pgift ? { pgift } : {}) } : combo ? { combo: true, discount } : {}), ...seller, ...(preorder ? { preorder: true } : {}) };
  const track = { title, status: 'new', p2: phone.slice(-2), total };
  const update = coupon && single ? [{ col: 'coupons', id: coupon, data: { used: true, usedBy: id, usedCol: 'guestOrders' } }] : [];
  try { await C().S.createWithLocks({ create: [{ col: 'guestOrders', id, data }, { col: 'track', id: code, data: track }, { col: 'buys', id: C().S.newId('buys'), data: buyNote(name, district, title) }], update }); } catch (e) { toast('অর্ডার করা গেল না: ' + e.message, 'bad'); return null; }
  pixel.setUser({ phone, name, district });
  pixel.purchase(items, total);
  an.ordered(total, items, [src ? 'ordlp' : 'ordcart', 'pay_' + payment, ...(coupon ? ['cpn_' + coupon] : [])]);
  sessionStorage.removeItem('orbit_coupon');
  return { id, ...data };
}
// What to do after an order: everyone is told about the sure Tk 200 gift (account + app); a buyer who
// paid gets the course access steps, one paying on delivery is asked to log in and practise MCQ.
// The order's number goes into the sign-up form (orbit_signup_phone).
export function nextSteps({ paid = false, course = false, phone = '' } = {}) {
  const gift = (C().settings || {}).appGift ?? 200;
  if (phone) try { sessionStorage.setItem('orbit_signup_phone', phone); } catch { /* private mode */ }
  const user = !!C().user;
  const main = paid && course
    ? { t: 'কোর্সের অ্যাক্সেস নিন', d: `পেমেন্ট হয়ে গেছে — ${phone ? `<b>${esc(phone)}</b> নম্বর দিয়ে ` : 'অর্ডারের নম্বর দিয়ে '}${user ? 'এই অ্যাকাউন্টে' : 'অ্যাকাউন্ট খুলুন বা লগইন করুন'}, ভিডিও কোর্স "আমার কোর্স"-এ খোলা পাবেন।` }
    : course
      ? { t: isEn() ? 'How you get the video course' : 'ভিডিও কোর্স কীভাবে পাবেন',
        d: user
          ? (isEn() ? 'Once the books are delivered, open "Course" and your course is unlocked there.' : 'বই ডেলিভারি হলে "কোর্স" অংশে গেলেই কোর্সটা আনলক পাবেন।')
          : (isEn()
            ? `<span class="nx-two"><span><b>Have an account?</b> Once the books are delivered, open "Course" and your course is unlocked.</span><span><b>No account?</b> Within 24 hours of delivery, a login mobile number and password come by SMS to ${phone ? `<b>${esc(phone)}</b>` : 'your number'}. Log in with them and the course is unlocked there.</span></span>`
            : `<span class="nx-two"><span><b>অ্যাকাউন্ট খোলা থাকলে:</b> বই ডেলিভারি হলে "কোর্স" অংশে গেলেই কোর্সটা আনলক পাবেন।</span><span><b>অ্যাকাউন্ট না থাকলে:</b> ডেলিভারি হওয়ার ২৪ ঘণ্টার মধ্যে ${phone ? `<b>${esc(phone)}</b>` : 'আপনার'} নম্বরে লগইনের মোবাইল নম্বর আর পাসওয়ার্ড SMS-এ চলে যাবে। সেটা দিয়ে লগইন করলেই কোর্স আনলক থাকবে।</span></span>`) }
      : { t: 'MCQ প্র্যাকটিস করতে লগইন করুন', d: 'বই আসতে আসতে অ্যাপে অধ্যায় ধরে MCQ প্র্যাকটিস আর মডেল টেস্ট শুরু করুন।' };
  return `<div class="card nx-card">
    <div class="nx-gift"><span class="nx-amt">৳${toBn(gift)}</span><span><b>নিশ্চিত ৳${toBn(gift)} উপহার</b><small>অ্যাকাউন্ট খুলুন আর অ্যাপ ডাউনলোড করুন — ${toBn(gift)} টাকা ওয়ালেটে যোগ হবে।</small></span></div>
    <ol class="nx-steps">
      <li><b>${main.t}</b><small>${main.d}</small></li>
      <li><b>${user ? 'অ্যাপ ডাউনলোড করুন' : 'অ্যাকাউন্ট খুলুন ও অ্যাপ ডাউনলোড করুন'}</b><small>ফোনে অ্যাপ রাখলে এক ট্যাপে খুলবে, আর ৳${toBn(gift)} উপহার পাবেন।</small></li>
    </ol>
    <div class="nx-btns">${user ? `<a class="btn" href="${paid && course ? '#/courses/mine' : '#/'}">${ic(paid && course ? 'play' : 'practice')} ${paid && course ? 'আমার কোর্স খুলুন' : 'প্র্যাকটিস শুরু করুন'}</a>`
      : `<a class="btn" href="#/signup">${ic('user')} অ্যাকাউন্ট খুলুন</a><a class="btn ghost" href="#/login">${ic('lock')} লগইন</a>`}
      <a class="btn ghost" href="#/app">${ic('download')} অ্যাপ ডাউনলোড</a></div></div>`;
}
const hasCourseLine = (o) => (o.items || []).some((x) => /^(crs|cpl)-/.test(x.id));

export function orderDone(o, root = C().root) {
  window.scrollTo(0, 0);
  root.innerHTML = `<div class="card od-done"><div class="od-tick">${icon('check')}</div><h2>অর্ডার হয়েছে, ধন্যবাদ!</h2>
    <p>অর্ডার নম্বর <b class="od-code">${esc(o.code)}</b> <button class="linkbtn small" id="odCopy">${ic('copy')} কপি</button></p>
    <p class="small muted">"অর্ডার ট্র্যাক"-এ অবস্থা দেখা যাবে।</p>
    <p class="muted"><b>${esc(o.phone)}</b> নম্বরে ফোন করে নিশ্চিত করা হবে${o.payment === 'advance' ? (o.trx === 'ONLINE' ? '। অনলাইন পেমেন্ট এখনো বাকি।' : '।') : ' — বই হাতে পেয়ে টাকা দেবেন।'}</p>
    <div class="order-sum">${o.items.map((x) => `<div><span>${esc(x.title)} × ${toBn(x.qty)}</span><span>${fmtTk(x.price * x.qty)}</span></div>`).join('')}${o.discount ? `<div class="ok-text"><span>কুপন ছাড়</span><span>−${fmtTk(o.discount)}</span></div>` : ''}${o.pgift ? `<div class="ok-text"><span>🎁 ${esc(o.pgiftShow || o.pgift)}</span><span>${isEn() ? 'FREE' : 'ফ্রি'}</span></div>` : ''}<div><span>ডেলিভারি</span><span>${o.delivery ? fmtTk(o.delivery) : 'ফ্রি'}</span></div><div><span>মোট (${o.payment === 'advance' ? 'অ্যাডভান্স — TrxID মিলিয়ে দেখা হচ্ছে' : 'ক্যাশ অন ডেলিভারি'})</span><span>${fmtTk(o.total)}</span></div></div>
    ${o.items.some((x) => hasGift((cache || []).find((p) => p.id === x.id))) ? `<div class="bk-gift" style="text-align:left">🎁 <span>বইয়ের সাথে অ্যাপ সাবস্ক্রিপশন ফ্রি — অ্যাকাউন্ট থাকলে বই পৌঁছালে নিজে থেকে যোগ হয়, নতুন হলে বইয়ের কোড বসাও (অ্যাপ → ওয়ালেট)।</span></div>` : ''}
    ${nextSteps({ paid: !!o.advOk, course: hasCourseLine(o), phone: o.phone })}
    <div class="row" style="justify-content:center;margin-top:14px"><button class="btn" id="odTrack">${ic('truck')} অর্ডার ট্র্যাক করুন</button><button class="btn ghost" id="odShop">${ic('book')} আরও বই দেখুন</button></div></div>`;
  $('#odShop', root).onclick = () => C().go('#/shop');
  $('#odTrack', root).onclick = () => C().go('#/track/' + o.code);
  $('#odCopy', root).onclick = async () => { try { await navigator.clipboard.writeText(o.code); toast('কপি হয়েছে', 'ok'); } catch { toast(o.code); } };
}

// ---------------- "bought together" ----------------
// pairs are worked out from real orders in the admin analytics (button "একসাথে কেনা জুটি বানাও")
function drawTogether(p, list) {
  const box = $('#togBox');
  if (!box || p.demo || p.stock === 0) return;
  const others = (p.pairs || []).map((id) => list.find((q) => q.id === id)).filter((q) => q && q.stock !== 0).slice(0, 2);
  if (!others.length) return;
  const all = [p, ...others];
  box.innerHTML = `<div class="card tog-card"><h3>অনেকে একসাথে কেনে</h3>
    <div class="tog-row">${all.map((q, i) => `${i ? '<span class="tog-plus">+</span>' : ''}<label class="tog-item"><input type="checkbox" data-tg="${esc(q.id)}" checked><span class="bk-thumb" style="${coverOf(q) ? `background-image:url('${esc(coverSm(q))}')` : ''}">${coverOf(q) ? '' : icon('book')}</span><b>${esc(q.title)}</b><span>${fmtTk(q.price)}</span></label>`).join('')}</div>
    <div class="row-between tog-foot"><span>মোট <b id="tgSum"></b></span><button class="btn" id="tgGo">${ic('cart')} সবগুলো কার্টে দাও</button></div></div>`;
  const picked = () => $$('[data-tg]', box).filter((x) => x.checked).map((x) => all.find((q) => q.id === x.dataset.tg));
  const sum = () => { $('#tgSum', box).textContent = fmtTk(picked().reduce((a, q) => a + q.price, 0)); };
  $$('[data-tg]', box).forEach((x) => x.onchange = sum);
  sum();
  $('#tgGo', box).onclick = () => { const ps = picked(); if (!ps.length) return; let n = 0; for (const q of ps) if (addToCart(q, 1)) n++; if (n) { an.hit('tog_add', { always: true }); toast(`${toBn(n)}টি বই কার্টে যোগ হয়েছে`, 'ok'); } };
}
// the shop-wide flash sale banner (admin → কুপন ও রেফার → ফ্ল্যাশ সেল)
function flashBanner() {
  const f = (C().settings || {}).flash;
  if (!f || !f.until || f.until < Date.now() || (f.from || 0) > Date.now()) return '';
  return `<div class="flash-banner"><span class="fb-bolt">⚡</span><div><b>${esc(f.title || 'ফ্ল্যাশ সেল চলছে!')}</b><span>${f.pct ? `নির্বাচিত বইয়ে ${toBn(f.pct)}% পর্যন্ত ছাড়` : 'বিশেষ ছাড়'} · শেষ হবে <b data-until="${f.until}"></b></span></div></div>`;
}
