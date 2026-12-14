// Admin & teachers: build a course (info, sales page, sections and lessons, live classes) and run
// it (students and progress, questions, written scripts, reviews, coupons, notices, income).
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, fmtDate, compressImage } from './ui.js';
import { LEVELS, GROUPS, CTYPES, sectionsOf, publicOutline, flat, parseQuiz, quizText, priceNow, couponId } from './course-data.js';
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
  const sold = list.reduce((a, c) => a + buyers(c.id) * (c.price || 0), 0);
  const reload = () => renderCourses(v, C);
  v.innerHTML = `<div class="kpi-mini"><span>কোর্স <b>${toBn(list.length)}</b></span><span>প্রকাশিত <b>${toBn(list.filter((c) => c.published).length)}</b></span><span>মোট এনরোলমেন্ট <b>${toBn(list.reduce((a, c) => a + buyers(c.id), 0))}</b></span><span>আয় (আনুমানিক) <b>${fmtTk(sold)}</b></span></div>
    <div class="row-between" style="margin:0 2px 12px"><p class="muted small" style="flex:1;min-width:220px">"এডিট"-এ কোর্সের সব তথ্য, অধ্যায়-লেসন, পরীক্ষা, লাইভ ক্লাস ও কুপন। বাকি বোতামে শিক্ষার্থী, প্রশ্নোত্তর, খাতা দেখা আর ঘোষণা।</p><span class="row"><button class="btn ghost" id="cDemo">${ic('sparkle')} নমুনা ডেটা</button><button class="btn ghost" id="cMake">✨ অ্যাপের বিষয় থেকে সাজাও</button><button class="btn" id="cNew">${ic('plus')} নতুন কোর্স</button></span></div>
    ${list.length ? `<div class="bk-admin">${list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((c) => `<div class="bk-row crow"><span class="c-thumb" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : ''}">${c.cover ? '' : icon('video')}</span>
      <div class="grow"><b>${esc(c.title)}</b> ${c.demo ? '<span class="demo-tag">নমুনা</span> ' : ''}${c.published ? '<span class="chip ok">প্রকাশিত</span>' : '<span class="chip">খসড়া</span>'}
      <br><span class="small muted">${[c.subject, LEVELS[c.level || ''], CTYPES[c.type || 'recorded'], `${toBn(c.lessonsCount || 0)}টি লেসন`, c.teacher].filter(Boolean).map(esc).join(' · ')}</span>
      <br><span class="small"><b>${priceNow(c) ? fmtTk(priceNow(c)) : 'ফ্রি'}</b> · এনরোল ${toBn(buyers(c.id))} জন</span>
      <span class="row crow-btns"><button class="btn small" data-a="edit" data-id="${esc(c.id)}">${ic('edit')} এডিট</button><button class="btn small ghost" data-a="students" data-id="${esc(c.id)}">👥 শিক্ষার্থী</button><button class="btn small ghost" data-a="qa" data-id="${esc(c.id)}">💬 প্রশ্নোত্তর</button><button class="btn small ghost" data-a="subs" data-id="${esc(c.id)}">✍️ খাতা</button><button class="btn small ghost" data-a="reviews" data-id="${esc(c.id)}">⭐ রিভিউ</button><button class="btn small ghost" data-a="notice" data-id="${esc(c.id)}">📢 ঘোষণা</button><button class="btn small ghost" data-a="stats" data-id="${esc(c.id)}">📊 বিশ্লেষণ</button><button class="btn small ghost" data-a="del" data-id="${esc(c.id)}">${ic('trash')}</button><button class="btn small ghost" data-a="pub" data-id="${esc(c.id)}">${c.published ? 'প্রকাশ বন্ধ' : 'প্রকাশ'}</button></span></div></div>`).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('video')}</div>এখনো কোনো কোর্স নেই।</div>`}`;
  $('#cNew', v).onclick = () => editCourse(null, list, reload);
  $('#cDemo', v).onclick = () => demoPanel(reload);
  $('#cMake', v).onclick = once($('#cMake', v), () => makeFromApp(C, reload));
  $$('[data-a]', v).forEach((b) => b.onclick = once(b, async () => {
    const c = list.find((x) => x.id === b.dataset.id); const a = b.dataset.a;
    if (a === 'edit') return editCourse(c, list, reload);
    if (a === 'students') return students(c);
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
async function editCourse(c, list, done) {
  const [content, coupons] = c ? await Promise.all([S().getOne('courseContent', c.id).catch(() => null), S().list('courseCoupons', 'cid', c.id).catch(() => [])]) : [null, []];
  let secs = sectionsOf(content);
  if (!secs.length) secs = [{ t: 'অধ্যায় ১', lessons: [] }];
  const live = ((content && content.live) || []).map((x) => ({ ...x }));
  let cover = c ? c.cover || '' : ''; let photo = c ? c.teacherPhoto || '' : '';
  const d = c || {};
  const inp = (id, label, val, extra = '') => `<label class="field"><span>${label}</span><input id="${id}" value="${esc(val ?? '')}" ${extra}></label>`;
  const area = (id, label, val, rows = 3, ph = '') => `<label class="field"><span>${label}</span><textarea id="${id}" rows="${rows}" placeholder="${esc(ph)}">${esc(val ?? '')}</textarea></label>`;
  const md = modal(`<h2>${c ? 'কোর্স এডিট' : 'নতুন কোর্স'}</h2>
    <div class="seg ctabs">${[['info', 'মূল তথ্য'], ['sales', 'বিক্রয় পাতা'], ['curr', 'অধ্যায় ও লেসন'], ['live', 'লাইভ ক্লাস'], ['price', 'দাম ও কুপন']].map(([k, n], i) => `<button type="button" data-t="${k}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div>
    <section data-p="info">
      <div class="c-edit-top"><label class="drop c-drop"><input type="file" accept="image/*" id="kF" hidden><span id="kBox"></span></label>
        <div class="grow">${inp('kT', 'কোর্সের নাম *', d.title)}<div class="form-row">${inp('kS', 'বিষয়', d.subject, 'placeholder="যেমন: পদার্থবিজ্ঞান"')}<label class="field"><span>শ্রেণি</span><select id="kL">${opts(LEVELS, d.level || '')}</select></label></div></div></div>
      <div class="form-row3"><label class="field"><span>বিভাগ</span><select id="kG">${opts(GROUPS, d.group || '')}</select></label><label class="field"><span>ধরন</span><select id="kY">${opts(CTYPES, d.type || 'recorded')}</select></label>${inp('kB', 'ট্যাগ (যেমন: বেস্ট সেলার)', d.badge)}</div>
      <div class="form-row">${inp('kN', 'শিক্ষকের নাম', d.teacher)}<label class="field"><span>শিক্ষকের ছবি</span><input type="file" accept="image/*" id="kPh"></label></div>
      ${area('kNb', 'শিক্ষকের পরিচিতি / যোগ্যতা', d.teacherBio, 2)}
      <div id="incBox">${list.filter((x) => x.id !== d.id && x.type !== 'bundle').map((x) => `<label class="check"><input type="checkbox" data-inc="${esc(x.id)}" ${(d.includes || []).includes(x.id) ? 'checked' : ''}> ${esc(x.title)} <span class="small muted">${fmtTk(priceNow(x))}</span></label>`).join('')}</div>
      <label class="check"><input type="checkbox" id="kGate" ${d.gate === 'quiz' ? 'checked' : ''}> আগের অধ্যায়ের পরীক্ষায় পাস (৪০%) না করলে পরের লেসন বন্ধ</label>
      <label class="check"><input type="checkbox" id="kCert" ${d.certificate !== false ? 'checked' : ''}> সব লেসন শেষ করলে সার্টিফিকেট</label>
      <label class="check"><input type="checkbox" id="kPub" ${d.published ? 'checked' : ''}> ছাত্রদের জন্য প্রকাশ করুন</label></section>
    <section data-p="sales" hidden>${inp('kTr', 'পরিচিতি (ট্রেলার) ভিডিও লিংক', d.trailer)}
      ${area('kW', 'যা শিখবে — প্রতি লাইনে একটা', (d.highlights || []).join('\n'))}${area('kFw', 'কাদের জন্য — প্রতি লাইনে একটা', (d.forWhom || []).join('\n'), 2)}${area('kRq', 'যা লাগবে — প্রতি লাইনে একটা', (d.requirements || []).join('\n'), 2)}
      ${area('kD', 'কোর্স সম্পর্কে', d.desc, 4)}${area('kR', 'ক্লাস রুটিন', d.routine, 3, 'শনি, সোম, বুধ — রাত ৮টা')}${inp('kRp', 'রুটিন / সিলেবাস PDF লিংক', d.routinePdf)}${inp('kGl', 'ব্যাচের গ্রুপ লিংক (শুধু ভর্তি ছাত্র দেখবে)', d.group_link)}
      ${area('kQ', 'সাধারণ প্রশ্ন — প্রতি লাইনে: প্রশ্ন | উত্তর', (d.faq || []).map((f) => `${f.q} | ${f.a}`).join('\n'), 3)}</section>
    <section data-p="curr" hidden><p class="small muted">প্রতিটা অধ্যায়ে লেসন যোগ করুন। লেসনের নামে চাপ দিলে ভিডিও, শিট, পরীক্ষা, লিখিত প্রশ্নের ঘর খোলে।</p><div id="secs"></div><button type="button" class="btn small ghost" id="addSec">${ic('plus')} নতুন অধ্যায়</button></section>
    <section data-p="live" hidden><p class="small muted">Zoom / Google Meet / YouTube Live লিংক দিন। ক্লাসের ১৫ মিনিট আগে ছাত্রের কাছে "ক্লাসে ঢোকো" বোতাম আসে। ক্লাস শেষে রেকর্ডিং লিংক বসালে সেটাই দেখাবে।</p><div id="lives"></div><button type="button" class="btn small ghost" id="addLive">${ic('plus')} লাইভ ক্লাস</button></section>
    <section data-p="price" hidden><div class="form-row">${inp('kP', 'দাম (৳, ০ = ফ্রি)', d.price || 0, 'type="number" min="0"')}${inp('kM', 'আগের দাম (কাটা দাম)', d.mrp || '', 'type="number" min="0"')}</div>
      <div class="form-row">${inp('kSp', 'অফার দাম (ঐচ্ছিক)', d.salePrice || '', 'type="number" min="1"')}${inp('kSu', 'অফার শেষ (কাউন্টডাউন দেখাবে)', dtv(d.saleUntil), 'type="datetime-local"')}</div>
      <h3>🎟️ কুপন</h3>${area('kCp', 'প্রতি লাইনে: কোড | এই কোডে দাম | শেষ তারিখ (ঐচ্ছিক, 2027-01-31)', coupons.map((x) => `${x.id} | ${x.price}${x.until ? ` | ${dtv(x.until).slice(0, 10)}` : ''}`).join('\n'), 3, 'EID500 | 500')}</section>
    <div class="row-end sticky-save"><button class="btn" id="kGo">${ic('check')} সংরক্ষণ</button></div>`, { wide: true });
  const q = (s) => $(s, md.el);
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
          <div class="form-row"><input class="input" type="number" min="0" data-k="${k}.dur" value="${l.dur || ''}" placeholder="দৈর্ঘ্য (মিনিট)"><label class="check"><input type="checkbox" data-k="${k}.free" ${l.free ? 'checked' : ''}> ফ্রি ডেমো (সবাই দেখবে)</label></div>
          <textarea class="input" rows="3" data-k="${k}.note" placeholder="লেসন নোট (ঐচ্ছিক)">${esc(l.note || '')}</textarea>
          <textarea class="input" rows="3" data-k="${k}.topics" placeholder="ভিডিওর সূচি (ঐচ্ছিক) — প্রতি লাইনে: 3:20 ভেক্টর যোগ">${esc(l.topics || '')}</textarea>
          ${(l.quiz || []).some((x) => x.h) ? `<div class="row-between card"><span>📝 অ্যাপের প্রশ্নব্যাংক থেকে ${toBn(l.quiz.length)}টি MCQ</span><button type="button" class="btn small ghost" data-qx="${k}">প্রশ্নগুলো সরাও</button></div>` : `<textarea class="input" rows="6" data-k="${k}.quizRaw" placeholder="MCQ পরীক্ষা — প্রশ্নের মাঝে ফাঁকা লাইন:&#10;প্রশ্ন&#10;ক) ...&#10;খ) ...&#10;গ) ...&#10;ঘ) ...&#10;উত্তর: খ&#10;ব্যাখ্যা: ...&#10;(Excel থেকে সারি কপি করেও বসানো যায়)">${esc(l.quizRaw ?? quizText(l.quiz))}</textarea>`}
          <div class="form-row"><input class="input" type="number" min="1" data-k="${k}.qtime" value="${l.qtime || ''}" placeholder="পরীক্ষার সময় (মিনিট)"><select class="input" data-k="${k}.neg">${opts({ 0: 'নেগেটিভ নেই', 0.25: 'ভুলে −০.২৫', 0.5: 'ভুলে −০.৫' }, String(l.neg || 0))}</select></div>
          <textarea class="input" rows="3" data-k="${k}.task" placeholder="লিখিত / সৃজনশীল প্রশ্ন (ছাত্র খাতার ছবি জমা দেবে)">${esc(l.task || '')}</textarea></div>` : ''}</div>`; }).join('')}
      <button type="button" class="btn small ghost" data-la="${i}">${ic('plus')} লেসন</button></div>`).join('');
    const at = (k) => k.split('.').map(Number);
    $$('[data-st]', md.el).forEach((x) => x.oninput = () => { secs[+x.dataset.st].t = x.value; });
    $$('[data-so]', md.el).forEach((x) => x.oninput = () => { secs[+x.dataset.so].open = dtt(x.value); });
    $$('[data-k]', md.el).forEach((x) => x.oninput = () => { const [i, j, f] = x.dataset.k.split('.'); const l = secs[+i].lessons[+j]; l[f] = f === 'free' ? x.checked : ['dur', 'qtime', 'neg'].includes(f) ? +x.value || 0 : x.value; });
    const on = (attr, fn) => $$(`[data-${attr}]`, md.el).forEach((b) => b.onclick = () => { fn(b.dataset[attr]); drawSecs(); });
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
    const data = { title, subject: val('#kS'), level: val('#kL'), group: val('#kG'), type, badge: val('#kB'), teacher: val('#kN'), teacherBio: val('#kNb'), teacherPhoto: photo, cover, certificate: q('#kCert').checked, gate: q('#kGate').checked ? 'quiz' : '', published: q('#kPub').checked,
      trailer: val('#kTr'), highlights: lines(val('#kW')), forWhom: lines(val('#kFw')), requirements: lines(val('#kRq')), desc: val('#kD'), routine: val('#kR'), routinePdf: val('#kRp'), group_link: val('#kGl'),
      faq: lines(val('#kQ')).map((l) => l.split('|')).filter((x) => x.length > 1).map(([a, ...b]) => ({ q: a.trim(), a: b.join('|').trim() })),
      price, mrp: Math.max(0, Math.round(+val('#kM') || 0)), salePrice: sp < price ? sp : 0, saleUntil: dtt(val('#kSu')), includes, inBundles: d.inBundles || [],
      outline: publicOutline(out), lessonsCount: all.length, hours: Math.round(all.reduce((a, l) => a + (l.dur || 0), 0) / 6) / 10, ...(c ? {} : { createdAt: Date.now() }) };
    try {
      await S().setOne('courseContent', id, { sections: out, live: live.filter((l) => l.title && l.at), keys: [id, ...(d.inBundles || [])].map((x) => `course_${x}`) }, false);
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
      if (c && fresh.length) { const who = (await enrolled({ ...c, ...data })).map((x) => x.uid); if (who.length) await S().notifyMany(who, `🔴 লাইভ ক্লাস: ${fresh[0].title}`, `${title} — ${fmtDate(fresh[0].at)}`, `#/course/${id}`); }
      toast('সংরক্ষণ হয়েছে', 'ok'); md.close(); done();
    } catch (e) { toast(e.message, 'bad'); }
  });
}

