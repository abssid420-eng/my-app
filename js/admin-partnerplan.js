// Admin → ইনফ্লুয়েন্সার: the programme's rules for every partner (functions/partnerplan.js), and the products a
// partner would pay more for than the website asks. Bangla only, like the rest of the admin.
import { $, $$, esc, toBn, toast, ic, once, modal, confirmBox } from './ui.js';
import { load, nameOf } from './partner-products.js';
import { tk, day } from './partner.js';

export function adminPlan(p) {
  const b = p.boosts || [];
  const line = [p.steps.length ? `মাসে ${p.steps.map((s) => `${toBn(s.n)}টার পরে +${toBn(s.add)}%`).join(', ')}` : 'মাসের ধাপ বন্ধ', p.week.n ? `সপ্তাহে ${toBn(p.week.n)} অর্ডারে ${tk(p.week.amt)}` : 'সাপ্তাহিক বোনাস বন্ধ', p.back.pct && p.back.days ? `${toBn(p.back.days)} দিনে ${toBn(p.back.pct)}% বই ফেরত` : 'বই ফেরত বন্ধ', p.next.on ? `পরের অর্ডারের কুপন ${toBn(p.next.days)} দিন` : 'কুপন বন্ধ'].join(' · ');
  return `<div class="pa-top pa-offh"><h3 class="pa-h">প্রোগ্রামের নিয়ম</h3><span class="row"><button class="btn small ghost" id="ppB">${ic('fire')} বাড়তি কমিশনের অফার</button><button class="btn small ghost" id="ppE">${ic('edit')} নিয়ম বদলান</button></span></div><p class="pa-note">${line}</p>
    ${b.map((x) => `<div class="pa-news"><span>${ic('fire')} <b>${esc(x.name)}</b> কমিশন +${toBn(x.add)}%, ${day(x.from)} থেকে ${day(x.to - 1)}</span><button class="btn small ghost" data-ps="${esc(x.id)}">বন্ধ করুন</button></div>`).join('')}`;
}
export function wireAdminPlan(v, { S, plan: p, reload }) {
  const send = async (d, md) => { try { await S.battle(d); toast('সেভ হয়েছে', 'ok'); if (md) md.close(); reload(); } catch (e) { toast(e.message, 'bad'); } };
  const num = (id, t, val, mx) => `<label class="field"><span>${t}</span><input id="${id}" type="number" min="0" max="${mx}" value="${val}"></label>`;
  $('#ppE', v).onclick = () => {
    const s = [0, 1].map((i) => p.steps[i] || { n: 0, add: 0 });
    const md = modal(`<h2>পার্টনার প্রোগ্রামের নিয়ম</h2><p class="pa-note">সব পার্টনারের জন্য এক নিয়ম। বদলালে শুধু নতুন অর্ডারে খাটবে, আর সবাই নোটিফিকেশন পাবেন। কোনো ঘরে ০ দিলে সেটা বন্ধ।</p>
      <h3>মাসে বেশি অর্ডারে বেশি কমিশন</h3>${s.map((x, i) => `<div class="form-row">${num(`ppN${i}`, 'মাসে কতটা অর্ডারের পরে', x.n, 100000)}${num(`ppA${i}`, 'কমিশন কত % বাড়বে', x.add, 20)}</div>`).join('')}
      <h3>সাপ্তাহিক লক্ষ্য (শনি থেকে শুক্রবার)</h3><div class="form-row">${num('ppWn', 'কতটা অর্ডার পৌঁছালে', p.week.n, 1000)}${num('ppWa', 'বোনাস (৳)', p.week.amt, 100000)}</div>
      <h3>অবিক্রীত বই ফেরত</h3><div class="form-row">${num('ppBd', 'পৌঁছানোর কত দিনের মধ্যে', p.back.days, 180)}${num('ppBp', 'অর্ডারের সর্বোচ্চ কত % বই', p.back.pct, 100)}</div>
      <h3>পরের Partner order-এর কুপন</h3><p class="pa-note">ছোট অর্ডারে যে ছাড়টা পাননি (৩য় ধাপের ছাড়ের সাথে পার্থক্য), সেটাই কুপন হয়। কুপনের অন্তত ৫ গুণ টাকার অর্ডার লাগে।</p><label class="check"><input type="checkbox" id="ppC" ${p.next.on ? 'checked' : ''}> কুপন চালু</label><div class="form-row">${num('ppCd', 'মেয়াদ (দিন)', p.next.days, 180)}${num('ppCm', 'পরের অর্ডার কমপক্ষে (৳)', p.next.min, 10000000)}</div>
      <div class="row-end"><button class="btn" id="ppG">${ic('check')} সেভ</button></div>`, { wide: true });
    const g = (id) => Number($(`#${id}`, md.el).value) || 0;
    $('#ppG', md.el).onclick = once($('#ppG', md.el), () => send({ do: 'promoPlanSet', data: { steps: [0, 1].map((i) => ({ n: g(`ppN${i}`), add: g(`ppA${i}`) })), week: { n: g('ppWn'), amt: g('ppWa') }, back: { days: g('ppBd'), pct: g('ppBp') }, next: { on: $('#ppC', md.el).checked, days: g('ppCd'), min: g('ppCm') } } }, md));
  };
  $('#ppB', v).onclick = () => {
    const d = (t) => new Date(t + 216e5).toISOString().slice(0, 10); const now = Date.now();
    const md = modal(`<h2>বাড়তি কমিশনের অফার</h2><p class="pa-note">ভর্তি, টেস্ট পরীক্ষা বা ঈদের মতো কয়েক দিনের জন্য। সব পার্টনার নোটিফিকেশন পাবেন, ড্যাশবোর্ডেও দেখাবে।</p>
      <div class="form-row"><label class="field"><span>অফারের নাম</span><input id="pfN" maxlength="60" placeholder="যেমন: ভর্তি সপ্তাহ"></label><label class="field"><span>ইংরেজি নাম (ঐচ্ছিক)</span><input id="pfE" maxlength="60"></label></div>
      <div class="form-row">${num('pfA', 'কমিশন কত % বাড়বে', 2, 20)}<label class="field"><span>শুরু</span><input id="pfF" type="date" min="${d(now)}" value="${d(now)}"></label><label class="field"><span>শেষ দিন</span><input id="pfT" type="date" min="${d(now)}" value="${d(now + 6 * 864e5)}"></label></div><div class="row-end"><button class="btn" id="pfG">${ic('check')} অফার চালু করুন</button></div>`);
    const t = (id, end) => { const x = Date.parse(`${$(id, md.el).value}T00:00:00+06:00`); return x + (end ? 864e5 : 0); };
    $('#pfG', md.el).onclick = once($('#pfG', md.el), () => send({ do: 'promoPlanBoost', data: { name: $('#pfN', md.el).value, en: $('#pfE', md.el).value, add: +$('#pfA', md.el).value, from: t('#pfF'), to: t('#pfT', 1) } }, md));
  };
  $$('[data-ps]', v).forEach((x) => { x.onclick = async () => { if (await confirmBox('অফারটা এখনই বন্ধ করবেন? এর মধ্যে আসা অর্ডারে বাড়তি কমিশন থাকবে।', 'বন্ধ করুন', 'না')) send({ do: 'promoPlanBoost', stop: x.dataset.ps }); }; });
}

