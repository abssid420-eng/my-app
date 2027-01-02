// Where a Steadfast or RedX parcel is now, for the admin: its status, the latest step of its journey and when
// that step happened. The courier is asked straight from the admin's browser with the shop's own keys
// (secrets/courier); nothing is written on the order — delivery itself is recorded by syncCourier and the server.
import { $, $$, esc, toBn, fmtDate, ic, courierName, courierUrl } from './ui.js';
import { RX_NAME, rxConfig, redxStatus, redxTrack } from './redx.js';
import { PTH_NAME, pathaoStatus } from './pathao.js';

const SF = 'https://portal.packzy.com/api/v1';
export const SF_NAME = { pending: 'কুরিয়ারে আছে', in_review: 'কুরিয়ার দেখছে', hold: 'আটকে আছে', delivered: 'পৌঁছেছে', partial_delivered: 'আংশিক পৌঁছেছে', cancelled: 'কুরিয়ারে বাতিল', delivered_approval_pending: 'পৌঁছেছে (অনুমোদনের অপেক্ষায়)', partial_delivered_approval_pending: 'আংশিক (অনুমোদনের অপেক্ষায়)', cancelled_approval_pending: 'বাতিল (অনুমোদনের অপেক্ষায়)', unknown: 'অজানা', unknown_approval_pending: 'অজানা' };
const tone = (s) => (/^(partial_)?delivered/.test(s) ? 'ok' : /^(cancelled|returned|agent-returning)/.test(s) ? 'bad' : s === 'hold' || s === 'agent-hold' ? 'warn' : '');

