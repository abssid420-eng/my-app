// Data layer. Uses Firebase when js/config.js has a config, otherwise a DEMO store
// that keeps everything in this browser (IndexedDB + localStorage).
import { firebaseConfig } from './config.js';
import { defaultCurriculum } from './curriculum.js';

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
export function normalizePhone(input) {
  let p = String(input || '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[\s\-()]/g, '');
  if (p.startsWith('+')) p = p.slice(1);
  if (p.startsWith('880')) p = p.slice(2);
  else if (p.startsWith('88')) p = p.slice(2);
  return /^01[3-9]\d{8}$/.test(p) ? p : null;
}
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
    'auth/invalid-credential': 'ইমেইল বা পাসওয়ার্ড ভুল।',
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

// ---------------- Firebase ----------------
async function firebaseStore() {
  const [appM, authM, fsM] = await Promise.all([
    import(FB + 'firebase-app.js'),
    import(FB + 'firebase-auth.js'),
    import(FB + 'firebase-firestore.js'),
  ]);
  const app = appM.initializeApp(firebaseConfig);
  const auth = authM.getAuth(app);
  let db;
  try {
    db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }) });
  } catch {
    db = fsM.getFirestore(app);
  }
  const { doc, getDoc, setDoc, deleteDoc, collection, getDocs, addDoc, query, where, updateDoc, serverTimestamp, writeBatch, deleteField, limit } = fsM;
  const now = () => Date.now();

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
      const all = [];
      for (let i = 0; i < n; i++) {
        const p = await getDoc(doc(db, 'chapters', key, 'parts', String(i)));
        if (p.exists()) all.push(...JSON.parse(p.data().json));
      }
      return all;
    },
    async saveChapter(key, info, questions) {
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
      const snap = await getDocs(query(collection(db, 'errors'), limit(200)));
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
  };
  return s;
}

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

    async createTicket(t) {
      const list = (await get('tickets')) || [];
      const id = 't' + now().toString(36);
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
      const id = 'r' + now().toString(36);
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
      const eid = id || 'x' + now().toString(36);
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
  };
  return s;
}
