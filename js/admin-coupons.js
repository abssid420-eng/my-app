// Admin: coupon codes and refer-and-earn.
// Coupons: % or ৳ off, optional cap and minimum order, end date, on/off; each shows how many orders
// used it and how much they brought. A ready ad link (…#/shop?c=CODE) fills the code by itself.
// Refer-and-earn: on/off, the friend's discount and the student's reward; the top referrers.
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, icon, once, fmtDate } from './ui.js';
import { isReferCode } from './coupon.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const siteBase = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const toLocal = (ms) => { if (!ms) return ''; const d = new Date(ms - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg || 'কপি হয়েছে', 'ok'); } catch { modal(`<h2>কপি করুন</h2><input class="input" readonly value="${esc(t)}">`); } };

// the tab shown on the offers page (kept while the page is drawn again)
let cpTab = 'coupons';
export async function renderCoupons(v, X) {
  const S = X.S;
  v.innerHTML = '<div class="spinner"></div>';
  const [all, orders, guests, cfg, prods, coms] = await Promise.all([S.list('coupons').catch(() => []), S.list('orders').catch(() => []), S.list('guestOrders').catch(() => []), S.getAppSettings(), S.list('products').catch(() => []), S.list('commissions').catch(() => [])]);
  const comBy = {}; for (const c of coms) { const x = comBy[c.tid] || (comBy[c.tid] = { name: c.tname, n: 0, due: 0, paid: 0 }); x.n++; if (c.paid) x.paid += c.amount; else x.due += c.amount; }
  const onSale = prods.filter((p) => p.salePrice > 0 && (p.saleUntil || 0) > Date.now());
  const flashOn = cfg.flash && cfg.flash.until > Date.now();
  const ords = [...orders, ...guests].filter((o) => o.coupon && o.status !== 'cancelled');
  const useOf = (code) => { const l = ords.filter((o) => o.coupon === code); return { n: l.length, sales: l.reduce((a, o) => a + (o.total || 0), 0), off: l.reduce((a, o) => a + (o.discount || 0), 0) }; };
  const gifts = all.filter((c) => c.gift);
  const shop = all.filter((c) => !c.ref && !c.gift && !c.inf).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const refs = all.filter((c) => c.ref).map((c) => ({ ...c, u: useOf(c.id) })).sort((a, b) => b.u.n - a.u.n || (b.refEarned || 0) - (a.refEarned || 0));
  const refOn = cfg.refOn !== false;
  const tot = { n: ords.length, sales: ords.reduce((a, o) => a + (o.total || 0), 0), off: ords.reduce((a, o) => a + (o.discount || 0), 0) };
  v.innerHTML = `<div class="kpi-mini"><span>কুপনে অর্ডার <b>${toBn(tot.n)}</b></span><span>কুপনে বিক্রি <b>${fmtTk(tot.sales)}</b></span><span>মোট ছাড় দেওয়া <b>${fmtTk(tot.off)}</b></span><span>রেফার কোড <b>${toBn(refs.length)}</b></span></div>
    <nav class="cp-tabs" role="tablist"><button type="button" data-cpt="coupons" class="${cpTab === 'coupons' ? 'on' : ''}">🎟️ কুপন</button><button type="button" data-cpt="flash" class="${cpTab === 'flash' ? 'on' : ''}">⚡ ফ্ল্যাশ সেল</button><button type="button" data-cpt="combo" class="${cpTab === 'combo' ? 'on' : ''}">🧺 কম্বো ও ক্যাশব্যাক</button><button type="button" data-cpt="gift" class="${cpTab === 'gift' ? 'on' : ''}">🎁 গিফট ভাউচার</button><button type="button" data-cpt="deliv" class="${cpTab === 'deliv' ? 'on' : ''}">🚚 ডেলিভারি</button><button type="button" data-cpt="refer" class="${cpTab === 'refer' ? 'on' : ''}">🤝 রেফার</button><button type="button" data-cpt="comm" class="${cpTab === 'comm' ? 'on' : ''}">💼 শিক্ষকের কমিশন</button></nav>
    <section class="cp-sec" data-cps="coupons" ${cpTab === 'coupons' ? '' : 'hidden'}>
    <div class="row-between" style="margin:0 2px 8px"><h3 style="margin:0">${ic('ticket')} কুপন কোড</h3><span class="row" style="gap:8px"><button class="btn" id="cBasic">${ic('plus')} সহজ কুপন</button><button class="btn ghost" id="cNew">${ic('plus')} নতুন কুপন (সব অপশন)</button></span></div>
    <p class="cp-lead">একটা কোড বানান, ক্রেতা অর্ডারের সময় লিখলে ছাড় পাবে। সাধারণ কাজে <b>সহজ কুপন</b>-ই যথেষ্ট।</p>
    ${shop.length ? `<div class="cp-list">${shop.map((c) => { const u = useOf(c.id); const dead = c.until && c.until < Date.now(); return `<div class="cp-row ${c.active && !dead ? '' : 'off'}"><span class="cp-val">${!c.value && c.ship ? '🚚' : c.kind === 'pct' ? toBn(c.value) + '%' : '৳' + toBn(c.value)}</span>
      <div class="grow"><b class="cpn-code">${esc(c.id)}</b>${c.ship ? ' <span class="chip ok">🚚 ফ্রি ডেলিভারি</span>' : ''}${c.pids && c.pids.length ? ` <span class="chip" title="${esc(c.pids.map((id) => (prods.find((x) => x.id === id) || {}).title || id).join(', '))}">${toBn(c.pids.length)}টি প্রোডাক্টে</span>` : ''}${c.hm ? ' <span class="chip">📘 অফার পাতায়</span>' : ''}${c.single ? ` <span class="chip ${c.used ? 'warn' : ''}">${c.used ? 'ব্যবহার হয়ে গেছে' : 'একবার'}</span>` : ''} ${c.active && !dead ? '<span class="chip ok">চালু</span>' : dead ? '<span class="chip warn">মেয়াদ শেষ</span>' : '<span class="chip">বন্ধ</span>'}
        <br><span class="small muted">${esc(c.note || '')}${c.min ? ` · কমপক্ষে ${fmtTk(c.min)}` : ''}${c.max ? ` · সর্বোচ্চ ${fmtTk(c.max)} ছাড়` : ''}${c.until ? ` · ${fmtDate(c.until)} পর্যন্ত` : ''}</span>
        <br><span class="small">ব্যবহার <b>${toBn(u.n)}</b> বার · বিক্রি <b>${fmtTk(u.sales)}</b> · ছাড় দেওয়া ${fmtTk(u.off)}</span></div>
      <span class="cp-act"><button class="btn small" data-cl="${esc(c.id)}">${ic('copy')} লিংক</button>${c.hm ? `<button class="btn small ghost" data-chm="${esc(c.id)}">${ic('copy')} অফার লিংক</button>` : ''}<button class="btn small ghost" title="এডিট" data-ce="${esc(c.id)}">${ic('edit')}</button><button class="btn small ghost" data-ct="${esc(c.id)}">${c.active ? 'বন্ধ' : 'চালু'}</button><button class="btn small ghost" title="মুছুন" data-cd="${esc(c.id)}">${ic('trash')}</button></span></div>`; }).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('ticket')}</div>এখনো কোনো কুপন নেই। যেমন: <b>SSC27</b> — ১০% ছাড়, সর্বোচ্চ ৳১০০।</div>`}
    </section>
    <section class="cp-sec" data-cps="flash" ${cpTab === 'flash' ? '' : 'hidden'}>
    <div class="card flash-admin"><h3>ফ্ল্যাশ সেল</h3>${flashOn ? `<p class="ok-text"><b>চলছে:</b> ${esc(cfg.flash.title || '')} · ${toBn(cfg.flash.pct)}% ছাড় · ${toBn(onSale.length)}টি বইয়ে · শেষ হবে <b data-until="${cfg.flash.until}"></b></p><button class="btn ghost" id="fStop">সেল এখনই বন্ধ করুন</button>`
      : `<p class="small muted">বাছাই করা বইয়ে নির্দিষ্ট সময়ের জন্য ছাড়। দোকানের উপরে কাউন্টডাউন ব্যানার আর বইয়ে "⚡ ফ্ল্যাশ সেল" দেখাবে; সময় শেষ হলে দাম নিজে থেকে আগের মতো হয়ে যায়।</p>
      <div class="form-row"><label class="field"><span>শিরোনাম</span><input id="fT" value="ফ্ল্যাশ সেল — আজই শেষ!"></label><label class="field"><span>ছাড় (%)</span><input id="fP" type="number" min="1" max="80" value="15"></label></div>
      <div class="form-row"><label class="field"><span>শুরু</span><input id="fFrom" type="datetime-local" value="${toLocal(Date.now())}"></label><label class="field"><span>শেষ</span><input id="fTo" type="datetime-local" value="${toLocal(Date.now() + 86400000)}"></label></div>
      <details class="cp-pick"><summary>কোন বইয়ে সেল? <small class="muted" id="fCnt"></small></summary><label class="check"><input type="checkbox" id="fAll" checked> <b>সব বই বাছুন</b></label><div class="lp-extras" id="fList">${prods.filter((p) => p.published && !p.demo).map((p) => `<label class="check"><input type="checkbox" value="${esc(p.id)}" checked> ${esc(p.title)} <span class="muted small">${fmtTk(p.price)}</span></label>`).join('') || '<span class="muted small">পাবলিশড বই নেই।</span>'}</div></details>
      <div class="row-end" style="margin-top:8px"><button class="btn" id="fGo">সেল চালু করুন</button></div>`}</div>
    </section>
    <section class="cp-sec" data-cps="combo" ${cpTab === 'combo' ? '' : 'hidden'}>
      <div class="card"><h3>কম্বো ছাড় ও 💰 ক্যাশব্যাক</h3>
        <label class="check"><input type="checkbox" id="kbOn" ${(cfg.combo || {}).on ? 'checked' : ''}> কম্বো চালু — যেকোনো কয়েকটা বই একসাথে নিলে পুরো অর্ডারে ছাড় (কুপন দিলে কম্বো খাটে না)</label>
        <div class="form-row"><label class="field"><span>কয়টা বই হলে</span><input id="kbN" type="number" min="2" value="${(cfg.combo || {}).n || 3}"></label><label class="field"><span>ছাড় (%)</span><input id="kbP" type="number" min="1" max="50" value="${(cfg.combo || {}).pct || 10}"></label></div>
        <label class="check"><input type="checkbox" id="cbOn" ${(cfg.cashback || {}).on ? 'checked' : ''}> ক্যাশব্যাক চালু — অ্যাকাউন্ট থেকে কেনা বই পৌঁছালে বইয়ের দামের কিছু অংশ ওয়ালেটে (MCQ প্ল্যান বা পরের বই কিনতে কাজে লাগবে)</label>
        <div class="form-row"><label class="field"><span>ক্যাশব্যাক (%)</span><input id="cbP" type="number" min="1" max="30" value="${(cfg.cashback || {}).pct || 5}"></label><label class="field"><span>সর্বোচ্চ (৳, ০ = সীমা নেই)</span><input id="cbM" type="number" min="0" value="${(cfg.cashback || {}).max || 50}"></label></div>
        <div class="form-row"><label class="field"><span>দৈনিক চ্যালেঞ্জ পুরস্কারের কুপন কোড (খালি = বন্ধ)</span><input id="drC" value="${esc((cfg.dailyReward || {}).code || "")}" placeholder="যেমন: DAILY7"></label><label class="field"><span>টানা কত দিন</span><input id="drD" type="number" min="3" max="30" value="${(cfg.dailyReward || {}).days || 7}"></label></div>
        <div class="row-end"><button class="btn small" id="kbSave">সেভ</button></div></div>
    </section>
    <section class="cp-sec" data-cps="gift" ${cpTab === 'gift' ? '' : 'hidden'}>
      <div class="card"><h3>গিফট ভাউচার</h3><p class="small muted">একবারই ব্যবহার করা যায় এমন কোড — পুরস্কার, অভিভাবকের গিফট বা দোকানে বিক্রির জন্য। প্রিন্ট করে দিন।</p>
        <div class="form-row"><label class="field"><span>কয়টা</span><input id="gvN" type="number" min="1" max="200" value="10"></label><label class="field"><span>প্রতিটার দাম (৳)</span><input id="gvV" type="number" min="10" value="100"></label></div>
        <div class="form-row"><label class="field"><span>মেয়াদ শেষ (খালি = নেই)</span><input id="gvU" type="date"></label><label class="field"><span>নোট</span><input id="gvNote" placeholder="যেমন: বিজ্ঞান মেলার পুরস্কার"></label></div>
        <div class="row-end"><button class="btn" id="gvGo">ভাউচার বানান ও প্রিন্ট</button></div>
        ${gifts.length ? `<p class="small" style="margin:8px 0 0">মোট ${toBn(gifts.length)}টি · ব্যবহার হয়েছে <b>${toBn(gifts.filter((g) => g.used).length)}</b> · বাকি ${toBn(gifts.filter((g) => !g.used).length)} <button class="linkbtn small" id="gvPr">অব্যবহৃতগুলো আবার প্রিন্ট</button></p>` : ''}</div>
    </section>
    <section class="cp-sec" data-cps="deliv" ${cpTab === 'deliv' ? '' : 'hidden'}>
    <div class="card"><h3>ডেলিভারি ও অ্যাডভান্স পেমেন্ট</h3>
      <div class="form-row"><label class="field"><span>এত টাকার বেশি অর্ডারে ডেলিভারি ফ্রি (০ = বন্ধ)</span><input id="dFree" type="number" min="0" value="${cfg.freeOver || 0}"></label><label class="field"><span>ডেলিভারি চার্জ — ঢাকার বাইরে / সারাদেশ (৳)</span><input id="dFee2" type="number" min="0" value="${cfg.deliveryFee ?? 60}"></label></div>
      <label class="field"><span>ঢাকার ভেতরে ডেলিভারি চার্জ (৳, ০ = সব জায়গায় একই)</span><input id="dIn" type="number" min="0" value="${cfg.feeIn || 0}"></label>
      <label class="check"><input type="checkbox" id="aOn" ${cfg.advOn ? 'checked' : ''}> বই অর্ডারে অ্যাডভান্স পেমেন্ট চালু (ছাত্র সরাসরি অনলাইন গেটওয়েতে দেয়)</label>
      <label class="check"><input type="checkbox" id="aShip" ${cfg.advFreeShip ? 'checked' : ''}> অ্যাডভান্স দিলে ডেলিভারি ফ্রি (বাতিল কমে)</label>
      <div class="row-end"><button class="btn small" id="dSave2">${ic('check')} সেভ</button></div></div>
    </section>
    <section class="cp-sec" data-cps="refer" ${cpTab === 'refer' ? '' : 'hidden'}>
    <div class="card"><div class="row-between"><h3 style="margin:0">বন্ধুকে রেফার করে আয়</h3><label class="switch-row"><input type="checkbox" id="rOn" ${refOn ? 'checked' : ''}> চালু</label></div>
      <p class="small muted">প্রত্যেক ছাত্রের ওয়ালেট পাতায় নিজের কোড আর শেয়ার বোতাম থাকে। বন্ধু সেই কোডে কিনলে ছাড় পায়; বই <b>পৌঁছানোর পর</b> (অবস্থা "পৌঁছেছে" করলে) ছাত্রের ওয়ালেটে পুরস্কার নিজে থেকে যোগ হয় — একবারই। নিজের নম্বরে নিজের কোডে অর্ডার হলে পুরস্কার যায় না।</p>
      <div class="form-row"><label class="field"><span>বন্ধু যত টাকা ছাড় পাবে (৳)</span><input id="rDisc" type="number" min="0" value="${cfg.refDisc ?? 30}"></label><label class="field"><span>রেফারকারী যত টাকা পাবে (৳)</span><input id="rGet" type="number" min="0" value="${cfg.refReward ?? 30}"></label></div>
      <div class="form-row"><label class="field"><span>অ্যাপে যোগ দিলে দুজনেই যত ফ্রি অধ্যায় পাবে (০ = বন্ধ)</span><input id="rFree" type="number" min="0" max="10" value="${cfg.refFree ?? 2}"></label><label class="field"><span>একজন রেফার করে সর্বোচ্চ কত ফ্রি অধ্যায় পাবে</span><input id="rFreeMax" type="number" min="0" max="200" value="${cfg.refFreeMax ?? 20}"></label></div>
      <p class="small muted">বন্ধু রেফার লিংকে ঢুকে নতুন অ্যাকাউন্ট খুললে (৭ দিনের মধ্যে) দুজনের ফ্রি অধ্যায় বাড়ে — একজন একবারই পায়, নিজের কোড নিজে খাটে না।</p>
      <div class="row-end"><button class="btn small" id="rSave">${ic('check')} সেভ</button></div>
      <p class="small muted" style="margin:6px 0 0">নতুন ছাড়ের অঙ্ক নতুন কোডগুলোয় খাটবে; আগে তৈরি কোড আগের অঙ্কে থাকে।</p></div>
    <div class="card"><h3>সেরা রেফারকারী</h3>${refs.filter((r) => r.u.n || r.refCount).length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>কোড</th><th>বন্ধুর অর্ডার</th><th>বিক্রি</th><th>পুরস্কার পেয়েছে</th></tr></thead><tbody>
      ${refs.filter((r) => r.u.n || r.refCount).slice(0, 30).map((r) => `<tr><td><b>${esc(r.id)}</b></td><td>${toBn(r.u.n)}</td><td>${fmtTk(r.u.sales)}</td><td>${fmtTk(r.refEarned || 0)} (${toBn(r.refCount || 0)} বার)</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted small" style="margin:0">এখনো কেউ রেফার কোডে কেনেনি।</p>'}</div>
    </section>
    <section class="cp-sec" data-cps="comm" ${cpTab === 'comm' ? '' : 'hidden'}>
    <div class="card"><h3>শিক্ষকদের কমিশন</h3><p class="small muted">কুপন বানানোর সময় শিক্ষক বেছে দিলে সেই কোডে বিক্রি পৌঁছালে কমিশন এখানে জমা হয়। নিজের বিকাশ/নগদ থেকে পাঠিয়ে "পেমেন্ট করেছি" চাপুন।</p>
      ${Object.keys(comBy).length ? Object.entries(comBy).map(([tid, x]) => `<div class="txrow"><span><b>${esc(x.name || 'শিক্ষক')}</b><br><span class="small muted">${toBn(x.n)}টি বিক্রি · মোট পেয়েছেন ${fmtTk(x.paid)}</span></span><span class="row"><b>পাওনা ${fmtTk(x.due)}</b>${x.due ? `<button class="btn small ok" data-cpay="${esc(tid)}">পেমেন্ট করেছি</button>` : ''}</span></div>`).join('') : '<p class="muted small" style="margin:0">এখনো কোনো কমিশন নেই।</p>'}</div>
    </section>`;
  const reload = () => renderCoupons(v, X);
  $$('[data-cpt]', v).forEach((b) => b.onclick = () => { cpTab = b.dataset.cpt; $$('[data-cpt]', v).forEach((x) => x.classList.toggle('on', x === b)); $$('[data-cps]', v).forEach((s) => { s.hidden = s.dataset.cps !== cpTab; }); });
  if ($('#fAll', v)) {
    const fb = () => $$('#fList input', v); const fc = () => { const n = fb().filter((x) => x.checked).length; $('#fCnt', v).textContent = `${toBn(n)}টি বাছাই`; $('#fAll', v).checked = n === fb().length; };
    fb().forEach((x) => x.addEventListener('change', fc)); $('#fAll', v).onchange = () => { fb().forEach((x) => { x.checked = $('#fAll', v).checked; }); fc(); }; fc();
  }
  if ($('#fGo', v)) $('#fGo', v).onclick = once($('#fGo', v), async () => {
    const pct = Math.round(+$('#fP', v).value || 0);
    const from = new Date($('#fFrom', v).value).getTime() || Date.now();
    const until = new Date($('#fTo', v).value).getTime();
    const ids = $$('#fList input:checked', v).map((x) => x.value);
    if (pct < 1 || pct > 80) return toast('ছাড় ১–৮০% দিন', 'bad');
    if (!until || until <= Math.max(from, Date.now())) return toast('শেষের সময় ঠিক করুন', 'bad');
    if (!ids.length) return toast('অন্তত একটা বই বাছুন', 'bad');
    const tools = await import('./admin-tools.js');
    for (const id of ids) { const p = prods.find((x) => x.id === id); const sp = Math.max(1, Math.round(p.price * (1 - pct / 100))); await S.setOne('products', id, { salePrice: sp, saleFrom: from, saleUntil: until }); if (from <= Date.now()) await tools.notifyPriceDrop(S, id, sp, p.title); }
    await S.saveAppSettings({ flash: { title: $('#fT', v).value.trim().slice(0, 60), pct, from, until } });
    toast(`⚡ ${toBn(ids.length)}টি বইয়ে সেল চালু হলো`, 'ok'); reload();
  });
  if ($('#fStop', v)) $('#fStop', v).onclick = once($('#fStop', v), async () => {
    if (!(await confirmBox('ফ্ল্যাশ সেল এখনই বন্ধ করবেন? দাম আগের মতো হয়ে যাবে।', 'বন্ধ করুন'))) return;
    for (const p of onSale) await S.setOne('products', p.id, { salePrice: 0, saleUntil: 0, saleFrom: 0 });
    await S.saveAppSettings({ flash: { until: 0 } });
    toast('সেল বন্ধ হয়েছে', 'ok'); reload();
  });
  $('#dSave2', v).onclick = once($('#dSave2', v), async () => {
    const advOn = $('#aOn', v).checked;
    await S.saveAppSettings({ freeOver: Math.max(0, Math.round(+$('#dFree', v).value || 0)), deliveryFee: Math.max(0, Math.round(+$('#dFee2', v).value || 0)), feeIn: Math.max(0, Math.round(+$('#dIn', v).value || 0)), advOn, advFreeShip: $('#aShip', v).checked });
    toast('সেভ হয়েছে', 'ok'); reload();
  });
  $('#kbSave', v).onclick = once($('#kbSave', v), async () => {
    await S.saveAppSettings({ combo: { on: $('#kbOn', v).checked, n: Math.max(2, Math.round(+$('#kbN', v).value || 3)), pct: Math.min(50, Math.max(1, Math.round(+$('#kbP', v).value || 10))) }, cashback: { on: $('#cbOn', v).checked, pct: Math.min(30, Math.max(1, Math.round(+$('#cbP', v).value || 5))), max: Math.max(0, Math.round(+$('#cbM', v).value || 0)) }, dailyReward: { code: $('#drC', v).value.trim().toUpperCase(), days: Math.min(30, Math.max(3, Math.round(+$('#drD', v).value || 7))) } });
    toast('সেভ হয়েছে', 'ok'); reload();
  });
  const printVouchers = (list) => {
    const w = window.open('', '_blank'); if (!w) return toast('পপ-আপ চালু করুন', 'bad');
    w.document.write(`<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8"><title>গিফট ভাউচার</title><style>body{font-family:'Noto Sans Bengali',system-ui,sans-serif;margin:12px}.g{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.v{border:2px dashed #7c3aed;border-radius:14px;padding:14px;text-align:center;page-break-inside:avoid}.v b{display:block;font-size:26px;color:#7c3aed}.c{font-family:monospace;font-size:20px;letter-spacing:2px;border:1.5px solid #111;border-radius:8px;padding:4px;margin:6px 0}small{color:#555}</style></head><body><div class="g">${list.map((g) => `<div class="v">Orbit Academy গিফট ভাউচার<b>৳${g.value}</b><div class="c">${g.id}</div><small>বই কেনার সময় কার্টে কোডটা দিন · একবারই ব্যবহারযোগ্য${g.until ? ' · মেয়াদ ' + new Date(g.until).toLocaleDateString('bn-BD') : ''}</small></div>`).join('')}</div><script>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  };
  $('#gvGo', v).onclick = once($('#gvGo', v), async () => {
    const n = Math.min(200, Math.max(1, Math.round(+$('#gvN', v).value || 0))); const value = Math.max(10, Math.round(+$('#gvV', v).value || 0));
    const until = $('#gvU', v).value ? new Date($('#gvU', v).value + 'T23:59:00').getTime() : 0;
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const made = [];
    for (let i = 0; i < n; i++) {
      const id = 'G' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => A[b % A.length]).join('');
      const d = { kind: 'flat', value, single: true, used: false, active: true, until, min: 0, max: 0, note: $('#gvNote', v).value.trim().slice(0, 60) || 'গিফট ভাউচার', gift: true, createdAt: Date.now() };
      await S.setOne('coupons', id, d, false); made.push({ id, ...d });
    }
    toast(`${toBn(n)}টি ভাউচার তৈরি হয়েছে`, 'ok'); printVouchers(made); reload();
  });
  if ($('#gvPr', v)) $('#gvPr', v).onclick = () => printVouchers(gifts.filter((g) => !g.used));
  $$('[data-cpay]', v).forEach((b) => b.onclick = once(b, async () => {
    const x = comBy[b.dataset.cpay];
    if (!(await confirmBox(`${esc(x.name)}-কে ${fmtTk(x.due)} পাঠিয়েছেন?`, 'হ্যাঁ, পাঠিয়েছি'))) return;
    for (const c of coms.filter((y) => y.tid === b.dataset.cpay && !y.paid)) await S.setOne('commissions', c.id, { paid: true, paidAt: Date.now() });
    S.notify(b.dataset.cpay, 'কমিশন পাঠানো হয়েছে', `${fmtTk(x.due)} আপনাকে পাঠানো হয়েছে।`, '');
    toast('পেমেন্ট লেখা হয়েছে', 'ok'); reload();
  }));
  $('#rSave', v).onclick = once($('#rSave', v), async () => {
    await S.saveAppSettings({ refOn: $('#rOn', v).checked, refDisc: Math.max(0, Math.round(+$('#rDisc', v).value || 0)), refReward: Math.max(0, Math.round(+$('#rGet', v).value || 0)), refFree: Math.max(0, Math.min(10, Math.round(+$('#rFree', v).value || 0))), refFreeMax: Math.max(0, Math.min(200, Math.round(+$('#rFreeMax', v).value || 0))) });
    toast('সেভ হয়েছে', 'ok'); reload();
  });
  $('#cNew', v).onclick = () => editCoupon(S, null, reload);
  $('#cBasic', v).onclick = () => basicCoupon(S, null, prods, reload);
  const find = (id) => all.find((c) => c.id === id);
  $$('[data-cl]', v).forEach((b) => b.onclick = () => copy(`${siteBase()}#/shop?c=${b.dataset.cl}`, 'লিংক কপি হয়েছে — যে এই লিংকে আসবে, তার কার্টে কোডটা নিজে বসে যাবে'));
  $$('[data-chm]', v).forEach((b) => b.onclick = () => copy(`${location.origin}/hm?c=${b.dataset.chm}`, 'লিংক কপি হয়েছে — এই লিংকে এলে অফার পাতায় কোডটা নিজে বসে যাবে'));
  $$('[data-ce]', v).forEach((b) => b.onclick = () => { const c = find(b.dataset.ce); if (c.basic) basicCoupon(S, c, prods, reload); else editCoupon(S, c, reload); });
  $$('[data-ct]', v).forEach((b) => b.onclick = once(b, async () => { const c = find(b.dataset.ct); await S.setOne('coupons', c.id, { active: !c.active }); reload(); }));
  $$('[data-cd]', v).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox(`কুপন ${esc(b.dataset.cd)} মুছবেন? আগের অর্ডার থেকে যাবে।`, 'মুছুন'))) return; await S.delOne('coupons', b.dataset.cd); reload(); }));
}