// ---------------- students of a course ----------------
async function students(c) {
  const md = modal(`<h2>👥 ${esc(c.title)}</h2><div id="st"><div class="spinner"></div></div>`, { wide: true });
  const draw = async () => {
    const [who, users, progs] = await Promise.all([enrolled(c), S().listStudents().catch(() => []), S().list('courseProgress', 'cid', c.id).catch(() => [])]);
    const U = Object.fromEntries(users.map((u) => [u.uid, u]));
    const P = Object.fromEntries(progs.map((p) => [p.uid, p]));
    const rows = who.sort((a, b) => b.at - a.at).map((x) => { const u = U[x.uid] || {}; const p = P[x.uid] || {}; const n = Object.keys(p.done || {}).length; const qz = Object.values(p.quiz || {});
      return { uid: x.uid, at: x.at, name: u.name || p.name || x.uid.slice(0, 6), phone: u.phone || '', pct: c.lessonsCount ? Math.round((n / c.lessonsCount) * 100) : 0, quiz: qz.length ? Math.round((qz.reduce((a, r) => a + r.s / r.n, 0) / qz.length) * 100) : null, last: p.at || 0, own: true }; });
    $('#st', md.el).innerHTML = `<div class="kpi-mini"><span>শিক্ষার্থী <b>${toBn(rows.length)}</b></span><span>গড় অগ্রগতি <b>${toBn(rows.length ? Math.round(rows.reduce((a, r) => a + r.pct, 0) / rows.length) : 0)}%</b></span><span>শেষ করেছে <b>${toBn(rows.filter((r) => r.pct >= 100).length)}</b></span></div>
      <div class="row"><input class="input grow" id="ph" placeholder="মোবাইল নম্বর দিয়ে ভর্তি করান (01XXXXXXXXX)"><button class="btn" id="add">ভর্তি</button><button class="btn ghost" id="csv">${ic('download')} CSV</button></div>
      <div class="tbl-wrap"><table class="tbl"><tr><th>নাম</th><th>মোবাইল</th><th>ভর্তি</th><th>অগ্রগতি</th><th>পরীক্ষা গড়</th><th>শেষ পড়েছে</th><th></th></tr>${rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.phone)}</td><td>${fmtDate(r.at)}</td><td>${toBn(r.pct)}%</td><td>${r.quiz === null ? '—' : `${toBn(r.quiz)}%`}</td><td>${r.last ? fmtDate(r.last) : '—'}</td><td><button class="btn small ghost" data-rm="${esc(r.uid)}">বাদ</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">এখনো কেউ নেই।</td></tr>'}</table></div>`;
    $('#add', md.el).onclick = once($('#add', md.el), async () => {
      const ph = normalizePhone($('#ph', md.el).value);
      if (!ph) return toast('সঠিক মোবাইল নম্বর দিন', 'bad');
      const f = await S().findStudent(ph).catch(() => []);
      if (!f.length) return toast('এই নম্বরে কোনো অ্যাকাউন্ট নেই', 'bad');
      await S().grantCourse(f[0].uid, `course_${c.id}`, true);
      S().notify(f[0].uid, '🎉 কোর্সে ভর্তি', `“${c.title}” খুলে দেওয়া হয়েছে।`, `#/course/${c.id}`).catch(() => {});
      toast('ভর্তি হলো', 'ok'); draw();
    });
    $$('[data-rm]', md.el).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox('এই শিক্ষার্থীর কোর্স বন্ধ করবেন? (টাকা ফেরত দিতে হলে ওয়ালেট থেকে আলাদা করে দিন)', 'বন্ধ করুন'))) return; await S().grantCourse(b.dataset.rm, `course_${c.id}`, false); draw(); }));
    $('#csv', md.el).onclick = () => import('./admin-tools.js').then((m) => m.downloadCSV(`students-${c.id}.csv`, ['name', 'phone', 'enrolled', 'progress %', 'quiz %'], rows.map((r) => [r.name, r.phone, new Date(r.at).toISOString().slice(0, 10), r.pct, r.quiz ?? ''])));
  };
  draw();
}

