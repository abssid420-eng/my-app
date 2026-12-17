// মক পরীক্ষা: the board questions of one year (and, if wanted, one board) of a subject, taken against the clock.
import { $, $$, esc, toBn, toast, confirmBox, once, ic, icon, fmtTime, questionHtml } from './ui.js';
import { sourcesOf } from './sources.js';

const SIZE = 25; // questions; one minute each
const toLatin = (s) => String(s).replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
const yearOf = (n) => (n.length === 4 ? +n : +n <= 60 ? 2000 + +n : 1900 + +n);

// "দি. বো. ২৬, ২৫; ম. বো. ২৫" → [{board:'দি', year:2026}, {board:'দি', year:2025}, {board:'ম', year:2025}]
export function boardYears(tags) {
  const out = [];
  let board = '';
  for (const part of String(tags || '').replace(/[[\]]/g, '').split(/[;।]/)) {
    const m = part.match(/^\s*(.*?)\s*\.?\s*(?:বো\.|বোর্ড|\bBoard\b)/i);
    if (m) board = m[1].replace(/\.$/, '').trim();
    if (!board) continue;
    for (const n of toLatin(part).match(/\b(?:19|20)?\d{2}\b/g) || []) out.push({ board, year: yearOf(n) });
  }
  return out;
}

// "ঢা" → "ঢা. বো.", a whole word stays a word; "সকল" means one paper set by all boards together
const boardName = (b) => (b === 'সকল' ? 'সম্মিলিত বোর্ড' : b.length > 3 ? `${b} বোর্ড` : `${b}. বো.`);
let pick = { subject: '', year: 0, board: '' };

export async function renderMock(root, { subjects, getQs, access, answer }) {
  // subjects: [{ name, keys }]
  if (!subjects.length) { root.innerHTML = '<div class="card empty-state">এখনো কোনো অধ্যায় যোগ হয়নি।</div>'; return; }
  if (!subjects.some((s) => s.name === pick.subject)) pick = { subject: subjects[0].name, year: 0, board: '' };
  root.innerHTML = '<div class="spinner"></div>';
  const bank = [];
  for (const key of subjects.find((s) => s.name === pick.subject).keys) {
    if (!access(key)) continue;
    try { for (const q of await getQs(key)) if (q.opts && q.opts.length >= 2 && sourcesOf(q.tags).board) bank.push({ key, q, from: boardYears(q.tags) }); } catch { /* a chapter that cannot be read is left out */ }
  }
  if (!location.hash.startsWith('#/mock')) return;
  const years = [...new Set(bank.flatMap((x) => [...sourcesOf(x.q.tags).years]))].sort((a, b) => b - a);
  if (!years.includes(pick.year)) pick.year = years[0] || 0;
  const inYear = bank.filter((x) => sourcesOf(x.q.tags).years.has(pick.year));
  const boards = [...new Set(inYear.flatMap((x) => x.from.filter((f) => f.year === pick.year).map((f) => f.board)))].sort((a, b) => a.localeCompare(b, 'bn'));
  if (!boards.includes(pick.board)) pick.board = '';
  const set = pick.board ? inYear.filter((x) => x.from.some((f) => f.year === pick.year && f.board === pick.board)) : inYear;
  const n = Math.min(SIZE, set.length);
  const pills = (items, on, attr) => `<div class="pills days">${items.map(([v, label]) => `<button type="button" data-${attr}="${esc(v)}" class="${String(v) === String(on) ? 'on' : ''}">${esc(label)}</button>`).join('')}</div>`;
  root.innerHTML = `<section class="plan-hero"><p>বোর্ডের আসল প্রশ্ন, ঘড়ি ধরে</p><h1>মক পরীক্ষা</h1></section>
    <div class="card"><h3>বিষয়</h3>${pills(subjects.map((s) => [s.name, s.name]), pick.subject, 'sub')}</div>
    ${years.length ? `<div class="card"><h3>কোন সাল?</h3>${pills(years.map((y) => [y, toBn(y)]), pick.year, 'year')}</div>
      <div class="card"><h3>কোন বোর্ড?</h3>${pills([['', 'সব বোর্ড'], ...boards.map((b) => [b, boardName(b)])], pick.board, 'board')}</div>
      <button type="button" class="btn block big" id="mkGo" ${n ? '' : 'disabled'}>${ic('play')} ${toBn(n)}টি প্রশ্ন, ${toBn(n)} মিনিট — শুরু করো</button>`
    : '<div class="card muted">এই বিষয়ের খোলা অধ্যায়গুলোতে বোর্ড প্রশ্ন পাওয়া যায়নি।</div>'}`;
  const again = () => renderMock(root, { subjects, getQs, access, answer });
  $$('[data-sub]', root).forEach((b) => { b.onclick = () => { pick = { subject: b.dataset.sub, year: 0, board: '' }; again(); }; });
  $$('[data-year]', root).forEach((b) => { b.onclick = () => { pick.year = +b.dataset.year; again(); }; });
  $$('[data-board]', root).forEach((b) => { b.onclick = () => { pick.board = b.dataset.board; again(); }; });
  const go = $('#mkGo');
  if (go) go.onclick = () => run(root, set.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]), `${pick.subject} · ${toBn(pick.year)}${pick.board ? ` · ${boardName(pick.board)}` : ''}`, { answer, again });
}

