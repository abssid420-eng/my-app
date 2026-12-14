// Student side of the courses: catalogue, sales page, classroom (player, sheets, quiz, written
// work, questions, notes), live classes, reviews and the certificate.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, openVideo, embedUrl, fmtDate, progressBar, compressImage } from './ui.js';
import { LEVELS, GROUPS, CTYPES, sectionsOf, outlineOf, flat, priceNow, oldPrice, couponId } from './course-data.js';
import * as pixel from './pixel.js';
import { badgeCard, badgesOf, weekBest, cardsOf, flashcards, formulaSheet } from './course-more.js';
import { isReferCode } from './coupon.js';
import { qText, qOpt, qExpl, qKey, wrongList, mistakeBook, planCard, askPlan, calendarFile, lockedMap, topicsOf } from './course-extra.js';

let C = null; // the shop context from app.js
export const setCardCtx = (ctx) => { C = ctx; };
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const fmtDT = (t) => { const d = new Date(t); return `${fmtDate(t)} · ${toBn(String(d.getHours()).padStart(2, '0'))}:${toBn(String(d.getMinutes()).padStart(2, '0'))}`; };
const mmss = (s) => `${toBn(Math.floor(s / 60))}:${toBn(String(Math.floor(s % 60)).padStart(2, '0'))}`;
const visible = (x) => !x.demo || !!C.staff;
const paid = () => ((C.wallet() || {}).paid) || {};
export const has = (c) => !!paid()[`course_${c.id}`] || (c.inBundles || []).some((b) => paid()[`course_${b}`]);
const stars = (n) => `<span class="stars">${'★'.repeat(Math.round(n))}<i>${'★'.repeat(5 - Math.round(n))}</i></span>`;
const myName = () => String((C.profile || {}).name || '').trim().slice(0, 40) || 'শিক্ষার্থী';
const set = (html) => { C.root.innerHTML = html; };
const spin = () => set('<div class="spinner"></div>');

export const courseCard = (c) => {
  const p = priceNow(c); const old = oldPrice(c); const off = old ? Math.round(((old - p) / old) * 100) : 0;
  const all = (c.outline || []).flatMap((x) => (x && x.l) || []);
  const meta = [`${toBn(all.length || c.lessonsCount || 0)}টি ক্লাস`, all.filter((l) => l.p).length ? `${toBn(all.filter((l) => l.p).length)}টি শিট` : '', all.filter((l) => l.q).length ? `${toBn(all.filter((l) => l.q).length)}টি পরীক্ষা` : ''].filter(Boolean);
  const who = [c.teacher, String(c.teacherBio || '').split('\n')[0]].filter(Boolean).join(' · ');
  return `<button class="course" data-c="${esc(c.id)}">
  <span class="course-cover" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.cover ? '' : icon('video')}${c.level ? `<span class="lvl">${esc(LEVELS[c.level] || c.level)}</span>` : ''}${c.badge ? `<span class="cbadge">${esc(c.badge)}</span>` : ''}${c.demo ? '<span class="demo-tag">নমুনা</span>' : ''}</span>
  <span class="course-body"><span class="cc-tag">${esc([c.subject, c.type && c.type !== 'recorded' ? CTYPES[c.type] : ''].filter(Boolean).join(' · ') || 'কোর্স')}</span><b>${esc(c.title)}</b><span class="cc-teacher">${esc(who || 'Orbit Academy')}</span>
  <span class="cc-meta">${meta.map((x) => `<span>${x}</span>`).join('')}</span>
  <span class="cc-foot">${has(c) ? '<span class="chip ok">কেনা হয়েছে</span>' : `<span><b>${p ? fmtTk(p) : 'ফ্রি'}</b>${old ? `<s>${fmtTk(old)}</s><em class="cc-off">${toBn(off)}%</em>` : ''}</span>`}<span class="cc-go">বিস্তারিত দেখুন</span></span></span></button>`;
};
const bindCards = () => $$('[data-c]', C.root).forEach((b) => b.onclick = () => C.go(`#/course/${b.dataset.c}`));

