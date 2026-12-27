// The Higher Math offer page (#/hm): the full ad report for the owner.
// Everything here comes from our own data — the daily counters (stats/{day}.c, written by analytics.js),
// the orders the page made (guestOrders, src hm-offer), the numbers left on its form (leads) and the
// ad spend the owner types in (ledgerCfg/adspend, owner only). Facebook's own numbers (impressions,
// clicks, spend) need the Facebook account itself, so spend is typed here and the ad link carries
// utm_campaign / utm_content / utm_term so each visit, lead and order is tied to its campaign, ad and placement.
import { $, $$, esc, toBn, toast, ic } from './ui.js';
import { cmpKey, landKey } from './analytics.js';

const P = 'hm';
const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const bdDay = (back) => new Date(Date.now() + 216e5 - back * 864e5).toISOString().slice(0, 10);
const bdOf = (t) => new Date((t || 0) + 216e5).toISOString().slice(0, 10);
const pc = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const pcS = (a, b) => `${toBn(pc(a, b))}%`;
const RANGES = [['d0', 'আজ', 0, 1, 'গতকালের সাথে'], ['d1', 'গতকাল', 1, 1, 'তার আগের দিনের সাথে'], ['h48', 'শেষ ৪৮ ঘণ্টা', 0, 2, 'তার আগের ২ দিনের সাথে'], ['d7', 'শেষ ৭ দিন', 0, 7, 'আগের ৭ দিনের সাথে'], ['d28', 'শেষ ২৮ দিন', 0, 28, 'আগের ২৮ দিনের সাথে']];
const PX = [['PageView', 'পাতা দেখা', 'পাতাটা খুলেছে'], ['ViewContent', 'অফার দেখা', 'অফারের পণ্য দেখেছে'], ['InitiateCheckout', 'অর্ডার শুরু', 'ফর্মে নাম-নম্বর দিয়ে অর্ডার শুরু করেছে'], ['AddPaymentInfo', 'অনলাইন পেমেন্ট বাছা', 'আগে পেমেন্ট বেছেছে'], ['Lead', 'লিড', 'নাম আর সঠিক নম্বর দিয়েছে'], ['Purchase', 'কেনা', 'অর্ডার দিয়েছে']];
const LOAD = 56; // days of counters read at once (28 and the 28 before)
const CH = { fbad: 'Facebook অ্যাড', fb: 'Facebook (পোস্ট/শেয়ার)', direct: 'সরাসরি লিংক', google: 'Google অ্যাড', search: 'গুগল সার্চ', youtube: 'YouTube', refer: 'রেফার', other: 'অন্য অ্যাড' };
const PK = { combo_mains: 'দুই পত্রের মূল বই', combo_books: 'মূল বই + সমাধান (দুই পত্র)', combo_all: '৪টি বই + কোর্স', p1_main: '১ম পত্র মূল বই', p1_sol: '১ম পত্র সমাধান', p1_both: '১ম পত্র মূল + সমাধান', p2_main: '২য় পত্র মূল বই', p2_sol: '২য় পত্র সমাধান', p2_both: '২য় পত্র মূল + সমাধান', course_c1: '১ম পত্র কোর্স', course_c2: '২য় পত্র কোর্স', course_both: 'দুই পত্রের কোর্স' };
const PARAMS = 'utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&utm_term={{placement}}';
let range = 'd7';

async function load(S, days) {
  const back = days * 2; // the period before, for the change
  const [stats, orders, leads, spendDoc, app] = await Promise.all([
    Promise.all(Array.from({ length: back }, (_, i) => S.getOne('stats', bdDay(i)).catch(() => null))),
    S.list('guestOrders', 'src', 'hm-offer').catch(() => []),
    S.list('leads').catch(() => []),
    S.getOne('ledgerCfg', 'adspend').catch(() => null),
    S.getOne('config', 'app').catch(() => null),
  ]);
  return { stats, orders, leads: leads.filter((l) => (l.src || '') === 'hm-offer'), spend: ((spendDoc || {})[P]) || {}, cmpSpend: (app || {}).cmpSpend || {}, pixelOn: !!(app || {}).metaPixel, pxAM: !!(app || {}).pxAM };
}

function sums(stats, from, to) {
  const c = {};
  for (const d of stats.slice(from, to)) for (const [k, n] of Object.entries((d && d.c) || {})) c[k] = (c[k] || 0) + n;
  return c;
}

export async function renderHmReport(box, S) {
  box.innerHTML = '<div class="spinner"></div>';
  let D;
  try { D = await load(S, LOAD / 2); } catch (e) { box.innerHTML = `<p class="small muted">রিপোর্ট আনা যায়নি: ${esc(e.message)}</p>`; return; }
  let at = Date.now();
  // the people who gave a name and number but did not order: the same list as the landing pages' (call, WhatsApp, note)
  const leadsBox = () => { const el = $('#hrLeads', box); if (el) import('./admin-landings.js').then((m) => m.drawLeads(el, S)).catch(() => {}); };
  const draw = () => { box.innerHTML = html(D, range, at); wire(box, S, D, draw); leadsBox(); };
  draw();
  const t = setInterval(async () => {
    if (!document.body.contains(box)) return clearInterval(t);
    if (document.visibilityState !== 'visible' || box.querySelector('input:focus')) return;
    try { const y = scrollY; D = await load(S, LOAD / 2); at = Date.now(); draw(); scrollTo(0, y); } catch { /* next minute */ }
  }, 60000);
}