function run(root, items, title, { answer, again }) {
  const picks = Array(items.length).fill(-1);
  const t0 = Date.now();
  const end = t0 + items.length * 60000;
  let over = false;
  root.innerHTML = `<div class="runbar"><span class="timer" id="mkT">--:--</span><span class="small grow"><b id="mkN">০</b>/${toBn(items.length)} উত্তর</span></div>
    ${items.map((x, i) => `<div id="mk${i}">${questionHtml(x.q, { number: i + 1, picked: -1 })}</div>`).join('')}
    <button type="button" class="btn ok block big" id="mkEnd">${ic('check')} জমা দাও</button>`;
  window.scrollTo(0, 0);
  items.forEach((x, i) => {
    $(`#mk${i}`).addEventListener('click', (e) => {
      const b = e.target.closest('.opt');
      if (!b || over) return;
      $$('.opt', $(`#mk${i}`)).forEach((o) => o.classList.toggle('picked', o === b));
      picks[i] = +b.dataset.opt;
      $('#mkN').textContent = toBn(picks.filter((p) => p >= 0).length);
    });
  });
  let timer = null;
  const stop = () => { over = true; clearInterval(timer); removeEventListener('hashchange', stop); };
  addEventListener('hashchange', stop); // leaving the page ends the paper without marking it
  const finish = () => {
    if (over) return;
    stop();
    const took = Math.round((Math.min(Date.now(), end) - t0) / 1000);
    const perQ = took / Math.max(1, picks.filter((p) => p >= 0).length);
    let right = 0;
    items.forEach((x, i) => { if (picks[i] < 0) return; if (picks[i] === x.q.ans) right += 1; answer(x.key, x.q, picks[i], perQ); });
    root.innerHTML = `<section class="plan-hero"><p>${esc(title)}</p><h1>${toBn(right)} / ${toBn(items.length)}</h1>
        <div class="plan-stats"><span><b>${toBn(Math.round((right / items.length) * 100))}%</b>সঠিক</span><span><b>${toBn(items.length - picks.filter((p) => p >= 0).length)}</b>বাদ</span><span><b>${fmtTime(took)}</b>সময়</span></div></section>
      <button type="button" class="btn block" id="mkAgain">${ic('refresh')} আরেকটা মক দাও</button>
      ${items.map((x, i) => `<div>${questionHtml(x.q, { number: i + 1, picked: picks[i], reveal: true, showExpl: true })}</div>`).join('')}`;
    $('#mkAgain').onclick = again;
    window.scrollTo(0, 0);
  };
  const tick = () => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    const el = $('#mkT');
    if (el) el.textContent = fmtTime(left);
    if (!left) { toast('সময় শেষ!'); finish(); }
  };
  timer = setInterval(tick, 500);
  tick();
  const btn = $('#mkEnd');
  btn.onclick = once(btn, async () => {
    const left = picks.filter((p) => p < 0).length;
    if (!left || await confirmBox(`${toBn(left)}টি প্রশ্ন বাকি। তবুও জমা দেবে?`, 'জমা দাও', 'না')) finish();
  });
}
