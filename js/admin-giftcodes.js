// Admin: gift codes printed inside the books. Make a batch (one code per printed copy), print the
// cards (code + QR) or download them for the press, and see how many were used. The reward of a
// batch is chosen here: days of the full plan, or money in the wallet.
import { $, $$, esc, toBn, toast, confirmBox, ic, once, fmtDate } from './ui.js';
import { showCode, cleanCode, giftText, giftWhat } from './giftcode.js';

const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L — easy to read from paper
const newCode = () => { const r = crypto.getRandomValues(new Uint32Array(8)); return 'OB' + [...r].map((x) => A[x % A.length]).join(''); };
const base = () => location.origin + location.pathname.replace(/[^/]*$/, '');

export async function renderGiftCodes(v, X) {
  const S = X.S;
  v.innerHTML = '<div class="spinner"></div>';
  const [all, cfg, courses] = await Promise.all([S.list('bookcodes').catch(() => []), S.getAppSettings(), S.list('courses').catch(() => [])]);
  const batches = {};
  for (const c of all) { const b = batches[c.batch] || (batches[c.batch] = { name: c.batch, n: 0, used: 0, r: c.r, days: c.days, amount: c.amount, course: c.course, bound: !!c.bound, expires: c.expires || 0, at: c.createdAt || 0, codes: [] }); b.n++; if (c.used) b.used++; b.codes.push(c); }
  const bl = Object.values(batches).sort((a, b) => b.at - a.at);
  v.innerHTML = `<div class="card"><p class="small" style="margin:0"><b>কাকে কী দেবেন:</b><br>• একটা অর্ডারের দিন <b>একবারই</b> যোগ হয় — ডেলিভারিতে (অ্যাকাউন্ট থাকলে) বা কার্ডের কোডে, যেটা আগে।<br>• অর্ডারের কার্ড: অর্ডারের পাশে <b>"কার্ড দিন"</b> চাপুন — কোডটা ক্রেতার নম্বরে বাঁধা থাকে, তাই দুইবার পাওয়া যায় না।<br>• <b>যে-কেউ কোড</b> আলাদা গিফট: অর্ডারের সাথে মিলিয়ে দেখা হয় না।</p></div>
    <div class="card"><h3 style="margin-top:0">বইয়ের গিফট কোড</h3>
      <p class="small muted" style="margin:0 0 10px">প্রতিটা ছাপা বইয়ের ভেতরে একটা কার্ড/স্টিকার — তাতে একটা কোড আর QR। ছাত্র বই হাতে পেয়ে অ্যাপে কোড বসালে (বা QR স্ক্যান করলে) গিফট পায়। ক্যাশ অন ডেলিভারিতে অর্ডার দিয়ে বই না নিলে কেউ কিছু পায় না — অপব্যবহারের সুযোগ নেই। প্রতিটা কোড একবারই চলে।</p>
      <label class="field"><span>হোমপেজ, দোকান আর বইয়ের পাতায় যে প্রতিশ্রুতি দেখাবে</span><input id="gT" maxlength="90" value="${esc(giftText(cfg))}"></label>
      <div class="row-end"><button class="btn small ghost" id="gTGo">সেভ</button></div></div>
    <div class="card"><h3 style="margin-top:0">অ্যাপ ইনস্টল গিফট</h3><p class="small muted">ইনস্টল করা অ্যাপে ঢুকলে ছাত্র একবার গিফট বোনাস পায়; তারপর প্রথমবার রিচার্জ করলে আরও বোনাস। বোনাস শুধু কোর্স, প্ল্যান ও ক্যাম্পেইনে চলে — বইয়ে নয়। ০ দিলে বন্ধ।</p>
      <div class="form-row3"><label class="field"><span>ইনস্টল গিফট (৳)</span><input id="aG" type="number" min="0" value="${cfg.appGift ?? 200}"></label><label class="field"><span>রিচার্জ বোনাস (৳)</span><input id="aM" type="number" min="0" value="${cfg.appMatch ?? 200}"></label><label class="field"><span>কমপক্ষে রিচার্জ (৳)</span><input id="aN" type="number" min="10" value="${cfg.appMatchMin ?? 200}"></label></div>
      <div class="row-end"><button class="btn small ghost" id="aGo">সেভ</button></div></div>
    <div class="card"><h3 style="margin-top:0">নবায়ন উপহার</h3><p class="small muted">সাবস্ক্রিপশন শেষ হওয়ার ৩ দিন আগে (সন্ধ্যা ৭টায়) ছাত্র নোটিফিকেশন পায়, সাথে ওয়ালেটে এই টাকা গিফট বোনাস হিসেবে যায় — প্রতি মেয়াদে একবার। গিফট বোনাস দিয়ে শুধু প্ল্যান/কোর্স কেনা যায়, বই নয়। ০ দিলে উপহার বন্ধ, নোটিফিকেশন চলবে।</p>
      <div class="form-row"><label class="field"><span>নবায়ন উপহার (৳)</span><input id="rnG" type="number" min="0" max="500" value="${cfg.renewGift ?? 20}"></label></div>
      <div class="row-end"><button class="btn small ghost" id="rnGo">সেভ</button></div></div>
    <div class="card"><h3 style="margin-top:0">${ic('plus')} নতুন কোডের ব্যাচ</h3>
      <div class="form-row"><label class="field"><span>ব্যাচের নাম (যেমন: SSC পদার্থবিজ্ঞান — ২০২৭ ১ম মুদ্রণ)</span><input id="gB" maxlength="60"></label>
        <label class="field"><span>কয়টা কোড (যত কপি ছাপা হবে)</span><input id="gN" type="number" min="1" max="3000" value="500"></label></div>
      <div class="form-row"><label class="field"><span>গিফট</span><select id="gR"><option value="plan">সব অধ্যায় ফ্রি (দিন)</option><option value="money">ওয়ালেটে টাকা</option><option value="course">একটা কোর্স ফ্রি</option></select></label><label class="field" id="gCW" hidden><span>কোন কোর্স</span><select id="gC">${courses.filter((x) => !x.demo).map((x) => `<option value="${esc(x.id)}">${esc(x.title)}</option>`).join('')}</select></label>
        <label class="field"><span id="gVL">কত দিন</span><input id="gV" type="number" min="1" max="3650" value="30"></label></div>
      <div class="form-row"><label class="field"><span>কোডের ধরন</span><select id="gK"><option value="any">যে-কেউ ব্যবহার করতে পারবে (একবার)</option><option value="bound">অর্ডারের মোবাইল নম্বরে বাঁধা (প্যাক করার সময় অর্ডারে যুক্ত করবেন)</option></select></label>
        <label class="field"><span>মেয়াদ — এই তারিখের পর চলবে না</span><input id="gE" type="date" value="${new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)}"></label></div>
      <div class="row-end"><button class="btn" id="gMake">${ic('sparkle')} কোড তৈরি করো</button></div></div>
    <div class="card"><h3 style="margin-top:0">${ic('search')} একটা কোড খোঁজো</h3><div class="gift-in"><input class="input" id="gQ" placeholder="OB-XXXX-XXXX"><button class="btn ghost" id="gQGo">খোঁজো</button></div><div id="gQOut"></div></div>
    ${bl.length ? bl.map((b, i) => `<div class="card"><div class="row-between"><div><b>${esc(b.name)}</b><br><span class="small muted">${toBn(b.n)}টি কোড · ${esc(giftWhat(b))} · ${b.bound ? 'নম্বরে বাঁধা' : 'যে-কেউ'} · ${b.expires ? `মেয়াদ ${fmtDate(b.expires)}${b.expires < Date.now() ? ' (শেষ)' : ''}` : 'মেয়াদ নেই'}</span></div>
        <span class="chip ${b.used ? 'ok' : ''}">ব্যবহার ${toBn(b.used)}/${toBn(b.n)} (${toBn(Math.round((b.used / b.n) * 100))}%)</span></div>
        <div class="in-fun"><i><em style="width:${(b.used / b.n) * 100}%"></em></i></div>
        <div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn small" data-gd="${i}">${ic('download')} কার্ড ডাউনলোড</button><button class="btn small ghost" data-gp="${i}">প্রিন্ট</button><button class="btn small ghost" data-gc="${i}">${ic('download')} CSV (প্রেসের জন্য)</button><button class="btn small ghost" data-gx="${i}">${ic('trash')} অব্যবহৃত কোড মুছো</button></div></div>`).join('')
      : '<div class="card empty-state">এখনো কোনো কোড নেই। উপরে ব্যাচ তৈরি করুন, তারপর কার্ড প্রিন্ট করে বইয়ে দিন।</div>'}`;
  const reload = () => renderGiftCodes(v, X);
  $('#gR', v).onchange = (e) => { const m = e.target.value === 'money'; $('#gCW', v).hidden = e.target.value !== 'course'; $('#gV', v).closest('.field').hidden = e.target.value === 'course'; $('#gVL', v).textContent = m ? 'কত টাকা' : 'কত দিন'; $('#gV', v).value = m ? 100 : 30; };
  $('#rnGo', v).onclick = once($('#rnGo', v), async () => { await S.saveAppSettings({ renewGift: Math.max(0, Math.min(500, Math.round(+$('#rnG', v).value || 0))) }); toast('সেভ হয়েছে', 'ok'); });
  $('#aGo', v).onclick = once($('#aGo', v), async () => { const n = (id) => Math.max(0, Math.round(+$(id, v).value || 0)); await S.saveAppSettings({ appGift: n('#aG'), appMatch: n('#aM'), appMatchMin: n('#aN') }); toast('সেভ হয়েছে', 'ok'); });
  $('#gTGo', v).onclick = once($('#gTGo', v), async () => { await S.saveAppSettings({ giftText: $('#gT', v).value.trim() }); toast('সেভ হয়েছে', 'ok'); });
  $('#gMake', v).onclick = once($('#gMake', v), async () => {
    const name = $('#gB', v).value.trim();
    const n = Math.round(+$('#gN', v).value || 0);
    const r = $('#gR', v).value; const val = Math.round(+$('#gV', v).value || 0);
    if (!name) return toast('ব্যাচের নাম দিন', 'bad');
    if (batches[name]) return toast('এই নামে ব্যাচ আছে — অন্য নাম দিন', 'bad');
    if (n < 1 || n > 3000) return toast('১ থেকে ৩০০০টা কোড', 'bad');
    const course = r === 'course' ? courses.find((x) => x.id === $('#gC', v).value) : null;
    if (r === 'course' && !course) return toast('আগে একটা কোর্স বানান', 'bad');
    const bound = $('#gK', v).value === 'bound';
    if (bound && r !== 'plan') return toast('নম্বরে বাঁধা কোড শুধু দিন বাড়ানোর জন্য', 'bad');
    const expires = $('#gE', v).value ? new Date(`${$('#gE', v).value}T23:59:59`).getTime() : 0;
    if (expires && expires < Date.now()) return toast('মেয়াদের তারিখ পার হয়ে গেছে', 'bad');
    const gift = course ? { r, cid: course.id, course: course.title.slice(0, 60) } : { r, ...(r === 'money' ? { amount: val } : { days: val }) };
    if (!course && val < 1) return toast(r === 'money' ? 'টাকার পরিমাণ দিন' : 'দিন সংখ্যা দিন', 'bad');
    if (!(await confirmBox(`<b>${toBn(n)}টি কোড</b> — প্রতিটায় ${esc(giftWhat(gift))}। তৈরি করবেন?`, 'তৈরি করুন'))) return;
    const have = new Set(all.map((c) => c.id)); const items = [];
    while (items.length < n) { const id = newCode(); if (have.has(id)) continue; have.add(id); items.push({ id, data: { ...gift, batch: name, used: false, by: '', bound, phone: '', expires } }); }
    try { await S.setMany('bookcodes', items); toast(`${toBn(n)}টি কোড তৈরি হলো — এখন কার্ড প্রিন্ট করুন`, 'ok'); reload(); } catch (e) { toast(e.message, 'bad'); }
  });
  $('#gQGo', v).onclick = once($('#gQGo', v), async () => {
    const id = cleanCode($('#gQ', v).value);
    const c = id ? await S.getOne('bookcodes', id).catch(() => null) : null;
    const out = $('#gQOut', v);
    if (!c) { out.innerHTML = '<p class="bad-text">এমন কোড নেই।</p>'; return; }
    let who = '';
    if (c.by && c.by !== 'void') { const u = await S.getOne('users', c.by).catch(() => null); who = u ? `${esc(u.name || '')} ${u.sid ? '· ' + esc(u.sid) : ''} ${u.phone ? '· ' + esc(u.phone) : ''}` : esc(c.by); }
    out.innerHTML = `<p><b class="code">${esc(showCode(c.id))}</b> · ${esc(c.batch)} · ${esc(giftWhat(c))}${c.phone ? ` · নম্বর ${esc(c.phone)}` : c.bound ? ' · নম্বরে বাঁধা (এখনো যুক্ত নয়)' : ''}${c.expires ? ` · মেয়াদ ${fmtDate(c.expires)}${c.expires < Date.now() ? ' (শেষ)' : ''}` : ''}<br>${c.by === 'void' ? '<span class="chip bad">বাতিল করা</span>' : c.used ? `<span class="chip ok">ব্যবহৃত</span> ${who} · ${c.usedAt ? fmtDate(c.usedAt) : ''}` : '<span class="chip">এখনো ব্যবহার হয়নি</span> <button class="btn small ghost" id="gVoid">বাতিল করো (হারানো/ফাঁস হওয়া কার্ড)</button>'}</p>`;
    if ($('#gVoid', out)) $('#gVoid', out).onclick = once($('#gVoid', out), async () => { await S.setOne('bookcodes', c.id, { used: true, by: 'void', usedAt: Date.now() }); toast('কোড বাতিল হলো', 'ok'); reload(); });
  });
  const unused = (B) => B.codes.filter((c) => !c.used);
  $$('[data-gd]', v).forEach((b) => b.onclick = once(b, async () => {
    const B = bl[+b.dataset.gd]; const l = unused(B);
    if (!l.length) return toast('অব্যবহৃত কোড নেই', 'bad');
    if (l.length > 100 && !(await confirmBox(`${toBn(Math.ceil(l.length / 10))}টি পাতার ছবি ডাউনলোড হবে। চালিয়ে যাবেন?`, 'ডাউনলোড'))) return null;
    await (await import('./cards.js')).downloadSheets(l, `orbit-cards-${B.name.replace(/[^\p{L}\p{N}]+/gu, '-')}`);
    return null;
  }));
  $$('[data-gp]', v).forEach((b) => b.onclick = once(b, async () => { const B = bl[+b.dataset.gp]; const l = unused(B); if (!l.length) return toast('অব্যবহৃত কোড নেই', 'bad'); await (await import('./cards.js')).printSheets(l, `গিফট কার্ড — ${B.name}`); return null; }));
  $$('[data-gc]', v).forEach((b) => b.onclick = () => { const B = bl[+b.dataset.gc]; import('./admin-tools.js').then((m) => m.downloadCSV(`gift-codes-${B.name}.csv`, ['code', 'link', 'gift', 'valid_until', 'used'], B.codes.map((c) => [showCode(c.id), `${base()}#/gift/${c.id}`, giftWhat(c), c.expires ? new Date(c.expires).toISOString().slice(0, 10) : '', c.used ? 'yes' : '']))); });
  $$('[data-gx]', v).forEach((b) => b.onclick = once(b, async () => {
    const B = bl[+b.dataset.gx]; const un = B.codes.filter((c) => !c.used);
    if (!un.length) return toast('অব্যবহৃত কোড নেই', 'bad');
    if (!(await confirmBox(`${esc(B.name)} — ${toBn(un.length)}টি অব্যবহৃত কোড মুছে যাবে। এগুলো ছাপা হয়ে থাকলে আর কাজ করবে না। নিশ্চিত?`, 'মুছুন'))) return;
    for (const c of un) await S.delOne('bookcodes', c.id).catch(() => {});
    toast('মুছে ফেলা হলো', 'ok'); reload();
  }));
}
