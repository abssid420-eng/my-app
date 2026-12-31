// What a partner can ask of us, and what we tell them: "this order is mine" (a sale that came without their code
// or link), a sample book for a video, our news on their home page; and a refunded course leaving their income.
// partnerHelp/{id} is closed to browsers. promo.js hands over its helpers and passes the promoHelp… calls here.
const DAY = 86400000;
const COLS = ['guestOrders', 'orders'];

// signs worth a look before paying: one number or address ordering again and again, or many parcels coming back
function warnings(inf, orders) {
  const own = (o) => String(o.phone || '').replace(/\D/g, '').slice(-11) === inf.phone; const l = orders.filter((o) => !own(o) && o.phone); const out = [];
  const most = (f) => { const c = {}; for (const o of l) { const k = f(o); if (k) c[k] = (c[k] || 0) + 1; } return Math.max(0, ...Object.values(c)); };
  const ph = most((o) => String(o.phone).replace(/\D/g, '').slice(-11)); if (ph >= 3) out.push({ k: 'phone', n: ph });
  const ad = most((o) => { const a = String(o.address || '').toLowerCase().replace(/[\s,.।-]+/g, ''); return a.length > 11 ? a : ''; }); if (ad >= 3) out.push({ k: 'addr', n: ad });
  const end = l.filter((o) => ['delivered', 'returned', 'cancelled'].includes(o.status)); const back = end.filter((o) => o.status !== 'delivered').length;
  if (end.length >= 5 && back / end.length >= 0.4) out.push({ k: 'back', n: Math.round((back / end.length) * 100) });
  return out;
}

