// Shared by the admission course page (adm-course.js) and the admin (admin-admission.js):
// a unit's exam rules and subjects, read from its marks table, and each subject's chapters.
import { chapterKey } from './curriculum.js';
import { bankKey } from './config.js';
export const BNUM = (x) => Number(String(x || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[^\d.]/g, '')) || 0;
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
export const SUBJECT_MAP = [
  [/উদ্ভিদ/, ['biology1']], [/প্রাণী/, ['biology2']], [/জীব/, ['biology1', 'biology2']],
  [/পদার্থ/, ['physics1', 'physics2']], [/রসায়ন/, ['chemistry1', 'chemistry2']],
  [/^(উচ্চতর )?গণিত$/, ['hmath1', 'hmath2']], [/আইসিটি|তথ্য ও যোগাযোগ/i, ['ict']],
  [/হিসাববিজ্ঞান/, ['accounting1', 'accounting2']], [/ব্যবস্থাপনা|ব্যবসায় সংগঠন/, ['management1', 'management2']],
  [/ফিন্যান্স/, ['finance1', 'finance2']], [/মার্কেটিং|বিপণন/, ['marketing1', 'marketing2']],
  [/অর্থনীতি/, ['economics1', 'economics2']], [/^বাংলা$/, ['bangla1', 'bangla2']],
];
export const TOPICS = [
  [/ইংরেজি|english/i, ['Grammar — Parts of Speech, Tense', 'Grammar — Voice, Narration, Sentence Correction', 'Vocabulary — Synonym, Antonym, Idioms', 'Reading Comprehension']],
  [/সাধারণ জ্ঞান|সাম্প্রতিক|general knowledge/i, ['বাংলাদেশ বিষয়াবলি', 'আন্তর্জাতিক বিষয়াবলি', 'সাম্প্রতিক ঘটনা']],
  [/সাধারণ গণিত|mathematical|aptitude/i, ['পাটিগণিত', 'বীজগণিত', 'জ্যামিতি ও পরিমিতি']],
  [/যৌক্তিক|বুদ্ধিমত্তা|IQ|মানসিক দক্ষতা|বিশ্লেষণ/i, ['সংখ্যা ও অক্ষরের ধারা', 'যুক্তি ও সিদ্ধান্ত', 'বিন্যাস, সম্পর্ক ও দিক']],
];
export const unitSubjectNames = (e) => {
  const rows = ((e.tables || [])[0] || {}).rows || [];
  return [...new Set(rows.map((r) => String((r.c || r)[0] || '').trim()).filter((s) => s && !/^(MCQ )?মোট|শাখা$|^লিখিত|^MCQ$|^বিষয়|^Subject$/i.test(s)))];
};

// one unit's subjects for its course: HSC books (chapters from the curriculum, questions from each
// chapter's university-admission bank) or, for English/GK/IQ, topics with a bank of the course's own
export function admSubjects(e, cur, cid) {
  const subs = (((cur && cur.levels && cur.levels.hsc) || {}).subjects) || [];
  const out = [];
  unitSubjectNames(e).forEach((name, si) => {
    const map = SUBJECT_MAP.find(([re]) => re.test(name));
    const books = map ? map[1].map((id) => subs.find((s) => s.id === id)).filter(Boolean) : [];
    if (books.length) {
      out.push({ name, books: books.map((b) => ({ id: b.id, name: b.name, chapters: (b.chapters || []).map((c) => { const key = chapterKey('hsc', b.id, c.id); return { key, bank: bankKey(key, 'varsity'), name: c.name }; }) })) });
    } else {
      const tp = TOPICS.find(([re]) => re.test(name));
      out.push({ name, books: [{ id: `t${si}`, name, chapters: (tp ? tp[1] : [name]).map((t, ti) => ({ key: `adm-${cid}-tp-${si}-${ti}`, bank: `adm-${cid}-tp-${si}-${ti}`, name: t })) }] });
    }
  });
  return out;
}
