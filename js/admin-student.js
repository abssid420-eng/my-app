// 👤 One student's full report for the admin: activity, progress by subject and chapter, exams,
// courses, and a ready message for the guardian (edit, copy, WhatsApp or print).
// The student sees the very same report of their own (env.self): only the admin's tools are left out.
import { $, $$, esc, toBn, toast, modal, fmtDate, ic } from './ui.js';
import { ORG } from './config.js';
import { teamXpCard } from './engage.js';

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (t) => new Date(t + 216e5).toISOString().slice(0, 10);
const daysBack = (n, end = Date.now()) => Array.from({ length: n }, (_, i) => dayKey(end - (n - 1 - i) * DAY));
const sum = (a) => a.reduce((x, y) => x + y, 0);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const dur = (min) => (min >= 60 ? `${toBn(Math.floor(min / 60))} ঘণ্টা ${toBn(min % 60)} মিনিট` : `${toBn(min)} মিনিট`);
const tone = (p) => (p >= 70 ? 'good' : p >= 45 ? 'mid' : 'low');
const shortDay = (k) => `${toBn(+k.slice(8))}/${toBn(+k.slice(5, 7))}`;

export async function studentReport(u, w, env) {
  if (!u) return;
  const { S, chName, trackName, levelName, groupName, fmtTk, fmtDT, kindName, self = false } = env;
  const md = modal('<div class="spinner"></div>', { wide: true });
  md.el.classList.add('sr');
  const x = md.el.querySelector('.modal-x');
  const xpBox = document.createElement('div'); // engagement, filled once and kept across redraws
  const span = daysBack(60);
  let prog; let tx; let daily; let courses;
  // a student reads the checked marks and the day-by-day record only of their own, through the server
  const own = self && S.verifyExam ? await S.verifyExam({ self: true, days: span }).catch(() => null) : null;
  const checked = self ? (own ? own.tries : []) : S.verifyExam ? await S.verifyExam({ of: u.uid }).then((r) => r.tries).catch(() => []) : [];
  try {
    [prog, tx, daily, courses] = await Promise.all([
      S.getProgress(u.uid), S.myTx(u.uid).catch(() => []),
      self ? Promise.resolve((own && own.daily) || {}) : S.getDaily(span).catch(() => ({})), (self ? S.list('courses', 'published', true) : S.list('courses')).catch(() => []),
    ]);
  } catch (e) {
    md.el.querySelector('.spinner').outerHTML = `<p class="muted">তথ্য আনা যায়নি: ${esc(e.message)}</p>`;
    return;
  }
  prog = prog || {};
  prog.ch = prog.ch || {}; prog.days = prog.days || {};
  const tot = prog.tot || { a: 0, c: 0, t: 0 };
  const streak = prog.streak || {};
  const cps = (await Promise.all(courses.map(async (c) => {
    const p = await S.getOne('courseProgress', `${c.id}_${u.uid}`).catch(() => null);
    const paid = !!(w && (w.paid || {})[`course_${c.id}`]);
    if (!p && !paid) return null;
    const total = c.lessonsCount || 0;
    const done = Object.keys((p && p.done) || {}).length;
    return { title: c.title, done, total, pct: Math.min(100, pct(done, total)), at: p && p.at, paid };
  }))).filter(Boolean);

  // chapters and exams
  const chapters = Object.entries(prog.ch).map(([key, c]) => {
    const track = key.includes('.') ? key.split('.')[1] : 'board';
    const ex = (c.ex || {})[track] || {};
    const name = chName(key);
    return {
      key, name, subject: name.split(' · ')[0], track: `${trackName(track)}${key.endsWith('.en') ? ' · EN' : ''}`,
      solved: Object.keys(c.s || {}).length, total: ((env.metas || {})[key] || (env.metas || {})[key.split('.')[0]] || {}).count || 0,
      tried: c.pa || 0, right: c.pc || 0, wrong: Object.keys(c.w || {}).length, tests: ex.n || 0, best: ex.best || 0, passed: !!ex.passed, last: c.last || 0,
    };
  }).sort((a, b) => b.last - a.last);
  const exams = [];
  for (const [key, c] of Object.entries(prog.ch)) {
    for (const ex of Object.values(c.ex || {})) for (const h of ex.hist || []) exams.push({ ...h, name: chName(key) });
  }
  exams.sort((a, b) => b.at - a.at);
  const subjects = [...chapters.reduce((m, c) => {
    const s = m.get(c.subject) || { name: c.subject, tried: 0, right: 0, solved: 0, total: 0, n: 0 };
    s.tried += c.tried; s.right += c.right; s.solved += c.solved; s.total += c.total; s.n += 1;
    return m.set(c.subject, s);
  }, new Map()).values()].sort((a, b) => b.tried - a.tried);
  const judged = chapters.filter((c) => c.tried >= 10).map((c) => ({ ...c, acc: pct(c.right, c.tried) }));
  const weak = judged.filter((c) => c.acc < 60).sort((a, b) => a.acc - b.acc).slice(0, 5);
  const strong = judged.filter((c) => c.acc >= 75).sort((a, b) => b.acc - a.acc).slice(0, 5);

  let period = 7;
  let message = '';

  const stats = (n) => {
    const now = daysBack(n);
    const before = daysBack(n, Date.now() - n * DAY);
    const of = (keys) => {
      const rows = keys.map((k) => ({ k, d: (daily[k] || {})[u.uid] || {}, q: prog.days[k] || 0 }));
      const list = rows.map((r) => ({ k: r.k, min: Math.round((r.d.ms || 0) / 60000), q: Math.max(r.q, r.d.q || 0) }));
      const from = new Date(`${keys[0]}T00:00:00`).getTime();
      const to = new Date(`${keys[keys.length - 1]}T23:59:59`).getTime();
      const tests = exams.filter((e) => e.at >= from && e.at <= to);
      return {
        list, min: sum(list.map((r) => r.min)), q: sum(list.map((r) => r.q)), active: list.filter((r) => r.q || r.min).length,
        tests: tests.length, avg: tests.length ? Math.round(sum(tests.map((e) => pct(e.s, e.n))) / tests.length) : null,
      };
    };
    return { cur: of(now), old: of(before) };
  };

  const verdict = (c, n) => {
    const rate = c.active / n;
    if (!c.active) return ['low', `গত ${toBn(n)} দিনে একদিনও পড়েনি। আজই একটু খোঁজ নেওয়া দরকার।`];
    if (rate >= 0.7) return ['good', 'নিয়মিত পড়ছে। এই ধারা ধরে রাখতে উৎসাহ দিন।'];
    if (rate >= 0.4) return ['mid', 'মাঝেমধ্যে পড়ছে। প্রতিদিন অল্প হলেও পড়ার অভ্যাস দরকার।'];
    return ['low', 'খুব অনিয়মিত। নির্দিষ্ট একটা সময় ঠিক করে দিলে ভালো হয়।'];
  };

  const guardianText = (n) => {
    const { cur } = stats(n);
    const acc = pct(tot.c, tot.a);
    const lines = [
      'সম্মানিত অভিভাবক,',
      `Orbit Academy থেকে ${u.name || 'আপনার সন্তান'}-এর গত ${toBn(n)} দিনের পড়াশোনার খবর (${fmtDate(Date.now())}):`,
      '',
      `• পড়েছে: ${toBn(n)} দিনের মধ্যে ${toBn(cur.active)} দিন`,
      cur.min ? `• অ্যাপে পড়ার সময়: ${dur(cur.min)}` : '',
      `• MCQ প্র্যাকটিস: ${toBn(cur.q)}টি`,
      `• মডেল টেস্ট: ${toBn(cur.tests)}টি${cur.avg !== null ? `, গড় নম্বর ${toBn(cur.avg)}%` : ''}`,
      tot.a ? `• এ পর্যন্ত সব মিলিয়ে সঠিক উত্তর: ${toBn(acc)}%` : '',
      strong.length ? `• ভালো করছে: ${strong.slice(0, 3).map((c) => c.name).join('; ')}` : '',
      weak.length ? `• বেশি জোর দরকার: ${weak.slice(0, 3).map((c) => `${c.name} (${toBn(c.acc)}%)`).join('; ')}` : '',
      '',
      `মন্তব্য: ${verdict(cur, n)[1]}`,
      u.parentToken ? `সবসময়ের আপডেট দেখতে: https://orbitacademyonline.com/#/parent/${u.parentToken}` : '',
      `— Orbit Academy, ${ORG.phone}`,
    ];
    return lines.filter((l, i) => l !== '' || lines[i - 1] !== '').join('\n');
  };

  const delta = (a, b) => (a === b ? '<small>আগের সমান</small>' : `<small class="${a > b ? 'up' : 'dn'}">${a > b ? '▲' : '▼'} আগে ${toBn(b)}</small>`);
  const meter = (p) => `<span class="sr-meter ${tone(p)}"><i style="width:${p}%"></i></span>`;
  const bars = (list, key, unit) => {
    const max = Math.max(1, ...list.map((r) => r[key]));
    return `<div class="sr-bars">${list.map((r, i) => `<div title="${shortDay(r.k)}: ${toBn(r[key])} ${unit}"><b>${list.length <= 10 && r[key] ? toBn(r[key]) : ''}</b><i class="${r[key] ? '' : 'zero'}" style="height:${Math.max(3, (r[key] / max) * 72)}px"></i><span>${list.length <= 10 || i % 5 === 0 ? shortDay(r.k) : ''}</span></div>`).join('')}</div>`;
  };
  const empty = (t) => `<p class="muted small">${t}</p>`;

  const draw = () => {
    const { cur, old } = stats(period);
    const [vt, vtext] = verdict(cur, period);
    const wa = u.whatsapp || u.phone;
    const g = u.parentPhone || '';
    message = guardianText(period);
    md.el.innerHTML = '';
    md.el.append(x);
    md.el.insertAdjacentHTML('beforeend', `
    <div class="sd-head"><div class="sd-av">${esc((u.name || '?').trim().slice(0, 1))}</div>
      <div class="grow"><h2 style="margin:0">${esc(u.name || '—')}</h2>
        <p class="muted small">${esc(levelName(u.level))} · ${esc(groupName(u.group))} · ${u.ver === 'en' ? 'English' : 'বাংলা'}${u.school ? ` · ${esc(u.school)}` : ''} · সদস্য ${fmtDate(u.createdAt)} থেকে</p>
        <p class="small">${ic('phone')} ${esc(u.phone || '—')} · ${ic('mail')} ${esc(u.email || '—')}${g ? ` · অভিভাবক: ${esc(g)}` : ''}</p>
        <p class="muted small">শেষ সক্রিয়: ${u.lastActive ? fmtDT(u.lastActive) : chapters[0] && chapters[0].last ? fmtDT(chapters[0].last) : '—'} · টানা ${toBn(streak.n || 0)} দিন (সেরা ${toBn(streak.best || 0)})</p></div></div>
    <div class="share-row sr-noprint">
      ${wa && !self ? `<a class="btn small" href="https://wa.me/88${esc(wa)}" target="_blank" rel="noopener">${ic('chat')} ছাত্রকে WhatsApp</a>` : ''}
      ${u.phone && !self ? `<a class="btn small ghost" href="tel:${esc(u.phone)}">${ic('phone')} কল</a>` : ''}
      <button type="button" class="btn small ghost" data-go="guard">${ic('send')} অভিভাবককে জানান</button>
      <button type="button" class="btn small ghost" id="srPrint">${ic('download')} প্রিন্ট / PDF</button>
      ${self ? '' : `<button type="button" class="btn small ghost" id="srPw">${ic('lock')} নতুন পাসওয়ার্ড দিন</button>
      <button type="button" class="btn small ghost" id="srUid">${ic('copy')} UID</button>`}</div>

    <div class="sr-range sr-noprint">${[7, 30].map((n) => `<button type="button" data-n="${n}" class="${n === period ? 'on' : ''}">গত ${toBn(n)} দিন</button>`).join('')}</div>
    <div class="sr-verdict ${vt}"><b>${toBn(cur.active)}/${toBn(period)} দিন পড়েছে</b><span>${vtext}</span></div>
    <div class="sr-kpis">
      <div><b>${dur(cur.min)}</b><span>অ্যাপে সময়</span>${delta(cur.min, old.min)}</div>
      <div><b>${toBn(cur.q)}</b><span>MCQ প্র্যাকটিস</span>${delta(cur.q, old.q)}</div>
      <div><b>${toBn(cur.tests)}</b><span>মডেল টেস্ট</span>${delta(cur.tests, old.tests)}</div>
      <div><b>${cur.avg === null ? '—' : `${toBn(cur.avg)}%`}</b><span>টেস্টে গড় নম্বর</span>${cur.avg !== null && old.avg !== null ? delta(cur.avg, old.avg) : ''}</div>
      <div><b>${tot.a ? `${toBn(pct(tot.c, tot.a))}%` : '—'}</b><span>সার্বিক সঠিক</span><small>${toBn(tot.a)}টি উত্তরে</small></div>
      <div><b>${toBn(chapters.filter((c) => c.passed).length)}</b><span>অধ্যায় পাস</span><small>${toBn(chapters.length)}টি শুরু করেছে</small></div>
    </div>
    <div class="card flat"><h3>${ic('calendar')} প্রতিদিন কতটা প্রশ্ন</h3>${bars(cur.list, 'q', 'টি')}
      <h3 style="margin-top:14px">${ic('clock')} প্রতিদিন কত মিনিট</h3>${bars(cur.list, 'min', 'মিনিট')}</div>

    <div class="sr-two">
      <div class="card flat"><h3>${ic('checkCircle')} ভালো অধ্যায়</h3>${strong.length ? strong.map((c) => `<div class="sr-line"><span>${esc(c.name)}</span><b class="good">${toBn(c.acc)}%</b></div>`).join('') : empty('অন্তত ১০টা প্রশ্ন করা অধ্যায়ে ৭৫% পেলে এখানে আসবে।')}</div>
      <div class="card flat"><h3>${ic('target')} দুর্বল অধ্যায়</h3>${weak.length ? weak.map((c) => `<div class="sr-line"><span>${esc(c.name)}</span><b class="low">${toBn(c.acc)}%</b></div>`).join('') : empty('৬০%-এর নিচে কোনো অধ্যায় পাওয়া যায়নি (অন্তত ১০টা প্রশ্ন করা অধ্যায় ধরে)।')}</div>
    </div>

    <div class="card flat"><h3>${ic('layers')} বিষয় অনুযায়ী</h3>${subjects.length ? subjects.map((s) => `<div class="sr-sub"><span>${esc(s.name)}<small>${toBn(s.n)}টি অধ্যায় · ${toBn(s.tried)}টি উত্তর</small></span>${meter(pct(s.right, s.tried))}<b>${s.tried ? `${toBn(pct(s.right, s.tried))}%` : '—'}</b></div>`).join('') : empty('এখনো কোনো অধ্যায় শুরু করেনি।')}</div>

    <div class="card flat"><h3>${ic('exam')} সাম্প্রতিক পরীক্ষা</h3>${exams.length ? `<div class="sr-scroll"><table class="tbl"><thead><tr><th>তারিখ</th><th>অধ্যায়</th><th>নম্বর</th><th>সময় লেগেছে</th></tr></thead><tbody>
      ${exams.slice(0, 12).map((e) => `<tr><td>${fmtDT(e.at)}</td><td>${esc(e.name)}</td><td><b class="${tone(pct(e.s, e.n))}">${toBn(e.s)}/${toBn(e.n)}</b></td><td>${dur(Math.max(1, Math.round((e.d || 0) / 60)))}</td></tr>`).join('')}</tbody></table></div>` : empty('এখনো কোনো মডেল টেস্ট দেয়নি।')}</div>

    ${cps.length ? `<div class="card flat"><h3>${ic('video')} কোর্স</h3>${cps.map((c) => `<div class="sr-sub"><span>${esc(c.title)}<small>${toBn(c.done)}/${toBn(c.total)} লেসন${c.at ? ` · শেষ দেখেছে ${fmtDate(c.at)}` : ' · এখনো শুরু করেনি'}</small></span>${meter(c.pct)}<b>${toBn(c.pct)}%</b></div>`).join('')}</div>` : ''}

    <details class="card flat sr-noprint"><summary><b>${ic('layers')} সব অধ্যায়ের হিসাব (${toBn(chapters.length)})</b></summary>${chapters.length ? `<div class="sr-scroll"><table class="tbl"><thead><tr><th>অধ্যায়</th><th>ট্র্যাক</th><th>সমাধান</th><th>সঠিক</th><th>ভুল জমা</th><th>টেস্ট</th><th>সেরা</th><th>শেষবার</th></tr></thead><tbody>
      ${chapters.map((c) => `<tr><td>${esc(c.name)}${c.passed ? ' <span class="chip ok">পাস</span>' : ''}</td><td>${esc(c.track)}</td><td>${toBn(c.solved)}${c.total ? `/${toBn(c.total)}` : ''}</td><td>${c.tried ? `${toBn(pct(c.right, c.tried))}%` : '—'}</td><td>${toBn(c.wrong)}</td><td>${toBn(c.tests)}</td><td>${toBn(c.best)}</td><td>${c.last ? fmtDate(c.last) : '—'}</td></tr>`).join('')}</tbody></table></div>` : empty('তথ্য নেই।')}</details>

    <div class="card flat sr-noprint" id="srGuard"><h3>${ic('send')} অভিভাবকের জন্য মেসেজ</h3>
      <p class="muted small">পাঠানোর আগে পড়ে নিন, দরকার হলে বদলান। নিজে থেকে কিছু পাঠানো হয় না।</p>
      <textarea id="srMsg" class="input" rows="14">${esc(message)}</textarea>
      <label class="field"><span>অভিভাবকের WhatsApp নম্বর</span><input id="srPhone" class="input" inputmode="tel" value="${esc(g)}" placeholder="01XXXXXXXXX"></label>
      <div class="share-row"><button type="button" class="btn small" id="srSend">${ic('chat')} WhatsApp-এ খুলুন</button><button type="button" class="btn small ghost" id="srCopy">${ic('copy')} কপি</button></div>
      ${u.parentToken ? '' : '<p class="muted small">ছাত্র নিজের অ্যাপ থেকে "অভিভাবকের লিংক" চালু করলে মেসেজে সরাসরি দেখার লিংকও যুক্ত হবে।</p>'}</div>

    <details class="card flat sr-noprint"><summary><b>${ic('wallet')} ওয়ালেট ও ট্রানজেকশন · ${w ? fmtTk(w.balance) : '—'}${w && w.planUntil > Date.now() ? ` · প্ল্যান ${fmtDate(w.planUntil)} পর্যন্ত` : ''}</b></summary>
      ${tx.length ? tx.slice(0, 20).map((t) => `<div class="txrow"><span>${esc(kindName[t.kind] || t.kind)}${t.note ? ` · ${esc(t.note)}` : ''}<br><span class="muted small">${fmtDT(t.at)}${t.by ? ` · ${esc(t.by)}` : ''}</span></span><span class="amt ${t.amount < 0 ? 'neg' : 'pos'}">${t.amount < 0 ? '−' : '+'}${fmtTk(Math.abs(t.amount))}</span></div>`).join('') : empty('কোনো ট্রানজেকশন নেই।')}</details>`);

    $$('[data-n]', md.el).forEach((b) => b.onclick = () => { period = +b.dataset.n; draw(); });
    // model test marks as the server worked them out (they cannot be changed from a browser)
    if (checked && checked.length) md.el.querySelector('.sr-range')?.insertAdjacentHTML('beforebegin', `<p class="small">${ic('check')} সার্ভারে চেক করা শেষ পরীক্ষা: ${checked.slice(0, 5).map((t) => `<b>${toBn(t.score)}/${toBn(t.n)}</b> (${fmtDate(t.at)})`).join(', ')}</p>`);
    $('[data-go]', md.el).onclick = () => $('#srGuard', md.el).scrollIntoView({ behavior: 'smooth' });
    if ($('#srPw', md.el)) $('#srPw', md.el).onclick = () => newPassword(S, u);
    if ($('#srUid', md.el)) $('#srUid', md.el).onclick = () => { navigator.clipboard.writeText(u.uid); toast('UID কপি হয়েছে', 'ok'); };
    $('#srCopy', md.el).onclick = () => { navigator.clipboard.writeText($('#srMsg', md.el).value); toast('মেসেজ কপি হয়েছে', 'ok'); };
    $('#srSend', md.el).onclick = () => {
      const n = $('#srPhone', md.el).value.replace(/\D/g, '').replace(/^88/, '');
      if (!/^01\d{9}$/.test(n)) return toast('অভিভাবকের সঠিক নম্বর দিন', 'bad');
      window.open(`https://wa.me/88${n}?text=${encodeURIComponent($('#srMsg', md.el).value)}`, '_blank', 'noopener');
    };
    $('#srPrint', md.el).onclick = () => {
      document.body.classList.add('print-report');
      const done = () => { document.body.classList.remove('print-report'); removeEventListener('afterprint', done); };
      addEventListener('afterprint', done);
      print();
    };
    md.el.appendChild(xpBox);
  };
  draw();
  teamXpCard(xpBox, { S, uid: u.uid, self });
}

