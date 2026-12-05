// Shop extras: "tell me when it is back", reviews from real buyers, and order tracking without an
// account. Kept apart from bookshop.js so that file stays readable.
import { $, $$, esc, toBn, toast, ic, once, modal } from './ui.js';
import { normalizePhone } from './store.js';
import { shopCtx } from './shop.js';
import * as an from './analytics.js';

const C = () => shopCtx();
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;

// ---------------- "tell me when it is back" ----------------
// a logged-in student is noted by account (they get an app notification); a visitor leaves a phone
// number that only the shop can see, to be called or sent an SMS when the book arrives
export async function askRestock(p) {
  const done = () => { toast('ঠিক আছে! বই এলেই জানানো হবে 🔔', 'ok'); const b = $('#wantBk'); if (b) { b.disabled = true; b.textContent = '✅ তোমাকে জানানো হবে'; } };
  const key = 'orbit_want_' + p.id;
  if (localStorage.getItem(key)) return done();
  const base = { pid: p.id, title: p.title, at: Date.now() };
  try {
    if (C().user) {
      const prof = C().profile || {};
      await C().S.setOne('waitlist', `${p.id}_${C().user.uid}`, { ...base, uid: C().user.uid, name: prof.name || '', phone: prof.phone || '' }, false);
    } else {
      const md = modal(`<h2>🔔 স্টকে এলে জানাব</h2><p class="small muted">${esc(p.title)} আবার এলে এই নম্বরে ফোন/SMS দেওয়া হবে।</p><label class="field"><span>মোবাইল নম্বর</span><input id="wPh" type="tel" inputmode="tel" placeholder="01XXXXXXXXX"></label><div class="row-end"><button class="btn" id="wGo">জানাতে বলো</button></div>`);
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
  $('#rvBox').innerHTML = `<div class="card rv-card"><h3>⭐ ক্রেতাদের মতামত</h3>
    ${n ? `<div class="rv-sum"><div class="rv-avg"><b>${toBn(avg.toFixed(1))}</b><span class="rv-st">${stars(avg)}</span><small>${toBn(n)}টি রিভিউ</small></div>
      <div class="rv-bars">${[5, 4, 3, 2, 1].map((s) => { const k = list.filter((r) => r.stars === s).length; return `<div><span>${toBn(s)}★</span><i><em style="width:${(k / n) * 100}%"></em></i><span>${toBn(k)}</span></div>`; }).join('')}</div></div>
      ${list.slice(0, 8).map((r) => `<div class="rv-item"><div class="row-between"><b>${esc(r.name || 'ক্রেতা')}</b><span class="rv-st">${stars(r.stars)}</span></div>${r.text ? `<p>${esc(r.text)}</p>` : ''}<span class="small muted">✅ যাচাইকৃত ক্রেতা${r.district ? ' · ' + esc(r.district) : ''}</span></div>`).join('')}`
      : '<p class="muted small" style="margin:0">এখনো রিভিউ নেই। বইটা কিনে হাতে পাওয়ার পর "আমার অর্ডার" থেকে তুমিই প্রথম রিভিউ দিতে পারো।</p>'}</div>`;
}
// the review form, opened from "আমার অর্ডার" for a delivered order
export function reviewForm(o, item, done) {
  let s = 5;
  const md = modal(`<h2>⭐ "${esc(item.title)}" কেমন লাগল?</h2>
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
  C().root.innerHTML = `<div class="card trk-card"><h2>🚚 তোমার অর্ডার কোথায়?</h2><p class="muted small">অর্ডার নম্বর (OA দিয়ে শুরু) আর যে মোবাইল নম্বরে অর্ডার করেছ, তার শেষ ২ অঙ্ক দাও।</p>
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
    $('#tkOut').innerHTML = `<div class="trk-res"><b>${esc(t.title)}</b><span class="muted small">মোট ${fmtTk(t.total)} · ক্যাশ অন ডেলিভারি</span>
      ${at < 0 ? '<p class="bad-text"><b>অর্ডারটি বাতিল হয়েছে।</b> প্রশ্ন থাকলে আমাদের ফোন করো।</p>' : `<ol class="trk-steps">${TRACK_ST.map(([, e, n], i) => `<li class="${i <= at ? 'on' : ''} ${i === at ? 'now' : ''}"><span>${e}</span>${n}</li>`).join('')}</ol>`}
      ${t.tracking ? `<a class="btn ghost block" target="_blank" rel="noopener" href="https://steadfast.com.bd/t/${encodeURIComponent(t.tracking)}">${ic('send')} Steadfast-এ লাইভ ট্র্যাক (${esc(t.tracking)})</a>` : ''}</div>`;
  };
  $('#tkGo').onclick = go;
  $('#tkP').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  if (code0) $('#tkP').focus();
}

// ---------------- many copies for a school / coaching centre ----------------
export function askBulk(books) {
  const md = modal(`<h2>🏫 স্কুল/কোচিং-এর জন্য বেশি কপি</h2><p class="small muted">১০ কপির বেশি নিলে বিশেষ দাম। তথ্য দিন — আমরা ফোন করে দাম জানাব।</p>
    <label class="field"><span>প্রতিষ্ঠানের নাম</span><input id="qI"></label>
    <div class="form-row"><label class="field"><span>আপনার নাম</span><input id="qN"></label><label class="field"><span>মোবাইল</span><input id="qP" type="tel" placeholder="01XXXXXXXXX"></label></div>
    <label class="field"><span>জেলা</span><input id="qD"></label>
    <div class="field"><span>কোন বই কত কপি</span><div class="bulk-list">${books.map((p) => `<label><span>${esc(p.title)}</span><input type="number" min="0" placeholder="০" data-q="${esc(p.id)}" data-t="${esc(p.title)}"></label>`).join('')}</div></div>
    <label class="field"><span>আর কিছু বলার থাকলে</span><textarea id="qNote" rows="2"></textarea></label>
    <div class="row-end"><button class="btn" id="qGo">অনুরোধ পাঠান</button></div>`, { wide: true });
  $('#qGo', md.el).onclick = once($('#qGo', md.el), async () => {
    const phone = normalizePhone($('#qP', md.el).value);
    const items = $$('[data-q]', md.el).map((i) => ({ id: i.dataset.q, title: i.dataset.t, qty: Math.round(+i.value || 0) })).filter((x) => x.qty > 0).slice(0, 20);
    const inst = $('#qI', md.el).value.trim(); const name = $('#qN', md.el).value.trim();
    if (!inst || !name || !phone) return toast('প্রতিষ্ঠান, নাম আর সঠিক মোবাইল দিন', 'bad');
    if (items.reduce((a, x) => a + x.qty, 0) < 10) return toast('মোট অন্তত ১০ কপি দিন', 'bad');
    try {
      await C().S.setOne('quotes', C().S.newId('quotes'), { inst: inst.slice(0, 80), name: name.slice(0, 60), phone, district: $('#qD', md.el).value.trim().slice(0, 30), items, note: $('#qNote', md.el).value.trim().slice(0, 300), status: 'new', at: Date.now() }, false);
      an.hit('bulk', { always: true });
      md.close(); toast('অনুরোধ পেয়েছি — শিগগিরই ফোন করব 🙏', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
  });
}

// ---------------- "tell me when the price drops" (needs an account) ----------------
export async function watchPrice(p) {
  if (!C().user) { toast('দাম কমলে জানাতে লগইন করো', 'bad'); C().go('#/login'); return; }
  try {
    await C().S.setOne('pricewatch', `${p.id}_${C().user.uid}`, { pid: p.id, uid: C().user.uid, title: p.title, price: p.price, at: Date.now() }, false);
    localStorage.setItem('orbit_pw_' + p.id, '1');
    const b = $('#pwBtn'); if (b) { b.disabled = true; b.textContent = '✅ দাম কমলে জানাব'; }
    toast('ঠিক আছে! দাম কমলে বা সেল এলে জানাব 🔔', 'ok');
  } catch (e) { toast(e.message, 'bad'); }
}
