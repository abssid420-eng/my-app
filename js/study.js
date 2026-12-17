// Study helpers on top of chapter practice: a daily 10-question challenge, a revision page with
// every mistake and bookmark across chapters, a quiz runner for mixed sets, and the exam countdown.
import { celebrate } from './celebrate.js';
import { dueIds, dueCount } from './revise.js';
import { findChapter } from './curriculum.js';
import { splitBank } from './config.js';
import { $, $$, esc, toBn, toast, modal, questionHtml, progressBar, ic, icon, shuffle, fmtDate } from './ui.js';

let C = null; // context from app.js
export const setStudyCtx = (ctx) => { C = ctx; };
const DAY = 86400000;
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// chapters of the student's own level, standard and version that they may open
function myKeys() {
  const level = C.profile.level;
  return Object.keys(C.index).filter((key) => {
    const sb = splitBank(key);
    if (sb.track !== C.curTrack() || sb.ver !== C.curVer() || !sb.ck.startsWith(level + '_')) return false;
    const loc = findChapter(C.cur, key);
    return loc && C.subjectVisible(loc.subject) && C.access(key);
  });
}
// a small seeded random, so the day's challenge stays the same all day
function rng(seed) {
  let h = 2166136261;
  for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}

// ---------------- daily challenge ----------------
const dailyState = () => { const p = C.prog; p.dh = p.dh || {}; return p.dh; };
export function dailyCard() {
  const dh = dailyState();
  const t = dk(Date.now());
  const done = dh[t];
  const week = Array.from({ length: 7 }, (_, i) => dk(Date.now() - (6 - i) * DAY));
  const dots = week.map((d) => `<span class="dd ${dh[d] ? 'on' : ''} ${d === t ? 'now' : ''}" title="${fmtDate(new Date(d + 'T12:00:00').getTime())}"></span>`).join('');
  const keys = myKeys();
  if (!keys.length) return '';
  return `<div class="daily ${done ? 'done' : ''}">
    <div class="daily-ico">${icon(done ? 'checkCircle' : 'target')}</div>
    <div class="grow"><b>আজকের চ্যালেঞ্জ</b>
      <span class="daily-sub">${done ? `শেষ! ${toBn(done.c)}/${toBn(done.n)} সঠিক · কাল আবার নতুন ১০টি` : '১০টি মিশ্র প্রশ্ন · ৫ মিনিটের মতো · আগের ভুলগুলোও আসবে'}</span>
      <span class="daily-week">${dots}<em>এই সপ্তাহে ${toBn(week.filter((d) => dh[d]).length)}/৭</em></span></div>
    ${done ? '' : `<button class="btn small" id="dailyGo">শুরু করো</button>`}</div>`;
}
export function bindDaily() { const b = $('#dailyGo'); if (b) b.onclick = () => C.go('#/daily'); }

