import { isEn as isEnUi, tr as trUi } from './i18n.js';
// The admission (unit) course, in four steps (opens instead of the ordinary classroom for a course
// of level "admission" that is linked to an admission exam):
//   ধাপ ১ চান্সপ্রাপ্তদের পরামর্শ ও ইউনিট রিভিউ — videos and a review of each subject
//   ধাপ ২ নোট, প্র্যাকটিস ও মডেল টেস্ট — subject → chapters; each chapter's university-admission
//         question bank (the same bank the admin fills under "বিশ্ববিদ্যালয় ভর্তি স্ট্যান্ডার্ড"),
//         practice with answers, a shuffled timed model test, and the chapter's note (preview/download)
//   ধাপ ৩ প্রশ্ন ব্যাংক — past years of this university, each a timed test with the unit's marking
//   ধাপ ৪ শিওর চান্স মডেল টেস্ট — the team's own full model tests
// What the admin adds lives in courseContent/{id}.adm (see admin-adm-course.js); the subjects and
// chapters come from the unit's marks table, so a course works before anything is added.
import { $, $$, esc, toBn, toast, modal, ic, icon, openVideo, questionHtml, stimLayout, shuffle, progressBar } from './ui.js';
import { admSubjects, unitRules } from './adm-plan.js';
import { loadAdmission, examTime } from './admission.js';
import { ensureOpen } from './opens.js';
import { priceNow, oldPrice, billingText, courseOver, flashOn, flashEnd } from './course-data.js';

let C = null;
const DAY = 86400000;
const set = (h) => { C.root.innerHTML = h; if (C.root.id === 'root') window.scrollTo(0, 0); };
const go = (c, sub) => C.go(`#/course/${c.id}${sub ? `/${sub}` : ''}`);
const resKey = (c) => `orbit_adm_${(C.user && C.user.uid) || 'x'}_${c.id}`;
const results = (c) => { try { return JSON.parse(localStorage.getItem(resKey(c)) || '{}'); } catch { return {}; } };
const saveRes = (c, key, patch) => { const r = results(c); r[key] = { ...(r[key] || {}), ...patch, at: Date.now() }; localStorage.setItem(resKey(c), JSON.stringify(r)); };
const ytId = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ''; };
const num = (n) => toBn(Math.round(n * 100) / 100);
const TONES = ['lav', 'mint', 'coral', 'sun'];
// the board home page's subject colours and first-letter mark (app.js)
const HUES = [210, 165, 30, 340, 260, 190, 120, 15];
const monogram = (name0) => { const name = isEnUi() ? trUi(name0) : name0; return (name.match(/^[\u0980-\u09FF][\u09BE-\u09CC\u0981-\u0983]?|^[A-Za-z]/) || [name[0]])[0]; };
// model tests may come in groups (e.g. medical: one paper, a whole subject, then the full exam's standard)
export const TEST_GROUPS = [['paper', 'পেপার ফাইনাল', 'একটা পত্রের পুরো সিলেবাস'], ['subject', 'সাবজেক্ট ফাইনাল', 'একটা বিষয়ের দুই পত্র একসাথে'], ['medical', 'মেডিকেল স্ট্যান্ডার্ড', 'আসল ভর্তি পরীক্ষার মতো সব বিষয় মিলিয়ে'], ['full', 'পূর্ণাঙ্গ মডেল টেস্ট', 'আসল পরীক্ষার মানবণ্টনে']];
const groupedTests = (tests, card) => {
  if (!tests.some((t) => t.group)) return `<div class="ac-tests">${tests.map(card).join('')}</div>`;
  const known = TEST_GROUPS.map(([g]) => g);
  return [...TEST_GROUPS, ['', 'অন্যান্য', '']].map(([g, name, sub]) => { const list = tests.filter((t) => (g ? t.group === g : !known.includes(t.group))); return list.length ? `<div class="ac-tgroup"><h3>${name} <span>${toBn(list.length)}টি</span></h3>${sub ? `<p>${sub}</p>` : ''}<div class="ac-tests">${list.map(card).join('')}</div></div>` : ''; }).join('');
};
export const FREE = { advice: 1, chapters: 2, bank: 2, tests: 2 };
// the keys a student who has not bought the course may open (also listed in config/admFree for the database)
// a chapter's note is a Drive link, or "bank:<key>": the course's own protected note (read like questions)
export const noteKey = (v) => (String(v || '').startsWith('bank:') ? String(v).slice(5) : '');
export const freeKeysOf = (subjects, adm) => [
  ...subjects.flatMap((x) => x.books.flatMap((b) => b.chapters).slice(0, FREE.chapters).flatMap((ch) => [ch.bank, noteKey((adm.notes || {})[ch.key])].filter(Boolean))),
  ...(adm.bank || []).slice(0, FREE.bank).map((t) => t.key),
  ...(adm.tests || []).slice(0, FREE.tests).map((t) => t.key),
].flatMap((k) => [k, `${k}.en`]); // each one's English Version copy is "<key>.en"
// Bangla or English Version: a course with an English copy (c.admEn) lets the student choose; the choice
// starts from the student's own version and is kept on this phone
const VER_KEY = 'orbit_adm_ver';
const verOf = (c) => (c && c.admEn ? (localStorage.getItem(VER_KEY) || ((C.profile || {}).ver === 'en' ? 'en' : 'bn')) : 'bn');
const vk = (c, key) => (verOf(c) === 'en' ? `${key}.en` : key);
const lockIc = () => `<span class="ac-lock">${icon('lock')}</span>`;

// a student who bought one admission course reads every chapter's admission bank (database rule)
async function passOnce(c) {
  if (!C.user || C.staff) return;
  const k = `orbit_admpass_${C.user.uid}`;
  if (localStorage.getItem(k) === c.id) return; // the pass names the course it came from (its access must still be open)
  try { await C.S.setOne('admPass', C.user.uid, { cid: c.id, at: Date.now() }, false); localStorage.setItem(k, c.id); } catch { /* tried again next time */ }
}

export async function admRoom(ctx, c, content, sub, owned = true) {
  C = ctx;
  C.setTop('ভর্তি প্রস্তুতি', true);
  set('<div class="spinner"></div>');
  // a buyer reads the whole plan (courseContent); anyone else the public copy on the course (admPub)
  const adm = (owned && content && content.adm) || c.admPub || {};
  const [{ exams }, cur] = await Promise.all([loadAdmission(C.S).catch(() => ({ exams: [] })), C.S.getCurriculum().catch(() => null)]);
  const exam = exams.find((e) => e.id === c.admExam) || c.admUnit || { name: c.title, tables: [], notes: [] };
  const subjects = admSubjects(exam, cur, c.id);
  const rules = unitRules(exam);
  if (owned) await passOnce(c);
  const free = new Set(freeKeysOf(subjects, adm));
  // a buyer of a Higher Math Combined Book course: that paper's admission chapters are free (the database allows it too)
  const paid = ((C.wallet && C.wallet()) || {}).paid || {};
  const hmFree = (key) => (/^hsc_hmath1_c\d+\./.test(key || '') && !!paid['course_hm1-course']) || (/^hsc_hmath2_c\d+\./.test(key || '') && !!paid['course_hm2-course']);
  const D = { c, adm, exam, subjects, rules, owned, hmFree, open: (key) => owned || free.has(key) || hmFree(key) };
  const s = String(sub || '');
  if (s === 'own') return ownPage(D);
  if (s.startsWith('s')) return subjectPage(D, Number(s.slice(1)) || 0);
  if (s.startsWith('x~')) { const [, mode, key, from] = s.split('~'); return runner(D, mode, key, from); }
  return home(D);
}

// ---------- home: the four steps ----------
const buyBar = (D) => (D.owned ? '' : `<div class="ac-buy">${courseOver(D.c) ? `<span><b>কোর্সের মেয়াদ শেষ</b><small>পরীক্ষার ৭ দিন পর কোর্স বন্ধ হয়ে যায়</small></span>`
  : flashOn(D.c) ? `<span><b>ফ্ল্যাশ সেল · ${toBn(Math.round((1 - priceNow(D.c) / (oldPrice(D.c) || D.c.price)) * 100))}% ছাড়</b><small>শেষ হতে <em class="ac-cd" data-acd="${flashEnd(D.c)}"></em></small></span><button class="btn light ac-buybtn" data-buy>${oldPrice(D.c) ? `<s>৳${toBn(oldPrice(D.c))}</s> ` : ''}৳${toBn(priceNow(D.c))}</button>`
  : `<span><b>পুরো প্রস্তুতি খুলে নাও</b><small>${toBn(FREE.chapters)}টি করে অধ্যায়, ${toBn(FREE.bank)}টি প্রশ্ন ব্যাংক, ${toBn(FREE.tests)}টি মডেল টেস্ট আর ${toBn(FREE.advice)}টি ভিডিও ফ্রি</small></span><button class="btn light ac-buybtn" data-buy>${oldPrice(D.c) ? `<s>৳${toBn(oldPrice(D.c))}</s> ` : ''}৳${toBn(priceNow(D.c))} · ${billingText(D.c)}</button>`}</div>`);
// the flash sale's clock: days, hours, minutes and seconds left, ticking while the page is open
let cdTimer = null;
const tickCd = () => {
  const els = $$('[data-acd]', C.root);
  if (!els.length) { clearInterval(cdTimer); cdTimer = null; return; }
  els.forEach((el) => {
    const ms = Math.max(0, Number(el.dataset.acd) - Date.now());
    const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000);
    el.textContent = `${d ? `${toBn(d)} দিন ` : ''}${toBn(String(h).padStart(2, '0'))}:${toBn(String(m).padStart(2, '0'))}:${toBn(String(sec).padStart(2, '0'))}`;
  });
};
const bindBuy = (D) => {
  $$('[data-buy]', C.root).forEach((b) => b.onclick = () => go(D.c, 'buy'));
  if ($$('[data-acd]', C.root).length) { tickCd(); if (!cdTimer) cdTimer = setInterval(tickCd, 1000); }
};
const locked = (D) => { toast('এটা পুরো কোর্সে আছে — কিনে নিলে খুলে যাবে', 'bad'); go(D.c, 'buy'); };

