// Shapes of a course, shared by the student pages and the admin builder. Courses made before
// sections existed (a flat list of lessons) are read the same way.
export const LEVELS = { '': 'সব শ্রেণি', class6: 'ষষ্ঠ', class7: 'সপ্তম', class8: 'অষ্টম', class9: 'নবম', ssc: 'SSC', hsc: 'HSC', admission: 'ভর্তি প্রস্তুতি', skill: 'স্কিল ডেভেলপমেন্ট' };
export const GROUPS = { '': 'সব বিভাগ', science: 'বিজ্ঞান', humanities: 'মানবিক', business: 'ব্যবসায় শিক্ষা' };
export const CTYPES = { recorded: 'রেকর্ডেড', live: 'লাইভ ব্যাচ', mixed: 'লাইভ + রেকর্ডেড', bundle: 'কম্বো প্যাকেজ' };

const lid = (x, i, j) => x.id || `l${i}_${j}`;
// courseContent/{id} -> [{ t, lessons: [...] }]
export function sectionsOf(content) {
  const src = content && content.sections ? content.sections : content && content.lessons ? [{ t: '', lessons: content.lessons }] : [];
  return src.map((s, i) => ({ t: s.t || '', ...(s.open ? { open: s.open } : {}), lessons: (s.lessons || []).map((l, j) => ({ ...l, id: lid(l, i, j) })) }));
}
// courses/{id}.outline (public: names only; videos only for free preview lessons)
export function outlineOf(c) {
  const o = (c && c.outline) || [];
  if (!o.length) return [];
  if (typeof o[0] === 'string') return [{ t: '', lessons: o.map((t, i) => ({ id: `l0_${i}`, title: t })) }];
  return o.map((s) => ({ t: s.s || '', lessons: (s.l || []).map((x) => ({ id: x.id, title: x.t, dur: x.d, free: x.free, video: x.v, hasQuiz: x.q, hasPdf: x.p, hasTask: x.a, pdfUrl: x.f, quiz: x.z, x: x.x, b: x.b, n: x.n })) }));
}
export const publicOutline = (secs) => secs.map((s) => ({ s: s.t, l: s.lessons.map((l) => ({ id: l.id, t: l.title, d: l.dur || 0, free: !!l.free, q: !!((l.quiz || []).length || l.qcount), ...(l.chapterExam || l.examOnly ? { x: 1 } : {}), ...(l.qpool ? { b: 1, n: l.qcount || 0 } : {}), p: !!l.pdf, a: !!l.task, ...(l.free && l.video ? { v: l.video } : {}), ...(l.free && l.pdf ? { f: l.pdf } : {}), ...(l.free && (l.quiz || []).length ? { z: l.quiz.slice(0, 10) } : {}) })) }));
export const flat = (secs) => secs.flatMap((s) => s.lessons);
// a lesson that is only an exam (a chapter's full exam or a model test) is not a class
export const isExamOnly = (l) => !!(l && (l.x || l.chapterExam || l.examOnly || /(?:c\d+full|c\d+bank|mt\d+)$/.test(l.id || '')));
export const classCount = (all) => all.filter((l) => !isExamOnly(l)).length;

// price right now: the offer price while its deadline has not passed
// a flash sale for each student: flashPrice for flashHours from the moment they first opened the course
// (kept on this phone, and in flashSeen/{courseId}_{uid} for the database rule that checks the price)
export const flashKey = (c) => `orbit_flash_${c.id}`;
export const flashStart = (c) => { try { return Number(localStorage.getItem(flashKey(c))) || 0; } catch { return 0; } };
export const flashEnd = (c) => (c && c.flashPrice > 0 ? (flashStart(c) || Date.now()) + (c.flashHours || 48) * 3600000 : 0);
export const flashOn = (c) => !!(c && c.flashPrice > 0 && c.flashPrice < (c.price || 0) && Date.now() < flashEnd(c));
export const priceNow = (c) => (flashOn(c) ? c.flashPrice : c.salePrice > 0 && c.saleUntil > Date.now() && c.salePrice < c.price ? c.salePrice : c.price || 0);
export const oldPrice = (c) => { const p = priceNow(c); return Math.max(c.mrp || 0, c.price || 0) > p ? Math.max(c.mrp || 0, c.price || 0) : 0; };
export const couponId = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);

