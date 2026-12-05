// A product landing page for Facebook ads (#/lp/<id>): one book (plus up to three add-ons) with a
// big offer, video, pages to look inside, and the order form right on the page — cash on delivery,
// no account needed. Each page may carry its own Meta Pixel ID on top of the site-wide one, so
// every ad campaign sees its own visits, checkouts and purchases. Pages are made in the admin panel
// (বই ও অর্ডার → ল্যান্ডিং পেজ).
import { $, $$, esc, toBn, toast, ic, icon, once, openVideo } from './ui.js';
import { normalizePhone } from './store.js';
import { shopCtx } from './shop.js';
import { placeGuestOrder, orderDone, openReader } from './bookshop.js';
import * as pixel from './pixel.js';

const C = () => shopCtx();
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const offPct = (p) => (p.mrp > p.price ? Math.round((p.mrp - p.price) / p.mrp * 100) : 0);
const coverOf = (p) => p.cover || p.image || '';
const ytId = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ''; };
export const LP_COLORS = { blue: '#2563eb', green: '#059669', red: '#dc2626', purple: '#7c3aed', orange: '#ea580c', teal: '#0d9488' };
let timer = null;
export const stopLp = () => { if (timer) clearInterval(timer); timer = null; document.body.classList.remove('adpage'); };

const left = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]; };

