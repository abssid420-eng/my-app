// "Forgot password" by SMS code (BulkSMSBD). The API key is kept in serverSecrets/bulksms, which the
// database rules let no browser read or write. Every send is limited, so nobody can drain the balance.
const crypto = require('crypto');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { logSms } = require('./smslog');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

const OPTS = { region: 'asia-south1', maxInstances: 3 };
const API = 'https://bulksmsbd.net/api';
const LIFE = 5 * 60000;   // a code works for 5 minutes
const GAP = 60000;        // one SMS a minute to the same number
const PER_NUMBER = 20;    // and at most 20 messages a day, payment messages included
const PER_DAY = 500;      // all numbers together (about 175 taka)
const TRIES = 5;

// the owner can word the two messages; {code} becomes the code
const DEFAULT_MSG = { signup: 'Your Orbit Academy OTP is {code}', reset: 'Your Orbit Academy OTP is {code}' };
const cleanMsg = (v, fallback) => {
  const m = String(v || '').replace(/\s+/g, ' ').trim();
  if (!m) return fallback;
  if (!m.includes('{code}') || m.length > 140) throw new HttpsError('invalid-argument', 'SMS-এর লেখায় {code} থাকতে হবে, আর ১৪০ অক্ষরের মধ্যে।');
  return m;
};
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10); // Bangladesh date
const hash = (code, salt) => crypto.createHash('sha256').update(salt + code).digest('hex');
const phoneOf = (v) => {
  const p = String(v || '').replace(/\D/g, '').replace(/^88/, '');
  if (!/^01[3-9]\d{8}$/.test(p)) throw new HttpsError('invalid-argument', 'সঠিক মোবাইল নম্বর দাও।');
  return p;
};
const WHY = { 1002: 'Sender ID ভুল', 1003: 'তথ্য অপুরো', 1007: 'SMS ব্যালেন্স নেই', 1011: 'API key ভুল', 1032: 'BulkSMSBD-তে সার্ভারের IP অনুমোদিত নয় (প্যানেলে IP whitelist বন্ধ করুন)' };

// the account behind a number: a student only, never staff
async function studentOf(db, phone) {
  const d = (await db.doc(`phones/${phone}`).get()).data();
  if (!d || !d.uid) throw new HttpsError('not-found', 'এই নম্বরে কোনো অ্যাকাউন্ট নেই।');
  if ((await db.doc(`admins/${d.uid}`).get()).exists) throw new HttpsError('permission-denied', 'এই অ্যাকাউন্টের পাসওয়ার্ড এভাবে বদলানো যায় না।');
  return d.uid;
}
async function keys(db) {
  const k = (await db.doc('serverSecrets/bulksms').get()).data();
  if (!k || !k.apiKey || !k.senderId) throw new HttpsError('failed-precondition', 'SMS ব্যবস্থা এখনো চালু হয়নি।');
  return k;
}

async function mineOnly(db, req, phone) {
  const uid = req.auth && req.auth.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'আগে লগইন করো।');
  if ((await studentOf(db, phone)) !== uid) throw new HttpsError('permission-denied', 'এটা তোমার অ্যাকাউন্টের নম্বর নয়।');
  return uid;
}

