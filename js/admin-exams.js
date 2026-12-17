// "পরীক্ষা অনুমোদন": no exam reaches a student until the owner has seen its questions and approved it.
import { $, $$, esc, toBn, toast, confirmBox, once, ic, fmtDate } from './ui.js';

const day = (week) => fmtDate(new Date(`${week}T09:00:00`).getTime());
let level = 'hsc';
let when = 'this';
let subject = '';

export async function renderExamDesk(v, { S }) {
  v.innerHTML = '<div class="spinner"></div>';
  let r;
  try { r = await S.weekly({ do: 'draft', level, when, sid: subject }); } catch (e) { v.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (!v.isConnected) return;
  const pick = (name, list, now) => `<div class="metric-tabs">${list.map(([k, t]) => `<button type="button" data-${name}="${k}" class="${k === now ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const chip = (approved) => (approved ? '<span class="chip ok">অনুমোদিত</span>' : '<span class="chip warn">অনুমোদন হয়নি</span>');
  const tabs = `${pick('lv', [['hsc', 'HSC'], ['ssc', 'SSC']], level)}${pick('wh', [['this', 'এই সপ্তাহ'], ['next', 'আগামী সপ্তাহ']], when)}`;
  if (!subject) {
    const open = (r.subjects || []).filter((s) => s.approved).length;
    v.innerHTML = `${tabs}<div class="card"><div class="row-between"><h2>${ic('trophy')} সাপ্তাহিক পরীক্ষা · ${day(r.week)} থেকে</h2><span class="chip ${open ? 'ok' : 'warn'}">${toBn(open)}টি বিষয় খোলা</span></div>
      <p class="muted small">প্রতিটা বিষয়ের আলাদা পরীক্ষা আর মেধাতালিকা। যেটার অনুমোদন দেবেন শুধু সেটাই ছাত্র দেখবে।</p>
      ${(r.subjects || []).map((s) => `<div class="ex-sub"><span class="grow"><b>${esc(s.name)}</b><small>${toBn(s.chapters)}টি অধ্যায়ে প্রশ্ন আছে</small></span>${chip(s.approved)}<button type="button" class="btn small ghost" data-sid="${esc(s.sid)}">প্রশ্ন দেখুন</button></div>`).join('') || '<p class="muted">এই ক্লাসে পরীক্ষা বানানোর মতো প্রশ্ন এখনো নেই।</p>'}
      ${(r.subjects || []).length ? `<div class="row-end"><button type="button" class="btn ok" id="exAll">${ic('check')} সব বিষয় অনুমোদন</button></div>` : ''}</div>
      <div class="card"><h3>${ic('pencil')} লগইন-ছাড়া ফ্রি মডেল টেস্ট</h3><p class="muted small">অ্যাডমিন → ওয়েবসাইটের পাতা থেকে অধ্যায় বেছে সেভ করলেই চালু হয়; "বন্ধ" রাখলে কোনো টেস্ট দেখা যায় না।</p><button type="button" class="btn ghost" id="exFree">ওয়েবসাইটের পাতা খুলুন</button></div>`;
  } else {
    v.innerHTML = `${tabs}<div class="card"><button type="button" class="linkbtn" id="exBack">← সব বিষয়</button>
      <div class="row-between"><h2>${esc(r.name || '')} · ${day(r.week)} থেকে</h2>${r.soon ? '<span class="chip warn">প্রশ্ন কম</span>' : chip(r.approved)}</div>
      ${r.soon ? '<p class="muted">এই বিষয়ে পরীক্ষা বানানোর মতো প্রশ্ন নেই।</p>' : `<p class="muted small">যে প্রশ্ন রাখতে চান না, টিক তুলে দিন।${r.joined ? ` ইতিমধ্যে ${toBn(r.joined)} জন দিয়েছে।` : ''}</p>
      ${r.questions.map((q, i) => `<label class="ex-q"><input type="checkbox" data-q="${esc(q.id)}" checked ${r.joined ? 'disabled' : ''}><span><b>${toBn(i + 1)}. </b>${q.stem}<small>${q.opts.map((o, j) => `<em class="${j === q.ans ? 'right' : ''}">${'কখগঘঙ'[j]}) ${o}</em>`).join('')}</small></span></label>`).join('')}
      <div class="row-end">${r.joined ? '' : `<button type="button" class="btn ghost" id="exNew">${ic('shuffle')} অন্য প্রশ্ন আনুন</button>`}${r.approved ? `<button type="button" class="btn ghost" id="exOff">অনুমোদন তুলে নিন</button>` : `<button type="button" class="btn ok" id="exOk">${ic('check')} অনুমোদন দিন</button>`}</div>`}</div>`;
  }
  const again = () => renderExamDesk(v, { S });
  const ask = (data) => S.weekly({ level, when, sid: subject, ...data });
  $$('[data-lv]', v).forEach((b) => b.onclick = () => { level = b.dataset.lv; subject = ''; again(); });
  $$('[data-wh]', v).forEach((b) => b.onclick = () => { when = b.dataset.wh; again(); });
  $$('[data-sid]', v).forEach((b) => b.onclick = () => { subject = b.dataset.sid; again(); });
  if ($('#exBack', v)) $('#exBack', v).onclick = () => { subject = ''; again(); };
  if ($('#exFree', v)) $('#exFree', v).onclick = () => document.querySelector('.side button[data-t="pages"]')?.click();
  const run = (btn, data, done) => { if (btn) btn.onclick = once(btn, async () => { try { await ask(data); toast(done, 'ok'); again(); } catch (e) { toast(e.message, 'bad'); } }); };
  run($('#exNew', v), { do: 'remake' }, 'নতুন প্রশ্ন আনা হয়েছে');
  run($('#exOff', v), { do: 'cancel' }, 'অনুমোদন তুলে নেওয়া হয়েছে');
  const all = $('#exAll', v);
  if (all) all.onclick = once(all, async () => {
    if (!(await confirmBox('সব বিষয়ের প্রশ্ন না দেখেই অনুমোদন দেবেন? অনুমোদনের পর ছাত্ররা দেখতে পাবে।', 'সব অনুমোদন', 'না'))) return;
    try { const x = await ask({ do: 'approveAll' }); toast(`${toBn(x.n)}টি বিষয় অনুমোদন হয়েছে`, 'ok'); again(); } catch (e) { toast(e.message, 'bad'); }
  });
  const ok = $('#exOk', v);
  if (ok) ok.onclick = once(ok, async () => {
    const keep = $$('[data-q]', v).filter((x) => x.checked).map((x) => x.dataset.q);
    if (keep.length < 10) return toast('কমপক্ষে ১০টি প্রশ্ন রাখুন', 'bad');
    if (!(await confirmBox(`${toBn(keep.length)}টি প্রশ্নের পরীক্ষা অনুমোদন করবেন? অনুমোদনের পর ছাত্ররা দেখতে পাবে।`, 'অনুমোদন দিন', 'না'))) return null;
    try { await ask({ do: 'approve', keep }); toast('অনুমোদন হয়েছে', 'ok'); again(); } catch (e) { toast(e.message, 'bad'); }
    return null;
  });
}