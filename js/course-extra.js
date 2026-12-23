// Extras inside the classroom: the mistake book and the study plan with calendar reminders.
import { $, esc, toBn, toast, modal, fmtDate, ic } from './ui.js';
import { flat } from './course-data.js';

// Typed questions may hold maths between dollar signs, e.g. $\frac{a}{b}$ or $x^2+1$.
// KaTeX turns it into MathML (the same kind the app's question bank already uses); it loads
// only when a question has a formula, and until then the text shows as typed.
let katexP = null;
export const loadKatex = () => {
  if (window.katex) return Promise.resolve(true);
  if (!katexP) {
    katexP = new Promise((ok) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.js';
      s.onload = () => ok(!!window.katex);
      s.onerror = () => ok(false);
      document.head.appendChild(s);
    });
  }
  return katexP;
};
export const hasTex = (qs) => (qs || []).some((q) => !q.h && /\$[^$]+\$/.test(`${q.q}|${(q.o || []).join('|')}|${q.e || ''}`));
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
export const tex = (s) => (!window.katex ? s : s.replace(/\$\$([^$]+)\$\$|\$([^$\n]+)\$/g, (m, a, b) => {
  try { return window.katex.renderToString(unesc(a || b), { output: 'mathml', throwOnError: false, displayMode: !!a }); } catch { return m; }
}));

