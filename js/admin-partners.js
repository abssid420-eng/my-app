// Admin → ইনফ্লুয়েন্সার: each partner's promo code, commission, advance, videos and payments.
// Everything is read and written by the server (functions/promo.js through S.battle).
import { $, $$, esc, toBn, toast, ic, once, modal, confirmBox } from './ui.js';
import { drawBoard, offerText, css, tk, day, methodName } from './partner.js';
import { adminBuy, wireAdminBuy } from './partner-buy.js';
import { adminPlan, wireAdminPlan } from './admin-partnerplan.js';
import { adminHelp, wireAdminHelp, WARN } from './partner-help.js';
import { face, noText, stepsOf, small } from './partner-account.js';

const done = (x) => { const l = stepsOf(x); return `অ্যাকাউন্ট ${toBn(l.filter((y) => y.ok).length)}/${toBn(l.length)} ধাপ`; };
const bdDay = () => new Date(Date.now() + 216e5).toISOString().slice(0, 10);
// a code to start from: the Latin letters of the channel's (or the person's) name
const codeFrom = (a) => (a ? [a.ch, a.name].map((x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)).find((x) => x.length >= 3) || '' : '');

// the link for OUR ads with this partner's video: utm_medium=paid is what tells the order came from our ad
const adLink = (code) => `${location.origin}/hm?c=${code}&utm_source=facebook&utm_medium=paid&utm_campaign=inf-${code}`;