function home(D) {
  const { c, adm, exam, subjects, rules } = D;
  const res = results(c);
  const allCh = subjects.flatMap((x) => x.books.flatMap((b) => b.chapters));
  const doneCh = allCh.filter((ch) => res[ch.bank] && (res[ch.bank].practiced || res[ch.bank].best != null)).length;
  const pct = allCh.length ? Math.round((doneCh / allCh.length) * 100) : 0;
  const left = exam.date ? Math.ceil((examTime(exam) - (Date.now() - ((Date.now() + 216e5) % DAY))) / DAY) : null;
  const advice = adm.advice || [];
  const reviews = (adm.review || []).filter((r) => r && r.text);
  const bank = adm.bank || [];
  const tests = adm.tests || [];
  const step = (n, tone, title, sub2, count, body) => `<section class="ac-step" data-tone="${tone}">
      <div class="ac-node">${toBn(n)}</div>
      <div class="ac-card"><div class="ac-head"><div><span class="ac-kick">ধাপ ${toBn(n)}</span><h2>${title}</h2><p>${sub2}</p></div>${count ? `<span class="ac-count">${count}</span>` : ''}</div>${body}</div>
    </section>`;
  const empty = (t) => `<p class="ac-empty">${icon('bulb')} ${t}</p>`;
  const testCard = (t, kind) => {
    const r = res[t.key] || {};
    if (!D.open(t.key)) return `<button class="ac-test is-locked" data-lock="1">
      <span class="ac-test-ic">${icon(kind === 'b' ? 'book' : 'trophy')}</span>
      <span class="ac-test-t"><b>${esc(t.title)}</b><small>${t.count ? `${toBn(t.count)}টি প্রশ্ন · ` : ''}${toBn(t.minutes || t.count || 0)} মিনিট</small></span>${lockIc()}</button>`;
    return `<button class="ac-test" data-run="m~${esc(t.key)}~${kind}">
      <span class="ac-test-ic">${icon(kind === 'b' ? 'book' : 'trophy')}</span>
      <span class="ac-test-t"><b>${esc(t.title)}</b><small>${t.count ? `${toBn(t.count)}টি প্রশ্ন · ` : ''}${toBn(t.minutes || (t.count || 0) || 0)} মিনিট${rules.neg ? ` · ভুলে −${num(rules.neg)}` : ''}</small></span>
      ${r.best != null ? `<span class="ac-best">সেরা ${num(r.best)}</span>` : `<span class="ac-go">${D.owned ? '' : 'ফ্রি · '}শুরু ${ic('next')}</span>`}</button>`;
  };
  set(`<div class="ac">${buyBar(D)}
    ${c.admEn ? `<div class="ac-ver" role="group" aria-label="ভার্সন"><span>ভার্সন</span><button type="button" data-ver="bn" class="${verOf(c) === 'bn' ? 'on' : ''}">বাংলা</button><button type="button" data-ver="en" class="${verOf(c) === 'en' ? 'on' : ''}">English</button></div>` : ''}
    <header class="ac-hero">
      <div class="ac-hero-t"><span class="ac-kick">ভর্তি প্রস্তুতি কোর্স</span><h1>${esc(exam.name || c.title)}</h1>
        <div class="ac-chips">${exam.date ? `<span>${icon('calendar')} ${left > 0 ? `পরীক্ষার আর ${toBn(left)} দিন` : left === 0 ? 'পরীক্ষা আজ' : 'পরের পরীক্ষার প্রস্তুতি'}</span>` : ''}
          <span>প্রতি প্রশ্নে ${num(rules.mark)} নম্বর</span><span>${rules.neg ? `ভুলে −${num(rules.neg)}` : 'ভুলে কাটা নেই'}</span>${rules.qtime ? `<span>${toBn(rules.qtime)} মিনিট</span>` : ''}</div></div>
      <div class="ac-ring" style="--p:${pct}"><b>${toBn(pct)}%</b><small>প্রস্তুতি</small></div>
    </header>
    <div class="ac-path">
      ${step(1, TONES[0], 'চান্সপ্রাপ্তদের পরামর্শ ও ইউনিট রিভিউ', 'যারা চান্স পেয়েছে, তাদের মুখে প্রস্তুতির পথ আর প্রতিটা বিষয়ের খুঁটিনাটি', advice.length ? `${toBn(advice.length)}টি ভিডিও` : '',
        `${advice.length ? `<div class="ac-vids">${advice.map((a, i) => { const id = ytId(a.video); const lk = !D.owned && i >= FREE.advice; return `<button class="ac-vid${lk ? ' is-locked' : ''}" data-v="${i}"><span class="ac-thumb"${id ? ` style="background-image:url('https://i.ytimg.com/vi/${id}/mqdefault.jpg')"` : ''}><i>${icon(lk ? 'lock' : 'play')}</i>${!lk && !D.owned ? '<em>ফ্রি</em>' : ''}</span><b>${esc(a.title || 'পরামর্শ')}</b>${a.by ? `<small>${esc(a.by)}</small>` : ''}</button>`; }).join('')}</div>` : empty('চান্সপ্রাপ্তদের ভিডিও শিগগিরই যোগ হচ্ছে।')}
        ${reviews.length ? `<div class="ac-revs"><h3>ইউনিট রিভিউ</h3>${reviews.map((r) => (D.owned ? `<details class="ac-rev"><summary>${esc(r.subject || 'ইউনিট')}</summary><div class="ac-rev-b">${esc(r.text).replace(/\n/g, '<br>')}</div></details>` : `<button class="ac-rev ac-rev-lock" data-lock="1">${esc(r.subject || 'ইউনিট')} ${lockIc()}</button>`)).join('')}</div>` : ''}`)}
      ${step(2, TONES[1], 'নোট, প্র্যাকটিস ও মডেল টেস্ট', 'বিষয় বেছে নাও, তারপর অধ্যায় ধরে ভর্তি পরীক্ষার গুরুত্বপূর্ণ প্রশ্ন', `${toBn(subjects.length)}টি বিষয়`,
        // the same subject cards as the board home page (.grid.subjects / .subj)
        subjects.length ? `<div class="grid subjects ac-subgrid">${subjects.map((x, i) => { const chs = x.books.flatMap((b) => b.chapters); const d = chs.filter((ch) => res[ch.bank]).length; const pct = chs.length ? Math.round((d / chs.length) * 100) : 0; return `<button class="subj" data-s="${i}" style="--h:${HUES[i % HUES.length]}"><span class="ico">${esc(monogram(x.name || '?'))}</span>
          <span class="nm">${esc(x.name)}</span>${!D.owned && chs.some((ch) => D.hmFree(ch.bank)) ? '<span class="ac-hmfree">তোমার উচ্চতর গণিত কোর্সে ফ্রি</span>' : ''}
          <span class="subj-meta"><span>${toBn(chs.length)}টি অধ্যায়</span><b>${toBn(pct)}%</b></span>${progressBar(pct)}</button>`; }).join('')}</div>` : empty('এই ইউনিটের বিষয়ের তালিকা এখনো দেওয়া হয়নি।'))}
      ${step(3, TONES[2], 'প্রশ্ন ব্যাংক', 'বিগত সালের আসল প্রশ্ন, পরীক্ষার মতো সময় ধরে আর একই নম্বরের নিয়মে', bank.length ? `${toBn(bank.length)}টি সাল` : '',
        bank.length ? `<div class="ac-tests">${bank.map((t) => testCard(t, 'b')).join('')}</div>` : empty('বিগত সালের প্রশ্ন শিগগিরই যোগ হচ্ছে।'))}
      ${step(4, TONES[3], 'শিওর চান্স মডেল টেস্ট', 'আমাদের বানানো পূর্ণাঙ্গ মডেল টেস্ট, আসল পরীক্ষার মানবণ্টনে', tests.length ? `${toBn(tests.length)}টি টেস্ট` : '',
        tests.length ? groupedTests(tests, (t) => testCard(t, 't')) : empty('শিওর চান্স মডেল টেস্ট শিগগিরই যোগ হচ্ছে।'))}
      ${subjects.length ? step(5, TONES[0], 'নিজের মডেল টেস্ট বানাও', 'বিষয় আর অধ্যায় বেছে, প্রশ্নসংখ্যা আর সময় ঠিক করে নিজের মতো টেস্ট', '',
        `<button class="ac-test ac-own" ${D.owned ? 'data-own="1"' : 'data-lock="1"'}><span class="ac-test-ic">${icon('sliders')}</span><span class="ac-test-t"><b>টেস্ট বানাও</b><small>যতগুলো খুশি প্রশ্ন · যে অধ্যায় থেকে খুশি · এই ইউনিটের নম্বরের নিয়মে</small></span>${D.owned ? `<span class="ac-go">শুরু ${ic('next')}</span>` : lockIc()}</button>`) : ''}
    </div></div>`);
  $$('[data-own]', C.root).forEach((b) => b.onclick = () => go(c, 'own'));
  $$('[data-v]', C.root).forEach((b) => b.onclick = () => { const i = +b.dataset.v; const a = advice[i]; if (!D.owned && i >= FREE.advice) return locked(D); if (a && a.video) openVideo(a.video, a.title || 'পরামর্শ'); else toast('ভিডিওটা এখনো যোগ হয়নি', 'bad'); });
  $$('[data-lock]', C.root).forEach((b) => b.onclick = () => locked(D));
  $$('[data-ver]', C.root).forEach((b) => b.onclick = () => { localStorage.setItem(VER_KEY, b.dataset.ver); toast(b.dataset.ver === 'en' ? 'এখন থেকে English Version-এর প্রশ্ন ও নোট' : 'এখন থেকে বাংলা ভার্সনের প্রশ্ন ও নোট', 'ok'); home(D); });
  bindBuy(D);
  $$('[data-s]', C.root).forEach((b) => b.onclick = () => go(c, `s${b.dataset.s}`));
  $$('[data-run]', C.root).forEach((b) => b.onclick = () => go(c, `x~${b.dataset.run}`));
}



