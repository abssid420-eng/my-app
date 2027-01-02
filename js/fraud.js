// Steadfast's record of a phone number (its fraud-check score API, with the shop's own Steadfast keys
// from secrets/courier): what share of this number's parcels were delivered / cancelled / returned,
// about how many parcels it has had, and fraud reports by other sellers. Shown beside each open order
// so a likely fake cash-on-delivery order is caught before it is packed. Steadfast gives no exact
// counts any more, only ratios and a range ("10+"). Kept 7 days in fraudCheck/{phone}.
import { $, esc, toBn, toast, modal, once, fmtDate } from './ui.js';

const API = 'https://portal.packzy.com/api/v1/fraud_check/score/';
const KEEP = 7 * 864e5;
export const fkey = (p) => String(p || '').replace(/\D/g, '').slice(-10);
const pct = (n) => `${toBn(Math.round(Number(n) || 0))}%`;
const num = (x) => (x === null || x === undefined || x === '' ? null : Number(x));

async function search(sf, phone) {
  let r;
  try { r = await fetch(API + '0' + fkey(phone), { headers: { 'Api-Key': sf.sfKey, 'Secret-Key': sf.sfSecret } }); }
  catch (e) { throw new Error('Steadfast-এ যাওয়া গেল না — ইন্টারনেট দেখুন'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw new Error('Steadfast-এর চাবি কাজ করছে না — সেটিংসে আবার বসান');
  if (r.status === 429) throw new Error('Steadfast এখন আর খুঁজতে দিচ্ছে না — একটু পরে আবার');
  if (!r.ok) throw new Error(j.message || `Steadfast উত্তর দেয়নি (${r.status})`);
  return {
    del: num(j.delivery_ratio), can: num(j.cancellation_ratio), ret: num(j.return_ratio),
    band: String(j.volume_band || 'none'), range: j.volume_range ? String(j.volume_range).slice(0, 10) : '',
    rep: Number(j.total_reports) || 0, doubt: !!j.doubtful_reports,
    cats: (j.fraud_categories || []).slice(0, 6).map((x) => String(x && x.name ? x.name : x).slice(0, 60)),
    why: (j.reasons || []).slice(0, 5).map((x) => String(x).slice(0, 160)),
    score: num(j.score), level: j.level ? String(j.level).slice(0, 20) : '',
  };
}

// the kept result, or a new search when there is none or it is older than 7 days (force: always)
export async function check(S, sf, phone, force = false) {
  const k = fkey(phone);
  if (k.length !== 10) return null;
  if (!force) { const old = await S.getOne('fraudCheck', k).catch(() => null); if (old && old.at && old.src === 'sf' && Date.now() - old.at < KEEP) return old; }
  if (!sf) return null;
  const res = { ...(await search(sf, phone)), src: 'sf', at: Date.now() };
  await S.setOne('fraudCheck', k, res, false).catch(() => {});
  return res;
}

const grade = (r) => (r.rep > 0 || (r.del !== null && r.del < 60) ? 'bad' : r.del !== null && r.del < 80 ? 'warn' : 'ok');
export function chip(r) {
  if (!r) return '';
  if (r.band === 'none' || r.del === null) return '<span class="chip warn">🆕 Steadfast-এ আগে পার্সেল নেই</span>';
  const g = grade(r);
  return `<span class="chip ${g}">${g === 'ok' ? '🟢' : g === 'warn' ? '🟡' : '🔴'} Steadfast: ${pct(r.del)} পৌঁছেছে${r.range ? ` · ${esc(toBn(r.range))} পার্সেল` : ''}${r.rep ? ` · ⚠️ ${toBn(r.rep)} অভিযোগ` : ''}</span>`;
}

// more(): extra lines below Steadfast's (our own parcels by courier, Pathao's record), filled when ready
export function detail(S, sf, phone, name, onNew, more) {
  const draw = (r, md) => {
    const g = grade(r);
    md.el.querySelector('.fc-body').innerHTML = r.band === 'none' || r.del === null ? '<p>এই নম্বরে Steadfast-এ আগে কোনো পার্সেল যায়নি। নতুন ক্রেতা হতে পারে — ফোনে কথা বলে নিশ্চিত হয়ে পাঠান।</p>' : `
      <div class="in-mini"><span>পার্সেল <b>${esc(toBn(r.range || '—'))}</b></span><span>পৌঁছেছে <b>${pct(r.del)}</b></span><span>বাতিল <b>${pct(r.can)}</b></span><span>ফেরত <b>${pct(r.ret)}</b></span></div>
      <p style="margin:10px 0 4px"><b>${g === 'ok' ? '🟢 নিরাপদ মনে হচ্ছে — পাঠানো যায়' : g === 'warn' ? '🟡 মাঝারি ঝুঁকি — ফোনে নিশ্চিত হয়ে পাঠান' : '🔴 ঝুঁকি বেশি — অগ্রিম টাকা নিন বা এড়িয়ে চলুন'}</b></p>
      ${r.rep ? `<p class="small"><span class="chip bad">⚠️ অন্য ব্যবসায়ীরা এই নম্বর নিয়ে ${toBn(r.rep)}টি অভিযোগ দিয়েছেন${r.doubt ? ' (কিছু সন্দেহজনক)' : ''}</span></p>` : ''}
      ${r.cats && r.cats.length ? `<p class="small">অভিযোগের ধরন: ${r.cats.map(esc).join(', ')}</p>` : ''}
      ${r.why && r.why.length ? `<ul class="small" style="margin:0;padding-left:18px">${r.why.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
    md.el.querySelector('.fc-at').textContent = `খোঁজা হয়েছে ${fmtDate(r.at)} · Steadfast`;
  };
  const md = modal(`<h2>🛡️ কুরিয়ার রিপোর্ট · ${esc(name || '')} ${esc(phone)}</h2><div class="fc-body"><div class="spinner"></div></div><div class="fc-more"></div>
    <div class="row-between" style="margin-top:10px"><span class="small muted fc-at"></span><button class="btn small ghost" id="fcAgain">🔄 আবার খুঁজুন</button></div>`, { wide: true });
  check(S, sf, phone).then((r) => r ? draw(r, md) : (md.el.querySelector('.fc-body').innerHTML = '<p class="muted">রিপোর্ট পাওয়া যায়নি।</p>')).catch((e) => { md.el.querySelector('.fc-body').innerHTML = `<p class="muted">${esc(e.message)}</p>`; });
  if (more) more().then((h) => { const x = md.el.querySelector('.fc-more'); if (x) x.innerHTML = h || ''; }).catch(() => {});
  $('#fcAgain', md.el).onclick = once($('#fcAgain', md.el), async () => {
    if (!sf) return toast('আগে Steadfast যুক্ত করুন', 'bad');
    try { const r = await check(S, sf, phone, true); draw(r, md); onNew && onNew(r); } catch (e) { toast(e.message, 'bad'); }
  });
}

// fills every <span data-fc="phone10"> on the page; searches new numbers one at a time (max per visit)
export async function fill(S, sf, root, max = 25) {
  const spots = [...root.querySelectorAll('[data-fc]')];
  const keys = [...new Set(spots.map((x) => x.dataset.fc))].filter((k) => k.length === 10);
  const put = (k, r) => spots.filter((x) => x.dataset.fc === k).forEach((x) => { x.innerHTML = chip(r); });
  const kept = await Promise.all(keys.map((k) => S.getOne('fraudCheck', k).catch(() => null)));
  const todo = [];
  keys.forEach((k, i) => { const r = kept[i] && kept[i].src === 'sf' ? kept[i] : null; if (r) put(k, r); if (!r || Date.now() - r.at >= KEEP) todo.push(k); });
  if (!sf) return;
  for (const k of todo.slice(0, max)) {
    if (!root.isConnected) return;
    try { put(k, await check(S, sf, k, true)); } catch (e) { if (/চাবি|দিচ্ছে না/.test(e.message)) { toast(e.message, 'bad'); return; } }
  }
}
