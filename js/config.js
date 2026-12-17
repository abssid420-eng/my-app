// ===== Firebase settings =====
// Paste the web app config from Firebase console (Project settings -> Your apps -> Web app).
// These values are public by design; the database is protected by firestore.rules.
// While this is null the app runs in DEMO mode: everything is saved only in this browser.
export const firebaseConfig = {
  apiKey: 'AIzaSyD_CNN6bdvh2IG2KqYuGvB5G3K55pfL9D4',
  authDomain: 'orbit-academy-4f898.firebaseapp.com',
  projectId: 'orbit-academy-4f898',
  storageBucket: 'orbit-academy-4f898.firebasestorage.app',
  messagingSenderId: '57928567508',
  appId: '1:57928567508:web:8159390e7caf12ea8e0941',
};

// ===== App rules (from the MCQ Pro handwritten notes) =====
// App Check: proves a request comes from this site (public reCAPTCHA Enterprise site key).
// Monitoring only until it is enforced in the Firebase console.
export const APPCHECK_SITE_KEY = '6LcTJkcuAAAAAJYE-KzznRKm8OpVsskiISjGxeIZ';
export const APPCHECK_HOST = 'orbitacademyonline.com';
export const APPCHECK_HOSTS = ['orbitacademyonline.com', 'www.orbitacademyonline.com', 'orbit-academy-4f898.web.app', 'abssid420-eng.github.io'];

export const APP_NAME = 'Orbit Academy';
export const APP_TAGLINE = 'MCQ Pro · SSC ও HSC';

// Question standards. Each chapter can have a separate MCQ bank per standard, and a
// student works in one standard at a time (never mixed).
// groups: null = every group; otherwise only those groups see it.
export const TRACKS = {
  board: {
    id: 'board', name: 'বোর্ড স্ট্যান্ডার্ড', short: 'বোর্ড', icon: '', goal: 'HSC/SSC বোর্ড পরীক্ষা',
    levels: ['ssc', 'hsc'], groups: null,
    exam: { questions: 25, minutes: 25, pass: 23, target: 24 }, // 25-এ 23 (90%+), পরের টার্গেট 24
  },
  medical: {
    id: 'medical', name: 'মেডিকেল ভর্তি স্ট্যান্ডার্ড', short: 'মেডিকেল', icon: '', goal: 'মেডিকেল ভর্তি পরীক্ষা',
    levels: ['hsc'], groups: ['science'],
    exam: { questions: 100, minutes: 60, pass: 90, target: 95 },
  },
  varsity: {
    id: 'varsity', name: 'বিশ্ববিদ্যালয় ভর্তি স্ট্যান্ডার্ড', short: 'বিশ্ববিদ্যালয়', icon: '', goal: 'বিশ্ববিদ্যালয় ভর্তি পরীক্ষা',
    levels: ['hsc'], groups: null,
    exam: { questions: 50, minutes: 50, pass: 45, target: 48 },
  },
  engineering: {
    id: 'engineering', name: 'ইঞ্জিনিয়ারিং ভর্তি স্ট্যান্ডার্ড', short: 'ইঞ্জিনিয়ারিং', icon: '', goal: 'ইঞ্জিনিয়ারিং ভর্তি পরীক্ষা',
    levels: ['hsc'], groups: ['science'],
    exam: { questions: 50, minutes: 60, pass: 45, target: 48 },
  },
};

export const tracksFor = (level, group) =>
  Object.values(TRACKS).filter((t) => t.levels.includes(level) && (!group || !t.groups || t.groups.includes(group)));

// Exam rules of a standard; the admin can change them in settings (settings.trackRules).
export function trackExam(trackId, settings = {}) {
  const t = TRACKS[trackId] || TRACKS.board;
  const custom = (settings.trackRules || {})[t.id] || {};
  const e = { ...t.exam };
  for (const k of ['questions', 'minutes', 'pass', 'target']) if (Number(custom[k]) > 0) e[k] = Number(custom[k]);
  e.pass = Math.min(e.pass, e.questions);
  e.target = Math.min(Math.max(e.target, e.pass), e.questions);
  return { ...e, id: t.id, name: `${t.short} মডেল টেস্ট` };
}

