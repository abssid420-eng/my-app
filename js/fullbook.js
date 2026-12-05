// Full-book exam: a timed model test drawn from every chapter of a subject (or the chapters the
// student picks), a separate option from the chapter tests. The questions are spread fairly over
// the chapters, the result shows the score, a board-style grade and how each chapter went, and the
// answers count in the student's progress like any model test. It does not lock or unlock chapters.
import { celebrate, celebrateOnce } from './celebrate.js';
import { findChapter, chapterKey } from './curriculum.js';
import { bankKey, trackExam, TRACKS } from './config.js';
import { $, $$, esc, toBn, toast, modal, confirmBox, questionHtml, ic, icon, shuffle, fmtTime, fmtDate, pickGrouped, spreadTopics, stimLayout, optionOrder, permuteOpts } from './ui.js';

let C = null; // the same context the study module gets, see app.js
export const setFullCtx = (ctx) => { C = ctx; };
const stKey = () => 'mcqpro_full_' + C.user.uid;
const subjKey = (level, sid) => `${level}_${sid}.${C.curTrack()}.${C.curVer()}`;
const fbProg = (sk) => { const p = C.prog; p.fb = p.fb || {}; p.fb[sk] = p.fb[sk] || { n: 0, best: 0, last: null, hist: [] }; return p.fb[sk]; };
// Bangladesh board grade from a percentage
const grade = (pct) => (pct >= 80 ? ['A+', 'ok'] : pct >= 70 ? ['A', 'ok'] : pct >= 60 ? ['A-', 'ok'] : pct >= 50 ? ['B', 'warn'] : pct >= 40 ? ['C', 'warn'] : pct >= 33 ? ['D', 'warn'] : ['F', 'bad']);
export const runningFull = () => { try { return JSON.parse(localStorage.getItem(stKey()) || 'null'); } catch { return null; } };

// the subject's chapters that have questions in the student's standard and version
function chaptersOf(level, sid) {
  const lv = C.cur.levels[level];
  const s = lv && lv.subjects.find((x) => x.id === sid);
  if (!s) return { s: null, list: [] };
  const list = s.chapters.map((c) => ({ c, key: bankKey(chapterKey(level, s.id, c.id), C.curTrack(), C.curVer()) })).filter((x) => C.index[x.key]);
  return { s, list };
}

// a card for the subject page
export function fullCard(level, sid) {
  const { list } = chaptersOf(level, sid);
  if (list.length < 2) return '';
  const e = (C.prog.fb || {})[subjKey(level, sid)];
  return `<button class="full-card" id="fullGo"><span class="full-ico">${icon('book')}</span>
    <span class="grow"><b>পুরো বইয়ের পরীক্ষা</b><span>সব অধ্যায় মিলিয়ে মডেল টেস্ট — বোর্ড পরীক্ষার প্রস্তুতি</span>
    ${e && e.n ? `<span class="small">দিয়েছ ${toBn(e.n)} বার · সেরা ${toBn(e.best)}%</span>` : ''}</span>${ic('next')}</button>`;
}
export const bindFullCard = (level, sid) => { const b = $('#fullGo'); if (b) b.onclick = () => C.go(`#/full/${level}/${sid}`); };

