// Daily reminders that become phone notifications (every notes/{id} is pushed by pushNote):
// - admissionReminders: for each exam a student keeps in "আমার লিস্ট" (users/{uid}.admSaved), one note
//   when the application closes within 3 days and one the day before the exam. Sent keys are kept in
//   users/{uid}.admSent so nothing is sent twice.
// - cartReminders: a cart left for about a day (carts/{uid}, kept by the shop page) gets one note.
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { getFirestore } = require('firebase-admin/firestore');

const DAY = 86400000;
const BN = '০১২৩৪৫৬৭৮৯';
const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);
// dates in config/admission are Bangladesh local time without a zone
const dhaka = (s) => { if (!s) return 0; const t = Date.parse(`${String(s).length <= 10 ? `${s}T00:00` : String(s).slice(0, 16)}:00+06:00`); return Number.isFinite(t) ? t : 0; };
const OPTS = { timeZone: 'Asia/Dhaka', region: 'asia-south1', maxInstances: 1 };

// what to send one student; pure, so it can be tested
function admissionNotes(exams, saved, sent, now) {
  const out = [];
  for (const id of saved || []) {
    const e = exams.get(id);
    if (!e) continue;
    const end = dhaka(e.appEnd);
    // two reminders before the application closes: about 3 days before, and on the last day
    if (end > now && end - now <= 1.2 * DAY && !sent.has(`${id}:app1`)) {
      out.push({ key: `${id}:app1`, title: 'আজই আবেদনের শেষ সুযোগ', body: `${e.name} — আবেদনের সময় শেষ হচ্ছে। এখনো আবেদন না করলে এখনই করে ফেলো।`, link: `#/admission/e/${id}` });
      sent.add(`${id}:app`); // no need for the 3-day note any more
    } else if (end > now && end - now <= 3 * DAY && !sent.has(`${id}:app`)) {
      const d = Math.max(1, Math.ceil((end - now) / DAY));
      out.push({ key: `${id}:app`, title: 'আবেদনের শেষ সময় কাছে', body: `${e.name} — আবেদন শেষ হবে ${bn(d)} দিনের মধ্যে। এখনই আবেদন করে ফেলো।`, link: `#/admission/e/${id}` });
    }
    const at = dhaka(e.date);
    if (at > now && at - now <= 1.6 * DAY && !sent.has(`${id}:exam`)) {
      out.push({ key: `${id}:exam`, title: 'কাল ভর্তি পরীক্ষা', body: `${e.name}${e.time ? ` — ${e.time}` : ''}। প্রবেশপত্র আর চেকলিস্ট দেখে নাও, শুভকামনা!`, link: `#/admission/e/${id}` });
    }
  }
  return out;
}

exports.admissionReminders = onSchedule({ ...OPTS, schedule: 'every day 09:00' }, async () => {
  const db = getFirestore();
  const cfg = (await db.doc('config/admission').get()).data() || {};
  const exams = new Map((cfg.exams || []).map((e) => [e.id, e]));
  if (!exams.size) return;
  const now = Date.now();
  const users = await db.collection('users').where('admSaved', '!=', null).get();
  for (const doc of users.docs) {
    const u = doc.data();
    const sent = new Set(u.admSent || []);
    const notes = admissionNotes(exams, u.admSaved, sent, now);
    if (!notes.length) continue;
    const batch = db.batch();
    for (const n of notes) {
      batch.set(db.collection('notes').doc(), { to: doc.id, title: n.title, body: n.body, link: n.link, read: false, at: now });
      sent.add(n.key);
    }
    batch.set(doc.ref, { admSent: [...sent].slice(-200) }, { merge: true });
    await batch.commit();
  }
});

exports.cartReminders = onSchedule({ ...OPTS, schedule: 'every day 19:00' }, async () => {
  const db = getFirestore();
  const now = Date.now();
  // left between about 20 hours and 3 days ago, and not reminded yet
  const snap = await db.collection('carts').where('at', '>=', now - 3 * DAY).where('at', '<=', now - 20 * 3600000).get();
  for (const doc of snap.docs) {
    const c = doc.data();
    if (c.remindedAt || !(c.items || []).length) continue;
    const n = c.items.reduce((a, x) => a + (x.qty || 1), 0);
    const first = (c.items[0] && c.items[0].title) || 'বই';
    await db.collection('notes').add({ to: doc.id, title: 'তোমার কার্টে বই অপেক্ষা করছে', body: `${first}${n > 1 ? ` সহ ${bn(n)}টি` : ''} — অর্ডারটা শেষ করে ফেলো, বই দ্রুত পৌঁছে যাবে।`, link: '#/cart', read: false, at: now });
    await doc.ref.set({ remindedAt: now }, { merge: true });
  }
});

exports.admissionPure = { admissionNotes, dhaka };

exports.admissionNotes = admissionNotes; // for functions/admission.test.js
