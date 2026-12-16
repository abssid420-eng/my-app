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
  await db.doc(`payments/${id}`).set({ uid, amount, status: 'pending', at: Date.now() });
  const out = await openSession(cfg, await keys(db), id, amount, u);
  if (out.status !== 'SUCCESS' || !out.GatewayPageURL) {
    console.error('SSLCommerz session failed', out.failedreason || out.status);
    throw new HttpsError('unavailable', 'পেমেন্ট পাতা খোলা গেল না। একটু পরে চেষ্টা করো।');
  }
  return { url: out.GatewayPageURL };
});

// Add the money once. Returns 'ok', 'review' or 'fail'.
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
      t.set(db.doc(`topups/${id}`), { uid: p.uid, name: u.name || '', phone: u.phone || '', amount: p.amount, way: 'SSLCommerz (যাচাই দরকার)', trx, status: 'open', at });
      t.update(ref, { status: 'review', trx });
      return 'review';
    }
    const w = { balance: 0, planUntil: 0, plan: '', free: [], joined: {}, lastJoin: '', paid: {}, lastPaid: '', ...old };
    w.balance += p.amount;
    w.updatedAt = at;
    const note = `SSLCommerz · ${v.card_type || ''}`.trim();
    t.set(db.doc(`walletTx/${id}`), { uid: p.uid, amount: p.amount, kind: 'recharge', note, by: 'SSLCommerz', balance: w.balance, at });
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
  res.redirect(303, `${SITE}#/wallet?pay=${out}`);
});
