// Admin > ভর্তি ক্যালেন্ডার: the admission exams students see under "ভর্তি প্রস্তুতি" (config/admission).
// Each exam: date, time, centres, seats, fee, application window, marks tables, eligibility, links,
// and which preparation packages (courses of level "admission") to show on its page.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic } from './ui.js';
import { ADM_TYPES, dropAdmissionCache } from './admission.js';
import { publicOutline } from './course-data.js';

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
// the subjects a unit is examined in, read from its marks table (for the package's description)
const unitSubjectsText = (e) => {
  const text = (e.tables || []).flatMap((t) => (t.rows || []).map((r) => (r.c || r).join(' '))).join(' ');
  const w = [['পদার্থবিজ্ঞান', /পদার্থ|physics/i], ['রসায়ন', /রসায়ন|chemistry/i], ['গণিত', /গণিত|math/i], ['জীববিজ্ঞান', /জীব|biology/i], ['ইংরেজি', /ইংরেজি|english/i], ['বাংলা', /বাংলা|bangla/i], ['সাধারণ জ্ঞান', /সাধারণ জ্ঞান|general knowledge|gk/i], ['আইসিটি', /আইসিটি|ict/i]];
  const t = text.normalize('NFD'); // য় is written two ways
  return w.filter(([, re]) => new RegExp(re.source.normalize('NFD'), 'i').test(t)).map(([n]) => n);
};
// a course for one unit (made only for the units the team launches): bought from the wallet like any
// course; the team adds the unit's model tests and lessons, then publishes it
function unitCourse(e, price) {
  const subs = unitSubjectsText(e);
  return {
    title: `${e.name} — ভর্তি প্রস্তুতি`, subject: subs.join(', ') || 'ভর্তি প্রস্তুতি', level: 'admission', group: (e.groups || []).length === 1 ? e.groups[0] : '',
    adm: [...new Set((e.types || []).map((t) => (t === 'gst' ? 'varsity' : t)))], type: 'recorded', badge: 'ইউনিট প্রস্তুতি',
    desc: `${e.name} ভর্তি পরীক্ষার জন্য প্রস্তুতি প্যাকেজ।${subs.length ? ` পরীক্ষার বিষয়: ${subs.join(', ')}।` : ''} ভেতরে এই ইউনিটের মানবণ্টন অনুযায়ী মডেল টেস্ট ও প্র্যাকটিস।`,
    highlights: [...subs.map((x) => `${x}: অধ্যায়ভিত্তিক প্র্যাকটিস ও মডেল টেস্ট`), 'ইউনিটের মানবণ্টন অনুযায়ী পূর্ণাঙ্গ মডেল টেস্ট', 'ভুল প্রশ্নের রিভিশন ও ব্যাখ্যা'],
    forWhom: [`${e.name}-এ আবেদন করা শিক্ষার্থী`], price, mrp: 0, salePrice: 0, saleUntil: 0, includes: [], inBundles: [],
    subDays: 0, outline: [], lessonsCount: 0, hours: 0, certificate: false, published: false, admExam: e.id, createdAt: Date.now(),
  };
}
// a unit's exam rules, read from its circular data: cut per wrong answer, marks per question, time
const BNUM = (x) => Number(String(x || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[^\d.]/g, '')) || 0;
export function unitRules(e) {
  const text = [...(e.notes || []), ...(e.tables || []).flatMap((t) => (t.rows || []).map((r) => (r.c || r).join(' ')))].join(' \n ');
  const neg = BNUM(e.neg);
  const markM = text.match(/মান\s*([০-৯\d.]+)/) || text.match(/([০-৯\d.]+)\s*নম্বর\s*করে/);
  let mark = markM ? BNUM(markM[1]) : 0;
  // marks and questions in the "মোট" row (e.g. 100 questions, 500 marks -> 5 each)
  // only when the table says which column is the number of questions and which the marks
  const rows0 = ((e.tables || [])[0] || {}).rows || [];
  const head = (rows0[0] && (rows0[0].c || rows0[0])) || [];
  const qi = head.findIndex((h) => /প্রশ্ন/.test(h)); const mi = head.findIndex((h) => /নম্বর|মান/.test(h));
  const tot = rows0.map((r) => r.c || r).find((r) => /^মোট/.test(r[0] || ''));
  if (!mark && tot && qi > 0 && mi > 0) { const qn = BNUM(tot[qi]); const mk = BNUM(tot[mi]); if (qn && mk && mk !== qn) mark = +(mk / qn).toFixed(2); }
  const minM = text.match(/মোট[^\n]*?([০-৯\d]+)\s*মিনিট/) || text.match(/([০-৯\d]+)\s*মিনিট/);
  const hrM = text.match(/([০-৯\d.]+)\s*ঘণ্টা/);
  const qtime = minM ? BNUM(minM[1]) : hrM ? Math.round(BNUM(hrM[1]) * 60) : 0;
  return { neg, mark: mark || 1, qtime };
}
// ---------- a unit course, step by step ----------
// ধাপ ১ পরামর্শ → ধাপ ২ প্রতিটা বিষয় অধ্যায় ধরে (নোট + প্র্যাকটিস) → ধাপ ৩ প্রশ্ন ব্যাংক → ধাপ ৪ স্পেশাল মডেল টেস্ট.
// Every lesson starts empty: the team adds the advice video/text, a chapter's note or PDF and its MCQ
// (Word file), each year's questions, and the model tests' questions; empty lessons stay hidden from students
// until the course is published.
// a subject in the unit's marks table -> HSC book subjects (chapters come from the curriculum), or topics
const SUBJECT_MAP = [
  [/উদ্ভিদ/, ['biology1']], [/প্রাণী/, ['biology2']], [/জীব/, ['biology1', 'biology2']],
  [/পদার্থ/, ['physics1', 'physics2']], [/রসায়ন/, ['chemistry1', 'chemistry2']],
  [/^(উচ্চতর )?গণিত$/, ['hmath1', 'hmath2']], [/আইসিটি|তথ্য ও যোগাযোগ/i, ['ict']],
  [/হিসাববিজ্ঞান/, ['accounting1', 'accounting2']], [/ব্যবস্থাপনা|ব্যবসায় সংগঠন/, ['management1', 'management2']],
  [/ফিন্যান্স/, ['finance1', 'finance2']], [/মার্কেটিং|বিপণন/, ['marketing1', 'marketing2']],
  [/অর্থনীতি/, ['economics1', 'economics2']], [/^বাংলা$/, ['bangla1', 'bangla2']],
];
const TOPICS = [
  [/ইংরেজি|english/i, ['Grammar — Parts of Speech, Tense', 'Grammar — Voice, Narration, Sentence Correction', 'Vocabulary — Synonym, Antonym, Idioms', 'Reading Comprehension']],
  [/সাধারণ জ্ঞান|সাম্প্রতিক|general knowledge/i, ['বাংলাদেশ বিষয়াবলি', 'আন্তর্জাতিক বিষয়াবলি', 'সাম্প্রতিক ঘটনা']],
  [/সাধারণ গণিত|mathematical|aptitude/i, ['পাটিগণিত', 'বীজগণিত', 'জ্যামিতি ও পরিমিতি']],
  [/যৌক্তিক|বুদ্ধিমত্তা|IQ|মানসিক দক্ষতা|বিশ্লেষণ/i, ['সংখ্যা ও অক্ষরের ধারা', 'যুক্তি ও সিদ্ধান্ত', 'বিন্যাস, সম্পর্ক ও দিক']],
];
const lid = () => 'l' + Math.random().toString(36).slice(2, 8);
const unitSubjectNames = (e) => {
  const rows = ((e.tables || [])[0] || {}).rows || [];
  return [...new Set(rows.map((r) => String((r.c || r)[0] || '').trim()).filter((s) => s && !/^(MCQ )?মোট|শাখা$|^লিখিত|^MCQ$|^বিষয়|^Subject$/i.test(s)))];
};
export function unitSteps(e, cur) {
  const subs = (((cur && cur.levels && cur.levels.hsc) || {}).subjects) || [];
  const r = unitRules(e);
  const rule = `প্রতি প্রশ্নে ${toBn(r.mark)} নম্বর${r.neg ? `, প্রতি ভুলে ${toBn(r.neg)} কাটা` : ', ভুলে নম্বর কাটা নেই'}${r.qtime ? `, সময় ${toBn(r.qtime)} মিনিট` : ''}`;
  const sections = [{ t: 'ধাপ ১ — চান্সপ্রাপ্তদের পরামর্শ', lessons: [
    { id: lid(), title: 'কীভাবে প্রস্তুতি নেবে — চান্সপ্রাপ্তদের অভিজ্ঞতা', free: true, quiz: [], note: `${e.name}-এ চান্স পাওয়া শিক্ষার্থীদের পরামর্শ: কীভাবে পড়েছে, পরীক্ষার হলে কী করেছে, কী ভুল এড়াতে হবে।` },
    { id: lid(), title: 'পরীক্ষার কৌশল ও সময় ভাগ', free: true, quiz: [], note: `এই ইউনিটের নিয়ম: ${rule}। কোন অংশে কত সময় দেবে আর কখন অনুমানে দাগানো ঠিক নয়।` },
  ] }];
  for (const name of unitSubjectNames(e)) {
    const map = SUBJECT_MAP.find(([re]) => re.test(name));
    const books = map ? map[1].map((id) => subs.find((s) => s.id === id)).filter(Boolean) : [];
    if (books.length) {
      for (const b of books) sections.push({ t: `ধাপ ২ — ${b.name}`, lessons: b.chapters.map((c, i) => ({ id: lid(), title: `অধ্যায় ${toBn(i + 1)}: ${c.name}`, quiz: [], note: '' })) });
    } else {
      const tp = TOPICS.find(([re]) => re.test(name));
      sections.push({ t: `ধাপ ২ — ${name}`, lessons: (tp ? tp[1] : [name]).map((t) => ({ id: lid(), title: t, quiz: [], note: '' })) });
    }
  }
  const y = new Date().getFullYear();
  sections.push({ t: 'ধাপ ৩ — প্রশ্ন ব্যাংক', lessons: [1, 2, 3, 4, 5].map((k) => ({ id: lid(), title: `${e.name} ${toBn(y - k)}-${toBn(String(y - k + 1).slice(2))} এর প্রশ্ন ও সমাধান`, quiz: [], note: 'আসল ভর্তি পরীক্ষার প্রশ্ন — প্র্যাকটিস মোডে দিলে প্রতিটার উত্তর ও ব্যাখ্যা সাথে সাথে দেখবে।', mark: r.mark, neg: r.neg })) });
  sections.push({ t: 'ধাপ ৪ — স্পেশাল মডেল টেস্ট', lessons: [1, 2, 3, 4, 5].map((k) => ({ id: lid(), title: `স্পেশাল মডেল টেস্ট ${toBn(k)}`, quiz: [], note: `পূর্ণাঙ্গ পরীক্ষা, ${e.name}-এর নিয়মে: ${rule}। শেষে মেরিট লিস্ট।`, mark: r.mark, neg: r.neg, ...(r.qtime ? { qtime: r.qtime } : {}) })) });
  return sections;
}
const newId = () => `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export async function renderAdmissionAdmin(v, { S }) {
  v.innerHTML = '<div class="card skel" style="height:200px"></div>';
  let doc = (await S.getOne('config', 'admission').catch(() => null)) || {};
  let exams = Array.isArray(doc.exams) ? doc.exams : [];
  let courses = [];
  try { courses = (await S.list('courses')).filter((c) => c.level === 'admission'); } catch { /* none */ }
  let q = '';
  const save = async () => { await S.setOne('config', 'admission', { exams }, false); dropAdmissionCache(); toast('সেভ হয়েছে ✅', 'ok'); draw(); };
  // one unit's step-by-step course: a draft at 199, linked to the exam
  const makeUnitCourse = async (d, cur) => {
    const id = S.newId('courses'); const c = unitCourse(d, 199);
    const sections = unitSteps(d, cur);
    c.outline = publicOutline(sections); c.lessonsCount = sections.reduce((a, x) => a + x.lessons.length, 0);
    await S.setOne('courseContent', id, { sections, formula: '', live: [], keys: [`course_${id}`] }, false);
    await S.setOne('courses', id, c, false);
    courses.push({ id, ...c });
    return id;
  };
  // every unit of one university at once (e.g. জাবি): only units that have no course yet
  const uniOf = (e) => String(e.name || '').split(/[\s(]/)[0];
  const unis = [...new Set(exams.filter((e) => (e.types || []).some((t) => t === 'varsity' || t === 'gst')).map(uniOf))].filter(Boolean);
  const makeAll = async (uni, btn) => {
    const todo = exams.filter((e) => uniOf(e) === uni && !e.prepCourse && (e.types || []).some((t) => t === 'varsity' || t === 'gst'));
    if (!todo.length) return toast(`${uni}-এর সব ইউনিটে কোর্স আগে থেকেই আছে`, 'ok');
    if (!(await confirmBox(`${esc(uni)}-এর ${toBn(todo.length)}টি ইউনিটের কোর্স খসড়া বানাবো (প্রতিটা ৳১৯৯, ধাপ ১-৪ সহ)?<br><span class="small muted">${todo.map((e) => esc(e.name)).join(' · ')}</span>`, 'বানাও'))) return;
    btn.disabled = true;
    const cur = await S.getCurriculum().catch(() => null);
    for (const e of todo) {
      btn.textContent = `${toBn(todo.indexOf(e) + 1)}/${toBn(todo.length)} বানানো হচ্ছে…`;
      const id = await makeUnitCourse(e, cur);
      exams = exams.map((y) => (y.id === e.id ? { ...y, prepCourse: id, prep: [id] } : y));
    }
    await save();
    toast(`${toBn(todo.length)}টি কোর্স খসড়া বানানো হয়েছে — কোর্স মেনুতে দেখুন`, 'ok');
  };
  const draw = () => {
    const list = exams.filter((e) => !q || `${e.name} ${e.centres}`.toLowerCase().includes(q)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const today = new Date(Date.now() + 216e5).toISOString().slice(0, 10);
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
      ${(() => { const soon = new Date(Date.now() + 30 * 86400000 + 216e5).toISOString().slice(0, 10);
        const noRes = exams.filter((e) => e.date < today && !e.resultLink);
        const noInfo = exams.filter((e) => e.date >= today && e.date <= soon && (!(e.links || []).length || !e.appEnd));
        return noRes.length || noInfo.length ? `<div class="card" style="border:1.5px solid #f59e0b"><h3>${ic('alert')} যা দেখা দরকার</h3>
          ${noRes.length ? `<p class="small"><b>পরীক্ষা হয়ে গেছে, ফলের লিংক নেই (${toBn(noRes.length)}টি):</b> ${noRes.map((e) => `<button class="linkbtn" data-ed="${esc(e.id)}">${esc(e.name)}</button>`).join(' · ')}</p>` : ''}
          ${noInfo.length ? `<p class="small"><b>৩০ দিনের মধ্যে পরীক্ষা, আবেদনের লিংক বা শেষ তারিখ নেই (${toBn(noInfo.length)}টি):</b> ${noInfo.map((e) => `<button class="linkbtn" data-ed="${esc(e.id)}">${esc(e.name)}</button>`).join(' · ')}</p>` : ''}
          <p class="small muted">নতুন সার্কুলার এলে "নতুন পরীক্ষা" দিয়ে যোগ করুন; তারিখ পেরোলে অ্যাপ নিজেই পরীক্ষাকে "শেষ" দেখায়।</p></div>` : ''; })()}
      <div class="card"><h3>${ic('target')} ইউনিটের কোর্স</h3>
        <p class="small">যে ইউনিটের কোর্স চালু করবেন (যেমন জাবি ক), সেই পরীক্ষার ✏️ চেপে নিচে "এই ইউনিটের কোর্স বানাও" — দাম আগে থেকে ৳১৯৯, কোর্স মেনুতে বদলানো যায়।
          কোর্সে মডেল টেস্ট/লেসন যোগ করে "পাবলিশ" দিলে ছাত্র সেই ইউনিটে (হোমে, ক্যালেন্ডারে, পরীক্ষার পাতায়) দাম দেখে কিনতে পারে। যে ইউনিটের কোর্স নেই, সেখানে শুধু পরীক্ষার তথ্য দেখায়।</p>
        <p class="small muted">কোর্স আছে ${toBn(exams.filter((e) => e.prepCourse).length)}টি ইউনিটে · চালু ${toBn(exams.filter((e) => (courses.find((c) => c.id === e.prepCourse) || {}).published).length)}টি</p>
        <div class="row" style="margin-top:8px"><select class="input" id="uniSel" style="max-width:180px">${unis.map((u) => `<option>${esc(u)}</option>`).join('')}</select><button class="btn" id="uniAll">${ic('plus')} এই বিশ্ববিদ্যালয়ের সব ইউনিটের কোর্স বানাও</button></div>
        <p class="small muted">প্রতিটা কোর্সে ধাপে ধাপে: ১. চান্সপ্রাপ্তদের পরামর্শ (ফ্রি প্রিভিউ) → ২. পরীক্ষার প্রতিটা বিষয় অধ্যায় ধরে (প্রতি লেসনে নোট/PDF + MCQ প্র্যাকটিস) → ৩. প্রশ্ন ব্যাংক (আগের ৫ বছর) → ৪. স্পেশাল মডেল টেস্ট (ইউনিটের নিয়মে)। সব খসড়া থাকে; কন্টেন্ট দিয়ে পাবলিশ করলে ছাত্ররা দেখে।</p></div>
      <div class="card">${list.map((e) => `<div class="row-between" style="padding:8px 0;border-top:1px solid var(--line)">
        <span><b>${esc(e.name)}</b><br><span class="small muted">${esc(e.date)} · ${esc(e.time || '')} · ${(e.types || []).map((t) => ADM_TYPES[t] ? ADM_TYPES[t].name : t).join(', ')}${e.date < today ? ' · <b>শেষ</b>' : ''}${(e.links || []).length || e.circular ? '' : ' · <b style="color:#dc2626">লিংক নেই</b>'}${e.prepCourse ? ` · <b>${(courses.find((c) => c.id === e.prepCourse) || {}).published ? 'কোর্স চালু' : 'কোর্স খসড়া'}</b>` : ''}</span></span>
        <span class="row"><a class="btn small ghost" href="${app(`#/admission/e/${esc(e.id)}`)}" target="_blank">${ic('eye')}</a><button class="btn small ghost" data-ed="${esc(e.id)}">${ic('edit')}</button><button class="btn small ghost" data-del="${esc(e.id)}">${ic('trash')}</button></span></div>`).join('') || '<p class="muted">কোনো পরীক্ষা নেই</p>'}</div>`;
    $('#aQ', v).oninput = (ev) => { q = ev.target.value.toLowerCase(); draw(); $('#aQ', v).focus(); };
    $('#aNew', v).onclick = () => edit(null);
    if ($('#uniAll', v)) $('#uniAll', v).onclick = (ev) => makeAll($('#uniSel', v).value, ev.currentTarget);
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
      <div class="form-row">${inp('fRes', 'ফলের লিংক (প্রকাশ হলে)', d.resultLink, 'placeholder="https://..."')}${inp('fResD', 'ফল প্রকাশের তারিখ', d.resultDate, 'type="date"')}</div>
      ${area('fCut', 'আগের বছরের কাটমার্ক / সর্বনিম্ন নম্বর — প্রতি লাইনে একটা (যেমন: ২০২৫ — সর্বনিম্ন ৫৮.৫, শেষ মেধাক্রম ২১০০)', (d.cutoff || []).join('\n'), 3)}
      <div class="form-row">${inp('fApply', 'আবেদনের লিংক', link(/আবেদন/), 'placeholder="https://..."')}${inp('fAdmit', 'প্রবেশপত্রের লিংক', link(/প্রবেশপত্র/), 'placeholder="https://..."')}</div>
      <div class="form-row3">${inp('f2', 'সেকেন্ড টাইম', d.second, 'placeholder="হ্যাঁ / না"')}${inp('fNeg', 'নেগেটিভ মার্ক', d.neg, 'placeholder="০.২৫"')}${inp('fCalc', 'ক্যালকুলেটর', d.calc, 'placeholder="হ্যাঁ / না"')}</div>
      <div class="form-row">${inp('fMe', 'SSC ও HSC প্রতিটিতে ন্যূনতম GPA', d.minEach || '', 'type="number" step="0.01"')}${inp('fMt', 'দুটো মিলিয়ে ন্যূনতম GPA', d.minTotal || '', 'type="number" step="0.01"')}</div>
      <div class="row"><span class="small">যে বিভাগ আবেদন করতে পারে:</span>${[['science', 'বিজ্ঞান'], ['humanities', 'মানবিক'], ['business', 'ব্যবসায় শিক্ষা']].map(([k, n]) => `<label class="check"><input type="checkbox" data-gr="${k}" ${(d.groups || []).includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      ${inp('fYr', 'যে সালের HSC আবেদন করতে পারে (কমা দিয়ে, যেমন 2025, 2026)', (d.hscYears || []).join(', '))}
      ${area('fTb', 'মানবণ্টন ও মেধাতালিকা — প্রতি টেবিল আলাদা ফাঁকা লাইন দিয়ে; প্রথম লাইনে "## শিরোনাম" (ঐচ্ছিক); প্রতি সারি: ঘর | ঘর | ঘর', tablesToText(d.tables), 7, 'বিষয় | নম্বর\nপদার্থবিজ্ঞান | ২৪\nমোট | ৭২\n\n## মেধাতালিকা\nঅংশ | নম্বর\nMCQ | ৭২')}
      ${area('fNo', 'মানবণ্টনের নোট — প্রতি লাইনে একটা', (d.notes || []).join('\n'), 3)}
      ${area('fEl', 'যোগ্যতা — প্রতি লাইনে একটা', (d.elig || []).join('\n'), 5)}
      <h3>এই ইউনিটের কোর্স</h3>
      <div id="fCourse">${d.prepCourse ? `<p class="small">${esc((courses.find((c) => c.id === d.prepCourse) || {}).title || 'কোর্স')} — ${(courses.find((c) => c.id === d.prepCourse) || {}).published ? '<b>চালু</b>' : '<b>খসড়া</b> (কোর্স মেনু থেকে মডেল টেস্ট যোগ করে পাবলিশ করুন)'} · দাম ৳${toBn((courses.find((c) => c.id === d.prepCourse) || {}).price || 0)}</p>
        <label class="check"><input type="checkbox" id="fUnlink"> কোর্সটা এই ইউনিট থেকে সরাও (কোর্স মুছবে না)</label>`
        : d.id && !(d.types || []).some((t) => t === 'varsity' || t === 'gst') ? '<p class="small muted">কোর্স শুধু বিশ্ববিদ্যালয়ের (ভার্সিটি/গুচ্ছ) ইউনিটে।</p>'
        : d.id ? `<p class="small muted">এই ইউনিটের এখনো কোর্স নেই — ছাত্ররা শুধু পরীক্ষার তথ্য দেখে।</p><button type="button" class="btn ghost" id="fMakeC">${ic('plus')} এই ইউনিটের কোর্স বানাও (৳১৯৯, খসড়া)</button>`
        : '<p class="small muted">আগে পরীক্ষাটা সেভ করুন, তারপর কোর্স বানানো যাবে।</p>'}</div>
      <div class="row-end sticky-save"><button class="btn" id="fGo">${ic('check')} সেভ</button></div>`, { wide: true });
    const val = (s) => $(s, m.el).value.trim();
    // a course for this unit only: a draft at 199, linked to the exam; the team fills it and publishes
    if ($('#fMakeC', m.el)) $('#fMakeC', m.el).onclick = async (ev) => {
      ev.target.disabled = true;
      const cur = await S.getCurriculum().catch(() => null);
      const id = await makeUnitCourse(d, cur);
      exams = exams.map((y) => (y === d ? { ...y, prepCourse: id, prep: [id] } : y));
      m.close(); await save();
      toast('কোর্স খসড়া বানানো হয়েছে — ধাপ ১-৪ এর লেসনে কন্টেন্ট দিয়ে পাবলিশ করুন', 'ok');
    };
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
        resultLink: /^https?:\/\//.test(val('#fRes')) ? val('#fRes') : '', resultDate: val('#fResD'), cutoff: lines($('#fCut', m.el).value),
        groups: $$('[data-gr]', m.el).filter((c) => c.checked).map((c) => c.dataset.gr),
        hscYears: (val('#fYr').match(/20\d\d/g) || []).map(Number),
      };
      if ($('#fUnlink', m.el) && $('#fUnlink', m.el).checked) { delete x.prepCourse; x.prep = []; }
      delete x.appStartText; delete x.appEndText; // typed dates replace the circular's wording
      exams = e ? exams.map((y) => (y === e ? x : y)) : [...exams, x];
      m.close(); await save();
    };
  };
  draw();
}
