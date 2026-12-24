// Admin > ভর্তি ক্যালেন্ডার > a unit's "কোর্স সাজাও": fills the four steps of its admission course
// (courseContent/{id}.adm, shown by js/adm-course.js):
//   ধাপ ১ advice videos (YouTube) and a review of each subject
//   ধাপ ২ each chapter's note (a Drive PDF link); the chapter's questions are its "বিশ্ববিদ্যালয় ভর্তি
//         স্ট্যান্ডার্ড" bank (uploaded in "অধ্যায় ও আপলোড"); English/GK/IQ topics get a Word file here
//   ধাপ ৩ past years (one Word file a year) and ধাপ ৪ our model tests (one Word file each)
// A Word file here becomes chapters/adm-<courseId>-<kind>-<id> (published), read only by the course's buyers.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic } from './ui.js';
import { admSubjects, unitSubjectNames } from './adm-plan.js';
import { publicOutline } from './course-data.js';
import { examTime } from './admission.js';
import { freeKeysOf, FREE, TEST_GROUPS } from './adm-course.js';

const rid = () => Math.random().toString(36).slice(2, 8);
const DAY = 86400000;
// a unit course stays open until 7 days after its exam; one made after its exam is for the next one, so it stays
// open until that exam's new date is set
export const accessEnd = (exam, course) => {
  if (!exam || !exam.date) return 0;
  const t = examTime(exam);
  if (course && course.createdAt && course.createdAt > t) return 0;
  return t + 8 * DAY - 1;
};

// what a student who has not bought the course may see (on the public course doc) and open (config/admFree)
export function publicPart(adm) {
  return {
    advice: (adm.advice || []).map((a, i) => ({ title: a.title || '', by: a.by || '', video: i < FREE.advice ? a.video || '' : '' })),
    review: (adm.review || []).filter((r) => r.text).map((r) => ({ subject: r.subject, text: '' })),
    bank: (adm.bank || []).map((t) => ({ key: t.key, title: t.title, minutes: t.minutes || 0, count: t.count || 0 })),
    tests: (adm.tests || []).map((t) => ({ key: t.key, title: t.title, minutes: t.minutes || 0, count: t.count || 0, ...(t.group ? { group: t.group } : {}) })),
    notes: {},
  };
}
export async function syncFree(S, cid, exam, cur, adm) {
  const { admSubjects: subsOf } = await import('./adm-plan.js');
  const subjects = subsOf(exam, cur, cid);
  const keys = freeKeysOf(subjects, adm || {});
  // the free chapters' notes are free too
  const freeCh = new Set(subjects.flatMap((x) => x.books.flatMap((b) => b.chapters).slice(0, FREE.chapters).map((ch) => ch.key)));
  const pub = publicPart(adm || {});
  for (const [k, v] of Object.entries((adm && adm.notes) || {})) if (freeCh.has(k)) pub.notes[k] = v;
  if (keys.length) await S.setOne('config', 'admFree', { keys: Object.fromEntries(keys.map((k) => [k, true])) }, true);
  return pub;
}
const PART = 600000; // characters of JSON per part document (well under Firestore's 1 MB)

// questions of one Word file -> a bank of the course's own
export async function saveBank(S, key, title, questions) {
  const info = { published: true, title, subject: 'ভর্তি প্রস্তুতি', level: 'admission', track: 'varsity', ver: 'bn' };
  // the demo keeps questions its own way; the real database: parts by hand, kept out of the public chapter index
  if (S.mode === 'local') { await S.saveChapter(key, info, questions); return questions.length; }
  const parts = [];
  let cur = [];
  let size = 0;
  for (const q of questions) {
    const n = JSON.stringify(q).length;
    if (cur.length && size + n > PART) { parts.push(cur); cur = []; size = 0; }
    cur.push(q); size += n;
  }
  if (cur.length) parts.push(cur);
  const old = await S.getOne('chapters', key).catch(() => null);
  for (let i = 0; i < parts.length; i++) await S.setOne(`chapters/${key}/parts`, String(i), { json: JSON.stringify(parts[i]) }, false);
  for (let i = parts.length; i < ((old && old.parts) || 0); i++) await S.delOne(`chapters/${key}/parts`, String(i)).catch(() => {});
  await S.setOne('chapters', key, { ...info, count: questions.length, parts: parts.length }, false);
  return questions.length;
}