module.exports = ({ bad, int, str, digits, note, tellOwners }) => {
  const mine = async (db, uid) => (await db.collection('partnerHelp').where('uid', '==', uid).get()).docs.map((x) => { const { by, order, ...y } = x.data(); return { ...y, id: x.id }; }).sort((a, b) => b.at - a.at).slice(0, 20);
  const open = async (db) => (await db.collection('partnerHelp').where('st', '==', 'new').get()).docs.map((x) => ({ ...x.data(), id: x.id })).sort((a, b) => a.at - b.at);
  const news = async (db) => { const n = (await db.doc('influencerTop/news').get()).data() || {}; return n.text ? { text: n.text, en: n.en || '', at: n.at } : null; };
  const infOf = async (db, code) => (code ? ((await db.doc(`coupons/${code}`).get()).data() || {}).inf || '' : '');
  // the buyer's orders of the last 60 days, and whose each one is now
  async function find(db, h) {
    const l = [];
    for (const col of COLS) for (const x of (await db.collection(col).where('phone', '==', h.phone).get()).docs) { const o = x.data(); if ((o.createdAt || 0) > h.at - 60 * DAY) l.push({ col, id: x.id, o }); } // eslint-disable-line no-await-in-loop
    return Promise.all(l.sort((a, b) => b.o.createdAt - a.o.createdAt).slice(0, 10).map(async ({ col, id, o }) => ({ col, id, title: str(o.title, 90), name: str(o.name, 60), total: o.total || 0, status: o.status || 'new', at: o.createdAt, owner: (await infOf(db, o.coupon)) ? o.coupon : o.aff || '' })));
  }

  async function handle(db, uid, d, staff) {
    const now = Date.now(); const f = d.data || {};
    if (d.do === 'promoHelpClaim' || d.do === 'promoHelpSample') {
      const inf = (await db.doc(`influencers/${uid}`).get()).data(); if (!inf) bad('অনুমোদনের পর এটা চালু হবে।', 'failed-precondition', 'This opens after your approval.');
      const old = await mine(db, uid); let x;
      if (d.do === 'promoHelpClaim') {
        x = { type: 'claim', phone: digits(f.phone), note: str(f.note, 300) };
        if (!/^01[3-9]\d{8}$/.test(x.phone)) bad('ক্রেতার সঠিক মোবাইল নম্বর দিন।', 'invalid-argument', 'Write the buyer’s correct mobile number.');
        if (x.phone === inf.phone) bad('নিজের নম্বরের অর্ডারে কমিশন নেই।', 'failed-precondition', 'Orders from your own number earn nothing.');
        if (old.some((h) => h.type === 'claim' && h.phone === x.phone && h.st === 'new')) bad('এই নম্বর নিয়ে আগেই জানিয়েছেন, আমরা দেখছি।', 'failed-precondition', 'You have told us about this number already.');
        if (old.filter((h) => h.type === 'claim' && h.st === 'new').length >= 5) bad('আগেরগুলোর উত্তর পাওয়ার পর আবার জানান।', 'failed-precondition', 'Wait for our answer to the earlier ones.');
      } else {
        x = { type: 'sample', item: str(f.item, 120), name: str(f.name, 60), phone: digits(f.phone), address: str(f.address, 300), note: str(f.note, 300) };
        if (!x.item) bad('কোন বই চান বাছুন।', 'invalid-argument', 'Choose a book.');
        if (!/^01[3-9]\d{8}$/.test(x.phone)) bad('সঠিক মোবাইল নম্বর দিন।', 'invalid-argument', 'Write a correct mobile number.');
        if (x.name.length < 2 || x.address.length < 10) bad('নাম আর জেলাসহ পুরো ঠিকানা লিখুন।', 'invalid-argument', 'Write your name and full address with the district.');
        if (old.some((h) => h.type === 'sample' && h.st === 'new')) bad('আগের অনুরোধটা আমরা দেখছি।', 'failed-precondition', 'We are looking at your earlier request.');
      }
      await db.collection('partnerHelp').doc().set({ ...x, uid, who: inf.name, code: inf.code, st: 'new', at: now });
      await tellOwners(db, x.type === 'claim' ? 'পার্টনার: "অর্ডারটা আমার"' : 'পার্টনার ভিডিওর জন্য বই চেয়েছেন', `${inf.name}${x.item ? `: ${x.item}` : ''}`);
      return { ok: true };
    }
    if (!staff) bad('এই কাজের অনুমতি নেই।', 'permission-denied');
    if (d.do === 'promoHelpNews') { await db.doc('influencerTop/news').set({ text: str(f.text, 400), en: str(f.en, 400), at: now, by: uid }); return { ok: true }; }
    // a course refunded in the app: its commission leaves the partner's income (or comes back, if marked by mistake)
    if (d.do === 'promoHelpSale') {
      const r = db.doc(`affSales/${/^[\w-]{3,200}$/.test(d.id) ? d.id : 'none'}`); if (!(await r.get()).exists) bad('বিক্রিটা পাওয়া যায়নি।', 'not-found');
      await r.set({ status: d.back ? 'returned' : 'delivered', statusBy: uid, statusAt: now }, { merge: true }); return { ok: true };
    }
    const hRef = db.doc(`partnerHelp/${/^[\w-]{4,60}$/.test(d.id) ? d.id : 'none'}`); const h = (await hRef.get()).data(); if (!h) bad('অনুরোধ পাওয়া যায়নি।', 'not-found');
    if (d.do === 'promoHelpFind') return { ok: true, list: await find(db, h) };
    if (d.do === 'promoHelpSet') {
      if (h.st !== 'new') bad('এটার উত্তর আগেই দেওয়া হয়েছে।'); const yes = d.st === 'yes'; const why = str(f.why, 200); let msg;
      if (!yes && why.length < 3) bad('কারণ লিখুন, পার্টনার এটা দেখবেন।', 'invalid-argument');
      const up = { st: yes ? 'yes' : 'no', why, doneAt: now, by: uid };
      if (yes && h.type === 'claim') {
        const o = (await find(db, h)).find((x) => x.col === f.col && x.id === f.order); if (!o) bad('অর্ডার বাছুন।', 'invalid-argument');
        if (o.owner) bad(`এই অর্ডার আগে থেকেই ${o.owner} কোডের পার্টনারের।`);
        await db.doc(`${o.col}/${o.id}`).set({ aff: h.code, by: 'claim' }, { merge: true }); up.order = `${o.col}/${o.id}`;
        msg = ['অর্ডারটা আপনার নামে যোগ হয়েছে', o.title, 'The order is now yours', 'See it in your list of orders.'];
      } else if (yes) msg = ['ভিডিওর জন্য বই পাঠাচ্ছি', `${h.item}${why ? ` · ${why}` : ''}`, 'We are sending your sample book', why || 'It will reach you by courier.'];
      else msg = [h.type === 'claim' ? 'অর্ডারটা যোগ করা গেল না' : 'এবার নমুনা বই দেওয়া গেল না', why, h.type === 'claim' ? 'The order could not be added' : 'No sample book this time', why];
      await hRef.set(up, { merge: true }); await db.collection('notes').doc().set(note(h.uid, ...msg)); return { ok: true };
    }
    return bad('অনুরোধটা বোঝা যায়নি।', 'invalid-argument');
  }
  return { handle, mine, open, news };
};
module.exports.warnings = warnings;
