// Sends one SMS (main SMS company, the other one if it refuses: smsgw.js), within the daily limits (per number and in all). Shared by txsms.js
// and bookcourse.js; not a cloud function itself (index.js does not export this file).
const { logSms } = require('./smslog');
const { gateways, sendSms } = require('./smsgw');
const PER_NUMBER = 20; // messages a day to one number (codes included)
const PER_DAY = 300;   // all numbers together
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);

// opt.always: sent even when the customer SMS (config/app.txSms) are off; opt.perNumber: another daily limit
async function send(db, rawPhone, message, purpose, name, opt = {}) {
  const phone = String(rawPhone || '').replace(/\D/g, '').replace(/^88/, '');
  if (!/^01[3-9]\d{8}$/.test(phone)) return;
  if (!opt.always && !((await db.doc('config/app').get()).data() || {}).txSms) return;
  if (!(await gateways(db)).list.length) return;
  const ref = db.doc(`smsStats/${today()}`);
  const allowed = await db.runTransaction(async (t) => {
    const d = (await t.get(ref)).data() || { n: 0, to: {} };
    const mine = (d.to || {})[phone] || 0;
    if (d.n >= PER_DAY || mine >= (opt.perNumber || PER_NUMBER)) return false;
    t.set(ref, { n: d.n + 1, to: { ...(d.to || {}), [phone]: mine + 1 } });
    return true;
  });
  if (!allowed) return;
  const out = await sendSms(db, phone, message);
  const ok = out.ok;
  if (!ok) {
    // a refused message does not count against our own daily limits
    await db.runTransaction(async (t) => {
      const d = (await t.get(ref)).data() || { n: 0, to: {} };
      const to = { ...(d.to || {}) };
      to[phone] = Math.max(0, (to[phone] || 0) - 1);
      t.set(ref, { n: Math.max(0, (d.n || 0) - 1), to });
    }).catch(() => {});
  }
  await logSms(db, phone, purpose, ok, name, message, ok ? { gw: out.gw } : { code: String(out.code), err: out.err });
  return ok;
}

module.exports = { send };