async function mustBeNew(db, phone) {
  if ((await db.doc(`phones/${phone}`).get()).exists) throw new HttpsError('already-exists', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে। "লগইন" থেকে ঢোকো।');
}

// checks the code; spend = it cannot be used again
async function useCode(db, phone, code, spend) {
  const ref = db.doc(`otp/${phone}`);
  const result = await db.runTransaction(async (t) => {
    const o = (await t.get(ref)).data();
    if (!o || !o.hash || Date.now() > o.exp) return 'old';
    if (o.tries >= TRIES) return 'many';
    if (hash(code, o.salt) !== o.hash) { t.update(ref, { tries: o.tries + 1 }); return 'wrong'; }
    if (spend) t.update(ref, { hash: '' });
    return 'ok';
  });
  if (result === 'old') throw new HttpsError('deadline-exceeded', 'কোডের সময় শেষ। নতুন কোড নাও।');
  if (result === 'many') throw new HttpsError('resource-exhausted', 'অনেকবার ভুল হয়েছে। নতুন কোড নাও।');
  if (result === 'wrong') throw new HttpsError('invalid-argument', 'কোড মেলেনি।');
}

exports.sendOtp = onCall(OPTS, async (req) => {
  const phone = phoneOf(req.data && req.data.phone);
  const db = getFirestore();
  if (!((await db.doc('config/app').get()).data() || {}).otpOn) throw new HttpsError('failed-precondition', 'SMS ব্যবস্থা এখন বন্ধ আছে।');
  const k = await keys(db);
  // a new account needs a number nobody uses; a forgotten password needs one with a student behind it;
  // checking one's own number (optional, from the profile) needs that number to be one's own
  if (req.data.verify) await mineOnly(db, req, phone);
  else if (req.data.signup) await mustBeNew(db, phone);
  else await studentOf(db, phone);
  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(8).toString('hex');
  const ref = db.doc(`otp/${phone}`);
  const total = db.doc(`otpStats/${today()}`);
  // count first, send after: two quick taps cannot both pass the limits
  await db.runTransaction(async (t) => {
    const o = (await t.get(ref)).data() || {};
    const all = ((await t.get(total)).data() || {}).n || 0;
    const now = Date.now();
    if (o.sentAt && now - o.sentAt < GAP) throw new HttpsError('resource-exhausted', 'এক মিনিট পরে আবার চেষ্টা করো।');
    const n = o.day === today() ? o.n || 0 : 0;
    const msgs = db.doc(`smsStats/${today()}`);
    const m = (await t.get(msgs)).data() || { n: 0, to: {} };
    const mine = (m.to || {})[phone] || 0;
    if (mine >= PER_NUMBER) throw new HttpsError('resource-exhausted', 'আজ আর SMS পাঠানো যাবে না। 01940397703 নম্বরে WhatsApp করো।');
    if (n >= PER_NUMBER) throw new HttpsError('resource-exhausted', 'আজ আর কোড পাঠানো যাবে না। 01940397703 নম্বরে WhatsApp করো।');
    if (all >= PER_DAY) throw new HttpsError('resource-exhausted', 'এখন কোড পাঠানো যাচ্ছে না। 01940397703 নম্বরে WhatsApp করো।');
    t.set(ref, { hash: hash(code, salt), salt, exp: now + LIFE, tries: 0, sentAt: now, day: today(), n: n + 1 });
    t.set(total, { n: all + 1 });
    t.set(msgs, { n: m.n || 0, to: { ...(m.to || {}), [phone]: mine + 1 } });
  });
  const body = new URLSearchParams({ api_key: k.apiKey, type: 'text', number: `88${phone}`, senderid: k.senderId, message: String((req.data.signup ? k.msgSignup : k.msgReset) || DEFAULT_MSG.reset).split('{code}').join(code) });
  const out = await fetch(`${API}/smsapi`, { method: 'POST', body }).then((r) => r.json()).catch(() => ({}));
  // the log keeps the message with its code hidden
  await logSms(db, phone, req.data.signup ? 'signup' : 'reset', Number(out.response_code) === 202, '', String((req.data.signup ? k.msgSignup : k.msgReset) || DEFAULT_MSG.reset).split('{code}').join('••••'), Number(out.response_code) === 202 ? {} : { code: String(out.response_code || 'net'), err: String(out.error_message || 'no answer').slice(0, 120) });
  if (Number(out.response_code) !== 202) {
    console.error('SMS failed', out.response_code, out.error_message);
    throw new HttpsError('unavailable', 'কোড পাঠানো গেল না। একটু পরে চেষ্টা করো।');
  }
  return { ok: true };
});

exports.resetWithOtp = onCall(OPTS, async (req) => {
  const phone = phoneOf(req.data && req.data.phone);
  const code = String((req.data && req.data.code) || '').trim();
  const password = String((req.data && req.data.password) || '');
  // an empty password only checks the code (step 2 of the form); the code stays usable
  if (password && (password.length < 6 || password.length > 64)) throw new HttpsError('invalid-argument', 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দাও।');
  const db = getFirestore();
  const uid = await studentOf(db, phone);
  await useCode(db, phone, code, !!password); // an empty password keeps the code usable
  if (!password) return { ok: true };
  await getAuth().updateUser(uid, { password });
  await getAuth().revokeRefreshTokens(uid);
  return { ok: true };
});

// the owner saves the API key and sender ID (the key is never sent back)
exports.smsKeys = onCall({ region: 'asia-south1', maxInstances: 1 }, async (req) => {
  const uid = req.auth && req.auth.uid;
  const db = getFirestore();
  const me = uid ? await db.doc(`admins/${uid}`).get() : null;
  if (!me || !me.exists || me.data().role === 'teacher') throw new HttpsError('permission-denied', 'শুধু মালিক এটা করতে পারবেন।');
  const ref = db.doc('serverSecrets/bulksms');
  const old = (await ref.get()).data() || {};
  const save = req.data && req.data.save;
  let balance = null;
  if (save) {
    const k = { apiKey: String(save.apiKey || '').trim() || old.apiKey || '', senderId: String(save.senderId || '').trim(), msgSignup: cleanMsg(save.msgSignup, DEFAULT_MSG.signup), msgReset: cleanMsg(save.msgReset, DEFAULT_MSG.reset) };
    if (!k.apiKey || !k.senderId || k.apiKey.length > 200 || k.senderId.length > 30) throw new HttpsError('invalid-argument', 'API key আর Sender ID দুটোই দিন।');
    const out = await fetch(`${API}/getBalanceApi?api_key=${encodeURIComponent(k.apiKey)}`).then((r) => r.json()).catch(() => ({}));
    if (out.balance === undefined) throw new HttpsError('invalid-argument', `BulkSMSBD মানেনি: ${WHY[out.response_code] || out.error_message || 'API key মিলছে না'}`);
    balance = out.balance;
    await ref.set({ ...k, at: Date.now(), by: uid });
    await db.doc('config/app').set({ otpOn: !!save.on, otpSignup: !!save.signup, otpLogin: false, txSms: !!save.tx }, { merge: true });
  }
  if (balance === null && old.apiKey && !save) {
    const out = await fetch(`${API}/getBalanceApi?api_key=${encodeURIComponent(old.apiKey)}`).then((r) => r.json()).catch(() => ({}));
    balance = out.balance === undefined ? null : out.balance;
  }
  const k = (await ref.get()).data() || {};
  const cfg = (await db.doc('config/app').get()).data() || {};
  return { senderId: k.senderId || '', hasKey: !!k.apiKey, on: !!cfg.otpOn, signup: !!cfg.otpSignup, tx: !!cfg.txSms, balance, msgSignup: k.msgSignup || DEFAULT_MSG.signup, msgReset: k.msgReset || DEFAULT_MSG.reset };
});

// the code typed on the sign-up form, before the account is made
exports.checkSignupOtp = onCall(OPTS, async (req) => {
  const phone = phoneOf(req.data && req.data.phone);
  const db = getFirestore();
  // verify: the student proves their own number later; phoneOk/{uid} records it (no browser may write it)
  if (req.data && req.data.verify) {
    const uid = await mineOnly(db, req, phone);
    await useCode(db, phone, String(req.data.code || '').trim(), true);
    await db.doc(`phoneOk/${uid}`).set({ phone, at: Date.now() });
    return { ok: true };
  }
  await mustBeNew(db, phone);
  await useCode(db, phone, String((req.data && req.data.code) || '').trim(), true);
  return { ok: true };
});
