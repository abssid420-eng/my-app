// Influencer partners: a promo code each, a commission on the Combined Book orders made with it, an advance
// for their videos that is taken off the commission first. influencers/{uid} is closed to browsers: the
// partner's page (#/partner) and the admin page get everything from here.
// Nothing is stored per order. The figures are worked out from the orders themselves every time, so a new
// order shows at once and a returned parcel leaves the income by itself.
const { HttpsError } = require('firebase-functions/v2/https');

// every message a partner can see has its English for the English site (js/store.js shows details.en)
const bad = (m, code = 'failed-precondition', en = '') => { throw new HttpsError(code, m, en ? { en } : undefined); };
const MIN_OUT = 500; // the least a partner can withdraw at once
const PAY_DAYS = 3; // money is sent within this many working days
const LOCK = 24 * 3600000; // no withdrawal for this long after the receiving account is changed
const DAY = 86400000;
const dayOf = (t) => new Date(t + 216e5).toISOString().slice(0, 10); // Bangladesh date
const COLS = ['guestOrders', 'orders'];
const COURSE_ID = /^(crs-|cpl-|course:)/; // courses count when the deal says so; every other product always does
const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));
const str = (v, n) => String(v || '').trim().slice(0, n);
const digits = (p) => String(p || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '').replace(/^88/, '');
const link = (v) => { const u = str(v, 300); return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };

// a buyer is shown by the first name only; phone and address never leave the shop
function firstName(n) {
  const w = String(n || '').trim().split(/\s+/).filter((x) => !/^(md|mst|mohammad|muhammad|মো|মোঃ|মোছাঃ|মোহাম্মদ|মুহাম্মদ)[.:]*$/i.test(x));
  return (w[0] || 'শিক্ষার্থী').slice(0, 16);
}
// the commission rates on the day of the order: a later change never touches older orders.
// pct = the partner's own buyers (or an unknown source), ad = buyers our own ad brought (order.oad)
const AD_PCT = 1;
function ratesAt(inf, at) {
  const l = [...(inf.rates || [])].sort((a, b) => a.at - b.at);
  let r = l[0] || { pct: 0 };
  for (const x of l) if (x.at < at) r = x;
  return { pct: r.pct, ad: r.ad === undefined ? AD_PCT : r.ad };
}
const rateAt = (inf, at) => ratesAt(inf, at).pct;
const stateOf = (s) => (s === 'delivered' ? 'done' : s === 'cancelled' || s === 'returned' ? 'lost' : s === 'shipped' ? 'sent' : 'new');

// what one order brings: the price of the products in it, less their share of the discount; no delivery charge
function amountOf(inf, o) {
  const items = Array.isArray(o.items) ? o.items : [];
  const sum = (l) => l.reduce((a, i) => a + (Number(i.price) || 0) * (Number(i.qty) || 0), 0);
  const all = sum(items);
  const mine = sum(items.filter((i) => inf.course || !COURSE_ID.test(i.id)));
  const base = all > 0 ? mine - (Number(o.discount) || 0) * (mine / all) : 0;
  const rt = ratesAt(inf, o.createdAt || 0); const ad = o.oad === true; const pct = ad ? rt.ad : rt.pct;
  return { base: Math.round(base), pct, ...(ad ? { ad } : {}), amt: Math.floor((Math.round(base) * pct) / 100) };
}
// a bonus for every n delivered orders the partner brought (not the ones from our own ad). A changed rule starts counting afresh from the change, so what was
// already earned under the old one stays.
function bonusOf(inf, rows) {
  const l = [...(inf.bonuses || [])].sort((a, b) => a.at - b.at);
  let got = 0; let now = { n: 0, amt: 0, have: 0 };
  l.forEach((b, i) => {
    const end = l[i + 1] ? l[i + 1].at : Infinity;
    const c = b.n > 0 ? rows.filter((x) => x.st === 'done' && !x.ad && x.at > b.at && x.at <= end).length : 0;
    if (b.n > 0) got += Math.floor(c / b.n) * b.amt;
    now = b.n > 0 && b.amt > 0 ? { n: b.n, amt: b.amt, have: c % b.n } : { n: 0, amt: 0, have: 0 };
  });
  return { got, ...now };
}

const planRules = require('./partnerplan'); // the month's steps, the weekly goal and boosts, the same for every partner
function work(inf, orders, plan = null) {
  const rows = [];
  for (const o of orders) {
    if (digits(o.phone) === inf.phone || (o.uid && o.uid === inf.uid)) continue; // their own purchase
    const a = amountOf(inf, o);
    if (!a.base) continue; // nothing of the deal in this order
    rows.push({ at: o.createdAt || 0, who: firstName(o.name), area: str(o.district, 24), title: str(o.title, 90), st: stateOf(o.status), v: int(o.pv, 0, 99), by: o.by || (o.aff ? 'link' : 'code'), items: (o.items || []).filter((i) => inf.course || !COURSE_ID.test(i.id)).slice(0, 6).map((i) => ({ id: String(i.id || ''), title: str(i.title || o.title, 90), qty: Number(i.qty) || 1, price: Number(i.price) || 0 })), off: Math.max(0, Number(o.discount) || 0), ...(o.sid ? { sid: o.sid } : {}), ...a });
  }
  rows.sort((a, b) => b.at - a.at); planRules.raise(rows, plan);
  const add = (...st) => rows.filter((r) => st.includes(r.st)).reduce((s, r) => s + r.amt, 0);
  const cnt = (...st) => rows.filter((r) => st.includes(r.st)).length;
  const earned = add('done');
  const bonus = bonusOf(inf, rows);
  const week = planRules.weekOf(rows, plan); const month = planRules.monthOfNow(rows, plan);
  const income = earned + bonus.got + week.got;
  const advance = Number(inf.advance) || 0;
  const paid = (inf.pays || []).reduce((s, p) => s + p.amt, 0);
  return {
    rows,
    sum: {
      orders: rows.length, way: cnt('new', 'sent'), done: cnt('done'), lost: cnt('lost'),
      earned, earnedAd: rows.filter((r) => r.ad && r.st === 'done').reduce((s, r) => s + r.amt, 0), ordersAd: rows.filter((r) => r.ad).length, bonus, week, month, coming: add('new', 'sent'), advance, adjusted: Math.min(advance, income), advLeft: Math.max(0, advance - income),
      paid, due: Math.max(0, income - advance - paid),
    },
  };
}

