// Buyers of a book order that came with a video course (functions/bookcourse.js), for the admin:
//  • যোগ বাকি: the order is complete (paid online at once; cash on delivery when the parcel is delivered) and
//    the course waits (courseDue). Each course shows how many, numbered 1, 2, 3 …; "Add" writes courseAdd on
//    the order and the server opens the course at once (SMS included). Not added in 3 days → it opens by itself.
//  • অ্যাকাউন্টের অপেক্ষায়: added, but no account has that number yet; it opens when one does.
//  • নিজে যোগ হয়েছে: the ones the 3 days opened by themselves (courseHow 'auto').
import { $, $$, esc, toBn, toast, fmtDate, ic, modal } from './ui.js';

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

// one course's waiting buyers (opened from the course list)
export async function joinModal(S, c, by, onDone) {
  const md = modal(`<h2>🎓 ${esc(c.title)} — যোগ বাকি</h2><div id="cjm"><div class="spinner"></div></div>`, { wide: true, onClose: onDone });
  const draw = async () => {
    const st = await joinState(S);
    const mine = st.due.filter((o) => (o.courseIds || []).includes(c.id));
    const box = $('#cjm', md.el);
    box.innerHTML = mine.length ? `<p class="small muted">অর্ডার সম্পূর্ণ হয়েছে। দেখে নিয়ে Add চাপুন, সাথে সাথে কোর্স খুলে যাবে আর তার ফোনে SMS যাবে। ৩ দিনের মধ্যে Add না করলে নিজে যোগ হয়ে যাবে।</p><div class="cj-list">${mine.map((o, i) => person(o, i, 'add')).join('')}</div>`
      : '<p class="muted">✅ এই কোর্সে যোগ বাকি কেউ নেই।</p>';
    bindAdd(box, S, by, draw);
  };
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
