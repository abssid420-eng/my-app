import { initStore } from './store.js';
import { askLogout, passwordWindow, showable } from './password.js';
import { parseDocx, imageFileToDataUrl, MISSING_IMG } from './docx-parser.js';
import { buildDocx } from './docx-writer.js';
import { patchDocx } from './docx-patch.js';
import { mergeQuestions, mergeTags } from './similar.js';
import * as plus from './admin-plus.js';
import * as shopA from './admin-shop.js';
import * as notes from './notes.js';
import * as staffM from './admin-staff.js';
// fields of a question that can hold pictures
const Q_FIELDS = ['stim', 'stem', 'opts', 'expl'];
const missingCount = (q) => Q_FIELDS.reduce((n, f) => n + [].concat(q[f] || []).join('').split(MISSING_IMG).length - 1, 0);
// put a picture where the first missing one is
function fillMissing(q, url) {
  const img = `<img src="${url}" alt="">`;
  for (const f of Q_FIELDS) {
    if (Array.isArray(q[f])) { const k = q[f].findIndex((o) => o.includes(MISSING_IMG)); if (k >= 0) { q[f][k] = q[f][k].replace(MISSING_IMG, img); return true; } }
    else if (q[f] && q[f].includes(MISSING_IMG)) { q[f] = q[f].replace(MISSING_IMG, img); return true; }
  }
  return false;
}
import { chapterKey, nextChapterId, findChapter } from './curriculum.js';
import { GROUPS, TRACKS, VERSIONS, tracksFor, trackExam, bankKey } from './config.js';
import { $, $$, h, esc, toBn, toast, modal, confirmBox, questionHtml, LABELS, fmtDate, setTheme, initTheme, explHtml, installErrorNet, ic } from './ui.js';
import { drawMenu, quickGrid, bottomBar, greet, watchTables, dashExtras } from './admin-nav.js';
// never run inside another site's frame (clickjacking)
if (window.top !== window.self) { document.documentElement.innerHTML = ''; throw new Error('framed'); }

initTheme();
const root = $('#root');
installErrorNet(() => S, () => user, 'admin');
let S; // store
let user = null;
let role = null; // 'owner' | 'teacher' (any staff member)
let myStaff = null; // the staff member's own record: perms, ticketSubjects
const can = (p) => role === 'owner' || staffM.permsOf(myStaff).includes(p);
const tabOk = (t) => role === 'owner' || (t === 'shop' && can('pack')) || (!staffM.OWNER_ONLY.includes(t) && (!staffM.TAB_PERM[t] || can(staffM.TAB_PERM[t])));
let cur = null; // curriculum
let metas = {}; // chapter meta by key
let level = localStorage.getItem('mcqpro_admin_level') || 'ssc';
let track = localStorage.getItem('mcqpro_admin_track') || 'board';
let ver = localStorage.getItem('mcqpro_admin_ver') === 'en' ? 'en' : 'bn';
// key of a chapter's MCQ bank in the standard being edited
const bk = (s, c) => bankKey(chapterKey(level, s.id, c.id), track, ver);
const levelTracks = () => tracksFor(level);
// subjects that belong to the standard (medical/engineering: science + common)
const subjectInTrack = (s) => { const t = TRACKS[track]; return !t.groups || s.group === 'common' || t.groups.includes(s.group); };
let tab = 'chapters';
let search = '';

$('#themeBtn').innerHTML = ic('moon');
$('#outBtn').innerHTML = ic('power');
$('#sideBtn').innerHTML = ic('menu');
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
$('#outBtn').onclick = async () => { if (await askLogout()) await S.signOut(); };
// password, beside the power button
$('#outBtn').insertAdjacentHTML('beforebegin', `<button id="passBtn" class="hidden" type="button" title="পাসওয়ার্ড" aria-label="পাসওয়ার্ড">${ic('lock')}</button>`);
$('#passBtn').onclick = () => passwordWindow(S, user.email);

(async function main() {
  try {
    S = await initStore();
  } catch (e) {
    root.innerHTML = `<div class="card"><h2>সংযোগ হয়নি</h2><p>${esc(e.message)}</p></div>`;
    return;
  }
  if (S.mode === 'local') $('#demoBanner').classList.remove('hidden');
  S.onAuth(async (u) => {
    user = u;
    $('#outBtn').classList.toggle('hidden', !u);
    $('#passBtn').classList.toggle('hidden', !u);
    if (!u) return renderLogin();
    root.innerHTML = '<div class="spinner"></div>';
    role = await S.isAdmin(u);
    if (!role) return renderNotAdmin();
    localStorage.setItem('orbit_is_staff', '1'); // this browser's visits no longer count in analytics
    myStaff = role === 'teacher' ? await S.getStaff(u.uid).catch(() => null) : null;
    // teachers have their own portal; the admin panel stays open for their other duties via ?stay
    if (role === 'teacher' && staffM.permsOf(myStaff).includes('tutor') && !/[?&]stay/.test(location.search)) { location.replace('teacher.html' + (S.mode === 'local' ? '?demo' : '')); return; }
    tab = role === 'teacher' ? 'dash' : localStorage.getItem('orbit_admin_tab') || 'dash';
    await loadData();
    plus.setPlusCtx({
      get S() { return S; }, get user() { return user; }, get role() { return role; }, get cur() { return cur; }, get metas() { return metas; },
      adminName: () => user.name || (user.email || '').split('@')[0] || 'অ্যাডমিন',
      goTab: (t) => { tab = t; render(); },
      saveCur: () => saveCur(),
      refresh: () => loadData(),
    });
    $('#bellBtn').classList.remove('hidden');
    $('#bellBtn').onclick = () => { tab = 'notifs'; render(); };
    notes.startNotes(S, user.uid, { onChange: (n) => { notes.bellBadge($('#bellBtn'), n); badges.notifs = n; if ($('#side') && !$('#side').classList.contains('hidden')) drawSide(); }, open: (link) => { tab = link && !link.startsWith('#') ? link : 'notifs'; render(); } });
    setTimeout(startCourierWatch, 4000);
    shopA.setShopAdminCtx({ get S() { return S; }, get user() { return user; }, get role() { return role; }, get cur() { return cur; }, get perms() { return role === 'owner' ? null : staffM.permsOf(myStaff); }, goTab: (t) => { tab = t; render(); }, adminName: () => user.name || (user.email || '').split('@')[0] || 'অ্যাডমিন' });
    render();
    startPresence();
  });
})();

// "online now": while a teacher has the panel open, their profile shows a green mark to students
let presenceTimer = null;
async function startPresence() {
  clearInterval(presenceTimer);
  if (!can('tutor')) return;
  const t = await S.getOne('tutors', user.uid).catch(() => null);
  if (!t) return; // no teacher profile yet
  const beat = () => { if (!document.hidden) S.setOne('tutors', user.uid, { lastSeen: Date.now() }).catch(() => {}); };
  beat();
  presenceTimer = setInterval(beat, 60000);
  document.addEventListener('visibilitychange', beat);
  addEventListener('pagehide', () => { S.setOne('tutors', user.uid, { lastSeen: 0 }).catch(() => {}); });
}

async function loadData() {
  [cur, metas] = await Promise.all([S.getCurriculum(), S.getAllChapterMeta()]);
}

