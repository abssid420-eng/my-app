// Student side of learning & shopping: courses, books and study materials, and live classes with
// teachers (one-time slots of 15 min to 2 hours, or monthly tuition 3/4 days a week).
// All payments go through S.purchase(): the thing bought and the wallet change together, once.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, openVideo, fmtDate, progressBar } from './ui.js';
import { normalizePhone } from './store.js';
import * as pixel from './pixel.js';
import { effective } from './coupon.js';

let C = null;
export const setShopCtx = (ctx) => { C = ctx; };
export const shopCtx = () => C;
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const DAY = 86400000;
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const hhmm = (m) => { const h = Math.floor(m / 60); const mm = m % 60; const ap = h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 18 ? 'বিকাল' : 'সন্ধ্যা'; return `${ap} ${toBn(((h + 11) % 12) + 1)}:${toBn(String(mm).padStart(2, '0'))}`; };
export const WEEK = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
export const DURS = [15, 30, 45, 60, 90, 120];
export const durName = (m) => (m < 60 ? `${toBn(m)} মিনিট` : m % 60 ? `${toBn(Math.floor(m / 60))} ঘণ্টা ${toBn(m % 60)} মিনিট` : `${toBn(m / 60)} ঘণ্টা`);
const owns = (ref) => { const w = C.wallet(); return !!(w && w.paid && w.paid[ref]); };
const buyError = (e) => toast(e.message, 'bad');

// sample items (demo: true) are only for the owner/teachers to see how things look; never sold
export const visible = (x) => !x.demo || !!C.staff;
// a teacher with the admin panel open in the last 3 minutes is "online"
export const isOnline = (t) => !!t.demoOnline || (t.lastSeen > 0 && Date.now() - t.lastSeen < 3 * 60000);
const onDot = (t) => (isOnline(t) ? '<i class="on-dot" title="এখন অনলাইনে"></i>' : '');
export const demoTag = (x) => (x.demo ? '<span class="demo-tag">নমুনা</span>' : '');
const levelOk = (x) => !x.level || !C.profile.level || x.level === C.profile.level;
const offOf = (x) => (x.mrp > x.price ? Math.round((x.mrp - x.price) / x.mrp * 100) : 0);

// a course card (used in the hub and the course list)
export const courseCard = (c) => { const off = offOf(c); return `<button class="course" data-c="${esc(c.id)}">
  <span class="course-cover" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.cover ? '' : icon('video')}<span class="play">${icon('play')}</span>${c.level ? `<span class="lvl">${esc(c.level.toUpperCase())}</span>` : ''}${demoTag(c)}</span>
  <span class="course-body"><b>${esc(c.title)}</b><span class="muted small">${esc(c.teacher || '')}</span>
  <span class="course-meta">${ic('video')} ${toBn(c.lessonsCount || 0)} লেসন${c.hours ? ` · ${ic('clock')} ${toBn(c.hours)} ঘণ্টা` : ''}</span>
  <span class="course-foot">${owns('course_' + c.id) ? `<span class="chip ok">${ic('check')} কেনা হয়েছে</span>` : `<span><b class="price-tag">${c.price ? fmtTk(c.price) : 'ফ্রি'}</b>${off ? ` <s class="small muted">${fmtTk(c.mrp)}</s>` : ''}</span>${off ? `<span class="off-chip">${toBn(off)}%</span>` : ''}`}</span></span></button>`; };
const tutorMini = (t) => `<button class="tutor-mini" data-tu="${esc(t.id)}"><span class="tutor-av" style="${t.photo ? `background-image:url('${esc(t.photo)}')` : ''}">${t.photo ? '' : esc((t.name || '?').slice(0, 1))}${onDot(t)}</span>${isOnline(t) ? '<span class="on-text">এখন অনলাইনে</span>' : ''}
  <b>${esc(t.name || 'শিক্ষক')}</b><span class="small muted">${esc(subjList(t).slice(0, 2).join(' · '))}</span>${demoTag(t)}</button>`;