export async function renderPartners(v, { S }) {
  css();
  v.innerHTML = '<div class="spinner"></div>';
  let list; let asks; let off; let buy; let buys; let helps; let news; let plan;
  try { ({ list, asks, off, buy, buys, helps, news, plan } = await S.battle({ do: 'promoAll' })); } catch (e) { v.innerHTML = `<div class="card empty-state">তালিকা আনা গেল না: ${esc(e.message)}</div>`; return; }
  const reload = () => renderPartners(v, { S });
  const reqs = list.flatMap((p) => p.reqs.filter((q) => q.st === 'new' || q.st === 'check').map((q) => ({ p, q }))).sort((a, b) => a.q.at - b.q.at);
  const sum = (k) => list.reduce((a, x) => a + x[k], 0);
  v.innerHTML = `<div class="pa-top"><p class="pa-sum">${list.length ? `মোট অর্ডার <b>${toBn(sum('orders'))}</b> · এখন পাঠাতে হবে <b>${tk(sum('due'))}</b>` : ''}</p>
      <span class="row"><button class="btn ghost" data-cp="${location.origin}/partner">${ic('copy')} পার্টনার ফর্মের লিংক</button><a class="btn ghost" href="./#/partner/demo" target="_blank" rel="noopener">${ic('eye')} নমুনা ড্যাশবোর্ড</a><button class="btn" id="paNew">${ic('plus')} নতুন ইনফ্লুয়েন্সার</button></span></div>
    ${reqs.length ? `<h3 class="pa-h">টাকা তোলার অনুরোধ (${toBn(reqs.length)})</h3>${reqs.map(({ p, q }) => `<article class="card pa-req">
      <div class="pa-hd"><h3>${tk(q.amt)}</h3><span>${esc(p.name)}</span><span class="chip ${q.st === 'new' ? 'warn' : ''}">${q.st === 'new' ? 'নতুন' : 'যাচাই চলছে'}</span><small>${day(q.at)} · ${toBn(p.payDays)} কর্মদিবসের মধ্যে পাঠাতে হবে</small></div>
      <dl class="pa-to"><div><dt>${methodName(q.acct.m)}${q.acct.type ? ` (${esc(q.acct.type)})` : ''}</dt><dd>${esc(q.acct.no)} <button type="button" class="linkbtn" data-cp="${esc(q.acct.no)}">${ic('copy')} কপি</button></dd></div><div><dt>নাম</dt><dd>${esc(q.acct.name)}</dd></div>${q.acct.m === 'bank' ? `<div><dt>ব্যাংক ও শাখা</dt><dd>${esc(q.acct.bank)}, ${esc(q.acct.branch)}</dd></div><div><dt>রাউটিং</dt><dd>${esc(q.acct.rout)}</dd></div>` : ''}<div><dt>যোগাযোগ</dt><dd><a href="tel:${esc(q.acct.phone)}">${esc(q.acct.phone)}</a></dd></div></dl>
      ${p.due < q.amt ? `<p class="bad-text">এখন পাওনা ${tk(p.due)}, অনুরোধের চেয়ে কম (কোনো অর্ডার ফেরত এসেছে)। টাকা না পাঠিয়ে অনুরোধটা ফেরত দিন।</p>` : ''}
      <div class="pa-act">${q.st === 'new' ? `<button class="btn small" data-rq="check" data-u="${esc(p.uid)}" data-i="${esc(q.id)}">${ic('check')} হিসাব মেলানো শুরু</button>` : ''}<button class="btn small ${q.st === 'new' ? 'ghost' : ''}" data-rq="paid" data-u="${esc(p.uid)}" data-i="${esc(q.id)}">${ic('send')} টাকা পাঠিয়েছি</button><button class="btn small ghost" data-rq="no" data-u="${esc(p.uid)}" data-i="${esc(q.id)}">ফেরত দিন</button></div></article>`).join('')}` : ''}
    ${asks.length ? `<h3 class="pa-h">নতুন আবেদন (${toBn(asks.length)})</h3>${asks.map((a) => `<article class="card pa-req"><div class="pa-hd">${face(a.photo)}<h3>${esc(a.name)}</h3><span class="pa-no">${noText(a.no)}</span><a href="tel:${esc(a.phone)}">${esc(a.phone)}</a><span>${esc(a.ch || '')}</span><small>${day(a.at)} · ${done(a)}</small></div>
      ${a.info ? `<p>${esc(a.info.full)}, ${esc(a.info.district)} · <a href="${esc(a.info.page)}" target="_blank" rel="noopener">পেজ / চ্যানেল দেখুন</a>${a.info.fans ? ` · ফলোয়ার ${toBn(a.info.fans.toLocaleString('en-IN'))}` : ''}</p>` : '<p class="pa-note">পেজের লিংক এখনো দেননি। অনুমোদনের আগে ফোন করে চ্যানেলটা দেখে নিন।</p>'}
      <div class="pa-act"><button class="btn small" data-ask="${esc(a.uid)}">${ic('check')} অনুমোদন দিন</button><button class="btn small ghost" data-askno="${esc(a.uid)}">বাতিল</button></div></article>`).join('')}` : ''}
    ${adminHelp(helps, news)}
    ${adminBuy(buys, buy)}
    ${adminPlan(plan)}
    ${list.length ? '<h3 class="pa-h">সব ইনফ্লুয়েন্সার</h3>' : ''}
    ${list.map((p) => `<article class="card pa-card">
      <div class="pa-hd">${face(p.photo)}<h3>${esc(p.name)}</h3><span class="pa-no">${noText(p.no)}</span><code>${esc(p.code)}</code>${p.active ? '' : '<span class="chip warn">কোড বন্ধ</span>'}<a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>${p.page ? `<a href="${esc(p.page)}" target="_blank" rel="noopener">পেজ / চ্যানেল</a>` : ''}</div>
      <p class="pa-note">${p.ch ? `${esc(p.ch)} · ` : ''}${done(p)} · কমিশন ${toBn(p.pct)}%, তাঁর ভিডিও দিয়ে আমাদের বিজ্ঞাপনে ${toBn(p.adPct)}%${p.ordersAd ? ` (${toBn(p.ordersAd)}টি অর্ডার)` : ''} · শিক্ষার্থী পাবে: ${esc(offerText(p.offer)) || 'কিছু ঠিক করা হয়নি'}${p.note ? ` · ${esc(p.note)}` : ''}</p>
      ${p.warn.length ? `<p class="pa-warn">${ic('alert')} টাকা পাঠানোর আগে দেখে নিন: ${p.warn.map((w) => WARN[w.k](w.n)).join(', ')}।</p>` : ''}
      <dl class="pa-fig"><div><dt>অর্ডার</dt><dd>${toBn(p.orders)}</dd></div><div><dt>পৌঁছেছে</dt><dd>${toBn(p.done)}</dd></div><div><dt>আয়${p.bonus.got + p.week.got ? ' (বোনাসসহ)' : ''}</dt><dd>${tk(p.earned + p.bonus.got + p.week.got)}</dd></div><div><dt>অগ্রিম বাকি</dt><dd>${tk(p.advLeft)}</dd></div><div><dt>ভিডিও</dt><dd>${toBn(p.videos.length)}/${toBn(p.videosDue)}</dd></div><div><dt>এখন পাবেন</dt><dd>${tk(p.due)}</dd></div></dl>
      <p class="pa-adl"><span>তাঁর ভিডিও দিয়ে আমাদের পেজে বিজ্ঞাপন দিলে <b>এই লিংক</b> দিন। অন্য ভিডিওর বিজ্ঞাপনে এটা দেবেন না।</span><button type="button" class="linkbtn" data-cp="${esc(adLink(p.code))}">${ic('copy')} বিজ্ঞাপনের লিংক কপি</button></p>
      <div class="pa-act"><button class="btn small" data-see="${esc(p.uid)}">${ic('eye')} ড্যাশবোর্ড</button>${p.due && !p.reqs.some((q) => q.st === 'new' || q.st === 'check') ? `<button class="btn small" data-pay="${esc(p.uid)}">${ic('send')} টাকা পাঠিয়েছি</button>` : ''}<button class="btn small ghost" data-ed="${esc(p.uid)}">${ic('edit')} এডিট</button></div>
    </article>`).join('') || '<div class="card empty-state">এখনো কোনো ইনফ্লুয়েন্সার নেই। ওপরের "পার্টনার ফর্মের লিংক" কপি করে ইনফ্লুয়েন্সারকে পাঠান। ফর্ম পূরণ করলে আবেদন এখানে আসবে।</div>'}
    ${!off ? '' : `<div class="pa-top pa-offh"><h3 class="pa-h">অফলাইন পার্টনার</h3><button class="btn small" id="poNew">${ic('plus')} অফলাইন পার্টনার</button></div>
    <p class="pa-note">যাঁরা সাইটের বাইরে কাজ করেন। তাঁদের ছবি, পার্টনার নম্বর আর আয় অন্য পার্টনাররা দেখেন, নাম দেখেন না। যত টাকা সত্যি আয় হয়েছে, শুধু ততটাই লিখুন।</p>
    ${off.map((x) => `<article class="card pa-card pa-off"><div class="pa-hd">${face(x.photo)}<h3>${esc(x.name)}</h3><span class="pa-no">${noText(x.no)}</span>${x.phone ? `<a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>` : ''}<span>আজ <b>${tk(x.today)}</b> · মোট <b>${tk(x.total)}</b></span></div>${x.note ? `<p class="pa-note">${esc(x.note)}</p>` : ''}
      <div class="pa-act"><button class="btn small" data-oa="${esc(x.id)}">${ic('plus')} আয় লিখুন</button><button class="btn small ghost" data-oe="${esc(x.id)}">${ic('edit')} এডিট</button></div></article>`).join('')}`}`;
  wireAdminHelp(v, { S, helps, news, reload });
  wireAdminPlan(v, { S, plan, reload });
  wireAdminBuy(v, { S, list: buys, cfg: buy, reload });
  if (off) $('#poNew', v).onclick = () => offEdit(S, null, reload);
  $$('[data-oe]', v).forEach((b) => b.onclick = () => offEdit(S, off.find((x) => x.id === b.dataset.oe), reload));
  $$('[data-oa]', v).forEach((b) => b.onclick = () => offAdd(S, off.find((x) => x.id === b.dataset.oa), reload));
  const of = (id) => list.find((x) => x.uid === id);
  $$('[data-cp]', v).forEach((b) => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.cp); toast('কপি হয়েছে', 'ok'); } catch { toast(b.dataset.cp); } });
  $$('[data-rq]', v).forEach((b) => b.onclick = async () => {
    const { p, q } = reqs.find((x) => x.p.uid === b.dataset.u && x.q.id === b.dataset.i); const st = b.dataset.rq;
    if (st !== 'check') return answer(S, p, q, st, reload);
    b.disabled = true; try { await S.battle({ do: 'promoReq', uid: p.uid, id: q.id, st }); reload(); } catch (e) { toast(e.message, 'bad'); b.disabled = false; }
  });
  $$('[data-ask]', v).forEach((b) => b.onclick = () => { const a = asks.find((x) => x.uid === b.dataset.ask); edit(S, null, reload, a); });
  $$('[data-askno]', v).forEach((b) => b.onclick = async () => { if (await confirmBox('আবেদনটা বাতিল করবেন? তিনি এক মাস পর আবার আবেদন করতে পারবেন।', 'বাতিল করুন', 'ফিরে যান')) try { await S.battle({ do: 'promoAskNo', uid: b.dataset.askno }); reload(); } catch (e) { toast(e.message, 'bad'); } });
  $('#paNew', v).onclick = () => edit(S, null, reload);
  $$('[data-ed]', v).forEach((b) => b.onclick = () => edit(S, of(b.dataset.ed), reload));
  $$('[data-pay]', v).forEach((b) => b.onclick = () => pay(S, of(b.dataset.pay), reload));
  $$('[data-see]', v).forEach((b) => b.onclick = async () => {
    const uid = b.dataset.see;
    const md = modal('<div id="paB"><div class="spinner"></div></div>', { wide: true, onClose: reload });
    const view = { tab: 'home' };
    const load = async () => {
      const box = $('#paB', md.el);
      try { drawBoard(box, await S.battle({ do: 'promoMine', uid }), { S, admin: true, view, reload: load, month: (m) => S.battle({ do: 'promoMonth', uid, m }), act: async (d) => { await S.battle({ ...d, uid }); await load(); return true; } }); } catch (e) { box.textContent = e.message; }
    };
    load();
  });
}

