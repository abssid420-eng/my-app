// Pathao courier, through the "pathao" server function (Pathao does not let a web page call it directly).
// The merchant's details live in secrets/courier (pthId, pthSecret, pthUser, pthPass, pthTest, pthStore,
// pthWeight). Pathao needs a city and zone for every parcel (area is optional), so sending opens a small
// window where they are picked for each order.
import { $, $$, esc, toBn, toast, modal, ic, once } from './ui.js';

export const PTH_NAME = { pending: 'Pathao-র অপেক্ষায়', pickup_requested: 'পিকআপের অনুরোধ', assigned_for_pickup: 'পিকআপে লোক গেছে', picked: 'Pathao পার্সেল পেয়েছে', in_transit: 'পথে', received_at_last_mile_hub: 'শেষ হাবে পৌঁছেছে', assigned_for_delivery: 'ডেলিভারিতে বেরিয়েছে', delivered: 'পৌঁছেছে', partial_delivery: 'আংশিক পৌঁছেছে', return: 'ফেরত আসছে', paid_return: 'ফেরত এসেছে', delivery_failed: 'ডেলিভারি হয়নি', on_hold: 'আটকে আছে', exchange: 'বদল' };
export const pthConfig = (c) => (c && c.pthId && c.pthUser ? { test: !!c.pthTest, store: c.pthStore || '', weight: c.pthWeight || 0.5 } : null);
const slug = (s) => String(s || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
export const pthDone = (st) => /^(delivered|partial_delivery)$/.test(slug(st));

let S0 = null;
const call = (data) => S0.battle({ do: 'pathao', ...data });

export function pathaoSettings(S, cur, done) {
  S0 = S;
  const c = cur || {};
  const md = modal(`<h2>${ic('send')} Pathao কুরিয়ার যুক্ত করুন</h2>
    <ol class="steps small"><li>merchant.pathao.com-এ লগইন করুন।</li><li>বাম মেনু → <b>Developers API</b> থেকে <b>Client ID</b> আর <b>Client Secret</b> কপি করুন।</li><li>নিচে বসান, সাথে Pathao-র লগইন ই-মেইল ও পাসওয়ার্ড। "চেক করুন" চাপলে দোকানের তালিকা আসবে।</li></ol>
    <label class="field"><span>Client ID</span><input class="input" id="ptI" value="${esc(c.pthId || '')}" autocomplete="off"></label>
    <label class="field"><span>Client Secret</span><input class="input" id="ptS" type="password" value="${esc(c.pthSecret || '')}" autocomplete="off"></label>
    <label class="field"><span>Pathao লগইন ই-মেইল</span><input class="input" id="ptU" value="${esc(c.pthUser || '')}" autocomplete="off"></label>
    <label class="field"><span>Pathao লগইন পাসওয়ার্ড</span><input class="input" id="ptP" type="password" value="${esc(c.pthPass || '')}" autocomplete="new-password"></label>
    <label class="check"><input type="checkbox" id="ptT" ${c.pthTest ? 'checked' : ''}> টেস্ট মোড (Sandbox — আসল পার্সেল যাবে না)</label>
    <div class="row-end"><button class="btn ghost" id="ptCheck">${ic('refresh')} চেক করুন</button></div>
    <div id="ptMore" hidden>
      <label class="field"><span>পিকআপ দোকান (পার্সেল কোথা থেকে নেবে)</span><select class="input" id="ptStore"></select></label>
      <label class="field"><span>একটা পার্সেলের সাধারণ ওজন (কেজি, ০.৫–১০)</span><input class="input" id="ptW" type="number" min="0.5" max="10" step="0.5" value="${esc(String(c.pthWeight || 0.5))}"></label>
    </div>
    <p class="small muted">এই তথ্য শুধু মালিক ও অর্ডার সামলানো স্টাফ পড়তে পারে, ছাত্র নয়।</p>
    <div class="row-between">${c.pthId ? '<button class="btn ghost small" id="ptDel">সংযোগ মুছুন</button>' : '<span></span>'}<button class="btn" id="ptGo" disabled>${ic('check')} সেভ</button></div>`, { locked: true });
  const k = () => ({ id: $('#ptI', md.el).value.trim(), secret: $('#ptS', md.el).value.trim(), user: $('#ptU', md.el).value.trim(), pass: $('#ptP', md.el).value, test: $('#ptT', md.el).checked });
  const reset = () => { $('#ptGo', md.el).disabled = true; $('#ptMore', md.el).hidden = true; };
  $$('#ptI, #ptS, #ptU, #ptP', md.el).forEach((x) => { x.oninput = reset; }); $('#ptT', md.el).onchange = reset;
  $('#ptCheck', md.el).onclick = once($('#ptCheck', md.el), async () => {
    const x = k();
    if (!x.id || !x.secret || !x.user || !x.pass) return toast('চারটা তথ্যই দিন', 'bad');
    try {
      const { stores } = await call({ act: 'check', ...x });
      $('#ptStore', md.el).innerHTML = (stores || []).map((s) => `<option value="${esc(String(s.id))}" ${String(c.pthStore) === String(s.id) ? 'selected' : ''}>${esc(s.name)}${s.address ? ` — ${esc(s.address)}` : ''}</option>`).join('') || '<option value="">কোনো দোকান নেই</option>';
      $('#ptMore', md.el).hidden = false; $('#ptGo', md.el).disabled = !(stores || []).length;
      toast((stores || []).length ? 'তথ্য ঠিক আছে — দোকান বেছে সেভ করুন' : 'তথ্য ঠিক আছে, তবে Pathao-তে কোনো দোকান নেই — আগে Pathao-তে একটা দোকান যোগ করুন', (stores || []).length ? 'ok' : 'bad');
    } catch (e) { toast(e.message, 'bad'); }
    return null;
  });
  $('#ptGo', md.el).onclick = once($('#ptGo', md.el), async () => {
    const x = k();
    await S.setOne('secrets', 'courier', { pthId: x.id, pthSecret: x.secret, pthUser: x.user, pthPass: x.pass, pthTest: x.test, pthStore: $('#ptStore', md.el).value, pthWeight: Math.min(10, Math.max(0.5, +$('#ptW', md.el).value || 0.5)) });
    toast('Pathao যুক্ত হয়েছে', 'ok'); md.close(); done();
  });
  if ($('#ptDel', md.el)) $('#ptDel', md.el).onclick = once($('#ptDel', md.el), async () => { await S.setOne('secrets', 'courier', { pthId: '', pthSecret: '', pthUser: '', pthPass: '', pthStore: '' }); toast('মুছে ফেলা হয়েছে', 'ok'); md.close(); done(); });
}

// choose city, zone (and area) for each order, then send; ship(order, parcel) does the order's side
export async function pathaoSend(S, cfg, orders, ship, done) {
  S0 = S;
  const md = modal(`<h2>${ic('send')} Pathao-তে পাঠান ${cfg.test ? '<span class="chip warn">টেস্ট মোড</span>' : ''}</h2><p class="small muted">প্রতিটা অর্ডারের শহর আর জোন বাছুন (এলাকা না বাছলেও চলবে)।</p><div id="ptRows"><div class="spinner"></div></div>
    <div class="row-end"><button class="btn" id="ptSendGo" disabled>${ic('send')} পাঠান</button></div>`, { wide: true, locked: true });
  let cities;
  try { cities = (await call({ act: 'cities' })).list || []; } catch (e) { $('#ptRows', md.el).innerHTML = `<p class="bad-text">${esc(e.message)}</p>`; return; }
  const low = (s) => String(s || '').toLowerCase();
  const opts = (l, on, none) => `<option value="">${none}</option>${l.map((x) => `<option value="${x.id}" ${on && String(on) === String(x.id) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}`;
  // the city whose name is in the district or the address is picked by itself
  const guessCity = (o) => (cities.find((c) => low(`${o.district} ${o.address}`).includes(low(c.name))) || {}).id;
  $('#ptRows', md.el).innerHTML = orders.map((o, i) => `<div class="card rx-row"><div><b>${esc(o.name)}</b> · ${esc(o.phone)}<br><span class="small muted">${esc(o.address)}, ${esc(o.district)}</span></div>
    <div class="form-row"><label class="field"><span>শহর</span><select class="input" data-pc="${i}">${opts(cities, guessCity(o), '— শহর —')}</select></label>
    <label class="field"><span>জোন</span><select class="input" data-pz="${i}"><option value="">— জোন —</option></select></label>
    <label class="field"><span>এলাকা (ঐচ্ছিক)</span><select class="input" data-pa="${i}"><option value="">—</option></select></label>
    <label class="field rx-w"><span>ওজন (কেজি)</span><input class="input" type="number" min="0.5" max="10" step="0.5" data-pw="${i}" value="${cfg.weight}"></label></div><p class="small bad-text" data-pe="${i}" hidden></p></div>`).join('');
  const zonesOf = async (i) => {
    const c = $(`[data-pc="${i}"]`, md.el).value; const z = $(`[data-pz="${i}"]`, md.el);
    z.innerHTML = '<option value="">— জোন —</option>'; $(`[data-pa="${i}"]`, md.el).innerHTML = '<option value="">—</option>';
    if (!c) return;
    try { const l = (await call({ act: 'zones', city: +c })).list || []; const o = orders[i]; const g = (l.find((x) => low(o.address).includes(low(x.name))) || {}).id; z.innerHTML = opts(l, g, '— জোন —'); if (g) areasOf(i); } catch (e) { toast(e.message, 'bad'); }
  };
  const areasOf = async (i) => {
    const zv = $(`[data-pz="${i}"]`, md.el).value; const a = $(`[data-pa="${i}"]`, md.el);
    a.innerHTML = '<option value="">—</option>'; if (!zv) return;
    try { const l = (await call({ act: 'areas', zone: +zv })).list || []; const o = orders[i]; const g = (l.find((x) => low(o.address).includes(low(x.name))) || {}).id; a.innerHTML = opts(l, g, '—'); } catch { /* area is optional */ }
  };
  orders.forEach((o, i) => { $(`[data-pc="${i}"]`, md.el).onchange = () => zonesOf(i); $(`[data-pz="${i}"]`, md.el).onchange = () => areasOf(i); if ($(`[data-pc="${i}"]`, md.el).value) zonesOf(i); });
  const go = $('#ptSendGo', md.el); go.disabled = false;
  go.onclick = once(go, async () => {
    let ok = 0; let left = 0;
    for (const [i, o] of orders.entries()) {
      const c = $(`[data-pc="${i}"]`, md.el); if (c.disabled) continue;
      const city = +c.value; const zone = +$(`[data-pz="${i}"]`, md.el).value; const area = +$(`[data-pa="${i}"]`, md.el).value || 0;
      const err = $(`[data-pe="${i}"]`, md.el);
      if (!city || !zone) { err.hidden = false; err.textContent = 'শহর আর জোন বাছুন'; left += 1; continue; }
      try {
        await ship(o, async (fresh, phone, cod) => {
          const r = await call({ act: 'create', order: { id: fresh.id, name: fresh.name, phone, address: `${fresh.address || ''}, ${fresh.district || ''}`, city, zone, area, qty: fresh.qty, weight: +$(`[data-pw="${i}"]`, md.el).value || cfg.weight, cod, title: `${fresh.title} × ${fresh.qty}`, note: fresh.no ? `অর্ডার ${fresh.no}` : '' } });
          return { courier: 'pathao', cid: r.cid, tracking: r.cid, courierStatus: slug(r.status) || 'pending' };
        });
        ok += 1; err.hidden = true;
        $$(`[data-pc="${i}"], [data-pz="${i}"], [data-pa="${i}"], [data-pw="${i}"]`, md.el).forEach((x) => { x.disabled = true; });
        c.closest('.rx-row').classList.add('sent');
      } catch (e) { err.hidden = false; err.textContent = e.message; left += 1; }
    }
    toast(`${toBn(ok)}টি Pathao-তে গেছে${left ? ` · ${toBn(left)}টি বাকি` : ''}`, left ? 'bad' : 'ok');
    if (ok && !left) md.close();
    if (ok) done();
  });
}

export async function pathaoStatus(S, cid) { S0 = S; return slug((await call({ act: 'status', cid })).status); }
// the customer's record with Pathao: { total, ok, rating }
export async function pathaoSuccess(S, phone) { S0 = S; return call({ act: 'success', phone }); }
