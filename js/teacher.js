// Teacher portal: a separate place for teachers. Log in with email or teacher ID; see who saw the
// profile and who booked, classes, income; make exams from the question bank (MCQ, and a written
// part where students send photos of their answer scripts), send them to chosen students, see
// every answer, and mark the written part.
import { initStore, normalizePhone } from './store.js';
import { askLogout } from './password.js';
import { findChapter, chapterKey } from './curriculum.js';
import { bankKey, TRACKS, VERSIONS } from './config.js';
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, fmtDate, fmtTime, questionHtml, setTheme, initTheme, compressImage, installErrorNet } from './ui.js';
import * as shopA from './admin-shop.js';
import * as notes from './notes.js';
// never run inside another site's frame (clickjacking)
if (window.top !== window.self) { document.documentElement.innerHTML = ''; throw new Error('framed'); }

let S = null, user = null, role = null, me = null, cur = null, index = {};
const root = $('#root');
const DAY = 86400000;
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const myName = () => (me && me.name) || user.name || (user.email || '').split('@')[0] || 'শিক্ষক';
const go = (h) => { if (location.hash === h) route(); else location.hash = h; };
// tabs of the old admin panel, as places in this portal
const TAB_TO_HASH = { myclasses: '#/classes', myearn: '#/income', mytutor: '#/profile', notifs: '#/notifs', dash: '#/' };

installErrorNet(() => S, () => user, 'teacher');
initTheme();
$('#themeBtn').innerHTML = ic('moon');
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
$('#outBtn').innerHTML = ic('power');
$('#outBtn').onclick = async () => { if (!(await askLogout())) return; await S.signOut(); location.hash = ''; };

(async function main() {
  try { S = await initStore(); } catch (e) { root.innerHTML = `<div class="card"><h2>সংযোগ হয়নি</h2><p>${esc(e.message)}</p></div>`; return; }
  if (S.mode === 'local') $('#demoBanner').classList.remove('hidden');
  S.onAuth(async (u) => {
    user = u;
    $('#outBtn').classList.toggle('hidden', !u);
    if (!u) { notes.stopNotes(); $('#tpNav').classList.add('hidden'); $('#bellBtn').classList.add('hidden'); return renderLogin(); }
    root.innerHTML = '<div class="spinner"></div>';
    role = await S.isAdmin(u);
    if (!role) return renderNotTeacher();
    localStorage.setItem('orbit_is_staff', '1'); // this browser's visits no longer count in analytics
    me = role === 'teacher' ? await S.getStaff(u.uid).catch(() => null) : { name: u.name, perms: null };
    [cur, index] = await Promise.all([S.getCurriculum(), S.getIndex().catch(() => ({}))]);
    shopA.setShopAdminCtx({
      get S() { return S; }, get user() { return user; }, get role() { return role; }, get cur() { return cur; },
      get perms() { return ['tutor', ...((me && me.perms) || [])]; },
      goTab: (t) => { if (TAB_TO_HASH[t]) go(TAB_TO_HASH[t]); else location.href = 'admin.html?stay=1'; },
      adminName: () => myName(),
    });
    $('#bellBtn').classList.remove('hidden');
    $('#bellBtn').onclick = () => go('#/notifs');
    notes.startNotes(S, u.uid, { onChange: (n) => notes.bellBadge($('#bellBtn'), n), open: (link) => go(TAB_TO_HASH[link] || (link && link.startsWith('#') ? link : '#/notifs')) });
    startPresence();
    route();
  });
})();
window.addEventListener('hashchange', () => { if (user && role) route(); });

// ---------------- login ----------------
function renderLogin() {
  root.innerHTML = `<div class="auth-box"><div class="brand-hero"><img src="icons/icon-192.png" alt="" style="width:84px;height:84px;border-radius:22px;box-shadow:var(--shadow)">
      <h1>শিক্ষক পোর্টাল</h1><p class="muted">Orbit Academy-র শিক্ষকদের জন্য</p></div>
    <div class="card">
      <label class="field"><span>ইমেইল অথবা শিক্ষক আইডি</span><input id="em" autocomplete="username" placeholder="teacher@example.com বা T12345"></label>
      <label class="field"><span>পাসওয়ার্ড</span><input id="pw" type="password" autocomplete="current-password"></label>
      <button class="btn block big" id="go">লগইন</button>
      <div class="or">অথবা</div><button class="btn ghost block" id="gg">Google দিয়ে লগইন</button>
      <p class="small muted" style="margin-top:12px">আইডি-পাসওয়ার্ড অ্যাডমিন দেন। পাসওয়ার্ড ভুলে গেলে অ্যাডমিনকে বলুন — তিনি রিসেট লিংক পাঠাবেন।</p></div></div>`;
  const doLogin = async () => {
    let id = $('#em').value.trim();
    const pw = $('#pw').value;
    if (!id || !pw) return toast('আইডি/ইমেইল ও পাসওয়ার্ড দিন', 'bad');
    try {
      if (!id.includes('@')) { const em = await S.emailForStaffId(id); if (!em) return toast('এই শিক্ষক আইডি পাওয়া যায়নি', 'bad'); id = em; }
      await S.signIn(id, pw);
    } catch (e) { toast(e.message, 'bad'); }
  };
  $('#go').onclick = doLogin;
  $('#pw').onkeydown = (e) => { if (e.key === 'Enter') doLogin(); };
  $('#gg').onclick = async () => { try { await S.signInGoogle(); } catch (e) { toast(e.message, 'bad'); } };
}
function renderNotTeacher() {
  root.innerHTML = `<div class="card auth-box" style="text-align:center"><h2>${ic('lock')} এটা শিক্ষকের অ্যাকাউন্ট নয়</h2>
    <p>আপনি <b>${esc(user.email || '')}</b> দিয়ে লগইন করেছেন। শিক্ষক হলে অ্যাডমিনকে বলুন আপনাকে "স্টাফ ও শিক্ষক"-এ যোগ করতে।</p>
    <div class="row-end" style="justify-content:center"><a class="btn ghost" href="./">ছাত্রদের অ্যাপে যান</a></div></div>`;
}