// Theirs are the orders with their code, and those that came by their link with no influencer's code (aff).
// A course bought in the app (affSales) reads like an order that is delivered at once.
const saleOrder = (x) => ({ ...x, items: [{ id: `course:${x.cid}`, price: x.price, qty: 1 }], status: x.status || 'delivered' });
async function ordersOf(db, code) {
  const q = (c, f) => db.collection(c).where(f, '==', code).get();
  const [sales, ...got] = await Promise.all([q('affSales', 'aff'), ...COLS.flatMap((c) => [q(c, 'coupon'), q(c, 'aff')])]);
  return [...got.flatMap((s) => s.docs.map((d) => d.data())), ...sales.docs.map((d) => saleOrder({ ...d.data(), sid: d.id }))];
}
const openReq = (inf) => (inf.reqs || []).find((x) => x.st === 'new' || x.st === 'check');
// what the partner says yes to; when any of it changes they are asked again
const termsOf = (inf) => { const b = [...(inf.bonuses || [])].sort((x, y) => x.at - y.at).pop() || { n: 0, amt: 0 }; const rt = ratesAt(inf, Infinity); return { pct: rt.pct, ad: rt.ad, course: !!inf.course, advance: Number(inf.advance) || 0, videos: inf.videosDue || 0, n: b.n, amt: b.amt }; };
const termsKey = (inf) => ['6', ...Object.values(termsOf(inf)).map(Number)].join('|');

// link visits of the last 30 days: stats/{day}.c.inf_CODE and inf_CODE_v2 (js/coupon.js clickOf)
const last30 = (now = Date.now()) => Array.from({ length: 30 }, (_, i) => dayOf(now - (29 - i) * DAY));
const statDays = (db) => Promise.all(last30().map(async (d) => ({ d, c: ((await db.doc(`stats/${d}`).get()).data() || {}).c || {} })));

async function board(db, inf, given = {}) {
  const [orders, cs, days, plan] = await Promise.all([given.orders || ordersOf(db, inf.code), given.coupon ? { data: () => given.coupon } : db.doc(`coupons/${inf.code}`).get(), given.days || statDays(db), given.plan || plans.get(db)]);
  const c = cs.data() || {};
  const w = work(inf, orders, plan);
  const k = `inf_${inf.code}`;
  const from = days[0].d;
  const live = w.rows.filter((r) => r.st !== 'lost');
  const graph = days.map(({ d, c: x }) => { const l = live.filter((r) => dayOf(r.at) === d); return { d, amt: l.reduce((a, r) => a + r.amt, 0), n: l.length, clicks: Number(x[k]) || 0 }; });
  // each video has its own link (…&vd=2), ready before the video is up
  const videos = (inf.videos || []).map((v, i) => ({ ...v, n: v.n || i + 1 }));
  const slots = Math.max(inf.videosDue || 0, ...videos.map((v) => v.n), ...live.map((r) => r.v), 0);
  const perVideo = Array.from({ length: Math.min(slots, 99) }, (_, i) => {
    const n = i + 1; const l = live.filter((r) => r.v === n);
    return { n, clicks: days.reduce((a, x) => a + (Number(x.c[`${k}_v${n}`]) || 0), 0), orders: l.length, amt: l.reduce((a, r) => a + r.amt, 0) };
  });
  // what sells: each product's copies and commission (an order's commission shared by price)
  const sold = {};
  for (const r of live) { const sum = r.items.reduce((a, i) => a + i.price * i.qty, 0) || 1; for (const i of r.items) { const x = sold[i.id] = sold[i.id] || { id: i.id, title: i.title, qty: 0, amt: 0 }; x.qty += i.qty; x.amt += (r.amt * i.price * i.qty) / sum; } }
  const perProduct = Object.values(sold).map((x) => ({ ...x, amt: Math.round(x.amt) })).sort((a, b) => b.amt - a.amt).slice(0, 12);
  const req = openReq(inf);
  return {
    perProduct,
    name: inf.name, page: inf.page || '', code: inf.code, active: c.active === true, pct: rateAt(inf, Infinity), adPct: ratesAt(inf, Infinity).ad, course: !!inf.course,
    offer: { kind: c.kind || 'pct', value: c.value || 0, max: c.max || 0, gift: c.pgift || '', giftEn: c.pgiftEn || '' },
    videosDue: inf.videosDue || 0, videos, perVideo, pays: [...(inf.pays || [])].sort((a, b) => b.at - a.at), advanceAt: inf.advanceAt || 0,
    ...w.sum, rows: w.rows.slice(0, 300).map(({ sid, ...r }) => (given.staff && sid ? { ...r, sid } : r)), graph,
    clicks30: graph.reduce((a, x) => a + x.clicks, 0), orders30: w.rows.filter((r) => !r.ad && dayOf(r.at) >= from).length,
    acct: inf.acct || null, lockUntil: inf.lockUntil > Date.now() ? inf.lockUntil : 0, reqs: [...(inf.reqs || [])].sort((a, b) => b.at - a.at).slice(0, 30),
    can: Math.max(0, w.sum.due - (req ? req.amt : 0)), minOut: MIN_OUT, payDays: PAY_DAYS,
    plan: plans.show(plan), terms: termsOf(inf), agreed: inf.agree && inf.agree.key === termsKey(inf) ? inf.agree.at : 0,
  };
}

