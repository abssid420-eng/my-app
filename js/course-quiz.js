// The course exam and practice screens: one question at a time with a question map, flags,
// a timer, auto-save (a phone call or a closed tab does not lose the exam), a result page with
// rank and a review of every question.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic } from './ui.js';
import { judge } from './honest.js';
import { qText, qOpt, qExpl, qKey, loadKatex, hasTex } from './course-extra.js';
import { ring } from './course-room.js';
import { countAnswer, countExam } from './student-plus.js';
import { hooks, asBankQ } from './hooks.js';
import { guardRun } from './exam-guard.js';

const LBL = 'কখগঘ';
const mmss = (s) => `${toBn(Math.floor(s / 60))}:${toBn(String(Math.floor(s % 60)).padStart(2, '0'))}`;
const num = (n) => toBn(+Number(n).toFixed(2));

// env: { C, c, l, pg, markDone, saveProg, myName, liveRanking, tick, fmtDT }
export async function renderQuiz(el, env) {
  const { C, l, pg } = env;
  const qs = l.quiz;
  const mins = l.qtime || Math.ceil(qs.length * 1);
  // each university marks its own way: marks per question and the cut for a wrong answer
  const mark = Number(l.mark) > 0 ? Number(l.mark) : 1;
  const fullOf = (n) => +(n * mark).toFixed(2);
  const best = pg.quiz[l.id];
  const saveKey = `qz_${env.c.id}_${l.id}_${C.user.uid}`;
  if (hasTex(qs)) await loadKatex();

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(saveKey) || 'null'); } catch { /* none */ }
  if (saved && (!saved.pick || saved.pick.length !== qs.length)) { saved = null; localStorage.removeItem(saveKey); }
  // time ran out while the page was closed: hand in what was answered
  if (saved && saved.end < Date.now()) { const s0 = saved; localStorage.removeItem(saveKey); saved = null; return run({ mode: 'exam', resume: s0, late: true }); }

  const attempts = (pg.attempts && pg.attempts[l.id]) || 0;
  const wrongNow = qs.map((q, i) => (pg.wrong && pg.wrong[qKey(l.id, q)] ? i : -1)).filter((i) => i >= 0);
  el.innerHTML = `<div class="card qz-intro"><div class="qz-i-head"><span class="si">${ic('exam')}</span><div><h3>${toBn(qs.length)}টি প্রশ্নের পরীক্ষা</h3><small class="muted">${l.liveAt ? 'লাইভ কুইজ' : 'যতবার খুশি দেওয়া যায়'}</small></div></div>
      <div class="qz-facts"><div><small>সময়</small><b>${toBn(mins)} মি.</b></div><div><small>নম্বর</small><b>${num(fullOf(qs.length))}${mark !== 1 ? `<small> (প্রতিটি ${num(mark)})</small>` : ''}</b></div><div><small>নেগেটিভ</small><b>${l.neg ? `−${num(l.neg)}` : 'নেই'}</b></div><div><small>তোমার সেরা</small><b>${best ? `${num(best.s)}/${num(best.n)}` : '—'}</b></div></div>
      <p class="small muted">মেরিট লিস্টে প্রথম চেষ্টার নম্বর যায়।</p>
      ${saved ? `<div class="qz-resume">${ic('clock')} অসমাপ্ত পরীক্ষা আছে — বাকি <b id="qzLeft">${mmss(Math.max(0, Math.round((saved.end - Date.now()) / 1000)))}</b> <button class="btn small" id="qzRes">চালিয়ে যাও</button></div>` : ''}
      <div class="row qz-start"><button class="btn big grow" id="qzGo">${best ? 'আবার পরীক্ষা দাও' : 'পরীক্ষা শুরু করো'}</button><button class="btn big ghost" id="qzPr">প্র্যাকটিস</button></div>
      ${wrongNow.length ? `<button class="btn ghost block" id="qzWr">${ic('refresh')} আগের ${toBn(wrongNow.length)}টি ভুল প্রশ্ন আবার করো</button>` : ''}</div>${l.liveAt ? '<div id="lrank"></div>' : ''}`;
  if (l.liveAt && env.liveRanking) env.liveRanking(el, env.c, l);
  $('#qzGo', el).onclick = async () => {
    if (saved) { const ok = await confirmBox('অসমাপ্ত পরীক্ষাটা বাদ দিয়ে নতুন করে শুরু করবে?', 'নতুন করে', 'না'); if (!ok) return; localStorage.removeItem(saveKey); }
    run({ mode: 'exam' });
  };
  $('#qzPr', el).onclick = () => run({ mode: 'practice' });
  if ($('#qzWr', el)) $('#qzWr', el).onclick = () => run({ mode: 'practice', subset: wrongNow });
  if ($('#qzRes', el)) $('#qzRes', el).onclick = () => run({ mode: 'exam', resume: saved });

  // ------------------------------------------------------------------ a running quiz
  function run({ mode, subset = null, resume = null, late = false }) {
    const idx = subset || qs.map((_, i) => i);
    const exam = mode === 'exam';
    const st = resume ? { ...resume } : { pick: qs.map(() => -1), flag: [], cur: 0, t0: Date.now(), end: Date.now() + mins * 60000 };
    st.flag = new Set(st.flag || []);
    if (!st.pick) st.pick = qs.map(() => -1);
    let over = false; let timerId = null; const shown = new Set();
    const persist = () => { if (exam && !over) localStorage.setItem(saveKey, JSON.stringify({ pick: st.pick, flag: [...st.flag], cur: st.cur, t0: st.t0, end: st.end })); };
    let guard = null;
    const stopAll = () => { if (guard) guard.stop(); clearTimeout(timerId); document.removeEventListener('keydown', onKey); document.body.classList.remove('qz-on'); };

    const bar = () => $('.topbar');
    const draw = () => {
      const k = st.cur; const q = qs[idx[k]]; const p = st.pick[idx[k]];
      const answered = idx.filter((i) => st.pick[i] >= 0).length;
      const reveal = !exam && p >= 0;
      el.innerHTML = `<div class="qz">
        <div class="qz-top"><span class="qz-prog">${toBn(k + 1)}/${toBn(idx.length)}</span><div class="qz-bar"><i style="width:${((k + 1) / idx.length) * 100}%"></i></div>${exam ? `<b class="qz-time" id="qzT">${mmss(Math.max(0, Math.round((st.end - Date.now()) / 1000)))}</b>` : '<span class="chip">প্র্যাকটিস</span>'}</div>
        <div class="card qz-card"><div class="row-between"><span class="chip">প্রশ্ন ${toBn(k + 1)}</span>${exam ? `<button type="button" class="qz-flag ${st.flag.has(idx[k]) ? 'on' : ''}" id="qzF">${ic('flag')} <span>${st.flag.has(idx[k]) ? 'চিহ্ন দেওয়া' : 'পরে দেখব'}</span></button>` : ''}</div>
          <div class="qz-q pre">${qText(q)}</div>
          <div class="qz-opts">${q.o.map((_, j) => `<button type="button" class="qz-opt ${p === j ? 'on' : ''} ${reveal && j === q.a ? 'right' : ''} ${reveal && p === j && j !== q.a ? 'wrong' : ''}" data-j="${j}" ${reveal ? 'disabled' : ''}><span class="lb">${LBL[j]}</span><span class="tx">${qOpt(q, j)}</span></button>`).join('')}</div>
          ${reveal ? `<div class="qz-ex ${p === q.a ? 'ok' : 'bad'}"><b>${p === q.a ? 'সঠিক!' : `ভুল। সঠিক উত্তর: (${LBL[q.a]})`}</b>${q.e ? `<div>${qExpl(q)}</div>` : ''}</div>` : ''}</div>
        <div class="qz-nav"><button type="button" class="btn ghost" id="qzP" ${k ? '' : 'disabled'}>${ic('back')} আগের</button><button type="button" class="btn ghost" id="qzM">${ic('grid')} <span>${toBn(answered)}/${toBn(idx.length)}</span></button>${k < idx.length - 1 ? `<button type="button" class="btn" id="qzN">পরের ${ic('next')}</button>` : `<button type="button" class="btn ok" id="qzS">${ic('check')} ${exam ? 'জমা দাও' : 'শেষ করো'}</button>`}</div></div>`;
      const sb = bar(); const top = $('.qz-top', el); if (top && sb) top.style.top = `${sb.offsetHeight - 1}px`;
      $$('.qz-opt', el).forEach((b) => b.onclick = () => {
        const j = +b.dataset.j;
        if (exam) st.pick[idx[k]] = st.pick[idx[k]] === j ? -1 : j; else st.pick[idx[k]] = j;
        persist(); draw();
      });
      if ($('#qzF', el)) $('#qzF', el).onclick = () => { const i = idx[k]; if (st.flag.has(i)) st.flag.delete(i); else st.flag.add(i); persist(); draw(); };
      $('#qzP', el).onclick = () => { st.cur = Math.max(0, k - 1); persist(); draw(); window.scrollTo(0, 0); };
      if ($('#qzN', el)) $('#qzN', el).onclick = () => { st.cur = k + 1; persist(); draw(); window.scrollTo(0, 0); };
      if ($('#qzS', el)) $('#qzS', el).onclick = () => submit();
      $('#qzM', el).onclick = palette;
    };

    const palette = () => {
      const md = modal(`<h2>প্রশ্ন লিস্ট</h2><div class="qz-legend"><span><i class="a"></i> উত্তর দেওয়া</span><span><i class="f"></i> পরে দেখব</span><span><i></i> বাকি</span></div>
        <div class="qz-map">${idx.map((i, k) => `<button type="button" class="${st.pick[i] >= 0 ? 'a' : ''} ${st.flag.has(i) ? 'f' : ''} ${k === st.cur ? 'c' : ''}" data-k="${k}">${toBn(k + 1)}</button>`).join('')}</div>
        <div class="row-end"><button class="btn ${exam ? 'ok' : ''}" id="qzMS">${exam ? 'জমা দাও' : 'শেষ করো'}</button></div>`);
      $$('[data-k]', md.el).forEach((b) => b.onclick = () => { st.cur = +b.dataset.k; md.close(); persist(); draw(); window.scrollTo(0, 0); });
      $('#qzMS', md.el).onclick = () => { md.close(); submit(); };
    };

    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || over) return;
      const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (!document.body.contains(el)) return stopAll();
      const k = st.cur; const q = qs[idx[k]];
      const d = { 1: 0, 2: 1, 3: 2, 4: 3 }[e.key];
      if (d !== undefined && d < q.o.length) { const b = $(`.qz-opt[data-j="${d}"]`, el); if (b && !b.disabled) b.click(); return; }
      if (e.key === 'ArrowRight' && $('#qzN', el)) $('#qzN', el).click();
      if (e.key === 'ArrowLeft' && !$('#qzP', el).disabled) $('#qzP', el).click();
      if (e.key.toLowerCase() === 'f' && $('#qzF', el)) $('#qzF', el).click();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('qz-on');

    const clock = () => {
      if (over || !exam) return;
      if (!document.body.contains(el)) return stopAll();
      const left = Math.max(0, Math.round((st.end - Date.now()) / 1000));
      const x = $('#qzT', el); if (x) { x.textContent = mmss(left); x.classList.toggle('low', left <= 60); }
      if (left === 300 && mins >= 10 && !shown.has(300)) { shown.add(300); toast('আর ৫ মিনিট বাকি', 'warn'); }
      if (left <= 0) return submit(true);
      timerId = setTimeout(clock, 500);
      return null;
    };

    const submit = async (timeUp = false) => {
      if (over) return;
      if (!timeUp) {
        const left = idx.filter((i) => st.pick[i] < 0).length;
        if (left && !(await confirmBox(`${toBn(left)}টি প্রশ্ন বাকি। তবুও ${exam ? 'জমা' : 'শেষ'} করবে?`, exam ? 'জমা দাও' : 'শেষ করো', 'না'))) return;
      }
      over = true; stopAll(); if (guard) guard.done(); localStorage.removeItem(saveKey);
      const pick = idx.map((i) => st.pick[i]); const list = idx.map((i) => qs[i]);
      const right = list.filter((q, i) => pick[i] === q.a).length;
      const wrong = pick.filter((p, i) => p >= 0 && p !== list[i].a).length;
      const s = Math.max(0, +(right * mark - wrong * (l.neg || 0)).toFixed(2));
      const full = fullOf(list.length);
      const secs = Math.max(1, Math.round((Math.min(Date.now(), st.end || Date.now()) - st.t0) / 1000));
      const perQ = secs / Math.max(1, pick.filter((p) => p >= 0).length);
      pick.forEach((p, i) => { if (p >= 0) countAnswer(p === list[i].a, !judge(p === list[i].a, 4, perQ)); });
      if (exam) countExam();
      pg.wrong = pg.wrong || {};
      list.forEach((q, i) => { const k = qKey(l.id, q); if (pick[i] === q.a) delete pg.wrong[k]; else if (pick[i] >= 0 || exam) pg.wrong[k] = Date.now(); });
      let rank = null;
      if (exam && !subset) {
        pg.attempts = pg.attempts || {}; pg.attempts[l.id] = (pg.attempts[l.id] || 0) + 1;
        const first = !best;
        if (!pg.quiz[l.id] || s > pg.quiz[l.id].s) pg.quiz[l.id] = { s, n: full, at: Date.now() };
        if (s / full >= (env.c.hmBook ? 0.8 : 0.4) && !pg.done[l.id]) env.markDone(true); else env.saveProg(pg, true);
        // the merit list's marks are worked out on the server from the picks (functions/cquiz.js)
        if (first) await C.S.battle({ do: 'cqBoard', cid: env.c.id, lid: l.id, picks: st.pick, secs, name: env.myName() }).catch(() => {});
        const rows = (await C.S.list('courseBoard', 'cid', env.c.id).catch(() => [])).filter((r) => r.lid === l.id).sort((a, b) => b.s - a.s || a.secs - b.secs);
        const me = rows.findIndex((r) => r.uid === C.user.uid);
        rank = { rows, me, avg: rows.length ? rows.reduce((a, r) => a + r.s, 0) / rows.length : 0 };
      } else env.saveProg(pg, true);
      result({ list, pick, right, wrong, s, full, secs, rank, late: late || timeUp });
    };

    const result = ({ list, pick, right, wrong, s, full, secs, rank, late: lt }) => {
      const n = list.length; const skip = n - right - wrong;
      const pct = full ? (s / full) * 100 : 0;
      const msg = pct >= 80 ? 'দারুণ! অসাধারণ ফল' : pct >= 60 ? 'ভালো হয়েছে, আরেকটু হলেই সেরা' : pct >= 40 ? 'পাস করেছ। ভুলগুলো দেখে নাও' : 'আরেকটু প্র্যাকটিস দরকার — ভুলগুলো দেখে আবার চেষ্টা করো';
      let filter = 'all';
      const rv = () => {
        const rows = list.map((q, i) => ({ q, i, p: pick[i] })).filter((x) => (filter === 'all' ? true : filter === 'wrong' ? x.p >= 0 && x.p !== x.q.a : filter === 'skip' ? x.p < 0 : x.p === x.q.a));
        setTimeout(() => $$('#qzRv [data-rp]', el).forEach((b) => b.onclick = () => { const i = +b.dataset.rp; hooks.report && hooks.report(`course_${env.c.id}`, asBankQ(list[i], `${l.id}_${i}`), pick[i]); }));
        $('#qzRv', el).innerHTML = rows.map(({ q, i, p }) => `<div class="card qz-rv ${p === q.a ? 'ok' : p < 0 ? 'skip' : 'bad'}"><div class="row-between"><span class="chip">${toBn(i + 1)}</span><span class="small ${p === q.a ? 'ok-text' : 'bad-text'}">${p === q.a ? 'সঠিক' : p < 0 ? 'উত্তর দাওনি' : 'ভুল'}</span></div><div class="pre">${qText(q)}</div>
          ${q.o.map((_, j) => `<div class="qz-ro ${j === q.a ? 'right' : p === j ? 'wrong' : ''}"><span class="lb">${LBL[j]}</span><span class="tx">${qOpt(q, j)}</span>${j === q.a ? '<em>সঠিক</em>' : p === j ? '<em>তোমার উত্তর</em>' : ''}</div>`).join('')}
          ${q.e ? `<div class="qz-ex"><b>ব্যাখ্যা</b><div>${qExpl(q)}</div></div>` : ''}<button type="button" class="linkbtn report-btn" data-rp="${i}">${ic('alert')} প্রশ্নে ভুল আছে?</button></div>`).join('') || '<div class="card muted center">এই ভাগে কোনো প্রশ্ন নেই।</div>';
      };
      el.innerHTML = `<div class="card qz-res">${lt ? '<p class="chip warn">সময় শেষ, যা উত্তর দেওয়া ছিল সেটাই জমা হয়েছে</p>' : ''}${ring(pct, 'qz-ring')}<h2>${num(s)} <small>/ ${num(full)}</small></h2><p class="muted">${msg}</p>
          <div class="qz-chips"><span class="ok">${ic('check')} সঠিক ${toBn(right)}</span><span class="bad">${ic('close')} ভুল ${toBn(wrong)}</span><span>বাদ ${toBn(skip)}</span><span>${ic('clock')} ${mmss(secs)}</span></div>
          ${!exam ? '<p class="small muted">প্র্যাকটিস মোড — এই নম্বর মেরিট লিস্টে যায়নি।</p>' : subset ? '' : (best && s <= best.s ? `<p class="small muted">তোমার সেরা আগের মতোই ${num(best.s)}/${num(best.n)}।</p>` : '')}
          ${mark !== 1 || l.neg ? `<p class="small muted">হিসাব: সঠিক ${toBn(right)} × ${num(mark)}${l.neg ? ` − ভুল ${toBn(wrong)} × ${num(l.neg)}` : ''} = ${num(s)}</p>` : ''}
          <div class="row qz-actions"><button class="btn ghost" id="qzCard">${ic('send')} ফলের ছবি</button>${wrong || skip ? '<button class="btn" id="qzAgain">ভুলগুলো আবার করো</button>' : ''}<button class="btn ghost" id="qzRe">${exam ? 'আবার পরীক্ষা দাও' : 'আবার প্র্যাকটিস'}</button></div></div>
        ${rank ? `<div class="card"><div class="row-between"><h3>মেরিট লিস্ট</h3><span class="small muted">গড় ${num(rank.avg)}/${num(full)} · ${toBn(rank.rows.length)} জন</span></div>${rank.me >= 0 ? `<p class="qz-me">তোমার অবস্থান: <b>${toBn(rank.me + 1)}</b> / ${toBn(rank.rows.length)}</p>` : ''}${rank.rows.slice(0, 10).map((x, i) => `<div class="row-between qrow ${x.uid === C.user.uid ? 'me' : ''}"><span>${toBn(i + 1)}. ${esc(x.name)}</span><b>${num(x.s)}/${num(x.n)}</b></div>`).join('')}</div>` : ''}
        <div class="qz-tabs"><button data-f="all" class="on">সব ${toBn(n)}</button><button data-f="wrong">ভুল ${toBn(wrong)}</button><button data-f="skip">বাদ ${toBn(skip)}</button><button data-f="right">সঠিক ${toBn(right)}</button></div><div id="qzRv"></div>`;
      rv();
      $('#qzCard', el).onclick = () => hooks.share && hooks.share(`আমি ${l.title || 'পরীক্ষায়'} ${num(s)}/${num(full)} পেয়েছি!`, { title: msg, big: `${num(s)}/${num(full)}`, sub: `${env.c.title || ''}${l.title ? ' · ' + l.title : ''}` });
      $$('.qz-tabs [data-f]', el).forEach((b) => b.onclick = () => { filter = b.dataset.f; $$('.qz-tabs [data-f]', el).forEach((x) => x.classList.toggle('on', x === b)); rv(); });
      const redo = (sub) => run({ mode: sub ? 'practice' : mode, subset: sub });
      if ($('#qzAgain', el)) $('#qzAgain', el).onclick = () => { const bad = list.map((q, i) => (pick[i] !== q.a ? idx[i] : -1)).filter((i) => i >= 0); run({ mode: 'practice', subset: bad }); };
      $('#qzRe', el).onclick = () => (exam ? renderQuiz(el, env) : redo(subset));
      el.scrollIntoView({ block: 'start' });
    };

    // resumed exams keep the clock they started with; a late one is handed in at once
    if (late) { over = false; submit(true); return; }
    draw();
    if (exam) guard = guardRun({ root: el, key: `qz_${l.id}_${st.t0}`, submit: () => submit(true) });
    clock();
  }
}