// ---------------- frame ----------------
const NAV = [['#/', 'grid', 'ড্যাশবোর্ড'], ['#/classes', 'calendar', 'ক্লাস'], ['#/exams', 'list', 'পরীক্ষা'], ['#/check', 'edit', 'খাতা দেখা'], ['#/income', 'wallet', 'আয়'], ['#/profile', 'user', 'প্রোফাইল']];
let checkCount = 0;
function drawNav(active) {
  const nav = $('#tpNav');
  nav.classList.remove('hidden');
  const other = role === 'owner' || ((me && me.perms) || []).some((p) => p !== 'tutor');
  nav.innerHTML = `<div class="tp-me"><span class="st-av">${esc(myName().slice(0, 1))}</span><div><b>${esc(myName())}</b><span class="small muted">${esc((me && me.title) || (role === 'owner' ? 'মালিক' : 'শিক্ষক'))}${me && me.code ? ` · ${esc(me.code)}` : ''}</span></div></div>
    ${NAV.map(([h, i, n]) => `<a href="${h}" class="${active === h ? 'on' : ''}">${ic(i)}<span>${n}</span>${h === '#/check' && checkCount ? `<em>${toBn(checkCount)}</em>` : ''}</a>`).join('')}
    ${other ? `<a href="admin.html?stay=1" class="tp-admin">${ic('sliders')}<span>অ্যাডমিন প্যানেল</span></a>` : ''}`;
}
function page(title, sub, active) {
  drawNav(active);
  document.title = `${title} — শিক্ষক পোর্টাল`;
  root.innerHTML = `<div class="tp-inner"><div class="page-h"><div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div></div><div id="view"></div></div>`;
  window.scrollTo(0, 0);
  return $('#view');
}
async function refreshCheckCount() {
  try { const subs = await S.list('tsubs', 'tid', user.uid); checkCount = subs.filter((s) => s.status === 'submitted').length; } catch { checkCount = 0; }
}

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  refreshCheckCount().then(() => drawNav('#/' + (parts[0] && ['classes', 'exams', 'check', 'income', 'profile'].includes(parts[0]) ? parts[0] : '')));
  switch (parts[0]) {
    case 'classes': return shopA.renderMyClasses(page('আমার ক্লাস', 'বুকিং, টিউশনের রিকোয়েস্ট ও বিরতি', '#/classes'));
    case 'income': { const el = page('আমার আয়', 'ব্যালেন্স, কোন ক্লাস থেকে কত, টাকা তোলা', '#/income'); return Promise.resolve(shopA.renderMyEarnings(el)).then(() => import('./admin-coupons.js')).then((m) => m.myCommissions(el, S, user.uid)).catch(() => {}); }
    case 'profile': return shopA.renderMyTutor(page('আমার প্রোফাইল', 'বিষয়, দাম ও সপ্তাহের ফাঁকা সময়', '#/profile'));
    case 'notifs': return notes.renderNotes(page('নোটিফিকেশন', '', ''));
    case 'exams': return parts[1] === 'new' ? renderBuilder() : parts[1] ? renderExamResults(parts[1]) : renderExams();
    case 'sub': return renderSubmission(parts[1]);
    case 'check': return renderCheck();
    default: return renderHome();
  }
}

// "online now" while the portal is open
let presenceTimer = null;
async function startPresence() {
  clearInterval(presenceTimer);
  const t = await S.getOne('tutors', user.uid).catch(() => null);
  if (!t) return;
  const beat = () => { if (!document.hidden) S.setOne('tutors', user.uid, { lastSeen: Date.now() }).catch(() => {}); };
  beat();
  presenceTimer = setInterval(beat, 60000);
  document.addEventListener('visibilitychange', beat);
  addEventListener('pagehide', () => { S.setOne('tutors', user.uid, { lastSeen: 0 }).catch(() => {}); });
}

// ---------------- home: who saw, who booked, exams; then the day ----------------
async function renderHome() {
  const v = page('ড্যাশবোর্ড', 'এক নজরে আপনার ছাত্র, ক্লাস, পরীক্ষা ও আয়', '#/');
  v.innerHTML = '<div class="spinner"></div>';
  const safe = (p, d = []) => p.catch(() => d);
  const [stats, bookings, exams, subs] = await Promise.all([safe(S.getOne('tstats', user.uid), null), safe(S.list('bookings', 'tid', user.uid)), safe(S.list('texams', 'tid', user.uid)), safe(S.list('tsubs', 'tid', user.uid))]);
  const since = (days) => Date.now() - days * DAY;
  const views = (days) => Object.entries((stats && stats.v) || {}).filter(([d]) => d >= dk(since(days))).reduce((a, [, n]) => a + n, 0);
  const live = bookings.filter((b) => !['declined', 'cancelled'].includes(b.status));
  const recent = live.filter((b) => (b.createdAt || 0) >= since(30));
  const bookers30 = new Set(recent.map((b) => b.uid)).size;
  const v30 = views(30);
  const conv = v30 ? Math.round((bookers30 / v30) * 100) : 0;
  const allStudents = new Set(live.map((b) => b.uid));
  const repeat = [...allStudents].filter((u) => live.filter((b) => b.uid === u).length > 1).length;
  const byDur = {};
  for (const b of live.filter((x) => x.type === 'session')) byDur[b.dur] = (byDur[b.dur] || 0) + 1;
  const tuition = live.filter((b) => b.type === 'tuition').length;
  const toCheck = subs.filter((s) => s.status === 'submitted').length;
  const avg = subs.length ? Math.round(subs.reduce((a, s) => a + (s.total ? s.score / s.total : 0), 0) / subs.length * 100) : 0;
  // bookings per month, last 6 months
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const MN = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুলা', 'আগ', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
  const perM = months.map((m) => live.filter((b) => dk(b.createdAt || 0).slice(0, 7) === m).length);
  const top = Math.max(1, ...perM);
  v.innerHTML = `
    <div class="card funnel-card"><h3>${ic('users')} গত ৩০ দিনে কতজন দেখল, কতজন বুক করল</h3>
      <div class="funnel">
        <div class="f1"><b>${toBn(v30)}</b><span>প্রোফাইল দেখেছে</span></div>
        <div class="f2" style="width:${v30 ? Math.max(18, Math.round(bookers30 / v30 * 100)) : 18}%"><b>${toBn(bookers30)}</b><span>বুক করেছে</span></div>
      </div>
      <p class="small muted" style="margin:8px 0 0">${v30 ? `প্রতি ১০০ জনে <b>${toBn(conv)}</b> জন বুক করছে।${conv < 10 ? ' প্রোফাইলে ছবি, পরিচয় আর ফাঁকা সময় বাড়ালে বুকিং বাড়ে।' : ''}` : 'ছাত্ররা আপনার প্রোফাইল খুললে এখানে হিসাব আসবে।'} গত ৭ দিনে দেখেছে ${toBn(views(7))} জন।</p></div>
    <div class="t-kpis">
      <a href="#/classes"><b>${toBn(allStudents.size)}</b><span>মোট ছাত্র</span></a>
      <a href="#/classes"><b>${toBn(live.length)}</b><span>মোট বুকিং</span></a>
      <a href="#/classes"><b>${toBn(repeat)}</b><span>আবার বুক করেছে</span></a>
      <a href="#/classes"><b>${toBn(tuition)}</b><span>মাসিক টিউশন</span></a>
      <a href="#/exams"><b>${toBn(exams.length)}</b><span>পরীক্ষা পাঠিয়েছেন</span></a>
      <a href="#/exams"><b>${toBn(subs.length)}</b><span>জমা পড়েছে</span></a>
      <a href="#/check" class="${toCheck ? 'warn' : ''}"><b>${toBn(toCheck)}</b><span>খাতা দেখা বাকি</span></a>
      <a href="#/exams"><b>${toBn(avg)}%</b><span>ছাত্রদের গড় MCQ</span></a>
    </div>
    <div class="t-cols"><div class="card"><h3>${ic('chart')} মাসে কতগুলো বুকিং</h3><div class="earn-bars">${months.map((m, i) => `<div class="eb"><span class="ebv">${perM[i] ? toBn(perM[i]) : ''}</span><i style="height:${Math.round(perM[i] / top * 100)}%"></i><span class="ebl">${MN[+m.slice(5) - 1]}</span></div>`).join('')}</div></div>
      <div class="card"><h3>${ic('clock')} কোন দৈর্ঘ্যের ক্লাস বেশি</h3>${Object.keys(byDur).length || tuition ? `${Object.entries(byDur).sort((a, b) => b[1] - a[1]).map(([d, n]) => `<div class="full-row"><span class="grow">${d < 60 ? `${toBn(d)} মিনিট` : `${toBn(d / 60)} ঘণ্টা`}<span class="full-bar"><i style="width:${Math.round(n / live.length * 100)}%;background:var(--brand)"></i></span></span><b>${toBn(n)}</b></div>`).join('')}${tuition ? `<div class="full-row"><span class="grow">মাসিক টিউশন<span class="full-bar"><i style="width:${Math.round(tuition / live.length * 100)}%;background:var(--accent)"></i></span></span><b>${toBn(tuition)}</b></div>` : ''}` : '<p class="muted">এখনো বুকিং নেই।</p>'}</div></div>
    <div id="dayDash"></div>`;
  shopA.renderTeacherDash($('#dayDash', v));
}

