// The owner's morning summary: at 8 AM (from the hourly reminders job, functions/nudge.js) a notification
// to every owner — yesterday's orders, sales and cancellations, the call list still waiting, the offer
// page's visitors and the ad spend typed in. It arrives like every other notification of the app (a push
// to the phone, and in the bell).
const xp = require('./xp');

const DAY = 86400000;
const AGAIN = { na: DAY, later: 3 * DAY }; // the call list's own rule (js/admin-landings.js)
const bn = (n) => String(Math.round(n || 0)).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const tk = (n) => `৳${bn(n).replace(/\B(?=([০-৯]{3})+(?![০-৯]))/g, ',')}`;

// pure: the text from the numbers (functions/morning.test.js)
function text(x) {
  const parts = [`অর্ডার ${bn(x.orders)}টি (${tk(x.sales)})`, x.cancelled ? `বাতিল ${bn(x.cancelled)}` : '', `কল বাকি ${bn(x.todo)} জন`,
    x.visitors ? `/hm-এ ${bn(x.visitors)} জন` : '', x.spend ? `অ্যাড খরচ ${tk(x.spend)}` : '', x.spend && x.sales ? `প্রতি ১ টাকায় ${bn(x.sales / x.spend)} টাকা বিক্রি` : ''];
  return parts.filter(Boolean).join(' · ');
}

async function summary(db, now = Date.now()) {
  const yday = xp.dayOf(now - DAY);
  const from = Date.parse(`${yday}T00:00:00+06:00`);
  const to = from + DAY;
  let orders = 0; let sales = 0; let cancelled = 0;
  for (const col of ['guestOrders', 'orders']) {
    const snap = await db.collection(col).where('createdAt', '>=', from).where('createdAt', '<', to).get().catch(() => null);
    if (!snap) continue;
    snap.forEach((d) => {
      const o = d.data() || {};
      if (o.status === 'cancelled') { cancelled += 1; return; }
      orders += 1; sales += Number(o.total) || 0;
    });
  }
  const leads = await db.collection('leads').get().catch(() => null);
  let todo = 0;
  if (leads) leads.forEach((d) => { const l = d.data() || {}; if (!l.st || (AGAIN[l.st] && now - (l.stAt || 0) > AGAIN[l.st])) todo += 1; });
  const st = ((await db.doc(`stats/${yday}`).get()).data() || {}).c || {};
  const spend = Number((((await db.doc('ledgerCfg/adspend').get()).data() || {}).hm || {})[yday]) || 0;
  return { day: yday, orders, sales, cancelled, todo, visitors: st.hmu_d || 0, spend };
}

// once a day: the notes for the owners (pushed into the job's own list)
async function forOwners(db, notes, now = Date.now()) {
  const flag = db.doc('ledgerCfg/morning');
  const today = xp.dayOf(now);
  if (((await flag.get()).data() || {}).day === today) return;
  await flag.set({ day: today, at: now });
  const x = await summary(db, now);
  const owners = (await db.collection('admins').get()).docs.filter((d) => d.data().role !== 'teacher').map((d) => d.id);
  for (const to of owners) notes.push({ to, title: '☀️ গতকালের হিসাব', body: text(x), link: 'admin.html' });
}

exports.morningRules = { text, summary, forOwners };