// a partner who works outside the site: a photo and a number for the partners' list
function offEdit(S, x, reload) {
  const md = modal(`<h2>${x ? 'অফলাইন পার্টনার এডিট' : 'নতুন অফলাইন পার্টনার'}</h2><div class="pt-pick">${face(x && x.photo, 'huge')}</div>
    <label class="field"><span>ছবি (তাঁর অনুমতি নিয়ে দিন)</span><input id="ofF" type="file" accept="image/*"></label>
    <div class="form-row"><label class="field"><span>নাম * (শুধু অ্যাডমিন দেখে)</span><input id="ofN" maxlength="60" value="${esc((x && x.name) || '')}"></label><label class="field"><span>মোবাইল</span><input id="ofP" type="tel" maxlength="20" value="${esc((x && x.phone) || '')}"></label></div>
    <label class="field"><span>নোট</span><input id="ofT" maxlength="200" value="${esc((x && x.note) || '')}"></label>
    <div class="row-end">${x ? '<button class="btn ghost" id="ofD">তালিকা থেকে সরান</button>' : ''}<button class="btn" id="ofG">${ic('check')} সেভ</button></div>`);
  let photo = (x && x.photo) || '';
  $('#ofF', md.el).onchange = async (e) => { try { photo = await small(e.target.files[0]); $('.pt-pick', md.el).innerHTML = face(photo, 'huge'); } catch { toast('ছবিটা খোলা গেল না', 'bad'); } };
  const send = async (d) => { try { await S.battle(d); toast('সেভ হয়েছে', 'ok'); md.close(); reload(); } catch (e) { toast(e.message, 'bad'); } };
  $('#ofG', md.el).onclick = once($('#ofG', md.el), () => send({ do: 'promoOffSave', ...(x ? { id: x.id } : {}), data: { name: $('#ofN', md.el).value, phone: $('#ofP', md.el).value, note: $('#ofT', md.el).value, photo } }));
  if (x) $('#ofD', md.el).onclick = async () => { if (await confirmBox(`${x.name}-কে তালিকা থেকে সরাবেন?`, 'সরান')) send({ do: 'promoOffDel', id: x.id }); };
}
// the income really paid to them, day by day
function offAdd(S, x, reload) {
  const l = [...(x.adds || [])].sort((a, b) => (a.day < b.day ? 1 : -1));
  const md = modal(`<h2>${esc(x.name)}: আয় লিখুন</h2><div class="form-row"><label class="field"><span>কত টাকা (৳)</span><input id="oaA" type="number" min="1"></label><label class="field"><span>কোন দিনের</span><input id="oaD" type="date" max="${bdDay()}" value="${bdDay()}"></label></div>
    <div class="row-end"><button class="btn" id="oaG">${ic('check')} যোগ করুন</button></div>${l.length ? `<h3>আগের হিসাব</h3><ul class="pa-adds">${l.slice(0, 60).map((y) => `<li><span>${day(Date.parse(`${y.day}T06:00:00Z`))}</span><b>${tk(y.amt)}</b><button type="button" class="linkbtn" data-od="${esc(y.id)}">মুছুন</button></li>`).join('')}</ul>` : ''}`);
  const send = async (d) => { try { await S.battle({ id: x.id, ...d }); toast('সেভ হয়েছে', 'ok'); md.close(); reload(); } catch (e) { toast(e.message, 'bad'); } };
  $('#oaG', md.el).onclick = once($('#oaG', md.el), () => send({ do: 'promoOffAdd', data: { amt: +$('#oaA', md.el).value, day: $('#oaD', md.el).value } }));
  $$('[data-od]', md.el).forEach((b) => b.onclick = async () => { if (await confirmBox('এই হিসাবটা মুছবেন?', 'মুছুন')) send({ do: 'promoOffDel', add: b.dataset.od }); });
}