// ---------------- exams list ----------------
async function renderExams() {
  const v = page('পরীক্ষা', 'প্রশ্নব্যাংক থেকে MCQ বাছাই + লিখিত অংশ, বাছাই করা ছাত্রদের পাঠান', '#/exams');
  v.innerHTML = '<div class="spinner"></div>';
  const [exams, subs] = await Promise.all([S.list('texams', 'tid', user.uid).catch(() => []), S.list('tsubs', 'tid', user.uid).catch(() => [])]);
  exams.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  v.innerHTML = `<div class="row-between" style="margin-bottom:12px"><span class="muted small">মোট ${toBn(exams.length)}টি পরীক্ষা</span><a class="btn big" href="#/exams/new">${ic('plus')} নতুন পরীক্ষা</a></div>
    ${exams.length ? `<div class="tx-list">${exams.map((e) => {
      const ss = subs.filter((s) => s.eid === e.id);
      const avg = ss.length ? Math.round(ss.reduce((a, s) => a + (s.total ? s.score / s.total : 0), 0) / ss.length * 100) : null;
      const pend = ss.filter((s) => s.status === 'submitted').length;
      return `<a class="tx-row" href="#/exams/${esc(e.id)}"><span class="tx-ico">${icon('list')}</span><span class="grow"><b>${esc(e.title)}</b>
        <span class="small muted">${toBn(e.nMcq || 0)} MCQ${e.nCq ? ` + ${toBn(e.nCq)} লিখিত` : ''} · ${toBn(e.minutes)} মিনিট · ${fmtDate(e.createdAt)}${e.due ? ` · শেষ ${fmtDate(new Date(e.due + 'T23:59').getTime())}` : ''}</span></span>
        <span class="tx-stat"><b>${toBn(ss.length)}/${toBn((e.to || []).length)}</b><span>জমা</span></span>
        ${avg !== null ? `<span class="tx-stat"><b>${toBn(avg)}%</b><span>গড়</span></span>` : ''}${pend ? `<span class="chip warn">${toBn(pend)} খাতা বাকি</span>` : ''}</a>`; }).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('list')}</div>এখনো কোনো পরীক্ষা বানাননি।<br><span class="small muted">"নতুন পরীক্ষা" চেপে প্রশ্নব্যাংক থেকে প্রশ্ন বেছে ছাত্রদের পাঠান।</span></div>`}`;
}

