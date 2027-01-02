// Pathao courier (api-hermes.pathao.com). Pathao does not let a web page call it directly (no CORS), so the
// shop's admin page asks this function. The merchant's API details (client id / secret, login e-mail and
// password) live in secrets/courier next to the Steadfast and RedX keys; the token Pathao gives back is kept in
// secrets/pathaoToken until it runs out. Only the owner and staff with the shop or packing permission may call.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

const BASE = { live: 'https://api-hermes.pathao.com', test: 'https://courier-api-sandbox.pathao.com' };
const P = '/aladdin/api/v1';
const bad = (m, code = 'failed-precondition') => { throw new HttpsError(code, m); };

async function staffOk(db, uid) {
  if (!uid) bad('আগে লগইন করুন।', 'unauthenticated');
  const a = (await db.doc(`admins/${uid}`).get()).data();
  const perms = (a && Array.isArray(a.perms)) ? a.perms : [];
  if (!a || (a.role === 'teacher' && !perms.includes('shop') && !perms.includes('pack'))) bad('শুধু দোকান সামলানো স্টাফ Pathao ব্যবহার করতে পারেন।', 'permission-denied');
}

const credsOf = (c) => ({ id: String(c.pthId || '').trim(), secret: String(c.pthSecret || '').trim(), user: String(c.pthUser || '').trim(), pass: String(c.pthPass || ''), test: !!c.pthTest });

