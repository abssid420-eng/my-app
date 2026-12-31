// Staff & teachers (owner only): open a login (email + password) for a teacher or staff member, pick
// which parts of the admin panel each one may handle, and which subjects' tickets go to whom.
// One person may handle many parts; one teacher may get tickets of many subjects.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, once } from './ui.js';

export const PERMS = [
  ['pack', 'শুধু অর্ডার প্যাক ও কুরিয়ার (দাম/হিসাব দেখবে না)', 'truck'],
  ['tickets', 'টিকেট — ছাত্রদের প্রশ্নের উত্তর', 'ticket'],
  ['reports', 'ভুলের রিপোর্ট দেখা', 'alert'],
  ['students', 'ছাত্রদের লিস্ট ও প্রোগ্রেস', 'users'],
  ['tutor', 'নিজে লাইভ ক্লাস নেবেন (শিক্ষক-প্রোফাইল, ক্লাস, আয়)', 'calendar'],
  ['chapters', 'অধ্যায়, Word আপলোড ও প্রশ্ন এডিট', 'layers'],
  ['dupes', 'মিল রিভিউ (প্রায় একই প্রশ্ন)', 'compare'],
  ['success', 'পরীক্ষার মিল ও "আমাদের সাফল্য"', 'award'],
  ['courses', 'কোর্স তৈরি ও পাবলিশ', 'video'],
  ['shop', 'বই/এক্সেসরিজ ও অর্ডার, কুরিয়ার', 'book'],
  ['tutoring', 'লাইভ ক্লাস পরিচালনা (সব শিক্ষক, ফেরত, শিক্ষকের টাকা)', 'users'],
  ['money', 'ওয়ালেট, রিচার্জ অনুমোদন ও ট্রানজেকশন', 'wallet'],
  ['campaigns', 'ক্যাম্পেইন, পুরস্কার ও ঘোষণা', 'megaphone'],
  ['trash', 'রিসাইকেল বিন', 'trash'],
];
const PNAME = Object.fromEntries(PERMS.map(([k, n]) => [k, n.split(' — ')[0].split(' (')[0]]));
// staff added before permissions existed keep what teachers could do then
export const LEGACY = ['tickets', 'reports', 'students', 'dupes', 'tutor'];
export const permsOf = (st) => (st && Array.isArray(st.perms) ? st.perms : LEGACY);
export const TAB_PERM = { landings: 'shop', chapters: 'chapters', dupes: 'dupes', success: 'success', students: 'students', tickets: 'tickets', reports: 'reports', money: 'money', campaigns: 'campaigns', courses: 'courses', shop: 'shop', insight: 'shop', coupons: 'shop', partners: 'shop', ads: 'shop', push: 'campaigns', ledger: 'shop', stories: 'shop', giftcodes: 'shop', videos: 'chapters', tutoring: 'tutoring', counsel: 'tutoring', missed: 'chapters', mytutor: 'tutor', myclasses: 'tutor', myearn: 'tutor', trash: 'trash' };
export const OWNER_ONLY = ['admission', 'content', 'exams', 'advice', 'settings', 'staff', 'ledger', 'smslog', 'pages', 'chars'];
export const baseSubject = (n) => String(n || '').replace(/\s*(১ম|২য়)\s*পত্র\s*$/, '').trim();
const PRESETS = [
  ['শিক্ষক', ['tickets', 'reports', 'students', 'tutor']],
  ['কন্টেন্ট টিম', ['chapters', 'dupes', 'reports', 'success']],
  ['অফিস ও হিসাব', ['money', 'shop', 'courses', 'students', 'tutoring']],
  ['ক্যাম্পেইন টিম', ['campaigns', 'students']],
  ['অর্ডার প্যাকার', ['pack']],
  ['ম্যানেজার (সব)', PERMS.map(([k]) => k)],
];

let X = null; // { S, user, cur }
const allSubjects = () => [...new Set(Object.values(X.cur.levels || {}).flatMap((lv) => (lv.subjects || []).map((s) => baseSubject(s.name))))];

async function saveRoutes(staff) {
  const routes = {};
  for (const st of staff) for (const s of st.ticketSubjects || []) (routes[s] = routes[s] || []).push(st.uid);
  await X.S.saveAppSettings({ ticketRoutes: routes });
}