// the short coupon: code, % or ৳ off, free delivery, the last day, and (opened) the products it is for.
// It works everywhere: the shop's cart, the ad landing pages and the Higher Math offer page.
async function basicCoupon(S, c, prods, done) {
  const list = prods.filter((p) => p.published !== false && !p.demo).sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'bn'));
  const pids = new Set((c && c.pids) || []);
  const day = c && c.until ? new Date(c.until - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '';
  const md = modal(`<h2>${ic('ticket')} ${c ? 'কুপন এডিট' : 'সহজ কুপন'}</h2>
    <label class="field"><span>কুপন কোড</span><span class="row" style="gap:6px"><input class="input grow" id="bC" value="${esc(c ? c.id : '')}" ${c ? 'disabled' : ''} maxlength="20" style="text-transform:uppercase" placeholder="যেমন: HSC27">${c ? '' : '<button type="button" class="btn small ghost" id="bGen">🎲 বানান</button>'}</span></label>
    <div class="form-row"><label class="field"><span>ছাড়</span><select class="input" id="bK"><option value="pct" ${!c || c.kind === 'pct' ? 'selected' : ''}>% (শতাংশ)</option><option value="flat" ${c && c.kind === 'flat' ? 'selected' : ''}>৳ (টাকা)</option></select></label>
      <label class="field"><span>কত (শুধু ফ্রি ডেলিভারি হলে ০)</span><input class="input" id="bV" type="number" min="0" value="${c ? c.value || 0 : 10}"></label></div>
    <label class="check"><input type="checkbox" id="bS" ${c && c.ship ? 'checked' : ''}> 🚚 ফ্রি ডেলিভারি</label>
    <label class="field"><span>শেষ তারিখ (খালি = যতদিন চালু রাখবেন)</span><input class="input" id="bU" type="date" value="${day}"></label>
    <details class="b-prod" ${pids.size ? 'open' : ''}><summary>কোন কোন প্রোডাক্টে খাটবে? <small class="muted" id="bPn">${pids.size ? `${toBn(pids.size)}টি বাছাই` : 'কিছু না বাছলে সব প্রোডাক্টে'}</small></summary>
      <label class="check b-all"><input type="checkbox" id="bAll" ${list.length && pids.size === list.length ? 'checked' : ''}> <b>সব প্রোডাক্ট বাছুন</b></label>
      <div class="lp-extras" style="max-height:260px;overflow:auto">${list.map((p) => `<label class="check"><input type="checkbox" value="${esc(p.id)}" ${pids.has(p.id) ? 'checked' : ''}> ${esc(p.title || p.id)} <span class="muted small">${fmtTk(p.price)}</span></label>`).join('')}</div></details>
    <div class="row-end" style="margin-top:12px"><button class="btn" id="bGo">${ic('check')} সেভ</button></div>`, { locked: true });
  const $m = (q) => $(q, md.el);
  const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rnd = () => 'ORB' + Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => AB[b % AB.length]).join('');
  if ($m('#bGen')) $m('#bGen').onclick = () => { $m('#bC').value = rnd(); };
  const boxes = () => $$('.b-prod .lp-extras input', md.el);
  const count = () => { const n = boxes().filter((x) => x.checked).length; $m('#bPn').textContent = n ? `${toBn(n)}টি বাছাই` : 'কিছু না বাছলে সব প্রোডাক্টে'; $m('#bAll').checked = n > 0 && n === boxes().length; };
  boxes().forEach((x) => x.onchange = count);
  $m('#bAll').onchange = () => { boxes().forEach((x) => { x.checked = $m('#bAll').checked; }); count(); };
  $m('#bGo').onclick = once($m('#bGo'), async () => {
    const code = c ? c.id : ($m('#bC').value.trim() || rnd()).toUpperCase().replace(/\s/g, '');
    if (!/^[A-Z0-9-]{3,20}$/.test(code)) return toast('কোড ৩–২০ অক্ষরের, শুধু A–Z, 0–9', 'bad');
    if (!c && isReferCode(code)) return toast('R দিয়ে শুরু ৭ অক্ষরের কোড ছাত্রদের রেফার কোডের জন্য রাখা — অন্য কোড দিন', 'bad');
    const kind = $m('#bK').value; const value = Math.max(0, Math.round(+$m('#bV').value || 0)); const ship = $m('#bS').checked;
    if (!value && !ship) return toast('ছাড়ের অঙ্ক দিন, বা ফ্রি ডেলিভারি টিক দিন', 'bad');
    if (kind === 'pct' && value > 90) return toast('১–৯০% দিন', 'bad');
    if (!c && (await S.getOne('coupons', code).catch(() => null))) return toast('এই কোড আগেই আছে', 'bad');
    const until = $m('#bU').value ? new Date($m('#bU').value + 'T23:59:00').getTime() : 0;
    const data = { basic: true, kind, value, ship, until, pids: boxes().filter((x) => x.checked).map((x) => x.value), hm: true, active: c ? c.active !== false : true, max: (c && c.max) || 0, min: (c && c.min) || 0, note: (c && c.note) || '' };
    try { await S.setOne('coupons', code, c ? data : { ...data, aff: '', affPct: 0, createdAt: Date.now() }); toast(`সেভ হয়েছে · কোড ${code}`, 'ok'); md.close(); done(); } catch (e) { toast(e.message, 'bad'); }
  });
}

