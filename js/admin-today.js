// Admin dashboard: "আজকের কাজ" — everything waiting for someone, on one card; and the list of orders
// started but not finished.
import { $, $$, esc, toBn, ic, once, toast, fmtDate } from './ui.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const DAY = 86400000;

export async function renderToday(el, S, can) {
  if (!el) return;
  const soft = (p) => p.catch(() => []);
  const none = Promise.resolve([]);
  const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const t0 = start.getTime(), y0 = t0 - DAY;
  const [guests, mine, leads, tops, tickets, reports, prods, cfg, sms, stT, stY, users, txs] = await Promise.all([
    can('shop') || can('pack') ? soft(S.list('guestOrders')) : none,
    can('shop') || can('pack') ? soft(S.list('orders')) : none,
    can('shop') ? soft(S.list('leads')) : none,
    can('money') ? soft(S.allTopups()) : none,
    can('tickets') ? soft(S.allTickets()) : none,
    can('reports') ? soft(S.allReports()) : none,
    can('shop') ? soft(S.list('products')) : none,
    S.getAppSettings().catch(() => ({})),
    can('money') && S.smsKeys ? S.smsKeys({}).catch(() => null) : none, // owner only
    can('shop') ? S.getOne('stats', dayKey(t0)).catch(() => null) : null,
    can('shop') ? S.getOne('stats', dayKey(y0)).catch(() => null) : null,
    can('money') || can('shop') ? soft(S.recent('users', 300, 'createdAt')) : none,
    can('money') ? soft(S.recent('walletTx', 400, 'at')) : none,
  ]);
  // accounts that opened many new chapters today (copying the question bank looks like this)
  const today = Math.floor((Date.now() + 6 * 3600000) / DAY);
  const heavy = can('money') || can('shop') ? (await soft(S.list('opens', 'day', today))).filter((o) => (o.n || 0) >= Math.round((cfg.chapterDayLimit || 60) * 0.6)).sort((a, b) => b.n - a.n).slice(0, 10) : [];
  const heavyNames = await Promise.all(heavy.map((o) => S.getOne('users', o.id).catch(() => null)));
  if (!el.isConnected) return;
  const orders = [...guests, ...mine];
  const call = orders.filter((o) => o.status === 'new' && !o.confirmed && o.payment !== 'wallet').length;
  const pack = orders.filter((o) => (o.status === 'new' && (o.confirmed || o.payment === 'wallet')) || o.status === 'packed').length;
  const onWay = orders.filter((o) => o.status === 'shipped').length;
  const recharge = tops.filter((t) => t.status === 'open').length;
  const help = tickets.filter((t) => t.status === 'open').length;
  const wrong = reports.filter((t) => t.status === 'open').length;
  // how many messages the SMS balance still pays for (0.35 taka each)
  const smsLeft = sms && sms.hasKey && sms.balance != null ? Math.floor(Number(sms.balance) / 0.35) : null;
  const low = prods.filter((p) => !p.demo && p.published && p.stock >= 0 && p.stock <= (cfg.lowShow || 10)).length;
  // still unfinished: no order from that number since, and not marked done
  const lastOrder = {};
  for (const o of orders) { const k = String(o.phone || '').replace(/\D/g, '').replace(/^88/, ''); lastOrder[k] = Math.max(lastOrder[k] || 0, o.createdAt || 0); }
  const open = leads.filter((l) => !l.done && Date.now() - l.at < 14 * DAY && (lastOrder[l.phone] || 0) < l.at - 3600e3).sort((a, b) => b.at - a.at);
  const rows = [
    [call, 'phone', 'ফোন করে অর্ডার কনফার্ম করুন', 'shop'],
    [pack, 'book', 'প্যাক করে কুরিয়ারে দিন', 'shop'],
    [recharge, 'card', 'রিচার্জ চেক করুন', 'money'],
    [help, 'ticket', 'ছাত্রের প্রশ্নের উত্তর দিন', 'tickets'],
    [wrong, 'alert', 'ভুলের রিপোর্ট দেখুন', 'reports'],
    [low, 'alert', 'বইয়ের স্টক কমে গেছে', 'shop'],
    [onWay, 'send', 'কুরিয়ারে আছে', 'shop'],
  ].filter(([n]) => n > 0);
  if (smsLeft != null && smsLeft < 40) rows.unshift([smsLeft, 'alert', 'SMS ব্যালেন্স কম, রিচার্জ করুন (বাকি SMS)', 'money']);
  el.innerHTML = `<div class="card"><h3>${ic('check')} আজকের কাজ</h3>${rows.length || open.length ? rows.map(([n, i, t, tab]) => `<button type="button" class="guide-row" data-go="${tab}">${ic(i)}<span class="grow"><b>${t}</b></span><span class="chip">${toBn(n)}</span></button>`).join('') : '<p class="muted small">এখন কোনো কাজ বাকি নেই।</p>'}
    ${open.length ? `<h4 style="margin:12px 0 4px">অর্ডার শেষ করেনি (${toBn(open.length)})</h4>${open.slice(0, 8).map((l) => `<div class="row-between qrow"><span><b>${esc(l.name)}</b> · ${esc(l.phone)}<br><span class="small muted">${esc(l.title || '')}${l.value ? ` · ${fmtTk(l.value)}` : ''} · ${fmtDate(l.at)}</span></span><span class="row"><a class="btn small ghost" href="tel:${esc(l.phone)}">${ic('phone')}</a><a class="btn small ghost" target="_blank" rel="noopener" href="https://wa.me/88${esc(l.phone)}?text=${encodeURIComponent(`আসসালামু আলাইকুম ${l.name}, Orbit Academy থেকে বলছি। আপনি "${l.title}" অর্ডার করতে গিয়েছিলেন — কোনো সাহায্য লাগবে?`)}">WhatsApp</a><button type="button" class="btn small ghost" data-ld="${esc(l.phone)}">${ic('check')}</button></span></div>`).join('')}` : ''}</div>`;
  $$('[data-go]', el).forEach((b) => b.onclick = () => { const s = $(`.side button[data-t="${b.dataset.go}"]`); if (s) s.click(); });
  glance(el, { orders, stT, stY, users, txs, t0, y0, can });
  if (heavy.length) {
    const box = document.createElement('div');
    box.className = 'card';
    box.innerHTML = `<h3>${ic('alert')} আজ অনেক নতুন অধ্যায় খুলেছে</h3><p class="small muted">দিনে সর্বোচ্চ ${toBn(cfg.chapterDayLimit || 60)}টা নতুন অধ্যায় খোলা যায়। এর কাছাকাছি গেলে এখানে দেখায় — প্রশ্ন কপি করার চেষ্টা হতে পারে; সন্দেহ হলে ছাত্রের প্রোফাইল দেখে অ্যাকাউন্ট বন্ধ করুন।</p>${heavy.map((o, i) => { const u = heavyNames[i] || {}; return `<div class="row-between" style="padding:6px 0;border-top:1px solid var(--line)"><span><b>${esc(u.name || o.id.slice(0, 8))}</b> <span class="small muted">${esc(u.phone || '')}</span></span><b>${toBn(o.n)}টি</b></div>`; }).join('')}`;
    el.appendChild(box);
  }
  $$('[data-ld]', el).forEach((b) => b.onclick = once(b, async () => {
    try { await S.setOne('leads', b.dataset.ld, { done: true }); toast('লিস্ট থেকে সরানো হলো', 'ok'); renderToday(el, S, can); } catch (e) { toast(e.message, 'bad'); }
  }));
}

