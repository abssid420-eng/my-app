// The influencer partner's dashboard (#/partner): their promo code, what they can withdraw, who used the code,
// their videos (each with its own link) and the money sent. All figures come from the server
// (functions/promo.js). #/partner/demo is a sample with made-up names, to show a new partner before a deal.
// Every text is here in both languages: L(Bangla, English); the page is marked data-notr.
import { $, $$, esc, toBn, toast, ic, once, confirmBox, modal } from './ui.js';
import { isEn } from './i18n.js';
import { nameOf } from './partner-products.js';
import { orderSheet, claimForm, sampleForm, posterWin, helpList } from './partner-help.js';
import { forForm, drawBook } from './partner-book.js';
import { stepsOf, allDone, noText, face, progressCard, accountPage, photoForm, infoForm, phoneCheck } from './partner-account.js';

const L = (bn, en) => (isEn() ? en : bn);
const N = (n) => (isEn() ? String(n) : toBn(n));
export const tk = (n) => `৳${N(Math.round(n || 0).toLocaleString('en-IN'))}`;
const linkOf = (code, n) => `${location.origin}/hm?c=${code}${n ? `&vd=${n}` : ''}`;
const MON = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const MONE = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি']; const WDE = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const bd = (t) => new Date(t + 216e5); // Bangladesh time, whatever the phone's zone
export const day = (t) => (t ? `${N(bd(t).getUTCDate())} ${L(MON, MONE)[bd(t).getUTCMonth()]}` : '');
const clock = (t) => { const h = bd(t).getUTCHours(); return `${N(`${h % 12 || 12}:${String(bd(t).getUTCMinutes()).padStart(2, '0')}`)} ${h < 12 ? 'AM' : 'PM'}`; };
export const monthName = (m) => `${L(MON, MONE)[Number(m.slice(5)) - 1]} ${N(m.slice(0, 4))}`;
export const STATE = { new: ['নতুন অর্ডার', 'New order'], sent: ['কুরিয়ারে', 'With the courier'], done: ['পৌঁছেছে', 'Delivered'], lost: ['বাতিল / ফেরত', 'Cancelled / returned'] };
export const stateName = (s) => L(...STATE[s]);
export const METHOD = { bkash: ['বিকাশ', 'bKash'], nagad: ['নগদ', 'Nagad'], rocket: ['রকেট', 'Rocket'], bank: ['ব্যাংক', 'Bank'] };
export const methodName = (m) => L(...(METHOD[m] || ['', '']));
const FILTERS = [['all', 'সব', 'All', () => true], ['way', 'চলমান', 'On the way', (r) => r.st === 'new' || r.st === 'sent'], ['done', 'পৌঁছেছে', 'Delivered', (r) => r.st === 'done'], ['lost', 'বাতিল', 'Cancelled', (r) => r.st === 'lost']];
const TABS = [['home', 'home', 'হোম', 'Home'], ['links', 'share', 'লিংক', 'Links'], ['orders', 'list', 'অর্ডার', 'Orders'], ['money', 'wallet', 'টাকা', 'Money'], ['videos', 'video', 'ভিডিও', 'Videos']];

export function css() {
  if (document.querySelector('link[data-partner]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/partner.css'; l.dataset.partner = '1'; document.head.appendChild(l);
}
// what the student gets with the code, in words ('' = nothing yet)
export function offerText(o) {
  const off = o.value > 0 ? (o.kind === 'pct' ? L(`${N(o.value)}% ছাড়${o.max ? ` (সর্বোচ্চ ${tk(o.max)})` : ''}`, `${o.value}% off${o.max ? ` (up to ${tk(o.max)})` : ''}`) : L(`${tk(o.value)} ছাড়`, `${tk(o.value)} off`)) : '';
  const gift = o.gift ? L(`বইয়ের সাথে ${o.gift} ফ্রি`, `${o.giftEn || 'a gift'} free with the books`) : '';
  return [off, gift].filter(Boolean).join(' + ');
}
const shareText = (b, n) => { const o = offerText(b.offer); return L(`উচ্চতর গণিত কম্বাইন্ড বুক অর্ডার করতে আমার প্রোমো কোড ${b.code} ব্যবহার করো${o ? `। পাবে ${o}` : ''}: ${linkOf(b.code, n)}`, `Use my promo code ${b.code} to order the Higher Math Combined Book${o ? ` and get ${o}` : ''}: ${linkOf(b.code, n)}`); };
const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg, 'ok'); } catch { toast(t); } };
const host = (u) => { try { return new URL(u).hostname.replace(/^(www|m)\./, ''); } catch { return L('লিংক', 'link'); } };
const acctLine = (a) => (a.m === 'bank' ? `${a.bank}, ${a.no}` : `${methodName(a.m)} ${a.no}${a.type ? ` (${a.type})` : ''}`);
const hidden = (a) => ({ ...a, no: `••••${a.no.slice(-4)}` });

// user: logged in or not; join: { name, signUp, login } from js/app.js for the form
export async function renderPartner(root, { S, setTop, demo = false, guide = false, income = false, user = null, join = {} }) {
  css();
  if (setTop) setTop(L('পার্টনার', 'Partner'), true);
  const form = (ask) => import('./partner-join.js').then((m) => m.drawJoin(root, { S, user, ask, ...join, reload: load }));
  if (guide) { root.innerHTML = '<div class="pt" data-notr></div>'; const m = await import('./partner-guide.js'); m.drawGuide(root.firstChild, { view: {}, onBack: () => { location.hash = user ? '#/partner' : '#/partner/join'; } }); return; }
  if (income) { root.innerHTML = '<div class="pt" data-notr><div class="pt-page p-income"></div></div>'; const m = await import('./partner-income.js'); m.drawIncome($('.pt-page', root), { view: {}, onBack: () => { location.hash = user ? '#/partner' : '#/partner/join'; }, ...(user ? { onBuy: () => { sessionStorage.setItem('orbit_pt_tab', 'buy'); location.hash = '#/partner'; } } : {}) }); return; }
  root.innerHTML = '<div class="spinner"></div>';
  let at = 0; const view = { tab: sessionStorage.getItem('orbit_pt_tab') === 'buy' ? 'buy' : 'home' }; sessionStorage.removeItem('orbit_pt_tab');
  if (!demo && !user) { form(null); return; }
  if (!demo) try { if (await (await import('./partner-join.js')).sendKept(S)) toast(L('অ্যাকাউন্ট খোলা হয়েছে, আবেদনও পাঠানো হয়েছে', 'Your account is open and the application is sent'), 'ok'); } catch (e) { toast(e.message, 'bad'); }
  async function load() {
    let b;
    try { b = demo ? sample() : await S.battle({ do: 'promoMine' }); } catch (e) {
      root.innerHTML = `<div class="card empty-state" data-notr>${L('ড্যাশবোর্ড আনা গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'The dashboard could not be loaded. Check your internet and try again.')}<br><small class="muted">${esc(e.message)}</small><br><button class="btn" id="ptRe">${L('আবার চেষ্টা করুন', 'Try again')}</button></div>`;
      $('#ptRe', root).onclick = load; return;
    }
    at = Date.now();
    if (!b.ok) { form(b.ask); return; }
    const act = demo ? async () => { toast(L('এটা নমুনা, এখানে কিছু সেভ হয় না', 'This is a sample; nothing is saved here')); return null; } : async (d) => { const r = await S.battle(d); await load(); return r || {}; };
    const month = demo ? async (m) => ({ m, name: b.name, code: b.code, rows: b.rows.filter((r) => bd(r.at).toISOString().startsWith(m)), pays: b.pays.filter((p) => bd(p.at).toISOString().startsWith(m)), advance: 0 }) : (m) => S.battle({ do: 'promoMonth', m });
    drawBoard(root, b, { S, demo, act, month, view, reload: load });
  }
  await load();
  // coming back to the tab brings the new orders in by itself (never while something is being typed)
  const back = () => { if (!root.querySelector('.pt')) { document.removeEventListener('visibilitychange', back); return; } if (!document.hidden && !demo && !view.out && Date.now() - at > 60000 && !root.querySelector('.pt :focus') && !document.querySelector('.modal-back')) load(); };
  document.addEventListener('visibilitychange', back);
}

const ascii = (s) => String(s).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));