async function editCoupon(S, c, done) {
  const staff = (await S.listStaff().catch(() => [])).filter((s) => s.uid);
  const md = modal(`<h2>${ic('ticket')} ${c ? 'কুপন এডিট' : 'নতুন কুপন'}</h2>
    <label class="field"><span>কোড * (ইংরেজি অক্ষর/সংখ্যা, যেমন SSC27)</span><span class="row" style="gap:6px"><input class="input grow" id="kC" value="${esc(c ? c.id : '')}" ${c ? 'disabled' : ''} maxlength="20" style="text-transform:uppercase">${c ? '' : '<button type="button" class="btn small ghost" id="kGen">🎲 কোড বানান</button>'}</span></label>
    ${c ? '' : '<label class="field"><span>কয়টা কোড বানাবেন (১-এর বেশি হলে প্রতিটা আলাদা, একবারই ব্যবহার করা যাবে; কোডের ঘর খালি রাখুন)</span><input id="kCnt" type="number" min="1" max="200" value="1"></label>'}
    <div class="form-row"><label class="field"><span>ধরন</span><select id="kK"><option value="pct" ${!c || c.kind === 'pct' ? 'selected' : ''}>% ছাড়</option><option value="flat" ${c && c.kind === 'flat' ? 'selected' : ''}>৳ ছাড় (নির্দিষ্ট টাকা)</option></select></label>
      <label class="field"><span>কত *</span><input id="kV" type="number" min="1" value="${c ? c.value : 10}"></label></div>
    <div class="form-row"><label class="field"><span>সর্বোচ্চ ছাড় (৳, % এর জন্য; খালি = সীমা নেই)</span><input id="kX" type="number" min="0" value="${c && c.max ? c.max : ''}"></label>
      <label class="field"><span>কমপক্ষে কত টাকার বই (খালি = যেকোনো)</span><input id="kM" type="number" min="0" value="${c && c.min ? c.min : ''}"></label></div>
    <label class="field"><span>শেষ সময় (খালি = যতদিন চালু রাখবেন)</span><input id="kU" type="datetime-local" value="${toLocal(c && c.until)}"></label>
    <label class="field"><span>নোট (শুধু আপনি দেখবেন — যেমন "ডিসেম্বর ফেসবুক অ্যাড")</span><input id="kN" value="${esc((c && c.note) || '')}"></label>
    <div class="form-row"><label class="field"><span>কোন শিক্ষকের কোড (কমিশন পাবেন; ঐচ্ছিক)</span><select class="input" id="kAff"><option value="">কেউ না</option>${staff.map((s) => `<option value="${esc(s.uid)}" ${c && c.aff === s.uid ? 'selected' : ''}>${esc(s.name || s.uid.slice(0, 6))}</option>`).join('')}</select></label><label class="field"><span>কমিশন (বইয়ের দামের %)</span><input id="kAffP" type="number" min="0" max="40" value="${(c && c.affPct) || 10}"></label></div>
    <label class="check"><input type="checkbox" id="kH" ${!c || c.hm ? 'checked' : ''}> 📘 উচ্চতর গণিত অফার পাতাতেও (/hm) খাটবে</label>
    <label class="check"><input type="checkbox" id="kS" ${c && c.single ? 'checked' : ''}> একবারই ব্যবহার করা যাবে (একটা অর্ডারে)</label>
    <label class="check"><input type="checkbox" id="kA" ${!c || c.active ? 'checked' : ''}> চালু</label>
    <div class="row-end"><button class="btn" id="kGo">${ic('check')} সেভ</button></div>`, { locked: true });
  const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rnd = () => 'ORB' + Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => AB[b % AB.length]).join('');
  if ($('#kGen', md.el)) $('#kGen', md.el).onclick = () => { $('#kC', md.el).value = rnd(); };
  $('#kGo', md.el).onclick = once($('#kGo', md.el), async () => {
    const cnt = c ? 1 : Math.min(200, Math.max(1, Math.round(+(($('#kCnt', md.el) || {}).value) || 1)));
    if (cnt > 1) return makeMany(cnt);
    const code = c ? c.id : ($('#kC', md.el).value.trim() || rnd()).toUpperCase().replace(/\s/g, '');
    if (!/^[A-Z0-9-]{3,20}$/.test(code)) return toast('কোড ৩–২০ অক্ষরের, শুধু A–Z, 0–9', 'bad');
    if (!c && isReferCode(code)) return toast('R দিয়ে শুরু ৭ অক্ষরের কোড ছাত্রদের রেফার কোডের জন্য রাখা — অন্য কোড দিন', 'bad');
    const kind = $('#kK', md.el).value;
    const value = Math.round(+$('#kV', md.el).value || 0);
    if (value < 1 || (kind === 'pct' && value > 90)) return toast(kind === 'pct' ? '১–৯০% দিন' : 'টাকার অঙ্ক দিন', 'bad');
    if (!c && (await S.getOne('coupons', code).catch(() => null))) return toast('এই কোড আগেই আছে', 'bad');
    const aff = $('#kAff', md.el).value;
    const affInfo = aff ? { aff, affName: (staff.find((s) => s.uid === aff) || {}).name || '', affPct: Math.min(40, Math.max(0, Math.round(+$('#kAffP', md.el).value || 0))) } : { aff: '', affPct: 0 };
    const data = { ...affInfo, ...common() };
    try { await S.setOne('coupons', code, c ? data : { ...data, createdAt: Date.now() }); toast(`সেভ হয়েছে · কোড ${code}`, 'ok'); md.close(); done(); } catch (e) { toast(e.message, 'bad'); }
  });
  // the settings every code of this form shares
  function common() {
    return { kind: $('#kK', md.el).value, value: Math.round(+$('#kV', md.el).value || 0), max: Math.max(0, Math.round(+$('#kX', md.el).value || 0)), min: Math.max(0, Math.round(+$('#kM', md.el).value || 0)),
      until: $('#kU', md.el).value ? new Date($('#kU', md.el).value).getTime() : 0, note: $('#kN', md.el).value.trim().slice(0, 80), active: $('#kA', md.el).checked, hm: $('#kH', md.el).checked, single: $('#kS', md.el).checked };
  }
  // many codes at once: each its own, once only; the list to copy comes at the end
  async function makeMany(n) {
    const d = common();
    if (d.value < 1 || (d.kind === 'pct' && d.value > 90)) return toast(d.kind === 'pct' ? '১–৯০% দিন' : 'টাকার অঙ্ক দিন', 'bad');
    const made = [];
    for (let i = 0; i < n * 3 && made.length < n; i++) {
      const code = rnd();
      if (made.includes(code) || (await S.getOne('coupons', code).catch(() => null))) continue;
      try { await S.setOne('coupons', code, { ...d, single: true, aff: '', affPct: 0, batch: d.note || 'একসাথে বানানো', createdAt: Date.now() }); made.push(code); } catch (e) { toast(e.message, 'bad'); break; }
    }
    md.close(); done();
    const txt = made.join('\n');
    const m2 = modal(`<h2>🎟️ ${toBn(made.length)}টি কোড তৈরি হয়েছে</h2><p class="small muted">প্রতিটা একবারই ব্যবহার করা যাবে · ${d.kind === 'pct' ? `${toBn(d.value)}%` : `৳${toBn(d.value)}`} ছাড়${d.hm ? ' · অফার পাতাতেও খাটবে' : ''}</p>
      <textarea class="input" rows="8" readonly style="font-family:monospace">${esc(txt)}</textarea><div class="row-end" style="margin-top:10px"><button class="btn" id="kCp">${ic('copy')} সব কপি করুন</button></div>`);
    $('#kCp', m2.el).onclick = () => copy(txt, 'সব কোড কপি হয়েছে');
  }
}