// a quiz question: plain text typed by the team, or ready HTML copied from the app's question bank
export const qText = (q) => (q.h ? `${q.s ? `<div class="stim">${q.s}</div>` : ''}${q.q}` : tex(esc(q.q)));
export const qOpt = (q, j) => (q.h ? q.o[j] : tex(esc(q.o[j])));
export const qExpl = (q) => (q.h ? q.e : tex(esc(q.e)));
const L = 'কখগঘ';
// which question it was, so it can be found again even after the course is edited
export const qKey = (lid, q) => { let h = 0; for (const ch of `${q.q}|${q.o.join('|')}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return `${lid}_${h.toString(36)}`; };

export function wrongList(secs, pg) {
  return flat(secs).flatMap((l) => (l.quiz || []).map((q) => ({ l, q, k: qKey(l.id, q) }))).filter((x) => pg.wrong && pg.wrong[x.k]);
}
// one wrong question at a time: a right answer takes it out of the book
export function mistakeBook(el, secs, pg, save, back) {
  const list = wrongList(secs, pg);
  let i = 0; let fixed = 0;
  const step = () => {
    if (i >= list.length) { el.innerHTML = `<div class="card qres"><h2>${fixed === list.length ? 'সব ভুল শুধরে গেছে!' : `${toBn(fixed)}টি শুধরেছ`}</h2><p>বাকি ${toBn(list.length - fixed)}টি ভুল খাতায় থাকল।</p><button class="btn" id="mbk">ফিরে যাও</button></div>`; $('#mbk', el).onclick = back; return; }
    const { l, q, k } = list[i];
    el.innerHTML = `<div class="card"><p class="small muted">📕 ${toBn(i + 1)}/${toBn(list.length)} · ${esc(l.title)}</p><div class="pre">${qText(q)}</div>${q.o.map((_, j) => `<button class="qopt wide" data-j="${j}">${L[j]}) ${qOpt(q, j)}</button>`).join('')}<div id="mx"></div></div>`;
    el.querySelectorAll('[data-j]').forEach((b) => b.onclick = () => {
      if ($('#mn', el)) return;
      const ok = +b.dataset.j === q.a;
      b.classList.add(ok ? 'right' : 'wrong'); el.querySelector(`[data-j="${q.a}"]`).classList.add('right');
      if (ok) { delete pg.wrong[k]; fixed++; save(); }
      $('#mx', el).innerHTML = `${q.e ? `<div class="small ex">💡 ${qExpl(q)}</div>` : ''}<button class="btn" id="mn">পরেরটা</button>`;
      $('#mn', el).onclick = () => { i++; step(); };
    });
  };
  step();
}

// ---------- study plan ----------
const day0 = (t) => { const ms = new Date(t).getTime(); return ms - ((ms + 216e5) % 864e5); }; // Bangladesh midnight
export function todayPlan(secs, pg) {
  if (!pg.plan || !pg.plan.end) return null;
  const all = flat(secs); const left = all.filter((l) => !pg.done[l.id]);
  const days = Math.max(1, Math.round((day0(pg.plan.end) - day0(Date.now())) / 86400000) + 1);
  const per = Math.ceil(left.length / days);
  const doneToday = all.filter((l) => pg.done[l.id] >= day0(Date.now())).length;
  // where an even pace from the start day would be today
  const total = Math.max(1, Math.round((day0(pg.plan.end) - day0(pg.plan.start)) / 86400000) + 1);
  const gone = Math.max(0, Math.round((day0(Date.now()) - day0(pg.plan.start)) / 86400000));
  const behind = Math.max(0, Math.floor((all.length * gone) / total) - (all.length - left.length));
  return { per, days, left, next: left.slice(0, Math.max(0, per - doneToday)), doneToday, behind, over: day0(pg.plan.end) < day0(Date.now()) };
}
export function planCard(secs, pg) {
  const p = todayPlan(secs, pg);
  if (!p) return `<div class="card plan-c"><div class="row-between"><span>কবের মধ্যে কোর্স শেষ করতে চাও? দিনে কতটা পড়বে হিসাব করে দেব।</span><button class="btn small" data-plan="1">প্ল্যান বানাও</button></div></div>`;
  if (!p.left.length) return '';
  return `<div class="card plan-c"><div class="row-between"><b>আজকের পড়া</b><span class="small muted">${p.over ? 'সময় পার হয়ে গেছে' : `${toBn(p.days)} দিন বাকি · দিনে ${toBn(p.per)}টি`}</span></div>
    ${p.behind > 0 ? `<p class="small bad-text">তুমি ${toBn(p.behind)}টি লেসন পিছিয়ে — আজ একটু বেশি পড়ো, ধরে ফেলবে!</p>` : ''}
    ${p.next.length ? p.next.slice(0, 5).map((l) => `<button class="lesson open lrow" data-l="${esc(l.id)}"><span class="no">${ic('play')}</span><span class="grow">${esc(l.title)}</span>${ic('next')}</button>`).join('') : `<p class="ok-text">আজকের ${toBn(p.doneToday)}টি শেষ। দারুণ!</p>`}
    <div class="row"><button class="btn small ghost" data-plan="1">তারিখ বদলাও</button><button class="btn small ghost" data-ics="1">ক্যালেন্ডারে রিমাইন্ডার</button></div></div>`;
}
export function askPlan(secs, pg, save, done) {
  const min = new Date(Date.now() + 86400000 + 216e5).toISOString().slice(0, 10);
  const md = modal(`<h2>পড়ার প্ল্যান</h2><label class="field"><span>কোন তারিখের মধ্যে শেষ করবে?</span><input type="date" id="pd" min="${min}" value="${pg.plan && pg.plan.end ? new Date(pg.plan.end).toISOString().slice(0, 10) : new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10)}"></label><p class="small muted">${toBn(flat(secs).filter((l) => !pg.done[l.id]).length)}টি লেসন বাকি।</p><div class="row-end"><button class="btn" id="pgo">ঠিক আছে</button></div>`);
  $('#pgo', md.el).onclick = () => {
    const end = new Date(`${$('#pd', md.el).value}T23:59:59+06:00`).getTime(); // end of that day in Bangladesh
    if (!end || end < Date.now()) return toast('সামনের একটা তারিখ দাও', 'bad');
    pg.plan = { start: Date.now(), end }; save(); md.close(); done(); return null;
  };
}
// a calendar file: a daily study reminder at 8 pm until the target day, and every coming live class
export function calendarFile(c, live, pg) {
  const z = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const clean = (s) => String(s).replace(/[,;\\\n]/g, ' ');
  const url = `${location.origin}${location.pathname}#/course/${c.id}`;
  const ev = (uid, start, mins, title, extra = []) => ['BEGIN:VEVENT', `UID:${uid}@orbit-academy`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(start)}`, `DTEND:${z(start + mins * 60000)}`, `SUMMARY:${clean(title)}`, `DESCRIPTION:${url}`, ...extra, 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', `DESCRIPTION:${clean(title)}`, 'END:VALARM', 'END:VEVENT'];
  const rows = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Orbit Academy//Course//BN'];
  if (pg.plan && pg.plan.end > Date.now()) { const at = new Date((Date.now() - ((Date.now() + 216e5) % 864e5)) + 14 * 3600000); /* 8 pm in Bangladesh */ rows.push(...ev(`${c.id}-study`, at.getTime(), 45, `পড়ার সময়: ${c.title}`, [`RRULE:FREQ=DAILY;UNTIL=${z(pg.plan.end + 86400000)}`])); }
  for (const l of (live || []).filter((x) => x.at > Date.now())) rows.push(...ev(`${c.id}-${l.at}`, l.at, 60, `লাইভ ক্লাস: ${l.title}`));
  rows.push('END:VCALENDAR');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  a.download = 'orbit-course.ics'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(`ফাইলটা খুললে ক্যালেন্ডারে রিমাইন্ডার বসে যাবে (${fmtDate(Date.now())})`, 'ok');
}

// lessons that are not open yet: the section's date, or (if the course asks) the last quiz not passed
export function lockedMap(c, secs, pg) {
  const out = {}; let block = '';
  for (const s of secs) {
    for (const l of s.lessons) {
      if (s.open > Date.now()) out[l.id] = `${fmtDate(s.open)} থেকে খুলবে`;
      else if (block && !pg.done[l.id]) out[l.id] = `আগে "${block}" পাস করো`;
      if (c.gate === 'quiz' && (l.quiz || []).length && !block) { const r = pg.quiz[l.id]; if (!r || r.s / r.n < 0.4) block = l.title; }
    }
  }
  return out;
}
// "0:00 ভূমিকা" lines -> [{ t: seconds, x: name }]
export const topicsOf = (text) => String(text || '').split('\n').map((line) => { const m = line.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})\s*[-–]?\s*(.+)$/); return m ? { t: (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3], x: m[4] } : null; }).filter(Boolean);