// quiz questions pasted as text blocks, or as rows copied from Excel (question, 4 options, answer, explanation)
const LET = { ক: 0, খ: 1, গ: 2, ঘ: 3, a: 0, b: 1, c: 2, d: 3, 1: 0, 2: 1, 3: 2, 4: 3, '১': 0, '২': 1, '৩': 2, '৪': 3 };
const ansNo = (s) => LET[String(s || '').trim().replace(/[).।]/g, '').toLowerCase()];
export function parseQuiz(text) {
  const out = []; const bad = [];
  const rows = String(text || '').replace(/\r/g, '');
  const blocks = rows.includes('\t') ? rows.split('\n').filter((x) => x.trim()) : rows.split(/\n\s*\n/).filter((x) => x.trim());
  for (const b of blocks) {
    let q = ''; let o = []; let a; let e = '';
    if (b.includes('\t')) { const c = b.split('\t').map((x) => x.trim()); [q] = c; o = c.slice(1, 5); a = ansNo(c[5]); e = c[6] || ''; }
    else for (const line of b.split('\n').map((x) => x.trim()).filter(Boolean)) {
      let m;
      if ((m = line.match(/^(?:উত্তর|ans(?:wer)?)\s*[:ঃ=-]\s*(.+)$/i))) a = ansNo(m[1]);
      else if ((m = line.match(/^(?:ব্যাখ্যা|exp(?:lanation)?)\s*[:ঃ=-]\s*(.+)$/i))) e = m[1];
      else if ((m = line.match(/^(?:\(?([কখগঘa-dA-D])[).।])\s*(.+)$/))) o.push(m[2]);
      else if (o.length) o[o.length - 1] += ` ${line}`;
      else q += (q ? '\n' : '') + line.replace(/^[০-৯\d]+[.)।]\s*/, '');
    }
    if (q && o.length === 4 && o.every(Boolean) && a >= 0) out.push({ q, o, a, e }); else bad.push(b.split('\n')[0].slice(0, 40));
  }
  return { list: out, bad };
}
export const quizText = (list) => (list || []).map((x) => `${x.q}\n${x.o.map((o, i) => `${'কখগঘ'[i]}) ${o}`).join('\n')}\nউত্তর: ${'কখগঘ'[x.a]}${x.e ? `\nব্যাখ্যা: ${x.e}` : ''}`).join('\n\n');

// Big question sets (a full admission model test, often with pictures) do not fit in the one course
// document, so they are kept in extra courseContent documents "<course>~<lesson>~<n>" that carry
// the same keys: whoever may open the course may open them (no new database rule).
const QDOC_LIMIT = 700000; // characters per extra document (a document holds up to ~1 MB)
export async function loadQuizDocs(S, secs) {
  const jobs = [];
  for (const s of secs) for (const l of s.lessons) {
    if (!(l.qdoc || []).length) continue;
    jobs.push(Promise.all(l.qdoc.map((id) => S.getOne('courseContent', id).catch(() => null)))
      .then((docs) => { l.quiz = docs.flatMap((d) => (d && d.quiz) || []); }));
  }
  await Promise.all(jobs);
  return secs;
}
// For saving: lessons whose questions are big move them out; returns the extra documents to write
export function splitQuizDocs(courseId, secs, keys) {
  const docs = [];
  for (const s of secs) for (const l of s.lessons) {
    const quiz = l.quiz || [];
    const size = JSON.stringify(quiz).length;
    if (!quiz.length || size < 60000) { delete l.qdoc; delete l.qcount; continue; }
    const parts = []; let cur = []; let len = 0;
    for (const q of quiz) { const n = JSON.stringify(q).length; if (cur.length && len + n > QDOC_LIMIT) { parts.push(cur); cur = []; len = 0; } cur.push(q); len += n; }
    if (cur.length) parts.push(cur);
    l.qdoc = parts.map((_, i) => `${courseId}~${l.id}~${i}`);
    l.qcount = quiz.length;
    parts.forEach((p, i) => docs.push({ id: l.qdoc[i], data: { keys, quiz: p } }));
    l.quiz = [];
  }
  return docs;
}

// the wallet key a course is bought under: once (course_ID), or monthly, one key per Bangladesh month
// (course_ID_m2026-12 — the database rule builds the same key, js months are 0-based, its are 1-based)
export const bdMonth = (t = Date.now()) => { const d = new Date(t + 216e5); return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`; };
export const courseRef = (c) => (c.billing === 'monthly' ? `course_${c.id}_m${bdMonth()}` : `course_${c.id}`);
// an admission course closes some days after its exam (accessUntil, set by the admin)
export const courseOver = (c) => !!(c.accessUntil && Date.now() >= c.accessUntil);
export const billingText = (c) => (c.billing === 'monthly' ? 'প্রতি মাসে' : 'এককালীন');

// a certificate only for skill courses: academic (class, SSC, HSC) and admission courses never give one
export const certOf = (c) => !!(c && c.certificate) && !/^(ssc|hsc|admission|jsc|psc|class\d*)$/i.test(String((c && c.level) || ''));
