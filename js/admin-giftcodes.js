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
  for (const c of all) { const b = batches[c.batch] || (batches[c.batch] = { name: c.batch, n: 0, used: 0, r: c.r, days: c.days, amount: c.amount, course: c.course, at: c.createdAt || 0, codes: [] }); b.n++; if (c.used) b.used++; b.codes.push(c); }
  const bl = Object.values(batches).sort((a, b) => b.at - a.at);
  v.innerHTML = `<div class="card"><p class="small" style="margin:0"><b>কাকে কী দেবেন:</b><br>• যার অ্যাপে অ্যাকাউন্ট আছে: বই পৌঁছালে দিন <b>নিজে থেকে</b> যোগ হয়, কোড লাগে না।<br>• নতুন ক্রেতা: <b>কোড</b> দিন — নিচে ব্যাচ বানিয়ে কার্ড প্রিন্ট করে বইয়ে দিন, অথবা অর্ডারের পাশে "কোড বানান" চাপুন।<br>অর্ডারের তালিকায় লেখা থাকে কে নতুন আর কার অ্যাকাউন্ট আছে।</p></div>
    <div class="card"><h3 style="margin-top:0">বইয়ের গিফট কোড</h3>
      <p class="small muted" style="margin:0 0 10px">প্রতিটা ছাপা বইয়ের ভেতরে একটা কার্ড/স্টিকার — তাতে একটা কোড আর QR। ছাত্র বই হাতে পেয়ে অ্যাপে কোড বসালে (বা QR স্ক্যান করলে) উপহার পায়। ক্যাশ অন ডেলিভারিতে অর্ডার দিয়ে বই না নিলে কেউ কিছু পায় না — অপব্যবহারের সুযোগ নেই। প্রতিটা কোড একবারই চলে।</p>
      <label class="field"><span>হোমপেজ, দোকান আর বইয়ের পাতায় যে প্রতিশ্রুতি দেখাবে</span><input id="gT" maxlength="90" value="${esc(giftText(cfg))}"></label>
      <div class="row-end"><button class="btn small ghost" id="gTGo">সংরক্ষণ</button></div></div>
    <div class="card"><h3 style="margin-top:0">অ্যাপ ইনস্টল উপহার</h3><p class="small muted">ইনস্টল করা অ্যাপে ঢুকলে ছাত্র একবার গিফট বোনাস পায়; তারপর প্রথমবার রিচার্জ করলে আরও বোনাস। বোনাস শুধু কোর্স, প্ল্যান ও ক্যাম্পেইনে চলে — বইয়ে নয়। ০ দিলে বন্ধ।</p>
      <div class="form-row3"><label class="field"><span>ইনস্টল উপহার (৳)</span><input id="aG" type="number" min="0" value="${cfg.appGift ?? 200}"></label><label class="field"><span>রিচার্জ বোনাস (৳)</span><input id="aM" type="number" min="0" value="${cfg.appMatch ?? 200}"></label><label class="field"><span>কমপক্ষে রিচার্জ (৳)</span><input id="aN" type="number" min="10" value="${cfg.appMatchMin ?? 200}"></label></div>
      <div class="row-end"><button class="btn small ghost" id="aGo">সংরক্ষণ</button></div></div>
    <div class="card"><h3 style="margin-top:0">${ic('plus')} নতুন কোডের ব্যাচ</h3>
      <div class="form-row"><label class="field"><span>ব্যাচের নাম (যেমন: SSC পদার্থবিজ্ঞান — ২০২৭ ১ম মুদ্রণ)</span><input id="gB" maxlength="60"></label>
        <label class="field"><span>কয়টা কোড (যত কপি ছাপা হবে)</span><input id="gN" type="number" min="1" max="3000" value="500"></label></div>
      <div class="form-row"><label class="field"><span>উপহার</span><select id="gR"><option value="plan">সব অধ্যায় ফ্রি (দিন)</option><option value="money">ওয়ালেটে টাকা</option><option value="course">একটা কোর্স ফ্রি</option></select></label><label class="field" id="gCW" hidden><span>কোন কোর্স</span><select id="gC">${courses.filter((x) => !x.demo).map((x) => `<option value="${esc(x.id)}">${esc(x.title)}</option>`).join('')}</select></label>
        <label class="field"><span id="gVL">কত দিন</span><input id="gV" type="number" min="1" max="3650" value="30"></label></div>
      <div class="row-end"><button class="btn" id="gMake">${ic('sparkle')} কোড তৈরি করো</button></div></div>
    <div class="card"><h3 style="margin-top:0">${ic('search')} একটা কোড খোঁজো</h3><div class="gift-in"><input class="input" id="gQ" placeholder="OB-XXXX-XXXX"><button class="btn ghost" id="gQGo">খোঁজো</button></div><div id="gQOut"></div></div>
    ${bl.length ? bl.map((b, i) => `<div class="card"><div class="row-between"><div><b>${esc(b.name)}</b><br><span class="small muted">${toBn(b.n)}টি কোড · ${esc(giftWhat(b))} · ${b.at ? fmtDate(b.at) : ''}</span></div>
        <span class="chip ${b.used ? 'ok' : ''}">ব্যবহার ${toBn(b.used)}/${toBn(b.n)} (${toBn(Math.round((b.used / b.n) * 100))}%)</span></div>
        <div class="in-fun"><i><em style="width:${(b.used / b.n) * 100}%"></em></i></div>
        <div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn small" data-gp="${i}">কার্ড প্রিন্ট (QR সহ)</button><button class="btn small ghost" data-gc="${i}">${ic('download')} CSV (প্রেসের জন্য)</button><button class="btn small ghost" data-gx="${i}">${ic('trash')} অব্যবহৃত কোড মুছো</button></div></div>`).join('')
      : '<div class="card empty-state">এখনো কোনো কোড নেই। উপরে ব্যাচ তৈরি করুন, তারপর কার্ড প্রিন্ট করে বইয়ে দিন।</div>'}`;
  const reload = () => renderGiftCodes(v, X);
  $('#gR', v).onchange = (e) => { const m = e.target.value === 'money'; $('#gCW', v).hidden = e.target.value !== 'course'; $('#gV', v).closest('.field').hidden = e.target.value === 'course'; $('#gVL', v).textContent = m ? 'কত টাকা' : 'কত দিন'; $('#gV', v).value = m ? 100 : 30; };
  $('#aGo', v).onclick = once($('#aGo', v), async () => { const n = (id) => Math.max(0, Math.round(+$(id, v).value || 0)); await S.saveAppSettings({ appGift: n('#aG'), appMatch: n('#aM'), appMatchMin: n('#aN') }); toast('সংরক্ষণ হয়েছে', 'ok'); });
  $('#gTGo', v).onclick = once($('#gTGo', v), async () => { await S.saveAppSettings({ giftText: $('#gT', v).value.trim() }); toast('সংরক্ষণ হয়েছে', 'ok'); });
  $('#gMake', v).onclick = once($('#gMake', v), async () => {
    const name = $('#gB', v).value.trim();
    const n = Math.round(+$('#gN', v).value || 0);
    const r = $('#gR', v).value; const val = Math.round(+$('#gV', v).value || 0);
    if (!name) return toast('ব্যাচের নাম দিন', 'bad');
    if (batches[name]) return toast('এই নামে ব্যাচ আছে — অন্য নাম দিন', 'bad');
    if (n < 1 || n > 3000) return toast('১ থেকে ৩০০০টা কোড', 'bad');
    const course = r === 'course' ? courses.find((x) => x.id === $('#gC', v).value) : null;
    if (r === 'course' && !course) return toast('আগে একটা কোর্স বানান', 'bad');
    const gift = course ? { r, cid: course.id, course: course.title.slice(0, 60) } : { r, ...(r === 'money' ? { amount: val } : { days: val }) };
    if (!course && val < 1) return toast(r === 'money' ? 'টাকার পরিমাণ দিন' : 'দিন সংখ্যা দিন', 'bad');
    if (!(await confirmBox(`<b>${toBn(n)}টি কোড</b> — প্রতিটায় ${esc(giftWhat(gift))}। তৈরি করবেন?`, 'তৈরি করুন'))) return;
    const have = new Set(all.map((c) => c.id)); const items = [];
    while (items.length < n) { const id = newCode(); if (have.has(id)) continue; have.add(id); items.push({ id, data: { ...gift, batch: name, used: false, by: '' } }); }
    try { await S.setMany('bookcodes', items); toast(`${toBn(n)}টি কোড তৈরি হলো — এখন কার্ড প্রিন্ট করুন`, 'ok'); reload(); } catch (e) { toast(e.message, 'bad'); }
  });
  $('#gQGo', v).onclick = once($('#gQGo', v), async () => {
    const id = cleanCode($('#gQ', v).value);
    const c = id ? await S.getOne('bookcodes', id).catch(() => null) : null;
    const out = $('#gQOut', v);
    if (!c) { out.innerHTML = '<p class="bad-text">এমন কোড নেই।</p>'; return; }
    let who = '';
    if (c.by && c.by !== 'void') { const u = await S.getOne('users', c.by).catch(() => null); who = u ? `${esc(u.name || '')} ${u.sid ? '· ' + esc(u.sid) : ''} ${u.phone ? '· ' + esc(u.phone) : ''}` : esc(c.by); }
    out.innerHTML = `<p><b class="code">${esc(showCode(c.id))}</b> · ${esc(c.batch)} · ${esc(giftWhat(c))}<br>${c.by === 'void' ? '<span class="chip bad">বাতিল করা</span>' : c.used ? `<span class="chip ok">ব্যবহৃত</span> ${who} · ${c.usedAt ? fmtDate(c.usedAt) : ''}` : '<span class="chip">এখনো ব্যবহার হয়নি</span> <button class="btn small ghost" id="gVoid">বাতিল করো (হারানো/ফাঁস হওয়া কার্ড)</button>'}</p>`;
    if ($('#gVoid', out)) $('#gVoid', out).onclick = once($('#gVoid', out), async () => { await S.setOne('bookcodes', c.id, { used: true, by: 'void', usedAt: Date.now() }); toast('কোড বাতিল হলো', 'ok'); reload(); });
  });
  $$('[data-gp]', v).forEach((b) => b.onclick = () => printCards(bl[+b.dataset.gp]));
  $$('[data-gc]', v).forEach((b) => b.onclick = () => { const B = bl[+b.dataset.gc]; import('./admin-tools.js').then((m) => m.downloadCSV(`gift-codes-${B.name}.csv`, ['code', 'link', 'gift', 'used'], B.codes.map((c) => [showCode(c.id), `${base()}#/gift/${c.id}`, giftWhat(c), c.used ? 'yes' : '']))); });
  $$('[data-gx]', v).forEach((b) => b.onclick = once(b, async () => {
    const B = bl[+b.dataset.gx]; const un = B.codes.filter((c) => !c.used);
    if (!un.length) return toast('অব্যবহৃত কোড নেই', 'bad');
    if (!(await confirmBox(`${esc(B.name)} — ${toBn(un.length)}টি অব্যবহৃত কোড মুছে যাবে। এগুলো ছাপা হয়ে থাকলে আর কাজ করবে না। নিশ্চিত?`, 'মুছুন'))) return;
    for (const c of un) await S.delOne('bookcodes', c.id).catch(() => {});
    toast('মুছে ফেলা হলো', 'ok'); reload();
  }));
}

