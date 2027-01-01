// Wallet recharge through SSLCommerz (bKash, Nagad, cards). The store id and password are kept in
// serverSecrets/sslcommerz, which the database rules let no browser read or write. Money is added only after SSLCommerz's own validation server confirms it.
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');

const REGION = 'asia-south1';
const SITE = 'https://orbitacademyonline.com/';
const RETURN = `https://${REGION}-orbit-academy-4f898.cloudfunctions.net/payReturn`;
const MIN = 10;
const MAX = 20000;

// config/app.sslSandbox = true sends everything to the test gateway (with a sandbox store id)
async function appCfg(db) { return (await db.doc('config/app').get()).data() || {}; }
const host = (cfg) => (cfg.sslSandbox ? 'https://sandbox.sslcommerz.com' : 'https://securepay.sslcommerz.com');
async function keys(db) {
  const k = (await db.doc('serverSecrets/sslcommerz').get()).data();
  if (!k || !k.storeId || !k.storePass) throw new HttpsError('failed-precondition', 'অনলাইন পেমেন্ট এখনো চালু হয়নি।');
  return k;
}

// asks the gateway for a payment page; also how a saved id and password are checked
async function openSession(cfg, k, id, amount, u) {
  const body = new URLSearchParams({
    store_id: k.storeId, store_passwd: k.storePass,
    total_amount: String(amount), currency: 'BDT', tran_id: id,
    success_url: RETURN, fail_url: RETURN, cancel_url: RETURN, ipn_url: RETURN,
    cus_name: String(u.name || 'Student').slice(0, 50), cus_email: String(u.email || 'student@orbitacademyonline.com'),
    cus_phone: String(u.phone || '01940397703'), cus_add1: 'Bangladesh', cus_city: 'Dhaka', cus_country: 'Bangladesh',
    shipping_method: 'NO', product_name: 'Wallet recharge', product_category: 'Education', product_profile: 'non-physical-goods',
  });
  const res = await fetch(`${host(cfg)}/gwprocess/v4/api.php`, { method: 'POST', body });
  return res.json().catch(() => ({}));
}

