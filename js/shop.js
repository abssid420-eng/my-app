// Student side of learning & shopping: courses, books and study materials, and live classes with
// teachers (one-time slots of 15 min to 2 hours, or monthly tuition 3/4 days a week).
// All payments go through S.purchase(): the thing bought and the wallet change together, once.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, openVideo, fmtDate, progressBar } from './ui.js';
import { normalizePhone } from './store.js';

let C = null;
export const setShopCtx = (ctx) => { C = ctx; };
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const DAY = 86400000;
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const hhmm = (m) => { const h = Math.floor(m / 60); const mm = m % 60; const ap = h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 18 ? 'বিকাল' : 'সন্ধ্যা'; return `${ap} ${toBn(((h + 11) % 12) + 1)}:${toBn(String(mm).padStart(2, '0'))}`; };
export const WEEK = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
export const DURS = [15, 30, 45, 60, 90, 120];
export const durName = (m) => (m < 60 ? `${toBn(m)} মিনিট` : m % 60 ? `${toBn(Math.floor(m / 60))} ঘণ্টা ${toBn(m % 60)} মিনিট` : `${toBn(m / 60)} ঘণ্টা`);
const owns = (ref) => { const w = C.wallet(); return !!(w && w.paid && w.paid[ref]); };
const buyError = (e) => toast(e.message, 'bad');

// ---------------- the hub ----------------
export async function renderLearn() {
  C.setTop('শিখো', false);
  C.root.innerHTML = '<div class="spinner"></div>';
  const uid = C.user.uid;
  const safe = (p) => p.catch(() => []);
  const [courses, bookings, orders] = await Promise.all([safe(C.S.list('courses', 'published', true)), safe(C.S.list('bookings', 'uid', uid)), safe(C.S.list('orders', 'uid', uid))]);
  const mineCourses = courses.filter((c) => owns('course_' + c.id));
  const upcoming = bookings.filter((b) => ['confirmed', 'accepted'].includes(b.status) && (b.type === 'tuition' || b.date >= dk(Date.now()))).length;
  const openOrders = orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length;
  const tile = (h, ic2, t, d, n) => `<button class="hub" data-go="${h}"><span class="hub-ico">${icon(ic2)}</span><b>${t}</b><span>${d}</span>${n ? `<em>${toBn(n)}</em>` : ''}</button>`;
  C.root.innerHTML = `
    <section class="learn-hero"><h2>কী শিখবে আজ?</h2><p>লাইভ শিক্ষকের কাছে পড়ো, কোর্স করো, বই ও ম্যাটেরিয়াল অর্ডার করো।</p></section>
    <div class="hub-grid">
      ${tile('#/tutors', 'users', 'লাইভ শিক্ষক', 'Meet/Zoom-এ সরাসরি পড়ো')}
      ${tile('#/courses', 'video', 'কোর্স', `${toBn(courses.length)}টি কোর্স`)}
      ${tile('#/shop', 'book', 'বই ও ম্যাটেরিয়াল', 'ঘরে বসে অর্ডার')}
      ${tile('#/events', 'flag', 'ক্যাম্পেইন', 'পরীক্ষা, চ্যালেঞ্জ, উপহার')}
    </div>
    <div class="section-h"><h3>আমার</h3></div>
    <div class="mine-list">
      <button class="mine-row" data-go="#/classes">${ic('calendar')}<span class="grow">আমার লাইভ ক্লাস</span>${upcoming ? `<span class="chip ok">${toBn(upcoming)}টি সামনে</span>` : ''}${ic('next')}</button>
      <button class="mine-row" data-go="#/courses/mine">${ic('video')}<span class="grow">আমার কোর্স</span>${mineCourses.length ? `<span class="chip">${toBn(mineCourses.length)}টি</span>` : ''}${ic('next')}</button>
      <button class="mine-row" data-go="#/orders">${ic('book')}<span class="grow">আমার অর্ডার</span>${openOrders ? `<span class="chip warn">${toBn(openOrders)}টি চলছে</span>` : ''}${ic('next')}</button>
      <button class="mine-row" data-go="#/hall">${ic('trophy')}<span class="grow">সম্মাননা — বিজয়ীরা</span>${ic('next')}</button>
    </div>`;
  $$('[data-go]').forEach((b) => b.onclick = () => C.go(b.dataset.go));
}

