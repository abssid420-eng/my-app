// Student side of the courses: catalogue, sales page, classroom (player, sheets, quiz, written
// work, questions, notes), live classes, reviews and the certificate.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, openVideo, embedUrl, fmtDate, progressBar, compressImage } from './ui.js';
import { LEVELS, GROUPS, CTYPES, sectionsOf, outlineOf, flat, priceNow, oldPrice, couponId, loadQuizDocs, courseRef, courseOver, flashKey, flashOn, flashEnd, certOf } from './course-data.js';
import * as pixel from './pixel.js';
import { catOf, catTabs, bySection } from './perks.js';
import { badgeCard, badgesOf, weekBest, cardsOf, flashcards, formulaSheet } from './course-more.js';
import { isReferCode } from './coupon.js';
import { qText, qOpt, qExpl, qKey, wrongList, mistakeBook, planCard, askPlan, calendarFile, lockedMap, topicsOf } from './course-extra.js';
import { renderQuiz } from './course-quiz.js';
import { courseCard, setOwns } from './course-card.js';
import { itemJson } from './cdn.js';
import { heroHtml, resumeHtml, statsHtml, statsOf, curriculumHtml, overviewHtml, filesHtml, notesText, reviewsHtml, sideList, nextCard, hhmm } from './course-room.js';

let C = null; // the shop context from app.js
export const setCardCtx = (ctx) => { C = ctx; };
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const fmtDT = (t) => { const d = new Date(new Date(t).getTime() + 216e5); d.getHours = d.getUTCHours; d.getMinutes = d.getUTCMinutes; return `${fmtDate(t)} · ${toBn(String(d.getHours()).padStart(2, '0'))}:${toBn(String(d.getMinutes()).padStart(2, '0'))}`; };
const mmss = (s) => `${toBn(Math.floor(s / 60))}:${toBn(String(Math.floor(s % 60)).padStart(2, '0'))}`;
const visible = (x) => !x.demo || !!C.staff;
const paid = () => ((C.wallet() || {}).paid) || {};
export const has = (c) => !courseOver(c) && (!!paid()[courseRef(c)] || !!(c.billing !== 'monthly' && paid()[`course_${c.id}`]) || (c.inBundles || []).some((b) => paid()[`course_${b}`]));
const stars = (n) => `<span class="stars">${'★'.repeat(Math.round(n))}<i>${'★'.repeat(5 - Math.round(n))}</i></span>`;
const myName = () => String((C.profile || {}).name || '').trim().slice(0, 40) || 'শিক্ষার্থী';
const set = (html) => { C.root.innerHTML = html; };
const spin = () => set('<div class="spinner"></div>');

export { courseCard };
setOwns((c) => !!C && has(c));
const bindCards = () => $$('[data-c]', C.root).forEach((b) => b.onclick = () => C.go(`#/course/${b.dataset.c}`));

