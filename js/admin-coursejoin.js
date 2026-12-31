// Buyers of a book order that came with a video course (functions/bookcourse.js), for the admin:
//  • যোগ বাকি: the order is complete (paid online at once; cash on delivery when the parcel is delivered) and
//    the course waits (courseDue). Each course shows how many, numbered 1, 2, 3 …; "Add" writes courseAdd on
//    the order and the server opens the course at once (SMS included). Not added in 3 days → it opens by itself.
//    One person (one mobile number) is one row with every course they bought and each parcel's place at the
//    courier (js/sf-track.js); "Admit all" adds all of them in one press.
//  • অ্যাকাউন্টের অপেক্ষায়: added, but no account has that number yet; it opens when one does.
//  • নিজে যোগ হয়েছে: the ones the 3 days opened by themselves (courseHow 'auto').
import { $, $$, esc, toBn, toast, fmtDate, ic, modal, confirmBox } from './ui.js';
import { trackSlot, fillTracks } from './sf-track.js';

const COLS = ['guestOrders', 'orders'];
const DAYS3 = 3 * 864e5;
const alive = (o) => !['cancelled', 'returned'].includes(o.status);

async function grab(S, field, value) {
  const l = await Promise.all(COLS.map((col) => S.list(col, field, value).then((x) => x.map((o) => ({ ...o, col }))).catch(() => [])));
  return l.flat();
}
// everything at once: { due, wait, auto } (each oldest first)
export async function joinState(S) {
  const [paid, deliv, wait, auto] = await Promise.all([grab(S, 'courseDueWhy', 'paid'), grab(S, 'courseDueWhy', 'delivered'), grab(S, 'courseWait', true), grab(S, 'courseHow', 'auto')]);
  const byTime = (a, b) => (a.courseDue || a.createdAt || 0) - (b.courseDue || b.createdAt || 0);
  return {
    due: [...paid, ...deliv].filter((o) => alive(o) && !o.smsCourse && !o.courseWait && !o.courseAdd).sort(byTime),
    wait: wait.filter(alive).sort(byTime),
    auto: auto.sort((a, b) => (b.courseAuto || 0) - (a.courseAuto || 0)),
  };
}
// how many wait in each course: { courseId: n }
export const dueByCourse = (due) => due.reduce((m, o) => { for (const c of o.courseIds || []) m[c] = (m[c] || 0) + 1; return m; }, {});
export async function joinQueue(S) { return (await joinState(S)).due; }

const left = (o) => { const ms = (o.courseDue || 0) + DAYS3 - Date.now(); if (ms <= 0) return 'আজই নিজে যোগ হবে'; const h = Math.ceil(ms / 36e5); return h > 24 ? `${toBn(Math.ceil(h / 24))} দিনের মধ্যে Add না করলে নিজে যোগ হবে` : `${toBn(h)} ঘণ্টার মধ্যে Add না করলে নিজে যোগ হবে`; };
const how = (o) => (o.courseDueWhy === 'paid' ? 'অনলাইনে টাকা দিয়েছে' : 'ক্যাশ — বই ডেলিভারি হয়েছে');
const wa = (p) => `https://wa.me/88${String(p || '').replace(/\D/g, '').replace(/^88/, '')}`;
const person = (o, i, title) => `<div class="cj-row"><span class="cj-no">${toBn(i + 1)}</span>
  <div class="grow"><span><b>${esc(o.name || '—')}</b> · <a href="tel:${esc(o.phone || '')}">${esc(o.phone || '')}</a></span>
    ${(o.courseIds || []).length ? `<span class="cj-crs">🎓 ${namesOf(o.courseIds, title)}</span>` : ''}<small>${o.code ? `অর্ডার ${esc(o.code)} · ` : ''}${how(o)} · ${fmtDate(o.courseDue || o.createdAt || Date.now())}</small></div>
  <div class="cj-act"><a class="btn small ghost" href="${wa(o.phone)}" target="_blank" rel="noopener">WhatsApp</a></div></div>`;

// the "Add" / "Admit all" buttons of a box: the server opens the courses, then the list is drawn again
function bindAdd(box, S, by, redraw) {
  $$('[data-add]', box).forEach((b) => { const label = b.innerHTML; b.onclick = async () => {
    const orders = b.dataset.add.split(',').map((x) => x.split('|'));
    b.disabled = true;
    if (b.dataset.early && !(await confirmBox('এই ক্রেতার বই এখনো ডেলিভারি হয়নি। আগেই কোর্স খুলে দেবেন? পরে অর্ডার বাতিল হলেও কোর্স খোলা থেকে যাবে, তখন নিজে বন্ধ করতে হবে।', 'হ্যাঁ, যোগ করুন'))) { b.disabled = false; return; }
    b.textContent = 'যোগ হচ্ছে…';
    try {
      for (const [col, id] of orders) await S.setOne(col, id, { courseAdd: Date.now(), courseAddBy: by || 'admin' });
      toast('যোগ করা হলো — কোর্স খুলে যাচ্ছে, তার ফোনে SMS যাবে', 'ok');
      setTimeout(redraw, 3500);
    } catch (e) { toast(e.message, 'bad'); b.disabled = false; b.innerHTML = label; }
  }; });
}