// a short teacher ID (T + 5 digits) for logging in to the teacher portal without the email
async function giveCode(st) {
  if (st.code || !st.email) return st.code || '';
  let code = '';
  for (let k = 0; k < 8; k++) { code = 'T' + Math.floor(10000 + Math.random() * 90000); if (!(await X.S.getOne('staffIds', code).catch(() => null))) break; }
  await X.S.setOne('staffIds', code, { email: st.email, uid: st.uid }, false);
  await X.S.setStaff(st.uid, { code });
  st.code = code;
  return code;
}
const portalUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '') + 'teacher.html';

export async function renderStaff(v, ctx) {
  X = ctx;
  v.innerHTML = '<div class="spinner"></div>';
  const staff = (await X.S.listStaff().catch(() => [])).filter((x) => x.role === 'teacher');
  for (const st of staff) if (!st.code && st.email) await giveCode(st).catch(() => {});
  const subjects = allSubjects();
  const routed = new Set(staff.flatMap((x) => x.ticketSubjects || []));
  const noOne = subjects.filter((s) => !routed.has(s));
  v.innerHTML = `<div class="kpi-mini"><span>মোট স্টাফ <b>${toBn(staff.length)}</b></span><span>লাইভ ক্লাসের শিক্ষক <b>${toBn(staff.filter((x) => permsOf(x).includes('tutor')).length)}</b></span><span>টিকেটের দায়িত্ব আছে <b>${toBn(subjects.length - noOne.length)}/${toBn(subjects.length)}</b> বিষয়</span></div>
    <div class="row-between" style="margin:0 2px 12px"><p class="muted small" style="flex:1;min-width:220px">নতুন অ্যাকাউন্ট খুলে ইমেইল ও পাসওয়ার্ড স্টাফকে দিন — তিনি অ্যাডমিন প্যানেলে লগইন করে শুধু অনুমতি দেওয়া অংশগুলো দেখবেন।</p>
      <button class="btn" id="sNew">${ic('plus')} নতুন স্টাফ / শিক্ষক</button></div>
    <div class="staff-grid">
      <div class="staff-card owner"><span class="st-av">${esc((X.user.name || 'মা').slice(0, 1))}</span><div class="grow"><b>${esc(X.user.name || 'আপনি')}</b> <span class="chip ok">মালিক</span><br><span class="small muted">${esc(X.user.email || '')}</span><div class="st-perms"><span>সব অংশ</span></div></div></div>
      ${staff.map((st) => `<div class="staff-card"><span class="st-av">${esc((st.name || '?').slice(0, 1))}</span>
        <div class="grow"><b>${esc(st.name || '—')}</b> ${st.title ? `<span class="chip">${esc(st.title)}</span>` : ''}${st.code ? ` <span class="chip ok">আইডি ${esc(st.code)}</span>` : ''}<br><span class="small muted">${esc(st.email || st.uid.slice(0, 10) + '…')}</span>
          <div class="st-perms">${permsOf(st).map((p) => `<span>${esc(PNAME[p] || p)}</span>`).join('')}</div>
          ${(st.ticketSubjects || []).length ? `<div class="st-subj">${ic('ticket')} ${st.ticketSubjects.map(esc).join(', ')}</div>` : ''}</div>
        <div class="st-act"><button class="btn small" data-se="${esc(st.uid)}">${ic('edit')} এডিট</button>${st.email ? `<button class="btn small ghost" data-sr="${esc(st.uid)}">${ic('mail')} পাসওয়ার্ড রিসেট</button>` : ''}<button class="btn small ghost" data-sx="${esc(st.uid)}">${ic('trash')} সরান</button></div></div>`).join('')}
    </div>
    <div class="card"><h3>${ic('ticket')} কোন বিষয়ের টিকেট কার কাছে যাবে</h3><p class="muted small">ছাত্র যে অধ্যায়ের প্রশ্নে টিকেট দেয়, তার বিষয় দেখে টিকেট সেই শিক্ষক(দের) "আমার" লিস্টে যায় ও তাঁরা নোটিফিকেশন পান। একাধিক জন থাকলে যিনি আগে "আমি নিচ্ছি" চাপবেন। কেউ না থাকলে টিকেট সবার "খোলা"-তে থাকে। বদলাতে শিক্ষকের "এডিট" চাপুন।</p>
      <div class="route-grid">${subjects.map((s) => { const who = staff.filter((x) => (x.ticketSubjects || []).includes(s)); return `<div class="${who.length ? '' : 'none'}"><b>${esc(s)}</b><span>${who.length ? who.map((x) => esc(x.name)).join(', ') : 'কেউ নেই'}</span></div>`; }).join('')}</div></div>`;
  $('#sNew', v).onclick = () => editStaff(null, staff, () => renderStaff(v, ctx));
  const find = (uid) => staff.find((x) => x.uid === uid);
  $$('[data-se]', v).forEach((b) => b.onclick = () => editStaff(find(b.dataset.se), staff, () => renderStaff(v, ctx)));
  $$('[data-sr]', v).forEach((b) => b.onclick = once(b, async () => {
    const st = find(b.dataset.sr);
    if (!(await confirmBox(`${esc(st.email)}-এ পাসওয়ার্ড বদলানোর লিংক পাঠানো হবে। পাঠাবেন?`, 'পাঠান'))) return;
    try { await X.S.resetPassword(st.email); toast('লিংক পাঠানো হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  }));
  $$('[data-sx]', v).forEach((b) => b.onclick = once(b, async () => {
    const st = find(b.dataset.sx);
    if (!(await confirmBox(`<b>${esc(st.name)}</b>-কে সরাবেন? তিনি আর অ্যাডমিন প্যানেলে ঢুকতে পারবেন না (তাঁর লগইন থেকে যাবে, পরে আবার যোগ করা যায়)। তাঁর শিক্ষক-প্রোফাইল বন্ধ হবে।`, 'সরান'))) return;
    await X.S.removeTeacher(st.uid);
    await X.S.setOne('tutors', st.uid, { active: false }).catch(() => {});
    await saveRoutes(staff.filter((x) => x.uid !== st.uid));
    toast('সরানো হয়েছে', 'ok'); renderStaff(v, ctx);
  }));
}

function editStaff(st, staff, done) {
  const isNew = !st;
  const perms = new Set(st ? permsOf(st) : PRESETS[0][1]);
  const subj = new Set((st && st.ticketSubjects) || []);
  const subjects = allSubjects();
  const md = modal(`<h2>${isNew ? `${ic('plus')} নতুন স্টাফ / শিক্ষক` : `${ic('edit')} ${esc(st.name)}`}</h2>
    ${isNew ? `<div class="seg" id="how"><button data-how="new" class="on">নতুন লগইন খুলুন</button><button data-how="uid">আগের অ্যাকাউন্ট (UID)</button></div>
      <div id="howNew"><div class="form-row"><label class="field"><span>ইমেইল (লগইনের আইডি)</span><input id="sE" type="email" autocomplete="off" placeholder="teacher@example.com"></label>
        <label class="field"><span>পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</span><input id="sP" type="text" autocomplete="new-password"></label></div>
        <p class="small muted" style="margin-top:-4px">এই ইমেইল ও পাসওয়ার্ড স্টাফকে দিন। তিনি পরে "পাসওয়ার্ড রিসেট" দিয়ে নিজে বদলাতে পারবেন।</p></div>
      <div id="howUid" class="hidden"><label class="field"><span>UID (তিনি admin.html-এ নিজে লগইন করলে দেখতে পান)</span><input id="sU"></label></div>` : ''}
    <div class="form-row"><label class="field"><span>নাম</span><input id="sN" value="${esc(st ? st.name || '' : '')}"></label>
      <label class="field"><span>পদবি (ঐচ্ছিক)</span><input id="sT" value="${esc(st ? st.title || '' : '')}" placeholder="যেমন: পদার্থবিজ্ঞানের শিক্ষক"></label></div>
    <h3 style="margin:10px 0 4px">${ic('sliders')} কী কী সামলাবেন</h3>
    <div class="row" style="margin-bottom:6px"><span class="small muted">দ্রুত বাছাই:</span>${PRESETS.map(([n], i) => `<button class="chip-btn" data-pre="${i}">${n}</button>`).join('')}</div>
    <div class="perm-grid">${PERMS.map(([k, n, icn]) => `<label class="perm"><input type="checkbox" data-pm="${k}" ${perms.has(k) ? 'checked' : ''}><span>${ic(icn)} ${n}</span></label>`).join('')}</div>
    <h3 style="margin:14px 0 4px">${ic('ticket')} কোন বিষয়ের টিকেট তাঁর কাছে যাবে</h3>
    <div class="pills" id="subjP">${subjects.map((s) => { const others = staff.filter((x) => x.uid !== (st && st.uid) && (x.ticketSubjects || []).includes(s)).length; return `<button type="button" data-sb="${esc(s)}" class="${subj.has(s) ? 'on' : ''}">${esc(s)}${others ? `<em>আরও ${toBn(others)} জন</em>` : ''}</button>`; }).join('')}</div>
    <div class="row-end" style="margin-top:14px"><button class="btn big" id="sGo">${ic('check')} ${isNew ? 'অ্যাকাউন্ট খুলুন' : 'সেভ'}</button></div>`, { wide: true });
  let how = 'new';
  $$('[data-how]', md.el).forEach((b) => b.onclick = () => { how = b.dataset.how; $$('[data-how]', md.el).forEach((x) => x.classList.toggle('on', x === b)); $('#howNew', md.el).classList.toggle('hidden', how !== 'new'); $('#howUid', md.el).classList.toggle('hidden', how !== 'uid'); });
  $$('[data-pre]', md.el).forEach((b) => b.onclick = () => { const set = new Set(PRESETS[+b.dataset.pre][1]); $$('[data-pm]', md.el).forEach((c) => { c.checked = set.has(c.dataset.pm); }); });
  $$('[data-sb]', md.el).forEach((b) => b.onclick = () => b.classList.toggle('on'));
  $('#sGo', md.el).onclick = once($('#sGo', md.el), async () => {
    const name = $('#sN', md.el).value.trim();
    if (!name) return toast('নাম দিন', 'bad');
    const data = { role: 'teacher', name, title: $('#sT', md.el).value.trim(), perms: $$('[data-pm]', md.el).filter((c) => c.checked).map((c) => c.dataset.pm), ticketSubjects: $$('[data-sb].on', md.el).map((b) => b.dataset.sb) };
    if (!data.perms.length) return toast('অন্তত একটা কাজ বাছুন', 'bad');
    let uid = st && st.uid;
    try {
      if (isNew && how === 'new') {
        const email = $('#sE', md.el).value.trim().toLowerCase(), pass = $('#sP', md.el).value;
        if (!/^\S+@\S+\.\S+$/.test(email)) return toast('সঠিক ইমেইল দিন', 'bad');
        if (pass.length < 6) return toast('পাসওয়ার্ড কমপক্ষে ৬ অক্ষর', 'bad');
        uid = await X.S.createStaffAccount(email, pass, name);
        data.email = email;
      } else if (isNew) {
        uid = $('#sU', md.el).value.trim();
        if (!/^[\w-]{6,}$/.test(uid)) return toast('সঠিক UID দিন', 'bad');
        if (uid === X.user.uid) return toast('এটা আপনার নিজের UID', 'bad');
      }
      await X.S.setStaff(uid, { ...data, ...(isNew ? { addedAt: Date.now() } : {}) });
      const code = await giveCode({ uid, email: data.email || (st && st.email), code: st && st.code }).catch(() => '');
      const next = staff.filter((x) => x.uid !== uid).concat([{ uid, ...data }]);
      await saveRoutes(next);
      md.close();
      if (isNew && how === 'new') {
        modal(`<h2>${ic('check')} অ্যাকাউন্ট খোলা হয়েছে</h2><p><b>${esc(name)}</b>-কে এগুলো দিন:</p>
          <div class="card login-card"><p>শিক্ষক পোর্টাল: <b>${esc(portalUrl())}</b></p><p>শিক্ষক আইডি: <b>${esc(code)}</b> (অথবা ইমেইল: <b>${esc(data.email)}</b>)</p><p>পাসওয়ার্ড: যেটা আপনি দিলেন</p>
            <p class="small muted">শুধু অফিসের কাজ (শিক্ষকতা নয়) হলে অ্যাডমিন প্যানেল: ${esc(location.origin + location.pathname)}</p></div>
          <button class="btn" id="cpLogin">${ic('copy')} লিংক ও আইডি কপি করুন</button>`);
        const b = document.getElementById('cpLogin');
        if (b) b.onclick = () => { navigator.clipboard.writeText(`Orbit Academy শিক্ষক পোর্টাল\n${portalUrl()}\nশিক্ষক আইডি: ${code}\nইমেইল: ${data.email}`); toast('কপি হয়েছে', 'ok'); };
      } else toast('সেভ হয়েছে', 'ok');
      done();
    } catch (e) { toast(e.message, 'bad'); }
  });
}
