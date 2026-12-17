// "ব্যবসার পরামর্শ": what to do now, worked out from the app's own data, with the people it is about,
// and a few simple charts. Nothing is guessed: every line shows the number it comes from.
import { $$, esc, toBn, ic } from './ui.js';

const DAY = 86400000;
const WEEKDAY = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const tk = (n) => `৳${toBn(Math.round(n || 0).toLocaleString('en-IN'))}`;
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const sum = (a, f) => a.reduce((t, x) => t + (Number(f(x)) || 0), 0);

// one series, one colour: bars with the value on top and the label below
function bars(title, note, data) {
  const max = Math.max(1, ...data.map((d) => d.v));
  return `<div class="card"><h3>${title}</h3><p class="muted small">${note}</p><div class="ad-bars">${data.map((d) => `<div title="${esc(d.full || d.k)}: ${toBn(d.v)}"><b>${d.v ? toBn(d.v) : ''}</b><i style="height:${Math.round((d.v / max) * 92)}px"></i><small>${esc(d.k)}</small></div>`).join('')}</div></div>`;
}
const stat = (label, value, change, note = '') => `<div class="ad-stat"><small>${label}</small><b>${value}</b>${change === null ? `<span class="muted">${note}</span>` : `<span class="${change >= 0 ? 'up' : 'down'}">${change >= 0 ? '▲' : '▼'} ${toBn(Math.abs(change))}% <em>আগের ৩০ দিনের চেয়ে</em></span>`}</div>`;
const change = (now, before) => (before ? Math.round(((now - before) / before) * 100) : null);

