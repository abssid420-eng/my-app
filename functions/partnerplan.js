// The partner programme's rules that are the same for everybody, and what is built on them: a higher commission
// after so many orders in a month, a weekly goal, days with extra commission, the notes that wake a quiet partner,
// a partner's own order book (who wants which book), and an order a partner places for a buyer.
// influencerTop/plan keeps every version with its starting time, so a change never touches older orders.
// promo.js hands over its helpers and passes the promoPlan…, promoBook… and promoFor calls here.
const { priceOf, canBuy } = require('./partnerbuy');
const DAY = 86400000; const BD = 216e5;
// steps: after n orders of the month the commission is `add` points higher; week: n orders of a week delivered → amt;
// back: unsold books come back within days, at most pct% of the copies; next: the coupon for the next partner order
const DEF = { steps: [{ n: 50, add: 1 }, { n: 100, add: 2 }], week: { n: 5, amt: 100 }, back: { days: 30, pct: 20 }, next: { on: true, days: 30, min: 10000 } };
const MAX_RATE = 40;
const FOR_DAY = 20; // orders a partner can place for buyers in 24 hours

const listOf = (p) => { const l = (p && p.list) || []; return l.length ? l : [{ from: 0, ...DEF }]; };
const planAt = (p, at) => { const l = listOf(p); let r = l[0]; for (const x of l) if (x.from < at) r = x; return r; };
const planNow = (p) => planAt(p, Infinity);
const boostAt = (p, at) => ((p && p.boosts) || []).filter((x) => x.from <= at && at < x.to).reduce((a, x) => Math.max(a, x.add), 0);
const monthOf = (t) => new Date(t + BD).toISOString().slice(0, 7);
// Bangladesh weeks, Saturday to Friday (1 January 1970 was a Thursday)
const weekStart = (t) => (Math.floor((Math.floor((t + BD) / DAY) - 2) / 7) * 7 + 2) * DAY - BD;

// rows: the partner's orders as work() makes them. Raises the rate of those past a month's step or in a boost
function raise(rows, plan) {
  const n = {};
  for (const r of [...rows].sort((a, b) => a.at - b.at)) {
    if (r.ad || r.st === 'lost') continue; // our own ad's orders and lost ones are not counted
    const m = monthOf(r.at); n[m] = (n[m] || 0) + 1;
    const month = planAt(plan, r.at).steps.reduce((a, s) => (n[m] > s.n ? Math.max(a, s.add) : a), 0); const boost = boostAt(plan, r.at);
    const pct = Math.max(r.pct, Math.min(MAX_RATE, r.pct + month + boost));
    if (pct > r.pct) { r.up = { ...(month ? { m: month } : {}), ...(boost ? { b: boost } : {}) }; r.pct = pct; r.amt = Math.floor((r.base * pct) / 100); }
  }
}
// where this month stands: orders so far, what is added now, the next step
function monthOfNow(rows, plan, now = Date.now()) {
  const m = monthOf(now); const have = rows.filter((r) => !r.ad && r.st !== 'lost' && monthOf(r.at) === m).length;
  const steps = [...planNow(plan).steps].sort((a, b) => a.n - b.n);
  return { have, add: steps.reduce((a, s) => (have >= s.n ? Math.max(a, s.add) : a), 0), next: steps.find((s) => have < s.n) || null };
}
// the weekly goal: orders placed in a week and delivered. The rule at the week's start counts for the whole week
function weekOf(rows, plan, now = Date.now()) {
  const w = {}; for (const r of rows) if (!r.ad && r.st !== 'lost') { const k = weekStart(r.at); const x = w[k] = w[k] || { have: 0, done: 0 }; x.have += 1; if (r.st === 'done') x.done += 1; }
  let got = 0; for (const [k, x] of Object.entries(w)) { const g = planAt(plan, Number(k)).week; if (g.n > 0 && x.done >= g.n) got += g.amt; }
  const k = weekStart(now); const g = planAt(plan, k).week; const x = w[k] || { have: 0, done: 0 };
  return { got, n: g.amt > 0 ? g.n : 0, amt: g.amt, ...x, end: k + 7 * DAY - 1 };
}

