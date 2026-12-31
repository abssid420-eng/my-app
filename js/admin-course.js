// Admin & teachers: build a course (info, sales page, sections and lessons, live classes) and run
// it (students and progress, questions, written scripts, reviews, coupons, notices, income).
import { freeDays } from './perks.js';
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, fmtDate, compressImage } from './ui.js';
import { LEVELS, GROUPS, CTYPES, sectionsOf, publicOutline, flat, parseQuiz, quizText, priceNow, couponId, loadQuizDocs, splitQuizDocs } from './course-data.js';
import { qText, qKey } from './course-extra.js';
import { demoPanel } from './admin-shop.js';
import { normalizePhone } from './store.js';
import { makeFromApp } from './admin-course-make.js';

let C = null;
const S = () => C.S;
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const uid6 = () => 'l' + Math.random().toString(36).slice(2, 8);
const opts = (obj, v) => Object.entries(obj).map(([k, n]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${esc(n)}</option>`).join('');
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
// datetime-local value <-> time
const dtv = (t) => (t ? new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const dtt = (v) => (v ? new Date(v).getTime() : 0);

export async function renderCourses(v, ctx) {
  C = ctx;
  v.innerHTML = '<div class="spinner"></div>';
  const [list, wallets] = await Promise.all([S().list('courses').catch(() => []), S().allWallets().catch(() => ({}))]);
  const buyers = (id) => Object.values(wallets).filter((w) => w.paid && w.paid[`course_${id}`]).length;
  // income is what was really paid from wallets (offer and coupon prices included)
  const [pays, staff, refs] = await Promise.all([S().list('walletTx', 'kind', 'pay').catch(() => []), S().listStaff().catch(() => []), S().list('courseRefs').catch(() => [])]);
  // buyers waiting to be added to each course (book orders with a course: js/admin-coursejoin.js)
  const CJ = await import('./admin-coursejoin.js');
  const dueN = CJ.dueByCourse((await CJ.joinState(S()).catch(() => ({ due: [] }))).due);
  const earned = (id) => pays.filter((t) => t.ref === `course_${id}`).reduce((a, t) => a - (t.amount || 0), 0);
  const sold = list.reduce((a, c) => a + earned(c.id), 0);
  // a teacher who has courses of their own sees only those
  const own = C.role !== 'owner' ? list.filter((c) => c.teacherId === C.user.uid) : [];
  if (own.length) list.splice(0, list.length, ...own);
  const due = refs.filter((r) => !r.paid);
  const reload = () => renderCourses(v, C);
  v.innerHTML = `<div class="kpi-mini"><span>কোর্স <b>${toBn(list.length)}</b></span><span>পাবলিশড <b>${toBn(list.filter((c) => c.published).length)}</b></span><span>মোট এনরোলমেন্ট <b>${toBn(list.reduce((a, c) => a + buyers(c.id), 0))}</b></span><span>আয় <b>${fmtTk(sold)}</b></span></div>
    ${due.length && C.role === 'owner' ? `<div class="card row-between"><span>রেফার করে কোর্সে ভর্তি: ${toBn(due.length)} জনের পুরস্কার বাকি</span><button class="btn small" id="cRef">পুরস্কার পাঠান</button></div>` : ''}
    ${C.role === 'owner' && list.some((c) => c.teacherId) ? `<div class="card"><h3>শিক্ষকদের ভাগের হিসাব</h3>${list.filter((c) => c.teacherId).map((c) => `<div class="row-between qrow"><span>${esc(c.teacher || '')} — ${esc(c.title)} (${toBn(c.share || 0)}%)</span><b>${fmtTk((earned(c.id) * (c.share || 0)) / 100)}</b></div>`).join('')}<p class="small muted">শুধু হিসাব; টাকা আপনি আলাদাভাবে দেবেন।</p></div>` : ''}
    <div class="row-between" style="margin:0 2px 12px"><p class="muted small" style="flex:1;min-width:220px">"এডিট"-এ কোর্সের সব তথ্য, অধ্যায়-লেসন, পরীক্ষা, লাইভ ক্লাস ও কুপন। বাকি বোতামে শিক্ষার্থী, প্রশ্ন-উত্তর, খাতা দেখা আর ঘোষণা।</p><span class="row"><button class="btn ghost" id="cDemo">${ic('sparkle')} নমুনা ডেটা</button><button class="btn ghost" id="cMake">অ্যাপের বিষয় থেকে সাজাও</button><button class="btn" id="cNew">${ic('plus')} নতুন কোর্স</button></span></div>
    ${list.length > 1 ? `<div class="form-row3 c-filter"><input class="input" id="cfQ" placeholder="কোর্স, বিষয় বা শিক্ষক খুঁজুন"><select class="input" id="cfL"><option value="">সব লেভেল</option>${Object.entries(LEVELS).filter(([k]) => k).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select><select class="input" id="cfS"><option value="">সব অবস্থা</option><option value="pub">পাবলিশড</option><option value="draft">ড্রাফট</option><option value="free">ফ্রি</option></select></div>` : ''}
    ${list.length ? `<div class="bk-admin">${list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((c) => `<div class="bk-row crow" data-q="${esc(`${c.title} ${c.subject || ''} ${c.teacher || ''}`.toLowerCase())}" data-l="${esc(c.level || '')}" data-st="${c.published ? 'pub' : 'draft'} ${priceNow(c) ? '' : 'free'}"><span class="c-thumb" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.cover ? '' : icon('video')}</span>
      <div class="grow"><b>${esc(c.title)}</b> ${c.demo ? '<span class="demo-tag">নমুনা</span> ' : ''}${c.published ? '<span class="chip ok">পাবলিশড</span>' : '<span class="chip">ড্রাফট</span>'}
      <br><span class="small muted">${[c.subject, LEVELS[c.level || ''], CTYPES[c.type || 'recorded'], `${toBn(c.lessonsCount || 0)}টি লেসন`, c.teacher].filter(Boolean).map(esc).join(' · ')}</span>
      <br><span class="small"><b>${priceNow(c) ? fmtTk(priceNow(c)) : 'ফ্রি'}</b> · এনরোল ${toBn(buyers(c.id))} জন · আয় ${fmtTk(earned(c.id))}</span>
      <span class="row crow-btns">${dueN[c.id] ? `<button class="btn small cj-due" data-a="join" data-id="${esc(c.id)}">🎓 যোগ বাকি ${toBn(dueN[c.id])}</button>` : ''}<button class="btn small" data-a="edit" data-id="${esc(c.id)}">${ic('edit')} এডিট</button><button class="btn small ghost" data-a="design" data-id="${esc(c.id)}">${ic('layers')} ল্যান্ডিং পেজ</button><button class="btn small ghost" data-a="students" data-id="${esc(c.id)}">${ic('users')} শিক্ষার্থী</button><button class="btn small ghost" data-a="qa" data-id="${esc(c.id)}">${ic('chat')} প্রশ্ন-উত্তর</button><button class="btn small ghost" data-a="stats" data-id="${esc(c.id)}">${ic('chart')} অ্যানালাইসিস</button><button class="btn small ghost" data-a="pub" data-id="${esc(c.id)}">${ic(c.published ? 'hide' : 'eye')} ${c.published ? 'পাবলিশ বন্ধ' : 'পাবলিশ'}</button>
        <details class="more"><summary class="btn small ghost">আরও ▾</summary><div class="more-menu">${[['subs', 'file', 'লিখিত খাতা দেখা'], ['reviews', 'star', 'রিভিউ'], ['notice', 'megaphone', 'শিক্ষার্থীদের ঘোষণা'], ['link', 'share', 'অ্যাডের লিংক'], ['copy', 'copy', 'কপি করে নতুন ব্যাচ'], ['del', 'trash', 'কোর্স মুছুন']].map(([k, i, n]) => `<button data-a="${k}" data-id="${esc(c.id)}" class="${k === 'del' ? 'danger' : ''}">${ic(i)} ${n}</button>`).join('')}</div></details></span></div></div>`).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('video')}</div>এখনো কোনো কোর্স নেই।</div>`}`;
  // one menu open at a time, closed by a tap anywhere else
  v.onclick = (e) => $$('details.more[open]', v).forEach((d) => { if (!d.contains(e.target)) d.open = false; });
  if ($('#cfQ', v)) {
    const sift = () => { const q = $('#cfQ', v).value.trim().toLowerCase(); const l = $('#cfL', v).value; const st = $('#cfS', v).value; $$('.crow', v).forEach((r) => { r.hidden = !((!q || r.dataset.q.includes(q)) && (!l || r.dataset.l === l) && (!st || r.dataset.st.split(' ').includes(st))); }); };
    $('#cfQ', v).oninput = sift; $('#cfL', v).onchange = sift; $('#cfS', v).onchange = sift;
  }
  $('#cNew', v).onclick = () => editCourse(null, list, reload, staff);
  if ($('#cRef', v)) $('#cRef', v).onclick = once($('#cRef', v), async () => {
    const cfg = await S().getAppSettings(); const flat = Math.max(0, Math.round(cfg.refReward ?? 30)); const share = Number(cfg.refPct) || 0;
    const reward = (r) => (share > 0 ? Math.floor((pays.filter((t) => t.ref === `course_${r.cid}` && t.uid === r.uid).reduce((a, t) => a - (t.amount || 0), 0) * share) / 100) : flat);
    let n = 0;
    for (const r of due) {
      const amt = reward(r);
      const cp = await S().getOne('coupons', r.code).catch(() => null);
      if (!cp || !cp.ref || cp.ref === r.uid || !amt) continue;
      try { await S().credit(cp.ref, amt, 'refer', 'রেফার পুরস্কার — বন্ধু কোর্সে ভর্তি হয়েছে', C.adminName(), { txId: `cref_${r.id}`, mark: { col: 'courseRefs', id: r.id, flag: 'paid', patch: { paid: true } } }); n++; S().notify(cp.ref, 'রেফার পুরস্কার', `বন্ধু তোমার কোডে কোর্সে ভর্তি হয়েছে — ৳${toBn(amt)} ওয়ালেটে যোগ হলো।`, '#/wallet').catch(() => {}); } catch (e) { toast(e.message, 'bad'); }
    }
    toast(`${toBn(n)} জনকে পুরস্কার পাঠানো হলো`, 'ok'); reload();
  });
  $('#cDemo', v).onclick = () => demoPanel(reload);
  $('#cMake', v).onclick = once($('#cMake', v), () => makeFromApp(C, reload));
  $$('[data-a]', v).forEach((b) => b.onclick = once(b, async () => {
    const c = list.find((x) => x.id === b.dataset.id); const a = b.dataset.a;
    const menu = b.closest('details'); if (menu) menu.open = false;
    if (a === 'join') return CJ.joinModal(S(), c, C.adminName ? C.adminName() : '', reload);
    if (a === 'edit') return editCourse(c, list, reload, staff);
    if (a === 'copy') return copyCourse(c, reload);
    if (a === 'link') return adLinks(c);
    if (a === 'students') return students(c);
    if (a === 'design') return import('./admin-landing.js').then((m) => m.editLanding(S(), c));
    if (a === 'qa') return questions(c);
    if (a === 'subs') return scripts(c);
    if (a === 'reviews') return reviews(c);
    if (a === 'notice') return notice(c);
    if (a === 'stats') return analytics(c);
    if (a === 'del') return removeCourse(c, buyers(c.id), list, reload);
    await S().setOne('courses', c.id, { published: !c.published }); return reload();
  }));
}

// who has this course: bought it, or bought a package that holds it
async function enrolled(c) {
  const wallets = await S().allWallets().catch(() => ({}));
  const keys = [c.id, ...(c.inBundles || [])].map((x) => `course_${x}`);
  return Object.entries(wallets).filter(([, w]) => w.paid && keys.some((k) => w.paid[k])).map(([u, w]) => ({ uid: u, at: Math.max(...keys.map((k) => w.paid[k] || 0)) }));
}

// ---------------- builder ----------------
async function editCourse(c, list, done, staff = []) {
  const [content, coupons] = c ? await Promise.all([S().getOne('courseContent', c.id).catch(() => null), S().list('courseCoupons', 'cid', c.id).catch(() => [])]) : [null, []];
  let secs = sectionsOf(content);
  await loadQuizDocs(S(), secs);
  if (!secs.length) secs = [{ t: 'অধ্যায় ১', lessons: [] }];
  const live = ((content && content.live) || []).map((x) => ({ ...x }));
  let cover = c ? c.cover || '' : ''; let photo = c ? c.teacherPhoto || '' : '';
  const d = c || {};
  const inp = (id, label, val, extra = '') => `<label class="field"><span>${label}</span><input id="${id}" value="${esc(val ?? '')}" ${extra}></label>`;
  const area = (id, label, val, rows = 3, ph = '') => `<label class="field"><span>${label}</span><textarea id="${id}" rows="${rows}" placeholder="${esc(ph)}">${esc(val ?? '')}</textarea></label>`;
  const md = modal(`<h2>${c ? 'কোর্স এডিট' : 'নতুন কোর্স'}</h2>
    <div class="seg ctabs">${[['info', 'মূল তথ্য'], ['sales', 'বিক্রি পাতা'], ['curr', 'অধ্যায় ও লেসন'], ['live', 'লাইভ ক্লাস'], ['price', 'দাম ও কুপন']].map(([k, n], i) => `<button type="button" data-t="${k}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div>
    <section data-p="info">
    <label class="field"><span>কোর্স কিনলে কয়দিন অ্যাপ সাবস্ক্রিপশন ফ্রি (০ = দেবেন না)</span><input id="kDays" type="number" min="0" max="365" value="${freeDays(d)}"></label>
      <div class="c-edit-top"><label class="drop c-drop"><input type="file" accept="image/*" id="kF" hidden><span id="kBox"></span></label>
        <div class="grow">${inp('kT', 'কোর্সের নাম *', d.title)}<div class="form-row">${inp('kS', 'বিষয়', d.subject, 'placeholder="যেমন: পদার্থবিজ্ঞান"')}<label class="field"><span>শ্রেণি</span><select id="kL">${opts(LEVELS, d.level || '')}</select></label></div></div></div>
      <div class="check-row" id="kAdm" ${d.level === 'admission' ? '' : 'hidden'}><span class="small">ভর্তির লক্ষ্য (খালি = সব):</span>${[['engineering', 'ইঞ্জিনিয়ারিং'], ['varsity', 'ভার্সিটি'], ['medical', 'মেডিকেল'], ['unitchange', 'বিভাগ পরিবর্তন']].map(([k, n]) => `<label class="check"><input type="checkbox" data-adm="${k}" ${(d.adm || []).includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      <div class="form-row3"><label class="field"><span>বিভাগ</span><select id="kG">${opts(GROUPS, d.group || '')}</select></label><label class="field"><span>ধরন</span><select id="kY">${opts(CTYPES, d.type || 'recorded')}</select></label>${inp('kB', 'ট্যাগ (যেমন: বেস্ট সেলার)', d.badge)}</div>
      <div class="form-row"><label class="field"><span>শিক্ষকের অ্যাকাউন্ট (আয়ের ভাগ ও নিজের কোর্স দেখা)</span><select id="kTid">${opts({ '': 'নেই', ...Object.fromEntries(staff.map((x) => [x.uid, x.name || x.uid])) }, d.teacherId || '')}</select></label>${inp('kSh', 'শিক্ষকের ভাগ (%)', d.share || '', 'type="number" min="0" max="100"')}</div>
      <div class="form-row">${inp('kN', 'শিক্ষকের নাম', d.teacher)}<label class="field"><span>শিক্ষকের ছবি</span><input type="file" accept="image/*" id="kPh"></label></div>
      ${area('kNb', 'শিক্ষকের পরিচিতি / যোগ্যতা', d.teacherBio, 2)}
      <div id="incBox">${list.filter((x) => x.id !== d.id && x.type !== 'bundle').map((x) => `<label class="check"><input type="checkbox" data-inc="${esc(x.id)}" ${(d.includes || []).includes(x.id) ? 'checked' : ''}> ${esc(x.title)} <span class="small muted">${fmtTk(priceNow(x))}</span></label>`).join('')}</div>
      <label class="check"><input type="checkbox" id="kGate" ${d.gate === 'quiz' ? 'checked' : ''}> আগের অধ্যায়ের পরীক্ষায় পাস (৪০%) না করলে পরের লেসন বন্ধ</label>
      <label class="check"><input type="checkbox" id="kCert" ${d.certificate === true ? 'checked' : ''}> সব লেসন শেষ করলে সার্টিফিকেট <small class="muted">(শুধু স্কিল কোর্সে — একাডেমিক ও ভর্তি কোর্সে সার্টিফিকেট হয় না)</small></label>
      <label class="check"><input type="checkbox" id="kSample" ${(d.sample || []).length ? 'checked' : ''}> ফ্রি মডেল টেস্ট পাতা (কোর্সের পরীক্ষাগুলো থেকে ১৫টি প্রশ্ন সবাই দিতে পারবে)</label>
      <label class="field"><span>সূত্র ও সারসংক্ষেপ শিট (শুধু ভর্তি ছাত্র, ঐচ্ছিক)</span><textarea id="kFo" rows="4">${esc((content && content.formula) || '')}</textarea></label>
      <label class="check"><input type="checkbox" id="kPub" ${d.published ? 'checked' : ''}> ছাত্রদের জন্য পাবলিশ করুন</label></section>
    <section data-p="sales" hidden>${inp('kTr', 'পরিচিতি (ট্রেলার) ভিডিও লিংক', d.trailer)}
      ${area('kW', 'যা শিখবে — প্রতি লাইনে একটা', (d.highlights || []).join('\n'))}${area('kFw', 'কাদের জন্য — প্রতি লাইনে একটা', (d.forWhom || []).join('\n'), 2)}${area('kRq', 'যা লাগবে — প্রতি লাইনে একটা', (d.requirements || []).join('\n'), 2)}
      ${area('kD', 'কোর্স সম্পর্কে', d.desc, 4)}${area('kR', 'ক্লাস রুটিন', d.routine, 3, 'শনি, সোম, বুধ — রাত ৮টা')}${inp('kRp', 'রুটিন / সিলেবাস PDF লিংক', d.routinePdf)}${inp('kGl', 'ব্যাচের গ্রুপ লিংক (শুধু ভর্তি ছাত্র দেখবে)', d.group_link)}
      ${area('kQ', 'সাধারণ প্রশ্ন — প্রতি লাইনে: প্রশ্ন | উত্তর', (d.faq || []).map((f) => `${f.q} | ${f.a}`).join('\n'), 3)}</section>
    <section data-p="curr" hidden><p class="small muted">প্রতিটা অধ্যায়ে লেসন যোগ করুন। লেসনের নামে চাপ দিলে ভিডিও, শিট, পরীক্ষা, লিখিত প্রশ্নের ঘর খোলে।</p><div id="secs"></div><button type="button" class="btn small ghost" id="addSec">${ic('plus')} নতুন অধ্যায়</button></section>
    <section data-p="live" hidden><p class="small muted">Zoom / Google Meet / YouTube Live লিংক দিন। ক্লাসের ১৫ মিনিট আগে ছাত্রের কাছে "ক্লাসে ঢোকো" বোতাম আসে। ক্লাস শেষে রেকর্ডিং লিংক বসালে সেটাই দেখাবে।</p><div id="lives"></div><button type="button" class="btn small ghost" id="addLive">${ic('plus')} লাইভ ক্লাস</button></section>
    <section data-p="price" hidden><div class="form-row">${inp('kP', 'দাম (৳, ০ = ফ্রি)', d.price || 0, 'type="number" min="0"')}${inp('kM', 'আগের দাম (কাটা দাম)', d.mrp || '', 'type="number" min="0"')}</div>
      <div class="form-row">${inp('kSp', 'অফার দাম (ঐচ্ছিক)', d.salePrice || '', 'type="number" min="1"')}${inp('kSu', 'অফার শেষ (কাউন্টডাউন দেখাবে)', dtv(d.saleUntil), 'type="datetime-local"')}</div>
      <h3>কুপন</h3>${area('kCp', 'প্রতি লাইনে: কোড | এই কোডে দাম | শেষ তারিখ (ঐচ্ছিক, 2027-01-31)', coupons.map((x) => `${x.id} | ${x.price}${x.until ? ` | ${dtv(x.until).slice(0, 10)}` : ''}`).join('\n'), 3, 'EID500 | 500')}</section>
    <div class="row-end sticky-save"><button class="btn" id="kGo">${ic('check')} সেভ</button></div>`, { wide: true });
  const q = (s) => $(s, md.el);
  q('#kL').addEventListener('change', () => { q('#kAdm').hidden = q('#kL').value !== 'admission'; });
  $$('[data-t]', md.el).forEach((b) => b.onclick = () => { $$('[data-t]', md.el).forEach((x) => x.classList.toggle('on', x === b)); $$('[data-p]', md.el).forEach((p) => { p.hidden = p.dataset.p !== b.dataset.t; }); });
  const drawInc = () => { q('#incBox').style.display = q('#kY').value === 'bundle' ? '' : 'none'; };
  q('#kY').onchange = drawInc; drawInc();
  const drawCv = () => { q('#kBox').innerHTML = cover ? `<img src="${esc(cover)}" alt=""><em>${ic('edit')} বদলান</em>` : `${icon('image')}<b>কভার</b><span class="small muted">ছবি দিন (১৬:৯)</span>`; };
  drawCv();
  q('#kF').onchange = async (e) => { try { cover = await compressImage(e.target.files[0], 800, 120000); drawCv(); } catch (er) { toast(er.message, 'bad'); } };
  q('#kPh').onchange = async (e) => { try { photo = await compressImage(e.target.files[0], 240, 30000); toast('ছবি নেওয়া হলো', 'ok'); } catch (er) { toast(er.message, 'bad'); } };

  const open = new Set();
  const move = (arr, i, by) => { const j = i + by; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  const drawSecs = () => {
    q('#secs').innerHTML = secs.map((s, i) => `<div class="sec-ed"><div class="row"><input class="input grow" data-st="${i}" value="${esc(s.t)}" placeholder="অধ্যায়ের নাম"><button type="button" class="btn small ghost" data-su="${i}">↑</button><button type="button" class="btn small ghost" data-sd="${i}">↓</button><button type="button" class="btn small ghost" data-sx="${i}">${ic('trash')}</button></div><label class="small muted">এই অধ্যায় খুলবে (ফাঁকা = এখনই) <input class="input" type="datetime-local" data-so="${i}" value="${dtv(s.open)}"></label>
      ${s.lessons.map((l, j) => { const k = `${i}.${j}`; return `<div class="les-ed"><div class="row"><button type="button" class="les-name grow" data-o="${esc(l.id)}">${open.has(l.id) ? '▾' : '▸'} ${esc(l.title || 'নতুন লেসন')} <small class="muted">${l.video ? '🎬' : ''}${l.pdf ? '📄' : ''}${(l.quiz || []).length ? `📝${toBn(l.quiz.length)}` : ''}${l.task ? '✍️' : ''}${l.free ? ' ফ্রি' : ''}</small></button><button type="button" class="btn small ghost" data-lu="${k}">↑</button><button type="button" class="btn small ghost" data-ld="${k}">↓</button><button type="button" class="btn small ghost" data-lx="${k}">${ic('trash')}</button></div>
        ${open.has(l.id) ? `<div class="les-body"><input class="input" data-k="${k}.title" value="${esc(l.title || '')}" placeholder="লেসনের নাম *">
          <input class="input" data-k="${k}.video" value="${esc(l.video || '')}" placeholder="ভিডিও লিংক (YouTube Unlisted / Drive)">
          <input class="input" data-k="${k}.pdf" value="${esc(l.pdf || '')}" placeholder="লেকচার শিট PDF লিংক (Drive)">
          <div class="form-row"><input class="input" type="number" min="0" data-k="${k}.dur" value="${l.dur || ''}" placeholder="দৈর্ঘ্য (মিনিট)"><label class="check"><input type="checkbox" data-k="${k}.free" ${l.free ? 'checked' : ''}> ফ্রি প্রিভিউ (লগইন ছাড়াই সবাই দেখবে: ভিডিও, শিট, প্রথম ১০টা প্রশ্ন)</label></div>
          <textarea class="input" rows="3" data-k="${k}.note" placeholder="লেসন নোট (ঐচ্ছিক)">${esc(l.note || '')}</textarea>
          <textarea class="input" rows="3" data-k="${k}.topics" placeholder="ভিডিওর সূচি (ঐচ্ছিক) — প্রতি লাইনে: 3:20 ভেক্টর যোগ">${esc(l.topics || '')}</textarea>
          ${(l.quiz || []).some((x) => x.h) ? `<div class="row-between card"><span>অ্যাপের প্রশ্নব্যাংক থেকে ${toBn(l.quiz.length)}টি MCQ</span><button type="button" class="btn small ghost" data-qx="${k}">প্রশ্নগুলো সরাও</button></div>` : `<textarea class="input" rows="6" data-k="${k}.quizRaw" placeholder="MCQ পরীক্ষা — প্রশ্নের মাঝে ফাঁকা লাইন:&#10;প্রশ্ন&#10;ক) ...&#10;খ) ...&#10;গ) ...&#10;ঘ) ...&#10;উত্তর: খ&#10;ব্যাখ্যা: ...&#10;(Excel থেকে সারি কপি করেও বসানো যায়)">${esc(l.quizRaw ?? quizText(l.quiz))}</textarea>`}
          <textarea class="input" rows="3" data-k="${k}.cards" placeholder="ফ্ল্যাশকার্ড (ঐচ্ছিক) — প্রতি লাইনে: প্রশ্ন | উত্তর">${esc(l.cards || '')}</textarea>
          <label class="small muted">লাইভ কুইজ: এই সময়ে সবাই একসাথে (ফাঁকা = যখন খুশি) <input class="input" type="datetime-local" data-k="${k}.liveAt" value="${dtv(l.liveAt)}"></label>
          <div class="row"><button type="button" class="btn small ghost" data-qw="${k}">${ic('upload')} Word ফাইল থেকে প্রশ্ন</button><span class="small muted">প্রশ্ন, ৪ অপশন, উত্তর, ব্যাখ্যা — ছবি ও সমীকরণসহ</span></div>
          <div class="form-row3"><label class="field"><span>সময় (মিনিট)</span><input class="input" type="number" min="1" data-k="${k}.qtime" value="${l.qtime || ''}" placeholder="যেমন ৬০"></label>
            <label class="field"><span>প্রতি প্রশ্নে নম্বর</span><input class="input" type="number" min="0.05" step="0.05" data-k="${k}.mark" value="${l.mark || 1}"></label>
            <label class="field"><span>প্রতি ভুলে কাটা (০ = কাটে না)</span><input class="input" type="number" min="0" step="0.05" data-k="${k}.neg" value="${l.neg || 0}"></label></div>
          <textarea class="input" rows="3" data-k="${k}.task" placeholder="লিখিত / সৃজনশীল প্রশ্ন (ছাত্র খাতার ছবি জমা দেবে)">${esc(l.task || '')}</textarea></div>` : ''}</div>`; }).join('')}
      <button type="button" class="btn small ghost" data-la="${i}">${ic('plus')} লেসন</button></div>`).join('');
    const at = (k) => k.split('.').map(Number);
    $$('[data-st]', md.el).forEach((x) => x.oninput = () => { secs[+x.dataset.st].t = x.value; });
    $$('[data-so]', md.el).forEach((x) => x.oninput = () => { secs[+x.dataset.so].open = dtt(x.value); });
    $$('[data-k]', md.el).forEach((x) => x.oninput = () => { const [i, j, f] = x.dataset.k.split('.'); const l = secs[+i].lessons[+j]; l[f] = f === 'free' ? x.checked : f === 'liveAt' ? dtt(x.value) : ['dur', 'qtime', 'neg', 'mark'].includes(f) ? +x.value || 0 : x.value; });
    const on = (attr, fn) => $$(`[data-${attr}]`, md.el).forEach((b) => b.onclick = () => { fn(b.dataset[attr]); drawSecs(); });
    // a Word file of MCQs (the same reader as the chapter upload): pictures and equations stay
    $$('[data-qw]', md.el).forEach((b) => b.onclick = () => {
      const [i, j] = at(b.dataset.qw); const l = secs[i].lessons[j];
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.docx';
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        b.disabled = true; b.textContent = 'পড়া হচ্ছে…';
        try {
          const { parseDocx } = await import('./docx-parser.js');
          const res = await parseDocx(await f.arrayBuffer());
          const got = res.questions.filter((x) => x.opts && x.opts.length === 4 && x.ans >= 0)
            .map((x) => ({ q: x.stem, ...(x.stim ? { s: x.stim } : {}), o: x.opts, a: x.ans, e: x.expl || '', h: 1 }));
          const miss = res.questions.length - got.length;
          if (!got.length) { toast('ফাইলে পড়ার মতো MCQ পাওয়া যায়নি', 'bad'); b.disabled = false; drawSecs(); return; }
          const add = (l.quiz || []).length && await confirmBox(`আগে ${toBn(l.quiz.length)}টি প্রশ্ন আছে। নতুন ${toBn(got.length)}টি কি সাথে যোগ হবে? ("না" দিলে আগেরগুলো বাদ দিয়ে নতুনগুলো বসবে)`, 'সাথে যোগ', 'বদলে দাও');
          l.quiz = add ? [...l.quiz, ...got] : got; delete l.quizRaw;
          if (!l.qtime) l.qtime = l.quiz.length;
          toast(`${toBn(got.length)}টি প্রশ্ন নেওয়া হয়েছে${miss ? ` · ${toBn(miss)}টি বাদ (উত্তর/অপশন পাওয়া যায়নি)` : ''} — সেভ চাপুন`, 'ok');
        } catch (e) { toast(`ফাইল পড়া যায়নি: ${e.message}`, 'bad'); }
        drawSecs();
      };
      inp.click();
    });
    on('qx', (k) => { const [i, j] = at(k); if (confirm('এই লেসনের সব প্রশ্ন সরাবেন?')) { secs[i].lessons[j].quiz = []; delete secs[i].lessons[j].quizRaw; } });
    on('o', (id) => (open.has(id) ? open.delete(id) : open.add(id)));
    on('su', (i) => move(secs, +i, -1)); on('sd', (i) => move(secs, +i, 1));
    on('sx', (i) => { if (!secs[+i].lessons.length || confirm('এই অধ্যায়ের সব লেসন মুছে যাবে। মুছবেন?')) secs.splice(+i, 1); });
    on('lu', (k) => { const [i, j] = at(k); move(secs[i].lessons, j, -1); }); on('ld', (k) => { const [i, j] = at(k); move(secs[i].lessons, j, 1); });
    on('lx', (k) => { const [i, j] = at(k); if (confirm('লেসনটি মুছবেন?')) secs[i].lessons.splice(j, 1); });
    on('la', (i) => { const l = { id: uid6(), title: '' }; secs[+i].lessons.push(l); open.add(l.id); });
  };
  drawSecs();
  q('#addSec').onclick = () => { secs.push({ t: `অধ্যায় ${toBn(secs.length + 1)}`, lessons: [] }); drawSecs(); };
  const drawLive = () => {
    q('#lives').innerHTML = live.map((l, i) => `<div class="sec-ed"><div class="row"><input class="input grow" data-v="${i}.title" value="${esc(l.title || '')}" placeholder="ক্লাসের বিষয়"><button type="button" class="btn small ghost" data-vx="${i}">${ic('trash')}</button></div><input class="input" type="datetime-local" data-v="${i}.at" value="${dtv(l.at)}"><input class="input" data-v="${i}.link" value="${esc(l.link || '')}" placeholder="ক্লাসে ঢোকার লিংক"><input class="input" data-v="${i}.rec" value="${esc(l.rec || '')}" placeholder="রেকর্ডিং লিংক (ক্লাসের পরে)"></div>`).join('') || '<p class="muted small">কোনো লাইভ ক্লাস নেই।</p>';
    $$('[data-v]', md.el).forEach((x) => x.oninput = () => { const [i, f] = x.dataset.v.split('.'); live[+i][f] = f === 'at' ? dtt(x.value) : x.value.trim(); });
    $$('[data-vx]', md.el).forEach((b) => b.onclick = () => { live.splice(+b.dataset.vx, 1); drawLive(); });
  };
  drawLive();
  q('#addLive').onclick = () => { live.push({ title: '', at: 0, link: '', rec: '' }); drawLive(); };

  q('#kGo').onclick = once(q('#kGo'), async () => {
    const val = (s) => q(s).value.trim();
    const title = val('#kT');
    if (!title) return toast('কোর্সের নাম দিন', 'bad');
    const bad = [];
    const out = secs.map((s) => ({ t: s.t.trim(), ...(s.open ? { open: s.open } : {}), lessons: s.lessons.filter((l) => (l.title || '').trim()).map((l) => {
      const { quizRaw, ...x } = l;
      if (quizRaw !== undefined) { const p = parseQuiz(quizRaw); if (p.bad.length) bad.push(`${l.title}: ${p.bad[0]}`); x.quiz = p.list; }
      return { ...x, title: x.title.trim() };
    }) })).filter((s) => s.lessons.length);
    if (bad.length) return toast(`প্রশ্নের ফরম্যাট ঠিক নেই — ${bad[0]}`, 'bad');
    const id = c ? c.id : S().newId('courses');
    const type = val('#kY');
    const includes = type === 'bundle' ? $$('[data-inc]', md.el).filter((x) => x.checked).map((x) => x.dataset.inc) : [];
    const price = Math.max(0, Math.round(+val('#kP') || 0));
    const sp = Math.max(0, Math.round(+val('#kSp') || 0));
    const cps = lines(val('#kCp')).map((l) => l.split('|').map((x) => x.trim())).map(([code, p, until]) => ({ code: couponId(code), price: Math.round(+p), until: until ? dtt(`${until}T23:59`) || 0 : 0 })).filter((x) => x.code && x.price >= 0 && x.price < price);
    const all = flat(out);
    const data = { adm: val('#kL') === 'admission' ? [...md.el.querySelectorAll('[data-adm]')].filter((x) => x.checked).map((x) => x.dataset.adm) : [], title, subject: val('#kS'), level: val('#kL'), group: val('#kG'), type, badge: val('#kB'), teacher: val('#kN'), teacherBio: val('#kNb'), teacherPhoto: photo, cover, certificate: q('#kCert').checked, gate: q('#kGate').checked ? 'quiz' : '', published: q('#kPub').checked,
      trailer: val('#kTr'), highlights: lines(val('#kW')), forWhom: lines(val('#kFw')), requirements: lines(val('#kRq')), desc: val('#kD'), routine: val('#kR'), routinePdf: val('#kRp'), group_link: val('#kGl'),
      faq: lines(val('#kQ')).map((l) => l.split('|')).filter((x) => x.length > 1).map(([a, ...b]) => ({ q: a.trim(), a: b.join('|').trim() })),
      price, mrp: Math.max(0, Math.round(+val('#kM') || 0)), salePrice: sp < price ? sp : 0, saleUntil: dtt(val('#kSu')), includes, inBundles: d.inBundles || [],
      teacherId: val('#kTid'), share: Math.max(0, Math.min(100, +val('#kSh') || 0)),
      sample: q('#kSample').checked ? all.flatMap((l) => l.quiz || []).sort(() => Math.random() - 0.5).slice(0, 15) : [],
      subDays: Math.max(0, Math.min(365, Math.round(+val('#kDays') || 0))), outline: publicOutline(out), lessonsCount: all.length, hours: Math.round(all.reduce((a, l) => a + (l.dur || 0), 0) / 6) / 10, ...(c ? {} : { createdAt: Date.now() }) };
    const ckeys = [id, ...(d.inBundles || [])].map((x) => `course_${x}`);
    const extra = splitQuizDocs(id, out, ckeys); // after the outline and sample above were made from the full sets
    try {
      for (const x of extra) await S().setOne('courseContent', x.id, x.data, false);
      await S().setOne('courseContent', id, { sections: out, formula: val('#kFo'), live: live.filter((l) => l.title && l.at), keys: ckeys }, false);
      await S().setOne('courses', id, data);
      // a package opens the courses inside it
      for (const x of list) {
        if (x.id === id) continue;
        const inNow = includes.includes(x.id); const inWas = (x.inBundles || []).includes(id);
        if (inNow === inWas) continue;
        const inB = inNow ? [...(x.inBundles || []), id] : x.inBundles.filter((b) => b !== id);
        await S().setOne('courses', x.id, { inBundles: inB });
        await S().setOne('courseContent', x.id, { keys: [x.id, ...inB].map((k) => `course_${k}`) });
      }
      for (const old of coupons) if (!cps.some((x) => x.code === old.id)) await S().delOne('courseCoupons', old.id);
      for (const x of cps) await S().setOne('courseCoupons', x.code, { cid: id, price: x.price, until: x.until }, false);
      // tell the enrolled students about a newly added live class
      const fresh = live.filter((l) => l.title && l.at > Date.now() && !((content && content.live) || []).some((o) => o.at === l.at && o.title === l.title));
      if (c && fresh.length) { const who = (await enrolled({ ...c, ...data })).map((x) => x.uid); if (who.length) await S().notifyMany(who, `লাইভ ক্লাস: ${fresh[0].title}`, `${title} — ${fmtDate(fresh[0].at)}`, `#/course/${id}`); }
      toast('সেভ হয়েছে', 'ok'); md.close(); done();
    } catch (e) { toast(e.message, 'bad'); }
  });
}