export async function renderAdvice(v, { S, students, open, openStudent }) {
  v.innerHTML = '<div class="spinner"></div>';
  const get = (p) => p.catch(() => []);
  const [users, wallets, tx, orders, guest, carts, tickets, topups, products, courses, daily, settings] = await Promise.all([
    get(students()), get(S.allWallets()), get(S.allTx()), get(S.list('orders')), get(S.list('guestOrders')), get(S.list('carts')),
    get(S.allTickets()), get(S.allTopups()), get(S.list('products')), get(S.list('courses')), get(S.list('daily')), S.getAppSettings().catch(() => ({})),
  ]);
  if (!v.isConnected) return;
  const now = Date.now();
  const walletList = Array.isArray(wallets) ? wallets : Object.entries(wallets || {}).map(([id, w]) => ({ id, ...w }));
  const wallet = new Map(walletList.map((w) => [w.id || w.uid, w]));
  const answered = (u) => Number((u.summary || {}).answered) || 0;
  const seen = (u) => u.lastActive || u.createdAt || 0;
  const hasPlan = (u) => (wallet.get(u.uid) || {}).planUntil > now;
  const paidAny = (u) => { const w = wallet.get(u.uid) || {}; return hasPlan(u) || Object.keys(w.paid || {}).length > 0; };
  const allOrders = [...orders, ...guest];
  const within = (t, a, b) => t > now - a * DAY && t <= now - b * DAY;
  // money actually received: wallet recharges and online payments, plus delivered cash-on-delivery orders
  const income = (a, b) => sum(tx.filter((x) => x.kind === 'recharge' && x.amount > 0 && within(x.at || 0, a, b)), (x) => x.amount)
    + sum(allOrders.filter((o) => o.payment === 'cod' && o.status === 'delivered' && within(o.createdAt || 0, a, b)), (o) => o.total);
  const joined = (a, b) => users.filter((u) => within(u.createdAt || 0, a, b)).length;
  const activeDays = new Map(daily.map((d) => [d.id, Object.keys(d.users || {}).length]));
  const active = users.filter((u) => now - seen(u) < 7 * DAY).length;
  const older = users.filter((u) => now - (u.createdAt || 0) > 7 * DAY);
  const kept = older.filter((u) => now - seen(u) < 7 * DAY).length;
  const buyers = users.filter(paidAny).length;

  // ---------- what to do ----------
  const tips = [];
  const tip = (level, title, why, how, extra = {}) => tips.push({ level, title, why, how, ...extra });
  const monthly = Number(settings.monthlyPrice) || 500;
  const waitingPay = topups.filter((t) => t.status === 'open');
  if (waitingPay.length) tip(3, 'রিচার্জের রিকোয়েস্ট দেখুন', `${toBn(waitingPay.length)}টি অপেক্ষায়, মোট ${tk(sum(waitingPay, (t) => t.amount))}`, 'টাকা মিলিয়ে আজই যোগ করুন; দেরি হলে ছাত্র ভরসা হারায়।', { tab: 'money' });
  const openTickets = tickets.filter((t) => !t.reply && t.status !== 'closed' && t.status !== 'answered');
  if (openTickets.length) tip(3, 'ছাত্রের প্রশ্নের উত্তর দিন', `${toBn(openTickets.length)}টি টিকেট খোলা`, '২৪ ঘণ্টার মধ্যে উত্তর দিলে ছাত্র থাকে।', { tab: 'tickets' });
  const stuck = allOrders.filter((o) => o.status === 'new' && now - (o.createdAt || 0) > 2 * DAY);
  if (stuck.length) tip(3, 'পুরোনো অর্ডার পাঠান', `${toBn(stuck.length)}টি অর্ডার ২ দিনের বেশি পড়ে আছে`, 'ফোনে কনফার্ম করে কুরিয়ারে দিন।', { tab: 'shop' });
  const expiring = users.filter((u) => { const e = (wallet.get(u.uid) || {}).planUntil || 0; return e > now && e - now < 7 * DAY; });
  if (expiring.length) tip(3, 'মেয়াদ শেষ হচ্ছে — রিনিউ করতে বলুন', `${toBn(expiring.length)} জনের প্ল্যান ৭ দিনের মধ্যে শেষ`, 'শেষ হওয়ার ২–৩ দিন আগে মেসেজ দিন।', { people: expiring, msg: 'তোমার Orbit Academy প্ল্যানের মেয়াদ শিগগিরই শেষ হচ্ছে। পড়া যাতে না থামে, আজই রিনিউ করে নাও।' });
  const rich = users.filter((u) => !hasPlan(u) && ((wallet.get(u.uid) || {}).balance || 0) >= monthly);
  if (rich.length) tip(2, 'ওয়ালেটে টাকা আছে, প্ল্যান নেয়নি', `${toBn(rich.length)} জনের ওয়ালেটে ${tk(monthly)} বা বেশি`, 'এক ট্যাপেই প্ল্যান নিতে পারে, মনে করিয়ে দিন।', { people: rich, msg: 'তোমার ওয়ালেটে টাকা জমা আছে। একটা প্ল্যান নিলে সব অধ্যায় আর মডেল টেস্ট খুলে যাবে।' });
  const cartUsers = carts.filter((c) => (c.items || []).length && now - (c.updatedAt || c.at || 0) < 14 * DAY);
  if (cartUsers.length) tip(2, 'ফেলে রাখা কার্ট', `${toBn(cartUsers.length)} জন কার্টে রেখে কেনেনি, মোট ${tk(sum(cartUsers, (c) => c.value))}`, 'একদিনের মধ্যে ফোন বা WhatsApp করলে বিক্রি হওয়ার সম্ভাবনা বেশি।', { people: cartUsers.map((c) => ({ uid: c.uid, name: c.name, phone: c.phone })), msg: 'তোমার কার্টে বই রাখা আছে। অর্ডার করতে কোনো সমস্যা হলে জানাও।' });
  const never = users.filter((u) => !answered(u) && now - (u.createdAt || 0) > DAY);
  if (never.length) tip(2, 'অ্যাকাউন্ট খুলেছে, পড়া শুরু করেনি', `${toBn(never.length)} জন একটাও প্রশ্ন করেনি`, 'কোথা থেকে শুরু করবে সেটা ছোট করে জানান, বা একবার ফোন দিন।', { people: never, msg: 'Orbit Academy-তে স্বাগতম! যে কোনো একটা বিষয় খুলে ১০টা প্রশ্ন করে দেখো, মাত্র ৫ মিনিট লাগবে।' });
  const gone = users.filter((u) => answered(u) && now - seen(u) > 7 * DAY);
  if (gone.length) tip(2, 'আগে পড়ত, এখন আসছে না', `${toBn(gone.length)} জন ৭ দিনের বেশি আসেনি`, 'আজকের চ্যালেঞ্জ বা নতুন প্রশ্নের কথা বলে ডাকুন।', { people: gone, msg: 'অনেকদিন দেখি না! আজকের চ্যালেঞ্জটা দিয়ে আবার শুরু করো।' });
  const free = users.filter((u) => answered(u) >= 50 && !paidAny(u));
  if (free.length) tip(2, 'বেশি পড়ে, কিন্তু কেনেনি', `${toBn(free.length)} জন ৫০টির বেশি প্রশ্ন করেছে, কিছু কেনেনি`, 'এরাই কেনার সবচেয়ে কাছে। ছোট অফার বা কুপন দিন।', { people: free, msg: 'তুমি নিয়মিত পড়ছ, দারুণ! তোমার জন্য বিশেষ অফার আছে, জানতে রিপ্লাই দাও।' });
  const real = products.filter((p) => !p.demo && !String(p.id).startsWith('demo'));
  const drafts = real.filter((p) => !p.published);
  if (drafts.length) tip(1, 'ড্রাফট বই পাবলিশ করুন', `${toBn(drafts.length)}টি বই এখনো কেউ দেখছে না`, 'ছবি, দাম ও স্টক মিলিয়ে পাবলিশ করুন।', { tab: 'shop' });
  const low = real.filter((p) => p.published && p.stock >= 0 && p.stock <= 3);
  if (low.length) tip(2, 'স্টক ফুরিয়ে আসছে', `${toBn(low.length)}টি বইয়ের স্টক ৩ বা কম`, 'আজই আনিয়ে রাখুন।', { tab: 'shop' });
  if (!courses.some((c) => c.published && !c.demo)) tip(1, 'একটা কোর্স পাবলিশ করুন', 'বিক্রির জন্য কোনো কোর্স চালু নেই', 'ছোট একটা অধ্যায়ের কোর্স দিয়ে শুরু করুন।', { tab: 'courses' });
  if (users.length && pct(kept, older.length) < 30 && older.length >= 5) tip(2, 'ছাত্র ধরে রাখা কম', `পুরোনো ছাত্রের ${toBn(pct(kept, older.length))}% গত ৭ দিনে এসেছে`, 'সাপ্তাহিক পরীক্ষা বা ক্যাম্পেইন চালু করলে ফেরার কারণ তৈরি হয়।', { tab: 'campaigns' });

  // ---------- when ----------
  const days30 = Array.from({ length: 56 }, (_, i) => now - (55 - i) * DAY);
  const byWeekday = WEEKDAY.map((k, w) => { const list = days30.filter((t) => new Date(t).getDay() === w && activeDays.has(dk(t))); return { k, full: `${k}বার, গড় সক্রিয় ছাত্র`, v: list.length ? Math.round(sum(list, (t) => activeDays.get(dk(t))) / list.length) : 0 }; });
  const best = [...byWeekday].sort((a, b) => b.v - a.v)[0];
  const hours = Array.from({ length: 6 }, (_, i) => ({ k: ['রাত', 'ভোর', 'সকাল', 'দুপুর', 'বিকাল', 'সন্ধ্যা'][i], full: ['রাত ১২টা–৪টা', 'ভোর ৪টা–৮টা', 'সকাল ৮টা–১২টা', 'দুপুর ১২টা–৪টা', 'বিকাল ৪টা–রাত ৮টা', 'রাত ৮টা–১২টা'][i], v: users.filter((u) => u.lastActive && Math.floor(new Date(u.lastActive).getHours() / 4) === i).length }));
  const peak = [...hours].sort((a, b) => b.v - a.v)[0];

  const inc = income(30, 0);
  const fresh = joined(30, 0);
  const last14 = Array.from({ length: 14 }, (_, i) => now - (13 - i) * DAY).map((t) => ({ k: toBn(new Date(t).getDate()), full: dk(t), v: activeDays.get(dk(t)) || 0 }));
  const weeks = Array.from({ length: 8 }, (_, i) => { const end = 7 * (7 - i); return { k: i === 7 ? 'এই' : toBn(7 - i), full: `${toBn(7 - i)} সপ্তাহ আগে`, v: joined(end + 7, end) }; });
  const funnel = [['অ্যাকাউন্ট খুলেছে', users.length], ['অন্তত ১টি প্রশ্ন করেছে', users.filter((u) => answered(u) > 0).length], ['২০টির বেশি করেছে', users.filter((u) => answered(u) >= 20).length], ['কিছু কিনেছে', buyers]];
  const LEVEL = { 3: ['আজই', 'now'], 2: ['এই সপ্তাহে', 'week'], 1: ['সময় পেলে', 'later'] };
  tips.sort((a, b) => b.level - a.level);

  v.innerHTML = `
    <div class="ad-stats">${stat('হাতে আসা টাকা (৩০ দিন)', tk(inc), change(inc, income(60, 30)), 'আগের হিসাব নেই')}${stat('নতুন ছাত্র (৩০ দিন)', toBn(fresh), change(fresh, joined(60, 30)), 'আগের হিসাব নেই')}${stat('গত ৭ দিনে সক্রিয়', toBn(active), null, `মোট ${toBn(users.length)} জনের ${toBn(pct(active, users.length))}%`)}${stat('কেনা ছাত্র', toBn(buyers), null, `মোটের ${toBn(pct(buyers, users.length))}%`)}</div>
    <div class="card"><h2>${ic('bulb')} এখন কী করবেন</h2>${tips.length ? tips.map((t, i) => `<div class="ad-tip ${LEVEL[t.level][1]}"><span class="ad-when">${LEVEL[t.level][0]}</span><div class="grow"><b>${t.title}</b><small>${t.why}</small><p>${t.how}</p><div class="ad-list" id="adl${i}" hidden></div></div>
      ${t.people ? `<button type="button" class="btn small ghost" data-people="${i}">কারা</button>` : `<button type="button" class="btn small ghost" data-tab="${t.tab}">খুলুন</button>`}</div>`).join('') : '<p class="muted">এই মুহূর্তে জরুরি কিছু নেই।</p>'}</div>
    <div class="card"><h3>কখন পোস্ট, পরীক্ষা বা নোটিফিকেশন দেবেন</h3><p>${best && best.v ? `ছাত্র সবচেয়ে বেশি আসে <b>${best.k}বার</b>` : 'এখনো যথেষ্ট ডেটা নেই'}${peak && peak.v ? `, আর বেশিরভাগ ছাত্রের শেষ আসা <b>${peak.full}</b>-এর মধ্যে` : ''}। ঘোষণা বা সাপ্তাহিক পরীক্ষা ঐ সময়ের একটু আগে দিন।</p></div>
    <div class="ad-grid">${bars('কোন বারে কত ছাত্র', 'গত ৮ সপ্তাহের গড়', byWeekday)}${bars('দিনের কোন সময়ে', 'শেষবার আসার সময় · রাত ১২টা থেকে ৪ ঘণ্টা করে', hours)}${bars('গত ১৪ দিনে সক্রিয়', 'প্রতিদিন কতজন', last14)}${bars('নতুন ছাত্র', 'গত ৮ সপ্তাহ', weeks)}</div>
    <div class="card"><h3>ছাত্র কোথায় আটকায়</h3><p class="muted small">অ্যাকাউন্ট থেকে কেনা পর্যন্ত</p>${funnel.map(([k, n], i) => `<div class="ad-fun"><span>${k}</span><b>${toBn(n)} জন${i ? ` · ${toBn(pct(n, funnel[0][1]))}%` : ''}</b><i style="width:${pct(n, funnel[0][1])}%"></i></div>`).join('')}</div>`;

  $$('[data-tab]', v).forEach((b) => b.onclick = () => open(b.dataset.tab));
  $$('[data-people]', v).forEach((b) => b.onclick = () => {
    const t = tips[+b.dataset.people];
    const box = v.querySelector(`#adl${b.dataset.people}`);
    box.hidden = !box.hidden;
    if (box.hidden || box.innerHTML) return;
    box.innerHTML = t.people.slice(0, 30).map((u, i) => { const n = String(u.whatsapp || u.phone || '').replace(/^\+?88/, ''); return `<div class="ad-person"><button type="button" class="linkbtn" data-u="${i}">${esc(u.name || n || '—')}</button>${/^01\d{9}$/.test(n) ? `<a class="btn small" target="_blank" rel="noopener" href="https://wa.me/88${n}?text=${encodeURIComponent(`${u.name ? `${u.name}, ` : ''}${t.msg}`)}">WhatsApp</a>` : ''}</div>`; }).join('') + (t.people.length > 30 ? `<p class="muted small">আরও ${toBn(t.people.length - 30)} জন আছে।</p>` : '');
    $$('[data-u]', box).forEach((x) => x.onclick = () => { const u = users.find((y) => y.uid === t.people[+x.dataset.u].uid); if (u) openStudent(u); });
  });
}