// ---------- the partner's own account: a number, a photo, their details ----------
const START_PCT = 8; // what a new partner sees until the shop sets their deal
const nextNo = async (db, t) => { const r = db.doc('influencerTop/serial'); const n = Math.max(1000, ((await t.get(r)).data() || {}).n || 0) + 1; return { n, save: () => t.set(r, { n }) }; };
const photoOf = (v) => { const p = String(v || ''); return p.length <= 20000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p) ? p : ''; };
// what is finished in the account; the number's SMS check counts only while SMS codes are on
async function checkOf(db, uid, x, agreed) {
  const [cfg, ok] = await Promise.all([db.doc('config/app').get(), db.doc(`phoneOk/${uid}`).get()]);
  const c = cfg.data() || {};
  return { photo: !!x.photo, info: !!x.info, ...(ok.exists || c.otpOn ? { phone: ok.exists } : {}), acct: !!x.acct, guide: !!x.guideAt, agree: !!agreed };
}
const mineOf = (x) => ({ no: x.no || 0, photo: x.photo || '', info: x.info || null, ch: x.ch || '', phone: x.phone || '' });
// applied and waiting: the same dashboard, with nothing in it yet
async function waiting(db, uid, a) {
  const inf = { uid, name: a.name, code: '', page: (a.info || {}).page || '', course: true, rates: [{ at: 0, pct: START_PCT, ad: AD_PCT }], acct: a.acct };
  const b = await board(db, inf, { orders: [], coupon: {}, days: last30().map((d) => ({ d, c: {} })) });
  return { ...b, ...mineOf(a), agreed: 0, pending: true, askedAt: a.at, check: await checkOf(db, uid, a, 0) };
}

// What partners see of each other: affiliate number, photo and income, never a name. today = the commission
// of the orders placed today (not cancelled), total = income so far. influencerOffline are the partners who work
// outside the site; the shop writes their income by hand and they are marked as offline.
const peersRef = (db) => db.doc('influencerTop/peers');
async function makePeers(db, all) {
  const d = dayOf(Date.now());
  const off = (await db.collection('influencerOffline').get()).docs.map((x) => x.data()).filter((x) => !x.gone);
  const list = [
    ...all.map(({ inf, w }) => ({ uid: inf.uid, no: inf.no || 0, photo: inf.photo || '', today: w.rows.filter((r) => r.st !== 'lost' && dayOf(r.at) === d).reduce((a, r) => a + r.amt, 0), total: w.sum.earned + w.sum.bonus.got })),
    ...off.map((x) => ({ uid: '', off: true, no: x.no, photo: x.photo || '', ...offSum(x) })),
  ].filter((x) => x.no && (x.total > 0 || x.today > 0)).sort((a, b) => b.total - a.total || b.today - a.today).slice(0, 40);
  await peersRef(db).set({ at: Date.now(), day: d, list });
  return list;
}
const offSum = (x) => { const d = dayOf(Date.now()); const s = (l) => l.reduce((a, y) => a + y.amt, 0); const l = x.adds || []; return { today: s(l.filter((y) => y.day === d)), total: s(l) }; };
async function peersFor(db, uid) {
  const t = (await peersRef(db).get()).data();
  let list = t && t.day === dayOf(Date.now()) && Date.now() - t.at < 1800000 ? t.list : null;
  if (!list) {
    const infs = (await db.collection('influencers').get()).docs.map((x) => ({ ...x.data(), uid: x.id }));
    list = await makePeers(db, await Promise.all(infs.map(async (inf) => ({ inf, w: work(inf, await ordersOf(db, inf.code), await plans.get(db)) }))));
  }
  const best = new Set([...list.slice(0, 10), ...[...list].sort((a, b) => b.today - a.today).slice(0, 10)]);
  return { rank: list.findIndex((x) => x.uid && x.uid === uid) + 1, n: list.length, today: list.reduce((a, x) => a + x.today, 0), list: list.filter((x) => best.has(x)).map(({ uid: u, ...x }) => ({ ...x, me: !!u && u === uid })) };
}

// where the money goes: checked here, kept once, shown again next time
const METHODS = { bkash: 'বিকাশ', nagad: 'নগদ', rocket: 'রকেট', bank: 'ব্যাংক' };
function acctOf(f) {
  const x = f || {}; const m = METHODS[x.m] ? x.m : bad('কোথায় টাকা নেবেন বাছুন।', 'invalid-argument', 'Choose where to receive the money.');
  const name = str(x.name, 60); if (name.length < 3) bad('অ্যাকাউন্টের নাম লিখুন।', 'invalid-argument', 'Write the account holder’s name.');
  const phone = digits(x.phone); if (!/^01[3-9]\d{8}$/.test(phone)) bad('যোগাযোগের সঠিক মোবাইল নম্বর দিন।', 'invalid-argument', 'Write a correct mobile number to reach you.');
  if (m === 'bank') {
    const o = { m, name, phone, bank: str(x.bank, 60), branch: str(x.branch, 60), no: String(x.no || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, ''), rout: digits(x.rout) };
    if (o.bank.length < 3 || o.branch.length < 2) bad('ব্যাংক ও শাখার নাম লিখুন।', 'invalid-argument', 'Write the bank and the branch.');
    if (!/^\d{8,20}$/.test(o.no)) bad('ব্যাংক অ্যাকাউন্ট নম্বর ৮ থেকে ২০ অঙ্কের হবে।', 'invalid-argument', 'The bank account number has 8 to 20 digits.');
    if (!/^\d{9}$/.test(o.rout)) bad('রাউটিং নম্বর ৯ অঙ্কের হবে।', 'invalid-argument', 'The routing number has 9 digits.');
    return o;
  }
  const no = digits(x.no);
  if (!(m === 'rocket' ? /^01[3-9]\d{8}\d?$/ : /^01[3-9]\d{8}$/).test(no)) bad(`সঠিক ${METHODS[m]} নম্বর দিন।`, 'invalid-argument', 'Write a correct wallet number.');
  return { m, name, phone, no, type: x.type === 'Agent' ? 'Agent' : 'Personal' };
}
const sameAcct = (a, b) => ['m', 'name', 'no', 'type', 'bank', 'branch', 'rout'].every((k) => (a[k] || '') === (b[k] || ''));
const taka = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const note = (to, title, body, enTitle, enBody, link = '#/partner') => ({ to, title, body, link, read: false, at: Date.now(), en: { title: enTitle, body: enBody } });
async function tellOwners(db, title, body) {
  const own = (await db.collection('admins').get()).docs.filter((x) => x.data().role !== 'teacher');
  await Promise.all(own.map((x) => db.collection('notes').doc().set(note(x.id, title, body, title, body, 'admin.html#partners'))));
}