// the owner saves the store id and password (the password is never sent back)
exports.payKeys = onCall({ region: REGION, maxInstances: 1 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  const db = getFirestore();
  const me = uid ? (await db.doc(`admins/${uid}`).get()) : null;
  if (!me || !me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক এটা করতে পারবেন।');
  const ref = db.doc('serverSecrets/sslcommerz');
  const old = (await ref.get()).data() || {};
  const save = req.data && req.data.save;
  if (save) {
    const k = { storeId: String(save.storeId || '').trim(), storePass: String(save.storePass || '').trim() || old.storePass || '' };
    if (!k.storeId || !k.storePass || k.storeId.length > 100 || k.storePass.length > 200) throw new HttpsError('invalid-argument', 'Store ID আর Password দুটোই দিন।');
    const out = await openSession({ sslSandbox: !!save.sandbox }, k, 'CHECK' + Date.now().toString(36), 10, {});
    if (out.status !== 'SUCCESS') throw new HttpsError('invalid-argument', `SSLCommerz মানেনি: ${out.failedreason || 'ID বা Password মিলছে না'}`);
    await ref.set({ ...k, at: Date.now(), by: uid });
    await db.doc('config/app').set({ sslOn: !!save.on, sslSandbox: !!save.sandbox }, { merge: true });
  }
  const k = (await ref.get()).data() || {};
  const cfg = await appCfg(db);
  return { storeId: k.storeId || '', hasPass: !!k.storePass, on: !!cfg.sslOn, sandbox: !!cfg.sslSandbox };
});

exports.startRecharge = onCall({ region: REGION, maxInstances: 3 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  const amount = Number(req.data && req.data.amount);
  if (!Number.isInteger(amount) || amount < MIN || amount > MAX) throw new HttpsError('invalid-argument', `${MIN} থেকে ${MAX} টাকার মধ্যে পূর্ণ সংখ্যা দাও।`);
  const db = getFirestore();
  const cfg = await appCfg(db);
  const u = (await db.doc(`users/${uid}`).get()).data() || {};
  const id = 'R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await db.doc(`payments/${id}`).set({ uid, amount, status: 'pending', at: Date.now(), ...(req.data.direct ? { direct: true } : {}) });
  const out = await openSession(cfg, await keys(db), id, amount, u);
  if (out.status !== 'SUCCESS' || !out.GatewayPageURL) {
    console.error('SSLCommerz session failed', out.failedreason || out.status);
    throw new HttpsError('unavailable', 'পেমেন্ট পাতা খোলা গেল না। একটু পরে চেষ্টা করো।');
  }
  return { url: out.GatewayPageURL };
});

// Add the money once. Returns 'ok', 'review' or 'fail'.
// every online payment (a recharge or an order) earns an extra bonus in the wallet: config/app.onlineBonusPct, default 2%
const bonusPct = (cfg) => Math.max(0, Math.min(20, Number(cfg.onlineBonusPct ?? 2) || 0));
const bonusOf = (cfg, amount) => Math.round((Number(amount) || 0) * bonusPct(cfg) / 100);
const bonusNote = (cfg) => `অনলাইন পেমেন্ট বোনাস ${bonusPct(cfg)}%`;

async function settle(db, id, valId) {
  const ref = db.doc(`payments/${id}`);
  const first = (await ref.get()).data();
  if (!first) return 'fail';
  if (first.status === 'paid') return 'ok';
  const cfg = await appCfg(db);
  const k = await keys(db);
  const q = new URLSearchParams({ val_id: valId, store_id: k.storeId, store_passwd: k.storePass, format: 'json' });
  const v = await (await fetch(`${host(cfg)}/validator/api/validationserverAPI.php?${q}`)).json();
  const good = ['VALID', 'VALIDATED'].includes(v.status) && v.tran_id === id && v.currency_type === 'BDT' && Math.abs(Number(v.currency_amount) - first.amount) < 0.01;
  if (!good) return 'fail';
  if (first.kind === 'order') return settleOrder(db, ref, id, v, cfg);
  return db.runTransaction(async (t) => {
    const p = (await t.get(ref)).data();
    if (p.status === 'paid') return 'ok';
    const u = (await t.get(db.doc(`users/${p.uid}`))).data() || {};
    const wRef = db.doc(`wallets/${p.uid}`);
    const old = (await t.get(wRef)).data() || {};
    const at = Date.now();
    const trx = String(v.bank_tran_id || v.val_id || '');
    // SSLCommerz marks some payments risky: the owner looks at those before any money is added
    if (String(v.risk_level) === '1') {
      t.set(db.doc(`topups/${id}`), { uid: p.uid, name: u.name || '', phone: u.phone || '', amount: p.amount, way: 'SSLCommerz (চেক দরকার)', trx, status: 'open', at });
      t.update(ref, { status: 'review', trx });
      return 'review';
    }
    const w = { balance: 0, planUntil: 0, plan: '', free: [], joined: {}, lastJoin: '', paid: {}, lastPaid: '', ...old };
    w.balance += p.amount;
    // money paid straight for one thing (a course, a class…): only this money may buy it, never the wallet's own
    if (p.direct) w.direct = (w.direct || 0) + p.amount;
    w.updatedAt = at;
    const note = `${p.direct ? 'সরাসরি পেমেন্ট · ' : ''}SSLCommerz · ${v.card_type || ''}`.trim();
    t.set(db.doc(`walletTx/${id}`), { uid: p.uid, amount: p.amount, kind: 'recharge', note, by: 'SSLCommerz', balance: w.balance, at, ...(p.direct ? { direct: true } : {}) });
    const ob = bonusOf(cfg, p.amount);
    if (ob > 0) {
      w.bonus = (w.bonus || 0) + ob;
      t.set(db.doc(`walletTx/obonus_${id}`), { uid: p.uid, amount: ob, kind: 'gift', note: bonusNote(cfg), by: 'SSLCommerz', balance: w.balance, at: at + 1 });
    }
    // the one-time bonus promised to students who installed the app
    const bonus = cfg.appMatch ?? 200;
    if (w.appGift && !w.rechargeGift && bonus > 0 && p.amount >= (cfg.appMatchMin ?? 200)) {
      w.bonus = (w.bonus || 0) + bonus;
      w.rechargeGift = true;
      t.set(db.doc(`walletTx/rgift_${p.uid}`), { uid: p.uid, amount: bonus, kind: 'gift', note: 'অ্যাপ রিচার্জ বোনাস', by: 'SSLCommerz', balance: w.balance, at });
    }
    t.set(wRef, w);
    t.update(ref, { status: 'paid', trx, paidAt: at });
    t.set(db.collection('notes').doc(), { to: p.uid, title: 'রিচার্জ সফল', body: `${p.amount} টাকা ওয়ালেটে যোগ হয়েছে।`, link: '#/wallet', read: false, at });
    return 'ok';
  });
}

// SSLCommerz sends the student back here, and also reports the payment here (IPN)
exports.payReturn = onRequest({ region: REGION, maxInstances: 3 }, async (req, res) => {
  const b = req.body || {};
  const id = String(b.tran_id || '');
  const status = String(b.status || '');
  let out = 'fail';
  try {
    if (/^R[a-z0-9]{8,30}$/.test(id)) {
      const db = getFirestore();
      if (['VALID', 'VALIDATED'].includes(status) && b.val_id) out = await settle(db, id, String(b.val_id));
      else {
        const ref = db.doc(`payments/${id}`);
        const p = (await ref.get()).data();
        if (p && p.status === 'pending') await ref.update({ status: status === 'CANCELLED' ? 'cancelled' : 'failed' });
      }
    }
  } catch (e) {
    console.error('payReturn', id, e);
    out = 'review';
  }
  let page = '#/wallet';
  try {
    const p = id ? (await getFirestore().doc(`payments/${id}`).get()).data() : null;
    // an order goes back to the order list, or (no account) to its own confirmation page
    if (p && p.kind === 'order') {
      const code = p.col === 'guestOrders' ? ((await getFirestore().doc(`guestOrders/${p.orderId}`).get()).data() || {}).code : '';
      page = p.col === 'orders' ? '#/orders' : code ? `#/track/${code}` : '#/shop';
    }
  } catch (e) { console.error('payReturn page', e); }
  res.redirect(303, `${SITE}${page}?pay=${out}`);
});

// Paying for a book order straight through the gateway (also without an account): the wallet is not
// touched. The amount is the order's own total, which the database rules checked when it was made.
exports.startOrderPay = onCall({ region: REGION, maxInstances: 3 }, async (req) => {
  if (req.data && req.data.code) return trackPay(req);
  const col = String((req.data && req.data.col) || '');
  const orderId = String((req.data && req.data.id) || '');
  if (!['orders', 'guestOrders'].includes(col) || !/^[\w-]{5,60}$/.test(orderId)) throw new HttpsError('invalid-argument', 'অর্ডার পাওয়া যায়নি।');
  const db = getFirestore();
  const o = (await db.doc(`${col}/${orderId}`).get()).data();
  if (!o || o.payment !== 'advance' || o.status !== 'new') throw new HttpsError('failed-precondition', 'এই অর্ডারে অনলাইন পেমেন্ট করা যাবে না।');
  if (o.advOk) throw new HttpsError('already-exists', 'এই অর্ডারের টাকা আগেই পাওয়া গেছে।');
  if (col === 'orders' && (!req.auth || req.auth.uid !== o.uid)) throw new HttpsError('permission-denied', 'নিজের অ্যাকাউন্টে লগইন করো।');
  const amount = Math.round(Number(o.total));
  if (!(amount >= MIN && amount <= MAX)) throw new HttpsError('failed-precondition', 'এই অঙ্ক অনলাইনে নেওয়া যায় না।');
  const id = 'R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await db.doc(`payments/${id}`).set({ kind: 'order', col, orderId, uid: o.uid || '', amount, status: 'pending', at: Date.now() });
  const out = await openSession(await appCfg(db), await keys(db), id, amount, { name: o.name, phone: o.phone });
  if (out.status !== 'SUCCESS' || !out.GatewayPageURL) {
    console.error('SSLCommerz session failed', out.failedreason || out.status);
    throw new HttpsError('unavailable', 'পেমেন্ট পাতা খোলা গেল না। একটু পরে চেষ্টা করো।');
  }
  return { url: out.GatewayPageURL };
});

// marks the order as paid and, for an account, writes the two history lines (in and out: balance unchanged)
async function settleOrder(db, ref, id, v, cfg = {}) {
  return db.runTransaction(async (t) => {
    const p = (await t.get(ref)).data();
    if (p.status === 'paid') return 'ok';
    const oRef = db.doc(`${p.col}/${p.orderId}`);
    const o = (await t.get(oRef)).data();
    // the bonus goes to the buyer's account; a guest with no account yet gets it when one is opened with the order's number
    let bUid = p.uid || '';
    if (!bUid && o && /^01\d{9}$/.test(String(o.phone || ''))) bUid = ((await t.get(db.doc(`phones/${o.phone}`))).data() || {}).uid || '';
    const w = bUid ? (await t.get(db.doc(`wallets/${bUid}`))).data() || {} : {};
    const at = Date.now();
    const trx = String(v.bank_tran_id || v.val_id || '').slice(0, 30);
    const risky = String(v.risk_level) === '1';
    const ob = 0; // the online payment bonus of an order is taken off its price (onlineOff), never put in the app wallet
    if (o) t.update(oRef, risky ? { trx, payFrom: 'SSLCommerz (চেক দরকার)' } : { trx, payFrom: 'SSLCommerz', advOk: true, paidOnline: p.amount, paidAt: at, ...(o.payment === 'cod' && o.toCodAt ? { payment: 'advance', total: Number(p.amount) || o.toCodFrom || o.total } : {}), ...(ob ? { payBonus: ob, bonusWait: !bUid } : {}) });
    if (ob && bUid) {
      t.set(db.doc(`wallets/${bUid}`), { bonus: (w.bonus || 0) + ob, updatedAt: at }, { merge: true });
      t.set(db.doc(`walletTx/obonus_${id}`), { uid: bUid, amount: ob, kind: 'gift', note: bonusNote(cfg), by: 'SSLCommerz', balance: w.balance || 0, at: at + 2 });
      t.set(db.collection('notes').doc(), { to: bUid, title: 'বোনাস যোগ হয়েছে', body: `অনলাইন পেমেন্টের জন্য ${ob} টাকা বোনাস ওয়ালেটে যোগ হয়েছে।`, link: '#/wallet', read: false, at: at + 3 });
    }
    t.update(ref, { status: risky ? 'review' : 'paid', trx, paidAt: at });
    if (p.uid && !risky) {
      const balance = w.balance || 0;
      t.set(db.doc(`walletTx/${id}`), { uid: p.uid, amount: p.amount, kind: 'recharge', note: `সরাসরি পেমেন্ট · SSLCommerz · ${v.card_type || ''}`.trim(), by: 'SSLCommerz', direct: true, order: true, balance: balance + p.amount, at });
      t.set(db.doc(`walletTx/order_${p.orderId}`), { uid: p.uid, amount: -p.amount, kind: 'pay', note: `অর্ডার: ${(o && o.title) || ''}`, ref: `order_${p.orderId}`, balance, at: at + 1 });
      t.set(db.collection('notes').doc(), { to: p.uid, title: 'পেমেন্ট সফল', body: `${p.amount} টাকা পাওয়া গেছে। অর্ডার শিগগিরই পাঠানো হবে।`, link: '#/orders', read: false, at });
    }
    return risky ? 'review' : 'ok';
  });
}

// The buyer's own way out when an online payment did not go through (the order-track page, no account
// needed): the order number and the number's last 2 digits find the order; it can then be paid again, or
// taken as cash on delivery (the online discount goes back on the price, just as when the shop switches it).
// (reached through startOrderPay with { code, p2, act }, so it needs no function of its own)
async function trackPay(req) {
  const code = String((req.data && req.data.code) || '').toUpperCase();
  const p2 = String((req.data && req.data.p2) || '');
  const act = String((req.data && req.data.act) || 'info');
  if (!/^OA[A-Z0-9]{7}$/.test(code) || !/^\d{2}$/.test(p2) || !['info', 'cod', 'pay'].includes(act)) throw new HttpsError('invalid-argument', 'অর্ডার নম্বর আর মোবাইলের শেষ ২ অঙ্ক দাও।');
  const db = getFirestore();
  const t = (await db.doc(`track/${code}`).get()).data();
  if (!t || t.p2 !== p2) throw new HttpsError('not-found', 'এই নম্বর আর মোবাইল মিলল না।');
  const q = await db.collection('guestOrders').where('code', '==', code).limit(1).get();
  if (q.empty) return { unpaid: false };
  const ref = q.docs[0].ref; const o = q.docs[0].data();
  const unpaid = o.payment === 'advance' && !o.advOk && ['new', 'packed'].includes(o.status) && !o.cid;
  const off = Number(o.onlineOff) || 0;
  if (act === 'info') return { unpaid, total: Number(o.total) || 0, codTotal: (Number(o.total) || 0) + off };
  if (!unpaid) throw new HttpsError('failed-precondition', o.advOk ? 'এই অর্ডারের টাকা আগেই পাওয়া গেছে।' : 'এই অর্ডারে এটা আর করা যাবে না।');
  if (act === 'pay') return { id: ref.id };
  const total = (Number(o.total) || 0) + off;
  await ref.update({ payment: 'cod', total, onlineOff: 0, trx: '', payFrom: '', toCodBy: 'ক্রেতা নিজে (ট্র্যাক পাতা)', toCodAt: Date.now(), toCodFrom: Number(o.total) || 0 });
  await db.doc(`track/${code}`).update({ total });
  return { ok: true, total };
}
