// "আমার প্রোগ্রেস" — what keeps a student coming back:
// - level and XP, and badges for real milestones (a new one gets a celebration)
// - the weekly leaderboard (MCQs answered this week; whole country or own class)
// - weak chapters, with a practice button and the book that covers that subject
// - a report to send a parent on WhatsApp
// - an exam plan from the exam date: how many chapters a day, and today's chapters
// - challenge a friend: the same 10 questions, results side by side
import { $, $$, esc, toBn, toast, ic, once, modal, questionHtml, shuffle } from './ui.js';
import { xpCard } from './engage.js';
import { findChapter } from './curriculum.js';
import { celebrate } from './celebrate.js';
import { effective } from './coupon.js';

let C = null;
export const setGrowthCtx = (ctx) => { C = ctx; };
const DAY = 86400000;
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// the week starts on Saturday (school week in Bangladesh)
const weekStart = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); const back = (d.getDay() + 1) % 7; return d.getTime() - back * DAY; };

// ---------------- numbers from the student's own progress ----------------
export function statsOf(prog) {
  const p = prog || {};
  const tot = p.tot || {};
  let ch = 0, perfect = 0;
  for (const c of Object.values(p.ch || {})) {
    const ex = Object.values(c.ex || {});
    if (ex.some((e) => e.passed)) ch++;
    if (ex.some((e) => (e.hist || []).some((h) => h.n && h.s === h.n))) perfect++;
  }
  const fb = Object.values(p.fb || {}).reduce((a, e) => a + (e.n || 0), 0);
  const days = Object.keys(p.days || {}).length;
  const ws = weekStart();
  const week = Object.entries(p.days || {}).filter(([d]) => new Date(d + 'T12:00:00').getTime() >= ws).reduce((a, [, n]) => a + n, 0);
  const focus = Object.values(p.focus || {}).reduce((a, n) => a + n, 0);
  return { focus, a: tot.a || 0, c: tot.c || 0, t: tot.t || 0, streak: (p.streak || {}).n || 0, best: (p.streak || {}).best || 0, ch, perfect, fb, days, week, acc: tot.a ? (tot.c || 0) / tot.a : 0 };
}
const LEVELS = [[0, 'নবীন'], [200, 'শিক্ষানবিশ'], [500, 'সার্চী'], [1000, 'অধ্যবসায়ী'], [2000, 'দক্ষ'], [3500, 'চৌকস'], [5500, 'বিশেষজ্ঞ'], [8000, 'মাস্টার'], [12000, 'গ্র্যান্ডমাস্টার'], [18000, 'কিংবদন্তি']];
export function levelOf(st) {
  const xp = st.c + 20 * st.t + 100 * st.ch + 50 * st.fb + (st.focus || 0);
  let i = 0; while (i < LEVELS.length - 1 && xp >= LEVELS[i + 1][0]) i++;
  const next = LEVELS[i + 1];
  return { xp, n: i + 1, name: LEVELS[i][1], next: next ? next[0] : null, from: LEVELS[i][0], pct: next ? Math.round(((xp - LEVELS[i][0]) / (next[0] - LEVELS[i][0])) * 100) : 100 };
}
const BADGES = [
  ['first', '👣', 'প্রথম ধাপ', 'প্রথম MCQ-এর উত্তর', (s) => s.a >= 1],
  ['a100', '🎯', '১০০ MCQ', '১০০টি প্রশ্নের উত্তর', (s) => s.a >= 100],
  ['a1000', '🏹', 'হাজারি', '১০০০টি প্রশ্নের উত্তর', (s) => s.a >= 1000],
  ['a5000', '⚙️', 'MCQ মেশিন', '৫০০০টি প্রশ্নের উত্তর', (s) => s.a >= 5000],
  ['s3', '🔥', '৩ দিনের ধারা', 'টানা ৩ দিন প্র্যাকটিস', (s) => s.best >= 3],
  ['s7', '🗓️', 'সাপ্তাহিক যোদ্ধা', 'টানা ৭ দিন প্র্যাকটিস', (s) => s.best >= 7],
  ['s30', '🏔️', 'মাসজুড়ে অটল', 'টানা ৩০ দিন প্র্যাকটিস', (s) => s.best >= 30],
  ['t1', '📝', 'প্রথম মডেল টেস্ট', 'একটি মডেল টেস্ট দেওয়া', (s) => s.t >= 1],
  ['t25', '📚', 'টেস্ট-প্রেমী', '২৫টি মডেল টেস্ট', (s) => s.t >= 25],
  ['c1', '🏅', 'প্রথম অধ্যায় জয়', 'একটি অধ্যায়ের মডেল টেস্টে পাস', (s) => s.ch >= 1],
  ['c5', '🥈', '৫ অধ্যায় জয়', '৫টি অধ্যায়ে পাস', (s) => s.ch >= 5],
  ['c20', '🥇', '২০ অধ্যায় জয়', '২০টি অধ্যায়ে পাস', (s) => s.ch >= 20],
  ['perfect', '💯', 'পুরো নম্বর', 'কোনো মডেল টেস্টে সব সঠিক', (s) => s.perfect >= 1],
  ['fb', '📖', 'পুরো বইয়ের বীর', 'একটি পুরো বইয়ের পরীক্ষা', (s) => s.fb >= 1],
  ['acc', '🎖️', 'নিখুঁত নিশানা', '২০০+ উত্তরে ৮০%+ সঠিক', (s) => s.a >= 200 && s.acc >= 0.8],
  ['days20', '⏰', 'নিয়মিত', '২০ দিন প্র্যাকটিস', (s) => s.days >= 20],
  ['focus', '🧘', 'মনোযোগী', '৩০০ মিনিট মনোযোগ টাইমার', (s) => s.focus >= 300],
];
// new badges since last time: a small celebration (waits if another celebration is open)
export function checkBadges() {
  if (!C || !C.prog || !C.user) return;
  const st = statsOf(C.prog);
  const have = new Set(C.prog.bd || []);
  const fresh = BADGES.filter((b) => b[4](st) && !have.has(b[0]));
  if (!fresh.length) return;
  C.prog.bd = [...have, ...fresh.map((b) => b[0])];
  C.saveNow();
  const show = () => { if (document.querySelector('.cel')) return setTimeout(show, 1500); celebrate({ level: 'good', name: (C.profile || {}).name, sub: fresh.length > 1 ? `${toBn(fresh.length)}টি নতুন ব্যাজ পেয়েছ!` : `নতুন ব্যাজ: ${fresh[0][2]}`, badges: fresh.map((b) => `${b[1]} ${b[2]}`) }); };
  setTimeout(show, 1200);
}

