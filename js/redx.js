// RedX courier (openapi.redx.com.bd). The token lives in secrets/courier next to the Steadfast keys
// (read only by the owner and the staff who handle orders). RedX needs a delivery area for every
// parcel, so sending opens a small window where the area is chosen for each order.
import { $, $$, esc, toBn, toast, modal, ic, once } from './ui.js';

const BASE = { live: 'https://openapi.redx.com.bd/v1.0.0-beta', test: 'https://sandbox.redx.com.bd/v1.0.0-beta' };
export const RX_NAME = { 'pickup-pending': 'পিকআপের অপেক্ষায়', 'ready-for-delivery': 'RedX পার্সেল পেয়েছে', 'delivery-in-progress': 'ডেলিভারিতে বেরিয়েছে', delivered: 'পৌঁছেছে', 'agent-hold': 'এজেন্টের কাছে আটকে', 'agent-returning': 'ফেরত আসছে', returned: 'ফেরত এসেছে', 'agent-area-change': 'এলাকা বদলাচ্ছে', paid: 'টাকা পেমেন্ট হয়েছে' };
// district names as the order form writes them, and as a courier spells them
const EN = { ঢাকা: 'Dhaka', গাজীপুর: 'Gazipur', নারায়ণগঞ্জ: 'Narayanganj', নরসিংদী: 'Narsingdi', মানিকগঞ্জ: 'Manikganj', মুন্সিগঞ্জ: 'Munshiganj', টাঙ্গাইল: 'Tangail', কিশোরগঞ্জ: 'Kishoreganj', ফরিদপুর: 'Faridpur', গোপালগঞ্জ: 'Gopalganj', মাদারীপুর: 'Madaripur', রাজবাড়ী: 'Rajbari', শরীয়তপুর: 'Shariatpur', চট্টগ্রাম: 'Chittagong', কক্সবাজার: "Cox's Bazar", কুমিল্লা: 'Comilla', ব্রাহ্মণবাড়িয়া: 'Brahmanbaria', চাঁদপুর: 'Chandpur', ফেনী: 'Feni', লক্ষ্মীপুর: 'Lakshmipur', নোয়াখালী: 'Noakhali', খাগড়াছড়ি: 'Khagrachari', রাঙ্গামাটি: 'Rangamati', বান্দরবান: 'Bandarban', রাজশাহী: 'Rajshahi', নাটোর: 'Natore', নওগাঁ: 'Naogaon', চাঁপাইনবাবগঞ্জ: 'Chapainawabganj', পাবনা: 'Pabna', সিরাজগঞ্জ: 'Sirajganj', বগুড়া: 'Bogra', জয়পুরহাট: 'Joypurhat', খুলনা: 'Khulna', বাগেরহাট: 'Bagerhat', সাতক্ষীরা: 'Satkhira', যশোর: 'Jessore', ঝিনাইদহ: 'Jhenaidah', মাগুরা: 'Magura', নড়াইল: 'Narail', কুষ্টিয়া: 'Kushtia', চুয়াডাঙ্গা: 'Chuadanga', মেহেরপুর: 'Meherpur', বরিশাল: 'Barisal', পটুয়াখালী: 'Patuakhali', ভোলা: 'Bhola', পিরোজপুর: 'Pirojpur', বরগুনা: 'Barguna', ঝালকাঠি: 'Jhalokati', সিলেট: 'Sylhet', মৌলভীবাজার: 'Moulvibazar', হবিগঞ্জ: 'Habiganj', সুনামগঞ্জ: 'Sunamganj', রংপুর: 'Rangpur', দিনাজপুর: 'Dinajpur', কুড়িগ্রাম: 'Kurigram', গাইবান্ধা: 'Gaibandha', নীলফামারী: 'Nilphamari', লালমনিরহাট: 'Lalmonirhat', ঠাকুরগাঁও: 'Thakurgaon', পঞ্চগড়: 'Panchagarh', ময়মনসিংহ: 'Mymensingh', জামালপুর: 'Jamalpur', নেত্রকোণা: 'Netrokona', শেরপুর: 'Sherpur' };
// the same letters can be typed two ways in Bangla
const norm = (s) => String(s || '').normalize('NFC').trim().toLowerCase();
const districtEn = (d) => { const hit = Object.entries(EN).find(([bn]) => norm(bn) === norm(d)); return hit ? hit[1] : String(d || '').trim(); };

export const rxConfig = (c) => (c && c.rxToken ? { token: c.rxToken, test: !!c.rxTest, store: c.rxStore || '', weight: c.rxWeight || 500 } : null);