// ---------------- courses ----------------
export async function renderCourses(onlyMine) {
  C.setTop(onlyMine ? 'আমার কোর্স' : 'কোর্স', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  let list = [];
  try { list = await C.S.list('courses', 'published', true); } catch (e) { C.root.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  list = list.filter((c) => !c.level || c.level === C.profile.level).filter((c) => !onlyMine || owns('course_' + c.id)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  C.root.innerHTML = list.length ? `<div class="course-grid">${list.map((c) => `<button class="course" data-c="${esc(c.id)}">
      <span class="course-cover" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.cover ? '' : icon('video')}</span>
      <span class="course-body"><b>${esc(c.title)}</b><span class="muted small">${esc(c.teacher || '')}${c.teacher ? ' · ' : ''}${toBn(c.lessonsCount || 0)}টি লেসন</span>
      <span class="course-foot">${owns('course_' + c.id) ? `<span class="chip ok">${ic('check')} কেনা হয়েছে</span>` : `<b class="price-tag">${c.price ? fmtTk(c.price) : 'ফ্রি'}</b>`}</span></span></button>`).join('')}</div>`
    : `<div class="card empty-state"><div class="big">${icon('video')}</div>${onlyMine ? 'এখনো কোনো কোর্স কেনোনি।' : 'শিগগিরই নতুন কোর্স আসছে!'}</div>`;
  $$('[data-c]').forEach((b) => b.onclick = () => C.go(`#/course/${b.dataset.c}`));
}

export async function renderCourse(id) {
  C.setTop('কোর্স', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const c = await C.S.getOne('courses', id).catch(() => null);
  if (!c || !c.published) { C.root.innerHTML = '<div class="card">কোর্সটি পাওয়া যায়নি।</div>'; return; }
  const ref = 'course_' + id;
  const mine = owns(ref);
  let content = null;
  if (mine) content = await C.S.getOne('courseContent', id).catch(() => null);
  const lessons = (content && content.lessons) || (c.outline || []).map((t) => ({ title: t }));
  C.root.innerHTML = `
    <section class="course-hero" style="${c.cover ? `background-image:linear-gradient(180deg,rgba(6,43,88,.35),rgba(6,43,88,.95)),url('${esc(c.cover)}')` : ''}">
      <span class="chip">${esc(c.subject || 'কোর্স')}</span><h2>${esc(c.title)}</h2>
      <p>${esc(c.teacher || '')}${c.teacher ? ' · ' : ''}${toBn(lessons.length)}টি লেসন</p></section>
    ${c.desc ? `<div class="card">${esc(c.desc).replace(/\n/g, '<br>')}</div>` : ''}
    <div class="card"><h3>${ic('list')} লেসনগুলো</h3>
      ${lessons.map((l, i) => `<div class="lesson ${mine ? 'open' : ''}"><span class="no">${toBn(i + 1)}</span><span class="grow">${esc(l.title || '')}</span>
        ${mine && l.video ? `<button class="btn small" data-v="${i}">${ic('play')} দেখো</button>` : ''}${mine && l.pdf ? `<a class="btn small ghost" href="${esc(l.pdf)}" target="_blank" rel="noopener">${ic('file')} PDF</a>` : ''}${mine ? '' : ic('lock')}</div>`).join('') || '<p class="muted">লেসনের তালিকা শিগগিরই।</p>'}</div>
    ${mine ? '' : `<div class="buybar"><div class="grow"><span class="muted small">দাম</span><b>${c.price ? fmtTk(c.price) : 'ফ্রি'}</b></div><button class="btn big" id="buy">${ic('unlock')} ${c.price ? 'ওয়ালেট থেকে কিনুন' : 'ফ্রি শুরু করো'}</button></div>`}`;
  $$('[data-v]').forEach((b) => b.onclick = () => openVideo(lessons[+b.dataset.v].video, lessons[+b.dataset.v].title));
  if ($('#buy')) $('#buy').onclick = once($('#buy'), async () => {
    const w = C.wallet();
    if (c.price && (!w || w.balance < c.price)) { toast(`ওয়ালেটে ${fmtTk(c.price - ((w && w.balance) || 0))} কম আছে। আগে রিচার্জ করো।`, 'bad'); return C.go('#/wallet'); }
    if (c.price && !(await confirmBox(`<b>${esc(c.title)}</b> — ${fmtTk(c.price)} ওয়ালেট থেকে কাটা হবে। কিনবে?`, 'কিনুন', 'না'))) return;
    try { await C.S.purchase({ uid: C.user.uid, ref, price: c.price || 0, note: `কোর্স: ${c.title}` }); await C.refreshWallet(); toast('কোর্স খুলে গেছে!', 'ok'); renderCourse(id); }
    catch (e) { buyError(e); }
  });
}

// ---------------- books & study materials ----------------
const TYPES = { book: 'বই', notes: 'নোট/শীট', paper: 'মডেল টেস্ট পেপার', other: 'অন্যান্য' };
export async function renderShop() {
  C.setTop('বই ও ম্যাটেরিয়াল', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  let list = [];
  try { list = await C.S.list('products', 'published', true); } catch (e) { C.root.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  list = list.filter((p) => !p.level || p.level === C.profile.level);
  C.root.innerHTML = `<button class="mine-row" id="myOrders">${ic('book')}<span class="grow">আমার অর্ডার</span>${ic('next')}</button>
    ${list.length ? `<div class="prod-grid">${list.map((p) => `<button class="prod" data-p="${esc(p.id)}">
      <span class="prod-img" style="${p.image ? `background-image:url('${esc(p.image)}')` : ''}">${p.image ? '' : icon('book')}</span>
      <span class="prod-body"><span class="muted small">${esc(TYPES[p.type] || '')}</span><b>${esc(p.title)}</b>
      <span class="course-foot"><b class="price-tag">${fmtTk(p.price)}</b>${p.stock === 0 ? '<span class="chip bad">স্টক নেই</span>' : ''}</span></span></button>`).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('book')}</div>শিগগিরই বই ও ম্যাটেরিয়াল আসছে!</div>`}`;
  $('#myOrders').onclick = () => C.go('#/orders');
  $$('[data-p]').forEach((b) => b.onclick = () => orderProduct(list.find((x) => x.id === b.dataset.p)));
}
function orderProduct(p) {
  const fee = Number((C.settings || {}).deliveryFee ?? 60);
  const prof = C.profile;
  const last = JSON.parse(localStorage.getItem('orbit_addr') || '{}');
  const md = modal(`<div class="prod-head">${p.image ? `<img src="${esc(p.image)}" alt="">` : `<span class="prod-img">${icon('book')}</span>`}<div><span class="muted small">${esc(TYPES[p.type] || '')}</span><h2 style="margin:0">${esc(p.title)}</h2><b class="price-tag">${fmtTk(p.price)}</b></div></div>
    ${p.desc ? `<p class="muted small" style="margin:8px 0">${esc(p.desc).replace(/\n/g, '<br>')}</p>` : ''}
    <div class="form-row"><label class="field"><span>কয়টি</span><input id="oq" type="number" min="1" max="20" value="1"></label>
      <label class="field"><span>পেমেন্ট</span><select id="op"><option value="wallet">ওয়ালেট থেকে</option><option value="cod">ক্যাশ অন ডেলিভারি</option></select></label></div>
    <label class="field"><span>নাম</span><input id="on" value="${esc(last.name || prof.name || '')}"></label>
    <label class="field"><span>মোবাইল</span><input id="oph" type="tel" value="${esc(last.phone || prof.phone || '')}"></label>
    <div class="form-row"><label class="field"><span>জেলা</span><input id="od" value="${esc(last.district || '')}"></label><span></span></div>
    <label class="field"><span>পূর্ণ ঠিকানা</span><textarea id="oa" rows="2">${esc(last.address || '')}</textarea></label>
    <div class="order-sum" id="osum"></div>
    <div class="row-end"><button class="btn big" id="oGo" ${p.stock === 0 ? 'disabled' : ''}>${ic('check')} অর্ডার করো</button></div>`, { wide: false });
  const sum = () => { const q = Math.max(1, Math.min(20, Math.round(+$('#oq', md.el).value || 1))); $('#osum', md.el).innerHTML = `<span>${toBn(q)} × ${fmtTk(p.price)}</span><span>ডেলিভারি ${fmtTk(fee)}</span><b>মোট ${fmtTk(q * p.price + fee)}</b>`; return q; };
  $('#oq', md.el).oninput = sum;
  sum();
  $('#oGo', md.el).onclick = once($('#oGo', md.el), async () => {
    const qty = sum();
    const name = $('#on', md.el).value.trim();
    const phone = normalizePhone($('#oph', md.el).value);
    const district = $('#od', md.el).value.trim();
    const address = $('#oa', md.el).value.trim();
    if (!name || !phone || !district || address.length < 8) return toast('নাম, সঠিক মোবাইল, জেলা ও পূর্ণ ঠিকানা দাও', 'bad');
    localStorage.setItem('orbit_addr', JSON.stringify({ name, phone, district, address }));
    const payment = $('#op', md.el).value;
    const total = qty * p.price + fee;
    const id = C.S.newId('orders');
    const data = { uid: C.user.uid, name, phone, district, address, productId: p.id, title: p.title, qty, price: p.price, delivery: fee, total, payment, status: 'new' };
    try {
      if (payment === 'wallet') {
        const w = C.wallet();
        if (!w || w.balance < total) { toast(`ওয়ালেটে ${fmtTk(total - ((w && w.balance) || 0))} কম আছে। রিচার্জ করো বা ক্যাশ অন ডেলিভারি নাও।`, 'bad'); return; }
        await C.S.purchase({ uid: C.user.uid, ref: 'order_' + id, price: total, note: `অর্ডার: ${p.title} × ${qty}`, create: [{ col: 'orders', id, data }] });
        await C.refreshWallet();
      } else await C.S.createWithLocks({ create: [{ col: 'orders', id, data }] });
      md.close();
      toast('অর্ডার হয়েছে! অবস্থা "আমার অর্ডার"-এ দেখবে।', 'ok');
      C.go('#/orders');
    } catch (e) { buyError(e); }
  });
}
const ORDER_STEPS = [['new', 'অর্ডার নেওয়া হয়েছে'], ['packed', 'প্যাক হচ্ছে'], ['shipped', 'পাঠানো হয়েছে'], ['delivered', 'পৌঁছেছে']];
export async function renderOrders() {
  C.setTop('আমার অর্ডার', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const list = (await C.S.list('orders', 'uid', C.user.uid).catch(() => [])).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  C.root.innerHTML = list.length ? list.map((o) => {
    const step = ORDER_STEPS.findIndex(([k]) => k === o.status);
    return `<div class="card order"><div class="row-between"><b>${esc(o.title)} × ${toBn(o.qty)}</b><b>${fmtTk(o.total)}</b></div>
      <p class="muted small">${fmtDate(o.createdAt)} · ${o.payment === 'wallet' ? 'ওয়ালেটে পরিশোধিত' : 'ক্যাশ অন ডেলিভারি'} · ${esc(o.district || '')}</p>
      ${o.status === 'cancelled' ? `<p class="bad-text">${ic('xCircle')} বাতিল${o.refunded ? ' — টাকা ওয়ালেটে ফেরত এসেছে' : ''}${o.note ? ` · ${esc(o.note)}` : ''}</p>`
        : `<div class="steps">${ORDER_STEPS.map(([, n], i) => `<span class="${i <= step ? 'on' : ''}"><i></i>${n}</span>`).join('')}</div>`}
      ${o.tracking && o.status !== 'cancelled' ? `<a class="btn block ghost" style="margin-top:10px" href="https://steadfast.com.bd/t/${encodeURIComponent(o.tracking)}" target="_blank" rel="noopener">${ic('send')} কুরিয়ারে ট্র্যাক করো (Steadfast ${esc(o.tracking)})</a>` : ''}</div>`;
  }).join('') : `<div class="card empty-state"><div class="big">${icon('book')}</div>এখনো কোনো অর্ডার নেই।<div class="spacer"></div><button class="btn" id="toShop">বই ও ম্যাটেরিয়াল দেখো</button></div>`;
  if ($('#toShop')) $('#toShop').onclick = () => C.go('#/shop');
}

// ---------------- live teachers ----------------
// a teacher teaches one or more subjects (a list; older profiles kept them as one line of text)
export const subjList = (t) => (Array.isArray(t.subjects) ? t.subjects : String(t.subjects || '').split(/[,،]/)).map((x) => x.trim()).filter(Boolean);
let tSubj = '';
export async function renderTutors() {
  C.setTop('লাইভ শিক্ষক', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  let list = [];
  try { list = await C.S.list('tutors', 'active', true); } catch (e) { C.root.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  list = list.filter((t) => !t.levels || !t.levels.length || t.levels.includes(C.profile.level));
  const minPrice = (t) => Math.min(...Object.values(t.prices || {}).map(Number).filter((x) => x > 0), Infinity);
  const subjects = [...new Set(list.flatMap(subjList))].sort((a, b) => a.localeCompare(b, 'bn'));
  if (tSubj && !subjects.includes(tSubj)) tSubj = '';
  const shown = tSubj ? list.filter((t) => subjList(t).includes(tSubj)) : list;
  C.root.innerHTML = `<button class="mine-row" id="myCls">${ic('calendar')}<span class="grow">আমার লাইভ ক্লাস</span>${ic('next')}</button>
    ${subjects.length > 1 ? `<p class="small muted" style="margin:4px 2px 6px">কোন বিষয়ের শিক্ষক খুঁজছ?</p><div class="pills days subj-pills"><button data-sj="" class="${tSubj ? '' : 'on'}">সব বিষয়</button>${subjects.map((x) => `<button data-sj="${esc(x)}" class="${tSubj === x ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>` : ''}
    ${shown.length ? shown.map((t) => `<button class="tutor" data-t="${esc(t.id)}">
      <span class="tutor-av" style="${t.photo ? `background-image:url('${esc(t.photo)}')` : ''}">${t.photo ? '' : esc((t.name || '?').slice(0, 1))}</span>
      <span class="grow"><b>${esc(t.name || 'শিক্ষক')}</b><span class="tags">${subjList(t).map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</span>
        <span class="small">${isFinite(minPrice(t)) ? `${fmtTk(minPrice(t))} থেকে` : ''}${t.monthly && (t.monthly['3'] || t.monthly['4']) ? ' · মাসিক টিউশন' : ''}</span></span>${ic('next')}</button>`).join('')
      : `<div class="card empty-state"><div class="big">${icon('users')}</div>শিগগিরই শিক্ষকরা যোগ দিচ্ছেন!</div>`}`;
  $('#myCls').onclick = () => C.go('#/classes');
  $$('[data-sj]').forEach((b) => b.onclick = () => { tSubj = b.dataset.sj; renderTutors(); });
  $$('[data-t]').forEach((b) => b.onclick = () => C.go(`#/tutor/${b.dataset.t}`));
}

// free start times on a day for a length, every 15 minutes, outside other bookings
function freeStarts(t, date, dur, taken) {
  const wd = new Date(date + 'T12:00:00').getDay();
  const wins = ((t.avail || {})[wd] || []);
  const nowMin = date === dk(Date.now()) ? new Date().getHours() * 60 + new Date().getMinutes() + 60 : -1;
  const out = [];
  // each free window is { a: startMinute, b: endMinute } (Firestore keeps no lists inside lists)
  for (const { a, b } of wins) {
    for (let s = Math.ceil(a / 15) * 15; s + dur <= b; s += 15) {
      if (s < nowMin) continue;
      let ok = true;
      for (let m = s; m < s + dur; m += 15) if (taken.has(m)) { ok = false; break; }
      if (ok) out.push(s);
    }
  }
  return out;
}
let tState = { tab: 'session', date: '', dur: 60 };
export async function renderTutor(id) {
  C.setTop('শিক্ষক', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const t = await C.S.getOne('tutors', id).catch(() => null);
  if (!t || !t.active) { C.root.innerHTML = '<div class="card">শিক্ষক পাওয়া যায়নি।</div>'; return; }
  const locks = await C.S.list('locks', 'tid', id).catch(() => []);
  const prices = t.prices || {};
  const durs = DURS.filter((d) => Number(prices[d]) > 0);
  if (!durs.includes(tState.dur)) tState.dur = durs[0] || 60;
  const days = Array.from({ length: 14 }, (_, i) => dk(Date.now() + i * DAY)).filter((d) => ((t.avail || {})[new Date(d + 'T12:00:00').getDay()] || []).length);
  if (!days.includes(tState.date)) tState.date = days[0] || '';
  const monthly = t.monthly || {};
  const draw = () => {
    const taken = new Set(locks.filter((l) => l.date === tState.date).map((l) => l.min));
    const starts = tState.date ? freeStarts(t, tState.date, tState.dur, taken) : [];
    C.root.innerHTML = `
      <section class="tutor-hero"><span class="tutor-av big" style="${t.photo ? `background-image:url('${esc(t.photo)}')` : ''}">${t.photo ? '' : esc((t.name || '?').slice(0, 1))}</span>
        <div class="grow"><h2>${esc(t.name || '')}</h2><p>${esc(subjList(t).join(' · '))}</p><p class="small">${ic('video')} ${esc(t.platform || 'Google Meet / Zoom')}</p></div></section>
      ${t.bio ? `<div class="card">${esc(t.bio).replace(/\n/g, '<br>')}</div>` : ''}
      <div class="seg"><button data-tab="session" class="${tState.tab === 'session' ? 'on' : ''}">${ic('clock')} একবারের ক্লাস</button>${monthly['3'] || monthly['4'] ? `<button data-tab="tuition" class="${tState.tab === 'tuition' ? 'on' : ''}">${ic('calendar')} মাসিক টিউশন</button>` : ''}</div>
      ${tState.tab === 'session' ? `
        ${durs.length ? `<div class="card"><h3>কত সময়?</h3><div class="pills">${durs.map((d) => `<button data-dur="${d}" class="${d === tState.dur ? 'on' : ''}">${durName(d)}<em>${fmtTk(prices[d])}</em></button>`).join('')}</div></div>
        <div class="card"><h3>কোন দিন?</h3>${days.length ? `<div class="pills days">${days.map((d) => { const dt = new Date(d + 'T12:00:00'); return `<button data-day="${d}" class="${d === tState.date ? 'on' : ''}"><b>${WEEK[dt.getDay()]}</b>${toBn(dt.getDate())}/${toBn(dt.getMonth() + 1)}</button>`; }).join('')}</div>` : '<p class="muted">সামনের ১৪ দিনে ফাঁকা দিন নেই।</p>'}</div>
        <div class="card"><h3>কখন শুরু?</h3>${starts.length ? `<div class="pills times">${starts.map((s) => `<button data-start="${s}">${hhmm(s)}</button>`).join('')}</div>` : '<p class="muted">এই দিনে এই দৈর্ঘ্যের ফাঁকা সময় নেই — অন্য দিন বা কম সময় বেছে দেখো।</p>'}</div>`
        : '<div class="card muted">এই শিক্ষক এখনো একবারের ক্লাসের দাম দেননি।</div>'}`
      : `<div class="card"><h3>মাসিক টিউশন</h3><p class="muted small">সপ্তাহে নির্দিষ্ট দিনে, নির্দিষ্ট সময়ে প্রতি ক্লাস ${durName(t.tuitionMinutes || 60)}। শিক্ষক অনুরোধ গ্রহণ করলে শুরু হবে; গ্রহণ না করলে টাকা ফেরত।</p>
        <div class="pills">${['3', '4'].filter((n) => Number(monthly[n]) > 0).map((n) => `<button data-days="${n}" class="${String(tState.days || '') === n ? 'on' : ''}">সপ্তাহে ${toBn(n)} দিন<em>${fmtTk(monthly[n])}/মাস</em></button>`).join('')}</div>
        ${tState.days ? `<p class="small" style="margin-top:10px">কোন ${toBn(tState.days)} দিন?</p><div class="pills">${WEEK.map((w, i) => `<button data-wd="${i}" class="${(tState.wd || []).includes(i) ? 'on' : ''}">${w}</button>`).join('')}</div>
          <label class="field" style="margin-top:10px"><span>কোন সময়?</span><select id="tuT">${Array.from({ length: 64 }, (_, i) => 360 + i * 15).map((m) => `<option value="${m}" ${tState.tt === m ? 'selected' : ''}>${hhmm(m)}</option>`).join('')}</select></label>
          <button class="btn block big" id="tuGo">${ic('send')} অনুরোধ পাঠাও — ${fmtTk(monthly[tState.days])}</button>` : ''}</div>`}`;
    $$('[data-tab]').forEach((b) => b.onclick = () => { tState.tab = b.dataset.tab; draw(); });
    $$('[data-dur]').forEach((b) => b.onclick = () => { tState.dur = +b.dataset.dur; draw(); });
    $$('[data-day]').forEach((b) => b.onclick = () => { tState.date = b.dataset.day; draw(); });
    $$('[data-days]').forEach((b) => b.onclick = () => { tState.days = b.dataset.days; tState.wd = []; draw(); });
    $$('[data-wd]').forEach((b) => b.onclick = () => { const i = +b.dataset.wd; const s = new Set(tState.wd || []); if (s.has(i)) s.delete(i); else if (s.size < +tState.days) s.add(i); tState.wd = [...s].sort(); draw(); });
    if ($('#tuT')) $('#tuT').onchange = (e) => { tState.tt = +e.target.value; };
    $$('[data-start]').forEach((b) => b.onclick = () => bookSession(t, +b.dataset.start));
    if ($('#tuGo')) $('#tuGo').onclick = once($('#tuGo'), () => requestTuition(t));
  };
  const bookSession = async (tu, start) => {
    const price = Number(prices[tState.dur]);
    const w = C.wallet();
    if (!w || w.balance < price) { toast(`ওয়ালেটে ${fmtTk(price - ((w && w.balance) || 0))} কম আছে। আগে রিচার্জ করো।`, 'bad'); return C.go('#/wallet'); }
    const dt = new Date(tState.date + 'T12:00:00');
    if (!(await confirmBox(`<b>${esc(tu.name)}</b>-এর সাথে ${WEEK[dt.getDay()]}বার ${fmtDate(dt.getTime())}, ${hhmm(start)} থেকে ${durName(tState.dur)}।<br>${fmtTk(price)} ওয়ালেট থেকে কাটা হবে।`, 'বুক করো', 'না'))) return;
    const id2 = C.S.newId('bookings');
    const locksNew = [];
    for (let m = start; m < start + tState.dur; m += 15) locksNew.push({ id: `${tu.id}_${tState.date}_${m}`, data: { tid: tu.id, date: tState.date, min: m, uid: C.user.uid, booking: id2 } });
    const data = { uid: C.user.uid, sname: C.profile.name || '', sphone: C.profile.phone || '', tid: tu.id, tname: tu.name || '', type: 'session', date: tState.date, start, dur: tState.dur, price, status: 'confirmed', meet: tu.meet || '' };
    try {
      await C.S.purchase({ uid: C.user.uid, ref: 'booking_' + id2, price, note: `লাইভ ক্লাস: ${tu.name}`, create: [{ col: 'bookings', id: id2, data }], locks: locksNew });
      await C.refreshWallet();
      C.S.notify(tu.id, 'নতুন ক্লাস বুক হয়েছে', `${C.profile.name || 'একজন ছাত্র'} · ${WEEK[dt.getDay()]}বার ${fmtDate(dt.getTime())} · ${hhmm(start)} · ${durName(tState.dur)}`, 'myclasses');
      toast('ক্লাস বুক হয়েছে!', 'ok');
      C.go('#/classes');
    } catch (e) { buyError(e); renderTutor(tu.id); }
  };
  const requestTuition = async (tu) => {
    const n = +tState.days;
    if ((tState.wd || []).length !== n) return toast(`সপ্তাহের ${toBn(n)}টি দিন বেছে নাও`, 'bad');
    const tt = tState.tt || +$('#tuT').value;
    const price = Number(monthly[n]);
    const w = C.wallet();
    if (!w || w.balance < price) { toast(`ওয়ালেটে ${fmtTk(price - ((w && w.balance) || 0))} কম আছে। আগে রিচার্জ করো।`, 'bad'); return C.go('#/wallet'); }
    if (!(await confirmBox(`<b>${esc(tu.name)}</b>-এর কাছে মাসিক টিউশন: ${tState.wd.map((i) => WEEK[i]).join(', ')} — ${hhmm(tt)}।<br>প্রথম মাসের ${fmtTk(price)} এখন কাটা হবে; শিক্ষক গ্রহণ না করলে ফেরত পাবে।`, 'অনুরোধ পাঠাও', 'না'))) return;
    const id2 = C.S.newId('bookings');
    const data = { uid: C.user.uid, sname: C.profile.name || '', sphone: C.profile.phone || '', tid: tu.id, tname: tu.name || '', type: 'tuition', days: tState.wd, nDays: n, time: tt, dur: tu.tuitionMinutes || 60, start: tt, date: dk(Date.now()), price, status: 'pending', meet: tu.meet || '' };
    try {
      await C.S.purchase({ uid: C.user.uid, ref: 'booking_' + id2, price, note: `মাসিক টিউশন: ${tu.name}`, create: [{ col: 'bookings', id: id2, data }] });
      await C.refreshWallet();
      C.S.notify(tu.id, 'নতুন মাসিক টিউশনের অনুরোধ', `${C.profile.name || 'একজন ছাত্র'} · ${tState.wd.map((i) => WEEK[i]).join(', ')} · ${hhmm(tt)} — গ্রহণ বা ফিরিয়ে দিন`, 'myclasses');
      toast('অনুরোধ পাঠানো হয়েছে। শিক্ষক গ্রহণ করলে জানানো হবে।', 'ok');
      C.go('#/classes');
    } catch (e) { buyError(e); }
  };
  draw();
}

const BSTATUS = { confirmed: ['ok', 'নিশ্চিত'], pending: ['warn', 'শিক্ষকের উত্তরের অপেক্ষায়'], accepted: ['ok', 'চালু'], declined: ['bad', 'গ্রহণ করা হয়নি'], cancelled: ['bad', 'বাতিল'], done: ['gray', 'শেষ'] };
export async function renderClasses() {
  C.setTop('আমার লাইভ ক্লাস', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const list = (await C.S.list('bookings', 'uid', C.user.uid).catch(() => [])).sort((a, b) => (b.date + String(b.start).padStart(4, '0')).localeCompare(a.date + String(a.start).padStart(4, '0')));
  const today = dk(Date.now());
  const soon = list.filter((b) => b.type === 'session' && b.status === 'confirmed' && b.date >= today).reverse();
  const tuition = list.filter((b) => b.type === 'tuition' && ['pending', 'accepted'].includes(b.status));
  const past = list.filter((b) => !soon.includes(b) && !tuition.includes(b));
  const row = (b) => { const [tone, name] = BSTATUS[b.status] || ['gray', b.status]; const dt = new Date(b.date + 'T12:00:00');
    return `<div class="card cls"><div class="row-between"><b>${esc(b.tname)}</b><span class="chip ${tone}">${name}</span></div>
      <p class="small">${b.type === 'tuition' ? `${ic('calendar')} মাসিক টিউশন · ${(b.days || []).map((i) => WEEK[i]).join(', ')} · ${hhmm(b.time)} · ${durName(b.dur)}` : `${ic('clock')} ${WEEK[dt.getDay()]}বার ${fmtDate(dt.getTime())} · ${hhmm(b.start)} · ${durName(b.dur)}`}</p>
      <p class="muted small">${fmtTk(b.price)}${b.refunded ? ' · টাকা ফেরত এসেছে' : ''}${b.note ? ` · ${esc(b.note)}` : ''}</p>
      ${['confirmed', 'accepted'].includes(b.status) && b.meet ? `<a class="btn block" href="${esc(b.meet)}" target="_blank" rel="noopener">${ic('video')} ক্লাসে যোগ দাও</a>` : ''}</div>`; };
  C.root.innerHTML = `${soon.length ? `<div class="section-h"><h3>সামনের ক্লাস</h3></div>${soon.map(row).join('')}` : ''}
    ${tuition.length ? `<div class="section-h"><h3>মাসিক টিউশন</h3></div>${tuition.map(row).join('')}` : ''}
    ${past.length ? `<div class="section-h"><h3>আগের</h3></div>${past.map(row).join('')}` : ''}
    ${list.length ? '' : `<div class="card empty-state"><div class="big">${icon('calendar')}</div>এখনো কোনো ক্লাস বুক করোনি।<div class="spacer"></div><button class="btn" id="toT">শিক্ষক দেখো</button></div>`}`;
  if ($('#toT')) $('#toT').onclick = () => C.go('#/tutors');
}