// the least percent that puts the partner's price below the website's
export const leastPct = (p) => { let c = 0; while (c < 100 && Math.round((p.mrp * (100 - c)) / 100) >= p.price) c += 1; return c; };
// which products cost a partner as much as, or more than, a student pays on the website, at each order size
export async function drawLoss(box, { S, cfg, fix }) {
  let all; try { all = (await load(S)).filter((p) => p.kind !== 'c'); } catch { box.textContent = 'পণ্যের দাম মেলানো গেল না, পাতাটা রিফ্রেশ করুন।'; return; }
  const price = (p, t) => Math.round((p.mrp * (100 - (cfg.own[p.id] || cfg.pct)[t])) / 100);
  const bad = all.filter((p) => [0, 1, 2].some((t) => price(p, t) >= p.price));
  if (!bad.length) { box.innerHTML = `<p class="pa-okl">${ic('checkCircle')} সব পণ্যে পার্টনারের দাম ওয়েবসাইটের চেয়ে কম।</p>`; return; }
  box.innerHTML = `<div class="pa-loss"><h4>${ic('alert')} ${toBn(bad.length)}টা পণ্যে পার্টনারের দাম ওয়েবসাইটের সমান বা বেশি</h4><p>পার্টনার এগুলো ওয়েবসাইটের দামে বিক্রি করলে লাভ হবে না। ডানে লেখা "কমপক্ষে" হার বা তার বেশি ছাড় দিন।</p>
    <div class="pa-tab"><table><thead><tr><th>পণ্য</th><th>ওয়েবসাইটে</th>${cfg.at.map((a) => `<th>${tk(a)} থেকে</th>`).join('')}<th>কমপক্ষে</th></tr></thead><tbody>${bad.map((p) => `<tr><td>${esc(nameOf(p))}${p.kind === 'ev' ? ' (English Version)' : ''}<small>গায়ে ${tk(p.mrp)}</small></td><td>${tk(p.price)}</td>${[0, 1, 2].map((t) => { const x = price(p, t); const d = x - p.price; return `<td class="${d >= 0 ? 'bad' : 'good'}">${tk(x)}<small>${toBn((cfg.own[p.id] || cfg.pct)[t])}% · ${d > 0 ? `${tk(d)} বেশি` : d === 0 ? 'সমান' : `${tk(-d)} কম`}</small></td>`; }).join('')}<td><b>${toBn(leastPct(p))}%</b></td></tr>`).join('')}</tbody></table></div>
    <button class="btn small" id="plFix">${ic('edit')} পণ্য ধরে ছাড় ঠিক করুন</button></div>`;
  $('#plFix', box).onclick = fix;
}