// the board itself; the admin page draws the same one for any partner (admin: no withdrawal of its own)
export function drawBoard(root, b, { S, demo = false, admin = false, act, month, view = { tab: 'home' }, reload }) {
  const req = b.reqs.find((x) => x.st === 'new' || x.st === 'check');
  const offer = offerText(b.offer);
  const bdg = { orders: 0, money: req ? 1 : 0 };
  const run = async (d, ok) => { try { const r = await act(d); if (r && ok !== '') toast(ok || L('সেভ হয়েছে', 'Saved'), 'ok'); return r; } catch (e) { toast(e.message, 'bad'); return null; } };
  const orderRow = (r) => { const anon = isEn() && /[\u0980-\u09FF]/.test(r.who); return `<li class="s-${r.st}"><button type="button" data-ord="${b.rows.indexOf(r)}"><i class="pt-av">${anon ? ic('user') : esc([...new Intl.Segmenter('bn', { granularity: 'grapheme' }).segment(r.who)][0].segment)}</i><span class="pt-n"><b>${anon ? 'Student' : esc(r.who)}</b><small>${[isEn() && /[\u0980-\u09FF]/.test(r.area) ? '' : esc(r.area), r.v ? L(`ভিডিও ${N(r.v)}`, `video ${r.v}`) : '', r.ad ? L(`Orbit-এর বিজ্ঞাপন, ${N(r.pct)}%`, `Orbit’s ad, ${r.pct}%`) : r.by === 'link' ? L('লিংক থেকে', 'by link') : r.by === 'hand' ? L('আপনি অর্ডার দিয়েছেন', 'you ordered') : ''].filter(Boolean).join(' · ')}</small></span><span class="pt-a"><b>${r.st === 'lost' ? '' : '+'}${tk(r.amt)}</b><small>${stateName(r.st)}</small></span></button></li>`; };
  // the orders under their days
  const byDay = (l) => { let d = ''; return l.map((r) => { const k = day(r.at); const h = k === d ? '' : `<li class="pt-day">${k === day(Date.now()) ? L('আজ', 'Today') : k}</li>`; d = k; return h + orderRow(r); }).join(''); };

  // one big card: how others plan a month
  const ways = () => (admin ? '' : `<button type="button" class="pt-inc" data-tab="income"><span><small>${L('পরিকল্পনা', 'A plan')}</small><b>${L('মাসে ৫০ হাজার থেকে ১ লাখ আয় কীভাবে সম্ভব', 'How 50,000 to 1,00,000 a month can be done')}</b></span>${ic('next')}</button>`);
  // the 7 or 30 days as a line; each day is a button on it
  const area = (g, sel, top) => {
    const X = (i) => ((i + 0.5) / g.length) * 100; const Y = (v) => 92 - (v / top) * 78; const P = g.map((x, i) => [X(i), Y(x.amt)]);
    const line = P.map(([x, y], i) => { if (!i) return `M0,${y} L${x},${y}`; const [px, py] = P[i - 1]; const m = (px + x) / 2; return `C${m},${py} ${m},${y} ${x},${y}`; }).join(' ') + ` L100,${P[P.length - 1][1]}`;
    return `<div class="pt-area"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="f" d="${line} L100,100 L0,100 Z"/><path class="l" d="${line}"/></svg><div class="pt-bars">${g.map((x, i) => `<button type="button" data-bar="${x.d}" class="${(sel ? x.d === sel.d : i === g.length - 1) ? 'on' : ''}" aria-label="${day(Date.parse(`${x.d}T06:00:00Z`))}: ${tk(x.amt)}"><i style="top:${P[i][1]}%"></i></button>`).join('')}</div></div>`;
  };
  // the goals: this week, this month's higher rate, the bonus
  const goals = () => {
    const w = b.week; const m = b.month; const g = [];
    if (w && w.n) g.push([L('এই সপ্তাহ', 'This week'), w.done, w.n, w.done >= w.n ? L(`${tk(w.amt)} যোগ হয়েছে।`, `${tk(w.amt)} added.`) : L(`${day(w.end)}-এর মধ্যে আসা ${N(w.n)}টা অর্ডার পৌঁছালে ${tk(w.amt)}।${w.have > w.done ? ` ${N(w.have - w.done)}টা পথে আছে।` : ''}`, `${tk(w.amt)} when ${w.n} orders placed by ${day(w.end)} are delivered.${w.have > w.done ? ` ${w.have - w.done} on the way.` : ''}`)]);
    if (m && m.next) g.push([L('এই মাস', 'This month'), m.have, m.next.n, L(`${N(m.next.n)}টা অর্ডারের পরের অর্ডারগুলোতে কমিশন ${N(b.pct + m.next.add)}%।`, `${b.pct + m.next.add}% commission on the orders after ${m.next.n}.`)]);
    else if (m && m.add) g.push([L('এই মাস', 'This month'), m.have, m.have, L(`নতুন অর্ডারে কমিশন এখন ${N(b.pct + m.add)}%।`, `New orders now earn ${b.pct + m.add}%.`)]);
    if (b.bonus.n) g.push([L('বোনাস', 'Bonus'), b.bonus.have, b.bonus.n, `${L(`প্রতি ${N(b.bonus.n)}টা অর্ডার পৌঁছালে ${tk(b.bonus.amt)}।`, `${tk(b.bonus.amt)} for every ${b.bonus.n} delivered orders.`)}${b.bonus.got ? ` ${L(`এ পর্যন্ত ${tk(b.bonus.got)}।`, `So far: ${tk(b.bonus.got)}.`)}` : ''}`]);
    return g.length ? `<section class="card pt-goal"><h3>${L('আপনার লক্ষ্য', 'Your goals')}</h3>${g.map(([t, have, n, x]) => `<div><div class="pt-h"><b>${t}</b><span>${N(have)}/${N(n)}</span></div><div class="pt-bar" role="img" aria-label="${N(have)}/${N(n)}"><i style="width:${Math.min(100, Math.round((have / n) * 100))}%"></i></div><p>${x}</p></div>`).join('')}</section>` : '';
  };
  const boost = () => { const x = b.plan && b.plan.boost; if (!x) return ''; const on = x.from <= Date.now(); return `<section class="pt-boost">${ic('fire')}<p><b>${esc(L(x.name, x.en || 'Special days'))}: ${L(`কমিশন ${N(x.add)}% বেশি`, `${x.add}% more commission`)}</b>${on ? L(`${day(x.to - 1)} পর্যন্ত আসা অর্ডারে।`, `On orders until ${day(x.to - 1)}.`) : L(`${day(x.from)} থেকে ${day(x.to - 1)}।`, `${day(x.from)} to ${day(x.to - 1)}.`)}</p></section>`; };
  const coupon = () => { const o = (b.buys || []).filter((y) => y.gift && y.gift.amt > 0 && !y.gift.used && y.gift.until > Date.now()).sort((p, q) => p.gift.until - q.gift.until)[0]; return !o || admin ? '' : `<button type="button" class="pt-cpn" data-tab="buy">${ic('gift')}<span><b>${L(`${tk(o.gift.amt)} কুপন`, `${tk(o.gift.amt)} coupon`)}</b><small>${L(`${day(o.gift.until)}-এর মধ্যে ${tk(o.gift.need)}-এর Partner order করলে কাটা যাবে`, `Off a partner order of ${tk(o.gift.need)} by ${day(o.gift.until)}`)}</small></span>${ic('next')}</button>`; };
  const top3 = () => (b.perProduct || []).filter((p) => p.amt > 0).slice(0, 4);
  const home = () => {
    const g = view.days === 30 ? b.graph : b.graph.slice(-7);
    const sel = g.find((x) => x.d === view.sel);
    const sumOf = (k) => g.reduce((a, x) => a + x[k], 0);
    const dn = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();
    const title = sel ? `${day(Date.parse(`${sel.d}T06:00:00Z`))}: ${tk(sel.amt)} · ${L(`${N(sel.n)} অর্ডার`, `${sel.n} orders`)} · ${L(`${N(sel.clicks)} ক্লিক`, `${sel.clicks} clicks`)}` : `${tk(sumOf('amt'))} · ${L(`${N(sumOf('n'))} অর্ডার`, `${sumOf('n')} orders`)}`;
    const top = Math.max(1, ...g.map((x) => x.amt));
    const conv = b.clicks30 ? Math.min(100, Math.round((b.orders30 / b.clicks30) * 1000) / 10) : 0;
    const nw = b.news && localStorage.getItem('orbit_pt_news') !== String(b.news.at) ? L(b.news.text, b.news.en) : '';
    return `<section class="pt-hd pt-main">
      <div class="pt-who"><button type="button" class="pt-meb" data-tab="me" aria-label="${L('আমার অ্যাকাউন্ট', 'My account')}">${face(b.photo)}<span><b>${esc(b.name)}${b.check && allDone(b) ? ` ${ic('checkCircle')}` : ''}</b><small>${noText(b.no)} · ${L(`${N(b.pct)}% কমিশন`, `${b.pct}% commission`)}</small></span></button>${reload && !demo ? `<button type="button" id="ptNow" aria-label="${L('রিফ্রেশ', 'Refresh')}">${ic('refresh')}</button>` : ''}</div>
      <p class="pt-bal">${admin ? L('এখন তোলা যাবে', 'Can be withdrawn') : L('এখন তুলতে পারবেন', 'You can withdraw')}<b>${tk(b.can)}</b></p>
      ${b.coming ? `<p class="pt-come">${ic('truck')} ${L(`চলমান অর্ডার পৌঁছালে আরও ${tk(b.coming)}`, `${tk(b.coming)} more when the orders on the way are delivered`)}</p>` : ''}
      ${admin ? '' : `<button type="button" class="pt-b gold" data-out>${ic('wallet')} ${L('টাকা তুলুন', 'Withdraw')}</button>`}
      ${admin ? '' : `<div class="pt-quick">${[['tab', 'links', 'share', 'লিংক', 'Links'], ['for', '1', 'truck', 'ক্রেতার অর্ডার', 'Buyer’s order'], ['tab', 'book', 'list', 'খাতা', 'Order book'], ['tab', 'buy', 'cart', 'বই কিনুন', 'Buy books'], ['pic', '1', 'image', 'QR ও কার্ড', 'QR and card'], ['tab', 'guide', 'bulb', 'শিখুন', 'Learn']].map(([a, v, i, n, e]) => `<button type="button" data-${a}="${v}"><i>${ic(i)}</i>${L(n, e)}</button>`).join('')}</div>`}</section>
    ${nw ? `<section class="pt-news">${ic('megaphone')}<p>${esc(nw)}</p><button type="button" class="pt-x" data-nx aria-label="${L('সরান', 'Dismiss')}">${ic('close')}</button></section>` : ''}
    ${boost()}${coupon()}
    ${b.pending ? `<section class="card pt-wait"><h3>${ic('clock')} ${L('আবেদন যাচাই চলছে', 'Your application is being checked')}</h3><p>${L('অনুমোদন হলে নোটিফিকেশন পাবেন, আর আপনার কোড ও লিংক চালু হবে। এর মধ্যে নিচের ধাপগুলো শেষ করে রাখুন।', 'You get a notification when it is approved, and your code and links start. Finish the steps below in the meantime.')}</p></section>` : ''}
    ${admin ? '' : progressCard(b)}
    <section class="pt-tk"><div><small>${L('প্রোমো কোড', 'Promo code')}${b.active || b.pending ? '' : ` <em>${L('এখন বন্ধ', 'off now')}</em>`}</small><b${b.code ? '' : ' class="no"'}>${esc(b.code) || L('অনুমোদনের পর পাবেন', 'After the approval')}</b>${b.code ? `<p>${L('শিক্ষার্থী পাবে', 'Students get')}: ${esc(offer) || L('শিগগিরই ঠিক হবে', 'to be decided soon')}</p>` : ''}</div>${b.code ? `<button type="button" data-copy="code">${ic('copy')}<span>${L('কপি', 'Copy')}</span></button>` : ''}</section>
    ${goals()}
    <section class="card pt-graph"><div class="pt-h"><h3>${L('আয়ের গ্রাফ', 'Income')}</h3><span class="pt-seg">${[7, 30].map((n) => `<button type="button" data-days="${n}" aria-pressed="${(view.days || 7) === n}">${L(`${N(n)} দিন`, `${n} days`)}</button>`).join('')}</span></div>
      <p class="pt-gsum" aria-live="polite">${title}</p>
      ${area(g, sel, top)}<div class="pt-ax">${(g.length > 7 ? g.filter((x, k) => k % 7 === 1) : g).map((x, i, l) => `<small>${g.length > 7 ? day(Date.parse(`${x.d}T06:00:00Z`)) : i === l.length - 1 ? L('আজ', 'Today') : L(WD, WDE)[dn(x.d)]}</small>`).join('')}</div></section>
    <div class="pt-tiles">${[['eye', L('লিংকে ঢুকেছে', 'Link visits'), N(b.clicks30)], ['cart', L('অর্ডার করেছে', 'Ordered'), N(b.orders30)], ['target', L('প্রতি ১০০ জনে কিনেছে', 'Buyers out of 100'), b.clicks30 ? N(conv) : '–'], ['coin', L('পৌঁছানো অর্ডারে আয়', 'From delivered orders'), tk(b.earned)]].map(([i, t, v], k) => `<div class="card"><i>${ic(i)}</i><b>${v}</b><small>${t}${k < 3 ? L(', ৩০ দিনে', ', 30 days') : ''}</small></div>`).join('')}</div>
    ${top3().length ? `<section class="card pt-best"><h3>${L('কোন পণ্য বেশি আয় আনছে', 'What earns you most')}</h3>${top3().map((p, i, l) => `<div><span><b>${esc(nameOf({ id: p.id.replace(/^course:/, ''), title: p.title }))}${/-ev$/.test(p.id) ? ' (EV)' : ''}</b><em>${tk(p.amt)}</em></span><i><u style="width:${Math.max(4, Math.round((p.amt / l[0].amt) * 100))}%"></u></i><small>${L(`${N(p.qty)}টি বিক্রি`, `${p.qty} sold`)}</small></div>`).join('')}</section>` : ''}
    ${ways()}
    <section class="card pt-last"><div class="pt-h"><h3>${L('নতুন অর্ডার', 'Latest orders')}</h3>${b.rows.length > 4 ? `<button type="button" class="pt-link" data-tab="orders">${L('সব দেখুন', 'See all')}</button>` : ''}</div>${b.rows.length ? `<ul class="pt-list">${byDay(b.rows.slice(0, 4))}</ul>` : `<p class="pt-none">${L('এখনো কেউ কোড ব্যবহার করেনি। ভিডিওর বর্ণনায় লিংকটা দিন, প্রথম অর্ডার এলেই এখানে দেখাবে।', 'Nobody has used the code yet. Put your link in the video description; the first order shows up here.')}</p>`}</section>`;
  };

  const orders = () => {
    const f = view.f || 'all'; const list = b.rows.filter(FILTERS.find((x) => x[0] === f)[3]); const cnt = { all: b.orders, way: b.way, done: b.done, lost: b.lost }; const show = view.show || 20;
    return `<section class="card pt-orders"><h3>${L('কে অর্ডার করেছে', 'Who ordered')}</h3><div class="pt-tabs">${FILTERS.map(([k, n, e]) => `<button type="button" aria-pressed="${k === f}" data-f="${k}">${L(n, e)} ${N(cnt[k])}</button>`).join('')}</div>
      ${list.length ? `<ul class="pt-list">${byDay(list.slice(0, show))}</ul>${list.length > show ? `<button type="button" class="pt-b soft" data-more>${L('আরও দেখুন', 'Show more')}</button>` : ''}` : `<p class="pt-none">${L('এই তালিকায় কিছু নেই।', 'Nothing in this list.')}</p>`}
      <p class="pt-tip">${L('ক্রেতার গোপনীয়তার জন্য শুধু নামের প্রথম অংশ আর জেলা দেখানো হয়।', 'For the buyers’ privacy only a first name and a district are shown.')}</p></section>${admin ? '' : `<section class="card pt-ask2"><i>${ic('search')}</i><span><b>${L('কোনো অর্ডার বাদ পড়েছে?', 'Is an order missing?')}</b><small>${L('ক্রেতার নম্বর দিন, আমরা মিলিয়ে দেখব।', 'Give the buyer’s number and we will check.')}</small></span><button type="button" class="pt-b soft" data-claim>${L('জানান', 'Tell us')}</button>${helpList(b, 'claim')}</section>`}`;
  };

  const steps = (q) => { const at = q.st === 'check' ? 1 : 0; return `<section class="card pt-way"><div class="pt-h"><h3>${tk(q.amt)} · ${methodName(q.acct.m)}</h3><b>${L('চলছে', 'In progress')}</b></div><ol>
      <li class="ok">${L('অনুরোধ পাঠিয়েছেন', 'You sent the request')}<small>${day(q.at)}, ${clock(q.at)}</small></li>
      <li class="${at ? 'ok' : 'now'}">${L('Orbit হিসাব মেলাচ্ছে', 'Orbit is checking')}<small>${at ? day(q.seenAt) : L('সাধারণত ১ দিন লাগে', 'Usually takes a day')}</small></li>
      <li class="${at ? 'now' : ''}">${L('টাকা পাঠানো হবে', 'The money is sent')}<small>${L(`অনুরোধের ${N(b.payDays)} কর্মদিবসের মধ্যে। TrxID এখানেই দেখা যাবে।`, `Within ${b.payDays} working days of the request. The TrxID will be here.`)}</small></li></ol>${q.st === 'new' && !admin ? `<button type="button" class="pt-link" data-stop>${L('অনুরোধ তুলে নিন', 'Take the request back')}</button>` : ''}</section>`; };

  const money = () => {
    const pc = b.advance ? Math.round((b.adjusted / b.advance) * 100) : 0;
    const no = b.reqs.filter((x) => x.st === 'no').slice(0, 3);
    const months = [...new Set([...b.rows.map((r) => r.at), ...b.pays.map((p) => p.at), Date.now()].map((t) => bd(t).toISOString().slice(0, 7)))].sort().reverse().slice(0, 24);
    return `${req ? steps(req) : ''}
    <section class="pt-hd pt-main pt-cash"><p class="pt-bal">${admin ? L('এখন তোলা যাবে', 'Can be withdrawn') : L('এখন তুলতে পারবেন', 'You can withdraw')}<b>${tk(b.can)}</b></p>${admin || req ? '' : `<button type="button" class="pt-b gold" data-out>${ic('wallet')} ${L('টাকা তুলুন', 'Withdraw')}</button>`}</section>
    <section class="card pt-money"><h3>${L('কীভাবে হিসাব হলো', 'How it adds up')}</h3><div class="pt-led">
      <div><span>${b.ordersAd ? L('আপনার প্রচারে পৌঁছানো অর্ডার', 'Delivered, from your own reach') : L('পৌঁছানো অর্ডার থেকে আয়', 'From delivered orders')}</span><b>${tk(b.earned - b.earnedAd)}</b></div>
      ${b.ordersAd ? `<div><span>${L('Orbit-এর বিজ্ঞাপনে আপনার ভিডিও থেকে', 'From Orbit’s ads with your video')}</span><b>${tk(b.earnedAd)}</b></div>` : ''}
      ${b.bonus.got ? `<div><span>${L('বোনাস', 'Bonus')}</span><b>${tk(b.bonus.got)}</b></div>` : ''}${b.week && b.week.got ? `<div><span>${L('সাপ্তাহিক লক্ষ্যের বোনাস', 'Weekly goal bonus')}</span><b>${tk(b.week.got)}</b></div>` : ''}
      ${b.advance ? `<div><span>${L('অগ্রিমের সাথে সমন্বয়', 'Set against the advance')}</span><b>−${tk(b.adjusted)}</b></div>` : ''}
      ${b.paid ? `<div><span>${L('আগে পেয়েছেন', 'Paid to you')}</span><b>−${tk(b.paid)}</b></div>` : ''}
      ${req ? `<div><span>${L('এই অনুরোধে', 'In this request')}</span><b>−${tk(req.amt)}</b></div>` : ''}
      <div class="sum"><span>${L('এখন তোলা যাবে', 'Can be withdrawn')}</span><b>${tk(b.can)}</b></div></div>
      ${b.advance ? `<div class="pt-bar" role="img" aria-label="${N(pc)}%"><i style="width:${pc}%"></i></div><p>${b.advLeft ? L(`অগ্রিম ${tk(b.advance)}। আর ${tk(b.advLeft)} আয় হলে নগদ কমিশন শুরু।`, `Advance ${tk(b.advance)}. Cash commission starts after ${tk(b.advLeft)} more.`) : L(`অগ্রিম ${tk(b.advance)} পুরোটা সমন্বয় হয়ে গেছে।`, `The ${tk(b.advance)} advance is fully settled.`)}</p>` : ''}</section>
    <section class="card pt-acct"><div class="pt-h"><h3>${L('টাকা নেওয়ার নম্বর', 'Receiving account')}</h3>${admin ? '' : `<button type="button" class="pt-link" data-acct>${b.acct ? L('বদলান', 'Change') : L('যোগ করুন', 'Add')}</button>`}</div>${b.acct ? `<p><b>${esc(acctLine(admin ? b.acct : hidden(b.acct)))}</b><small>${esc(b.acct.name)}${b.acct.m === 'bank' ? ` · ${esc(b.acct.branch)} · ${L('রাউটিং', 'Routing')} ${esc(b.acct.rout)}` : ''}</small></p>` : `<p>${L('এখনো দেওয়া হয়নি।', 'Not added yet.')}</p>`}${b.lockUntil ? `<p class="pt-warn">${ic('lock')} ${L(`নম্বর বদলেছে, তাই ${day(b.lockUntil)}, ${clock(b.lockUntil)} পর্যন্ত টাকা তোলা বন্ধ।`, `The account was changed, so withdrawals are off until ${day(b.lockUntil)}, ${clock(b.lockUntil)}.`)}</p>` : ''}</section>
    ${no.length ? `<section class="card pt-no"><h3>${L('ফেরত আসা অনুরোধ', 'Returned requests')}</h3>${no.map((x) => `<p><b>${tk(x.amt)}</b> <small>${day(x.doneAt)}</small><br>${esc(x.why)}</p>`).join('')}</section>` : ''}
    <section class="card pt-pays"><h3>${L('পাওয়া টাকা', 'Payments')}</h3>${b.pays.length || b.advance ? `<ul>${b.pays.map((p) => `<li><span>${esc(p.note && !(isEn() && /[\u0980-\u09FF]/.test(p.note)) ? p.note : L('কমিশন', p.note ? `Commission · ${p.note.replace(/[^\x20-\x7E]/g, '').replace(/^[\s·]+/, '')}` : 'Commission'))}<small>${day(p.at)}</small></span><b>${tk(p.amt)}</b>${admin ? `<button type="button" class="pt-x" data-px="${esc(p.id)}" aria-label="পেমেন্ট সরান">${ic('close')}</button>` : ''}</li>`).join('')}${b.advance ? `<li><span>${L('অগ্রিম', 'Advance')}<small>${day(b.advanceAt)}</small></span><b>${tk(b.advance)}</b></li>` : ''}</ul>` : `<p class="pt-none">${L('এখনো কোনো টাকা পাঠানো হয়নি।', 'No payment yet.')}</p>`}
      ${month && !b.pending ? `<div class="pt-pdf"><select aria-label="${L('মাস', 'Month')}" id="ptMon">${months.map((m) => `<option value="${m}">${monthName(m)}</option>`).join('')}</select><button type="button" class="pt-b soft" id="ptPdf">${ic('download')} ${L('হিসাবের PDF', 'Statement PDF')}</button></div>` : ''}</section>
    <section class="card pt-rules"><button type="button" class="pt-link" data-terms>${ic('file')} ${L('চুক্তি ও হিসাবের নিয়ম', 'Agreement and rules')}</button>${b.agreed ? `<small>${L(`${day(b.agreed)} রাজি হয়েছেন`, `Accepted on ${day(b.agreed)}`)}</small>` : ''}</section>`;
  };

  const videos = () => {
    const n = b.perVideo.length + (view.extra ? 1 : 0);
    return `<section class="card pt-videos"><h3>${L('ভিডিও ধরে হিসাব', 'Video by video')}${b.videosDue ? ` <small>${L(`${N(b.videos.length)}/${N(b.videosDue)} জমা`, `${b.videos.length}/${b.videosDue} added`)}</small>` : ''}</h3><p class="pt-tip">${L('প্রতি ভিডিওর বর্ণনায় তার নিজের লিংক দিন। তাহলে কোন ভিডিও থেকে কত বিক্রি হলো জানা যাবে।', 'Put each video’s own link in its description to see what each one sells.')}</p>
      <ol>${Array.from({ length: n }, (_, i) => { const k = i + 1; const s = b.perVideo[i] || { clicks: 0, orders: 0, amt: 0 }; const v = b.videos.find((x) => x.n === k); return `<li><div class="pt-vh"><i>${N(k)}</i><span>${v ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.title || host(v.url))}</a><small>${esc(host(v.url))} · ${day(v.at)}</small>` : `<b>${L(`ভিডিও ${N(k)}`, `Video ${k}`)}</b><small>${L('ভিডিও এখনো যোগ হয়নি', 'Not added yet')}</small>`}</span>${v ? `<button type="button" class="pt-x" data-vx="${esc(v.id)}" aria-label="${L('ভিডিও সরান', 'Remove the video')}">${ic('close')}</button>` : ''}</div>
        <p class="pt-vs">${L(`${N(s.clicks)} ক্লিক · ${N(s.orders)} অর্ডার · ${tk(s.amt)}`, `${s.clicks} clicks · ${s.orders} orders · ${tk(s.amt)}`)}</p>
        <div class="pt-va"><button type="button" class="pt-b soft" data-share="${k}">${ic('share')} ${L('এই ভিডিওর লিংক', 'This video’s link')}</button>${v ? '' : `<button type="button" class="pt-b soft" data-vadd="${k}">${ic('plus')} ${L('ভিডিও যোগ', 'Add video')}</button>`}</div></li>`; }).join('')}</ol>
      ${view.extra ? '' : `<button type="button" class="pt-link" data-extra>${ic('plus')} ${L('আরেকটা ভিডিওর লিংক', 'A link for one more video')}</button>`}</section>${admin ? '' : `<section class="card pt-ask2"><i>${ic('book')}</i><span><b>${L('ভিডিওর জন্য বই চান?', 'Need a book for your video?')}</b><small>${L('হাতে নিয়ে দেখানোর জন্য নমুনা বই।', 'A sample to show in your hands.')}</small></span><button type="button" class="pt-b soft" data-sample>${L('চেয়ে নিন', 'Ask')}</button>${helpList(b, 'sample')}</section><section class="card pt-ask2"><i>${ic('image')}</i><span><b>${L('কোড আর QR সহ ছবি', 'A picture with your code and QR')}</b><small>${L('স্টোরি বা পোস্টে দিন।', 'For a story or a post.')}</small></span><button type="button" class="pt-b soft" data-pic="1">${L('তৈরি করুন', 'Make it')}</button></section>`}<div id="ptKit"></div>`;
  };

  const draw = () => {
    root.innerHTML = `<div class="pt${admin ? ' pt-in' : ''}" data-notr>
      ${demo ? `<p class="pt-demo">${L('নমুনা ড্যাশবোর্ড। নাম, অর্ডার ও টাকার অঙ্ক কাল্পনিক।', 'A sample dashboard. Names, orders and amounts are made up.')} <a href="#/partner/join">${L('পার্টনার অ্যাকাউন্ট খুলুন', 'Open a partner account')}</a></p>` : ''}
      <nav class="pt-nav" aria-label="${L('পার্টনার মেনু', 'Partner menu')}">${TABS.map(([k, i, n, e]) => `<button type="button" data-tab="${k}" ${k === view.tab ? 'aria-current="page"' : ''}>${ic(i)}<span>${L(n, e)}</span>${bdg[k] ? '<em></em>' : ''}</button>`).join('')}</nav>
      <div class="pt-page p-${view.tab}">${{ home, links: () => '<div class="spinner"></div>', orders, money, videos, me: () => `<button type="button" class="pt-link pt-back" data-tab="home">${ic('back')} ${L('হোমে ফিরুন', 'Back to home')}</button>${accountPage(b, { admin })}`, guide: () => '', income: () => '', buy: () => '<div class="spinner"></div>', book: () => '<div class="spinner"></div>' }[view.tab]()}</div></div>`;
    wire();
  };
  const later = () => toast(L('অনুমোদনের পর এটা চালু হবে', 'This opens after the approval'));
  const share = (n0, item = null) => {
    if (b.pending) { later(); return; }
    let n = n0; const o = offerText(b.offer);
    const url = () => (item ? item.url.replace(/([?&]c=[A-Z0-9-]+)/, `$1${n ? `&vd=${n}` : ''}`) : linkOf(b.code, n));
    const text = () => (item ? L(`${item.name ? `${item.name}: ` : ''}${url()}\nঅর্ডারের সময় আমার প্রোমো কোড ${b.code} দিও${o ? `, পাবে ${o}` : ''}।`, `${item.name ? `${item.name}: ` : ''}${url()}\nUse my promo code ${b.code} on the order${o ? ` and get ${o}` : ''}.`) : shareText(b, n));
    const md = modal(`<div class="pt pt-in" data-notr><h2>${n0 ? L(`ভিডিও ${N(n0)}-এর লিংক`, `Link for video ${n0}`) : item && item.name ? esc(item.name) : L('আপনার লিংক', 'Your link')}</h2><p class="pt-url"></p><p class="pt-tip">${L('এই লিংকে ঢুকে ৭ দিনের মধ্যে একই ফোনে অর্ডার করলে, কোড না দিলেও কমিশন আপনার।', 'Whoever opens this link and orders within 7 days on the same phone counts for you, even without the code.')}</p>
      ${n0 || !b.perVideo.length ? '' : `<label class="pt-for">${L('কোথায় দেবেন', 'Where will it go')}<select>${[`<option value="0">${L('পেজ, পোস্ট বা মেসেজে', 'Page, post or message')}</option>`, ...b.perVideo.map((v) => `<option value="${v.n}">${L(`ভিডিও ${N(v.n)}-এর বর্ণনা বা কমেন্টে`, `Under video ${v.n}`)}</option>`)].join('')}</select></label>`}
      <div class="pt-sh"><button type="button" class="pt-b navy" data-k="l">${ic('copy')} ${L('লিংক কপি', 'Copy link')}</button><button type="button" class="pt-b soft" data-k="t">${ic('copy')} ${L('লেখাসহ কপি', 'Copy with text')}</button><a class="pt-b soft" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a></div></div>`);
    const paint = () => { $('.pt-url', md.el).textContent = url(); $('.pt-sh a', md.el).href = `https://wa.me/?text=${encodeURIComponent(text())}`; };
    if ($('.pt-for select', md.el)) $('.pt-for select', md.el).onchange = (e) => { n = Number(e.target.value); paint(); };
    $('[data-k=l]', md.el).onclick = () => copy(url(), L('লিংক কপি হয়েছে', 'Link copied'));
    $('[data-k=t]', md.el).onclick = () => copy(text(), L('কপি হয়েছে', 'Copied'));
    paint();
  };
  const terms = () => {
    if (b.pending) { later(); return; }
    const md = modal(`<div class="pt pt-in" data-notr><h2>${L('পার্টনার চুক্তি', 'Partner agreement')}</h2><ol class="pt-terms">${termsList(b).map((x) => `<li>${x}</li>`).join('')}</ol>${b.agreed ? `<p class="pt-tip">${L(`${day(b.agreed)} রাজি হয়েছেন`, `Accepted on ${day(b.agreed)}`)}</p>` : admin ? `<p class="pt-tip">এখনো রাজি হননি।</p>` : `<button type="button" class="pt-b navy" id="ptYes">${L('পড়েছি, রাজি', 'I have read it and agree')}</button>`}</div>`);
    const y = $('#ptYes', md.el); if (y) y.onclick = once(y, async () => { if (await run({ do: 'promoAgree', key: b.terms }, L('চুক্তি সেভ হয়েছে', 'Agreement saved'))) md.close(); });
  };
  const addVideo = (n) => {
    if (b.pending) { later(); return; }
    const md = modal(`<form class="pt pt-in pt-form" data-notr><h2>${L(`ভিডিও ${N(n)} যোগ করুন`, `Add video ${n}`)}</h2><label>${L('ভিডিওর লিংক', 'Link of the video')}<input name="url" type="url" inputmode="url" placeholder="https://" required></label><label>${L('নাম (ঐচ্ছিক)', 'Name (optional)')}<input name="title" maxlength="80"></label><button class="pt-b navy">${L('যোগ করুন', 'Add')}</button></form>`);
    const f = $('form', md.el);
    f.onsubmit = async (e) => { e.preventDefault(); const go = $('button', f); if (go.disabled) return; go.disabled = true; if (await run({ do: 'promoVideo', n, url: f.elements.url.value.trim(), title: f.elements.title.value.trim() })) { view.extra = false; md.close(); } go.disabled = false; };
  };
  // the receiving account's fields; get() reads them
  const acctFields = (a, m) => `<div class="pt-ms">${Object.keys(METHOD).map((k) => `<button type="button" data-m="${k}" aria-pressed="${k === m}">${methodName(k)}</button>`).join('')}</div>
      <label>${L('অ্যাকাউন্ট যার নামে', 'Account holder’s name')}<input name="name" maxlength="60" autocomplete="off" value="${esc(a.name || '')}"></label>
      ${m === 'bank' ? `<div class="pt-2"><label>${L('ব্যাংকের নাম', 'Bank')}<input name="bank" maxlength="60" value="${esc(a.bank || '')}"></label><label>${L('শাখা', 'Branch')}<input name="branch" maxlength="60" value="${esc(a.branch || '')}"></label></div><label>${L('অ্যাকাউন্ট নম্বর', 'Account number')}<input name="no" inputmode="numeric" maxlength="24" autocomplete="off" value="${a.m === 'bank' ? esc(a.no || '') : ''}"></label><label>${L('রাউটিং নম্বর (৯ অঙ্ক, চেকের পাতায় আছে)', 'Routing number (9 digits, on your cheque)')}<input name="rout" inputmode="numeric" maxlength="9" value="${esc(a.rout || '')}"></label>`
    : `<label>${L(`${methodName(m)} নম্বর`, `${methodName(m)} number`)}<input name="no" type="tel" inputmode="tel" maxlength="14" autocomplete="off" placeholder="01XXXXXXXXX" value="${a.m === m ? esc(a.no || '') : ''}"></label><div class="pt-lab">${L('নম্বরের ধরন', 'Type')}<span class="pt-seg big">${['Personal', 'Agent'].map((t) => `<button type="button" data-ty="${t}" aria-pressed="${(a.type || 'Personal') === t}">${t}</button>`).join('')}</span></div>`}
      <label>${L('যোগাযোগের মোবাইল', 'Mobile number to reach you')}<input name="phone" type="tel" inputmode="tel" maxlength="14" value="${esc(a.phone || '')}"></label>`;
  const acctForm = (then) => {
    const md = modal(`<form class="pt pt-in pt-form" data-notr novalidate><h2>${L('টাকা কোথায় নেবেন', 'Where to receive the money')}</h2>${b.acct ? `<p class="pt-warn">${ic('lock')} ${L('নম্বর বদলালে নিরাপত্তার জন্য ২৪ ঘণ্টা টাকা তোলা বন্ধ থাকবে।', 'For safety, withdrawals stop for 24 hours after a change.')}</p>` : ''}<div id="ptAF"></div><p class="pt-tip">${L('PIN বা OTP কখনো দেবেন না, আমরা চাই না।', 'Never share a PIN or OTP. We do not ask for one.')}</p><button class="pt-b navy">${L('সেভ করুন', 'Save')}</button></form>`);
    const f = $('form', md.el); let a = { ...(b.acct || {}) }; let m = a.m || 'bkash';
    const read = () => { for (const k of ['name', 'bank', 'branch', 'no', 'rout', 'phone']) if (f.elements[k]) a[k] = f.elements[k].value.trim(); };
    const paint = () => { $('#ptAF', f).innerHTML = acctFields(a, m); $$('[data-m]', f).forEach((x) => x.onclick = () => { read(); m = x.dataset.m; paint(); }); $$('[data-ty]', f).forEach((x) => x.onclick = () => { read(); a = { ...a, type: x.dataset.ty }; $$('[data-ty]', f).forEach((y) => y.setAttribute('aria-pressed', y === x)); }); };
    paint();
    f.onsubmit = async (e) => {
      e.preventDefault(); const go = $('button.navy', f); if (go.disabled) return; go.disabled = true; read();
      const r = await run({ do: 'promoAcct', acct: { ...a, m, type: a.type || 'Personal' } }, ''); go.disabled = false;
      if (!r) return;
      md.close(); toast(r.changed ? L('নম্বর বদলেছে। ২৪ ঘণ্টা পর টাকা তুলতে পারবেন।', 'Account changed. You can withdraw after 24 hours.') : L('নম্বর সেভ হয়েছে', 'Account saved'), 'ok');
      if (then && !r.changed) then();
    };
  };
  const out = () => {
    if (b.pending) { later(); return; }
    if (demo) { /* the sample shows the form too */ } else if (!allDone(b)) { view.tab = 'me'; draw(); window.scrollTo(0, 0); toast(L('আগে অ্যাকাউন্টের সব ধাপ শেষ করুন', 'Finish every step of your account first')); return; } else if (req) { view.tab = 'money'; draw(); return toast(L('আগের অনুরোধটা এখনো চলছে', 'Your last request is still in progress')); }
    if (b.lockUntil) return toast(L(`${day(b.lockUntil)}, ${clock(b.lockUntil)}-এর পর টাকা তুলতে পারবেন`, `You can withdraw after ${day(b.lockUntil)}, ${clock(b.lockUntil)}`), 'bad');
    if (b.can < b.minOut) return toast(L(`কমপক্ষে ${tk(b.minOut)} জমা হলে তুলতে পারবেন`, `You can withdraw once you have ${tk(b.minOut)}`));
    const md = modal(`<form class="pt pt-in pt-form pt-out" data-notr novalidate><h2>${L('টাকা তুলুন', 'Withdraw')}</h2><label class="pt-amt">${L('কত টাকা তুলবেন', 'How much')}<span>৳<input name="amt" inputmode="numeric" maxlength="7" value="${b.can}"></span></label><p class="pt-tip">${L(`তোলা যাবে ${tk(b.can)} · কমপক্ষে ${tk(b.minOut)}`, `Up to ${tk(b.can)} · at least ${tk(b.minOut)}`)}</p>
      <div class="pt-to"><span><small>${L('যেখানে যাবে', 'Goes to')}</small><b>${esc(acctLine(b.acct))}</b><small>${esc(b.acct.name)}</small></span><button type="button" class="pt-link" data-acct2>${L('বদলান', 'Change')}</button></div>
      <p>${L(`${N(b.payDays)} কর্মদিবসের মধ্যে টাকা পাবেন।`, `You get the money within ${b.payDays} working days.`)}</p><button class="pt-b navy">${L('অনুরোধ পাঠান', 'Send request')}</button></form>`);
    const f = $('form', md.el);
    $('[data-acct2]', f).onclick = () => { md.close(); acctForm(); };
    f.onsubmit = async (e) => {
      e.preventDefault(); const amt = Number(ascii(f.elements.amt.value).replace(/\D/g, '')) || 0; const go = $('button.navy', f); if (go.disabled) return;
      if (amt < b.minOut || amt > b.can) return toast(L(`${tk(b.minOut)} থেকে ${tk(b.can)}-এর মধ্যে লিখুন`, `Write between ${tk(b.minOut)} and ${tk(b.can)}`), 'bad');
      go.disabled = true; view.tab = 'money';
      if (await run({ do: 'promoOut', amt }, L('অনুরোধ পাঠানো হয়েছে', 'Request sent'))) md.close();
      go.disabled = false;
    };
  };

  // one step of the account, from the home tab or the account page
  const step = async (k) => {
    if (k === 'photo') photoForm(b, run); else if (k === 'info') infoForm(b, run); else if (k === 'acct') acctForm(); else if (k === 'agree') terms();
    else if (k === 'guide') { view.tab = 'guide'; view.gi = 0; draw(); window.scrollTo(0, 0); }
    else if (demo) act({}); else try { if (await phoneCheck(S, b)) { toast(L('নম্বর যাচাই হয়েছে', 'Number checked'), 'ok'); reload(); } } catch (e) { toast(e.message, 'bad'); }
  };
  function wire() {
    const on = (q, fn) => $$(q, root).forEach((x) => { x.onclick = () => fn(x); });
    on('[data-tab]', (x) => { view.tab = x.dataset.tab; view.show = 0; draw(); if (!admin) window.scrollTo(0, 0); });
    on('[data-days]', (x) => { view.days = Number(x.dataset.days); view.sel = ''; draw(); });
    on('[data-bar]', (x) => { view.sel = view.sel === x.dataset.bar ? '' : x.dataset.bar; draw(); });
    on('[data-f]', (x) => { view.f = x.dataset.f; view.show = 0; draw(); });
    on('[data-more]', () => { view.show = (view.show || 20) + 40; draw(); });
    on('[data-copy]', () => copy(b.code, L('কোড কপি হয়েছে', 'Code copied')));
    on('[data-ord]', (x) => orderSheet(b.rows[Number(x.dataset.ord)], { admin, act }));
    on('[data-nx]', () => { localStorage.setItem('orbit_pt_news', String(b.news.at)); draw(); });
    on('[data-claim]', () => (b.pending ? later() : claimForm(run))); on('[data-sample]', () => (b.pending ? later() : sampleForm(b, run)));
    on('[data-pic]', () => (b.pending ? later() : posterWin(b, linkOf(b.code), offer)));
    on('[data-for]', () => (b.pending ? later() : forForm(b, { S, run })));
    on('[data-step]', (x) => step(x.dataset.step));
    if (view.tab === 'guide') import('./partner-guide.js').then((m) => m.drawGuide($('.pt-page', root), { view, pct: b.pct, adPct: b.adPct, done: b.check.guide || demo, onBack: () => { view.tab = 'me'; draw(); window.scrollTo(0, 0); }, onDone: async () => { view.tab = 'me'; const r = await run({ do: 'promoMe', guide: true }, L('শেখা শেষ, ধাপ সম্পূর্ণ', 'Lessons finished')); if (!r) view.tab = 'guide'; return r; } }));
    const turn = (t) => { view.tab = t; draw(); window.scrollTo(0, 0); };
    if (view.tab === 'income') import('./partner-income.js').then((m) => m.drawIncome($('.pt-page', root), { b, view: view.inc || (view.inc = {}), onBack: () => turn('home'), onBuy: () => turn('buy') }));
    if (view.tab === 'book') drawBook($('.pt-page', root), { S, b, run, demo, later, toBuy: (q) => { if (q) view.bq = q; turn(q ? 'buy' : 'home'); } });
    if (view.tab === 'buy') { const pg = $('.pt-page', root); import('./partner-buy.js').then((m) => m.drawBuy(pg, { S, b, view, run, later })).then(() => { const x = $('[data-tab=home]', pg); if (x) x.onclick = () => turn('home'); }); }
    on('[data-share]', (x) => share(Number(x.dataset.share)));
    on('[data-terms]', terms); on('[data-acct]', () => acctForm()); on('[data-out]', out);
    on('[data-extra]', () => { view.extra = true; draw(); });
    on('[data-vadd]', (x) => addVideo(Number(x.dataset.vadd)));
    on('[data-vx]', async (x) => { if (await confirmBox(L('ভিডিওটা তালিকা থেকে সরাবেন?', 'Take this video off the list?'), L('সরান', 'Remove'), L('না', 'No'))) run({ do: 'promoVideo', remove: x.dataset.vx }); });
    on('[data-px]', async (x) => { if (await confirmBox('এই পেমেন্টের হিসাব মুছবেন? টাকার অঙ্ক আবার পাওনায় ফিরে যাবে।', 'মুছুন')) run({ do: 'promoPayDel', id: x.dataset.px }); });
    on('[data-stop]', async () => { if (await confirmBox(L('টাকার অনুরোধটা তুলে নেবেন?', 'Take the request back?'), L('তুলে নিন', 'Take back'), L('না', 'No'))) run({ do: 'promoOutStop' }); });
    if ($('#ptNow', root)) $('#ptNow', root).onclick = once($('#ptNow', root), reload);
    const p = $('#ptPdf', root);
    if (p) p.onclick = once(p, async () => { try { const m = $('#ptMon', root).value; const [x, d] = await Promise.all([import('./partner-pdf.js'), month(m)]); await x.savePdf(d); } catch (e) { toast(e.message, 'bad'); } });
    if (view.tab === 'links') { const pg = $('.pt-page', root); import('./partner-products.js').then((k) => k.drawProducts(pg, { S, b, view, share })).catch(() => { pg.textContent = L('পাতাটা আনা গেল না, আবার চেষ্টা করুন।', 'Could not load, try again.'); }); }
    const kit = $('#ptKit', root); if (kit) import('./partner-kit.js').then((k) => k.drawKit(kit, b.code ? b : { ...b, code: L('[আপনার কোড]', '[your code]') }, copy)).catch(() => { /* the rest of the page works without it */ });
  }
  draw();
}