// "2026-12-31 20:15:00" is Bangladesh time; a value with a zone ("…Z") says its own
export function sfTime(v) {
  const s = String(v || '').trim();
  if (!s) return 0;
  const iso = s.replace(' ', 'T');
  return Date.parse(/T.*(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : `${iso}${iso.includes('T') ? '' : 'T00:00:00'}+06:00`) || 0;
}
// the steps, newest first
export function sfSteps(j) {
  const l = j && (Array.isArray(j) ? j : j.tracking || j.trackings);
  return (Array.isArray(l) ? l : []).map((x, i) => ({ text: String(x.text || x.message_bn || x.message_en || '').trim(), at: sfTime(x.created_at || x.updated_at || x.time), i, n: +x.id || 0 }))
    .filter((x) => x.text).sort((a, b) => b.at - a.at || b.n - a.n || b.i - a.i);
}
export function clock(ts) {
  const d = new Date(ts + 216e5); const h = d.getUTCHours();
  const part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
  return `${fmtDate(ts)}, ${part} ${toBn(h % 12 || 12)}:${toBn(String(d.getUTCMinutes()).padStart(2, '0'))}`;
}
export function ago(ts, now = Date.now()) {
  const m = Math.floor((now - ts) / 6e4);
  if (m < 1) return 'এইমাত্র';
  if (m < 60) return `${toBn(m)} মিনিট আগে`;
  if (m < 1440) return `${toBn(Math.floor(m / 60))} ঘণ্টা আগে`;
  return `${toBn(Math.floor(m / 1440))} দিন আগে`;
}

async function ask(k, path) {
  let r;
  try { r = await fetch(SF + path, { headers: { 'Api-Key': k.sfKey, 'Secret-Key': k.sfSecret, 'Content-Type': 'application/json' } }); } catch { throw new Error('Steadfast-এ সংযোগ হয়নি'); }
  if (r.status === 401 || r.status === 403) throw new Error('Steadfast-এর API Key কাজ করছে না');
  if (r.status === 429) throw new Error('Steadfast এখন আর খুঁজতে দিচ্ছে না, একটু পরে আবার চাপুন');
  if (!r.ok) throw new Error('Steadfast থেকে তথ্য আসেনি');
  return r.json().catch(() => ({}));
}
const seen = new Map(); // order id → { at, status, steps }: asked again after 5 minutes, or by the button
async function parcel(k, o, fresh) {
  const old = seen.get(o.id);
  if (!fresh && old && Date.now() - old.at < 3e5) return old;
  // Pathao: only where the parcel is now (asked through the server)
  if (o.courier === 'pathao') {
    const st = await pathaoStatus((await import('./store.js')).store(), o.cid);
    const got = { at: Date.now(), status: st || o.courierStatus || '', steps: [] };
    seen.set(o.id, got);
    return got;
  }
  const rx = o.courier === 'redx' ? rxConfig(k) : null;
  const [s, h] = await Promise.allSettled(rx ? [redxStatus(rx, o.cid).then((st) => ({ delivery_status: st })), redxTrack(rx, o.cid)] : [ask(k, `/status_by_cid/${encodeURIComponent(o.cid)}`), ask(k, `/trackings_by_invoice/${encodeURIComponent(o.id)}`)]);
  const status = (s.status === 'fulfilled' && s.value.delivery_status) || '';
  const steps = h.status === 'fulfilled' ? sfSteps(h.value) : [];
  if (!status && !steps.length) throw (s.reason || h.reason || new Error(`${courierName(o)} থেকে তথ্য আসেনি`));
  const got = { at: Date.now(), status: status || o.courierStatus || '', steps };
  seen.set(o.id, got);
  return got;
}

const link = (o) => (o.tracking ? `<a href="${esc(courierUrl(o))}" target="_blank" rel="noopener">${courierName(o)}-এ দেখুন</a>` : '');
const chip = (s) => `<span class="chip ${tone(s)}">${esc(SF_NAME[s] || RX_NAME[s] || PTH_NAME[s] || s || 'অজানা')}</span>`;
const again = '<button type="button" data-sft-re>আবার দেখুন</button>';
function view(o, p) {
  const [now, ...rest] = p.steps;
  return `<div class="sft-top">${ic('send')} <b>${courierName(o)}</b> ${chip(p.status)}</div>
    ${now ? `<div class="sft-now">${esc(now.text)}</div><small>শেষ আপডেট: ${now.at ? `${clock(now.at)} (${ago(now.at)})` : `${courierName(o)} সময় জানায়নি`}</small>` : '<small>' + courierName(o) + ' এখনো পার্সেলের কোনো ধাপ জানায়নি</small>'}
    ${rest.length ? `<details><summary>আগের ধাপগুলো (${toBn(rest.length)})</summary><ol>${rest.map((x) => `<li>${esc(x.text)}${x.at ? `<small>${clock(x.at)}</small>` : ''}</li>`).join('')}</ol></details>` : ''}
    <div class="sft-act">${link(o)}${again}</div>`;
}

export const trackSlot = (o) => (o.cid ? `<div class="sft" data-sft="${esc(o.id)}"><small>কুরিয়ার থেকে অবস্থা আনা হচ্ছে…</small></div>`
  : ['new', 'confirmed', 'packed'].includes(o.status) ? '<div class="sft"><small>এখনো কুরিয়ারে পাঠানো হয়নি</small></div>' : '');

// fill every slot of a drawn list, three parcels at a time
export async function fillTracks(box, S, list) {
  const jobs = $$('[data-sft]', box).map((el) => ({ el, o: list.find((x) => x.id === el.dataset.sft) })).filter((x) => x.o);
  if (!jobs.length) return;
  const k = (await S.getOne('secrets', 'courier').catch(() => null)) || {};
  const one = async ({ el, o }, fresh) => {
    if (o.courier === 'redx' ? !rxConfig(k) : !k.sfKey || !k.sfSecret) { el.innerHTML = `<small>অবস্থা দেখতে অ্যাডমিন → অর্ডার থেকে ${courierName(o)} যুক্ত করুন</small><div class="sft-act">${link(o)}</div>`; return; }
    try { el.innerHTML = view(o, await parcel(k, o, fresh)); } catch (e) {
      el.innerHTML = `<div class="sft-top">${ic('send')} <b>${courierName(o)}</b> ${o.courierStatus ? chip(o.courierStatus) : ''}</div><small>${esc(e.message)}</small><div class="sft-act">${link(o)}${again}</div>`;
    }
    const re = $('[data-sft-re]', el);
    if (re) re.onclick = () => { re.disabled = true; re.textContent = 'দেখা হচ্ছে…'; one({ el, o }, true); };
  };
  const next = async () => { while (jobs.length && box.isConnected) await one(jobs.shift()); };
  await Promise.all([next(), next(), next()]);
}
