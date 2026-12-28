// Courier record of a phone number, from BD Courier (one search covers Pathao, Steadfast, RedX,
// Paperfly, CarryBee and more): how many parcels this number got, how many it refused. Shown beside
// each open order so a likely fake cash-on-delivery order is caught before it is packed.
// The owner's API key lives in secrets/courier (bdcKey). Results are kept 7 days in fraudCheck/{phone}
// so the same number is not searched again (the free plan gives 50 searches a day).
import { $, esc, toBn, toast, modal, once, fmtDate } from './ui.js';

const API = 'https://api.bdcourier.com/courier-check';
const KEEP = 7 * 864e5;
export const fkey = (p) => String(p || '').replace(/\D/g, '').slice(-10);
const LEVEL = {
  safe: ['ok', '🟢', 'নিরাপদ'],
  low: ['ok', '🟢', 'কম ঝুঁকি'],
  medium: ['warn', '🟡', 'মাঝারি ঝুঁকি — ফোনে নিশ্চিত হোন'],
  high: ['bad', '🟠', 'উচ্চ ঝুঁকি — অগ্রিম নিন'],
  danger: ['bad', '🔴', 'অত্যন্ত ঝুঁকি — এড়িয়ে চলুন'],
};
const pct = (n) => `${toBn(Math.round(Number(n) || 0))}%`;