async function http(base, path, { method = 'GET', body, token } = {}) {
  let r;
  try {
    r = await fetch(base + P + path, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { bad('Pathao-তে সংযোগ হয়নি, একটু পরে আবার চেষ্টা করুন।', 'unavailable'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const errs = j && j.errors ? Object.values(j.errors).flat().join(' ') : '';
    bad(r.status === 401 ? 'Pathao-র চাবি বা লগইন তথ্য ঠিক নেই।' : `Pathao: ${(errs || j.message || `ত্রুটি ${r.status}`).toString().slice(0, 200)}`);
  }
  return j;
}

// a token for these details: the kept one while it lasts, else a new one
async function tokenFor(db, k, keep) {
  const base = BASE[k.test ? 'test' : 'live'];
  const ref = db.doc('secrets/pathaoToken');
  const key = `${k.test ? 't' : 'l'}:${k.id}:${k.user}`;
  if (keep) { const t = (await ref.get()).data(); if (t && t.key === key && t.exp > Date.now() + 60000) return { base, token: t.token }; }
  if (!k.id || !k.secret || !k.user || !k.pass) bad('Pathao-র চারটা তথ্যই (Client ID, Client Secret, ই-মেইল, পাসওয়ার্ড) দিন।');
  const j = await http(base, '/issue-token', { method: 'POST', body: { client_id: k.id, client_secret: k.secret, username: k.user, password: k.pass, grant_type: 'password' } });
  if (!j.access_token) bad('Pathao টোকেন দেয়নি — তথ্যগুলো আবার দেখুন।');
  if (keep) await ref.set({ key, token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 });
  return { base, token: j.access_token };
}

const list = (j) => (j && j.data && (j.data.data || j.data)) || [];

exports.pathao = onCall({ region: 'asia-south1', maxInstances: 2, timeoutSeconds: 60 }, async (req) => {
  const db = getFirestore();
  await staffOk(db, req.auth && req.auth.uid);
  const d = req.data || {};
  const act = String(d.act || '');
  // checking details before they are saved: they come with the call
  if (act === 'check') {
    const k = credsOf({ pthId: d.id, pthSecret: d.secret, pthUser: d.user, pthPass: d.pass, pthTest: d.test });
    const { base, token } = await tokenFor(db, k, false);
    const stores = list(await http(base, '/stores?page=1', { token })).map((s) => ({ id: s.store_id, name: s.store_name, address: s.store_address || '' }));
    return { ok: true, stores };
  }
  const cour = (await db.doc('secrets/courier').get()).data() || {};
  const k = credsOf(cour);
  if (!k.id) bad('Pathao এখনো যুক্ত করা হয়নি।');
  const { base, token } = await tokenFor(db, k, true);
  const num = (x) => { const n = Number(x); if (!Number.isInteger(n) || n <= 0) bad('এলাকা ঠিক করে বাছুন।', 'invalid-argument'); return n; };
  if (act === 'cities') return { list: list(await http(base, '/countries/1/city-list', { token })).map((c) => ({ id: c.city_id, name: c.city_name })) };
  if (act === 'zones') return { list: list(await http(base, `/cities/${num(d.city)}/zone-list`, { token })).map((z) => ({ id: z.zone_id, name: z.zone_name })) };
  if (act === 'areas') return { list: list(await http(base, `/zones/${num(d.zone)}/area-list`, { token })).map((a) => ({ id: a.area_id, name: a.area_name })) };
  if (act === 'create') {
    const o = d.order || {};
    const phone = String(o.phone || '').replace(/\D/g, '').replace(/^88/, '');
    if (!/^01\d{9}$/.test(phone)) bad('মোবাইল নম্বর ঠিক নেই।', 'invalid-argument');
    const store = Number(cour.pthStore) || 0;
    if (!store) bad('Pathao-র পিকআপ দোকান বাছা নেই — সেটিংসে দোকান বেছে সেভ করুন।');
    const body = {
      store_id: store, merchant_order_id: String(o.id || '').slice(0, 40), recipient_name: String(o.name || '').slice(0, 100), recipient_phone: phone,
      recipient_address: String(o.address || '').padEnd(10, ' ').slice(0, 220), recipient_city: num(o.city), recipient_zone: num(o.zone), ...(Number(o.area) > 0 ? { recipient_area: Number(o.area) } : {}),
      delivery_type: 48, item_type: 2, item_quantity: Math.max(1, Math.round(Number(o.qty) || 1)), item_weight: Math.min(10, Math.max(0.5, Number(o.weight) || Number(cour.pthWeight) || 0.5)),
      amount_to_collect: Math.max(0, Math.round(Number(o.cod) || 0)), item_description: String(o.title || '').slice(0, 200), special_instruction: String(o.note || '').slice(0, 200),
    };
    const j = await http(base, '/orders', { method: 'POST', token, body });
    const x = (j && j.data) || {};
    if (!x.consignment_id) bad((j && j.message) || 'Pathao কনসাইনমেন্ট দেয়নি।');
    return { cid: String(x.consignment_id), status: String(x.order_status || 'Pending'), fee: Number(x.delivery_fee) || 0 };
  }
  if (act === 'status') {
    const cid = String(d.cid || '').replace(/[^A-Za-z0-9-]/g, '');
    if (!cid) bad('কনসাইনমেন্ট নেই।', 'invalid-argument');
    const j = await http(base, `/orders/${cid}/info`, { token });
    const x = (j && j.data) || {};
    return { status: String(x.order_status_slug || x.order_status || ''), text: String(x.order_status || ''), at: String(x.updated_at || '') };
  }
  // the customer's record with Pathao (delivered / cancelled out of all their parcels), where Pathao gives it
  if (act === 'success') {
    const phone = String(d.phone || '').replace(/\D/g, '').replace(/^88/, '');
    if (!/^01\d{9}$/.test(phone)) bad('মোবাইল নম্বর ঠিক নেই।', 'invalid-argument');
    const j = await http(base, '/user/success', { method: 'POST', token, body: { phone } });
    const x = (j && j.data) || {};
    const c = x.customer || x;
    const total = Number(c.total_delivery ?? c.total_parcels ?? c.total ?? 0) || 0;
    const ok = Number(c.successful_delivery ?? c.success_delivery ?? c.delivered ?? 0) || 0;
    return { total, ok, rating: String(x.customer_rating || c.customer_rating || '').slice(0, 30) };
  }
  bad('অজানা কাজ।', 'invalid-argument');
  return null;
});