// ---------------- exam builder ----------------
let draft = null;
const newDraft = () => ({ title: '', info: '', minutes: 30, due: '', showAns: true, shuffle: true, mcq: [], cq: [], to: {}, pick: { level: 'hsc', sid: '', track: 'board', ver: 'bn', key: '', topic: '', q: '' } });
async function renderBuilder() {
  if (!draft) draft = newDraft();
  const v = page('নতুন পরীক্ষা', 'প্রশ্ন বাছাই → লিখিত অংশ → ছাত্র বাছাই → পাঠান', '#/exams');
  const d = draft;
  const lv = cur.levels[d.pick.level] || { subjects: [] };
  if (!d.pick.sid || !lv.subjects.some((s) => s.id === d.pick.sid)) d.pick.sid = (lv.subjects[0] || {}).id || '';
  const subj = lv.subjects.find((s) => s.id === d.pick.sid);
  const chaps = subj ? subj.chapters.map((c) => ({ c, key: bankKey(chapterKey(d.pick.level, subj.id, c.id), d.pick.track, d.pick.ver) })).filter((x) => index[x.key]) : [];
  const myStudents = await studentsOfMine();
  const cqMarks = d.cq.reduce((a, c) => a + (+c.marks || 0), 0);
  v.innerHTML = `
    <div class="bx-steps"><span class="${d.title ? 'ok' : ''}">১ তথ্য</span><span class="${d.mcq.length ? 'ok' : ''}">২ MCQ (${toBn(d.mcq.length)})</span><span class="${d.cq.length ? 'ok' : ''}">৩ লিখিত (${toBn(d.cq.length)})</span><span class="${Object.keys(d.to).length ? 'ok' : ''}">৪ ছাত্র (${toBn(Object.keys(d.to).length)})</span></div>
    <div class="card"><h3>${ic('edit')} ১. পরীক্ষার তথ্য</h3>
      <label class="field"><span>নাম *</span><input id="bT" value="${esc(d.title)}" placeholder="যেমন: ভেক্টর অধ্যায় — সাপ্তাহিক পরীক্ষা"></label>
      <label class="field"><span>নির্দেশনা (ঐচ্ছিক)</span><textarea id="bI" rows="2" placeholder="যেমন: লিখিত অংশ খাতায় লিখে প্রতিটি পাতার ছবি তুলে দাও">${esc(d.info)}</textarea></label>
      <div class="form-row3"><label class="field"><span>সময় (মিনিট)</span><input id="bM" type="number" min="5" max="300" value="${d.minutes}"></label>
        <label class="field"><span>শেষ তারিখ (ঐচ্ছিক)</span><input id="bD" type="date" value="${esc(d.due)}"></label><span></span></div>
      <label class="check"><input type="checkbox" id="bA" ${d.showAns ? 'checked' : ''}> জমা দেওয়ার পর ছাত্র সঠিক উত্তর ও ব্যাখ্যা দেখবে</label>
      <label class="check"><input type="checkbox" id="bS" ${d.shuffle ? 'checked' : ''}> প্রতিটি ছাত্রের জন্য প্রশ্ন ও অপশনের ক্রম এলোমেলো (দেখাদেখি কমে)</label></div>
    <div class="card"><div class="row-between"><h3 style="margin:0">${ic('list')} ২. প্রশ্নব্যাংক থেকে MCQ বাছাই</h3><span class="chip ${d.mcq.length ? 'ok' : ''}">বাছাই ${toBn(d.mcq.length)}টি</span></div>
      <div class="bx-pick">
        <select class="input" id="pL">${Object.entries(cur.levels).map(([k, l]) => `<option value="${k}" ${k === d.pick.level ? 'selected' : ''}>${esc(l.name || k.toUpperCase())}</option>`).join('')}</select>
        <select class="input" id="pS">${lv.subjects.map((s) => `<option value="${esc(s.id)}" ${s.id === d.pick.sid ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
        <select class="input" id="pT">${Object.values(TRACKS).map((t) => `<option value="${t.id}" ${t.id === d.pick.track ? 'selected' : ''}>${esc(t.short)}</option>`).join('')}</select>
        <select class="input" id="pV">${Object.values(VERSIONS).map((x) => `<option value="${x.id}" ${x.id === d.pick.ver ? 'selected' : ''}>${esc(x.short)}</option>`).join('')}</select></div>
      ${chaps.length ? `<div class="pills days subj-pills" style="margin:10px 0">${chaps.map((x) => `<button data-ch="${esc(x.key)}" class="${x.key === d.pick.key ? 'on' : ''}">${esc(x.c.name)}<em>${toBn(index[x.key].count || 0)}</em></button>`).join('')}</div>` : '<p class="muted">এই বিষয়/স্ট্যান্ডার্ডে এখনো পাবলিশড অধ্যায় নেই।</p>'}
      <div id="qPick"></div></div>
    <div class="card"><div class="row-between"><h3 style="margin:0">${ic('edit')} ৩. লিখিত অংশ (CQ) — ঐচ্ছিক</h3><span class="small muted">মোট ${toBn(cqMarks)} নম্বর</span></div>
      <p class="small muted">ছাত্র খাতায় লিখে প্রতিটি প্রশ্নের উত্তরের ছবি তুলে পাঠাবে; আপনি দেখে নম্বর দেবেন।</p>
      <div id="cqList">${d.cq.map((c, i) => `<div class="cq-item"><span class="cq-no">${toBn(i + 1)}</span><div class="grow"><textarea class="input" rows="3" data-cqt="${i}" placeholder="প্রশ্ন / উদ্দীপক ও ক, খ, গ, ঘ">${esc(c.text)}</textarea>
        ${c.img ? `<img src="${esc(c.img)}" class="cq-img" alt="">` : ''}<div class="row"><label class="small">নম্বর <input class="input" type="number" min="1" max="100" data-cqm="${i}" value="${c.marks}" style="width:70px"></label>
        <label class="btn small ghost" style="cursor:pointer">${ic('image')} ${c.img ? 'ছবি বদলান' : 'ছবি দিন'}<input type="file" accept="image/*" data-cqi="${i}" hidden></label><button class="btn small ghost" data-cqx="${i}">${ic('trash')}</button></div></div></div>`).join('')}</div>
      <button class="btn ghost" id="cqAdd">${ic('plus')} লিখিত প্রশ্ন যোগ</button></div>
    <div class="card"><div class="row-between"><h3 style="margin:0">${ic('users')} ৪. কাকে পাঠাবেন</h3><span class="chip ${Object.keys(d.to).length ? 'ok' : ''}">${toBn(Object.keys(d.to).length)} জন</span></div>
      ${myStudents.length ? `<p class="small muted">আপনার ছাত্ররা (যারা আপনার কাছে ক্লাস/টিউশন নিয়েছে):</p><div class="pills">${myStudents.map((s) => `<button data-st="${esc(s.uid)}" class="${d.to[s.uid] ? 'on' : ''}">${esc(s.name || 'ছাত্র')}<em>${esc(s.phone || '')}</em></button>`).join('')}</div>` : ''}
      <div class="row" style="margin-top:10px"><input class="input" id="stQ" placeholder="মোবাইল নম্বর বা ছাত্র আইডি (OA-…) দিয়ে খুঁজুন" style="flex:1;min-width:200px"><button class="btn ghost" id="stFind">${ic('search')} খুঁজুন</button></div>
      <div id="stRes"></div>
      ${Object.keys(d.to).length ? `<div class="st-chosen">${Object.entries(d.to).map(([uid, s]) => `<span class="chip">${esc(s.name || 'ছাত্র')} <button class="linkbtn" data-unst="${esc(uid)}">✕</button></span>`).join('')}</div>` : ''}</div>
    <div class="buybar"><div class="grow"><span class="small muted">${toBn(d.mcq.length)} MCQ${d.cq.length ? ` + ${toBn(d.cq.length)} লিখিত (${toBn(cqMarks)} নম্বর)` : ''} · ${toBn(d.minutes)} মিনিট</span><b>${toBn(Object.keys(d.to).length)} জন ছাত্র</b></div>
      <button class="btn ghost" id="bReset">নতুন করে</button><button class="btn big" id="bSend">${ic('send')} পাঠান</button></div>`;
  // keep typed values in the draft
  const keep = () => { d.title = $('#bT').value.trim(); d.info = $('#bI').value.trim(); d.minutes = Math.max(5, Math.min(300, +$('#bM').value || 30)); d.due = $('#bD').value; d.showAns = $('#bA').checked; d.shuffle = $('#bS').checked; };
  ['#bT', '#bI', '#bM', '#bD'].forEach((s) => { $(s).oninput = keep; });
  ['#bA', '#bS'].forEach((s) => { $(s).onchange = keep; });
  $('#pL').onchange = (e) => { keep(); d.pick.level = e.target.value; d.pick.sid = ''; d.pick.key = ''; renderBuilder(); };
  $('#pS').onchange = (e) => { keep(); d.pick.sid = e.target.value; d.pick.key = ''; renderBuilder(); };
  $('#pT').onchange = (e) => { keep(); d.pick.track = e.target.value; d.pick.key = ''; renderBuilder(); };
  $('#pV').onchange = (e) => { keep(); d.pick.ver = e.target.value; d.pick.key = ''; renderBuilder(); };
  $$('[data-ch]').forEach((b) => b.onclick = () => { keep(); d.pick.key = b.dataset.ch; d.pick.topic = ''; d.pick.q = ''; renderBuilder(); });
  if (d.pick.key) drawQPick();
  // written part
  $('#cqAdd').onclick = () => { keep(); d.cq.push({ text: '', marks: 10, img: '' }); renderBuilder(); };
  $$('[data-cqt]').forEach((t) => t.oninput = () => { d.cq[+t.dataset.cqt].text = t.value; });
  $$('[data-cqm]').forEach((t) => t.oninput = () => { d.cq[+t.dataset.cqm].marks = Math.max(1, +t.value || 1); });
  $$('[data-cqx]').forEach((b) => b.onclick = () => { keep(); d.cq.splice(+b.dataset.cqx, 1); renderBuilder(); });
  $$('[data-cqi]').forEach((inp) => inp.onchange = async () => { try { keep(); d.cq[+inp.dataset.cqi].img = await compressImage(inp.files[0], 1000, 200000); renderBuilder(); } catch (e) { toast(e.message, 'bad'); } });
  // students
  $$('[data-st]').forEach((b) => b.onclick = () => { keep(); const s = myStudents.find((x) => x.uid === b.dataset.st); if (d.to[s.uid]) delete d.to[s.uid]; else d.to[s.uid] = { name: s.name, phone: s.phone }; renderBuilder(); });
  $$('[data-unst]').forEach((b) => b.onclick = () => { keep(); delete d.to[b.dataset.unst]; renderBuilder(); });
  const find = async () => {
    const raw = $('#stQ').value.trim();
    const q = /^OA-/i.test(raw) ? raw.toUpperCase() : normalizePhone(raw);
    if (!q) return toast('সঠিক মোবাইল নম্বর বা ছাত্র আইডি দিন', 'bad');
    $('#stRes').innerHTML = '<div class="spinner"></div>';
    let res = [];
    try { res = await S.findStudent(q); } catch (e) { $('#stRes').innerHTML = `<p class="bad-text">${esc(e.message)}</p>`; return; }
    $('#stRes').innerHTML = res.length ? res.map((s) => `<div class="txrow"><span><b>${esc(s.name || 'ছাত্র')}</b> · ${esc(s.phone || '')} · ${esc(s.sid || '')} · ${esc((s.level || '').toUpperCase())}</span><button class="btn small" data-add="${esc(s.uid)}">${ic('plus')} যোগ</button></div>`).join('') : '<p class="muted small">পাওয়া যায়নি — নম্বর/আইডি ঠিক আছে তো? ছাত্রকে আগে অ্যাপে অ্যাকাউন্ট খুলতে হবে।</p>';
    $$('[data-add]').forEach((b) => b.onclick = () => { keep(); const s = res.find((x) => x.uid === b.dataset.add); d.to[s.uid] = { name: s.name, phone: s.phone }; renderBuilder(); });
  };
  $('#stFind').onclick = find;
  $('#stQ').onkeydown = (e) => { if (e.key === 'Enter') find(); };
  $('#bReset').onclick = async () => { if (await confirmBox('এই ড্রাফট মুছে নতুন করে শুরু করবেন?', 'হ্যাঁ')) { draft = newDraft(); renderBuilder(); } };
  $('#bSend').onclick = once($('#bSend'), async () => { keep(); await sendExam(); });
}
async function drawQPick() {
  const d = draft;
  const box = $('#qPick');
  box.innerHTML = '<div class="spinner"></div>';
  let qs = [];
  try { qs = await S.getQuestions(d.pick.key); } catch (e) { box.innerHTML = `<p class="bad-text">${esc(e.message)}</p>`; return; }
  const topics = [...new Set(qs.map((q) => q.topic).filter(Boolean))];
  const chosen = new Set(d.mcq.map((q) => d.pick.key + '|' + q.id));
  const shown = qs.filter((q) => (!d.pick.topic || q.topic === d.pick.topic) && (!d.pick.q || `${q.stem} ${(q.opts || []).join(' ')}`.toLowerCase().includes(d.pick.q.toLowerCase())));
  box.innerHTML = `${topics.length ? `<div class="pills" style="margin-bottom:8px"><button data-tp="" class="${d.pick.topic ? '' : 'on'}">সব টপিক</button>${topics.map((t) => `<button data-tp="${esc(t)}" class="${d.pick.topic === t ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>` : ''}
    <div class="row-between" style="margin-bottom:8px"><input class="input" id="qQ" placeholder="প্রশ্নে খুঁজুন" value="${esc(d.pick.q)}" style="flex:1;min-width:160px">
      <span class="row"><button class="btn small ghost" id="qAll">দেখানো সব (${toBn(shown.length)})</button><button class="btn small ghost" id="qRand">${ic('refresh')} এলোমেলো ১০টি</button><button class="btn small ghost" id="qNone">এই অধ্যায়ের সব বাদ</button></span></div>
    <div class="qp-list">${shown.slice(0, 300).map((q) => { const k = d.pick.key + '|' + q.id; return `<label class="qp ${chosen.has(k) ? 'on' : ''}"><input type="checkbox" data-q="${esc(q.id)}" ${chosen.has(k) ? 'checked' : ''}>
      <div class="grow">${questionHtml(q, { reveal: true })}</div></label>`; }).join('')}</div>
    ${shown.length > 300 ? `<p class="small muted">প্রথম ৩০০টি দেখানো হচ্ছে — টপিক বা খোঁজা দিয়ে ছোট করুন।</p>` : ''}`;
  $$('.qp .opts', box).forEach((o) => o.classList.add('locked'));
  const add = (q) => { if (!d.mcq.some((x) => x.k === d.pick.key && x.id === q.id)) d.mcq.push(snap(q, d.pick.key)); };
  const rm = (q) => { d.mcq = d.mcq.filter((x) => !(x.k === d.pick.key && x.id === q.id)); };
  const redraw = () => { $$('.bx-steps span')[1].textContent = `২ MCQ (${toBn(d.mcq.length)})`; drawQPick(); };
  $$('[data-q]', box).forEach((c) => c.onchange = () => { const q = qs.find((x) => x.id === c.dataset.q); if (c.checked) add(q); else rm(q); c.closest('.qp').classList.toggle('on', c.checked); $$('.bx-steps span')[1].textContent = `২ MCQ (${toBn(d.mcq.length)})`; });
  $$('[data-tp]', box).forEach((b) => b.onclick = () => { d.pick.topic = b.dataset.tp; drawQPick(); });
  $('#qQ').onchange = (e) => { d.pick.q = e.target.value.trim(); drawQPick(); };
  $('#qAll').onclick = () => { shown.forEach(add); redraw(); };
  $('#qNone').onclick = () => { d.mcq = d.mcq.filter((x) => x.k !== d.pick.key); redraw(); };
  $('#qRand').onclick = () => { const left = shown.filter((q) => !d.mcq.some((x) => x.k === d.pick.key && x.id === q.id)); left.sort(() => Math.random() - 0.5).slice(0, 10).forEach(add); redraw(); };
}
// a copy of the question for the exam (so later edits to the bank do not change a sent exam)
const snap = (q, k) => ({ k, id: q.id, stem: q.stem, opts: q.opts, ans: q.ans, expl: q.expl || '', stim: q.stim || '', grp: q.grp || '', topic: q.topic || '', tags: q.tags || '', lang: q.lang || '' });

async function studentsOfMine() {
  const bk = await S.list('bookings', 'tid', user.uid).catch(() => []);
  const m = new Map();
  for (const b of bk) if (!['declined', 'cancelled'].includes(b.status)) m.set(b.uid, { uid: b.uid, name: b.sname, phone: b.sphone });
  return [...m.values()];
}

async function sendExam() {
  const d = draft;
  if (!d.title) return toast('পরীক্ষার নাম দিন', 'bad');
  if (!d.mcq.length && !d.cq.length) return toast('অন্তত একটি MCQ বা লিখিত প্রশ্ন দিন', 'bad');
  if (d.cq.some((c) => !c.text.trim() && !c.img)) return toast('লিখিত প্রশ্নের লেখা বা ছবি দিন', 'bad');
  const uids = Object.keys(d.to);
  if (!uids.length) return toast('অন্তত একজন ছাত্র বাছাই করুন', 'bad');
  if (!(await confirmBox(`<b>${esc(d.title)}</b> — ${toBn(uids.length)} জন ছাত্রকে পাঠানো হবে। তারা সাথে সাথে নোটিফিকেশন পাবে।`, 'পাঠান'))) return;
  const id = S.newId('texams');
  try {
    await S.setOne('texamQs', id, { mcq: d.mcq, cq: d.cq }, false);
    await S.setOne('texams', id, { tid: user.uid, tname: myName(), title: d.title, info: d.info, minutes: d.minutes, due: d.due, showAns: d.showAns, shuffle: d.shuffle,
      nMcq: d.mcq.length, nCq: d.cq.length, cqMax: d.cq.reduce((a, c) => a + (+c.marks || 0), 0), to: uids, names: Object.fromEntries(uids.map((u) => [u, d.to[u].name || ''])), createdAt: Date.now() }, false);
    for (const u of uids) S.notify(u, `নতুন পরীক্ষা: ${d.title}`.slice(0, 120), `${myName()} পাঠিয়েছেন · ${toBn(d.mcq.length)} MCQ${d.cq.length ? ' + লিখিত' : ''} · ${toBn(d.minutes)} মিনিট`, '#/tex/' + id);
    draft = null;
    toast('পরীক্ষা পাঠানো হয়েছে', 'ok');
    go('#/exams/' + id);
  } catch (e) { toast(e.message, 'bad'); }
}

// ---------------- one exam: who submitted, scores, question analysis ----------------
async function renderExamResults(id) {
  const v = page('পরীক্ষার ফল', '', '#/exams');
  v.innerHTML = '<div class="spinner"></div>';
  const [e, qd, all] = await Promise.all([S.getOne('texams', id).catch(() => null), S.getOne('texamQs', id).catch(() => null), S.list('tsubs', 'tid', user.uid).catch(() => [])]);
  if (!e) { v.innerHTML = '<div class="card">পরীক্ষাটি পাওয়া যায়নি।</div>'; return; }
  $('.page-h h1').textContent = e.title;
  const subs = all.filter((s) => s.eid === id);
  const mcq = (qd && qd.mcq) || [];
  const byUid = Object.fromEntries(subs.map((s) => [s.uid, s]));
  const avg = subs.length ? Math.round(subs.reduce((a, s) => a + (s.total ? s.score / s.total : 0), 0) / subs.length * 100) : 0;
  const best = subs.reduce((a, s) => Math.max(a, s.total ? Math.round(s.score / s.total * 100) : 0), 0);
  // per question: how many got it right, which wrong option was popular
  const qstat = mcq.map((q, i) => { let ok = 0, n = 0; const pickCount = [0, 0, 0, 0]; for (const s of subs) { const p = (s.picks || [])[i]; if (p == null || p < 0) continue; n++; pickCount[p]++; if (p === q.ans) ok++; } return { q, i, ok, n, pct: n ? Math.round(ok / n * 100) : null, pickCount }; });
  const hard = qstat.filter((x) => x.n).sort((a, b) => a.pct - b.pct).slice(0, 5);
  v.innerHTML = `
    <div class="kpi-mini"><span>পাঠানো <b>${toBn((e.to || []).length)}</b> জন</span><span>জমা <b>${toBn(subs.length)}</b></span><span>গড় MCQ <b>${toBn(avg)}%</b></span><span>সর্বোচ্চ <b>${toBn(best)}%</b></span><span>খাতা বাকি <b>${toBn(subs.filter((s) => s.status === 'submitted').length)}</b></span></div>
    <div class="card"><div class="row-between"><h3 style="margin:0">${ic('users')} ছাত্ররা</h3><button class="btn small ghost" id="printPaper">প্রশ্নপত্র প্রিন্ট</button><button class="btn small ghost" id="addMore">${ic('plus')} আরও ছাত্রকে পাঠান</button></div>
      <div style="overflow-x:auto"><table class="tbl"><thead><tr><th>ছাত্র</th><th>অবস্থা</th><th>MCQ</th>${e.nCq ? '<th>লিখিত</th>' : ''}<th>সময়</th><th></th></tr></thead><tbody>
      ${(e.to || []).map((u) => { const s = byUid[u]; return `<tr><td>${esc((e.names || {})[u] || 'ছাত্র')}</td>
        <td>${s ? (s.status === 'submitted' ? '<span class="chip warn">খাতা দেখা বাকি</span>' : '<span class="chip ok">পুরো</span>') : '<span class="chip">দেয়নি</span>'}</td>
        <td>${s ? `${toBn(s.score)}/${toBn(s.total)}` : '—'}</td>${e.nCq ? `<td>${s && s.status === 'checked' ? `${toBn(s.cqTotal || 0)}/${toBn(e.cqMax)}` : '—'}</td>` : ''}
        <td>${s ? fmtTime(s.durS || 0) : '—'}</td><td>${s ? `<a class="btn small" href="#/sub/${esc(s.id)}">${s.status === 'submitted' ? 'খাতা দেখুন' : 'দেখুন'}</a>` : ''}</td></tr>`; }).join('')}</tbody></table></div></div>
    ${hard.length ? `<div class="card"><h3>${ic('alert')} সবচেয়ে কঠিন প্রশ্নগুলো</h3><p class="small muted">সবচেয়ে কম ছাত্র সঠিক করেছে — ক্লাসে আবার বুঝিয়ে দিতে পারেন।</p>
      ${hard.map((x) => `<div class="qa-row"><div class="row-between"><b>প্রশ্ন ${toBn(x.i + 1)}</b><span class="chip ${x.pct >= 60 ? 'ok' : 'bad'}">${toBn(x.pct)}% সঠিক</span></div>${questionHtml(x.q, { reveal: true })}
        <div class="opt-dist">${x.pickCount.map((c, k) => `<span class="${k === x.q.ans ? 'ok' : ''}">${'কখগঘ'[k]}: ${toBn(c)} জন</span>`).join('')}</div></div>`).join('')}</div>` : ''}
    ${mcq.length ? `<div class="card"><h3>${ic('chart')} প্রতিটি প্রশ্নে কত % সঠিক</h3><div class="q-heat">${qstat.map((x) => `<span title="প্রশ্ন ${x.i + 1}" style="background:${x.pct == null ? 'var(--line)' : x.pct >= 70 ? 'var(--ok)' : x.pct >= 40 ? 'var(--warn)' : 'var(--bad)'}">${toBn(x.i + 1)}</span>`).join('')}</div></div>` : ''}
    <div class="card small muted">${e.info ? `নির্দেশনা: ${esc(e.info)} · ` : ''}${toBn(e.nMcq || 0)} MCQ${e.nCq ? ` + ${toBn(e.nCq)} লিখিত (${toBn(e.cqMax)} নম্বর)` : ''} · ${toBn(e.minutes)} মিনিট · পাঠানো ${fmtDate(e.createdAt)}${e.due ? ` · শেষ তারিখ ${fmtDate(new Date(e.due + 'T23:59').getTime())}` : ''}</div>`;
  $$('.qa-row .opts', v).forEach((o) => o.classList.add('locked'));
  $('#addMore').onclick = () => addStudents(e, () => renderExamResults(id));
  $('#printPaper').onclick = () => printPaper(e, qd || {});
}
// a clean paper for the class: questions first, the answer key on its own page
function printPaper(e, qd) {
  const mcq = qd.mcq || [];
  const box = document.createElement('div');
  box.className = 'tx-print';
  box.innerHTML = `<h2>${esc(e.title)}</h2><p>${esc(myName())} · সময় ${toBn(e.minutes)} মিনিট · পূর্ণমান ${toBn(mcq.length + (e.cqMax || 0))}</p>
    ${mcq.map((q, i) => `<div class="tx-q"><b>${toBn(i + 1)}.</b>${questionHtml(q)}</div>`).join('')}
    ${(qd.cq || []).map((c, i) => `<div class="tx-q"><b>লিখিত ${toBn(i + 1)} (${toBn(c.marks || 0)})</b><p>${esc(c.text)}</p>${c.img ? `<img src="${esc(c.img)}" alt="">` : ''}</div>`).join('')}
    ${mcq.length ? `<div class="tx-key"><h3>উত্তরমালা</h3>${mcq.map((q, i) => `<span>${toBn(i + 1)}. ${'কখগঘঙ'[q.ans]}</span>`).join('')}</div>` : ''}`;
  document.body.appendChild(box);
  document.body.classList.add('print-paper');
  const done = () => { document.body.classList.remove('print-paper'); box.remove(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  print();
}
function addStudents(e, done) {
  const md = modal(`<h2>${ic('plus')} আরও ছাত্রকে পাঠান</h2><div class="row"><input class="input" id="aQ" placeholder="মোবাইল নম্বর বা ছাত্র আইডি" style="flex:1"><button class="btn" id="aF">${ic('search')}</button></div><div id="aR"></div>`);
  $('#aF', md.el).onclick = async () => {
    const raw = $('#aQ', md.el).value.trim();
    const q = /^OA-/i.test(raw) ? raw.toUpperCase() : normalizePhone(raw);
    if (!q) return toast('সঠিক নম্বর/আইডি দিন', 'bad');
    const res = await S.findStudent(q).catch(() => []);
    $('#aR', md.el).innerHTML = res.length ? res.map((s) => `<div class="txrow"><span>${esc(s.name || '')} · ${esc(s.phone || '')}</span><button class="btn small" data-a="${esc(s.uid)}">পাঠান</button></div>`).join('') : '<p class="muted small">পাওয়া যায়নি।</p>';
    $$('[data-a]', md.el).forEach((b) => b.onclick = once(b, async () => {
      const s = res.find((x) => x.uid === b.dataset.a);
      if ((e.to || []).includes(s.uid)) return toast('আগেই পাঠানো হয়েছে', 'bad');
      await S.setOne('texams', e.id, { to: [...(e.to || []), s.uid], names: { ...(e.names || {}), [s.uid]: s.name || '' } });
      S.notify(s.uid, `নতুন পরীক্ষা: ${e.title}`.slice(0, 120), `${myName()} পাঠিয়েছেন · ${toBn(e.minutes)} মিনিট`, '#/tex/' + e.id);
      toast('পাঠানো হয়েছে', 'ok'); md.close(); done();
    }));
  };
}

// ---------------- one student's answers; mark the written part ----------------
async function renderSubmission(sid) {
  const v = page('ছাত্রের উত্তরপত্র', '', '#/exams');
  v.innerHTML = '<div class="spinner"></div>';
  const s = await S.getOne('tsubs', sid).catch(() => null);
  if (!s) { v.innerHTML = '<div class="card">পাওয়া যায়নি।</div>'; return; }
  const [e, qd, pages] = await Promise.all([S.getOne('texams', s.eid), S.getOne('texamQs', s.eid), S.list(`tsubs/${sid}/pages`).catch(() => [])]);
  const mcq = (qd && qd.mcq) || [];
  const cq = (qd && qd.cq) || [];
  $('.page-h h1').textContent = `${s.sname || 'ছাত্র'} — ${e ? e.title : ''}`;
  const marks = { ...(s.cqMarks || {}) };
  const wrong = mcq.filter((q, i) => (s.picks || [])[i] >= 0 && s.picks[i] !== q.ans).length;
  const skip = mcq.filter((q, i) => !((s.picks || [])[i] >= 0)).length;
  v.innerHTML = `
    <div class="card sub-head"><div><b>${esc(s.sname || '')}</b> <span class="small muted">${esc(s.sphone || '')} · ${esc(s.ssid || '')}</span><br><span class="small muted">জমা ${fmtDate(s.at)} · সময় লেগেছে ${fmtTime(s.durS || 0)}</span></div>
      <div class="sub-score"><span>MCQ</span><b>${toBn(s.score)}/${toBn(s.total)}</b><small>ভুল ${toBn(wrong)} · বাদ ${toBn(skip)}</small></div>
      ${cq.length ? `<div class="sub-score"><span>লিখিত</span><b id="cqSum">${toBn(Object.values(marks).reduce((a, n) => a + (+n || 0), 0))}/${toBn(e.cqMax)}</b><small>${s.status === 'checked' ? 'দেখা হয়েছে' : 'দেখা বাকি'}</small></div>` : ''}</div>
    ${cq.length ? `<div class="card"><h3>${ic('edit')} লিখিত অংশ — খাতা দেখে নম্বর দিন</h3>
      ${cq.map((c, i) => { const ps = pages.filter((p) => p.cq === i).sort((a, b) => a.n - b.n); return `<div class="cq-check"><div class="row-between"><b>প্রশ্ন ${toBn(i + 1)}</b><span class="small muted">পূর্ণমান ${toBn(c.marks)}</span></div>
        <p style="white-space:pre-line;margin:6px 0">${esc(c.text)}</p>${c.img ? `<img src="${esc(c.img)}" class="cq-img" alt="">` : ''}
        <div class="khata">${ps.length ? ps.map((p) => `<img src="${esc(p.img)}" data-zoom alt="খাতার ছবি">`).join('') : '<p class="muted small">এই প্রশ্নের কোনো ছবি দেয়নি।</p>'}</div>
        <label class="row small">নম্বর <input class="input" type="number" min="0" max="${c.marks}" step="0.5" data-mk="${i}" value="${marks[i] ?? ''}" style="width:80px"> / ${toBn(c.marks)}</label></div>`; }).join('')}
      <label class="field"><span>মন্তব্য (ছাত্র দেখবে)</span><textarea id="cqC" rows="2" placeholder="যেমন: গ অংশে সূত্রটা ঠিক, হিসাবে ভুল">${esc(s.cqComment || '')}</textarea></label>
      <div class="row-end"><button class="btn big" id="cqSave">${ic('check')} নম্বর সেভ ও ছাত্রকে জানান</button></div></div>` : ''}
    <div class="row-between" style="margin:4px 4px 10px"><h3>MCQ উত্তর</h3><label class="check small"><input type="checkbox" id="onlyWrong"> শুধু ভুল/বাদ</label></div>
    <div id="mcqRev"></div>`;
  const drawRev = (only) => {
    $('#mcqRev').innerHTML = mcq.map((q, i) => { const p = (s.picks || [])[i]; if (only && p === q.ans) return ''; return questionHtml(q, { number: i + 1, picked: p ?? -1, reveal: true, showExpl: true }); }).join('') || '<p class="muted">সব সঠিক!</p>';
    $$('#mcqRev .opts').forEach((o) => o.classList.add('locked'));
  };
  drawRev(false);
  $('#onlyWrong').onchange = (ev) => drawRev(ev.target.checked);
  $$('[data-zoom]').forEach((img) => img.onclick = () => modal(`<img src="${img.src}" style="width:100%;border-radius:8px" alt="">`, { wide: true }));
  $$('[data-mk]').forEach((inp) => inp.oninput = () => { const c = cq[+inp.dataset.mk]; marks[inp.dataset.mk] = Math.max(0, Math.min(c.marks, +inp.value || 0)); $('#cqSum').textContent = `${toBn(Object.values(marks).reduce((a, n) => a + (+n || 0), 0))}/${toBn(e.cqMax)}`; });
  if ($('#cqSave')) $('#cqSave').onclick = once($('#cqSave'), async () => {
    if (cq.some((_, i) => marks[i] === undefined || marks[i] === '')) { if (!(await confirmBox('সব প্রশ্নে নম্বর দেননি — বাকিগুলো ০ ধরা হবে। সেভ করবেন?', 'হ্যাঁ'))) return; cq.forEach((_, i) => { if (marks[i] === undefined || marks[i] === '') marks[i] = 0; }); }
    const total = Object.values(marks).reduce((a, n) => a + (+n || 0), 0);
    try {
      await S.setOne('tsubs', sid, { cqMarks: marks, cqComment: $('#cqC').value.trim(), cqTotal: total, status: 'checked', checkedAt: Date.now() });
      S.notify(s.uid, `খাতা দেখা হয়েছে: ${e.title}`.slice(0, 120), `লিখিত অংশে ${toBn(total)}/${toBn(e.cqMax)} · MCQ ${toBn(s.score)}/${toBn(s.total)}`, '#/tex/' + s.eid);
      toast('সেভ হয়েছে, ছাত্রকে জানানো হয়েছে', 'ok');
      go('#/check');
    } catch (er) { toast(er.message, 'bad'); }
  });
}

// ---------------- scripts waiting to be marked ----------------
async function renderCheck() {
  const v = page('খাতা দেখা', 'লিখিত অংশ জমা পড়েছে, নম্বর দেওয়া বাকি', '#/check');
  v.innerHTML = '<div class="spinner"></div>';
  const [subs, exams] = await Promise.all([S.list('tsubs', 'tid', user.uid).catch(() => []), S.list('texams', 'tid', user.uid).catch(() => [])]);
  const title = (id) => (exams.find((x) => x.id === id) || {}).title || '';
  const wait = subs.filter((s) => s.status === 'submitted').sort((a, b) => (a.at || 0) - (b.at || 0));
  const done = subs.filter((s) => s.status === 'checked').sort((a, b) => (b.checkedAt || 0) - (a.checkedAt || 0)).slice(0, 20);
  v.innerHTML = `${wait.length ? `<div class="tx-list">${wait.map((s) => `<a class="tx-row" href="#/sub/${esc(s.id)}"><span class="tx-ico warn">${icon('edit')}</span><span class="grow"><b>${esc(s.sname || 'ছাত্র')}</b><span class="small muted">${esc(title(s.eid))} · জমা ${fmtDate(s.at)} · ${toBn(s.nPages || 0)}টি ছবি</span></span><span class="tx-stat"><b>${toBn(s.score)}/${toBn(s.total)}</b><span>MCQ</span></span><span class="btn small">খাতা দেখুন</span></a>`).join('')}</div>`
    : `<div class="card empty-state"><div class="big">${icon('check')}</div>সব খাতা দেখা শেষ!</div>`}
    ${done.length ? `<div class="section-h"><h3>সম্প্রতি দেখা</h3></div><div class="card">${done.map((s) => `<a class="txrow" href="#/sub/${esc(s.id)}"><span>${esc(s.sname || '')} · ${esc(title(s.eid))}</span><span class="chip ok">${toBn(s.cqTotal || 0)} নম্বর</span></a>`).join('')}</div>` : ''}`;
}