// ---------------- auth screens ----------------
function renderLogin() {
  root.innerHTML = `<div class="auth-box">
    <div class="brand-hero"><img src="icons/icon-192.png" alt="" style="width:84px;height:84px;border-radius:22px;box-shadow:var(--shadow)"><h1>Orbit Academy</h1><p><b>অ্যাডমিন প্যানেল</b></p><p class="muted">শুধু অনুমতিপ্রাপ্ত অ্যাকাউন্ট ঢুকতে পারবে</p></div>
    <div class="card">
      <label class="field"><span>ইমেইল</span><input id="em" type="email" autocomplete="email"></label>
      <label class="field"><span>পাসওয়ার্ড</span><input id="pw" type="password" autocomplete="current-password"></label>
      <button class="btn block" id="go">লগইন</button>
      <div class="row-end" style="margin-top:6px"><button class="linkbtn" id="forgot" type="button">পাসওয়ার্ড ভুলে গেছি</button></div>
      ${S.mode === 'local' ? `<div class="or">অ্যাকাউন্ট নেই?</div><button class="btn ghost block" id="mk">ডেমো অ্যাডমিন অ্যাকাউন্ট খুলুন</button>` : `<div class="or">অথবা</div><button class="btn ghost block" id="gg">Google দিয়ে লগইন</button>`}
    </div></div>`;
  const go = async () => {
    try { await S.signIn($('#em').value.trim(), $('#pw').value); } catch (e) { toast(e.message, 'bad'); }
  };
  $('#go').onclick = go;
  $('#forgot').onclick = async () => {
    const email = $('#em').value.trim();
    if (!email) return toast('আগে উপরের ঘরে ইমেইল লিখুন', 'bad');
    try { await S.resetPassword(email); toast('পাসওয়ার্ড বদলানোর লিংক ইমেইলে গেছে — Spam ফোল্ডারও দেখুন', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  };
  $('#pw').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  showable(root);
  if ($('#gg')) $('#gg').onclick = async () => { try { await S.signInGoogle(); } catch (e) { toast(e.message, 'bad'); } };
  if ($('#mk')) $('#mk').onclick = async () => {
    try { await S.signUp('Admin', $('#em').value.trim(), $('#pw').value); } catch (e) { toast(e.message, 'bad'); }
  };
}

function renderNotAdmin() {
  root.innerHTML = `<div class="card auth-box">
    <h2>${ic('lock')} অ্যাডমিন অনুমতি নেই</h2>
    <p>আপনি <b>${esc(user.email)}</b> দিয়ে লগইন করেছেন, কিন্তু এই অ্যাকাউন্টটি এখনো অ্যাডমিন নয়।</p>
    <div class="spacer"></div>
    <p><b>শিক্ষক হলে:</b> নিচের UID-টি কপি করে অ্যাডমিনকে দিন। অ্যাডমিন "সেটিংস ও শিক্ষক" থেকে আপনাকে যোগ করলে এই পেজ রিফ্রেশ করুন।</p>
    <div class="spacer"></div>
    <p class="muted"><b>মালিক (প্রথম অ্যাডমিন) হলে</b> Firebase Console → Firestore Database → <b>Start collection</b>:</p>
    <ol class="steps">
      <li>Collection ID: <span class="code">admins</span></li>
      <li>Document ID: <span class="code" id="uidc">${esc(user.uid)}</span> <button class="linkbtn" id="cp">কপি</button></li>
      <li>একটা field দিন: <span class="code">role</span> = <span class="code">owner</span> → Save</li>
      <li>তারপর এই পেজ রিফ্রেশ করুন।</li>
    </ol>
  </div>`;
  $('#cp').onclick = () => { navigator.clipboard.writeText(user.uid); toast('UID কপি হয়েছে', 'ok'); };
}

// ---------------- main ----------------
// Left menu in groups (a drawer on phones); a red number shows waiting work.
const NAV = [
  ['সারসংক্ষেপ', [['dash', 'grid', 'ড্যাশবোর্ড', 'আজ কী হচ্ছে, এক নজরে'], ['landings', 'megaphone', 'ল্যান্ডিং পেজ', 'বিজ্ঞাপনের লিংক, ভিজিট, অর্ডার ও বিক্রি', true], ['studio', 'clock', 'লাইভ অ্যানালিটিক্স', 'এখন কে পড়ছে, ৬০ মিনিট থেকে ৯০ দিন', true], ['counsel', 'video', 'কাউন্সেলিং', 'BUET/মেডিকেল কাউন্সেলর ও বুকিং', true], ['xp', 'sparkle', 'XP-র নিয়ম', 'পয়েন্টের প্রতিটা নিয়ম বদলান', true], ['exams', 'award', 'পরীক্ষা অনুমোদন', 'আপনার অনুমোদন ছাড়া কোনো পরীক্ষা হবে না', true], ['advice', 'bulb', 'ব্যবসার পরামর্শ', 'ডেটা দেখে কখন কী করবেন', true], ['insight', 'chart', 'অ্যানালিটিক্স ও ট্র্যাকিং', 'ভিজিট, বিক্রির ধাপ, Pixel, প্র্যাকটিস ও পরামর্শ'], ['notifs', 'bell', 'নোটিফিকেশন', 'নতুন বুকিং, রিকোয়েস্ট ও টাকার খবর']]],
  ['প্রশ্ন ও কনটেন্ট', [
    ['content', 'sparkle', 'গেম ও কন্টেন্ট', 'কোথায় কী যোগ করবেন, সাবজেক্ট গেম বানানো ও লাইভে দেখা', true],
    ['chapters', 'layers', 'অধ্যায় ও আপলোড', 'Word আপলোড, প্রশ্ন দেখা ও এডিট, ভিডিও, পাবলিশ', true],
    ['missed', 'alert', 'বেশি ভুল প্রশ্ন', 'কোন প্রশ্নে ছাত্ররা আটকাচ্ছে', true], ['videos', 'video', 'ভিডিও লেকচার', 'অধ্যায়ের পাশে YouTube ভিডিও — কোনো আপলোড খরচ নেই'],
    ['admission', 'calendar', 'ভর্তি ক্যালেন্ডার', 'ভর্তি পরীক্ষার তারিখ, সার্কুলার, আবেদনের লিংক ও প্রস্তুতি'],
    ['dupes', 'compare', 'মিল রিভিউ', 'প্রায় একই প্রশ্ন — কোনটা থাকবে ঠিক করুন'],
    ['success', 'award', 'পরীক্ষার মিল', 'বোর্ড/মেডিকেল পরীক্ষার সাথে আমাদের প্রশ্নের মিল ও "আমাদের সাফল্য"', true],
  ]],
  ['ছাত্র ও সাপোর্ট', [
    ['students', 'users', 'ছাত্র', 'সব ছাত্র, তাদের প্রোগ্রেস, ওয়ালেট ও WhatsApp'],
    ['tickets', 'ticket', 'টিকেট', 'ছাত্রদের প্রশ্ন ও সাহায্যের রিকোয়েস্ট'],
    ['reports', 'alert', 'ভুলের রিপোর্ট', 'ছাত্ররা যেসব প্রশ্নে ভুল পেয়েছে'],
  ]],
  ['আয় ও প্রচার', [
    ['money', 'wallet', 'ওয়ালেট ও রিচার্জ', 'রিচার্জের রিকোয়েস্ট, ট্রানজেকশন, দাম ও ফ্রি অধ্যায়', true], ['pages', 'file', 'ওয়েবসাইটের পাতা', 'আমাদের সম্পর্কে, শর্ত, রিফান্ড ও ছবি', true], ['smslog', 'send', 'SMS রিপোর্ট', 'কোন কাজে কাকে কত SMS গেছে', true],
    ['ledger', 'list', 'হিসাব-নিকাশ', 'আয়-ব্যয়, বাকি-পাওনা, বাজেট, রিপোর্ট, স্টক'],
    ['ads', 'image', 'অ্যাড বানান', 'সরিয়ে দেখার (carousel) অ্যাডের ছবি ও লেখা'],
    ['stories', 'star', 'সাফল্যের গল্প', 'ছাত্রদের ফল ও কথা, "এইমাত্র কিনেছেন" পপআপ'],
    ['chars', 'user', 'গেমের ক্যারেক্টার', 'ক্যারেক্টারের ছবি, দাম, লেভেল, বোনাস, হিন্ট ও ক্ষমতা'],
    ['giftcodes', 'gift', 'বইয়ের গিফট কোড', 'বইয়ের সাথে দেওয়ার কোড — বানান, কার্ড প্রিন্ট করুন'],
    ['push', 'bell', 'নোটিফিকেশন পাঠান', 'সবাইকে বা বেছে বেছে — লেভেল, ভার্সন, বিভাগ, কোর্স, কেনাকাটা'],
    ['coupons', 'ticket', 'অফার, কুপন ও রেফার', 'ফ্ল্যাশ সেল, কুপন, রেফার, ফ্রি ডেলিভারি, অ্যাডভান্স পেমেন্ট'],
    ['partners', 'megaphone', 'ইনফ্লুয়েন্সার', 'প্রোমো কোড, কমিশন, অগ্রিম, ভিডিও ও পেমেন্ট'],
    ['campaigns', 'megaphone', 'ক্যাম্পেইন ও ঘোষণা', 'বিশেষ পরীক্ষা, চ্যালেঞ্জ, পুরস্কার ও ঘোষণা', true],
  ]],
  ['কোর্স, বই ও লাইভ ক্লাস', [
    ['courses', 'video', 'কোর্স', 'কোর্স তৈরি, লেসন (ভিডিও/PDF), দাম ও পাবলিশ', true],
    ['shop', 'book', 'বই ও অর্ডার', 'বই/শীট বিক্রি, অর্ডার ও ডেলিভারি', true],
    ['tutoring', 'users', 'লাইভ ক্লাস', 'সব শিক্ষক, বুকিং, টাকা ফেরত ও আয়', true],
    ['mytutor', 'user', 'আমার শিক্ষক-প্রোফাইল', 'নিজের পরিচয়, দাম ও ফাঁকা সময়'],
    ['myclasses', 'calendar', 'আমার ক্লাস', 'আমার বুকিং, টিউশনের রিকোয়েস্ট ও বিরতি'],
    ['myearn', 'wallet', 'আমার আয়', 'ব্যালেন্স, কোন ক্লাস থেকে কত, টাকা তোলা'],
  ]],
  ['সিস্টেম', [    ['guide', 'bulb', 'কোনটার কাজ কী', 'প্রতিটা মেনু কী কাজে লাগে'],
    ['settings', 'sliders', 'সেটিংস ও শিক্ষক', 'পরীক্ষার নিয়ম, শিক্ষক, এরর লগ', true],
    ['staff', 'users', 'স্টাফ ও শিক্ষক', 'অ্যাকাউন্ট খোলা, কে কী সামলাবেন, কোন বিষয়ের টিকেট কার কাছে', true],
    ['trash', 'trash', 'রিসাইকেল বিন', 'মুছে ফেলা জিনিস ৩০ দিন এখানে থাকে', true],
  ]],
];
let badgeAt = 0;
let badges = {};
async function loadBadges() {
  if (Date.now() - badgeAt < 60000) return;
  badgeAt = Date.now();
  const open = (l) => l.filter((x) => x.status === 'open').length;
  const safe = (p) => p.catch(() => []);
  const [t, r, d, tp, cl, od, bk, mb] = await Promise.all([safe(S.allTickets()), safe(S.allReports()), safe(S.allDupes()), can('money') ? safe(S.allTopups()) : [], can('campaigns') ? safe(S.allClaims()) : [], can('shop') ? safe(S.list('orders')) : [], can('tutoring') ? safe(S.list('bookings')) : [], safe(S.list('bookings', 'tid', user.uid))]);
  badges = { tickets: open(t), reports: open(r), dupes: open(d), money: open(tp), campaigns: open(cl), shop: od.filter((o) => o.status === 'new').length, tutoring: bk.filter((b) => ['declined', 'cancelled'].includes(b.status) && b.price > 0 && !b.refunded).length, myclasses: mb.filter((b) => b.status === 'pending').length };
  if (can('shop')) badges.shop += (await safe(S.list('guestOrders', 'status', 'new'))).length;
  if (can('tutoring')) badges.tutoring += (await safe(S.list('withdrawals', 'status', 'open'))).length;
  if (role === 'owner' && S.engage) badges.xp = ((await S.engage({ do: 'claims' }).catch(() => ({}))).claims || []).length;
  if (tabOk('counsel')) badges.counsel = (await safe(S.list('bookings'))).filter((b) => b.kind === 'counsel' && b.status === 'confirmed' && !b.told).length;
  if (can('shop') || can('pack')) badges.courses = (await import('./admin-coursejoin.js').then((m) => m.joinQueue(S)).catch(() => [])).length;
  badges.notifs = notes.unread();
}
// while the panel is open, delivered parcels are noticed every half hour
let courierTimer = null;
function startCourierWatch() {
  if (courierTimer || !(can('shop') || can('pack'))) return;
  const run = () => shopA.autoSyncCouriers().then((n) => { if (n) { badgeAt = 0; loadBadges().then(drawSide).catch(() => {}); } }).catch(() => {});
  run();
  courierTimer = setInterval(run, 10 * 60000);
}
// "আজকের কাজ" sits above the dashboard's numbers
function todayCard(v) {
  if (!v.isConnected) return;
  const slot = document.createElement('div');
  v.prepend(slot);
  import('./admin-today.js').then((m) => m.renderToday(slot, S, can)).catch(() => slot.remove());
}
const navHelpers = () => ({ nav: NAV, tab, badges, can: tabOk, open: (id) => { tab = id; closeSide(); render(); } });
function drawSide() {
  const side = $('#side');
  side.classList.remove('hidden');
  drawMenu(side, navHelpers());
  bottomBar({ ...navHelpers(), menu: () => $('#sideBtn').click() });
}// every menu item this account can open, with what it is for; a tap opens it
function renderGuide(v) {
  v.innerHTML = NAV.map(([g, items]) => {
    const vis = items.filter((it) => tabOk(it[0]) && it[0] !== 'guide');
    return vis.length ? `<div class="card"><h3>${g}</h3>${vis.map(([id, e, l, d]) => `<button type="button" class="guide-row" data-g="${id}">${ic(e)}<span class="grow"><b>${l}</b><small>${d}</small></span>${ic('next')}</button>`).join('')}</div>` : '';
  }).join('');
  $$('[data-g]', v).forEach((b) => b.onclick = () => { tab = b.dataset.g; drawSide(); render(); });
}
const closeSide = () => { $('#side').classList.remove('open'); const bk = $('.side-back'); if (bk) bk.remove(); };
$('#sideBtn').onclick = () => {
  const side = $('#side');
  if (side.classList.contains('open')) return closeSide();
  side.classList.add('open');
  const bk = document.createElement('div');
  bk.className = 'side-back';
  bk.onclick = closeSide;
  document.body.appendChild(bk);
};

function render() {
  const owner = role === 'owner';
  if (!tabOk(tab)) tab = 'dash';
  if (!NAV.some(([, items]) => items.some((it) => it[0] === tab))) tab = 'dash';
  localStorage.setItem('orbit_admin_tab', tab);
  const it = NAV.flatMap(([, items]) => items).find((x) => x[0] === tab);
  $('#sideBtn').classList.remove('hidden');
  drawSide();
  loadBadges().then(drawSide).catch(() => {});
  root.innerHTML = `<div class="inner"><div class="page-h"><div><span class="ph-crumb">${esc((NAV.find(([, items]) => items.includes(it)) || [''])[0])}</span><h1><span class="ph-ico">${ic(it[1])}</span>${esc(it[2])}</h1><p>${esc(it[3])}</p></div></div><div id="view"></div></div>`;
  window.scrollTo(0, 0);
  const v = $('#view');
  watchTables(root);
  if (tab === 'dash') { if (role === 'teacher') shopA.renderTeacherDash(v); else plus.renderDashboard(v).then(() => { todayCard(v); if (v.isConnected) { quickGrid(v, navHelpers()); dashExtras(v, { ...navHelpers(), students: () => plus.loadStudents(), openStudent: async (u) => { const w = await S.getOne('wallets', u.uid).catch(() => null); plus.studentDetail(u, w); }, orders: async () => [...await S.list('orders'), ...await S.list('guestOrders')] }); greet(v); } }); }
  else if (tab === 'money') plus.renderMoney(v);
  else if (tab === 'counsel') import('./admin-counsel.js').then((m) => m.renderCounselAdmin(v, { S, refund: (b) => S.credit(b.uid, b.price, 'refund', `কাউন্সেলিং ফেরত: ${b.tname}`, 'Orbit Academy', { txId: `refund_bookings_${b.id}`, mark: { col: 'bookings', id: b.id, flag: 'refunded', patch: { refunded: true, status: 'cancelled' } } }) }));
  else if (tab === 'missed') import('./admin-missed.js').then((m) => m.renderMissed(v, { S, chapter: (k) => { const l = findChapter(cur, k); return l && { title: `${l.subject.name} · ${l.chapter.name || k}` }; }, openChapters: () => { tab = 'chapters'; render(); } }));
  else if (tab === 'studio') import('./admin-studio.js').then((m) => m.renderStudio(v, { S, students: () => plus.loadStudents(), chapter: (k) => { const l = findChapter(cur, k); return l && { title: `${l.subject.name} · ${l.chapter.name || k}` }; }, openStudent: async (u) => u && plus.studentDetail(u, await S.getOne('wallets', u.uid).catch(() => null)) }));
  else if (tab === 'content') import('./admin-content.js').then((m) => m.renderContent(v, { S, cur, open: (id) => { tab = id; render(); } }));
  else if (tab === 'admission') import('./admin-admission.js').then((m) => m.renderAdmissionAdmin(v, { S }));
  else if (tab === 'xp') import('./admin-xp.js').then((m) => m.renderXpRules(v, { S }));
  else if (tab === 'landings') import('./admin-landings.js').then((m) => m.renderLandings(v, { S, builder: (el) => shopA.renderLandingBuilder(el) }));
  else if (tab === 'exams') import('./admin-exams.js').then((m) => m.renderExamDesk(v, { S }));
  else if (tab === 'advice') import('./admin-advice.js').then((m) => m.renderAdvice(v, { S, students: () => plus.loadStudents(), open: (id) => { tab = id; render(); }, openStudent: async (u) => plus.studentDetail(u, await S.getOne('wallets', u.uid).catch(() => null)) }));
  else if (tab === 'pages') import('./admin-pages.js').then((m) => m.renderPagesAdmin(v, { S }));
  else if (tab === 'smslog') import('./admin-smslog.js').then((m) => m.renderSmsReport(v, { S, openStudent: async (uid) => { const u = (await plus.loadStudents()).find((x) => x.uid === uid); if (!u) return toast('ছাত্রের প্রোফাইল পাওয়া যায়নি', 'bad'); plus.studentDetail(u, await S.getWallet(uid).catch(() => null)); } }));
  else if (tab === 'campaigns') plus.renderCampaigns(v);
  else if (tab === 'success') plus.renderSuccess(v);
  else if (tab === 'trash') plus.renderTrash(v);
  else if (tab === 'courses') {
    // the buyers waiting to be joined to their course, numbered, above the course builder
    const q = document.createElement('div'); const rest = document.createElement('div');
    v.innerHTML = ''; v.append(q, rest);
    if (can('shop') || can('pack')) import('./admin-coursejoin.js').then((m) => m.renderJoinQueue(q, S, (user && (user.displayName || user.email)) || ''));
    shopA.renderCoursesAdmin(rest);
  }
  else if (tab === 'shop') shopA.renderShopAdmin(v);
  else if (tab === 'insight') import('./admin-insight.js').then((m) => m.renderInsight(v, { S, adminName: () => (myStaff && myStaff.name) || 'অ্যাডমিন' }));
  else if (tab === 'ledger') import('./admin-accounts.js').then((m) => m.renderAccounts(v, { S, adminName: () => (myStaff && myStaff.name) || 'অ্যাডমিন' }));
  else if (tab === 'videos') import('./admin-videos.js').then((m) => m.renderVideos(v, { S, cur }));
  else if (tab === 'guide') renderGuide(v);
  else if (tab === 'ads') import('./admin-ads.js').then((m) => m.renderAds(v, { S }));
  else if (tab === 'chars') import('./admin-chars.js').then((m) => m.renderChars(v, { S }));
  else if (tab === 'giftcodes') import('./admin-giftcodes.js').then((m) => m.renderGiftCodes(v, { S }));
  else if (tab === 'stories') import('./admin-stories.js').then((m) => m.renderStories(v, { S }));
  else if (tab === 'push') import('./admin-campaign.js').then((m) => m.renderCampaign(v, { S, adminName: () => (myStaff && myStaff.name) || 'অ্যাডমিন' }));
  else if (tab === 'coupons') import('./admin-coupons.js').then((m) => m.renderCoupons(v, { S }));
  else if (tab === 'partners') import('./admin-partners.js').then((m) => m.renderPartners(v, { S }));
  else if (tab === 'tutoring') shopA.renderTutoringAdmin(v);
  else if (tab === 'mytutor') shopA.renderMyTutor(v);
  else if (tab === 'myclasses') shopA.renderMyClasses(v);
  else if (tab === 'myearn') shopA.renderMyEarnings(v);
  else if (tab === 'notifs') notes.renderNotes(v);
  else if (tab === 'staff') staffM.renderStaff(v, { S, user, cur });
  else if (tab === 'chapters') renderChapters(v);
  else if (tab === 'tickets') renderTickets(v);
  else if (tab === 'reports') renderReports(v);
  else if (tab === 'dupes') renderDupes(v);
  else if (tab === 'students') renderStudents(v);
  else renderSettings(v);
}

// ---------------- chapters ----------------
function renderChapters(v) {
  const lv = cur.levels[level];
  let totalQ = 0, pub = 0, uploaded = 0, totalCh = 0;
  if (!levelTracks().some((t) => t.id === track)) track = 'board';
  for (const s of lv.subjects) for (const c of s.chapters) {
    if (!subjectInTrack(s)) continue;
    totalCh++;
    const m = metas[bk(s, c)];
    if (m && m.count) { uploaded++; totalQ += m.count; if (m.published) pub++; }
  }
  v.innerHTML = `
    <div class="card">
      <div class="row-between">
        <div class="tabs" style="margin:0;box-shadow:none;padding:0;background:none">
          ${Object.entries(cur.levels).map(([k, l]) => `<button data-lv="${k}" class="${k === level ? 'on' : ''}">${esc(l.name)}</button>`).join('')}
        </div>
        <input class="input" id="srch" placeholder="🔍 বিষয়/অধ্যায় খুঁজুন" value="${esc(search)}" style="max-width:260px">
      </div>
      <div class="spacer"></div>
      <p class="small muted" style="margin-bottom:6px">কোন ভার্সনের প্রশ্ন? বাংলা ও English ভার্সনের প্রশ্ন আলাদা থাকে; ছাত্র যে ভার্সন বাছে শুধু সেটাই পায়।</p>
      <div class="tabs" style="margin:0 0 4px">${Object.values(VERSIONS).map((x) => `<button data-ver="${x.id}" class="${x.id === ver ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div>
      ${levelTracks().length > 1 ? `<div class="spacer"></div>
      <p class="small muted" style="margin-bottom:6px">কোন স্ট্যান্ডার্ডের প্রশ্ন আপলোড/দেখবেন? প্রতিটি স্ট্যান্ডার্ডের প্রশ্ন আলাদা থাকে, ছাত্ররা যেটা বাছবে শুধু সেটাই পাবে।</p>
      <div class="tabs" style="margin:0">${levelTracks().map((t) => `<button data-tr="${t.id}" class="${t.id === track ? 'on' : ''}">${t.icon} ${esc(t.short)}</button>`).join('')}</div>` : ''}
      <div class="spacer"></div>
      <div class="stats">
        <div class="stat"><b>${toBn(totalCh)}</b><span>মোট অধ্যায়</span></div>
        <div class="stat"><b>${toBn(uploaded)}</b><span>Word আপলোড হয়েছে</span></div>
        <div class="stat"><b>${toBn(pub)}</b><span>ছাত্রদের জন্য পাবলিশড</span></div>
        <div class="stat"><b>${toBn(totalQ)}</b><span>মোট MCQ</span></div>
      </div>
      <p class="muted small" style="margin-top:10px">যে অধ্যায়ে Word আপলোড ও পাবলিশ করবেন, শুধু সেটাই ছাত্রদের অ্যাপে দেখাবে। বাকিগুলো শুধু এখানে দেখা যায়।</p>
    </div>
    <div id="subjList"></div>
    <button class="btn ghost" id="addSubj">${ic('plus')} নতুন বিষয় যোগ করুন</button>`;
  $$('[data-lv]', v).forEach((b) => b.onclick = () => { level = b.dataset.lv; localStorage.setItem('mcqpro_admin_level', level); render(); });
  $$('[data-ver]', v).forEach((b) => b.onclick = () => { ver = b.dataset.ver; localStorage.setItem('mcqpro_admin_ver', ver); render(); });
  $$('[data-tr]', v).forEach((b) => b.onclick = () => { track = b.dataset.tr; localStorage.setItem('mcqpro_admin_track', track); render(); });
  if (!v.isConnected) return; // another page was opened while this one was loading
  $('#srch').oninput = (e) => { search = e.target.value; drawSubjects(); };
  $('#addSubj').onclick = addSubject;
  drawSubjects();
}

function drawSubjects() {
  const lv = cur.levels[level];
  const list = $('#subjList');
  const q = search.trim();
  const open = new Set(JSON.parse(sessionStorage.getItem('mcqpro_open') || '[]'));
  list.innerHTML = '';
  for (const s of lv.subjects) {
    if (!subjectInTrack(s)) continue;
    const chaps = s.chapters.filter((c) => !q || s.name.includes(q) || c.name.includes(q));
    if (!chaps.length) continue;
    const withQ = s.chapters.filter((c) => (metas[bk(s, c)] || {}).count).length;
    const d = h(`<details class="adm-subj" ${open.has(s.id) || q ? 'open' : ''}>
      <summary><span>${esc(s.name)} <span class="chip gray">${esc(GROUPS[s.group] || '')}</span></span>
        <span class="chip ${withQ ? 'ok' : 'gray'}">${toBn(withQ)}/${toBn(s.chapters.length)} অধ্যায়ে প্রশ্ন</span></summary>
      <div class="chs"></div>
      <div class="adm-chap"><div class="acts">
        <button class="btn small ghost" data-a="addch">${ic('plus')} অধ্যায় যোগ</button>
        <button class="btn small ghost" data-a="rensub">${ic('edit')} বিষয়ের নাম বদল</button>
        <button class="btn small ghost" data-a="delsub">${ic('trash')} বিষয় মুছুন</button>
      </div></div></details>`);
    d.addEventListener('toggle', () => {
      const o = new Set(JSON.parse(sessionStorage.getItem('mcqpro_open') || '[]'));
      d.open ? o.add(s.id) : o.delete(s.id);
      sessionStorage.setItem('mcqpro_open', JSON.stringify([...o]));
    });
    const box = $('.chs', d);
    for (const c of chaps) {
      const key = bk(s, c);
      const m = metas[key];
      let status = '<span class="chip gray">খালি — ছাত্ররা দেখবে না</span>';
      if (m && m.count) status = m.published ? `<span class="chip ok">পাবলিশড · ${toBn(m.count)} প্রশ্ন</span>` : `<span class="chip warn">লুকানো · ${toBn(m.count)} প্রশ্ন</span>`;
      const row = h(`<div class="adm-chap">
        <div class="nm"><b>${toBn(c.no || '')}.</b> ${esc(c.name)}<div class="small muted">${status}${m && m.updatedAt ? ` · আপডেট ${fmtDate(m.updatedAt)}` : ''}${m && m.fileName ? ` · ${esc(m.fileName)}` : ''}</div></div>
        <div class="acts">
          <button class="btn small" data-a="up">${ic('upload')} Word আপলোড</button>
          ${m && m.count ? `<button class="btn small ghost" data-a="view">${ic('eye')} প্রশ্ন দেখুন</button>
          <button class="btn small ghost" data-a="vid">${ic('video')} ভিডিও${(m.videos || []).length || m.solveVids ? ` (${toBn((m.videos || []).length + (m.solveVids || 0))})` : ''}</button>
          <button class="btn small ghost" data-a="pub">${m.published ? 'লুকান' : 'পাবলিশ'}</button>
          <button class="btn small ghost" data-a="word" title="সব সংশোধনসহ ফাইনাল Word ফাইল">${ic('file')} Word</button>
          <button class="btn small ghost" data-a="dl" title="ব্যাকআপ ডাউনলোড (JSON)">${ic('download')}</button>
          <button class="btn small ghost" data-a="delq" title="প্রশ্ন মুছুন">${ic('trash')}</button>` : ''}
          <button class="btn small ghost" data-a="ren" title="নাম বদল">${ic('edit')}</button>
          ${!(m && m.count) ? `<button class="btn small ghost" data-a="delch" title="অধ্যায় মুছুন">${ic('close')}</button>` : ''}
        </div></div>`);
      row.addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]');
        if (!a) return;
        chapterAction(a.dataset.a, s, c, key);
      });
      box.appendChild(row);
    }
    d.querySelector('[data-a=addch]').onclick = () => addChapter(s);
    d.querySelector('[data-a=rensub]').onclick = () => renameSubject(s);
    d.querySelector('[data-a=delsub]').onclick = () => deleteSubject(s);
    list.appendChild(d);
  }
  if (!list.children.length) list.innerHTML = '<div class="empty-state">কিছু পাওয়া যায়নি</div>';
}

async function saveCur() {
  await S.saveCurriculum(cur);
  toast('সেভ হয়েছে', 'ok');
}

function ask(title, value = '', label = 'নাম') {
  return new Promise((resolve) => {
    const m = modal(`<h2>${title}</h2><label class="field"><span>${label}</span><input id="askv" value="${esc(value)}"></label>
      <div class="row-end"><button class="btn" id="askok">ঠিক আছে</button></div>`, { onClose: () => resolve(null) });
    const inp = $('#askv', m.el);
    inp.focus();
    inp.select();
    const ok = () => { const val = inp.value.trim(); resolve(val || null); m.close(); };
    $('#askok', m.el).onclick = ok;
    inp.onkeydown = (e) => { if (e.key === 'Enter') ok(); };
  });
}

async function addSubject() {
  const name = await ask('নতুন বিষয়', '', 'বিষয়ের নাম');
  if (!name) return;
  const lv = cur.levels[level];
  let id = 's' + Date.now().toString(36);
  lv.subjects.push({ id, name, group: 'common', chapters: [{ id: 'c01', no: 1, name: 'অধ্যায় ১' }] });
  await saveCur();
  render();
}
async function renameSubject(s) {
  const name = await ask('বিষয়ের নাম বদল', s.name);
  if (!name) return;
  s.name = name;
  await saveCur();
  drawSubjects();
}
async function deleteSubject(s) {
  const has = s.chapters.some((c) => levelTracks().some((t) => ['bn', 'en'].some((vv) => (metas[bankKey(chapterKey(level, s.id, c.id), t.id, vv)] || {}).count)));
  if (has) return toast('এই বিষয়ে প্রশ্ন আছে। আগে অধ্যায়গুলোর প্রশ্ন মুছুন।', 'bad');
  if (!(await plus.typeDelete(`বিষয়: ${esc(s.name)} (${toBn(s.chapters.length)}টি অধ্যায়ের লিস্টসহ)`))) return;
  const lv = cur.levels[level];
  if (!(await plus.toBin('subject', `${s.name} (${level.toUpperCase()})`, { level, index: lv.subjects.indexOf(s), subject: s }))) return;
  lv.subjects = lv.subjects.filter((x) => x !== s);
  await saveCur();
  render();
}
async function addChapter(s) {
  const no = s.chapters.length + 1;
  const name = await ask('নতুন অধ্যায়', `অধ্যায় ${toBn(no)}`, 'অধ্যায়ের নাম');
  if (!name) return;
  s.chapters.push({ id: nextChapterId(s), no, name });
  await saveCur();
  drawSubjects();
}

async function chapterAction(a, s, c, key) {
  const m = metas[key];
  if (a === 'up') return pickAndUpload(s, c, key);
  if (a === 'view') return viewQuestions(s, c, key);
  if (a === 'vid') return videoManager(s, c, key);
  if (a === 'pub') {
    await S.setPublished(key, !m.published);
    metas[key] = { ...m, published: !m.published };
    toast(m.published ? 'লুকানো হয়েছে, ছাত্ররা আর দেখবে না' : 'পাবলিশড হয়েছে, ছাত্ররা এখন দেখবে', 'ok');
    return render();
  }
  if (a === 'word') return downloadWord(s, c, key);
  if (a === 'dl') {
    const qs = await S.getQuestions(key);
    const blob = new Blob([JSON.stringify({ key, chapter: c.name, subject: s.name, questions: qs }, null, 1)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${key}.json`;
    link.click();
    return;
  }
  if (a === 'delq') {
    if (!(await plus.typeDelete(`${esc(s.name)} · ${esc(c.name)} — সব ${toBn(m.count)}টি প্রশ্ন`, 'ছাত্রদের অ্যাপ থেকেও সরে যাবে। ছাত্রদের প্রোগ্রেস থেকে যায়, ফেরালে আবার মিলবে।'))) return;
    let qsOld;
    try { qsOld = await S.getQuestions(key); } catch (e) { return toast('প্রশ্ন আনা যায়নি, তাই মোছা হয়নি: ' + e.message, 'bad'); }
    if (!(await plus.toBin('bank', `${s.name} · ${c.name} (${TRACKS[track] ? TRACKS[track].short : track}, ${ver === 'en' ? 'English' : 'বাংলা'})`, { key, meta: m, questions: qsOld }))) return;
    await S.deleteChapter(key);
    delete metas[key];
    toast('মুছে ফেলা হয়েছে', 'ok');
    return render();
  }
  if (a === 'ren') {
    const name = await ask('অধ্যায়ের নাম বদল', c.name);
    if (!name) return;
    c.name = name;
    await saveCur();
    return drawSubjects();
  }
  if (a === 'delch') {
    if (!(await plus.typeDelete(`লিস্ট থেকে অধ্যায়: ${esc(s.name)} · ${esc(c.name)}`))) return;
    if (!(await plus.toBin('chapter', `${s.name} · ${c.name}`, { level, sid: s.id, index: s.chapters.indexOf(c), chapter: c }))) return;
    s.chapters = s.chapters.filter((x) => x !== c);
    s.chapters.forEach((x, i) => { x.no = i + 1; });
    await saveCur();
    return drawSubjects();
  }
}

// The chapter's final Word file, built from the questions as they are now (with every fix).
async function downloadWord(s, c, key) {
  const m = modal(`<h2>${ic('file')} Word ফাইল তৈরি হচ্ছে…</h2><p class="muted">${esc(s.name)} — ${esc(c.name)}</p><div class="spinner"></div>`);
  try {
    const qs = await S.getQuestions(key);
    const d = new Date();
    // the uploaded file itself, updated in its own format; a fresh file only if there is none
    const orig = await S.getOriginal(key).catch(() => null);
    if (orig && orig.buf) {
      try {
        const { blob, stats } = await patchDocx(orig.buf, qs, { ver });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = (orig.name || `${s.name} - ${c.name}.docx`).replace(/\.docx$/i, '') + ' (আপডেট).docx';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        m.close();
        const parts = [];
        if (stats.added) parts.push(`নতুন ${toBn(stats.added)}টি`);
        if (stats.edited) parts.push(`সংশোধিত ${toBn(stats.edited)}টি`);
        if (stats.answers) parts.push(`উত্তর বদল ${toBn(stats.answers)}টি`);
        if (stats.tags) parts.push(`ট্যাগ যোগ ${toBn(stats.tags)}টি`);
        if (stats.deleted) parts.push(`মোছা ${toBn(stats.deleted)}টি`);
        toast(`আপনার মূল ফাইলেই আপডেট হয়েছে${parts.length ? ' — ' + parts.join(', ') : ''}`, 'ok');
        return;
      } catch (e) { console.warn('patch failed, making a fresh file', e); }
    }
    const blob = await buildDocx(qs, {
      subject: s.name, chapter: c.name, trackName: TRACKS[track].short, ver,
      date: ver === 'en' ? `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}` : toBn(`${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`),
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${s.name} - ${c.name} (${TRACKS[track].short}, ${VERSIONS[ver].short}).docx`.replace(/[\\/:*?"<>|]/g, '-');
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    m.close();
    toast(`${toBn(qs.length)}টি প্রশ্নের ফাইনাল Word ফাইল ডাউনলোড হয়েছে`, 'ok');
  } catch (e) {
    m.close();
    toast('Word ফাইল তৈরি হয়নি: ' + e.message, 'bad');
  }
}
// ---------------- upload ----------------
function pickAndUpload(s, c, key) {
  const inp = $('#fileIn');
  inp.value = '';
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    if (!/\.docx$/i.test(file.name)) return toast('শুধু .docx (Word) ফাইল দিন। পুরনো .doc হলে Word-এ খুলে .docx হিসেবে Save করুন।', 'bad');
    const expected = await askExpected(file.name, s, c);
    if (expected === null) return;
    const m = modal(`<h2>ফাইল পড়া হচ্ছে…</h2><p class="muted">${esc(file.name)}</p><div class="spinner"></div><p class="muted small" id="prog"></p>`);
    try {
      const buf = await file.arrayBuffer();
      const res = await parseDocx(buf, { onProgress: (d, t) => { const p = $('#prog', m.el); if (p) p.textContent = `ছবি প্রস্তুত হচ্ছে ${toBn(d)}/${toBn(t)}`; } });
      m.close();
      previewUpload(s, c, key, file.name, res, expected, buf);
    } catch (e) {
      m.close();
      console.error(e);
      toast('ফাইল পড়া যায়নি: ' + e.message, 'bad');
    }
  };
  inp.click();
}

// Asks how many MCQs the Word file holds, so the result can be checked against it.
function askExpected(fileName, s, c) {
  return new Promise((resolve) => {
    const m = modal(`<h2>${ic('file')} ${esc(fileName)}</h2>
      <p class="muted small">${esc(s.name)} — ${esc(c.name)} · <b>${esc(VERSIONS[ver].name)} · ${esc(TRACKS[track].name)}</b></p>
      <label class="field" style="margin-top:12px"><span>এই ফাইলে মোট কয়টি MCQ আছে?</span>
        <input id="expN" type="number" min="1" inputmode="numeric" placeholder="যেমন 50"></label>
      <p class="muted small">সংখ্যাটা দিলে সিস্টেম মিলিয়ে দেখবে সবগুলো পড়া গেছে কি না। কোনোটা না পারলে কোনটা ও কেন, তা জানাবে।</p>
      <div class="row-end"><button class="btn ghost" id="expSkip">না জেনে এগোও</button><button class="btn" id="expOk">পড়া শুরু করো</button></div>`,
    { onClose: () => resolve(null) });
    const inp = $('#expN', m.el);
    inp.focus();
    const done = (v) => { resolve(v); m.close(); };
    $('#expOk', m.el).onclick = () => {
      const n = parseInt(inp.value, 10);
      if (!n || n < 1) return toast('সংখ্যাটা লিখুন, অথবা "না জেনে এগোও" চাপুন', 'bad');
      done(n);
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter') $('#expOk', m.el).click(); };
    $('#expSkip', m.el).onclick = () => done(0);
  });
}

// Which Word question numbers were read, e.g. "১–৫৬", to help find the missing ones.
function range(res) {
  const nos = res.questions.map((q) => q.no).filter(Boolean);
  if (!nos.length) return '';
  const set = new Set(nos);
  const lo = Math.min(...nos), hi = Math.max(...nos);
  const gaps = [];
  for (let n = lo; n <= hi && gaps.length < 20; n++) if (!set.has(n) && !res.warnings.some((w) => w.no === n)) gaps.push(n);
  return `সিস্টেম Word-এর ${toBn(lo)} থেকে ${toBn(hi)} নম্বর পর্যন্ত প্রশ্ন পড়েছে${gaps.length ? `; এর মধ্যে ${gaps.map(toBn).join(', ')} নম্বর পাওয়া যায়নি` : ''}।`;
}

function checkCard(res, expected) {
  const found = res.questions.length;
  const fails = res.warnings;
  const failList = fails.length ? `<div class="warnlist">${fails.map((w) => `<div>• ${w.no ? `<b>প্রশ্ন নং ${toBn(w.no)}</b>: ` : ''}${esc(w.msg)}${w.snippet ? ` — <i>${esc(w.snippet)}</i>` : ''}</div>`).join('')}</div>` : '';
  if (!expected) {
    return `<div class="check-card ${fails.length ? 'warn' : 'ok'}"><b>${toBn(found)}টি MCQ পাওয়া গেছে।</b>${fails.length ? ` ${toBn(fails.length)}টি প্রশ্ন পড়া যায়নি:` : ''}${failList}</div>`;
  }
  if (found === expected && !fails.length) {
    return `<div class="check-card ok">${ic('checkCircle')} <b>মিলে গেছে!</b> আপনি বলেছেন ${toBn(expected)}টি — ${toBn(found)}টিই ঠিকভাবে পড়া গেছে।</div>`;
  }
  if (found < expected) {
    const miss = expected - found;
    const unknown = Math.max(0, miss - fails.length);
    return `<div class="check-card bad">${ic('alert')} আপনি বলেছেন <b>${toBn(expected)}টি</b>, পড়া গেছে <b>${toBn(found)}টি</b>। <b>${toBn(miss)}টি</b> প্রশ্ন প্রসেস করা যায়নি।
      ${failList}
      ${unknown ? `<p class="small">${fails.length ? 'আরও ' : ''}${toBn(unknown)}টির নির্দিষ্ট কারণ পাওয়া যায়নি। ${range(res)} Word ফাইলে বাকি প্রশ্নগুলোর নম্বর, ক-খ-গ-ঘ অপশন ও "উত্তর:" লাইন ঠিক আছে কি না দেখুন।</p>` : ''}
      <p class="small">চাইলে এগুলো বাদ দিয়ে বাকিগুলো সেভ করুন, অথবা Word ফাইল ঠিক করে আবার আপলোড করুন।</p></div>`;
  }
  return `<div class="check-card warn">ℹ️ আপনি বলেছেন ${toBn(expected)}টি, কিন্তু পাওয়া গেছে <b>${toBn(found)}টি</b> (${toBn(found - expected)}টি বেশি)। সংখ্যাটা আবার দেখুন, অথবা ফাইলে একই প্রশ্ন দুবার আছে কি না দেখুন।${failList}</div>`;
}

function previewUpload(s, c, key, fileName, res, expected = 0, buf = null) {
  const existing = metas[key];
  // English Version questions show a b c d instead of ক খ গ ঘ
  const qs = res.questions.map((q) => (ver === 'en' ? { ...q, lang: 'en' } : { ...q }));
  const removed = new Set();
  let onlyFlag = false;
  const m = modal(`<h2>প্রিভিউ: ${esc(s.name)} — ${esc(c.name)} <span class="chip">${esc(VERSIONS[ver].short)} · ${esc(TRACKS[track].short)}</span></h2>
    <p class="muted small">${esc(fileName)}</p>
    ${checkCard(res, expected)}
    <div class="stats" style="margin:10px 0">
      <div class="stat"><b id="stTotal">${toBn(qs.length)}</b><span>MCQ পাওয়া গেছে</span></div>
      <div class="stat"><b id="stNoAns">${toBn(res.stats.noAnswer)}</b><span>উত্তর নেই</span></div>
      <div class="stat"><b>${toBn(res.stats.withWarn)}</b><span>সতর্কতা</span></div>
      <div class="stat"><b>${toBn(res.topics.length)}</b><span>টপিক</span></div>
    </div>
    ${res.topics.length ? `<p class="small muted">টপিক: ${res.topics.map(esc).join(' · ')}</p>` : ''}
    <div class="card" style="box-shadow:none;border:1.5px solid var(--line);margin-top:10px">
      ${existing && existing.count ? `<label class="check"><input type="radio" name="mode" value="append" checked> <span><b>আগের ${toBn(existing.count)}টির সাথে যোগ করুন</b> (যেমন নতুন বছরের বোর্ড প্রশ্ন)। একই প্রশ্ন দুবার হবে না, আগের সংশোধন ও ভিডিও থাকবে।</span></label>
      <label class="check"><input type="radio" name="mode" value="replace"> <span>আগেরগুলো মুছে শুধু এই ফাইলের প্রশ্ন রাখুন (পুরো সংশোধিত ফাইল দিলে)</span></label>` : ''}
      <label class="check"><input type="checkbox" id="pubNow" checked> <span>সেভের সাথে সাথে ছাত্রদের জন্য পাবলিশ করুন</span></label>
      <label class="check"><input type="checkbox" id="onlyFlag"> <span>শুধু যেগুলোতে সমস্যা আছে সেগুলো দেখাও</span></label>
    </div>
    <div id="pvList"></div>
    <div class="row-end" style="position:sticky;bottom:-20px;background:var(--card);padding:10px 0">
      <span class="muted small" id="saveNote"></span>
      <button class="btn ok" id="saveBtn">${ic('checkCircle')} সেভ করুন</button>
    </div>`, { wide: true });

  const list = $('#pvList', m.el);
  const draw = () => {
    list.innerHTML = '';
    qs.forEach((q, i) => {
      if (onlyFlag && !q.warn && q.ans >= 0) return;
      const el = h(`<div class="pv-q ${removed.has(i) ? 'hidden-q' : ''} ${(q.warn || q.ans < 0) && !removed.has(i) ? 'flag' : ''}">${questionHtml(q, { number: i + 1, reveal: true, picked: -1 })}</div>`);
      const qd = $('.q', el);
      if (q.expl) qd.insertAdjacentHTML('beforeend', `<div class="expl"><div class="expl-h">ব্যাখ্যা</div><div class="expl-b">${q.expl}</div></div>`);
      qd.insertAdjacentHTML('afterbegin', `<div class="small muted">${q.no ? `Word-এ প্রশ্ন নং ${toBn(q.no)}` : ''}${q.topic ? ` · টপিক: ${esc(q.topic)}` : ''}</div>`);
      qd.insertAdjacentHTML('beforeend', `<div class="pv-bar">
        <span>সঠিক উত্তর:</span>
        <select data-i="${i}" class="input" style="width:auto;padding:4px 8px">
          <option value="-1" ${q.ans < 0 ? 'selected' : ''}>— বাছুন —</option>
          ${(q.lang === 'en' ? ['a', 'b', 'c', 'd'] : LABELS).map((l, k) => `<option value="${k}" ${q.ans === k ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        ${(q.warn || []).map((w) => `<span class="chip warn">${esc(w)}</span>`).join('')}
        ${missingCount(q) ? `<button class="btn small warn" data-img="${i}">${ic('image')} এখানে ছবি দিন (${toBn(missingCount(q))}টি বাকি)</button>` : ''}
        <span style="flex:1"></span>
        <button class="btn small ${removed.has(i) ? 'ghost' : 'bad'}" data-rm="${i}">${removed.has(i) ? '↩️ ফেরত আনুন' : 'বাদ দিন'}</button>
      </div>`);
      if (removed.has(i)) qd.style.opacity = '.4';
      list.appendChild(el);
    });
    if (!list.children.length) list.innerHTML = '<div class="empty-state">দেখানোর মতো কিছু নেই</div>';
    updateNote();
  };
  const updateNote = () => {
    const kept = qs.filter((_, i) => !removed.has(i));
    const noAns = kept.filter((q) => q.ans < 0).length;
    const noImg = kept.filter((q) => missingCount(q) > 0).length;
    $('#stTotal', m.el).textContent = toBn(kept.length);
    $('#stNoAns', m.el).textContent = toBn(noAns);
    $('#saveNote', m.el).textContent = noImg ? `ছাত্রদের কাছে ভাঙা কিছু যাবে না: ${toBn(noImg)}টি প্রশ্নে ছবি বসান অথবা বাদ দিন` : noAns ? `${toBn(noAns)}টি প্রশ্নের উত্তর বাছাই করুন অথবা বাদ দিন` : '';
    $('#saveBtn', m.el).disabled = noAns > 0 || noImg > 0 || kept.length === 0;
  };
  list.addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-i]');
    if (!sel) return;
    const i = +sel.dataset.i;
    qs[i].ans = +sel.value;
    if (qs[i].ans >= 0 && qs[i].warn) qs[i].warn = qs[i].warn.filter((w) => w !== 'উত্তর পাওয়া যায়নি');
    if (qs[i].warn && !qs[i].warn.length) delete qs[i].warn;
    draw();
  });
  list.addEventListener('click', (e) => {
    const pic = e.target.closest('[data-img]');
    if (pic) {
      const i = +pic.dataset.img;
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = async () => {
        if (!inp.files[0]) return;
        try {
          fillMissing(qs[i], await imageFileToDataUrl(inp.files[0]));
          if (!missingCount(qs[i]) && qs[i].warn) { qs[i].warn = qs[i].warn.filter((w) => !w.includes('ছবি')); if (!qs[i].warn.length) delete qs[i].warn; }
          draw();
        } catch (err) { toast(err.message, 'bad'); }
      };
      inp.click();
      return;
    }
    const b = e.target.closest('[data-rm]');
    if (!b) return;
    const i = +b.dataset.rm;
    removed.has(i) ? removed.delete(i) : removed.add(i);
    draw();
  });
  $('#onlyFlag', m.el).onchange = (e) => { onlyFlag = e.target.checked; draw(); };
  $('#saveBtn', m.el).onclick = async () => {
    const btn = $('#saveBtn', m.el);
    btn.disabled = true;
    btn.textContent = 'সেভ হচ্ছে…';
    try {
      let final = qs.filter((_, i) => !removed.has(i)).map((q) => { const x = { ...q }; delete x.warn; delete x.src; return x; });
      const modeEl = m.el.querySelector('input[name=mode]:checked');
      let appendInfo = null;
      let topics = res.topics;
      const old = existing && existing.count ? await S.getQuestions(key) : [];
      // keep solve-video links of questions that are still the same
      const oldVid = new Map(old.filter((q) => q.vid).map((q) => [q.id, q.vid]));
      final = final.map((q) => (oldVid.has(q.id) ? { ...q, vid: oldVid.get(q.id) } : q));
      // the same question twice inside this file: keep one, join the board/school tags
      const self = mergeQuestions([], final);
      final = self.questions;
      let review = [];
      if (modeEl && modeEl.value === 'append') {
        // a question already in the bank keeps its current (maybe corrected) version and
        // gets the new tags; nearly-the-same ones wait for a person in "মিল রিভিউ"
        const mg = mergeQuestions(old, final);
        appendInfo = { old: old.length, added: mg.added, joined: mg.joined + self.joined, review: mg.review.length };
        review = mg.review.map((r) => ({ ...r, oldQ: old.find((q) => q.id === r.oldId) || null }));
        final = mg.questions;
        topics = [...new Set([...(existing.topics || []), ...res.topics])];
      } else if (self.joined) appendInfo = { old: 0, added: final.length, joined: self.joined, review: 0 };
      // replacing: the old questions wait 30 days in the recycle bin
      if (old.length && !(modeEl && modeEl.value === 'append')) {
        const newIds = new Set(final.map((q) => q.id));
        const dropped = old.filter((q) => !newIds.has(q.id));
        if (dropped.length && !(await plus.toBin('bank', `${s.name} · ${c.name} — নতুন Word দিয়ে বদলানো ${toBn(dropped.length)}টি পুরনো প্রশ্ন`, { key, meta: existing, questions: dropped }))) throw new Error('পুরনো প্রশ্ন রিসাইকেল বিনে রাখা যায়নি');
      }
      const meta = await S.saveChapter(key, {
        published: $('#pubNow', m.el).checked,
        topics,
        fileName,
        title: c.name,
        subject: s.name,
        level,
        track: TRACKS[track] ? track : 'board',
        ver,
        expected: expected || null,
      }, final);
      metas[key] = meta;
      // keep the Word file itself, so downloads come back in its own format
      if (buf && (!(modeEl && modeEl.value === 'append') || !(await S.hasOriginal(key)))) await S.saveOriginal(key, buf, fileName);
      if (review.length) await S.createDupes(review.map((r) => ({ key, chapter: c.name, subject: s.name, newQ: r.newQ, oldId: r.oldId, oldQ: r.oldQ, score: r.score })));
      m.close();
      if (appendInfo) {
        const parts = [`মোট ${toBn(final.length)}টি প্রশ্ন`];
        if (appendInfo.old) parts.push(`নতুন যোগ ${toBn(appendInfo.added)}টি`);
        if (appendInfo.joined) parts.push(`একই প্রশ্ন ${toBn(appendInfo.joined)}টি (ট্যাগ জোড়া হয়েছে)`);
        if (appendInfo.review) parts.push(`প্রায়-একই ${toBn(appendInfo.review)}টি "মিল রিভিউ"-তে পাঠানো হয়েছে`);
        modal(`<h2>${ic('checkCircle')} মার্জ সম্পন্ন</h2><p>${parts.join('<br>')}</p><p class="muted small" style="margin-top:8px">অধ্যায়ের Word ফাইল ও ছাত্রদের শীট এখনই আপডেট — "📄 Word" চাপলে ফাইনাল ফাইল পাবেন।</p>`);
      } else toast(`${toBn(final.length)}টি প্রশ্ন সেভ হয়েছে`, 'ok');
      render();
    } catch (e) {
      console.error(e);
      btn.disabled = false;
      btn.textContent = 'সেভ করুন';
      toast('সেভ হয়নি: ' + e.message, 'bad');
    }
  };
  draw();
}

