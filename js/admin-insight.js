// Admin: analytics and tracking — one page that answers "how are we doing and what should we fix?"
// Sources: stats/{day} counters (analytics.js: visits, sources, funnel steps, per-book views/carts,
// Pixel sessions, model tests), the orders (real money), carts left behind, the restock list,
// reviews, landing pages and coupons. Nothing about a visitor is stored except counts; names and
// phones appear only for people who ordered, made an account, or asked to be told.
import { $, $$, esc, toBn, toast, ic, once, fmtDate } from './ui.js';
import { cmpKey } from './analytics.js';
import { CANCEL_REASONS } from './admin-shop.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const CH = { direct: ['🔗', 'সরাসরি / লিংক'], fb: ['📘', 'Facebook'], fbad: ['📢', 'Facebook অ্যাড (UTM)'], google: ['🔍', 'Google অ্যাড'], search: ['🔍', 'সার্চ'], youtube: ['▶️', 'YouTube'], refer: ['🎁', 'বন্ধুর রেফার'], other: ['🌐', 'অন্য সাইট'] };
const RANGES = [[1, 'আজ'], [7, '৭ দিন'], [30, '৩০ দিন'], [90, '৯০ দিন']];
let days = 7;

export async function renderInsight(v, X) {
  const S = X.S;
  v.innerHTML = '<div class="spinner"></div>';
  const safe = (p) => p.catch(() => []);
  const [stats, orders, guests, prods, lps, carts, reviews, wait, cfg, costs, exps] = await Promise.all([safe(S.list('stats')), safe(S.list('orders')), safe(S.list('guestOrders')), safe(S.list('products')), safe(S.list('landings')), safe(S.list('carts')), safe(S.list('reviews')), safe(S.list('waitlist')), S.getAppSettings().catch(() => ({})), S.getOne('secrets', 'costs').catch(() => null), safe(S.list('expenses'))]);
  const now = Date.now();
  const today0 = new Date(); today0.setHours(0, 0, 0, 0);
  const from = today0.getTime() - (days - 1) * 86400000;
  const prevFrom = from - days * 86400000;
  const inRange = (t, a, b) => t >= a && t < b;
  // counters summed over a period
  const sumStats = (a, b) => { const c = {}; for (const s of stats) { const t = new Date(s.id + 'T00:00:00').getTime(); if (inRange(t, a, b)) for (const [k, n] of Object.entries(s.c || {})) c[k] = (c[k] || 0) + n; } return c; };
  const cur = sumStats(from, now + 1);
  const prev = sumStats(prevFrom, from);
  const all = [...orders.map((o) => ({ ...o, _col: 'orders' })), ...guests.map((o) => ({ ...o, _col: 'guestOrders' }))];
  const live = (o) => o.status !== 'cancelled';
  const ordIn = (a, b) => all.filter((o) => inRange(o.createdAt || 0, a, b));
  const oc = ordIn(from, now + 1); const op = ordIn(prevFrom, from);
  const rev = (l) => l.filter(live).reduce((a, o) => a + (o.total || 0), 0);
  const done = oc.filter((o) => o.status === 'delivered').length; const canc = oc.filter((o) => o.status === 'cancelled').length;
  const g = (k, c = cur) => c[k] || 0;
  const delta = (a, b) => (!b ? (a ? '<em class="up">▲ নতুন</em>' : '') : `<em class="${a >= b ? 'up' : 'down'}">${a >= b ? '▲' : '▼'} ${toBn(Math.abs(Math.round(((a - b) / b) * 100)))}%</em>`);
  const kpi = (label, val, a, b, tip) => `<div class="in-kpi" title="${esc(tip || '')}"><span>${label}</span><b>${val}</b>${delta(a, b)}</div>`;
  // funnel (each step counted once per visit)
  const steps = [['ভিজিট', g('ses')], ['বই/অফার পাতা দেখেছে', Math.max(g('pv_book'), 0) + g('pv_lp')], ['কার্টে যোগ করেছে', g('add')], ['অর্ডার ফর্ম শুরু করেছে', g('chk')], ['অর্ডার করেছে', oc.length]];
  const top = Math.max(1, steps[0][1]);
  let worst = null;
  for (let i = 1; i < steps.length; i++) { const lost = steps[i - 1][1] ? 1 - steps[i][1] / steps[i - 1][1] : 0; if (steps[i - 1][1] >= 5 && (!worst || lost > worst.lost)) worst = { i, lost }; }
  // per-day bars
  const dayList = Array.from({ length: Math.min(days, 90) }, (_, i) => dk(from + i * 86400000));
  const byDay = dayList.map((d) => { const s = stats.find((x) => x.id === d) || { c: {} }; const os = all.filter((o) => dk(o.createdAt || 0) === d); return { d, v: (s.c || {}).ses || 0, o: os.length, r: rev(os) }; });
  const maxV = Math.max(1, ...byDay.map((x) => x.v)); const maxO = Math.max(1, ...byDay.map((x) => x.o));
  // sources
  const chs = Object.keys(CH).map((k) => ({ k, s: g('ch_' + k), o: oc.filter((o) => (o.ch || 'direct') === k).length, r: rev(oc.filter((o) => (o.ch || 'direct') === k)) })).filter((x) => x.s || x.o).sort((a, b) => b.s - a.s);
  const fbS = g('ch_fb') + g('ch_fbad'); const fbO = oc.filter((o) => o.ch === 'fb' || o.ch === 'fbad'); const fbR = rev(fbO);
  // books
  const sold = {}; const money = {};
  for (const o of oc.filter(live)) for (const it of (o.items || [])) { sold[it.id] = (sold[it.id] || 0) + (it.qty || 0); money[it.id] = (money[it.id] || 0) + (it.price || 0) * (it.qty || 0); }
  const rate = (pid) => { const l = reviews.filter((r) => r.pid === pid && !r.hidden); return l.length ? [l.reduce((a, r) => a + r.stars, 0) / l.length, l.length] : [0, 0]; };
  const books = prods.filter((p) => !p.demo).map((p) => ({ p, v: g('b_' + p.id), a: g('a_' + p.id), s: sold[p.id] || 0, m: money[p.id] || 0, w: wait.filter((x) => x.pid === p.id).length, r: rate(p.id) })).sort((a, b) => b.v - a.v || b.s - a.s);
  // districts
  const dist = {}; for (const o of oc.filter(live)) { const k = (o.district || '—').trim(); dist[k] = (dist[k] || 0) + 1; }
  const distL = Object.entries(dist).sort((a, b) => b[1] - a[1]).slice(0, 10); const maxD = Math.max(1, ...distL.map((x) => x[1]));
  // carts left behind: a student put books in the cart, did not order after that, 30+ minutes ago
  const lastOrd = {}; for (const o of orders) if (o.uid) lastOrd[o.uid] = Math.max(lastOrd[o.uid] || 0, o.createdAt || 0);
  const left = carts.filter((c) => (c.items || []).length && now - (c.at || 0) > 30 * 60000 && (lastOrd[c.uid] || 0) < (c.at || 0)).sort((a, b) => b.value - a.value);
  // practice
  const mt = g('mt'), mtp = g('mtpass');
  // suggestions from the numbers
  const tips = [];
  if (!cfg.metaPixel) tips.push(['bad', 'Meta Pixel যুক্ত নেই — Facebook অ্যাড কে কিনল জানবে না। "বই ও অর্ডার → ল্যান্ডিং পেজ ও Pixel"-এ Pixel ID দিন।']);
  if (worst && worst.lost > 0.6) tips.push(['warn', `সবচেয়ে বেশি মানুষ হারাচ্ছেন "${steps[worst.i - 1][0]}" থেকে "${steps[worst.i][0]}" ধাপে (${toBn(Math.round(worst.lost * 100))}% থেমে যাচ্ছে)। ${worst.i === 2 ? 'বইয়ের ছবি, দাম ও "একটু পড়ে দেখুন" পাতা আরও আকর্ষণীয় করুন।' : worst.i === 3 ? 'কার্টে যাওয়ার বোতাম স্পষ্ট করুন, অফার/কুপন দিন।' : worst.i === 4 ? 'ফর্ম ছোট রাখুন; ডেলিভারি চার্জ আগেই দেখান; ফেলে রাখা কার্টে ফোন করুন।' : ''}`]);
  for (const b of books.filter((x) => x.v >= 20 && x.s / x.v < 0.02).slice(0, 3)) tips.push(['warn', `"${b.p.title}" ${toBn(b.v)} বার দেখা হয়েছে কিন্তু বিক্রি ${toBn(b.s)} — দাম, কভার বা বিবরণ দেখুন; একটা কুপন বা বান্ডেল দিন।`]);
  for (const b of books.filter((x) => x.w >= 3)) tips.push(['ok', `"${b.p.title}"-এর জন্য ${toBn(b.w)} জন অপেক্ষায় — স্টক আনলে নিশ্চিত বিক্রি।`]);
  if (left.length) tips.push(['ok', `${toBn(left.length)} জন ছাত্র কার্টে ${fmtTk(left.reduce((a, c) => a + c.value, 0))}-এর বই রেখে চলে গেছে — নিচের লিস্ট থেকে ফোন/WhatsApp করুন।`]);
  if (canc + done >= 5 && canc / (canc + done) > 0.2) tips.push(['bad', `ক্যাশ অন ডেলিভারির ${toBn(Math.round((canc / (canc + done)) * 100))}% বাতিল হচ্ছে — পাঠানোর আগে ফোনে কনফার্ম করুন।`]);
  if (fbS >= 20 && !fbO.length) tips.push(['warn', `Facebook থেকে ${toBn(fbS)} ভিজিট এসেছে কিন্তু অর্ডার হয়নি — অ্যাডের লিংক সরাসরি ল্যান্ডিং পেজে দিন, অফার স্পষ্ট করুন।`]);
  if (mt >= 10 && pct(mtp, mt) < 25) tips.push(['warn', `মডেল টেস্টে পাসের হার মাত্র ${toBn(pct(mtp, mt))}% — ছাত্রদের জন্য রিভিশন/সহজ অধ্যায় দিয়ে শুরু করার পরামর্শ দিন।`]);
  // profit: sales − cost of the books − courier − ads (ads spread over the days of each month)
  const costMap = (costs && costs.c) || {};
  const costOf = (id) => { if (costMap[id] != null) return costMap[id]; const p = prods.find((x) => x.id === id); return p && p.type === 'bundle' ? (p.includes || []).reduce((s, x) => s + (costMap[x] || 0), 0) : 0; };
  const liveC = oc.filter(live);
  const cogs = liveC.reduce((s, o) => s + (o.items || []).reduce((t, i) => t + costOf(i.id) * (i.qty || 1), 0), 0);
  const courier = liveC.length * (cfg.courierCost || 0);
  let ads = 0;
  for (let t = from; t <= now; t += 86400000) { const d = new Date(t); const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); ads += ((cfg.adSpend || {})[mk] || 0) / dim; }
  const other = exps.filter((e) => e.at >= from && e.at <= now && e.cat !== 'ads').reduce((s, e) => s + e.amount, 0);
  ads += exps.filter((e) => e.at >= from && e.at <= now && e.cat === 'ads').reduce((s, e) => s + e.amount, 0);
  const profit = rev(oc) - cogs - courier - ads - other;
  const noCost = prods.filter((p) => !p.demo && p.published && p.type !== 'bundle' && costMap[p.id] == null).length;
  const thisMonth = dk(now).slice(0, 7);
  // stock running out: days left at the last 30 days' pace
  const sold30 = {}; for (const o of all.filter(live).filter((o) => (o.createdAt || 0) > now - 30 * 86400000)) for (const i of (o.items || [])) sold30[i.id] = (sold30[i.id] || 0) + (i.qty || 0);
  const low = prods.filter((p) => !p.demo && p.published && p.stock >= 0 && p.type !== 'bundle').map((p) => { const perDay = (sold30[p.id] || 0) / 30; return { p, perDay, left: perDay ? Math.floor(p.stock / perDay) : null }; }).filter((x) => x.p.stock <= 5 || (x.left != null && x.left <= 14)).sort((a, b) => (a.left ?? 999) - (b.left ?? 999) || a.p.stock - b.p.stock);
  if (low.length) tips.unshift(['bad', `${toBn(low.length)}টি বইয়ের স্টক শেষের দিকে — "স্টক ফুরিয়ে আসছে" কার্ড দেখে এখনই অর্ডার দিন।`]);
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  // ad campaigns (utm_campaign) and single ads (utm_content): visits, orders, money, spend → ROAS
  const spendMap = cfg.cmpSpend || {};
  const cmpNames = [...new Set([...oc.map((o) => o.cmp).filter(Boolean), ...Object.keys(spendMap)])];
  const cmps = cmpNames.map((n) => { const os = oc.filter((o) => o.cmp === n); const r = rev(os); const sp = spendMap[n] || 0; return { n, v: g('cv_' + cmpKey(n)), o: os.length, r, sp, roas: sp ? r / sp : 0, cpo: os.length && sp ? sp / os.length : 0 }; }).sort((a, b) => b.r - a.r || b.v - a.v);
  const adMap = {}; for (const o of oc.filter((x) => x.ad)) { const a = adMap[o.ad] || (adMap[o.ad] = { o: 0, r: 0, c: o.cmp }); a.o++; a.r += live(o) ? o.total || 0 : 0; }
  const adRows = Object.entries(adMap).sort((a, b) => b[1].r - a[1].r).slice(0, 10);
  const bestC = cmps.filter((x) => x.sp > 0).sort((a, b) => b.roas - a.roas)[0];
  const deadC = cmps.filter((x) => x.sp > 0 && x.o === 0)[0];
  if (bestC && bestC.roas >= 2) tips.unshift(['ok', `"${bestC.n}" ক্যাম্পেইন সবচেয়ে লাভজনক — ১ টাকা খরচে ${toBn(bestC.roas.toFixed(1))} টাকা বিক্রি। এর বাজেট বাড়ান।`]);
  if (deadC) tips.unshift(['bad', `"${deadC.n}" ক্যাম্পেইনে ${fmtTk(deadC.sp)} খরচ হয়েছে কিন্তু একটাও অর্ডার আসেনি — অ্যাড বা অডিয়েন্স বদলান, নয়তো বন্ধ করুন।`]);
  if (!tips.length) tips.push(['ok', 'এখনো বড় কোনো সমস্যা চোখে পড়েনি। ডেটা যত বাড়বে, পরামর্শ তত নির্দিষ্ট হবে।']);

  v.innerHTML = `<div class="pills days in-range">${RANGES.map(([d, n]) => `<button data-r="${d}" class="${days === d ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="in-kpis">
      ${kpi('ভিজিট', toBn(g('ses')), g('ses'), g('ses', prev), 'একজন একবার সাইট খুললে ১টা ভিজিট')}
      ${kpi('নতুন ভিজিটর', toBn(g('newv')), g('newv'), g('newv', prev))}
      ${kpi('অর্ডার', toBn(oc.length), oc.length, op.length)}
      ${kpi('বিক্রি', fmtTk(rev(oc)), rev(oc), rev(op), 'বাতিল বাদে')}
      ${kpi('গড় অর্ডার', fmtTk(oc.filter(live).length ? rev(oc) / oc.filter(live).length : 0), 0, 0)}
      ${kpi('কনভার্সন', toBn(pct(oc.length, g('ses'))) + '%', pct(oc.length, g('ses')), pct(op.length, g('ses', prev)), '১০০ ভিজিটে কয়টা অর্ডার')}
      ${kpi('ডেলিভারি সফল', done + canc ? toBn(pct(done, done + canc)) + '%' : '—', 0, 0, 'পৌঁছেছে ÷ (পৌঁছেছে + বাতিল)')}
      ${kpi('নতুন অ্যাকাউন্ট', toBn(g('signup')), g('signup'), g('signup', prev))}
    </div>
    ${(() => {
      // this month so far, and where it ends at the same pace
      const d0 = new Date(); const mStart = new Date(d0.getFullYear(), d0.getMonth(), 1).getTime();
      const dim = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate(); const day = d0.getDate();
      const mo = all.filter((o) => (o.createdAt || 0) >= mStart && live(o));
      const rv = mo.reduce((a, o) => a + (o.total || 0), 0);
      const lastM = all.filter((o) => (o.createdAt || 0) >= new Date(d0.getFullYear(), d0.getMonth() - 1, 1).getTime() && (o.createdAt || 0) < mStart && live(o));
      const lastRv = lastM.reduce((a, o) => a + (o.total || 0), 0);
      const proj = Math.round((rv / day) * dim); const projO = Math.round((mo.length / day) * dim);
      return `<div class="card fc-card"><h3>এই মাসের পূর্বাভাস</h3><div class="in-mini"><span>এ পর্যন্ত বিক্রি <b>${fmtTk(rv)}</b></span><span>মাস শেষে হতে পারে <b>${fmtTk(proj)}</b></span><span>অর্ডার হতে পারে <b>${toBn(projO)}</b></span><span>গত মাসে ছিল <b>${fmtTk(lastRv)}</b></span></div>
        <p class="small ${proj >= lastRv ? 'ok-text' : 'bad-text'}" style="margin:0">${lastRv ? (proj >= lastRv ? `এই গতিতে গত মাসের চেয়ে ${toBn(Math.round(((proj - lastRv) / lastRv) * 100))}% বেশি বিক্রি হবে 📈` : `এই গতিতে গত মাসের চেয়ে ${toBn(Math.round(((lastRv - proj) / lastRv) * 100))}% কম — অ্যাড বা অফার বাড়ান 📉`) : `মাসের ${toBn(day)} দিন গেছে — বাকি ${toBn(dim - day)} দিন।`}</p></div>`;
    })()}
    <div class="card in-tips"><h3>পরামর্শ — কী করলে বিক্রি বাড়বে</h3>${tips.map(([t, s]) => `<p class="in-tip ${t}">${esc(s)}</p>`).join('')}</div>
    <div class="in-grid">
      <div class="card"><h3>কেনার ধাপ (ফানেল)</h3><p class="small muted">প্রতিটা ধাপে কতজন এগোল — কোথায় মানুষ থেমে যাচ্ছে।</p>
        ${steps.map(([n, k], i) => `<div class="in-fun"><div class="row-between"><span>${toBn(i + 1)}. ${n}</span><b>${toBn(k)}${i ? ` <small>(${toBn(pct(k, steps[i - 1][1]))}%)</small>` : ''}</b></div><i><em style="width:${Math.max(2, (k / top) * 100)}%"></em></i></div>`).join('')}</div>
      <div class="card"><h3>প্রতিদিন</h3><p class="small muted"><span class="in-dot v"></span>ভিজিট <span class="in-dot o"></span>অর্ডার — বারে আঙুল রাখলে বিস্তারিত</p>
        <div class="in-bars">${byDay.map((x) => `<div title="${x.d}: ভিজিট ${x.v}, অর্ডার ${x.o}, বিক্রি ৳${Math.round(x.r)}"><i class="v" style="height:${(x.v / maxV) * 100}%"></i><i class="o" style="height:${(x.o / maxO) * 100}%"></i></div>`).join('')}</div>
        <div class="row-between small muted"><span>${esc(dayList[0])}</span><span>${esc(dayList[dayList.length - 1])}</span></div></div>
    </div>
    <div class="in-grid">
      <div class="card"><h3>মানুষ কোথা থেকে আসছে</h3>${chs.length ? `<table class="tbl"><thead><tr><th>উৎস</th><th>ভিজিট</th><th>অর্ডার</th><th>বিক্রি</th><th>কনভার্সন</th></tr></thead><tbody>${chs.map((x) => `<tr><td>${CH[x.k][0]} ${CH[x.k][1]}</td><td>${toBn(x.s)}</td><td>${toBn(x.o)}</td><td>${fmtTk(x.r)}</td><td>${toBn(pct(x.o, x.s))}%</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">এখনো ডেটা নেই।</p>'}
        <p class="small muted">ফোনে ${toBn(g('dev_m'))} · কম্পিউটারে ${toBn(g('dev_d'))} · আবার এসেছে ${toBn(g('retv'))} জন</p></div>
      <div class="card in-fb"><h3>Facebook ও Pixel কতটা কাজ করছে</h3>
        <div class="in-mini"><span>Pixel <b>${cfg.metaPixel ? 'চালু' : 'যুক্ত নেই'}</b></span><span>Pixel চলেছে <b>${toBn(g('px'))}</b> ভিজিটে</span><span>Facebook থেকে ভিজিট <b>${toBn(fbS)}</b></span><span>Facebook থেকে অর্ডার <b>${toBn(fbO.length)}</b></span><span>Facebook থেকে বিক্রি <b>${fmtTk(fbR)}</b></span><span>Facebook কনভার্সন <b>${toBn(pct(fbO.length, fbS))}%</b></span></div>
        <p class="small muted">অ্যাডে কত টাকা খরচ হলো তা Facebook Ads Manager-এ দেখুন; এখানে দেখাচ্ছে সাইটে এসে কী হলো। খরচ ÷ এখানের অর্ডার = প্রতি অর্ডারে খরচ। ${g('ses') && g('px') < g('ses') * 0.6 && cfg.metaPixel ? 'অনেক ভিজিটে Pixel চলেনি — কিছু ব্রাউজার/অ্যাড-ব্লকার Pixel আটকায়, এটা স্বাভাবিক।' : ''}</p>
        ${lps.length ? `<table class="tbl"><thead><tr><th>ল্যান্ডিং পেজ</th><th>ভিজিট</th><th>অর্ডার</th><th>বিক্রি</th></tr></thead><tbody>${lps.map((l) => { const os = oc.filter((o) => o.src === l.id); return `<tr><td>${esc(l.name || l.headline || '')}</td><td>${toBn(g('l_' + l.id))}</td><td>${toBn(os.length)}</td><td>${fmtTk(rev(os))}</td></tr>`; }).join('')}</tbody></table>` : ''}</div>
    </div>
    <div class="card"><h3>কোন অ্যাডে কত বিক্রি</h3>
      <p class="small muted">Ads Manager-এ প্রতিটা অ্যাডের <b>URL parameters</b> ঘরে একবার বসিয়ে দিন: <code class="in-code">utm_source=facebook&amp;utm_medium=paid&amp;utm_campaign={{campaign.name}}&amp;utm_content={{ad.name}}</code> <button class="linkbtn small" id="utmCopy">কপি</button> — তাহলে নিচে প্রতিটা ক্যাম্পেইন আর অ্যাডের হিসাব নিজে থেকে আসবে। খরচ Ads Manager থেকে দেখে বসান।</p>
      ${cmps.length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>ক্যাম্পেইন</th><th>ভিজিট</th><th>অর্ডার</th><th>বিক্রি</th><th>খরচ (৳)</th><th>প্রতি অর্ডারে খরচ</th><th>ROAS</th></tr></thead><tbody>
        ${cmps.map((x) => `<tr><td><b>${esc(x.n)}</b></td><td>${toBn(x.v)}</td><td>${toBn(x.o)}</td><td>${fmtTk(x.r)}</td><td><input class="input in-sp" type="number" min="0" data-sp="${esc(x.n)}" value="${x.sp || ''}" placeholder="০"></td><td>${x.cpo ? fmtTk(x.cpo) : '—'}</td><td class="${x.roas >= 2 ? 'ok-text' : x.sp ? 'bad-text' : ''}">${x.sp ? toBn(x.roas.toFixed(1)) + '×' : '—'}</td></tr>`).join('')}</tbody></table></div>
        <div class="row-end"><button class="btn small" id="spSave">খরচ সেভ</button></div>
        ${adRows.length ? `<h4>সেরা অ্যাড (ad)</h4>${adRows.map(([n, a]) => `<div class="txrow"><span>${esc(n)}<br><span class="small muted">${esc(a.c || '')}</span></span><b>${toBn(a.o)} অর্ডার · ${fmtTk(a.r)}</b></div>`).join('')}` : ''}`
        : '<p class="muted small" style="margin:0">এখনো কোনো ক্যাম্পেইনের তথ্য নেই — উপরের লেখাটা অ্যাডে বসালে আসা শুরু হবে।</p>'}
      <p class="small muted" style="margin:8px 0 0">ROAS = বিক্রি ÷ অ্যাড খরচ। ২× বা বেশি হলে সাধারণত লাভ (বইয়ের কেনা দাম আর ডেলিভারি বাদে)।</p></div>
    <div class="in-grid">
      <div class="card"><h3>লাভ-ক্ষতি (আনুমানিক)</h3>
        <table class="tbl in-pl"><tbody><tr><td>বিক্রি</td><td>${fmtTk(rev(oc))}</td></tr><tr><td>বইয়ের কেনা দাম</td><td>−${fmtTk(cogs)}</td></tr><tr><td>কুরিয়ার খরচ</td><td>−${fmtTk(courier)}</td></tr><tr><td>অ্যাড খরচ</td><td>−${fmtTk(ads)}</td></tr><tr><td>অন্যান্য খরচ (খাতা)</td><td>−${fmtTk(other)}</td></tr><tr class="in-profit"><td>লাভ</td><td class="${profit >= 0 ? 'ok-text' : 'bad-text'}">${fmtTk(profit)}</td></tr></tbody></table>
        <p class="small muted">${fbO.length && ads ? `Facebook থেকে প্রতি অর্ডারে অ্যাড খরচ ≈ <b>${fmtTk(ads / fbO.length)}</b>। ` : ''}${noCost ? `<span class="bad-text">${toBn(noCost)}টি বইয়ের কেনা দাম দেওয়া নেই</span> — বই এডিট করে "কেনা দাম" দিন।` : ''}</p>
        <div class="form-row"><label class="field"><span>এই মাসের অ্যাড খরচ (৳)</span><input id="adM" type="number" min="0" value="${(cfg.adSpend || {})[thisMonth] || ''}"></label><label class="field"><span>কুরিয়ার খরচ / অর্ডার (৳)</span><input id="crC" type="number" min="0" value="${cfg.courierCost || ''}"></label></div>
        <div class="row-end"><button class="btn small" id="plSave">${ic('check')} সেভ</button></div></div>
      <div class="card"><h3>স্টক ফুরিয়ে আসছে</h3>${low.length ? low.slice(0, 12).map((x) => `<div class="txrow"><span><b>${esc(x.p.title)}</b><br><span class="small muted">স্টক ${toBn(x.p.stock)} · গত ৩০ দিনে দিনে গড়ে ${toBn(Math.round(x.perDay * 10) / 10)} কপি</span></span><b class="${x.left != null && x.left <= 7 ? 'bad-text' : ''}">${x.p.stock === 0 ? 'শেষ' : x.left != null ? `~${toBn(x.left)} দিন` : 'কম'}</b></div>`).join('') : '<p class="muted small" style="margin:0">সব বইয়ের যথেষ্ট স্টক আছে। 👍</p>'}</div>
    </div>
    <div class="card row-between"><div><h3 style="margin:0">মাসিক রিপোর্ট</h3><span class="small muted">এক পাতায় মাসের সব হিসাব — প্রিন্ট বা PDF করে রাখুন</span></div><span class="row"><select class="input" id="mrM" style="width:auto">${months.map((mm) => `<option>${mm}</option>`).join('')}</select><button class="btn" id="mrGo">রিপোর্ট</button></span></div>
    <div class="card"><div class="row-between"><h3 style="margin:0">প্রতিটা বইয়ের হিসাব</h3><button class="btn small ghost" id="mkPairs">একসাথে কেনা জুটি বানাও</button></div><p class="small muted">দেখেছে → কার্টে → বিক্রি। লাল = অনেকে দেখছে কিন্তু কিনছে না। জুটি বানালে বইয়ের পাতা ও কার্টে "অনেকে একসাথে কেনে" দেখাবে।</p>
      ${books.length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>বই</th><th>দেখেছে</th><th>কার্টে</th><th>বিক্রি (কপি)</th><th>টাকা</th><th>দেখা→কেনা</th><th>রেটিং</th><th>অপেক্ষায়</th><th>স্টক</th></tr></thead><tbody>
        ${books.map((b) => `<tr class="${b.v >= 20 && b.s / Math.max(1, b.v) < 0.02 ? 'in-bad' : ''}"><td><b>${esc(b.p.title)}</b>${b.p.published ? '' : ' <span class="chip">ড্রাফট</span>'}</td><td>${toBn(b.v)}</td><td>${toBn(b.a)}</td><td>${toBn(b.s)}</td><td>${fmtTk(b.m)}</td><td>${toBn(pct(b.s, b.v))}%</td><td>${b.r[1] ? `${toBn(b.r[0].toFixed(1))}★ (${toBn(b.r[1])})` : '—'}</td><td>${b.w ? toBn(b.w) : '—'}</td><td>${b.p.stock < 0 || b.p.stock == null ? '∞' : `<span class="${b.p.stock <= 5 ? 'bad-text' : ''}">${toBn(b.p.stock)}</span>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">কোনো বই নেই।</p>'}</div>
    ${(() => {
      const cx = oc.filter((o) => o.status === 'cancelled'); const rt = oc.filter((o) => o.status === 'returned');
      if (!cx.length && !rt.length) return '';
      const by = {}; for (const o of cx) { const k = o.cancelReason || 'other'; by[k] = (by[k] || 0) + 1; }
      const rows = Object.entries(by).sort((a, b) => b[1] - a[1]); const mx = Math.max(1, ...rows.map((r) => r[1]));
      const tip = { nocall: 'ফোনে না পেলে WhatsApp-এ লিখুন; অর্ডার ফর্মে "সঠিক নম্বর দিন" জোর দিন।', fake: 'ভুয়া নম্বর ব্লক করুন; অ্যাডভান্স পেমেন্টে ডেলিভারি ফ্রি দিন।', price: 'কম্বো/কুপন দিন বা অ্যাডে দাম আগেই দেখান।', late: 'দ্রুত প্যাক করুন; ডেলিভারির সময় অ্যাডে লিখুন।', wrong: 'ল্যান্ডিং পেজে বইয়ের ছবি ও বিবরণ স্পষ্ট করুন।', mind: 'অর্ডারের পরই ধন্যবাদ মেসেজ/ফোন দিন।' }[rows[0] ? rows[0][0] : ''] || '';
      return `<div class="card"><h3>কেন বাতিল/ফেরত হচ্ছে</h3><div class="in-mini"><span>বাতিল <b>${toBn(cx.length)}</b></span><span>কুরিয়ার থেকে ফেরত <b>${toBn(rt.length)}</b></span><span>বাতিলের হার <b>${toBn(pct(cx.length + rt.length, oc.length))}%</b></span></div>
        ${rows.map(([k, n]) => `<div class="in-fun"><div class="row-between"><span>${CANCEL_REASONS[k] || k}</span><b>${toBn(n)}</b></div><i><em style="width:${(n / mx) * 100}%;background:var(--bad)"></em></i></div>`).join('')}
        ${tip ? `<p class="in-tip warn" style="margin-top:8px">সবচেয়ে বেশি: ${CANCEL_REASONS[rows[0][0]]} — ${esc(tip)}</p>` : ''}</div>`;
    })()}
    <div class="in-grid">
      ${(() => { // WhatsApp help button: which pages bring questions
        const PN = { home: 'হোম', book: 'বই', lp: 'অফার পাতা', shop: 'বইয়ের দোকান', course: 'কোর্স', courses: 'কোর্স তালিকা', cart: 'কার্ট', orders: 'অর্ডার', wallet: 'ওয়ালেট', plan: 'প্ল্যান', admission: 'ভর্তি', app: 'অ্যাপ', counsel: 'পরামর্শ', tutors: 'শিক্ষক', learn: 'শিখো', rules: 'নিয়ম', page: 'তথ্য', free: 'ফ্রি টেস্ট', cl: 'কোর্স অফার' };
        const rows = Object.keys(PN).map((k) => ({ k, o: g('wa_o_' + k), s: g('wa_s_' + k) })).filter((x) => x.o || x.s).sort((a, b) => b.s - a.s || b.o - a.o);
        return `<div class="card"><h3>WhatsApp-এ প্রশ্ন — কোন পাতা থেকে</h3><p class="small muted">ভাসমান সবুজ বোতাম: কতবার খোলা হয়েছে আর কতবার মেসেজ পাঠাতে WhatsApp-এ গেছে।</p>
          <div class="in-mini"><span>খোলা <b>${toBn(g('wa_open'))}</b></span><span>মেসেজে গেছে <b>${toBn(g('wa_send'))}</b></span><span>লুকিয়েছে <b>${toBn(g('wa_off'))}</b></span></div>
          ${rows.length ? `<table class="tbl"><thead><tr><th>পাতা</th><th>খোলা</th><th>মেসেজ</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${PN[x.k]}</td><td>${toBn(x.o)}</td><td><b>${toBn(x.s)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="small muted">এই সময়ে এখনো কেউ চাপেনি।</p>'}</div>`; })()}
      <div class="card"><h3>কোন জেলা থেকে অর্ডার</h3>${distL.length ? distL.map(([d, n]) => `<div class="in-fun"><div class="row-between"><span>${esc(d)}</span><b>${toBn(n)}</b></div><i><em style="width:${(n / maxD) * 100}%"></em></i></div>`).join('') : '<p class="muted small">এই সময়ে অর্ডার নেই।</p>'}</div>
      <div class="card"><h3>ছাত্রদের প্র্যাকটিস</h3>
        <div class="in-mini"><span>মডেল টেস্ট দেওয়া হয়েছে <b>${toBn(mt)}</b></span><span>পাস (যেমন ২৩/২৫) <b>${toBn(mtp)}</b></span><span>পাসের হার <b>${toBn(pct(mtp, mt))}%</b></span><span>পুরো বইয়ের পরীক্ষা <b>${toBn(g('fbx'))}</b></span><span>রিভিশন/চ্যালেঞ্জ কুইজ <b>${toBn(g('quiz'))}</b></span><span>নতুন অ্যাকাউন্ট <b>${toBn(g('signup'))}</b></span></div>
        <p class="small muted">কে কতক্ষণ পড়ছে, দিনভিত্তিক — "ড্যাশবোর্ড"-এ।</p></div>
    </div>
    <div class="card"><h3>কার্টে বই রেখে চলে গেছে (${toBn(left.length)})</h3><p class="small muted">অ্যাকাউন্ট আছে এমন ছাত্র, ৩০ মিনিটের বেশি আগে কার্টে রেখেছে, তারপর অর্ডার করেনি। একটা ফোন বা WhatsApp-এ অনেকেই কিনে নেয়।</p>
      ${left.length ? left.slice(0, 50).map((c) => `<div class="txrow"><span><b>${esc(c.name || 'ছাত্র')}</b> · ${esc(c.phone || '')}${c.contacted ? ' <span class="chip ok">যোগাযোগ হয়েছে</span>' : ''}<br><span class="small muted">${(c.items || []).map((i) => `${esc(i.title)} × ${toBn(i.qty)}`).join(', ')} · ${fmtTk(c.value)} · ${fmtDate(c.at)}</span></span>
        <span class="row">${c.phone ? `<a class="btn small ghost" href="tel:${esc(c.phone)}">${ic('phone')}</a><a class="btn small ghost" target="_blank" rel="noopener" href="https://wa.me/88${esc(String(c.phone).replace(/^\+?88/, ''))}?text=${encodeURIComponent(`আসসালামু আলাইকুম ${c.name || ''}, Orbit Academy থেকে বলছি। আপনার কার্টে ${(c.items || []).map((i) => i.title).join(', ')} রাখা আছে — অর্ডার করতে কোনো সমস্যা হলে জানাবেন, আমরা সাহায্য করব।`)}">WhatsApp</a>` : ''}<button class="btn small ghost" data-ct="${esc(c.id)}">${c.contacted ? 'আবার' : 'যোগাযোগ হয়েছে'}</button></span></div>`).join('') : '<p class="muted small" style="margin:0">এখন কেউ নেই। 👍</p>'}</div>
    <div class="card"><h3>সাম্প্রতিক রিভিউ</h3>${reviews.length ? reviews.sort((a, b) => b.at - a.at).slice(0, 20).map((r) => `<div class="txrow"><span><b>${'★'.repeat(r.stars)}</b> ${esc((prods.find((p) => p.id === r.pid) || {}).title || '')} — ${esc(r.name || '')}${r.hidden ? ' <span class="chip">লুকানো</span>' : ''}<br><span class="small muted">${esc(r.text || '')}</span></span><button class="btn small ghost" data-rh="${esc(r.id)}">${r.hidden ? 'দেখাও' : 'লুকাও'}</button></div>`).join('') : '<p class="muted small" style="margin:0">এখনো রিভিউ নেই। বই পৌঁছানোর পর ছাত্ররা "আমার অর্ডার" থেকে দিতে পারে।</p>'}</div>
    <p class="small muted" style="text-align:center">টিমের নিজের (অ্যাডমিন/শিক্ষক) ভিজিট গোনা হয় না। ভিজিটরের নাম/ফোন রাখা হয় না — শুধু সংখ্যা।</p>`;
  // "bought together": from every order, which books went out together; when a book has no history
  // yet, books of the same subject and level fill in. Saved on each product (pairs: up to 3 ids).
  if ($('#mkPairs', v)) $('#mkPairs', v).onclick = once($('#mkPairs', v), async () => {
    const real = prods.filter((p) => p.published && !p.demo && p.type !== 'bundle');
    const co = {};
    for (const o of all.filter(live)) {
      const ids = [...new Set((o.items || []).map((i) => i.id))];
      for (const a of ids) for (const b of ids) if (a !== b) { co[a] = co[a] || {}; co[a][b] = (co[a][b] || 0) + 1; }
    }
    let n = 0;
    for (const p of real) {
      const fromOrders = Object.entries(co[p.id] || {}).sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => real.some((q) => q.id === id));
      const alike = real.filter((q) => q.id !== p.id && q.subject && q.subject === p.subject && (q.level || '') === (p.level || '')).map((q) => q.id);
      const sameLevel = real.filter((q) => q.id !== p.id && p.level && q.level === p.level).map((q) => q.id);
      const pairs = [...new Set([...fromOrders, ...alike, ...sameLevel])].slice(0, 3);
      if (JSON.stringify(pairs) !== JSON.stringify(p.pairs || [])) { await S.setOne('products', p.id, { pairs }); n++; }
    }
    toast(`${toBn(n)}টি বইয়ের জুটি আপডেট হলো — বইয়ের পাতা ও কার্টে দেখাবে`, 'ok');
  });
  $('#plSave', v).onclick = once($('#plSave', v), async () => {
    await S.saveAppSettings({ adSpend: { ...(cfg.adSpend || {}), [thisMonth]: Math.max(0, Math.round(+$('#adM', v).value || 0)) }, courierCost: Math.max(0, Math.round(+$('#crC', v).value || 0)) });
    toast('সেভ হয়েছে', 'ok'); renderInsight(v, X);
  });
  $('#mrGo', v).onclick = () => import('./admin-tools.js').then((m) => m.monthlyReport({ month: $('#mrM', v).value, orders: all, stats, prods, costs: costMap, cfg }));
  if ($('#utmCopy', v)) $('#utmCopy', v).onclick = async () => { try { await navigator.clipboard.writeText('utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}'); toast('কপি হয়েছে — Ads Manager-এ অ্যাডের "URL parameters"-এ বসান', 'ok'); } catch { toast('লেখাটা নিজে সিলেক্ট করে কপি করুন', 'bad'); } };
  if ($('#spSave', v)) $('#spSave', v).onclick = once($('#spSave', v), async () => {
    const m = { ...spendMap }; $$('[data-sp]', v).forEach((i) => { const n = Math.round(+i.value || 0); if (n) m[i.dataset.sp] = n; else delete m[i.dataset.sp]; });
    await S.saveAppSettings({ cmpSpend: m }); toast('সেভ হয়েছে', 'ok'); renderInsight(v, X);
  });
  $$('[data-r]', v).forEach((b) => b.onclick = () => { days = +b.dataset.r; renderInsight(v, X); });
  $$('[data-ct]', v).forEach((b) => b.onclick = once(b, async () => { const c = carts.find((x) => x.id === b.dataset.ct); await S.setOne('carts', c.id, { contacted: !c.contacted }); renderInsight(v, X); }));
  $$('[data-rh]', v).forEach((b) => b.onclick = once(b, async () => { const r = reviews.find((x) => x.id === b.dataset.rh); await S.setOne('reviews', r.id, { hidden: !r.hidden }); toast(r.hidden ? 'আবার দেখানো হচ্ছে' : 'লুকানো হলো', 'ok'); renderInsight(v, X); }));
}
