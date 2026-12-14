// Admin: the whole money book in one place.
// - Every taka in and out: typed by hand (with a photo of the receipt), plus what the website brings
//   in by itself (recharges, delivered cash-on-delivery orders) and what was spent on stock
// - Accounts (cash, bKash, Nagad, bank) with balances and moves between them
// - Dues: who owes us and whom we owe, paid in parts
// - Monthly repeats (rent, salary), budgets, profit-and-loss reports, print and Excel
// ledger/{id} = { t: 'in'|'out'|'move', amt, cat, acc, to, party, note, at, by, img, due }
import { $, $$, esc, toBn, toast, modal, confirmBox, ic, once, fmtDate, compressImage } from './ui.js';

const tk = (n) => `${n < 0 ? '−' : ''}৳${toBn(Math.abs(Math.round(n || 0)).toLocaleString('en-IN'))}`;
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const mk = (t) => dk(t).slice(0, 7);
const noon = (s) => new Date(`${s}T12:00:00`).getTime();
const MONTHS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const mName = (m) => `${MONTHS[+m.slice(5) - 1]} ${toBn(m.slice(2, 4))}`;
const uid = () => Math.random().toString(36).slice(2, 8);

const DEFAULTS = {
  inCats: ['বই বিক্রি (অনলাইন)', 'রিচার্জ / কোর্স', 'অফলাইন বই বিক্রি', 'কোচিং / ব্যাচ ফি', 'শিট বিক্রি', 'বিনিয়োগ / ধার নিলাম', 'অন্যান্য আয়'],
  outCats: ['বই ছাপা / স্টক', 'বেতন', 'ভাড়া', 'বিজ্ঞাপন', 'কুরিয়ার', 'প্যাকেজিং', 'ইন্টারনেট / সফটওয়্যার', 'বিদ্যুৎ ও বিল', 'যাতায়াত', 'আপ্যায়ন', 'সরঞ্জাম', 'ধার শোধ', 'ব্যক্তিগত উত্তোলন', 'অন্যান্য খরচ'],
  accounts: [{ id: 'cash', name: 'হাতে নগদ', open: 0 }, { id: 'bkash', name: 'বিকাশ', open: 0 }, { id: 'nagad', name: 'নগদ (Nagad)', open: 0 }, { id: 'bank', name: 'ব্যাংক', open: 0 }],
  recurring: [], budgets: {}, auto: true, codAcc: 'cash',
};
// the categories older entries were saved under
const OLD = { print: 'বই ছাপা / স্টক', rent: 'ভাড়া', salary: 'বেতন', ads: 'বিজ্ঞাপন', courier: 'কুরিয়ার', pack: 'প্যাকেজিং', net: 'ইন্টারনেট / সফটওয়্যার', other: 'অন্যান্য খরচ' };

let tab = 'home';
let range = 'month';
const F = { t: '', cat: '', acc: '', m: '', q: '' };