// ---------------- questions, written scripts, reviews, notice ----------------
async function questions(c) {
  const md = modal(`<h2>💬 প্রশ্নোত্তর — ${esc(c.title)}</h2><div id="qs"><div class="spinner"></div></div>`, { wide: true });
  const draw = async () => {
    const list = (await S().list('courseQA', 'cid', c.id).catch(() => [])).sort((a, b) => (a.a ? 1 : 0) - (b.a ? 1 : 0) || b.at - a.at);
    $('#qs', md.el).innerHTML = list.map((x) => `<div class="card qa"><p><b>${esc(x.name)}</b> <span class="small muted">${esc(x.lt || '')} · ${fmtDate(x.at)}</span> ${x.resolved ? '<span class="chip ok">সমাধান</span>' : '<span class="chip warn">বাকি</span>'}</p><p class="pre">${esc(x.q)}</p>${x.img ? `<img class="qa-img" src="${esc(x.img)}" alt="">` : ''}<textarea class="input" rows="2" data-a="${esc(x.id)}" placeholder="উত্তর লিখুন">${esc(x.a || '')}</textarea><div class="row-end"><button class="btn small ghost" data-del="${esc(x.id)}">${ic('trash')}</button><button class="btn small" data-go="${esc(x.id)}">উত্তর দিন</button></div></div>`).join('') || '<p class="muted">কোনো প্রশ্ন নেই।</p>';
    $$('[data-go]', md.el).forEach((b) => b.onclick = once(b, async () => { const x = list.find((y) => y.id === b.dataset.go); const a = $(`[data-a="${b.dataset.go}"]`, md.el).value.trim(); if (!a) return toast('উত্তর লিখুন', 'bad'); await S().setOne('courseQA', x.id, { a, aBy: C.adminName(), aAt: Date.now(), resolved: true }); S().notify(x.uid, '💬 তোমার প্রশ্নের উত্তর এসেছে', `${c.title} — ${x.lt || ''}`, `#/course/${c.id}/${x.lid}`).catch(() => {}); draw(); }));
    $$('[data-del]', md.el).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox('প্রশ্নটা মুছবেন?', 'মুছুন'))) return; await S().delOne('courseQA', b.dataset.del); draw(); }));
  };
  draw();
}