// ---------------- students of a course ----------------
async function students(c) {
  const md = modal(`<h2>👥 ${esc(c.title)}</h2><div id="st"><div class="spinner"></div></div><div id="stb"></div>`, { wide: true });
  const draw = async () => {
    const [who, users, progs] = await Promise.all([enrolled(c), S().listStudents().catch(() => []), S().list('courseProgress', 'cid', c.id).catch(() => [])]);
    const U = Object.fromEntries(users.map((u) => [u.uid, u]));
    const P = Object.fromEntries(progs.map((p) => [p.uid, p]));
    const rows = who.sort((a, b) => b.at - a.at).map((x) => { const u = U[x.uid] || {}; const p = P[x.uid] || {}; const n = Object.keys(p.done || {}).length; const qz = Object.values(p.quiz || {});
      return { uid: x.uid, at: x.at, name: u.name || p.name || x.uid.slice(0, 6), phone: u.phone || '', pct: c.lessonsCount ? Math.round((n / c.lessonsCount) * 100) : 0, quiz: qz.length ? Math.round((qz.reduce((a, r) => a + r.s / r.n, 0) / qz.length) * 100) : null, last: p.at || 0, own: true }; });
    $('#st', md.el).innerHTML = `<div class="kpi-mini"><span>শিক্ষার্থী <b>${toBn(rows.length)}</b></span><span>গড় প্রোগ্রেস <b>${toBn(rows.length ? Math.round(rows.reduce((a, r) => a + r.pct, 0) / rows.length) : 0)}%</b></span><span>শেষ করেছে <b>${toBn(rows.filter((r) => r.pct >= 100).length)}</b></span></div>
      <div class="row"><input class="input grow" id="ph" placeholder="মোবাইল নম্বর দিয়ে ভর্তি করান (01XXXXXXXXX)"><button class="btn" id="add">ভর্তি</button><button class="btn ghost" id="csv">${ic('download')} CSV</button></div>
      <div class="tbl-wrap"><table class="tbl"><tr><th>নাম</th><th>মোবাইল</th><th>ভর্তি</th><th>প্রোগ্রেস</th><th>পরীক্ষা গড়</th><th>শেষ পড়েছে</th><th></th></tr>${rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.phone)}</td><td>${fmtDate(r.at)}</td><td>${toBn(r.pct)}%</td><td>${r.quiz === null ? '—' : `${toBn(r.quiz)}%`}</td><td>${r.last ? fmtDate(r.last) : '—'}</td><td>${r.phone ? `<a class="btn small ghost" target="_blank" rel="noopener" href="${wa(r.phone, `${r.name}, “${c.title}” কোর্সে তোমার প্রোগ্রেস ${r.pct}%। আজ একটা লেসন দেখে ফেলো! ${location.origin}${location.pathname.replace('admin.html', '')}#/course/${c.id}`)}">WhatsApp</a>` : ''} <button class="btn small ghost" data-rm="${esc(r.uid)}">বাদ</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">এখনো কেউ নেই।</td></tr>'}</table></div>`;
    $('#add', md.el).onclick = once($('#add', md.el), async () => {
      const ph = normalizePhone($('#ph', md.el).value);
      if (!ph) return toast('সঠিক মোবাইল নম্বর দিন', 'bad');
      const rec = await S().getOne('phones', ph).catch(() => null);
      const f = rec && rec.uid ? [{ uid: rec.uid }] : await S().findStudent(ph).catch(() => []);
      if (!f.length) return toast('এই নম্বরে কোনো অ্যাকাউন্ট নেই', 'bad');
      const had = (await enrolled(c)).some((x) => x.uid === f[0].uid);
      await S().grantCourse(f[0].uid, `course_${c.id}`, true);
      if (!had && freeDays(c) && priceNow(c)) await S().addPlanDays(f[0].uid, freeDays(c)).catch(() => {});
      S().notify(f[0].uid, 'কোর্সে ভর্তি', `“${c.title}” খুলে দেওয়া হয়েছে।`, `#/course/${c.id}`).catch(() => {});
      toast('ভর্তি হলো', 'ok'); draw();
    });
    $$('[data-rm]', md.el).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox('এই শিক্ষার্থীর কোর্স বন্ধ করবেন? (টাকা ফেরত দিতে হলে ওয়ালেট থেকে আলাদা করে দিন)', 'বন্ধ করুন'))) return; await S().grantCourse(b.dataset.rm, `course_${c.id}`, false); draw(); }));
    import('./admin-coursejoin.js').then((m) => m.renderCourseOrders($('#stb', md.el), S(), c, C.adminName ? C.adminName() : '', draw));
    $('#csv', md.el).onclick = () => import('./admin-tools.js').then((m) => m.downloadCSV(`students-${c.id}.csv`, ['name', 'phone', 'enrolled', 'progress %', 'quiz %'], rows.map((r) => [r.name, r.phone, new Date(r.at).toISOString().slice(0, 10), r.pct, r.quiz ?? ''])));
  };
  draw();
}

