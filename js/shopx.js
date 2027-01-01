import { nextSteps } from './bookshop.js';
// Shop extras: "tell me when it is back", reviews from real buyers, and order tracking without an
// account. Kept apart from bookshop.js so that file stays readable.
import { $, $$, esc, toBn, toast, ic, once, modal, confirmBox, courierUrl, courierName } from './ui.js';
import { normalizePhone } from './store.js';
import { shopCtx } from './shop.js';
import * as an from './analytics.js';
import * as pixel from './pixel.js';

const C = () => shopCtx();
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;

// ---------------- "tell me when it is back" ----------------
// a logged-in student is noted by account (they get an app notification); a visitor leaves a phone
// number that only the shop can see, to be called or sent an SMS when the book arrives
export async function askRestock(p) {
  const done = () => { toast('ঠিক আছে! বই এলেই জানানো হবে 🔔', 'ok'); const b = $('#wantBk'); if (b) { b.disabled = true; b.textContent = 'তোমাকে জানানো হবে'; } };
  const key = 'orbit_want_' + p.id;
  if (localStorage.getItem(key)) return done();
  const base = { pid: p.id, title: p.title, at: Date.now() };
  try {
    if (C().user) {
      const prof = C().profile || {};
      await C().S.setOne('waitlist', `${p.id}_${C().user.uid}`, { ...base, uid: C().user.uid, name: prof.name || '', phone: prof.phone || '' }, false);
    } else {
      const md = modal(`<h2>স্টকে এলে জানাব</h2><p class="small muted">${esc(p.title)} আবার এলে এই নম্বরে ফোন/SMS দেওয়া হবে।</p><label class="field"><span>মোবাইল নম্বর</span><input id="wPh" type="tel" inputmode="tel" placeholder="01XXXXXXXXX"></label><div class="row-end"><button class="btn" id="wGo">জানাতে বলো</button></div>`);
      const ok = await new Promise((res) => {
        $('#wGo', md.el).onclick = async () => {
          const phone = normalizePhone($('#wPh', md.el).value);
          if (!phone) return toast('সঠিক মোবাইল নম্বর দাও', 'bad');
          try { await C().S.setOne('waitlist', `${p.id}_${phone}`, { ...base, phone }, false); md.close(); res(true); } catch (e) { toast(e.message, 'bad'); }
        };
      });
      if (!ok) return;
    }
    localStorage.setItem(key, '1');
    an.hit(['want', 'w_' + p.id]);
    pixel.lead('restock', p.price || 0);
    done();
  } catch (e) { toast(e.message, 'bad'); }
}

// ---------------- reviews from real buyers ----------------
// Only a student whose order with this book was delivered can rate it (the database checks the
// order). Shown on the book page with the average, a star breakdown and the newest reviews.
const stars = (n) => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));
export async function drawReviews(p) {
  const box = $('#rvBox'); if (!box) return;
  let list = [];
  try { list = (await C().S.list('reviews', 'pid', p.id)).filter((r) => !r.hidden).sort((a, b) => b.at - a.at); } catch { list = []; }
  if (!$('#rvBox')) return;
  const n = list.length;
  const avg = n ? list.reduce((a, r) => a + r.stars, 0) / n : 0;
  $('#rvBox').innerHTML = `<div class="card rv-card"><h3>ক্রেতাদের মতামত</h3>
    ${n ? `<div class="rv-sum"><div class="rv-avg"><b>${toBn(avg.toFixed(1))}</b><span class="rv-st">${stars(avg)}</span><small>${toBn(n)}টি রিভিউ</small></div>
      <div class="rv-bars">${[5, 4, 3, 2, 1].map((s) => { const k = list.filter((r) => r.stars === s).length; return `<div><span>${toBn(s)}★</span><i><em style="width:${(k / n) * 100}%"></em></i><span>${toBn(k)}</span></div>`; }).join('')}</div></div>
      ${list.slice(0, 8).map((r) => `<div class="rv-item"><div class="row-between"><b>${esc(r.name || 'ক্রেতা')}</b><span class="rv-st">${stars(r.stars)}</span></div>${r.text ? `<p>${esc(r.text)}</p>` : ''}<span class="small muted">ভেরিফাইড ক্রেতা${r.district ? ' · ' + esc(r.district) : ''}</span></div>`).join('')}`
      : '<p class="muted small" style="margin:0">এখনো রিভিউ নেই।</p>'}</div>`;
}
// the review form, opened from "আমার অর্ডার" for a delivered order
export function reviewForm(o, item, done) {
  let s = 5;
  const md = modal(`<h2>"${esc(item.title)}" কেমন লাগল?</h2>
    <div class="rv-pick">${[1, 2, 3, 4, 5].map((k) => `<button type="button" data-s="${k}" aria-label="${k} তারা">★</button>`).join('')}</div>
    <label class="field"><span>দু-এক লাইনে লেখো (ঐচ্ছিক)</span><textarea id="rvT" rows="3" maxlength="500" placeholder="বইটা কোন কাজে লেগেছে, কী ভালো লেগেছে…"></textarea></label>
    <p class="small muted">তোমার নামের প্রথম অংশ আর জেলা দেখাবে, ফোন নম্বর নয়।</p>
    <div class="row-end"><button class="btn" id="rvGo">রিভিউ দাও</button></div>`);
  const paint = () => $$('[data-s]', md.el).forEach((b) => b.classList.toggle('on', +b.dataset.s <= s));
  $$('[data-s]', md.el).forEach((b) => b.onclick = () => { s = +b.dataset.s; paint(); });
  paint();
  $('#rvGo', md.el).onclick = once($('#rvGo', md.el), async () => {
    const prof = C().profile || {};
    try {
      await C().S.setOne('reviews', `${item.id}_${C().user.uid}`, { pid: item.id, uid: C().user.uid, oid: o.id, stars: s, text: $('#rvT', md.el).value.trim().slice(0, 500), name: String(prof.name || '').trim().split(/\s+/)[0].slice(0, 30), district: String(o.district || '').slice(0, 30), at: Date.now() }, false);
      toast('ধন্যবাদ! তোমার রিভিউ অন্যদের সাহায্য করবে 💙', 'ok'); md.close(); if (done) done();
    } catch (e) { toast('রিভিউ দেওয়া গেল না: ' + e.message, 'bad'); }
  });
}

