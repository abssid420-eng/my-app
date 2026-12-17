// The questions students get wrong most: a wrong answer key or a topic to teach again shows up here.
import { esc, toBn, ic, questionHtml } from './ui.js';

export async function renderMissed(v, { S, chapter, openChapters }) {
  v.innerHTML = '<div class="spinner"></div>';
  let list;
  try { list = (await S.engage({ do: 'missed' })).list; } catch (e) { v.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const banks = new Map();
  const rows = [];
  for (const x of list) {
    if (!banks.has(x.key)) banks.set(x.key, new Map((await S.getQuestions(x.key).catch(() => [])).map((q) => [q.id, q])));
    const q = banks.get(x.key).get(x.id);
    if (q) rows.push({ ...x, q, pct: Math.round((x.wrong / x.tried) * 100) });
  }
  if (!v.isConnected) return;
  v.innerHTML = `<div class="card small muted">কতজন ছাত্র প্রশ্নটা করেছে আর তাদের কতজনের এখনো ভুল আছে। অনেকেই ভুল করলে আগে উত্তরমালা মিলিয়ে দেখুন, ঠিক থাকলে টপিকটা আবার পড়ানো দরকার।</div>
    ${rows.length ? rows.map((r, i) => { const loc = chapter(r.key); return `<div class="card"><div class="row-between"><span class="small muted">${toBn(i + 1)}. ${esc(loc ? loc.title : r.key)}</span><span class="chip ${r.pct >= 60 ? 'bad' : 'warn'}">${toBn(r.wrong)}/${toBn(r.tried)} জন ভুল (${toBn(r.pct)}%)</span></div>
      <div class="ms-q">${questionHtml(r.q, { reveal: true })}</div></div>`; }).join('') : '<div class="card empty-state">এখনো যথেষ্ট তথ্য নেই।</div>'}
    ${rows.length ? `<button type="button" class="btn ghost block" id="msCh">${ic('layers')} অধ্যায়ের পাতায় গিয়ে ঠিক করুন</button>` : ''}`;
  v.querySelectorAll('.ms-q .opts').forEach((o) => o.classList.add('locked'));
  const b = v.querySelector('#msCh');
  if (b) b.onclick = openChapters;
}