// ---------------- questions, written scripts, reviews, notice ----------------
async function questions(c) {
  const md = modal(`<h2>প্রশ্ন-উত্তর — ${esc(c.title)}</h2><div id="qs"><div class="spinner"></div></div>`, { wide: true });
  const draw = async () => {
    const list = (await S().list('courseQA', 'cid', c.id).catch(() => [])).sort((a, b) => (a.a ? 1 : 0) - (b.a ? 1 : 0) || b.at - a.at);
    $('#qs', md.el).innerHTML = list.map((x) => `<div class="card qa"><p><b>${esc(x.name)}</b> <span class="small muted">${esc(x.lt || '')} · ${fmtDate(x.at)}</span> ${x.resolved ? '<span class="chip ok">সমাধান</span>' : '<span class="chip warn">বাকি</span>'}</p><p class="pre">${esc(x.q)}</p>${x.img ? `<img class="qa-img" src="${esc(x.img)}" alt="">` : ''}<textarea class="input" rows="2" data-a="${esc(x.id)}" placeholder="উত্তর লিখুন">${esc(x.a || '')}</textarea><div class="row-end"><button class="btn small ghost" data-del="${esc(x.id)}">${ic('trash')}</button><button class="btn small" data-go="${esc(x.id)}">উত্তর দিন</button></div></div>`).join('') || '<p class="muted">কোনো প্রশ্ন নেই।</p>';
    $$('[data-go]', md.el).forEach((b) => b.onclick = once(b, async () => { const x = list.find((y) => y.id === b.dataset.go); const a = $(`[data-a="${b.dataset.go}"]`, md.el).value.trim(); if (!a) return toast('উত্তর লিখুন', 'bad'); await S().setOne('courseQA', x.id, { a, aBy: C.adminName(), aAt: Date.now(), resolved: true }); S().notify(x.uid, 'তোমার প্রশ্নের উত্তর এসেছে', `${c.title} — ${x.lt || ''}`, `#/course/${c.id}/${x.lid}`).catch(() => {}); draw(); }));
    $$('[data-del]', md.el).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox('প্রশ্নটা মুছবেন?', 'মুছুন'))) return; await S().delOne('courseQA', b.dataset.del); draw(); }));
  };
  draw();
}

