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

export async function renderCoupons(v, X) {
  const S = X.S;
  v.innerHTML = '<div class="spinner"></div>';
  const [all, orders, guests, cfg, prods] = await Promise.all([S.list('coupons').catch(() => []), S.list('orders').catch(() => []), S.list('guestOrders').catch(() => []), S.getAppSettings(), S.list('products').catch(() => [])]);
  const onSale = prods.filter((p) => p.salePrice > 0 && (p.saleUntil || 0) > Date.now());
  const flashOn = cfg.flash && cfg.flash.until > Date.now();
  const ords = [...orders, ...guests].filter((o) => o.coupon && o.status !== 'cancelled');
  const useOf = (code) => { const l = ords.filter((o) => o.coupon === code); return { n: l.length, sales: l.reduce((a, o) => a + (o.total || 0), 0), off: l.reduce((a, o) => a + (o.discount || 0), 0) }; };
  const shop = all.filter((c) => !c.ref).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const refs = all.filter((c) => c.ref).map((c) => ({ ...c, u: useOf(c.id) })).sort((a, b) => b.u.n - a.u.n || (b.refEarned || 0) - (a.refEarned || 0));
  const refOn = cfg.refOn !== false;
  const tot = { n: ords.length, sales: ords.reduce((a, o) => a + (o.total || 0), 0), off: ords.reduce((a, o) => a + (o.discount || 0), 0) };
  v.innerHTML = `<div class="kpi-mini"><span>কুপনে অর্ডার <b>${toBn(tot.n)}</b></span><span>কুপনে বিক্রি <b>${fmtTk(tot.sales)}</b></span><span>মোট ছাড় দেওয়া <b>${fmtTk(tot.off)}</b></span><span>রেফার কোড <b>${toBn(refs.length)}</b></span></div>
    <div class="card flash-admin"><h3>⚡ ফ্ল্যাশ সেল</h3>${flashOn ? `<p class="ok-text"><b>চলছে:</b> ${esc(cfg.flash.title || '')} · ${toBn(cfg.flash.pct)}% ছাড় · ${toBn(onSale.length)}টি বইয়ে · শেষ হবে <b data-until="${cfg.flash.until}"></b></p><button class="btn ghost" id="fStop">সেল এখনই বন্ধ করুন</button>`
      : `<p class="small muted">বাছাই করা বইয়ে নির্দিষ্ট সময়ের জন্য ছাড়। দোকানের উপরে কাউন্টডাউন ব্যানার আর বইয়ে "⚡ ফ্ল্যাশ সেল" দেখাবে; সময় শেষ হলে দাম নিজে থেকে আগের মতো হয়ে যায়।</p>
      <div class="form-row"><label class="field"><span>শিরোনাম</span><input id="fT" value="ফ্ল্যাশ সেল — আজই শেষ!"></label><label class="field"><span>ছাড় (%)</span><input id="fP" type="number" min="1" max="80" value="15"></label></div>
      <div class="form-row"><label class="field"><span>শুরু</span><input id="fFrom" type="datetime-local" value="${toLocal(Date.now())}"></label><label class="field"><span>শেষ</span><input id="fTo" type="datetime-local" value="${toLocal(Date.now() + 86400000)}"></label></div>
      <div class="lp-extras" id="fList">${prods.filter((p) => p.published && !p.demo).map((p) => `<label class="check"><input type="checkbox" value="${esc(p.id)}" checked> ${esc(p.title)} <span class="muted small">${fmtTk(p.price)}</span></label>`).join('') || '<span class="muted small">প্রকাশিত বই নেই।</span>'}</div>
      <div class="row-end" style="margin-top:8px"><button class="btn" id="fGo">⚡ সেল চালু করুন</button></div>`}</div>
    <div class="card"><h3>🚚 ডেলিভারি ও অগ্রিম পেমেন্ট</h3>
      <div class="form-row"><label class="field"><span>এত টাকার বেশি অর্ডারে ডেলিভারি ফ্রি (০ = বন্ধ)</span><input id="dFree" type="number" min="0" value="${cfg.freeOver || 0}"></label><label class="field"><span>ডেলিভারি চার্জ (৳)</span><input id="dFee2" type="number" min="0" value="${cfg.deliveryFee ?? 60}"></label></div>
      <label class="check"><input type="checkbox" id="aOn" ${cfg.advOn ? 'checked' : ''}> বিকাশ/নগদে অগ্রিম পেমেন্ট চালু (Send Money + TrxID; আপনি মিলিয়ে দেখবেন)</label>
      <div class="form-row"><label class="field"><span>যে নম্বরে টাকা পাঠাবে (বিকাশ/নগদ)</span><input id="aNum" value="${esc(cfg.advNumber || '')}" placeholder="01XXXXXXXXX"></label><label class="check" style="align-self:end"><input type="checkbox" id="aShip" ${cfg.advFreeShip ? 'checked' : ''}> অগ্রিম দিলে ডেলিভারি ফ্রি (বাতিল কমে)</label></div>
      <div class="row-end"><button class="btn small" id="dSave2">${ic('check')} সংরক্ষণ</button></div></div>
    <div class="card"><div class="row-between"><h3 style="margin:0">🎁 বন্ধুকে রেফার করে আয়</h3><label class="switch-row"><input type="checkbox" id="rOn" ${refOn ? 'checked' : ''}> চালু</label></div>
      <p class="small muted">প্রত্যেক ছাত্রের ওয়ালেট পাতায় নিজের কোড আর শেয়ার বোতাম থাকে। বন্ধু সেই কোডে কিনলে ছাড় পায়; বই <b>পৌঁছানোর পর</b> (অবস্থা "পৌঁছেছে" করলে) ছাত্রের ওয়ালেটে পুরস্কার নিজে থেকে যোগ হয় — একবারই। নিজের নম্বরে নিজের কোডে অর্ডার হলে পুরস্কার যায় না।</p>
      <div class="form-row"><label class="field"><span>বন্ধু যত টাকা ছাড় পাবে (৳)</span><input id="rDisc" type="number" min="0" value="${cfg.refDisc ?? 30}"></label><label class="field"><span>রেফারকারী যত টাকা পাবে (৳)</span><input id="rGet" type="number" min="0" value="${cfg.refReward ?? 30}"></label></div>
      <div class="row-end"><button class="btn small" id="rSave">${ic('check')} সংরক্ষণ</button></div>
      <p class="small muted" style="margin:6px 0 0">নতুন ছাড়ের অঙ্ক নতুন কোডগুলোয় খাটবে; আগে তৈরি কোড আগের অঙ্কে থাকে।</p></div>
    <div class="row-between" style="margin:14px 2px 10px"><h3 style="margin:0">${ic('ticket')} কুপন কোড</h3><button class="btn" id="cNew">${ic('plus')} নতুন কুপন</button></div>
    ${shop.length ? `<div class="bk-admin">${shop.map((c) => { const u = useOf(c.id); const dead = c.until && c.until < Date.now(); return `<div class="bk-row"><span class="cpn-big">${c.kind === 'pct' ? toBn(c.value) + '%' : '৳' + toBn(c.value)}</span>
      <div class="grow"><b class="cpn-code">${esc(c.id)}</b> ${c.active && !dead ? '<span class="chip ok">চালু</span>' : dead ? '<span class="chip warn">মেয়াদ শেষ</span>' : '<span class="chip">বন্ধ</span>'}
        <br><span class="small muted">${esc(c.note || '')}${c.min ? ` · কমপক্ষে ${fmtTk(c.min)}` : ''}${c.max ? ` · সর্বোচ্চ ${fmtTk(c.max)} ছাড়` : ''}${c.until ? ` · ${fmtDate(c.until)} পর্যন্ত` : ''}</span>
        <br><span class="small">ব্যবহার <b>${toBn(u.n)}</b> বার · বিক্রি <b>${fmtTk(u.sales)}</b> · ছাড় দেওয়া ${fmtTk(u.off)}</span></div>
      <span class="row"><button class="btn small" data-cl="${esc(c.id)}">${ic('copy')} বিজ্ঞাপনের লিংক</button><button class="btn small ghost" data-ce="${esc(c.id)}">${ic('edit')}</button><button class="btn small ghost" data-ct="${esc(c.id)}">${c.active ? 'বন্ধ' : 'চালু'}</button><button class="btn small ghost" data-cd="${esc(c.id)}">${ic('trash')}</button></span></div>`; }).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('ticket')}</div>এখনো কোনো কুপন নেই। যেমন: <b>SSC27</b> — ১০% ছাড়, সর্বোচ্চ ৳১০০।</div>`}
    <div class="card"><h3>🏅 সেরা রেফারকারী</h3>${refs.filter((r) => r.u.n || r.refCount).length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>কোড</th><th>বন্ধুর অর্ডার</th><th>বিক্রি</th><th>পুরস্কার পেয়েছে</th></tr></thead><tbody>
      ${refs.filter((r) => r.u.n || r.refCount).slice(0, 30).map((r) => `<tr><td><b>${esc(r.id)}</b></td><td>${toBn(r.u.n)}</td><td>${fmtTk(r.u.sales)}</td><td>${fmtTk(r.refEarned || 0)} (${toBn(r.refCount || 0)} বার)</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted small" style="margin:0">এখনো কেউ রেফার কোডে কেনেনি।</p>'}</div>`;
  const reload = () => renderCoupons(v, X);
  if ($('#fGo', v)) $('#fGo', v).onclick = once($('#fGo', v), async () => {
    const pct = Math.round(+$('#fP', v).value || 0);
    const from = new Date($('#fFrom', v).value).getTime() || Date.now();
    const until = new Date($('#fTo', v).value).getTime();
    const ids = $$('#fList input:checked', v).map((x) => x.value);
    if (pct < 1 || pct > 80) return toast('ছাড় ১–৮০% দিন', 'bad');
    if (!until || until <= Math.max(from, Date.now())) return toast('শেষের সময় ঠিক করুন', 'bad');
    if (!ids.length) return toast('অন্তত একটা বই বাছুন', 'bad');
    for (const id of ids) { const p = prods.find((x) => x.id === id); await S.setOne('products', id, { salePrice: Math.max(1, Math.round(p.price * (1 - pct / 100))), saleFrom: from, saleUntil: until }); }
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
    const num = $('#aNum', v).value.replace(/\s/g, '');
    if (advOn && !/^01\d{9}$/.test(num)) return toast('অগ্রিম পেমেন্টের জন্য সঠিক বিকাশ/নগদ নম্বর দিন', 'bad');
    await S.saveAppSettings({ freeOver: Math.max(0, Math.round(+$('#dFree', v).value || 0)), deliveryFee: Math.max(0, Math.round(+$('#dFee2', v).value || 0)), advOn, advNumber: num, advFreeShip: $('#aShip', v).checked });
    toast('সংরক্ষণ হয়েছে', 'ok'); reload();
  });
  $('#rSave', v).onclick = once($('#rSave', v), async () => {
    await S.saveAppSettings({ refOn: $('#rOn', v).checked, refDisc: Math.max(0, Math.round(+$('#rDisc', v).value || 0)), refReward: Math.max(0, Math.round(+$('#rGet', v).value || 0)) });
    toast('সংরক্ষণ হয়েছে', 'ok'); reload();
  });
  $('#cNew', v).onclick = () => editCoupon(S, null, reload);
  const find = (id) => all.find((c) => c.id === id);
  $$('[data-cl]', v).forEach((b) => b.onclick = () => copy(`${siteBase()}#/shop?c=${b.dataset.cl}`, 'লিংক কপি হয়েছে — যে এই লিংকে আসবে, তার কার্টে কোডটা নিজে বসে যাবে'));
  $$('[data-ce]', v).forEach((b) => b.onclick = () => editCoupon(S, find(b.dataset.ce), reload));
  $$('[data-ct]', v).forEach((b) => b.onclick = once(b, async () => { const c = find(b.dataset.ct); await S.setOne('coupons', c.id, { active: !c.active }); reload(); }));
  $$('[data-cd]', v).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox(`কুপন ${esc(b.dataset.cd)} মুছবেন? আগের অর্ডার থেকে যাবে।`, 'মুছুন'))) return; await S.delOne('coupons', b.dataset.cd); reload(); }));
}