// the agreement in plain words, with this partner's own numbers
function termsList(b) {
  const t = b.terms; const what = t.course ? L('Orbit Academy-র বই ও কোর্সের', 'Orbit Academy’s books and courses') : L('Orbit Academy-র বইয়ের', 'Orbit Academy’s books');
  return [
    L(`আপনার প্রোমো কোডে বা লিংকে বিক্রি হওয়া ${what} দামের ওপর <b>${N(t.pct)}% কমিশন</b>। ডেলিভারি চার্জ আর কোডের ছাড় এর মধ্যে পড়ে না।`, `You earn a <b>${t.pct}% commission</b> on the price of ${what} sold with your promo code or link, not counting the delivery charge or the code’s discount.`),
    L('কেউ আপনার লিংকে ঢুকে <b>৭ দিনের মধ্যে</b> একই ফোন ও ব্রাউজার থেকে অর্ডার করলে, কোড না দিলেও কমিশন আপনার। এর মধ্যে সে অন্য পার্টনারের লিংকে ঢুকলে শেষ লিংকটা ধরা হয়।', 'When someone opens your link and orders <b>within 7 days</b> from the same phone and browser, the commission is yours even without the code. If they open another partner’s link in between, the last link counts.'),
    L('<b>প্রোমো কোড সবার আগে।</b> অর্ডারে যার কোড, কমিশন তার; ক্রেতা অন্য কারও লিংকে ঢুকে থাকলেও।', '<b>The promo code comes first.</b> The commission goes to the partner whose code is on the order, even if the buyer came by someone else’s link.'),
    L(`Orbit Academy নিজের পেজ থেকে <b>আপনার ভিডিও দিয়ে</b> বিজ্ঞাপন চালালে, সেই বিজ্ঞাপন থেকে আসা অর্ডারে কমিশন <b>${N(t.ad)}%</b>। Orbit-এর অন্য কোনো বিজ্ঞাপন থেকে আসা অর্ডার আপনার হিসাবে আসে না, তবে ক্রেতা আপনার কোড দিলে ${N(t.pct)}%।`, `When Orbit Academy runs an ad <b>with your video</b> from its own page, orders from that ad earn <b>${t.ad}%</b>. Orders from Orbit’s other ads are not yours, unless the buyer uses your code: then ${t.pct}%.`),
    L(`${t.course ? 'বই পৌঁছালে, আর কোর্সের টাকা জমা হলেই' : 'অর্ডার পৌঁছালে'} কমিশন আয়ে যোগ হয়। বাতিল বা ফেরত অর্ডারে কমিশন নেই; পরে ফেরত এলে সেটা আয় থেকে বাদ যায়।`, `The commission is added when the ${t.course ? 'books are delivered, or as soon as a course is paid' : 'order is delivered'}. Cancelled or returned orders earn nothing; a later return is taken off.`),
    t.videos ? L(`আপনি <b>${N(t.videos)}টি ভিডিও</b> তৈরি করবেন${t.advance ? `, আর অগ্রিম পাবেন <b>${tk(t.advance)}</b>। কমিশন আগে এই অগ্রিমের সাথে সমন্বয় হবে, তারপর নগদ।` : '।'}`, `You make <b>${t.videos} videos</b>${t.advance ? ` and receive an advance of <b>${tk(t.advance)}</b>. Your commission first settles the advance, then it is paid in cash.` : '.'}`) : '',
    t.n && t.amt ? L(`আপনার প্রচারে আসা প্রতি <b>${N(t.n)}টি অর্ডার</b> পৌঁছালে <b>${tk(t.amt)} বোনাস</b>। Orbit-এর বিজ্ঞাপনের অর্ডার এতে গোনা হয় না।`, `A <b>${tk(t.amt)} bonus</b> for every <b>${t.n} delivered orders</b> you bring. Orders from Orbit’s ads are not counted here.`) : '',
    L(`কমপক্ষে ${tk(b.minOut)} হলে টাকা তোলা যায়। অনুরোধের ${N(b.payDays)} কর্মদিবসের মধ্যে টাকা পাঠানো হয়।`, `You can withdraw from ${tk(b.minOut)}. The money is sent within ${b.payDays} working days of your request.`),
    L('টাকা তোলার আগে অ্যাকাউন্টের সব ধাপ শেষ করতে হয়: ছবি, তথ্য, টাকা নেওয়ার নম্বর, কাজের নিয়ম শেখা আর এই চুক্তি।', 'Before a withdrawal every step of the account must be finished: photo, details, receiving account, the lessons and this agreement.'),
    L('নিজের মোবাইল নম্বরের অর্ডার বা ভুয়া অর্ডারে কমিশন নেই।', 'Orders from your own number and fake orders earn nothing.'),
    L('ভিডিওতে এটা যে পার্টনারশিপ, তা জানাবেন। বই নিয়ে শুধু সত্যি কথা বলবেন, নম্বর বা চান্সের নিশ্চয়তা দেবেন না।', 'Say in the video that it is a partnership. Say only what is true about the books, and never promise marks or admission.'),
    b.plan && b.plan.steps.length ? L(`এক মাসে ${b.plan.steps.map((s) => `<b>${N(s.n)}টার</b> পরের অর্ডারে কমিশন <b>${N(t.pct + s.add)}%</b>`).join(', ')}। বাতিল অর্ডার আর Orbit-এর বিজ্ঞাপনের অর্ডার এতে গোনা হয় না।`, `In a month, orders ${b.plan.steps.map((s) => `after the <b>${s.n}th</b> earn <b>${t.pct + s.add}%</b>`).join(', ')}. Cancelled orders and orders from Orbit’s ads are not counted.`) : '',
    b.plan && b.plan.week.n ? L(`শনি থেকে শুক্রবারের মধ্যে আসা <b>${N(b.plan.week.n)}টা অর্ডার</b> পৌঁছালে সেই সপ্তাহের জন্য <b>${tk(b.plan.week.amt)}</b>।`, `<b>${tk(b.plan.week.amt)}</b> for a week, Saturday to Friday, when <b>${b.plan.week.n} orders</b> placed in it are delivered.`) : '',
    L('ক্রেতার হয়ে অর্ডার দেওয়ার আগে তাঁর সম্মতি নেবেন। সেই অর্ডারেও একই কমিশন।', 'Get the buyer’s consent before you order for them. Such an order earns the same commission.'),
    b.plan && b.plan.back.pct ? L(`Partner order পৌঁছানোর <b>${N(b.plan.back.days)} দিনের</b> মধ্যে সর্বোচ্চ <b>${N(b.plan.back.pct)}%</b> অবিক্রীত, অক্ষত বই ফেরত দেওয়া যায়। ফেরতের কুরিয়ার খরচ আপনার; যে দামে কিনেছেন সেই টাকা ফেরত পাবেন, কুপনের অংশ বাদে।`, `Within <b>${b.plan.back.days} days</b> of delivery, up to <b>${b.plan.back.pct}%</b> of a partner order can come back if unsold and unharmed. You pay the courier; you get back what you paid, less the coupon’s share.`) : '',
    b.plan && b.plan.next.on ? L(`ছোট অর্ডারে যতটা কম ছাড় পেয়েছেন, সেটা পরের Partner order-এর কুপন হয়, মেয়াদ টাকা দেওয়ার দিন থেকে <b>${N(b.plan.next.days)} দিন</b>। কুপনের টাকা নগদে তোলা যায় না।`, `The discount a smaller order missed becomes a coupon for your next partner order, good for <b>${b.plan.next.days} days</b> from the payment. It is not paid in cash.`) : '',
    L('নিজে বিক্রি করার জন্য কম দামে বই কিনলে (Partner order) সেই বইয়ে আলাদা কমিশন নেই, লাভ আপনার। বইয়ের গায়ের দামের চেয়ে বেশি নেবেন না।', 'Books you buy at a lower price to sell yourself (a partner order) earn no commission; the profit is yours. Do not charge more than the price printed on the book.'),
    L('কমিশনের হার বা শর্ত বদলালে আগে জানানো হবে, আর নতুন হার শুধু নতুন অর্ডারে লাগবে।', 'You are told before a rate or term changes, and a new rate counts for new orders only.'),
  ].filter(Boolean);
}

