// Influencer partners: a promo code each, a commission on the Combined Book orders made with it, an advance
// for their videos that is taken off the commission first. influencers/{uid} is closed to browsers: the
// partner's page (#/partner) and the admin page get everything from here.
// Nothing is stored per order. The figures are worked out from the orders themselves every time, so a new
// order shows at once and a returned parcel leaves the income by itself.
const { HttpsError } = require('firebase-functions/v2/https');

const bad = (m, code = 'failed-precondition') => { throw new HttpsError(code, m); };
const COLS = ['guestOrders', 'orders'];
const BOOK_ID = /^(hm|set-)/; // the Combined Books and their sets
const COURSE_ID = /^(crs-hm|cpl-hm)/; // their video courses: count only when the deal says so
const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));
const str = (v, n) => String(v || '').trim().slice(0, n);
const digits = (p) => String(p || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '').replace(/^88/, '');
const link = (v) => { const u = str(v, 300); return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };

// a buyer is shown by the first name only; phone and address never leave the shop
function firstName(n) {
  const w = String(n || '').trim().split(/\s+/).filter((x) => !/^(md|mst|mohammad|muhammad|মো|মোঃ|মোছাঃ|মোহাম্মদ|মুহাম্মদ)[.:]*$/i.test(x));
  return (w[0] || 'শিক্ষার্থী').slice(0, 16);
}
// the commission rate on the day of the order: a later change never touches older orders
function rateAt(inf, at) {
  const l = [...(inf.rates || [])].sort((a, b) => a.at - b.at);
  let r = l[0] ? l[0].pct : 0;
  for (const x of l) if (x.at <= at) r = x.pct;
  return r;
}
const stateOf = (s) => (s === 'delivered' ? 'done' : s === 'cancelled' || s === 'returned' ? 'lost' : s === 'shipped' ? 'sent' : 'new');

// what one order brings: the price of the books in it, less their share of the discount; no delivery charge
function amountOf(inf, o) {
  const items = Array.isArray(o.items) ? o.items : [];
  const sum = (l) => l.reduce((a, i) => a + (Number(i.price) || 0) * (Number(i.qty) || 0), 0);
  const all = sum(items);
  const mine = sum(items.filter((i) => BOOK_ID.test(i.id) || (inf.course && COURSE_ID.test(i.id))));
  const base = all > 0 ? mine - (Number(o.discount) || 0) * (mine / all) : 0;
  const pct = rateAt(inf, o.createdAt || 0);
  return { base: Math.round(base), pct, amt: Math.floor((Math.round(base) * pct) / 100) };
}

function work(inf, orders) {
  const rows = [];
  for (const o of orders) {
    if (digits(o.phone) === inf.phone || (o.uid && o.uid === inf.uid)) continue; // their own purchase
    const a = amountOf(inf, o);
    if (!a.base) continue; // nothing of the deal in this order
    rows.push({ at: o.createdAt || 0, who: firstName(o.name), area: str(o.district, 24), title: str(o.title, 90), st: stateOf(o.status), ...a });
  }
  rows.sort((a, b) => b.at - a.at);
  const add = (...st) => rows.filter((r) => st.includes(r.st)).reduce((s, r) => s + r.amt, 0);
  const cnt = (...st) => rows.filter((r) => st.includes(r.st)).length;
  const earned = add('done');
  const advance = Number(inf.advance) || 0;
  const paid = (inf.pays || []).reduce((s, p) => s + p.amt, 0);
  return {
    rows,
    sum: {
      orders: rows.length, way: cnt('new', 'sent'), done: cnt('done'), lost: cnt('lost'),
      earned, coming: add('new', 'sent'), advance, adjusted: Math.min(advance, earned), advLeft: Math.max(0, advance - earned),
      paid, due: Math.max(0, earned - advance - paid),
    },
  };
}

