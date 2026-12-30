// Sends one SMS through BulkSMSBD, within the daily limits (per number and in all). Shared by txsms.js
// and bookcourse.js; not a cloud function itself (index.js does not export this file).
const { logSms } = require('./smslog');
const PER_NUMBER = 20; // messages a day to one number (codes included)
const PER_DAY = 300;   // all numbers together
const today = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);

// opt.always: sent even when the customer SMS (config/app.txSms) are off; opt.perNumber: another daily limit
async function send(db, rawPhone, message, purpose, name, opt = {}) {
  const phone = String(rawPhone || '').replace(/\D/g, '').replace(/^88/, '');
  if (!/^01[3-9]\d{8}$/.test(phone)) return;
  if (!opt.always && !((await db.doc('config/app').get()).data() || {}).txSms) return;
  const k = (await db.doc('serverSecrets/bulksms').get()).data();
  if (!k || !k.apiKey || !k.senderId) return;
  const ref = db.doc(`smsStats/${today()}`);
  const allowed = await db.runTransaction(async (t) => {
    const d = (await t.get(ref)).data() || { n: 0, to: {} };
    const mine = (d.to || {})[phone] || 0;
    if (d.n >= PER_DAY || mine >= (opt.perNumber || PER_NUMBER)) return false;
    t.set(ref, { n: d.n + 1, to: { ...(d.to || {}), [phone]: mine + 1 } });
    return true;
  });
  if (!allowed) return;
  const body = new URLSearchParams({ api_key: k.apiKey, type: 'text', number: `88${phone}`, senderid: k.senderId, message });
  const out = await fetch('https://bulksmsbd.net/api/smsapi', { method: 'POST', body }).then((r) => r.json()).catch(() => ({}));
  const ok = Number(out.response_code) === 202;
  if (!ok) {
    console.error('SMS failed', out.response_code, out.error_message);
    // a refused message does not count against our own daily limits
    await db.runTransaction(async (t) => {
      const d = (await t.get(ref)).data() || { n: 0, to: {} };
      const to = { ...(d.to || {}) };
      to[phone] = Math.max(0, (to[phone] || 0) - 1);
      t.set(ref, { n: Math.max(0, (d.n || 0) - 1), to });
    }).catch(() => {});
  }
  await logSms(db, phone, purpose, ok, name, message, ok ? {} : { code: String(out.response_code || 'net'), err: String(out.error_message || 'no answer').slice(0, 120) });
  return ok;
}

module.exports = { send };