async function scripts(c) {
  const md = modal(`<h2>✍️ লিখিত খাতা — ${esc(c.title)}</h2><div id="sc"><div class="spinner"></div></div>`, { wide: true });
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
    <label class="field"><span>মন্তব্য</span><textarea id="fb" rows="3">${esc(x.fb || '')}</textarea></label><div class="row-end"><button class="btn" id="go">${ic('check')} ফল প্রকাশ</button></div>`, { wide: true });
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
      S().notify(x.uid, `📝 খাতা দেখা হয়েছে: ${marks}/${outOf}`, `${c.title} — ${x.lt || ''}`, `#/course/${c.id}/${x.lid}`).catch(() => {});
      toast('ফল পাঠানো হলো', 'ok'); md.close(); done();
    } catch (e) { toast(e.message, 'bad'); }
  });
}

async function reviews(c) {
  const md = modal(`<h2>⭐ রিভিউ — ${esc(c.title)}</h2><div id="rv"><div class="spinner"></div></div>`, { wide: true });
  const draw = async () => {
    const list = (await S().list('courseReviews', 'cid', c.id).catch(() => [])).sort((a, b) => b.at - a.at);
    $('#rv', md.el).innerHTML = list.map((r) => `<div class="card row-between"><div><b>${esc(r.name)}</b> ${'★'.repeat(r.stars)}<br><span class="small">${esc(r.text || '')}</span></div><button class="btn small ghost" data-h="${esc(r.id)}">${r.hidden ? 'দেখান' : 'লুকান'}</button></div>`).join('') || '<p class="muted">কোনো রিভিউ নেই।</p>';
    $$('[data-h]', md.el).forEach((b) => b.onclick = once(b, async () => { const r = list.find((y) => y.id === b.dataset.h); await S().setOne('courseReviews', r.id, { hidden: !r.hidden }); draw(); }));
  };
  draw();
}