// ==================== a Combined Book course, drawn like the admission room ====================
// ধাপ ১ কীভাবে কোর্সটা করবে · ধাপ ২ ভিডিও লেসন (when the course has videos) · ধাপ ৩ নোট, প্র্যাকটিস ও মডেল টেস্ট
// (the subject's own chapters, board standard first; university / engineering standard when they exist — all free for
// this course's buyer) · ধাপ ৪ প্রশ্ন ব্যাংক সমাধান · ধাপ ৫ মডেল টেস্ট · ধাপ ৬ নিজের মডেল টেস্ট
const HM_STD = [['board', 'বোর্ড'], ['varsity', 'বিশ্ববিদ্যালয়'], ['engineering', 'ইঞ্জিনিয়ারিং'], ['medical', 'মেডিকেল']];
const HM_STD_KEY = (c) => `hm_std_${c.id}`;
// A visitor's look inside a Combined Book course (#/course/<id>/demo): the room drawn from the public outline,
// every step and card shown, nothing opens (a tap says it opens after buying)
export async function hmDemo(ctx, c, inline = false) {
  const qn = (l) => l.n || (/mt\d+$/.test(l.id || '') ? 25 : 20);
  const secs = (c.outline || []).map((s) => ({ t: s.s, lessons: (s.l || []).map((l) => ({ id: l.id, title: l.t, video: '', qpool: !!l.b, ...(l.q ? { qcount: qn(l), qtime: qn(l), quiz: [1] } : { quiz: [] }) })) }));
  return hmRoom(ctx, c, null, '', secs, inline ? 'inline' : true);
}
export async function hmRoom(ctx, c, content, sub, secs, demo = false) {
  C = ctx;
  C.setTop('কোর্স', true);
  set('<div class="spinner"></div>');
  const subj = c.hmBook === 'p2' ? 'hmath2' : 'hmath1';
  const [cur, ix] = await Promise.all([C.S.getCurriculum().catch(() => null), (async () => ((await C.S.getOne('index', 'main').catch(() => null)) || {}).chapters || {})()]);
  if (!qIndex) qIndex = ix;
  const sj = (((cur || {}).levels || {}).hsc || {}).subjects?.find((x) => x.id === subj) || { name: c.hmBook === 'p2' ? 'উচ্চতর গণিত ২য় পত্র' : 'উচ্চতর গণিত ১ম পত্র', chapters: [] };
  const en = isEnUi();
  // the bank of a chapter in a standard and version: board hsc_hmath1_c01 / .board.en, others .varsity / .varsity.en
  const keyOf = (base, std) => (std === 'board' ? (en ? `${base}.board.en` : base) : `${base}.${std}${en ? '.en' : ''}`);
  const stds = HM_STD.filter(([k]) => sj.chapters.some((ch) => (ix[keyOf(`hsc_${subj}_${ch.id}`, k)] || {}).count));
  let std = localStorage.getItem(HM_STD_KEY(c)) || 'board';
  if (!stds.some(([k]) => k === std)) std = (stds[0] || ['board'])[0];
  const chapters = sj.chapters.map((ch) => ({ key: `hsc_${subj}_${ch.id}`, bank: keyOf(`hsc_${subj}_${ch.id}`, std), name: String(ch.name || '').replace(/^অধ্যায়\s*[০-৯\d]+\s*[:.]?\s*/, '') || ch.name }));
  const subjects = [{ name: sj.name, books: [{ name: sj.name, chapters }] }];
  const rules = { mark: 1, neg: 0 };
  const all = secs.flatMap((x) => x.lessons);
  const adm = { notes: c.hmNotes || {}, bank: [], tests: [] };
  const qbi = demo ? (c.qbIdx || null) : await C.S.getOne('courseContent', `${c.id}~qb~index`).catch(() => null);
  const counts = Object.fromEntries(HM_STD.map(([k]) => [k, sj.chapters.reduce((a2, ch) => a2 + ((ix[keyOf(`hsc_${subj}_${ch.id}`, k)] || {}).count || 0), 0)]));
  const qb = ((qbi || {})[en ? 'ev' : 'bv'] || []).slice().sort((a, b) => b.year - a.year);
  const D = { c, demo, adm, exam: { name: c.title }, subjects, rules, owned: true, hmFree: () => true, open: () => true, hm: { std, stds, secs, all, sj, qb, counts, cards: ['board', 'varsity', 'engineering'] } };
  const s2 = String(sub || '');
  if (s2 === 'own') return ownPage(D);
  if (s2.startsWith('s')) return subjectPage(D, 0);
  if (s2.startsWith('x~')) { const [, mode, key, from] = s2.split('~'); return runner(D, mode, key, from); }
  if (s2.startsWith('v')) return hmVideos(D, Number(s2.slice(1)) || 0);
  if (s2.startsWith('q~')) return hmPaper(D, s2.slice(2));
  if (demo) { D.hm.pg = null; hmHome(D); return demoWrap(D); }
  D.hm.pg = await (await import('./course.js')).getProg(c.id).catch(() => null);
  return hmHome(D);
}
// the demo: a strip on top with the price and the way back, and every tap that would open something says so
function demoWrap(D) {
  const { c } = D;
  const bar = document.createElement('div');
  if (D.demo === 'inline') { C.root.querySelectorAll('.ac-hero, .ac-pbar, .ac-prize, .ac-back').forEach((x) => x.remove()); }
  bar.className = 'ac-demobar';
  bar.innerHTML = `<span class="ac-demobar-t"><b>${icon('eye')} কোর্সের ডেমো</b><small>ভেতরটা এভাবেই সাজানো — কিনলে সব ক্লাস, পরীক্ষা আর প্রশ্ন খুলে যাবে</small></span><a class="btn" href="#/course/${esc(c.id)}">কোর্সটি কিনুন — ৳${toBn(c.price || 0)}</a>`;
  const ac = C.root.querySelector('.ac');
  if (ac && D.demo !== 'inline') ac.prepend(bar);
  const back = C.root.querySelector('.ac-back'); if (back) back.remove();
  if (C.root.dataset.demoOn) return;
  C.root.dataset.demoOn = '1';
  C.root.addEventListener('click', (e) => {
    if (!C.root.querySelector('.ac-demobar') && D.demo !== 'inline') return;
    const t = e.target;
    if (t.closest('summary, .ac-demobar, #prizeRules, #howVid, [data-pdays], #pOwn, #pOwnGo, #pReset')) return;
    if (t.closest('button, a, [data-les], [data-qb], [data-sstd], [data-soon]')) { e.preventDefault(); e.stopPropagation(); toast('ডেমো: কোর্সটি কিনলে এটা খুলে যাবে', 'ok'); }
  }, true);
}
// the standard switch on the chapters page (বোর্ড · বিশ্ববিদ্যালয় · ইঞ্জিনিয়ারিং)
function stdTabs(D) {
  const { c, hm } = D;
  if (hm.stds.length < 2) return;
  const bar = document.createElement('div');
  bar.className = 'seg ac-stds';
  bar.innerHTML = hm.stds.map(([k, n]) => `<button type="button" data-std="${k}" class="${hm.std === k ? 'on' : ''}">${n}</button>`).join('');
  const hero = C.root.querySelector('.sx-hero');
  if (hero) hero.before(bar);
  bar.querySelectorAll('[data-std]').forEach((b) => b.onclick = () => { localStorage.setItem(HM_STD_KEY(c), b.dataset.std); hmRoom(C, c, null, 's0', hm.secs); });
}
// the plan of the Combined Book course, step by step (kept in the room, not in the course document)
const HM_HOW = [
  { tag: 'বই', t: 'অধ্যায়ের থিওরি আর টাইপগুলো পড়ো', s: 'কম্বাইন্ড বুকে প্রতিটা অধ্যায়ের শুরুতে ৬ বইয়ের সেরা থিওরি এক জায়গায় আছে। আগে সেটা পড়ো, তারপর যে অনুশীলনী ধরবে তার টাইপের তালিকাটা দেখে নাও।', tip: 'সূত্রগুলো আলাদা খাতায় লিখে রাখো — পরে রিভিশনে এটাই কাজে লাগবে।' },
  { tag: 'ধাপ ২', t: 'ভিডিও ক্লাসে টাইপ ধরে বুঝে নাও', s: 'প্রতিটা অনুশীলনীর ক্লাসে টাইপ ধরে নিয়ম আর অঙ্ক ধাপে ধাপে করা আছে। বই খোলা রেখে দেখো, শিক্ষক যে অঙ্ক করছেন সেটা খাতায় সাথে সাথে করো।', tip: 'ক্লাস শেষে "লেসন শেষ করলাম" চাপো — উপরের বারে অগ্রগতি উঠবে।' },
  { tag: 'বই', t: 'একই টাইপের বাকি অঙ্ক নিজে করো', s: 'ক্লাসে যে টাইপ দেখলে, বই থেকে সেই টাইপের বাকি অঙ্কগুলো নিজে করো। আটকে গেলে আগে ২ মিনিট নিজে ভাবো, তারপর সমাধান বই দেখো।', tip: 'যে অঙ্কে আটকেছিলে তার পাশে একটা দাগ দাও — পরীক্ষার আগে শুধু দাগ দেওয়াগুলো আবার করবে।' },
  { tag: 'ধাপ ৩', t: 'অধ্যায়ের MCQ প্র্যাকটিস করো', s: 'নোট, প্র্যাকটিস ও মডেল টেস্ট ধাপে বোর্ড স্ট্যান্ডার্ড থেকে শুরু করো। ভুল হলে ব্যাখ্যা পড়ো। ভর্তির প্রস্তুতি চাইলে বিশ্ববিদ্যালয় স্ট্যান্ডার্ডও ফ্রিতে আছে।', tip: '"শুধু ভুলগুলো" বেছে আবার দিলে দুর্বল জায়গা দ্রুত ঠিক হয়।' },
  { tag: 'ধাপ ৫', t: 'অধ্যায় ফাইনাল দাও', s: 'অধ্যায়ের সব অনুশীলনী শেষ হলে পুরো অধ্যায়ের ওপর পরীক্ষা দাও। ৮০% বা বেশি পেলে অধ্যায়টা শেষ ধরা হয়। কম পেলে ভুল টাইপগুলো আবার পড়ে আবার দাও।', tip: '' },
  { tag: 'ধাপ ৪', t: 'প্রশ্ন ব্যাংকে বোর্ড প্রশ্ন সমাধান করো', s: 'বিগত সালের আসল বোর্ড প্রশ্ন পরীক্ষার মতো সময় ধরে দাও। শেষে প্রতিটা প্রশ্নের সমাধান আর ব্যাখ্যা দেখো — কোন টাইপ বেশি আসে, নিজেই বুঝে যাবে।', tip: 'সপ্তাহে অন্তত ২টা বোর্ডের প্রশ্ন দাও।' },
  { tag: 'ধাপ ৫', t: 'সিওর A+ মডেল টেস্ট দাও', s: 'সব অধ্যায় শেষ হলে ১০টা পূর্ণাঙ্গ মডেল টেস্ট দাও। বোর্ডের মানবণ্টনে বানানো, সবগুলো দিলে বইয়ের কোনো টাইপ বাদ থাকে না। প্রতিটায় ৮০% পাওয়াই লক্ষ্য।', tip: 'পরীক্ষার হলের মতো একটানা বসে, ফোনের নোটিফিকেশন বন্ধ রেখে দাও।' },
  { tag: 'শেষ ধাপ', t: 'নিজের মডেল টেস্ট বানিয়ে দুর্বল জায়গা ঠিক করো', s: 'যে অধ্যায়গুলোতে নম্বর কম আসছে, সেগুলো বেছে নিজের মতো প্রশ্নসংখ্যা আর সময় দিয়ে টেস্ট বানাও। পরীক্ষার আগের সপ্তাহে এটাই সবচেয়ে কাজের।', tip: '' },
];
// the day picks of the plan, each with the line that should make a student take it
const PLAN_PICKS = [
  [15, 'ক্র্যাশ', 'মাত্র ১৫ দিনে পুরো বই — সাহসীদের প্ল্যান! রোজ ৩–৪ ঘণ্টা মন দিয়ে বসো, দুই সপ্তাহ পরে উচ্চতর গণিত তোমার ভয় নয়, শক্তি হবে।'],
  [30, 'জনপ্রিয়', '৩০ দিনেই তুমি হবে উচ্চতর গণিতের প্রো! শুধু রোজ একটু ডেডিকেশন দাও — কথা দিচ্ছি, এই এক মাস তোমার প্রস্তুতি পুরো পাল্টে দেবে।'],
  [45, 'দ্রুত', '৪৫ দিনে প্রতিটা টাইপ পাকা — চাপ ছাড়া, তবু গতি নিয়ে। দেড় মাস পরে নিজেকেই চিনতে পারবে না।'],
  [60, 'A+ নিরাপদ', '৬০ দিনে পুরো বই, সাথে বারবার রিভিশন আর সব মডেল টেস্ট — পরীক্ষার হলে ঢুকবে পুরো আত্মবিশ্বাস নিয়ে। A+ তোমার জন্যই অপেক্ষা করছে!'],
  [90, 'আরামে', 'কলেজ, প্রাইভেট সব সামলেও ৯০ দিনে পুরো সিলেবাস — রোজ অল্প অল্প, শেষে পুরোটা তোমার হাতের মুঠোয়।'],
];
const planLine = (d) => (d <= 20 ? 'সাহসী সিদ্ধান্ত! রোজ মন দিয়ে বসো — এই কয়টা দিনই তোমাকে বাকিদের থেকে এগিয়ে দেবে।' : d <= 35 ? 'শুধু রোজ একটু ডেডিকেশন — কথা দিচ্ছি, এই কয়টা দিন তোমার প্রস্তুতি পাল্টে দেবে। তুমি পারবে!' : d <= 50 ? 'প্রতিটা দিন একটা করে টাইপ জয় — দেখবে, শেষে উচ্চতর গণিত তোমার সবচেয়ে প্রিয় বিষয়।' : d <= 75 ? 'ধীরে, কিন্তু থামবে না — এই প্ল্যান শেষ করলে A+ শুধু সময়ের ব্যাপার।' : 'অল্প অল্প করে রোজ — শেষ দিনে দেখবে পুরো সিলেবাস তোমার হাতের মুঠোয়।');
// a day's routine for the days picked: [hours, book+video, own sums, MCQ, mistakes again] in minutes
const ROUTINES = { 15: ['৩.৫–৪', 60, 90, 40, 30], 30: ['২.৫–৩', 45, 70, 25, 20], 45: ['২–২.৫', 40, 55, 20, 15], 60: ['১.৫–২', 30, 45, 15, 10], 90: ['১–১.৫', 25, 35, 10, 10] };
const routineFor = (d) => ROUTINES[[15, 30, 45, 60, 90].reduce((a, x) => (Math.abs(x - d) < Math.abs(a - d) ? x : a), 60)];
const bankTipFor = (d) => (d <= 20 ? 'প্রতিদিন অন্তত ১টা বোর্ডের প্রশ্ন দাও — অল্প সময়ে এটাই সবচেয়ে কাজের।' : d <= 35 ? 'প্রতি ২ দিনে ১টা বোর্ডের প্রশ্ন দাও।' : d <= 50 ? 'সপ্তাহে অন্তত ৩টা বোর্ডের প্রশ্ন দাও।' : 'সপ্তাহে অন্তত ২টা বোর্ডের প্রশ্ন দাও।');
function hmHome(D) {
  const { c, hm } = D;
  const res = results(c);
  const chs = D.subjects[0].books[0].chapters;
  const doneCh = chs.filter((ch) => res[ch.bank] && (res[ch.bank].practiced || res[ch.bank].best != null)).length;
  const pct = chs.length ? Math.round((doneCh / chs.length) * 100) : 0;
  const vidSecs = hm.secs.map((x, i) => ({ x, i, v: x.lessons.filter((l) => l.video) })).filter((y) => y.v.length);
  hm.chs = hm.secs.map((x) => ({ name: String(x.t || '').replace(/^অধ্যায়\s*[০-৯\d]+\s*:\s*/, ''), ls: x.lessons.filter((l) => !/(bank|mt\d+)$/.test(l.id || '')) }))
    .filter((y) => y.ls.some((l) => !/c\d+full$/.test(l.id || '')))
    .map((y) => ({ ...y, cls: y.ls.filter((l) => !/c\d+full$/.test(l.id || '')), ex: y.ls.filter((l) => l.qcount || (l.quiz || []).length).length }));
  const P = hm.pg || { done: {}, quiz: {} };
  const isTest = (l) => /(c\d+full|mt\d+)$/.test(l.id || '');
  const got = (l) => { const q = (P.quiz || {})[l.id]; return q && q.n ? q.s / q.n : null; };
  const isDone = (l) => (isTest(l) ? (got(l) ?? 0) >= 0.8 : !!(P.done || {})[l.id]);
  const res2 = new Proxy({}, { get: (_, id) => { const l = hm.all.find((x) => x.id === id); return l && isDone(l); } });
  const mts = hm.all.filter((l) => /mt\d+$/.test(l.id || ''));
  const fulls = hm.all.filter((l) => /c\d+full$/.test(l.id || ''));
  const units = [...hm.chs.flatMap((y) => y.ls), ...mts];
  const doneN = units.filter(isDone).length;
  const pctAll = units.length ? Math.round((doneN / units.length) * 100) : 0;
  const cnt = (ls) => `${toBn(ls.filter(isDone).length)}/${toBn(ls.length)} শেষ`;
  const cntS = (ls) => (D.demo ? '' : ` · ${cnt(ls)}`);
  const mtGot = mts.map(got).filter((x) => x != null);
  const mtAvg = mts.length && mtGot.length === mts.length ? Math.round((mtGot.reduce((a2, x) => a2 + x, 0) / mts.length) * 100) : null;
  const left = units.length - doneN;
  const PK = `hm_plan_${c.id}`;
  const plan = (() => { try { return JSON.parse(localStorage.getItem(PK) || 'null'); } catch { return null; } })();
  const DAY = 864e5;
  const planDays = (plan && plan.days) || 60;
  const R = routineFor(planDays);
  const planHtml = (() => {
    const t0 = new Date(new Date().toDateString()).getTime();
    const endOf = (d) => new Date(t0 + (d - 1) * DAY).toLocaleDateString(isEnUi() ? 'en-GB' : 'bn-BD', { day: 'numeric', month: 'long' });
    const P0 = plan && plan.days ? plan : { days: 60, start: t0 };
    const picked = PLAN_PICKS.find(([d]) => d === P0.days);
    const pick = `<div class="ac-plan-pick"><span class="ac-pb-n">১</span><div class="ac-pb-b"><b>কত দিনে উচ্চতর গণিতের প্রো হতে চাও?</b><small>দিন বেছে নাও — সাথে সাথে আজ থেকে দিন ধরে তোমার পুরো পড়ার প্ল্যান তৈরি হয়ে যাবে</small>
      <div class="ac-plan-chips">${PLAN_PICKS.map(([d, tag]) => `<button type="button" data-pdays="${d}" class="${d === P0.days ? 'on' : ''}" aria-pressed="${d === P0.days}"><b>${toBn(d)}</b><span>দিন</span><em>${tag}</em></button>`).join('')}</div>
      <p class="ac-plan-moti">${icon('bulb')} ${esc(picked ? picked[2] : planLine(P0.days))}</p></div></div>`;
    const plan2 = P0; const days = plan2.days; const chDays = Math.max(hm.chs.length, Math.round(days * 0.75));
    const tot = hm.chs.reduce((a2, y) => a2 + y.ls.length, 0) || 1;
    let at = 0;
    const rows = hm.chs.map((y, k) => { const from = Math.floor((at / tot) * chDays) + 1; at += y.ls.length; const to = Math.max(from, Math.floor((at / tot) * chDays)); return { from, to, k, y }; });
    const today = Math.min(days, Math.max(1, Math.floor((Date.now() - plan2.start) / DAY) + 1));
    const dayOf = (d) => new Date(plan2.start + (d - 1) * DAY).toLocaleDateString(isEnUi() ? 'en-GB' : 'bn-BD', { day: 'numeric', month: 'short' });
    const past = today - 1; const should = Math.min(units.length, Math.floor((past <= chDays ? (past / chDays) * tot : tot + ((past - chDays) / Math.max(1, days - chDays)) * mts.length)));
    const gap = doneN - should;
    const cur = rows.find((r) => today >= r.from && today <= r.to);
    const endTxt = new Date(plan2.start + (days - 1) * DAY).toLocaleDateString(isEnUi() ? 'en-GB' : 'bn-BD', { day: 'numeric', month: 'long' });
    const pace = Math.max(1, Math.round((units.length / days) * 10) / 10);
    return `<div class="ac-planbox">${pick}
      <div class="ac-plan-made"><span class="ac-pb-n">২</span><div class="ac-pb-b"><b>এই নাও তোমার ${toBn(days)} দিনের পুরো প্ল্যান</b><small>কোন দিন কোন অধ্যায়, কবে মডেল টেস্ট — সব ঠিক করা আছে। শুধু রোজ প্ল্যানটা মেনে চলো।</small>
        <div class="ac-pm-stats"><span><b>${toBn(days)}</b><small>দিন</small></span><span><b>${endTxt}</b><small>শেষ হবে</small></span><span><b>${toBn(pace)}</b><small>অংশ রোজ</small></span><span><b>আজ দিন ${toBn(today)}</b><small>${cur ? `অধ্যায় ${toBn(cur.k + 1)}` : today > chDays ? 'মডেল টেস্ট' : ''}</small></span></div>
        ${D.demo ? '' : `<small class="ac-pm-gap">${gap >= 0 ? `দারুণ! তুমি প্ল্যানের ${gap ? `${toBn(gap)}টি অংশ আগে` : 'সাথে সাথে'} আছ।` : `প্ল্যান থেকে ${toBn(-gap)}টি অংশ পিছিয়ে — আজ একটু বেশি করো।`}</small>`}
        <details class="ac-planfold"><summary><span class="ac-planfold-t"><b>${icon('calendar')} দিন ধরে পুরো প্ল্যান দেখো</b><small>${toBn(hm.chs.length)}টি অধ্যায় আর ${toBn(mts.length)}টি মডেল টেস্ট, তারিখসহ</small></span><span class="cp2-chev">${ic('next')}</span></summary>
          <ol class="ac-plan-list">${rows.map((r) => { const ok = r.y.ls.every(isDone); const now = cur === r; return `<li class="${ok ? 'ok' : ''} ${now ? 'now' : ''}"><span class="ac-plan-d">দিন ${toBn(r.from)}${r.to > r.from ? `–${toBn(r.to)}` : ''}<small>${dayOf(r.from)}</small></span><span class="grow"><b>অধ্যায় ${toBn(r.k + 1)}: ${esc(r.y.name)}</b><small>${isEnUi() ? `${r.y.cls.length} class${r.y.cls.length > 1 ? 'es' : ''} + chapter final` : `${toBn(r.y.cls.length)}টি ক্লাস + অধ্যায় ফাইনাল`}${cntS(r.y.ls)}</small></span>${ok ? `<em class="ac-ok">${ic('check')}</em>` : now ? '<em class="ac-plan-now">আজ</em>' : ''}</li>`; }).join('')}
        <li class="${mts.every(isDone) ? 'ok' : ''} ${today > chDays ? 'now' : ''}"><span class="ac-plan-d">দিন ${toBn(chDays + 1)}–${toBn(days)}<small>${dayOf(chDays + 1)}</small></span><span class="grow"><b>সিওর A+ মডেল টেস্ট + প্রশ্ন ব্যাংক</b><small>${(() => { const gapD = Math.max(1, Math.floor((days - chDays) / Math.max(1, mts.length))); return gapD === 1 ? `${toBn(mts.length)}টি মডেল টেস্ট (প্রতিদিন একটি), ফাঁকে বোর্ড প্রশ্ন` : `${toBn(mts.length)}টি মডেল টেস্ট (প্রতি ${toBn(gapD)} দিনে একটি), ফাঁকে বোর্ড প্রশ্ন`; })()}${cntS(mts)}</small></span>${mts.every(isDone) ? `<em class="ac-ok">${ic('check')}</em>` : ''}</li></ol></details></div></div></div>`;
  })();
  const prize = `<div class="ac-prize ${left ? '' : 'won'}"><div class="ac-prize-art" aria-hidden="true"><svg viewBox="0 0 64 48"><rect x="10" y="6" width="44" height="28" rx="3" fill="#2b2456" stroke="#ffd66b" stroke-width="2"/><rect x="14" y="10" width="36" height="20" rx="1" fill="#6d5df6"/><path d="M4 38h56l-4 6H8z" fill="#ffd66b"/><path d="M27 18l4 4 7-8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <div class="ac-prize-t"><span class="ac-prize-k">${icon('trophy')} ১০০% চ্যালেঞ্জ</span><b>১০০% কোর্স শেষ করে জিতে নাও ল্যাপটপ!</b>
        <small>${left ? `আর মাত্র ${toBn(left)}টি অংশ বাকি — সব ক্লাস শেষ করো আর প্রতিটা পরীক্ষায় ৮০% তোলো।` : `অভিনন্দন! তুমি ১০০% শেষ করেছ — ল্যাপটপের প্রতিযোগিতায় তুমি আছ।${mtAvg != null ? ` তোমার মডেল টেস্টের গড় ${toBn(mtAvg)}%।` : ''}`}</small>
        <button type="button" class="ac-prize-btn" id="prizeRules">নিয়ম দেখো ${ic('next')}</button></div></div>`;
  const pg = (() => { try { return JSON.parse(localStorage.getItem(`prog_${c.id}`) || 'null'); } catch { return null; } })();
  let n = 0;
  const step = (tone, title, sub2, count, body) => { n++; return `<section class="ac-step" data-tone="${tone}"><div class="ac-node">${toBn(n)}</div>
    <div class="ac-card"><div class="ac-head"><div><span class="ac-kick">ধাপ ${toBn(n)}</span><h2>${title}</h2><p>${sub2}</p></div>${count ? `<span class="ac-count">${count}</span>` : ''}</div>${body}</div></section>`; };
  const empty = (t) => `<p class="ac-empty">${icon('bulb')} ${t}</p>`;
  const lessonCard = (l, ic0) => `<button class="ac-test${isDone(l) ? ' done' : ''}" data-les="${esc(l.id)}"><span class="ac-test-ic">${icon(ic0)}</span><span class="ac-test-t"><b>${esc(l.title)}</b><small>${toBn(l.qcount || 25)}টি প্রশ্ন · ${toBn(l.qtime || l.qcount || 25)} মিনিট${got(l) != null ? ` · সেরা ${toBn(Math.round(got(l) * 100))}%` : ''}</small></span>${isDone(l) ? `<em class="ac-ok">${ic('check')}</em>` : ''}<span class="ac-go">শুরু ${ic('next')}</span></button>`;
  const flow = c.flow || [];
  set(`<div class="ac">
    <header class="ac-hero"><div class="ac-hero-t"><span class="ac-kick">উচ্চতর গণিত কম্বাইন্ড বুক</span><h1>${esc(c.title)}</h1>
      <div class="ac-chips"><span>${icon('video')} ${toBn(hm.all.filter((l) => !/(full|bank|mt\d+)$/.test(l.id || '')).length)}টি ক্লাস</span><span>${icon('trophy')} ${toBn(mts.length)}টি মডেল টেস্ট</span><span>${hm.stds.map(([, k]) => k).join(' · ')} স্ট্যান্ডার্ড</span></div></div>
      <div class="ac-ring" style="--p:${pctAll}"><b>${toBn(pctAll)}%</b><small>শেষ</small></div></header>
    <div class="ac-pbar"><div class="ac-pbar-h"><b>কোর্সের অগ্রগতি</b><span>${toBn(doneN)}/${toBn(units.length)} অংশ শেষ · ${toBn(pctAll)}%</span></div><div class="ac-pbar-t"><i style="width:${pctAll}%"></i></div><small>ভিডিও ক্লাস দেখে "লেসন শেষ করলাম" চাপলে, আর অধ্যায় পরীক্ষা ও মডেল টেস্টে ৮০% বা বেশি পেলে সেই অংশ শেষ ধরা হয়।</small></div>
    ${prize}
    <div class="ac-path">
      ${step('lav', 'কোর্স পরিকল্পনা', 'শুরুর আগে একবার দেখে নাও — কোন ধাপে কী করবে, কখন পরের ধাপে যাবে', `${toBn(HM_HOW.length)}টি ধাপ`,
        `${planHtml}<details class="ac-howfold"><summary><span class="ac-howfold-t"><b>পুরো পরিকল্পনা দেখো</b><small>${c.howVideo ? 'ভিডিওসহ · ' : ''}২ মিনিটে পড়া যায়</small></span><span class="cp2-chev">${ic('next')}</span></summary>
          ${c.howVideo ? `<button type="button" class="ac-howvid" id="howVid"><span class="hl-play">${icon('play')}</span><span><b>ভিডিওতে দেখো কীভাবে কোর্সটা করবে</b><small>শিক্ষকের মুখে পুরো পরিকল্পনা</small></span></button>` : ''}
          <ol class="ac-how2">${HM_HOW.map((f0, i) => { const f = f0.t.startsWith('প্রশ্ন ব্যাংকে') ? { ...f0, tip: bankTipFor(planDays) } : f0; return `<li><span class="ac-how2-n">${toBn(i + 1)}</span><div><span class="ac-how2-tag">${esc(f.tag)}</span><strong>${esc(f.t)}</strong><p>${esc(f.s)}</p>${f.tip ? `<em>${icon('bulb')} ${esc(f.tip)}</em>` : ''}</div></li>`; }).join('')}</ol>
          <div class="ac-howday"><b>${icon('calendar')} তোমার ${toBn(planDays)} দিনের প্ল্যানে প্রতিদিনের রুটিন (${R[0]} ঘণ্টা)</b><span>${toBn(R[1])} মিনিট বই আর ভিডিও ক্লাস → ${toBn(R[2])} মিনিট নিজে অঙ্ক → ${toBn(R[3])} মিনিট MCQ প্র্যাকটিস → ${toBn(R[4])} মিনিট আগের দিনের ভুলগুলো আবার।</span><small>দিন বদলালে রুটিনও বদলে যাবে — উপরে "কত দিনে উচ্চতর গণিতের প্রো হতে চাও?" থেকে।</small></div>
        </details>`)}
      ${step('mint', 'ভিডিও ক্লাস', 'অধ্যায় খোলো, অনুশীলনী বেছে নাও — ভেতরে ভিডিও চলবে', `${toBn(hm.chs.length)}টি অধ্যায় · ${toBn(hm.chs.reduce((a2, y) => a2 + y.cls.length, 0))}টি ক্লাস`,
        `<div class="cp2-cur ac-vcur">${hm.chs.map((y, k) => `<details class="sec cp-sec" ${k === 0 ? 'open' : ''}><summary><i class="cp2-n">${toBn(k + 1)}</i><span class="grow"><b>${esc(y.name)}</b><small>${toBn(y.cls.length)}টি ক্লাস${y.ex ? ` · ${toBn(y.ex)}টি পরীক্ষা` : ''}${cntS(y.ls)}</small></span>${y.ls.every(isDone) ? `<em class="ac-ok">${ic('check')}</em>` : ''}<span class="cp2-chev">${ic('next')}</span></summary>
          ${y.ls.map((l) => { const full = /c\d+full$/.test(l.id || ''); const r0 = res2[l.id]; return `<button type="button" class="cp-les ${full ? 'exam' : ''}" data-les="${esc(l.id)}"><span class="st">${full ? icon('exam') : l.video ? icon('play') : icon('video')}</span><span class="grow"><b>${esc(l.title)}</b><small>${full ? `<span>${icon('exam')} পূর্ণাঙ্গ পরীক্ষা${got(l) != null ? ` · সেরা ${toBn(Math.round(got(l) * 100))}%` : ''}</span>` : `<span>${icon('video')} ${l.video ? 'ভিডিও ক্লাস' : 'ভিডিও শিগগিরই'}</span>${(l.qcount || (l.quiz || []).length) ? `<span>${icon('exam')} পরীক্ষা</span>` : ''}`}</small></span>${r0 ? `<em class="ac-ok">${ic('check')}</em>` : ''}</button>`; }).join('')}</details>`).join('')}</div>`)}
      ${step('mint', 'নোট, প্র্যাকটিস ও মডেল টেস্ট', 'অধ্যায় ধরে প্র্যাকটিস আর টেস্ট — বোর্ড স্ট্যান্ডার্ড তোমার কোর্স; ভর্তির স্ট্যান্ডার্ডগুলো উপহার হিসেবে ফ্রি', '',
        `<div class="grid subjects ac-subgrid">${hm.cards.map((k, i) => { const nm = { board: 'বোর্ড স্ট্যান্ডার্ড', varsity: 'বিশ্ববিদ্যালয় স্ট্যান্ডার্ড', engineering: 'ইঞ্জিনিয়ারিং স্ট্যান্ডার্ড' }[k]; const has = hm.stds.some(([s0]) => s0 === k); const n0 = hm.counts[k] || 0;
          return `<button class="subj ac-stdcard" ${has ? `data-sstd="${k}"` : 'data-soon="1"'} style="--h:${HUES[i]}"><span class="ico">${esc(monogram(D.subjects[0].name || '?'))}</span>
            <span class="nm">${esc(D.subjects[0].name)}<small>${nm}</small></span>
            <span class="ac-stdtag ${k === 'board' ? 'own' : 'free'}">${k === 'board' ? 'তোমার কোর্স' : 'উপহার · ফ্রি'}</span>
            <span class="subj-meta"><span>${has ? `${toBn(chs.length)}টি অধ্যায় · ${toBn(n0)}টি MCQ` : `${toBn(chs.length)}টি অধ্যায়`}</span></span></button>`; }).join('')}</div>`)}
      ${step('coral', 'প্রশ্ন ব্যাংক', 'বিগত সালের আসল বোর্ড প্রশ্ন, পরীক্ষার মতো সময় ধরে — শেষে সমাধান ও ব্যাখ্যা', hm.qb.length ? `${toBn(new Set(hm.qb.map((x) => x.year)).size)}টি সাল · ${toBn(hm.qb.length)}টি প্রশ্নপত্র` : '',
        hm.qb.length ? [...new Set(hm.qb.map((x) => x.year))].map((y) => `<details class="ac-yr"><summary><b>${toBn(y)}</b><small>${toBn(hm.qb.filter((x) => x.year === y).length)}টি বোর্ড</small><span class="cp2-chev">${ic('next')}</span></summary><div class="ac-tests">${hm.qb.filter((x) => x.year === y).map((x) => { const r = res[x.id] || {}; return `<button class="ac-test" data-qb="${esc(x.id)}"><span class="ac-test-ic">${icon('book')}</span><span class="ac-test-t"><b>${esc(x.name)}</b><small>${toBn(x.n)}টি প্রশ্ন · ${toBn(x.n)} মিনিট · সমাধানসহ</small></span>${r.best != null ? `<span class="ac-best">সেরা ${num(r.best)}</span>` : `<span class="ac-go">শুরু ${ic('next')}</span>`}</button>`; }).join('')}</div></details>`).join('') : empty('বিগত সালের বোর্ড প্রশ্ন শিগগিরই যোগ হচ্ছে।'))}
      ${step('sun', 'সিওর A+ মডেল টেস্ট', 'বোর্ড পরীক্ষার ধাঁচে — সবগুলো দিলে বইয়ের কোনো টাইপ বাদ থাকে না', `${toBn(mts.length + fulls.length)}টি টেস্ট`,
        `${mts.length ? `<details class="ac-yr"><summary><b>পূর্ণাঙ্গ মডেল টেস্ট</b><small>পুরো পত্র${cntS(mts)}</small><span class="cp2-chev">${ic('next')}</span></summary><div class="ac-tests">${mts.map((l) => lessonCard(l, 'trophy')).join('')}</div></details>` : ''}
         ${fulls.length ? `<details class="ac-yr"><summary><b>অধ্যায় ফাইনাল</b><small>প্রতি অধ্যায়ের পুরো পরীক্ষা${cntS(fulls)}</small><span class="cp2-chev">${ic('next')}</span></summary><div class="ac-tests">${fulls.map((l) => lessonCard(l, 'exam')).join('')}</div></details>` : ''}`)}
      ${step('lav', 'নিজের মডেল টেস্ট বানাও', 'অধ্যায়, প্রশ্নসংখ্যা আর সময় নিজে ঠিক করে নিজের মতো টেস্ট', '',
        `<button class="ac-test ac-own" data-own="1"><span class="ac-test-ic">${icon('sliders')}</span><span class="ac-test-t"><b>টেস্ট বানাও</b><small>যতগুলো খুশি প্রশ্ন · যে অধ্যায় থেকে খুশি</small></span><span class="ac-go">শুরু ${ic('next')}</span></button>`)}
    </div>
    <p class="ac-more"><a href="#/course/${esc(c.id)}/cur">${ic('list')} সব লেসনের তালিকা</a></p></div>`);
  void pg;
  $$('[data-sstd]', C.root).forEach((b) => b.onclick = () => { localStorage.setItem(HM_STD_KEY(c), b.dataset.sstd); go(c, 's0'); });
  if ($('#howVid', C.root)) $('#howVid', C.root).onclick = () => openVideo(c.howVideo, 'কোর্স পরিকল্পনা');
  if ($('#prizeRules', C.root)) $('#prizeRules', C.root).onclick = () => modal(`<h2>${icon('trophy')} ১০০% চ্যালেঞ্জ: জিতে নাও ল্যাপটপ</h2>
    <ol class="ac-prize-rules">
      <li><b>কে অংশ নিতে পারবে:</b> এই কোর্সের যেকোনো শিক্ষার্থী, যে কোর্সটা ১০০% শেষ করবে।</li>
      <li><b>১০০% শেষ মানে:</b> সব ভিডিও ক্লাস শেষ করা, আর প্রতিটা অধ্যায় ফাইনাল ও প্রতিটা সিওর A+ মডেল টেস্টে ৮০% বা বেশি নম্বর। উপরের বারটা ১০০% হলে তুমি যোগ্য।</li>
      <li><b>কে জিতবে:</b> ১০০% শেষ করা শিক্ষার্থীদের মধ্যে ১০টি মডেল টেস্টের গড় নম্বর যার সবচেয়ে বেশি, সে ল্যাপটপ পাবে। গড় সমান হলে যে আগে ১০০% শেষ করেছে, সে এগিয়ে থাকবে।</li>
      <li><b>ফলাফল:</b> লটারি/ফলাফলের তারিখ আমাদের ফেসবুক পেজে জানানো হবে।</li>
      <li>এই ব্যাপারে কর্তৃপক্ষের সিদ্ধান্তই চূড়ান্ত।</li>
    </ol>${c.prizeLink ? `<a class="btn" href="${esc(c.prizeLink)}" target="_blank" rel="noopener">বিস্তারিত দেখো</a>` : ''}`);
  const setPlan = (d) => { d = Math.round(Number(d)); if (!(d >= 7 && d <= 365)) return toast('৭ থেকে ৩৬৫ দিনের মধ্যে লেখো', 'bad'); localStorage.setItem(`hm_plan_${c.id}`, JSON.stringify({ days: d, start: new Date(new Date().toDateString()).getTime() })); toast(`${toBn(d)} দিনের প্ল্যান তৈরি`, 'ok'); hmHome(D); if (D.demo) demoWrap(D); };
  $$('[data-pdays]', C.root).forEach((b) => b.onclick = () => setPlan(b.dataset.pdays));
  if ($('#pOwnGo', C.root)) $('#pOwnGo', C.root).onclick = () => setPlan($('#pOwn', C.root).value);
  if ($('#pReset', C.root)) $('#pReset', C.root).onclick = () => { localStorage.removeItem(`hm_plan_${c.id}`); hmHome(D); if (D.demo) demoWrap(D); };
  $$('[data-soon]', C.root).forEach((b) => b.onclick = () => toast('ইঞ্জিনিয়ারিং স্ট্যান্ডার্ডের প্রশ্ন শিগগিরই আসছে — এলে এখানেই ফ্রিতে পাবে', 'ok'));
  $$('[data-own]', C.root).forEach((b) => b.onclick = () => go(c, 'own'));
  $$('[data-les]', C.root).forEach((b) => b.onclick = () => go(c, b.dataset.les));
  $$('[data-vs]', C.root).forEach((b) => b.onclick = () => go(c, `v${b.dataset.vs}`));
  $$('[data-qb]', C.root).forEach((b) => b.onclick = () => go(c, `q~${b.dataset.qb}`));
}
async function hmPaper(D, id) {
  const { c } = D;
  set('<div class="spinner"></div>');
  const d = await C.S.getOne('courseContent', id).catch(() => null);
  if (!d || !(d.qs || []).length) { toast('প্রশ্নপত্রটি খোলা যায়নি', 'bad'); return go(c); }
  return timedTest(D, id, d.name, d.qs, d.qs.length, () => go(c));
}
// one chapter's videos, nothing else
function hmVideos(D, i) {
  const { c, hm } = D;
  const sec = hm.secs[i];
  if (!sec) return go(c);
  const vids = sec.lessons.filter((l) => l.video);
  set(`<div class="ac"><button class="ac-back" id="acBack">${ic('back')} ধাপগুলোতে ফিরে যাও</button>
    <div class="card"><h2>${esc(String(sec.t || '').replace(/^অধ্যায়\s*[০-৯\d]+\s*:\s*/, ''))}</h2><p class="small muted">${toBn(vids.length)}টি ভিডিও</p>
    <div class="ac-tests">${vids.map((l) => `<button class="ac-test" data-les="${esc(l.id)}"><span class="ac-test-ic">${icon('play')}</span><span class="ac-test-t"><b>${esc(l.title)}</b>${l.dur ? `<small>${toBn(Math.round(l.dur / 60))} মিনিট</small>` : ''}</span><span class="ac-go">${ic('next')}</span></button>`).join('')}</div></div></div>`);
  $('#acBack').onclick = () => go(c);
  $$('[data-les]', C.root).forEach((b) => b.onclick = () => go(c, b.dataset.les));
}

