// "নিজের মডেল টেস্ট": in any course with exams, the student makes a test of their own from all the course's
// questions (every lesson exam, chapter test, model test and question bank): which chapters, how many questions,
// how they are spread, which ones (all, not seen yet, my wrong ones), the time and the negative mark.
// The test runs in the course's own exam screen (course-quiz.js); its best result is kept as lesson "mytest".
import { $, $$, esc, toBn, toast, ic } from './ui.js';
import { loadQuizDocs } from './course-data.js';
import { qKey } from './course-extra.js';

const SIZES = [10, 25, 50, 100];
const TIMES = [['1', 'প্রতি প্রশ্নে ১ মিনিট'], ['0.5', '৩০ সেকেন্ড'], ['1.5', '১.৫ মিনিট'], ['0', 'সময় ছাড়া (অনুশীলন)']];
const NEGS = [['0', 'নেই'], ['0.25', '০.২৫'], ['0.5', '০.৫']];
const KINDS = [['all', 'সব প্রশ্ন'], ['new', 'আগে না দেখা'], ['wrong', 'আমার ভুলগুলো']];

const mix = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sig = (q) => `${q.q}|${(q.o || []).join('|')}`;

export async function makeTest(el, env) {
  const { C, c, secs, pg, run } = env;
  el.innerHTML = '<div class="card center"><div class="spinner"></div><p class="small muted">কোর্সের সব প্রশ্ন আনছি…</p></div>';
  try { await loadQuizDocs(C.S, secs); } catch (e) { el.innerHTML = `<div class="card">প্রশ্ন আনা যায়নি: ${esc(e.message)}</div>`; return; }
  // every question once, with the chapter it belongs to
  const seenQ = new Set();
  const chapters = secs.map((s, i) => ({ i, t: String(s.t || `অংশ ${toBn(i + 1)}`), qs: [] }));
  // a chapter's question bank (lesson "…c3bank") goes back into that chapter; full model tests come last, so
  // their questions (taken from the chapters) are not counted twice
  const add = (i, l) => (l.quiz || []).forEach((q) => {
    if (!q || !q.q || !(q.o || []).length || !chapters[i]) return;
    const k = sig(q); if (seenQ.has(k)) return; seenQ.add(k);
    chapters[i].qs.push({ q, lid: l.id });
  });
  const isMt = (l) => /mt\d+$/.test(l.id || '');
  secs.forEach((s, i) => s.lessons.forEach((l) => { if (isMt(l)) return; const b = String(l.id || '').match(/c(\d+)bank$/); add(b && chapters[+b[1] - 1] ? +b[1] - 1 : i, l); }));
  secs.forEach((s, i) => s.lessons.forEach((l) => { if (isMt(l)) add(i, l); }));
  const real = chapters.filter((ch) => ch.qs.length);
  if (!real.length) { el.innerHTML = '<div class="card muted">এই কোর্সে এখনো কোনো প্রশ্ন নেই।</div>'; return; }
  const seenKey = `mt_seen_${c.id}_${C.user.uid}`;
  const prefKey = `mt_pref_${c.id}`;
  let seen = new Set(); try { seen = new Set(JSON.parse(localStorage.getItem(seenKey) || '[]')); } catch { /* none */ }
  const wrongOf = (x) => !!(pg.wrong && (pg.wrong[qKey(x.lid, x.q)] || pg.wrong[qKey('mytest', x.q)]));
  const st = { ch: new Set(real.map((x) => x.i)), n: 25, time: '1', neg: '0', kind: 'all', spread: 'even' };
  try { Object.assign(st, JSON.parse(localStorage.getItem(prefKey) || '{}')); st.ch = new Set((JSON.parse(localStorage.getItem(prefKey) || '{}').ch) || real.map((x) => x.i)); } catch { /* fresh */ }
  st.ch = new Set([...st.ch].filter((i) => real.some((x) => x.i === i)));
  if (!st.ch.size) st.ch = new Set(real.map((x) => x.i));

  const poolOf = (ch) => ch.qs.filter((x) => (st.kind === 'new' ? !seen.has(sig(x.q)) : st.kind === 'wrong' ? wrongOf(x) : true));
  const draw = () => {
    const picked = real.filter((x) => st.ch.has(x.i));
    const avail = picked.reduce((a, x) => a + poolOf(x).length, 0);
    const n = Math.min(st.n, avail);
    const wrongAll = real.reduce((a, x) => a + x.qs.filter(wrongOf).length, 0);
    el.innerHTML = `<div class="card mt-make">
      <div class="mt-hd"><span class="si">${ic('sliders')}</span><div><h3>নিজের মডেল টেস্ট বানাও</h3><p class="small muted">এই কোর্সের ${toBn(real.reduce((a, x) => a + x.qs.length, 0))}টি প্রশ্ন থেকে — অধ্যায়, প্রশ্নসংখ্যা, সময় সব নিজে ঠিক করো।</p></div></div>
      <div class="mt-row"><div class="mt-l"><b>১. কোন অধ্যায় থেকে?</b><button type="button" class="linkbtn small" id="mtAll">${st.ch.size === real.length ? 'সব বাদ দাও' : 'সব বাছো'}</button></div>
        <div class="mt-chs">${real.map((x) => `<button type="button" class="${st.ch.has(x.i) ? 'on' : ''}" data-ch="${x.i}" aria-pressed="${st.ch.has(x.i)}"><span>${esc(x.t)}</span><small>${toBn(poolOf(x).length)}টি</small></button>`).join('')}</div></div>
      <div class="mt-row"><div class="mt-l"><b>২. কোন প্রশ্ন?</b></div>
        <div class="mt-seg">${KINDS.map(([k, t]) => `<button type="button" class="${st.kind === k ? 'on' : ''}" data-kind="${k}">${t}${k === 'wrong' ? ` (${toBn(wrongAll)})` : ''}</button>`).join('')}</div></div>
      <div class="mt-row"><div class="mt-l"><b>৩. কতটি প্রশ্ন?</b><small class="muted">বাছা অধ্যায়ে আছে ${toBn(avail)}টি</small></div>
        <div class="mt-seg">${SIZES.map((k) => `<button type="button" class="${st.n === k ? 'on' : ''}" data-n="${k}" ${k > avail && avail ? '' : ''}>${toBn(k)}</button>`).join('')}<input class="input mt-num" id="mtN" type="number" min="1" max="200" value="${SIZES.includes(st.n) ? '' : st.n}" placeholder="নিজে লেখো"></div></div>
      <div class="mt-row"><div class="mt-l"><b>৪. প্রশ্ন কীভাবে ভাগ হবে?</b></div>
        <div class="mt-seg"><button type="button" class="${st.spread === 'even' ? 'on' : ''}" data-spread="even">প্রতি অধ্যায় থেকে সমান</button><button type="button" class="${st.spread === 'size' ? 'on' : ''}" data-spread="size">অধ্যায়ের প্রশ্নের অনুপাতে</button><button type="button" class="${st.spread === 'rand' ? 'on' : ''}" data-spread="rand">এলোমেলো</button></div></div>
      <div class="mt-row"><div class="mt-l"><b>৫. সময়</b></div>
        <div class="mt-seg">${TIMES.map(([k, t]) => `<button type="button" class="${st.time === k ? 'on' : ''}" data-time="${k}">${t}</button>`).join('')}</div></div>
      <div class="mt-row"><div class="mt-l"><b>৬. প্রতিটা ভুলে নম্বর কাটা</b></div>
        <div class="mt-seg">${NEGS.map(([k, t]) => `<button type="button" class="${st.neg === k ? 'on' : ''}" data-neg="${k}">${t}</button>`).join('')}</div></div>
      <div class="mt-sum"><span>${ic('exam')} <b>${toBn(n)}টি প্রশ্ন</b> · ${toBn(st.ch.size)}টি অধ্যায়${st.time !== '0' ? ` · ${toBn(Math.max(1, Math.ceil(n * Number(st.time))))} মিনিট` : ' · সময় ছাড়া'}${st.neg !== '0' ? ` · ভুলে −${toBn(st.neg)}` : ''}</span></div>
      <button type="button" class="btn big block" id="mtGo" ${n ? '' : 'disabled'}>${ic('play')} পরীক্ষা শুরু করো</button>
      ${!n && st.kind === 'wrong' ? '<p class="small muted center">এখনো কোনো ভুল জমা নেই — আগে কিছু পরীক্ষা দাও।</p>' : ''}
    </div>`;
    $$('[data-ch]', el).forEach((b) => b.onclick = () => { const i = +b.dataset.ch; if (st.ch.has(i)) st.ch.delete(i); else st.ch.add(i); draw(); });
    $('#mtAll', el).onclick = () => { st.ch = st.ch.size === real.length ? new Set() : new Set(real.map((x) => x.i)); draw(); };
    $$('[data-kind]', el).forEach((b) => b.onclick = () => { st.kind = b.dataset.kind; draw(); });
    $$('[data-n]', el).forEach((b) => b.onclick = () => { st.n = +b.dataset.n; draw(); });
    $('#mtN', el).onchange = (e) => { const v = Math.round(Number(e.target.value)); if (v >= 1) { st.n = Math.min(200, v); draw(); } };
    $$('[data-spread]', el).forEach((b) => b.onclick = () => { st.spread = b.dataset.spread; draw(); });
    $$('[data-time]', el).forEach((b) => b.onclick = () => { st.time = b.dataset.time; draw(); });
    $$('[data-neg]', el).forEach((b) => b.onclick = () => { st.neg = b.dataset.neg; draw(); });
    $('#mtGo', el).onclick = () => start(n);
  };
  const start = (n) => {
    const picked = real.filter((x) => st.ch.has(x.i)).map((x) => ({ x, pool: mix(poolOf(x)) })).filter((p) => p.pool.length);
    if (!picked.length || !n) return toast('অধ্যায় বা প্রশ্ন বাছো', 'bad');
    const out = [];
    if (st.spread === 'rand') out.push(...mix(picked.flatMap((p) => p.pool)).slice(0, n));
    else {
      // even: the same from each chapter; by size: in proportion to each chapter's questions; leftovers go round
      const tot = picked.reduce((a, p) => a + p.pool.length, 0);
      const want = picked.map((p) => (st.spread === 'even' ? n / picked.length : (n * p.pool.length) / tot));
      const take = want.map((w, k) => Math.min(picked[k].pool.length, Math.floor(w)));
      let left = n - take.reduce((a, b) => a + b, 0);
      for (let guard = 0; left > 0 && guard < 1000; guard++) { const k = guard % picked.length; if (take[k] < picked[k].pool.length) { take[k]++; left--; } }
      picked.forEach((p, k) => out.push(...p.pool.slice(0, take[k])));
    }
    if (!out.length) return toast('এই বাছাইয়ে কোনো প্রশ্ন নেই', 'bad');
    localStorage.setItem(prefKey, JSON.stringify({ ...st, ch: [...st.ch] }));
    for (const x of out) seen.add(sig(x.q));
    try { localStorage.setItem(seenKey, JSON.stringify([...seen].slice(-6000))); } catch { /* full */ }
    const mins = st.time === '0' ? 0 : Math.max(1, Math.ceil(out.length * Number(st.time)));
    run({ id: 'mytest', title: 'নিজের মডেল টেস্ট', quiz: out.map((x) => x.q), qtime: mins || 999, neg: Number(st.neg) || 0, mark: 1, own: true });
  };
  draw();
}