function notice(c) {
  const md = modal(`<h2>📢 ${esc(c.title)} — শিক্ষার্থীদের ঘোষণা</h2><label class="field"><span>শিরোনাম</span><input id="nt" maxlength="80"></label><label class="field"><span>বার্তা</span><textarea id="nb" rows="3" maxlength="300"></textarea></label><div class="row-end"><button class="btn" id="ng">${ic('send')} পাঠান</button></div>`);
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
    ${quiet.length ? `<div class="card row-between"><span>${toBn(quiet.length)} জন এক সপ্তাহ ধরে পড়েনি।</span><button class="btn small" id="nudge">🔔 মনে করিয়ে দিন</button></div>` : ''}
    <div class="card"><h3>কোন লেসনে কতজন পৌঁছেছে</h3>${all.map((l) => { const pc = Math.round((P.filter((p) => p.done && p.done[l.id]).length / n) * 100); return `<div class="in-fun"><div class="row-between"><span class="small">${esc(l.title)}</span><b class="small">${toBn(pc)}%</b></div><i><em style="width:${pc}%"></em></i></div>`; }).join('') || '<p class="muted">লেসন নেই।</p>'}</div>
    <div class="card"><h3>যে প্রশ্নে সবচেয়ে বেশি ভুল</h3>${hard.map((x) => `<div class="qrow"><div class="small">${qText(x.q)}</div><span class="chip bad">${toBn(x.n)} জন ভুল</span> <span class="small muted">${esc(x.l.title)}</span></div>`).join('') || '<p class="muted small">এখনো তথ্য নেই।</p>'}</div>`;
  if ($('#nudge', md.el)) $('#nudge', md.el).onclick = once($('#nudge', md.el), async () => { await S().notifyMany(quiet, '📚 তোমার কোর্স অপেক্ষা করছে', `${c.title} — আজ একটা লেসন দেখে ফেলো!`, `#/course/${c.id}`); toast('পাঠানো হয়েছে', 'ok'); });
}
async function removeCourse(c, sold, list, done) {
  if (sold > 0) return toast('এই কোর্স কেউ কিনেছে — মোছা যাবে না, "প্রকাশ বন্ধ" করুন', 'bad');
  if (!(await confirmBox(`<b>${esc(c.title)}</b> কোর্সটা পুরোপুরি মুছে ফেলবেন?`, 'মুছুন'))) return null;
  for (const x of list.filter((y) => (y.inBundles || []).includes(c.id))) {
    const inB = x.inBundles.filter((b) => b !== c.id);
    await S().setOne('courses', x.id, { inBundles: inB });
    await S().setOne('courseContent', x.id, { keys: [x.id, ...inB].map((k) => `course_${k}`) });
  }
  for (const x of await S().list('courseCoupons', 'cid', c.id).catch(() => [])) await S().delOne('courseCoupons', x.id).catch(() => {});
  await S().delOne('courseContent', c.id).catch(() => {});
  await S().delOne('courses', c.id);
  toast('মুছে ফেলা হলো', 'ok'); return done();
}