// every 30 minutes (functions/bookcourse.js courseCourierSync): one note for the orders since the last time.
// Quiet from midnight to 8 in the morning: those orders are told together after 8.
async function newOrderNotes(db, now = Date.now()) {
  const h = new Date(now + 216e5).getUTCHours(); if (h < 8) return 0;
  const ref = db.doc('influencerTop/notes'); const last = ((await ref.get()).data() || {}).at || 0;
  if (!last) { await ref.set({ at: now }); return 0; }
  const by = {};
  for (const col of COLS) for (const x of (await db.collection(col).where('createdAt', '>', last).get()).docs) { const o = x.data(); const k = o.aff || o.coupon; if (k && o.createdAt <= now) (by[k] = by[k] || []).push(o); }
  for (const x of (await db.collection('affSales').where('createdAt', '>', last).get()).docs) { const o = saleOrder(x.data()); if (o.createdAt <= now) (by[o.aff] = by[o.aff] || []).push(o); }
  await ref.set({ at: now }); // first, so a failure below never tells the same orders twice
  const plan = await plans.get(db); let sent = 0;
  for (const [code, orders] of Object.entries(by)) {
    const id = ((await db.doc(`coupons/${code}`).get()).data() || {}).inf; if (!id) continue;
    const inf = (await db.doc(`influencers/${id}`).get()).data(); if (!inf) continue;
    const mine = new Set(orders.map((o) => o.createdAt)); const rows = work({ ...inf, uid: id }, await ordersOf(db, code), plan).rows.filter((r) => mine.has(r.at) && r.st !== 'lost' && r.by !== 'hand'); if (!rows.length) continue;
    const amt = rows.reduce((a, r) => a + r.amt, 0); const n = rows.length; const all = rows.every((r) => r.st === 'done'); // only courses: earned already
    await db.collection('notes').doc().set(note(id, n > 1 ? `${taka(n)}টি নতুন অর্ডার এসেছে` : 'নতুন অর্ডার এসেছে', `${n > 1 ? '' : `${rows[0].who}${rows[0].area ? `, ${rows[0].area}` : ''}। `}${all ? `৳${taka(amt)} আয়ে যোগ হয়েছে।` : `পৌঁছালে মোট ৳${taka(amt)} আয়ে যোগ হবে।`}`, n > 1 ? `${n} new orders for you` : 'A new order for you', all ? `৳${amt} joined your income.` : `৳${amt} joins your income once delivered.`));
    sent += 1;
  }
  return sent;
}
// an order became "delivered": its commission, and a bonus if this one completed it
async function deliveredNote(db, o) {
  const k = o && (o.aff || o.coupon); if (!k) return;
  const id = ((await db.doc(`coupons/${k}`).get()).data() || {}).inf; if (!id) return;
  const inf = (await db.doc(`influencers/${id}`).get()).data(); if (!inf) return;
  const me = { ...inf, uid: id };
  if (!work(me, [{ ...o, status: 'delivered' }]).rows.length) return;
  const w = work(me, await ordersOf(db, inf.code), await plans.get(db)); const { bonus } = w.sum; const r = w.rows.find((x) => x.at === (o.createdAt || 0)) || work(me, [{ ...o, status: 'delivered' }]).rows[0];
  const hit = bonus.n > 0 && bonus.have === 0 && bonus.got > 0;
  await db.collection('notes').doc().set(note(id, hit ? `বোনাস ৳${taka(bonus.amt)} পেয়েছেন` : `৳${taka(r.amt)} আয়ে যোগ হয়েছে`, hit ? `${taka(bonus.n)}টি অর্ডার পৌঁছেছে। এই অর্ডারের কমিশন ৳${taka(r.amt)}-ও যোগ হয়েছে।` : `${r.who}-এর অর্ডার পৌঁছেছে।`, hit ? `You earned a ৳${bonus.amt} bonus` : `৳${r.amt} joined your income`, hit ? `${bonus.n} orders delivered. This order’s ৳${r.amt} commission is added too.` : 'An order with your code was delivered.'));
}

const plans = planRules({ bad, int, str, digits, taka, note, tellOwners, firstName });
const planOf = async (db) => plans.show(await plans.get(db));
const buy = require('./partnerbuy')({ bad, int, str, digits, taka, note, tellOwners, planOf });
const remind = (db, now) => plans.remind(db, { ordersOf, work, checkOf, agreed: (inf) => !!inf.agree && inf.agree.key === termsKey(inf) }, now);
const helpRules = require('./partnerhelp');
const help = helpRules({ bad, int, str, digits, note, tellOwners });
// the partners' income list and the offline partners are switched off for now (the owner, 31 December 2026)
const SHOW = { peers: false };

async function shopStaff(db, uid) {
  const a = (await db.doc(`admins/${uid}`).get()).data();
  return !!a && (a.role !== 'teacher' || (Array.isArray(a.perms) && a.perms.includes('shop')));
}

// the partner's own record, or the application while it waits
async function ownDoc(t, db, uid) {
  const r = db.doc(`influencers/${uid}`); const x = (await t.get(r)).data(); if (x) return { ref: r, x };
  const a = db.doc(`influencerAsks/${uid}`); const y = (await t.get(a)).data();
  if (!y || y.st !== 'new') bad('পার্টনার অ্যাকাউন্ট পাওয়া যায়নি।', 'not-found', 'No partner account was found.');
  return { ref: a, x: y, waiting: true };
}