// a Word file picked by the admin -> the MCQs that have four options and an answer
function pickWord() {
  return new Promise((resolve) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.docx';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return resolve(null);
      try {
        const { parseDocx } = await import('./docx-parser.js');
        const res = await parseDocx(await f.arrayBuffer());
        const ok = res.questions.filter((q) => q.opts && q.opts.length >= 2 && q.ans >= 0).map((q) => { const x = { ...q }; delete x.warn; delete x.src; return x; });
        resolve({ qs: ok, skipped: res.questions.length - ok.length, name: f.name });
      } catch (e) { toast(`ফাইল পড়া যায়নি: ${e.message}`, 'bad'); resolve(null); }
    };
    inp.click();
  });
}

export async function openAdmEditor(S, cid, exam) {
  const [content, course, cur] = await Promise.all([S.getOne('courseContent', cid).catch(() => null), S.getOne('courses', cid).catch(() => null), S.getCurriculum().catch(() => null)]);
  if (!content || !course) return toast('কোর্সটা পাওয়া যায়নি', 'bad');
  const adm = JSON.parse(JSON.stringify(content.adm || {}));
  adm.advice = adm.advice || []; adm.review = adm.review || []; adm.notes = adm.notes || {}; adm.bank = adm.bank || []; adm.tests = adm.tests || []; adm.topics = adm.topics || {};
  const subjects = admSubjects(exam, cur, cid);
  const names = unitSubjectNames(exam);
  for (const n of names) if (!adm.review.find((r) => r.subject === n)) adm.review.push({ subject: n, text: '' });
  let tab = '1';
  const m = modal(`<h2>${ic('edit')} কোর্স সাজাও — ${esc(exam.name)}</h2>
    <p class="small muted">ছাত্ররা যা দেখবে: ধাপ ১ পরামর্শ ও রিভিউ → ধাপ ২ বিষয় → অধ্যায় (প্র্যাকটিস, মডেল টেস্ট, নোট) → ধাপ ৩ প্রশ্ন ব্যাংক → ধাপ ৪ শিওর চান্স মডেল টেস্ট। খালি অংশে ছাত্র "শিগগিরই আসছে" দেখে।</p>
    <div class="card" style="padding:10px"><div class="row" style="align-items:flex-end;gap:8px">
      <label class="field" style="max-width:120px"><span>কাটা দাম (৳)</span><input class="input" type="number" min="0" id="aeMrp" value="${course.mrp || ''}" placeholder="না দিলে নেই"></label>
      <label class="field" style="max-width:120px"><span>কোর্স ফি (৳)</span><input class="input" type="number" min="0" id="aePrice" value="${course.price ?? 199}"></label>
      <label class="field" style="max-width:130px"><span>ফ্ল্যাশ সেল দাম (৳)</span><input class="input" type="number" min="0" id="aeFlash" value="${course.flashPrice || ''}" placeholder="না দিলে বন্ধ"></label>
      <label class="field" style="max-width:110px"><span>ফ্ল্যাশ কত দিন</span><input class="input" type="number" min="0" step="0.5" id="aeFlashD" value="${course.flashHours ? course.flashHours / 24 : ''}" placeholder="দিন"></label>
      <label class="field" style="max-width:170px"><span>কীভাবে</span><select class="input" id="aeBill"><option value="once"${course.billing !== 'monthly' ? ' selected' : ''}>এককালীন</option><option value="monthly"${course.billing === 'monthly' ? ' selected' : ''}>প্রতি মাসে</option></select></label>
      <span class="small muted grow">কোর্স খোলা থাকবে ${accessEnd(exam, course) ? `<b>পরীক্ষার ৭ দিন পর পর্যন্ত</b> (${esc(new Date(accessEnd(exam, course) + 216e5).toISOString().slice(0, 10))})` : 'পরের পরীক্ষার তারিখ দিলে তার ৭ দিন পর পর্যন্ত'}। ফ্রি: প্রতি বিষয়ের প্রথম ${toBn(FREE.chapters)}টি অধ্যায়, প্রথম ${toBn(FREE.bank)}টি সাল, প্রথম ${toBn(FREE.tests)}টি মডেল টেস্ট, প্রথম ${toBn(FREE.advice)}টি ভিডিও।</span></div></div>
    <div class="seg" id="aeTabs">${[['1', 'ধাপ ১'], ['2', 'ধাপ ২'], ['3', 'ধাপ ৩'], ['4', 'ধাপ ৪']].map(([k, n]) => `<button type="button" data-t="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div id="aeBody" style="margin-top:12px"></div>
    <div class="row" style="margin-top:14px"><button class="btn ok" id="aeSave">${ic('check')} সেভ করো</button><a class="btn ghost" href="index.html${location.search}#/course/${esc(cid)}" target="_blank">${ic('eye')} ছাত্রের চোখে দেখো</a></div>`);
  const body = () => $('#aeBody', m.el);
  const read = () => { // keep what was typed before redrawing
    $$('[data-f]', m.el).forEach((el) => {
      const [list, i, f] = el.dataset.f.split('.');
      if (list === 'notes') adm.notes[i] = el.value.trim();
      else if (adm[list] && adm[list][+i]) adm[list][+i][f] = f === 'minutes' ? Number(el.value) || 0 : el.value;
    });
  };
  const draw = () => {
    if (tab === '1') {
      body().innerHTML = `<h3>চান্সপ্রাপ্তদের ভিডিও</h3>
        ${adm.advice.map((a, i) => `<div class="card" style="padding:10px"><input class="input" data-f="advice.${i}.title" value="${esc(a.title || '')}" placeholder="শিরোনাম, যেমন: জাবি A ইউনিটে চান্স পেলাম যেভাবে">
          <input class="input" data-f="advice.${i}.video" value="${esc(a.video || '')}" placeholder="YouTube লিংক" style="margin-top:6px">
          <div class="row" style="margin-top:6px"><input class="input grow" data-f="advice.${i}.by" value="${esc(a.by || '')}" placeholder="কে বলছেন — নাম · বিভাগ · মেধাক্রম"><button type="button" class="btn small ghost" data-rm="advice.${i}">${ic('trash')}</button></div></div>`).join('') || '<p class="small muted">এখনো কোনো ভিডিও নেই।</p>'}
        <button type="button" class="btn ghost" id="aeAddV">${ic('plus')} ভিডিও যোগ</button>
        <h3 style="margin-top:16px">ইউনিট রিভিউ — প্রতিটা বিষয়</h3><p class="small muted">কোন অধ্যায় থেকে বেশি প্রশ্ন আসে, কেমন প্রশ্ন, কীভাবে পড়বে। খালি রাখলে ছাত্র সেই বিষয়ের রিভিউ দেখবে না।</p>
        ${adm.review.map((r, i) => `<label class="field"><span>${esc(r.subject)}</span><textarea class="input" rows="4" data-f="review.${i}.text">${esc(r.text || '')}</textarea></label>`).join('')}`;
      $('#aeAddV', m.el).onclick = () => { read(); adm.advice.push({ title: '', video: '', by: '' }); draw(); };
    } else if (tab === '2') {
      body().innerHTML = `<p class="small muted">প্রতিটা অধ্যায়ের প্রশ্ন আসে সেই অধ্যায়ের <b>বিশ্ববিদ্যালয় ভর্তি স্ট্যান্ডার্ড</b> ব্যাংক থেকে — "অধ্যায় ও আপলোড" মেনুতে স্ট্যান্ডার্ড বেছে Word দিন। এখানে শুধু নোটের লিংক (Google Drive-এর PDF, "Anyone with the link" করে)।</p>
        ${subjects.map((x) => `<h3>${esc(x.name)}</h3>${x.books.map((b) => `${x.books.length > 1 ? `<p class="small"><b>${esc(b.name)}</b></p>` : ''}${b.chapters.map((ch) => `<div class="row" style="margin-bottom:6px;align-items:center"><span class="small grow" style="min-width:120px">${esc(ch.name)}${ch.key.startsWith('adm-') ? ` <span class="muted" id="cnt-${esc(ch.key)}"></span>` : ''}</span>
          ${ch.key.startsWith('adm-') ? `<button type="button" class="btn small ghost" data-up="${esc(ch.key)}" data-tt="${esc(ch.name)}">${ic('file')} Word</button>` : ''}
          <input class="input" style="max-width:260px" data-f="notes.${esc(ch.key)}.x" value="${esc(adm.notes[ch.key] || '')}" placeholder="নোটের Drive লিংক"></div>`).join('')}`).join('')}`).join('') || '<p class="muted">এই ইউনিটের মানবণ্টনের টেবিলে বিষয় নেই — আগে পরীক্ষার তথ্যে মানবণ্টন দিন।</p>'}`;
      $$('[data-up]', m.el).forEach((b) => b.onclick = () => upload(b.dataset.up, b.dataset.tt, b));
    } else {
      const list = tab === '3' ? 'bank' : 'tests';
      const kind = tab === '3' ? 'qb' : 'mt';
      const ph = tab === '3' ? 'যেমন: ২০২৪-২৫ সালের প্রশ্ন' : 'যেমন: শিওর চান্স মডেল টেস্ট ১';
      body().innerHTML = `<p class="small muted">${tab === '3' ? 'প্রতিটা সালের আসল প্রশ্ন এক একটা Word ফাইলে। সময় দিন পরীক্ষার সমান।' : 'আমাদের বানানো পূর্ণাঙ্গ মডেল টেস্ট, প্রতিটা এক একটা Word ফাইলে।'} নম্বরের নিয়ম (মান, ভুলে কাটা) এই ইউনিটের তথ্য থেকে নিজে নেয়।</p>
        ${adm[list].map((t, i) => `<div class="card" style="padding:10px"><div class="row"><input class="input grow" data-f="${list}.${i}.title" value="${esc(t.title || '')}" placeholder="${ph}"><input class="input" type="number" min="1" style="max-width:110px" data-f="${list}.${i}.minutes" value="${t.minutes || ''}" placeholder="মিনিট">${list === 'tests' ? `<select class="input" style="max-width:170px" data-f="tests.${i}.group"><option value="">ভাগ নেই</option>${TEST_GROUPS.map(([g, n]) => `<option value="${g}"${t.group === g ? ' selected' : ''}>${n}</option>`).join('')}</select>` : ''}</div>
          <div class="row" style="margin-top:6px;align-items:center"><span class="small muted grow">${t.count ? `${toBn(t.count)}টি প্রশ্ন আছে` : 'এখনো প্রশ্ন নেই'}</span><button type="button" class="btn small" data-up="${esc(t.key)}" data-tt="${esc(t.title || '')}" data-li="${list}.${i}">${ic('file')} Word দিন</button><button type="button" class="btn small ghost" data-rm="${list}.${i}">${ic('trash')}</button></div></div>`).join('') || '<p class="small muted">এখনো কিছু নেই।</p>'}
        <button type="button" class="btn ghost" id="aeAddT">${ic('plus')} ${tab === '3' ? 'সাল যোগ' : 'মডেল টেস্ট যোগ'}</button>`;
      $('#aeAddT', m.el).onclick = () => { read(); adm[list].push({ id: rid(), key: `adm-${cid}-${kind}-${rid()}`, title: '', minutes: 0, count: 0 }); draw(); };
      $$('[data-up]', m.el).forEach((b) => b.onclick = () => upload(b.dataset.up, b.dataset.tt, b, b.dataset.li));
    }
    $$('[data-rm]', m.el).forEach((b) => b.onclick = async () => {
      const [list, i] = b.dataset.rm.split('.');
      if (!(await confirmBox('এটা সরিয়ে দেবেন? (সেভ চাপলে ছাত্রদের কাছ থেকে সরবে)'))) return;
      read(); adm[list].splice(+i, 1); draw();
    });
    // how many questions a topic of the course's own already has
    $$('[id^="cnt-"]', m.el).forEach(async (el) => { const k = el.id.slice(4); const d = await S.getOne('chapters', k).catch(() => null); el.textContent = d && d.count ? `· ${toBn(d.count)}টি প্রশ্ন` : '· প্রশ্ন নেই'; });
  };
  const upload = async (key, title, btn, li) => {
    read();
    const got = await pickWord();
    if (!got) return;
    if (!got.qs.length) return toast('ফাইলে পড়ার মতো MCQ পাওয়া যায়নি', 'bad');
    btn.disabled = true; btn.textContent = 'তোলা হচ্ছে…';
    try {
      const n = await saveBank(S, key, title || exam.name, got.qs);
      if (li) { const [list, i] = li.split('.'); adm[list][+i].count = n; if (!adm[list][+i].minutes) adm[list][+i].minutes = n; }
      toast(`${toBn(n)}টি প্রশ্ন তোলা হয়েছে${got.skipped ? ` · ${toBn(got.skipped)}টি বাদ (উত্তর/অপশন নেই)` : ''} — সেভ চাপুন`, 'ok');
    } catch (e) { toast(`তোলা যায়নি: ${e.message}`, 'bad'); }
    draw();
  };
  $$('[data-t]', m.el).forEach((b) => b.onclick = () => { read(); tab = b.dataset.t; $$('[data-t]', m.el).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
  $('#aeSave', m.el).onclick = async () => {
    read();
    adm.advice = adm.advice.filter((a) => a.title || a.video);
    adm.bank = adm.bank.filter((t) => t.title || t.count);
    adm.tests = adm.tests.filter((t) => t.title || t.count);
    for (const k of Object.keys(adm.notes)) if (!adm.notes[k]) delete adm.notes[k];
    // the sales page shows the four steps and what is inside each
    const L = (id, t, free) => ({ id, title: t, free: !!free, quiz: [] });
    const outlineSecs = [
      { t: 'ধাপ ১ — চান্সপ্রাপ্তদের পরামর্শ ও ইউনিট রিভিউ', lessons: [...adm.advice.map((a, i) => L(`v${i}`, a.title || 'পরামর্শ', true)), ...adm.review.filter((r) => r.text).map((r, i) => L(`r${i}`, `${r.subject} — রিভিউ`))] },
      ...subjects.map((x) => ({ t: `ধাপ ২ — ${x.name}: নোট, প্র্যাকটিস ও মডেল টেস্ট`, lessons: x.books.flatMap((b) => b.chapters).map((ch, i) => L(`c${i}`, ch.name)) })),
      { t: 'ধাপ ৩ — প্রশ্ন ব্যাংক', lessons: adm.bank.map((t, i) => L(`b${i}`, t.title)) },
      { t: 'ধাপ ৪ — শিওর চান্স মডেল টেস্ট', lessons: adm.tests.map((t, i) => L(`t${i}`, t.title)) },
    ].filter((s) => s.lessons.length);
    const btn = $('#aeSave', m.el); btn.disabled = true;
    try {
      const price = Math.max(0, Number($('#aePrice', m.el).value) || 0);
      const billing = $('#aeBill', m.el).value === 'monthly' ? 'monthly' : 'once';
      // a flash sale runs for each student from their first visit to the course page
      const mrp = Math.max(0, Number($('#aeMrp', m.el).value) || 0);
      const flashPrice = Math.max(0, Number($('#aeFlash', m.el).value) || 0);
      const flashHours = Math.round(Math.max(0, Number($('#aeFlashD', m.el).value) || 0) * 24);
      if (flashPrice && (flashPrice >= price || !flashHours)) { toast('ফ্ল্যাশ দাম কোর্স ফির চেয়ে কম আর দিন সংখ্যা দিতে হবে', 'bad'); btn.disabled = false; return; }
      await S.setOne('courseContent', cid, { adm }, true);
      const admPub = await syncFree(S, cid, exam, cur, adm);
      await S.setOne('courses', cid, { outline: publicOutline(outlineSecs), lessonsCount: outlineSecs.reduce((a, s) => a + s.lessons.length, 0), price, billing, mrp, flashPrice: flashPrice || 0, flashHours: flashPrice ? flashHours : 0, accessUntil: accessEnd(exam, course), admPub }, true);
      toast('সেভ হয়েছে ✅', 'ok'); m.close();
    } catch (e) { toast(`সেভ হয়নি: ${e.message}`, 'bad'); btn.disabled = false; }
  };
  draw();
}