// the money was sent by hand (with its TrxID), or the request goes back with a reason
function answer(S, p, q, st, done) {
  const paid = st === 'paid';
  const md = modal(`<h2>${paid ? `${tk(q.amt)} পাঠিয়েছি` : 'অনুরোধ ফেরত দিন'}</h2><p>${paid ? `আগে ${methodName(q.acct.m)} ${esc(q.acct.no)} (${esc(q.acct.name)}) নম্বরে টাকা পাঠান, তারপর এখানে লিখুন। এই বোতাম নিজে টাকা পাঠায় না।` : 'কারণটা ইনফ্লুয়েন্সার দেখবেন। টাকা তাঁর হিসাবেই থাকবে।'}</p>
    <label class="field"><span>${paid ? 'TrxID বা ব্যাংকের রেফারেন্স' : 'কারণ'}</span><input id="anT" maxlength="${paid ? 40 : 120}" autocomplete="off"></label><div class="row-end"><button class="btn" id="anG">${ic('check')} ${paid ? 'হিসাবে লিখুন' : 'ফেরত দিন'}</button></div>`);
  $('#anG', md.el).onclick = once($('#anG', md.el), async () => {
    const t = $('#anT', md.el).value;
    try { await S.battle({ do: 'promoReq', uid: p.uid, id: q.id, st, ...(paid ? { trx: t } : { note: t }) }); toast('সেভ হয়েছে', 'ok'); md.close(); done(); } catch (e) { toast(e.message, 'bad'); }
  });
}

