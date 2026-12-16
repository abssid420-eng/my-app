// Admin dashboard: "আজকের কাজ" — everything waiting for someone, on one card; and the list of orders
// started but not finished.
import { $, $$, esc, toBn, ic, once, toast, fmtDate } from './ui.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const DAY = 86400000;

export async function renderToday(el, S, can) {
  if (!el) return;
  const soft = (p) => p.catch(() => []);
  const none = Promise.resolve([]);
  const [guests, mine, leads, tops, tickets, reports, prods, cfg, sms] = await Promise.all([
    can('shop') || can('pack') ? soft(S.list('guestOrders')) : none,
    can('shop') || can('pack') ? soft(S.list('orders')) : none,
    can('shop') ? soft(S.list('leads')) : none,
    can('money') ? soft(S.allTopups()) : none,
    can('tickets') ? soft(S.allTickets()) : none,
    can('reports') ? soft(S.allReports()) : none,
    can('shop') ? soft(S.list('products')) : none,
    S.getAppSettings().catch(() => ({})),
    can('money') && S.smsKeys ? S.smsKeys({}).catch(() => null) : none, // owner only
  ]);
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
    [call, 'phone', 'ফোন করে অর্ডার নিশ্চিত করুন', 'shop'],
    [pack, 'book', 'প্যাক করে কুরিয়ারে দিন', 'shop'],
    [recharge, 'card', 'রিচার্জ যাচাই করুন', 'money'],
    [help, 'ticket', 'ছাত্রের প্রশ্নের উত্তর দিন', 'tickets'],
    [wrong, 'alert', 'ভুলের রিপোর্ট দেখুন', 'reports'],
    [low, 'alert', 'বইয়ের স্টক কমে গেছে', 'shop'],
    [onWay, 'send', 'কুরিয়ারে আছে', 'shop'],
  ].filter(([n]) => n > 0);
  if (smsLeft != null && smsLeft < 40) rows.unshift([smsLeft, 'alert', 'SMS ব্যালেন্স কম, রিচার্জ করুন (বাকি SMS)', 'money']);
  el.innerHTML = `<div class="card"><h3>${ic('check')} আজকের কাজ</h3>${rows.length || open.length ? rows.map(([n, i, t, tab]) => `<button type="button" class="guide-row" data-go="${tab}">${ic(i)}<span class="grow"><b>${t}</b></span><span class="chip">${toBn(n)}</span></button>`).join('') : '<p class="muted small">এখন কোনো কাজ বাকি নেই।</p>'}
    ${open.length ? `<h4 style="margin:12px 0 4px">অর্ডার শেষ করেনি (${toBn(open.length)})</h4>${open.slice(0, 8).map((l) => `<div class="row-between qrow"><span><b>${esc(l.name)}</b> · ${esc(l.phone)}<br><span class="small muted">${esc(l.title || '')}${l.value ? ` · ${fmtTk(l.value)}` : ''} · ${fmtDate(l.at)}</span></span><span class="row"><a class="btn small ghost" href="tel:${esc(l.phone)}">${ic('phone')}</a><a class="btn small ghost" target="_blank" rel="noopener" href="https://wa.me/88${esc(l.phone)}?text=${encodeURIComponent(`আসসালামু আলাইকুম ${l.name}, Orbit Academy থেকে বলছি। আপনি "${l.title}" অর্ডার করতে গিয়েছিলেন — কোনো সাহায্য লাগবে?`)}">WhatsApp</a><button type="button" class="btn small ghost" data-ld="${esc(l.phone)}">${ic('check')}</button></span></div>`).join('')}` : ''}</div>`;
  $$('[data-go]', el).forEach((b) => b.onclick = () => { const s = $(`.side button[data-t="${b.dataset.go}"]`); if (s) s.click(); });
  $$('[data-ld]', el).forEach((b) => b.onclick = once(b, async () => {
    try { await S.setOne('leads', b.dataset.ld, { done: true }); toast('তালিকা থেকে সরানো হলো', 'ok'); renderToday(el, S, can); } catch (e) { toast(e.message, 'bad'); }
  }));
}
