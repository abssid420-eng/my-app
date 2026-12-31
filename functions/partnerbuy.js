// Partners buying books from us to sell in their own area ("Partner order"). Prices are worked out here from
// the products themselves: a percent off the price printed on the book. The percent goes by the size of the order (at)
// and the product: pct for every product, own[id] where the shop set its own three. Above that they talk to the
// shop, which may give one percent for the whole order. No commission on these. partnerOrders/{id} is closed to browsers.
// promo.js hands over its helpers and passes the promoBuy… calls here.
const DEF = { at: [10000, 50000, 100000], pct: [20, 25, 30], own: {} };
const MAX_PCT = 50; const DAY = 86400000;
const NEXT = { new: ['ok', 'no'], ok: ['paid', 'no'], paid: ['sent'], sent: ['done'] };

// what a student pays now
function priceOf(p, now = Date.now()) {
  const list = Number(p.price) || 0; const sale = Number(p.salePrice) || 0;
  return sale > 0 && sale < list && (p.saleFrom || 0) <= now && now < (p.saleUntil || 0) ? sale : list;
}
// the price printed on the book; a book without a crossed-out price is sold at the printed one
const printedOf = (p) => Math.max(Number(p.mrp) || 0, Number(p.price) || 0);
const canBuy = (p) => !!p && p.published === true && !p.hidden && !p.demo && p.type !== 'course' && !(p.courses || []).length && Number(p.price) > 0;
// lines: [{ id, title, qty, mrp, student }] (printed price, what a student pays now) → each book's price for the partner and the sums. The step (0, 1, 2) goes by
// the order at the first step's prices; special = one percent for all the books
function quote(lines, cfg, special) {
  const at = (l, t) => { const pct = special == null ? (cfg.own[l.id] || cfg.pct)[t] : special; return { pct, price: Math.round((l.mrp * (100 - pct)) / 100) }; };
  const base = lines.reduce((a, l) => a + Math.round((l.mrp * (100 - (cfg.own[l.id] || cfg.pct)[0])) / 100) * l.qty, 0);
  const step = base >= cfg.at[2] ? 2 : base >= cfg.at[1] ? 1 : 0; const out = lines.map((l) => ({ ...l, ...at(l, step) }));
  return { lines: out, base, step, sum: out.reduce((a, l) => a + l.price * l.qty, 0), student: out.reduce((a, l) => a + l.student * l.qty, 0), mrp: out.reduce((a, l) => a + l.mrp * l.qty, 0) };
}

// The next-order coupon: what a larger order would have saved the partner on these same books (the third step's percent
// against the one they got), less the coupon already used on this order, so two in a row never add up to more than that.
function missed(lines, cfg, cut = 0) { return Math.max(0, lines.reduce((a, l) => a + Math.max(0, Math.round((l.mrp * (100 - l.pct)) / 100) - Math.round((l.mrp * (100 - (cfg.own[l.id] || cfg.pct)[2])) / 100)) * l.qty, 0) - cut); }
// the next order has to be at least this much: the shop's least, and never under five times the coupon
const needOf = (amt, min) => Math.max(min, Math.ceil((amt * 5) / 1000) * 1000);
// the best coupon this order can use
const couponFor = (orders, base, now = Date.now()) => orders.filter((o) => o.gift && o.gift.amt > 0 && !o.gift.used && o.gift.until > now && base >= o.gift.need).sort((a, b) => b.gift.amt - a.gift.amt)[0] || null;
// books coming back: how many copies may, and what they are worth
const backMax = (o, rule) => (rule.pct > 0 ? Math.max(1, Math.floor((o.lines.reduce((a, l) => a + l.qty, 0) * rule.pct) / 100)) : 0);
function backSum(o, items) {
  const of = (id) => o.lines.find((l) => l.id === id); const s = items.reduce((a, i) => a + of(i.id).price * i.qty, 0); const m = items.reduce((a, i) => a + of(i.id).mrp * i.qty, 0);
  const cut = o.sum > 0 ? Math.round(((o.cut || 0) * s) / o.sum) : 0; const share = o.gift && o.mrp > 0 ? Math.min(o.gift.amt, Math.round(((o.gift.first || o.gift.amt) * m) / o.mrp)) : 0;
  // the coupon grew with these books too: a used one is taken off the refund, an unused one gets smaller
  return { amt: Math.max(0, s - cut - (o.gift && o.gift.used ? share : 0)), share };
}