async function scripts(c) {
  const md = modal(`<h2>লিখিত খাতা — ${esc(c.title)}</h2><div id="sc"><div class="spinner"></div></div>`, { wide: true });
  const draw = async () => {
    const list = (await S().list('courseSubs', 'cid', c.id).catch(() => [])).sort((a, b) => (a.checked ? 1 : 0) - (b.checked ? 1 : 0) || a.at - b.at);
    $('#sc', md.el).innerHTML = list.map((x, i) => `<div class="card row-between"><div><b>${esc(x.name)}</b><br><span class="small muted">${esc(x.lt || '')} · ${fmtDate(x.at)} · ${toBn((x.imgs || []).length)} পাতা</span></div>${x.checked ? `<span class="chip ok">${toBn(x.marks)}/${toBn(x.outOf)}</span>` : '<span class="chip warn">দেখা বাকি</span>'}<button class="btn small" data-s="${i}">খাতা দেখুন</button></div>`).join('') || '<p class="muted">কোনো খাতা জমা পড়েনি।</p>';
    $$('[data-s]', md.el).forEach((b) => b.onclick = () => checkScript(c, list[+b.dataset.s], draw));
  };
  draw();
}
// mark on the page itself with a red pen (finger or mouse), give marks and a comment
function checkScript(c, x, done) {
  const md = modal(`<h2>${esc(x.name)} — ${esc(x.lt || '')}</h2>${x.text ? `<p class="pre card">${esc(x.text)}</p>` : ''}<p class="small muted">ছবির উপর আঙুল/মাউস টেনে লাল কালিতে দাগ দিন।</p>
    ${((x.imgs || []).length ? x.imgs : x.marked || []).map((_, i) => `<canvas class="mark-cv" data-i="${i}"></canvas><button type="button" class="btn small ghost" data-clr="${i}">দাগ মুছুন</button>`).join('')}
    <div class="form-row"><label class="field"><span>পেয়েছে</span><input id="mk" type="number" step="0.5" min="0" value="${x.marks ?? ''}"></label><label class="field"><span>পূর্ণমান</span><input id="of" type="number" min="1" value="${x.outOf || 10}"></label></div>
    <label class="field"><span>মন্তব্য</span><textarea id="fb" rows="3">${esc(x.fb || '')}</textarea></label><div class="row-end"><button class="btn" id="go">${ic('check')} ফল পাবলিশ</button></div>`, { wide: true });
  const touched = new Set();
  const pages = (x.imgs || []).length ? x.imgs : x.marked || [];
  const load = (cv, src) => { const im = new Image(); im.onload = () => { cv.width = im.width; cv.height = im.height; cv.getContext('2d').drawImage(im, 0, 0); }; im.src = src; };
  $$('.mark-cv', md.el).forEach((cv) => {
    const i = +cv.dataset.i; load(cv, pages[i]);
    let down = false;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * cv.width) / r.width, ((e.clientY - r.top) * cv.height) / r.height]; };
    cv.onpointerdown = (e) => { down = true; touched.add(i); const g = cv.getContext('2d'); g.strokeStyle = '#e11d48'; g.lineWidth = Math.max(3, cv.width / 250); g.lineCap = 'round'; g.beginPath(); g.moveTo(...pt(e)); };
    cv.onpointermove = (e) => { if (!down) return; const g = cv.getContext('2d'); g.lineTo(...pt(e)); g.stroke(); };
    cv.onpointerup = cv.onpointerleave = () => { down = false; };
  });
  $$('[data-clr]', md.el).forEach((b) => b.onclick = () => { const i = +b.dataset.clr; touched.delete(i); load($(`.mark-cv[data-i="${i}"]`, md.el), pages[i]); });
  $('#go', md.el).onclick = once($('#go', md.el), async () => {
    const marks = +$('#mk', md.el).value; const outOf = +$('#of', md.el).value;
    if ($('#mk', md.el).value === '' || !(outOf > 0) || marks < 0 || marks > outOf) return toast('নম্বর ঠিকভাবে দিন', 'bad');
    // the marked copy replaces the plain one only if the pen was used (the record stays under 1 MB)
    const marked = pages.map((src, i) => (touched.has(i) ? $(`.mark-cv[data-i="${i}"]`, md.el).toDataURL('image/jpeg', 0.55) : src));
    const changed = touched.size > 0;
    try {
      await S().setOne('courseSubs', x.id, { marks, outOf, fb: $('#fb', md.el).value.trim(), checked: true, checkedBy: C.adminName(), ...(changed ? { marked, imgs: [] } : {}) });
      S().notify(x.uid, `খাতা দেখা হয়েছে: ${marks}/${outOf}`, `${c.title} — ${x.lt || ''}`, `#/course/${c.id}/${x.lid}`).catch(() => {});
      toast('ফল পাঠানো হলো', 'ok'); md.close(); done();
    } catch (e) { toast(e.message, 'bad'); }
  });
}