// ---------------- setup ----------------
let pickState = null;
export async function renderFullSetup(level, sid) {
  const { s, list } = chaptersOf(level, sid);
  if (!s || level !== C.profile.level || !C.subjectVisible(s)) return C.go('#/');
  C.setTop('পুরো বইয়ের পরীক্ষা', true);
  const rules = trackExam(C.curTrack(), C.settings || {});
  const perQ = rules.minutes / rules.questions; // minutes per question, same pace as the chapter test
  const open = list.filter((x) => C.access(x.key));
  const locked = list.length - open.length;
  if (!pickState || pickState.sid !== sid) pickState = { sid, keys: new Set(open.map((x) => x.key)), n: rules.questions };
  const e = fbProg(subjKey(level, sid));
  const sizes = [...new Set([rules.questions, 50, 100])].sort((a, b) => a - b);
  const draw = () => {
    const sel = open.filter((x) => pickState.keys.has(x.key));
    const avail = sel.reduce((a, x) => a + (C.index[x.key].count || 0), 0);
    const n = Math.min(pickState.n, avail || pickState.n);
    const mins = Math.max(5, Math.round(n * perQ));
    C.root.innerHTML = `
      <section class="full-hero"><span class="small">${TRACKS[C.curTrack()].icon} ${esc(TRACKS[C.curTrack()].name)}</span><h2>${esc(s.name)}</h2>
        <p>পুরো বই থেকে প্রশ্ন — প্রতিটি বাছাই করা অধ্যায় থেকে সমান ভাগে।</p>
        ${e.n ? `<div class="full-stats"><span><b>${toBn(e.n)}</b> বার দিয়েছ</span><span><b>${toBn(e.best)}%</b> সেরা</span><span><b>${toBn(e.last ?? 0)}%</b> শেষবার</span></div>` : ''}</section>
      <div class="card"><h3>${ic('clock')} কতটি প্রশ্ন?</h3>
        <div class="pills">${sizes.map((k) => `<button data-n="${k}" class="${pickState.n === k ? 'on' : ''}" ${k > avail ? 'disabled' : ''}>${toBn(k)}টি<em>${toBn(Math.max(5, Math.round(k * perQ)))} মিনিট</em></button>`).join('')}</div>
        <p class="small muted" style="margin:8px 0 0">${k25(rules)}</p></div>
      <div class="card"><div class="row-between"><h3 style="margin:0">${ic('list')} কোন কোন অধ্যায়</h3>
        <span class="row"><button class="linkbtn" id="selAll">সব</button><button class="linkbtn" id="selNone">কোনোটি না</button></span></div>
        <p class="small muted">পুরো বইয়ের জন্য সব রাখো; শুধু সিলেবাসের অংশ চাইলে বাদ দাও।</p>
        <div class="full-chaps">${list.map((x) => { const ok = C.access(x.key); return `<label class="full-ch ${ok ? '' : 'locked'}"><input type="checkbox" data-k="${esc(x.key)}" ${ok && pickState.keys.has(x.key) ? 'checked' : ''} ${ok ? '' : 'disabled'}>
          <span class="grow">${esc(x.c.name)}</span><span class="small muted">${ok ? `${toBn(C.index[x.key].count || 0)}টি প্রশ্ন` : `${ic('lock')} সাবস্ক্রিপশন`}</span></label>`; }).join('')}</div>
        ${locked ? `<div class="lock-note" style="margin-top:10px">${ic('lock')} ${open.length ? `${toBn(locked)}টি অধ্যায় তোমার ফ্রি অধ্যায়ের বাইরে।` : 'এই বিষয়ের কোনো অধ্যায় এখনো তোমার জন্য খোলা নেই — কোনো অধ্যায়ে ঢুকে ফ্রি অধ্যায় হিসেবে খুলে নিতে পারো।'} পুরো বইয়ের পরীক্ষা সব অধ্যায় থেকে দিতে সাবস্ক্রিপশন নাও। <button class="linkbtn" id="toWallet">সাবস্ক্রিপশন দেখো</button></div>` : ''}</div>
      <div class="buybar"><div class="grow"><span class="small muted">${toBn(sel.length)}টি অধ্যায় · ${toBn(n)}টি প্রশ্ন</span><b>${toBn(mins)} মিনিট</b></div>
        <button class="btn big" id="startFull" ${sel.length ? '' : 'disabled'}>${ic('check')} পরীক্ষা শুরু করো</button></div>
      ${e.hist.length ? `<div class="section-h"><h3>আগের পরীক্ষাগুলো</h3></div><div class="card">${e.hist.slice(0, 10).map((h) => { const [g, tone] = grade(h.p); return `<div class="txrow"><span>${fmtDate(h.at)} · ${toBn(h.s)}/${toBn(h.n)} · ${toBn(h.c)}টি অধ্যায়</span><span class="chip ${tone}">${toBn(h.p)}% · ${g}</span></div>`; }).join('')}</div>` : ''}`;
    $$('[data-n]').forEach((b) => b.onclick = () => { pickState.n = +b.dataset.n; draw(); });
    $$('[data-k]').forEach((c) => c.onchange = () => { if (c.checked) pickState.keys.add(c.dataset.k); else pickState.keys.delete(c.dataset.k); draw(); });
    $('#selAll').onclick = () => { pickState.keys = new Set(open.map((x) => x.key)); draw(); };
    $('#selNone').onclick = () => { pickState.keys = new Set(); draw(); };
    if ($('#toWallet')) $('#toWallet').onclick = () => C.go('#/wallet');
    $('#startFull').onclick = () => startFull(level, sid, sel, n, mins);
  };
  draw();
}
const k25 = (r) => `বোর্ড পরীক্ষার মতো: ${toBn(r.questions)}টি প্রশ্ন ${toBn(r.minutes)} মিনিটে। বেশি প্রশ্নে সময়ও একই হারে বাড়ে।`;