async function handle(db, uid, d) {
  const staff = d.uid || /^promo(All|Save|Pay|PayDel|Req|AskNo|OffSave|OffAdd|OffDel|BuySet|BuyCfg|BuyBackSet|PlanSet|PlanBoost|HelpSet|HelpFind|HelpNews|HelpSale)$/.test(d.do) ? await shopStaff(db, uid) : false;
  if (d.uid && (!staff || !/^[\w-]{6,128}$/.test(String(d.uid)))) bad('এই পাতা দেখার অনুমতি নেই।', 'permission-denied');
  const who = d.uid ? String(d.uid) : uid;
  const ref = db.doc(`influencers/${who}`);

  if (/^promoBuy/.test(d.do)) return buy.handle(db, uid, d, staff);
  if (/^promo(Plan|Book|For$)/.test(d.do)) return plans.handle(db, uid, d, staff);
  if (/^promoHelp/.test(d.do)) return help.handle(db, uid, d, staff);
  if (d.do === 'promoMine') {
    let inf = (await ref.get()).data();
    if (inf) {
      if (!inf.no) await db.runTransaction(async (t) => { const x = (await t.get(ref)).data(); if (x.no) return; const no = await nextNo(db, t); no.save(); t.update(ref, { no: no.n }); inf = { ...inf, no: no.n }; });
      const [b, peers, cfg, buys, helps, news] = await Promise.all([board(db, { ...inf, uid: who }, { staff }), SHOW.peers ? peersFor(db, who) : null, buy.cfgOf(db), buy.mine(db, who), help.mine(db, who), help.news(db)]);
      return { ok: true, ...b, ...mineOf(inf), check: await checkOf(db, who, inf, b.agreed), peers, buy: cfg, buys, helps, news };
    }
    const ap = (await db.doc(`influencerAsks/${who}`).get()).data();
    if (ap && ap.st === 'new') { const [b, peers, cfg, news] = await Promise.all([waiting(db, who, ap), SHOW.peers ? peersFor(db, '') : null, buy.cfgOf(db), help.news(db)]); return { ok: true, ...b, peers, buy: cfg, buys: [], helps: [], news }; }
    return { ok: false, ask: ap ? { st: ap.st, at: ap.at, name: ap.name } : null };
  }
  // someone asks to become a partner: the number is given at once, the code after the shop's yes
  if (d.do === 'promoAsk') {
    const f = d.data || {}; const aRef = db.doc(`influencerAsks/${uid}`);
    const x = { name: str(f.name, 60), ch: str(f.ch, 60) };
    if (x.name.length < 2) bad('আপনার নাম লিখুন।', 'invalid-argument', 'Write your name.');
    if (x.ch.length < 2) bad('পেজ বা চ্যানেলের নাম লিখুন।', 'invalid-argument', 'Write the name of your page or channel.');
    const ph = (await db.collection('phones').where('uid', '==', uid).get()).docs[0];
    await db.runTransaction(async (t) => {
      if ((await t.get(ref)).exists) bad('আপনি আগে থেকেই পার্টনার।', 'failed-precondition', 'You are a partner already.');
      const old = (await t.get(aRef)).data();
      if (old && old.st === 'new') bad('আপনার আবেদন আগেই জমা আছে।', 'failed-precondition', 'Your application is with us already.');
      if (old && Date.now() - old.at < 30 * DAY) bad('এক মাস পর আবার আবেদন করতে পারবেন।', 'failed-precondition', 'You can apply again after a month.');
      const no = old && old.no ? { n: old.no, save() {} } : await nextNo(db, t); no.save();
      t.set(aRef, { ...(old || {}), ...x, no: no.n, phone: ph ? ph.id : '', st: 'new', at: Date.now() });
    });
    await tellOwners(db, 'নতুন ইনফ্লুয়েন্সারের আবেদন', `${x.name}, চ্যানেল: ${x.ch}`);
    return { ok: true };
  }
  // the account's photo, details and the finished guide; a waiting applicant fills them too, and they move along on approval
  if (d.do === 'promoMe') {
    if (d.uid) bad('অ্যাকাউন্টের তথ্য শুধু পার্টনার নিজে বদলাতে পারেন।', 'permission-denied');
    const up = {};
    if (d.photo !== undefined) { up.photo = photoOf(d.photo); if (!up.photo) bad('ছবিটা নেওয়া গেল না, অন্য একটা ছবি দিন।', 'invalid-argument', 'This picture cannot be used. Try another one.'); }
    if (d.guide) up.guideAt = Date.now();
    if (d.info) {
      const f = d.info; const x = { full: str(f.full, 60), district: str(f.district, 30), page: link(f.page), fans: int(f.fans, 0, 100000000) };
      if (x.full.length < 3) bad('পুরো নাম লিখুন।', 'invalid-argument', 'Write your full name.');
      if (x.district.length < 2) bad('জেলার নাম লিখুন।', 'invalid-argument', 'Write your district.');
      if (!x.page) bad('পেজ বা চ্যানেলের পুরো লিংক দিন (https:// দিয়ে শুরু)।', 'invalid-argument', 'Give the full link of your page or channel (starting with https://).');
      const ch = str(f.ch, 60); if (ch.length < 2) bad('পেজ বা চ্যানেলের নাম লিখুন।', 'invalid-argument', 'Write the name of your page or channel.');
      Object.assign(up, { info: x, ch, page: x.page });
    }
    if (!Object.keys(up).length) bad('অনুরোধটা বোঝা যায়নি।', 'invalid-argument');
    await db.runTransaction(async (t) => { const m = await ownDoc(t, db, uid); t.update(m.ref, up); });
    return { ok: true };
  }
  if (d.do === 'promoAgree') {
    await db.runTransaction(async (t) => {
      const inf = (await t.get(ref)).data(); if (!inf || d.uid) bad('পার্টনার অ্যাকাউন্ট পাওয়া যায়নি।', 'not-found', 'No partner account was found.');
      if (d.key !== undefined && JSON.stringify(d.key) !== JSON.stringify(termsOf(inf))) bad('শর্ত এইমাত্র বদলেছে, পাতাটা রিফ্রেশ করে আবার পড়ুন।', 'failed-precondition', 'The terms have just changed. Refresh and read them again.');
      t.update(ref, { agree: { key: termsKey(inf), terms: termsOf(inf), at: Date.now() } });
    });
    return { ok: true };
  }
  // the receiving account: a change tells the partner and stops withdrawals for a day
  if (d.do === 'promoAcct') {
    if (d.uid) bad('টাকা নেওয়ার নম্বর শুধু পার্টনার নিজে বদলাতে পারেন।', 'permission-denied');
    const x = acctOf(d.acct); let changed = false;
    await db.runTransaction(async (t) => {
      const { ref: r, x: inf, waiting: w } = await ownDoc(t, db, uid);
      if (openReq(inf)) bad('একটা অনুরোধ চলছে। সেটা শেষ হলে নম্বর বদলাতে পারবেন।', 'failed-precondition', 'A withdrawal is in progress. You can change the account after it.');
      changed = !w && !!inf.acct && !sameAcct(inf.acct, x);
      t.update(r, { acct: x, ...(changed ? { lockUntil: Date.now() + LOCK } : {}) });
      if (changed) t.set(db.collection('notes').doc(), note(uid, 'টাকা নেওয়ার নম্বর বদলেছে', 'নিরাপত্তার জন্য ২৪ ঘণ্টা টাকা তোলা বন্ধ থাকবে। আপনি না বদলে থাকলে এখনই Orbit Academy-কে জানান।', 'Your receiving account was changed', 'Withdrawals are off for 24 hours. If this was not you, tell Orbit Academy now.'));
    });
    return { ok: true, changed };
  }
  if (d.do === 'promoOut') {
    if (d.uid) bad('টাকার অনুরোধ শুধু পার্টনার নিজে করতে পারেন।', 'permission-denied');
    const amt = int(d.amt, 0, 1000000); let nm = '';
    const first = (await ref.get()).data(); if (!first) bad('পার্টনার অ্যাকাউন্ট পাওয়া যায়নি।', 'not-found', 'No partner account was found.');
    const [orders, ck, plan] = await Promise.all([ordersOf(db, first.code), checkOf(db, uid, first, 1), plans.get(db)]);
    await db.runTransaction(async (t) => {
      const inf = (await t.get(ref)).data(); nm = inf.name;
      if (!inf.agree || inf.agree.key !== termsKey(inf)) bad('আগে চুক্তিটা পড়ে "রাজি" চাপুন।', 'failed-precondition', 'Read the agreement and agree first.');
      if (!inf.acct) bad('আগে টাকা নেওয়ার নম্বর দিন।', 'failed-precondition', 'Add your receiving account first.');
      if (Object.values(ck).includes(false)) bad('আগে অ্যাকাউন্টের সব ধাপ শেষ করুন।', 'failed-precondition', 'Finish every step of your account first.');
      if (inf.lockUntil > Date.now()) bad('নম্বর বদলানোর পর ২৪ ঘণ্টা টাকা তোলা বন্ধ থাকে।', 'failed-precondition', 'Withdrawals are off for 24 hours after an account change.');
      if (openReq(inf)) bad('আগের অনুরোধটা এখনো চলছে।', 'failed-precondition', 'Your last request is still in progress.');
      if (amt < MIN_OUT) bad(`কমপক্ষে ৳${taka(MIN_OUT)} তুলতে হবে।`, 'invalid-argument', `The least you can withdraw is ৳${MIN_OUT}.`);
      const { due } = work({ ...inf, uid }, orders, plan).sum;
      if (amt > due) bad(`এখন সর্বোচ্চ ৳${taka(due)} তোলা যাবে।`, 'failed-precondition', `You can withdraw up to ৳${due} now.`);
      t.update(ref, { reqs: [...(inf.reqs || []).slice(-99), { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, amt, acct: inf.acct, at: Date.now(), st: 'new' }] });
    });
    await tellOwners(db, 'টাকা তোলার অনুরোধ', `${nm}: ৳${taka(amt)}। ${taka(PAY_DAYS)} কর্মদিবসের মধ্যে পাঠাতে হবে।`);
    return { ok: true };
  }
  if (d.do === 'promoOutStop') {
    await db.runTransaction(async (t) => {
      const inf = (await t.get(ref)).data(); const q = inf && openReq(inf);
      if (!q || q.st !== 'new' || d.uid) bad('এই অনুরোধ আর তুলে নেওয়া যাবে না।', 'failed-precondition', 'This request can no longer be taken back.');
      t.update(ref, { reqs: inf.reqs.filter((x) => x.id !== q.id) });
    });
    return { ok: true };
  }
  // one month on paper: the orders placed in it, as they stand now, and the money sent in it
  if (d.do === 'promoMonth') {
    const inf = (await ref.get()).data(); if (!inf) bad('পার্টনার অ্যাকাউন্ট পাওয়া যায়নি।', 'not-found', 'No partner account was found.');
    const m = String(d.m || ''); if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(m)) bad('মাস বাছুন।', 'invalid-argument', 'Choose a month.');
    const rows = work({ ...inf, uid: who }, await ordersOf(db, inf.code), await plans.get(db)).rows.filter((x) => dayOf(x.at).startsWith(m)).slice(0, 2000).map(({ sid, ...r }) => r);
    return { ok: true, m, name: inf.name, code: inf.code, rows, pays: (inf.pays || []).filter((x) => dayOf(x.at).startsWith(m)), advance: inf.advance && inf.advanceAt && dayOf(inf.advanceAt).startsWith(m) ? inf.advance : 0 };
  }
  // the partner (or the shop for them) adds a video's link, or takes one off
  if (d.do === 'promoVideo') {
    await db.runTransaction(async (t) => {
      const inf = (await t.get(ref)).data();
      if (!inf) bad('পার্টনার অ্যাকাউন্ট পাওয়া যায়নি।', 'not-found', 'No partner account was found.');
      let videos = inf.videos || [];
      if (d.remove) videos = videos.filter((v) => v.id !== d.remove);
      else {
        const url = link(d.url);
        if (!url) bad('ভিডিওর পুরো লিংক দিন (https:// দিয়ে শুরু)।', 'invalid-argument', 'Give the full link of the video (starting with https://).');
        if (videos.some((v) => v.url === url)) bad('এই ভিডিওটা আগেই যোগ করা আছে।', 'failed-precondition', 'This video is on the list already.');
        if (videos.length >= 50) bad('আর ভিডিও যোগ করা যাচ্ছে না।');
        videos = videos.map((v, i) => ({ ...v, n: v.n || i + 1 })); // the number is the video's own link (&vd=n)
        let n = int(d.n, 0, 99); if (!n || videos.some((v) => v.n === n)) { n = 1; while (videos.some((v) => v.n === n)) n += 1; }
        videos = [...videos, { id: Date.now().toString(36), n, url, title: str(d.title, 80), at: Date.now() }];
      }
      t.update(ref, { videos });
    });
    return { ok: true };
  }

  if (!staff) bad('এই কাজের অনুমতি নেই।', 'permission-denied');
  if (d.do === 'promoAll') {
    const all = (await db.collection('influencers').get()).docs.map((x) => ({ ...x.data(), uid: x.id }));
    const [days, plan] = await Promise.all([statDays(db), plans.get(db)]); const forTop = [];
    const list = await Promise.all(all.map(async (inf) => {
      const orders = await ordersOf(db, inf.code); forTop.push({ inf, w: work(inf, orders, plan) });
      const { rows, graph, perVideo, ...b } = await board(db, inf, { orders, days, plan }); const check = await checkOf(db, inf.uid, inf, b.agreed);
      return { uid: inf.uid, ...mineOf(inf), check, note: inf.note || '', giftEn: b.offer.giftEn, warn: helpRules.warnings(inf, orders), createdAt: inf.createdAt || 0, ...b };
    }));
    if (SHOW.peers) await makePeers(db, forTop);
    const [cfg, buys, helps, news] = await Promise.all([buy.cfgOf(db), buy.all(db), help.open(db), help.news(db)]);
    const off = !SHOW.peers ? null : (await db.collection('influencerOffline').get()).docs.map((x) => ({ ...x.data(), id: x.id })).filter((x) => !x.gone).map((x) => ({ ...x, ...offSum(x) })).sort((x, y) => y.no - x.no);
    const asks = (await db.collection('influencerAsks').get()).docs.map((x) => ({ ...x.data(), uid: x.id })).filter((x) => x.st === 'new').sort((x, y) => x.at - y.at);
    for (const x of asks) x.check = await checkOf(db, x.uid, x, 0); // eslint-disable-line no-await-in-loop
    return { ok: true, asks, off, plan: { ...plans.show(plan), boosts: plan.boosts.filter((x) => x.to > Date.now()) }, buy: cfg, buys, helps, news, list: list.sort((x, y) => y.createdAt - x.createdAt) };
  }
  if (d.do === 'promoAskNo') {
    if (!d.uid) bad('আবেদন বাছুন।', 'invalid-argument');
    const aRef = db.doc(`influencerAsks/${who}`); if (!(await aRef.get()).exists) bad('আবেদন পাওয়া যায়নি।', 'not-found');
    await aRef.set({ st: 'no', doneAt: Date.now(), by: uid }, { merge: true });
    return { ok: true };
  }
  // partners who work outside the site: a number and a photo for the partners' list, and the income really paid to them
  if (/^promoOff/.test(d.do)) {
    const id = String(d.id || ''); if (id && !/^[\w-]{4,60}$/.test(id)) bad('অনুরোধটা বোঝা যায়নি।', 'invalid-argument');
    const f = d.data || {}; const now = Date.now(); if (!id && d.do !== 'promoOffSave') bad('পার্টনার বাছুন।', 'invalid-argument');
    const oRef = id ? db.doc(`influencerOffline/${id}`) : db.collection('influencerOffline').doc();
    await db.runTransaction(async (t) => {
      const o = id ? (await t.get(oRef)).data() : null; if (id && (!o || o.gone)) bad('পার্টনার পাওয়া যায়নি।', 'not-found');
      if (d.do === 'promoOffSave') {
        const x = { name: str(f.name, 60), phone: str(f.phone, 20), note: str(f.note, 200), photo: photoOf(f.photo) }; if (x.name.length < 2) bad('নাম লিখুন।', 'invalid-argument');
        if (o) return t.update(oRef, x);
        const no = await nextNo(db, t); no.save(); return t.set(oRef, { ...x, no: no.n, adds: [], createdAt: now, by: uid });
      }
      if (d.do === 'promoOffAdd') {
        const amt = int(f.amt, 0, 1000000); const day = String(f.day || ''); if (!amt) bad('টাকার অঙ্ক দিন।', 'invalid-argument');
        if (!/^20\d\d-\d\d-\d\d$/.test(day) || day > dayOf(now)) bad('তারিখ ঠিক করে দিন।', 'invalid-argument');
        if ((o.adds || []).length >= 1000) bad('আর লেখা যাচ্ছে না।');
        return t.update(oRef, { adds: [...(o.adds || []), { id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, amt, day, at: now, by: uid }] });
      }
      return t.update(oRef, d.add ? { adds: (o.adds || []).filter((x) => x.id !== d.add) } : { gone: now });
    });
    await peersRef(db).set({ at: 0 }, { merge: true }); // the partners' list is made again
    return { ok: true };
  }
  // a withdrawal on its way: checking → sent (with the TrxID), or turned down with a reason
  if (d.do === 'promoReq') {
    if (!d.uid) bad('ইনফ্লুয়েন্সার বাছুন।', 'invalid-argument');
    const why = str(d.note, 120); const trx = str(d.trx, 40);
    if (!['check', 'paid', 'no'].includes(d.st)) bad('অনুরোধটা বোঝা যায়নি।', 'invalid-argument');
    if (d.st === 'paid' && trx.length < 4) bad('TrxID বা ব্যাংকের রেফারেন্স লিখুন।', 'invalid-argument');
    if (d.st === 'no' && why.length < 3) bad('কেন ফেরত দিচ্ছেন লিখুন, ইনফ্লুয়েন্সার এটা দেখবেন।', 'invalid-argument');
    await db.runTransaction(async (t) => {
      const inf = (await t.get(ref)).data(); const q = inf && (inf.reqs || []).find((x) => x.id === d.id);
      if (!q || !['new', 'check'].includes(q.st)) bad('এই অনুরোধ আগেই শেষ হয়েছে।', 'not-found');
      const now = Date.now();
      const nq = { ...q, st: d.st, by: uid, ...(d.st === 'check' ? { seenAt: now } : { doneAt: now }), ...(d.st === 'paid' ? { trx } : {}), ...(d.st === 'no' ? { why } : {}) };
      t.update(ref, { reqs: inf.reqs.map((x) => (x.id === q.id ? nq : x)), ...(d.st === 'paid' ? { pays: [...(inf.pays || []), { id: now.toString(36), req: q.id, amt: q.amt, note: `${METHODS[q.acct.m]} · ${trx}`, at: now, by: uid }] } : {}) });
      const N = db.collection('notes').doc();
      if (d.st === 'paid') t.set(N, note(who, `৳${taka(q.amt)} পাঠানো হয়েছে`, `${METHODS[q.acct.m]} · TrxID ${trx}`, `৳${q.amt} has been sent`, `TrxID ${trx}`));
      if (d.st === 'no') t.set(N, note(who, 'টাকার অনুরোধ ফেরত এসেছে', why, 'Your withdrawal was returned', why));
    });
    return { ok: true };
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
    const pct = int(f.pct, 0, 40); const ad = f.adPct === undefined || f.adPct === '' ? AD_PCT : int(f.adPct, 0, 40); const now = Date.now();
    const iRef = db.doc(`influencers/${id}`); const cRef = db.doc(`coupons/${code}`); const aRef = db.doc(`influencerAsks/${id}`);
    await db.runTransaction(async (t) => {
      const old = (await t.get(iRef)).data(); const c = (await t.get(cRef)).data();
      if (!d.uid && old) bad('এই নম্বরের ইনফ্লুয়েন্সার আগেই যোগ করা আছে।');
      if (old && old.code !== code) bad('কোড একবার দিলে আর বদলানো যায় না, আগের অর্ডারগুলো এই কোডেই আছে।');
      if (c && c.inf !== id) bad('এই কোড আগেই অন্য কাজে ব্যবহার হচ্ছে, অন্য একটা কোড দিন।');
      const ap = old ? null : (await t.get(aRef)).data() || {};
      const no = old || ap.no ? null : await nextNo(db, t); if (no) no.save();
      const rates = (old && old.rates) || [];
      const last = [...rates].sort((a, b) => a.at - b.at).pop();
      const advance = int(f.advance, 0, 1000000);
      const oldB = (old && old.bonuses) || []; const bLast = [...oldB].sort((x, y) => x.at - y.at).pop();
      const bA = int(f.bonusAmt, 0, 100000); const bN = bA ? int(f.bonusN, 0, 10000) : 0;
      t.set(iRef, {
        name, ch: str(f.ch, 60) || (old && old.ch) || (ap && ap.ch) || '', page: link(f.page), code, course: !!f.course, note: str(f.note, 200), videosDue: int(f.videosDue, 0, 50), advance,
        advanceAt: advance ? (old && old.advance === advance && old.advanceAt) || now : 0,
        bonuses: bLast ? (bLast.n === bN && bLast.amt === bA ? oldB : [...oldB, { at: now, n: bN, amt: bA }]) : bN ? [{ at: 0, n: bN, amt: bA }] : [],
        rates: !last ? [{ at: 0, pct, ad }] : last.pct === pct && (last.ad === undefined ? AD_PCT : last.ad) === ad ? rates : [...rates, { at: now, pct, ad }],
        ...(old ? {} : { no: no ? no.n : ap.no, ...Object.fromEntries(['photo', 'info', 'acct', 'guideAt'].filter((k) => ap[k]).map((k) => [k, ap[k]])), phone: f.phone, videos: [], pays: [], createdAt: now, by: uid }), updatedAt: now,
      }, { merge: true });
      t.set(cRef, {
        inf: id, kind, value: int(f.value, 0, kind === 'pct' ? 50 : 2000), max: int(f.max, 0, 5000), min: 0, until: 0, active: f.active !== false,
        pgift: str(f.gift, 60), pgiftEn: str(f.giftEn, 60), note: `ইনফ্লুয়েন্সার: ${name}`, ...(c ? {} : { createdAt: now }), updatedAt: now,
      }, { merge: true });
      if (!old) t.set(db.collection('notes').doc(), note(id, 'আপনি এখন Orbit Academy-র পার্টনার', `আপনার প্রোমো কোড ${code}। ড্যাশবোর্ড থেকে লিংক নিয়ে কাজ শুরু করুন।`, 'You are now an Orbit Academy partner', `Your promo code is ${code}. Get your links on the dashboard and start.`));
    });
    if ((await aRef.get()).exists) await aRef.set({ st: 'ok', doneAt: now, by: uid }, { merge: true });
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
      const gone = d.do === 'promoPayDel' && pays.find((p) => p.id === d.id);
      t.update(ref, { ...(gone && gone.req ? { reqs: (inf.reqs || []).map((x) => (x.id === gone.req ? { ...x, st: 'check', trx: '', doneAt: 0 } : x)) } : {}), pays: d.do === 'promoPayDel' ? pays.filter((p) => p.id !== d.id) : [...pays, { id: now.toString(36), amt, note: str(d.note, 60), at: now, by: uid }] });
      if (d.do === 'promoPay') t.set(db.collection('notes').doc(), note(who, 'কমিশন পাঠানো হয়েছে', `৳${taka(amt)} আপনাকে পাঠানো হয়েছে।`, 'Your commission has been sent', `৳${amt} has been sent to you.`));
    });
    return { ok: true };
  }
  return bad('অনুরোধটা বোঝা যায়নি।', 'invalid-argument');
}

exports.promoRules = { handle, work, amountOf, firstName, rateAt, ratesAt, bonusOf, acctOf, remind, newOrderNotes, deliveredNote, SHOW };
