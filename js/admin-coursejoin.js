// Buyers of a book order that came with a video course (functions/bookcourse.js), for the admin:
//  • যোগ বাকি: the order is complete (paid online at once; cash on delivery when the parcel is delivered) and
//    the course waits (courseDue). Each course shows how many, numbered 1, 2, 3 …; "Add" writes courseAdd on
//    the order and the server opens the course at once (SMS included). Not added in 3 days → it opens by itself.
//  • অ্যাকাউন্টের অপেক্ষায়: added, but no account has that number yet; it opens when one does.
//  • নিজে যোগ হয়েছে: the ones the 3 days opened by themselves (courseHow 'auto').
import { $, $$, esc, toBn, toast, fmtDate, ic, modal, confirmBox } from './ui.js';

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
const person = (o, i, act) => `<div class="cj-row"><span class="cj-no">${toBn(i + 1)}</span>
  <div class="grow"><span><b>${esc(o.name || '—')}</b> · <a href="tel:${esc(o.phone || '')}">${esc(o.phone || '')}</a></span>
    <small>${o.code ? `অর্ডার ${esc(o.code)} · ` : ''}${how(o)} · ${fmtDate(o.courseDue || o.createdAt || Date.now())}</small>${act === 'add' ? `<small class="cj-left">⏳ ${left(o)}</small>` : ''}</div>
  <div class="cj-act"><a class="btn small ghost" href="${wa(o.phone)}" target="_blank" rel="noopener">WhatsApp</a>
    ${act === 'add' ? `<button type="button" class="btn small" data-add="${esc(o.col)}|${esc(o.id)}">${ic('plus')} Add</button>` : ''}</div></div>`;

// the "Add" buttons of a box: the server opens the course, then the list is drawn again
function bindAdd(box, S, by, redraw) {
  $$('[data-add]', box).forEach((b) => { b.onclick = async () => {
    const [col, id] = b.dataset.add.split('|');
    b.disabled = true; b.textContent = 'যোগ হচ্ছে…';
    try {
      await S.setOne(col, id, { courseAdd: Date.now(), courseAddBy: by || 'admin' });
      toast('যোগ করা হলো — কোর্স খুলে যাচ্ছে, তার ফোনে SMS যাবে', 'ok');
      setTimeout(redraw, 3500);
    } catch (e) { toast(e.message, 'bad'); b.disabled = false; b.textContent = 'Add'; }
  }; });
}

// ---- every buyer of this course with a book order, not in the course yet ----
const OSTAT = { new: 'নতুন অর্ডার', packed: 'প্যাক হচ্ছে', shipped: 'কুরিয়ারে আছে' };
const itemsOf = (o) => (Array.isArray(o.items) && o.items.length ? o.items : o.productId ? [{ id: o.productId }] : []);
// live orders that carry this course and have not opened it: complete ones first, then by time
export async function courseOrders(S, c) {
  const pids = new Set((await S.list('products').catch(() => [])).filter((p) => (p.courses || []).includes(c.id)).map((p) => p.id));
  const all = (await Promise.all(COLS.map((col) => S.list(col).then((x) => x.map((o) => ({ ...o, col }))).catch(() => [])))).flat();
  const has = (o) => (o.courseIds || []).includes(c.id) || itemsOf(o).some((it) => pids.has(it.id));
  const rank = (o) => (o.courseWait ? 2 : o.courseDue ? 0 : 1);
  return all.filter((o) => alive(o) && !o.smsCourse && has(o))
    .sort((a, b) => rank(a) - rank(b) || (a.courseDue || a.createdAt || 0) - (b.courseDue || b.createdAt || 0));
}
const stateOf = (o) => (o.courseWait ? '<small class="cj-left">⚠️ যোগ করা হয়েছে, কিন্তু এই নম্বরে এখনো অ্যাকাউন্ট নেই। অ্যাকাউন্ট খুললে (বা বই ডেলিভারি হলে) কোর্স নিজে খুলে যাবে।</small>'
  : o.courseDue ? `<small>✅ অর্ডার সম্পূর্ণ — ${how(o)}</small><small class="cj-left">⏳ ${left(o)}</small>`
  : `<small>📦 ${OSTAT[o.status] || 'অর্ডার চলছে'} — বই ডেলিভারি হওয়ার ৩ দিনের মধ্যে নিজে যোগ হবে। চাইলে এখনই Add করতে পারেন।</small>`);
