// Admin > ভর্তি ক্যালেন্ডার: the admission exams students see under "ভর্তি প্রস্তুতি" (config/admission).
// Each exam: date, time, centres, seats, fee, application window, marks tables, eligibility, links,
// and which preparation packages (courses of level "admission") to show on its page.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic } from './ui.js';
import { ADM_TYPES, dropAdmissionCache } from './admission.js';

const app = (hash) => `index.html${location.search}${hash}`;
const bn = (s) => String(s ?? '');
// tables as text: a block per table, "## শিরোনাম" first (optional), then rows "ঘর | ঘর | ঘর"
const tablesToText = (tbs) => (tbs || []).map((t) => [t.cap ? `## ${t.cap}` : '', ...(t.rows || []).map((r) => (r.c || r).join(' | '))].filter(Boolean).join('\n')).join('\n\n');
const textToTables = (txt) => String(txt || '').split(/\n\s*\n/).map((b) => {
  const lines = b.split('\n').map((x) => x.trim()).filter(Boolean);
  const cap = lines[0] && lines[0].startsWith('##') ? lines.shift().replace(/^##\s*/, '') : '';
  return { cap, rows: lines.map((l) => ({ c: l.split('|').map((c) => c.trim()) })) }; // Firestore keeps no nested lists
}).filter((t) => t.rows.length);
const lines = (txt) => String(txt || '').split('\n').map((x) => x.trim()).filter(Boolean);
const dtv = (iso) => (iso ? String(iso).slice(0, 16) : '');
const newId = () => `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export async function renderAdmissionAdmin(v, { S }) {
  v.innerHTML = '<div class="card skel" style="height:200px"></div>';
  let doc = (await S.getOne('config', 'admission').catch(() => null)) || {};
  let exams = Array.isArray(doc.exams) ? doc.exams : [];
  let courses = [];
  try { courses = (await S.list('courses')).filter((c) => c.level === 'admission'); } catch { /* none */ }
  let q = '';
  const save = async () => { await S.setOne('config', 'admission', { exams }, false); dropAdmissionCache(); toast('সেভ হয়েছে ✅', 'ok'); draw(); };
  const draw = () => {
    const list = exams.filter((e) => !q || `${e.name} ${e.centres}`.toLowerCase().includes(q)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const today = new Date().toISOString().slice(0, 10);
    v.innerHTML = `<div class="card">
      <h2>${ic('calendar')} ভর্তি ক্যালেন্ডার</h2>
      <p class="small">ছাত্ররা অ্যাপে <b>হোম → ভর্তি প্রস্তুতি</b>-তে এই তালিকা দেখে (HSC ছাত্রদের হোমে বক্স আসে, পরের পরীক্ষার কাউন্টডাউনসহ)।
        প্রতিটা পরীক্ষার পাতায় থাকে: তারিখ-সময়, কেন্দ্র, আসন, আবেদন ফি, আবেদনের সময় (চলছে/শেষ), মানবণ্টন, যোগ্যতা, সার্কুলার ও আবেদনের লিংক, আর প্রস্তুতি প্যাকেজ।</p>
      <ul class="small muted">
        <li><b>নতুন সার্কুলার এলে:</b> "নতুন পরীক্ষা" চেপে তথ্য দিন। আবেদনের শুরু-শেষ সময় দিলে অ্যাপ নিজে "আবেদন চলছে / শেষ" আর "আবেদনের শেষ সময় কাছে" দেখায়।</li>
        <li><b>সার্কুলার লিংক:</b> অফিসিয়াল সার্কুলার PDF/পাতার লিংক দিন — ছাত্র "অফিসিয়াল সার্কুলার দেখো" পাবে। না দিলে আবেদনের সাইটটাই দেখাবে।</li>
        <li><b>ন্যূনতম GPA:</b> দিলে ছাত্রের "আমার GPA দিয়ে মিলিয়ে দেখো" ঠিকমতো কাজ করে।</li>
        <li><b>প্রস্তুতি প্যাকেজ:</b> কোর্সে "শ্রেণি: ভর্তি প্রস্তুতি" দিয়ে কোর্স বানান, কোর্সে ভর্তির লক্ষ্য বেছে দিন। এখানে নির্দিষ্ট কোর্স বেছে দিলে এই পরীক্ষার পাতায় শুধু সেগুলো দেখাবে।</li>
      </ul>
      <div class="row"><button class="btn" id="aNew">${ic('plus')} নতুন পরীক্ষা</button><a class="btn ghost" href="${app('#/admission')}" target="_blank">${ic('eye')} লাইভে দেখো</a>
        <input class="input" id="aQ" placeholder="খুঁজুন" value="${esc(q)}" style="max-width:220px"></div>
      <p class="small muted">মোট ${toBn(exams.length)}টি · সামনে ${toBn(exams.filter((e) => e.date >= today).length)}টি</p></div>
      <div class="card">${list.map((e) => `<div class="row-between" style="padding:8px 0;border-top:1px solid var(--line)">
        <span><b>${esc(e.name)}</b><br><span class="small muted">${esc(e.date)} · ${esc(e.time || '')} · ${(e.types || []).map((t) => ADM_TYPES[t] ? ADM_TYPES[t].name : t).join(', ')}${e.date < today ? ' · <b>শেষ</b>' : ''}${(e.links || []).length || e.circular ? '' : ' · <b style="color:#dc2626">লিংক নেই</b>'}</span></span>
        <span class="row"><a class="btn small ghost" href="${app(`#/admission/e/${esc(e.id)}`)}" target="_blank">${ic('eye')}</a><button class="btn small ghost" data-ed="${esc(e.id)}">${ic('edit')}</button><button class="btn small ghost" data-del="${esc(e.id)}">${ic('trash')}</button></span></div>`).join('') || '<p class="muted">কোনো পরীক্ষা নেই</p>'}</div>`;
    $('#aQ', v).oninput = (ev) => { q = ev.target.value.toLowerCase(); draw(); $('#aQ', v).focus(); };
    $('#aNew', v).onclick = () => edit(null);
    $$('[data-ed]', v).forEach((b) => b.onclick = () => edit(exams.find((x) => x.id === b.dataset.ed)));
    $$('[data-del]', v).forEach((b) => b.onclick = async () => {
      const e = exams.find((x) => x.id === b.dataset.del);
      if (!(await confirmBox(`"${e.name}" মুছে ফেলবেন?`))) return;
      exams = exams.filter((x) => x !== e); await save();
    });
  };
  const edit = (e) => {
    const d = e || { types: [], links: [] };
    const link = (re) => ((d.links || []).find((l) => re.test(l.t)) || {}).u || '';
    const inp = (id, label, val, extra = '') => `<label class="field"><span>${label}</span><input id="${id}" class="input" value="${esc(bn(val))}" ${extra}></label>`;
    const area = (id, label, val, rows = 3, ph = '') => `<label class="field"><span>${label}</span><textarea id="${id}" class="input" rows="${rows}" placeholder="${esc(ph)}">${esc(bn(val))}</textarea></label>`;
    const m = modal(`<h2>${e ? 'পরীক্ষা এডিট' : 'নতুন পরীক্ষা'}</h2>
      ${inp('fN', 'নাম * (যেমন: জবি(A)- বিজ্ঞান (JnU-A))', d.name)}${inp('fF', 'অনুষদ / বিশ্ববিদ্যালয় (ঐচ্ছিক)', d.faculty)}
      <div class="form-row">${inp('fD', 'পরীক্ষার তারিখ *', d.date, 'type="date"')}${inp('fT', 'পরীক্ষার সময়', d.time, 'placeholder="সকাল ১০টা"')}</div>
      <div class="row">${Object.entries(ADM_TYPES).map(([k, t]) => `<label class="check"><input type="checkbox" data-ty="${k}" ${(d.types || []).includes(k) ? 'checked' : ''}> ${t.name}</label>`).join('')}</div>
      ${inp('fC', 'পরীক্ষাকেন্দ্র', d.centres, 'placeholder="ঢাকা, রাজশাহী, খুলনা"')}
      <div class="form-row">${inp('fS', 'আসন', d.seats)}${inp('fFee', 'আবেদন ফি', d.fee)}</div>
      <div class="form-row">${inp('fA1', 'আবেদন শুরু', dtv(d.appStart), 'type="datetime-local"')}${inp('fA2', 'আবেদনের শেষ সময়', dtv(d.appEnd), 'type="datetime-local"')}</div>
      ${inp('fCirc', 'অফিসিয়াল সার্কুলার লিংক (PDF বা পাতা)', d.circular, 'placeholder="https://..."')}
      <div class="form-row">${inp('fApply', 'আবেদনের লিংক', link(/আবেদন/), 'placeholder="https://..."')}${inp('fAdmit', 'প্রবেশপত্রের লিংক', link(/প্রবেশপত্র/), 'placeholder="https://..."')}</div>
      <div class="form-row3">${inp('f2', 'সেকেন্ড টাইম', d.second, 'placeholder="হ্যাঁ / না"')}${inp('fNeg', 'নেগেটিভ মার্ক', d.neg, 'placeholder="০.২৫"')}${inp('fCalc', 'ক্যালকুলেটর', d.calc, 'placeholder="হ্যাঁ / না"')}</div>
      <div class="form-row">${inp('fMe', 'SSC ও HSC প্রতিটিতে ন্যূনতম GPA', d.minEach || '', 'type="number" step="0.01"')}${inp('fMt', 'দুটো মিলিয়ে ন্যূনতম GPA', d.minTotal || '', 'type="number" step="0.01"')}</div>
      <div class="row"><span class="small">যে বিভাগ আবেদন করতে পারে:</span>${[['science', 'বিজ্ঞান'], ['humanities', 'মানবিক'], ['business', 'ব্যবসায় শিক্ষা']].map(([k, n]) => `<label class="check"><input type="checkbox" data-gr="${k}" ${(d.groups || []).includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      ${inp('fYr', 'যে সালের HSC আবেদন করতে পারে (কমা দিয়ে, যেমন 2025, 2026)', (d.hscYears || []).join(', '))}
      ${area('fTb', 'মানবণ্টন ও মেধাতালিকা — প্রতি টেবিল আলাদা ফাঁকা লাইন দিয়ে; প্রথম লাইনে "## শিরোনাম" (ঐচ্ছিক); প্রতি সারি: ঘর | ঘর | ঘর', tablesToText(d.tables), 7, 'বিষয় | নম্বর\nপদার্থবিজ্ঞান | ২৪\nমোট | ৭২\n\n## মেধাতালিকা\nঅংশ | নম্বর\nMCQ | ৭২')}
      ${area('fNo', 'মানবণ্টনের নোট — প্রতি লাইনে একটা', (d.notes || []).join('\n'), 3)}
      ${area('fEl', 'যোগ্যতা — প্রতি লাইনে একটা', (d.elig || []).join('\n'), 5)}
      <h3>প্রস্তুতি প্যাকেজ (খালি = লক্ষ্য মিলিয়ে সব ভর্তি কোর্স)</h3>
      <div>${courses.map((c) => `<label class="check"><input type="checkbox" data-pc="${esc(c.id)}" ${(d.prep || []).includes(c.id) ? 'checked' : ''}> ${esc(c.title)}</label>`).join('') || '<p class="small muted">এখনো "ভর্তি প্রস্তুতি" শ্রেণির কোনো কোর্স নেই — কোর্স মেনু থেকে বানান।</p>'}</div>
      <div class="row-end sticky-save"><button class="btn" id="fGo">${ic('check')} সেভ</button></div>`, { wide: true });
    const val = (s) => $(s, m.el).value.trim();
    $('#fGo', m.el).onclick = async () => {
      const name = val('#fN'); const date = val('#fD');
      if (!name || !date) return toast('নাম আর তারিখ দিন', 'err');
      const links = [['আবেদন করো', val('#fApply')], ['প্রবেশপত্র লিংক', val('#fAdmit')]].filter(([, u]) => /^https?:\/\//.test(u)).map(([t, u]) => ({ t, u }));
      const circ = val('#fCirc');
      const x = {
        ...d, id: d.id || newId(), name, date, time: val('#fT'), faculty: val('#fF'), centres: val('#fC'), seats: val('#fS'), fee: val('#fFee'),
        types: $$('[data-ty]', m.el).filter((c) => c.checked).map((c) => c.dataset.ty),
        appStart: val('#fA1'), appEnd: val('#fA2'), circular: /^https?:\/\//.test(circ) ? circ : '', links,
        second: val('#f2'), neg: val('#fNeg'), calc: val('#fCalc'), minEach: Number(val('#fMe')) || 0, minTotal: Number(val('#fMt')) || 0,
        tables: textToTables($('#fTb', m.el).value), notes: lines($('#fNo', m.el).value), elig: lines($('#fEl', m.el).value),
        groups: $$('[data-gr]', m.el).filter((c) => c.checked).map((c) => c.dataset.gr),
        hscYears: (val('#fYr').match(/20\d\d/g) || []).map(Number),
        prep: $$('[data-pc]', m.el).filter((c) => c.checked).map((c) => c.dataset.pc),
      };
      delete x.appStartText; delete x.appEndText; // typed dates replace the circular's wording
      exams = e ? exams.map((y) => (y === e ? x : y)) : [...exams, x];
      m.close(); await save();
    };
  };
  draw();
}
