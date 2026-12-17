// The student's course dashboard (#/courses/mine): overview, courses, live classes, exams and
// results, payments and profile. Everything shown comes from the student's own records.
import { $, $$, esc, toBn, ic, icon, fmtDate, progressBar } from './ui.js';
import { sectionsOf, flat } from './course-data.js';
import { has, getProg, liveRow, tick, bindRec } from './course.js';
import { printInvoice } from './invoice.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const TABS = [['over', 'chart', 'ওভারভিউ'], ['courses', 'video', 'আমার কোর্স'], ['live', 'calendar', 'লাইভ ও রুটিন'], ['exam', 'exam', 'পরীক্ষা ও ফল'], ['pay', 'card', 'পেমেন্ট'], ['me', 'user', 'প্রোফাইল']];
const WAY = { bkash: 'বিকাশ', nagad: 'নগদ', rocket: 'রকেট' };
const KIND = { recharge: 'রিচার্জ', reward: 'পুরস্কার', refund: 'ফেরত', adjust: 'সংশোধন', plan: 'সাবস্ক্রিপশন', join: 'ক্যাম্পেইন', refer: 'রেফার পুরস্কার', cashback: 'ক্যাশব্যাক', code: 'গিফট কোড', gift: 'গিফট', pay: 'কেনাকাটা' };