// ---------- step 5: the student's own model test ----------
// subjects → chapters (only the ones this student may open), how many questions, how they are spread and the time;
// the questions come from the chosen chapters' admission banks, marked by this unit's own rules
async function ownPage(D) {
  const { c, subjects, rules } = D;
  if (!D.owned) return locked(D);
  const prefKey = `adm_own_${c.id}`;
  const chs = subjects.flatMap((x, si) => x.books.flatMap((b) => b.chapters.map((ch) => ({ ...ch, si, sub: x.name })))).filter((ch) => ch.bank && D.open(ch.bank));
  const st = { pick: new Set(), n: 25, time: '1', spread: 'even' };
  try { const p = JSON.parse(localStorage.getItem(prefKey) || '{}'); Object.assign(st, p, { pick: new Set((p.pick || []).filter((k) => chs.some((ch) => ch.bank === k))) }); } catch { /* fresh */ }
  if (!st.pick.size) chs.forEach((ch) => st.pick.add(ch.bank));
  const draw = () => {
    const bySub = subjects.map((x, si) => ({ x, si, list: chs.filter((ch) => ch.si === si) })).filter((g) => g.list.length);
    const mins = st.time === '0' ? 0 : Math.max(1, Math.ceil(st.n * Number(st.time)));
    set(`<div class="ac"><button class="ac-back" id="acBack">${ic('back')} ধাপগুলোতে ফিরে যাও</button>
      <div class="card mt-make"><div class="mt-hd"><span class="si">${icon('sliders')}</span><div><h3>নিজের মডেল টেস্ট বানাও</h3><p class="small muted">অধ্যায় বেছে নাও, তারপর কতটি প্রশ্ন আর কত সময় — নম্বর এই ইউনিটের নিয়মে (প্রতি প্রশ্নে ${num(rules.mark)}${rules.neg ? `, ভুলে −${num(rules.neg)}` : ''})।</p></div></div>
      ${bySub.map((g) => { const all = g.list.every((ch) => st.pick.has(ch.bank)); return `<div class="mt-row"><div class="mt-l"><b>${esc(g.x.name)}</b><button type="button" class="linkbtn small" data-subt="${g.si}">${all ? 'সব বাদ দাও' : 'সব বাছো'}</button></div>
        <div class="mt-chs">${g.list.map((ch) => `<button type="button" class="${st.pick.has(ch.bank) ? 'on' : ''}" data-pk="${esc(ch.bank)}"><span>${esc(ch.name)}</span></button>`).join('')}</div></div>`; }).join('')}
      <div class="mt-row"><div class="mt-l"><b>কতটি প্রশ্ন?</b></div><div class="mt-seg">${[10, 25, 50, 100].map((k) => `<button type="button" class="${st.n === k ? 'on' : ''}" data-n="${k}">${toBn(k)}</button>`).join('')}<input class="input mt-num" id="mtN" type="number" min="1" max="200" value="${[10, 25, 50, 100].includes(st.n) ? '' : st.n}" placeholder="নিজে লেখো"></div></div>
      <div class="mt-row"><div class="mt-l"><b>প্রশ্ন কীভাবে ভাগ হবে?</b></div><div class="mt-seg"><button type="button" class="${st.spread === 'even' ? 'on' : ''}" data-spread="even">প্রতি অধ্যায় থেকে সমান</button><button type="button" class="${st.spread === 'rand' ? 'on' : ''}" data-spread="rand">এলোমেলো</button></div></div>
      <div class="mt-row"><div class="mt-l"><b>সময়</b></div><div class="mt-seg">${[['1', 'প্রতি প্রশ্নে ১ মিনিট'], ['0.5', '৩০ সেকেন্ড'], ['1.5', '১.৫ মিনিট']].map(([k, t]) => `<button type="button" class="${st.time === k ? 'on' : ''}" data-time="${k}">${t}</button>`).join('')}</div></div>
      <div class="mt-sum"><span>${icon('exam')} <b>${toBn(st.n)}টি প্রশ্ন</b> · ${toBn(st.pick.size)}টি অধ্যায় · ${toBn(mins)} মিনিট</span></div>
      <button type="button" class="btn big block" id="mtGo" ${st.pick.size ? '' : 'disabled'}>${ic('play')} পরীক্ষা শুরু করো</button></div></div>`);
    $('#acBack').onclick = () => go(c, '');
    $$('[data-pk]', C.root).forEach((b) => b.onclick = () => { const k = b.dataset.pk; if (st.pick.has(k)) st.pick.delete(k); else st.pick.add(k); draw(); });
    $$('[data-subt]', C.root).forEach((b) => b.onclick = () => { const list = chs.filter((ch) => ch.si === +b.dataset.subt); const all = list.every((ch) => st.pick.has(ch.bank)); list.forEach((ch) => (all ? st.pick.delete(ch.bank) : st.pick.add(ch.bank))); draw(); });
    $$('[data-n]', C.root).forEach((b) => b.onclick = () => { st.n = +b.dataset.n; draw(); });
    $('#mtN').onchange = (e) => { const v = Math.round(Number(e.target.value)); if (v >= 1) { st.n = Math.min(200, v); draw(); } };
    $$('[data-spread]', C.root).forEach((b) => b.onclick = () => { st.spread = b.dataset.spread; draw(); });
    $$('[data-time]', C.root).forEach((b) => b.onclick = () => { st.time = b.dataset.time; draw(); });
    $('#mtGo').onclick = () => start();
  };
  const start = async () => {
    const keys = [...st.pick];
    localStorage.setItem(prefKey, JSON.stringify({ ...st, pick: keys }));
    set('<div class="ac"><div class="card center"><div class="spinner"></div><p class="small muted">প্রশ্ন সাজানো হচ্ছে…</p></div></div>');
    const pools = [];
    for (const key of keys) {
      let all = [];
      try { const k = vk(c, key); if (k !== key) { try { await ensureOpen(k); all = await C.S.getQuestions(k); } catch { all = []; } } if (!all.length) { await ensureOpen(key); all = await C.S.getQuestions(key); } } catch { all = []; }
      all = all.filter((q) => q && Array.isArray(q.opts) && q.opts.length && q.ans >= 0);
      if (all.length) pools.push(shuffle(all));
    }
    if (!pools.length) { toast('বাছা অধ্যায়ে এখনো প্রশ্ন নেই', 'bad'); return draw(); }
    let qs = [];
    if (st.spread === 'rand') qs = shuffle(pools.flat()).slice(0, st.n);
    else {
      const take = pools.map((p) => Math.min(p.length, Math.floor(st.n / pools.length)));
      let left = st.n - take.reduce((a, b) => a + b, 0);
      for (let g = 0; left > 0 && g < 2000; g++) { const k = g % pools.length; if (take[k] < pools[k].length) { take[k]++; left--; } }
      pools.forEach((p, k) => qs.push(...p.slice(0, take[k])));
    }
    const minutes = Math.max(1, Math.ceil(qs.length * Number(st.time)));
    return timedTest(D, 'own', 'নিজের মডেল টেস্ট', qs, minutes, () => go(c, 'own'));
  };
  draw();
}

