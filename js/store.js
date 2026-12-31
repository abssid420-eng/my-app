// Data layer. Uses Firebase when js/config.js has a config, otherwise a DEMO store
// that keeps everything in this browser (IndexedDB + localStorage).
import { firebaseConfig, APPCHECK_SITE_KEY, APPCHECK_HOSTS } from './config.js';
import { defaultCurriculum } from './curriculum.js';
import { normalizePhone } from './phone.js';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const PART_LIMIT = 700000; // characters of JSON per Firestore document (limit is 1 MiB)

let impl = null;

export async function initStore() {
  if (impl) return impl;
  // ?demo in the address runs the browser-only demo store (for testing without touching real data)
  const demo = new URLSearchParams(location.search).has('demo');
  impl = firebaseConfig && !demo ? await firebaseStore() : await localStore();
  return impl;
}
export const store = () => impl;

// ---------------- shared helpers ----------------
// Bangladeshi books write cosec, not csc (LaTeX \\csc prints "csc"). Every saved chapter gets cosec:
// letters c-s-c in MathML (not "s cos"), a whole <mi>csc</mi>, or the plain word csc. CsCl stays.
export function cosecFix(t) {
  if (typeof t !== 'string' || !/c(<[^>]+>)*s(<[^>]+>)*c/.test(t)) return t;
  let s = t.replace(/<mi([^>]*)>c<\/mi><mi([^>]*)>s<\/mi><mi([^>]*)>c<\/mi>(?!<mi[^>]*>o<\/mi>)/g, (m, a, b, c) => `<mi${a}>c</mi><mi${a}>o</mi><mi${b}>s</mi><mi${b}>e</mi><mi${c}>c</mi>`);
  s = s.replace(/<mi([^>]*)>csc<\/mi>/g, (m, a) => `<mi${a}>cosec</mi>`);
  return s.replace(/(^|>)([^<]*)/g, (m, g, txt) => g + txt.replace(/\\csc(?![A-Za-z])/g, '\\operatorname{cosec}').replace(/(?<![A-Za-z\\])csc(?![A-Za-z])/g, 'cosec'));
}
const cosecQ = (q) => { const x = { ...q }; for (const f of ['stim', 'stem', 'expl', 'topic']) x[f] = cosecFix(x[f]); if (Array.isArray(x.opts)) x.opts = x.opts.map(cosecFix); for (const f of Object.keys(x)) if (x[f] === undefined && !(f in q)) delete x[f]; return x; };
function splitParts(questions) {
  const parts = [];
  let cur = [];
  let size = 2;
  for (const q of questions) {
    const s = JSON.stringify(q).length + 1;
    if (cur.length && size + s > PART_LIMIT) {
      parts.push(cur);
      cur = [];
      size = 2;
    }
    cur.push(q);
    size += s;
  }
  if (cur.length) parts.push(cur);
  return parts;
}

// Bangladeshi mobile number -> 01XXXXXXXXX, or null if it isn't one.
export { normalizePhone };
export const looksLikePhone = (s) => /^[+০-৯0-9\s\-()]{10,}$/.test(String(s || '').trim());

const PHONE_TAKEN = 'এই মোবাইল নম্বর অন্য একটি অ্যাকাউন্টে ব্যবহার হচ্ছে। অন্য নম্বর দাও, অথবা ওই অ্যাকাউন্টে লগইন করো।';

// ArrayBuffer <-> base64, in pieces so big files don't overflow the call stack
function bufToB64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64ToBuf(b64) {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes.buffer;
}

// What students see about a chapter before opening it.
function indexEntry(meta) {
  return { count: meta.count, topics: meta.topics || [], updatedAt: meta.updatedAt, videos: meta.videos || [], solveVids: meta.solveVids || 0 };
}

function friendlyAuthError(e) {
  const code = (e && e.code) || '';
  const map = {
    'auth/invalid-email': 'ইমেইল ঠিকানাটি সঠিক নয়।',
    'auth/user-not-found': 'এই ইমেইলে কোনো অ্যাকাউন্ট নেই।',
    'auth/wrong-password': 'পাসওয়ার্ড ভুল।',
    'auth/invalid-credential': 'ইমেইল বা পাসওয়ার্ড ভুল। Google দিয়ে অ্যাকাউন্ট খুলে থাকলে Google বোতাম দিয়ে ঢুকে পাসওয়ার্ড বানিয়ে নিন।',
    'auth/requires-recent-login': 'নিরাপত্তার জন্য একবার লগআউট করে আবার ঢুকুন, তারপর চেষ্টা করুন।',
    'auth/provider-already-linked': 'এই অ্যাকাউন্টে আগে থেকেই পাসওয়ার্ড আছে।',
    'auth/email-already-in-use': 'এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। লগইন করুন।',
    'auth/weak-password': 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
    'auth/too-many-requests': 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    'auth/network-request-failed': 'ইন্টারনেট সংযোগ নেই।',
    'auth/popup-closed-by-user': 'লগইন উইন্ডো বন্ধ করা হয়েছে।',
  };
  const err = new Error(map[code] || (e && e.message) || 'কিছু একটা সমস্যা হয়েছে।');
  err.code = code;
  return err;
}

// ---------------- wallet, the same rules for both stores ----------------
export const DAY = 86400000;
export const blankWallet = () => ({ balance: 0, planUntil: 0, plan: '', free: [], joined: {}, lastJoin: '', paid: {}, lastPaid: '', updatedAt: 0 });
// money in a wallet is of two kinds: balance = paid in by the student (buys anything), and
// bonus = gifts, rewards, cashback (only digital things: plans, courses, campaigns — never books)
export const BONUS_KINDS = ['reward', 'cashback', 'refer', 'gift', 'code'];
export const spendable = (w) => ((w && w.balance) || 0) + ((w && w.bonus) || 0);
const cleanWallet = (w) => ({ ...blankWallet(), ...(w || {}), free: [...((w && w.free) || [])], joined: { ...((w && w.joined) || {}) }, paid: { ...((w && w.paid) || {}) } });
const NO_MONEY = 'ওয়ালেটে যথেষ্ট টাকা নেই। আগে রিচার্জ করো।';
const PLAN_ONLY = 'ওয়ালেটের টাকা দিয়ে শুধু অ্যাপের সাবস্ক্রিপশন কেনা যায়। কোর্স, বই বা অন্য কিছুর জন্য বিকাশ/নগদে সরাসরি পেমেন্ট করো।';
const BONUS_ONLY = 'গিফট/বোনাস টাকা শুধু কোর্স আর প্ল্যানে খরচ করা যায় — বই কিনতে রিচার্জের টাকা লাগবে।';
const ALREADY_PAID = 'এটার টাকা আগেই যোগ হয়ে গেছে — আবার যোগ করা হয়নি।';
// a book's gift code: either days of the full plan or money in the wallet (the database checks the same)
const CODE_BAD = 'কোডটি সঠিক নয় — বইয়ের ভেতরের কার্ড দেখে আবার লেখো।';
const CODE_USED = 'এই কোড আগেই ব্যবহার করা হয়েছে।';
// why a code cannot be used by this account, or nothing. owns(phone) = the number is this account's
async function codeRefusal(d, t, owns) {
  if (d.used) return d.auto ? 'এই কোডের দিন তোমার অ্যাকাউন্টে আগেই যোগ হয়েছে — কোড আর লাগবে না।' : CODE_USED;
  if (d.expires > 0 && t > d.expires) return 'এই কোডের মেয়াদ শেষ হয়ে গেছে।';
  if (d.bound && !d.phone) return 'এই কার্ডটি এখনো চালু হয়নি — আমাদের জানাও।';
  if (d.phone && !(await owns(d.phone))) return `এই কোডটি ${d.phone.slice(0, 3)}XXXXXX${d.phone.slice(-2)} নম্বরের জন্য — ঐ মোবাইল নম্বরের অ্যাকাউন্টে বসাও।`;
  return '';
}
const codePatch = (w, d, code, t) => (d.r === 'course'
  ? { paid: { ...w.paid, [`course_${d.cid}`]: t }, lastPaid: `course_${d.cid}`, lastCode: code, updatedAt: t }
  : d.r === 'money'
  ? { bonus: (w.bonus || 0) + d.amount, lastCode: code, updatedAt: t }
  : { planUntil: Math.max(w.planUntil || 0, t) + d.days * DAY, plan: w.planUntil > t && w.plan ? w.plan : 'monthly', lastCode: code, updatedAt: t });