async function ordersOf(db, code) {
  const got = await Promise.all(COLS.map((c) => db.collection(c).where('coupon', '==', code).get()));
  return got.flatMap((s) => s.docs.map((d) => d.data()));
}
async function board(db, inf) {
  const [orders, cs] = await Promise.all([ordersOf(db, inf.code), db.doc(`coupons/${inf.code}`).get()]);
  const c = cs.data() || {};
  const w = work(inf, orders);
  return {
    name: inf.name, page: inf.page || '', code: inf.code, active: c.active === true, pct: rateAt(inf, Date.now()), course: !!inf.course,
    offer: { kind: c.kind || 'pct', value: c.value || 0, max: c.max || 0, gift: c.pgift || '' },
    videosDue: inf.videosDue || 0, videos: inf.videos || [], pays: [...(inf.pays || [])].sort((a, b) => b.at - a.at), advanceAt: inf.advanceAt || 0,
    ...w.sum, rows: w.rows.slice(0, 300),
  };
}

async function shopStaff(db, uid) {
  const a = (await db.doc(`admins/${uid}`).get()).data();
  return !!a && (a.role !== 'teacher' || (Array.isArray(a.perms) && a.perms.includes('shop')));
}

async function handle(db, uid, d) {
  const staff = d.uid || /^promo(All|Save|Pay|PayDel)$/.test(d.do) ? await shopStaff(db, uid) : false;
  if (d.uid && (!staff || !/^[\w-]{6,128}$/.test(String(d.uid)))) bad('এই পাতা দেখার অনুমতি নেই।', 'permission-denied');
  const who = d.uid ? String(d.uid) : uid;
  const ref = db.doc(`influencers/${who}`);

  if (d.do === 'promoMine') {
    const inf = (await ref.get()).data();
    return inf ? { ok: true, ...(await board(db, { ...inf, uid: who })) } : { ok: false };
  }
  // the partner (or the shop for them) adds a video's link, or takes one off
  if (d.do === 'promoVideo') {
    await db.runTransaction(async (t) => {
      const inf = (await t.get(ref)).data();
      if (!inf) bad('পার্টনার অ্যাকাউন্ট পাওয়া যায়নি।', 'not-found');
      let videos = inf.videos || [];
      if (d.remove) videos = videos.filter((v) => v.id !== d.remove);
      else {
        const url = link(d.url);
        if (!url) bad('ভিডিওর পুরো লিংক দিন (https:// দিয়ে শুরু)।', 'invalid-argument');
        if (videos.some((v) => v.url === url)) bad('এই ভিডিওটা আগেই যোগ করা আছে।');
        if (videos.length >= 50) bad('আর ভিডিও যোগ করা যাচ্ছে না।');
        videos = [...videos, { id: Date.now().toString(36), url, title: str(d.title, 80), at: Date.now() }];
      }
      t.update(ref, { videos });
    });
    return { ok: true };
  }

  if (!staff) bad('এই কাজের অনুমতি নেই।', 'permission-denied');
  if (d.do === 'promoAll') {
    const all = (await db.collection('influencers').get()).docs.map((x) => ({ ...x.data(), uid: x.id }));
    const list = await Promise.all(all.map(async (inf) => {
      const { rows, ...b } = await board(db, inf);
      const c = (await db.doc(`coupons/${inf.code}`).get()).data() || {};
      return { uid: inf.uid, phone: inf.phone, note: inf.note || '', giftEn: c.pgiftEn || '', createdAt: inf.createdAt || 0, ...b };
    }));
    return { ok: true, list: list.sort((a, b) => b.createdAt - a.createdAt) };
  }
  if (d.do === 'promoSave') {
    const f = d.data || {};
    let id = d.uid ? who : '';
    if (!id) {
      const ph = digits(f.phone);
      if (!/^01[3-9]\d{8}$/.test(ph)) bad('সঠিক মোবাইল নম্বর দিন।', 'invalid-argument');
      id = ((await db.doc(`phones/${ph}`).get()).data() || {}).uid || '';
      if (!id) bad('এই নম্বরে Orbit Academy-তে কোনো অ্যাকাউন্ট নেই। আগে ইনফ্লুয়েন্সারকে এই নম্বর দিয়ে অ্যাকাউন্ট খুলতে বলুন।', 'not-found');
      f.phone = ph;
    }
    const name = str(f.name, 60); const code = str(f.code, 20).toUpperCase();
    if (!name) bad('নাম দিন।', 'invalid-argument');
    if (!/^[A-Z0-9-]{3,20}$/.test(code) || /^R[0-9A-Z]{6}$/.test(code)) bad('কোড ৩ থেকে ২০ অক্ষরের দিন, শুধু A–Z আর 0–9 (R দিয়ে শুরু ৭ অক্ষরের কোড ছাত্রদের জন্য রাখা)।', 'invalid-argument');
    const kind = f.kind === 'flat' ? 'flat' : 'pct';
    const pct = int(f.pct, 0, 40); const now = Date.now();
    const iRef = db.doc(`influencers/${id}`); const cRef = db.doc(`coupons/${code}`);
    await db.runTransaction(async (t) => {
      const old = (await t.get(iRef)).data(); const c = (await t.get(cRef)).data();
      if (!d.uid && old) bad('এই নম্বরের ইনফ্লুয়েন্সার আগেই যোগ করা আছে।');
      if (old && old.code !== code) bad('কোড একবার দিলে আর বদলানো যায় না, আগের অর্ডারগুলো এই কোডেই আছে।');
      if (c && c.inf !== id) bad('এই কোড আগেই অন্য কাজে ব্যবহার হচ্ছে, অন্য একটা কোড দিন।');
      const rates = (old && old.rates) || [];
      const last = [...rates].sort((a, b) => a.at - b.at).pop();
      const advance = int(f.advance, 0, 1000000);
      t.set(iRef, {
        name, page: link(f.page), code, course: !!f.course, note: str(f.note, 200), videosDue: int(f.videosDue, 0, 50), advance,
        advanceAt: advance ? (old && old.advance === advance && old.advanceAt) || now : 0,
        rates: !last ? [{ at: 0, pct }] : last.pct === pct ? rates : [...rates, { at: now, pct }],
        ...(old ? {} : { phone: f.phone, videos: [], pays: [], createdAt: now, by: uid }), updatedAt: now,
      }, { merge: true });
      t.set(cRef, {
        inf: id, kind, value: int(f.value, 0, kind === 'pct' ? 50 : 2000), max: int(f.max, 0, 5000), min: 0, until: 0, active: f.active !== false,
        pgift: str(f.gift, 60), pgiftEn: str(f.giftEn, 60), note: `ইনফ্লুয়েন্সার: ${name}`, ...(c ? {} : { createdAt: now }), updatedAt: now,
      }, { merge: true });
      if (!old) t.set(db.collection('notes').doc(), { to: id, title: 'পার্টনার ড্যাশবোর্ড চালু হয়েছে', body: `আপনার প্রোমো কোড ${code}। কে কোড ব্যবহার করল আর কত আয় হলো, ড্যাশবোর্ডে দেখুন।`, link: '#/partner', read: false, at: now });
    });
    return { ok: true, uid: id };
  }
  if (d.do === 'promoPay' || d.do === 'promoPayDel') {
    if (!d.uid) bad('ইনফ্লুয়েন্সার বাছুন।', 'invalid-argument');
    const amt = int(d.amt, 0, 1000000);
    if (d.do === 'promoPay' && !amt) bad('টাকার অঙ্ক দিন।', 'invalid-argument');
    await db.runTransaction(async (t) => {
      const inf = (await t.get(ref)).data();
      if (!inf) bad('ইনফ্লুয়েন্সার পাওয়া যায়নি।', 'not-found');
      const pays = inf.pays || [];
      const now = Date.now();
      t.update(ref, { pays: d.do === 'promoPayDel' ? pays.filter((p) => p.id !== d.id) : [...pays, { id: now.toString(36), amt, note: str(d.note, 60), at: now, by: uid }] });
      if (d.do === 'promoPay') t.set(db.collection('notes').doc(), { to: who, title: 'কমিশন পাঠানো হয়েছে', body: `${amt} টাকা আপনাকে পাঠানো হয়েছে।`, link: '#/partner', read: false, at: now });
    });
    return { ok: true };
  }
  return bad('অনুরোধটা বোঝা যায়নি।', 'invalid-argument');
}

exports.promoRules = { handle, work, amountOf, firstName, rateAt };