// for a student who forgot the password: set a new one and send it to them
function newPassword(S, u) {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  const md = modal(`<h2>নতুন পাসওয়ার্ড</h2>
    <p class="muted small">${esc(u.name || '')} · ${esc(u.phone || u.email || '')}<br>আগে নিশ্চিত হোন যে রিকোয়েস্টটা এই ছাত্রই করেছে (ওর নিজের নম্বর থেকে)।</p>
    <label class="field"><span>পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)</span><input id="npw" class="input" value="${100000 + (n[0] % 900000)}"></label>
    <button type="button" class="btn block" id="npGo">পাসওয়ার্ড বদলান</button><div id="npDone"></div>`, { locked: true });
  const go = md.el.querySelector('#npGo');
  go.onclick = async () => {
    const pw = md.el.querySelector('#npw').value.trim();
    if (pw.length < 6) return toast('কমপক্ষে ৬ অক্ষর দিন', 'bad');
    go.disabled = true;
    try {
      await S.setStudentPassword(u.uid, pw);
      const wa = u.whatsapp || u.phone;
      const text = `Orbit Academy: তোমার নতুন পাসওয়ার্ড ${pw}। লগইন করে পাসওয়ার্ড বদলে নাও।`;
      md.el.querySelector('#npDone').innerHTML = `<p><b>বদলানো হয়েছে।</b></p>${wa ? `<a class="btn block ghost" target="_blank" rel="noopener" href="https://wa.me/88${esc(wa)}?text=${encodeURIComponent(text)}">WhatsApp-এ ছাত্রকে পাঠান</a>` : ''}`;
    } catch (e) { toast(e.message, 'bad'); go.disabled = false; }
  };
}