async function call(cfg, path, body, method) {
  let r;
  try {
    r = await fetch(BASE[cfg.test ? 'test' : 'live'] + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'API-ACCESS-TOKEN': `Bearer ${cfg.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error('RedX-এ সংযোগ হয়নি — ইন্টারনেট দেখুন'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 401 ? 'RedX টোকেন ভুল (টেস্ট টোকেন হলে "টেস্ট মোড" টিক দিন)' : j.message || `RedX ত্রুটি ${r.status}`);
  return j;
}

export function redxSettings(S, cur, done) {
  const c = cur || {};
  const md = modal(`<h2>${ic('send')} RedX কুরিয়ার যুক্ত করুন</h2>
    <ol class="steps small"><li>redx.com.bd-এ মার্চেন্ট অ্যাকাউন্টে লগইন করুন।</li><li>বাম মেনুর নিচে <b>Developer APIs</b> → Production-এর নিচে <b>Request token</b> চাপুন।</li><li>পাওয়া টোকেনটা নিচে বসিয়ে "চেক করুন" চাপুন, তারপর কোন দোকান থেকে পার্সেল যাবে সেটা বাছুন।</li></ol>
    <label class="field"><span>API টোকেন</span><input class="input" id="rxT" type="password" value="${esc(c.rxToken || '')}" autocomplete="off"></label>
    <label class="check"><input type="checkbox" id="rxS" ${c.rxTest ? 'checked' : ''}> টেস্ট মোড (Sandbox টোকেন — আসল পার্সেল যাবে না)</label>
    <div class="row-end"><button class="btn ghost" id="rxCheck">${ic('refresh')} চেক করুন</button></div>
    <div id="rxMore" hidden>
      <label class="field"><span>পিকআপ দোকান (পার্সেল কোথা থেকে নেবে)</span><select class="input" id="rxStore"></select></label>
      <label class="field"><span>একটা পার্সেলের সাধারণ ওজন (গ্রাম)</span><input class="input" id="rxW" type="number" min="50" value="${esc(String(c.rxWeight || 500))}"></label>
    </div>
    <p class="small muted">টোকেনটা শুধু মালিক ও অর্ডার সামলানো স্টাফ পড়তে পারে, ছাত্র নয়।</p>
    <div class="row-between">${c.rxToken ? '<button class="btn ghost small" id="rxDel">সংযোগ মুছুন</button>' : '<span></span>'}<button class="btn" id="rxGo" disabled>${ic('check')} সেভ</button></div>`);
  const cfg = () => ({ token: $('#rxT', md.el).value.trim().replace(/^Bearer\s+/i, ''), test: $('#rxS', md.el).checked });
  const reset = () => { $('#rxGo', md.el).disabled = true; $('#rxMore', md.el).hidden = true; };
  $('#rxT', md.el).oninput = reset; $('#rxS', md.el).onchange = reset;
  $('#rxCheck', md.el).onclick = once($('#rxCheck', md.el), async () => {
    const k = cfg();
    if (!k.token) return toast('টোকেন দিন', 'bad');
    try {
      const stores = (await call(k, '/pickup/stores')).pickup_stores || [];
      $('#rxStore', md.el).innerHTML = stores.map((s) => `<option value="${esc(String(s.id))}" ${String(c.rxStore) === String(s.id) ? 'selected' : ''}>${esc(s.name)} — ${esc(s.area_name || s.address || '')}</option>`).join('') || '<option value="">(RedX-এর ডিফল্ট)</option>';
      $('#rxMore', md.el).hidden = false; $('#rxGo', md.el).disabled = false;
      toast(stores.length ? 'টোকেন ঠিক আছে — দোকান বেছে সেভ করুন' : 'টোকেন ঠিক আছে, তবে কোনো পিকআপ দোকান নেই — RedX-এর My Shops-এ একটা যোগ করুন', stores.length ? 'ok' : 'bad');
    } catch (e) { toast(e.message, 'bad'); }
    return null;
  });
  $('#rxGo', md.el).onclick = once($('#rxGo', md.el), async () => {
    const k = cfg();
    await S.setOne('secrets', 'courier', { rxToken: k.token, rxTest: k.test, rxStore: $('#rxStore', md.el).value, rxWeight: Math.max(50, Math.round(+$('#rxW', md.el).value || 500)) });
    toast('RedX যুক্ত হয়েছে', 'ok'); md.close(); done();
  });
  if ($('#rxDel', md.el)) $('#rxDel', md.el).onclick = once($('#rxDel', md.el), async () => { await S.setOne('secrets', 'courier', { rxToken: '', rxStore: '' }); toast('মুছে ফেলা হয়েছে', 'ok'); md.close(); done(); });
}

// choose an area (and weight) for each order, then send; ship(order, parcel) does the order's side
export async function redxSend(cfg, orders, ship, done) {
  const md = modal(`<h2>${ic('send')} RedX-এ পাঠান ${cfg.test ? '<span class="chip warn">টেস্ট মোড</span>' : ''}</h2><p class="small muted">প্রতিটা অর্ডারের ডেলিভারি এলাকা বাছুন। যেটার এলাকা বাছবেন না, সেটা পাঠানো হবে না।</p><div id="rxRows"><div class="spinner"></div></div>
    <div class="row-end"><button class="btn" id="rxSendGo" disabled>${ic('send')} পাঠান</button></div>`, { wide: true });
  let all; const byDistrict = {};
  try {
    all = (await call(cfg, '/areas')).areas || [];
    for (const d of new Set(orders.map((o) => districtEn(o.district)))) byDistrict[d] = (await call(cfg, `/areas?district_name=${encodeURIComponent(d)}`).catch(() => ({}))).areas || [];
  } catch (e) { $('#rxRows', md.el).innerHTML = `<p class="bad-text">${esc(e.message)}</p>`; return; }
  const low = (s) => String(s || '').toLowerCase();
  // an area whose name is written in the address is picked by itself (the longest such name)
  const guess = (o, list) => list.filter((a) => low(o.address).includes(low(a.name).replace(/\(.*\)/, '').trim())).sort((a, b) => b.name.length - a.name.length)[0];
  const opts = (list, on) => `<option value="">— এলাকা বাছুন —</option>${list.slice(0, 300).map((a) => `<option value="${a.id}" ${on && a.id === on.id ? 'selected' : ''}>${esc(a.name)}${a.post_code ? ` (${a.post_code})` : ''}</option>`).join('')}`;
  const near = (o) => { const l = byDistrict[districtEn(o.district)]; return l && l.length ? l : all; };
  $('#rxRows', md.el).innerHTML = orders.map((o, i) => `<div class="card rx-row"><div><b>${esc(o.name)}</b> · ${esc(o.phone)}<br><span class="small muted">${esc(o.address)}, ${esc(o.district)}</span></div>
    <div class="form-row"><label class="field"><span>এলাকা খুঁজুন</span><input class="input" data-rq="${i}" placeholder="ইংরেজিতে, যেমন: Mirpur বা পোস্ট কোড"></label>
    <label class="field"><span>ডেলিভারি এলাকা</span><select class="input" data-ra="${i}">${opts(near(o), guess(o, near(o)))}</select></label>
    <label class="field rx-w"><span>ওজন (গ্রাম)</span><input class="input" type="number" min="50" data-rw="${i}" value="${cfg.weight}"></label></div><p class="small bad-text" data-re="${i}" hidden></p></div>`).join('');
  $$('[data-rq]', md.el).forEach((x) => x.oninput = () => {
    const i = +x.dataset.rq; const q = low(x.value.trim());
    const list = q ? all.filter((a) => low(a.name).includes(q) || String(a.post_code || '').startsWith(q)) : near(orders[i]);
    $(`[data-ra="${i}"]`, md.el).innerHTML = opts(list, q && list.length === 1 ? list[0] : null);
  });
  const go = $('#rxSendGo', md.el); go.disabled = false;
  go.onclick = once(go, async () => {
    let ok = 0; let left = 0;
    for (const [i, o] of orders.entries()) {
      const sel = $(`[data-ra="${i}"]`, md.el);
      if (sel.disabled) continue;
      const area = all.concat(byDistrict[districtEn(o.district)] || []).find((a) => String(a.id) === sel.value);
      if (!area) { left += 1; continue; }
      const err = $(`[data-re="${i}"]`, md.el);
      try {
        await ship(o, async (fresh, phone, cod) => {
          const j = await call(cfg, '/parcel', {
            customer_name: String(fresh.name || '').slice(0, 100), customer_phone: phone, delivery_area: area.name, delivery_area_id: area.id,
            customer_address: `${fresh.address || ''}, ${fresh.district || ''}`.slice(0, 250), merchant_invoice_id: fresh.id,
            cash_collection_amount: String(cod), parcel_weight: Math.max(50, Math.round(+$(`[data-rw="${i}"]`, md.el).value || cfg.weight)), value: fresh.total,
            instruction: `${fresh.title} × ${fresh.qty}`.slice(0, 200), ...(cfg.store ? { pickup_store_id: Number(cfg.store) || cfg.store } : {}),
          });
          if (!j.tracking_id) throw new Error(j.message || 'RedX ট্র্যাকিং আইডি দেয়নি');
          return { courier: 'redx', cid: j.tracking_id, tracking: j.tracking_id, courierStatus: 'pickup-pending' };
        });
        ok += 1; err.hidden = true;
        $$(`[data-ra="${i}"], [data-rq="${i}"], [data-rw="${i}"]`, md.el).forEach((x) => { x.disabled = true; });
        sel.closest('.rx-row').classList.add('sent');
      } catch (e) { err.hidden = false; err.textContent = e.message; left += 1; }
    }
    toast(`${toBn(ok)}টি RedX-এ গেছে${left ? ` · ${toBn(left)}টি বাকি` : ''}`, left ? 'bad' : 'ok');
    if (ok && !left) md.close();
    if (ok) done();
  });
}

// the parcel's journey: [{ message_en, message_bn, time }]
export async function redxTrack(cfg, id) { return (await call(cfg, `/parcel/track/${encodeURIComponent(id)}`)).tracking || []; }
export async function redxStatus(cfg, id) {
  return ((await call(cfg, `/parcel/info/${encodeURIComponent(id)}`)).parcel || {}).status || '';
}
