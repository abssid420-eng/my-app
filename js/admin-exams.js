// "পরীক্ষা অনুমোদন": no exam reaches a student until the owner has seen its questions and approved it.
import { $, $$, esc, toBn, toast, confirmBox, once, ic, fmtDate } from './ui.js';

const day = (week) => fmtDate(new Date(`${week}T09:00:00`).getTime());
let level = 'hsc';
let when = 'this';

export async function renderExamDesk(v, { S }) {
  v.innerHTML = '<div class="spinner"></div>';
  let r;
  try { r = await S.weekly({ do: 'draft', level, when }); } catch (e) { v.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (!v.isConnected) return;
  const pick = (name, list, now) => `<div class="metric-tabs">${list.map(([k, t]) => `<button type="button" data-${name}="${k}" class="${k === now ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const state = r.soon ? '<span class="chip warn">প্রশ্ন কম</span>' : r.approved ? '<span class="chip ok">অনুমোদিত — ছাত্র দেখছে</span>' : '<span class="chip warn">অনুমোদন হয়নি — কেউ দেখছে না</span>';
  v.innerHTML = `${pick('lv', [['hsc', 'HSC'], ['ssc', 'SSC']], level)}${pick('wh', [['this', 'এই সপ্তাহ'], ['next', 'আগামী সপ্তাহ']], when)}
    <div class="card"><div class="row-between"><h2>${ic('trophy')} সাপ্তাহিক পরীক্ষা · ${day(r.week)} থেকে</h2>${state}</div>
      ${r.soon ? '<p class="muted">এই ক্লাসে পরীক্ষা বানানোর মতো প্রশ্ন এখনো নেই।</p>' : `<p class="muted small">অনুমোদন না দিলে এই সপ্তাহে কোনো পরীক্ষা হবে না। যে প্রশ্ন রাখতে চান না, টিক তুলে দিন।${r.joined ? ` ইতিমধ্যে ${toBn(r.joined)} জন দিয়েছে।` : ''}</p>
      ${r.questions.map((q, i) => `<label class="ex-q"><input type="checkbox" data-q="${esc(q.id)}" checked ${r.joined ? 'disabled' : ''}><span><b>${toBn(i + 1)}. </b>${q.stem}<small>${q.opts.map((o, j) => `<em class="${j === q.ans ? 'right' : ''}">${'কখগঘঙ'[j]}) ${o}</em>`).join('')}</small></span></label>`).join('')}
      <div class="row-end">${r.joined ? '' : `<button type="button" class="btn ghost" id="exNew">${ic('shuffle')} অন্য প্রশ্ন আনুন</button>`}${r.approved ? `<button type="button" class="btn ghost" id="exOff">অনুমোদন তুলে নিন</button>` : `<button type="button" class="btn ok" id="exOk">${ic('check')} অনুমোদন দিন</button>`}</div>`}</div>
    <div class="card"><h3>${ic('pencil')} লগইন-ছাড়া ফ্রি মডেল টেস্ট</h3><p class="muted small">অ্যাডমিন → ওয়েবসাইটের পাতা থেকে অধ্যায় বেছে সেভ করলেই চালু হয়; "বন্ধ" রাখলে কোনো টেস্ট দেখা যায় না।</p><button type="button" class="btn ghost" id="exFree">ওয়েবসাইটের পাতা খুলুন</button></div>`;
  const again = () => renderExamDesk(v, { S });
  $$('[data-lv]', v).forEach((b) => b.onclick = () => { level = b.dataset.lv; again(); });
  $$('[data-wh]', v).forEach((b) => b.onclick = () => { when = b.dataset.wh; again(); });
  $('#exFree', v).onclick = () => document.querySelector('.side button[data-t="pages"]')?.click();
  const run = (btn, data, done) => { if (btn) btn.onclick = once(btn, async () => { try { await S.weekly({ level, when, ...data() }); toast(done, 'ok'); again(); } catch (e) { toast(e.message, 'bad'); } }); };
  run($('#exNew', v), () => ({ do: 'remake' }), 'নতুন প্রশ্ন আনা হয়েছে');
  run($('#exOff', v), () => ({ do: 'cancel' }), 'অনুমোদন তুলে নেওয়া হয়েছে');
  const ok = $('#exOk', v);
  if (ok) ok.onclick = once(ok, async () => {
    const keep = $$('[data-q]', v).filter((x) => x.checked).map((x) => x.dataset.q);
    if (keep.length < 10) return toast('কমপক্ষে ১০টি প্রশ্ন রাখুন', 'bad');
    if (!(await confirmBox(`${toBn(keep.length)}টি প্রশ্নের পরীক্ষা অনুমোদন করবেন? অনুমোদনের পর ছাত্ররা দেখতে পাবে।`, 'অনুমোদন দিন', 'না'))) return null;
    try { await S.weekly({ level, when, do: 'approve', keep }); toast('অনুমোদন হয়েছে', 'ok'); again(); } catch (e) { toast(e.message, 'bad'); }
    return null;
  });
}