// one search, kept small: totals, the verdict and a line per courier that has parcels
async function search(key, phone) {
  let r;
  try { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ phone: '0' + fkey(phone) }) }); }
  catch (e) { throw new Error('BD Courier-এ যাওয়া গেল না — ইন্টারনেট দেখুন'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error('BD Courier-এর API Key ঠিক নেই — সেটিংসে আবার বসান');
  if (r.status === 429 || /limit/i.test(j.message || '')) throw new Error('আজকের BD Courier সার্চ শেষ — কাল আবার হবে');
  if (!r.ok || j.status !== 'success') throw new Error(j.message || `BD Courier উত্তর দেয়নি (${r.status})`);
  const d = j.data || {}; const s = d.summary || {}; const v = j.risk_verdict || {};
  const per = Object.entries(d).filter(([k, x]) => k !== 'summary' && x && x.total_parcel > 0)
    .map(([, x]) => ({ n: String(x.name || '').slice(0, 30), t: x.total_parcel || 0, s: x.success_parcel || 0, c: x.cancelled_parcel || 0 }));
  return {
    t: s.total_parcel || 0, s: s.success_parcel || 0, c: s.cancelled_parcel || 0, ratio: Number(s.success_ratio ?? j.success_ratio) || 0,
    level: LEVEL[v.level || j.risk_level] ? (v.level || j.risk_level) : '', why: (v.reasons || []).slice(0, 5).map((x) => String(x).slice(0, 160)),
    rep: Array.isArray(j.reports) ? j.reports.length : 0, per,
  };
}

// the kept result, or a new search when there is none or it is older than 7 days (force: always search)
export async function check(S, key, phone, force = false) {
  const k = fkey(phone);
  if (k.length !== 10) return null;
  if (!force) { const old = await S.getOne('fraudCheck', k).catch(() => null); if (old && old.at && Date.now() - old.at < KEEP) return old; if (!key) return old || null; }
  if (!key) return null;
  const res = { ...(await search(key, phone)), at: Date.now() };
  await S.setOne('fraudCheck', k, res, false).catch(() => {});
  return res;
}

export function chip(r) {
  if (!r) return '';
  if (!r.t) return '<span class="chip warn">🆕 কোনো কুরিয়ারে আগে পার্সেল নেই</span>';
  const [cls, dot, name] = LEVEL[r.level] || (r.ratio >= 80 ? LEVEL.safe : r.ratio >= 60 ? LEVEL.medium : LEVEL.high);
  return `<span class="chip ${cls}">${dot} কুরিয়ারে ${pct(r.ratio)} সফল · ${toBn(r.s)}/${toBn(r.t)}${r.c ? ` · ${toBn(r.c)} ফেরত` : ''}${cls === 'ok' ? '' : ` · ${esc(name.split(' — ')[0])}`}</span>`;
}

export function detail(S, key, phone, name, onNew) {
  const draw = (r, md) => {
    const [, dot, lv] = LEVEL[r.level] || ['', '', ''];
    md.el.querySelector('.fc-body').innerHTML = !r.t ? '<p>এই নম্বরে কোনো কুরিয়ারে আগে পার্সেল যায়নি। নতুন ক্রেতা হতে পারে — ফোনে কথা বলে নিশ্চিত হয়ে পাঠান।</p>' : `
      <div class="in-mini"><span>মোট পার্সেল <b>${toBn(r.t)}</b></span><span>পৌঁছেছে <b>${toBn(r.s)}</b></span><span>ফেরত/বাতিল <b>${toBn(r.c)}</b></span><span>সফল <b>${pct(r.ratio)}</b></span></div>
      ${lv ? `<p style="margin:10px 0 4px"><b>${dot} ${esc(lv)}</b></p>` : ''}
      ${r.why && r.why.length ? `<ul class="small" style="margin:0 0 8px;padding-left:18px">${r.why.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.rep ? `<p class="small"><span class="chip bad">⚠️ অন্য ব্যবসায়ীরা এই নম্বর নিয়ে ${toBn(r.rep)}টি অভিযোগ দিয়েছেন</span></p>` : ''}
      ${r.per.map((x) => `<div class="txrow"><span>${esc(x.n)}<br><span class="small muted">পৌঁছেছে ${toBn(x.s)} · ফেরত ${toBn(x.c)}</span></span><b>${pct(x.t ? (x.s / x.t) * 100 : 0)}</b></div>`).join('')}`;
    md.el.querySelector('.fc-at').textContent = `খোঁজা হয়েছে ${fmtDate(r.at)} · BD Courier`;
  };
  const md = modal(`<h2>🛡️ কুরিয়ার রিপোর্ট · ${esc(name || '')} ${esc(phone)}</h2><div class="fc-body"><div class="spinner"></div></div>
    <div class="row-between" style="margin-top:10px"><span class="small muted fc-at"></span><button class="btn small ghost" id="fcAgain">🔄 আবার খুঁজুন</button></div>`, { wide: true });
  check(S, key, phone).then((r) => r ? draw(r, md) : (md.el.querySelector('.fc-body').innerHTML = '<p class="muted">রিপোর্ট পাওয়া যায়নি।</p>')).catch((e) => { md.el.querySelector('.fc-body').innerHTML = `<p class="muted">${esc(e.message)}</p>`; });
  $('#fcAgain', md.el).onclick = once($('#fcAgain', md.el), async () => {
    if (!key) return toast('আগে BD Courier-এর API Key বসান', 'bad');
    try { const r = await check(S, key, phone, true); draw(r, md); onNew && onNew(r); } catch (e) { toast(e.message, 'bad'); }
  });
}

// fills every <span data-fc="phone10"> on the page; searches new numbers one at a time (max per visit)
export async function fill(S, key, root, max = 20) {
  const spots = [...root.querySelectorAll('[data-fc]')];
  const keys = [...new Set(spots.map((x) => x.dataset.fc))].filter((k) => k.length === 10);
  const put = (k, r) => spots.filter((x) => x.dataset.fc === k).forEach((x) => { x.innerHTML = chip(r); });
  const kept = await Promise.all(keys.map((k) => S.getOne('fraudCheck', k).catch(() => null)));
  const todo = [];
  keys.forEach((k, i) => { const r = kept[i]; if (r) put(k, r); if (!r || !r.at || Date.now() - r.at >= KEEP) todo.push(k); });
  if (!key) return;
  for (const k of todo.slice(0, max)) {
    if (!root.isConnected) return;
    try { put(k, await check(S, key, k, true)); } catch (e) { if (/API Key|শেষ/.test(e.message)) { toast(e.message, 'bad'); return; } }
  }
}

export function settings(S, cur, done) {
  const md = modal(`<h2>🛡️ কুরিয়ার রিপোর্ট (BD Courier)</h2>
    <p class="small">অর্ডারের নম্বরের পাশে দেখাবে এই নম্বরে Pathao, Steadfast, RedX, Paperfly, CarryBee-তে আগে কত পার্সেল গেছে আর কতগুলো ফেরত এসেছে।</p>
    <ol class="steps small"><li>bdcourier.com-এ ফ্রি অ্যাকাউন্ট খুলুন (ফ্রি প্ল্যানে দিনে ৫০টা সার্চ)।</li><li>ড্যাশবোর্ড → Settings থেকে API Key কপি করুন।</li><li>নিচে বসিয়ে "চেক করে সেভ" চাপুন।</li></ol>
    <label class="field"><span>API Key</span><input id="bdK" type="password" value="${esc((cur && cur.bdcKey) || '')}" autocomplete="off"></label>
    <p class="small muted">চাবি শুধু মালিক আর অর্ডার প্যাকার পড়তে পারে। একই নম্বর ৭ দিনে একবারই খোঁজা হয়।</p>
    <div class="row-between">${cur && cur.bdcKey ? '<button class="btn ghost small" id="bdDel">সংযোগ মুছুন</button>' : '<span></span>'}<button class="btn" id="bdGo">চেক করে সেভ</button></div>`);
  $('#bdGo', md.el).onclick = once($('#bdGo', md.el), async () => {
    const k = $('#bdK', md.el).value.trim();
    if (!k) return toast('API Key দিন', 'bad');
    try { await search(k, '01700000000'); } catch (e) { if (/API Key|উত্তর|যাওয়া/.test(e.message)) return toast(e.message, 'bad'); }
    await S.setOne('secrets', 'courier', { bdcKey: k });
    toast('যুক্ত হয়েছে — অর্ডারের পাশে রিপোর্ট দেখাবে', 'ok'); md.close(); done();
  });
  if ($('#bdDel', md.el)) $('#bdDel', md.el).onclick = once($('#bdDel', md.el), async () => { await S.setOne('secrets', 'courier', { bdcKey: '' }); toast('মুছে ফেলা হয়েছে', 'ok'); md.close(); done(); });
}