async function reviews(c) {
  const md = modal(`<h2>রিভিউ — ${esc(c.title)}</h2><div id="rv"><div class="spinner"></div></div>`, { wide: true });
  const draw = async () => {
    const list = (await S().list('courseReviews', 'cid', c.id).catch(() => [])).sort((a, b) => b.at - a.at);
    $('#rv', md.el).innerHTML = list.map((r) => `<div class="card row-between"><div><b>${esc(r.name)}</b> ${'★'.repeat(r.stars)}<br><span class="small">${esc(r.text || '')}</span></div><button class="btn small ghost" data-h="${esc(r.id)}">${r.hidden ? 'দেখান' : 'লুকান'}</button></div>`).join('') || '<p class="muted">কোনো রিভিউ নেই।</p>';
    $$('[data-h]', md.el).forEach((b) => b.onclick = once(b, async () => { const r = list.find((y) => y.id === b.dataset.h); await S().setOne('courseReviews', r.id, { hidden: !r.hidden }); draw(); }));
  };
  draw();
}

function notice(c) {
  const md = modal(`<h2>📢 ${esc(c.title)} — শিক্ষার্থীদের ঘোষণা</h2><label class="field"><span>শিরোনাম</span><input id="nt" maxlength="80"></label><label class="field"><span>মেসেজ</span><textarea id="nb" rows="3" maxlength="300"></textarea></label><div class="row-end"><button class="btn" id="ng">${ic('send')} পাঠান</button></div>`);
  $('#ng', md.el).onclick = once($('#ng', md.el), async () => {
    const t = $('#nt', md.el).value.trim();
    if (!t) return toast('শিরোনাম দিন', 'bad');
    const who = (await enrolled(c)).map((x) => x.uid);
    if (!who.length) return toast('এই কোর্সে এখনো কেউ নেই', 'bad');
    await S().notifyMany(who, t, $('#nb', md.el).value.trim(), `#/course/${c.id}`);
    toast(`${toBn(who.length)} জনকে পাঠানো হলো`, 'ok'); md.close();
  });
}