// spread n questions over the chapters as evenly as their sizes allow
function share(sel, n) {
  const sizes = sel.map((x) => x.qs.length);
  const out = sel.map(() => 0);
  let left = n;
  if (n < sel.length) { // fewer questions than chapters: one each from randomly chosen chapters
    for (const i of shuffle(sel.map((_, i) => i)).slice(0, n)) out[i] = 1;
    return out;
  }
  let open = sel.map((_, i) => i).filter((i) => sizes[i] > 0);
  while (left > 0 && open.length) {
    const each = Math.max(1, Math.floor(left / open.length));
    for (const i of shuffle(open)) {
      if (left <= 0) break;
      const take = Math.min(each, sizes[i] - out[i], left);
      out[i] += take; left -= take;
    }
    open = open.filter((i) => out[i] < sizes[i]);
  }
  return out;
}

async function startFull(level, sid, sel, n, mins) {
  if (!(await confirmBox(`<b>পুরো বইয়ের পরীক্ষা</b><br>${toBn(sel.length)}টি অধ্যায় থেকে ${toBn(n)}টি প্রশ্ন, সময় ${toBn(mins)} মিনিট।<br>শুরু করলে সময় চলতে থাকবে। প্রস্তুত?`, 'শুরু করো', 'পরে'))) return;
  C.root.innerHTML = '<div class="spinner"></div><p class="muted" style="text-align:center">অধ্যায়গুলোর প্রশ্ন আনা হচ্ছে…</p>';
  let loaded;
  try { loaded = await Promise.all(sel.map(async (x) => ({ ...x, qs: await C.getQs(x.key) }))); } catch (e) { toast('প্রশ্ন আনা যায়নি: ' + e.message, 'bad'); return renderFullSetup(level, sid); }
  loaded = loaded.filter((x) => x.qs.length);
  const counts = share(loaded, n);
  // chapter by chapter in the book's order (like a real paper), shared stems kept together
  const items = [];
  loaded.forEach((x, i) => { if (counts[i]) for (const q of spreadTopics(pickGrouped(x.qs, counts[i]))) items.push({ k: x.key, id: q.id, q }); });
  if (!items.length) { toast('প্রশ্ন পাওয়া যায়নি', 'bad'); return renderFullSetup(level, sid); }
  const state = { level, sid, items: items.map(({ k, id }) => ({ k, id })), perms: items.map((x) => optionOrder(x.q)), picks: Array(items.length).fill(-1), start: Date.now(), end: Date.now() + mins * 60000, chapters: loaded.length };
  localStorage.setItem(stKey(), JSON.stringify(state));
  C.go('#/fullx');
}