async function viewQuestions(s, c, key) {
  const m = modal(`<h2>${esc(s.name)} — ${esc(c.name)}</h2><div class="spinner"></div>`, { wide: true });
  const qs = await S.getQuestions(key);
  const meta = metas[key] || {};
  let dirty = false;
  const gone = []; // deleted here: go to the recycle bin on save
  const draw = (filter = '') => {
    const list = $('#vqList', m.el);
    list.innerHTML = '';
    qs.forEach((q, i) => {
      const plain = (q.stem + ' ' + q.opts.join(' ')).replace(/<[^>]+>/g, '');
      if (filter && !plain.includes(filter) && !(q.topic || '').includes(filter)) return;
      const el = h(`<div class="pv-q">${questionHtml(q, { number: i + 1, reveal: true })}</div>`);
      const qd = $('.q', el);
      if (q.topic) qd.insertAdjacentHTML('afterbegin', `<div class="small muted">টপিক: ${esc(q.topic)}</div>`);
      if (q.expl) qd.insertAdjacentHTML('beforeend', `<div class="expl"><div class="expl-h">ব্যাখ্যা</div><div class="expl-b">${q.expl}</div></div>`);
      qd.insertAdjacentHTML('beforeend', `<div class="pv-bar"><span>সঠিক উত্তর:</span>
        <select data-i="${i}" class="input" style="width:auto;padding:4px 8px">${(q.lang === 'en' ? ['a', 'b', 'c', 'd'] : LABELS).map((l, k) => `<option value="${k}" ${q.ans === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <span class="small muted">${q.no ? `Word নং ${toBn(q.no)}` : ''}${q.edited ? ' · সংশোধিত' : ''}</span><span style="flex:1"></span>
        <button class="btn small" data-ed="${i}">${ic('edit')} এডিট</button>
        <button class="btn small bad" data-rm="${i}">${ic('trash')} মুছুন</button></div>
        <div class="pv-bar"><span>${ic('video')} সমাধান ভিডিও:</span><input class="input" data-v="${i}" value="${esc(q.vid || '')}" placeholder="https://youtu.be/...?t=60" style="flex:1;min-width:200px;padding:6px 10px"></div>`);
      list.appendChild(el);
    });
  };
  m.el.innerHTML = `<button class="modal-x" aria-label="বন্ধ করুন">${ic('close')}</button>
    <h2>${esc(s.name)} — ${esc(c.name)}</h2>
    <p class="muted small">${toBn(qs.length)}টি প্রশ্ন · ${meta.published ? 'পাবলিশড' : 'লুকানো'}</p>
    <input class="input" id="vqSearch" placeholder="🔍 প্রশ্ন খুঁজুন" style="margin:10px 0">
    <div id="vqList"></div>
    <div class="row-end" style="position:sticky;bottom:-20px;background:var(--card);padding:10px 0">
      <button class="btn ok" id="vqSave" disabled>পরিবর্তন সেভ করুন</button></div>`;
  $('.modal-x', m.el).onclick = m.close;
  $('#vqSearch', m.el).oninput = (e) => draw(e.target.value.trim());
  const list = $('#vqList', m.el);
  list.addEventListener('input', (e) => {
    const inp = e.target.closest('input[data-v]');
    if (!inp) return;
    const v = inp.value.trim();
    if (v) qs[+inp.dataset.v].vid = v; else delete qs[+inp.dataset.v].vid;
    dirty = true;
    $('#vqSave', m.el).disabled = false;
  });
  list.addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-i]');
    if (!sel) return;
    qs[+sel.dataset.i].ans = +sel.value;
    dirty = true;
    $('#vqSave', m.el).disabled = false;
    draw($('#vqSearch', m.el).value.trim());
  });
  list.addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-ed]');
    if (ed) {
      const i = +ed.dataset.ed;
      editQuestion(qs[i], { onSave: async (nq) => { qs[i] = nq; await saveBank(key, qs); toast('প্রশ্ন সংশোধন হয়েছে — ছাত্রদের অ্যাপ ও Word ফাইলে এখনই', 'ok'); draw($('#vqSearch', m.el).value.trim()); } });
      return;
    }
    const b = e.target.closest('[data-rm]');
    if (!b) return;
    if (!(await confirmBox('প্রশ্নটি মুছবেন? সেভ করলে এটা রিসাইকেল বিনে ৩০ দিন থাকবে।'))) return;
    gone.push(...qs.splice(+b.dataset.rm, 1));
    dirty = true;
    $('#vqSave', m.el).disabled = false;
    draw($('#vqSearch', m.el).value.trim());
  });
  $('#vqSave', m.el).onclick = async () => {
    if (!dirty) return;
    if (gone.length && !(await plus.toBin('questions', `${s.name} · ${c.name} — ${toBn(gone.length)}টি প্রশ্ন`, { key, meta, questions: gone }))) return;
    const meta2 = await S.saveChapter(key, { published: meta.published, topics: meta.topics || [], fileName: meta.fileName || '', title: c.name, subject: s.name, level, track, ver, expected: meta.expected || null }, qs);
    metas[key] = meta2;
    toast('সেভ হয়েছে', 'ok');
    m.close();
    render();
  };
  draw();
}

// ---------------- videos ----------------
const bnDigits = (s) => s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
const isUrl = (u) => /^https?:\/\/\S+$/i.test(u || '');

async function videoManager(s, c, key) {
  const meta = metas[key] || {};
  const ov = (meta.videos || []).map((v) => ({ ...v }));
  const m = modal(`<h2>${ic('video')} ভিডিও — ${esc(c.name)}</h2><div class="spinner"></div>`, { wide: true });
  const qs = await S.getQuestions(key);
  const lines = qs.filter((q) => q.vid).map((q) => `${q.no || '?'} ${q.vid}`).join('\n');
  m.el.innerHTML = `<button class="modal-x" aria-label="বন্ধ করুন">${ic('close')}</button>
    <h2>${ic('video')} ভিডিও ক্লাস — ${esc(s.name)} · ${esc(c.name)}</h2>
    <p class="muted small">YouTube বা Google Drive লিংক অ্যাপের ভেতরেই চলবে। অন্য লিংক নতুন ট্যাবে খুলবে।</p>
    <div class="card" style="box-shadow:none;margin-top:12px"><h3>${ic('cap')} অধ্যায়ের ওভারভিউ ক্লাস</h3>
      <p class="muted small">একাধিক ভিডিও দিতে পারবেন, যে ক্রমে রাখবেন ছাত্ররা সেভাবে দেখবে।</p>
      <div id="ovList"></div><button class="btn ghost small" id="ovAdd">${ic('plus')} আরেকটি ভিডিও</button></div>
    <div class="card" style="box-shadow:none"><h3>${ic('grid')} MCQ সমাধান ভিডিও</h3>
      <p class="muted small">প্রতি লাইনে Word-এর প্রশ্ন নম্বর, তারপর ভিডিও লিংক। একটা লম্বা ভিডিওতে অনেক প্রশ্ন থাকলে লিংকের শেষে সময় দিন, যেমন
        <span class="code">12 https://youtu.be/abcd?t=95</span> (৯৫ সেকেন্ড থেকে চলবে)। প্রশ্ন দেখুন → প্রতিটি প্রশ্নের নিচেও লিংক বসানো যায়।</p>
      <textarea id="svText" class="input" rows="8" style="font-family:Consolas,monospace;margin-top:8px" placeholder="1 https://youtu.be/...&#10;2 https://youtu.be/...?t=120">${esc(lines)}</textarea>
      <div id="svNote" class="small muted"></div></div>
    <div class="row-end"><button class="btn ok" id="vSave">${ic('checkCircle')} সেভ করুন</button></div>`;
  $('.modal-x', m.el).onclick = m.close;
  const drawOv = () => {
    const box = $('#ovList', m.el);
    box.innerHTML = ov.map((v, i) => `<div class="row" style="margin-bottom:8px">
      <input class="input" data-t="${i}" placeholder="শিরোনাম, যেমন: পর্ব ১ — মৌলিক ধারণা" value="${esc(v.title || '')}" style="flex:1;min-width:180px">
      <input class="input" data-u="${i}" placeholder="https://youtu.be/..." value="${esc(v.url || '')}" style="flex:2;min-width:220px">
      <button class="btn small ghost" data-up="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="btn small bad" data-rm="${i}">${ic('close')}</button></div>`).join('') || '<p class="muted small">এখনো কোনো ওভারভিউ ভিডিও নেই।</p>';
    $$('[data-t]', box).forEach((el) => el.oninput = () => { ov[+el.dataset.t].title = el.value; });
    $$('[data-u]', box).forEach((el) => el.oninput = () => { ov[+el.dataset.u].url = el.value.trim(); });
    $$('[data-rm]', box).forEach((el) => el.onclick = () => { ov.splice(+el.dataset.rm, 1); drawOv(); });
    $$('[data-up]', box).forEach((el) => el.onclick = () => { const i = +el.dataset.up; [ov[i - 1], ov[i]] = [ov[i], ov[i - 1]]; drawOv(); });
  };
  drawOv();
  $('#ovAdd', m.el).onclick = () => { ov.push({ title: '', url: '' }); drawOv(); };
  $('#vSave', m.el).onclick = async () => {
    const clean = ov.filter((v) => v.url || v.title);
    const badOv = clean.filter((v) => !isUrl(v.url));
    if (badOv.length) return toast('ওভারভিউ ভিডিওর লিংক ঠিক নেই (https:// দিয়ে শুরু হতে হবে)', 'bad');
    const byNo = new Map(qs.filter((q) => q.no).map((q) => [q.no, q]));
    const map = new Map();
    const errors = [];
    $('#svText', m.el).value.split('\n').forEach((line, li) => {
      const t = bnDigits(line).trim();
      if (!t) return;
      const mm = t.match(/^(\d+)\s*[\s,|:\-–]\s*(\S+)$/);
      if (!mm || !isUrl(mm[2])) { errors.push(`লাইন ${toBn(li + 1)}: ফরম্যাট ঠিক নেই`); return; }
      if (!byNo.has(+mm[1])) { errors.push(`লাইন ${toBn(li + 1)}: ${toBn(mm[1])} নম্বর প্রশ্ন এই অধ্যায়ে নেই`); return; }
      map.set(+mm[1], mm[2]);
    });
    if (errors.length) { $('#svNote', m.el).innerHTML = `<div class="warnlist">${errors.map(esc).join('<br>')}</div>`; return; }
    for (const q of qs) { if (q.no && map.has(q.no)) q.vid = map.get(q.no); else delete q.vid; }
    const btn = $('#vSave', m.el);
    btn.disabled = true;
    try {
      const meta2 = await S.saveChapter(key, {
        published: !!meta.published, topics: meta.topics || [], fileName: meta.fileName || '', title: c.name, subject: s.name,
        level, track, ver, expected: meta.expected || null, videos: clean.map((v) => ({ title: v.title.trim(), url: v.url })),
      }, qs);
      metas[key] = meta2;
      toast(`সেভ হয়েছে: ${toBn(clean.length)}টি ওভারভিউ, ${toBn(map.size)}টি MCQ সমাধান ভিডিও`, 'ok');
      m.close();
      render();
    } catch (e) {
      btn.disabled = false;
      toast('সেভ হয়নি: ' + e.message, 'bad');
    }
  };
}

// ---------------- tickets ----------------
async function renderTickets(v) {
  v.innerHTML = '<div class="spinner"></div>';
  let tickets = [];
  let staff = [];
  try { [tickets, staff] = await Promise.all([S.allTickets(), S.listStaff().catch(() => [])]); } catch (e) { v.innerHTML = `<div class="card">টিকেট আনা যায়নি: ${esc(e.message)}</div>`; return; }
  const teachers = staff.filter((x) => x.role === 'teacher');
  const me = staff.find((x) => x.uid === user.uid);
  const myName = (me && me.name) || user.name || (user.email || '').split('@')[0];
  let filter = role === 'teacher' ? 'mine' : 'open';
  // mine = given to me, or not yet taken and of a subject I look after
  const mySubj = (myStaff && myStaff.ticketSubjects) || [];
  const subjOf = (t) => { const loc = findChapter(cur, t.chapterKey || ''); return loc ? staffM.baseSubject(loc.subject.name) : ''; };
  const isMine = (t) => t.status === 'open' && (t.assignedTo === user.uid || (!t.assignedTo && (t.kind === 'doubt' || mySubj.includes(subjOf(t))))); // a general question is open to any teacher
  // search one student's tickets: name, email, mobile, or words of the message (any status)
  let q = '';
  const norm = (x) => String(x || '').toLowerCase().replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\s+/g, ' ');
  const hit = (t) => {
    const k = norm(q).trim();
    if (!k) return true;
    const digits = k.replace(/\D/g, '').replace(/^88/, '');
    return [t.name, t.email, t.phone, t.message, t.subject, t.uid].some((x) => norm(x).includes(k))
      || (digits.length >= 5 && norm(t.phone).replace(/\D/g, '').includes(digits));
  };
  const draw = () => {
    // open ones first, then answered, closed at the bottom (newest first inside each, as loaded)
    const rank = (t) => (t.status === 'open' ? 0 : t.status === 'closed' ? 2 : 1);
    const list = tickets.filter((t) => (q.trim() ? true : filter === 'all' || (filter === 'mine' ? isMine(t) : t.status === filter)) && hit(t))
      .map((t, i) => [t, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([t]) => t);
    v.innerHTML = `<div class="tabs">
      <button data-f="mine">${ic('user')} আমার (${toBn(tickets.filter(isMine).length)})</button>
      <button data-f="open">খোলা (${toBn(tickets.filter((t) => t.status === 'open').length)})</button>
      <button data-f="answered">উত্তর দেওয়া</button>
      <button data-f="closed">বন্ধ</button>
      <button data-f="all">সব (${toBn(tickets.length)})</button></div>
      <label class="tk-search">${ic('search')}<input id="tkQ" type="search" placeholder="ছাত্রের নাম, ইমেইল বা মোবাইল লিখে খোঁজো" value="${esc(q)}"></label>
      ${q.trim() ? `<p class="small muted" style="margin:0 4px 10px">"${esc(q.trim())}" — ${toBn(list.length)}টি টিকেট (খোলা-বন্ধ সব)</p>` : ''}
      <div id="tList">${list.length ? '' : `<div class="empty-state"><div class="big">${ic('sparkle')}</div>কোনো টিকেট নেই</div>`}</div>`;
    $$('[data-f]', v).forEach((b) => { b.classList.toggle('on', b.dataset.f === filter && !q.trim()); b.onclick = () => { filter = b.dataset.f; q = ''; draw(); }; });
    const qi = $('#tkQ', v);
    let qt = null;
    qi.oninput = () => {
      clearTimeout(qt);
      qt = setTimeout(() => { q = qi.value; draw(); const n = $('#tkQ', v); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250);
    };
    const tl = $('#tList', v);
    for (const t of list) {
      const loc = findChapter(cur, t.chapterKey || '');
      const el = h(`<div class="card">
        <div class="row-between"><b>${esc(t.name || '')} <span class="muted small">${esc(t.email || '')}</span></b>
          <span class="chip ${t.status === 'open' ? 'warn' : t.status === 'answered' ? 'ok' : 'gray'}">${t.status === 'open' ? 'খোলা' : t.status === 'answered' ? 'উত্তর দেওয়া' : 'বন্ধ'}</span></div>
        <div class="small muted">${loc ? `${esc(loc.levelName)} · ${esc(loc.subject.name)} · ${esc(loc.chapter.name)}` : ''} · ${fmtDate(t.createdAt)}
          ${t.wantsVideo ? ` · <span class="chip">${ic('video')} ভিডিও ক্লাস চায়</span>` : ''}</div>
        ${t.question ? `<details style="margin:8px 0"><summary class="small">প্রশ্ন ও ব্যাখ্যা দেখুন</summary>${questionHtml(t.question, { reveal: true, picked: t.picked ?? -1, showExpl: true })}${t.question.expl ? '' : '<div data-xp><p class="small muted" style="margin:6px 2px">ব্যাখ্যা খোঁজা হচ্ছে…</p></div>'}</details>` : ''}
        <p style="margin:8px 0">${t.kind === 'doubt' ? `<span class="chip">ভাইয়া-আপুকে প্রশ্ন · ${esc(t.subject || '')}</span><br>` : ''}<b>ছাত্রের মেসেজ:</b> ${esc(t.message || '')}</p>
        ${t.img && String(t.img).startsWith('data:image/') ? `<img class="tk-img" alt="ছাত্রের দেওয়া ছবি" src="${esc(t.img)}">` : ''}
        <div class="row" style="margin-bottom:10px"><span class="small">${ic('users')} দায়িত্বে:</span>
          ${role === 'owner'
            ? `<select data-as class="input" style="width:auto;padding:6px 10px"><option value="">— কেউ না —</option>
                <option value="${esc(user.uid)}" ${t.assignedTo === user.uid ? 'selected' : ''}>আমি (${esc(myName)})</option>
                ${teachers.map((x) => `<option value="${esc(x.uid)}" ${t.assignedTo === x.uid ? 'selected' : ''}>${esc(x.name || x.uid)}</option>`).join('')}</select>`
            : t.assignedTo ? `<b>${esc(t.assignedName || '')}</b>` : '<button class="btn small" data-claim>আমি নিচ্ছি</button>'}
          ${t.repliedByName ? `<span class="small muted">· উত্তর দিয়েছেন ${esc(t.repliedByName)}</span>` : ''}</div>
        <label class="field"><span>আপনার উত্তর</span><textarea data-r>${esc(t.reply || '')}</textarea></label>
        <label class="field"><span>ভিডিও ক্লাস / মিট লিংক (ঐচ্ছিক)</span><input data-l value="${esc(t.videoLink || '')}" placeholder="https://..."></label>
        <div class="row-end">
          <select data-s class="input" style="width:auto">
            <option value="open" ${t.status === 'open' ? 'selected' : ''}>খোলা</option>
            <option value="answered" ${t.status === 'answered' ? 'selected' : ''}>উত্তর দেওয়া</option>
            <option value="closed" ${t.status === 'closed' ? 'selected' : ''}>বন্ধ</option>
          </select>
          <button class="btn" data-save>পাঠান / সেভ</button></div></div>`);
      // ticket saved without an explanation: look up the latest one in the chapter when the admin opens it
      const xp = $('[data-xp]', el);
      if (xp) $('details', el).addEventListener('toggle', async function once(e) {
        if (!e.target.open) return;
        e.target.removeEventListener('toggle', once);
        let q = null;
        try { q = (await S.getQuestions(t.chapterKey || '')).find((x) => x.id === (t.qid || t.question.id)); } catch { /* offline */ }
        xp.innerHTML = q && q.expl ? explHtml(q, t.picked ?? -1)
          : '<p class="small muted" style="margin:6px 2px">এই প্রশ্নে কোনো ব্যাখ্যা দেওয়া নেই — উত্তরে নিজে বুঝিয়ে লিখুন।</p>';
      });
      $('[data-save]', el).onclick = async () => {
        const reply = $('[data-r]', el).value.trim();
        let status = $('[data-s]', el).value;
        if (reply && status === 'open') status = 'answered';
        const patch = { reply, videoLink: $('[data-l]', el).value.trim(), status };
        if (reply && reply !== (t.reply || '')) Object.assign(patch, { repliedAt: Date.now(), repliedBy: user.uid, repliedByName: myName });
        await S.updateTicket(t.id, patch);
        Object.assign(t, patch);
        toast('সেভ হয়েছে', 'ok');
        draw();
      };
      const assign = async (uid) => {
        const who = uid === user.uid ? myName : (teachers.find((x) => x.uid === uid) || {}).name || '';
        const patch = { assignedTo: uid || null, assignedName: uid ? who : null };
        await S.updateTicket(t.id, patch);
        Object.assign(t, patch);
        toast(uid ? `${who}-এর কাছে পাঠানো হয়েছে` : 'দায়িত্ব সরানো হয়েছে', 'ok');
        draw();
      };
      const as = $('[data-as]', el);
      if (as) as.onchange = () => assign(as.value);
      const cl = $('[data-claim]', el);
      if (cl) cl.onclick = () => assign(user.uid);
      tl.appendChild(el);
    }
  };
  draw();
}

// ---------------- question editor ----------------
// Keeps only safe formatting: text styles, line breaks, pictures, tables and equations.
const MATH_TAGS = 'math mrow mi mn mo mtext mspace mfrac msup msub msubsup msqrt mroot mover munder munderover mtable mtr mtd mmultiscripts mprescripts menclose mpadded mphantom mstyle'.split(' ');
const KEEP = new Set(['b', 'strong', 'i', 'em', 'sup', 'sub', 'br', 'img', 'table', 'tbody', 'tr', 'td', 'th', 'span', ...MATH_TAGS]);
function cleanHtml(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const walk = (node) => {
    let out = '';
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { out += esc(n.textContent); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.localName;
      if (tag === 'script' || tag === 'style') continue;
      if (tag === 'div' || tag === 'p') {
        if (n.classList.contains('tbl-wrap')) { out += `<div class="tbl-wrap">${walk(n)}</div>`; continue; }
        const inner = walk(n);
        out += (out && !out.endsWith('<br>') ? '<br>' : '') + inner;
        continue;
      }
      if (!KEEP.has(tag)) { out += walk(n); continue; }
      if (tag === 'br') { out += '<br>'; continue; }
      if (tag === 'img') {
        const src = n.getAttribute('src') || '';
        if (/^data:image\//.test(src) || /^https:\/\//.test(src)) out += `<img src="${esc(src)}" alt="">`;
        continue;
      }
      let attrs = '';
      if (tag === 'span' && n.classList.contains('img-missing')) attrs = ' class="img-missing"';
      else if (tag === 'span') { out += walk(n); continue; }
      if (tag === 'td' || tag === 'th') for (const a of ['colspan', 'rowspan']) if (n.getAttribute(a)) attrs += ` ${a}="${esc(n.getAttribute(a))}"`;
      if (MATH_TAGS.includes(tag)) for (const a of n.attributes) attrs += ` ${a.name}="${esc(a.value)}"`;
      out += `<${tag}${attrs}>${walk(n)}</${tag}>`;
    }
    return out;
  };
  return walk(tpl.content).replace(/(<br>)+$/g, '').replace(/^(<br>)+/g, '').trim();
}

// Opens an editor for one question. onSave(updatedQuestion) is awaited.
function editQuestion(q, { onSave, title = 'প্রশ্ন এডিট' } = {}) {
  const labels = q.lang === 'en' ? ['a', 'b', 'c', 'd'] : LABELS;
  const box = (name, html, cls = '') => `<div class="qed ${cls}" contenteditable="true" data-f="${name}">${html || ''}</div>`;
  const pic = (name, text = 'ছবি যোগ') => `<button type="button" class="qe-pic" data-pic="${name}">${ic('image')} ${text}</button>`;
  const sec = (name, label, html, cls) => `<section class="qe-sec"><div class="qe-h"><span>${label}</span>${pic(name)}</div>${box(name, html, cls)}</section>`;
  const m = modal(`
    <header class="qe-top"><div class="grow"><h2>${ic('edit')} ${esc(title)}</h2>
      <p>${q.no ? `Word-এ প্রশ্ন নং ${toBn(q.no)} · ` : ''}বাইরে ক্লিক করলে বন্ধ হবে না</p></div>
      <button class="btn ok" id="edSave">${ic('checkCircle')} সেভ</button></header>
    <div class="qe-tabs"><button type="button" data-v="form" class="on">সম্পাদনা</button><button type="button" data-v="see">ছাত্র যা দেখবে</button></div>
    <div class="qe-body">
      <div class="qe-form">
        ${q.stim ? sec('stim', 'উদ্দীপক', q.stim, 'tall') : ''}
        ${sec('stem', 'প্রশ্ন', q.stem, 'tall')}
        <section class="qe-sec"><div class="qe-h"><span>অপশন</span><small>সঠিক উত্তরের অক্ষরে চাপ দিন</small></div>
          ${q.opts.map((o, i) => `<div class="qe-opt ${q.ans === i ? 'right' : ''}">
            <label class="qe-key" title="সঠিক উত্তর"><input type="radio" name="edAns" value="${i}" ${q.ans === i ? 'checked' : ''}><span>${labels[i]}</span></label>
            ${box('opt' + i, o)}
            <button type="button" class="qe-pic icon" data-pic="opt${i}" aria-label="অপশন ${labels[i]}-এ ছবি যোগ">${ic('image')}</button></div>`).join('')}
        </section>
        ${sec('expl', 'ব্যাখ্যা / সমাধান', q.expl, 'tall')}
        <section class="qe-sec qe-two">
          <label class="field"><span>বোর্ড/স্কুল ট্যাগ</span><input id="edTags" class="input" value="${esc(q.tags || '')}" placeholder="ঢা. বো. ২৫; রা. বো. ২৩"></label>
          <label class="field"><span>টপিক</span><input id="edTopic" class="input" value="${esc(q.topic || '')}"></label>
        </section>
      </div>
      <aside class="qe-see"><div class="qe-h"><span>ছাত্র যা দেখবে</span></div><div id="qeSee"></div></aside>
    </div>`, { wide: true, locked: true, onClose: () => { removeEventListener('popstate', onBack); if (history.state && history.state.qe) history.back(); } });
  m.el.classList.add('qe');

  const val = (name) => cleanHtml((m.el.querySelector(`.qed[data-f="${name}"]`) || {}).innerHTML || '');
  const read = () => {
    const next = { ...q, stem: val('stem'), opts: q.opts.map((_, i) => val('opt' + i)), expl: val('expl'),
      ans: +((m.el.querySelector('input[name=edAns]:checked') || {}).value ?? q.ans),
      tags: $('#edTags', m.el).value.trim(), topic: $('#edTopic', m.el).value.trim() };
    if (q.stim) next.stim = val('stim');
    return next;
  };
  const see = () => {
    const n = read();
    $('#qeSee', m.el).innerHTML = `${questionHtml(n, { reveal: true })}${n.expl ? `<div class="expl"><div class="expl-h">ব্যাখ্যা</div><div class="expl-b">${n.expl}</div></div>` : ''}`;
  };
  // the phone's Back button closes this screen, not the whole admin page
  const onBack = () => { removeEventListener('popstate', onBack); m.close(); };
  history.pushState({ qe: 1 }, '');
  addEventListener('popstate', onBack);

  let timer = 0;
  const changed = () => { clearTimeout(timer); timer = setTimeout(see, 250); };
  m.el.addEventListener('input', changed);
  m.el.addEventListener('change', (e) => {
    if (e.target.name !== 'edAns') return;
    $$('.qe-opt', m.el).forEach((row, i) => row.classList.toggle('right', i === +e.target.value));
    see();
  });
  // a tap on a picture inside an editor offers to remove it
  m.el.addEventListener('click', async (e) => {
    const img = e.target.closest('.qed img');
    if (img && await confirmBox('এই ছবিটা সরিয়ে দেবেন?', 'সরান')) { img.remove(); see(); }
  });
  $$('[data-v]', m.el).forEach((b) => b.onclick = () => {
    $$('[data-v]', m.el).forEach((x) => x.classList.toggle('on', x === b));
    m.el.classList.toggle('show-see', b.dataset.v === 'see');
    see();
  });
  $$('[data-pic]', m.el).forEach((b) => b.onclick = () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = async () => {
      if (!inp.files[0]) return;
      try {
        const url = await imageFileToDataUrl(inp.files[0]);
        const ed = m.el.querySelector(`.qed[data-f="${b.dataset.pic}"]`);
        const missing = ed.querySelector('.img-missing');
        const img = document.createElement('img');
        img.src = url;
        if (missing) missing.replaceWith(img); else ed.appendChild(img);
        see();
      } catch (e) { toast(e.message, 'bad'); }
    };
    inp.click();
  });
  see();
  $('#edSave', m.el).onclick = async () => {
    const next = read();
    const plain = (h) => h.replace(/<(img|math)[\s\S]*?(<\/math>|>)/g, 'x').replace(/<[^>]+>/g, '').trim();
    if (!plain(next.stem)) return toast('প্রশ্নের লেখা খালি রাখা যাবে না', 'bad');
    if (next.opts.some((o) => !plain(o))) return toast('কোনো অপশন খালি রাখা যাবে না', 'bad');
    if ([next.stem, next.stim || '', ...next.opts, next.expl].some((h) => h.includes('img-missing'))) return toast('যেখানে ছবি দেখা যাচ্ছে না, সেখানে ছবি দিন বা লেখাটি মুছুন', 'bad');
    const btn = $('#edSave', m.el);
    btn.disabled = true;
    try {
      next.edited = Date.now();
      await onSave(next);
      m.close();
    } catch (e) {
      btn.disabled = false;
      toast('সেভ হয়নি: ' + e.message, 'bad');
    }
  };
}

// Saves a whole chapter bank again with its current settings.
async function saveBank(key, qs, extra = {}) {
  const meta = metas[key] || (await S.getAllChapterMeta())[key] || {};
  const meta2 = await S.saveChapter(key, {
    published: !!meta.published, topics: meta.topics || [], fileName: meta.fileName || '', title: meta.title || '', subject: meta.subject || '',
    level: meta.level || '', track: meta.track || 'board', ver: meta.ver || 'bn', expected: meta.expected || null, ...extra,
  }, qs);
  metas[key] = meta2;
  return meta2;
}
// ---------------- mistake reports ----------------
const REPORT_TYPES = {
  answer: 'উত্তর ভুল', question: 'প্রশ্ন/অপশনে ভুল', expl: 'ব্যাখ্যায় ভুল', display: 'দেখাতে সমস্যা', other: 'অন্য',
};
async function renderReports(v) {
  v.innerHTML = '<div class="spinner"></div>';
  let reports = [];
  try { reports = await S.allReports(); } catch (e) { v.innerHTML = `<div class="card">রিপোর্ট আনা যায়নি: ${esc(e.message)}</div>`; return; }
  let filter = 'open';
  const qCache = {};
  const draw = async () => {
    const list = reports.filter((r) => filter === 'all' || (filter === 'open' ? r.status === 'open' : r.status !== 'open'));
    // one card per question, with every report about it
    const groups = new Map();
    for (const r of list) {
      const k = `${r.chapterKey}|${r.qid}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    v.innerHTML = `<div class="tabs">
      <button data-f="open">চেক বাকি (${toBn(reports.filter((r) => r.status === 'open').length)})</button>
      <button data-f="done">সমাধান হয়েছে</button>
      <button data-f="all">সব (${toBn(reports.length)})</button></div>
      <div id="rList">${groups.size ? '' : '<div class="empty-state">কোনো রিপোর্ট নেই</div>'}</div>`;
    $$('[data-f]', v).forEach((b) => { b.classList.toggle('on', b.dataset.f === filter); b.onclick = () => { filter = b.dataset.f; draw(); }; });
    const box = $('#rList', v);
    for (const [k, rs] of groups) {
      const [ckey, qid] = k.split('|');
      const loc = findChapter(cur, ckey);
      // a course quiz question lives in its course, not in a chapter bank: fixed from the course editor
      const inCourse = ckey.startsWith('course_');
      if (!qCache[ckey]) { try { qCache[ckey] = inCourse ? [] : await S.getQuestions(ckey); } catch { qCache[ckey] = []; } }
      const live = qCache[ckey].find((x) => x.id === qid);
      const q = live || rs[0].question;
      const labels = q.lang === 'en' ? ['a', 'b', 'c', 'd'] : LABELS;
      const el = h(`<div class="card">
        <div class="row-between"><b>${loc ? `${esc(loc.levelName)} · ${esc(loc.subject.name)} · ${esc(loc.chapter.name)}` : inCourse ? `কোর্সের প্রশ্ন (${esc(ckey.slice(7))}) — কোর্স এডিটরে লেসন খুলে ঠিক করুন, প্রশ্ন নং ${toBn(+String(qid).split('_').pop() + 1)}` : esc(ckey)}</b>
          <span class="chip ${rs.some((r) => r.status === 'open') ? 'warn' : 'ok'}">${toBn(rs.length)}টি রিপোর্ট</span></div>
        ${q.no ? `<p class="small muted">Word-এ প্রশ্ন নং ${toBn(q.no)}${live ? '' : ' · (প্রশ্নটি এখন ব্যাংকে নেই)'}</p>` : ''}
        ${questionHtml(q, { reveal: true })}
        ${q.expl ? `<div class="expl"><div class="expl-h">বর্তমান ব্যাখ্যা</div><div class="expl-b">${q.expl}</div></div>` : ''}
        <div class="warnlist" style="max-height:none">${rs.map((r) => `<div style="margin-bottom:6px">• <b>${esc(r.name || '')}</b> <span class="muted">${esc(r.phone || r.email || '')} · ${fmtDate(r.createdAt)}</span><br>
          <span class="chip">${esc(REPORT_TYPES[r.type] || r.type)}</span> ${esc(r.detail || '')}
          ${r.suggested >= 0 ? ` · তার মতে সঠিক: <b>(${labels[r.suggested]})</b>` : ''}${r.picked >= 0 ? ` · সে দিয়েছিল (${labels[r.picked]})` : ''}
          ${r.status !== 'open' ? ` · <span class="chip ok">${r.status === 'fixed' ? 'ঠিক করা হয়েছে' : 'সঠিক ছিল'}</span>` : ''}</div>`).join('')}</div>
        ${rs.some((r) => r.status === 'open') ? `
        <label class="field"><span>ছাত্রদের জন্য মন্তব্য (ঐচ্ছিক)</span><textarea data-note placeholder="যেমন: ধন্যবাদ, উত্তর ঠিক করা হয়েছে।"></textarea></label>
        <div class="row-end">
          ${live && can('chapters') ? `<span class="small">সঠিক উত্তর:</span><select data-ans class="input" style="width:auto">${labels.map((l, i) => `<option value="${i}" ${q.ans === i ? 'selected' : ''}>(${l})</option>`).join('')}</select>
          <button class="btn ok" data-fix>উত্তর বদলান ও সমাধান</button>
          <button class="btn" data-edq>${ic('edit')} প্রশ্ন এডিট</button>` : ''}
          <button class="btn ghost" data-ok>প্রশ্ন সঠিক ছিল</button></div>` : ''}
      </div>`);
      const close = async (status, extra = {}) => {
        const note = ($('[data-note]', el) || {}).value?.trim() || '';
        for (const r of rs.filter((x) => x.status === 'open')) {
          const patch = { status, note, reviewedBy: user.uid, reviewedAt: Date.now(), ...extra };
          await S.updateReport(r.id, patch);
          Object.assign(r, patch);
        }
      };
      const fix = $('[data-fix]', el);
      if (fix) fix.onclick = async () => {
        const ans = +$('[data-ans]', el).value;
        const qs = qCache[ckey];
        const target = qs.find((x) => x.id === qid);
        if (!target) return toast('প্রশ্নটি ব্যাংকে পাওয়া যায়নি', 'bad');
        if (!(await confirmBox(`সঠিক উত্তর (${labels[ans]}) করে সেভ করবেন? সব ছাত্রের অ্যাপে এটাই দেখাবে।`, 'সেভ'))) return;
        fix.disabled = true;
        try {
          const meta = metas[ckey] || (await S.getAllChapterMeta())[ckey] || {};
          const oldAns = target.ans;
          target.ans = ans;
          const meta2 = await S.saveChapter(ckey, {
            published: !!meta.published, topics: meta.topics || [], fileName: meta.fileName || '', title: meta.title || '', subject: meta.subject || '',
            level: meta.level || '', track: meta.track || 'board', ver: meta.ver || 'bn', expected: meta.expected || null,
          }, qs);
          metas[ckey] = meta2;
          await close(oldAns === ans ? 'nochange' : 'fixed', { newAns: ans });
          toast(oldAns === ans ? 'উত্তর আগের মতোই, রিপোর্ট বন্ধ হলো' : 'উত্তর বদলানো হয়েছে ✅', 'ok');
          draw();
        } catch (e) {
          fix.disabled = false;
          toast('সেভ হয়নি: ' + e.message, 'bad');
        }
      };
      const edq = $('[data-edq]', el);
      if (edq) edq.onclick = () => editQuestion(live, { title: 'রিপোর্ট অনুযায়ী প্রশ্ন সংশোধন', onSave: async (nq) => {
        const qs = qCache[ckey];
        const idx = qs.findIndex((x) => x.id === qid);
        qs[idx] = nq;
        await saveBank(ckey, qs);
        await close('fixed', { newAns: nq.ans, edited: true });
        toast('প্রশ্ন সংশোধন হয়েছে, রিপোর্ট বন্ধ হলো ✅', 'ok');
        draw();
      } });
      const ok = $('[data-ok]', el);
      if (ok) ok.onclick = async () => { await close('nochange'); toast('রিপোর্ট বন্ধ হলো', 'ok'); draw(); };
      box.appendChild(el);
    }
  };
  draw();
}

// ---------------- nearly-the-same questions ----------------
// After a merge, questions that look almost like one already in the chapter wait here.
async function renderDupes(v) {
  v.innerHTML = '<div class="spinner"></div>';
  let list = [];
  try { list = await S.allDupes(); } catch (e) { v.innerHTML = `<div class="card">আনা যায়নি: ${esc(e.message)}</div>`; return; }
  let filter = 'open';
  const draw = () => {
    const rows = list.filter((d) => (filter === 'open' ? d.status === 'open' : d.status !== 'open'));
    v.innerHTML = `<div class="tabs"><button data-f="open">রিভিউ বাকি (${toBn(list.filter((d) => d.status === 'open').length)})</button><button data-f="done">সমাধান হয়েছে</button></div>
      <p class="muted small" style="margin:0 4px 10px">নতুন আপলোডের এই প্রশ্নগুলো অধ্যায়ের কোনো পুরনো প্রশ্নের প্রায় হুবহু। কোনটা থাকবে ঠিক করে দিন — দুই ক্ষেত্রেই বোর্ড/স্কুলের ট্যাগ জোড়া লাগবে।</p>
      ${filter === 'open' && rows.length > 1 ? `<div class="card" style="margin-bottom:12px"><b>সবগুলোর জন্য একসাথে (${toBn(rows.length)}টি)</b>
        <p class="muted small" style="margin:4px 0 8px">নিচের প্রতিটি জোড়ায় একই সিদ্ধান্ত বসবে। আলাদা আলাদা দেখে ঠিক করতে চাইলে নিচের জোড়াগুলোতেই বোতাম চাপুন।</p>
        <div class="row-end" style="justify-content:flex-start;gap:8px;flex-wrap:wrap">
          <button class="btn ghost" data-all="old">সবগুলোতে পুরনোটাই রাখুন</button>
          <button class="btn" data-all="new">সবগুলোতে নতুনটা রাখুন</button>
          <button class="btn ghost" data-all="both">সবগুলোতে দুটোই রাখুন</button></div>
        <p class="small muted" id="allNote" style="margin-top:6px"></p></div>` : ''}
      <div id="dList">${rows.length ? '' : '<div class="empty-state">কিছু নেই</div>'}</div>`;
    $$('[data-f]', v).forEach((b) => { b.classList.toggle('on', b.dataset.f === filter); b.onclick = () => { filter = b.dataset.f; draw(); }; });
    // the same decision for every waiting pair, one after another (same steps as the buttons on each pair)
    $$('[data-all]', v).forEach((b) => b.onclick = async () => {
      const k = b.dataset.all;
      const word = k === 'old' ? 'পুরনোটাই রাখা' : k === 'new' ? 'নতুনটা রাখা' : 'দুটোই রাখা';
      if (!(await confirmBox(`${toBn(rows.length)}টি জোড়ার সবগুলোতেই ${word} হবে। ছাত্রদের অ্যাপে সাথে সাথে বদলাবে। এগোবেন?`, 'হ্যাঁ, সবগুলোতে'))) return;
      $$('[data-all], [data-k], [data-f]', v).forEach((x) => { x.disabled = true; });
      const note = $('#allNote', v);
      let done = 0;
      const failed = [];
      for (const d of rows.slice()) {
        if (note) note.textContent = `হচ্ছে… ${toBn(done)}/${toBn(rows.length)}`;
        try {
          const qs = await S.getQuestions(d.key);
          const idx = qs.findIndex((q) => q.id === d.oldId);
          if (k === 'old' && idx >= 0) qs[idx] = { ...qs[idx], tags: mergeTags(qs[idx].tags, d.newQ.tags) };
          else if (k === 'new' && idx >= 0) qs[idx] = { ...d.newQ, id: qs[idx].id, vid: qs[idx].vid, tags: mergeTags(qs[idx].tags, d.newQ.tags) };
          else if (k === 'both' || idx < 0) { if (!qs.some((q) => q.id === d.newQ.id)) qs.push(d.newQ); }
          await saveBank(d.key, qs);
          const patch = { status: 'done', decision: k, by: user.uid, byName: user.name || user.email || '' };
          await S.updateDupe(d.id, patch);
          Object.assign(d, patch);
          done++;
        } catch (e) { failed.push(e.message); }
      }
      toast(failed.length ? `${toBn(done)}টি হয়েছে, ${toBn(failed.length)}টি হয়নি: ${failed[0]}` : `${toBn(done)}টি জোড়ার সিদ্ধান্ত সেভ হয়েছে ✅`, failed.length ? 'bad' : 'ok');
      draw();
    });
    const box = $('#dList', v);
    for (const d of rows) {
      const loc = findChapter(cur, d.key);
      const el = h(`<div class="card">
        <div class="row-between"><b>${loc ? `${esc(loc.subject.name)} · ${esc(loc.chapter.name)}` : esc(d.subject || '')}</b><span class="chip warn">${toBn(d.score)}% মিল</span></div>
        <div class="dup-grid">
          <div><p class="small"><b>পুরনো (এখন অ্যাপে আছে)</b></p>${d.oldQ ? questionHtml(d.oldQ, { reveal: true }) : '<p class="muted">পুরনো প্রশ্নটি আর নেই</p>'}</div>
          <div><p class="small"><b>নতুন (আপলোড থেকে)</b></p>${questionHtml(d.newQ, { reveal: true })}</div>
        </div>
        ${d.status === 'open' ? `<div class="row-end">
          <button class="btn ghost" data-k="old">পুরনোটাই রাখুন</button>
          <button class="btn" data-k="new">নতুনটা রাখুন</button>
          <button class="btn ghost" data-k="both">দুটোই আলাদা প্রশ্ন — দুটোই রাখুন</button></div>`
          : `<p class="small muted">সিদ্ধান্ত: ${d.decision === 'old' ? 'পুরনোটা রাখা হয়েছে' : d.decision === 'new' ? 'নতুনটা রাখা হয়েছে' : 'দুটোই রাখা হয়েছে'}${d.byName ? ` — ${esc(d.byName)}` : ''}</p>`}
      </div>`);
      $$('[data-k]', el).forEach((b) => b.onclick = async () => {
        const k = b.dataset.k;
        b.disabled = true;
        try {
          const qs = await S.getQuestions(d.key);
          const idx = qs.findIndex((q) => q.id === d.oldId);
          if (k === 'old' && idx >= 0) qs[idx] = { ...qs[idx], tags: mergeTags(qs[idx].tags, d.newQ.tags) };
          else if (k === 'new' && idx >= 0) qs[idx] = { ...d.newQ, id: qs[idx].id, vid: qs[idx].vid, tags: mergeTags(qs[idx].tags, d.newQ.tags) }; // same id keeps students' progress
          else if (k === 'both' || idx < 0) { if (!qs.some((q) => q.id === d.newQ.id)) qs.push(d.newQ); }
          await saveBank(d.key, qs);
          const patch = { status: 'done', decision: k, by: user.uid, byName: user.name || user.email || '' };
          await S.updateDupe(d.id, patch);
          Object.assign(d, patch);
          toast('সিদ্ধান্ত সেভ হয়েছে ✅', 'ok');
          draw();
        } catch (e) {
          b.disabled = false;
          toast('সেভ হয়নি: ' + e.message, 'bad');
        }
      });
      box.appendChild(el);
    }
  };
  draw();
}
// ---------------- students ----------------
async function renderStudents(v) {
  v.innerHTML = '<div class="spinner"></div>';
  let list = [];
  let wallets = {};
  try { list = await S.listStudents(); wallets = await S.allWallets().catch(() => ({})); } catch (e) { v.innerHTML = `<div class="card">ছাত্রদের লিস্ট আনা যায়নি: ${esc(e.message)}</div>`; return; }
  list.sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0));
  const draw = (q = '') => {
    const rows = list.filter((u) => !q || (u.name || '').includes(q) || (u.email || '').includes(q) || (u.phone || '').includes(q));
    v.innerHTML = `<div class="card"><div class="row-between"><h2>${ic('users')} ছাত্র (${toBn(list.length)})</h2>
      <span class="row"><input class="input" id="sq" placeholder="🔍 নাম/ইমেইল/মোবাইল" value="${esc(q)}" style="max-width:240px"><button class="btn small ghost" id="sAll">${ic('megaphone')} সবাইকে মেসেজ</button></span></div>
      <p class="muted small" style="margin-bottom:6px">কোনো ছাত্রের সারিতে চাপ দিলে তার পুরো বিবরণ খুলবে।</p>
      <div style="overflow-x:auto"><table class="tbl"><thead><tr><th>নাম</th><th>মোবাইল</th><th>WhatsApp</th><th>ওয়ালেট</th><th>লেভেল</th><th>উত্তর দিয়েছে</th><th>সঠিক %</th><th>টেস্ট</th><th>পাস অধ্যায়</th><th>শেষ সক্রিয়</th></tr></thead>
      <tbody>${rows.map((u) => {
        const sm = u.summary || {};
        const acc = sm.answered ? Math.round((sm.correct / sm.answered) * 100) : 0;
        return `<tr class="click" data-su="${esc(u.uid)}" title="ডিটেইলস দেখুন"><td><b>${esc(u.name || '—')}</b><br><span class="small muted">${esc(u.email || '')}</span></td>
          <td>${esc(u.phone || '—')}</td><td>${u.whatsapp ? `<a href="https://wa.me/88${esc(u.whatsapp)}" target="_blank" rel="noopener">${esc(u.whatsapp)}</a>` : '—'}</td><td>${plus.walletCell(wallets[u.uid])}</td><td>${esc((u.level || '').toUpperCase())}</td><td>${toBn(sm.answered || 0)}</td><td>${toBn(acc)}%</td>
          <td>${toBn(sm.tests || 0)}</td><td>${toBn(sm.passed || 0)}</td><td>${fmtDate(u.lastActive)}</td></tr>`;
      }).join('')}</tbody></table></div>
      ${rows.length ? '' : '<div class="empty-state">কোনো ছাত্র নেই</div>'}</div>`;
    if (!v.isConnected) return;
    $('#sAll').onclick = () => plus.shareModal('Orbit Academy', 'প্রিয় {নাম}, ');
    $$('[data-su]', v).forEach((tr) => tr.onclick = (e) => { if (e.target.closest('a')) return; plus.studentDetail(list.find((x) => x.uid === tr.dataset.su), wallets[tr.dataset.su]); });
    $('#sq').oninput = (e) => { const val = e.target.value; draw(val); const i = $('#sq'); i.focus(); i.setSelectionRange(val.length, val.length); };
  };
  draw();
}

// ---------------- settings ----------------
async function renderSettings(v) {
  const cfg = await S.getAppSettings();
  v.innerHTML = `<div class="card"><h2>${ic('video')} ভিডিও ক্লাস (টিকেট)</h2>
      <p class="muted small">ছাত্র কোনো প্রশ্ন না বুঝলে টিকেট দেবে। ভিডিও ক্লাসে বোঝাতে চাইলে এই ফি দেখবে।</p>
      <label class="field"><span>ভিডিও ক্লাসের ফি (টাকা)</span><input id="fee" type="number" min="0" value="${esc(cfg.videoFee ?? '')}"></label>
      <label class="field"><span>যোগাযোগ (ফোন/ফেসবুক পেজ)</span><input id="contact" value="${esc(cfg.contact || '')}"></label>
      <label class="field"><span>ছাত্রদের হোমে ঘোষণা (ঐচ্ছিক)</span><textarea id="notice">${esc(cfg.notice || '')}</textarea></label>
      <div class="row-end"><button class="btn" id="saveCfg">সেভ</button></div></div>
    <div class="card"><h2>${ic('clock')} মডেল টেস্টের নিয়ম (স্ট্যান্ডার্ড অনুযায়ী)</h2>
      <p class="muted small">অধ্যায়ে প্রশ্ন কম থাকলে যেগুলো আছে সেগুলোই এলোমেলো করে পুরো সংখ্যা বানানো হয়। "পাস" পেলে অধ্যায় শেষ ধরা হয়, তার আগে ওই বিষয়ের অন্য অধ্যায়ের টেস্ট লক থাকে।</p>
      <div style="overflow-x:auto"><table class="tbl"><thead><tr><th>স্ট্যান্ডার্ড</th><th>প্রশ্ন</th><th>মিনিট</th><th>পাস</th><th>পরের টার্গেট</th></tr></thead><tbody>
      ${Object.values(TRACKS).map((t) => { const e = trackExam(t.id, cfg); return `<tr><td>${t.icon} ${esc(t.short)}</td>
        ${['questions', 'minutes', 'pass', 'target'].map((k) => `<td><input class="input" type="number" min="1" data-rule="${t.id}.${k}" value="${e[k]}" style="width:80px;padding:6px 8px"></td>`).join('')}</tr>`; }).join('')}
      </tbody></table></div>
      <div class="row-end"><button class="btn" data-savecfg>সেভ</button></div></div>
    <div class="card"><div class="row-between"><div><h2>${ic('users')} স্টাফ ও শিক্ষক</h2><p class="muted small">অ্যাকাউন্ট খোলা, কে কোন অংশ সামলাবেন, কোন বিষয়ের টিকেট কার কাছে যাবে — এখন আলাদা পাতায়।</p></div><button class="btn" id="toStaff">খুলুন ${ic('next')}</button></div></div>
    <div class="card"><h2>${ic('alert')} এরর লগ</h2><p class="muted small">অ্যাপে কোনো অপ্রত্যাশিত সমস্যা হলে এখানে জমা হয়, যাতে আমরা দ্রুত ঠিক করতে পারি। খালি থাকাই ভালো।</p><div id="errList" class="small" style="margin-top:8px"></div></div>
    <div class="card"><h2>ℹ️ সিস্টেম</h2>
      <p>মোড: <b>${S.mode === 'firebase' ? 'Firebase (অনলাইন)' : 'ডেমো (শুধু এই ব্রাউজার)'}</b></p>
      <p class="small muted">আপনার UID: <span class="code">${esc(user.uid)}</span></p>
      <p class="small muted">ছাত্রদের অ্যাপ: <a href="./" target="_blank">খুলুন</a></p></div>`;
  $$('[data-savecfg]').forEach((b) => b.onclick = () => $('#saveCfg').click());
  const drawErrors = async () => {
    let errs = [];
    try { errs = await S.allErrors(); } catch (e) { $('#errList').textContent = 'আনা যায়নি: ' + e.message; return; }
    $('#errList').innerHTML = errs.length ? `<div class="warnlist" style="max-height:260px">${errs.map((e) => `<div style="margin-bottom:6px">• ${fmtDate(e.at)} · ${esc(e.page || '')} ${esc(e.where || '')}<br><b>${esc(e.msg || '')}</b></div>`).join('')}</div>
      <div class="row-end"><button class="btn small ghost" id="errClear">সব মুছে দিন</button></div>` : `<p class="muted">${ic('check')} কোনো এরর নেই</p>`;
    if ($('#errClear')) $('#errClear').onclick = async () => { await S.clearErrors(errs.map((e) => e.id)); drawErrors(); };
  };
  drawErrors();
  $('#toStaff').onclick = () => { tab = 'staff'; render(); };
  $('#saveCfg').onclick = async () => {
    await S.saveAppSettings({
      videoFee: Number($('#fee').value) || 0,
      contact: $('#contact').value.trim(),
      notice: $('#notice').value.trim(),
      trackRules: (() => {
        const r = {};
        $$('[data-rule]').forEach((inp) => {
          const [tid, k] = inp.dataset.rule.split('.');
          (r[tid] = r[tid] || {})[k] = Number(inp.value) || 0;
        });
        return r;
      })(),
    });
    toast('সেভ হয়েছে', 'ok');
  };
}