// "আজ এক নজরে": today against yesterday — visits, new students, book orders, online payments —
// and the pages visits most often end on
const PAGE_NAMES = { home: 'হোম', shop: 'বইয়ের দোকান', book: 'বইয়ের পাতা', lp: 'অফারের পাতা', cart: 'কার্ট', courses: 'কোর্সের তালিকা', course: 'কোর্সের পাতা', login: 'লগইন', signup: 'সাইনআপ', wallet: 'ওয়ালেট', admission: 'ভর্তি', s: 'বিষয়ের পাতা', c: 'অধ্যায়ের পাতা', practice: 'প্র্যাকটিস', battle: 'গেম জোন', app: 'অ্যাপ', track: 'অর্ডার ট্র্যাক', orders: 'আমার অর্ডার', rules: 'নিয়ম', review: 'উত্তরপত্র', learn: 'কোর্স ক্লাস' };
function glance(el, { orders, stT, stY, users, txs, t0, y0, can }) {
  if (!can('shop') && !can('money')) return;
  const cT = (stT && stT.c) || {}, cY = (stY && stY.c) || {};
  const when = (o) => o.createdAt || o.at || 0;
  const inDay = (t, a) => t >= a && t < a + DAY;
  const ord = (a) => orders.filter((o) => inDay(when(o), a) && o.status !== 'cancelled');
  const sum = (l) => l.reduce((x, o) => x + (o.total || 0), 0);
  const pay = (a) => txs.filter((t) => t.kind === 'recharge' && t.amount > 0 && inDay(t.at || 0, a));
  const tiles = [
    can('shop') && ['ভিজিট', cT.ses || 0, cY.ses || 0, ''],
    ['নতুন ছাত্র', users.filter((u) => inDay(u.createdAt || 0, t0)).length, users.filter((u) => inDay(u.createdAt || 0, y0)).length, ''],
    can('shop') && ['বইয়ের অর্ডার', ord(t0).length, ord(y0).length, fmtTk(sum(ord(t0)))],
    can('money') && ['অনলাইন পেমেন্ট', pay(t0).length, pay(y0).length, fmtTk(pay(t0).reduce((x, t) => x + t.amount, 0))],
  ].filter(Boolean);
  const diff = (a, b) => (a === b ? '<em class="gl-same">গতকালের সমান</em>' : `<em class="${a > b ? 'gl-up' : 'gl-down'}">${a > b ? '▲' : '▼'} গতকাল ${toBn(b)}</em>`);
  // where visits end: today and yesterday together, so a few visits do not make a page look bad
  const exits = {};
  for (const c of [cT, cY]) for (const [k, n] of Object.entries(c)) { if (k.startsWith('ex_')) { const p = k.slice(3); exits[p] = exits[p] || { ex: 0, pa: 0 }; exits[p].ex += n; } }
  for (const c of [cT, cY]) for (const [k, n] of Object.entries(c)) { if (k.startsWith('pa_') && exits[k.slice(3)]) exits[k.slice(3)].pa += n; }
  const leave = Object.entries(exits).filter(([, v]) => v.ex >= 3).sort((a, b) => b[1].ex - a[1].ex).slice(0, 6);
  const box = document.createElement('div');
  box.className = 'card gl-card';
  box.innerHTML = `<h3>${ic('chart')} আজ এক নজরে</h3>
    <div class="gl-tiles">${tiles.map(([t, a, b, extra]) => `<div class="gl-tile"><span>${t}</span><b>${toBn(a)}</b>${extra ? `<small>${extra}</small>` : ''}${diff(a, b)}</div>`).join('')}</div>
    ${can('shop') ? `<h4 style="margin:14px 0 6px">কোন পাতায় এসে মানুষ চলে যাচ্ছে <span class="small muted">(আজ + গতকাল, আনুমানিক)</span></h4>
    ${leave.length ? leave.map(([p, v]) => { const r = v.pa ? Math.min(100, Math.round((v.ex / v.pa) * 100)) : 0; return `<div class="gl-leave"><span class="grow">${esc(PAGE_NAMES[p] || p)}</span><b>${toBn(v.ex)} জন</b>${v.pa ? `<small>যারা এসেছিল তাদের ${toBn(r)}%</small>` : ''}<i><u style="width:${r}%"></u></i></div>`; }).join('')
    : '<p class="small muted">এখনো যথেষ্ট তথ্য জমেনি — আজ থেকে গোনা শুরু হয়েছে।</p>'}` : ''}`;
  el.prepend(box);
}