const buyer = (o, i) => `<div class="cj-row"><span class="cj-no">${toBn(i + 1)}</span>
  <div class="grow"><span><b>${esc(o.name || '—')}</b> · <a href="tel:${esc(o.phone || '')}">${esc(o.phone || '')}</a></span>
    <small>${o.code ? `অর্ডার ${esc(o.code)} · ` : ''}অর্ডার করেছে ${fmtDate(o.createdAt || Date.now())}</small>${stateOf(o)}</div>
  <div class="cj-act"><a class="btn small ghost" href="${wa(o.phone)}" target="_blank" rel="noopener">WhatsApp</a>
    ${o.courseWait ? '' : `<button type="button" class="btn small" data-add="${esc(o.col)}|${esc(o.id)}"${o.courseDue ? '' : ' data-early="1"'}>${ic('plus')} Add</button>`}</div></div>`;

// the list inside a course (its students window, and the "যোগ বাকি" button); redraw(): after an Add
export async function renderCourseOrders(box, S, c, by, redraw) {
  box.innerHTML = '<div class="spinner"></div>';
  const list = await courseOrders(S, c);
  const due = list.filter((o) => o.courseDue && !o.courseWait).length;
  box.innerHTML = `<div class="cj-card cj-in"><h3>📦 বইসহ কোর্স কিনেছে, এখনো কোর্সে যোগ হয়নি ${list.length ? `<span class="badge">${toBn(list.length)}</span>` : ''}</h3>
    ${list.length ? `<p class="small muted">${due ? `${toBn(due)} জনের অর্ডার সম্পূর্ণ, তারা উপরে আছে। ` : ''}Add চাপলে সাথে সাথে কোর্স খুলে যাবে আর তার ফোনে SMS যাবে। Add না চাপলেও বই ডেলিভারি হওয়ার (বা অনলাইনে টাকা দেওয়ার) ৩ দিনের মধ্যে নিজে যোগ হয়ে যাবে।</p><div class="cj-list">${list.map(buyer).join('')}</div>`
      : '<p class="small muted">✅ এখন কেউ বাকি নেই। কেউ বইয়ের সাথে এই কোর্স কিনলে এখানে আসবে।</p>'}</div>`;
  bindAdd(box, S, by, redraw);
  // the book is not delivered yet: ask once before opening early
  $$('[data-early]', box).forEach((b) => b.addEventListener('click', async (e) => {
    if (b.dataset.ok) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (!(await confirmBox('এই অর্ডারের বই এখনো ডেলিভারি হয়নি। আগেই কোর্স খুলে দেবেন? পরে অর্ডার বাতিল হলেও কোর্স খোলা থেকে যাবে, তখন নিজে বন্ধ করতে হবে।', 'হ্যাঁ, Add করুন'))) return;
    b.dataset.ok = '1'; b.click();
  }, true));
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
  const st = await joinState(S);
  const redraw = () => renderJoinQueue(box, S, by);
  box.innerHTML = `<div class="card cj-card"><h3>🎓 কোর্সে যোগ বাকি ${st.due.length ? `<span class="badge">${toBn(st.due.length)}</span>` : ''}</h3>
    ${st.due.length ? `<p class="small muted">নিচের কোর্সের তালিকায় যে কোর্সে "যোগ বাকি" লেখা, তাতে চাপলে নম্বর ধরে নাম আসবে। এখানেও সরাসরি Add করা যায়।</p><div class="cj-list">${st.due.map((o, i) => person(o, i, 'add')).join('')}</div>`
      : '<p class="small muted">এখন কেউ বাকি নেই। কোর্সসহ কিনলে এখানে আসবে — অনলাইনে টাকা দিলে সাথে সাথে, ক্যাশে নিলে বই ডেলিভারি হওয়ার পরে।</p>'}
    ${st.wait.length ? `<details class="cj-more"><summary>⚠️ যোগ হয়েছে, কিন্তু নম্বরে এখনো অ্যাকাউন্ট নেই (${toBn(st.wait.length)})</summary><p class="small muted">এই নম্বরে অ্যাকাউন্ট খুললেই কোর্স নিজে খুলে যাবে।</p><div class="cj-list">${st.wait.map((o, i) => person(o, i, '')).join('')}</div></details>` : ''}
    <details class="cj-more"><summary>🤖 ৩ দিনে Add হয়নি, নিজে যোগ হয়েছে (${toBn(st.auto.length)})</summary>${st.auto.length ? `<div class="cj-list">${st.auto.map((o, i) => person(o, i, '')).join('')}</div>` : '<p class="small muted">এখনো কেউ নেই।</p>'}</details></div>`;
  bindAdd(box, S, by, redraw);
}
