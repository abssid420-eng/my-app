// smsgw.js: the second SMS company takes a message the first refuses (fake database and fetch, no real SMS)
const gw = require('./smsgw');
const docs = {};
const db = { doc: (p) => ({ get: async () => ({ data: () => docs[p] }) }) };
let calls = [];
let mode = {};
global.fetch = async (url, opt = {}) => {
  calls.push(url.split('?')[0]);
  const body = opt.body ? Object.fromEntries(opt.body) : {};
  if (url.includes('bulksmsbd.net/api/smsapi')) return { json: async () => (mode.bulk === 'ok' ? { response_code: 202 } : { response_code: 1007, error_message: 'Insufficient' }) };
  if (url.includes('api.sms.net.bd/sendsms')) { if (mode.alpha === 'hang') throw new Error('timeout'); return { json: async () => (mode.alpha === 'ok' ? { error: 0, msg: 'ok', data: { request_id: 1 }, _to: body.to, _sid: body.sender_id } : { error: 417, msg: 'Insufficient balance' }) }; }
  if (url.includes('getBalanceApi')) return { json: async () => ({ balance: 12.5 }) };
  if (url.includes('user/balance')) return { json: async () => ({ error: 0, msg: 'Success', data: { balance: '150.0000' } }) };
  return { json: async () => ({}) };
};
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(got)); if (!ok) process.exitCode = 1; };
(async () => {
  // nothing set up
  let r = await gw.sendSms(db, '01700000001', 'hi'); eq('no company', [r.ok, r.code], [false, 'nokey']);
  docs['serverSecrets/bulksms'] = { apiKey: 'b', senderId: '880' };
  docs['serverSecrets/alphasms'] = { apiKey: 'a' };
  // bulk works: alpha not tried
  mode = { bulk: 'ok', alpha: 'ok' }; calls = [];
  r = await gw.sendSms(db, '01700000001', 'hi'); eq('bulk first', [r.ok, r.gw, calls.length], [true, 'bulk', 1]);
  // bulk refuses: alpha takes it
  mode = { bulk: 'bad', alpha: 'ok' }; calls = [];
  r = await gw.sendSms(db, '01700000001', 'hi'); eq('falls to alpha', [r.ok, r.gw, calls.length], [true, 'alpha', 2]);
  // both refuse
  mode = { bulk: 'bad', alpha: 'bad' };
  r = await gw.sendSms(db, '01700000001', 'hi'); eq('both fail', [r.ok, r.err], [false, 'BulkSMSBD: SMS ব্যালেন্স নেই · Alpha SMS: SMS ব্যালেন্স নেই']);
  // alpha hangs / network error
  mode = { bulk: 'bad', alpha: 'hang' };
  r = await gw.sendSms(db, '01700000001', 'hi'); eq('alpha network error', [r.ok, r.tried[1].code], [false, 'net']);
  // alpha as main
  docs['serverSecrets/bulksms'].primary = 'alpha'; mode = { bulk: 'ok', alpha: 'ok' }; calls = [];
  r = await gw.sendSms(db, '01700000001', 'hi'); eq('alpha main', [r.ok, r.gw, calls[0]], [true, 'alpha', 'https://api.sms.net.bd/sendsms']);
  // only alpha set up
  delete docs['serverSecrets/bulksms'];
  mode = { alpha: 'ok' };
  r = await gw.sendSms(db, '01700000001', 'hi'); eq('only alpha', [r.ok, r.gw], [true, 'alpha']);
  // balances
  docs['serverSecrets/bulksms'] = { apiKey: 'b', senderId: '880' };
  eq('balances', await gw.balances(db), { bulk: 12.5, alpha: 150, primary: 'bulk' });
  eq('check alpha key', await gw.checkKey('alpha', { apiKey: 'a' }), { ok: true, balance: 150 });
})();