let creditQueue = Promise.resolve(); // demo store: credits run one after another
// an id from a bKash/Nagad TrxID, so the same payment can never be added twice
export const trxKey = (trx) => String(trx || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// What a student's own action does to the wallet: { w, tx } (tx = null when no money moves).
// op: { kind: 'free', ck, limit } | { kind: 'plan', plan, price, days, note } | { kind: 'join', ev, price, note }
function applySpend(old, op, t) {
  const w = cleanWallet(old);
  if (op.kind === 'free') {
    if (w.free.includes(op.ck)) return { w, tx: null, same: true };
    if (w.free.length >= op.limit) throw new Error('ফ্রি অধ্যায় শেষ। সাবস্ক্রিপশন নাও।');
    w.free.push(op.ck);
    w.updatedAt = t;
    return { w, tx: null };
  }
  if (op.kind === 'join' && w.joined[op.ev]) return { w, tx: null, same: true };
  // a course, an order or a class: paid once, under its own name ("course_ID", "order_ID", "booking_ID")
  if (op.kind === 'pay' && w.paid[op.ref]) return { w, tx: null, same: true };
  const price = Math.max(0, Math.round(op.price || 0));
  // the wallet's own money (and its gift money) buys only a plan of the app; anything else is paid with the
  // money that has just come straight through the gateway for it ("direct", added by the server)
  const digital = op.kind === 'plan';
  if (!digital && price > 0 && (!op.direct || price > (w.direct || 0))) throw new Error(PLAN_ONLY);
  if (price > (digital ? spendable(w) : w.balance)) throw new Error(NO_MONEY);
  if (!digital) w.direct = (w.direct || 0) - price;
  // a gift is used first, so the student's own money stays for what only it can buy
  // (not when the price was just paid through the gateway: then the gift stays for later)
  const gift = digital && !op.direct ? Math.min(w.bonus || 0, price) : 0;
  if (gift) w.bonus -= gift;
  w.balance -= price - gift;
  if (op.kind === 'plan') { w.planUntil = Math.max(w.planUntil || 0, t) + op.days * DAY; w.plan = op.plan; if (w.direct) w.direct = Math.min(w.direct, w.balance); }
  if (op.kind === 'join') { w.joined[op.ev] = t; w.lastJoin = op.ev; }
  if (op.kind === 'pay') { w.paid[op.ref] = t; w.lastPaid = op.ref; if (op.coupon) w.lastCoupon = op.coupon; }
  // free days of the app that come with a paid course (the database checks the number)
  if (op.kind === 'pay' && price > 0 && op.subDays > 0) { w.plan = w.planUntil > t && w.plan ? w.plan : 'monthly'; w.planUntil = Math.max(w.planUntil || 0, t) + op.subDays * DAY; }
  w.updatedAt = t;
  return { w, tx: price || op.kind === 'join' || op.kind === 'pay' ? { amount: -price, kind: op.kind, note: op.note || '', ref: op.ev || op.plan || op.ref || '', balance: w.balance } : null };
}
// Money the owner adds or takes back (recharge, prize, refund, correction).
function applyCredit(old, amount, t, kind, txId = '') {
  const w = cleanWallet(old);
  const a = Math.round(amount);
  if (BONUS_KINDS.includes(kind) && a > 0) w.bonus = (w.bonus || 0) + a;
  else {
    if (w.balance + a < 0) throw new Error('ব্যালেন্স শূন্যের নিচে যাবে না।');
    w.balance += a;
  }
  if (txId.startsWith('rgift_')) w.rechargeGift = true;
  w.updatedAt = t;
  return w;
}

// ---------------- download cache ----------------
// Things students download again and again (a chapter's questions, the shop list with covers, book
// preview pages) are kept in the browser. They are fetched again only when they have changed, which
// cuts the data Firebase sends (the part of the bill that grows fastest).
function cacheDb() {
  return new Promise((resolve) => {
    try {
      const r = indexedDB.open('orbit-cache', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
function makeCache() {
  const dbp = cacheDb();
  const run = (mode, fn) => dbp.then((cdb) => new Promise((res) => {
    if (!cdb) return res(undefined);
    try { const t = fn(cdb.transaction('kv', mode).objectStore('kv')); t.onsuccess = () => res(t.result); t.onerror = () => res(undefined); } catch { res(undefined); }
  }));
  return {
    get: (k) => run('readonly', (st) => st.get(k)),
    put: (k, v) => run('readwrite', (st) => st.put(v, k)),
  };
}

// ---------------- Firebase ----------------
async function firebaseStore() {
  const [appM, authM, fsM] = await Promise.all([
    import(FB + 'firebase-app.js'),
    import(FB + 'firebase-auth.js'),
    import(FB + 'firebase-firestore.js'),
  ]);
  const app = appM.initializeApp(firebaseConfig);
  // App Check in the background: a slow or blocked reCAPTCHA must never hold up the app
  // (its reCAPTCHA file is big, so it starts a little after the first screen is up, not in competition with it)
  if (APPCHECK_SITE_KEY && APPCHECK_HOSTS.includes(location.hostname)) {
    const startAppCheck = () => { if (window.__orbitAppCheck) return; window.__orbitAppCheck = 1; /* only once per page: a second start breaks reCAPTCHA */ return import(FB + 'firebase-app-check.js').then((ac) => ac.initializeAppCheck(app, { provider: new ac.ReCaptchaEnterpriseProvider(APPCHECK_SITE_KEY), isTokenAutoRefreshEnabled: true })).catch(() => {}); };
    const later = () => setTimeout(startAppCheck, 6000);
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
  }
  const auth = authM.getAuth(app);
  let db;
  try {
    db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }) });
  } catch {
    db = fsM.getFirestore(app);
  }
  const { doc, getDoc, setDoc, deleteDoc, collection, getDocs, addDoc, query, where, updateDoc, serverTimestamp, writeBatch, deleteField, limit } = fsM;
  const now = () => Date.now();
  const cache = makeCache();
  // collections whose lists students keep a copy of; any change by staff bumps stamps/{col}
  const CACHED = new Set(['products', 'productPages', 'courses']);
  const stamp = async (col) => { if (CACHED.has(col)) { try { await setDoc(doc(db, 'stamps', col), { v: now() }); } catch { /* not staff: nothing to stamp */ } } };

  let adminCache = null;

  const s = {
    mode: 'firebase',
    // ----- auth -----
    onAuth(cb) {
      return authM.onAuthStateChanged(auth, (u) => {
        adminCache = null;
        cb(u ? { uid: u.uid, email: u.email, name: u.displayName || '' } : null);
      });
    },
    async signUp(name, email, pass) {
      try {
        const cred = await authM.createUserWithEmailAndPassword(auth, email, pass);
        if (name) await authM.updateProfile(cred.user, { displayName: name });
        return { uid: cred.user.uid, email, name };
      } catch (e) { throw friendlyAuthError(e); }
    },
    async signIn(email, pass) {
      try { await authM.signInWithEmailAndPassword(auth, email, pass); } catch (e) { throw friendlyAuthError(e); }
    },
    async signInGoogle() {
      const provider = new authM.GoogleAuthProvider();
      try { await authM.signInWithPopup(auth, provider); }
      catch (e) {
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
          await authM.signInWithRedirect(auth, provider);
          return;
        }
        throw friendlyAuthError(e);
      }
    },
    async resetPassword(email) {
      try { await authM.sendPasswordResetEmail(auth, email); } catch (e) { throw friendlyAuthError(e); }
    },
    // how this account can log in: 'password', 'google.com'
    async loginMethods() { return ((auth.currentUser && auth.currentUser.providerData) || []).map((p) => p.providerId); },
    // a Google account gets a password too (Google may ask to sign in once more first)
    async makePassword(pass) {
      const u = auth.currentUser;
      const cred = authM.EmailAuthProvider.credential(u.email, pass);
      try { await authM.linkWithCredential(u, cred); } catch (e) {
        if (!e || e.code !== 'auth/requires-recent-login') throw friendlyAuthError(e);
        try { await authM.reauthenticateWithPopup(u, new authM.GoogleAuthProvider()); await authM.linkWithCredential(u, cred); } catch (e2) { throw friendlyAuthError(e2); }
      }
    },
    async changePassword(old, pass) {
      const u = auth.currentUser;
      try { await authM.reauthenticateWithCredential(u, authM.EmailAuthProvider.credential(u.email, old)); await authM.updatePassword(u, pass); } catch (e) { throw friendlyAuthError(e); }
    },
    // phones/{01XXXXXXXXX} = { uid, email }: one number, one account
    async emailForPhone(phone) {
      const d = await getDoc(doc(db, 'phones', phone));
      return d.exists() ? d.data().email : null;
    },
    async claimPhone(uid, phone, email, oldPhone) {
      const ref = doc(db, 'phones', phone);
      const d = await getDoc(ref);
      if (d.exists() && d.data().uid !== uid) throw new Error(PHONE_TAKEN);
      try { await setDoc(ref, { uid, email, at: now() }); } catch { throw new Error(PHONE_TAKEN); }
      if (oldPhone && oldPhone !== phone) { try { await deleteDoc(doc(db, 'phones', oldPhone)); } catch { /* already gone */ } }
      await setDoc(doc(db, 'users', uid), { phone }, { merge: true });
    },
    async signOut() { await authM.signOut(auth); },
    // the owner's payment settings (functions/pay.js); the saved password never comes back
    async payKeys(data) {
      const fn = await import(FB + 'firebase-functions.js');
      try { return (await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), 'payKeys')(data)).data; }
      catch (e) { throw new Error(e && e.message && !/^(internal|not-found)$/i.test(e.message) ? e.message : 'সেভ করা যায়নি।'); }
    },
    // SMS code for a forgotten password (functions/otp.js)
    async otpCall(name, data) {
      const fn = await import(FB + 'firebase-functions.js');
      try { return (await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), name)(data)).data; }
      catch (e) { throw new Error(e && e.message && !/^(internal|not-found)$/i.test(e.message) ? e.message : 'এখন করা যাচ্ছে না, একটু পরে চেষ্টা করো।'); }
    },
    sendOtp(phone, signup = false, verify = false) { return this.otpCall('sendOtp', { phone, signup, verify }); },
    checkSignupOtp(phone, code, verify = false) { return this.otpCall('checkSignupOtp', { phone, code, verify }); },
    resetWithOtp(phone, code, password) { return this.otpCall('resetWithOtp', { phone, code, password }); },
    smsKeys(data) { return this.otpCall('smsKeys', data); },
    smsReport(days) { return this.otpCall('smsReport', { days }); },
    smsResend(ids) { return this.otpCall('smsReport', { resend: ids }); },
    // opens an SSLCommerz payment page for a wallet recharge (functions/pay.js)
    async engage(data) {
      const fn = await import(FB + 'firebase-functions.js');
      try { return (await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), 'engage')(data)).data; }
      catch (e) { throw new Error(e && e.message && !/^(internal|not-found)$/i.test(e.message) ? e.message : 'পয়েন্ট আনা গেল না।'); }
    },
    async battle(data) {
      const fn = await import(FB + 'firebase-functions.js');
      try { return (await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), 'battle')(data)).data; }
      catch (e) {
        // the server's English for the English site (functions/friends.js sends details.en)
        if (localStorage.getItem('orbit-lang') === 'en' && e && e.details && e.details.en) throw new Error(e.details.en);
        throw new Error(e && e.message && !/^(internal|not-found)$/i.test(e.message) ? e.message : 'এখন খেলা যাচ্ছে না, একটু পরে চেষ্টা করো।');
      }
    },
    async weekly(data) {
      const fn = await import(FB + 'firebase-functions.js');
      try { return (await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), 'weekly')(data)).data; }
      catch (e) { throw new Error(e && e.message && !/^(internal|not-found)$/i.test(e.message) ? e.message : 'পরীক্ষা আনা গেল না।'); }
    },
    async verifyExam(data) {
      const fn = await import(FB + 'firebase-functions.js');
      return (await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), 'verifyExam')(data)).data;
    },
    async startOrderPay(col, id) {
      const fn = await import(FB + 'firebase-functions.js');
      try { return (await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), 'startOrderPay')({ col, id })).data.url; }
      catch (e) { throw new Error(e && e.message && !/^(internal|not-found)$/i.test(e.message) ? e.message : 'পেমেন্ট পাতা খোলা গেল না।'); }
    },
    async startRecharge(amount, direct = false) {
      const fn = await import(FB + 'firebase-functions.js');
      try { return (await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), 'startRecharge')({ amount, direct })).data.url; }
      catch (e) { throw new Error(e && e.message && !/^(internal|not-found)$/i.test(e.message) ? e.message : 'পেমেন্ট পাতা খোলা গেল না।'); }
    },
    // this phone's push address, saved through a server function
    async savePushToken(vapidKey, serviceWorkerRegistration) {
      const [msg, fn] = await Promise.all([import(FB + 'firebase-messaging.js'), import(FB + 'firebase-functions.js')]);
      const token = await msg.getToken(msg.getMessaging(app), { vapidKey, serviceWorkerRegistration });
      if (!token) throw new Error('নোটিফিকেশন চালু করা যায়নি।');
      await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), 'savePushToken')({ token });
    },
    // server function (functions/index.js): the owner gives a student a new password
    async setStudentPassword(uid, password) {
      const fn = await import(FB + 'firebase-functions.js');
      try { await fn.httpsCallable(fn.getFunctions(app, 'asia-south1'), 'setStudentPassword')({ uid, password }); }
      catch (e) { throw new Error(e && e.message && !/^(internal|not-found)$/i.test(e.message) ? e.message : 'পাসওয়ার্ড বদলানো যায়নি। সার্ভার ফাংশন এখনো চালু হয়নি কি না দেখুন।'); }
    },
    // Returns 'owner', 'teacher' or null.
    async isAdmin(user) {
      if (!user) return null;
      if (adminCache !== null) return adminCache;
      try {
        const d = await getDoc(doc(db, 'admins', user.uid));
        adminCache = d.exists() ? (d.data().role === 'teacher' ? 'teacher' : 'owner') : null;
      } catch { adminCache = null; }
      return adminCache;
    },
    async listStaff() {
      const snap = await getDocs(collection(db, 'admins'));
      const out = [];
      snap.forEach((d) => out.push({ uid: d.id, ...d.data() }));
      return out;
    },
    async addTeacher(uid, name) { await setDoc(doc(db, 'admins', uid), { role: 'teacher', name, addedAt: now() }); },
    async removeTeacher(uid) { await deleteDoc(doc(db, 'admins', uid)); },
    // a new login for a teacher/staff member, made by the owner. A second, separate Firebase app
    // does it, so the owner stays logged in.
    async createStaffAccount(email, pass, name) {
      const sec = appM.initializeApp(firebaseConfig, 'staff-' + now());
      const sa = authM.getAuth(sec);
      try {
        const cred = await authM.createUserWithEmailAndPassword(sa, email, pass);
        if (name) await authM.updateProfile(cred.user, { displayName: name });
        return cred.user.uid;
      } catch (e) { throw friendlyAuthError(e); }
      finally { try { await authM.signOut(sa); await appM.deleteApp(sec); } catch { /* ignore */ } }
    },
    async setStaff(uid, data) { await setDoc(doc(db, 'admins', uid), { ...data, updatedAt: now() }, { merge: true }); },
    async getStaff(uid) { const d = await getDoc(doc(db, 'admins', uid)); return d.exists() ? { uid, ...d.data() } : null; },

    // ----- curriculum & settings -----
    async getCurriculum() {
      try {
        const d = await getDoc(doc(db, 'config', 'curriculum'));
        if (d.exists() && d.data().json) return JSON.parse(d.data().json);
      } catch { /* fall back */ }
      return defaultCurriculum();
    },
    async saveCurriculum(cur) {
      await setDoc(doc(db, 'config', 'curriculum'), { json: JSON.stringify(cur), updatedAt: now() });
    },
    async getAppSettings() {
      try {
        const d = await getDoc(doc(db, 'config', 'app'));
        return d.exists() ? d.data() : {};
      } catch { return {}; }
    },
    async saveAppSettings(v) { await setDoc(doc(db, 'config', 'app'), v, { merge: true }); },

    // ----- chapters -----
    async getIndex() {
      const d = await getDoc(doc(db, 'index', 'main'));
      return d.exists() ? d.data().chapters || {} : {};
    },
    async getAllChapterMeta() {
      const snap = await getDocs(collection(db, 'chapters'));
      const out = {};
      snap.forEach((d) => { out[d.id] = d.data(); });
      return out;
    },
    async getQuestions(key) {
      const meta = await getDoc(doc(db, 'chapters', key));
      if (!meta.exists()) return [];
      const n = meta.data().parts || 0;
      // the saved copy is used only while the chapter is unchanged (same time stamp, parts and count)
      const ver = `${meta.data().updatedAt || 0}:${n}:${meta.data().count || 0}`;
      const saved = await cache.get('q:' + key);
      if (saved && saved.v === ver && Array.isArray(saved.items)) return saved.items;
      const all = [];
      for (let i = 0; i < n; i++) {
        const p = await getDoc(doc(db, 'chapters', key, 'parts', String(i)));
        if (p.exists()) all.push(...JSON.parse(p.data().json));
      }
      cache.put('q:' + key, { v: ver, items: all, at: now() });
      return all;
    },
    async saveChapter(key, info, questions) {
      questions = questions.map(cosecQ);
      const parts = splitParts(questions);
      const old = await getDoc(doc(db, 'chapters', key));
      const oldParts = old.exists() ? old.data().parts || 0 : 0;
      for (let i = 0; i < parts.length; i++) {
        await setDoc(doc(db, 'chapters', key, 'parts', String(i)), { json: JSON.stringify(parts[i]) });
      }
      for (let i = parts.length; i < oldParts; i++) await deleteDoc(doc(db, 'chapters', key, 'parts', String(i)));
      const meta = { ...info, count: questions.length, parts: parts.length, solveVids: questions.filter((q) => q.vid).length, updatedAt: now() };
      if (old.exists() && old.data().videos && !meta.videos) meta.videos = old.data().videos;
      await setDoc(doc(db, 'chapters', key), meta);
      await s._syncIndex(key, meta);
      return meta;
    },
    async setPublished(key, published) {
      await updateDoc(doc(db, 'chapters', key), { published, updatedAt: now() });
      const d = await getDoc(doc(db, 'chapters', key));
      await s._syncIndex(key, d.data());
    },
    async setChapterVideos(key, videos) {
      await updateDoc(doc(db, 'chapters', key), { videos, updatedAt: now() });
      const d = await getDoc(doc(db, 'chapters', key));
      await s._syncIndex(key, d.data());
    },
    async deleteChapter(key) {
      const d = await getDoc(doc(db, 'chapters', key));
      const n = d.exists() ? d.data().parts || 0 : 0;
      for (let i = 0; i < n; i++) await deleteDoc(doc(db, 'chapters', key, 'parts', String(i)));
      await deleteDoc(doc(db, 'chapters', key));
      await setDoc(doc(db, 'index', 'main'), { chapters: { [key]: deleteField() } }, { merge: true });
    },
    async _syncIndex(key, meta) {
      if (meta && meta.published && meta.count > 0) {
        await setDoc(doc(db, 'index', 'main'), {
          chapters: { [key]: indexEntry(meta) },
        }, { merge: true });
      } else {
        await setDoc(doc(db, 'index', 'main'), { chapters: { [key]: deleteField() } }, { merge: true });
      }
    },

    // ----- student data -----
    async getProfile(uid) {
      const d = await getDoc(doc(db, 'users', uid));
      return d.exists() ? d.data() : null;
    },
    async saveProfile(uid, data) { await setDoc(doc(db, 'users', uid), data, { merge: true }); },
    async getProgress(uid) {
      const d = await getDoc(doc(db, 'progress', uid));
      return d.exists() && d.data().json ? JSON.parse(d.data().json) : null;
    },
    async saveProgress(uid, prog) {
      await setDoc(doc(db, 'progress', uid), { json: JSON.stringify(prog), updatedAt: now() });
    },
    async listStudents() {
      const snap = await getDocs(query(collection(db, 'users'), limit(1000)));
      const out = [];
      snap.forEach((d) => out.push({ uid: d.id, ...d.data() }));
      return out;
    },
    // a teacher looks a student up by mobile number or student ID (OA-XXXXXX) — never a full list
    async findStudent(q) {
      const field = /^OA-/i.test(q) ? 'sid' : 'phone';
      const snap = await getDocs(query(collection(db, 'users'), where(field, '==', field === 'sid' ? q.toUpperCase() : q), limit(5)));
      const out = [];
      snap.forEach((d) => out.push({ uid: d.id, ...d.data() }));
      return out;
    },
    // documents whose list field holds a value (e.g. exams sent to this student)
    // the newest n documents ("just bought" popups, galleries)
    async recent(col, n = 10, field = 'at') { const snap = await getDocs(query(collection(db, col), fsM.orderBy(field, 'desc'), limit(n))); const out = []; snap.forEach((d) => out.push({ id: d.id, ...d.data() })); return out; },
    // the day's visit/sales counters (analytics.js): add to several at once
    async bumpStats(day, add) { const c = {}; for (const [k, n] of Object.entries(add)) c[k] = fsM.increment(n); await setDoc(doc(db, 'stats', day), { c }, { merge: true }); },
    // a counter anyone may raise by one (landing page visits)
    async bumpCount(col, id) { try { await setDoc(doc(db, col, id), { v: fsM.increment(1), updatedAt: now() }, { merge: true }); } catch { /* not counted, no harm */ } },
    async listHas(col, field, value) {
      const snap = await getDocs(query(collection(db, col), where(field, 'array-contains', value)));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out;
    },
    // teacher login with a short teacher ID: staffIds/{ID} = { email }
    async emailForStaffId(code) {
      const d = await getDoc(doc(db, 'staffIds', String(code).toUpperCase()));
      return d.exists() ? d.data().email : null;
    },

    // ----- tickets -----
    async createTicket(t) {
      const r = await addDoc(collection(db, 'tickets'), { ...t, status: 'open', createdAt: now(), updatedAt: now() });
      return r.id;
    },
    async myTickets(uid) {
      const snap = await getDocs(query(collection(db, 'tickets'), where('uid', '==', uid)));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.createdAt - a.createdAt);
    },
    async allTickets() {
      const snap = await getDocs(collection(db, 'tickets'));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.createdAt - a.createdAt);
    },
    async updateTicket(id, patch) { await updateDoc(doc(db, 'tickets', id), { ...patch, updatedAt: now() }); },

    // ----- "this question has a mistake" reports -----
    async createReport(r) {
      const ref = await addDoc(collection(db, 'reports'), { ...r, status: 'open', createdAt: now(), updatedAt: now() });
      return ref.id;
    },
    async myReports(uid) {
      const snap = await getDocs(query(collection(db, 'reports'), where('uid', '==', uid)));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.createdAt - a.createdAt);
    },
    async allReports() {
      const snap = await getDocs(collection(db, 'reports'));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.createdAt - a.createdAt);
    },
    async updateReport(id, patch) { await updateDoc(doc(db, 'reports', id), { ...patch, updatedAt: now() }); },

    // ----- app errors, so the admin can see and fix them -----
    async logError(e) {
      try { await addDoc(collection(db, 'errors'), { ...e, at: now() }); } catch { /* never fail because of logging */ }
    },
    async allErrors() {
      const snap = await getDocs(query(collection(db, 'errors'), fsM.orderBy('at', 'desc'), limit(200))); // the newest first
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.at - a.at);
    },
    async clearErrors(ids) { for (const id of ids) await deleteDoc(doc(db, 'errors', id)); },
    // ----- nearly-the-same questions waiting for a person -----
    async createDupes(list) { for (const d of list) await addDoc(collection(db, 'dupes'), { ...d, status: 'open', createdAt: now() }); },
    async allDupes() {
      const snap = await getDocs(collection(db, 'dupes'));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.createdAt - a.createdAt);
    },
    async updateDupe(id, patch) { await updateDoc(doc(db, 'dupes', id), { ...patch, updatedAt: now() }); },
    // ----- real exams checked against our questions ("আমাদের সাফল্য") -----
    async saveExam(id, data) {
      if (id) { await setDoc(doc(db, 'exams', id), { ...data, updatedAt: now() }); return id; }
      const r = await addDoc(collection(db, 'exams'), { ...data, createdAt: now(), updatedAt: now() });
      return r.id;
    },
    async listExams() {
      const snap = await getDocs(collection(db, 'exams'));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    },
    async deleteExam(id) {
      await deleteDoc(doc(db, 'exams', id));
      await setDoc(doc(db, 'success', 'main'), { items: { [id]: deleteField() } }, { merge: true });
    },
    async publishSuccess(id, entry) {
      await setDoc(doc(db, 'success', 'main'), { items: { [id]: entry || deleteField() } }, { merge: true });
    },
    async getSuccess() {
      try { const d = await getDoc(doc(db, 'success', 'main')); return d.exists() ? d.data().items || {} : {}; } catch { return {}; }
    },
    // ----- the original Word file of each chapter bank (kept so downloads keep its format) -----
    async saveOriginal(key, buf, name) {
      const b64 = bufToB64(buf);
      const size = 900000;
      const n = Math.ceil(b64.length / size);
      const old = await getDoc(doc(db, 'originals', key));
      const oldN = old.exists() ? old.data().chunks || 0 : 0;
      for (let i = 0; i < n; i++) await setDoc(doc(db, 'originals', key, 'chunks', String(i)), { b64: b64.slice(i * size, (i + 1) * size) });
      for (let i = n; i < oldN; i++) await deleteDoc(doc(db, 'originals', key, 'chunks', String(i)));
      await setDoc(doc(db, 'originals', key), { chunks: n, name: name || '', bytes: buf.byteLength, at: now() });
    },
    async hasOriginal(key) { try { return (await getDoc(doc(db, 'originals', key))).exists(); } catch { return false; } },
    async getOriginal(key) {
      const meta = await getDoc(doc(db, 'originals', key));
      if (!meta.exists()) return null;
      let b64 = '';
      for (let i = 0; i < meta.data().chunks; i++) {
        const c = await getDoc(doc(db, 'originals', key, 'chunks', String(i)));
        if (!c.exists()) return null;
        b64 += c.data().b64;
      }
      return { buf: b64ToBuf(b64), name: meta.data().name || '' };
    },

    // ----- wallet: balance, subscription, free chapters, joined campaigns -----
    async getWallet(uid) {
      try { const d = await getDoc(doc(db, 'wallets', uid)); return cleanWallet(d.exists() ? d.data() : null); }
      catch (e) { const w = blankWallet(); w.unavailable = true; return w; }
    },
    async spend(uid, op) {
      const ref = doc(db, 'wallets', uid);
      const r = await fsM.runTransaction(db, async (t) => {
        const d = await t.get(ref);
        const out = applySpend(d.exists() ? d.data() : null, op, now());
        if (!out.same) t.set(ref, out.w);
        return out;
      });
      if (r.tx) await addDoc(collection(db, 'walletTx'), { uid, ...r.tx, at: now() });
      return r.w;
    },
    // Money in, exactly once: the history entry has a fixed id (e.g. the bKash TrxID), and the
    // wallet, the history and the request it settles change together in one transaction.
    // A second try with the same id, or on a request that is no longer open, changes nothing.
    async credit(uid, amount, kind, note, by, { txId, mark } = {}) {
      const id = txId || 'man_' + now().toString(36) + Math.random().toString(36).slice(2, 8);
      const txRef = doc(db, 'walletTx', id);
      const wRef = doc(db, 'wallets', uid);
      const mRef = mark ? doc(db, mark.col, mark.id) : null;
      return fsM.runTransaction(db, async (t) => {
        const had = await t.get(txRef);
        if (had.exists()) throw new Error(ALREADY_PAID);
        if (mRef) {
          const m = await t.get(mRef);
          if (!m.exists()) throw new Error('রিকোয়েস্টটি আর নেই।');
          if (mark.open && m.data().status !== 'open') throw new Error(ALREADY_PAID);
          if (mark.flag && m.data()[mark.flag]) throw new Error(ALREADY_PAID);
        }
        const d = await t.get(wRef);
        const nw = applyCredit(d.exists() ? d.data() : null, amount, now(), kind, id);
        t.set(wRef, nw);
        t.set(txRef, { uid, amount: Math.round(amount), kind, note: note || '', by: by || '', balance: nw.balance, at: now() });
        if (mRef) t.update(mRef, { ...mark.patch, updatedAt: now() });
        return nw;
      });
    },
    // ----- simple collections (courses, products, orders, tutors, bookings, slot locks) -----
    newId(col) { return doc(collection(db, col)).id; },
    async list(col, field, value) {
      const snap = await getDocs(field ? query(collection(db, col), where(field, '==', value)) : collection(db, col));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out;
    },
    async getOne(col, id) { const d = await getDoc(doc(db, col, id)); return d.exists() ? { id: d.id, ...d.data() } : null; },
    async setOne(col, id, data, merge = true) { await setDoc(doc(db, col, id), { ...data, updatedAt: now() }, { merge }); await stamp(col); return id; },
    async delOne(col, id) { await deleteDoc(doc(db, col, id)); await stamp(col); },
    // the same as list(), but kept in the browser until the collection changes: one tiny read of
    // stamps/{col} instead of downloading every cover again
    async listCached(col, field, value) {
      if (!CACHED.has(col)) return s.list(col, field, value);
      let v = 'none';
      try { const st = await getDoc(doc(db, 'stamps', col)); if (st.exists()) v = String(st.data().v); } catch { return s.list(col, field, value); }
      const k = `l:${col}:${field || ''}:${value === undefined ? '' : String(value)}`;
      const saved = await cache.get(k);
      if (saved && saved.v === v && Array.isArray(saved.items)) return saved.items;
      const items = await s.list(col, field, value);
      cache.put(k, { v, items, at: now() });
      return items;
    },
    // Pay from the wallet and create what is paid for, all in one step: the order/booking, its time
    // locks, the wallet and the history change together, or nothing changes. Paying twice for the
    // same thing is impossible (the wallet remembers "course_ID" etc.).
    async purchase({ uid, ref, price, note, coupon, subDays = 0, create = [], locks = [], update = [], direct = false, sale = null }) {
      const wRef = doc(db, 'wallets', uid);
      // a wallet must exist before money can leave it
      if (!(await getDoc(wRef)).exists()) await setDoc(wRef, blankWallet());
      return fsM.runTransaction(db, async (t) => {
        const w0 = await t.get(wRef);
        for (const l of locks) { const ld = await t.get(doc(db, 'locks', l.id)); if (ld.exists()) throw new Error('এই সময়টা এইমাত্র অন্য কেউ নিয়ে ফেলেছে। আরেকটা সময় বেছে নাও।'); }
        const out = applySpend(w0.data(), { kind: 'pay', ref, price, note, coupon, subDays, direct }, now());
        if (out.same) throw new Error('এটা আগেই কেনা হয়েছে।');
        for (const c of create) t.set(doc(db, c.col, c.id), { ...c.data, createdAt: now() });
        for (const l of locks) t.set(doc(db, 'locks', l.id), { ...l.data, at: now() });
        for (const u of update) t.update(doc(db, u.col, u.id), u.data);
        t.set(wRef, out.w);
        // the buyer is part of the name: with the course alone, a course's second buyer was refused by the database
        if (out.tx) t.set(doc(db, 'walletTx', `pay_${ref}_${uid}`), { uid, ...out.tx, at: now() });
        return out.w;
      }).then((w) => { if (sale && price > 0) setDoc(doc(db, 'affSales', `${ref}_${uid}`), { ...sale, price, createdAt: now() }).catch(() => { /* the course is open; only the influencer's note failed */ }); return w; });
    },
    // things that need no payment (cash on delivery orders, tuition requests paid later)
    async createWithLocks({ create = [], locks = [], update = [] }) {
      return fsM.runTransaction(db, async (t) => {
        for (const l of locks) { const ld = await t.get(doc(db, 'locks', l.id)); if (ld.exists()) throw new Error('এই সময়টা এইমাত্র অন্য কেউ নিয়ে ফেলেছে।'); }
        for (const c of create) t.set(doc(db, c.col, c.id), { ...c.data, createdAt: now() });
        for (const l of locks) t.set(doc(db, 'locks', l.id), { ...l.data, at: now() });
        for (const u of update) t.update(doc(db, u.col, u.id), u.data);
      });
    },
    // ----- one device at a time -----
    async claimSession(uid, sid, device) { await setDoc(doc(db, 'sessions', uid), { sid, device: device || '', at: now() }); },
    watchSession(uid, cb) {
      return fsM.onSnapshot(doc(db, 'sessions', uid), (d) => cb(d.exists() ? d.data() : null), () => {});
    },
    // a squad room as all its players see it (functions/room.js writes it)
    watchRoom(id, cb) {
      return fsM.onSnapshot(doc(db, 'roomsPub', id), (d) => cb(d.exists() ? d.data() : null), () => cb(undefined));
    },
    // ----- notifications (to a student or a teacher) -----
    async notify(to, title, body, link) { if (!to) return; try { await setDoc(doc(collection(db, 'notes')), { to, title, body: body || '', link: link || '', read: false, at: now() }); } catch { /* a missed note must never stop the real work */ } },
    // the same note to many students at once (admin campaigns), 400 per write batch
    async notifyMany(tos, title, body, link) { for (let i = 0; i < tos.length; i += 400) { const b = writeBatch(db); for (const to of tos.slice(i, i + 400)) b.set(doc(collection(db, 'notes')), { to, title, body: body || '', link: link || '', read: false, at: now() }); await b.commit(); } },
    // gift codes printed inside a book (bookcodes/{CODE}): many at once, and a student redeems one
    async setMany(col, items) { for (let i = 0; i < items.length; i += 400) { const b = writeBatch(db); for (const it of items.slice(i, i + 400)) b.set(doc(db, col, it.id), { ...it.data, createdAt: now() }); await b.commit(); } },
    // the team enrols a student by hand (paid at the centre) or closes a course
    async addPlanDays(uid, days) {
      const wRef = doc(db, 'wallets', uid);
      if (!(await getDoc(wRef)).exists()) await setDoc(wRef, blankWallet());
      await fsM.runTransaction(db, async (t) => {
        const w = cleanWallet((await t.get(wRef)).data());
        t.update(wRef, { planUntil: Math.max(w.planUntil || 0, now()) + days * DAY, plan: w.planUntil > now() && w.plan ? w.plan : 'monthly', updatedAt: now() });
      });
    },
    async grantCourse(uid, ref, on) {
      const wRef = doc(db, 'wallets', uid);
      if (!(await getDoc(wRef)).exists()) await setDoc(wRef, blankWallet());
      await updateDoc(wRef, { [`paid.${ref}`]: on ? now() : deleteField() });
    },
    // the gift for installing the app: once per account (the database checks the same)
    async claimAppGift(uid, amount) {
      const wRef = doc(db, 'wallets', uid);
      if (!(await getDoc(wRef)).exists()) await setDoc(wRef, blankWallet());
      return fsM.runTransaction(db, async (t) => {
        const w = cleanWallet((await t.get(wRef)).data());
        if (w.appGift) return null;
        const p = { bonus: (w.bonus || 0) + amount, appGift: true, updatedAt: now() };
        t.update(wRef, p);
        t.set(doc(db, 'walletTx', 'gift_' + uid), { uid, amount, kind: 'gift', note: 'অ্যাপ ইনস্টল গিফট', ref: 'app', balance: w.balance, at: p.updatedAt });
        return { ...w, ...p };
      });
    },
    async redeemCode(uid, code) {
      const cRef = doc(db, 'bookcodes', code);
      const wRef = doc(db, 'wallets', uid);
      const c0 = await getDoc(cRef).catch(() => null);
      if (!c0 || !c0.exists()) throw new Error(CODE_BAD);
      const no = await codeRefusal(c0.data(), now(), async (ph) => { const p = await getDoc(doc(db, 'phones', ph)).catch(() => null); return !!p && p.exists() && p.data().uid === uid; });
      if (no) throw new Error(no);
      if (!(await getDoc(wRef)).exists()) await setDoc(wRef, blankWallet());
      return fsM.runTransaction(db, async (t) => {
        const c = await t.get(cRef);
        const d = c.data();
        if (d.used) throw new Error(CODE_USED);
        const w = cleanWallet((await t.get(wRef)).data());
        const p = codePatch(w, d, code, now());
        t.update(wRef, p);
        t.update(cRef, { used: true, by: uid, usedAt: p.updatedAt });
        if (d.r === 'money') t.set(doc(db, 'walletTx', 'code_' + code), { uid, amount: d.amount, kind: 'code', note: 'বইয়ের গিফট কোড', ref: code, balance: p.balance, at: p.updatedAt });
        return { w: { ...w, ...p }, gift: d };
      });
    },
    watchNotes(uid, cb) {
      return fsM.onSnapshot(query(collection(db, 'notes'), where('to', '==', uid)), (snap) => { const out = []; snap.forEach((d) => out.push({ id: d.id, ...d.data() })); cb(out.sort((x, y) => y.at - x.at)); }, () => {});
    },

    async allWallets() {
      const snap = await getDocs(collection(db, 'wallets'));
      const out = {};
      snap.forEach((d) => { out[d.id] = cleanWallet(d.data()); });
      return out;
    },
    async myTx(uid) {
      const snap = await getDocs(query(collection(db, 'walletTx'), where('uid', '==', uid)));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.at - a.at);
    },
    async allTx() {
      const snap = await getDocs(collection(db, 'walletTx'));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.at - a.at);
    },
    // "I sent money by bKash/Nagad, please recharge": the owner checks and approves
    async requestTopup(t) { const r = await addDoc(collection(db, 'topups'), { ...t, status: 'open', at: now() }); return r.id; },
    async myTopups(uid) {
      const snap = await getDocs(query(collection(db, 'topups'), where('uid', '==', uid)));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.at - a.at);
    },
    async allTopups() {
      const snap = await getDocs(collection(db, 'topups'));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.at - a.at);
    },
    async updateTopup(id, patch) { await updateDoc(doc(db, 'topups', id), { ...patch, updatedAt: now() }); },

    // ----- campaigns (special exams, challenges) -----
    async listEvents(all = false) {
      const q = all ? collection(db, 'events') : query(collection(db, 'events'), where('published', '==', true));
      const snap = await getDocs(q);
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => (a.startAt || 0) - (b.startAt || 0));
    },
    async saveEvent(id, data) {
      if (id) { await setDoc(doc(db, 'events', id), { ...data, updatedAt: now() }, { merge: true }); return id; }
      const r = await addDoc(collection(db, 'events'), { ...data, createdAt: now(), updatedAt: now() });
      return r.id;
    },
    async deleteEvent(id) {
      const d = await getDoc(doc(db, 'events', id));
      const n = d.exists() ? d.data().parts || 0 : 0;
      for (let i = 0; i < n; i++) await deleteDoc(doc(db, 'events', id, 'parts', String(i)));
      await deleteDoc(doc(db, 'events', id));
    },
    async saveEventQuestions(id, questions) {
      const parts = splitParts(questions);
      const old = await getDoc(doc(db, 'events', id));
      const oldN = old.exists() ? old.data().parts || 0 : 0;
      for (let i = 0; i < parts.length; i++) await setDoc(doc(db, 'events', id, 'parts', String(i)), { json: JSON.stringify(parts[i]) });
      for (let i = parts.length; i < oldN; i++) await deleteDoc(doc(db, 'events', id, 'parts', String(i)));
      await setDoc(doc(db, 'events', id), { parts: parts.length, qCount: questions.length, updatedAt: now() }, { merge: true });
    },
    async getEventQuestions(id) {
      const d = await getDoc(doc(db, 'events', id));
      const n = d.exists() ? d.data().parts || 0 : 0;
      const all = [];
      for (let i = 0; i < n; i++) { const p = await getDoc(doc(db, 'events', id, 'parts', String(i))); if (p.exists()) all.push(...JSON.parse(p.data().json)); }
      return all;
    },
    async submitEventResult(ev, uid, data) { await setDoc(doc(db, 'eventResults', ev + '_' + uid), { ...data, ev, uid, at: now() }); },
    async eventResults(ev) {
      const snap = await getDocs(query(collection(db, 'eventResults'), where('ev', '==', ev)));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out;
    },
    async myEventResults(uid) {
      const snap = await getDocs(query(collection(db, 'eventResults'), where('uid', '==', uid)));
      const out = {};
      snap.forEach((d) => { out[d.data().ev] = d.data(); });
      return out;
    },
    async updateEventResult(id, patch) { await updateDoc(doc(db, 'eventResults', id), patch); },
    // a student's "I finished this challenge, my prize please"
    async createClaim(ev, uid, data) { await setDoc(doc(db, 'claims', ev + '_' + uid), { ...data, ev, uid, status: 'open', at: now() }); },
    async myClaims(uid) {
      const snap = await getDocs(query(collection(db, 'claims'), where('uid', '==', uid)));
      const out = {};
      snap.forEach((d) => { out[d.data().ev] = { id: d.id, ...d.data() }; });
      return out;
    },
    async allClaims() {
      const snap = await getDocs(collection(db, 'claims'));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.at - a.at);
    },
    async updateClaim(id, patch) { await updateDoc(doc(db, 'claims', id), { ...patch, updatedAt: now() }); },

    // ----- announcements to students -----
    async listNews() {
      const snap = await getDocs(collection(db, 'news'));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.at - a.at);
    },
    async postNews(item) { const r = await addDoc(collection(db, 'news'), { ...item, at: now() }); return r.id; },
    async deleteNews(id) { await deleteDoc(doc(db, 'news', id)); },

    // ----- recycle bin: deleted things wait 30 days (big payloads in parts) -----
    async toTrash(kind, title, payload, by) {
      const json = JSON.stringify(payload);
      const parts = [];
      for (let i = 0; i < json.length; i += PART_LIMIT) parts.push(json.slice(i, i + PART_LIMIT));
      const r = await addDoc(collection(db, 'trash'), { kind, title, by: by || '', at: now(), expiresAt: now() + 30 * DAY, parts: parts.length, size: json.length });
      for (let i = 0; i < parts.length; i++) await setDoc(doc(db, 'trash', r.id, 'parts', String(i)), { s: parts[i] });
      return r.id;
    },
    async listTrash() {
      const snap = await getDocs(collection(db, 'trash'));
      const out = [];
      snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
      return out.sort((a, b) => b.at - a.at);
    },
    async getTrashPayload(id) {
      const d = await getDoc(doc(db, 'trash', id));
      if (!d.exists()) return null;
      let json = '';
      for (let i = 0; i < (d.data().parts || 0); i++) { const p = await getDoc(doc(db, 'trash', id, 'parts', String(i))); json += p.exists() ? p.data().s : ''; }
      return JSON.parse(json);
    },
    async removeTrash(id) {
      const d = await getDoc(doc(db, 'trash', id));
      const n = d.exists() ? d.data().parts || 0 : 0;
      for (let i = 0; i < n; i++) await deleteDoc(doc(db, 'trash', id, 'parts', String(i)));
      await deleteDoc(doc(db, 'trash', id));
    },

    // ----- daily activity (for the admin dashboard): daily/{YYYY-MM-DD}.users.{uid} -----
    async logActivity(uid, inc, info) {
      const day = dayOf(now());
      const extra = {};
      for (const f of ['s', 'p', 'ch']) { const m = Object.entries(inc[f] || {}); if (m.length) extra[f] = Object.fromEntries(m.map(([k, n]) => [k, fsM.increment(n)])); }
      await setDoc(doc(db, 'daily', day), { users: { [uid]: {
        ...extra,
        ms: fsM.increment(inc.ms || 0), q: fsM.increment(inc.q || 0), c: fsM.increment(inc.c || 0), w: fsM.increment(inc.w || 0), x: fsM.increment(inc.x || 0), o: fsM.increment(inc.o || 0), j: fsM.increment(inc.j || 0),
        n: info.name || '', lv: info.level || '', g: info.group || '', last: now(),
      } } }, { merge: true });
    },
    async getDaily(days) {
      const out = {};
      await Promise.all(days.map(async (d) => {
        try { const s2 = await getDoc(doc(db, 'daily', d)); out[d] = s2.exists() ? s2.data().users || {} : {}; } catch { out[d] = {}; }
      }));
      return out;
    },
  };
  return s;
}
const dayOf = (t) => new Date(t + 216e5).toISOString().slice(0, 10);