// Bangla medium and English Version have separate MCQ banks.
export const VERSIONS = {
  bn: { id: 'bn', name: 'বাংলা ভার্সন', short: 'বাংলা' },
  en: { id: 'en', name: 'English Version', short: 'English' },
};

// A chapter's MCQ bank for one standard and version.
// Bangla board keeps the plain chapter key; e.g. hsc_physics1_c01.medical, hsc_physics1_c01.board.en
export const bankKey = (chKey, track, ver) => {
  const t = track || 'board';
  if (ver === 'en') return `${chKey}.${t}.en`;
  return t !== 'board' ? `${chKey}.${t}` : chKey;
};
export const splitBank = (key) => {
  const [ck, track, ver] = String(key).split('.');
  return { ck, track: track || 'board', ver: ver === 'en' ? 'en' : 'bn' };
};

export const GROUPS = {
  common: 'আবশ্যিক',
  science: 'বিজ্ঞান',
  business: 'ব্যবসায় শিক্ষা',
  humanities: 'মানবিক',
};

// While the app is still being built: every open phone or computer checks for a new version every
// half minute and reloads itself at once, so a change shows up in real time.
// When the app is final, set this to false: then a new version waits for the next page change instead.
export const REALTIME_UPDATE = true;

// The institution's public contact details, shown in the footer and given to search engines.
// (the phone and address are the same on Google Maps, so Google trusts that they belong together)
export const ORG = {
  name: 'Orbit Academy',
  phone: '01940397703',
  whatsapp: '01940397703',
  since: '২০২৪',
  address: '১৫, মোস্তফা মিয়া প্লাজা (মোস্তফা প্লাজা), ২৭ চাপাইন রোড, ডগরমুড়া — শাহবাগ ৩ রাস্তার মোড়, সাভার, ঢাকা ১৩৪৩',
  map: 'https://maps.app.goo.gl/rNDx8gxpXXptneZU6',
  facebook: 'https://www.facebook.com/orbitacademyonline/',
  youtube: 'https://www.youtube.com/@OrbitAcademyOnline',
  email: '',
  hours: 'প্রতিদিন সকাল ৮টা থেকে রাত ১১টা',
};

// The values above are only the starting ones: the owner changes them in admin → ওয়েবসাইটের পাতা
// (saved in config/siteinfo). The last saved values are remembered for the next visit.
export const CONTACT_KEYS = ['phone', 'whatsapp', 'email', 'address', 'hours', 'map', 'facebook', 'youtube'];
const WA_TEXT = encodeURIComponent('আসসালামু আলাইকুম, Orbit Academy সম্পর্কে জানতে চাই।');
export const waLink = () => `https://wa.me/88${ORG.whatsapp}?text=${WA_TEXT}`;
const bn = (s) => String(s).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

// fills every [data-org] place on the screen with the current values
export function paintContact(el = document) {
  el.querySelectorAll('[data-org]').forEach((n) => {
    const k = n.dataset.org;
    if (k === 'wa') n.href = waLink();
    else if (k === 'phone') { n.href = `tel:+88${ORG.phone}`; n.textContent = bn(ORG.phone); }
    else if (k === 'email') { n.hidden = !ORG.email; n.href = `mailto:${ORG.email}`; n.textContent = ORG.email; }
    else if (k === 'address') n.textContent = ORG.address;
    else if (ORG[k]) n.href = ORG[k];
  });
}

export function applyContact(values) {
  for (const k of CONTACT_KEYS) if (values && typeof values[k] === 'string' && values[k]) ORG[k] = values[k];
}
try { applyContact(JSON.parse(localStorage.getItem('orbit_contact') || 'null')); } catch (e) { /* first visit */ }