// ---------------- weekly leaderboard ----------------
// lbw/{week start} holds every student's entry {n, p, lv}; each student writes only their own
let lbAt = 0;
export async function pushWeek(force) {
  if (!C || !C.user || C.staff) return;
  if (!force && Date.now() - lbAt < 10 * 60000) return;
  lbAt = Date.now();
  const st = statsOf(C.prog);
  if (!st.week) return;
  const prof = C.profile || {};
  const parts = String(prof.name || 'শিক্ষার্থী').trim().split(/\s+/);
  const n = (parts[0] + (parts[1] ? ' ' + parts[1][0] + '.' : '')).slice(0, 24);
  pushParent();
  try { await C.S.setOne('lbw', dk(weekStart()), { u: { [C.user.uid]: { n, p: Math.min(st.week, 20000), lv: prof.level || '', s: String(prof.school || '').trim().toLowerCase().slice(0, 60) } } }); } catch { /* not shown this time */ }
}

// ---------------- the page ----------------
export async function renderGrowth() {
  C.setTop('আমার প্রোগ্রেস', true);
  const prof = C.profile || {};
  const st = statsOf(C.prog);
  const lv = levelOf(st);
  const have = new Set(C.prog.bd || []);
  const level = prof.level || 'ssc';
  const subjects = C.levelSubjects(level, C.curTrack());
  // weak chapters: practiced enough, lowest share right
  const weak = Object.entries(C.prog.ch || {}).filter(([, c]) => (c.pa || 0) >= 10).map(([k, c]) => ({ k, pct: Math.round(((c.pc || 0) / c.pa) * 100), n: c.pa, loc: findChapter(C.cur, k) })).filter((x) => x.loc && x.pct < 70).sort((a, b) => a.pct - b.pct).slice(0, 5);
  C.root.innerHTML = `<section class="gr-hero"><div class="gr-lv"><span>লেভেল</span><b>${toBn(lv.n)}</b></div><div class="grow"><h2>${esc(lv.name)}</h2><div class="gr-xp"><i style="width:${lv.pct}%"></i></div>
      <small>${toBn(lv.xp)} XP${lv.next ? ` · পরের লেভেলে আর ${toBn(lv.next - lv.xp)} XP` : ' · সর্বোচ্চ লেভেল!'}</small></div><div class="gr-fire">🔥<b>${toBn(st.streak)}</b><small>দিনের ধারা</small></div></section>
    <div class="gr-stats"><span><b>${toBn(st.week)}</b>এই সপ্তাহে MCQ</span><span><b>${toBn(st.a)}</b>মোট উত্তর</span><span><b>${toBn(Math.round(st.acc * 100))}%</b>সঠিক</span><span><b>${toBn(st.ch)}</b>অধ্যায় জয়</span><span><b>${toBn(st.t)}</b>মডেল টেস্ট</span></div>
    <p class="small muted gr-how">XP = সঠিক উত্তর + প্রতিটি মডেল টেস্টে ২০ + প্রতিটি অধ্যায় পাসে ১০০ + পুরো বইয়ের পরীক্ষায় ৫০</p>
    <div class="card"><div class="row-between"><h3 style="margin:0">এই সপ্তাহের লিডারবোর্ড</h3><div class="pills days" id="lbTabs"><button data-lb="all" class="on">সারাদেশ</button><button data-lb="lv">${esc(level.toUpperCase())}</button>${prof.school ? '<button data-lb="sc">আমার স্কুল</button>' : ''}</div></div><div id="lbBox"><div class="spinner"></div></div><p class="small muted" style="margin:6px 0 0">শনিবার থেকে যত MCQ-এর উত্তর দিয়েছ। প্রতি শনিবার নতুন করে শুরু।</p></div>
    <div class="card"><h3>ব্যাজ (${toBn(BADGES.filter((b) => have.has(b[0]) || b[4](st)).length)}/${toBn(BADGES.length)})</h3><div class="gr-badges">${BADGES.map((b) => { const on = have.has(b[0]) || b[4](st); return `<div class="gr-badge ${on ? 'on' : ''}" title="${esc(b[3])}"><span>${b[1]}</span><b>${esc(b[2])}</b><small>${esc(b[3])}</small></div>`; }).join('')}</div></div>
    <div class="card" id="planBox"></div>
    <div id="grMore"></div>
    <div class="card"><h3>যেসব অধ্যায়ে আরেকটু জোর দাও</h3>${weak.length ? weak.map((w) => `<div class="gr-weak"><div class="grow"><b>${esc(w.loc.chapter.name)}</b><span class="small muted">${esc(w.loc.subject.name)} · ${toBn(w.n)}টি উত্তরে ${toBn(w.pct)}% সঠিক</span><i><em style="width:${w.pct}%"></em></i></div><span class="row"><button class="btn small" data-go="${esc(w.k)}">প্র্যাকটিস</button><button class="btn small ghost" data-chal="${esc(w.k)}">চ্যালেঞ্জ</button></span></div><div class="gr-book" data-bk-sub="${esc(w.loc.subject.name)}"></div>`).join('') : '<p class="muted small" style="margin:0">এখনো এমন কোনো অধ্যায় নেই — দারুণ! (কোনো অধ্যায়ে ১০টির বেশি উত্তর দিলে এখানে হিসাব আসবে)</p>'}</div>
    <div class="card"><h3>অভিভাবককে জানাও</h3><p class="small muted">এই সপ্তাহের প্রোগ্রেস এক ট্যাপে অভিভাবকের WhatsApp-এ পাঠাও।</p>
      <div class="par-link"><button class="btn small" id="parLink">অভিভাবকের জন্য লাইভ লিংক</button><span class="small muted">লিংক খুললেই সবসময়ের আপডেট প্রোগ্রেস দেখবেন — অ্যাকাউন্ট লাগবে না</span></div>
      <div class="form-row"><label class="field"><span>অভিভাবকের মোবাইল</span><input id="parPh" type="tel" value="${esc(prof.parentPhone || '')}" placeholder="01XXXXXXXXX"></label><div class="field" style="align-self:end"><button class="btn block" id="parGo">WhatsApp-এ পাঠাও</button></div></div></div>`;
  if (C.S.engage) {
    const slot = document.createElement('div');
    $('.gr-hero', C.root).replaceWith(slot);
    $('.gr-how', C.root).remove();
    xpCard(slot, { S: C.S, uid: C.user.uid });
  }
  // the leaderboard
  let lbData = null;
  const drawLb = (mode) => {
    const rows = Object.entries((lbData && lbData.u) || {}).map(([uid, x]) => ({ uid, ...x })).filter((x) => mode === 'all' || (mode === 'lv' && x.lv === level) || (mode === 'sc' && x.s && x.s === String(prof.school || '').trim().toLowerCase())).sort((a, b) => b.p - a.p);
    const me = rows.findIndex((x) => x.uid === C.user.uid);
    const medal = (i) => ['🥇', '🥈', '🥉'][i] || toBn(i + 1);
    $('#lbBox').innerHTML = rows.length ? `<ol class="lb-list">${rows.slice(0, 20).map((x, i) => `<li class="${x.uid === C.user.uid ? 'me' : ''}"><span class="lb-r">${medal(i)}</span><b>${esc(x.n)}</b><span>${toBn(x.p)} MCQ</span></li>`).join('')}</ol>${me >= 20 ? `<p class="lb-me">তুমি আছ <b>${toBn(me + 1)}</b> নম্বরে (${toBn(rows[me].p)} MCQ) — আরেকটু চেষ্টায় উপরে উঠবে!</p>` : ''}${me < 0 ? '<p class="small muted">এই সপ্তাহে প্র্যাকটিস করলেই তোমার নাম আসবে।</p>' : ''}`
      : '<p class="muted small">এই সপ্তাহে এখনো কেউ নেই — তুমিই প্রথম হও!</p>';
  };
  pushWeek(true).then(() => C.S.getOne('lbw', dk(weekStart()))).then((d) => { lbData = d; if ($('#lbBox')) drawLb('all'); }).catch(() => { if ($('#lbBox')) $('#lbBox').innerHTML = '<p class="muted small">এখন দেখা যাচ্ছে না।</p>'; });
  $$('[data-lb]').forEach((b) => b.onclick = () => { $$('[data-lb]').forEach((x) => x.classList.toggle('on', x === b)); drawLb(b.dataset.lb); });
  import('./growth-more.js').then((m) => m.fill($('#grMore'))).catch(() => {});
  // the exam plan
  drawPlan(subjects, prof);
  // weak chapters: practice, challenge, and a book for that subject
  $$('[data-go]').forEach((b) => b.onclick = () => C.go('#/c/' + b.dataset.go));
  $$('[data-chal]').forEach((b) => b.onclick = once(b, () => makeChallenge(b.dataset.chal)));
  if (weak.length) C.S.listCached('products', 'published', true).then((ps) => {
    const base = (s) => String(s || '').replace(/\s*(১ম|২য়)\s*পত্র\s*$/, '').trim();
    $$('[data-bk-sub]').forEach((el) => {
      const p = ps.map(effective).find((x) => !x.demo && x.stock !== 0 && base(x.subject) && base(el.dataset.bkSub).includes(base(x.subject)) && (!x.level || x.level === level));
      if (p) { el.innerHTML = `<button class="gr-bookbtn" data-b="${esc(p.id)}">এই বিষয়ে সাহায্য করবে: <b>${esc(p.title)}</b> — ${'৳' + toBn(p.price)} →</button>`; el.querySelector('button').onclick = () => C.go('#/book/' + p.id); }
    });
  }).catch(() => {});
  // the parent's report
  $('#parLink').onclick = async () => { const link = await parentLink(); try { await navigator.clipboard.writeText(link); toast('লিংক কপি হয়েছে — অভিভাবককে পাঠাও', 'ok'); } catch { modal(`<h2>অভিভাবকের লিংক</h2><input class="input" readonly value="${esc(link)}">`); } };
  $('#parGo').onclick = async () => {
    const ph = String($('#parPh').value || '').replace(/\D/g, '').replace(/^88/, '');
    if (!/^01\d{9}$/.test(ph)) return toast('অভিভাবকের সঠিক মোবাইল নম্বর দাও', 'bad');
    if (ph !== prof.parentPhone) { prof.parentPhone = ph; C.S.saveProfile(C.user.uid, { parentPhone: ph }).catch(() => {}); }
    const msg = `আসসালামু আলাইকুম। ${prof.name || 'আমি'}-এর এই সপ্তাহের পড়াশোনা (Orbit Academy):\n• এই সপ্তাহে ${toBn(st.week)}টি MCQ প্র্যাকটিস\n• মোট সঠিক উত্তরের হার ${toBn(Math.round(st.acc * 100))}%\n• মোট ${toBn(st.ch)}টি অধ্যায়ের মডেল টেস্টে পাস, ${toBn(st.t)}টি মডেল টেস্ট\n• টানা ${toBn(st.streak)} দিন পড়ছি, লেভেল ${toBn(lv.n)} (${lv.name})${weak.length ? `\n• আরও জোর দিতে হবে: ${weak.slice(0, 3).map((w) => w.loc.chapter.name).join(', ')}` : ''}\nদোয়া করবেন।`;
    window.open(`https://wa.me/88${ph}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  };
  checkBadges();
}

// exam plan: chapters not yet passed, spread over the days left (the last week kept for revision)
function drawPlan(subjects, prof) {
  const box = $('#planBox'); if (!box) return;
  if (!prof.examDate) { box.innerHTML = `<h3>পরীক্ষার প্ল্যান</h3><p class="small muted">তারিখ দাও, প্ল্যান বানিয়ে দেব।</p><button class="btn small" id="planSet">পরীক্ষার তারিখ দাও</button>`; $('#planSet').onclick = () => C.go('#/profile'); return; }
  const days = Math.ceil((new Date(prof.examDate + 'T09:00:00').getTime() - Date.now()) / DAY);
  const keyOf = (s, c) => C.keyOf(prof.level || 'ssc', s.id, c.id);
  const all = subjects.flatMap(({ s, chaps }) => chaps.map((c) => ({ s, c, k: keyOf(s, c) })));
  const passed = (k) => Object.values(((C.prog.ch || {})[k] || {}).ex || {}).some((e) => e.passed);
  const left = all.filter((x) => !passed(x.k));
  const study = Math.max(1, days - 7);
  const perDay = left.length ? Math.ceil(left.length / study) : 0;
  const todayList = left.sort((a, b) => (((C.prog.ch || {})[b.k] || {}).pa || 0) - (((C.prog.ch || {})[a.k] || {}).pa || 0)).slice(0, Math.max(1, perDay));
  box.innerHTML = days < 0 ? '<h3>পরীক্ষার প্ল্যান</h3><p>পরীক্ষার তারিখ পার হয়ে গেছে — প্রোফাইল থেকে নতুন তারিখ দাও।</p>'
    : `<h3>পরীক্ষার প্ল্যান — ${esc(prof.examName || 'পরীক্ষা')} আর <b>${toBn(days)}</b> দিন</h3>
      <div class="gr-plan"><span><b>${toBn(all.length - left.length)}/${toBn(all.length)}</b>অধ্যায় পাস</span><span><b>${toBn(left.length)}</b>বাকি</span><span><b>${toBn(perDay)}</b>প্রতিদিন</span><span><b>${toBn(Math.min(7, Math.max(0, days)))}</b>দিন রিভিশন</span></div>
      <div class="gr-xp"><i style="width:${all.length ? Math.round(((all.length - left.length) / all.length) * 100) : 0}%"></i></div>
      ${left.length ? `<p style="margin:10px 0 6px"><b>আজকের লক্ষ্য:</b> এই ${toBn(todayList.length)}টি অধ্যায়ের মডেল টেস্টে পাস করো</p>${todayList.map((x) => `<button class="gr-today" data-go="${esc(x.k)}"><span>${esc(x.c.name)}</span><small>${esc(x.s.name)}</small></button>`).join('')}` : '<p class="ok-text"><b>সব অধ্যায় পাস! এখন রিভিশন আর পুরো বইয়ের পরীক্ষা দাও। 🎉</b></p>'}`;
  $$('#planBox [data-go]').forEach((b) => b.onclick = () => C.go('#/c/' + b.dataset.go));
}

// ---------------- challenge a friend ----------------
// challenges/{id}: 10 questions copied from one chapter, and everyone's result in res.{uid}
export async function makeChallenge(key) {
  if (!C.access(key)) return toast('এই অধ্যায় তোমার জন্য খোলা নেই', 'bad');
  let qs = [];
  try { qs = await C.getQs(key); } catch (e) { return toast(e.message, 'bad'); }
  const pick = shuffle(qs.filter((q) => q.opts && q.opts.length >= 2 && !q.stim)).slice(0, 10).map((q) => ({ id: q.id, stem: q.stem, opts: q.opts, ans: q.ans, ...(q.expl ? { expl: q.expl } : {}) }));
  if (pick.length < 5) return toast('এই অধ্যায়ে যথেষ্ট প্রশ্ন নেই', 'bad');
  const loc = findChapter(C.cur, key);
  const id = C.S.newId('challenges');
  const prof = C.profile || {};
  try { await C.S.setOne('challenges', id, { by: C.user.uid, name: String(prof.name || '').split(/\s+/)[0].slice(0, 24), title: loc ? loc.chapter.name : 'MCQ চ্যালেঞ্জ', sub: loc ? loc.subject.name : '', qs: pick, res: {}, at: Date.now() }, false); } catch (e) { return toast('চ্যালেঞ্জ বানানো গেল না: ' + e.message, 'bad'); }
  C.go('#/ch/' + id);
}
export async function renderChallenge(id) {
  C.setTop('বন্ধুর চ্যালেঞ্জ', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const ch = await C.S.getOne('challenges', id).catch(() => null);
  if (!ch) { C.root.innerHTML = '<div class="card">চ্যালেঞ্জটি পাওয়া যায়নি।</div>'; return; }
  const mine = (ch.res || {})[C.user.uid];
  const link = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#/ch/${id}`;
  const board = Object.entries(ch.res || {}).map(([uid, r]) => ({ uid, ...r })).sort((a, b) => b.s - a.s || a.ms - b.ms);
  const share = `${ch.name || 'আমি'} তোমাকে চ্যালেঞ্জ দিয়েছে! "${ch.title}" — ${toBn(ch.qs.length)}টি MCQ, কে বেশি পারে দেখি 😎 ${link}`;
  C.root.innerHTML = `<div class="card ch-head"><span class="ch-vs">⚔️</span><h2>${esc(ch.title)}</h2><p class="muted small">${esc(ch.sub || '')} · ${toBn(ch.qs.length)}টি MCQ · ৫ মিনিট · ${esc(ch.name || '')}-এর চ্যালেঞ্জ</p>
      ${mine ? '' : `<button class="btn big block" id="chGo">শুরু করো</button>`}
      <div class="row" style="justify-content:center;margin-top:10px"><a class="btn small" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(share)}">বন্ধুকে পাঠাও</a><button class="btn small ghost" id="chCopy">${ic('copy')} লিংক কপি</button></div></div>
    <div class="card"><h3>রেজাল্ট</h3>${board.length ? `<ol class="lb-list">${board.map((r, i) => `<li class="${r.uid === C.user.uid ? 'me' : ''}"><span class="lb-r">${['🥇', '🥈', '🥉'][i] || toBn(i + 1)}</span><b>${esc(r.n)}</b><span>${toBn(r.s)}/${toBn(ch.qs.length)} · ${toBn(Math.round(r.ms / 1000))} সে.</span></li>`).join('')}</ol>` : '<p class="muted small">এখনো কেউ দেয়নি।</p>'}</div>`;
  $('#chCopy').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('লিংক কপি হয়েছে', 'ok'); } catch { toast(link); } };
  if ($('#chGo')) $('#chGo').onclick = () => runChallenge(id, ch);
}
function runChallenge(id, ch) {
  let i = 0, score = 0;
  const t0 = Date.now();
  const LIMIT = 5 * 60000;
  let over = false;
  let timer = null;
  const left = () => { const s = Math.max(0, Math.ceil((t0 + LIMIT - Date.now()) / 1000)); return `${toBn(Math.floor(s / 60))}:${toBn(String(s % 60).padStart(2, '0'))}`; };
  const stop = () => { over = true; clearInterval(timer); removeEventListener('hashchange', stop); };
  addEventListener('hashchange', stop); // leaving the page ends the attempt without saving
  const draw = () => {
    if (over) return;
    const q = ch.qs[i];
    C.root.innerHTML = `<div class="ch-top"><b>${toBn(i + 1)}/${toBn(ch.qs.length)}</b><i><em style="width:${(i / ch.qs.length) * 100}%"></em></i><span id="chT">⏱ ${left()}</span><span>✅ ${toBn(score)}</span></div><div class="card">${questionHtml(q, { number: i + 1 })}</div>`;
    $$('.opt').forEach((b) => b.onclick = () => {
      const pick = +b.dataset.opt;
      const ok = pick === q.ans;
      if (ok) score++;
      $$('.opt').forEach((x, k) => { x.disabled = true; if (k === q.ans) x.classList.add('correct'); else if (k === pick) x.classList.add('wrong'); });
      setTimeout(() => { i++; if (i < ch.qs.length) draw(); else finish(); }, ok ? 600 : 1300);
    });
  };
  const finish = async () => {
    if (over) return;
    stop();
    const ms = Math.min(LIMIT, Date.now() - t0);
    const prof = C.profile || {};
    const parts = String(prof.name || 'শিক্ষার্থী').trim().split(/\s+/);
    try { await C.S.setOne('challenges', id, { res: { [C.user.uid]: { n: (parts[0] + (parts[1] ? ' ' + parts[1][0] + '.' : '')).slice(0, 24), s: score, ms } } }); } catch (e) { toast('ফল জমা হয়নি: ' + e.message, 'bad'); }
    if (score / ch.qs.length >= 0.8) celebrate({ level: score === ch.qs.length ? 'perfect' : 'target', score, total: ch.qs.length, name: prof.name, sub: `চ্যালেঞ্জ: ${ch.title}` });
    renderChallenge(id);
  };
  timer = setInterval(() => {
    const el = document.getElementById('chT');
    if (el) el.textContent = `⏱ ${left()}`;
    if (Date.now() - t0 >= LIMIT) { toast('সময় শেষ!'); finish(); }
  }, 500);
  draw();
}
export const weekId = () => dk(weekStart());

