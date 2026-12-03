// ===== Firebase settings =====
// Paste the web app config from Firebase console (Project settings -> Your apps -> Web app).
// These values are public by design; the database is protected by firestore.rules.
// While this is null the app runs in DEMO mode: everything is saved only in this browser.
export const firebaseConfig = null;

// ===== App rules (from the MCQ Pro handwritten notes) =====
export const APP_NAME = 'Orbit Academy';
export const APP_TAGLINE = 'MCQ Pro · SSC ও HSC';

export const EXAM_MODES = {
  board: {
    id: 'board',
    name: 'বোর্ড মডেল টেস্ট',
    questions: 25,
    minutes: 25,
    pass: 23, // 25-এ 23 হলে অধ্যায় শেষ (90%+)
    target: 24, // পরের টার্গেট 24/25
    levels: ['ssc', 'hsc'],
  },
  medical: {
    id: 'medical',
    name: 'মেডিকেল মডেল টেস্ট',
    questions: 100,
    minutes: 60,
    pass: 90,
    target: 95,
    levels: ['hsc'],
  },
};

export const GROUPS = {
  common: 'আবশ্যিক',
  science: 'বিজ্ঞান',
  business: 'ব্যবসায় শিক্ষা',
  humanities: 'মানবিক',
};