// ---------------- catalogue ----------------
const F = { q: '', level: null, group: '', subject: '', type: '', price: '', sort: 'new' };
export async function renderCourses(ctx, onlyMine) {
  C = ctx; C.setTop(onlyMine ? 'আমার কোর্স' : 'কোর্স', true); spin();
  let all;
  try { all = (await C.S.listCached('courses', 'published', true)).filter(visible); } catch (e) { return set(`<div class="card">আনা যায়নি: ${esc(e.message)}</div>`); }
  if (onlyMine) return (await import('./course-dash.js')).renderDash(C, all);
  // a link in the top bar asked for one kind
  const want = sessionStorage.getItem('orbit_cf'); sessionStorage.removeItem('orbit_cf');
  if (want) Object.assign(F, { q: '', group: '', subject: '', type: '', level: want === 'free' ? '' : want, price: want === 'free' ? 'free' : '' });
  const mine = (C.profile || {}).level;
  if (F.level === null) F.level = '';
  const opt = (key, obj, val) => `<select class="input cf" data-f="${key}">${Object.entries(obj).map(([k, n]) => `<option value="${k}" ${val === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const subs = [...new Set(all.map((c) => c.subject).filter(Boolean))].sort();
  set(`${catTabs(all, mine, F.level)}<div class="card cfbar"><input class="input" id="cq" list="cqList" placeholder="কোর্স, বিষয় বা শিক্ষক খোঁজো" value="${esc(F.q)}"><datalist id="cqList">${all.map((c) => `<option value="${esc(c.title)}">`).join('')}</datalist>
    <button type="button" class="cf-toggle" id="cfMore" aria-expanded="false">${ic('sliders')} ফিল্টার ও সাজানো</button><div class="cf-row" hidden>${opt('group', GROUPS, F.group)}${opt('subject', { '': 'সব বিষয়', ...Object.fromEntries(subs.map((x) => [x, x])) }, F.subject)}${opt('type', { '': 'সব ধরন', ...CTYPES }, F.type)}${opt('price', { '': 'যেকোনো দাম', free: 'ফ্রি', paid: 'পেইড' }, F.price)}${opt('sort', { new: 'নতুন আগে', low: 'কম দাম আগে', high: 'বেশি দাম আগে' }, F.sort)}</div></div>
    ${C.user && all.some(has) ? `<button class="mine-row" id="toMine">${ic('video')}<span class="grow">আমার কোর্স</span><span class="chip">${toBn(all.filter(has).length)}টি</span>${ic('next')}</button>` : ''}<div id="clist"></div>`);
  const draw = () => {
    const q = F.q.trim().toLowerCase();
    const list = all.filter((c) => (!F.level || catOf(c) === F.level) && (!F.group || !c.group || c.group === F.group) && (!F.subject || c.subject === F.subject)
      && (!F.type || (c.type || 'recorded') === F.type) && (!F.price || (F.price === 'free') === !priceNow(c)) && (!q || `${c.title} ${c.subject || ''} ${c.teacher || ''} ${c.badge || ''}`.toLowerCase().includes(q)))
      .sort((a, b) => (F.sort === 'low' ? priceNow(a) - priceNow(b) : F.sort === 'high' ? priceNow(b) - priceNow(a) : (b.createdAt || 0) - (a.createdAt || 0)));
    // with no class tab chosen, always one block per class with the student's own class first
    // (searching or filtering by subject / price only narrows what is inside the blocks)
    $('#clist', C.root).innerHTML = list.length ? (!F.level ? bySection(list, mine, 'course-grid', courseCard) : `<div class="course-grid">${list.map(courseCard).join('')}</div>`) : `<div class="card empty-state"><div class="big">${icon('video')}</div>${all.length ? 'এই ফিল্টারে কোনো কোর্স নেই।' : 'শিগগিরই কোর্স আসছে!'}</div>`;
    bindCards();
  };
  $('#cq', C.root).oninput = (e) => { F.q = e.target.value; draw(); };
  $('#cfMore', C.root).onclick = (e) => { const row = $('.cf-row', C.root); row.hidden = !row.hidden; e.currentTarget.setAttribute('aria-expanded', String(!row.hidden)); };
  $$('[data-cat]', C.root).forEach((b) => b.onclick = () => { F.level = b.dataset.cat; $$('[data-cat]', C.root).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
  $$('[data-f]', C.root).forEach((s) => s.onchange = () => { F[s.dataset.f] = s.value; draw(); });
  if ($('#toMine', C.root)) $('#toMine', C.root).onclick = () => C.go('#/courses/mine');
  draw();
}

export const liveRow = (l, c) => {
  const soon = l.at - Date.now();
  const on = soon < 15 * 60000 && soon > -3 * 3600e3;
  return `<div class="live-row ${on ? 'on' : ''}"><div class="grow"><b>${esc(l.title)}</b><span class="small muted">${c ? `${esc(c.title)} · ` : ''}${fmtDT(l.at)}${soon > 0 ? ` · বাকি <b data-cd="${l.at}"></b>` : ''}</span></div>
    ${l.rec ? `<button class="btn small ghost" data-rec="${esc(l.rec)}" data-t="${esc(l.title)}">${ic('play')} রেকর্ডিং</button>` : on && l.link ? `<a class="btn small" href="${esc(l.link)}" target="_blank" rel="noopener" data-att="${l.at}">ক্লাসে ঢোকো</a>` : soon > 0 ? '<span class="chip warn">শুরু হয়নি</span>' : '<span class="chip">শেষ</span>'}</div>`;
};
export function tick() {
  const els = $$('[data-cd]', C.root);
  if (!els.length) return;
  for (const e of els) {
    let s = Math.max(0, Math.round((+e.dataset.cd - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60);
    e.textContent = `${d ? `${toBn(d)} দিন ` : ''}${d || h ? `${toBn(h)} ঘণ্টা ` : ''}${toBn(m)} মিনিট${d || h ? '' : ` ${toBn(s % 60)} সেকেন্ড`}`;
  }
  setTimeout(tick, 1000);
}
export const bindRec = () => $$('[data-rec]', C.root).forEach((b) => b.onclick = () => openVideo(b.dataset.rec, b.dataset.t));

// ---------------- progress (courseProgress/{course}_{student}) ----------------
const blank = (cid) => ({ att: {}, cid, uid: C.user.uid, name: myName(), done: {}, last: '', pos: {}, quiz: {}, marks: {}, wrong: {}, plan: null });
export async function getProg(cid) {
  if (!C.user) return { done: {}, pos: {}, quiz: {}, marks: {}, last: '' };
  const local = JSON.parse(localStorage.getItem(`cp_${cid}_${C.user.uid}`) || 'null');
  const d = await C.S.getOne('courseProgress', `${cid}_${C.user.uid}`).catch(() => null);
  return { ...blank(cid), ...((d && (!local || (d.at || 0) >= (local.at || 0)) ? d : local) || {}) };
}
let saveT = null;
function saveProg(p, now = false) {
  p.at = Date.now();
  const { id, updatedAt, ...data } = p;
  localStorage.setItem(`cp_${p.cid}_${p.uid}`, JSON.stringify(data));
  clearTimeout(saveT);
  const push = () => C.S.setOne('courseProgress', `${p.cid}_${p.uid}`, data, false).catch(() => {});
  if (now) return push();
  saveT = setTimeout(push, 8000);
  return null;
}

// ---------------- one course ----------------
// a course with a flash sale: this phone remembers when the student first opened it; a signed-in student's
// first visit is also kept in the database (the price rule trusts only that one), and the earlier start wins
async function markFlash(c) {
  if (!(c.flashPrice > 0)) return;
  const k = flashKey(c);
  if (!localStorage.getItem(k)) localStorage.setItem(k, String(Date.now()));
  if (C.user && !C.staff) {
    const id = `${c.id}_${C.user.uid}`;
    let d = await C.S.getOne('flashSeen', id).catch(() => null);
    if (!d) { try { await C.S.setOne('flashSeen', id, { cid: c.id, uid: C.user.uid, at: Date.now() }, false); d = await C.S.getOne('flashSeen', id).catch(() => null); } catch { /* the phone's clock is far off: the normal price */ } }
    if (d && d.at) localStorage.setItem(k, String(d.at));
  }
  // the sales page shows a running offer from salePrice/saleUntil: the student's own window
  if (flashOn(c)) { c.salePrice = c.flashPrice; c.saleUntil = flashEnd(c); }
}

export async function renderCourse(ctx, id, lesson) {
  C = ctx; C.setTop('কোর্স', true); set('<div class="sk" aria-hidden="true"><div class="sk-hero"></div><div class="sk-line w70"></div><div class="sk-line w40"></div><div class="sk-row"><i></i><i></i><i></i></div><div class="sk-card"></div><div class="sk-card"></div></div>'); stopPlayer(); document.body.classList.remove('qz-on');
  // a visitor gets the course from the CDN, its pictures by address (lighter than the database copy)
  const ready = !C.user && !C.staff ? await itemJson('c', id) : null;
  const c = ready ? ready.item : await C.S.getOne('courses', id).catch(() => null);
  // the team can open a draft (e.g. "ছাত্রের চোখে দেখো" in the admin) before it is published
  if (!c || (!c.published && !C.staff) || (!visible(c) && !C.staff)) return set('<div class="card">কোর্সটি পাওয়া যায়নি।</div>');
  await markFlash(c);
  if (C.user && (has(c) || C.staff)) {
    const content = await C.S.getOne('courseContent', id).catch(() => null);
    // an admission unit course opens in its own four-step room (adm-course.js)
    if (content && c.level === 'admission' && c.admExam && lesson !== 'buy') return (await import('./adm-course.js')).admRoom(C, c, content, lesson, true);
    if (content) {
      const secs = sectionsOf(content);
      const l = lesson && flat(secs).find((x) => x.id === lesson);
      if (c.hmBook && !l && lesson !== 'cur' && lesson !== 'mine') return (await import('./adm-course.js')).hmRoom(C, c, content, lesson, secs);
      // big question sets live in extra documents: a lesson loads only its own; the classroom loads them
      // all only when there are few (a course with an exam in every lesson stays quick to open)
      if (l) await loadQuizDocs(C.S, [{ lessons: [l] }]);
      else if (flat(secs).filter((x) => (x.qdoc || []).length).length <= 6) await loadQuizDocs(C.S, secs);
      return l ? lessonPage(c, secs, l) : classroom(c, secs, content, lesson);
    }
  }
  // a signed-in student who has not bought an admission course still walks its four steps: the free parts
  // open (first two chapters of each subject, two past years, two model tests, one advice video), the rest is locked
  if (C.user && c.level === 'admission' && c.admExam && lesson !== 'buy') return (await import('./adm-course.js')).admRoom(C, c, null, lesson, false);
  if (c.hmBook && lesson === 'demo') return (await import('./adm-course.js')).hmDemo(C, c);
  const { salesPage } = await import('./course-preview.js');
  // the preview page draws itself; after buying it asks for this page again
  const ctx2 = Object.create(C, { reload: { value: () => renderCourse(C, c.id) } });
  return salesPage(ctx2, c, sessionStorage.getItem('orbit_buy') === c.id, ready && ready.reviews);
}

// ---------- classroom (enrolled) ----------
const tabs = (items, on) => `<div class="seg ctabs">${items.map(([k, n]) => `<button data-tab="${k}" class="${on === k ? 'on' : ''}">${n}</button>`).join('')}</div><div id="tab"></div>`;
const bindTabs = (show) => $$('[data-tab]', C.root).forEach((b) => b.onclick = () => { $$('[data-tab]', C.root).forEach((x) => x.classList.toggle('on', x === b)); show(b.dataset.tab); });
const allDone = (secs, pg) => flat(secs).length > 0 && flat(secs).every((l) => pg.done[l.id]);

async function classroom(c, secs, content, tab) {
  const pg = await getProg(c.id);
  const all = flat(secs);
  const n = all.filter((l) => pg.done[l.id]).length;
  const pct = all.length ? (n / all.length) * 100 : 0;
  const locks = C.staff ? {} : lockedMap(c, secs, pg);
  const next = all.find((l) => l.id === pg.last && !locks[l.id]) || all.find((l) => !pg.done[l.id] && !locks[l.id]) || all[0];
  const lives = (content.live || []).slice().sort((a, b) => b.at - a.at);
  const hasQz = all.some((l) => (l.quiz || []).length || (l.qdoc || []).length);
  const items = [['cur', 'কারিকুলাম'], ...(hasQz ? [['mine', 'নিজের টেস্ট']] : []), ['ov', 'সারাংশ'], ['files', 'নোট ও ফাইল'], ...(lives.length ? [['live', 'লাইভ']] : []), ['res', 'রেজাল্ট'], ...(content.formula ? [['formula', 'সূত্র']] : []), ['qa', 'প্রশ্ন-উত্তর'], ['info', 'তথ্য ও রিভিউ']];
  const st = statsOf(all, pg);
  const left = all.length - n;
  // a student who has not finished anything yet gets three plain steps instead of numbers
  const newbie = !C.staff && !n && all.length > 0 && !localStorage.getItem(`cr_guide_off_${C.user.uid}`);
  const step = !pg.last ? 1 : 2;
  const li = (no, title, text) => `<li class="${no < step ? 'done' : no === step ? 'now' : ''}"><b>${no < step ? ic('check') : toBn(no)}</b><span><strong>${title}</strong><small>${text}</small></span></li>`;
  const guide = !newbie ? '' : `<section class="card guide"><h3>কোর্স শুরু করো ৩টি ধাপে</h3><ol>
      ${li(1, 'প্রথম লেসনটা খোলো', 'নিচের বোতামে চাপ দাও, ভিডিও চালু করো')}
      ${li(2, 'দেখা শেষে শিট পড়ো ও পরীক্ষা দাও', 'ভিডিওর নিচেই "শিট ও নোট" আর "পরীক্ষা"')}
      ${li(3, '"লেসন শেষ করলাম" চাপো', 'প্রোগ্রেস জমা হবে, পরের লেসনে যাবে')}</ol>
    <button class="btn block big" data-gl="${next.id}">${step === 1 ? 'প্রথম লেসন শুরু করো' : 'যে লেসনে ছিলে সেখানে যাও'}</button>
    <button type="button" class="linkbtn small" id="crGuideOff">বুঝেছি, আর দেখিও না</button></section>`;
  // the Combined Book courses: the classroom as a path of steps, like the admission course room
  const PATH = c.hmBook ? await import('./course-path.js') : null;
  set(`${heroHtml(c, st, pct)}${PATH ? PATH.pathHtml(c, secs, pg) : ''}${guide}${newbie ? '' : resumeHtml(next, pg, st, c) + statsHtml(st)}
    ${certOf(c) ? `<div class="card cr-cert row-between"><span class="small muted">${allDone(secs, pg) ? 'অভিনন্দন! কোর্স শেষ।' : `সার্টিফিকেট পেতে আর ${toBn(left)}টি লেসন বাকি`}</span>${allDone(secs, pg) ? '<button class="btn" id="cert">সার্টিফিকেট নাও</button>' : ''}</div>` : ''}
    ${all.length > 1 && !newbie ? planCard(secs, pg) : ''}${c.includes && c.includes.length ? '<div id="inc"></div>' : ''}${tabs(items, tab && items.some((x) => x[0] === tab) ? tab : 'cur')}`);
  const box = () => $('#tab', C.root);
  const cf = { f: 'all', q: '' };
  // once the resume card has scrolled away, a small bar keeps "carry on" within reach
  const resume = $('.cr-resume', C.root);
  if (resume && next) {
    const bar = document.createElement('div');
    bar.className = 'bk-buybar cr-bar';
    bar.innerHTML = `<div class="grow"><small>পরের লেসন</small><b>${esc(next.title)}</b></div><button class="btn">${ic('play')} চালিয়ে যাও</button>`;
    bar.querySelector('button').onclick = () => resume.querySelector('[data-l]')?.click();
    C.root.appendChild(bar);
    const nav = document.querySelector('.bnav');
    if (nav && nav.offsetHeight) bar.style.bottom = `${nav.offsetHeight + 6}px`;
    const look = () => { if (!bar.isConnected) return window.removeEventListener('scroll', look); return bar.classList.toggle('show', resume.getBoundingClientRect().bottom < 60); };
    window.addEventListener('scroll', look, { passive: true });
  }
  const drawCur = () => {
    box().innerHTML = secs.length ? curriculumHtml(secs, pg, locks, next && next.id, cf.f, cf.q) : '<div class="card muted">লেসন শিগগিরই যোগ হবে।</div>';
    $$('[data-cf]', box()).forEach((b) => b.onclick = () => { cf.f = b.dataset.cf; drawCur(); });
    const qi = $('#crq', box());
    if (qi) { qi.oninput = () => { cf.q = qi.value; const pos = qi.selectionStart; drawCur(); const n2 = $('#crq', box()); n2.focus(); n2.setSelectionRange(pos, pos); }; }
    $$('[data-l]', box()).forEach((b) => b.onclick = () => (locks[b.dataset.l] ? toast(locks[b.dataset.l], 'bad') : C.go(`#/course/${c.id}/${b.dataset.l}`)));
  };
  const show = (k) => {
    if (k === 'cur') drawCur();
    if (k === 'ov') box().innerHTML = overviewHtml(c, st, content);
    if (k === 'files') {
      box().innerHTML = filesHtml(secs, pg);
      const ex = $('#exNotes', box());
      if (ex) ex.onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([notesText(c, secs, pg)], { type: 'text/plain;charset=utf-8' })); a.download = 'আমার-নোট.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    }
    if (k === 'live') { box().innerHTML = `<div class="card">${lives.map((l) => liveRow(l)).join('')}</div>`; bindRec(); tick(); $$('[data-att]', box()).forEach((a) => a.addEventListener('click', () => { pg.att = pg.att || {}; pg.att[a.dataset.att] = Date.now(); saveProg(pg, true); })); }
    if (k === 'mine') import('./course-maketest.js').then((m) => m.makeTest(box(), { C, c, secs, pg, run: (l) => renderQuiz(box(), { C, c, l, pg, markDone: () => saveProg(pg, true), saveProg, myName, liveRanking, tick, fmtDT }) }));
    if (k === 'formula') formulaSheet(box(), c, content.formula);
    if (k === 'res') results(box(), c, secs, pg);
    if (k === 'qa') qaBox(box(), c, null);
    if (k === 'info') infoTab(box(), c);
    $$('[data-l]', box()).forEach((b) => b.onclick = () => (locks[b.dataset.l] ? toast(locks[b.dataset.l], 'bad') : C.go(`#/course/${c.id}/${b.dataset.l}`)));
  };
  bindTabs(show);
  if (PATH) PATH.bindPath(C.root, { c, secs, pg, locks, S: C.S, go: (h) => C.go(h), toast, mine: () => { const b = $('[data-tab="mine"]', C.root); if (b) { b.click(); b.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } });
  if ($('#crGuideOff', C.root)) {
    $('#crGuideOff', C.root).onclick = () => { localStorage.setItem(`cr_guide_off_${C.user.uid}`, '1'); classroom(c, secs, content, tab); };
    $('[data-gl]', C.root).onclick = (e) => C.go(`#/course/${c.id}/${e.currentTarget.dataset.gl}`);
  }
  show(tab && items.some((x) => x[0] === tab) ? tab : 'cur');
  $$('.cr-resume [data-l], .plan-c [data-l]', C.root).forEach((b) => b.onclick = () => (locks[b.dataset.l] ? toast(locks[b.dataset.l], 'bad') : C.go(`#/course/${c.id}/${b.dataset.l}`)));
  $$('[data-plan]', C.root).forEach((b) => b.onclick = () => askPlan(secs, pg, () => saveProg(pg, true), () => classroom(c, secs, content)));
  $$('[data-ics]', C.root).forEach((b) => b.onclick = () => calendarFile(c, content.live, pg));
  if ($('#cert', C.root)) $('#cert', C.root).onclick = once($('#cert', C.root), () => makeCert(c, pg));
  if ($('#inc', C.root)) { const list = (await C.S.listCached('courses', 'published', true).catch(() => [])).filter((x) => c.includes.includes(x.id)); $('#inc', C.root).innerHTML = `<div class="card"><h3>প্যাকেজের কোর্স</h3><div class="course-grid">${list.map(courseCard).join('')}</div></div>`; bindCards(); }
}

async function infoTab(el, c) {
  const [mine, revs] = await Promise.all([C.S.getOne('courseReviews', `${c.id}_${C.user.uid}`).catch(() => null), C.S.list('courseReviews', 'cid', c.id).catch(() => [])]);
  el.innerHTML = `${c.routine || c.routinePdf ? `<div class="card"><h3>রুটিন</h3><p class="pre">${esc(c.routine || '')}</p>${c.routinePdf ? `<a class="btn small ghost" href="${esc(c.routinePdf)}" target="_blank" rel="noopener">${ic('download')} PDF</a>` : ''}</div>` : ''}
    ${c.group_link ? `<div class="card"><h3>ব্যাচের গ্রুপ</h3><a class="btn small" href="${esc(c.group_link)}" target="_blank" rel="noopener">গ্রুপে যোগ দাও</a></div>` : ''}
    ${reviewsHtml(revs, mine)}`;
  $('#rgo', el).onclick = once($('#rgo', el), async () => {
    try { await C.S.setOne('courseReviews', `${c.id}_${C.user.uid}`, { cid: c.id, uid: C.user.uid, name: myName().split(/\s+/)[0], stars: +$('#rs', el).value, text: $('#rt', el).value.trim(), at: Date.now() }, false); toast('ধন্যবাদ!', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  });
}

async function results(el, c, secs, pg) {
  el.innerHTML = '<div class="spinner"></div>';
  const all = flat(secs);
  const quizzes = all.filter((l) => (l.quiz || []).length);
  const tasks = all.filter((l) => l.task);
  const [board, subs] = await Promise.all([C.S.list('courseBoard', 'cid', c.id).catch(() => []), Promise.all(tasks.map((l) => C.S.getOne('courseSubs', `${c.id}_${l.id}_${C.user.uid}`).catch(() => null)))]);
  const sum = {};
  for (const r of board) { const x = sum[r.uid] || (sum[r.uid] = { uid: r.uid, name: r.name, s: 0, n: 0, k: 0, secs: 0 }); x.s += r.s; x.n += r.n; x.k++; x.secs += r.secs || 0; }
  const rank = Object.values(sum).sort((a, b) => b.s - a.s || a.secs - b.secs);
  const me = rank.findIndex((x) => x.uid === C.user.uid);
  const nw = wrongList(secs, pg).length;
  const top = weekBest(board);
  el.innerHTML = `${badgeCard(pg, all.length)}${top.length ? `<div class="card"><h3>এই সপ্তাহের সেরা</h3>${top.map((x, i) => `<div class="row-between qrow ${x.uid === C.user.uid ? 'me' : ''}"><span>${['🥇', '🥈', '🥉'][i]} ${esc(x.name)}</span><b>${toBn(+x.s.toFixed(2))}</b></div>`).join('')}</div>` : ''}${nw ? `<div class="card row-between"><div><b>ভুল খাতা</b><br><span class="small muted">${toBn(nw)}টি প্রশ্ন ভুল হয়েছিল — আবার চেষ্টা করো।</span></div><button class="btn" id="mbook">শুধরে নাও</button></div>` : ''}<div class="card"><h3>আমার পরীক্ষা</h3>${quizzes.map((l) => { const r = pg.quiz[l.id]; return `<div class="row-between qrow"><span>${esc(l.title)}</span>${r ? `<span class="chip ok">সেরা ${toBn(r.s)}/${toBn(r.n)}</span>` : `<button class="btn small" data-l="${esc(l.id)}">দাও</button>`}</div>`; }).join('') || '<p class="muted small">পরীক্ষা শিগগিরই।</p>'}</div>
    ${tasks.length ? `<div class="card"><h3>লিখিত (CQ) খাতা</h3>${tasks.map((l, i) => { const s = subs[i]; return `<div class="row-between qrow"><span>${esc(l.title)}</span>${s ? s.checked ? `<span class="chip ok">${toBn(s.marks)}/${toBn(s.outOf)}</span>` : '<span class="chip warn">মূল্যায়ন বাকি</span>' : `<button class="btn small" data-l="${esc(l.id)}">জমা দাও</button>`}</div>`; }).join('')}</div>` : ''}
    <div class="card"><h3>মেরিট লিস্ট</h3><p class="small muted">প্রতিটা পরীক্ষার প্রথম চেষ্টার নম্বর যোগ করে।</p>${rank.slice(0, 20).map((x, i) => `<div class="row-between qrow ${x.uid === C.user.uid ? 'me' : ''}"><span>${toBn(i + 1)}. ${esc(x.name)}</span><b>${toBn(+x.s.toFixed(2))}/${toBn(x.n)}</b></div>`).join('') || '<p class="muted small">প্রথম পরীক্ষাটা তুমিই দাও!</p>'}${me >= 20 ? `<p>তোমার অবস্থান: <b>${toBn(me + 1)}</b></p>` : ''}</div>`;
  $$('[data-l]', el).forEach((b) => b.onclick = () => C.go(`#/course/${c.id}/${b.dataset.l}`));
  if ($('#mbook', el)) $('#mbook', el).onclick = () => mistakeBook(el, secs, pg, () => saveProg(pg), () => results(el, c, secs, pg));
}

// ---------- questions & answers ----------
async function qaBox(el, c, l) {
  el.innerHTML = '<div class="spinner"></div>';
  const up = (x) => Object.keys(x.ups || {}).length;
  const list = (await C.S.list('courseQA', 'cid', c.id).catch(() => [])).filter((x) => !l || x.lid === l.id).sort((a, b) => up(b) - up(a) || b.at - a.at);
  let img = '';
  el.innerHTML = `${l ? `<div class="card"><textarea class="input" id="qq" rows="3" maxlength="800" placeholder="এই লেসন নিয়ে তোমার প্রশ্ন লেখো"></textarea><div class="row-between"><label class="btn small ghost">${ic('image')} ছবি<input type="file" accept="image/*" id="qi" hidden></label><span class="small muted" id="qin"></span><button class="btn small" id="qs">${ic('send')} প্রশ্ন করো</button></div></div>` : ''}
    ${list.map((x) => `<div class="card qa"><p><b>${esc(x.name)}</b> <span class="small muted">${fmtDate(x.at)}${l ? '' : ` · ${esc(x.lt || '')}`}</span> ${x.resolved ? '<span class="chip ok">সমাধান হয়েছে</span>' : ''}</p><p class="pre">${x.vt ? `<button class="btn small ghost" data-vt="${+x.vt}">▶ ${mmss(+x.vt)}</button> ` : ''}${esc(x.q)}</p>${x.img ? `<img class="qa-img" src="${esc(x.img)}" alt="">` : ''}${x.a ? `<div class="answer"><b>👨‍🏫 ${esc(x.aBy || 'শিক্ষক')}</b><p class="pre">${esc(x.a)}</p></div>` : '<p class="small muted">উত্তরের অপেক্ষায়…</p>'}${x.uid !== C.user.uid ? `<button class="btn small ghost" data-up="${esc(x.id)}" ${(x.ups || {})[C.user.uid] ? 'disabled' : ''}>আমারও একই প্রশ্ন${up(x) ? ` (${toBn(up(x))})` : ''}</button>` : up(x) ? `<span class="small muted">আরও ${toBn(up(x))} জন জানতে চায়</span>` : ''}</div>`).join('') || `<div class="card muted">${l ? 'এখনো কেউ প্রশ্ন করেনি।' : 'প্রশ্ন করতে যেকোনো লেসনে ঢোকো।'}</div>`}`;
  $$('[data-up]', el).forEach((b) => b.onclick = once(b, async () => { const x = list.find((y) => y.id === b.dataset.up); try { await C.S.setOne('courseQA', x.id, { ups: { ...(x.ups || {}), [C.user.uid]: true } }); qaBox(el, c, l); } catch (e) { toast(e.message, 'bad'); } }));
  $$('[data-vt]', el).forEach((b) => b.onclick = () => player && player.jump && player.jump(+b.dataset.vt));
  if (!l) return;
  $('#qi', el).onchange = async (e) => { try { img = await compressImage(e.target.files[0], 900, 150000); $('#qin', el).textContent = 'ছবি যোগ হয়েছে ✓'; } catch (er) { toast(er.message, 'bad'); } };
  $('#qs', el).onclick = once($('#qs', el), async () => {
    const q = $('#qq', el).value.trim();
    if (q.length < 3 && !img) return toast('প্রশ্নটা লেখো', 'bad');
    try { await C.S.setOne('courseQA', C.S.newId('courseQA'), { cid: c.id, lid: l.id, lt: l.title, uid: C.user.uid, name: myName(), q: q.slice(0, 800), img, vt: player && player.now ? player.now() : 0, at: Date.now() }, false); toast('প্রশ্ন পাঠানো হয়েছে', 'ok'); qaBox(el, c, l); } catch (e) { toast(e.message, 'bad'); }
  });
}

// ---------- lesson page with the player ----------
let player = null; // { frame, t, d, off }
function stopPlayer() { if (player) { player.off(); player = null; } }

// A Combined Book lesson, drawn like the course room: the video on top, then its test, the way on, and the
// chapter's own lessons (not the whole course list)
async function hmLesson(c, secs, l) {
  const pg = await getProg(c.id);
  const all = flat(secs);
  const locks = C.staff ? {} : lockedMap(c, secs, pg);
  if (locks[l.id]) { toast(locks[l.id], 'bad'); return C.go(`#/course/${c.id}`); }
  pg.last = l.id; saveProg(pg);
  const sec = secs.find((x) => x.lessons.some((y) => y.id === l.id)) || { t: '', lessons: [l] };
  const chNo = secs.indexOf(sec) + 1;
  const chName = String(sec.t || '').replace(/^অধ্যায়\s*[০-৯\d]+\s*:\s*/, '');
  const list = sec.lessons.filter((y) => !/(bank|mt\d+)$/.test(y.id || ''));
  const k = list.findIndex((y) => y.id === l.id);
  const prev = list[k - 1] || null; const next = list[k + 1] || null;
  const full = /c\d+full$/.test(l.id || '');
  const hasQ = (l.quiz || []).length > 0;
  const src = embedUrl(l.video);
  const best = () => { const q = (pg.quiz || {})[l.id]; return q && q.n ? q.s / q.n : null; };
  const done = () => (hasQ ? (best() ?? 0) >= 0.8 : !!pg.done[l.id]);
  const markDone = (on) => { if (on) pg.done[l.id] = Date.now(); else delete pg.done[l.id]; saveProg(pg, true); draw(); };
  const row = (y) => { const f = /c\d+full$/.test(y.id || ''); const cur = y.id === l.id; const q0 = (pg.quiz || {})[y.id]; const ok = f ? !!(q0 && q0.n && q0.s / q0.n >= 0.8) : !!pg.done[y.id]; return `<button type="button" class="hl-li ${cur ? 'cur' : ''}" data-go="${esc(y.id)}"><span class="hl-li-ic">${ok ? icon('check') : icon(f ? 'exam' : 'play')}</span><span class="grow"><b>${esc(y.title)}</b><small>${f ? 'পূর্ণাঙ্গ পরীক্ষা' : y.video ? 'ভিডিও ক্লাস' : 'ভিডিও শিগগিরই'}</small></span>${cur ? '<em>এখন</em>' : ''}</button>`; };
  const draw = () => {
    set(`<div class="ac hl">
      <button class="ac-back" id="hlBack">${ic('back')} ধাপগুলোতে ফিরে যাও</button>
      <header class="hl-hero"><span class="hl-kick">অধ্যায় ${toBn(chNo)} · ${esc(chName)}</span><h1>${esc(l.title)}</h1>
        <div class="hl-chips"><span>${toBn(k + 1)}/${toBn(list.length)} এই অধ্যায়ে</span>${hasQ ? `<span>${icon('exam')} ${toBn(l.quiz.length)}টি প্রশ্নের পরীক্ষা</span>` : ''}${done() ? `<span class="ok">${icon('check')} শেষ</span>` : hasQ ? `<span>${best() != null ? `সেরা ${toBn(Math.round(best() * 100))}% · ` : ''}৮০% পেলে শেষ</span>` : ''}</div></header>
      ${full ? '' : `<section class="hl-video">${src ? `<div class="video-box"><iframe src="${esc(src)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
        : `<div class="hl-soon"><span class="hl-play">${icon('play')}</span><b>এই ক্লাসের ভিডিও শিগগিরই যোগ হচ্ছে</b><small>ততক্ষণ বইয়ে টাইপগুলো পড়ে নিচের পরীক্ষাটা দিয়ে দেখো</small></div>`}</section>`}
      ${hasQ ? `<section class="hl-test" id="hlTest"></section>` : ''}
      <div class="hl-nav">
        <button type="button" class="hl-nb" id="hlPrev" ${prev ? '' : 'disabled'}>${ic('back')}<span><small>আগের</small><b>${prev ? esc(prev.title) : '—'}</b></span></button>
        ${hasQ ? `<span class="hl-done ${done() ? 'on' : ''}">${icon(done() ? 'check' : 'exam')} ${done() ? 'শেষ হয়েছে' : '৮০% পেলে শেষ'}</span>` : `<button type="button" class="hl-done ${done() ? 'on' : ''}" id="hlDone">${icon('check')} ${done() ? 'শেষ হয়েছে' : 'লেসন শেষ করলাম'}</button>`}
        <button type="button" class="hl-nb nx" id="hlNext" ${next ? '' : 'disabled'}><span><small>পরের</small><b>${next ? esc(next.title) : '—'}</b></span>${ic('next')}</button>
      </div>
      <section class="card hl-list"><h3>এই অধ্যায়ের লেসন</h3>${list.map(row).join('')}</section>
    </div>`);
    $('#hlBack', C.root).onclick = () => C.go(`#/course/${c.id}`);
    if ($('#hlDone', C.root)) $('#hlDone', C.root).onclick = () => markDone(!done());
    if (prev) $('#hlPrev', C.root).onclick = () => C.go(`#/course/${c.id}/${prev.id}`);
    if (next) $('#hlNext', C.root).onclick = () => C.go(`#/course/${c.id}/${next.id}`);
    $$('[data-go]', C.root).forEach((b) => b.onclick = () => (locks[b.dataset.go] ? toast(locks[b.dataset.go], 'bad') : C.go(`#/course/${c.id}/${b.dataset.go}`)));
    if (hasQ) quizTab($('#hlTest', C.root), c, l, pg, (on) => { if (on && !pg.done[l.id]) { pg.done[l.id] = Date.now(); saveProg(pg, true); } });
  };
  draw();
  void all;
}

async function lessonPage(c, secs, l) {
  if (c.hmBook) return hmLesson(c, secs, l);
  const pg = await getProg(c.id);
  const all = flat(secs); const i = all.findIndex((x) => x.id === l.id);
  const locks = C.staff ? {} : lockedMap(c, secs, pg);
  if (locks[l.id]) { toast(locks[l.id], 'bad'); return C.go(`#/course/${c.id}`); }
  const topics = topicsOf(l.topics);
  pg.last = l.id; saveProg(pg);
  const src = embedUrl(l.video);
  const yt = src && src.includes('youtube');
  const cards = cardsOf(l.cards);
  const items = [['note', 'শিট ও নোট'], ...(cards.length ? [['cards', '🃏 ফ্ল্যাশকার্ড']] : []), ...((l.quiz || []).length ? [['quiz', 'পরীক্ষা']] : []), ...(l.task ? [['task', 'লিখিত']] : []), ['qa', 'প্রশ্ন'], ['mine', 'আমার নোট']];
  // a lesson that is only an exam (no video) opens on the exam
  const first = !l.video && (l.quiz || []).length ? 'quiz' : 'note';
  const secOf = secs.find((s) => s.lessons.some((x) => x.id === l.id));
  const doneN = all.filter((x) => pg.done[x.id]).length;
  const nextL = all[i + 1] || null;
  const autoOn = () => localStorage.getItem('cr_auto') !== '0';
  const metaChips = [l.dur ? [ic('clock'), hhmm(l.dur)] : null, (l.quiz || []).length ? [ic('exam'), `${toBn(l.quiz.length)}টি প্রশ্নের পরীক্ষা`] : null, l.pdf ? [ic('file'), 'লেকচার শিট'] : null, l.task ? [ic('edit'), 'লিখিত কাজ'] : null, l.free ? [ic('unlock'), 'ফ্রি প্রিভিউ'] : null].filter(Boolean);
  set(`<div class="ls-wrap"><div class="ls-main">
    <div class="ls-top"><button class="btn small ghost" id="back">${ic('back')} কারিকুলাম</button><div class="grow"><small class="muted">${esc((secOf && secOf.t) || '')}</small></div><span class="chip">${toBn(i + 1)}/${toBn(all.length)}</span></div>
    <div class="ls-bar" title="কোর্সের প্রোগ্রেস"><i style="width:${all.length ? (doneN / all.length) * 100 : 0}%"></i></div>
    <h3 class="ls-title">${esc(l.title)}</h3>
    ${metaChips.length ? `<div class="ls-meta">${metaChips.map(([ico, t]) => `<span>${ico} ${t}</span>`).join('')}</div>` : ''}
    ${l.video ? `<div class="ls-stick"><div class="player ls-player" id="pl">${src ? `<div class="video-box"><iframe id="yt" ${yt ? 'sandbox="allow-scripts allow-same-origin allow-presentation"' : ''} src="${esc(yt ? `${src}&enablejsapi=1&fs=0&playsinline=1&origin=${encodeURIComponent(location.origin)}` : src)}" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : `<a class="btn block" href="${esc(l.video)}" target="_blank" rel="noopener">${ic('play')} ভিডিও খোলো</a>`}</div></div>
      <div class="ls-ctl">${yt ? `<button class="btn small ghost" data-seek="-10" aria-label="১০ সেকেন্ড পেছনে">${ic('back')} ১০</button><button class="btn small ghost" data-seek="10" aria-label="১০ সেকেন্ড সামনে">১০ ${ic('next')}</button><div class="ls-spd" id="spd">${[0.75, 1, 1.25, 1.5, 2].map((s) => `<button type="button" data-sp="${s}" class="${s === 1 ? 'on' : ''}">${toBn(s)}x</button>`).join('')}</div><button class="btn small ghost" id="bm" aria-label="বুকমার্ক">${ic('bookmark')}<span class="lbl"> বুকমার্ক</span></button><button class="btn small ghost" id="nt" aria-label="নোট">${ic('edit')}<span class="lbl"> নোট</span></button>` : ''}<button class="btn small ghost" id="full">বড় পর্দা</button>${yt ? `<label class="ls-toggle"><input type="checkbox" id="auto" ${autoOn() ? 'checked' : ''}> অটো-প্লে</label>` : ''}</div>
      ${yt ? `<div class="ls-note-row" id="ntRow" hidden><input class="input" id="ntIn" maxlength="100" placeholder="ভিডিওর এই মুহূর্তে কী নোট রাখবে?"><button class="btn small" id="ntSave">সেভ</button></div><p class="ls-keys"><kbd>←</kbd> <kbd>→</kbd> ১০ সেকেন্ড · <kbd>K</kbd> থামাও/চালাও · <kbd>N</kbd> পরের · <kbd>P</kbd> আগের · <kbd>B</kbd> বুকমার্ক। ভিডিওর মান প্লেয়ারের গিয়ার থেকে।</p>` : ''}` : ''}
    ${yt && topics.length ? `<div class="topics">${topics.map((t) => `<button class="btn small ghost" data-tp="${t.t}">${mmss(t.t)} ${esc(t.x)}</button>`).join('')}</div>` : ''}
    <div class="row-between lnav"><button class="btn ghost" id="prev" ${i ? '' : 'disabled'}>আগের</button><button class="btn ${pg.done[l.id] ? 'ghost' : ''}" id="done">${pg.done[l.id] ? 'শেষ হয়েছে' : 'লেসন শেষ করলাম'}</button><button class="btn ghost" id="nxt" ${i < all.length - 1 ? '' : 'disabled'}>পরের</button></div>
    ${nextCard(nextL, nextL && locks[nextL.id])}
    ${tabs(items, first)}</div>${sideList(secs, pg, locks, l.id)}</div>`);
  $('#back', C.root).onclick = () => C.go(`#/course/${c.id}`);
  if (nextL && $('#nextCard', C.root)) $('#nextCard', C.root).onclick = () => (locks[nextL.id] ? toast(locks[nextL.id], 'bad') : C.go(`#/course/${c.id}/${nextL.id}`));
  $$('.ls-aside [data-l]', C.root).forEach((b) => b.onclick = () => (locks[b.dataset.l] ? toast(locks[b.dataset.l], 'bad') : C.go(`#/course/${c.id}/${b.dataset.l}`)));
  // the video stays under the top bar while the notes, sheet or exam below are read
  const stick = $('.ls-stick', C.root); const bar = $('.topbar');
  if (stick && bar) stick.style.top = `${bar.offsetHeight - 1}px`;
  const curItem = $('.ls-aside .ls-item.cur', C.root); if (curItem && curItem.scrollIntoView) { const a = $('.ls-aside', C.root); if (a) a.scrollTop = Math.max(0, curItem.offsetTop - 120); }
  if (i) $('#prev', C.root).onclick = () => C.go(`#/course/${c.id}/${all[i - 1].id}`);
  if (i < all.length - 1) $('#nxt', C.root).onclick = () => C.go(`#/course/${c.id}/${all[i + 1].id}`);
  const markDone = (on) => { const had = badgesOf(pg, all.length).filter((b) => b[3]).map((b) => b[1]); if (on) pg.done[l.id] = Date.now(); else delete pg.done[l.id]; saveProg(pg, true); const won = badgesOf(pg, all.length).filter((b) => b[3] && !had.includes(b[1])); if (on && won.length) toast(`${won[0][0]} নতুন ব্যাজ: ${won[0][1]}!`, 'ok'); const b = $('#done', C.root); if (b) { b.textContent = on ? 'শেষ হয়েছে' : 'লেসন শেষ করলাম'; b.classList.toggle('ghost', on); } };
  $('#done', C.root).onclick = () => { markDone(!pg.done[l.id]); if (pg.done[l.id] && certOf(c) && allDone(secs, pg)) toast('কোর্স শেষ! কারিকুলাম পাতা থেকে সার্টিফিকেট নাও', 'ok'); };

  // the YouTube frame reports where it is: resume, bookmarks, auto-complete at 90%
  if ($('#full', C.root)) $('#full', C.root).onclick = () => { const el = $('#pl', C.root); if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => el.classList.toggle('theatre')); else el.classList.toggle('theatre'); };
  if (yt) {
    const frame = $('#yt', C.root);
    const send = (o) => frame.contentWindow && frame.contentWindow.postMessage(JSON.stringify(o), '*');
    const cmd = (func, ...args) => send({ event: 'command', func, args });
    const st = { t: 0, d: 0, resumed: false, saved: 0, state: -1, ended: false, rateSet: false };
    let cdT = null;
    const stopCd = () => { clearInterval(cdT); cdT = null; const o = $('#lsAuto', C.root); if (o) o.remove(); };
    // the lesson ended: mark it done and (if switched on) count down to the next lesson
    const endLesson = () => {
      if (st.ended) return;
      st.ended = true;
      if (!pg.done[l.id]) markDone(true);
      if (!nextL || locks[nextL.id] || !autoOn()) return;
      const vb = $('.video-box', C.root);
      if (!vb || $('#lsAuto', C.root)) return;
      let n = 6;
      vb.insertAdjacentHTML('beforeend', `<div class="ls-auto" id="lsAuto"><span>পরের লেসন</span><b>${esc(nextL.title)}</b><div class="cnt" id="lsCnt">${toBn(n)}</div><div class="row"><button class="btn" id="lsGo">এখনই যাও</button><button class="btn ghost" id="lsNo">বাতিল</button></div></div>`);
      const go = () => { stopCd(); C.go(`#/course/${c.id}/${nextL.id}`); };
      $('#lsGo', C.root).onclick = go;
      $('#lsNo', C.root).onclick = stopCd;
      cdT = setInterval(() => { n--; const el = $('#lsCnt', C.root); if (el) el.textContent = toBn(n); if (n <= 0) go(); }, 1000);
    };
    const onMsg = (e) => {
      if (e.source !== frame.contentWindow) return;
      let d; try { d = JSON.parse(e.data); } catch { return; }
      const info = d.info || {};
      if (info.duration) st.d = info.duration;
      if (st.d && !st.rateSet) { st.rateSet = true; const sp = +localStorage.getItem('cr_spd') || 1; if (sp !== 1) cmd('setPlaybackRate', sp); }
      if (typeof info.playerState === 'number') { st.state = info.playerState; if (st.state === 0) endLesson(); else if (st.state === 1) { st.ended = false; stopCd(); } }
      if (typeof info.currentTime !== 'number') return;
      if (!st.resumed && st.d) { st.resumed = true; const at = pg.pos[l.id] || 0; if (at > 15 && at < st.d - 30 && info.currentTime < 3) { cmd('seekTo', at, true); return; } }
      st.t = info.currentTime;
      if (Math.abs(st.t - st.saved) > 15) { st.saved = st.t; pg.pos[l.id] = Math.round(st.t); saveProg(pg); }
      if (st.d > 60 && st.t / st.d > 0.9 && !pg.done[l.id]) markDone(true);
    };
    window.addEventListener('message', onMsg);
    const hello = setInterval(() => { if (!document.body.contains(frame)) return stopPlayer(); if (!st.d) send({ event: 'listening', id: 'yt' }); return null; }, 700);
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      const back = () => cmd('seekTo', Math.max(0, st.t - 10), true);
      const fwd = () => cmd('seekTo', st.t + 10, true);
      const toggle = () => cmd(st.state === 1 ? 'pauseVideo' : 'playVideo');
      const act = {
        arrowleft: back, j: back, arrowright: fwd, l: fwd, k: toggle, ' ': toggle,
        n: () => { if (nextL && !locks[nextL.id]) C.go(`#/course/${c.id}/${nextL.id}`); },
        p: () => { if (i) C.go(`#/course/${c.id}/${all[i - 1].id}`); },
        b: () => addBm(''),
        f: () => { const fb = $('#full', C.root); if (fb) fb.click(); },
      }[e.key.toLowerCase()];
      if (act) { e.preventDefault(); act(); }
    };
    document.addEventListener('keydown', onKey);
    player = { off: () => { window.removeEventListener('message', onMsg); document.removeEventListener('keydown', onKey); clearInterval(hello); stopCd(); } };
    $$('[data-seek]', C.root).forEach((b) => b.onclick = () => cmd('seekTo', Math.max(0, st.t + +b.dataset.seek), true));
    const sp0 = +localStorage.getItem('cr_spd') || 1;
    $$('[data-sp]', C.root).forEach((b) => { b.classList.toggle('on', +b.dataset.sp === sp0); b.onclick = () => { cmd('setPlaybackRate', +b.dataset.sp); localStorage.setItem('cr_spd', b.dataset.sp); $$('[data-sp]', C.root).forEach((x) => x.classList.toggle('on', x === b)); }; });
    $('#auto', C.root).onchange = (e) => { localStorage.setItem('cr_auto', e.target.checked ? '1' : '0'); if (!e.target.checked) stopCd(); };
    const addBm = (text) => { (pg.marks[l.id] = pg.marks[l.id] || []).push({ t: Math.round(st.t), x: text }); saveProg(pg, true); toast(`${mmss(st.t)} ${text ? 'নোট' : 'বুকমার্ক'} হলো`, 'ok'); const mt = $('[data-tab="mine"]', C.root); if (mt && mt.classList.contains('on')) show('mine'); };
    $('#bm', C.root).onclick = () => addBm('');
    // a note pinned to the exact second of the video
    $('#nt', C.root).onclick = () => { const row = $('#ntRow', C.root); row.hidden = !row.hidden; if (!row.hidden) { cmd('pauseVideo'); $('#ntIn', C.root).focus(); } };
    const saveNote = () => { const inp = $('#ntIn', C.root); const x = inp.value.trim().slice(0, 100); addBm(x); inp.value = ''; $('#ntRow', C.root).hidden = true; cmd('playVideo'); };
    $('#ntSave', C.root).onclick = saveNote;
    $('#ntIn', C.root).onkeydown = (e) => { if (e.key === 'Enter') saveNote(); };
    st.jump = (t) => { cmd('seekTo', t, true); cmd('playVideo'); frame.scrollIntoView({ behavior: 'smooth' }); };
    player.jump = st.jump;
    player.now = () => Math.round(st.t);
    $$('[data-tp]', C.root).forEach((b) => b.onclick = () => st.jump(+b.dataset.tp));
  }
  const box = () => $('#tab', C.root);
  const show = (k) => {
    if (k === 'note') {
      const pv = embedUrl(l.pdf);
      box().innerHTML = `<div class="card">${l.note ? `<p class="pre">${esc(l.note)}</p>` : ''}${pv ? `<iframe class="pdf-box" src="${esc(pv)}"></iframe>` : ''}${l.pdf ? `<a class="btn small ghost" href="${esc(l.pdf)}" target="_blank" rel="noopener">${ic('file')} শিট খোলো / নামাও</a>` : ''}${!l.note && !l.pdf ? '<p class="muted small">এই লেসনে আলাদা শিট নেই।</p>' : ''}</div>`;
    }
    if (k === 'cards') flashcards(box(), cards);
    if (k === 'quiz') quizTab(box(), c, l, pg, markDone);
    if (k === 'task') taskTab(box(), c, l);
    if (k === 'qa') qaBox(box(), c, l);
    if (k === 'mine') {
      const ms = (pg.marks[l.id] || []).slice().sort((a, b) => a.t - b.t);
      const key = `${l.id}_n`;
      box().innerHTML = `<div class="card">${ms.map((m, j) => `<div class="row bm"><button class="btn small ghost" data-j="${m.t}">${mmss(m.t)}</button><input class="input grow" data-bt="${j}" value="${esc(m.x)}" placeholder="এখানে কী ছিল?"><button class="btn small ghost" data-bd="${j}">${ic('trash')}</button></div>`).join('') || '<p class="muted small">ভিডিও চলার সময় "বুকমার্ক" চাপলে সময়টা এখানে থাকবে।</p>'}
        <textarea class="input" id="mn" rows="5" maxlength="2000" placeholder="নিজের নোট লেখো (শুধু তুমি দেখবে)">${esc(pg.marks[key] || '')}</textarea></div>`;
      $$('[data-j]', box()).forEach((b) => b.onclick = () => player && player.jump && player.jump(+b.dataset.j));
      $$('[data-bt]', box()).forEach((x) => x.onchange = () => { ms[+x.dataset.bt].x = x.value.slice(0, 100); pg.marks[l.id] = ms; saveProg(pg, true); });
      $$('[data-bd]', box()).forEach((b) => b.onclick = () => { ms.splice(+b.dataset.bd, 1); pg.marks[l.id] = ms; saveProg(pg, true); show('mine'); });
      $('#mn', box()).onchange = (e) => { pg.marks[key] = e.target.value; saveProg(pg, true); };
    }
  };
  bindTabs(show);
  show(first);
}

// ---------- quiz ----------
async function liveRanking(el, c, l) {
  const box = $('#lrank', el);
  if (!box || !document.body.contains(box)) return;
  const rows = (await C.S.list('courseBoard', 'cid', c.id).catch(() => [])).filter((r) => r.lid === l.id).sort((a, b) => b.s - a.s || a.secs - b.secs);
  if (!document.body.contains(box)) return;
  box.innerHTML = `<div class="card"><h3>লাইভ র‍্যাংকিং (${toBn(rows.length)} জন)</h3>${rows.slice(0, 15).map((x, i) => `<div class="row-between qrow ${x.uid === C.user.uid ? 'me' : ''}"><span>${toBn(i + 1)}. ${esc(x.name)}</span><b>${toBn(x.s)}/${toBn(x.n)}</b></div>`).join('') || '<p class="muted small">এখনো কেউ জমা দেয়নি।</p>'}</div>`;
  const end = l.liveAt + (l.qtime || l.quiz.length) * 60000 + 5 * 60000;
  if (Date.now() < end) setTimeout(() => liveRanking(el, c, l), 15000);
}
function quizTab(el, c, l, pg, markDone) {
  const qs = l.quiz; const mins = l.qtime || Math.ceil(qs.length * 1);
  const best = pg.quiz[l.id];
  if (l.liveAt > Date.now()) {
    el.innerHTML = `<div class="card center"><h3>লাইভ কুইজ প্রতিযোগিতা</h3><p>${fmtDT(l.liveAt)} — সবাই একসাথে</p><p>শুরু হতে বাকি <b data-cd="${l.liveAt}"></b></p><p class="small muted">${toBn(qs.length)}টি প্রশ্ন · ${toBn(mins)} মিনিট</p></div>`;
    tick(); setTimeout(() => { if (document.body.contains(el) && $('[data-cd]', el)) quizTab(el, c, l, pg, markDone); }, Math.min(2 ** 31 - 1, l.liveAt - Date.now() + 500));
    return;
  }
  if (l.qpool && (l.quiz || []).length > 10) return poolPick(el, c, l, pg, markDone);
  renderQuiz(el, { C, c, l, pg, markDone, saveProg, myName, liveRanking, tick, fmtDT });
}
// the question bank of a chapter: choose 10–50 questions (a minute each); questions not seen yet come first
function poolPick(el, c, l, pg, markDone) {
  const all = l.quiz; const seenKey = `qb_${c.id}_${l.id}`;
  const sizes = [10, 20, 30, 50].filter((n) => n <= all.length);
  let n = sizes[1] || sizes[0];
  const draw = () => {
    el.innerHTML = `<div class="card qb-pick"><div class="qb-hd"><span class="si">${ic('layers')}</span><div><h3>প্রশ্নব্যাংক থেকে পরীক্ষা</h3><p class="small muted">এই অধ্যায়ের ${toBn(all.length)}টি প্রশ্ন থেকে — প্রতিবার নতুন প্রশ্ন, আগে না দেখাগুলো আগে।</p></div></div>
      <p class="qb-l">কতটি প্রশ্ন নেবে?</p>
      <div class="qb-n" role="radiogroup">${sizes.map((k) => `<button type="button" role="radio" aria-checked="${k === n}" class="${k === n ? 'on' : ''}" data-n="${k}"><b>${toBn(k)}</b><small>${toBn(k)} মিনিট</small></button>`).join('')}</div>
      <button type="button" class="btn big block" id="qbGo">${ic('exam')} পরীক্ষা শুরু করো</button></div>`;
    el.querySelectorAll('[data-n]').forEach((b) => b.onclick = () => { n = +b.dataset.n; draw(); });
    el.querySelector('#qbGo').onclick = () => {
      let seen = []; try { seen = JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch { /* none */ }
      const S0 = new Set(seen);
      const mix = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const ids = all.map((_, i) => i);
      let pickI = mix(ids.filter((i) => !S0.has(i))).slice(0, n);
      if (pickI.length < n) pickI = pickI.concat(mix(ids.filter((i) => S0.has(i))).slice(0, n - pickI.length));
      const next = [...S0, ...pickI]; localStorage.setItem(seenKey, JSON.stringify(next.length >= all.length ? pickI : next));
      renderQuiz(el, { C, c, l: { ...l, quiz: pickI.map((i) => all[i]), qtime: n, qpool: false }, pg, markDone, saveProg, myName, liveRanking, tick, fmtDT });
    };
  };
  draw();
}

// ---------- written (CQ) work: photos of the script, checked by the teacher ----------
async function taskTab(el, c, l) {
  el.innerHTML = '<div class="spinner"></div>';
  const id = `${c.id}_${l.id}_${C.user.uid}`;
  const s = await C.S.getOne('courseSubs', id).catch(() => null);
  let imgs = (s && s.imgs) || [];
  el.innerHTML = `<div class="card"><h3>প্রশ্ন</h3><p class="pre">${esc(l.task)}</p></div>
    ${s && s.checked ? `<div class="card"><h3>রেজাল্ট: ${toBn(s.marks)} / ${toBn(s.outOf)}</h3><p class="pre">${esc(s.fb || '')}</p>${(s.marked || s.imgs || []).map((x) => `<img class="qa-img" src="${esc(x)}" alt="">`).join('')}</div>`
      : `<div class="card"><p class="small muted">খাতায় লিখে ছবি তুলে দাও (সর্বোচ্চ ৩ পাতা)।</p><div id="pv" class="pv"></div><label class="btn small ghost">${ic('image')} পাতার ছবি যোগ<input type="file" accept="image/*" multiple id="ti" hidden></label>
        <textarea class="input" id="tt" rows="3" maxlength="3000" placeholder="চাইলে লিখেও দিতে পারো">${esc((s && s.text) || '')}</textarea><button class="btn" id="tgo">${s ? 'আবার জমা দাও' : 'জমা দাও'}</button>${s ? '<p class="small ok-text">জমা আছে — শিক্ষক এখনো দেখেননি।</p>' : ''}</div>`}`;
  if (s && s.checked) return;
  const draw = () => { $('#pv', el).innerHTML = imgs.map((x, i) => `<span><img src="${esc(x)}" alt=""><button data-x="${i}">✕</button></span>`).join(''); $$('[data-x]', el).forEach((b) => b.onclick = () => { imgs.splice(+b.dataset.x, 1); draw(); }); };
  draw();
  $('#ti', el).onchange = async (e) => { for (const f of [...e.target.files].slice(0, 3 - imgs.length)) { try { imgs.push(await compressImage(f, 1100, 220000)); } catch (er) { toast(er.message, 'bad'); } } draw(); };
  $('#tgo', el).onclick = once($('#tgo', el), async () => {
    const text = $('#tt', el).value.trim();
    if (!imgs.length && !text) return toast('খাতার ছবি বা লেখা দাও', 'bad');
    try { await C.S.setOne('courseSubs', id, { cid: c.id, lid: l.id, lt: l.title, uid: C.user.uid, name: myName(), imgs, text, checked: false, at: Date.now() }, false); toast('জমা হয়েছে', 'ok'); taskTab(el, c, l); } catch (e) { toast(e.message, 'bad'); }
  });
}

// ---------- certificate ----------
async function makeCert(c, pg) {
  const id = `${c.id}_${C.user.uid}`;
  try {
    await saveProg(pg, true);
    if (!(await C.S.getOne('certs', id).catch(() => null))) await C.S.setOne('certs', id, { cid: c.id, uid: C.user.uid, name: myName(), course: c.title, teacher: c.teacher || '', at: Date.now() }, false);
    C.go(`#/cert/${id}`);
  } catch (e) { toast(e.message, 'bad'); }
}
// public page: anyone with the link can check that the certificate is real
export async function renderCert(ctx, id) {
  C = ctx; C.setTop('সার্টিফিকেট', true); spin();
  const d = await C.S.getOne('certs', id).catch(() => null);
  if (!d) return set('<div class="card empty-state">এই সার্টিফিকেট পাওয়া যায়নি।</div>');
  const url = `${location.origin}${location.pathname}#/cert/${id}`;
  set(`<div class="cert"><div class="cert-in"><p class="cert-org">ORBIT ACADEMY</p><h2>সমাপনী সার্টিফিকেট</h2><p>এই মর্মে প্রত্যয়ন করা যাচ্ছে যে</p><h1>${esc(d.name)}</h1><p><b>${esc(d.course)}</b><br>কোর্সটি সফলভাবে সম্পন্ন করেছেন।</p>
      <div class="cert-foot"><span>${fmtDate(d.at)}</span><span>${esc(d.teacher || 'Orbit Academy')}<br><small>ইন্সট্রাক্টর</small></span></div><small class="cert-v">চেক: ${esc(url)}</small></div></div>
    <p class="ok-text center">ভেরিফাইড সার্টিফিকেট</p><div class="row" style="justify-content:center"><button class="btn" id="pr">প্রিন্ট / PDF</button></div>`);
  $('#pr', C.root).onclick = () => window.print();
}