// ---------------- Local demo ----------------
function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('mcqpro-demo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function localStore() {
  const db = await idb();
  const get = (k) => new Promise((res, rej) => {
    const t = db.transaction('kv').objectStore('kv').get(k);
    t.onsuccess = () => res(t.result);
    t.onerror = () => rej(t.error);
  });
  const put = (k, v) => new Promise((res, rej) => {
    const t = db.transaction('kv', 'readwrite').objectStore('kv').put(v, k);
    t.onsuccess = () => res();
    t.onerror = () => rej(t.error);
  });
  const del = (k) => new Promise((res, rej) => {
    const t = db.transaction('kv', 'readwrite').objectStore('kv').delete(k);
    t.onsuccess = () => res();
    t.onerror = () => rej(t.error);
  });
  const now = () => Date.now();
  const listeners = new Set();
  const users = () => JSON.parse(localStorage.getItem('mcqpro_demo_users') || '{}');
  const setUsers = (u) => localStorage.setItem('mcqpro_demo_users', JSON.stringify(u));
  const hash = async (s) => {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mcqpro:' + s));
    return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
  };
  const current = () => {
    const uid = localStorage.getItem('mcqpro_demo_session');
    if (!uid) return null;
    const u = Object.values(users()).find((x) => x.uid === uid);
    return u ? { uid: u.uid, email: u.email, name: u.name } : null;
  };
  const emit = () => { const u = current(); listeners.forEach((cb) => cb(u)); };

  const s = {
    mode: 'local',
    onAuth(cb) { listeners.add(cb); setTimeout(() => cb(current()), 0); return () => listeners.delete(cb); },
    async signUp(name, email, pass) {
      email = email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('ইমেইল ঠিকানাটি সঠিক নয়।');
      if (!pass || pass.length < 6) throw new Error('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      const u = users();
      if (u[email]) throw new Error('এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। লগইন করুন।');
      const uid = 'demo_' + Math.random().toString(36).slice(2, 10);
      u[email] = { uid, email, name, pass: await hash(pass) };
      setUsers(u);
      localStorage.setItem('mcqpro_demo_session', uid);
      emit();
      return { uid, email, name };
    },
    async signIn(email, pass) {
      email = email.trim().toLowerCase();
      const u = users()[email];
      if (!u) throw new Error('এই ইমেইলে কোনো অ্যাকাউন্ট নেই।');
      if (u.pass !== (await hash(pass))) throw new Error('পাসওয়ার্ড ভুল।');
      localStorage.setItem('mcqpro_demo_session', u.uid);
      emit();
    },
    async signInGoogle() { throw new Error('ডেমো মোডে Google লগইন নেই। Firebase সেটআপের পর চালু হবে।'); },
    async resetPassword() { throw new Error('ডেমো মোডে পাসওয়ার্ড রিসেট ইমেইল যায় না।'); },
    async loginMethods() { return ['password']; },
    async makePassword() { throw new Error('ডেমো মোডে দরকার নেই।'); },
    async changePassword(old, pass) {
      const uid = localStorage.getItem('mcqpro_demo_session');
      const all = users();
      const u = Object.values(all).find((x) => x.uid === uid);
      if (!u || u.pass !== (await hash(old))) throw new Error('এখনকার পাসওয়ার্ড ভুল।');
      u.pass = await hash(pass); setUsers(all);
    },
    async emailForPhone(phone) { const p = (await get('phones')) || {}; return p[phone] ? p[phone].email : null; },
    async claimPhone(uid, phone, email, oldPhone) {
      const p = (await get('phones')) || {};
      if (p[phone] && p[phone].uid !== uid) throw new Error(PHONE_TAKEN);
      p[phone] = { uid, email, at: now() };
      if (oldPhone && oldPhone !== phone && p[oldPhone] && p[oldPhone].uid === uid) delete p[oldPhone];
      await put('phones', p);
      await s.saveProfile(uid, { phone });
    },
    async signOut() { localStorage.removeItem('mcqpro_demo_session'); emit(); },
    async isAdmin(user) {
      if (!user) return null;
      const staff = (await get('staff')) || {};
      return staff[user.uid] ? staff[user.uid].role : 'owner'; // demo: everyone else is the owner
    },
    async listStaff() { return Object.entries((await get('staff')) || {}).map(([uid, v]) => ({ uid, ...v })); },
    async addTeacher(uid, name) { const st = (await get('staff')) || {}; st[uid] = { role: 'teacher', name, addedAt: now() }; await put('staff', st); },
    async removeTeacher(uid) { const st = (await get('staff')) || {}; delete st[uid]; await put('staff', st); },
    async createStaffAccount(email, pass, name) {
      email = email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('ইমেইল ঠিকানাটি সঠিক নয়।');
      if (!pass || pass.length < 6) throw new Error('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      const u = users();
      if (u[email]) throw new Error('এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে।');
      const uid = 'demo_' + Math.random().toString(36).slice(2, 10);
      u[email] = { uid, email, name, pass: await hash(pass) };
      setUsers(u);
      return uid;
    },
    async setStaff(uid, data) { const st = (await get('staff')) || {}; st[uid] = { ...(st[uid] || {}), ...data, updatedAt: now() }; await put('staff', st); },
    async getStaff(uid) { const st = (await get('staff')) || {}; return st[uid] ? { uid, ...st[uid] } : null; },

    async getCurriculum() { return (await get('curriculum')) || defaultCurriculum(); },
    async saveCurriculum(cur) { await put('curriculum', cur); },
    async getAppSettings() { return (await get('appcfg')) || {}; },
    async saveAppSettings(v) { await put('appcfg', { ...((await get('appcfg')) || {}), ...v }); },

    async getIndex() { return (await get('index')) || {}; },
    async getAllChapterMeta() { return (await get('metas')) || {}; },
    async getQuestions(key) { return (await get('q:' + key)) || []; },
    async saveChapter(key, info, questions) {
      await put('q:' + key, questions);
      const metas = (await get('metas')) || {};
      const meta = { ...info, count: questions.length, parts: 1, solveVids: questions.filter((q) => q.vid).length, updatedAt: now() };
      if (metas[key] && metas[key].videos && !meta.videos) meta.videos = metas[key].videos;
      metas[key] = meta;
      await put('metas', metas);
      await s._syncIndex(key, meta);
      return meta;
    },
    async setPublished(key, published) {
      const metas = (await get('metas')) || {};
      if (!metas[key]) return;
      metas[key] = { ...metas[key], published, updatedAt: now() };
      await put('metas', metas);
      await s._syncIndex(key, metas[key]);
    },
    async setChapterVideos(key, videos) {
      const metas = (await get('metas')) || {};
      if (!metas[key]) return;
      metas[key] = { ...metas[key], videos, updatedAt: now() };
      await put('metas', metas);
      await s._syncIndex(key, metas[key]);
    },
    async deleteChapter(key) {
      await del('q:' + key);
      const metas = (await get('metas')) || {};
      delete metas[key];
      await put('metas', metas);
      await s._syncIndex(key, null);
    },
    async _syncIndex(key, meta) {
      const idx = (await get('index')) || {};
      if (meta && meta.published && meta.count > 0) idx[key] = indexEntry(meta);
      else delete idx[key];
      await put('index', idx);
    },

    async getProfile(uid) { return (await get('user:' + uid)) || null; },
    async saveProfile(uid, data) { await put('user:' + uid, { ...((await get('user:' + uid)) || {}), ...data }); },
    async getProgress(uid) { return (await get('progress:' + uid)) || null; },
    async saveProgress(uid, prog) { await put('progress:' + uid, prog); },
    async listStudents() {
      const out = [];
      for (const u of Object.values(users())) {
        const p = (await get('user:' + u.uid)) || {};
        out.push({ uid: u.uid, email: u.email, name: u.name, ...p });
      }
      return out;
    },
    async findStudent(q) {
      const all = await s.listStudents();
      return all.filter((u) => (/^OA-/i.test(q) ? u.sid === q.toUpperCase() : u.phone === q)).slice(0, 5);
    },
    async recent(col, n = 10, field = 'at') { return (await s.list(col)).sort((a, b) => (b[field] || 0) - (a[field] || 0)).slice(0, n); },
    async bumpStats(day, add) { const all = (await get('col:stats')) || {}; const d = all[day] || { c: {} }; for (const [k, n] of Object.entries(add)) d.c[k] = (d.c[k] || 0) + n; all[day] = d; await put('col:stats', all); },
    async bumpCount(col, id) { const all = (await get('col:' + col)) || {}; all[id] = { v: ((all[id] || {}).v || 0) + 1, updatedAt: now() }; await put('col:' + col, all); },
    async listHas(col, field, value) {
      const all = Object.entries((await get('col:' + col)) || {}).map(([id, v]) => ({ id, ...v }));
      return all.filter((x) => Array.isArray(x[field]) && x[field].includes(value));
    },
    async emailForStaffId(code) { const all = (await get('col:staffIds')) || {}; const x = all[String(code).toUpperCase()]; return x ? x.email : null; },

    async createTicket(t) {
      const list = (await get('tickets')) || [];
      const id = 't' + now().toString(36) + Math.random().toString(36).slice(2, 6);
      list.push({ id, ...t, status: 'open', createdAt: now(), updatedAt: now() });
      await put('tickets', list);
      return id;
    },
    async myTickets(uid) { return ((await get('tickets')) || []).filter((t) => t.uid === uid).sort((a, b) => b.createdAt - a.createdAt); },
    async allTickets() { return ((await get('tickets')) || []).sort((a, b) => b.createdAt - a.createdAt); },
    async updateTicket(id, patch) {
      const list = (await get('tickets')) || [];
      const t = list.find((x) => x.id === id);
      if (t) Object.assign(t, patch, { updatedAt: now() });
      await put('tickets', list);
    },

    async createReport(r) {
      const list = (await get('reports')) || [];
      const id = 'r' + now().toString(36) + Math.random().toString(36).slice(2, 6);
      list.push({ id, ...r, status: 'open', createdAt: now(), updatedAt: now() });
      await put('reports', list);
      return id;
    },
    async myReports(uid) { return ((await get('reports')) || []).filter((r) => r.uid === uid).sort((a, b) => b.createdAt - a.createdAt); },
    async allReports() { return ((await get('reports')) || []).sort((a, b) => b.createdAt - a.createdAt); },
    async updateReport(id, patch) {
      const list = (await get('reports')) || [];
      const r = list.find((x) => x.id === id);
      if (r) Object.assign(r, patch, { updatedAt: now() });
      await put('reports', list);
    },
    async logError(e) {
      try {
        const list = (await get('errors')) || [];
        list.push({ id: 'e' + now().toString(36) + Math.random().toString(36).slice(2, 5), ...e, at: now() });
        await put('errors', list.slice(-200));
      } catch { /* ignore */ }
    },
    async allErrors() { return ((await get('errors')) || []).sort((a, b) => b.at - a.at); },
    async clearErrors(ids) { const set = new Set(ids); await put('errors', ((await get('errors')) || []).filter((e) => !set.has(e.id))); },
    async createDupes(list) {
      const all = (await get('dupes')) || [];
      for (const d of list) all.push({ id: 'd' + now().toString(36) + Math.random().toString(36).slice(2, 6), ...d, status: 'open', createdAt: now() });
      await put('dupes', all);
    },
    async allDupes() { return ((await get('dupes')) || []).sort((a, b) => b.createdAt - a.createdAt); },
    async updateDupe(id, patch) {
      const all = (await get('dupes')) || [];
      const d = all.find((x) => x.id === id);
      if (d) Object.assign(d, patch, { updatedAt: now() });
      await put('dupes', all);
    },
    async saveExam(id, data) {
      const all = (await get('exams')) || {};
      const eid = id || 'x' + now().toString(36) + Math.random().toString(36).slice(2, 6);
      all[eid] = { ...(all[eid] || { createdAt: now() }), ...data, updatedAt: now() };
      await put('exams', all);
      return eid;
    },
    async listExams() { return Object.entries((await get('exams')) || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); },
    async deleteExam(id) {
      const all = (await get('exams')) || {}; delete all[id]; await put('exams', all);
      const sc = (await get('success')) || {}; delete sc[id]; await put('success', sc);
    },
    async publishSuccess(id, entry) { const sc = (await get('success')) || {}; if (entry) sc[id] = entry; else delete sc[id]; await put('success', sc); },
    async getSuccess() { return (await get('success')) || {}; },
    async saveOriginal(key, buf, name) { await put('orig:' + key, { buf: buf.slice(0), name: name || '' }); },
    async getOriginal(key) { return (await get('orig:' + key)) || null; },
    async hasOriginal(key) { return !!(await get('orig:' + key)); },

    async getWallet(uid) { return cleanWallet(await get('wallet:' + uid)); },
    async spend(uid, op) {
      const r = applySpend(await get('wallet:' + uid), op, now());
      if (!r.same) await put('wallet:' + uid, r.w);
      if (r.tx) { const tx = (await get('walletTx')) || []; tx.push({ id: 'w' + now().toString(36) + Math.random().toString(36).slice(2, 5), uid, ...r.tx, at: now() }); await put('walletTx', tx); }
      return r.w;
    },
    async credit(uid, amount, kind, note, by, { txId, mark } = {}) {
      // one at a time, and never twice for the same id
      const run = async () => {
        const id = txId || 'man_' + now().toString(36) + Math.random().toString(36).slice(2, 8);
        const tx = (await get('walletTx')) || [];
        if (tx.some((x) => x.id === id)) throw new Error(ALREADY_PAID);
        let marked = null;
        if (mark) {
          const own = await get(mark.col);
          const here = own && (Array.isArray(own) ? own.some((x) => x.id === mark.id) : own[mark.id]);
          const col = mark.col === 'eventResults' ? 'evres' : here || mark.col === 'topups' ? mark.col : `col:${mark.col}`;
          const all = (await get(col)) || (mark.col === 'topups' ? [] : {});
          const m = Array.isArray(all) ? all.find((x) => x.id === mark.id) : all[mark.id];
          if (!m) throw new Error('রিকোয়েস্টটি আর নেই।');
          if (mark.open && m.status !== 'open') throw new Error(ALREADY_PAID);
          if (mark.flag && m[mark.flag]) throw new Error(ALREADY_PAID);
          marked = { col, all, m };
        }
        const w = applyCredit(await get('wallet:' + uid), amount, now(), kind, id);
        await put('wallet:' + uid, w);
        tx.push({ id, uid, amount: Math.round(amount), kind, note: note || '', by: by || '', balance: w.balance, at: now() });
        await put('walletTx', tx);
        if (marked) { Object.assign(marked.m, mark.patch, { updatedAt: now() }); await put(marked.col, marked.all); }
        return w;
      };
      const p = (creditQueue = creditQueue.then(run, run));
      return p;
    },
    async allWallets() {
      const out = {};
      for (const u of Object.values(users())) { const w = await get('wallet:' + u.uid); if (w) out[u.uid] = cleanWallet(w); }
      return out;
    },
    newId(col) { return col.slice(0, 2) + now().toString(36) + Math.random().toString(36).slice(2, 7); },
    async list(col, field, value) {
      const all = Object.entries((await get('col:' + col)) || {}).map(([id, v]) => ({ id, ...v }));
      return field ? all.filter((x) => x[field] === value) : all;
    },
    async getOne(col, id) { const all = (await get('col:' + col)) || {}; return all[id] ? { id, ...all[id] } : null; },
    async setOne(col, id, data, merge = true) { const all = (await get('col:' + col)) || {}; const deep = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = v && v.constructor === Object && a[k] && a[k].constructor === Object ? deep(a[k], v) : v; return o; }; all[id] = { ...(merge ? deep(all[id] || {}, data) : data), updatedAt: now() }; // maps merge like in Firestore
       await put('col:' + col, all); return id; },
    async delOne(col, id) { const all = (await get('col:' + col)) || {}; delete all[id]; await put('col:' + col, all); },
    async listCached(col, field, value) { return s.list(col, field, value); },
    async notify(to, title, body, link) { if (!to) return; const all = (await get('col:notes')) || {}; all['no' + now().toString(36) + Math.random().toString(36).slice(2, 6)] = { to, title, body: body || '', link: link || '', read: false, at: now() }; await put('col:notes', all); localStorage.setItem('orbit_demo_notes', String(now())); },
    async notifyMany(tos, title, body, link) { for (const to of tos) await s.notify(to, title, body, link); },
    async setMany(col, items) { const all = (await get('col:' + col)) || {}; for (const it of items) all[it.id] = { ...it.data, createdAt: now() }; await put('col:' + col, all); },
    async addPlanDays(uid, days) { const w = cleanWallet(await get('wallet:' + uid)); w.plan = w.planUntil > now() && w.plan ? w.plan : 'monthly'; w.planUntil = Math.max(w.planUntil || 0, now()) + days * DAY; await put('wallet:' + uid, w); },
    async grantCourse(uid, ref, on) { const w = cleanWallet(await get('wallet:' + uid)); if (on) w.paid[ref] = now(); else delete w.paid[ref]; await put('wallet:' + uid, w); },
    async claimAppGift(uid, amount) {
      const w = cleanWallet(await get('wallet:' + uid));
      if (w.appGift) return null;
      Object.assign(w, { bonus: (w.bonus || 0) + amount, appGift: true, updatedAt: now() });
      await put('wallet:' + uid, w);
      const tx = (await get('walletTx')) || []; tx.push({ id: 'gift_' + uid, uid, amount, kind: 'gift', note: 'অ্যাপ ইনস্টল গিফট', balance: w.balance, at: now() }); await put('walletTx', tx);
      return w;
    },
    async redeemCode(uid, code) {
      const all = (await get('col:bookcodes')) || {};
      const d = all[code];
      if (!d) throw new Error(CODE_BAD);
      const no = await codeRefusal(d, now(), async (ph) => { const p = (await get('phones')) || {}; return !!p[ph] && p[ph].uid === uid; });
      if (no) throw new Error(no);
      const w = cleanWallet(await get('wallet:' + uid));
      const p = codePatch(w, d, code, now());
      await put('wallet:' + uid, { ...w, ...p });
      Object.assign(d, { used: true, by: uid, usedAt: p.updatedAt }); await put('col:bookcodes', all);
      if (d.r === 'money') { const tx = (await get('walletTx')) || []; tx.push({ id: 'code_' + code, uid, amount: d.amount, kind: 'code', note: 'বইয়ের গিফট কোড', ref: code, balance: p.balance, at: p.updatedAt }); await put('walletTx', tx); }
      return { w: { ...w, ...p }, gift: d };
    },
    watchNotes(uid, cb) {
      const run = async () => { const all = (await get('col:notes')) || {}; cb(Object.entries(all).map(([id, v]) => ({ id, ...v })).filter((n) => n.to === uid).sort((x, y) => y.at - x.at)); };
      run(); const iv = setInterval(run, 5000); const on = (e) => { if (e.key === 'orbit_demo_notes') run(); }; addEventListener('storage', on);
      return () => { clearInterval(iv); removeEventListener('storage', on); };
    },
    async purchase({ uid, ref, price, note, coupon, subDays = 0, create = [], locks = [], update = [], direct = false, sale = null }) {
      const run = async () => {
        const L = (await get('col:locks')) || {};
        if (locks.some((l) => L[l.id])) throw new Error('এই সময়টা এইমাত্র অন্য কেউ নিয়ে ফেলেছে। আরেকটা সময় বেছে নাও।');
        const out = applySpend(await get('wallet:' + uid), { kind: 'pay', ref, price, note, coupon, subDays, direct }, now());
        if (out.same) throw new Error('এটা আগেই কেনা হয়েছে।');
        for (const c of create) { const all = (await get('col:' + c.col)) || {}; all[c.id] = { ...c.data, createdAt: now() }; await put('col:' + c.col, all); }
        for (const u of update) { const all = (await get('col:' + u.col)) || {}; all[u.id] = { ...(all[u.id] || {}), ...u.data }; await put('col:' + u.col, all); }
        for (const l of locks) L[l.id] = { ...l.data, at: now() };
        await put('col:locks', L);
        await put('wallet:' + uid, out.w);
        if (out.tx) { const tx = (await get('walletTx')) || []; tx.push({ id: `pay_${ref}_${uid}`, uid, ...out.tx, at: now() }); await put('walletTx', tx); }
        return out.w;
      };
      if (sale && price > 0) { creditQueue = creditQueue.then(run, run); const w = await creditQueue; await s.setOne('affSales', `${ref}_${uid}`, { ...sale, price, createdAt: now() }); return w; }
      return (creditQueue = creditQueue.then(run, run));
    },
    async createWithLocks({ create = [], locks = [], update = [] }) {
      const run = async () => {
        const L = (await get('col:locks')) || {};
        if (locks.some((l) => L[l.id])) throw new Error('এই সময়টা এইমাত্র অন্য কেউ নিয়ে ফেলেছে।');
        for (const c of create) { const all = (await get('col:' + c.col)) || {}; all[c.id] = { ...c.data, createdAt: now() }; await put('col:' + c.col, all); }
        for (const u of update) { const all = (await get('col:' + u.col)) || {}; all[u.id] = { ...(all[u.id] || {}), ...u.data }; await put('col:' + u.col, all); }
        for (const l of locks) L[l.id] = { ...l.data, at: now() };
        await put('col:locks', L);
      };
      return (creditQueue = creditQueue.then(run, run));
    },
    async claimSession(uid, sid, device) { localStorage.setItem('orbit_demo_session_' + uid, JSON.stringify({ sid, device, at: now() })); },
    watchSession(uid, cb) {
      const read = () => { try { cb(JSON.parse(localStorage.getItem('orbit_demo_session_' + uid) || 'null')); } catch { /* ignore */ } };
      const on = (e) => { if (e.key === 'orbit_demo_session_' + uid) read(); };
      window.addEventListener('storage', on);
      setTimeout(read, 0);
      return () => window.removeEventListener('storage', on);
    },
    async myTx(uid) { return ((await get('walletTx')) || []).filter((t) => t.uid === uid).sort((a, b) => b.at - a.at); },
    async allTx() { return ((await get('walletTx')) || []).sort((a, b) => b.at - a.at); },
    async requestTopup(t) { const l = (await get('topups')) || []; const id = 'p' + now().toString(36) + Math.random().toString(36).slice(2, 6); l.push({ id, ...t, status: 'open', at: now() }); await put('topups', l); return id; },
    async myTopups(uid) { return ((await get('topups')) || []).filter((t) => t.uid === uid).sort((a, b) => b.at - a.at); },
    async allTopups() { return ((await get('topups')) || []).sort((a, b) => b.at - a.at); },
    async updateTopup(id, patch) { const l = (await get('topups')) || []; const t = l.find((x) => x.id === id); if (t) Object.assign(t, patch, { updatedAt: now() }); await put('topups', l); },

    async listEvents(all = false) {
      const ev = Object.entries((await get('events')) || {}).map(([id, v]) => ({ id, ...v }));
      return ev.filter((e) => all || e.published).sort((a, b) => (a.startAt || 0) - (b.startAt || 0));
    },
    async saveEvent(id, data) {
      const ev = (await get('events')) || {};
      const eid = id || 'c' + now().toString(36) + Math.random().toString(36).slice(2, 6);
      ev[eid] = { ...(ev[eid] || { createdAt: now() }), ...data, updatedAt: now() };
      await put('events', ev);
      return eid;
    },
    async deleteEvent(id) { const ev = (await get('events')) || {}; delete ev[id]; await put('events', ev); await del('evq:' + id); },
    async saveEventQuestions(id, questions) {
      await put('evq:' + id, questions);
      const ev = (await get('events')) || {};
      if (ev[id]) { ev[id] = { ...ev[id], parts: 1, qCount: questions.length, updatedAt: now() }; await put('events', ev); }
    },
    async getEventQuestions(id) { return (await get('evq:' + id)) || []; },
    async submitEventResult(ev, uid, data) { const r = (await get('evres')) || {}; r[ev + '_' + uid] = { ...data, ev, uid, at: now() }; await put('evres', r); },
    async eventResults(ev) { return Object.entries((await get('evres')) || {}).map(([id, v]) => ({ id, ...v })).filter((r) => r.ev === ev); },
    async myEventResults(uid) { const out = {}; for (const r of Object.values((await get('evres')) || {})) if (r.uid === uid) out[r.ev] = r; return out; },
    async updateEventResult(id, patch) { const r = (await get('evres')) || {}; if (r[id]) Object.assign(r[id], patch); await put('evres', r); },
    async createClaim(ev, uid, data) { const c = (await get('claims')) || {}; c[ev + '_' + uid] = { ...data, ev, uid, status: 'open', at: now() }; await put('claims', c); },
    async myClaims(uid) { const out = {}; for (const [id, c] of Object.entries((await get('claims')) || {})) if (c.uid === uid) out[c.ev] = { id, ...c }; return out; },
    async allClaims() { return Object.entries((await get('claims')) || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.at - a.at); },
    async updateClaim(id, patch) { const c = (await get('claims')) || {}; if (c[id]) Object.assign(c[id], patch, { updatedAt: now() }); await put('claims', c); },

    async listNews() { return ((await get('news')) || []).sort((a, b) => b.at - a.at); },
    async postNews(item) { const n = (await get('news')) || []; const id = 'n' + now().toString(36) + Math.random().toString(36).slice(2, 6); n.push({ id, ...item, at: now() }); await put('news', n); return id; },
    async deleteNews(id) { await put('news', ((await get('news')) || []).filter((x) => x.id !== id)); },

    async toTrash(kind, title, payload, by) {
      const id = 'tr' + now().toString(36) + Math.random().toString(36).slice(2, 6);
      const l = (await get('trash')) || [];
      l.push({ id, kind, title, by: by || '', at: now(), expiresAt: now() + 30 * DAY });
      await put('trash', l);
      await put('trash:' + id, JSON.parse(JSON.stringify(payload)));
      return id;
    },
    async listTrash() { return ((await get('trash')) || []).sort((a, b) => b.at - a.at); },
    async getTrashPayload(id) { return (await get('trash:' + id)) || null; },
    async removeTrash(id) { await put('trash', ((await get('trash')) || []).filter((x) => x.id !== id)); await del('trash:' + id); },

    async logActivity(uid, inc, info) {
      const day = dayOf(now());
      const d = (await get('daily:' + day)) || {};
      const u = d[uid] || { ms: 0, q: 0, x: 0, o: 0 };
      const add = (a, b) => { const o = { ...(a || {}) }; for (const [k, n] of Object.entries(b || {})) o[k] = (o[k] || 0) + n; return o; };
      d[uid] = { ...u, s: add(u.s, inc.s), p: add(u.p, inc.p), ch: add(u.ch, inc.ch), j: (u.j || 0) + (inc.j || 0), c: (u.c || 0) + (inc.c || 0), w: (u.w || 0) + (inc.w || 0), ms: u.ms + (inc.ms || 0), q: u.q + (inc.q || 0), x: u.x + (inc.x || 0), o: (u.o || 0) + (inc.o || 0), n: info.name || '', lv: info.level || '', g: info.group || '', last: now() };
      await put('daily:' + day, d);
    },
    async getDaily(days) { const out = {}; for (const d of days) out[d] = (await get('daily:' + d)) || {}; return out; },
  };
  return s;
}