// ---------------- catalogue ----------------
const F = { q: '', level: null, group: '', subject: '', type: '', price: '', sort: 'new' };
export async function renderCourses(ctx, onlyMine) {
  C = ctx; C.setTop(onlyMine ? 'আমার কোর্স' : 'কোর্স', true); spin();
  let all;
  try { all = (await C.S.listCached('courses', 'published', true)).filter(visible); } catch (e) { return set(`<div class="card">আনা যায়নি: ${esc(e.message)}</div>`); }
  if (onlyMine) return myCourses(all.filter(has));
  // a link in the top bar asked for one kind
  const want = sessionStorage.getItem('orbit_cf'); sessionStorage.removeItem('orbit_cf');
  if (want) Object.assign(F, { q: '', group: '', subject: '', type: '', level: want === 'free' ? '' : want, price: want === 'free' ? 'free' : '' });
  const mine = (C.profile || {}).level;
  if (F.level === null) F.level = mine && all.some((c) => c.level === mine) ? mine : '';
  const opt = (key, obj, val) => `<select class="input cf" data-f="${key}">${Object.entries(obj).map(([k, n]) => `<option value="${k}" ${val === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const subs = [...new Set(all.map((c) => c.subject).filter(Boolean))].sort();
  set(`<div class="card cfbar"><input class="input" id="cq" list="cqList" placeholder="কোর্স, বিষয় বা শিক্ষক খোঁজো" value="${esc(F.q)}"><datalist id="cqList">${all.map((c) => `<option value="${esc(c.title)}">`).join('')}</datalist>
    <div class="cf-row">${opt('level', LEVELS, F.level)}${opt('group', GROUPS, F.group)}${opt('subject', { '': 'সব বিষয়', ...Object.fromEntries(subs.map((x) => [x, x])) }, F.subject)}${opt('type', { '': 'সব ধরন', ...CTYPES }, F.type)}${opt('price', { '': 'যেকোনো দাম', free: 'ফ্রি', paid: 'পেইড' }, F.price)}${opt('sort', { new: 'নতুন আগে', low: 'কম দাম আগে', high: 'বেশি দাম আগে' }, F.sort)}</div></div>
    ${C.user && all.some(has) ? `<button class="mine-row" id="toMine">${ic('video')}<span class="grow">আমার কোর্স</span><span class="chip">${toBn(all.filter(has).length)}টি</span>${ic('next')}</button>` : ''}<div id="clist"></div>`);
  const draw = () => {
    const q = F.q.trim().toLowerCase();
    const list = all.filter((c) => (!F.level || c.level === F.level || !c.level) && (!F.group || !c.group || c.group === F.group) && (!F.subject || c.subject === F.subject)
      && (!F.type || (c.type || 'recorded') === F.type) && (!F.price || (F.price === 'free') === !priceNow(c)) && (!q || `${c.title} ${c.subject || ''} ${c.teacher || ''} ${c.badge || ''}`.toLowerCase().includes(q)))
      .sort((a, b) => (F.sort === 'low' ? priceNow(a) - priceNow(b) : F.sort === 'high' ? priceNow(b) - priceNow(a) : (b.createdAt || 0) - (a.createdAt || 0)));
    $('#clist', C.root).innerHTML = list.length ? `<div class="course-grid">${list.map(courseCard).join('')}</div>` : `<div class="card empty-state"><div class="big">${icon('video')}</div>এই ফিল্টারে কোনো কোর্স নেই।</div>`;
    bindCards();
  };
  $('#cq', C.root).oninput = (e) => { F.q = e.target.value; draw(); };
  $$('[data-f]', C.root).forEach((s) => s.onchange = () => { F[s.dataset.f] = s.value; draw(); });
  if ($('#toMine', C.root)) $('#toMine', C.root).onclick = () => C.go('#/courses/mine');
  draw();
}

// ---------------- my courses (dashboard) ----------------
async function myCourses(list) {
  if (!list.length) { set(`<div class="card empty-state"><div class="big">${icon('video')}</div>এখনো কোনো কোর্স নেওনি।<div class="spacer"></div><button class="btn" id="all">সব কোর্স দেখো</button></div>`); $('#all', C.root).onclick = () => C.go('#/courses'); return; }
  const [progs, conts] = await Promise.all([Promise.all(list.map((c) => getProg(c.id))), Promise.all(list.map((c) => C.S.getOne('courseContent', c.id).catch(() => null)))]);
  const lives = list.flatMap((c, i) => ((conts[i] && conts[i].live) || []).filter((l) => l.at > Date.now() - 2 * 3600e3).map((l) => ({ ...l, c }))).sort((a, b) => a.at - b.at).slice(0, 4);
  const total = list.reduce((a, c) => a + (c.lessonsCount || 0), 0);
  const done = progs.reduce((a, p) => a + Object.keys(p.done).length, 0);
  set(`<div class="card dash"><div class="row-between"><b>তোমার মোট অগ্রগতি</b><span>${toBn(done)}/${toBn(total)} লেসন</span></div>${progressBar(total ? (done / total) * 100 : 0, 'ok')}</div>
    ${lives.length ? `<div class="card"><h3>সামনের লাইভ ক্লাস</h3>${lives.map((l) => liveRow(l, l.c)).join('')}</div>` : ''}
    ${list.map((c, i) => { const n = Object.keys(progs[i].done).length; const pct = c.lessonsCount ? (n / c.lessonsCount) * 100 : 0; return `<div class="card mc"><span class="mc-cv" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}"></span><div class="grow"><b>${esc(c.title)}</b><span class="small muted">${toBn(Math.round(pct))}% শেষ · ${toBn(n)}/${toBn(c.lessonsCount || 0)} লেসন</span>${progressBar(pct, pct >= 100 ? 'ok' : '')}</div>
      <button class="btn small" data-go="#/course/${esc(c.id)}${progs[i].last ? `/${esc(progs[i].last)}` : ''}">${ic('play')} ${progs[i].last ? 'যেখানে ছিলে' : 'শুরু করো'}</button></div>`; }).join('')}`);
  $$('[data-go]', C.root).forEach((b) => b.onclick = () => C.go(b.dataset.go));
}
const liveRow = (l, c) => {
  const soon = l.at - Date.now();
  const on = soon < 15 * 60000 && soon > -3 * 3600e3;
  return `<div class="live-row ${on ? 'on' : ''}"><div class="grow"><b>${esc(l.title)}</b><span class="small muted">${c ? `${esc(c.title)} · ` : ''}${fmtDT(l.at)}${soon > 0 ? ` · বাকি <b data-cd="${l.at}"></b>` : ''}</span></div>
    ${l.rec ? `<button class="btn small ghost" data-rec="${esc(l.rec)}" data-t="${esc(l.title)}">${ic('play')} রেকর্ডিং</button>` : on && l.link ? `<a class="btn small" href="${esc(l.link)}" target="_blank" rel="noopener" data-att="${l.at}">ক্লাসে ঢোকো</a>` : soon > 0 ? '<span class="chip warn">শুরু হয়নি</span>' : '<span class="chip">শেষ</span>'}</div>`;
};
function tick() {
  const els = $$('[data-cd]', C.root);
  if (!els.length) return;
  for (const e of els) {
    let s = Math.max(0, Math.round((+e.dataset.cd - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60);
    e.textContent = `${d ? `${toBn(d)} দিন ` : ''}${d || h ? `${toBn(h)} ঘণ্টা ` : ''}${toBn(m)} মিনিট${d || h ? '' : ` ${toBn(s % 60)} সেকেন্ড`}`;
  }
  setTimeout(tick, 1000);
}
const bindRec = () => $$('[data-rec]', C.root).forEach((b) => b.onclick = () => openVideo(b.dataset.rec, b.dataset.t));

// ---------------- progress (courseProgress/{course}_{student}) ----------------
const blank = (cid) => ({ att: {}, cid, uid: C.user.uid, name: myName(), done: {}, last: '', pos: {}, quiz: {}, marks: {}, wrong: {}, plan: null });
async function getProg(cid) {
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
export async function renderCourse(ctx, id, lesson) {
  C = ctx; C.setTop('কোর্স', true); spin(); stopPlayer();
  const c = await C.S.getOne('courses', id).catch(() => null);
  if (!c || !c.published || !visible(c)) return set('<div class="card">কোর্সটি পাওয়া যায়নি।</div>');
  if (C.user && (has(c) || C.staff)) {
    const content = await C.S.getOne('courseContent', id).catch(() => null);
    if (content) {
      const secs = sectionsOf(content);
      const l = lesson && flat(secs).find((x) => x.id === lesson);
      return l ? lessonPage(c, secs, l) : classroom(c, secs, content, lesson);
    }
  }
  return salesPage(c);
}

// ---------- sales page ----------
async function salesPage(c) {
  pixel.viewProduct({ ...c, price: priceNow(c) }, 'course');
  const secs = outlineOf(c);
  const all = flat(secs);
  const [reviews, others] = await Promise.all([C.S.list('courseReviews', 'cid', c.id).catch(() => []), c.includes && c.includes.length ? C.S.listCached('courses', 'published', true).catch(() => []) : []]);
  const rv = reviews.filter((r) => !r.hidden).sort((a, b) => b.at - a.at);
  const avg = rv.length ? rv.reduce((a, r) => a + r.stars, 0) / rv.length : 0;
  const p = priceNow(c); const old = oldPrice(c); const off = old ? Math.round(((old - p) / old) * 100) : 0;
  const sale = p < (c.price || 0);
  const free = all.filter((l) => l.free && l.video);
  const inc = (c.includes || []).map((i) => others.find((x) => x.id === i)).filter(Boolean);
  const list = (title, ic0, arr) => ((arr || []).length ? `<div class="card"><h3>${ic0} ${title}</h3><ul class="bk-hl two">${arr.map((h) => `<li>${ic('check')} ${esc(h)}</li>`).join('')}</ul></div>` : '');
  set(`<section class="course-hero2"><div class="ch-cover" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.cover ? '' : icon('video')}</div>
      <div class="ch-info"><span class="row">${c.level ? `<span class="chip">${esc(LEVELS[c.level] || c.level)}</span>` : ''}${c.subject ? `<span class="chip">${esc(c.subject)}</span>` : ''}<span class="chip">${CTYPES[c.type || 'recorded']}</span>${c.badge ? `<span class="chip warn">${esc(c.badge)}</span>` : ''}</span>
        <h2>${esc(c.title)}</h2><p>${c.teacher ? `${ic('user')} ${esc(c.teacher)}` : ''}${rv.length ? ` · ${stars(avg)} ${toBn(avg.toFixed(1))} (${toBn(rv.length)})` : ''}</p>
        <p class="ch-stats"><span>${ic('video')} ${toBn(all.length || c.lessonsCount || 0)} লেসন</span>${c.hours ? `<span>${ic('clock')} ${toBn(c.hours)} ঘণ্টা</span>` : ''}${all.some((l) => l.hasQuiz) ? `<span>📝 ${toBn(all.filter((l) => l.hasQuiz).length)}টি পরীক্ষা</span>` : ''}${all.some((l) => l.hasPdf) ? `<span>📄 ${toBn(all.filter((l) => l.hasPdf).length)}টি শিট</span>` : ''}${c.certificate ? '<span>সার্টিফিকেট</span>' : ''}</p>
        <div class="row">${c.trailer ? `<button class="btn small ghost" id="tr">${ic('play')} কোর্স পরিচিতি ভিডিও</button>` : ''}${free.length ? `<button class="btn small ghost" data-free="${esc(free[0].id)}">${ic('play')} ফ্রি ডেমো ক্লাস</button>` : ''}<button class="btn small ghost" id="shr">${ic('send')} শেয়ার</button></div></div></section>
    ${inc.length ? `<div class="card"><h3>এই প্যাকেজে যা আছে (${toBn(inc.length)}টি কোর্স)</h3><div class="course-grid">${inc.map(courseCard).join('')}</div><p class="small ok-text">আলাদা কিনলে ${fmtTk(inc.reduce((a, x) => a + priceNow(x), 0))} — প্যাকেজে ${fmtTk(p)}</p></div>` : ''}
    ${list('এই কোর্সে যা শিখবে', ic('sparkle'), c.highlights)}${list('কাদের জন্য', '🎯', c.forWhom)}${list('শুরু করতে যা লাগবে', '🧰', c.requirements)}
    ${c.desc ? `<div class="card"><h3>কোর্স সম্পর্কে</h3><p class="pre">${esc(c.desc)}</p></div>` : ''}
    ${c.routine || c.routinePdf ? `<div class="card"><h3>ক্লাস রুটিন</h3>${c.routine ? `<p class="pre">${esc(c.routine)}</p>` : ''}${c.routinePdf ? `<a class="btn small ghost" href="${esc(c.routinePdf)}" target="_blank" rel="noopener">${ic('download')} রুটিন / সিলেবাস PDF</a>` : ''}</div>` : ''}
    ${secs.length ? `<div class="card"><h3>${ic('list')} কারিকুলাম (${toBn(secs.length)}টি অধ্যায়, ${toBn(all.length)}টি লেসন)</h3>${secs.map((s, i) => `<details class="sec" ${i === 0 ? 'open' : ''}><summary>${esc(s.t || 'লেসন')} <span class="small muted">${toBn(s.lessons.length)}টি</span></summary>${s.lessons.map((l) => `<div class="lesson"><span class="grow">${esc(l.title)} <small class="muted">${l.dur ? `${toBn(l.dur)} মি.` : ''}${l.hasQuiz ? ' 📝' : ''}${l.hasPdf ? ' 📄' : ''}${l.hasTask ? ' ✍️' : ''}</small></span>${l.free && l.video ? `<button class="btn small" data-free="${esc(l.id)}">ফ্রি দেখো</button>` : ic('lock')}</div>`).join('')}</details>`).join('')}</div>` : ''}
    ${c.teacher ? `<div class="card teacher-card">${c.teacherPhoto ? `<img src="${esc(c.teacherPhoto)}" alt="">` : `<span class="tc-ph">${icon('user')}</span>`}<div><h3>${esc(c.teacher)}</h3><p class="pre small">${esc(c.teacherBio || 'কোর্স ইন্সট্রাক্টর')}</p></div></div>` : ''}
    <div class="card"><h3>শিক্ষার্থীদের রিভিউ</h3>${rv.length ? `<p>${stars(avg)} <b>${toBn(avg.toFixed(1))}</b> <span class="muted small">(${toBn(rv.length)}টি রিভিউ)</span></p>${rv.slice(0, 10).map((r) => `<div class="rv"><b>${esc(r.name)}</b> ${stars(r.stars)}<p>${esc(r.text || '')}</p></div>`).join('')}` : '<p class="muted small">এখনো রিভিউ নেই।</p>'}</div>
    ${(c.faq || []).length ? `<div class="card"><h3>সাধারণ প্রশ্ন</h3>${c.faq.map((f) => `<details class="sec"><summary>${esc(f.q)}</summary><p class="pre">${esc(f.a)}</p></details>`).join('')}</div>` : ''}
    ${c.demo ? '<div class="buybar"><div class="grow"><span class="small muted">নমুনা কোর্স — শুধু দেখার জন্য</span></div></div>' : `<div class="buybar"><div class="grow"><span class="muted small">${sale ? `অফার শেষ হতে <b data-cd="${c.saleUntil}"></b>` : 'দাম'}${old ? ` · <s>${fmtTk(old)}</s> <span class="off-chip">${toBn(off)}% ছাড়</span>` : ''}</span><b id="pNow">${p ? fmtTk(p) : 'ফ্রি'}</b></div>
      ${p ? '<button class="btn ghost" id="cpn">কুপন</button>' : ''}<button class="btn big" id="buy">${ic('unlock')} ${p ? 'এনরোল করো' : 'ফ্রি শুরু করো'}</button></div>`}`);
  tick(); bindCards();
  $$('[data-free]', C.root).forEach((b) => b.onclick = () => { const l = all.find((x) => x.id === b.dataset.free); openVideo(l.video, `ফ্রি ডেমো: ${l.title}`); });
  if ($('#tr', C.root)) $('#tr', C.root).onclick = () => openVideo(c.trailer, c.title);
  $('#shr', C.root).onclick = async () => { const url = `${location.origin}${location.pathname}#/course/${c.id}`; try { if (navigator.share) await navigator.share({ title: c.title, url }); else { await navigator.clipboard.writeText(url); toast('লিংক কপি হয়েছে', 'ok'); } } catch { /* closed */ } };
  let coupon = null;
  const price = () => (coupon ? coupon.price : priceNow(c));
  if ($('#cpn', C.root)) $('#cpn', C.root).onclick = () => {
    if (C.needLogin('#/course/' + c.id, 'কুপন ব্যবহার করতে লগইন করো')) return;
    const md = modal('<h2>কুপন কোড</h2><input class="input" id="cc" placeholder="কোড লেখো"><div class="row-end" style="margin-top:10px"><button class="btn" id="ccGo">প্রয়োগ করো</button></div>');
    $('#ccGo', md.el).onclick = once($('#ccGo', md.el), async () => {
      const code = couponId($('#cc', md.el).value);
      let d = code ? await C.S.getOne('courseCoupons', code).catch(() => null) : null;
      // a friend's refer code also takes the refer discount off a course
      if (!d && isReferCode(code)) {
        const r = await C.S.getOne('coupons', code).catch(() => null);
        const off2 = Math.round((C.settings || {}).refDisc ?? 30);
        if (r && r.ref && r.ref !== C.user.uid && r.active !== false && (C.settings || {}).refOn !== false && (c.price || 0) > off2) d = { cid: c.id, price: c.price - off2, ref: true };
      }
      if (!d || d.cid !== c.id || (d.until && d.until < Date.now())) return toast('এই কোর্সে কুপনটি চলবে না', 'bad');
      coupon = { code, price: d.price, ref: d.ref }; $('#pNow', C.root).textContent = d.price ? fmtTk(d.price) : 'ফ্রি'; md.close(); toast('কুপন যোগ হয়েছে', 'ok');
    });
  };
  if ($('#buy', C.root)) $('#buy', C.root).onclick = once($('#buy', C.root), async () => {
    if (C.needLogin('#/course/' + c.id, 'কোর্স নিতে লগইন করো')) return;
    const w = C.wallet(); const amt = price();
    if (amt && (!w || w.balance + (w.bonus || 0) < amt)) { toast(`ওয়ালেটে ${fmtTk(amt - ((w && (w.balance + (w.bonus || 0))) || 0))} কম আছে। বিকাশ/নগদে রিচার্জ করো।`, 'bad'); return C.go('#/wallet'); }
    if (amt && !(await confirmBox(`<b>${esc(c.title)}</b> — ${fmtTk(amt)} ওয়ালেট থেকে কাটা হবে। কিনবে?`, 'কিনুন', 'না'))) return;
    try {
      await C.S.purchase({ uid: C.user.uid, ref: `course_${c.id}`, price: amt, note: `কোর্স: ${c.title}`, coupon: coupon && coupon.code,
        create: coupon && coupon.ref ? [{ col: 'courseRefs', id: `${c.id}_${C.user.uid}`, data: { cid: c.id, uid: C.user.uid, code: coupon.code } }] : [] });
      await C.refreshWallet(); pixel.purchase([{ id: c.id, qty: 1, price: amt }], amt, 'course');
      C.S.notify(C.user.uid, 'ভর্তি সম্পন্ন', `“${c.title}” খুলে গেছে।`, `#/course/${c.id}`).catch(() => {});
      toast('কোর্স খুলে গেছে!', 'ok'); renderCourse(C, c.id);
    } catch (e) { toast(e.message, 'bad'); }
  });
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
  const items = [['cur', 'কারিকুলাম'], ...(lives.length ? [['live', 'লাইভ']] : []), ['res', 'রেজাল্ট'], ...(content.formula ? [['formula', 'সূত্র']] : []), ['qa', 'প্রশ্নোত্তর'], ['info', 'তথ্য ও রিভিউ']];
  set(`<div class="card dash"><h3>${esc(c.title)}</h3><div class="row-between"><span class="small muted">${toBn(n)}/${toBn(all.length)} লেসন শেষ</span><b>${toBn(Math.round(pct))}%</b></div>${progressBar(pct, 'ok')}
      <div class="row" style="margin-top:10px">${next ? `<button class="btn" data-l="${esc(next.id)}">${ic('play')} ${pg.last ? 'যেখানে ছিলে' : 'শুরু করো'}: ${esc(next.title)}</button>` : ''}
      ${c.certificate && allDone(secs, pg) ? '<button class="btn ghost" id="cert">সার্টিফিকেট নাও</button>' : c.certificate ? '<span class="small muted">সব লেসন শেষ করলে সার্টিফিকেট</span>' : ''}</div></div>
    ${all.length > 1 ? planCard(secs, pg) : ''}${c.includes && c.includes.length ? '<div id="inc"></div>' : ''}${tabs(items, tab && items.some((x) => x[0] === tab) ? tab : 'cur')}`);
  const box = () => $('#tab', C.root);
  const show = (k) => {
    if (k === 'cur') box().innerHTML = secs.map((s) => { const d = s.lessons.filter((l) => pg.done[l.id]).length; return `<details class="card sec" open><summary>${esc(s.t || 'লেসন')} <span class="small muted">${toBn(d)}/${toBn(s.lessons.length)}</span></summary>${s.lessons.map((l) => `<button class="lesson ${locks[l.id] ? 'locked' : 'open'} lrow" data-l="${esc(l.id)}"><span class="no ${pg.done[l.id] ? 'done' : ''}">${pg.done[l.id] ? '✓' : ic(locks[l.id] ? 'lock' : 'play')}</span><span class="grow">${esc(l.title)} <small class="muted">${l.dur ? `${toBn(l.dur)} মি.` : ''}${(l.quiz || []).length ? ' 📝' : ''}${l.pdf ? ' 📄' : ''}${l.task ? ' ✍️' : ''}${locks[l.id] ? ` · ${esc(locks[l.id])}` : ''}</small></span>${pg.quiz[l.id] ? `<span class="chip ok">${toBn(pg.quiz[l.id].s)}/${toBn(pg.quiz[l.id].n)}</span>` : ''}${ic('next')}</button>`).join('')}</details>`; }).join('') || '<div class="card muted">লেসন শিগগিরই যোগ হবে।</div>';
    if (k === 'live') { box().innerHTML = `<div class="card">${lives.map((l) => liveRow(l)).join('')}</div>`; bindRec(); tick(); $$('[data-att]', box()).forEach((a) => a.addEventListener('click', () => { pg.att = pg.att || {}; pg.att[a.dataset.att] = Date.now(); saveProg(pg, true); })); }
    if (k === 'formula') formulaSheet(box(), c, content.formula);
    if (k === 'res') results(box(), c, secs, pg);
    if (k === 'qa') qaBox(box(), c, null);
    if (k === 'info') infoTab(box(), c);
    $$('[data-l]', box()).forEach((b) => b.onclick = () => (locks[b.dataset.l] ? toast(locks[b.dataset.l], 'bad') : C.go(`#/course/${c.id}/${b.dataset.l}`)));
  };
  bindTabs(show);
  show(tab && items.some((x) => x[0] === tab) ? tab : 'cur');
  $$('.dash [data-l], .plan-c [data-l]', C.root).forEach((b) => b.onclick = () => (locks[b.dataset.l] ? toast(locks[b.dataset.l], 'bad') : C.go(`#/course/${c.id}/${b.dataset.l}`)));
  $$('[data-plan]', C.root).forEach((b) => b.onclick = () => askPlan(secs, pg, () => saveProg(pg, true), () => classroom(c, secs, content)));
  $$('[data-ics]', C.root).forEach((b) => b.onclick = () => calendarFile(c, content.live, pg));
  if ($('#cert', C.root)) $('#cert', C.root).onclick = once($('#cert', C.root), () => makeCert(c, pg));
  if ($('#inc', C.root)) { const list = (await C.S.listCached('courses', 'published', true).catch(() => [])).filter((x) => c.includes.includes(x.id)); $('#inc', C.root).innerHTML = `<div class="card"><h3>প্যাকেজের কোর্স</h3><div class="course-grid">${list.map(courseCard).join('')}</div></div>`; bindCards(); }
}

async function infoTab(el, c) {
  const mine = await C.S.getOne('courseReviews', `${c.id}_${C.user.uid}`).catch(() => null);
  el.innerHTML = `${c.routine || c.routinePdf ? `<div class="card"><h3>রুটিন</h3><p class="pre">${esc(c.routine || '')}</p>${c.routinePdf ? `<a class="btn small ghost" href="${esc(c.routinePdf)}" target="_blank" rel="noopener">${ic('download')} PDF</a>` : ''}</div>` : ''}
    ${c.group_link ? `<div class="card"><h3>ব্যাচের গ্রুপ</h3><a class="btn small" href="${esc(c.group_link)}" target="_blank" rel="noopener">গ্রুপে যোগ দাও</a></div>` : ''}
    <div class="card"><h3>তোমার রিভিউ</h3><select class="input" id="rs">${[5, 4, 3, 2, 1].map((s) => `<option value="${s}" ${mine && mine.stars === s ? 'selected' : ''}>${'★'.repeat(s)}</option>`).join('')}</select>
      <textarea class="input" id="rt" rows="3" maxlength="500" placeholder="কোর্সটা কেমন লাগছে?">${esc((mine && mine.text) || '')}</textarea><button class="btn small" id="rgo">জমা দাও</button></div>`;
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
const wmText = () => `${(C.profile || {}).phone || (C.user || {}).email || ''} · ${myName()}`;

async function lessonPage(c, secs, l) {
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
  set(`<div class="row-between"><button class="btn small ghost" id="back">${ic('back')} কারিকুলাম</button><span class="small muted">${toBn(i + 1)}/${toBn(all.length)}</span></div><h3>${esc(l.title)}</h3>
    ${l.video ? `<div class="player" id="pl">${src ? `<div class="video-box"><iframe id="yt" src="${esc(yt ? `${src}&enablejsapi=1&fs=0&playsinline=1&origin=${encodeURIComponent(location.origin)}` : src)}" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe><span class="wm">${esc(wmText())}</span></div>` : `<a class="btn block" href="${esc(l.video)}" target="_blank" rel="noopener">${ic('play')} ভিডিও খোলো</a>`}
      <div class="pctl">${yt ? '<button class="btn small ghost" data-seek="-10">⏪ ১০</button><button class="btn small ghost" data-seek="10">১০ ⏩</button><select class="input" id="spd">' + [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((s) => `<option value="${s}" ${s === 1 ? 'selected' : ''}>${toBn(s)}x</option>`).join('') + '</select><button class="btn small ghost" id="bm">বুকমার্ক</button>' : ''}<button class="btn small ghost" id="full">বড় পর্দা</button></div>${yt ? '<p class="small muted">ভিডিওর মান (৩৬০p–১০৮০p) প্লেয়ারের ⚙️ থেকে; নেট ধীর হলে নিজে থেকেই কমে যায়।</p>' : ''}</div>` : ''}
    ${yt && topics.length ? `<div class="topics">${topics.map((t) => `<button class="btn small ghost" data-tp="${t.t}">${mmss(t.t)} ${esc(t.x)}</button>`).join('')}</div>` : ''}
    <div class="row-between lnav"><button class="btn ghost" id="prev" ${i ? '' : 'disabled'}>আগের</button><button class="btn ${pg.done[l.id] ? 'ghost' : ''}" id="done">${pg.done[l.id] ? 'শেষ হয়েছে' : 'লেসন শেষ করলাম'}</button><button class="btn ghost" id="nxt" ${i < all.length - 1 ? '' : 'disabled'}>পরের</button></div>
    ${tabs(items, 'note')}`);
  $('#back', C.root).onclick = () => C.go(`#/course/${c.id}`);
  if (i) $('#prev', C.root).onclick = () => C.go(`#/course/${c.id}/${all[i - 1].id}`);
  if (i < all.length - 1) $('#nxt', C.root).onclick = () => C.go(`#/course/${c.id}/${all[i + 1].id}`);
  const markDone = (on) => { const had = badgesOf(pg, all.length).filter((b) => b[3]).map((b) => b[1]); if (on) pg.done[l.id] = Date.now(); else delete pg.done[l.id]; saveProg(pg, true); const won = badgesOf(pg, all.length).filter((b) => b[3] && !had.includes(b[1])); if (on && won.length) toast(`${won[0][0]} নতুন ব্যাজ: ${won[0][1]}!`, 'ok'); const b = $('#done', C.root); if (b) { b.textContent = on ? 'শেষ হয়েছে' : 'লেসন শেষ করলাম'; b.classList.toggle('ghost', on); } };
  $('#done', C.root).onclick = () => { markDone(!pg.done[l.id]); if (pg.done[l.id] && c.certificate && allDone(secs, pg)) toast('কোর্স শেষ! কারিকুলাম পাতা থেকে সার্টিফিকেট নাও', 'ok'); };

  // the YouTube frame reports where it is: resume, bookmarks, auto-complete at 90%
  if ($('#full', C.root)) $('#full', C.root).onclick = () => { const el = $('#pl', C.root); if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => el.classList.toggle('theatre')); else el.classList.toggle('theatre'); };
  if (yt) {
    const frame = $('#yt', C.root);
    const send = (o) => frame.contentWindow && frame.contentWindow.postMessage(JSON.stringify(o), '*');
    const cmd = (func, ...args) => send({ event: 'command', func, args });
    const st = { t: 0, d: 0, resumed: false, saved: 0 };
    const onMsg = (e) => {
      if (e.source !== frame.contentWindow) return;
      let d; try { d = JSON.parse(e.data); } catch { return; }
      const info = d.info || {};
      if (info.duration) st.d = info.duration;
      if (typeof info.currentTime !== 'number') return;
      if (!st.resumed && st.d) { st.resumed = true; const at = pg.pos[l.id] || 0; if (at > 15 && at < st.d - 30 && info.currentTime < 3) { cmd('seekTo', at, true); return; } }
      st.t = info.currentTime;
      if (Math.abs(st.t - st.saved) > 15) { st.saved = st.t; pg.pos[l.id] = Math.round(st.t); saveProg(pg); }
      if (st.d > 60 && st.t / st.d > 0.9 && !pg.done[l.id]) markDone(true);
    };
    window.addEventListener('message', onMsg);
    const hello = setInterval(() => { if (!document.body.contains(frame)) return stopPlayer(); if (!st.d) send({ event: 'listening', id: 'yt' }); return null; }, 700);
    player = { off: () => { window.removeEventListener('message', onMsg); clearInterval(hello); } };
    $$('[data-seek]', C.root).forEach((b) => b.onclick = () => cmd('seekTo', Math.max(0, st.t + +b.dataset.seek), true));
    $('#spd', C.root).onchange = (e) => cmd('setPlaybackRate', +e.target.value);
    $('#bm', C.root).onclick = () => { (pg.marks[l.id] = pg.marks[l.id] || []).push({ t: Math.round(st.t), x: '' }); saveProg(pg, true); toast(`${mmss(st.t)} বুকমার্ক হলো`, 'ok'); if ($('[data-tab="mine"]', C.root).classList.contains('on')) show('mine'); };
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
  show('note');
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
  el.innerHTML = `<div class="card"><h3>📝 ${toBn(qs.length)}টি প্রশ্ন · ${toBn(mins)} মিনিট</h3><p class="small muted">${l.neg ? `প্রতিটা ভুলে −${toBn(l.neg)} নম্বর।` : 'নেগেটিভ মার্কিং নেই।'} মেরিট লিস্টে প্রথম চেষ্টার নম্বর যায়।</p>${best ? `<p>তোমার সেরা: <b>${toBn(best.s)}/${toBn(best.n)}</b></p>` : ''}<button class="btn" id="qz">${best ? 'আবার দাও' : 'পরীক্ষা শুরু'}</button></div>${l.liveAt ? '<div id="lrank"></div>' : ''}`;
  if (l.liveAt) liveRanking(el, c, l);
  $('#qz', el).onclick = () => {
    const pick = []; const t0 = Date.now(); const end = t0 + mins * 60000; let over = false;
    el.innerHTML = `<div class="card qtimer">⏱ <b id="qt"></b></div>${qs.map((q, i) => `<div class="card"><div class="pre"><b>${toBn(i + 1)}.</b> ${qText(q)}</div>${q.o.map((_, j) => `<label class="qopt"><input type="radio" name="q${i}" value="${j}"> ${'কখগঘ'[j]}) ${qOpt(q, j)}</label>`).join('')}</div>`).join('')}<button class="btn big block" id="qsub">জমা দাও</button>`;
    const finish = async () => {
      if (over) return; over = true;
      qs.forEach((q, i) => { const r = $(`input[name="q${i}"]:checked`, el); pick[i] = r ? +r.value : -1; });
      const right = qs.filter((q, i) => pick[i] === q.a).length; const wrong = pick.filter((p, i) => p >= 0 && p !== qs[i].a).length;
      const s = Math.max(0, +(right - wrong * (l.neg || 0)).toFixed(2));
      pg.wrong = pg.wrong || {};
      qs.forEach((q, i) => { const k = qKey(l.id, q); if (pick[i] === q.a) delete pg.wrong[k]; else pg.wrong[k] = Date.now(); });
      if (!pg.quiz[l.id] || s > pg.quiz[l.id].s) pg.quiz[l.id] = { s, n: qs.length, at: Date.now() };
      if (s / qs.length >= 0.4 && !pg.done[l.id]) markDone(true); else saveProg(pg, true);
      if (!best) C.S.setOne('courseBoard', `${c.id}_${l.id}_${C.user.uid}`, { cid: c.id, lid: l.id, uid: C.user.uid, name: myName(), s, n: qs.length, secs: Math.round((Date.now() - t0) / 1000), at: Date.now() }, false).catch(() => {});
      el.innerHTML = `<div class="card qres"><h2>${toBn(s)} / ${toBn(qs.length)}</h2><p>সঠিক ${toBn(right)} · ভুল ${toBn(wrong)} · বাদ ${toBn(qs.length - right - wrong)}</p></div>${qs.map((q, i) => `<div class="card"><div class="pre"><b>${toBn(i + 1)}.</b> ${qText(q)}</div>${q.o.map((_, j) => `<div class="qopt ${j === q.a ? 'right' : pick[i] === j ? 'wrong' : ''}">${'কখগঘ'[j]}) ${qOpt(q, j)}</div>`).join('')}${q.e ? `<div class="small ex">💡 ${qExpl(q)}</div>` : ''}</div>`).join('')}`;
      el.scrollIntoView();
      if (l.liveAt) { el.insertAdjacentHTML('afterbegin', '<div id="lrank"></div>'); setTimeout(() => liveRanking(el, c, l), 800); }
    };
    const clock = () => { const x = $('#qt', el); if (!x || over) return; const s = Math.max(0, Math.round((end - Date.now()) / 1000)); x.textContent = mmss(s); if (!s) return finish(); setTimeout(clock, 500); };
    clock();
    $('#qsub', el).onclick = async () => { const left = qs.filter((q, i) => !$(`input[name="q${i}"]:checked`, el)).length; if (!left || (await confirmBox(`${toBn(left)}টি প্রশ্ন বাকি। তবুও জমা দেবে?`, 'জমা দাও', 'না'))) finish(); };
  };
}

// ---------- written (CQ) work: photos of the script, checked by the teacher ----------
async function taskTab(el, c, l) {
  el.innerHTML = '<div class="spinner"></div>';
  const id = `${c.id}_${l.id}_${C.user.uid}`;
  const s = await C.S.getOne('courseSubs', id).catch(() => null);
  let imgs = (s && s.imgs) || [];
  el.innerHTML = `<div class="card"><h3>প্রশ্ন</h3><p class="pre">${esc(l.task)}</p></div>
    ${s && s.checked ? `<div class="card"><h3>ফলাফল: ${toBn(s.marks)} / ${toBn(s.outOf)}</h3><p class="pre">${esc(s.fb || '')}</p>${(s.marked || s.imgs || []).map((x) => `<img class="qa-img" src="${esc(x)}" alt="">`).join('')}</div>`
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
      <div class="cert-foot"><span>${fmtDate(d.at)}</span><span>${esc(d.teacher || 'Orbit Academy')}<br><small>ইন্সট্রাক্টর</small></span></div><small class="cert-v">যাচাই: ${esc(url)}</small></div></div>
    <p class="ok-text center">যাচাইকৃত সার্টিফিকেট</p><div class="row" style="justify-content:center"><button class="btn" id="pr">প্রিন্ট / PDF</button></div>`);
  $('#pr', C.root).onclick = () => window.print();
}