// ---------- one subject: its chapters, like a board subject page ----------
// one subject's chapters, drawn exactly like the board subject page (app.js: sx-hero, sx-path, sx-row):
// a coloured head with the numbers, "where you stopped", a filter, then the chapter path.
// A chapter opens a small sheet: practice, timed model test or the note.
let qIndex = null; // index/main: how many questions each chapter's admission bank has
const STATE_TAG = { done: `${ic('check')} শেষ`, left: 'শুরু করো' };
async function subjectPage(D, i) {
  const { c, adm, subjects } = D;
  const x = subjects[i];
  if (!x) return go(c);
  if (!qIndex) qIndex = ((await C.S.getOne('index', 'main').catch(() => null)) || {}).chapters || (C.S.getIndex ? await C.S.getIndex().catch(() => null) : null) || {}; // the test store keeps its index apart
  const res = results(c);
  const notes = adm.notes || {};
  const chs = x.books.flatMap((bk) => bk.chapters.map((ch, j) => ({ ...ch, no: j + 1, book: bk.name })));
  const count = (ch) => (qIndex[ch.bank] || {}).count || 0;
  // a chapter is done once its best model test is 80% or more, running once practice or a test has begun
  const pctOf = (ch) => { const r = res[ch.bank] || {}; return r.best != null ? r.best : r.practiced ? 5 : 0; };
  const stateOf = (ch) => { const r = res[ch.bank] || {}; return r.best >= 80 ? 'done' : r.best != null || r.practiced ? 'run' : 'left'; };
  const hue = HUES[i % HUES.length];
  const total = chs.reduce((sum, ch) => sum + count(ch), 0);
  const done = chs.filter((ch) => stateOf(ch) === 'done').length;
  const tried = chs.filter((ch) => res[ch.bank] && res[ch.bank].best != null);
  const avg = tried.length ? Math.round(tried.reduce((sum, ch) => sum + res[ch.bank].best, 0) / tried.length) : null;
  const pct = chs.length ? chs.reduce((sum, ch) => sum + pctOf(ch), 0) / chs.length : 0;
  const next = chs.find((ch) => stateOf(ch) === 'run' && D.open(ch.bank)) || chs.find((ch) => stateOf(ch) === 'left' && D.open(ch.bank));
  const row = (ch) => {
    const st = stateOf(ch); const lk = !D.open(ch.bank); const r = res[ch.bank] || {};
    const tag = lk ? `${ic('lock')} কোর্সে` : st === 'run' ? `চলছে${r.best != null ? ` · ${toBn(Math.round(r.best))}%` : ''}` : STATE_TAG[st];
    return `<button type="button" class="sx-row ${st} ${lk ? 'locked' : ''}" data-ch="${esc(ch.bank)}" data-st="${st}">
      <span class="sx-dot">${st === 'done' ? ic('check') : toBn(ch.no)}</span>
      <span class="sx-body"><span class="sx-name">${esc(ch.name)}${!D.owned && !lk ? ' <span class="ac-free">ফ্রি</span>' : ''}</span>
        <span class="sx-meta">${count(ch) ? `<span>${toBn(count(ch))}টি MCQ</span>` : '<span>প্রশ্ন আসছে</span>'}${notes[ch.key] ? `<span>${ic('book')} নোট</span>` : ''}${r.best != null ? `<span>সেরা টেস্ট ${toBn(Math.round(r.best))}%</span>` : ''}</span>
        <span class="sx-bar"><i style="width:${Math.round(pctOf(ch))}%"></i></span></span>
      <span class="sx-tag">${tag}</span></button>`;
  };
  set(`<div class="ac">${buyBar(D)}
    <button class="ac-back" id="acBack">${ic('back')} ধাপগুলোতে ফিরে যাও</button>
    <section class="sx-hero" style="--h:${hue}">
      <div class="sx-top"><span class="sx-ico">${esc(monogram(x.name || '?'))}</span>
        <div class="grow"><h2>${esc(x.name)}</h2><p>${toBn(chs.length)}টি অধ্যায় · ${toBn(total)}টি MCQ</p></div>
        <div class="pct-ring light" style="--p:${pct}"><b>${toBn(Math.round(pct))}%</b></div></div>
      <div class="sx-stats"><span><b>${toBn(done)}/${toBn(chs.length)}</b>অধ্যায় শেষ</span><span><b>${toBn(tried.length)}</b>টেস্ট দিয়েছ</span><span><b>${avg != null ? `${toBn(avg)}%` : '—'}</b>গড় নম্বর</span></div>
      ${next ? `<button type="button" class="sx-go" data-ch="${esc(next.bank)}"><span class="grow"><small>${stateOf(next) === 'run' ? 'যেখানে থেমেছিলে' : 'এখান থেকে শুরু করো'}</small><b>অধ্যায় ${toBn(next.no)}: ${esc(next.name)}</b></span><span class="sx-go-btn">${stateOf(next) === 'run' ? 'চালিয়ে যাও' : 'শুরু করো'} ${ic('next')}</span></button>` : ''}
    </section>
    <div class="sx-listhead"><h3>অধ্যায়গুলো</h3>${chs.length > 3 ? '<div class="st-filter"><button type="button" data-f="all" class="on">সব</button><button type="button" data-f="run">চলছে</button><button type="button" data-f="left">শুরু হয়নি</button><button type="button" data-f="done">শেষ</button></div>' : ''}</div>
    <p class="sx-legend"><span class="lg done"></span>শেষ <span class="lg run"></span>চলছে <span class="lg left"></span>শুরু হয়নি</p>
    ${x.books.length > 1 ? x.books.map((bk) => `<h4 class="ac-bookname">${esc(bk.name)}</h4><div class="sx-path" style="--h:${hue}">${chs.filter((ch) => ch.book === bk.name).map(row).join('')}</div>`).join('') : `<div class="sx-path" style="--h:${hue}">${chs.map(row).join('')}</div>`}
  </div>`);
  $('#acBack').onclick = () => go(c);
  $$('[data-f]', C.root).forEach((bt) => bt.onclick = () => {
    $$('[data-f]', C.root).forEach((y) => y.classList.toggle('on', y === bt));
    $$('.sx-row[data-st]', C.root).forEach((r) => { r.hidden = bt.dataset.f !== 'all' && r.dataset.st !== bt.dataset.f; });
  });
  $$('[data-ch]', C.root).forEach((bt) => bt.onclick = () => {
    const ch = chs.find((y) => y.bank === bt.dataset.ch);
    if (!ch) return;
    if (!D.open(ch.bank)) return locked(D);
    // the three ways to study a chapter
    const md = modal(`<h2>${esc(ch.name)}</h2><p class="muted small">${esc(x.name)} · অধ্যায় ${toBn(ch.no)}${count(ch) ? ` · ${toBn(count(ch))}টি MCQ` : ''}</p>
      <div class="ac-sheet">
        <button class="ac-pill p" data-go="p">${icon('practice')} প্র্যাকটিস<small>উত্তর সাথে সাথে</small></button>
        <button class="ac-pill m" data-go="m">${icon('exam')} মডেল টেস্ট<small>সময় ধরে, প্রশ্ন এলোমেলো</small></button>
        <button class="ac-pill n${notes[ch.key] ? '' : ' off'}" data-go="n">${icon('book')} নোট<small>${notes[ch.key] ? 'দেখো ও নামাও' : 'শিগগিরই আসছে'}</small></button>
      </div>`);
    $$('[data-go]', md.el).forEach((g) => g.onclick = () => {
      md.close();
      if (g.dataset.go === 'n') return noteKey(notes[ch.key]) ? go(c, `x~n~${noteKey(notes[ch.key])}~s${i}`) : openNote(notes[ch.key], ch.name);
      go(c, `x~${g.dataset.go}~${ch.bank}~s${i}`);
    });
  });
  bindBuy(D);
}