module.exports = ({ bad, int, str, digits, taka, note, tellOwners, planOf }) => {
  const cfgOf = async (db) => ({ ...DEF, ...(((await db.doc('influencerTop/buy').get()).data() || {}).cfg || {}) });
  const show = ({ by, ...o }) => ({ ...o, log: (o.log || []).map(({ by: x, ...l }) => l), ...(o.back ? { back: (({ by: x, ...k }) => ({ ...k, ...(k.st === 'new' || k.st === 'come' ? { amt: backSum(o, k.items).amt } : {}) }))(o.back) } : {}) }); // the staff id stays here
  const mine = async (db, uid) => (await db.collection('partnerOrders').where('uid', '==', uid).get()).docs.map((x) => show({ ...x.data(), id: x.id })).sort((a, b) => b.at - a.at).slice(0, 50);
  const all = async (db) => (await db.collection('partnerOrders').get()).docs.map((x) => show({ ...x.data(), id: x.id })).sort((a, b) => b.at - a.at).slice(0, 200);

  // a cancelled order gives its coupon back
  async function freeCoupon(t, db, o) { const r = db.doc(`partnerOrders/${o.cutFrom}`); const x = (await t.get(r)).data(); return x && x.gift ? () => { const { used, usedNo, ...g } = x.gift; t.update(r, { gift: { ...g, used: '' } }); } : null; }

  async function handle(db, uid, d, staff) {
    // a partner orders. total is what the page showed: another sum means a price has changed since
    if (d.do === 'promoBuy') {
      const inf = (await db.doc(`influencers/${uid}`).get()).data(); if (!inf) bad('অনুমোদনের পর বই কিনতে পারবেন।', 'failed-precondition', 'You can buy after your approval.');
      const f = d.data || {}; const x = { name: str(f.name, 60), phone: digits(f.phone), district: str(f.district, 30), address: str(f.address, 300), note: str(f.note, 300) };
      const want = (Array.isArray(f.items) ? f.items : []).slice(0, 30).map((i) => ({ id: String((i || {}).id || ''), qty: int((i || {}).qty, 0, 1000) })).filter((i) => /^[\w-]{1,80}$/.test(i.id) && i.qty > 0);
      if (!want.length || new Set(want.map((i) => i.id)).size !== want.length) bad('কোন বই কয়টা নেবেন বাছুন।', 'invalid-argument', 'Choose the books and how many.');
      if (x.name.length < 2) bad('নাম লিখুন।', 'invalid-argument', 'Write the name.');
      if (!/^01[3-9]\d{8}$/.test(x.phone)) bad('সঠিক মোবাইল নম্বর দিন।', 'invalid-argument', 'Write a correct mobile number.');
      if (x.district.length < 2 || x.address.length < 8) bad('জেলা ও পুরো ঠিকানা লিখুন।', 'invalid-argument', 'Write the district and the full address.');
      const [cfg, ...ps] = await Promise.all([cfgOf(db), ...want.map((i) => db.doc(`products/${i.id}`).get())]);
      const lines = want.map((i, k) => { const p = ps[k].data(); if (!canBuy(p)) bad('একটা বই এখন বিক্রি হচ্ছে না, পাতাটা রিফ্রেশ করুন।', 'failed-precondition', 'One of the books is not on sale now. Refresh the page.'); return { id: i.id, qty: i.qty, title: str(p.title, 120), mrp: printedOf(p), student: priceOf(p) }; });
      const q = quote(lines, cfg);
      if (q.base < cfg.at[0]) bad(`কমপক্ষে ৳${taka(cfg.at[0])}-এর অর্ডার করতে হবে।`, 'failed-precondition', `The smallest order is ৳${cfg.at[0]}.`);
      const orders = await mine(db, uid); const g = couponFor(orders, q.base); const cut = g ? Math.min(g.gift.amt, q.sum) : 0;
      if (d.total !== q.sum - cut) bad('দাম এইমাত্র বদলেছে, পাতাটা রিফ্রেশ করে আবার দেখুন।', 'failed-precondition', 'A price has just changed. Refresh and look again.');
      if (orders.filter((o) => o.st === 'new').length >= 3) bad('আগের অর্ডারগুলো কনফার্ম হওয়ার পর আবার অর্ডার করুন।', 'failed-precondition', 'Wait until your earlier orders are confirmed.');
      let no = 0; const ref = db.collection('partnerOrders').doc();
      await db.runTransaction(async (t) => {
        const s = db.doc('influencerTop/buySerial'); const gr = g && db.doc(`partnerOrders/${g.id}`); const old = gr ? (await t.get(gr)).data() : null;
        no = Math.max(1000, ((await t.get(s)).data() || {}).n || 0) + 1;
        if (g && (!old || !old.gift || old.gift.used || old.gift.amt !== g.gift.amt)) bad('কুপনটা এইমাত্র বদলেছে, পাতাটা রিফ্রেশ করুন।', 'failed-precondition', 'The coupon has just changed. Refresh the page.');
        t.set(s, { n: no }); if (g) t.update(gr, { gift: { ...old.gift, used: ref.id, usedNo: no } });
        t.set(ref, { no, uid, who: inf.name, pno: inf.no || 0, ...x, lines: q.lines, step: q.step, sum: q.sum, student: q.student, mrp: q.mrp, fee: 0, total: q.sum - cut, ...(g ? { cut, cutFrom: g.id, cutNo: g.no } : {}), st: 'new', at: Date.now(), log: [{ st: 'new', at: Date.now() }] });
      });
      await tellOwners(db, `Partner order PO-${no}`, `${inf.name}: ৳${taka(q.sum - cut)}, ${taka(q.lines.reduce((a, l) => a + l.qty, 0))}টি। ফোন করে কনফার্ম করুন।`);
      return { ok: true, no };
    }
    if (d.do === 'promoBuyStop') {
      await db.runTransaction(async (t) => {
        const r = db.doc(`partnerOrders/${/^[\w-]{4,60}$/.test(d.id) ? d.id : 'none'}`); const o = (await t.get(r)).data();
        const free = o && o.cutFrom ? await freeCoupon(t, db, o) : null;
        if (!o || o.uid !== uid || o.st !== 'new') bad('এই অর্ডার আর বাতিল করা যাবে না। আমাদের ফোন করুন।', 'failed-precondition', 'This order can no longer be cancelled here. Please call us.');
        t.update(r, { st: 'no', why: '', self: true, log: [...o.log, { st: 'no', at: Date.now() }] }); if (free) free();
      });
      return { ok: true };
    }
    // the partner wants to send unsold books back
    if (d.do === 'promoBuyBack' || d.do === 'promoBuyBackStop') {
      const rule = (await planOf(db)).back; let msg;
      await db.runTransaction(async (t) => {
        const r = db.doc(`partnerOrders/${/^[\w-]{4,60}$/.test(d.id) ? d.id : 'none'}`); const o = (await t.get(r)).data();
        if (!o || o.uid !== uid || o.st !== 'done') bad('পৌঁছানো অর্ডারের বই ফেরত দেওয়া যায়।', 'failed-precondition', 'Only books of a delivered order can come back.');
        if (d.do === 'promoBuyBackStop') { if (!o.back || o.back.st !== 'new') bad('এই ফেরতের অনুরোধ আর বাতিল করা যাবে না।', 'failed-precondition', 'This request can no longer be cancelled.'); t.update(r, { back: null }); return; }
        const got = (o.log.filter((l) => l.st === 'done').pop() || o).at;
        if (o.back && o.back.st !== 'no') bad('এই অর্ডারের ফেরতের অনুরোধ আগেই দেওয়া হয়েছে।', 'failed-precondition', 'You have asked for this order already.');
        if (!(rule.pct > 0) || Date.now() > got + rule.days * DAY) bad('এই অর্ডারের বই ফেরত দেওয়ার সময় শেষ।', 'failed-precondition', 'The time to return books of this order is over.');
        const items = (Array.isArray((d.data || {}).items) ? d.data.items : []).slice(0, 30).map((i) => ({ id: String((i || {}).id || ''), qty: int((i || {}).qty, 0, 1000) })).filter((i) => i.qty > 0);
        const n = items.reduce((a, i) => a + i.qty, 0); const max = backMax(o, rule);
        if (!n || new Set(items.map((i) => i.id)).size !== items.length || items.some((i) => !o.lines.some((l) => l.id === i.id && l.qty >= i.qty))) bad('কোন বই কয়টা ফেরত দেবেন বাছুন।', 'invalid-argument', 'Choose the books and how many.');
        if (n > max) bad(`এই অর্ডারের সর্বোচ্চ ${taka(max)}টা বই ফেরত দেওয়া যায়।`, 'invalid-argument', `At most ${max} books of this order can come back.`);
        t.update(r, { back: { items, n, amt: backSum(o, items).amt, st: 'new', at: Date.now(), note: str((d.data || {}).note, 200) } }); msg = `PO-${o.no}: ${o.who}, ${taka(n)}টা বই`;
      });
      if (msg) await tellOwners(db, 'পার্টনার বই ফেরত দিতে চান', msg);
      return { ok: true };
    }
    if (!staff) bad('এই কাজের অনুমতি নেই।', 'permission-denied');
    if (d.do === 'promoBuyCfg') {
      const f = d.data || {}; const three = (l, max) => [0, 1, 2].map((i) => int((Array.isArray(l) ? l : [])[i], 0, max)); const up = (l) => l[0] <= l[1] && l[1] <= l[2];
      const cfg = { at: three(f.at, 10000000), pct: three(f.pct, MAX_PCT), own: {} };
      if (!(cfg.at[0] < cfg.at[1] && cfg.at[1] < cfg.at[2])) bad('অর্ডারের তিনটা অঙ্ক ছোট থেকে বড় দিন।', 'invalid-argument');
      for (const [k, l] of Object.entries(f.own || {}).slice(0, 200)) if (/^[\w-]{1,80}$/.test(k)) cfg.own[k] = three(l, MAX_PCT);
      if (![cfg.pct, ...Object.values(cfg.own)].every(up)) bad('বড় অর্ডারে ছাড় ছোট অর্ডারের চেয়ে কম হতে পারে না।', 'invalid-argument');
      await db.doc('influencerTop/buy').set({ cfg, at: Date.now(), by: uid }); return { ok: true };
    }
    // unsold books: come → the partner sends them; paid → they are here and the money is sent; no → turned down
    if (d.do === 'promoBuyBackSet') {
      const f = d.data || {}; const now = Date.now(); const st = String(d.st || '');
      await db.runTransaction(async (t) => {
        const r = db.doc(`partnerOrders/${/^[\w-]{4,60}$/.test(d.id) ? d.id : 'none'}`); const o = (await t.get(r)).data(); const k = o && o.back; if (!k) bad('ফেরতের অনুরোধ পাওয়া যায়নি।', 'not-found');
        if (!({ new: ['come', 'no'], come: ['paid', 'no'] }[k.st] || []).includes(st)) bad('এই অনুরোধের অবস্থা আগেই বদলেছে, পাতাটা রিফ্রেশ করুন।');
        const up = { ...k, st, by: uid, [`${st}At`]: now }; const all = {}; let msg;
        if (st === 'no') { up.why = str(f.why, 160); if (up.why.length < 3) bad('কারণ লিখুন, পার্টনার এটা দেখবেন।', 'invalid-argument'); msg = ['বই ফেরত নেওয়া গেল না', up.why, 'the return was not accepted', up.why]; }
        if (st === 'come') msg = ['বই ফেরত পাঠান', 'বইগুলো ভালো করে প্যাক করে পাঠান। কুরিয়ার খরচ আপনার। বই অক্ষত পেলে টাকা পাঠাব।', 'send the books back', 'Pack them well; the courier charge is yours. We send the money when they arrive unharmed.'];
        if (st === 'paid') {
          up.trx = str(f.trx, 60); if (up.trx.length < 3) bad('TrxID বা টাকা পাঠানোর বিবরণ লিখুন।', 'invalid-argument');
          const s = backSum(o, k.items); up.amt = s.amt; if (f.amt !== undefined && Number(f.amt) !== s.amt) bad(`ফেরতের টাকা এখন ৳${taka(s.amt)}, পাতাটা রিফ্রেশ করুন।`);
          if (o.gift && !o.gift.used) all.gift = { ...o.gift, amt: o.gift.amt - s.share, need: needOf(o.gift.amt - s.share, o.gift.min || 0) };
          msg = [`ফেরতের ৳${taka(up.amt)} পাঠানো হয়েছে`, `TrxID ${up.trx}`, `৳${up.amt} is sent for the returned books`, `TrxID ${up.trx}`];
        }
        t.update(r, { ...all, back: up }); t.set(db.collection('notes').doc(), note(o.uid, `PO-${o.no}: ${msg[0]}`, msg[1], `PO-${o.no}: ${msg[2]}`, msg[3]));
      });
      return { ok: true };
    }
    // the shop moves an order on: confirmed (courier charge, an agreed percent) → paid → sent → delivered, or cancelled
    if (d.do === 'promoBuySet') {
      const f = d.data || {}; const now = Date.now(); const st = String(d.st || ''); const [cfg, plan] = await Promise.all([cfgOf(db), planOf(db)]);
      await db.runTransaction(async (t) => {
        const r = db.doc(`partnerOrders/${/^[\w-]{4,60}$/.test(d.id) ? d.id : 'none'}`); const o = (await t.get(r)).data(); if (!o) bad('অর্ডার পাওয়া যায়নি।', 'not-found');
        if (!(NEXT[o.st] || []).includes(st)) bad('অর্ডারের অবস্থা আগেই বদলেছে, পাতাটা রিফ্রেশ করুন।');
        const free = st === 'no' && o.cutFrom ? await freeCoupon(t, db, o) : null;
        const up = { st, log: [...o.log, { st, at: now, by: uid }] }; let msg;
        if (st === 'ok') {
          up.fee = int(f.fee, 0, 100000);
          if (f.special != null && f.special !== '') { up.special = int(f.special, 0, MAX_PCT); const q = quote(o.lines, DEF, up.special); up.lines = q.lines; up.sum = q.sum; }
          if (o.cut) up.cut = Math.min(o.cut, up.sum === undefined ? o.sum : up.sum); up.total = (up.sum === undefined ? o.sum : up.sum) - (o.cut ? up.cut : 0) + up.fee; msg = ['কনফার্ম হয়েছে', `মোট ৳${taka(up.total)}, কুরিয়ার খরচ ৳${taka(up.fee)} সহ।`, 'is confirmed', `৳${up.total} in all, with ৳${up.fee} for the courier.`];
        }
        if (st === 'paid') { up.trx = str(f.trx, 60); if (up.trx.length < 3) bad('TrxID বা টাকা পাওয়ার বিবরণ লিখুন।', 'invalid-argument'); msg = ['টাকা পেয়েছি', `৳${taka(o.total)} পেয়েছি। বই পাঠানোর প্রস্তুতি চলছে।`, 'is paid', `We have received ৳${o.total} and are packing your books.`];
          const amt = plan.next.on ? missed(o.lines, cfg, o.cut || 0) : 0;
          if (amt >= 50) { up.gift = { amt, first: amt, min: plan.next.min, need: needOf(amt, plan.next.min), until: now + plan.next.days * DAY, used: '' }; msg[1] += ` সাথে পরের অর্ডারের জন্য ৳${taka(amt)} কুপন, মেয়াদ ${taka(plan.next.days)} দিন।`; msg[3] += ` You also get a ৳${amt} coupon for your next order, good for ${plan.next.days} days.`; }
        }
        if (st === 'sent') { up.track = str(f.track, 80); msg = ['পাঠানো হয়েছে', up.track ? `ট্র্যাকিং: ${up.track}` : 'বই কুরিয়ারে গেছে।', 'is on its way', up.track ? `Tracking: ${up.track}` : 'Your books are with the courier.']; }
        if (st === 'done') msg = ['পৌঁছেছে', 'বই বুঝে নিন। কোনো সমস্যা থাকলে জানান।', 'is delivered', 'Check your books and tell us if anything is wrong.'];
        if (st === 'no') { up.why = str(f.why, 160); if (up.why.length < 3) bad('কেন বাতিল লিখুন, পার্টনার এটা দেখবেন।', 'invalid-argument'); msg = ['বাতিল হয়েছে', up.why, 'is cancelled', up.why]; }
        t.update(r, up); if (free) free(); t.set(db.collection('notes').doc(), note(o.uid, `Partner order PO-${o.no} ${msg[0]}`, msg[1], `Partner order PO-${o.no} ${msg[2]}`, msg[3]));
      });
      return { ok: true };
    }
    return bad('অনুরোধটা বোঝা যায়নি।', 'invalid-argument');
  }
  return { handle, cfgOf, mine, all };
};
Object.assign(module.exports, { missed, needOf, couponFor, backMax, backSum, quote, priceOf, printedOf, canBuy, DEF });
