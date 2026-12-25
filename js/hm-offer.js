// Higher Math Combined Book offer page (#/hm): the 8 books (1st/2nd paper, main + solution, Bangla/English
// Version) and the two book-explaining video courses, ordered from this one page (cash on delivery).
// The cheapest way to the student's choice is worked out here; every line is a real product whose price
// the database checks, so a changed page cannot order cheaper.
import { $, $$, esc, toBn, toast, ic, icon, once, smallImg } from './ui.js';
import { agreeHtml, agreed, bindAgree } from './agree.js';
import { normalizePhone } from './store.js';
import { shopCtx } from './shop.js';
import { feeFor } from './coupon.js';
import { placeGuestOrder, orderDone, goPay } from './bookshop.js';
import * as pixel from './pixel.js';
import * as an from './analytics.js';

const C = () => shopCtx();
const tk = (n) => `৳${toBn(Math.round(n || 0))}`;

// products (ids in the shop): books per version, sets per version, and the course lines
const BOOK = { p1: { main: 'hm1', sol: 'hm1-sol', both: 'set-hm1' }, p2: { main: 'hm2', sol: 'hm2-sol', both: 'set-hm2' } };
const ALL_SET = 'set-all';
const COURSE = { p1: 'crs-hm1', p2: 'crs-hm2', both: 'crs-hm12' }; // course alone: 2999 / 2999 / 4999
const WITH = { p1: 'cpl-hm1', p2: 'cpl-hm2', both: 'cpl-hm12' }; // course with that part's book: 899 / 899; with the full set: 999
const vid = (base, v) => `${base}-${v}`; // hm1-bv, set-hm1-ev …

// the course outline (exercises of the book, from its contents): one video per exercise
export const HM_OUTLINE = {
  p1: [['ম্যাট্রিক্স ও নির্ণায়ক', ['১.১', '১.২']], ['ভেক্টর', ['২']], ['সরলরেখা', ['৩.১', '৩.২', '৩.৩', '৩.৪', '৩.৫', '৩.৬', '৩.৭']], ['বৃত্ত', ['৪.১', '৪.২']],
    ['বিন্যাস ও সমাবেশ', ['৫.১', '৫.২']], ['ত্রিকোণমিতিক অনুপাত', ['৬.১', '৬.২', '৬.৩']], ['সংযুক্ত কোণের ত্রিকোণমিতিক অনুপাত', ['৭.১', '৭.২', '৭.৩', '৭.৪', '৭.৫', '৭.৬', '৭.৭']],
    ['ফাংশন ও ফাংশনের লেখচিত্র', ['৮']], ['অন্তরীকরণ', ['৯.১', '৯.২', '৯.৩', '৯.৪', '৯.৫', '৯.৬', '৯.৭', '৯.৮', '৯.৯']], ['যোগজীকরণ', ['১০.১', '১০.২', '১০.৩', '১০.৪', '১০.৫', '১০.৬', '১০.৭']]],
  p2: [['বাস্তব সংখ্যা ও অসমতা', ['১.১', '১.২']], ['যোগাশ্রয়ী প্রোগ্রাম', ['২']], ['জটিল সংখ্যা', ['৩']], ['বহুপদী ও বহুপদী সমীকরণ', ['৪.১', '৪.২']],
    ['দ্বিপদী বিস্তৃতি', ['৫.১', '৫.২']], ['কণিক', ['৬.১', '৬.২', '৬.৩']], ['বিপরীত ত্রিকোণমিতিক ফাংশন ও ত্রিকোণমিতিক সমীকরণ', ['৭.১', '৭.২']],
    ['স্থিতিবিদ্যা', ['৮.১', '৮.২', '৮.৩']], ['সমতলে বস্তুকণার গতি', ['৯.১', '৯.২', '৯.৩', '৯.৪']], ['বিস্তার পরিমাপ ও সম্ভাবনা', ['১০.১', '১০.২']]],
};
const nVids = (p) => HM_OUTLINE[p].reduce((a, [, ex]) => a + ex.length, 0);

