// Admin → ইনফ্লুয়েন্সার: each partner's promo code, commission, advance, videos and payments.
// Everything is read and written by the server (functions/promo.js through S.battle).
import { $, $$, esc, toBn, toast, ic, once, modal } from './ui.js';
import { drawBoard, offerText, css, tk } from './partner.js';

export async function renderPartners(v, { S }) {
  css();
  v.innerHTML = '<div class="spinner"></div>';
  let list;
  try { ({ list } = await S.battle({ do: 'promoAll' })); } catch (e) { v.innerHTML = `<div class="card empty-state">তালিকা আনা গেল না: ${esc(e.message)}</div>`; return; }
  const reload = () => renderPartners(v, { S });
  const sum = (k) => list.reduce((a, x) => a + x[k], 0);
  v.innerHTML = `<div class="pa-top"><p class="pa-sum">${list.length ? `মোট অর্ডার <b>${toBn(sum('orders'))}</b> · এখন পাঠাতে হবে <b>${tk(sum('due'))}</b>` : ''}</p>
      <span class="row"><a class="btn ghost" href="./#/partner/demo" target="_blank" rel="noopener">${ic('eye')} নমুনা ড্যাশবোর্ড</a><button class="btn" id="paNew">${ic('plus')} নতুন ইনফ্লুয়েন্সার</button></span></div>
    ${list.map((p) => `<article class="card pa-card">
      <div class="pa-hd"><h3>${esc(p.name)}</h3><code>${esc(p.code)}</code>${p.active ? '' : '<span class="chip warn">কোড বন্ধ</span>'}<a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>${p.page ? `<a href="${esc(p.page)}" target="_blank" rel="noopener">পেজ / চ্যানেল</a>` : ''}</div>
      <p class="pa-note">কমিশন ${toBn(p.pct)}% · শিক্ষার্থী পাবে: ${esc(offerText(p.offer)) || 'কিছু ঠিক করা হয়নি'}${p.note ? ` · ${esc(p.note)}` : ''}</p>
      <dl class="pa-fig"><div><dt>অর্ডার</dt><dd>${toBn(p.orders)}</dd></div><div><dt>পৌঁছেছে</dt><dd>${toBn(p.done)}</dd></div><div><dt>আয়</dt><dd>${tk(p.earned)}</dd></div><div><dt>অগ্রিম বাকি</dt><dd>${tk(p.advLeft)}</dd></div><div><dt>ভিডিও</dt><dd>${toBn(p.videos.length)}/${toBn(p.videosDue)}</dd></div><div><dt>এখন পাবেন</dt><dd>${tk(p.due)}</dd></div></dl>
      <div class="pa-act"><button class="btn small" data-see="${esc(p.uid)}">${ic('eye')} ড্যাশবোর্ড</button>${p.due ? `<button class="btn small" data-pay="${esc(p.uid)}">${ic('send')} টাকা পাঠিয়েছি</button>` : ''}<button class="btn small ghost" data-ed="${esc(p.uid)}">${ic('edit')} এডিট</button></div>
    </article>`).join('') || '<div class="card empty-state">এখনো কোনো ইনফ্লুয়েন্সার নেই। প্রথমে তাঁকে Orbit Academy-তে মোবাইল নম্বর দিয়ে অ্যাকাউন্ট খুলতে বলুন, তারপর সেই নম্বর দিয়ে এখানে যোগ করুন।</div>'}`;
  const of = (id) => list.find((x) => x.uid === id);
  $('#paNew', v).onclick = () => edit(S, null, reload);
  $$('[data-ed]', v).forEach((b) => b.onclick = () => edit(S, of(b.dataset.ed), reload));
  $$('[data-pay]', v).forEach((b) => b.onclick = () => pay(S, of(b.dataset.pay), reload));
  $$('[data-see]', v).forEach((b) => b.onclick = async () => {
    const uid = b.dataset.see;
    const md = modal('<div id="paB"><div class="spinner"></div></div>', { wide: true, onClose: reload });
    const load = async () => {
      const box = $('#paB', md.el);
      try { drawBoard(box, await S.battle({ do: 'promoMine', uid }), { admin: true, reload: load, act: async (d) => { await S.battle({ ...d, uid }); await load(); return true; } }); } catch (e) { box.textContent = e.message; }
    };
    load();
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

function edit(S, p, done) {
  const o = (p && p.offer) || { kind: 'pct', value: 0, max: 0, gift: '' };
  const val = (x) => esc(x == null ? '' : x);
  const md = modal(`<h2>${p ? 'ইনফ্লুয়েন্সার এডিট' : 'নতুন ইনফ্লুয়েন্সার'}</h2>
    <div class="form-row"><label class="field"><span>Orbit অ্যাকাউন্টের মোবাইল নম্বর *</span><input id="pnP" type="tel" value="${val(p && p.phone)}" ${p ? 'disabled' : ''} placeholder="01XXXXXXXXX"></label><label class="field"><span>নাম / চ্যানেলের নাম *</span><input id="pnN" maxlength="60" value="${val(p && p.name)}"></label></div>
    <label class="field"><span>পেজ বা চ্যানেলের লিংক</span><input id="pnL" type="url" value="${val(p && p.page)}" placeholder="https://"></label>
    <div class="form-row"><label class="field"><span>প্রোমো কোড * (পরে বদলানো যায় না)</span><input id="pnC" maxlength="20" style="text-transform:uppercase" value="${val(p && p.code)}" ${p ? 'disabled' : ''} placeholder="যেমন SAKIB"></label><label class="field"><span>কমিশন (%)</span><input id="pnR" type="number" min="0" max="40" value="${p ? p.pct : 8}"></label></div>
    <div class="form-row"><label class="field"><span>অগ্রিম দিয়েছেন (৳)</span><input id="pnA" type="number" min="0" value="${p ? p.advance : 0}"></label><label class="field"><span>কয়টা ভিডিও দেবেন</span><input id="pnV" type="number" min="0" max="50" value="${p ? p.videosDue : 3}"></label></div>
    <h3>কোড দিলে শিক্ষার্থী কী পাবে</h3>
    <div class="form-row"><label class="field"><span>ছাড় (০ = ছাড় নেই)</span><input id="pnD" type="number" min="0" value="${o.value}"></label><label class="field"><span>ছাড়ের ধরন</span><select class="input" id="pnK"><option value="pct" ${o.kind === 'pct' ? 'selected' : ''}>শতকরা (%)</option><option value="flat" ${o.kind === 'flat' ? 'selected' : ''}>নির্দিষ্ট টাকা (৳)</option></select></label></div>
    <div class="form-row"><label class="field"><span>ফ্রি গিফট (খালি = নেই)</span><input id="pnG" maxlength="60" value="${val(o.gift)}" placeholder="যেমন সাকিব ভাইয়ার স্টিকার"></label><label class="field"><span>গিফটের ইংরেজি নাম (ইংলিশ পাতার জন্য)</span><input id="pnE" maxlength="60" value="${val(p && p.giftEn)}" placeholder="e.g. Sticker"></label></div>
    <label class="check"><input type="checkbox" id="pnCr" ${p && p.course ? 'checked' : ''}> ভিডিও কোর্সের দামেও কমিশন পাবেন (টিক না দিলে শুধু বইয়ের দামে)</label>
    <label class="check"><input type="checkbox" id="pnOn" ${!p || p.active ? 'checked' : ''}> প্রোমো কোড চালু</label>
    <label class="field"><span>নোট (শুধু অ্যাডমিন দেখে)</span><input id="pnT" maxlength="200" value="${val(p && p.note)}"></label>
    ${p ? '<p class="small muted">কমিশনের হার বদলালে শুধু নতুন অর্ডারে খাটবে, আগের অর্ডার আগের হারেই থাকবে।</p>' : ''}
    <div class="row-end"><button class="btn" id="pnGo">${ic('check')} সেভ</button></div>`, { wide: true });
  const g = (id) => $(id, md.el);
  g('#pnGo').onclick = once(g('#pnGo'), async () => {
    const data = { phone: g('#pnP').value, name: g('#pnN').value, page: g('#pnL').value, code: g('#pnC').value, pct: g('#pnR').value, advance: g('#pnA').value, videosDue: g('#pnV').value, kind: g('#pnK').value, value: g('#pnD').value, max: o.max, gift: g('#pnG').value, giftEn: g('#pnE').value, course: g('#pnCr').checked, active: g('#pnOn').checked, note: g('#pnT').value };
    try { await S.battle({ do: 'promoSave', ...(p ? { uid: p.uid } : {}), data }); toast('সেভ হয়েছে', 'ok'); md.close(); done(); } catch (e) { toast(e.message, 'bad'); }
  });
}