// ---- everyone who bought a book order with a course and is not in the course yet ----
const OSTAT = { new: 'নতুন অর্ডার', confirmed: 'অর্ডার নিশ্চিত', packed: 'প্যাক হচ্ছে', shipped: 'কুরিয়ারে আছে' };
const itemsOf = (o) => (Array.isArray(o.items) && o.items.length ? o.items : o.productId ? [{ id: o.productId }] : []);
const phoneOf = (o) => String(o.phone || '').replace(/\D/g, '').replace(/^88/, '');
// one entry per mobile number: { name, phone, orders, cids }; complete orders first, then by time
export async function coursePeople(S) {
  const [prods, courses, ...cols] = await Promise.all([S.list('products').catch(() => []), S.list('courses').catch(() => []),
    ...COLS.map((col) => S.list(col).then((x) => x.map((o) => ({ ...o, col }))).catch(() => []))]);
  const inBook = Object.fromEntries(prods.map((p) => [p.id, p.courses || []]));
  const title = Object.fromEntries(courses.map((c) => [c.id, c.title]));
  const rank = (o) => (o.courseWait ? 2 : o.courseDue ? 0 : 1);
  const live = cols.flat().filter((o) => alive(o) && !o.smsCourse)
    .map((o) => ({ ...o, cids: [...new Set([...(o.courseIds || []), ...itemsOf(o).flatMap((it) => inBook[it.id] || [])])] })).filter((o) => o.cids.length)
    .sort((a, b) => rank(a) - rank(b) || (a.courseDue || a.createdAt || 0) - (b.courseDue || b.createdAt || 0));
  const by = new Map();
  for (const o of live) {
    const k = phoneOf(o) || `${o.col}/${o.id}`;
    if (!by.has(k)) by.set(k, { name: o.name, phone: o.phone, orders: [] });
    by.get(k).orders.push(o);
  }
  const people = [...by.values()].map((p) => ({ ...p, cids: [...new Set(p.orders.flatMap((o) => o.cids))] }));
  return { people, title };
}
const canAdd = (o) => !o.courseWait && !o.courseAdd;
const stateOf = (o) => (o.courseWait ? '<small class="cj-left">⚠️ যোগ করা হয়েছে, কিন্তু এই নম্বরে এখনো অ্যাকাউন্ট নেই। অ্যাকাউন্ট খুললে (বা বই ডেলিভারি হলে) কোর্স নিজে খুলে যাবে।</small>'
  : o.courseAdd ? '<small>কোর্স খোলা হচ্ছে…</small>'
  : o.courseDue ? `<small>✅ অর্ডার সম্পূর্ণ — ${how(o)}</small><small class="cj-left">⏳ ${left(o)}</small>`
  : `<small>📦 ${OSTAT[o.status] || 'অর্ডার চলছে'}</small>`);
const namesOf = (cids, title) => cids.map((c) => esc(title[c] || 'ভিডিও কোর্স')).join(', ');
const buyer = (p, i, title) => {
  const add = p.orders.filter(canAdd); const many = new Set(add.flatMap((o) => o.cids)).size > 1;
  return `<div class="cj-row"><span class="cj-no">${toBn(i + 1)}</span>
  <div class="grow"><span><b>${esc(p.name || '—')}</b> · <a href="tel:${esc(p.phone || '')}">${esc(p.phone || '')}</a></span>
    <span class="cj-crs">🎓 ${p.cids.length > 1 ? `${toBn(p.cids.length)}টি কোর্স: ` : ''}${namesOf(p.cids, title)}</span>
    ${p.orders.map((o) => `<div class="cj-ord"><small>${o.code ? `অর্ডার ${esc(o.code)} · ` : ''}অর্ডার করেছে ${fmtDate(o.createdAt || Date.now())}${p.orders.length > 1 ? ` · ${namesOf(o.cids, title)}` : ''}</small>${stateOf(o)}${trackSlot(o)}</div>`).join('')}</div>
  <div class="cj-act"><a class="btn small ghost" href="${wa(p.phone)}" target="_blank" rel="noopener">WhatsApp</a>
    ${add.length ? `<button type="button" class="btn small" data-add="${esc(add.map((o) => `${o.col}|${o.id}`).join(','))}"${add.some((o) => !o.courseDue) ? ' data-early="1"' : ''}>${ic('plus')} ${many ? 'Admit all' : 'Add'}</button>` : ''}</div></div>`;
};
const HINT = 'চাপলে সাথে সাথে কোর্স খুলে যাবে আর তার ফোনে SMS যাবে। না চাপলেও বই ডেলিভারি হওয়ার (বা অনলাইনে টাকা দেওয়ার) ৩ দিনের মধ্যে নিজে যোগ হয়ে যাবে।';
const hint = (people) => `${people.some((p) => p.cids.length > 1) ? 'Add বা Admit all (একজনের সব কোর্স একসাথে)' : 'Add'} ${HINT}`;

