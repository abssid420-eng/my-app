// Admin → কোর্স: an overview with income and enrolments, the course list (admin-course.js), every
// enrolment with its payment (plus enrolling by hand) and the course coupons. All figures are
// counted from the real wallets and payments.
import { $, $$, esc, toBn, toast, confirmBox, ic, once, fmtDate } from './ui.js';
import { normalizePhone } from './store.js';
import { priceNow } from './course-data.js';
import { renderCourses } from './admin-course.js';
import { printInvoice } from './invoice.js';
import { freeDays } from './perks.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const DAY = 86400000;
const SUBS = [['over', 'chart', 'ড্যাশবোর্ড'], ['list', 'video', 'কোর্স'], ['orders', 'card', 'ভর্তি ও পেমেন্ট'], ['coupons', 'ticket', 'কুপন']];
let sub = 'over';
let span = 'week';
let metric = 'money';

export async function renderCourseHub(v, C) {
  v.innerHTML = `<div class="seg ch-tabs">${SUBS.map(([k, i, n]) => `<button data-ch="${k}" class="${sub === k ? 'on' : ''}">${ic(i)} ${n}</button>`).join('')}</div><div id="chv"></div>`;
  $$('[data-ch]', v).forEach((b) => b.onclick = () => { sub = b.dataset.ch; renderCourseHub(v, C); });
  const el = $('#chv', v);
  if (sub === 'list') return renderCourses(el, C);
  el.innerHTML = '<div class="spinner"></div>';
  const S = C.S;
  const soft = (p, d) => p.catch(() => d);
  const [allCourses, wallets, pays, users, tops] = await Promise.all([soft(S.list('courses'), []), soft(S.allWallets(), {}), soft(S.list('walletTx', 'kind', 'pay'), []), soft(S.listStudents(), []), soft(S.allTopups(), [])]);
  // a teacher with courses of their own sees only those
  const own = C.role !== 'owner' ? allCourses.filter((c) => c.teacherId === C.user.uid) : [];
  const courses = own.length ? own : allCourses;
  const byKey = Object.fromEntries(courses.map((c) => [`course_${c.id}`, c]));
  const U = Object.fromEntries(users.map((u) => [u.uid, u]));
  // every enrolment, with what was paid for it (none = enrolled by hand or free)
  const paidFor = {};
  for (const t of pays) if (byKey[t.ref]) { const k = `${t.uid}|${t.ref}`; paidFor[k] = { amount: (paidFor[k] ? paidFor[k].amount : 0) - (t.amount || 0), id: t.id, at: t.at }; }
  const enrols = Object.entries(wallets).flatMap(([uid, w]) => Object.entries(w.paid || {}).filter(([k]) => byKey[k]).map(([k, at]) => ({ uid, key: k, at, c: byKey[k], u: U[uid] || {}, pay: paidFor[`${uid}|${k}`] }))).sort((a, b) => b.at - a.at);
  const money = pays.filter((t) => byKey[t.ref]);
  const reload = () => renderCourseHub(v, C);
  if (sub === 'over') overview();
  else if (sub === 'orders') orders();
  else await coupons();
  return null;

  function overview() {
    const today = (Date.now() - ((Date.now() + 216e5) % 864e5));
    const income = (from, to) => money.filter((t) => t.at >= from && t.at < to).reduce((a, t) => a - (t.amount || 0), 0);
    const joined = (from, to) => enrols.filter((e) => e.at >= from && e.at < to).length;
    const now = Date.now() + 1;
    const growth = (a, b) => (b ? `<em class="${a >= b ? 'up' : 'down'}">${a >= b ? '▲' : '▼'} ${toBn(Math.round((Math.abs(a - b) / b) * 100))}%</em>` : a ? '<em class="up">▲ নতুন</em>' : '<em>—</em>');
    const total = income(0, now);
    const m1 = income(now - 30 * DAY, now); const m0 = income(now - 60 * DAY, now - 30 * DAY);
    const t1 = joined(today, now); const t0 = joined(today - DAY, today);
    // the chart: the last 7 days, or the last 6 months
    const buckets = span === 'week'
      ? Array.from({ length: 7 }, (_, i) => { const from = today - (6 - i) * DAY; return { from, to: from + DAY, label: toBn(new Date(from).getDate()), name: fmtDate(from) }; })
      : Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); const e = new Date(d); e.setMonth(e.getMonth() + 1); const n = d.toLocaleDateString('bn-BD', { month: 'short' }); return { from: d.getTime(), to: e.getTime(), label: n, name: `${n} ${toBn(d.getFullYear())}` }; });
    const vals = buckets.map((b) => (metric === 'money' ? income(b.from, b.to) : joined(b.from, b.to)));
    const max = Math.max(1, ...vals);
    const show = (n) => (metric === 'money' ? fmtTk(n) : `${toBn(n)} জন`);
    const waiting = tops.filter((t) => t.status === 'open').length;
    el.innerHTML = `${waiting ? `<div class="card row-between"><span>${ic('clock')} ${toBn(waiting)}টি রিচার্জ রিকোয়েস্ট চেকের অপেক্ষায়</span><button class="btn small" id="chMoney">চেক করুন</button></div>` : ''}
      <div class="kpis"><div class="kpi"><b>${fmtTk(total)}</b><span>কোর্স থেকে মোট আয়</span><span>৩০ দিনে ${fmtTk(m1)} ${growth(m1, m0)}</span></div>
        <div class="kpi"><b>${toBn(new Set(enrols.map((e) => e.uid)).size)}</b><span>কোর্সের শিক্ষার্থী</span><span>মোট ভর্তি ${toBn(enrols.length)}টি</span></div>
        <div class="kpi"><b>${toBn(courses.filter((c) => c.published).length)}</b><span>চালু কোর্স</span><span>ড্রাফট ${toBn(courses.filter((c) => !c.published).length)}টি</span></div>
        <div class="kpi"><b>${toBn(t1)}</b><span>আজকের ভর্তি</span><span>গতকাল ${toBn(t0)} ${growth(t1, t0)}</span></div></div>
      <div class="card"><div class="row-between ch-head"><h3 style="margin:0">${metric === 'money' ? 'আয়' : 'ভর্তি'} — ${span === 'week' ? 'গত ৭ দিন' : 'গত ৬ মাস'} <span class="muted small">মোট ${show(vals.reduce((a, b) => a + b, 0))}</span></h3>
        <span class="row"><span class="metric-tabs"><button data-m="money" class="${metric === 'money' ? 'on' : ''}">আয়</button><button data-m="joins" class="${metric === 'joins' ? 'on' : ''}">ভর্তি</button></span><span class="metric-tabs"><button data-s="week" class="${span === 'week' ? 'on' : ''}">সপ্তাহ</button><button data-s="month" class="${span === 'month' ? 'on' : ''}">মাস</button></span></span></div>
        <div class="ch-bars">${buckets.map((b, i) => `<div class="ch-col" tabindex="0" title="${esc(b.name)}: ${show(vals[i])}"><span class="ch-val">${vals[i] ? show(vals[i]) : ''}</span><i style="height:${vals[i] ? Math.max(3, (vals[i] / max) * 100) : 0}%"></i><small>${b.label}</small></div>`).join('')}</div></div>
      <div class="card"><h3>সাম্প্রতিক ভর্তি</h3>${enrols.length ? enrols.slice(0, 8).map((e) => `<div class="row-between qrow"><span><b>${esc(e.u.name || e.uid.slice(0, 6))}</b><br><span class="small muted">${esc(e.c.title)} · ${fmtDate(e.at)}</span></span><span>${e.pay ? fmtTk(e.pay.amount) : '<span class="chip">হাতে/ফ্রি</span>'}</span></div>`).join('') : '<p class="muted small">এখনো কেউ ভর্তি হয়নি।</p>'}</div>`;
    $$('[data-m]', el).forEach((b) => b.onclick = () => { metric = b.dataset.m; overview(); });
    $$('[data-s]', el).forEach((b) => b.onclick = () => { span = b.dataset.s; overview(); });
    if ($('#chMoney', el)) $('#chMoney', el).onclick = () => { const s = document.querySelector('.side button[data-t="money"]'); if (s) s.click(); };
  }

  function orders() {
    const opt = courses.map((c) => `<option value="${esc(c.id)}">${esc(c.title)}${priceNow(c) ? ` — ${fmtTk(priceNow(c))}` : ''}</option>`).join('');
    el.innerHTML = `<div class="card"><h3>হাতে ভর্তি করান</h3><p class="small muted">কেউ বিকাশ/নগদে সরাসরি টাকা পাঠালে, টাকা মিলিয়ে নিয়ে এখান থেকে কোর্স খুলে দিন।</p>
        <div class="form-row"><label class="field"><span>শিক্ষার্থীর মোবাইল বা ইমেইল</span><input class="input" id="meW" placeholder="01XXXXXXXXX"></label><label class="field"><span>কোর্স</span><select class="input" id="meC">${opt}</select></label></div>
        <button class="btn" id="meGo" ${courses.length ? '' : 'disabled'}>${ic('check')} ভর্তি করান</button></div>
      <div class="card"><div class="row-between"><h3 style="margin:0">সব ভর্তি (${toBn(enrols.length)})</h3><button class="btn small ghost" id="oCsv">${ic('download')} CSV</button></div>
        <div class="form-row" style="margin-top:10px"><input class="input" id="oQ" placeholder="নাম, মোবাইল বা কোর্স দিয়ে খুঁজুন"><select class="input" id="oC"><option value="">সব কোর্স</option>${opt}</select></div>
        <div id="oT"></div></div>`;
    const rows = () => {
      const q = $('#oQ', el).value.trim().toLowerCase(); const cid = $('#oC', el).value;
      return enrols.filter((e) => (!cid || e.c.id === cid) && (!q || `${e.u.name || ''} ${e.u.phone || ''} ${e.c.title}`.toLowerCase().includes(q)));
    };
    const draw = () => {
      const l = rows();
      $('#oT', el).innerHTML = l.length ? `<div class="tbl-wrap"><table class="tbl"><tr><th>তারিখ</th><th>শিক্ষার্থী</th><th>মোবাইল</th><th>কোর্স</th><th>টাকা</th><th>কীভাবে</th><th></th></tr>${l.slice(0, 200).map((e, i) => `<tr><td>${fmtDate(e.at)}</td><td>${esc(e.u.name || e.uid.slice(0, 6))}</td><td>${esc(e.u.phone || '')}</td><td>${esc(e.c.title)}</td><td>${e.pay ? fmtTk(e.pay.amount) : '—'}</td><td>${e.pay ? '<span class="chip ok">ওয়ালেট</span>' : '<span class="chip">হাতে/ফ্রি</span>'}</td><td>${e.pay ? `<button class="btn small ghost" data-i="${i}">রসিদ</button>` : ''}</td></tr>`).join('')}</table></div>` : '<p class="muted small">কিছু পাওয়া যায়নি।</p>';
      $$('[data-i]', el).forEach((b) => b.onclick = () => { const e = l[+b.dataset.i]; printInvoice({ no: String(e.pay.id || e.at).slice(-10).toUpperCase(), at: e.pay.at || e.at, name: e.u.name, phone: e.u.phone, item: e.c.title, amount: fmtTk(e.pay.amount), how: 'ওয়ালেট থেকে' }); });
    };
    $('#oQ', el).oninput = draw; $('#oC', el).onchange = draw; draw();
    $('#oCsv', el).onclick = () => import('./admin-tools.js').then((m) => m.downloadCSV('course-enrolments.csv', ['date', 'name', 'phone', 'course', 'amount'], rows().map((e) => [new Date(e.at).toISOString().slice(0, 10), e.u.name || '', e.u.phone || '', e.c.title, e.pay ? e.pay.amount : ''])));
    $('#meGo', el).onclick = once($('#meGo', el), async () => {
      const who = $('#meW', el).value.trim(); const c = courses.find((x) => x.id === $('#meC', el).value);
      if (!who || !c) return toast('মোবাইল/ইমেইল আর কোর্স দিন', 'bad');
      const ph = normalizePhone(who);
      const rec = ph ? await S.getOne('phones', ph).catch(() => null) : null;
      const found = rec && rec.uid ? [{ uid: rec.uid }] : await S.findStudent(ph || who).catch(() => []);
      if (!found.length) return toast('এই নম্বর/ইমেইলে কোনো অ্যাকাউন্ট নেই — আগে অ্যাকাউন্ট খুলতে বলুন', 'bad');
      const uid = found[0].uid;
      if (enrols.some((e) => e.uid === uid && e.c.id === c.id)) return toast('আগে থেকেই ভর্তি আছে', 'bad');
      if (!(await confirmBox(`${esc((U[uid] || {}).name || who)}-কে "${esc(c.title)}" খুলে দেবেন?`, 'ভর্তি করান'))) return null;
      try {
        await S.grantCourse(uid, `course_${c.id}`, true);
        if (freeDays(c) && priceNow(c)) await S.addPlanDays(uid, freeDays(c)).catch(() => toast('কোর্স খুলেছে, তবে ফ্রি সাবস্ক্রিপশন যোগ হয়নি (টাকার অনুমতি লাগে)', 'bad'));
        S.notify(uid, 'কোর্সে ভর্তি', `“${c.title}” খুলে দেওয়া হয়েছে।`, `#/course/${c.id}`).catch(() => {});
        toast('ভর্তি হলো', 'ok'); reload();
      } catch (e) { toast(e.message, 'bad'); }
      return null;
    });
  }

  async function coupons() {
    const list = (await soft(S.list('courseCoupons'), [])).filter((x) => courses.some((c) => c.id === x.cid));
    const title = (cid) => (courses.find((c) => c.id === cid) || {}).title || '';
    el.innerHTML = `<div class="card"><h3>নতুন কোর্স কুপন</h3><div class="form-row3">
        <label class="field"><span>কোড</span><input class="input" id="kC" maxlength="20" placeholder="HSC26" style="text-transform:uppercase"></label>
        <label class="field"><span>কোর্স</span><select class="input" id="kS">${courses.map((c) => `<option value="${esc(c.id)}">${esc(c.title)} — ${fmtTk(priceNow(c))}</option>`).join('')}</select></label>
        <label class="field"><span>কুপনে দাম (৳)</span><input class="input" id="kP" type="number" min="0"></label></div>
        <label class="field"><span>শেষ তারিখ (ঐচ্ছিক)</span><input class="input" id="kU" type="date"></label>
        <button class="btn" id="kGo" ${courses.length ? '' : 'disabled'}>${ic('plus')} কুপন বানান</button></div>
      <div class="card"><h3>চালু ও পুরোনো কুপন</h3>${list.length ? `<div class="tbl-wrap"><table class="tbl"><tr><th>কোড</th><th>কোর্স</th><th>দাম</th><th>ছাড়</th><th>মেয়াদ</th><th></th></tr>${list.map((k) => { const c = courses.find((x) => x.id === k.cid); const base = c ? priceNow(c) : 0; return `<tr><td><b>${esc(k.id)}</b></td><td>${esc(title(k.cid))}</td><td>${fmtTk(k.price)}</td><td>${base > k.price ? `${toBn(Math.round(((base - k.price) / base) * 100))}%` : '—'}</td><td>${k.until ? `${fmtDate(k.until)}${k.until < Date.now() ? ' <span class="chip">শেষ</span>' : ''}` : 'সবসময়'}</td><td><button class="btn small ghost" data-kd="${esc(k.id)}">${ic('trash')}</button></td></tr>`; }).join('')}</table></div>` : '<p class="muted small">কোনো কুপন নেই।</p>'}
        <p class="small muted">বইয়ের কুপন আর রেফার আছে "অফার, কুপন ও রেফার" পাতায়।</p></div>`;
    $('#kGo', el).onclick = once($('#kGo', el), async () => {
      const code = $('#kC', el).value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      const price = Math.round(+$('#kP', el).value);
      if (code.length < 3) return toast('অন্তত ৩ অক্ষরের কোড দিন (ইংরেজি অক্ষর/সংখ্যা)', 'bad');
      if ($('#kP', el).value === '' || price < 0) return toast('কুপনে দাম কত হবে লিখুন', 'bad');
      if (await S.getOne('courseCoupons', code).catch(() => null)) return toast('এই কোড আগে থেকেই আছে', 'bad');
      const until = $('#kU', el).value ? new Date(`${$('#kU', el).value}T23:59:59+06:00`).getTime() : 0;
      try { await S.setOne('courseCoupons', code, { cid: $('#kS', el).value, price, until }, false); toast('কুপন তৈরি হলো', 'ok'); reload(); } catch (e) { toast(e.message, 'bad'); }
      return null;
    });
    $$('[data-kd]', el).forEach((b) => b.onclick = once(b, async () => { if (!(await confirmBox(`${esc(b.dataset.kd)} কুপনটা মুছবেন?`, 'মুছুন'))) return; await S.delOne('courseCoupons', b.dataset.kd); toast('মুছে ফেলা হয়েছে', 'ok'); reload(); }));
  }
}