function editCoupon(S, c, done) {
  const md = modal(`<h2>${ic('ticket')} ${c ? 'কুপন এডিট' : 'নতুন কুপন'}</h2>
    <label class="field"><span>কোড * (ইংরেজি অক্ষর/সংখ্যা, যেমন SSC27)</span><input id="kC" value="${esc(c ? c.id : '')}" ${c ? 'disabled' : ''} maxlength="20" style="text-transform:uppercase"></label>
    <div class="form-row"><label class="field"><span>ধরন</span><select id="kK"><option value="pct" ${!c || c.kind === 'pct' ? 'selected' : ''}>% ছাড়</option><option value="flat" ${c && c.kind === 'flat' ? 'selected' : ''}>৳ ছাড় (নির্দিষ্ট টাকা)</option></select></label>
      <label class="field"><span>কত *</span><input id="kV" type="number" min="1" value="${c ? c.value : 10}"></label></div>
    <div class="form-row"><label class="field"><span>সর্বোচ্চ ছাড় (৳, % এর জন্য; খালি = সীমা নেই)</span><input id="kX" type="number" min="0" value="${c && c.max ? c.max : ''}"></label>
      <label class="field"><span>কমপক্ষে কত টাকার বই (খালি = যেকোনো)</span><input id="kM" type="number" min="0" value="${c && c.min ? c.min : ''}"></label></div>
    <label class="field"><span>শেষ সময় (খালি = যতদিন চালু রাখবেন)</span><input id="kU" type="datetime-local" value="${toLocal(c && c.until)}"></label>
    <label class="field"><span>নোট (শুধু আপনি দেখবেন — যেমন "ডিসেম্বর ফেসবুক বিজ্ঞাপন")</span><input id="kN" value="${esc((c && c.note) || '')}"></label>
    <label class="check"><input type="checkbox" id="kA" ${!c || c.active ? 'checked' : ''}> চালু</label>
    <div class="row-end"><button class="btn" id="kGo">${ic('check')} সংরক্ষণ</button></div>`);
  $('#kGo', md.el).onclick = once($('#kGo', md.el), async () => {
    const code = c ? c.id : $('#kC', md.el).value.trim().toUpperCase().replace(/\s/g, '');
    if (!/^[A-Z0-9-]{3,20}$/.test(code)) return toast('কোড ৩–২০ অক্ষরের, শুধু A–Z, 0–9', 'bad');
    if (!c && isReferCode(code)) return toast('R দিয়ে শুরু ৭ অক্ষরের কোড ছাত্রদের রেফার কোডের জন্য রাখা — অন্য কোড দিন', 'bad');
    const kind = $('#kK', md.el).value;
    const value = Math.round(+$('#kV', md.el).value || 0);
    if (value < 1 || (kind === 'pct' && value > 90)) return toast(kind === 'pct' ? '১–৯০% দিন' : 'টাকার অঙ্ক দিন', 'bad');
    if (!c && (await S.getOne('coupons', code).catch(() => null))) return toast('এই কোড আগেই আছে', 'bad');
    const data = { kind, value, max: Math.max(0, Math.round(+$('#kX', md.el).value || 0)), min: Math.max(0, Math.round(+$('#kM', md.el).value || 0)), until: $('#kU', md.el).value ? new Date($('#kU', md.el).value).getTime() : 0, note: $('#kN', md.el).value.trim().slice(0, 80), active: $('#kA', md.el).checked };
    try { await S.setOne('coupons', code, c ? data : { ...data, createdAt: Date.now() }); toast('সংরক্ষণ হয়েছে', 'ok'); md.close(); done(); } catch (e) { toast(e.message, 'bad'); }
  });
}