export const bookMini = (p0) => { const p = effective(p0); const off = offOf(p); return `<button class="bk-card" data-bk="${esc(p.id)}">${off ? `<span class="bk-off">${toBn(off)}%<br>ছাড়</span>` : ''}
  <span class="bk-cover" style="${p.cover || p.image ? `background-image:url('${esc(p.cover || p.image)}')` : ''}">${p.cover || p.image ? '' : icon('book')}${demoTag(p)}</span>
  <span class="bk-info"><b class="bk-title">${esc(p.title)}</b><span class="bk-price">${off ? `<s>${fmtTk(p.mrp)}</s> ` : ''}<b>${fmtTk(p.price)}</b></span></span></button>`; };

// ---------------- the hub ----------------
export async function renderLearn() {
  C.setTop('শিখো', false);
  C.root.innerHTML = '<div class="spinner"></div>';
  const uid = C.user.uid;
  const safe = (p) => p.catch(() => []);
  const [courses0, bookings, orders, tutors0, prods0] = await Promise.all([safe(C.S.listCached('courses', 'published', true)), safe(C.S.list('bookings', 'uid', uid)), safe(C.S.list('orders', 'uid', uid)), safe(C.S.list('tutors', 'active', true)), safe(C.S.listCached('products', 'published', true))]);
  const courses = courses0.filter(visible).filter(levelOk).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const tutors = tutors0.filter(visible).filter((t) => !t.levels || !t.levels.length || !C.profile.level || t.levels.includes(C.profile.level)).sort((a, b) => isOnline(b) - isOnline(a));
  const prods = prods0.filter(visible).filter(levelOk).sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
  const mineCourses = courses.filter((c) => owns('course_' + c.id));
  const upcoming = bookings.filter((b) => ['confirmed', 'accepted'].includes(b.status) && (b.type === 'tuition' || b.date >= dk(Date.now()))).length;
  const openOrders = orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length;
  const tile = (h, ic2, t, d, cls) => `<button class="hub ${cls}" data-go="${h}"><span class="hub-ico">${icon(ic2)}</span><b>${t}</b><span>${d}</span></button>`;
  const row = (title, more, html) => (html ? `<div class="section-h row-between"><h3>${title}</h3>${more ? `<button class="linkbtn" data-go="${more}">সব দেখো ${ic('next')}</button>` : ''}</div><div class="h-scroll">${html}</div>` : '');
  C.root.innerHTML = `
    <section class="learn-hero2"><div><span class="small">${esc(C.profile.level ? C.profile.level.toUpperCase() + ' শিক্ষার্থী' : 'শিক্ষার্থী')}</span><h2>আজ কী শিখবে, ${esc((C.profile.name || '').split(' ')[0] || 'বন্ধু')}?</h2>
      <label class="hero-search">${ic('search')}<input id="lq" placeholder="কোর্স, বই বা শিক্ষক খোঁজো"></label></div></section>
    <div id="lqRes"></div>
    <div class="hub-grid4">
      ${tile('#/tutors', 'users', 'লাইভ শিক্ষক', `${toBn(tutors.length)} জন${tutors.some(isOnline) ? `  · <b class="on-count">${toBn(tutors.filter(isOnline).length)} অনলাইনে</b>` : ''}`, 'c1')}
      ${tile('#/courses', 'video', 'কোর্স', `${toBn(courses.length)}টি কোর্স`, 'c2')}
      ${tile('#/shop', 'book', 'বই ও এক্সেসরিজ', `${toBn(prods.length)}টি পণ্য`, 'c3')}
      ${tile('#/events', 'flag', 'ক্যাম্পেইন', 'পরীক্ষা ও উপহার', 'c4')}
    </div>
    ${upcoming || openOrders || mineCourses.length ? `<div class="mine-chips">${upcoming ? `<button data-go="#/classes">${ic('calendar')} ${toBn(upcoming)}টি ক্লাস সামনে</button>` : ''}${mineCourses.length ? `<button data-go="#/courses/mine">${ic('video')} আমার ${toBn(mineCourses.length)}টি কোর্স</button>` : ''}${openOrders ? `<button data-go="#/orders">${ic('truck')} ${toBn(openOrders)}টি অর্ডার পথে</button>` : ''}</div>` : ''}
    ${row(`${ic('video')} জনপ্রিয় কোর্স`, '#/courses', courses.slice(0, 8).map(courseCard).join(''))}
    ${row(`${ic('users')} লাইভ শিক্ষক`, '#/tutors', tutors.slice(0, 10).map(tutorMini).join(''))}
    ${row(`${ic('book')} বই ও এক্সেসরিজ`, '#/shop', prods.slice(0, 10).map(bookMini).join(''))}
    <div class="section-h"><h3>আমার</h3></div>
    <div class="mine-list">
      <button class="mine-row" data-go="#/classes">${ic('calendar')}<span class="grow">আমার লাইভ ক্লাস</span>${upcoming ? `<span class="chip ok">${toBn(upcoming)}টি সামনে</span>` : ''}${ic('next')}</button>
      <button class="mine-row" data-go="#/courses/mine">${ic('video')}<span class="grow">আমার কোর্স</span>${mineCourses.length ? `<span class="chip">${toBn(mineCourses.length)}টি</span>` : ''}${ic('next')}</button>
      <button class="mine-row" data-go="#/orders">${ic('truck')}<span class="grow">আমার অর্ডার</span>${openOrders ? `<span class="chip warn">${toBn(openOrders)}টি চলছে</span>` : ''}${ic('next')}</button>
      <button class="mine-row" data-go="#/hall">${ic('trophy')}<span class="grow">সম্মাননা — বিজয়ীরা</span>${ic('next')}</button>
    </div>`;
  const wire = (el) => {
    $$('[data-go]', el).forEach((b) => b.onclick = () => C.go(b.dataset.go));
    $$('[data-c]', el).forEach((b) => b.onclick = () => C.go('#/course/' + b.dataset.c));
    $$('[data-tu]', el).forEach((b) => b.onclick = () => C.go('#/tutor/' + b.dataset.tu));
    $$('[data-bk]', el).forEach((b) => b.onclick = () => C.go('#/book/' + b.dataset.bk));
  };
  wire(C.root);
  $('#lq').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    const box = $('#lqRes');
    if (!q) { box.innerHTML = ''; return; }
    const has = (...xs) => xs.join(' ').toLowerCase().includes(q);
    const rc = courses.filter((c) => has(c.title, c.teacher || '', c.subject || '')).slice(0, 6);
    const rt = tutors.filter((t) => has(t.name || '', subjList(t).join(' '))).slice(0, 6);
    const rp = prods.filter((p) => has(p.title, p.author || '', p.subject || '')).slice(0, 6);
    box.innerHTML = rc.length + rt.length + rp.length ? `<div class="card search-res">${rc.length ? `<p class="small muted">কোর্স</p><div class="h-scroll">${rc.map(courseCard).join('')}</div>` : ''}${rt.length ? `<p class="small muted">শিক্ষক</p><div class="h-scroll">${rt.map(tutorMini).join('')}</div>` : ''}${rp.length ? `<p class="small muted">বই ও এক্সেসরিজ</p><div class="h-scroll">${rp.map(bookMini).join('')}</div>` : ''}</div>` : '<div class="card muted">কিছু মেলেনি।</div>';
    wire(box);
  };
}