// a chapter's note: a Google Drive (or any) PDF link, shown inside the page and downloadable
function openNote(url, title) {
  if (!url) return toast('এই অধ্যায়ের নোট শিগগিরই যোগ হচ্ছে', 'bad');
  const id = (String(url).match(/\/d\/([\w-]{20,})/) || String(url).match(/[?&]id=([\w-]{20,})/) || [])[1];
  const view = id ? `https://drive.google.com/file/d/${id}/preview` : url;
  const down = id ? `https://drive.google.com/uc?export=download&id=${id}` : url;
  modal(`<h2>${icon('book')} ${esc(title)} — নোট</h2>
    <iframe class="ac-pdf" src="${esc(view)}" title="নোট" loading="lazy" allow="autoplay"></iframe>
    <div class="row"><a class="btn ok" href="${esc(down)}" target="_blank" rel="noopener">${ic('download')} নোট নামাও</a><a class="btn ghost" href="${esc(url)}" target="_blank" rel="noopener">${ic('eye')} বড় করে খোলো</a></div>`);
}

// ---------- practice and timed tests ----------
async function runner(D, mode, key, from) {
  const { c, adm, rules, subjects } = D;
  const back = () => go(c, from && from.startsWith('s') ? from : '');
  const entry = [...(adm.bank || []), ...(adm.tests || [])].find((t) => t.key === key);
  const ch = subjects.flatMap((x) => x.books.flatMap((b) => b.chapters)).find((y) => y.bank === key);
  const noteOf = subjects.flatMap((x) => x.books.flatMap((b) => b.chapters)).find((y) => noteKey((adm.notes || {})[y.key]) === key);
  const title = entry ? entry.title : ch ? ch.name : noteOf ? noteOf.name : 'প্রশ্ন';
  if (!D.open(key)) return locked(D);
  set('<div class="spinner"></div>');
  let all = [];
  try {
    // the English copy when the student chose English Version (the Bangla one if that copy is not there yet)
    const k = vk(c, key);
    if (k !== key) { try { await ensureOpen(k); all = (await C.S.getQuestions(k)).map((q) => (q && q.opts ? { ...q, lang: 'en' } : q)); } catch { all = []; } }
    if (!all.length) { await ensureOpen(key); all = await C.S.getQuestions(key); }
  } catch (e) { set(`<div class="ac"><div class="card">${esc(e.message || 'প্রশ্ন আনা যায়নি')}</div><button class="btn" id="acBack">${ic('back')} ফিরে যাও</button></div>`); $('#acBack').onclick = back; return; }
  if (mode === 'n') return notePage(title, all.filter((x) => x && x.note), back, all.filter((x) => x && x.pdf).sort((a, b) => (a.part || 0) - (b.part || 0)));
  all = all.filter((q) => q && Array.isArray(q.opts) && q.opts.length && q.ans >= 0);
  if (!all.length) { set(`<div class="ac"><div class="card ac-empty-big">${icon('bulb')}<b>${esc(title)}</b><p>এখানে এখনো প্রশ্ন যোগ হয়নি। শিগগিরই আসছে।</p></div><button class="btn" id="acBack">${ic('back')} ফিরে যাও</button></div>`); $('#acBack').onclick = back; return; }
  if (mode === 'p') return practice(D, key, title, shuffle(all), back);
  // a chapter test: 25 shuffled questions (or all, if fewer); a past year or our model test: all of them
  const qs = entry ? (entry.shuffle === false ? all : shuffle(all)) : shuffle(all).slice(0, Math.min(25, all.length));
  const minutes = entry && entry.minutes > 0 ? entry.minutes : qs.length; // a minute a question unless the admin set the time
  return timedTest(D, key, title, qs, minutes, back);
}