function html(D, rk, at = Date.now()) {
  const R = RANGES.find((x) => x[0] === rk) || RANGES[3];
  const [, rLabel, o0, days, vsLabel] = R;
  const c = sums(D.stats, o0, o0 + days); const prev = sums(D.stats, o0 + days, o0 + days * 2);
  const inW = new Set(Array.from({ length: days }, (_, i) => bdDay(o0 + i)));
  const inP = new Set(Array.from({ length: days }, (_, i) => bdDay(o0 + days + i)));
  const g = (k, x = c) => x[k] || 0;
  const live = (o) => o.status !== 'cancelled';
  const os = D.orders.filter((o) => inW.has(bdOf(o.createdAt))); const osL = os.filter(live);
  const osP = D.orders.filter((o) => inP.has(bdOf(o.createdAt))).filter(live);
  const rev = (l) => l.reduce((a, o) => a + (o.total || 0), 0);
  const leads = D.leads.filter((l) => inW.has(bdOf(l.at)));
  // each number once (the counter hmf_lead counts every filling of the form, the same person again and again)
  const leadN = leads.length; const leadP = D.leads.filter((l) => inP.has(bdOf(l.at))).length;
  const spendIn = (set) => Object.entries(D.spend).filter(([d]) => set.has(d)).reduce((s2, [, v]) => s2 + (+v || 0), 0);
  const spend = spendIn(inW); const spendP = spendIn(inP);
  const people = g(`${P}u_d`) ; const peopleNew = g(`${P}u_n`); const peopleBack = g(`${P}u_r`);
  const visits = g('hmf_open');
  const tracked = people > 0; // the people counters started on 26 December
  const sales = rev(osL); const aov = osL.length ? sales / osL.length : 0;
  const delta = (now, was) => { if (!was) return ''; const d = Math.round(((now - was) / was) * 100); return `<em class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${toBn(Math.abs(d))}%</em>`; };
  const spark = (vals, col) => { const mx = Math.max(1, ...vals); const n = vals.length; if (n < 2) return ''; const pts = vals.map((v, i) => `${(i / (n - 1)) * 100},${28 - (v / mx) * 26}`).join(' '); return `<svg class="hr-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="0,30 ${pts} 100,30" fill="${col}" fill-opacity=".12" stroke="none"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`; };
  const hero = (label, val, now, was, vals, col, tip) => `<div class="hr-hk" style="--c:${col}" ${tip ? `title="${esc(tip)}"` : ''}><small>${label}</small><b>${val}</b>${delta(now, was) || '<em class="flat">আগের সময়ের সাথে তুলনা নেই</em>'}${spark(vals, col)}</div>`;
  const kpi = (label, val, now, was, tip) => `<div class="hr-kpi" ${tip ? `title="${esc(tip)}"` : ''}><small>${label}</small><b>${val}</b>${delta(now, was) || '<em class="flat">—</em>'}</div>`;

  // ---- by day: people (or visits before people were counted) and orders
  const span = Math.max(7, o0 + days);
  const byDay = Array.from({ length: span }, (_, i) => { const d = D.stats[span - 1 - i]; const cc = (d && d.c) || {}; const day = bdDay(span - 1 - i); return { day, p: cc[`${P}u_d`] || 0, v: cc.hmf_open || 0, o: D.orders.filter(live).filter((o) => bdOf(o.createdAt) === day).length, r: rev(D.orders.filter(live).filter((o) => bdOf(o.createdAt) === day)), s: +D.spend[day] || 0 }; });
  const peak = Math.max(1, ...byDay.map((x) => Math.max(x.p, x.v)));
  const peakO = Math.max(1, ...byDay.map((x) => x.o));
  const W = 640; const H = 160; const bw = W / span;
  const bars = byDay.map((x, i) => { const hP = (x.p / peak) * (H - 20); const hV = (x.v / peak) * (H - 20); const lbl = `${x.day.slice(8)}/${x.day.slice(5, 7)}: ${toBn(x.p)} জন মানুষ · ${toBn(x.v)} ভিজিট · ${toBn(x.o)} অর্ডার${x.s ? ` · খরচ ${fmtTk(x.s)}` : ''}`;
    return `<g class="${inW.has(x.day) ? 'in' : 'out'}"><title>${lbl}</title><rect x="${i * bw + 1}" y="${H - hV}" width="${Math.max(1, bw - 2)}" height="${hV}" rx="2" fill="#d9d4fb"/><rect x="${i * bw + 1}" y="${H - hP}" width="${Math.max(1, bw - 2)}" height="${hP}" rx="2" fill="#6d5df6"/>${x.o ? `<circle cx="${i * bw + bw / 2}" cy="${H - 8 - (x.o / peakO) * (H * 0.45)}" r="${Math.min(6, Math.max(3.5, bw / 4))}" fill="#e4572e" stroke="var(--card)" stroke-width="2"/>` : ''}<rect x="${i * bw}" y="0" width="${bw}" height="${H}" fill="transparent"/></g>`; }).join('');
  const ticks = byDay.map((x, i) => (i % Math.ceil(span / 7) === 0 || i === span - 1 ? `<text x="${i * bw + bw / 2}" y="${H + 14}" text-anchor="middle">${toBn(+x.day.slice(8))}/${toBn(+x.day.slice(5, 7))}</text>` : '')).join('');

  // ---- the steps
  const f = [['পাতা খুলেছে (ভিজিট)', g('hmf_open'), 'প্রতিবার পাতা খোলা'], ['কিছু বেছেছে', g('hmf_pick'), 'কোনো বই/কোর্সে চাপ দিয়েছে'], ['অর্ডার ফর্ম পর্যন্ত এসেছে', g('hmf_form'), 'ফর্ম পর্দায় এসেছে'], ['নাম-নম্বর দিয়েছে', leadN, 'ফর্মে নাম আর সঠিক নম্বর লিখেছে'], ['অর্ডার করেছে', osL.length, 'বাতিল বাদে']];
  const top = Math.max(1, f[0][1]);

  // ---- people
  const ret = pc(peopleBack, people);
  const perPerson = people ? (visits / people) : 0;

  // ---- devices, hours, reading
  const share = (keys) => { const t = keys.reduce((a, [k]) => a + g(`${P}v_${k}`), 0); return keys.map(([k, n, col]) => ({ n, v: g(`${P}v_${k}`), p: pc(g(`${P}v_${k}`), t), col })); };
  const stack = (title, parts) => { const t = parts.reduce((a, x) => a + x.v, 0); return `<div class="hr-stack"><div class="hr-stack-h"><b>${title}</b></div>${t ? `<div class="hr-bar">${parts.map((x) => (x.v ? `<i style="width:${x.p}%;background:${x.col}" title="${esc(x.n)}: ${toBn(x.v)} (${toBn(x.p)}%)"></i>` : '')).join('')}</div><div class="hr-leg">${parts.map((x) => `<span><i style="background:${x.col}"></i>${x.n} <b>${toBn(x.p)}%</b></span>`).join('')}</div>` : '<p class="small muted">এখনো ডেটা নেই</p>'}</div>`; };
  const hours = Array.from({ length: 24 }, (_, h) => g(`${P}h_${String(h).padStart(2, '0')}`));
  const hMax = Math.max(1, ...hours); const hBest = hours.indexOf(Math.max(...hours));
  const oHours = Array.from({ length: 24 }, (_, h) => osL.filter((o) => new Date((o.createdAt || 0) + 216e5).getUTCHours() === h).length);
  const hLabel = (h) => (h === 0 ? 'রাত ১২টা' : h < 12 ? `সকাল ${toBn(h)}টা` : h === 12 ? 'দুপুর ১২টা' : h < 17 ? `দুপুর ${toBn(h - 12)}টা` : h < 18 ? `বিকাল ${toBn(h - 12)}টা` : h < 20 ? `সন্ধ্যা ${toBn(h - 12)}টা` : `রাত ${toBn(h - 12)}টা`);
  const opened = Math.max(1, g('hmf_open'));
  const scroll = [25, 50, 75, 100].map((q) => [q, g(`${P}s_${q}`)]);
  const time = [[10, '১০ সেকেন্ড+'], [30, '৩০ সেকেন্ড+'], [60, '১ মিনিট+'], [180, '৩ মিনিট+']].map(([s2, n]) => [n, g(`${P}t_${s2}`)]);
  const sessD = Math.max(1, g(`${P}v_mob`) + g(`${P}v_desk`));

  // ---- campaigns, ads, placements, sources
  const fromKeys = (pre) => { const out = {}; for (const [k, n] of Object.entries(c)) { if (k.startsWith(pre)) out[k.slice(pre.length)] = (out[k.slice(pre.length)] || 0) + n; } return out; };
  const nameOf = {}; for (const o of D.orders) { if (o.cmp) { nameOf[landKey(o.cmp)] = o.cmp; nameOf['x' + cmpKey(o.cmp)] = o.cmp; } if (o.ad) { nameOf[landKey(o.ad)] = o.ad; } }
  for (const n of Object.keys(D.cmpSpend)) nameOf[landKey(n)] = n;
  const nice = (k) => esc(nameOf[k] || (k.startsWith('x') && k.length < 10 ? `(কোড ${k})` : k.replace(/_/g, ' ')));
  const cv = fromKeys(`${P}c_`); const cl = fromKeys(`${P}cl_`); const co = fromKeys(`${P}co_`); const cr = fromKeys(`${P}cr_`);
  const av = fromKeys(`${P}a_`); const al = fromKeys(`${P}al_`); const ao = fromKeys(`${P}ao_`);
  const pv = fromKeys(`${P}p_`);
  const cRows = Object.keys({ ...cv, ...co }).map((k) => { const sp = D.cmpSpend[nameOf[k]] || 0; return { k, v: cv[k] || 0, l: cl[k] || 0, o: co[k] || 0, r: cr[k] || 0, sp }; }).sort((a, b) => b.o - a.o || b.v - a.v);
  const aRows = Object.keys({ ...av, ...ao }).map((k) => ({ k, v: av[k] || 0, l: al[k] || 0, o: ao[k] || 0 })).sort((a, b) => b.o - a.o || b.v - a.v).slice(0, 12);
  const pRows = Object.entries(pv).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const chans = {};
  for (const [k, n] of Object.entries(c)) { const m = k.match(/^hmf_(open|order|lead)_([a-z]+)$/); if (m) { chans[m[2]] = chans[m[2]] || { open: 0, lead: 0, order: 0 }; chans[m[2]][m[1]] += n; } }
  const picks = Object.entries(fromKeys('hmf_pick_')).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const pickMax = Math.max(1, ...picks.map((x) => x[1]));

  // ---- the orders themselves
  const dist = {}; for (const o of osL) { const d = String(o.district || '—').trim(); dist[d] = (dist[d] || 0) + 1; }
  const distRows = Object.entries(dist).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const items = {}; for (const o of osL) for (const it of o.items || []) { const t = String(it.title || it.id).replace(/^উচ্চতর গণিত\s*/, ''); items[t] = (items[t] || 0) + (it.qty || 1); }
  const itemRows = Object.entries(items).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const pay = { cod: osL.filter((o) => o.payment !== 'advance').length, adv: osL.filter((o) => o.payment === 'advance').length };
  const cancelled = os.length - osL.length;

  // ---- what to do next, from the numbers
  const tips = [];
  if (!tracked) tips.push(['info', 'ইউনিক মানুষ, ডিভাইস, সময় আর কতটা পড়েছে — এগুলো আজ (২৬ ডিসেম্বর) থেকে গোনা শুরু হয়েছে। অ্যাড চালু হলে এক-দুই দিনেই এখানে ভরে যাবে।']);
  if (g(`${P}s_50`) && g(`${P}s_50`) / opened < 0.35) tips.push(['bad', `পাতা খোলাদের মাত্র ${pcS(g(`${P}s_50`), opened)} অর্ধেক পর্যন্ত নেমেছে — অ্যাডের কথা আর পাতার শুরুর অংশ (ব্যানার, দাম) মিলছে কিনা দেখুন।`]);
  if (g(`${P}t_10`) && g(`${P}t_10`) / opened < 0.5) tips.push(['bad', `${pcS(opened - g(`${P}t_10`), opened)} মানুষ ১০ সেকেন্ডের আগেই চলে গেছে — অ্যাডের অডিয়েন্স ঠিক আছে কিনা (বয়স ১৬–২০, HSC) দেখুন।`]);
  { const n = g(`${P}lt_n`); const q = g(`${P}lt_q`); const avg = n ? g(`${P}lt_ms`) / n : 0;
    if (n >= 5 && avg > 4000) tips.push(['bad', `পাতা খুলতে গড়ে ${toBn((avg / 1000).toFixed(1))} সেকেন্ড লাগছে — ধীর। নিচে "পাতা খুলতে কত সময় লাগে" দেখুন, ধীর নেট বেশি কিনা।`]);
    if (n + q >= 10 && q / (n + q) > 0.15) tips.push(['bad', `${pcS(q, n + q)} মানুষ পাতা আসার আগেই চলে গেছে।`]); }
  // the same people the list below shows: not marked done, and no order from that number after the form
  const lostLeads = leads.filter((l) => !l.done && !D.orders.some((o) => o.phone === l.phone && (o.createdAt || o.at || 0) >= (l.at || 0) - 3600e3)).length;
  if (lostLeads) tips.push(['ok', `${toBn(lostLeads)} জন নাম-নম্বর দিয়ে অর্ডার করেনি — নিচের "যারা নাম-নম্বর দিয়েছে" তালিকা থেকে আজই ফোন বা WhatsApp করুন, এরাই সবচেয়ে সহজ বিক্রি।`]);
  if (hours.some((x) => x)) tips.push(['ok', `সবচেয়ে বেশি মানুষ আসে ${hLabel(hBest)}-র দিকে — অ্যাডের বাজেট এই সময়ে বেশি রাখলে ভালো।`]);
  if (g(`${P}v_fbapp`) && pc(g(`${P}v_fbapp`), g(`${P}v_fbapp`) + g(`${P}v_web`)) > 60) tips.push(['info', `${pcS(g(`${P}v_fbapp`), g(`${P}v_fbapp`) + g(`${P}v_web`))} মানুষ Facebook-এর ভেতরের ব্রাউজারে পাতা খুলেছে — এরা লগইন ছাড়াই অর্ডার দিতে পারে, তাই ক্যাশ অন ডেলিভারি সবার আগে রাখা ঠিক আছে।`]);
  if (spend && osL.length) tips.push([sales / spend >= 2 ? 'ok' : 'bad', `১ টাকা অ্যাড খরচে ${toBn((sales / spend).toFixed(1))} টাকা বিক্রি হয়েছে${sales / spend >= 2 ? ' — ভালো, বাজেট বাড়াতে পারেন।' : ' — খরচের তুলনায় বিক্রি কম; অ্যাড বা অডিয়েন্স বদলে দেখুন।'}`]);
  if (spend && !osL.length) tips.push(['bad', `${fmtTk(spend)} খরচ হয়েছে কিন্তু এখনো অর্ডার আসেনি — কোন ধাপে মানুষ থেমে যাচ্ছে নিচের ধাপগুলোতে দেখুন।`]);
  if (!cRows.length) tips.push(['info', 'কোন ক্যাম্পেইন/অ্যাড থেকে কত মানুষ এল জানতে অ্যাডের লিংকে নিচের "URL parameters" বসান।']);

  // a section; one with a short name also gets a place in the sticky menu at the top
  const navs = [];
  const sec = (title, sub, body, cls = '', nav = '') => {
    const id = nav ? `hrs${navs.length}` : '';
    if (nav) navs.push([id, nav]);
    return `<section class="hr-sec ${cls}"${id ? ` id="${id}"` : ''}><h4>${title}${sub ? ` <small>${sub}</small>` : ''}</h4>${body}</section>`;
  };
  const tbl = (head, rows) => `<div class="hr-tbw"><table class="hr-tb"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const hbar = (label, n, max, extra = '') => `<div class="hr-hb"><span>${label}</span><i><b style="width:${Math.max(2, (n / Math.max(1, max)) * 100)}%"></b></i><em>${toBn(n)}${extra}</em></div>`;

  const out = `<div class="hr">
    <!--NAV-->
    <div class="hr-top"><div class="pills days">${RANGES.map(([k, n]) => `<button data-hr="${k}" class="${rk === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <span class="small muted">▲▼ = ${vsLabel} তুলনা · <span class="hr-live">● প্রতি মিনিটে নিজে আপডেট</span> · শেষ ${new Date(at).toLocaleTimeString('bn-BD', { hour: 'numeric', minute: '2-digit' })}</span><button class="btn small ghost" data-hrcopy>${ic('copy')} রিপোর্ট কপি</button><button class="btn small" data-hrai>${ic('sparkle')} Claude-এর বিশ্লেষণের জন্য কপি</button></div>
    <div class="hr-hero" id="hrsTop">
      ${hero('ইউনিক মানুষ', toBn(people), people, g(`${P}u_d`, prev), byDay.map((x) => x.p), '#6d5df6', 'একই ফোন/ব্রাউজার দিনে যতবারই খুলুক, ১ জন')}
      ${hero('অর্ডার', toBn(osL.length), osL.length, osP.length, byDay.map((x) => x.o), '#e4572e', 'বাতিল বাদে')}
      ${hero('বিক্রি', fmtTk(sales), sales, rev(osP), byDay.map((x) => x.r), '#1a7f4b', 'বাতিল বাদে')}
      ${hero('ROAS', spend ? `${toBn((sales / spend).toFixed(1))}x` : '—', spend ? sales / spend : 0, spendP ? rev(osP) / spendP : 0, byDay.map((x) => (x.s ? x.r / x.s : 0)), '#d4a017', '১ টাকা অ্যাড খরচে কত টাকা বিক্রি')}
    </div>
    <div class="hr-groups">
      <div class="hr-grp"><h5>${ic('users')} মানুষ</h5><div class="hr-kpis">
        ${kpi('মোট ভিজিট', toBn(visits), visits, g('hmf_open', prev), 'প্রতিবার পাতা খোলা')}
        ${kpi('নতুন মানুষ', toBn(peopleNew), peopleNew, g(`${P}u_n`, prev), 'এই প্রথম পাতাটা খুলেছে')}
        ${kpi('ফিরে এসেছে', toBn(peopleBack), peopleBack, g(`${P}u_r`, prev), 'আগে দেখেছে, আরেক দিন আবার এসেছে')}
        ${kpi('ভিজিট প্রতি জনে', perPerson ? toBn(perPerson.toFixed(1)) : '—', 0, 0)}</div></div>
      <div class="hr-grp"><h5>${ic('cart')} বিক্রির পথ</h5><div class="hr-kpis">
        ${kpi('নাম-নম্বর দিয়েছে', toBn(leadN), leadN, leadP)}
        ${kpi('মানুষ → অর্ডার', people ? pcS(osL.length, people) : '—', pc(osL.length, people), 0, 'প্রতি ১০০ জন মানুষে কতজন অর্ডার দিয়েছে')}
        ${kpi('নম্বর → অর্ডার', leadN ? pcS(osL.length, leadN) : '—', 0, 0, 'নম্বর দেওয়াদের কতজন অর্ডার দিয়েছে')}
        ${kpi('গড় অর্ডার', fmtTk(aov), aov, osP.length ? rev(osP) / osP.length : 0)}</div></div>
      <div class="hr-grp"><h5>${ic('wallet')} খরচ</h5><div class="hr-kpis">
        ${kpi('অ্যাড খরচ', spend ? fmtTk(spend) : '—', spend, spendP, 'নিচে দিনের খরচ লিখলে হিসাব হবে')}
        ${kpi('প্রতি অর্ডারে খরচ', spend && osL.length ? fmtTk(spend / osL.length) : '—', 0, 0)}
        ${kpi('প্রতি মানুষে খরচ', spend && people ? fmtTk(spend / people) : '—', 0, 0)}
        ${kpi('প্রতি নম্বরে খরচ', spend && leadN ? fmtTk(spend / leadN) : '—', 0, 0)}</div></div>
    </div>
    ${tips.length ? `<div class="hr-tips">${tips.map(([t, x]) => `<p class="hr-tip ${t}">${ic(t === 'bad' ? 'alert' : t === 'ok' ? 'check' : 'bulb')} ${x}</p>`).join('')}</div>` : ''}
    ${sec(`${ic('phone')} যারা নাম-নম্বর দিয়েছে কিন্তু অর্ডার করেনি`, '— নাম, নম্বর, ঠিকানা, কী নিতে চেয়েছিল; ফোন বা WhatsApp করে কলের ফল রাখুন', '<div id="hrLeads"><div class="spinner"></div></div>', 'hr-leads', 'কল তালিকা')}
    ${sec('দিন ধরে', '— বেগুনি: ইউনিক মানুষ · হালকা: মোট ভিজিট · কমলা বিন্দু: অর্ডার (দাগের ওপর মাউস রাখলে বিস্তারিত)', `<svg class="hr-chart" viewBox="0 -4 ${W} ${H + 22}" preserveAspectRatio="none" role="img" aria-label="দিন ধরে মানুষ, ভিজিট আর অর্ডার">${bars}<g class="hr-ax">${ticks}</g></svg>`, '', 'দিন ধরে')}
    <div class="hr-2">
      ${sec('ধাপে ধাপে কোথায় থামছে', '', `<ol class="hr-funnel">${f.map(([t, n, tip], i) => `<li title="${esc(tip)}"><span>${t}</span><i><b style="width:${Math.max(2, (n / top) * 100)}%"></b></i><em>${toBn(n)}</em><small>${i ? `আগের ধাপের ${pcS(n, f[i - 1][1])}` : '১০০%'}</small></li>`).join('')}</ol>`)}
      ${sec('ইউনিক মানুষ', '', `<div class="hr-uq"><div><b>${toBn(people)}</b><small>জন মানুষ</small></div><div><b>${perPerson ? toBn(perPerson.toFixed(1)) : '—'}</b><small>ভিজিট প্রতি জনে</small></div><div><b>${people ? `${toBn(ret)}%` : '—'}</b><small>আবার ফিরে এসেছে</small></div></div>
        ${stack('নতুন বনাম ফিরে আসা', [{ n: 'নতুন', v: peopleNew, p: pc(peopleNew, peopleNew + peopleBack), col: '#6d5df6' }, { n: 'ফিরে আসা', v: peopleBack, p: pc(peopleBack, peopleNew + peopleBack), col: '#ffb020' }])}
        <p class="small muted">একই ফোন বা ব্রাউজার দিনে যতবারই পাতা খুলুক, সেদিন ১ জন মানুষ ধরা হয়। অন্য ফোনে খুললে আলাদা মানুষ ধরা হয়।</p>`)}
    </div>
    <div class="hr-2">
      ${sec('কোন ডিভাইসে', '', `${stack('ফোন না কম্পিউটার', share([['mob', 'ফোন', '#6d5df6'], ['desk', 'কম্পিউটার', '#2a9d8f']]))}${stack('Android না iPhone', share([['and', 'Android', '#6d5df6'], ['ios', 'iPhone', '#e4572e'], ['oth', 'অন্য', '#b9b2c9']]))}${stack('কোথায় খুলেছে', share([['fbapp', 'Facebook/Instagram অ্যাপের ভেতরে', '#3a6ea5'], ['web', 'আলাদা ব্রাউজারে', '#b9b2c9']]))}`)}
      ${sec('কতটা পড়েছে', `— ${toBn(g('hmf_open'))} বার খোলার মধ্যে`, `${scroll.map(([q, n]) => hbar(`${toBn(q)}% পর্যন্ত নেমেছে`, n, opened, ` · ${pcS(n, opened)}`)).join('')}<div class="hr-gap"></div>${time.map(([n, v]) => hbar(`পাতা খোলা ছিল ${n}`, v, sessD, ` · ${pcS(v, sessD)}`)).join('')}`)}
      ${(() => {
        // load time (analytics.js timeLoad): from the tap on the ad until the offer shows
        const B = [[1, '১ সেকেন্ডের মধ্যে'], [2, '১–২ সেকেন্ড'], [3, '২–৩ সেকেন্ড'], [5, '৩–৫ সেকেন্ড'], [8, '৫–৮ সেকেন্ড'], [9, '৮ সেকেন্ডের বেশি']];
        const n = g(`${P}lt_n`); const q = g(`${P}lt_q`);
        if (!n && !q) return sec('পাতা খুলতে কত সময় লাগে', '', '<p class="small muted">অ্যাড থেকে কেউ পাতা খুললেই এখানে হিসাব আসবে: অফারের অংশ দেখা যেতে কত সেকেন্ড লাগল, ফোনে আর কম্পিউটারে আলাদা করে।</p>');
        const sum = (pre) => B.reduce((a, [b]) => a + g(`${P}lt_${pre}${b}`), 0);
        const mN = sum('m'); const dN = sum('d');
        const avg = n ? g(`${P}lt_ms`) / n : 0; const mAvg = mN ? g(`${P}lt_mms`) / mN : 0; const dAvg = dN ? g(`${P}lt_dms`) / dN : 0;
        const s1 = (ms) => (ms ? `${toBn((ms / 1000).toFixed(1))} সে.` : '—');
        const fast = g(`${P}lt_1`) + g(`${P}lt_2`) + g(`${P}lt_3`);
        const v = avg <= 2000 ? ['ok', 'ভালো — দ্রুত খুলছে'] : avg <= 4000 ? ['info', 'চলনসই — বেশিরভাগ মানুষ অপেক্ষা করে'] : ['bad', 'ধীর — অনেকে পাতা আসার আগেই চলে যেতে পারে'];
        const nets = [['4g', '4G'], ['3g', '3G'], ['2g', '2G বা আরও ধীর'], ['x', 'জানা যায়নি (iPhone ইত্যাদি)']].map(([k, t]) => [t, g(`${P}ln_${k}`)]).filter(([, x]) => x);
        return sec('পাতা খুলতে কত সময় লাগে', `— অ্যাডে চাপ দেওয়া থেকে অফার দেখা পর্যন্ত, ${toBn(n)} বার মাপা`, `
          <div class="hr-uq"><div><b>${s1(avg)}</b><small>গড়ে</small></div><div><b>${s1(mAvg)}</b><small>ফোনে গড়</small></div><div><b>${s1(dAvg)}</b><small>কম্পিউটারে গড়</small></div></div>
          <p class="hr-verdict ${v[0]}">${v[1]} · ${pcS(fast, n)} মানুষের ৩ সেকেন্ডের মধ্যে খুলেছে</p>
          ${B.map(([b, t]) => hbar(t, g(`${P}lt_${b}`), n, ` · ${pcS(g(`${P}lt_${b}`), n)}`)).join('')}
          ${q ? `<div class="hr-gap"></div>${hbar('পাতা আসার আগেই চলে গেছে', q, n + q, ` · ${pcS(q, n + q)}`)}` : ''}
          ${nets.length ? `<h5>কোন নেটে খুলেছে</h5>${nets.map(([t, x]) => hbar(t, x, n)).join('')}` : ''}
          <p class="small muted">২ সেকেন্ডের কম হলে ভালো, ২–৪ চলনসই, ৪-এর বেশি হলে ধীর। ধীর নেট (3G/2G) বেশি হলে সময়ও বেশি দেখাবে, সেটা পাতার দোষ নয়।</p>`);
      })()}
    </div>
    ${sec('কোন সময়ে আসে', hours.some((x) => x) ? `— সবচেয়ে বেশি ${hLabel(hBest)}` : '', `<div class="hr-hours">${hours.map((n, h) => `<div title="${hLabel(h)}: ${toBn(n)} ভিজিট${oHours[h] ? `, ${toBn(oHours[h])} অর্ডার` : ''}"><i style="opacity:${n ? 0.18 + (n / hMax) * 0.82 : 0.06}"></i>${oHours[h] ? '<b></b>' : ''}<small>${h % 3 === 0 ? toBn(h) : ''}</small></div>`).join('')}</div><p class="small muted">প্রতিটা ঘর এক ঘণ্টা (০ = রাত ১২টা)। যত গাঢ়, তত বেশি মানুষ; কমলা দাগ = ওই ঘণ্টায় অর্ডার।</p>`)}
    ${sec('কোন অ্যাড থেকে এসেছে', '', `
      ${cRows.length ? tbl(['ক্যাম্পেইন', 'মানুষ এসেছে', 'নম্বর দিয়েছে', 'অর্ডার', 'বিক্রি', 'খরচ', 'ROAS'], cRows.map((x) => `<tr><td>${nice(x.k)}</td><td>${toBn(x.v)}</td><td>${toBn(x.l)}</td><td>${toBn(x.o)} <small>${x.v ? pcS(x.o, x.v) : ''}</small></td><td>${fmtTk(x.r)}</td><td>${x.sp ? fmtTk(x.sp) : '—'}</td><td>${x.sp ? `${toBn((x.r / x.sp).toFixed(1))}x` : '—'}</td></tr>`)) : '<p class="small muted">এখনো কোনো ক্যাম্পেইনের নাম আসেনি — নিচের লিংক প্যারামিটার অ্যাডে বসালেই আসবে।</p>'}
      ${aRows.length ? `<h5>আলাদা অ্যাড</h5>${tbl(['অ্যাড', 'মানুষ', 'নম্বর', 'অর্ডার'], aRows.map((x) => `<tr><td>${nice(x.k)}</td><td>${toBn(x.v)}</td><td>${toBn(x.l)}</td><td>${toBn(x.o)}</td></tr>`))}` : ''}
      ${pRows.length ? `<h5>কোথায় অ্যাড দেখেছে</h5>${pRows.map(([k, n]) => hbar(nice(k), n, pRows[0][1])).join('')}` : ''}
      ${Object.keys(chans).length ? `<h5>কোন পথে এসেছে</h5>${tbl(['পথ', 'ভিজিট', 'নম্বর দিয়েছে', 'অর্ডার'], Object.entries(chans).sort((a, b) => b[1].open - a[1].open).map(([k, x]) => `<tr><td>${CH[k] || k}</td><td>${toBn(x.open)}</td><td>${toBn(x.lead)}</td><td>${toBn(x.order)}</td></tr>`))}` : ''}
      <details class="hr-how"><summary>${ic('megaphone')} অ্যাডের লিংকে কী বসাবেন (একবারই)</summary>
        <p>Ads Manager → অ্যাড → <b>Destination</b>-এ ওয়েবসাইট: <code>https://orbitacademyonline.com/hm</code> → নিচে <b>URL parameters</b>-এ এটা বসান:</p>
        <div class="hr-code"><code>${PARAMS}</code><button class="btn small" data-hrparam>${ic('copy')} কপি</button></div>
        <p class="small">ক্যাম্পেইন আর অ্যাডের নাম ইংরেজি অক্ষরে রাখুন (যেমন <code>HM_video_Dec</code>) — তাহলে এখানে নাম ধরেই দেখাবে। Facebook নিজের ইমপ্রেশন, ক্লিক আর খরচ আমাদের সাইটে পাঠায় না; খরচটা নিচে দিনে দিনে লিখে দিন, বাকি হিসাব নিজে থেকে হবে।</p></details>`)}
    <div class="hr-2">
      ${sec('কী বেছেছে', '', picks.length ? picks.map(([k, n]) => hbar(PK[k] || k, n, pickMax)).join('') : '<p class="small muted">এখনো কেউ কিছু বাছেনি</p>')}
      ${sec('অর্ডারগুলো', `— ${toBn(osL.length)}টি${cancelled ? `, বাতিল ${toBn(cancelled)}` : ''}`, `
        ${stack('পেমেন্ট', [{ n: 'বই হাতে পেয়ে টাকা', v: pay.cod, p: pc(pay.cod, osL.length), col: '#6d5df6' }, { n: 'অনলাইনে আগে', v: pay.adv, p: pc(pay.adv, osL.length), col: '#2a9d8f' }])}
        ${itemRows.length ? `<h5>সবচেয়ে বেশি বিক্রি</h5>${itemRows.map(([t, n]) => hbar(esc(t), n, itemRows[0][1])).join('')}` : ''}
        ${distRows.length ? `<h5>কোন জেলা থেকে</h5>${distRows.map(([t, n]) => hbar(esc(t), n, distRows[0][1])).join('')}` : ''}`)}
    </div>
    <div class="hr-2">
      ${sec('খুঁটিনাটি', '', `
        ${hbar('অর্ডার কনফার্মে চাপ দিয়েছে', g('hmx_try'), Math.max(1, g('hmx_try')))}
        ${hbar('— কিছু না বেছেই', g('hmx_err_empty'), Math.max(1, g('hmx_try')))}
        ${hbar('— শর্তে টিক দেয়নি', g('hmx_err_agree'), Math.max(1, g('hmx_try')))}
        ${hbar('— ভুল মোবাইল নম্বর', g('hmx_err_phone'), Math.max(1, g('hmx_try')))}
        ${hbar('— নাম/ঠিকানা বাকি বা সেভ হয়নি', g('hmx_err_save'), Math.max(1, g('hmx_try')))}
        ${hbar('অনলাইন পেমেন্ট পাতায় গেছে', g('hmx_paypage'), Math.max(1, g('hmx_try')))}
        <div class="hr-gap"></div>
        ${hbar('উপরের "অর্ডার করো" চেপেছে', g('hmx_cta'), opened)}
        ${hbar('নিচের বারের "অর্ডার করো" চেপেছে', g('hmx_bar'), opened)}
        ${hbar('বইয়ের ডেমো খুলেছে', g('hm_demo'), opened)}
        ${stack('কোন ভার্সন বেছেছে', [{ n: 'বাংলা ভার্সন', v: g('hmx_ver_bv'), p: pc(g('hmx_ver_bv'), g('hmx_ver_bv') + g('hmx_ver_ev')), col: '#6d5df6' }, { n: 'English Version', v: g('hmx_ver_ev'), p: pc(g('hmx_ver_ev'), g('hmx_ver_bv') + g('hmx_ver_ev')), col: '#2a9d8f' }])}
        ${Object.keys(fromKeys('hmx_demo_')).length ? `<h5>কোন বইয়ের ডেমো</h5>${Object.entries(fromKeys('hmx_demo_')).sort((a, b) => b[1] - a[1]).map(([k, n]) => hbar({ hm1: '১ম পত্র মূল বই', hm1_sol: '১ম পত্র সমাধান', hm2: '২য় পত্র মূল বই', hm2_sol: '২য় পত্র সমাধান' }[k] || k, n, Math.max(...Object.values(fromKeys('hmx_demo_'))))).join('')}` : ''}`)}
      ${sec('সর্বশেষ কার্যকলাপ', '— নতুন অর্ডার আর নম্বর, সময়সহ', (() => {
        const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${toBn(Math.max(1, m))} মিনিট আগে` : m < 1440 ? `${toBn(Math.round(m / 60))} ঘণ্টা আগে` : `${toBn(Math.round(m / 1440))} দিন আগে`; };
        const ev = [...D.orders.map((o) => ({ t: o.createdAt || 0, k: o.status === 'cancelled' ? 'x' : 'o', who: o.name || '', ph: o.phone || '', what: (o.items || []).map((i) => String(i.title || '').replace(/^উচ্চতর গণিত\s*/, '')).join(', '), amt: o.total, pay: o.payment, cmp: o.cmp || '' })),
          ...D.leads.filter((l) => !D.orders.some((o) => o.phone === l.phone && (o.createdAt || 0) >= (l.at || 0) - 3600e3)).map((l) => ({ t: l.at || 0, k: 'l', who: l.name || '', ph: l.phone || '', what: l.title || '', amt: l.value }))].sort((a, b) => b.t - a.t).slice(0, 12);
        return ev.length ? `<ol class="hr-feed">${ev.map((e) => `<li class="${e.k}"><i>${e.k === 'o' ? ic('cart') : e.k === 'x' ? ic('close') : ic('phone')}</i><span><b>${e.k === 'o' ? 'অর্ডার' : e.k === 'x' ? 'বাতিল অর্ডার' : 'নম্বর দিয়েছে, অর্ডার দেয়নি'}${e.amt ? ` · ${fmtTk(e.amt)}` : ''}${e.k === 'o' ? ` · ${e.pay === 'advance' ? 'অনলাইন' : 'ক্যাশ অন ডেলিভারি'}` : ''}</b><small>${esc(e.who)}${e.ph ? ` · ${esc(e.ph)}` : ''}${e.cmp ? ` · অ্যাড: ${esc(e.cmp)}` : ''}</small><small class="hr-feed-w">${esc(String(e.what).slice(0, 90))}</small></span><em>${ago(e.t)}</em></li>`).join('')}</ol>` : '<p class="small muted">এখনো কিছু নেই</p>';
      })())}
    </div>
    ${sec('Facebook Pixel-এ যা গেছে', D.pixelOn ? '— এই পাতা থেকে, এই সময়ে' : '— Pixel চালু নেই', D.pixelOn ? `<div class="hr-px">${PX.map(([e, n, t]) => `<div title="${esc(t)}"><small>${n}</small><b>${toBn(g(`hmpx_${e}`))}</b>${delta(g(`hmpx_${e}`), g(`hmpx_${e}`, prev)) || '<em class="flat">—</em>'}<code>${e}</code></div>`).join('')}</div>
      <p class="small muted">Facebook Ads Manager এই ইভেন্টগুলো দিয়েই অ্যাড অপ্টিমাইজ করে (যেমন Purchase বা Lead অবজেক্টিভ)। Events Manager-এ একই সংখ্যা কাছাকাছি দেখালে Pixel ঠিক চলছে; অনেক কম দেখালে বিজ্ঞাপন-ব্লকার বা ইন্টারনেট সমস্যা। ${D.pxAM ? 'ক্রেতার ফোন নম্বর মিলিয়ে দেখা (advanced matching) চালু আছে।' : 'অ্যাডমিন → অ্যানালিটিক্স ও ট্র্যাকিং-এ "advanced matching" চালু করলে Facebook আরও বেশি ক্রেতাকে অ্যাডের সাথে মেলাতে পারবে।'}</p>` : '<p class="small">অ্যাডমিন → অ্যানালিটিক্স ও ট্র্যাকিং-এ Pixel ID বসান — তাহলে Facebook জানবে কে অর্ডার দিল, আর সেই রকম মানুষকেই অ্যাড দেখাবে।</p>')}
    ${sec('অ্যাডের খরচ লিখুন', '— শুধু আপনি দেখেন', `<div class="hr-spend"><label><span>তারিখ</span><input class="input" type="date" id="hrSD" value="${bdDay(0)}" max="${bdDay(0)}"></label><label><span>সেদিনের খরচ (৳)</span><input class="input" type="number" min="0" id="hrSA" placeholder="যেমন ৫০০"></label><button class="btn" data-hrsave>${ic('check')} রাখুন</button></div>
      ${Object.keys(D.spend).length ? `<div class="hr-spl">${Object.entries(D.spend).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14).map(([d, v]) => `<span>${toBn(+d.slice(8))}/${toBn(+d.slice(5, 7))}: <b>${fmtTk(v)}</b></span>`).join('')}</div>` : ''}`)}
  </div>`;
  // the other sections get their place in the menu by their titles
  let html2 = out;
  for (const [title, label] of [['ধাপে ধাপে কোথায় থামছে', 'ধাপ'], ['কোন ডিভাইসে', 'ডিভাইস'], ['কোন সময়ে আসে', 'সময়'], ['কোন অ্যাড থেকে এসেছে', 'অ্যাড'], ['কী বেছেছে', 'পছন্দ'], ['অর্ডারগুলো', 'অর্ডার'], ['Facebook Pixel-এ যা গেছে', 'Pixel'], ['অ্যাডের খরচ লিখুন', 'খরচ লিখুন']]) {
    const at0 = html2.indexOf(`<section class="hr-sec "><h4>${title}`);
    if (at0 < 0) continue;
    const id = `hrs${navs.length}`;
    navs.push([id, label]);
    html2 = `${html2.slice(0, at0)}<section class="hr-sec " id="${id}"><h4>${title}${html2.slice(at0 + `<section class="hr-sec "><h4>${title}`.length)}`;
  }
  // keep the menu in page order
  const order = (id) => html2.indexOf(`id="${id}"`);
  const menu = [['hrsTop', 'সারসংক্ষেপ'], ...navs].sort((a, b) => order(a[0]) - order(b[0]));
  return html2.replace('<!--NAV-->', `<nav class="hr-nav" aria-label="রিপোর্টের অংশ">${menu.map(([id, l]) => `<a href="#${id}" data-hrgo="${id}">${l}</a>`).join('')}</nav>`);
}

function wire(box, S, D, draw) {
  // the menu scrolls inside the page (the admin uses the address's # for its own pages)
  box.querySelectorAll('[data-hrgo]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); const t = box.querySelector(`#${a.dataset.hrgo}`); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
  $$('[data-hr]', box).forEach((b) => b.onclick = () => { range = b.dataset.hr; draw(); });
  const pb = $('[data-hrparam]', box); if (pb) pb.onclick = async () => { try { await navigator.clipboard.writeText(PARAMS); toast('কপি হয়েছে — Ads Manager-এর URL parameters-এ বসান', 'ok'); } catch { prompt('কপি করুন', PARAMS); } };
  const sv = $('[data-hrsave]', box);
  if (sv) sv.onclick = async () => {
    const d = $('#hrSD', box).value; const a = Math.round(+$('#hrSA', box).value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !(a >= 0)) return toast('তারিখ আর টাকা ঠিক করে লিখুন', 'bad');
    const next = { ...D.spend }; if (a) next[d] = a; else delete next[d];
    try { await S.setOne('ledgerCfg', 'adspend', { [P]: next }, false); D.spend = next; toast('খরচ রাখা হয়েছে', 'ok'); draw(); } catch (e) { toast(e.message, 'bad'); }
  };
  const ai = $('[data-hrai]', box);
  if (ai) ai.onclick = async () => {
    // everything on the screen as plain text, section by section, with a short request on top
    const clean = (el) => el.innerText.replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
    const head = `নিচে উচ্চতর গণিত কম্বাইন্ড বুকের ল্যান্ডিং পেজের (orbitacademyonline.com/hm) "${(RANGES.find((x) => x[0] === range) || [])[1]}"-র অ্যাড রিপোর্ট। ▲▼ = আগের সমান সময়ের সাথে তুলনা। দেখে বলো: কোথায় মানুষ থেমে যাচ্ছে, কোন অ্যাড/ক্যাম্পেইন রাখব বা বন্ধ করব, বাজেট কোথায় বাড়াব-কমাব, আর পাতায় কী বদলালে অর্ডার বাড়বে।`;
    const parts = [...box.querySelectorAll('.hr-hero, .hr-groups, .hr-tips, .hr-sec')].map(clean).filter(Boolean);
    const text = `${head}\n\n${parts.join('\n\n---\n')}`;
    try { await navigator.clipboard.writeText(text); toast('কপি হয়েছে — Claude-এর চ্যাটে পেস্ট করে পাঠান', 'ok'); } catch { prompt('কপি করুন', text); }
  };
  const cp = $('[data-hrcopy]', box);
  if (cp) cp.onclick = async () => {
    const t = [...box.querySelectorAll('.hr-kpi')].map((k) => `${k.querySelector('small').textContent}: ${k.querySelector('b').textContent}`).join('\n');
    const tips = [...box.querySelectorAll('.hr-tip')].map((x) => `• ${x.textContent.trim()}`).join('\n');
    const text = `উচ্চতর গণিত অফার — ${(RANGES.find((x) => x[0] === range) || [])[1] || ''}-র রিপোর্ট\n${t}${tips ? `\n\n${tips}` : ''}`;
    try { await navigator.clipboard.writeText(text); toast('রিপোর্ট কপি হয়েছে', 'ok'); } catch { prompt('রিপোর্ট', text); }
  };
}