// ---------------- courses ----------------
let cSubj = '';
export async function renderCourses(onlyMine) {
  C.setTop(onlyMine ? 'আমার কোর্স' : 'কোর্স', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  let list = [];
  try { list = await C.S.listCached('courses', 'published', true); } catch (e) { C.root.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  list = list.filter(visible).filter(levelOk).filter((c) => !onlyMine || owns('course_' + c.id)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const subs = [...new Set(list.map((c) => c.subject).filter(Boolean))];
  if (cSubj && !subs.includes(cSubj)) cSubj = '';
  const shown = cSubj ? list.filter((c) => c.subject === cSubj) : list;
  C.root.innerHTML = (subs.length > 1 ? `<div class="pills days subj-pills" style="margin-bottom:10px"><button data-cs="" class="${cSubj ? '' : 'on'}">সব বিষয়</button>${subs.map((x) => `<button data-cs="${esc(x)}" class="${cSubj === x ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>` : '')
    + (shown.length ? `<div class="course-grid">${shown.map(courseCard).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('video')}</div>${onlyMine ? 'এখনো কোনো কোর্স কেনোনি।' : 'শিগগিরই নতুন কোর্স আসছে!'}</div>`);
  $$('[data-cs]').forEach((b) => b.onclick = () => { cSubj = b.dataset.cs; renderCourses(onlyMine); });
  $$('[data-c]').forEach((b) => b.onclick = () => C.go(`#/course/${b.dataset.c}`));
}

export async function renderCourse(id) {
  C.setTop('কোর্স', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const c = await C.S.getOne('courses', id).catch(() => null);
  if (!c || !c.published || !visible(c)) { C.root.innerHTML = '<div class="card">কোর্সটি পাওয়া যায়নি।</div>'; return; }
  const ref = 'course_' + id;
  pixel.viewProduct(c, 'course');
  const mine = owns(ref);
  let content = null;
  if (mine) content = await C.S.getOne('courseContent', id).catch(() => null);
  const lessons = (content && content.lessons) || (c.outline || []).map((t) => ({ title: t }));
  const off = offOf(c);
  C.root.innerHTML = `
    <section class="course-hero2"><div class="ch-cover" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.cover ? '' : icon('video')}</div>
      <div class="ch-info"><span class="row">${c.level ? `<span class="chip">${esc(c.level.toUpperCase())}</span>` : ''}${c.subject ? `<span class="chip">${esc(c.subject)}</span>` : ''}${demoTag(c)}</span>
        <h2>${esc(c.title)}</h2><p>${c.teacher ? `${ic('user')} ${esc(c.teacher)}` : ''}</p>
        <p class="ch-stats"><span>${ic('video')} ${toBn(lessons.length)} লেসন</span>${c.hours ? `<span>${ic('clock')} ${toBn(c.hours)} ঘণ্টা</span>` : ''}<span>${ic('refresh')} যতবার খুশি দেখো</span></p></div></section>
    ${(c.highlights || []).length ? `<div class="card"><h3>${ic('sparkle')} এই কোর্সে যা শিখবে</h3><ul class="bk-hl two">${c.highlights.map((h) => `<li>${ic('check')} ${esc(h)}</li>`).join('')}</ul></div>` : ''}
    ${c.desc ? `<div class="card"><h3>কোর্স সম্পর্কে</h3><p style="white-space:pre-line;margin:0">${esc(c.desc)}</p></div>` : ''}
    <div class="card"><h3>${ic('list')} কোর্সের লেসন (${toBn(lessons.length)})</h3>
      ${lessons.map((l, i) => `<div class="lesson ${mine ? 'open' : ''}"><span class="no">${toBn(i + 1)}</span><span class="grow">${esc(l.title || '')}</span>
        ${mine && l.video ? `<button class="btn small" data-v="${i}">${ic('play')} দেখো</button>` : ''}${mine && l.pdf ? `<a class="btn small ghost" href="${esc(l.pdf)}" target="_blank" rel="noopener">${ic('file')} PDF</a>` : ''}${mine ? '' : ic('lock')}</div>`).join('') || '<p class="muted">লেসনের তালিকা শিগগিরই।</p>'}</div>
    ${mine ? '' : c.demo ? `<div class="buybar"><div class="grow"><b>${c.price ? fmtTk(c.price) : 'ফ্রি'}</b><span class="small muted">নমুনা কোর্স — শুধু দেখার জন্য, কেনা যাবে না</span></div></div>`
      : `<div class="buybar"><div class="grow"><span class="muted small">দাম${off ? ` · <s>${fmtTk(c.mrp)}</s> <span class="off-chip">${toBn(off)}% ছাড়</span>` : ''}</span><b>${c.price ? fmtTk(c.price) : 'ফ্রি'}</b></div><button class="btn big" id="buy">${ic('unlock')} ${c.price ? 'ওয়ালেট থেকে কিনুন' : 'ফ্রি শুরু করো'}</button></div>`}`;
  $$('[data-v]').forEach((b) => b.onclick = () => openVideo(lessons[+b.dataset.v].video, lessons[+b.dataset.v].title));
  if ($('#buy')) $('#buy').onclick = once($('#buy'), async () => {
    if (C.needLogin && C.needLogin('#/course/' + id, 'কোর্স কিনতে লগইন করো')) return;
    const w = C.wallet();
    if (c.price && (!w || w.balance < c.price)) { toast(`ওয়ালেটে ${fmtTk(c.price - ((w && w.balance) || 0))} কম আছে। আগে রিচার্জ করো।`, 'bad'); return C.go('#/wallet'); }
    if (c.price && !(await confirmBox(`<b>${esc(c.title)}</b> — ${fmtTk(c.price)} ওয়ালেট থেকে কাটা হবে। কিনবে?`, 'কিনুন', 'না'))) return;
    try { await C.S.purchase({ uid: C.user.uid, ref, price: c.price || 0, note: `কোর্স: ${c.title}` }); await C.refreshWallet(); pixel.purchase([{ id: c.id || id, qty: 1, price: c.price || 0 }], c.price || 0, 'course'); toast('কোর্স খুলে গেছে!', 'ok'); renderCourse(id); }
    catch (e) { buyError(e); }
  });
}

// books & study materials: see bookshop.js
const ORDER_STEPS = [['new', 'অর্ডার নেওয়া হয়েছে'], ['packed', 'প্যাক হচ্ছে'], ['shipped', 'পাঠানো হয়েছে'], ['delivered', 'পৌঁছেছে']];
export async function renderOrders() {
  C.setTop('আমার অর্ডার', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const list = (await C.S.list('orders', 'uid', C.user.uid).catch(() => [])).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  C.root.innerHTML = list.length ? list.map((o) => {
    const step = ORDER_STEPS.findIndex(([k]) => k === o.status);
    const items = Array.isArray(o.items) && o.items.length ? o.items : [{ title: o.title, qty: o.qty }];
    return `<div class="card order"><div class="row-between"><div>${items.map((it) => `<b>${esc(it.title)}</b> × ${toBn(it.qty)}`).join('<br>')}</div><b>${fmtTk(o.total)}</b></div>
      <p class="muted small">${fmtDate(o.createdAt)} · ${o.payment === 'wallet' ? 'ওয়ালেটে পরিশোধিত' : o.payment === 'advance' ? (o.advOk ? 'অগ্রিম পাওয়া গেছে ✅' : 'অগ্রিম — TrxID মিলিয়ে দেখা হচ্ছে ⏳') : 'ক্যাশ অন ডেলিভারি'} · ${esc(o.district || '')}</p>
      ${o.status === 'cancelled' ? `<p class="bad-text">${ic('xCircle')} বাতিল${o.refunded ? ' — টাকা ওয়ালেটে ফেরত এসেছে' : ''}${o.note ? ` · ${esc(o.note)}` : ''}</p>`
        : `<div class="steps">${ORDER_STEPS.map(([, n], i) => `<span class="${i <= step ? 'on' : ''}"><i></i>${n}</span>`).join('')}</div>`}
      ${o.tracking && o.status !== 'cancelled' ? `<a class="btn block ghost" style="margin-top:10px" href="https://steadfast.com.bd/t/${encodeURIComponent(o.tracking)}" target="_blank" rel="noopener">${ic('send')} কুরিয়ারে ট্র্যাক করো (Steadfast ${esc(o.tracking)})</a>` : ''}</div>`;
  }).join('') : `<div class="card empty-state"><div class="big">${icon('book')}</div>এখনো কোনো অর্ডার নেই।<div class="spacer"></div><button class="btn" id="toShop">বই ও ম্যাটেরিয়াল দেখো</button></div>`;
  if ($('#toShop')) $('#toShop').onclick = () => C.go('#/shop');
  // a delivered order: rate each book (only real buyers can)
  const cards = [...C.root.querySelectorAll('.card.order')];
  list.forEach((o, i) => {
    if (o.status !== 'delivered' || !cards[i]) return;
    const its = (o.items || []).filter((it) => it.id);
    if (!its.length) return;
    const row = document.createElement('div');
    row.className = 'rv-ask';
    row.innerHTML = '<span>⭐ বই কেমন লাগল? রিভিউ দিলে অন্যরা উপকৃত হবে</span>' + its.map((it, k) => `<button class="btn small ghost" data-rk="${k}">${esc(it.title.slice(0, 26))} — রিভিউ</button>`).join('');
    cards[i].appendChild(row);
    row.querySelectorAll('[data-rk]').forEach((b) => b.onclick = () => import('./shopx.js').then((m) => m.reviewForm(o, its[+b.dataset.rk], () => { b.disabled = true; b.textContent = '✅ ধন্যবাদ'; })));
  });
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
  list = list.filter(visible).filter((t) => !t.levels || !t.levels.length || !C.profile.level || t.levels.includes(C.profile.level));
  const minPrice = (t) => Math.min(...Object.values(t.prices || {}).map(Number).filter((x) => x > 0), Infinity);
  const subjects = [...new Set(list.flatMap(subjList))].sort((a, b) => a.localeCompare(b, 'bn'));
  if (tSubj && !subjects.includes(tSubj)) tSubj = '';
  const shown = (tSubj ? list.filter((t) => subjList(t).includes(tSubj)) : list).sort((a, b) => isOnline(b) - isOnline(a));
  C.root.innerHTML = `<button class="mine-row" id="myCls">${ic('calendar')}<span class="grow">আমার লাইভ ক্লাস</span>${ic('next')}</button>
    ${subjects.length > 1 ? `<p class="small muted" style="margin:4px 2px 6px">কোন বিষয়ের শিক্ষক খুঁজছ?</p><div class="pills days subj-pills"><button data-sj="" class="${tSubj ? '' : 'on'}">সব বিষয়</button>${subjects.map((x) => `<button data-sj="${esc(x)}" class="${tSubj === x ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>` : ''}
    ${shown.length ? shown.map((t) => `<button class="tutor" data-t="${esc(t.id)}">
      <span class="tutor-av" style="${t.photo ? `background-image:url('${esc(t.photo)}')` : ''}">${t.photo ? '' : esc((t.name || '?').slice(0, 1))}${onDot(t)}</span>
      <span class="grow"><b>${esc(t.name || 'শিক্ষক')}</b> ${isOnline(t) ? '<span class="on-text">এখন অনলাইনে</span> ' : ''}${demoTag(t)}<span class="tags">${subjList(t).map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</span>
        ${t.headline ? `<span class="small t-head">${esc(t.headline)}</span>` : ''}
        <span class="small">${t.expYears ? `${toBn(t.expYears)} বছরের অভিজ্ঞতা · ` : ''}${isFinite(minPrice(t)) ? `${fmtTk(minPrice(t))} থেকে` : ''}${t.monthly && (t.monthly['3'] || t.monthly['4']) ? ' · মাসিক টিউশন' : ''}</span></span>${ic('next')}</button>`).join('')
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
// a teacher as students see them: photo, headline, experience, institution, intro video, about,
// qualifications and achievements. Also the live preview in the teacher's own profile editor.
const lines = (x) => (Array.isArray(x) ? x : String(x || '').split('\n')).map((s) => s.trim()).filter(Boolean);
export function tutorProfileHtml(t, { preview = false } = {}) {
  const edu = lines(t.education);
  const ach = lines(t.achievements);
  const facts = [t.expYears ? [ic('award'), `${toBn(t.expYears)} বছরের অভিজ্ঞতা`] : null, t.institution ? [ic('book'), esc(t.institution)] : null, (t.levels || []).length ? [ic('users'), (t.levels || []).map((l) => l.toUpperCase()).join(' ও ')] : null, [ic('video'), esc(t.platform || 'Google Meet / Zoom')]].filter(Boolean);
  return `<section class="tutor-hero tp-hero"><span class="tutor-av big" style="${t.photo ? `background-image:url('${esc(t.photo)}')` : ''}">${t.photo ? '' : esc((t.name || '?').slice(0, 1))}${preview ? '' : onDot(t)}</span>
      <div class="grow"><h2>${esc(t.name || 'আপনার নাম')} ${preview ? '' : demoTag(t)}</h2>${t.headline ? `<p class="t-headline">${esc(t.headline)}</p>` : ''}
        <div class="tags light">${subjList(t).map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>
        ${!preview && isOnline(t) ? '<p class="small"><span class="on-text light">এখন অনলাইনে</span></p>' : ''}</div></section>
    <div class="t-facts">${facts.map(([i, s]) => `<span>${i} ${s}</span>`).join('')}</div>
    ${t.video ? `<button class="card vid-card t-vid" data-tvid="1"><span class="vid-thumb" style="${ytThumb(t.video)}"><span class="vid-play">${icon('play')}</span></span><div><h3 style="margin:0 0 4px">পরিচিতি ভিডিও</h3><p class="small muted" style="margin:0">স্যার/ম্যাডাম কীভাবে পড়ান — একবার দেখে নাও</p></div></button>` : ''}
    ${t.bio ? `<div class="card"><h3>${ic('user')} পরিচিতি</h3><p style="white-space:pre-line;margin:0">${esc(t.bio)}</p></div>` : ''}
    ${edu.length ? `<div class="card"><h3>${ic('book')} শিক্ষাগত যোগ্যতা</h3><ul class="t-list">${edu.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${ach.length ? `<div class="card"><h3>${ic('trophy')} সাফল্য</h3><ul class="t-list ach">${ach.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}`;
}
const ytThumb = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? `background-image:url('https://img.youtube.com/vi/${m[1]}/hqdefault.jpg')` : ''; };
export function bindTutorProfile(root, t) { const b = $('[data-tvid]', root); if (b) b.onclick = () => openVideo(t.video, `${t.name || 'শিক্ষক'} — পরিচিতি`); }

// one profile view per student per teacher per day, for the teacher's "how many saw, how many booked"
async function countView(tid) {
  const day = dk(Date.now());
  const k = `orbit_tv_${tid}_${day}`;
  if (!C.user || localStorage.getItem(k) || tid === C.user.uid) return;
  localStorage.setItem(k, '1');
  try { const st = await C.S.getOne('tstats', tid); const v = (st && st.v) || {}; await C.S.setOne('tstats', tid, { v: { ...v, [day]: (v[day] || 0) + 1 } }); } catch { /* not counted, no harm */ }
}
export async function renderTutor(id) {
  C.setTop('শিক্ষক', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const t = await C.S.getOne('tutors', id).catch(() => null);
  if (!t || !t.active || !visible(t)) { C.root.innerHTML = '<div class="card">শিক্ষক পাওয়া যায়নি।</div>'; return; }
  countView(id);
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
      ${tutorProfileHtml(t)}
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
    bindTutorProfile(C.root, t);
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
    if (tu.demo) return toast('নমুনা শিক্ষক — শুধু দেখার জন্য, বুক করা যাবে না', 'bad');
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
    if (tu.demo) return toast('নমুনা শিক্ষক — শুধু দেখার জন্য, অনুরোধ পাঠানো যাবে না', 'bad');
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