// the student's choice → the order lines, cheapest first
export function linesFor(st) {
  const v = st.ver;
  const out = [];
  const fullSet = st.p1 === 'both' && st.p2 === 'both';
  if (fullSet) out.push(vid(ALL_SET, v));
  else for (const p of ['p1', 'p2']) if (st[p] !== 'none') out.push(vid(BOOK[p][st[p]], v));
  const book = { p1: st.p1 !== 'none', p2: st.p2 !== 'none' };
  if (st.c1 && st.c2) {
    if (fullSet) out.push(WITH.both);
    else {
      // each part: 899 with its book, else 2999; both alone are cheaper as the 4999 pair
      const sep = (book.p1 ? 899 : 2999) + (book.p2 ? 899 : 2999);
      if (sep < 4999) { out.push(book.p1 ? WITH.p1 : COURSE.p1, book.p2 ? WITH.p2 : COURSE.p2); } else out.push(COURSE.both);
    }
  } else for (const [c, p] of [['c1', 'p1'], ['c2', 'p2']]) if (st[c]) out.push(book[p] ? WITH[p] : COURSE[p]);
  return out;
}

const VER = { bv: 'বাংলা ভার্সন', ev: 'English Version' };
const PICK = [['main', 'শুধু মূল বই', 'অধ্যায়ের আলোচনা, উদাহরণ, অনুশীলনী আর বোর্ড প্রশ্ন'], ['sol', 'শুধু সমাধান বই', 'প্রতিটা অনুশীলনীর পূর্ণ সমাধান'], ['both', 'মূল বই + সমাধান বই', 'দুটো একসাথে — সবচেয়ে কাজের']];