export async function renderDash(C, all) {
  C.setTop('কোর্স ড্যাশবোর্ড', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const uid = C.user.uid;
  const mine = all.filter(has);
  const soft = (p, d) => p.catch(() => d);
  const [progs, conts, certs, tx, tops] = await Promise.all([
    Promise.all(mine.map((c) => getProg(c.id))),
    Promise.all(mine.map((c) => soft(C.S.getOne('courseContent', c.id), null))),
    Promise.all(mine.map((c) => soft(C.S.getOne('certs', `${c.id}_${uid}`), null))),
    soft(C.S.myTx(uid), []), soft(C.S.myTopups(uid), []),
  ]);
  const data = mine.map((c, i) => {
    const secs = conts[i] ? sectionsOf(conts[i]) : [];
    const lessons = flat(secs);
    const done = Object.keys(progs[i].done || {}).length;
    const total = lessons.length || c.lessonsCount || 0;
    return { c, p: progs[i], secs, lessons, done, total, pct: total ? Math.min(100, Math.round((done / total) * 100)) : 0, live: (conts[i] && conts[i].live) || [], cert: certs[i] };
  });
  const quizzes = data.flatMap((x) => Object.values(x.p.quiz || {}));
  const avg = quizzes.length ? Math.round((quizzes.reduce((a, q) => a + q.s / (q.n || 1), 0) / quizzes.length) * 100) : null;
  const lives = data.flatMap((x) => x.live.map((l) => ({ ...l, c: x.c }))).sort((a, b) => a.at - b.at);
  const upcoming = lives.filter((l) => l.at > Date.now() - 2 * 3600e3);
  const recorded = lives.filter((l) => l.rec).reverse();
  const streak = C.streak ? C.streak() : 0;
  const name = String(C.profile.name || 'শিক্ষার্থী').split(' ')[0];
  const resume = data.filter((x) => x.p.last).sort((a, b) => (b.p.at || 0) - (a.p.at || 0))[0] || data[0];
  const goTo = (x) => `#/course/${esc(x.c.id)}${x.p.last ? `/${esc(x.p.last)}` : ''}`;
  const none = (text) => `<div class="card empty-state"><div class="big">${icon('video')}</div>${text}<div class="spacer"></div><button class="btn" data-go="#/courses">সব কোর্স দেখো</button></div>`;
  const courseCards = () => `<div class="sd-grid">${data.map((x) => `<div class="card sd-course"><span class="sd-cv" style="${x.c.cover ? `background-image:url('${esc(x.c.cover)}')` : ''}">${x.c.cover ? '' : icon('video')}</span><b>${esc(x.c.title)}</b><span class="small muted">${esc(x.c.teacher || '')}</span>${progressBar(x.pct, x.pct >= 100 ? 'ok' : '')}<div class="row-between"><span class="small">${toBn(x.pct)}% সম্পন্ন · ${toBn(x.done)}/${toBn(x.total)}</span>${x.cert ? `<button class="linkbtn small" data-go="#/cert/${esc(x.c.id)}_${esc(uid)}">সার্টিফিকেট</button>` : ''}</div><button class="btn block" data-go="${goTo(x)}">${ic('play')} ক্লাস শুরু করো</button></div>`).join('')}</div>`;

  const view = {
    over: () => (!mine.length ? none('এখনো কোনো কোর্স নেওনি।') : `
      <div class="sd-hello"><div class="grow"><span>স্বাগতম,</span><h2>${esc(name)}</h2><p>${streak ? `টানা ${toBn(streak)} দিন পড়ছ — ধরে রাখো।` : 'আজ একটা ক্লাস দিয়ে শুরু করো।'}</p></div></div>
      ${resume ? (() => { const l = resume.lessons.find((q) => q.id === resume.p.last); return `<div class="card sd-resume"><div class="grow"><span class="small muted">পড়া চালিয়ে যাও</span><b>${esc(l ? l.title : resume.c.title)}</b><span class="small muted">${esc(resume.c.title)} · ${toBn(resume.pct)}% সম্পন্ন</span>${progressBar(resume.pct)}</div><button class="btn" data-go="${goTo(resume)}">${ic('play')} চালিয়ে যাও</button></div>`; })() : ''}
      <div class="sd-kpis"><div><b>${toBn(mine.length)}</b><span>কোর্স নিয়েছ</span></div><div><b>${toBn(data.reduce((a, x) => a + x.done, 0))}</b><span>ক্লাস শেষ</span></div><div><b>${avg === null ? '—' : `${toBn(avg)}%`}</b><span>কুইজে গড়</span></div><div><b>${toBn(data.filter((x) => x.cert).length)}</b><span>সার্টিফিকেট</span></div></div>
      ${upcoming.length ? `<div class="card"><h3>সামনের লাইভ ক্লাস</h3>${upcoming.slice(0, 3).map((l) => liveRow(l, l.c)).join('')}</div>` : ''}`),
    courses: () => (!mine.length ? none('এখনো কোনো কোর্স নেওনি।') : courseCards()),
    live: () => `<div class="card"><h3>সামনের লাইভ ক্লাস</h3>${upcoming.length ? upcoming.map((l) => liveRow(l, l.c)).join('') : '<p class="muted small">এখন কোনো লাইভ ক্লাস ঠিক করা নেই।</p>'}</div>
      <div class="card"><h3>আগের ক্লাসের রেকর্ডিং</h3>${recorded.length ? recorded.slice(0, 20).map((l) => liveRow(l, l.c)).join('') : '<p class="muted small">এখনো কোনো রেকর্ডিং নেই।</p>'}</div>`,
    exam: () => '<div class="spinner"></div>',
    pay: () => {
      const rows = [...tx].sort((a, b) => b.at - a.at);
      return `<div class="card"><h3>কেনাকাটা ও ট্রানজেকশন</h3>${rows.length ? `<div class="tbl-wrap"><table class="tbl"><tr><th>তারিখ</th><th>বিবরণ</th><th>টাকা</th><th></th></tr>${rows.map((t, i) => `<tr><td>${fmtDate(t.at)}</td><td>${esc(t.note || KIND[t.kind] || '')}</td><td class="${t.amount < 0 ? '' : 'ok-text'}">${t.amount < 0 ? '−' : '+'}${fmtTk(Math.abs(t.amount))}</td><td>${t.amount < 0 ? `<button class="btn small ghost" data-inv="${i}">রসিদ</button>` : ''}</td></tr>`).join('')}</table></div>` : '<p class="muted small">এখনো কোনো ট্রানজেকশন নেই।</p>'}</div>
        <div class="card"><h3>রিচার্জের রিকোয়েস্ট</h3>${tops.length ? `<div class="tbl-wrap"><table class="tbl"><tr><th>তারিখ</th><th>মাধ্যম</th><th>TrxID</th><th>টাকা</th><th>অবস্থা</th></tr>${[...tops].sort((a, b) => b.at - a.at).map((t) => `<tr><td>${fmtDate(t.at)}</td><td>${esc(WAY[t.way] || t.way || '')}</td><td>${esc(t.trx || '')}</td><td>${fmtTk(t.amount)}</td><td><span class="chip ${t.status === 'open' ? 'warn' : t.status === 'rejected' ? '' : 'ok'}">${t.status === 'open' ? 'চেক চলছে' : t.status === 'rejected' ? 'বাতিল' : 'যোগ হয়েছে'}</span></td></tr>`).join('')}</table></div>` : '<p class="muted small">কোনো রিকোয়েস্ট নেই।</p>'}<div class="row" style="margin-top:10px"><button class="btn" data-go="#/wallet">${ic('wallet')} ওয়ালেট ও রিচার্জ</button></div></div>`;
    },
    me: () => `<div class="card"><h3>${esc(C.profile.name || '')}</h3><p class="muted">${esc(C.profile.phone || C.user.email || '')}${C.profile.level ? ` · ${esc(C.profile.level.toUpperCase())}` : ''}</p><div class="row" style="flex-wrap:wrap"><button class="btn" data-go="#/profile">${ic('edit')} প্রোফাইল ও পাসওয়ার্ড</button><button class="btn ghost" data-go="#/wallet">${ic('wallet')} ওয়ালেট</button><button class="btn ghost" data-go="#/orders">${ic('book')} বইয়ের অর্ডার</button></div></div>`,
  };

  // pending and finished exams, written work, and the place on each course's merit list
  async function exams() {
    if (!mine.length) return none('পরীক্ষা দেখতে আগে একটা কোর্স নাও।');
    const extra = await Promise.all(data.map(async (x) => {
      const tasks = x.lessons.filter((l) => l.task);
      const [board, subs] = await Promise.all([soft(C.S.list('courseBoard', 'cid', x.c.id), []), Promise.all(tasks.map((l) => soft(C.S.getOne('courseSubs', `${x.c.id}_${l.id}_${uid}`), null)))]);
      const sum = {};
      for (const r of board) { const q = sum[r.uid] || (sum[r.uid] = { uid: r.uid, s: 0, secs: 0 }); q.s += r.s; q.secs += r.secs || 0; }
      const rank = Object.values(sum).sort((a, b) => b.s - a.s || a.secs - b.secs);
      return { tasks, subs, place: rank.findIndex((q) => q.uid === uid) + 1, of: rank.length };
    }));
    const line = (x, l, right, kind = 'MCQ') => `<div class="row-between qrow"><button class="linkbtn sd-left" data-go="#/course/${esc(x.c.id)}/${esc(l.id)}">${esc(l.title)}<small class="muted">${esc(x.c.title)} · ${kind}</small></button>${right}</div>`;
    const todo = []; const done = [];
    data.forEach((x, i) => {
      for (const l of x.lessons.filter((q) => (q.quiz || []).length)) {
        const r = (x.p.quiz || {})[l.id];
        if (r) done.push(line(x, l, `<span class="chip ok">${toBn(r.s)}/${toBn(r.n)}</span>`)); else todo.push(line(x, l, `<span class="chip warn">${l.liveAt > Date.now() ? `লাইভ ${fmtDate(l.liveAt)}` : 'MCQ বাকি'}</span>`));
      }
      extra[i].tasks.forEach((l, k) => {
        const s = extra[i].subs[k];
        if (!s) todo.push(line(x, l, '<span class="chip warn">লিখিত বাকি</span>', 'লিখিত')); else done.push(line(x, l, s.checked ? `<span class="chip ok">${toBn(s.marks)}/${toBn(s.outOf)}</span>` : '<span class="chip">খাতা দেখা হচ্ছে</span>', 'লিখিত'));
      });
    });
    const places = data.map((x, i) => (extra[i].place ? `<div class="row-between qrow"><span>${esc(x.c.title)}</span><b>${toBn(extra[i].place)} / ${toBn(extra[i].of)}</b></div>` : '')).join('');
    return `${places ? `<div class="card"><h3>মেরিট লিস্টে তোমার স্থান</h3>${places}</div>` : ''}<div class="card"><h3>বাকি পরীক্ষা (${toBn(todo.length)})</h3>${todo.join('') || '<p class="muted small">কোনো পরীক্ষা বাকি নেই।</p>'}</div><div class="card"><h3>রেজাল্ট</h3>${done.join('') || '<p class="muted small">এখনো কোনো পরীক্ষা দাওনি।</p>'}</div>`;
  }

  let tab = sessionStorage.getItem('orbit_sd') || 'over';
  if (!view[tab]) tab = 'over';
  C.root.innerHTML = `<div class="sd ${localStorage.getItem('orbit_sd_mini') ? 'mini' : ''}"><nav class="sd-side" aria-label="ড্যাশবোর্ড">${TABS.map(([k, i, n]) => `<button data-t="${k}" title="${n}">${ic(i)}<span>${n}</span></button>`).join('')}<button class="sd-fold" type="button" title="মেনু ছোট/বড়">${ic('menu')}<span>ছোট করো</span></button></nav><div class="sd-main"></div></div>`;
  const main = $('.sd-main', C.root);
  const bind = () => {
    $$('[data-go]', main).forEach((b) => b.onclick = () => C.go(b.dataset.go));
    bindRec(); tick();
    const sorted = [...tx].sort((a, b) => b.at - a.at);
    $$('[data-inv]', main).forEach((b) => b.onclick = () => { const t = sorted[+b.dataset.inv]; printInvoice({ no: String(t.id || t.at).slice(-10).toUpperCase(), at: t.at, name: C.profile.name, phone: C.profile.phone, item: t.note || KIND[t.kind], amount: fmtTk(Math.abs(t.amount)), how: 'ওয়ালেট থেকে' }); });
  };
  const show = async (k) => {
    tab = k; sessionStorage.setItem('orbit_sd', k);
    $$('[data-t]', C.root).forEach((b) => b.classList.toggle('on', b.dataset.t === k));
    main.innerHTML = view[k](); bind();
    if (k === 'exam') { const html = await exams(); if (tab === 'exam' && main.isConnected) { main.innerHTML = html; bind(); } }
  };
  $$('[data-t]', C.root).forEach((b) => b.onclick = () => show(b.dataset.t));
  $('.sd-fold', C.root).onclick = () => { const mini = $('.sd', C.root).classList.toggle('mini'); localStorage.setItem('orbit_sd_mini', mini ? '1' : ''); };
  show(tab);
}