// ---------------- order tracking without an account ----------------
const TRACK_ST = [['new', '📝', 'অর্ডার নেওয়া হয়েছে'], ['packed', '📦', 'প্যাক হচ্ছে'], ['shipped', '🚚', 'কুরিয়ারে পাঠানো হয়েছে'], ['delivered', '🎉', 'পৌঁছে গেছে']];
const enDigits = (s) => String(s || '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
export function renderTrack(code0) {
  C().setTop('অর্ডার ট্র্যাক', true);
  const pay = (location.hash.split('?')[1] || '').match(/pay=(\w+)/);
  const last = (() => { try { return JSON.parse(localStorage.getItem('orbit_addr') || '{}'); } catch { return {}; } })();
  const paidNote = !pay ? '' : pay[1] === 'ok'
    ? `<div class="card ok-card"><h2>${ic('check')} পেমেন্ট সফল হয়েছে</h2><p class="muted">অর্ডার নিশ্চিত — ফোন করে ঠিকানা মিলিয়ে নেওয়া হবে।</p></div>${nextSteps({ paid: true, course: true, phone: last.phone || '' })}`
    : `<div class="card"><h2>পেমেন্ট সম্পন্ন হয়নি</h2><p class="muted">অর্ডারটি রাখা আছে। নিচে অর্ডারটা খুলে আবার অনলাইনে পেমেন্ট করো, অথবা বই হাতে পেয়ে টাকা দেওয়া (ক্যাশ অন ডেলিভারি) বেছে নাও।</p></div>${nextSteps({ phone: last.phone || '' })}`;
  C().root.innerHTML = paidNote + `<div class="card trk-card"><h2>তোমার অর্ডার কোথায়?</h2><p class="muted small">অর্ডার নম্বর (OA দিয়ে শুরু) আর যে মোবাইল নম্বরে অর্ডার করেছ, তার শেষ ২ অঙ্ক দাও।</p>
    <div class="form-row"><label class="field"><span>অর্ডার নম্বর</span><input id="tkC" value="${esc(code0 || '')}" placeholder="OAXXXXXXX" autocapitalize="characters"></label><label class="field"><span>মোবাইলের শেষ ২ অঙ্ক</span><input id="tkP" inputmode="numeric" maxlength="2" placeholder="যেমন: ৭৮"></label></div>
    <button class="btn block" id="tkGo">${ic('search')} দেখাও</button><div id="tkOut"></div>
    ${C().user ? '<p class="small muted" style="margin:10px 0 0">অ্যাকাউন্ট থেকে করা অর্ডার "আমার অর্ডার"-এ দেখো।</p>' : ''}</div>`;
  const go = async () => {
    const code = $('#tkC').value.trim().toUpperCase();
    const p2 = enDigits($('#tkP').value.trim());
    if (!code || p2.length !== 2) return toast('অর্ডার নম্বর আর মোবাইলের শেষ ২ অঙ্ক দাও', 'bad');
    $('#tkOut').innerHTML = '<div class="spinner"></div>';
    const t = await C().S.getOne('track', code).catch(() => null);
    if (!t || t.p2 !== p2) { $('#tkOut').innerHTML = '<p class="bad-text">এই নম্বর আর মোবাইল মিলল না — আবার দেখো।</p>'; return; }
    const at = t.status === 'cancelled' ? -1 : TRACK_ST.findIndex((x) => x[0] === t.status);
    $('#tkOut').innerHTML = `<div class="trk-res"><b>${esc(t.title)}</b><span class="muted small">মোট ${fmtTk(t.total)}</span>
      ${at < 0 ? '<p class="bad-text"><b>অর্ডারটি বাতিল হয়েছে।</b> প্রশ্ন থাকলে আমাদের ফোন করো।</p>' : `<ol class="trk-steps">${TRACK_ST.map(([, e, n], i) => `<li class="${i <= at ? 'on' : ''} ${i === at ? 'now' : ''}"><span>${e}</span>${n}</li>`).join('')}</ol>`}
      ${t.giftCode ? `<p class="sub-perk">${ic('gift')} তোমার ${toBn(t.giftDays || 0)} দিনের ফ্রি অ্যাপ কোড: <b>${esc(t.giftCode)}</b> — <a href="#/gift/${esc(t.giftCode)}">ব্যবহার করো</a></p>` : ''}
      ${t.tracking ? `<a class="btn ghost block" target="_blank" rel="noopener" href="${esc(courierUrl(t))}">${ic('send')} ${courierName(t)}-এ লাইভ ট্র্যাক (${esc(t.tracking)})</a>` : ''}</div>`;
    if (at >= 0) payWays(code, p2);
  };
  // chose online payment but the money never came: pay again, or take it as cash on delivery
  const payWays = (code, p2) => C().S.otpCall('startOrderPay', { code, p2, act: 'info' }).then((r) => {
    const out = $('#tkOut'); if (!r || !r.unpaid || !out) return;
    const box = document.createElement('div'); box.className = 'card trk-pay';
    box.innerHTML = `<h3>💳 <span>অনলাইন পেমেন্ট হয়নি</span></h3><p class="small muted">টাকা না এলে অর্ডার পাঠানো যায় না। যেকোনো একটা বেছে নাও:</p>
      <div class="trk-pay-b"><button class="btn" id="tkAgain"><span>আবার অনলাইনে পেমেন্ট</span> <b>${fmtTk(r.total)}</b></button><button class="btn ghost" id="tkCod">💵 <span>বই হাতে পেয়ে টাকা দেব</span> <b>${fmtTk(r.codTotal)}</b></button></div>
      ${r.codTotal > r.total ? `<p class="small muted"><span>ক্যাশ অন ডেলিভারিতে অনলাইন পেমেন্টের ছাড় থাকে না:</span> <b>${fmtTk(r.codTotal - r.total)}</b></p>` : ''}`;
    out.appendChild(box);
    $('#tkAgain').onclick = once($('#tkAgain'), async () => {
      try { const x = await C().S.otpCall('startOrderPay', { code, p2, act: 'pay' }); an.hit('trk_payagain', { always: true }); location.href = await C().S.startOrderPay('guestOrders', x.id); } catch (e) { toast(e.message, 'bad'); }
    });
    $('#tkCod').onclick = once($('#tkCod'), async () => {
      if (!(await confirmBox(`অর্ডারটা ক্যাশ অন ডেলিভারি হবে। বই হাতে পেয়ে <b>${fmtTk(r.codTotal)}</b> দেবে। ঠিক আছে?`, 'হ্যাঁ, ক্যাশ অন ডেলিভারি'))) return;
      try { await C().S.otpCall('startOrderPay', { code, p2, act: 'cod' }); an.hit('trk_tocod', { always: true }); toast('ঠিক আছে, ক্যাশ অন ডেলিভারি করা হয়েছে। আমরা ফোন করে নিশ্চিত করব।', 'ok'); go(); } catch (e) { toast(e.message, 'bad'); }
    });
  }).catch(() => { /* the order is still shown */ });
  $('#tkGo').onclick = go;
  $('#tkP').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  const mine = normalizePhone(last.phone || '');
  if (code0 && pay && mine) { $('#tkP').value = mine.slice(-2); go(); } else if (code0) $('#tkP').focus();
}

// ---------------- many copies for a school / coaching centre ----------------
export function askBulk(books) {
  const md = modal(`<h2>স্কুল/কোচিং-এর জন্য বেশি কপি</h2><p class="small muted">১০ কপির বেশি নিলে বিশেষ দাম। তথ্য দিন — আমরা ফোন করে দাম জানাব।</p>
    <label class="field"><span>প্রতিষ্ঠানের নাম</span><input id="qI"></label>
    <div class="form-row"><label class="field"><span>আপনার নাম</span><input id="qN"></label><label class="field"><span>মোবাইল</span><input id="qP" type="tel" placeholder="01XXXXXXXXX"></label></div>
    <label class="field"><span>জেলা</span><input id="qD"></label>
    <div class="field"><span>কোন বই কত কপি</span><div class="bulk-list">${books.map((p) => `<label><span>${esc(p.title)}</span><input type="number" min="0" placeholder="০" data-q="${esc(p.id)}" data-t="${esc(p.title)}"></label>`).join('')}</div></div>
    <label class="field"><span>আর কিছু বলার থাকলে</span><textarea id="qNote" rows="2"></textarea></label>
    <div class="row-end"><button class="btn" id="qGo">রিকোয়েস্ট পাঠান</button></div>`, { wide: true });
  $('#qGo', md.el).onclick = once($('#qGo', md.el), async () => {
    const phone = normalizePhone($('#qP', md.el).value);
    const items = $$('[data-q]', md.el).map((i) => ({ id: i.dataset.q, title: i.dataset.t, qty: Math.round(+i.value || 0) })).filter((x) => x.qty > 0).slice(0, 20);
    const inst = $('#qI', md.el).value.trim(); const name = $('#qN', md.el).value.trim();
    if (!inst || !name || !phone) return toast('প্রতিষ্ঠান, নাম আর সঠিক মোবাইল দিন', 'bad');
    if (items.reduce((a, x) => a + x.qty, 0) < 10) return toast('মোট অন্তত ১০ কপি দিন', 'bad');
    try {
      await C().S.setOne('quotes', C().S.newId('quotes'), { inst: inst.slice(0, 80), name: name.slice(0, 60), phone, district: $('#qD', md.el).value.trim().slice(0, 30), items, note: $('#qNote', md.el).value.trim().slice(0, 300), status: 'new', at: Date.now() }, false);
      an.hit('bulk', { always: true });
      pixel.lead('bulk', items.reduce((a, x) => a + x.qty, 0));
      md.close(); toast('রিকোয়েস্ট পেয়েছি — শিগগিরই ফোন করব 🙏', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
  });
}

// ---------------- "tell me when the price drops" (needs an account) ----------------
export async function watchPrice(p) {
  if (!C().user) { toast('দাম কমলে জানাতে লগইন করো', 'bad'); C().go('#/login'); return; }
  try {
    await C().S.setOne('pricewatch', `${p.id}_${C().user.uid}`, { pid: p.id, uid: C().user.uid, title: p.title, price: p.price, at: Date.now() }, false);
    localStorage.setItem('orbit_pw_' + p.id, '1');
    pixel.wishlist(p);
    const b = $('#pwBtn'); if (b) { b.disabled = true; b.textContent = 'দাম কমলে জানাব'; }
    toast('ঠিক আছে! দাম কমলে বা সেল এলে জানাব 🔔', 'ok');
  } catch (e) { toast(e.message, 'bad'); }
}

// ---------------- chat button (Messenger / WhatsApp) on shop pages ----------------
// shown on the shop, a book, the cart, a landing page and tracking when the owner set a page or number
function chatFab() {
  const cfg = (C() && C().settings) || {};
  const on = /^#\/(shop|book|cart|lp|track)/.test(location.hash) && (cfg.fbPage || cfg.waNumber);
  let f = document.getElementById('chatFab');
  if (!on) { if (f) f.remove(); return; }
  if (!f) { f = document.createElement('div'); f.id = 'chatFab'; f.className = 'chat-fab'; document.body.appendChild(f); }
  const title = (document.querySelector('.bk-h, .lpg h1') || {}).textContent || '';
  const msg = `আসসালামু আলাইকুম, ${title ? `"${title.trim().slice(0, 60)}" বইটা নিয়ে ` : ''}একটু জানতে চাই।`;
  f.innerHTML = `<div class="chat-menu hidden">${cfg.fbPage ? `<a href="https://m.me/${encodeURIComponent(cfg.fbPage)}" target="_blank" rel="noopener" data-via="messenger">Messenger-এ প্রশ্ন</a>` : ''}${cfg.waNumber ? `<a href="https://wa.me/88${cfg.waNumber}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" data-via="whatsapp">WhatsApp-এ প্রশ্ন / অর্ডার</a>` : ''}</div><button class="chat-btn" aria-label="প্রশ্ন আছে?">💬<span>প্রশ্ন?</span></button>`;
  f.querySelector('.chat-btn').onclick = () => f.querySelector('.chat-menu').classList.toggle('hidden');
  f.querySelectorAll('[data-via]').forEach((a) => a.onclick = () => { pixel.contact(a.dataset.via); an.hit('chat_' + a.dataset.via, { always: true }); });
}
window.addEventListener('hashchange', () => setTimeout(chatFab, 400));
export const showChat = () => setTimeout(chatFab, 400);

// ---------------- privacy policy (needed for Facebook ads; linked from the footer and cart) ----------------
export function renderPrivacy() {
  C().setTop('প্রাইভেসি পলিসি', true);
  const cfg = C().settings || {};
  C().root.innerHTML = `<div class="card pv-page"><h2>প্রাইভেসি পলিসি</h2>
    <p><b>আমরা যা রাখি:</b> অ্যাকাউন্টের নাম, মোবাইল নম্বর ও পড়াশোনার প্রোগ্রেস; অর্ডারের নাম, মোবাইল, ঠিকানা ও কেনা বই — শুধু বই পাঠাতে, অর্ডার নিশ্চিত করতে আর আপনাকে সাহায্য করতে।</p>
    <p><b>সাইট ব্যবহারের হিসাব:</b> কতজন এল, কোন পাতা দেখল — শুধু সংখ্যা হিসেবে; কে এল তা আলাদা করে রাখা হয় না।</p>
    <p><b>Facebook (Meta) Pixel:</b> আমাদের অ্যাড কতটা কাজ করছে বুঝতে সাইটে Meta Pixel আছে — কোন বই দেখা হলো, কার্টে দেওয়া হলো, অর্ডার হলো (দামসহ) — এসব ঘটনা Meta পায়।${cfg.pxAM ? ' অর্ডার বা লগইনের সময় আপনার মোবাইল নম্বর, নাম ও জেলা আপনার ব্রাউজারেই হ্যাশ (অপাঠযোগ্য কোড) করে Meta-কে পাঠানো হয়, যাতে অ্যাড সঠিক মানুষের কাছে যায়; আসল নম্বর Meta দেখতে পায় না।' : ''} ব্রাউজারের "Do not track"/অ্যাড-ব্লকার দিয়ে এটা বন্ধ রাখতে পারেন।</p>
    <p><b>আমরা যা করি না:</b> আপনার তথ্য বিক্রি করি না, অন্য কাউকে দিই না (শুধু বই পৌঁছাতে কুরিয়ারকে নাম-ঠিকানা-ফোন দেওয়া হয়)।</p>
    <p><b>মুছে ফেলতে চাইলে:</b> ${cfg.waNumber ? `WhatsApp ${esc(cfg.waNumber)}-এ` : 'আমাদের পেজে'} জানান — আপনার অ্যাকাউন্ট ও তথ্য মুছে দেওয়া হবে।</p>
    <p class="small muted">ভুয়া রিকোয়েস্ট ঠেকাতে সাইটে Google reCAPTCHA ব্যবহার হয়; এর ক্ষেত্রে Google-এর প্রাইভেসি পলিসি ও শর্ত প্রযোজ্য।</p></div>`;
}

// ---------------- video lectures for a chapter (YouTube links the team adds) ----------------
// chvideos/{level_subject_chapter} = { list: [{ t: title, url }] }
export async function chapterVideos(el, ck) {
  if (!el) return;
  const d = await C().S.getOne('chvideos', ck).catch(() => null);
  const list = ((d && d.list) || []).filter((x) => x.url);
  if (!list.length || !document.body.contains(el)) return;
  const yt = (u) => { const m = String(u).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ''; };
  el.innerHTML = `<div class="card cv-card"><h3>ভিডিও লেকচার (${toBn(list.length)})</h3><div class="cv-row">${list.map((x, i) => `<button class="cv-item" data-vi="${i}"><span class="cv-th" style="${yt(x.url) ? `background-image:url('https://img.youtube.com/vi/${yt(x.url)}/mqdefault.jpg')` : ''}"><i>▶</i></span><b>${esc(x.t || 'ভিডিও ' + toBn(i + 1))}</b></button>`).join('')}</div></div>`;
  $$('[data-vi]', el).forEach((b) => b.onclick = () => { const x = list[+b.dataset.vi]; import('./ui.js').then((u) => u.openVideo(x.url, x.t || 'ভিডিও লেকচার')); an.hit('vid', { always: true }); });
}