module.exports = ({ bad, int, str, digits, taka, note, tellOwners, firstName }) => {
  const pRef = (db) => db.doc('influencerTop/plan');
  const get = async (db) => { const p = (await pRef(db).get()).data() || {}; return { list: listOf(p), boosts: p.boosts || [] }; };
  // what the partners see of it
  const show = (p, now = Date.now()) => { const { from, by, ...x } = planNow(p); const bs = p.boosts.filter((b) => b.to > now).sort((a, b) => a.from - b.from)[0]; return { ...x, boost: bs ? { from: bs.from, to: bs.to, add: bs.add, name: bs.name, en: bs.en } : null }; };
  const bRef = (db, uid) => db.doc(`partnerBook/${uid}`);

  const tellAll = async (db, ...a) => { const l = (await db.collection('influencers').get()).docs; await Promise.all(l.map((x) => db.collection('notes').doc().set(note(x.id, ...a)))); };

  // the wanted books, checked: [{ id, qty }]
  const itemsOf = (l, max, most) => { const w = (Array.isArray(l) ? l : []).slice(0, max).map((i) => ({ id: String((i || {}).id || ''), qty: int((i || {}).qty, 0, most) })).filter((i) => /^[\w-]{1,80}$/.test(i.id) && i.qty > 0); return new Set(w.map((i) => i.id)).size === w.length ? w : []; };

  async function handle(db, uid, d, staff) {
    const f = d.data || {}; const now = Date.now();
    if (d.do === 'promoPlanSet') {
      if (!staff) bad('এই কাজের অনুমতি নেই।', 'permission-denied');
      const steps = (Array.isArray(f.steps) ? f.steps : []).slice(0, 4).map((s) => ({ n: int(s.n, 0, 100000), add: int(s.add, 0, 20) })).filter((s) => s.n > 0 && s.add > 0).sort((a, b) => a.n - b.n);
      if (steps.some((s, i) => i && (s.n === steps[i - 1].n || s.add <= steps[i - 1].add))) bad('বেশি অর্ডারে বাড়তি কমিশন বেশি হতে হবে।', 'invalid-argument');
      const wk = { n: int((f.week || {}).n, 0, 1000), amt: int((f.week || {}).amt, 0, 100000) };
      const x = { steps, week: wk.n && wk.amt ? wk : { n: 0, amt: 0 }, back: { days: int((f.back || {}).days, 0, 180), pct: int((f.back || {}).pct, 0, 100) }, next: { on: !!(f.next || {}).on, days: int((f.next || {}).days, 1, 180), min: int((f.next || {}).min, 0, 10000000) } };
      const norm = (y) => JSON.stringify([y.steps.map((s) => [s.n, s.add]), y.week.n, y.week.amt, y.back.days, y.back.pct, y.next.on, y.next.days, y.next.min]); let changed = false;
      await db.runTransaction(async (t) => {
        const p = (await t.get(pRef(db))).data() || {}; const list = listOf(p); changed = norm(planNow(p)) !== norm(x);
        if (changed) t.set(pRef(db), { ...p, list: [...list, { from: now, by: uid, ...x }] });
      });
      if (changed) await tellAll(db, 'পার্টনার প্রোগ্রামের নিয়ম বদলেছে', 'নতুন নিয়ম এখন থেকে আসা অর্ডারে চলবে। ড্যাশবোর্ডের চুক্তিতে দেখে নিন।', 'The partner programme has changed', 'The new rules count for orders from now on. See them in the agreement on your dashboard.');
      return { ok: true };
    }
    // days with extra commission: a new one, or stop one
    if (d.do === 'promoPlanBoost') {
      if (!staff) bad('এই কাজের অনুমতি নেই।', 'permission-denied');
      const b = { id: now.toString(36), from: Math.max(now, Number(f.from) || now), to: Number(f.to) || 0, add: int(f.add, 0, 20), name: str(f.name, 60), en: str(f.en, 60), by: uid };
      if (!d.stop && (!b.add || b.name.length < 2)) bad('অফারের নাম আর কত % বাড়বে লিখুন।', 'invalid-argument');
      if (!d.stop && !(b.to > b.from && b.to - b.from <= 62 * DAY)) bad('শেষ দিন ঠিক করে দিন, সর্বোচ্চ ৬০ দিন।', 'invalid-argument');
      await db.runTransaction(async (t) => {
        const p = (await t.get(pRef(db))).data() || {}; const l = p.boosts || [];
        if (!d.stop && l.some((x) => x.to > b.from && x.from < b.to)) bad('এই দিনগুলোতে আরেকটা অফার আছে। আগে সেটা বন্ধ করুন।');
        t.set(pRef(db), { list: listOf(p), boosts: d.stop ? l.map((x) => (x.id === d.stop ? { ...x, to: Math.min(x.to, now) } : x)) : [...l, b] });
      });
      const dm = (t) => { const z = new Date(t + BD); return [`${z.getUTCDate()}/${z.getUTCMonth() + 1}`]; };
      if (!d.stop) await tellAll(db, `${b.name}: কমিশন ${taka(b.add)}% বেশি`, `${taka(dm(b.from))} থেকে ${taka(dm(b.to - 1))} পর্যন্ত আপনার কোড ও লিংকের অর্ডারে।`, `${b.en || 'Special days'}: ${b.add}% more commission`, `On orders by your code and link, ${dm(b.from)} to ${dm(b.to - 1)}.`);
      return { ok: true };
    }
    if (d.uid) bad('এটা শুধু পার্টনার নিজে দেখতে পারেন।', 'permission-denied');
    const inf = (await db.doc(`influencers/${uid}`).get()).data(); if (!inf) bad('অনুমোদনের পর এটা চালু হবে।', 'failed-precondition', 'This opens after your approval.');
    // the partner's own order book; only they can read it
    if (d.do === 'promoBook') return { ok: true, rows: ((await bRef(db, uid).get()).data() || {}).rows || [] };
    if (d.do === 'promoBookSave' || d.do === 'promoBookDel') {
      let rows;
      await db.runTransaction(async (t) => {
        const old = ((await t.get(bRef(db, uid))).data() || {}).rows || []; const was = old.find((x) => x.id === d.id);
        if (d.id && !was) bad('নামটা খাতায় নেই, পাতাটা রিফ্রেশ করুন।', 'not-found', 'This name is not in the book. Refresh the page.');
        if (d.do === 'promoBookDel') rows = old.filter((x) => x.id !== d.id);
        else {
          const x = { id: d.id || `${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`, at: was ? was.at : now, name: str(f.name, 60), phone: digits(f.phone), items: itemsOf(f.items, 10, 100), total: int(f.total, 0, 1000000), paid: int(f.paid, 0, 1000000), note: str(f.note, 120), done: !!f.done };
          if (x.name.length < 2) bad('নাম লিখুন।', 'invalid-argument', 'Write the name.');
          if (x.phone && !/^01[3-9]\d{8}$/.test(x.phone)) bad('সঠিক মোবাইল নম্বর দিন।', 'invalid-argument', 'Write a correct mobile number.');
          if (!x.items.length) bad('কোন বই লাগবে বাছুন।', 'invalid-argument', 'Choose the books.');
          if (x.paid > x.total) bad('অগ্রিম মোট দামের চেয়ে বেশি হতে পারে না।', 'invalid-argument', 'The advance cannot be more than the total.');
          if (!was && old.length >= 300) bad('খাতায় ৩০০ জনের বেশি রাখা যায় না। বই দেওয়া হয়ে গেছে এমন নাম মুছে দিন।', 'failed-precondition', 'The book holds 300 names. Remove some that are finished.');
          rows = was ? old.map((y) => (y.id === x.id ? x : y)) : [x, ...old];
        }
        t.set(bRef(db, uid), { rows, at: now });
      });
      return { ok: true, rows };
    }
    // The partner orders for a buyer: an ordinary cash-on-delivery order with the partner's own code. The same sums as
    // js/bookshop.js placeGuestOrder and firestore.rules; the shop phones the buyer as always.
    if (d.do === 'promoFor') {
      const x = { name: str(f.name, 80), phone: digits(f.phone), district: str(f.district, 30), address: str(f.address, 300) }; const want = itemsOf(f.items, 5, 20);
      if (!want.length) bad('কোন বই পাঠাব বাছুন।', 'invalid-argument', 'Choose the books.');
      if (want.length > 4) bad('এক অর্ডারে সর্বোচ্চ ৪ রকম বই নেওয়া যায়।', 'invalid-argument', 'One order can have 4 different books.');
      if (x.name.length < 2) bad('ক্রেতার নাম লিখুন।', 'invalid-argument', 'Write the buyer’s name.');
      if (!/^01[3-9]\d{8}$/.test(x.phone)) bad('ক্রেতার সঠিক মোবাইল নম্বর দিন।', 'invalid-argument', 'Write the buyer’s correct mobile number.');
      if (x.phone === inf.phone) bad('নিজের নম্বরের অর্ডারে কমিশন নেই। ক্রেতার নম্বর দিন।', 'failed-precondition', 'Orders from your own number earn nothing. Give the buyer’s number.');
      if (x.district.length < 2 || x.address.length < 8) bad('জেলা ও পুরো ঠিকানা লিখুন।', 'invalid-argument', 'Write the district and the full address.');
      if (f.ok !== true) bad('ক্রেতা রাজি আছেন কি না জেনে টিক দিন।', 'invalid-argument', 'Tick that the buyer has agreed.');
      const [cs, cf, blk, ...ps] = await Promise.all([db.doc(`coupons/${inf.code}`).get(), db.doc('config/app').get(), db.doc(`blocked/${x.phone}`).get(), ...want.map((i) => db.doc(`products/${i.id}`).get())]);
      const c = cs.data() || {}; const cfg = cf.data() || {};
      if (c.active !== true) bad('আপনার প্রোমো কোড এখন বন্ধ। আমাদের জানান।', 'failed-precondition', 'Your promo code is off now. Please tell us.');
      if (blk.exists) bad('এই নম্বরে অর্ডার নেওয়া যাচ্ছে না। আমাদের জানান।', 'failed-precondition', 'We cannot take an order for this number. Please tell us.');
      const items = want.map((i, k) => { const p = ps[k].data(); if (!canBuy(p) || p.stock === 0) bad('একটা বই এখন বিক্রি হচ্ছে না, পাতাটা রিফ্রেশ করুন।', 'failed-precondition', 'One of the books is not on sale now. Refresh the page.'); return { id: i.id, title: str(p.title, 120), qty: i.qty, price: priceOf(p) }; });
      const sub = items.reduce((a, i) => a + i.price * i.qty, 0);
      const raw = sub >= (c.min || 0) ? (c.kind === 'pct' ? Math.floor((sub * (c.value || 0)) / 100) : c.value || 0) : 0; const discount = Math.min(sub, c.max > 0 ? Math.min(raw, c.max) : raw);
      const fee = cfg.freeOver > 0 && sub >= cfg.freeOver ? 0 : cfg.feeIn > 0 && /ঢাকা|dhaka/i.test(x.district) ? Number(cfg.feeIn) : Number(cfg.deliveryFee ?? 60);
      const total = sub + fee - discount;
      if (d.total !== total) bad('দাম এইমাত্র বদলেছে, পাতাটা রিফ্রেশ করে আবার দেখুন।', 'failed-precondition', 'A price has just changed. Refresh and look again.');
      const same = (await db.collection('guestOrders').where('phone', '==', x.phone).get()).docs.map((y) => y.data());
      if (same.some((o) => o.createdAt > now - DAY && !['cancelled', 'returned'].includes(o.status))) bad('এই নম্বরে আজ একটা অর্ডার আছে, তাই আরেকটা নেওয়া হয়নি।', 'failed-precondition', 'This number has an order from today already.');
      const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const code = `OA${Array.from({ length: 7 }, () => A[Math.floor(Math.random() * A.length)]).join('')}`;
      const title = items.length > 1 ? `${items[0].title} + আরও ${taka(items.length - 1)}টি` : items[0].title;
      await db.runTransaction(async (t) => {
        const r = db.doc(`influencers/${uid}`); const l = (((await t.get(r)).data() || {}).forAt || []).filter((y) => y > now - DAY);
        const bk = d.book ? ((await t.get(bRef(db, uid))).data() || {}).rows || [] : null; // the name in the order book this order is for
        if (l.length >= FOR_DAY) bad(`একদিনে ${taka(FOR_DAY)}টার বেশি অর্ডার দেওয়া যায় না। বেশি লাগলে আমাদের জানান।`, 'failed-precondition', `You can place ${FOR_DAY} orders a day. Tell us if you need more.`);
        t.update(r, { forAt: [...l, now] }); if (bk) t.set(bRef(db, uid), { rows: bk.map((y) => (y.id === d.book ? { ...y, done: true } : y)), at: now });
        t.set(db.collection('guestOrders').doc(), { ...x, items, title, qty: items.reduce((a, i) => a + i.qty, 0), subtotal: sub, delivery: fee, total, payment: 'cod', status: 'new', guest: true, src: 'partner', code, ch: 'partner', coupon: inf.code, discount, ...(c.pgift ? { pgift: c.pgift } : {}), by: 'hand', createdAt: now, updatedAt: now });
        t.set(db.doc(`track/${code}`), { title, status: 'new', p2: x.phone.slice(-2), total, createdAt: now, updatedAt: now });
      });
      await tellOwners(db, 'পার্টনার ক্রেতার হয়ে অর্ডার দিয়েছেন', `${inf.name}: ${firstName(x.name)}, ৳${taka(total)}। ক্রেতাকে ফোন করে কনফার্ম করুন।`);
      return { ok: true, code };
    }
    return bad('অনুরোধটা বোঝা যায়নি।', 'invalid-argument');
  }

  // Once a day, between 10 in the morning and 8 at night: a partner whose account has steps left, whose coupon is
  // about to end, or who has had no order for 14 days hears from us. The first and the last at most once in 14 days.
  async function remind(db, tools, now = Date.now()) {
    const h = new Date(now + BD).getUTCHours(); if (h < 10 || h > 19) return 0;
    const m = db.doc('influencerTop/remind'); const day = new Date(now + BD).toISOString().slice(0, 10);
    if (((await m.get()).data() || {}).day === day) return 0;
    await m.set({ day });
    const all = (await db.collection('influencers').get()).docs.map((x) => ({ ...x.data(), uid: x.id })); let sent = 0;
    const buys = (await db.collection('partnerOrders').get()).docs.map((x) => ({ ...x.data(), id: x.id }));
    for (const inf of all) {
      const say = async (...a) => { await db.collection('notes').doc().set(note(inf.uid, ...a)); sent += 1; };
      const g = buys.find((o) => o.uid === inf.uid && o.gift && o.gift.amt > 0 && !o.gift.used && !o.gift.told && o.gift.until > now && o.gift.until < now + 5 * DAY);
      if (g) {
        await db.doc(`partnerOrders/${g.id}`).set({ gift: { ...g.gift, told: now } }, { merge: true }); const left = Math.max(1, Math.ceil((g.gift.until - now) / DAY));
        await say(`৳${taka(g.gift.amt)} কুপনের আর ${taka(left)} দিন বাকি`, `৳${taka(g.gift.need)} বা তার বেশি Partner order করলে কুপনটা নিজে থেকেই কাটা যাবে।`, `Your ৳${g.gift.amt} coupon ends in ${left} days`, `It is taken off a partner order of ৳${g.gift.need} or more.`); continue;
      }
      const c = (await db.doc(`coupons/${inf.code}`).get()).data() || {};
      if (c.active !== true || (inf.nudgeAt || 0) > now - 14 * DAY) continue;
      const since = inf.createdAt || 0; const orders = await tools.ordersOf(db, inf.code); const { rows } = tools.work(inf, orders);
      const left = Object.values(await tools.checkOf(db, inf.uid, inf, tools.agreed(inf))).filter((x) => !x).length;
      const last = Math.max(since, 0, ...rows.map((r) => r.at), ...buys.filter((o) => o.uid === inf.uid).map((o) => o.at));
      if (left && since < now - 3 * DAY) await say(`অ্যাকাউন্টের ${taka(left)}টা ধাপ বাকি`, 'ধাপগুলো শেষ করলে টাকা তুলতে পারবেন। কয়েক মিনিট লাগবে।', `${left} steps of your account are left`, 'Finish them to be able to withdraw. It takes a few minutes.');
      else if (last < now - 14 * DAY) await say('১৪ দিন কোনো অর্ডার আসেনি', 'ড্যাশবোর্ডের "লিংক" ট্যাবে পাঠানোর মতো লেখা তৈরি আছে। আজ একটা গ্রুপে দিয়ে দেখুন। কোনো অসুবিধা হলে আমাদের জানান।', 'No orders for 14 days', 'Ready-made messages are in the Links tab. Try sharing one today, and tell us if something is in your way.');
      else continue;
      await db.doc(`influencers/${inf.uid}`).set({ nudgeAt: now }, { merge: true });
    }
    return sent;
  }
  return { handle, get, show, remind };
};
Object.assign(module.exports, { DEF, planAt, planNow, raise, monthOfNow, weekOf, weekStart });