// ---------------- the exam ----------------
export async function renderFullExam() {
  const state = runningFull();
  if (!state) return C.go('#/');
  const { s } = chaptersOf(state.level, state.sid);
  C.setTop('পুরো বইয়ের পরীক্ষা', false);
  C.root.innerHTML = '<div class="spinner"></div>';
  const keys = [...new Set(state.items.map((x) => x.k))];
  let banks;
  try { banks = new Map(await Promise.all(keys.map(async (k) => [k, new Map((await C.getQs(k)).map((q) => [q.id, q]))]))); } catch (e) { C.root.innerHTML = `<div class="card">প্রশ্ন আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const qs = state.items.map((x, i) => { const q = banks.get(x.k) && banks.get(x.k).get(x.id); return q ? permuteOpts(q, (state.perms || [])[i]) : null; });
  if (qs.some((q) => !q)) {
    localStorage.removeItem(stKey());
    toast('প্রশ্ন আপডেট হয়েছে, নতুন করে পরীক্ষা শুরু করো', 'bad');
    return C.go(`#/full/${state.level}/${state.sid}`);
  }
  const persist = () => localStorage.setItem(stKey(), JSON.stringify(state));
  const answeredN = () => state.picks.filter((p) => p >= 0).length;
  // a small heading where a new chapter begins
  let lastK = '';
  const lay = stimLayout(qs);
  C.root.innerHTML = `
    <div class="runbar"><span class="timer" id="tm">--:--</span>
      <span class="small grow"><b id="an">${toBn(answeredN())}</b>/${toBn(qs.length)} উত্তর</span>
      <button class="btn ghost small" id="nav">${ic('list')} তালিকা</button></div>
    <p class="muted small" style="margin:0 4px 10px">${esc(s ? s.name : '')} · পুরো বই · জমা দেওয়ার আগে পর্যন্ত উত্তর বদলানো যাবে।</p>
    ${qs.map((q, i) => { const k = state.items[i].k; const head = k !== lastK ? (() => { lastK = k; const loc = findChapter(C.cur, k); return `<div class="full-sec">${esc(loc ? loc.chapter.name : '')}</div>`; })() : ''; return `${head}<div id="fq${i}">${questionHtml(q, { number: i + 1, picked: state.picks[i], ...lay[i] })}</div>`; }).join('')}
    <div style="height:70px"></div>
    <div class="bottombar"><button class="btn ok big" id="submit">${ic('check')} জমা দাও</button></div>`;
  qs.forEach((q, i) => {
    const box = $(`#fq${i}`);
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('.opt');
      if (!b) return;
      state.picks[i] = +b.dataset.opt;
      persist();
      $$('.opt', box).forEach((o) => o.classList.toggle('picked', +o.dataset.opt === state.picks[i]));
      $('#an').textContent = toBn(answeredN());
    });
  });
  let timer = null;
  let submitted = false;
  const submit = async (auto) => {
    if (submitted) return;
    if (!auto) {
      const left = qs.length - answeredN();
      if (!(await confirmBox(left ? `${toBn(left)}টি প্রশ্নের উত্তর দাওনি। তবুও জমা দেবে?` : 'উত্তর জমা দেবে?', 'জমা দাও', 'না'))) return;
    }
    submitted = true;
    clearInterval(timer);
    C.setLeave(null);
    finishFull(state, qs);
  };
  const tick = () => {
    const el = $('#tm');
    if (!el) { clearInterval(timer); return; }
    const left = (state.end - Date.now()) / 1000;
    el.textContent = fmtTime(left);
    el.classList.toggle('low', left < 60);
    if (left <= 0) { clearInterval(timer); toast('সময় শেষ! উত্তর জমা হচ্ছে…'); submit(true); }
  };
  timer = setInterval(tick, 500);
  tick();
  C.setLeave(() => clearInterval(timer));
  $('#nav').onclick = () => {
    const md = modal(`<h2>প্রশ্ন তালিকা</h2><p class="small muted">নীল = উত্তর দেওয়া</p><div class="navgrid">${qs.map((_, i) => `<button class="${state.picks[i] >= 0 ? 'done' : ''}" data-j="${i}">${toBn(i + 1)}</button>`).join('')}</div>`);
    $$('[data-j]', md.el).forEach((b) => b.onclick = () => { md.close(); $(`#fq${b.dataset.j}`).scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  };
  $('#submit').onclick = () => submit(false);
}

function finishFull(state, qs) {
  localStorage.removeItem(stKey());
  let score = 0;
  const byCh = {};
  const seen = new Set();
  qs.forEach((q, i) => {
    const k = state.items[i].k;
    const p = state.picks[i];
    const ok = p === q.ans;
    if (ok) score++;
    const c = (byCh[k] = byCh[k] || { ok: 0, n: 0, skip: 0 });
    c.n++; if (ok) c.ok++; if (p < 0) c.skip++;
    C.markExam(k, q.id);
    if (p >= 0 && !seen.has(k + q.id)) { C.record(k, q, p); seen.add(k + q.id); }
  });
  const dur = Math.min(Date.now(), state.end) - state.start;
  const pct = Math.round((score / qs.length) * 100);
  const e = fbProg(subjKey(state.level, state.sid));
  e.n++; e.last = pct; e.best = Math.max(e.best, pct);
  e.hist = [{ s: score, n: qs.length, p: pct, c: Object.keys(byCh).length, at: Date.now(), d: Math.round(dur / 1000) }, ...e.hist].slice(0, 20);
  C.prog.tot.t++;
  C.saveNow();
  import('./analytics.js').then((a) => a.hit('fbx', { always: true }));
  renderFullResult(state, qs, score, byCh, dur);
}

function renderFullResult(state, qs, score, byCh, dur) {
  C.setTop('পুরো বইয়ের ফল', false);
  setTimeout(() => {
    const p = Math.round((score / qs.length) * 100);
    if (p < 70) return;
    const card = C.root.querySelector('.card'); if (p >= 80 && card) card.classList.add('win-card');
    celebrate({ level: p === 100 ? 'perfect' : p >= 90 ? 'target' : p >= 80 ? 'pass' : 'good', score, total: qs.length, name: (C.profile || {}).name,
      sub: p >= 80 ? `পুরো বইয়ের পরীক্ষায় ${toBn(p)}% — গ্রেড ${grade(p)[0]}!` : `পুরো বইয়ে ${toBn(p)}% — A+ থেকে আর একটু দূরে!`,
      badges: [p >= 80 ? '🎓 A+ মানের ফল' : '', `📚 ${toBn(Object.keys(byCh).length)}টি অধ্যায় একসাথে`, p === 100 ? '💯 সব সঠিক' : ''].filter(Boolean) });
  }, 300);
  const pct = Math.round((score / qs.length) * 100);
  const [g, tone] = grade(pct);
  const wrong = qs.filter((q, i) => state.picks[i] >= 0 && state.picks[i] !== q.ans).length;
  const skip = qs.filter((_, i) => state.picks[i] < 0).length;
  const color = tone === 'ok' ? 'var(--ok)' : tone === 'warn' ? 'var(--warn)' : 'var(--bad)';
  const rows = Object.entries(byCh).map(([k, c]) => ({ k, ...c, p: Math.round((c.ok / c.n) * 100), loc: findChapter(C.cur, k) })).sort((a, b) => a.p - b.p);
  const weak = rows.filter((r) => r.p < 60);
  C.root.innerHTML = `
    <div class="card" style="text-align:center">
      <div class="score-ring" style="background:conic-gradient(${color} ${pct}%, var(--line) 0)"><div class="in"><div><b>${toBn(score)}</b><div class="muted small">/${toBn(qs.length)}</div></div></div></div>
      <div class="grade-badge ${tone}">${g}</div>
      <div class="result-msg">${pct >= 80 ? 'অসাধারণ! পুরো বইয়ে তুমি দারুণ প্রস্তুত।' : pct >= 60 ? 'ভালো প্রস্তুতি! নিচের দুর্বল অধ্যায়গুলো আরেকবার দেখে নাও।' : 'চিন্তা নেই — কোন অধ্যায়ে বেশি ভুল হলো দেখে সেগুলো আগে প্র্যাকটিস করো।'}</div>
      <div class="stats"><div class="stat"><b style="color:var(--ok)">${toBn(score)}</b><span>সঠিক</span></div><div class="stat"><b style="color:var(--bad)">${toBn(wrong)}</b><span>ভুল</span></div>
        <div class="stat"><b>${toBn(skip)}</b><span>উত্তর দেয়নি</span></div><div class="stat"><b>${fmtTime(dur / 1000)}</b><span>সময় লেগেছে</span></div></div>
      <div class="row-end" style="justify-content:center"><button class="btn" id="again">${ic('refresh')} আবার পুরো বইয়ের পরীক্ষা</button><button class="btn ghost" id="toSubj">বিষয়ে ফিরে যাও</button></div></div>
    <div class="card"><h3>${ic('chart')} অধ্যায়ভিত্তিক ফল</h3><p class="small muted">কম % আগে — এগুলোই আগে প্র্যাকটিস করো।</p>
      ${rows.map((r) => `<div class="full-row"><span class="grow">${esc(r.loc ? r.loc.chapter.name : r.k)}<span class="full-bar"><i style="width:${r.p}%;background:${r.p >= 80 ? 'var(--ok)' : r.p >= 50 ? 'var(--warn)' : 'var(--bad)'}"></i></span></span>
        <span class="small"><b>${toBn(r.ok)}/${toBn(r.n)}</b></span><button class="btn small ghost" data-pr="${esc(r.k)}">প্র্যাকটিস</button></div>`).join('')}
      ${weak.length ? `<p class="small" style="margin:10px 0 0">${ic('alert')} দুর্বল: ${weak.map((r) => esc(r.loc ? r.loc.chapter.name : '')).join(', ')}</p>` : ''}</div>
    <div class="row-between" style="margin:4px 4px 10px"><h3>উত্তরপত্র</h3><label class="check small"><input type="checkbox" id="onlyWrong"> শুধু ভুল/বাদ</label></div>
    <div id="review"></div>`;
  const lay = stimLayout(qs);
  const drawReview = (onlyWrong) => {
    $('#review').innerHTML = qs.map((q, i) => {
      const p = state.picks[i];
      if (onlyWrong && p === q.ans) return '';
      return `<div>${questionHtml(q, { number: i + 1, picked: p, reveal: true, showExpl: true, ...(onlyWrong ? {} : lay[i]) })}
        <div class="q-actions" style="margin:-6px 0 14px"><button class="btn ghost small" data-tk="${i}">বুঝিনি — শিক্ষককে জিজ্ঞেস করো</button>
          <button class="btn ghost small report-btn" data-rp="${i}">${ic('alert')} প্রশ্নে ভুল আছে?</button></div></div>`;
    }).join('');
    $$('#review .opts').forEach((o) => o.classList.add('locked'));
    $$('[data-tk]').forEach((b) => b.onclick = () => C.openTicket(state.items[+b.dataset.tk].k, qs[+b.dataset.tk], state.picks[+b.dataset.tk]));
    $$('[data-rp]').forEach((b) => b.onclick = () => C.openReport(state.items[+b.dataset.rp].k, qs[+b.dataset.rp], state.picks[+b.dataset.rp]));
  };
  drawReview(false);
  $('#onlyWrong').onchange = (ev) => drawReview(ev.target.checked);
  $('#again').onclick = () => C.go(`#/full/${state.level}/${state.sid}`);
  $('#toSubj').onclick = () => C.go(`#/s/${state.level}/${state.sid}`);
  $$('[data-pr]').forEach((b) => b.onclick = () => C.go(`#/practice/${b.dataset.pr}`));
}