function pay(S, p, done) {
  const md = modal(`<h2>${esc(p.name)}-কে টাকা পাঠানো</h2><p>আগে বিকাশ/নগদে টাকা পাঠান, তারপর এখানে লিখুন। এই বোতাম নিজে টাকা পাঠায় না।</p>
    <div class="form-row"><label class="field"><span>কত টাকা (৳)</span><input id="pyA" type="number" min="1" value="${p.due}"></label><label class="field"><span>কীভাবে</span><input id="pyN" maxlength="60" placeholder="যেমন: বিকাশ, TrxID"></label></div>
    <div class="row-end"><button class="btn" id="pyG">${ic('check')} হিসাবে লিখুন</button></div>`);
  $('#pyG', md.el).onclick = once($('#pyG', md.el), async () => {
    try { await S.battle({ do: 'promoPay', uid: p.uid, amt: +$('#pyA', md.el).value, note: $('#pyN', md.el).value }); toast('পেমেন্ট লেখা হয়েছে', 'ok'); md.close(); done(); } catch (e) { toast(e.message, 'bad'); }
  });
}

function edit(S, p, done, ask) {
  const o = (p && p.offer) || { kind: 'pct', value: 0, max: 0, gift: '' };
  const val = (x) => esc(x == null ? '' : x);
  const md = modal(`<h2>${p ? 'ইনফ্লুয়েন্সার এডিট' : ask ? 'আবেদন অনুমোদন' : 'নতুন ইনফ্লুয়েন্সার'}</h2>
    <div class="form-row"><label class="field"><span>Orbit অ্যাকাউন্টের মোবাইল নম্বর *</span><input id="pnP" type="tel" value="${val(p ? p.phone : ask && ask.phone)}" ${p ? 'disabled' : ''} placeholder="01XXXXXXXXX"></label><label class="field"><span>নাম / চ্যানেলের নাম *</span><input id="pnN" maxlength="60" value="${val(p ? p.name : ask && ask.name)}"></label></div>
    <label class="field"><span>পেজ বা চ্যানেলের লিংক</span><input id="pnL" type="url" value="${val(p ? p.page : ask && ((ask.info || {}).page || ask.page))}" placeholder="https://"></label>
    <div class="form-row"><label class="field"><span>প্রোমো কোড * (পরে বদলানো যায় না)</span><input id="pnC" maxlength="20" style="text-transform:uppercase" value="${val(p ? p.code : codeFrom(ask))}" ${p ? 'disabled' : ''} placeholder="যেমন SAKIB"></label><label class="field"><span>কমিশন (%)</span><input id="pnR" type="number" min="0" max="40" value="${p ? p.pct : 8}"></label></div>
    <div class="form-row"><label class="field"><span>অগ্রিম দিয়েছেন (৳)</span><input id="pnA" type="number" min="0" value="${p ? p.advance : 0}"></label><label class="field"><span>কয়টা ভিডিও দেবেন</span><input id="pnV" type="number" min="0" max="50" value="${p ? p.videosDue : 3}"></label></div>
    <h3>কোড দিলে শিক্ষার্থী কী পাবে</h3>
    <div class="form-row"><label class="field"><span>ছাড় (০ = ছাড় নেই)</span><input id="pnD" type="number" min="0" value="${o.value}"></label><label class="field"><span>ছাড়ের ধরন</span><select class="input" id="pnK"><option value="pct" ${o.kind === 'pct' ? 'selected' : ''}>শতকরা (%)</option><option value="flat" ${o.kind === 'flat' ? 'selected' : ''}>নির্দিষ্ট টাকা (৳)</option></select></label></div>
    <div class="form-row"><label class="field"><span>ফ্রি গিফট (খালি = নেই)</span><input id="pnG" maxlength="60" value="${val(o.gift)}" placeholder="যেমন সাকিব ভাইয়ার স্টিকার"></label><label class="field"><span>গিফটের ইংরেজি নাম (ইংলিশ পাতার জন্য)</span><input id="pnE" maxlength="60" value="${val(p && p.giftEn)}" placeholder="e.g. Sticker"></label></div>
    <label class="check"><input type="checkbox" id="pnCr" ${!p || p.course ? 'checked' : ''}> কোর্সেও কমিশন পাবেন (টিক তুলে দিলে শুধু বইয়ে)</label>
    <label class="check"><input type="checkbox" id="pnOn" ${!p || p.active ? 'checked' : ''}> প্রোমো কোড চালু</label>
    <label class="field"><span>নোট (শুধু অ্যাডমিন দেখে)</span><input id="pnT" maxlength="200" value="${val(p && p.note)}"></label>
    ${p ? '<p class="small muted">কমিশনের হার বদলালে শুধু নতুন অর্ডারে খাটবে, আগের অর্ডার আগের হারেই থাকবে।</p>' : ''}
    <label class="field"><span>তাঁর ভিডিও দিয়ে আমাদের বিজ্ঞাপনে অর্ডার এলে কমিশন (%)</span><input id="pnRa" type="number" min="0" max="40" value="${p ? p.adPct : 1}"></label>
    <div class="form-row"><label class="field"><span>বোনাস: কতটা অর্ডার পৌঁছালে</span><input id="pnBn" type="number" min="0" value="${p ? p.bonus.n : 50}"></label><label class="field"><span>বোনাসের টাকা (৳, ০ = বোনাস নেই)</span><input id="pnBa" type="number" min="0" value="${p ? p.bonus.amt : 1000}"></label></div>
    <p class="muted small">প্রতি এতগুলো অর্ডার পৌঁছালে একবার করে বোনাস; আমাদের বিজ্ঞাপনের অর্ডার এতে গোনা হয় না। নিয়ম বদলালে নতুন করে গোনা শুরু হয়। কমিশন, অগ্রিম, ভিডিও বা বোনাস বদলালে ইনফ্লুয়েন্সারকে আবার চুক্তিতে রাজি হতে হবে।</p>
    <div class="row-end"><button class="btn" id="pnGo">${ic('check')} সেভ</button></div>`, { wide: true });
  const g = (id) => $(id, md.el);
  g('#pnGo').onclick = once(g('#pnGo'), async () => {
    const data = { phone: g('#pnP').value, name: g('#pnN').value, page: g('#pnL').value, code: g('#pnC').value, pct: g('#pnR').value, advance: g('#pnA').value, videosDue: g('#pnV').value, kind: g('#pnK').value, value: g('#pnD').value, max: o.max, gift: g('#pnG').value, giftEn: g('#pnE').value, course: g('#pnCr').checked, active: g('#pnOn').checked, note: g('#pnT').value, adPct: g('#pnRa').value, bonusN: g('#pnBn').value, bonusAmt: g('#pnBa').value };
    try { await S.battle({ do: 'promoSave', ...(p ? { uid: p.uid } : {}), data }); toast('সেভ হয়েছে', 'ok'); md.close(); done(); } catch (e) { toast(e.message, 'bad'); }
  });
}
