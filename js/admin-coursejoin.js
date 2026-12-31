// "কোর্সে যোগ বাকি": the buyers of a book order that came with a video course, numbered 1, 2, 3 … for the
// admin to review and join. A buyer comes here at the very moment the order is complete: paid online → at once,
// cash on delivery → when the parcel is delivered (functions/bookcourse.js marks the order then: coursesGiven
// when the course opened in the buyer's account, courseWait when no account has that number yet).
// "যোগ দিয়েছি" marks the order courseJoined, and it leaves the list.
import { $, $$, esc, toBn, toast, fmtDate, ic } from './ui.js';

const COLS = ['guestOrders', 'orders'];

// the orders waiting for a join, oldest first (the one who has waited longest is number 1)
export async function joinQueue(S) {
  const lists = await Promise.all(COLS.flatMap((col) => ['coursesGiven', 'courseWait'].map((f) => S.list(col, f, true).then((l) => l.map((o) => ({ ...o, col }))).catch(() => []))));
  const seen = new Set();
  return lists.flat().filter((o) => {
    const k = `${o.col}/${o.id}`;
    if (seen.has(k) || o.courseJoined || o.status === 'cancelled' || o.status === 'returned') return false;
    seen.add(k);
    return true;
  }).sort((a, b) => (a.courseOpenedAt || a.deliveredAt || a.updatedAt || a.createdAt || 0) - (b.courseOpenedAt || b.deliveredAt || b.updatedAt || b.createdAt || 0));
}

const courseItems = (o) => (o.items || []).filter((x) => /course|কোর্স/i.test(`${x.id} ${x.title}`)).map((x) => x.title);
const how = (o) => (o.advOk ? 'অনলাইনে টাকা দিয়েছে' : o.status === 'delivered' ? 'ক্যাশ — বই ডেলিভারি হয়েছে' : 'অর্ডার সম্পূর্ণ');

export async function renderJoinQueue(box, S, staffName = '') {
  box.innerHTML = '<div class="card"><div class="spinner"></div></div>';
  const list = await joinQueue(S);
  if (!list.length) { box.innerHTML = '<div class="card cj-card"><h3>✅ কোর্সে যোগ বাকি: কেউ নেই</h3><p class="small muted">কোর্সসহ কেউ কিনলে এখানে নম্বর দিয়ে আসবে — অনলাইনে টাকা দিলে সাথে সাথে, ক্যাশে নিলে বই ডেলিভারি হওয়ার পরে।</p></div>'; return; }
  box.innerHTML = `<div class="card cj-card"><h3>🎓 কোর্সে যোগ বাকি <span class="badge">${toBn(list.length)}</span></h3>
    <p class="small muted">এদের অর্ডার সম্পূর্ণ হয়েছে। দেখে নিয়ে কোর্সে যোগ দিন, তারপর "যোগ দিয়েছি" চাপুন। সাইট নিজে থেকেই কেনার অ্যাকাউন্টে কোর্স খুলে দেয়; অ্যাকাউন্ট না থাকলে সেটাও লেখা আছে।</p>
    <div class="cj-list">${list.map((o, i) => `<div class="cj-row">
      <span class="cj-no">${toBn(i + 1)}</span>
      <div class="grow"><span><b>${esc(o.name || '—')}</b> · <a href="tel:${esc(o.phone || '')}">${esc(o.phone || '')}</a></span>
        <small>${esc(courseItems(o).join(', ') || 'ভিডিও কোর্স')}${o.code ? ` · অর্ডার ${esc(o.code)}` : ''}</small>
        <small>${how(o)} · ${fmtDate(o.courseOpenedAt || o.deliveredAt || o.updatedAt || o.createdAt || Date.now())}</small>
        ${o.coursesGiven ? '<span class="chip ok">✓ অ্যাকাউন্টে কোর্স খুলে গেছে</span>' : '<span class="chip warn">⚠️ এই নম্বরে এখনো অ্যাকাউন্ট নেই — খুললেই কোর্স খুলবে</span>'}</div>
      <div class="cj-act"><a class="btn small ghost" href="https://wa.me/88${esc(String(o.phone || '').replace(/\D/g, '').replace(/^88/, ''))}" target="_blank" rel="noopener">WhatsApp</a>
        <button type="button" class="btn small" data-join="${esc(o.col)}|${esc(o.id)}">${ic('check')} যোগ দিয়েছি</button></div></div>`).join('')}</div></div>`;
  $$('[data-join]', box).forEach((b) => { b.onclick = async () => {
    const [col, id] = b.dataset.join.split('|');
    b.disabled = true;
    try { await S.setOne(col, id, { courseJoined: true, courseJoinedAt: Date.now(), courseJoinedBy: staffName || 'admin' }); toast('কোর্সে যোগ দেওয়া হিসেবে রাখা হলো', 'ok'); renderJoinQueue(box, S, staffName); }
    catch (e) { toast(e.message, 'bad'); b.disabled = false; }
  }; });
}