// ---------------- teachers' commissions (coupons that belong to a teacher) ----------------
export async function myCommissions(el, S, uid) {
  const list = (await S.list('commissions', 'tid', uid).catch(() => [])).sort((a, b) => b.at - a.at);
  const box = document.createElement('div');
  box.className = 'card';
  const due = list.filter((c) => !c.paid).reduce((a, c) => a + c.amount, 0);
  const got = list.filter((c) => c.paid).reduce((a, c) => a + c.amount, 0);
  box.innerHTML = `<h3>বই বিক্রির কমিশন</h3><div class="in-mini"><span>পাওনা <b>৳${toBn(due)}</b></span><span>পেয়েছেন <b>৳${toBn(got)}</b></span><span>বিক্রি <b>${toBn(list.length)}</b></span></div>
    ${list.length ? list.slice(0, 30).map((c) => `<div class="txrow"><span>${esc(c.title)}<br><span class="small muted">কোড ${esc(c.coupon)} · ${fmtDate(c.at)}</span></span><b class="${c.paid ? 'ok-text' : ''}">৳${toBn(c.amount)}${c.paid ? ' ✓' : ''}</b></div>`).join('') : '<p class="small muted" style="margin:0">আপনার কোডে বই বিক্রি হলে (বই পৌঁছানোর পর) এখানে কমিশন জমা হবে। কোড পেতে অ্যাডমিনকে বলুন।</p>'}`;
  el.appendChild(box);
}