// the sample: made-up buyers, sums worked out the same way as the real ones
function sample() {
  const H = 3600000; const now = Date.now();
  const T = { m: ['HM কম্বাইন্ড বুক: ১ম ও ২য় পত্র মূল বই', 1499], a: ['HM কম্বাইন্ড বুক: মূল বই + সমাধান (৪টি বই)', 2499] };
  const NM = L('তানভীর,ঢাকা|নুসরাত,চট্টগ্রাম|সাদিয়া,কুমিল্লা|রাফি,রাজশাহী|মেহেদী,বগুড়া|আরিফ,সিলেট|জান্নাত,খুলনা|ফাহিম,ঢাকা|তাসনিম,ময়মনসিংহ|ইমরান,রংপুর|সুমাইয়া,গাজীপুর|নাঈম,যশোর|মাহি,ঢাকা', 'Tanvir,Dhaka|Nusrat,Chattogram|Sadia,Cumilla|Rafi,Rajshahi|Mehedi,Bogura|Arif,Sylhet|Jannat,Khulna|Fahim,Dhaka|Tasnim,Mymensingh|Imran,Rangpur|Sumaiya,Gazipur|Nayeem,Jashore|Mahi,Dhaka').split('|').map((x) => x.split(','));
  const rows = Array.from({ length: 46 }, (_, i) => { const [who, area] = NM[i % NM.length]; const k = i % 4 === 2 ? 'm' : 'a'; const st = i < 2 ? 'new' : i < 5 ? 'sent' : i % 17 === 9 ? 'lost' : 'done'; return { at: now - (2 + i * 13 + (i % 5) * 3) * H, who, area, title: T[k][0], items: [{ id: k === 'm' ? 'set-main-bv' : 'set-all-bv', title: T[k][0], qty: 1, price: T[k][1] }], base: T[k][1], pct: 8, amt: Math.floor(T[k][1] * 0.08), st, v: (i % 3) + 1, by: i % 3 ? 'code' : 'link', ...(i % 9 === 4 ? { ad: true, pct: 1, amt: Math.floor(T[k][1] * 0.01) } : {}) }; });
  const add = (...s) => rows.filter((r) => s.includes(r.st)).reduce((a, r) => a + r.amt, 0); const cnt = (...s) => rows.filter((r) => s.includes(r.st)).length;
  const live = rows.filter((r) => r.st !== 'lost'); const earned = add('done'); const advance = 3000; const paid = 1500;
  const graph = Array.from({ length: 30 }, (_, i) => { const d = bd(now - (29 - i) * 24 * H).toISOString().slice(0, 10); const l = live.filter((r) => bd(r.at).toISOString().startsWith(d)); return { d, amt: l.reduce((a, r) => a + r.amt, 0), n: l.length, clicks: 21 + ((i * 7) % 19) }; });
  const acct = { m: 'bkash', name: L('আপনার নাম', 'Your name'), no: '01XXXXXX000', type: 'Personal', phone: '' };
  const due = Math.max(0, earned - advance - paid);
  return { ok: true, name: L('আপনার চ্যানেল', 'Your channel'), page: '', code: 'YOURNAME', active: true, pct: 8, course: true, offer: { kind: 'pct', value: 0, max: 0, gift: 'আপনার স্টিকার', giftEn: 'your sticker' }, videosDue: 3,
    videos: [{ id: '1', n: 1, url: 'https://www.youtube.com/', title: L('ছয় বইয়ের অঙ্ক এক বইয়ে', 'Six books in one'), at: now - 480 * H }, { id: '2', n: 2, url: 'https://www.facebook.com/', title: L('কম্বাইন্ড বুকের ভেতরটা দেখুন', 'Inside the Combined Book'), at: now - 260 * H }],
    perVideo: [1, 2, 3].map((n) => { const l = live.filter((r) => r.v === n); return { n, clicks: [412, 266, 91][n - 1], orders: l.length, amt: l.reduce((a, r) => a + r.amt, 0) }; }),
    pays: [{ id: 'a', amt: paid, note: L('বিকাশ', 'bKash'), at: now - 200 * H }], advanceAt: now - 600 * H, orders: rows.length, way: cnt('new', 'sent'), done: cnt('done'), lost: cnt('lost'),
    earned, earnedAd: rows.filter((r) => r.ad && r.st === 'done').reduce((a, r) => a + r.amt, 0), ordersAd: rows.filter((r) => r.ad).length, week: { got: 0, n: 5, amt: 100, have: 4, done: 2, end: now + 3 * 24 * H }, month: { have: 22, add: 0, next: { n: 50, add: 1 } }, plan: { steps: [{ n: 50, add: 1 }, { n: 100, add: 2 }], week: { n: 5, amt: 100 }, back: { days: 30, pct: 20 }, next: { on: true, days: 30, min: 10000 }, boost: null }, bonus: { got: 0, n: 50, amt: 1000, have: rows.filter((r) => r.st === 'done' && !r.ad).length }, coming: add('new', 'sent'), advance, adjusted: Math.min(advance, earned), advLeft: Math.max(0, advance - earned), paid, due, can: due, minOut: 500, payDays: 3,
    graph, clicks30: graph.reduce((a, x) => a + x.clicks, 0), orders30: rows.filter((r) => !r.ad).length, acct, lockUntil: 0, reqs: [], terms: { pct: 8, ad: 1, course: true, advance, videos: 3, n: 50, amt: 1000 }, agreed: now - 600 * H,
    no: 1024, photo: '', ch: '', phone: '01XXXXXXXXX', info: null, check: { photo: true, info: true, phone: true, acct: true, guide: true, agree: true },
buy: { at: [10000, 50000, 100000], pct: [20, 25, 30], own: {} }, buys: [], helps: [], news: null, perProduct: [['set-all-bv', 'a'], ['set-main-bv', 'm']].map(([id, k]) => { const l = live.filter((r) => r.title === T[k][0]); return { id, title: T[k][0], qty: l.length, amt: l.reduce((a, r) => a + r.amt, 0) }; }), rows };
}