// ---------------- what is working: lesson drop-off, hardest questions, quiet students ----------------
async function analytics(c) {
  const md = modal(`<h2>📊 ${esc(c.title)}</h2><div id="an"><div class="spinner"></div></div>`, { wide: true });
  const [who, progs, content] = await Promise.all([enrolled(c), S().list('courseProgress', 'cid', c.id).catch(() => []), S().getOne('courseContent', c.id).catch(() => null)]);
  const secs = sectionsOf(content); const all = flat(secs);
  const P = progs.filter((p) => who.some((w) => w.uid === p.uid));
  const n = Math.max(1, who.length);
  const quiet = who.filter((w) => { const p = P.find((x) => x.uid === w.uid); return Date.now() - ((p && p.at) || w.at) > 7 * 86400000; }).map((w) => w.uid);
  const hard = all.flatMap((l) => (l.quiz || []).map((q) => { const k = qKey(l.id, q); return { q, l, n: P.filter((p) => p.wrong && p.wrong[k]).length }; })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 8);
  $('#an', md.el).innerHTML = `<div class="kpi-mini"><span>ভর্তি <b>${toBn(who.length)}</b></span><span>শুরু করেছে <b>${toBn(P.length)}</b></span><span>৭ দিন আসেনি <b>${toBn(quiet.length)}</b></span></div>
    ${quiet.length ? `<div class="card row-between"><span>${toBn(quiet.length)} জন এক সপ্তাহ ধরে পড়েনি।</span><button class="btn small" id="nudge">মনে করিয়ে দিন</button></div>` : ''}
    ${((content && content.live) || []).length ? `<div class="card"><h3>লাইভ ক্লাসে হাজিরা</h3>${content.live.map((l) => `<div class="row-between qrow"><span>${esc(l.title)} <small class="muted">${fmtDate(l.at)}</small></span><b>${toBn(P.filter((p) => p.att && p.att[l.at]).length)}/${toBn(who.length)}</b></div>`).join('')}<p class="small muted">"ক্লাসে ঢোকো" বোতাম যারা চেপেছে।</p></div>` : ''}
    <div class="card"><h3>কোন লেসনে কতজন পৌঁছেছে</h3>${all.map((l) => { const pc = Math.round((P.filter((p) => p.done && p.done[l.id]).length / n) * 100); return `<div class="in-fun"><div class="row-between"><span class="small">${esc(l.title)}</span><b class="small">${toBn(pc)}%</b></div><i><em style="width:${pc}%"></em></i></div>`; }).join('') || '<p class="muted">লেসন নেই।</p>'}</div>
    <div class="card"><h3>যে প্রশ্নে সবচেয়ে বেশি ভুল</h3>${hard.map((x) => `<div class="qrow"><div class="small">${qText(x.q)}</div><span class="chip bad">${toBn(x.n)} জন ভুল</span> <span class="small muted">${esc(x.l.title)}</span></div>`).join('') || '<p class="muted small">এখনো তথ্য নেই।</p>'}</div>`;
  if ($('#nudge', md.el)) $('#nudge', md.el).onclick = once($('#nudge', md.el), async () => { await S().notifyMany(quiet, 'তোমার কোর্স অপেক্ষা করছে', `${c.title} — আজ একটা লেসন দেখে ফেলো!`, `#/course/${c.id}`); toast('পাঠানো হয়েছে', 'ok'); });
}
async function removeCourse(c, sold, list, done) {
  if (sold > 0) return toast('এই কোর্স কেউ কিনেছে — মোছা যাবে না, "পাবলিশ বন্ধ" করুন', 'bad');
  if (!(await confirmBox(`<b>${esc(c.title)}</b> কোর্সটা পুরোপুরি মুছে ফেলবেন?`, 'মুছুন'))) return null;
  for (const x of list.filter((y) => (y.inBundles || []).includes(c.id))) {
    const inB = x.inBundles.filter((b) => b !== c.id);
    await S().setOne('courses', x.id, { inBundles: inB });
    await S().setOne('courseContent', x.id, { keys: [x.id, ...inB].map((k) => `course_${k}`) });
  }
  for (const x of await S().list('courseCoupons', 'cid', c.id).catch(() => [])) await S().delOne('courseCoupons', x.id).catch(() => {});
  await S().delOne('courseContent', c.id).catch(() => {});
  await S().delOne('courseLanding', c.id).catch(() => {});
  await S().delOne('courses', c.id);
  toast('মুছে ফেলা হলো', 'ok'); return done();
}