export async function renderHmOffer() {
  const X = C();
  X.setTop('উচ্চতর গণিত কম্বাইন্ড বুক', true);
  X.root.innerHTML = '<div class="spinner"></div>';
  let prods = [];
  try { prods = await X.S.listCached('products', 'published', true); } catch (e) { X.root.innerHTML = `<div class="card">পাতাটা খোলা যায়নি: ${esc(e.message)}</div>`; return; }
  const P = Object.fromEntries(prods.map((p) => [p.id, p]));
  const price = (id) => (P[id] ? P[id].price : 0);
  const mrpOf = (id) => { const p = P[id]; if (!p) return 0; if (p.includes && p.includes.length) return p.includes.reduce((a, x) => a + price(x), 0); return Math.max(p.mrp || 0, p.price || 0); };
  const cover = (id) => (P[id] && (P[id].cover || P[id].image) ? smallImg(P[id].cover || P[id].image) : '');
  const cfg = X.settings || {};
  // paying online first is offered when the shop has it on (the course then opens at once)
  const online = !!(cfg.advOn && cfg.sslOn && X.S.startOrderPay);
  const prof = X.profile || {};
  // Bangla or English Version: the student's own, else the language of the page
  const st = { pay: 'cod', ver: prof.ver === 'en' || document.documentElement.lang === 'en' ? 'ev' : 'bv', tab: 'combo', p1: 'none', p2: 'none', c1: false, c2: false };
  try { Object.assign(st, JSON.parse(sessionStorage.getItem('hm_offer') || '{}')); } catch { /* fresh */ }
  const save = () => sessionStorage.setItem('hm_offer', JSON.stringify(st));
  const last = (() => { try { return JSON.parse(localStorage.getItem('orbit_addr') || '{}'); } catch { return {}; } })();
  an.hit('hm_offer_open', { always: true });

  const opt = (key, on, title, sub, now, was, badge = '') => `<button type="button" class="hmo-opt ${on ? 'on' : ''}" data-k="${key}" aria-pressed="${on}">
      <span class="hmo-radio" aria-hidden="true"></span>
      <span class="hmo-ot"><b>${title}</b><small>${sub}</small>${badge ? `<em class="hmo-badge">${badge}</em>` : ''}</span>
      <span class="hmo-pr"><b>${tk(now)}</b>${was > now ? `<s>${tk(was)}</s><i>${tk(was - now)} বাঁচে</i>` : ''}</span></button>`;

  let drawn = false;
  const draw = () => {
    save();
    const v = st.ver;
    const lines = linesFor(st);
    const sub = lines.reduce((a, id) => a + price(id), 0);
    const full = lines.reduce((a, id) => a + mrpOf(id), 0);
    const covers = ['hm1', 'hm1-sol', 'hm2', 'hm2-sol'].map((b) => cover(vid(b, v))).filter(Boolean);
    const partTab = (p, n) => `<div class="hmo-sec">
        <h3>${n} পত্র — কোনটা নেবে?</h3>
        ${PICK.map(([k, t, s]) => opt(`${p}:${k}`, st[p] === k, t, s, price(vid(BOOK[p][k], v)), k === 'both' ? mrpOf(vid(BOOK[p].both, v)) : 0, k === 'both' ? 'সবচেয়ে জনপ্রিয়' : '')).join('')}
        ${st[p] !== 'none' ? `<button type="button" class="linkbtn small" data-clear="${p}">${ic('trash')} ${n} পত্রের বই বাদ দাও</button>` : ''}
        <div class="hmo-add ${st[p === 'p1' ? 'c1' : 'c2'] ? 'on' : ''}">
          <label><input type="checkbox" data-c="${p === 'p1' ? 'c1' : 'c2'}" ${st[p === 'p1' ? 'c1' : 'c2'] ? 'checked' : ''}>
          <span><b>সাথে ${n} পত্রের ভিডিও কোর্স</b><small>বইয়ের প্রতিটা অনুশীলনী ভিডিওতে বুঝিয়ে দেওয়া (${toBn(nVids(p))}টি ভিডিও)</small></span>
          <span class="hmo-pr"><b>${st[p] !== 'none' ? `+${tk(899)}` : `+${tk(2999)}`}</b>${st[p] !== 'none' ? `<s>${tk(2999)}</s>` : '<i>বই নিলে মাত্র ৳৮৯৯</i>'}</span></label>
        </div></div>`;
    const tabs = [['combo', 'কম্বো'], ['p1', '১ম পত্র'], ['p2', '২য় পত্র'], ['course', 'কোর্স']];
    const isAll = st.p1 === 'both' && st.p2 === 'both';
    // the page rises in once; a change of choice redraws it in place, without the entrance again
    X.root.innerHTML = `<div class="hmo ${drawn ? 'still' : ''}">
      <section class="hmo-hero">
        <div class="hmo-copy">
          <span class="hmo-kick">HSC উচ্চতর গণিত · ১ম ও ২য় পত্র</span>
          <h1>উচ্চতর গণিত <mark>কম্বাইন্ড বুক</mark></h1>
          <p>মূল বই আর সমাধান বই — সাথে বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া ভিডিও কোর্স। যেটা দরকার সেটাই নাও।</p>
          <ul class="hmo-pts"><li>${ic('check')} ক্যাশ অন ডেলিভারি — বই হাতে পেয়ে টাকা</li><li>${ic('check')} সারাদেশে হোম ডেলিভারি</li><li>${ic('check')} একসাথে নিলে ৭০০ টাকা পর্যন্ত কম</li></ul>
        </div>
        <div class="hmo-books" aria-hidden="true">${covers.map((c, i) => `<span class="hmo-cv c${i}" style="background-image:url('${esc(c)}')"></span>`).join('')}</div>
      </section>

      <section class="hmo-step">
        <h2><i>১</i> তোমার ভার্সন বেছে নাও</h2>
        <div class="hmo-ver" role="radiogroup">${Object.entries(VER).map(([k, n]) => `<button type="button" role="radio" aria-checked="${st.ver === k}" class="${st.ver === k ? 'on' : ''}" data-ver="${k}">${n}</button>`).join('')}</div>
      </section>

      <section class="hmo-step">
        <h2><i>২</i> কী নেবে?</h2>
        <div class="hmo-tabs" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" aria-selected="${st.tab === k}" class="${st.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
        ${st.tab === 'combo' ? `<div class="hmo-sec">
          <h3>দুই পত্র একসাথে — সবচেয়ে বেশি সাশ্রয়</h3>
          ${opt('combo:books', isAll && !st.c1 && !st.c2, 'বই + সমাধান (দুই পত্র)', '৪টি বই: ১ম ও ২য় পত্রের মূল বই আর সমাধান বই', price(vid(ALL_SET, v)), mrpOf(vid(ALL_SET, v)))}
          ${opt('combo:all', isAll && st.c1 && st.c2, 'বই + সমাধান + কোর্স (দুই পত্র)', `৪টি বই আর দুই পত্রের ভিডিও কোর্স (${toBn(nVids('p1') + nVids('p2'))}টি ভিডিও)`, price(vid(ALL_SET, v)) + price(WITH.both), mrpOf(vid(ALL_SET, v)) + 4999, 'সবচেয়ে ভালো')}
        </div>` : ''}
        ${st.tab === 'p1' ? partTab('p1', '১ম') : ''}
        ${st.tab === 'p2' ? partTab('p2', '২য়') : ''}
        ${st.tab === 'course' ? `<div class="hmo-sec">
          <h3>শুধু ভিডিও কোর্স — বইয়ের প্রতিটা অনুশীলনী বুঝিয়ে দেওয়া</h3>
          ${opt('course:p1', st.c1 && !st.c2, '১ম পত্রের কোর্স', `${toBn(nVids('p1'))}টি ভিডিও · ১০টি অধ্যায়`, st.p1 !== 'none' ? 899 : 2999, st.p1 !== 'none' ? 2999 : 0)}
          ${opt('course:p2', st.c2 && !st.c1, '২য় পত্রের কোর্স', `${toBn(nVids('p2'))}টি ভিডিও · ১০টি অধ্যায়`, st.p2 !== 'none' ? 899 : 2999, st.p2 !== 'none' ? 2999 : 0)}
          ${opt('course:both', st.c1 && st.c2, 'দুই পত্রের কোর্স', `${toBn(nVids('p1') + nVids('p2'))}টি ভিডিও · ২০টি অধ্যায়`, isAll ? 999 : Math.min(4999, (st.p1 !== 'none' ? 899 : 2999) + (st.p2 !== 'none' ? 899 : 2999)), 5998, 'দুটো একসাথে কম')}
          <p class="hmo-note">${ic('gift')} বইয়ের সাথে নিলে কোর্স অনেক কম: এক পত্রের যেকোনো বইয়ের সাথে ওই পত্রের কোর্স ৳৮৯৯, দুই পত্রের পুরো সেটের সাথে দুই পত্রের কোর্স মাত্র ৳৯৯৯।</p>
          <details class="hmo-outline"><summary>${ic('list')} কোর্সে কী কী ভিডিও থাকবে</summary>
            ${['p1', 'p2'].map((p) => `<h4>${p === 'p1' ? '১ম' : '২য়'} পত্র</h4><ol>${HM_OUTLINE[p].map(([n, ex]) => `<li><b>${esc(n)}</b><span>${ex.map((e) => `অনুশীলনী ${e}`).join(' · ')}</span></li>`).join('')}</ol>`).join('')}
          </details>
        </div>` : ''}
      </section>

      <section class="hmo-step" id="hmoSum">
        <h2><i>৩</i> তোমার অর্ডার</h2>
        ${lines.length ? `<div class="card hmo-lines">${lines.map((id) => `<div><span>${esc(P[id] ? P[id].title : id)}</span><b>${tk(price(id))}</b></div>`).join('')}
          ${full > sub ? `<div class="hmo-save"><span>মোট সাশ্রয়</span><b>${tk(full - sub)}</b></div>` : ''}</div>`
          : '<div class="card empty-state">উপরে থেকে বই, কম্বো বা কোর্স বেছে নাও।</div>'}
        ${lines.some((id) => id.startsWith('crs-') || id.startsWith('cpl-')) ? `<p class="hmo-note">${ic('sparkle')} কোর্স খুলবে অর্ডারের মোবাইল নম্বরের অ্যাকাউন্টে — অনলাইনে পেমেন্ট করলে সাথে সাথে, ক্যাশ অন ডেলিভারিতে বই পৌঁছানোর পর; খুললেই SMS যাবে। অ্যাকাউন্ট না থাকলে এই নম্বর দিয়ে খুলে নিও, তখনই কোর্স খুলে যাবে।</p>` : ''}
        ${lines.length ? `<div class="card hmo-form">
          <div class="form-row"><label class="field"><span>নাম</span><input id="hn" autocomplete="name" value="${esc(last.name || prof.name || '')}"></label>
          <label class="field"><span>মোবাইল নম্বর</span><input id="hp" type="tel" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc(last.phone || prof.phone || '')}"></label></div>
          <label class="field"><span>জেলা</span><input id="hd" value="${esc(last.district || '')}"></label>
          <label class="field"><span>পূর্ণ ঠিকানা (বাড়ি, রোড, এলাকা, থানা)</span><textarea id="ha" rows="2">${esc(last.address || '')}</textarea></label>
          ${online ? `<div class="hmo-pay" role="radiogroup">
            <label class="${st.pay !== 'advance' ? 'on' : ''}"><input type="radio" name="hpay" value="cod" ${st.pay !== 'advance' ? 'checked' : ''}><span><b>${ic('truck')} ক্যাশ অন ডেলিভারি</b><small>বই হাতে পেয়ে টাকা। কোর্স খুলবে ডেলিভারির পর।</small></span></label>
            <label class="${st.pay === 'advance' ? 'on' : ''}"><input type="radio" name="hpay" value="advance" ${st.pay === 'advance' ? 'checked' : ''}><span><b>${ic('send')} অনলাইনে আগে পেমেন্ট${cfg.advFreeShip ? ' — ডেলিভারি ফ্রি' : ''}</b><small>বিকাশ · নগদ · রকেট · কার্ড। কোর্স খুলবে সাথে সাথে।</small></span></label></div>`
            : `<div class="hmo-cod">${ic('truck')} ক্যাশ অন ডেলিভারি — অর্ডারের পর ফোন করে নিশ্চিত করা হবে, তারপর কুরিয়ার</div>`}
          <div class="hmo-tot" id="hmoTot"></div>
          ${agreeHtml()}
          <button class="btn block big" id="hGo">${ic('check')} অর্ডার কনফার্ম করো</button></div>` : ''}
      </section>
      ${lines.length ? `<div class="hmo-bar"><span><small>${toBn(lines.length)}টি আইটেম</small><b>${tk(sub)}</b></span><button type="button" class="btn" id="hBar">অর্ডার করো ${ic('next')}</button></div>` : ''}
    </div>`;

    const payNow = () => (online && st.pay === 'advance' ? 'advance' : 'cod');
    const total = () => { const fee = feeFor(sub, cfg, payNow(), ($('#hd') || {}).value); return { fee, total: sub + fee }; };
    const drawTot = () => { const t = total(); if ($('#hmoTot')) $('#hmoTot').innerHTML = `<div><span>পণ্য</span><span>${tk(sub)}</span></div><div><span>ডেলিভারি চার্জ</span><span>${t.fee ? tk(t.fee) : 'ফ্রি'}</span></div><div class="big"><span>${payNow() === 'advance' ? 'মোট (এখন অনলাইনে)' : 'মোট (বই হাতে পেয়ে দেবে)'}</span><b>${tk(t.total)}</b></div>`; };
    drawn = true;
    drawTot();
    if ($('#hd')) $('#hd').addEventListener('input', drawTot);

    $$('input[name=hpay]').forEach((r) => r.onchange = () => { st.pay = r.value; save(); $$('.hmo-pay label').forEach((l) => l.classList.toggle('on', l.contains(r))); drawTot(); });
    $$('[data-ver]').forEach((b) => b.onclick = () => { st.ver = b.dataset.ver; draw(); });
    $$('[data-tab]').forEach((b) => b.onclick = () => { st.tab = b.dataset.tab; draw(); });
    $$('[data-clear]').forEach((b) => b.onclick = () => { st[b.dataset.clear] = 'none'; draw(); });
    $$('[data-c]').forEach((c) => c.onchange = () => { st[c.dataset.c] = c.checked; draw(); });
    $$('.hmo-opt').forEach((b) => b.onclick = () => {
      const [grp, k] = b.dataset.k.split(':');
      if (grp === 'combo') Object.assign(st, { p1: 'both', p2: 'both', c1: k === 'all', c2: k === 'all' });
      else if (grp === 'course') Object.assign(st, { c1: k === 'p1' || k === 'both', c2: k === 'p2' || k === 'both' });
      else st[grp] = st[grp] === k ? 'none' : k;
      draw();
      if (grp === 'combo' || grp === 'course') $('#hmoSum').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    if ($('#hBar')) $('#hBar').onclick = () => ($('.hmo-form') || $('#hmoSum')).scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!$('#hGo')) return;
    bindAgree(document);
    $('#hGo').onclick = once($('#hGo'), async () => {
      if (!agreed(document, toast)) return;
      if (lines.some((id) => !P[id])) return toast('এই অপশনটা এখনো চালু হয়নি — WhatsApp-এ জানাও', 'bad');
      const f = { name: $('#hn').value.trim(), phone: normalizePhone($('#hp').value), district: $('#hd').value.trim(), address: $('#ha').value.trim() };
      if (!f.phone) return toast('সঠিক মোবাইল নম্বর দাও, যেমন 01712345678', 'bad');
      const items = lines.map((id) => ({ id, title: P[id].title, qty: 1, price: P[id].price }));
      const payment = payNow();
      const done = await placeGuestOrder({ ...f, items, fee: total().fee, payment, ...(payment === 'advance' ? { trx: 'ONLINE', payFrom: 'SSLCommerz' } : {}), src: 'hm-offer' });
      if (!done) return;
      sessionStorage.removeItem('hm_offer');
      // online: straight to the payment page; the course opens as soon as the payment is confirmed
      if (payment === 'advance' && await goPay('guestOrders', done.id)) return;
      orderDone(done, X.root);
    });
  };
  draw();
  pixel.viewProduct({ id: 'hm-offer', title: 'HM Combined Book offer', price: 2499 });
}