// the list inside a course (its students window, and the "যোগ বাকি" button); redraw(): after an Add
export async function renderCourseOrders(box, S, c, by, redraw) {
  box.innerHTML = '<div class="spinner"></div>';
  const { people, title } = await coursePeople(S);
  const list = people.filter((p) => p.cids.includes(c.id));
  const due = list.filter((p) => p.orders.some((o) => o.courseDue && canAdd(o))).length;
  box.innerHTML = `<div class="cj-card cj-in"><h3>📦 বইসহ কোর্স কিনেছে, এখনো কোর্সে যোগ হয়নি ${list.length ? `<span class="badge">${toBn(list.length)}</span>` : ''}</h3>
    ${list.length ? `<p class="small muted">${due ? `${toBn(due)} জনের অর্ডার সম্পূর্ণ, তারা উপরে আছে। ` : ''}${hint(list)}</p><div class="cj-list">${list.map((p, i) => buyer(p, i, title)).join('')}</div>`
      : '<p class="small muted">✅ এখন কেউ বাকি নেই। কেউ বইয়ের সাথে এই কোর্স কিনলে এখানে আসবে।</p>'}</div>`;
  bindAdd(box, S, by, redraw);
  fillTracks(box, S, list.flatMap((p) => p.orders));
}

// one course's buyers (opened from the course list's "যোগ বাকি")
export async function joinModal(S, c, by, onDone) {
  const md = modal(`<h2>🎓 ${esc(c.title)} — বইসহ কিনেছে</h2><div id="cjm"></div>`, { wide: true, onClose: onDone });
  const draw = () => renderCourseOrders($('#cjm', md.el), S, c, by, draw);
  draw();
}

// the summary above the course builder: waiting in all, waiting for an account, added by themselves
export async function renderJoinQueue(box, S, by = '') {
  box.innerHTML = '<div class="card"><div class="spinner"></div></div>';
  const [st, { people, title }] = await Promise.all([joinState(S), coursePeople(S)]);
  const list = people.filter((p) => p.orders.some(canAdd));
  const redraw = () => renderJoinQueue(box, S, by);
  box.innerHTML = `<div class="card cj-card"><h3>🎓 কোর্সে যোগ বাকি ${list.length ? `<span class="badge">${toBn(list.length)}</span>` : ''}</h3>
    ${list.length ? `<p class="small muted">${st.due.length ? `${toBn(st.due.length)}টি অর্ডার সম্পূর্ণ, সেগুলো উপরে আছে। ` : ''}${hint(list)}</p><div class="cj-list">${list.map((p, i) => buyer(p, i, title)).join('')}</div>`
      : '<p class="small muted">এখন কেউ বাকি নেই। কেউ কোর্সসহ বই কিনলে এখানে আসবে।</p>'}
    ${st.wait.length ? `<details class="cj-more"><summary>⚠️ যোগ হয়েছে, কিন্তু নম্বরে এখনো অ্যাকাউন্ট নেই (${toBn(st.wait.length)})</summary><p class="small muted">এই নম্বরে অ্যাকাউন্ট খুললেই কোর্স নিজে খুলে যাবে।</p><div class="cj-list">${st.wait.map((o, i) => person(o, i, title)).join('')}</div></details>` : ''}
    <details class="cj-more"><summary>🤖 ৩ দিনে Add হয়নি, নিজে যোগ হয়েছে (${toBn(st.auto.length)})</summary>${st.auto.length ? `<div class="cj-list">${st.auto.map((o, i) => person(o, i, title)).join('')}</div>` : '<p class="small muted">এখনো কেউ নেই।</p>'}</details></div>`;
  bindAdd(box, S, by, redraw);
  fillTracks(box, S, list.flatMap((p) => p.orders));
}