// ---------------- the parent's link: keep its summary fresh ----------------
export async function pushParent() {
  if (!C || !C.user) return;
  const prof = C.profile || {};
  if (!prof.parentToken) return;
  const st = statsOf(C.prog); const lv = levelOf(st);
  const weak = Object.entries(C.prog.ch || {}).filter(([, c]) => (c.pa || 0) >= 10).map(([k, c]) => ({ loc: findChapter(C.cur, k), p: Math.round(((c.pc || 0) / c.pa) * 100) })).filter((x) => x.loc && x.p < 70).sort((a, b) => a.p - b.p).slice(0, 4).map((x) => ({ n: x.loc.chapter.name, p: x.p }));
  const last = Object.keys(C.prog.days || {}).sort().pop();
  try {
    await C.S.setOne('parents', prof.parentToken, { uid: C.user.uid, name: String(prof.name || '').split(/\s+/)[0].slice(0, 30), level: (prof.level || '').toUpperCase(), week: st.week, acc: Math.round(st.acc * 100), streak: st.streak, ch: st.ch, tests: st.t, lv: lv.n, weak, last: last ? new Date(last + 'T20:00:00').getTime() : 0, exam: prof.examDate ? `${prof.examName || 'পরীক্ষা'} — ${prof.examDate}` : '' });
  } catch { /* next time */ }
}
export async function parentLink() {
  const prof = C.profile || {};
  if (!prof.parentToken) {
    const A = 'abcdefghjkmnpqrstuvwxyz23456789';
    prof.parentToken = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => A[b % A.length]).join('');
    await C.S.saveProfile(C.user.uid, { parentToken: prof.parentToken });
  }
  await pushParent();
  return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#/parent/${prof.parentToken}`;
}