// the note's own PDF, made by Word from our Word file (same look, Orbit watermark): kept in pieces of base64
const pdfUrl = (parts) => {
  const bin = atob(parts.map((p) => p.pdf).join(''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
};
function notePage(title, blocks, back, pdf = []) {
  if (!blocks.length && pdf.length) blocks = [{ note: '<p>নিচের বোতাম থেকে নোটের PDF খোলো।</p>' }];
  if (!blocks.length) { set(`<div class="ac"><div class="card ac-empty-big">${icon('book')}<b>${esc(title)}</b><p>এই অধ্যায়ের নোট শিগগিরই আসছে।</p></div><button class="btn" id="acBack">${ic('back')} ফিরে যাও</button></div>`); $('#acBack').onclick = back; return; }
  set(`<div class="ac ac-run">
    <div class="ac-runbar"><button class="ac-x" id="acBack" aria-label="ফিরে যাও">${ic('back')}</button><span class="grow"><b>${esc(title)}</b><small>অধ্যায়ের নোট · টাইপ ধরে তত্ত্ব আর সূত্র</small></span>${pdf.length ? `<button class="btn small ok" id="acPdf">${ic('eye')} PDF</button><button class="btn small ghost" id="acPdfDl" aria-label="PDF নামাও">${ic('download')}</button>` : `<button class="btn small ghost" id="acPrint">${ic('download')} PDF / প্রিন্ট</button>`}</div>
    ${pdf.length ? `<div class="ac-pdfnote">${icon('book')}<span><b>বইয়ের মতো নোট (PDF)</b><small>আমাদের Word ফাইলের হুবহু চেহারা — প্রিন্ট করেও পড়তে পারো</small></span><button class="btn small ok" id="acPdf2">খোলো</button></div>` : ''}
    <article class="ac-note" id="acNote">${blocks.map((b) => `<section class="ac-note-sec">${b.note}</section>`).join('')}</article></div>`);
  $('#acBack').onclick = back;
  if (pdf.length) {
    let url = '';
    const get = () => { try { url = url || pdfUrl(pdf); return url; } catch { toast('PDF খোলা যায়নি — আবার চেষ্টা করো', 'bad'); return ''; } };
    const open = () => { const u = get(); if (!u) return; const w = window.open(u, '_blank'); if (!w) location.href = u; };
    $('#acPdf').onclick = open; $('#acPdf2').onclick = open;
    $('#acPdfDl').onclick = () => { const u = get(); if (!u) return; const a = document.createElement('a'); a.href = u; a.download = `${title} — নোট (Orbit Academy).pdf`; document.body.appendChild(a); a.click(); a.remove(); };
    return;
  }
  $('#acPrint').onclick = () => {
    const w = window.open('', '_blank');
    if (!w) return toast('নতুন উইন্ডো খোলা যায়নি — ব্রাউজারে পপ-আপ চালু করো', 'bad');
    w.document.write(`<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${esc(title)} — নোট</title><style>body{font-family:'Noto Sans Bengali','Hind Siliguri',Kalpurush,sans-serif;font-size:13px;line-height:1.6;color:#111;margin:18px}h1{font-size:18px;margin:0 0 10px}h3.nt-type{font-size:15px;margin:16px 0 6px;padding:6px 10px;background:#ecebff;border-radius:6px}table.nt{border-collapse:collapse;width:100%;margin:6px 0}table.nt td{border:1px solid #bbb;padding:4px 6px;vertical-align:top}table.nt td p{margin:0}p{margin:4px 0}img{max-width:100%}@page{size:A4;margin:12mm}</style></head><body><h1>${esc(title)} — নোট (Orbit Academy)</h1>${$('#acNote').innerHTML}</body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 600);
  };
}

function practice(D, key, title, qs, back) {
  const { c } = D;
  const picks = qs.map(() => -1);
  let right = 0;
  saveRes(c, key, { practiced: true });
  const lay = stimLayout(qs);
  set(`<div class="ac ac-run">
    <div class="ac-runbar"><button class="ac-x" id="acBack" aria-label="ফিরে যাও">${ic('back')}</button><span class="grow"><b>${esc(title)}</b><small>প্র্যাকটিস · উত্তর দিলেই সঠিকটা দেখাবে</small></span><span class="ac-score" id="acSc">০/০</span></div>
    ${qs.map((q, i) => `<div class="ac-q" id="q${i}">${questionHtml(q, { number: i + 1, ...lay[i] })}</div>`).join('')}
    <button class="btn ok big" id="acDone" style="width:100%;margin:14px 0 30px">${ic('check')} শেষ করো</button></div>`);
  const score = () => { const n = picks.filter((p) => p >= 0).length; $('#acSc').textContent = `${toBn(right)}/${toBn(n)}`; };
  qs.forEach((q, i) => {
    const box = $(`#q${i}`);
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-opt]');
      if (!b || picks[i] >= 0) return;
      picks[i] = +b.dataset.opt;
      if (picks[i] === q.ans) right++;
      box.innerHTML = questionHtml(q, { number: i + 1, picked: picks[i], reveal: true, showExpl: true, ...lay[i] });
      score();
    });
  });
  $('#acBack').onclick = back;
  $('#acDone').onclick = () => { const n = picks.filter((p) => p >= 0).length; if (n) toast(`${toBn(n)}টির মধ্যে ${toBn(right)}টি সঠিক`, 'ok'); back(); };
}