export async function renderDaily() {
  C.setTop('আজকের চ্যালেঞ্জ', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const t = dk(Date.now());
  const r = rng(t + C.user.uid);
  // recently practised chapters first, then others
  const keys = myKeys();
  const recent = keys.filter((k) => (C.prog.ch[k] || {}).t1).sort((a, b) => C.prog.ch[b].t1 - C.prog.ch[a].t1);
  const others = keys.filter((k) => !recent.includes(k)).sort(() => r() - 0.5);
  const pick = [...recent.slice(0, 3), ...others].slice(0, 4);
  if (!pick.length) { C.root.innerHTML = '<div class="card empty-state">আগে কোনো অধ্যায় খোলো, তারপর চ্যালেঞ্জ আসবে।</div>'; return; }
  const items = [];
  for (const key of pick) {
    let qs;
    try { qs = await C.getQs(key); } catch { continue; }
    const c = C.prog.ch[key] || { w: {}, s: {} };
    const wrong = qs.filter((q) => c.w && c.w[q.id]);
    const fresh = qs.filter((q) => !(c.s && c.s[q.id]) && !(c.w && c.w[q.id]));
    const rest = qs.filter((q) => c.s && c.s[q.id]);
    const order = [...wrong.sort(() => r() - 0.5), ...fresh.sort(() => r() - 0.5), ...rest.sort(() => r() - 0.5)];
    // fewer chapters: more from each, so there are always ten
    order.slice(0, Math.ceil(12 / pick.length)).forEach((q) => items.push({ key, q }));
  }
  // about 4 mistakes, the rest new, mixed up
  const mixed = items.sort(() => r() - 0.5).slice(0, 10);
  if (!mixed.length) { C.root.innerHTML = '<div class="card empty-state">প্রশ্ন আনা যায়নি। একটু পরে আবার চেষ্টা করো।</div>'; return; }
  runQuiz(mixed, {
    title: 'আজকের চ্যালেঞ্জ',
    onDone: (score, n) => {
      const dh = dailyState();
      dh[t] = { c: score, n };
      const ks = Object.keys(dh).sort();
      while (ks.length > 90) delete dh[ks.shift()];
      C.saveNow();
    },
  });
}

// ---------------- revision: every mistake & bookmark ----------------
export function reviewCounts() {
  let w = 0;
  let b = 0;
  for (const key of myKeys()) { const c = C.prog.ch[key]; if (c) { w += Object.keys(c.w || {}).length; b += Object.keys(c.bm || {}).length; } }
  return { w, b };
}
let revTab = 'wrong';
export const openReview = (tab) => { revTab = tab; };
export function renderReview() {
  C.setTop('রিভিশন', false);
  const rows = myKeys().map((key) => {
    const c = C.prog.ch[key] || {};
    return { key, loc: findChapter(C.cur, key), w: Object.keys(c.w || {}).length, b: Object.keys(c.bm || {}).length };
  });
  const list = rows.filter((x) => (revTab === 'wrong' ? x.w : x.b)).sort((a, b) => (revTab === 'wrong' ? b.w - a.w : b.b - a.b));
  const total = list.reduce((a, x) => a + (revTab === 'wrong' ? x.w : x.b), 0);
  const tot = reviewCounts();
  const weak = C.weakTopics().slice(0, 5);
  C.root.innerHTML = `
    <section class="rev-hero">
      <div class="rev-stat"><b>${toBn(tot.w)}</b><span>ভুল প্রশ্ন</span></div>
      <div class="rev-stat"><b>${toBn(tot.b)}</b><span>বুকমার্ক</span></div>
      <div class="rev-stat"><b>${toBn(weak.length)}</b><span>দুর্বল টপিক</span></div>
    </section>
    <div class="seg"><button data-rt="wrong" class="${revTab === 'wrong' ? 'on' : ''}">${ic('xCircle')} ভুলগুলো</button><button data-rt="bm" class="${revTab === 'bm' ? 'on' : ''}">${ic('bookmark')} বুকমার্ক</button></div>
    ${dueCount(C.prog, myKeys()) ? `<a class="plan-card" href="#/revise/due"><span class="plan-ico">${icon('refresh')}</span><span class="grow"><b>আজকের রিভিশন</b><small>আজ ${toBn(Math.min(30, dueCount(C.prog, myKeys())))}টি প্রশ্ন আবার দেখার দিন · ঠিক করলে বাড়তি XP</small></span>${ic('next')}</a>` : ''}
    ${total ? `<button class="continue" id="revAll"><span class="continue-ico">${icon('shuffle')}</span>
      <span class="grow"><span class="continue-k">সব অধ্যায় মিলিয়ে</span><b>${revTab === 'wrong' ? 'সব ভুল আবার করো' : 'সব বুকমার্ক দেখো'}</b>
      <span class="continue-s">${toBn(Math.min(total, 30))}টি প্রশ্ন${total > 30 ? ` (মোট ${toBn(total)}টি থেকে এলোমেলো)` : ''} · ঠিক করলে লিস্ট থেকে সরে যায়</span></span>
      <span class="continue-go">শুরু →</span></button>` : ''}
    ${list.length ? `<div class="section-h"><h3>অধ্যায় অনুযায়ী</h3></div>${list.map((x) => `<button class="chap" data-rk="${esc(x.key)}">
      <span class="no ${revTab === 'wrong' ? 'bad' : ''}">${toBn(revTab === 'wrong' ? x.w : x.b)}</span>
      <span class="body"><span class="nm">${esc(x.loc ? x.loc.chapter.name : x.key)}</span><span class="meta"><span>${esc(x.loc ? x.loc.subject.name : '')}</span></span></span>${ic('next')}</button>`).join('')}`
      : `<div class="card empty-state"><div class="big">${icon(revTab === 'wrong' ? 'checkCircle' : 'bookmark')}</div>${revTab === 'wrong' ? 'কোনো ভুল জমে নেই — দারুণ! প্র্যাকটিসে ভুল হলে এখানে জমা হবে।' : 'এখনো কিছু বুকমার্ক করোনি। প্র্যাকটিসে কঠিন প্রশ্নে "বুকমার্ক" চাপো।'}</div>`}
    ${weak.length ? `<div class="section-h"><h3>দুর্বল টপিক</h3></div><div class="card flat">${weak.map((w) => `<button class="chap" data-wk="${esc(w.key)}" data-ti="${w.ti}"><span class="no bad">${toBn(w.acc)}%</span>
      <span class="body"><span class="nm">${esc(w.topic)}</span><span class="meta"><span>${esc(w.subject)} · ${esc(w.chapter)}</span></span></span>${ic('next')}</button>`).join('')}</div>` : ''}`;
  $$('[data-rt]').forEach((b) => b.onclick = () => { revTab = b.dataset.rt; renderReview(); });
  $$('[data-rk]').forEach((b) => b.onclick = () => C.go(`#/practice/${b.dataset.rk}/${revTab}`));
  $$('[data-wk]').forEach((b) => b.onclick = () => C.go(`#/practice/${b.dataset.wk}/topic-${b.dataset.ti}`));
  if ($('#revAll')) $('#revAll').onclick = () => C.go(`#/revise/${revTab}`);
}
export async function renderRevise(kind) {
  C.setTop(kind === 'bm' ? 'বুকমার্ক রিভিশন' : kind === 'due' ? 'আজকের রিভিশন' : 'ভুলগুলো রিভিশন', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const items = [];
  for (const key of myKeys()) {
    const c = C.prog.ch[key];
    const ids = !c ? [] : kind === 'due' ? dueIds(c) : Object.keys(kind === 'bm' ? c.bm || {} : c.w || {});
    if (!ids.length) continue;
    let qs;
    try { qs = await C.getQs(key); } catch { continue; }
    const set = new Set(ids);
    qs.filter((q) => set.has(q.id)).forEach((q) => items.push({ key, q }));
  }
  if (!items.length) return C.go('#/review');
  runQuiz(shuffle(items).slice(0, 30), { title: kind === 'bm' ? 'বুকমার্ক' : kind === 'due' ? 'আজকের রিভিশন' : 'ভুলগুলো', back: '#/review' });
}

// ---------------- quiz runner for mixed sets ----------------
function runQuiz(items, { title, onDone, back = '#/' }) {
  let i = 0;
  let score = 0;
  const picks = {};
  const draw = () => {
    const { key, q } = items[i];
    const picked = picks[i] ?? -1;
    const done = picked >= 0;
    const loc = findChapter(C.cur, key);
    C.root.innerHTML = `
      <div class="runbar"><span class="small grow"><b>${esc(title)}</b> · ${toBn(i + 1)}/${toBn(items.length)}</span>
        <span class="chip ok">${ic('check')} ${toBn(score)}</span></div>
      ${progressBar(((i + (done ? 1 : 0)) / items.length) * 100)}
      <p class="small muted" style="margin:10px 4px 6px">${esc(loc ? `${loc.subject.name} · ${loc.chapter.name}` : '')}</p>
      <div id="qbox">${questionHtml(q, { number: i + 1, picked, reveal: done, showExpl: done })}</div>
      ${done ? `<div class="q-actions"><button class="btn ghost small" id="tk">বুঝিনি — শিক্ষককে জিজ্ঞেস করো</button><button class="btn ghost small" id="rp">${ic('alert')} প্রশ্নে ভুল আছে?</button></div>` : ''}
      <div style="height:70px"></div>
      <div class="bottombar"><button class="btn" id="next" ${done ? '' : 'disabled'}>${i === items.length - 1 ? 'ফল দেখো' : 'পরের প্রশ্ন →'}</button></div>`;
    if (done) $('.opts', C.root).classList.add('locked');
    $$('.opt', C.root).forEach((b) => b.onclick = () => {
      if (picks[i] !== undefined) return;
      const p = +b.dataset.opt;
      picks[i] = p;
      const ok = C.answer(key, q, p);
      if (ok) score++;
      if (navigator.vibrate) navigator.vibrate(ok ? 20 : [40, 40, 40]);
      draw();
      if (!ok) setTimeout(() => { const ex = $('.expl', C.root); if (ex) ex.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
    });
    if ($('#tk')) $('#tk').onclick = () => C.openTicket(key, q, picked);
    if ($('#rp')) $('#rp').onclick = () => C.openReport(key, q, picked);
    $('#next').onclick = () => {
      if (i < items.length - 1) { i++; draw(); window.scrollTo(0, 0); } else finish();
    };
  };
  const finish = () => {
    if (onDone) onDone(score, items.length);
    import('./analytics.js').then((a) => a.hit('quiz', { always: true }));
    C.saveNow();
    const pct = Math.round((score / items.length) * 100);
    if (items.length >= 5 && pct >= 80) setTimeout(() => celebrate({ level: pct === 100 ? 'perfect' : pct >= 90 ? 'target' : 'good', score, total: items.length, name: (C.profile || {}).name, sub: title, badges: pct === 100 ? ['সব সঠিক'] : [] }), 300);
    const msg = pct === 100 ? 'অসাধারণ! সবগুলো সঠিক!' : pct >= 80 ? 'দারুণ হয়েছে!' : pct >= 50 ? 'ভালো — আরেকটু প্র্যাকটিস করো' : 'চিন্তা নেই, ভুলগুলো রিভিশনে জমা আছে';
    const wrong = items.filter((_, k) => picks[k] !== items[k].q.ans);
    C.root.innerHTML = `<div class="card result-card">
      <div class="pct-ring big-ring" style="--p:${pct}"><b>${toBn(score)}/${toBn(items.length)}</b></div>
      <h2>${msg}</h2><p class="muted">${esc(title)} শেষ।${wrong.length ? ` ${toBn(wrong.length)}টি ভুল "রিভিশন"-এ জমা হয়েছে।` : ''}</p>
      <div class="row-end" style="justify-content:center"><button class="btn ghost" id="qBack">ফিরে যাও</button>${wrong.length ? `<button class="btn" id="qRev">${ic('refresh')} ভুলগুলো রিভিশন</button>` : ''}</div></div>`;
    $('#qBack').onclick = () => C.go(back);
    if ($('#qRev')) $('#qRev').onclick = () => C.go('#/revise/wrong');
  };
  draw();
}

// ---------------- exam countdown ----------------
export function countdownChip() {
  const p = C.profile;
  if (!p.examDate) return `<button class="cd-chip set" id="cdSet">${ic('calendar')} পরীক্ষার তারিখ দাও</button>`;
  const days = Math.ceil((new Date(p.examDate + 'T09:00:00').getTime() - Date.now()) / DAY);
  if (days < 0) return `<button class="cd-chip" id="cdSet">${ic('calendar')} নতুন পরীক্ষার তারিখ দাও</button>`;
  return `<button class="cd-chip" id="cdSet" title="${esc(p.examName || '')}">${ic('calendar')} ${esc(p.examName || 'পরীক্ষা')}: <b>${days ? `${toBn(days)} দিন বাকি` : 'আজ!'}</b></button>`;
}
export function bindCountdown(after) {
  const b = $('#cdSet');
  if (!b) return;
  b.onclick = () => {
    const p = C.profile;
    const def = p.level === 'hsc' ? 'HSC পরীক্ষা' : 'SSC পরীক্ষা';
    const md = modal(`<h2>${ic('calendar')} পরীক্ষার তারিখ</h2>
      <label class="field"><span>কোন পরীক্ষা</span><input id="cdN" value="${esc(p.examName || def)}" maxlength="40"></label>
      <label class="field"><span>তারিখ</span><input id="cdD" type="date" value="${esc(p.examDate || '')}" min="${dk(Date.now())}"></label>
      <div class="row-end">${p.examDate ? '<button class="btn ghost" id="cdX">সরিয়ে দাও</button>' : ''}<button class="btn" id="cdOk">সেভ</button></div>`);
    $('#cdOk', md.el).onclick = async () => {
      const d = $('#cdD', md.el).value;
      if (!d) return toast('তারিখ বেছে নাও', 'bad');
      p.examDate = d; p.examName = $('#cdN', md.el).value.trim() || def;
      await C.S.saveProfile(C.user.uid, { examDate: p.examDate, examName: p.examName });
      md.close(); toast(`সেভ হয়েছে — ${fmtDate(new Date(`${d}T09:00:00`).getTime())}`, 'ok'); after();
    };
    if ($('#cdX', md.el)) $('#cdX', md.el).onclick = async () => { p.examDate = ''; await C.S.saveProfile(C.user.uid, { examDate: '' }); md.close(); after(); };
  };
}
