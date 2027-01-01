// Two SMS companies, so a message still goes out when one of them stops (no balance, account
// closed, server down): the main one is tried first, the other only when the first refuses.
// Keys: serverSecrets/bulksms (BulkSMSBD; also keeps the OTP texts and `primary`) and
// serverSecrets/alphasms (Alpha SMS, api.sms.net.bd). No browser may read either document.
const NAME = { bulk: 'BulkSMSBD', alpha: 'Alpha SMS' };
const BULK_WHY = { 1002: 'Sender ID ভুল', 1003: 'তথ্য অপুরো', 1007: 'SMS ব্যালেন্স নেই', 1011: 'API key ভুল', 1032: 'সার্ভারের IP অনুমোদিত নয়' };
const ALPHA_WHY = { 400: 'তথ্য ভুল', 403: 'অনুমতি নেই', 405: 'API key ভুল', 409: 'ওদের সার্ভারে সমস্যা', 410: 'অ্যাকাউন্টের মেয়াদ শেষ', 411: 'অ্যাকাউন্ট বন্ধ', 413: 'Sender ID ভুল', 414: 'মেসেজ খালি', 415: 'মেসেজ বেশি লম্বা', 416: 'নম্বর ঠিক নেই', 417: 'SMS ব্যালেন্স নেই', 420: 'মেসেজ আটকে দিয়েছে' };
const wait = () => AbortSignal.timeout(12000); // a company that does not answer is skipped, not waited on
const json = (p) => p.then((r) => r.json()).catch(() => ({}));

// the companies that are set up, main one first
async function gateways(db) {
  const [b, a] = await Promise.all([db.doc('serverSecrets/bulksms').get(), db.doc('serverSecrets/alphasms').get()]);
  const bulk = b.data() || {}; const alpha = a.data() || {};
  const list = [];
  if (bulk.apiKey && bulk.senderId) list.push({ id: 'bulk', key: bulk });
  if (alpha.apiKey) list.push({ id: 'alpha', key: alpha });
  if (bulk.primary === 'alpha') list.reverse();
  return { list, bulk, alpha };
}

async function sendOne(gw, phone, message) {
  if (gw.id === 'bulk') {
    const body = new URLSearchParams({ api_key: gw.key.apiKey, type: 'text', number: `88${phone}`, senderid: gw.key.senderId, message });
    const out = await json(fetch('https://bulksmsbd.net/api/smsapi', { method: 'POST', body, signal: wait() }));
    const code = String(out.response_code || 'net');
    return { ok: Number(out.response_code) === 202, code, err: String(BULK_WHY[code] || out.error_message || 'উত্তর আসেনি').slice(0, 100) };
  }
  const p = { api_key: gw.key.apiKey, msg: message, to: `88${phone}` };
  if (gw.key.senderId) p.sender_id = gw.key.senderId;
  const out = await json(fetch('https://api.sms.net.bd/sendsms', { method: 'POST', body: new URLSearchParams(p), signal: wait() }));
  const code = out.error === undefined ? 'net' : String(out.error);
  return { ok: code === '0', code, err: String(ALPHA_WHY[code] || out.msg || 'উত্তর আসেনি').slice(0, 100) };
}

// one message: each company in turn until one takes it
async function sendSms(db, phone, message) {
  const { list } = await gateways(db);
  const tried = [];
  for (const gw of list) {
    const r = await sendOne(gw, phone, message).catch(() => ({ ok: false, code: 'net', err: 'উত্তর আসেনি' }));
    tried.push({ gw: gw.id, ...r });
    if (r.ok) {
      if (tried.length > 1) console.error('SMS went by the second company', tried[0].gw, tried[0].code);
      return { ok: true, gw: gw.id, tried };
    }
    console.error('SMS failed', gw.id, r.code, r.err);
  }
  const last = tried[tried.length - 1] || { code: 'nokey', err: 'কোনো SMS কোম্পানি সেট করা নেই' };
  return { ok: false, gw: '', tried, code: last.code, err: (tried.length ? tried.map((t) => `${NAME[t.gw]}: ${t.err}`).join(' · ') : last.err).slice(0, 120) };
}

// what is left at one company, in taka (null when it cannot be read)
async function balanceOf(id, key) {
  if (!key || !key.apiKey) return null;
  if (id === 'bulk') {
    const out = await json(fetch(`https://bulksmsbd.net/api/getBalanceApi?api_key=${encodeURIComponent(key.apiKey)}`, { signal: wait() }));
    return out.balance === undefined || Number.isNaN(Number(out.balance)) ? null : Number(out.balance);
  }
  const out = await json(fetch(`https://api.sms.net.bd/user/balance/?api_key=${encodeURIComponent(key.apiKey)}`, { signal: wait() }));
  const b = out && String(out.error) === '0' && out.data ? Number(out.data.balance) : NaN;
  return Number.isNaN(b) ? null : b;
}
// why a key was refused, for the owner's settings card
async function checkKey(id, key) {
  if (id === 'bulk') {
    const out = await json(fetch(`https://bulksmsbd.net/api/getBalanceApi?api_key=${encodeURIComponent(key.apiKey)}`, { signal: wait() }));
    return out.balance === undefined ? { ok: false, err: BULK_WHY[out.response_code] || out.error_message || 'API key মিলছে না' } : { ok: true, balance: Number(out.balance) };
  }
  const out = await json(fetch(`https://api.sms.net.bd/user/balance/?api_key=${encodeURIComponent(key.apiKey)}`, { signal: wait() }));
  return String(out.error) === '0' && out.data ? { ok: true, balance: Number(out.data.balance) } : { ok: false, err: ALPHA_WHY[out.error] || out.msg || 'API key মিলছে না' };
}
async function balances(db) {
  const { bulk, alpha } = await gateways(db);
  const [b, a] = await Promise.all([balanceOf('bulk', bulk), balanceOf('alpha', alpha)]);
  return { bulk: bulk.apiKey ? b : undefined, alpha: alpha.apiKey ? a : undefined, primary: bulk.primary === 'alpha' ? 'alpha' : 'bulk' };
}

module.exports = { NAME, BULK_WHY, gateways, sendSms, balances, balanceOf, checkKey };