function timedTest(D, key, title, qs, minutes, back) {
  const { c, rules } = D;
  const picks = qs.map(() => -1);
  const end = Date.now() + minutes * 60000;
  let timer = null;
  let over = false;
  const lay = stimLayout(qs);
  set(`<div class="ac ac-run">
    <div class="ac-runbar"><button class="ac-x" id="acBack" aria-label="ফিরে যাও">${ic('back')}</button><span class="grow"><b>${esc(title)}</b><small>${toBn(qs.length)}টি প্রশ্ন · প্রতিটায় ${num(rules.mark)}${rules.neg ? ` · ভুলে −${num(rules.neg)}` : ''}</small></span><span class="ac-timer" id="acTm">--:--</span></div>
    ${qs.map((q, i) => `<div class="ac-q" id="q${i}">${questionHtml(q, { number: i + 1, ...lay[i] })}</div>`).join('')}
    <div class="ac-submitbar"><span id="acAn">০/${toBn(qs.length)} উত্তর</span><button class="btn ok" id="acSub">${ic('check')} জমা দাও</button></div></div>`);
  const answered = () => picks.filter((p) => p >= 0).length;
  qs.forEach((q, i) => {
    const box = $(`#q${i}`);
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-opt]');
      if (!b || over) return;
      picks[i] = +b.dataset.opt;
      box.innerHTML = questionHtml(q, { number: i + 1, picked: picks[i], ...lay[i] });
      $('#acAn').textContent = `${toBn(answered())}/${toBn(qs.length)} উত্তর`;
    });
  });
  const tick = () => {
    const ms = Math.max(0, end - Date.now());
    const el = $('#acTm');
    if (!el) { clearInterval(timer); return; } // the student left the page
    el.textContent = `${toBn(String(Math.floor(ms / 60000)).padStart(2, '0'))}:${toBn(String(Math.floor((ms % 60000) / 1000)).padStart(2, '0'))}`;
    el.classList.toggle('low', ms < 60000);
    if (!ms) finish(true);
  };
  const finish = (timeUp) => {
    if (over) return;
    over = true; clearInterval(timer);
    let r = 0, w = 0;
    qs.forEach((q, i) => { if (picks[i] < 0) return; if (picks[i] === q.ans) r++; else w++; });
    const total = qs.length * rules.mark;
    const got = Math.max(0, r * rules.mark - w * (rules.neg || 0));
    const pct = total ? Math.round((got / total) * 1000) / 10 : 0;
    const prev = results(c)[key] || {};
    saveRes(c, key, { last: pct, best: Math.max(prev.best ?? -1, pct), tries: (prev.tries || 0) + 1 });
    set(`<div class="ac ac-run">
      <section class="ac-result"><span class="ac-kick">${timeUp ? 'সময় শেষ' : 'জমা হয়েছে'}</span><h1>${num(got)} <small>/ ${num(total)}</small></h1>
        <div class="ac-res-row"><span class="ok">${icon('check')} সঠিক ${toBn(r)}</span><span class="bad">ভুল ${toBn(w)}${rules.neg ? ` (−${num(w * rules.neg)})` : ''}</span><span>বাদ ${toBn(qs.length - r - w)}</span></div>
        <p>${pct >= 80 ? 'দারুণ! এভাবে চললে চান্স তোমার হাতের কাছে।' : pct >= 50 ? 'ভালো হয়েছে, ভুলগুলো দেখে আরেকবার দাও।' : 'ভয় নেই, নিচে প্রতিটার ব্যাখ্যা দেখে আবার চেষ্টা করো।'}</p>
        <div class="row" style="justify-content:center"><button class="btn ok" id="acAgain">${ic('refresh')} আবার দাও</button><button class="btn ghost" id="acBack">${ic('back')} ফিরে যাও</button></div></section>
      <h3 style="margin:18px 4px 8px">উত্তর ও ব্যাখ্যা</h3>
      ${qs.map((q, i) => `<div class="ac-q">${questionHtml(q, { number: i + 1, picked: picks[i], reveal: true, showExpl: true, ...lay[i] })}</div>`).join('')}</div>`);
    $('#acBack').onclick = back;
    $('#acAgain').onclick = () => timedTest(D, key, title, shuffle(qs), minutes, back);
  };
  $('#acSub').onclick = () => { if (answered() < qs.length && !confirm(`${toBn(qs.length - answered())}টি প্রশ্নের উত্তর দাওনি। এখনই জমা দেবে?`)) return; finish(false); };
  $('#acBack').onclick = () => { if (!answered() || confirm('টেস্ট ছেড়ে যাবে? উত্তরগুলো জমা হবে না।')) { over = true; clearInterval(timer); back(); } };
  tick(); timer = setInterval(tick, 1000);
}