export async function renderLp(id, { preview } = {}) {
  stopLp();
  const root = C().root;
  root.innerHTML = '<div class="spinner"></div>';
  const lp = preview || await C().S.getOne('landings', id).catch(() => null);
  if (!lp || (!lp.published && !preview && !C().staff)) { root.innerHTML = `<div class="card empty-state"><div class="big">${icon('book')}</div>এই অফারটি এখন আর চালু নেই।<div class="spacer"></div><button class="btn" id="lpShop">সব বই দেখুন</button></div>`; $('#lpShop').onclick = () => C().go('#/shop'); return; }
  const prods = (await Promise.all((lp.pids || []).map((x) => C().S.getOne('products', x).catch(() => null)))).filter((p) => p && p.published);
  const main = prods[0];
  if (!main) { root.innerHTML = '<div class="card">এই অফারের বইটি এখন পাওয়া যাচ্ছে না।</div>'; return; }
  const extras = prods.slice(1).filter((p) => p.stock !== 0);
  const fee = Number((C().settings || {}).deliveryFee ?? 60);
  if (!preview) {
    pixel.initPixel(lp.pixelId);
    pixel.viewProduct(main);
    const k = `orbit_lpv_${lp.id}_${new Date().toDateString()}`;
    if (!localStorage.getItem(k) && !C().staff) { localStorage.setItem(k, '1'); C().S.bumpCount('lpstats', lp.id); }
  }
  document.body.classList.add('adpage');
  C().setTop(lp.brand || 'Orbit Academy', false);
  const off = offPct(main);
  const img = lp.image || coverOf(main);
  const bullets = (lp.bullets || []).filter(Boolean);
  const faqs = (lp.faqs || []).filter((f) => f.q && f.a);
  const color = LP_COLORS[lp.color] || LP_COLORS.blue;
  const deadline = lp.deadline && lp.deadline > Date.now() ? lp.deadline : 0;
  const last = JSON.parse(localStorage.getItem('orbit_addr') || '{}');
  const prof = C().profile || {};
  const out = main.stock === 0;
  root.innerHTML = `<div class="lpg" style="--lp:${color}">
    ${preview ? '<div class="lpg-prev">প্রিভিউ — এভাবেই দেখাবে। অর্ডার বোতাম এখানে কাজ করবে না।</div>' : ''}
    <section class="lpg-hero">
      <div class="lpg-img">${img ? `<img src="${esc(img)}" alt="${esc(main.title)}">` : icon('book')}${off ? `<span class="lpg-off">${toBn(off)}%<br>ছাড়</span>` : ''}</div>
      <div class="lpg-copy">
        ${lp.offer ? `<span class="lpg-badge">${ic('sparkle')} ${esc(lp.offer)}</span>` : ''}
        <h1>${esc(lp.headline || main.title)}</h1>
        ${lp.sub ? `<p class="lpg-sub">${esc(lp.sub)}</p>` : ''}
        <div class="lpg-price"><b>${fmtTk(main.price)}</b>${off ? `<s>${fmtTk(main.mrp)}</s><span>${fmtTk(main.mrp - main.price)} সাশ্রয়</span>` : ''}</div>
        ${deadline ? `<div class="lpg-count"><span>অফার শেষ হতে বাকি</span><div id="lpCd"></div></div>` : ''}
        ${out ? '<p class="bad-text"><b>স্টক শেষ — শিগগিরই আবার আসছে।</b></p>' : `<button class="btn big lpg-cta" data-go>${ic('cart')} এখনই অর্ডার করুন</button>`}
        <div class="lpg-trust"><span>${ic('truck')} সারাদেশে ডেলিভারি</span><span>${ic('wallet')} বই হাতে পেয়ে টাকা</span><span>${ic('phone')} ফোনে নিশ্চিতকরণ</span></div>
      </div>
    </section>
    ${lp.video && ytId(lp.video) ? `<section class="lpg-sec"><h2>${ic('play')} ভিডিওতে দেখুন</h2><button class="lpg-vid" id="lpVid" style="background-image:url('https://img.youtube.com/vi/${ytId(lp.video)}/hqdefault.jpg')"><span>${icon('play')}</span></button></section>` : ''}
    ${bullets.length ? `<section class="lpg-sec"><h2>${esc(lp.bulletsTitle || 'এই বইয়ে যা পাবেন')}</h2><ul class="lpg-list">${bullets.map((b) => `<li>${ic('check')}<span>${esc(b)}</span></li>`).join('')}</ul></section>` : ''}
    ${main.previewCount ? `<section class="lpg-sec"><h2>${ic('eye')} ভেতরের পাতা দেখুন</h2><div class="lpg-pages" id="lpPages"><div class="spinner"></div></div><button class="btn ghost" id="lpRead">${ic('book')} ${toBn(main.previewCount)} পৃষ্ঠা পড়ে দেখুন</button></section>` : ''}
    ${lp.body || main.desc ? `<section class="lpg-sec"><h2>বইটি সম্পর্কে</h2><p class="lpg-body">${esc(lp.body || main.desc)}</p></section>` : ''}
    ${out ? '' : `<section class="lpg-sec lpg-order" id="lpOrder"><h2>${ic('truck')} অর্ডার করতে নিচের ফর্মটি পূরণ করুন</h2>
      <div class="lpg-lines">
        <div class="lpg-line on"><span class="lpg-th" style="${coverOf(main) ? `background-image:url('${esc(coverOf(main))}')` : ''}"></span><div class="grow"><b>${esc(main.title)}</b><span>${fmtTk(main.price)}</span></div>
          <div class="qty small"><button data-m="0" type="button">${ic('minus')}</button><b id="q0">১</b><button data-p="0" type="button">${ic('plus')}</button></div></div>
        ${extras.length ? `<p class="small muted" style="margin:10px 0 4px">${esc(lp.extrasTitle || 'সাথে নিতে পারেন (একই ডেলিভারিতে)')}</p>` : ''}
        ${extras.map((p, k) => `<label class="lpg-line"><input type="checkbox" data-x="${k + 1}"><span class="lpg-th" style="${coverOf(p) ? `background-image:url('${esc(coverOf(p))}')` : ''}"></span><div class="grow"><b>${esc(p.title)}</b><span>${fmtTk(p.price)}${offPct(p) ? ` <s class="muted">${fmtTk(p.mrp)}</s>` : ''}</span></div></label>`).join('')}
      </div>
      <div class="form-row"><label class="field"><span>আপনার নাম *</span><input id="lpN" autocomplete="name" value="${esc(last.name || prof.name || '')}"></label><label class="field"><span>মোবাইল নম্বর *</span><input id="lpP" type="tel" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc(last.phone || prof.phone || '')}"></label></div>
      <label class="field"><span>জেলা *</span><input id="lpD" value="${esc(last.district || '')}"></label>
      <label class="field"><span>পূর্ণ ঠিকানা * (বাড়ি, রোড, এলাকা, থানা)</span><textarea id="lpA" rows="2">${esc(last.address || '')}</textarea></label>
      <div class="order-sum" id="lpSum"></div>
      <button class="btn big block lpg-cta" id="lpGo"></button>
      <p class="small muted" style="text-align:center;margin:8px 0 0">${ic('lock')} অগ্রিম টাকা লাগবে না — ক্যাশ অন ডেলিভারি</p></section>`}
    ${faqs.length ? `<section class="lpg-sec"><h2>সাধারণ প্রশ্ন</h2>${faqs.map((f) => `<details class="lpg-faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>` : ''}
    <footer class="lpg-foot">${esc(lp.brand || 'Orbit Academy')} · <a href="#/shop">সব বই</a> · <a href="#/">হোম</a></footer>
    ${out ? '' : `<div class="lpg-bar"><div><b>${fmtTk(main.price)}</b>${off ? ` <s>${fmtTk(main.mrp)}</s>` : ''}</div><button class="btn lpg-cta" data-go>অর্ডার করুন</button></div>`}
  </div>`;
  window.scrollTo(0, 0);
  // countdown to the real end date the owner set
  if (deadline) {
    const draw = () => { const el = $('#lpCd'); if (!el) return stopLp(); const [d, h, m, s] = left(deadline - Date.now()); el.innerHTML = [[d, 'দিন'], [h, 'ঘণ্টা'], [m, 'মিনিট'], [s, 'সেকেন্ড']].map(([n, l]) => `<span><b>${toBn(String(n).padStart(2, '0'))}</b>${l}</span>`).join(''); };
    draw(); timer = setInterval(draw, 1000);
  }
  if ($('#lpVid')) $('#lpVid').onclick = () => openVideo(lp.video, main.title);
  if ($('#lpRead')) {
    $('#lpRead').onclick = () => openReader(main);
    C().S.listCached('productPages', 'pid', main.id).then((pg) => { const el = $('#lpPages'); if (el) { el.innerHTML = pg.sort((a, b) => a.i - b.i).slice(0, 6).map((x) => `<button><img src="${esc(x.img)}" alt="" loading="lazy"></button>`).join(''); $$('button', el).forEach((b) => b.onclick = () => openReader(main)); } }).catch(() => { const el = $('#lpPages'); if (el) el.remove(); });
  }
  $$('[data-go]').forEach((b) => b.onclick = () => { $('#lpOrder').scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => $('#lpN').focus({ preventScroll: true }), 500); });
  if (out) return;
  // ----- the order form -----
  const all = [main, ...extras];
  const qty = all.map((_, k) => (k === 0 ? 1 : 0));
  const maxOf = (p) => Math.min(20, p.stock >= 0 ? p.stock : 20);
  const lines = () => all.map((p, k) => ({ p, qty: qty[k] })).filter((x) => x.qty > 0);
  const sum = () => {
    const ls = lines();
    const sub = ls.reduce((a, x) => a + x.p.price * x.qty, 0);
    $('#q0').textContent = toBn(qty[0]);
    $('#lpSum').innerHTML = ls.map((x) => `<div><span>${esc(x.p.title)} × ${toBn(x.qty)}</span><span>${fmtTk(x.p.price * x.qty)}</span></div>`).join('') + `<div><span>ডেলিভারি চার্জ</span><span>${fmtTk(fee)}</span></div><div><span>সর্বমোট</span><span>${fmtTk(sub + fee)}</span></div>`;
    $('#lpGo').innerHTML = `${ic('check')} অর্ডার কনফার্ম করুন — ${fmtTk(sub + fee)}`;
    return sub;
  };
  sum();
  $$('[data-m]').forEach((b) => b.onclick = () => { qty[0] = Math.max(1, qty[0] - 1); sum(); });
  $$('[data-p]').forEach((b) => b.onclick = () => { qty[0] = Math.min(maxOf(main), qty[0] + 1); sum(); });
  $$('[data-x]').forEach((cb) => cb.onchange = () => { const k = +cb.dataset.x; qty[k] = cb.checked ? 1 : 0; cb.closest('.lpg-line').classList.toggle('on', cb.checked); if (cb.checked && !preview) pixel.addToCart(all[k], 1); sum(); });
  let started = false;
  $$('#lpOrder input, #lpOrder textarea').forEach((el) => el.addEventListener('focus', () => {
    if (started || preview) return; started = true;
    pixel.checkout(lines().map((x) => ({ id: x.p.id, qty: x.qty, price: x.p.price })), sum() + fee);
  }));
  $('#lpGo').onclick = once($('#lpGo'), async () => {
    if (preview) return toast('প্রিভিউতে অর্ডার হয় না', 'bad');
    const items = lines().map((x) => ({ id: x.p.id, title: x.p.title, qty: x.qty, price: x.p.price }));
    const o = await placeGuestOrder({ name: $('#lpN').value.trim(), phone: normalizePhone($('#lpP').value), district: $('#lpD').value.trim(), address: $('#lpA').value.trim(), items, fee, src: lp.id });
    if (!o) return;
    stopLp();
    orderDone(o, root);
  });
}