// cards to cut and put in the books: 3 across, code + QR that opens the gift page
function printCards(B) {
  const un = B.codes.filter((c) => !c.used);
  const qr = (u) => `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=2&data=${encodeURIComponent(u)}`;
  import('./admin-tools.js').then((m) => m.printWin(`গিফট কোড — ${B.name}`, `<style>.gc{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.gk{border:1.5px dashed #555;border-radius:10px;padding:8px;display:flex;gap:8px;align-items:center;page-break-inside:avoid}.gk img{width:84px;height:84px}.gk b{display:block;font-size:12px}.gk .cd{font-size:15px;font-weight:800;letter-spacing:1px;border:1.5px solid #111;border-radius:6px;padding:2px 6px;margin:4px 0;display:inline-block;font-family:monospace}.gk small{font-size:10px;color:#444;line-height:1.3;display:block}</style>
    <div class="muted noprint">${esc(B.name)} · ${toBn(un.length)}টি অব্যবহৃত কোড। কেটে প্রতিটা বইয়ে একটা দিন।</div>
    <div class="gc">${un.map((c) => `<div class="gk"><img src="${qr(`${base()}#/gift/${c.id}`)}" alt=""><div><b>Orbit Academy গিফট কোড</b><span class="cd">${esc(showCode(c.id))}</span><small>${esc(giftWhat(c))} — QR স্ক্যান করো বা অ্যাপে "গিফট কোড"-এ লেখো। একবারই চলবে।</small></div></div>`).join('')}</div>`));
}