const wa = (phone, text) => `https://wa.me/88${String(phone).replace(/^\+?88/, '')}?text=${encodeURIComponent(text)}`;
// a new batch: the same lessons and questions, without the old dates, students and codes
async function copyCourse(c, done) {
  if (!(await confirmBox(`<b>${esc(c.title)}</b> — নতুন ব্যাচের জন্য কপি করবেন? (ড্রাফট থাকবে)`, 'কপি করুন'))) return null;
  const content = await S().getOne('courseContent', c.id).catch(() => null);
  const id = S().newId('courses');
  const secs = sectionsOf(content).map((s) => ({ t: s.t, lessons: s.lessons.map(({ liveAt, ...l }) => l) }));
  const { id: _old, updatedAt, ...data } = c;
  await S().setOne('courseContent', id, { sections: secs, live: [], formula: (content && content.formula) || '', keys: [`course_${id}`] }, false);
  await S().setOne('courses', id, { ...data, title: `${c.title} (নতুন ব্যাচ)`, published: false, includes: c.includes || [], inBundles: [], salePrice: 0, saleUntil: 0, outline: publicOutline(secs), createdAt: Date.now() });
  toast('কপি হয়েছে — "এডিট" থেকে তারিখ ঠিক করে পাবলিশ করুন', 'ok'); return done();
}
function adLinks(c) {
  const base = `${location.origin}${location.pathname.replace('admin.html', '')}`;
  const rows = [['অ্যাডের ল্যান্ডিং পেজ', `${base}#/cl/${c.id}`], ...((c.sample || []).length ? [['ফ্রি মডেল টেস্ট পেজ', `${base}#/free/${c.id}`]] : []), ['কোর্সের পাতা', `${base}#/course/${c.id}`]];
  const md = modal(`<h2>🔗 ${esc(c.title)}</h2>${c.published ? '' : '<p class="bad-text">আগে কোর্সটা পাবলিশ করুন — নইলে লিংকে কিছু দেখাবে না।</p>'}${rows.map(([n, u], i) => `<label class="field"><span>${n}</span><div class="row"><input class="input grow" readonly value="${esc(u)}"><button class="btn small" data-cp="${i}">কপি</button></div></label>`).join('')}<p class="small muted">Facebook অ্যাডে ল্যান্ডিং বা ফ্রি টেস্টের লিংক দিন। যারা নম্বর দেবে, তারা "বই ও অর্ডার → বাল্ক রিকোয়েস্ট"-এ আসবে।</p>`);
  $$('[data-cp]', md.el).forEach((b) => b.onclick = async () => { try { await navigator.clipboard.writeText(rows[+b.dataset.cp][1]); toast('কপি হয়েছে', 'ok'); } catch { toast('লিংকটা হাতে কপি করুন', 'bad'); } });
}