export async function renderAccounts(v, X) {
  const S = X.S;
  v.innerHTML = '<div class="spinner"></div>';
  const safe = (p) => p.catch(() => []);
  const [rows, dues, cfgDoc, old, buys, orders, guests, txs, app] = await Promise.all([safe(S.list('ledger')), safe(S.list('dues')), S.getOne('ledgerCfg', 'main').catch(() => null), safe(S.list('expenses')), safe(S.list('purchases')), safe(S.list('orders')), safe(S.list('guestOrders')), safe(S.allTx()), S.getAppSettings().catch(() => ({}))]);
  const cfg = { ...DEFAULTS, ...(cfgDoc || {}) };
  const accName = (id) => (cfg.accounts.find((a) => a.id === id) || {}).name || '—';
  const reload = () => renderAccounts(v, X);
  const saveCfg = async (patch) => { Object.assign(cfg, patch); const { id, updatedAt, ...data } = cfg; await S.setOne('ledgerCfg', 'main', data, false); };

  // ---- everything as one list: typed entries + older expenses + stock + what the site earned ----
  const auto = [];
  for (const e of old) auto.push({ id: `old_${e.id}`, t: 'out', amt: e.amount, cat: OLD[e.cat] || 'অন্যান্য খরচ', acc: 'cash', note: e.note || '', at: e.at, src: 'old' });
  for (const b of buys) auto.push({ id: `buy_${b.id}`, t: 'out', amt: b.qty * b.cost, cat: 'বই ছাপা / স্টক', acc: 'cash', note: `${b.title} × ${b.qty}`, party: b.supplier || '', at: b.at, src: 'stock' });
  if (cfg.auto !== false) {
    for (const x of txs) if (x.kind === 'recharge' && x.amount) { const way = String(x.note || '').toLowerCase(); auto.push({ id: `tx_${x.id}`, t: x.amount > 0 ? 'in' : 'out', amt: Math.abs(x.amount), cat: x.amount > 0 ? 'রিচার্জ / কোর্স' : 'অন্যান্য খরচ', acc: /বিকাশ|bkash/.test(way) ? 'bkash' : /নগদ|nagad/.test(way) ? 'nagad' : 'cash', note: x.note || '', at: x.at, src: 'site' }); }
    for (const o of [...orders, ...guests]) if (o.status === 'delivered' && (o.payment === 'cod' || o.payment === 'advance')) {
      const at = o.updatedAt || o.createdAt;
      auto.push({ id: `o_${o.id}`, t: 'in', amt: o.total || 0, cat: 'বই বিক্রি (অনলাইন)', acc: cfg.codAcc, note: `অর্ডার ${o.code || ''} ${o.title || ''}`.trim(), at, src: 'site' });
      if (app.courierCost > 0) auto.push({ id: `c_${o.id}`, t: 'out', amt: app.courierCost, cat: 'কুরিয়ার', acc: cfg.codAcc, note: `অর্ডার ${o.code || ''} (আনুমানিক)`, at, src: 'site' });
    }
  }
  const all = [...rows, ...auto].sort((a, b) => b.at - a.at);
  const sum = (list, t) => list.filter((x) => x.t === t).reduce((a, x) => a + x.amt, 0);
  const balance = (id) => (cfg.accounts.find((a) => a.id === id) || {}).open + all.reduce((a, x) => a + (x.t === 'in' && x.acc === id ? x.amt : x.t === 'out' && x.acc === id ? -x.amt : x.t === 'move' && x.to === id ? x.amt : x.t === 'move' && x.acc === id ? -x.amt : 0), 0);
  const openDues = dues.filter((d) => !d.closed);
  const owed = (k) => openDues.filter((d) => d.kind === k).reduce((a, d) => a + (d.amt - (d.paid || 0)), 0);

  v.innerHTML = `<div class="ac-top"><div class="seg ctabs">${[['home', 'সারাংশ'], ['list', 'লেনদেন'], ['dues', 'বাকি-পাওনা'], ['plan', 'নিয়মিত ও বাজেট'], ['report', 'রিপোর্ট'], ['stock', 'স্টক ও স্টাফ'], ['set', 'সেটিং']].map(([k, n]) => `<button data-at="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="ac-add"><button class="btn ok ac-in" data-new="in">${ic('plus')} আয় যোগ</button><button class="btn bad ac-out" data-new="out">${ic('minus')} খরচ যোগ</button><button class="btn ghost" data-new="move">টাকা সরানো</button></div></div><div id="acBody"></div>`;
  const body = $('#acBody', v);
  $$('[data-at]', v).forEach((b) => b.onclick = () => { tab = b.dataset.at; reload(); });
  $$('[data-new]', v).forEach((b) => b.onclick = () => entryForm({ t: b.dataset.new }));

  // ---------------- add or change an entry ----------------
  function entryForm(e) {
    const isNew = !e.id;
    let img = null; let cleared = false;
    const cats = e.t === 'in' ? cfg.inCats : cfg.outCats;
    const accOpts = (sel) => cfg.accounts.map((a) => `<option value="${esc(a.id)}" ${sel === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
    const parties = [...new Set([...all.map((x) => x.party), ...dues.map((d) => d.party)].filter(Boolean))];
    const md = modal(`<h2>${{ in: 'আয়', out: 'খরচ', move: 'টাকা সরানো' }[e.t]} ${isNew ? 'যোগ করুন' : 'বদলান'}</h2>
      <label class="field"><span>টাকা (৳) *</span><input id="fA" type="number" min="1" inputmode="numeric" value="${e.amt || ''}" class="ac-amt"></label>
      ${e.t === 'move' ? `<div class="form-row"><label class="field"><span>কোথা থেকে</span><select id="fAc">${accOpts(e.acc || 'cash')}</select></label><label class="field"><span>কোথায়</span><select id="fTo">${accOpts(e.to || 'bank')}</select></label></div>`
        : `<div class="form-row"><label class="field"><span>খাত</span><select id="fC">${cats.map((c) => `<option ${e.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label class="field"><span>${e.t === 'in' ? 'কোন অ্যাকাউন্টে এল' : 'কোন অ্যাকাউন্ট থেকে গেল'}</span><select id="fAc">${accOpts(e.acc || 'cash')}</select></label></div>
      <label class="field"><span>${e.t === 'in' ? 'কার কাছ থেকে' : 'কাকে'} (ঐচ্ছিক)</span><input id="fP" list="fPl" value="${esc(e.party || '')}"><datalist id="fPl">${parties.map((p) => `<option value="${esc(p)}">`).join('')}</datalist></label>`}
      <div class="form-row"><label class="field"><span>তারিখ</span><input id="fD" type="date" value="${dk(e.at || Date.now())}"></label><label class="field"><span>নোট</span><input id="fN" maxlength="150" value="${esc(e.note || '')}"></label></div>
      <div class="field"><span>রসিদ / ভাউচারের ছবি (ঐচ্ছিক)</span><input type="file" accept="image/*" id="fI"><div id="fPv"></div></div>
      <div class="row-end">${isNew ? '' : `<button class="btn ghost" id="fDel">${ic('trash')} মুছুন</button>`}<button class="btn" id="fGo">${ic('check')} সংরক্ষণ</button></div>`);
    const q = (s) => $(s, md.el);
    const preview = (src) => { q('#fPv').innerHTML = src ? `<img class="ac-rc" src="${esc(src)}" alt="রসিদ"><button type="button" class="btn small ghost" id="fClr">ছবি সরান</button>` : ''; if (q('#fClr')) q('#fClr').onclick = () => { img = null; cleared = true; preview(''); q('#fI').value = ''; }; };
    if (e.img) S.getOne('receipts', e.id).then((r) => { if (r && !img && !cleared) preview(r.img); }).catch(() => {});
    q('#fI').onchange = async (ev) => { try { img = await compressImage(ev.target.files[0], 1200, 180000); cleared = false; preview(img); } catch (er) { toast(er.message, 'bad'); } };
    q('#fGo').onclick = once(q('#fGo'), async () => {
      const amt = Math.round(+q('#fA').value || 0);
      if (amt < 1) return toast('টাকার অঙ্ক দিন', 'bad');
      const id = e.id || S.newId('ledger');
      const data = { t: e.t, amt, acc: q('#fAc').value, at: noon(q('#fD').value) || Date.now(), note: q('#fN').value.trim(), by: e.by || X.adminName(), img: img ? true : cleared ? false : !!e.img };
      if (e.t === 'move') { data.to = q('#fTo').value; if (data.to === data.acc) return toast('দুটো আলাদা অ্যাকাউন্ট বাছুন', 'bad'); data.cat = 'স্থানান্তর'; }
      else { data.cat = q('#fC').value; data.party = q('#fP').value.trim().slice(0, 60); }
      if (e.due) data.due = e.due;
      try {
        if (img) await S.setOne('receipts', id, { img }, false);
        else if (cleared && e.img) await S.delOne('receipts', id);
        await S.setOne('ledger', id, data, false);
        toast('সংরক্ষণ হয়েছে', 'ok'); md.close(); reload();
      } catch (er) { toast(er.message, 'bad'); }
      return null;
    });
    if (q('#fDel')) q('#fDel').onclick = once(q('#fDel'), async () => {
      if (!(await confirmBox('এই হিসাবটা মুছবেন?', 'মুছুন'))) return;
      // a payment of a due is taken back from the due too
      const d = e.due && dues.find((x) => x.id === e.due);
      if (d) await S.setOne('dues', d.id, { paid: Math.max(0, (d.paid || 0) - e.amt), closed: false });
      await S.delOne('ledger', e.id); if (e.img) await S.delOne('receipts', e.id).catch(() => {});
      md.close(); reload();
    });
  }

  const row = (x) => `<div class="ac-row ${x.t}" ${x.src ? '' : `data-ed="${esc(x.id)}"`}><span class="ac-ic">${x.t === 'in' ? '↓' : x.t === 'out' ? '↑' : '⇄'}</span>
    <span class="grow"><b>${esc(x.t === 'move' ? `${accName(x.acc)} → ${accName(x.to)}` : x.cat)}</b><small>${fmtDate(x.at)}${x.t === 'move' ? '' : ` · ${esc(accName(x.acc))}`}${x.party ? ` · ${esc(x.party)}` : ''}${x.note ? ` · ${esc(x.note)}` : ''}${x.src === 'site' ? ' · <em>ওয়েবসাইট থেকে</em>' : x.src === 'stock' ? ' · <em>স্টক কেনা</em>' : x.src === 'old' ? ' · <em>আগের খরচ</em>' : ''}${x.img ? ' · 📎' : ''}</small></span>
    <b class="ac-money">${x.t === 'in' ? '+' : x.t === 'out' ? '−' : ''}${tk(x.amt)}</b></div>`;
  const bindRows = (el) => $$('[data-ed]', el).forEach((r) => r.onclick = () => entryForm(rows.find((x) => x.id === r.dataset.ed)));
  const bars = (list) => { const by = {}; for (const x of list) by[x.cat] = (by[x.cat] || 0) + x.amt; const arr = Object.entries(by).sort((a, b) => b[1] - a[1]); const max = arr.length ? arr[0][1] : 1; return arr.map(([c, n]) => `<div class="in-fun"><div class="row-between small"><span>${esc(c)}</span><b>${tk(n)}</b></div><i><em style="width:${(n / max) * 100}%"></em></i></div>`).join('') || '<p class="muted small">এখনো কিছু নেই।</p>'; };
  const inRange = (x) => { const n = new Date(); if (range === 'today') return dk(x.at) === dk(n); if (range === 'month') return mk(x.at) === mk(n); if (range === 'last') return mk(x.at) === mk(new Date(n.getFullYear(), n.getMonth() - 1, 15)); if (range === 'year') return dk(x.at).slice(0, 4) === String(n.getFullYear()); return true; };

  // ---------------- summary ----------------
  if (tab === 'home') {
    const list = all.filter(inRange); const inc = sum(list, 'in'); const exp = sum(list, 'out');
    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => mk(new Date(now.getFullYear(), now.getMonth() - 11 + i, 15)));
    const series = months.map((m) => { const l = all.filter((x) => mk(x.at) === m); return { m, i: sum(l, 'in'), o: sum(l, 'out') }; });
    const top = Math.max(1, ...series.map((s) => Math.max(s.i, s.o)));
    const thisMonth = all.filter((x) => mk(x.at) === mk(now));
    const over = Object.entries(cfg.budgets || {}).map(([c, b]) => [c, b, thisMonth.filter((x) => x.t === 'out' && x.cat === c).reduce((a, x) => a + x.amt, 0)]).filter(([, b, s]) => b > 0 && s > b * 0.8);
    const late = openDues.filter((d) => d.due && d.due < Date.now() + 3 * 86400000);
    const pend = (cfg.recurring || []).filter((r) => !rows.some((x) => x.rec === r.id && mk(x.at) === mk(now)));
    body.innerHTML = `<div class="seg ac-range">${[['today', 'আজ'], ['month', 'এই মাস'], ['last', 'গত মাস'], ['year', 'এই বছর'], ['all', 'সব']].map(([k, n]) => `<button data-r="${k}" class="${range === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="ac-kpis"><div class="ac-kpi in"><span>মোট আয়</span><b>${tk(inc)}</b></div><div class="ac-kpi out"><span>মোট খরচ</span><b>${tk(exp)}</b></div><div class="ac-kpi ${inc - exp < 0 ? 'out' : 'in'}"><span>${inc - exp < 0 ? 'ক্ষতি' : 'লাভ'}</span><b>${tk(inc - exp)}</b></div><div class="ac-kpi"><span>সব অ্যাকাউন্টে আছে</span><b>${tk(cfg.accounts.reduce((a, c) => a + balance(c.id), 0))}</b></div></div>
      <div class="ac-accs">${cfg.accounts.map((a) => `<div><span>${esc(a.name)}</span><b>${tk(balance(a.id))}</b></div>`).join('')}<div><span>আমি পাব</span><b class="ac-g">${tk(owed('get'))}</b></div><div><span>আমি দেব</span><b class="ac-r">${tk(owed('give'))}</b></div></div>
      ${over.length || late.length || pend.length ? `<div class="card ac-alert"><h3>নজর দিন</h3>${over.map(([c, b, s]) => `<p class="${s > b ? 'bad-text' : ''}">${esc(c)}: বাজেট ${tk(b)}-এর মধ্যে ${tk(s)} খরচ${s > b ? ' — বাজেট ছাড়িয়ে গেছে' : ' — প্রায় শেষ'}।</p>`).join('')}${late.map((d) => `<p>${d.kind === 'get' ? `${esc(d.party)}-এর কাছে পাবেন` : `${esc(d.party)}-কে দিতে হবে`} ${tk(d.amt - (d.paid || 0))} — তারিখ ${fmtDate(d.due)}</p>`).join('')}${pend.map((r) => `<p>এই মাসের <b>${esc(r.name)}</b> (${tk(r.amt)}) এখনো লেখা হয়নি। <button class="linkbtn" data-rec="${esc(r.id)}">এখনই যোগ করুন</button></p>`).join('')}</div>` : ''}
      <div class="card"><div class="row-between"><h3>শেষ ১২ মাস</h3><span class="ac-legend"><i class="in"></i>আয় <i class="out"></i>খরচ</span></div><div class="ac-chart">${series.map((s) => `<div class="ac-col" title="${mName(s.m)} — আয় ${tk(s.i)}, খরচ ${tk(s.o)}, ${s.i - s.o < 0 ? 'ক্ষতি' : 'লাভ'} ${tk(Math.abs(s.i - s.o))}"><div class="ac-bars"><i class="in" style="height:${(s.i / top) * 100}%"></i><i class="out" style="height:${(s.o / top) * 100}%"></i></div><small>${mName(s.m).split(' ')[0]}</small></div>`).join('')}</div></div>
      <div class="in-grid"><div class="card"><h3>আয় কোথা থেকে</h3>${bars(list.filter((x) => x.t === 'in'))}</div><div class="card"><h3>খরচ কোথায়</h3>${bars(list.filter((x) => x.t === 'out'))}</div></div>
      <div class="card"><div class="row-between"><h3>সাম্প্রতিক লেনদেন</h3><button class="linkbtn" id="seeAllT">সব দেখুন</button></div>${all.slice(0, 8).map(row).join('') || '<p class="muted">এখনো কোনো লেনদেন নেই। উপরের বোতামে আয় বা খরচ যোগ করুন।</p>'}</div>`;
    $$('[data-r]', body).forEach((b) => b.onclick = () => { range = b.dataset.r; reload(); });
    $('#seeAllT', body).onclick = () => { tab = 'list'; reload(); };
    $$('[data-rec]', body).forEach((b) => b.onclick = once(b, async () => addRecurring(cfg.recurring.find((r) => r.id === b.dataset.rec))));
    bindRows(body);
  }

  async function addRecurring(r) {
    await S.setOne('ledger', S.newId('ledger'), { t: r.t, amt: r.amt, cat: r.cat, acc: r.acc, party: '', note: r.name, at: Date.now(), by: X.adminName(), rec: r.id }, false);
    toast('যোগ হয়েছে', 'ok'); reload();
  }

  // ---------------- all entries ----------------
  if (tab === 'list') {
    const months = [...new Set(all.map((x) => mk(x.at)))];
    const cats = [...new Set(all.map((x) => x.cat))];
    const sel = (k, label, opts) => `<select class="input" data-f="${k}"><option value="">${label}</option>${opts.map(([val, n]) => `<option value="${esc(val)}" ${F[k] === val ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    body.innerHTML = `<div class="card ac-filter"><input class="input" id="aq" placeholder="খুঁজুন: নোট, নাম, টাকা" value="${esc(F.q)}">${sel('t', 'সব ধরন', [['in', 'আয়'], ['out', 'খরচ'], ['move', 'সরানো']])}${sel('cat', 'সব খাত', cats.map((c) => [c, c]))}${sel('acc', 'সব অ্যাকাউন্ট', cfg.accounts.map((a) => [a.id, a.name]))}${sel('m', 'সব মাস', months.map((m) => [m, mName(m)]))}<button class="btn ghost" id="aCsv">${ic('download')} Excel (CSV)</button></div><div id="aList"></div>`;
    const shown = () => all.filter((x) => (!F.t || x.t === F.t) && (!F.cat || x.cat === F.cat) && (!F.acc || x.acc === F.acc || x.to === F.acc) && (!F.m || mk(x.at) === F.m) && (!F.q || `${x.note || ''} ${x.party || ''} ${x.cat} ${x.amt}`.toLowerCase().includes(F.q.toLowerCase())));
    let limit = 60;
    const draw = () => {
      const l = shown();
      $('#aList', body).innerHTML = `<div class="card"><div class="row-between small muted"><span>${toBn(l.length)}টি</span><span>আয় ${tk(sum(l, 'in'))} · খরচ ${tk(sum(l, 'out'))} · ফল <b>${tk(sum(l, 'in') - sum(l, 'out'))}</b></span></div>${l.slice(0, limit).map(row).join('') || '<p class="muted">কিছু নেই।</p>'}${l.length > limit ? '<button class="btn ghost block" id="more">আরও দেখুন</button>' : ''}</div>`;
      bindRows($('#aList', body));
      if ($('#more', body)) $('#more', body).onclick = () => { limit += 100; draw(); };
    };
    $('#aq', body).oninput = (e) => { F.q = e.target.value; draw(); };
    $$('[data-f]', body).forEach((s) => s.onchange = () => { F[s.dataset.f] = s.value; draw(); });
    $('#aCsv', body).onclick = () => import('./admin-tools.js').then((m) => m.downloadCSV(`hisab-${dk(Date.now())}.csv`, ['তারিখ', 'ধরন', 'টাকা', 'খাত', 'অ্যাকাউন্ট', 'নাম', 'নোট'], shown().map((x) => [dk(x.at), { in: 'আয়', out: 'খরচ', move: 'সরানো' }[x.t], x.amt, x.cat, x.t === 'move' ? `${accName(x.acc)} → ${accName(x.to)}` : accName(x.acc), x.party || '', x.note || ''])));
    draw();
  }

  // ---------------- dues ----------------
  if (tab === 'dues') {
    const card = (d) => { const left = d.amt - (d.paid || 0); return `<div class="card ac-due ${d.kind}"><div class="row-between"><div><b>${esc(d.party)}</b><br><span class="small muted">${d.kind === 'get' ? 'আমি পাব' : 'আমি দেব'}${d.note ? ` · ${esc(d.note)}` : ''}${d.due ? ` · তারিখ ${fmtDate(d.due)}` : ''}</span></div><div class="ac-dleft"><b>${tk(left)}</b><span class="small muted">মোট ${tk(d.amt)}</span></div></div>
      ${d.closed ? '<span class="chip ok">শোধ হয়েছে</span>' : `<div class="row ac-dbtns"><button class="btn small" data-pay="${esc(d.id)}">${d.kind === 'get' ? 'টাকা পেলাম' : 'টাকা দিলাম'}</button>${d.phone ? `<a class="btn small ghost" target="_blank" rel="noopener" href="https://wa.me/88${esc(String(d.phone).replace(/^\+?88/, ''))}?text=${encodeURIComponent(d.kind === 'get' ? `আসসালামু আলাইকুম, ${d.party}। Orbit Academy-র পাওনা ${left} টাকা। সুবিধামতো পরিশোধ করলে উপকার হয়।` : `আসসালামু আলাইকুম, ${d.party}। আপনার ${left} টাকার হিসাবটা নিয়ে কথা বলতে চাই।`)}">WhatsApp</a>` : ''}<button class="btn small ghost" data-dd="${esc(d.id)}">${ic('trash')}</button></div>`}</div>`; };
    body.innerHTML = `<div class="ac-kpis two"><div class="ac-kpi in"><span>মোট পাব</span><b>${tk(owed('get'))}</b></div><div class="ac-kpi out"><span>মোট দেব</span><b>${tk(owed('give'))}</b></div></div>
      <div class="row ac-dnew"><button class="btn" data-dn="get">+ কার কাছে পাব</button><button class="btn ghost" data-dn="give">+ কাকে দেব</button></div>
      ${openDues.sort((a, b) => (a.due || 9e15) - (b.due || 9e15)).map(card).join('') || '<div class="card muted">কোনো বাকি নেই।</div>'}
      ${dues.some((d) => d.closed) ? `<details class="card"><summary>শোধ হওয়া (${toBn(dues.filter((d) => d.closed).length)})</summary>${dues.filter((d) => d.closed).map(card).join('')}</details>` : ''}`;
    $$('[data-dn]', body).forEach((b) => b.onclick = () => {
      const kind = b.dataset.dn;
      const md = modal(`<h2>${kind === 'get' ? 'কার কাছে পাব' : 'কাকে দেব'}</h2><label class="field"><span>নাম *</span><input id="dP"></label><div class="form-row"><label class="field"><span>টাকা *</span><input id="dA" type="number" min="1" inputmode="numeric"></label><label class="field"><span>মোবাইল (ঐচ্ছিক)</span><input id="dPh" inputmode="tel"></label></div><div class="form-row"><label class="field"><span>দেওয়ার শেষ তারিখ (ঐচ্ছিক)</span><input id="dD" type="date"></label><label class="field"><span>কী বাবদ</span><input id="dN"></label></div><div class="row-end"><button class="btn" id="dGo">সংরক্ষণ</button></div>`);
      $('#dGo', md.el).onclick = once($('#dGo', md.el), async () => {
        const party = $('#dP', md.el).value.trim(); const amt = Math.round(+$('#dA', md.el).value || 0);
        if (!party || amt < 1) return toast('নাম আর টাকা দিন', 'bad');
        await S.setOne('dues', S.newId('dues'), { kind, party: party.slice(0, 60), amt, paid: 0, phone: $('#dPh', md.el).value.trim(), due: $('#dD', md.el).value ? noon($('#dD', md.el).value) : 0, note: $('#dN', md.el).value.trim().slice(0, 100), at: Date.now(), closed: false }, false);
        md.close(); reload(); return null;
      });
    });
    $$('[data-pay]', body).forEach((b) => b.onclick = () => {
      const d = dues.find((x) => x.id === b.dataset.pay); const left = d.amt - (d.paid || 0);
      const md = modal(`<h2>${esc(d.party)}</h2><label class="field"><span>কত টাকা (বাকি ${tk(left)})</span><input id="pA" type="number" min="1" max="${left}" value="${left}" inputmode="numeric"></label><label class="field"><span>অ্যাকাউন্ট</span><select id="pAc">${cfg.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label><div class="row-end"><button class="btn" id="pGo">সংরক্ষণ</button></div>`);
      $('#pGo', md.el).onclick = once($('#pGo', md.el), async () => {
        const amt = Math.round(+$('#pA', md.el).value || 0);
        if (amt < 1 || amt > left) return toast('সঠিক অঙ্ক দিন', 'bad');
        const paid = (d.paid || 0) + amt;
        await S.setOne('ledger', S.newId('ledger'), { t: d.kind === 'get' ? 'in' : 'out', amt, cat: d.kind === 'get' ? 'অন্যান্য আয়' : 'ধার শোধ', acc: $('#pAc', md.el).value, party: d.party, note: `বাকি আদায়/শোধ ${d.note || ''}`.trim(), at: Date.now(), by: X.adminName(), due: d.id }, false);
        await S.setOne('dues', d.id, { paid, closed: paid >= d.amt });
        md.close(); toast('হিসাবে বসেছে', 'ok'); reload(); return null;
      });
    });
    $$('[data-dd]', body).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox('এই বাকির হিসাব মুছবেন? (আগে দেওয়া-নেওয়া টাকার লেনদেন থেকে যাবে)', 'মুছুন'))) return; await S.delOne('dues', b.dataset.dd); reload(); }));
  }

  // ---------------- monthly repeats and budgets ----------------
  if (tab === 'plan') {
    const spent = (c) => all.filter((x) => x.t === 'out' && x.cat === c && mk(x.at) === mk(Date.now())).reduce((a, x) => a + x.amt, 0);
    body.innerHTML = `<div class="card"><h3>প্রতি মাসের নিয়মিত হিসাব</h3><p class="small muted">ভাড়া, বেতন, ইন্টারনেটের মতো — প্রতি মাসে এক চাপে খাতায় ওঠে।</p>
      ${(cfg.recurring || []).map((r) => `<div class="ac-row ${r.t}"><span class="ac-ic">${r.t === 'in' ? '↓' : '↑'}</span><span class="grow"><b>${esc(r.name)}</b><small>${esc(r.cat)} · ${esc(accName(r.acc))}${rows.some((x) => x.rec === r.id && mk(x.at) === mk(Date.now())) ? ' · এই মাসে লেখা হয়েছে ✓' : ''}</small></span><b>${tk(r.amt)}</b><button class="btn small" data-ra="${esc(r.id)}">এই মাসে যোগ</button><button class="btn small ghost" data-rx="${esc(r.id)}">${ic('trash')}</button></div>`).join('') || '<p class="muted small">কিছু নেই।</p>'}
      <button class="btn ghost" id="rNew">+ নিয়মিত হিসাব</button></div>
      <div class="card"><h3>এই মাসের খরচের বাজেট</h3>${cfg.outCats.map((c) => { const b = (cfg.budgets || {})[c] || 0; const s = spent(c); return `<div class="ac-bud"><div class="row-between"><span>${esc(c)}</span><span class="small ${b && s > b ? 'bad-text' : 'muted'}">${tk(s)}${b ? ` / ${tk(b)}` : ''}</span></div>${b ? `<div class="in-fun"><i><em style="width:${Math.min(100, (s / b) * 100)}%${s > b ? ';background:var(--bad)' : ''}"></em></i></div>` : ''}<input class="input" type="number" min="0" data-bg="${esc(c)}" value="${b || ''}" placeholder="বাজেট (ঐচ্ছিক)" inputmode="numeric"></div>`; }).join('')}<div class="row-end"><button class="btn" id="bSave">বাজেট সংরক্ষণ</button></div></div>`;
    $$('[data-ra]', body).forEach((b) => b.onclick = once(b, async () => addRecurring(cfg.recurring.find((r) => r.id === b.dataset.ra))));
    $$('[data-rx]', body).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox('নিয়মিত তালিকা থেকে সরাবেন?', 'সরান'))) return; await saveCfg({ recurring: cfg.recurring.filter((r) => r.id !== b.dataset.rx) }); reload(); }));
    $('#rNew', body).onclick = () => {
      const md = modal(`<h2>নিয়মিত হিসাব</h2><label class="field"><span>নাম *</span><input id="rN" placeholder="যেমন: অফিস ভাড়া"></label><div class="form-row"><label class="field"><span>ধরন</span><select id="rT"><option value="out">খরচ</option><option value="in">আয়</option></select></label><label class="field"><span>টাকা *</span><input id="rA" type="number" min="1" inputmode="numeric"></label></div><div class="form-row"><label class="field"><span>খাত</span><select id="rC"></select></label><label class="field"><span>অ্যাকাউন্ট</span><select id="rAc">${cfg.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label></div><div class="row-end"><button class="btn" id="rGo">সংরক্ষণ</button></div>`);
      const fill = () => { $('#rC', md.el).innerHTML = ($('#rT', md.el).value === 'in' ? cfg.inCats : cfg.outCats).map((c) => `<option>${esc(c)}</option>`).join(''); };
      fill(); $('#rT', md.el).onchange = fill;
      $('#rGo', md.el).onclick = once($('#rGo', md.el), async () => {
        const name = $('#rN', md.el).value.trim(); const amt = Math.round(+$('#rA', md.el).value || 0);
        if (!name || amt < 1) return toast('নাম আর টাকা দিন', 'bad');
        await saveCfg({ recurring: [...(cfg.recurring || []), { id: uid(), name, t: $('#rT', md.el).value, amt, cat: $('#rC', md.el).value, acc: $('#rAc', md.el).value }] });
        md.close(); reload(); return null;
      });
    };
    $('#bSave', body).onclick = once($('#bSave', body), async () => { const budgets = {}; $$('[data-bg]', body).forEach((i) => { const n = Math.round(+i.value || 0); if (n > 0) budgets[i.dataset.bg] = n; }); await saveCfg({ budgets }); toast('বাজেট সংরক্ষণ হয়েছে', 'ok'); reload(); });
  }

  // ---------------- profit and loss report ----------------
  if (tab === 'report') {
    const now = new Date();
    body.innerHTML = `<div class="card"><div class="form-row"><label class="field"><span>থেকে</span><input type="date" id="pF" value="${dk(new Date(now.getFullYear(), now.getMonth(), 1))}"></label><label class="field"><span>পর্যন্ত</span><input type="date" id="pT" value="${dk(now)}"></label></div><div class="row"><button class="btn small ghost" data-q="m">এই মাস</button><button class="btn small ghost" data-q="l">গত মাস</button><button class="btn small ghost" data-q="y">এই বছর</button><button class="btn small" id="pPrint">প্রিন্ট / PDF</button></div></div><div id="pOut"></div>`;
    const make = () => {
      const a = noon($('#pF', body).value) - 43200000; const b = noon($('#pT', body).value) + 43199999;
      const l = all.filter((x) => x.at >= a && x.at <= b);
      const by = (t) => { const o = {}; for (const x of l.filter((y) => y.t === t)) o[x.cat] = (o[x.cat] || 0) + x.amt; return Object.entries(o).sort((p, q) => q[1] - p[1]); };
      const inc = sum(l, 'in'); const exp = sum(l, 'out');
      const table = (title, list, total) => `<table class="tbl"><tr><th>${title}</th><th>টাকা</th></tr>${list.map(([c, n]) => `<tr><td>${esc(c)}</td><td>${tk(n)}</td></tr>`).join('') || '<tr><td colspan="2">নেই</td></tr>'}<tr><td><b>মোট ${title}</b></td><td><b>${tk(total)}</b></td></tr></table>`;
      return { title: `${fmtDate(a)} — ${fmtDate(b)}`, html: `${table('আয়', by('in'), inc)}${table('খরচ', by('out'), exp)}<h3>${inc - exp < 0 ? 'নিট ক্ষতি' : 'নিট লাভ'}: ${tk(Math.abs(inc - exp))}</h3><table class="tbl"><tr><th>অ্যাকাউন্ট</th><th>এই সময়ে এল</th><th>গেল</th><th>এখন আছে</th></tr>${cfg.accounts.map((c) => `<tr><td>${esc(c.name)}</td><td>${tk(l.filter((x) => (x.t === 'in' && x.acc === c.id) || (x.t === 'move' && x.to === c.id)).reduce((s, x) => s + x.amt, 0))}</td><td>${tk(l.filter((x) => (x.t === 'out' || x.t === 'move') && x.acc === c.id).reduce((s, x) => s + x.amt, 0))}</td><td>${tk(balance(c.id))}</td></tr>`).join('')}</table><p>বাকি: পাব ${tk(owed('get'))} · দেব ${tk(owed('give'))}</p>` };
    };
    const draw = () => { const r = make(); $('#pOut', body).innerHTML = `<div class="card tbl-wrap"><h3>লাভ-ক্ষতির হিসাব · ${r.title}</h3>${r.html}</div>`; };
    $('#pF', body).onchange = draw; $('#pT', body).onchange = draw;
    $$('[data-q]', body).forEach((q) => q.onclick = () => {
      const k = q.dataset.q; const y = now.getFullYear(); const m = now.getMonth();
      $('#pF', body).value = dk(k === 'y' ? new Date(y, 0, 1) : new Date(y, k === 'l' ? m - 1 : m, 1));
      $('#pT', body).value = dk(k === 'l' ? new Date(y, m, 0) : now); draw();
    });
    $('#pPrint', body).onclick = () => { const r = make(); import('./admin-tools.js').then((m) => m.printWin(`হিসাব ${r.title}`, `<h1>Orbit Academy — লাভ-ক্ষতির হিসাব</h1><div class="muted">${r.title}</div>${r.html}`)); };
    draw();
  }

  // ---------------- stock bought, staff work, courier returns ----------------
  if (tab === 'stock') import('./admin-ledger.js').then((m) => m.renderLedger(body, X));

  // ---------------- settings ----------------
  if (tab === 'set') {
    body.innerHTML = `<div class="card"><h3>অ্যাকাউন্ট ও শুরুর ব্যালেন্স</h3><p class="small muted">হিসাব শুরুর দিন কোথায় কত টাকা ছিল, সেটা লিখুন।</p>${cfg.accounts.map((a) => `<div class="form-row" data-acc="${esc(a.id)}"><input class="input" data-an value="${esc(a.name)}"><input class="input" data-ao type="number" value="${a.open || 0}" inputmode="numeric"></div>`).join('')}<div class="form-row"><input class="input" id="nAn" placeholder="নতুন অ্যাকাউন্টের নাম"><input class="input" id="nAo" type="number" placeholder="ব্যালেন্স" inputmode="numeric"></div></div>
      <div class="card"><h3>খাত</h3><div class="form-row"><label class="field"><span>আয়ের খাত — প্রতি লাইনে একটা</span><textarea class="input" id="cIn" rows="8">${esc(cfg.inCats.join('\n'))}</textarea></label><label class="field"><span>খরচের খাত</span><textarea class="input" id="cOut" rows="8">${esc(cfg.outCats.join('\n'))}</textarea></label></div></div>
      <div class="card"><h3>ওয়েবসাইট থেকে নিজে আসা হিসাব</h3><label class="check"><input type="checkbox" id="cAuto" ${cfg.auto !== false ? 'checked' : ''}> রিচার্জ আর ডেলিভারি হওয়া বইয়ের টাকা নিজে থেকে খাতায় ওঠাও</label><label class="field"><span>ক্যাশ অন ডেলিভারির টাকা কোন অ্যাকাউন্টে আসে</span><select class="input" id="cCod">${cfg.accounts.map((a) => `<option value="${esc(a.id)}" ${cfg.codAcc === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label><p class="small muted">এগুলো হাতে আবার যোগ করবেন না — দুবার হিসাব হয়ে যাবে।</p></div>
      <div class="row-end"><button class="btn" id="sGo">${ic('check')} সেটিং সংরক্ষণ</button></div>`;
    $('#sGo', body).onclick = once($('#sGo', body), async () => {
      const accounts = $$('[data-acc]', body).map((r) => ({ id: r.dataset.acc, name: $('[data-an]', r).value.trim() || r.dataset.acc, open: Math.round(+$('[data-ao]', r).value || 0) }));
      if ($('#nAn', body).value.trim()) accounts.push({ id: uid(), name: $('#nAn', body).value.trim(), open: Math.round(+$('#nAo', body).value || 0) });
      const lines = (s) => $(s, body).value.split('\n').map((x) => x.trim()).filter(Boolean);
      await saveCfg({ accounts, inCats: lines('#cIn').length ? lines('#cIn') : DEFAULTS.inCats, outCats: lines('#cOut').length ? lines('#cOut') : DEFAULTS.outCats, auto: $('#cAuto', body).checked, codAcc: $('#cCod', body).value });
      toast('সংরক্ষণ হয়েছে', 'ok'); reload();
    });
  }
}
