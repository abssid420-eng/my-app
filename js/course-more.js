// Course extras that stand on their own: the ad landing page and the free model test (for visitors
// from Facebook), badges and points, flashcards and the formula sheet.
import { $, $$, esc, toBn, toast, ic, icon, once, openVideo } from './ui.js';
import { LEVELS, CTYPES, outlineOf, flat, priceNow, oldPrice } from './course-data.js';
import { qText, qOpt, qExpl } from './course-extra.js';
import { normalizePhone } from './store.js';
import * as pixel from './pixel.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
const L = 'কখগঘ';

async function load(X, id) {
  X.root.innerHTML = '<div class="spinner"></div>';
  const c = await X.S.getOne('courses', id).catch(() => null);
  if (!c || !c.published || (c.demo && !X.staff)) { X.root.innerHTML = '<div class="card">কোর্সটি পাওয়া যায়নি।</div>'; return null; }
  return c;
}
// a visitor asks to be called (the team sees it with the other enquiries: বই ও অর্ডার → বাল্ক অনুরোধ)
function leadForm(el, X, c, { note, button, done }) {
  el.innerHTML = `<div class="card lead"><input class="input" id="ldN" placeholder="তোমার নাম" maxlength="40"><input class="input" id="ldP" inputmode="tel" placeholder="মোবাইল নম্বর (01XXXXXXXXX)"><button class="btn block" id="ldGo">${button}</button><p class="small muted">নম্বরটা শুধু এই কোর্স নিয়ে যোগাযোগের জন্য।</p></div>`;
  $('#ldGo', el).onclick = once($('#ldGo', el), async () => {
    const name = $('#ldN', el).value.trim(); const phone = normalizePhone($('#ldP', el).value);
    if (!name) return toast('নাম লেখো', 'bad');
    if (!phone) return toast('সঠিক মোবাইল নম্বর লেখো', 'bad');
    try { await X.S.setOne('quotes', X.S.newId('quotes'), { inst: 'কোর্স', name: name.slice(0, 40), phone, district: '', items: [c.title.slice(0, 80)], note: note().slice(0, 200), status: 'new', at: Date.now() }, false); } catch { /* the page still goes on */ }
    pixel.lead && pixel.lead(c.title);
    return done();
  });
}

// ---------------- #/cl/<course> : the page a Facebook ad opens ----------------
export async function renderCourseLanding(X, id) {
  X.setTop('কোর্স', false);
  const c = await load(X, id);
  if (!c) return;
  const secs = outlineOf(c); const all = flat(secs);
  const p = priceNow(c); const old = oldPrice(c);
  pixel.viewProduct({ ...c, price: p }, 'course');
  const rv = (await X.S.list('courseReviews', 'cid', c.id).catch(() => [])).filter((r) => !r.hidden && r.stars >= 4).slice(0, 4);
  const free = all.find((l) => l.free && l.video);
  const cta = `<a class="btn big block lc-cta" href="#/course/${esc(c.id)}">${ic('unlock')} এখনই ভর্তি হও — ${p ? fmtTk(p) : 'ফ্রি'}${old ? ` <s>${fmtTk(old)}</s>` : ''}</a>`;
  X.root.innerHTML = `<section class="lc-hero"><span class="chip">${esc(LEVELS[c.level || ''])} · ${esc(CTYPES[c.type || 'recorded'])}</span><h1>${esc(c.title)}</h1><p>${esc(c.teacher || '')}</p>
      <div class="lc-nums"><span><b>${toBn(all.length)}</b>লেসন</span><span><b>${toBn(all.filter((l) => l.hasQuiz).length)}</b>পরীক্ষা</span><span><b>${toBn(secs.length)}</b>অধ্যায়</span></div>
      ${c.saleUntil > Date.now() && p < c.price ? `<p>⏰ অফার শেষ: ${new Date(c.saleUntil).toLocaleString('bn-BD')}</p>` : ''}${cta}
      <div class="row" style="justify-content:center">${c.trailer ? '<button class="btn ghost small" id="lcT">▶ পরিচিতি ভিডিও</button>' : ''}${free ? '<button class="btn ghost small" id="lcF">▶ ফ্রি ডেমো ক্লাস</button>' : ''}${(c.sample || []).length ? `<a class="btn ghost small" href="#/free/${esc(c.id)}">📝 ফ্রি মডেল টেস্ট দাও</a>` : ''}</div></section>
    ${(c.highlights || []).length ? `<div class="card"><h3>✨ যা পাবে</h3><ul class="bk-hl two">${c.highlights.map((h) => `<li>${ic('check')} ${esc(h)}</li>`).join('')}</ul></div>` : ''}
    <div class="card"><h3>🎓 কোর্সের সাথে</h3><ul class="bk-hl two">${['যতবার খুশি ভিডিও দেখা', 'সময় ধরে MCQ পরীক্ষা ও ভুল খাতা', 'প্রশ্ন করলে শিক্ষকের উত্তর', 'পড়ার প্ল্যান ও অগ্রগতি', ...(c.certificate ? ['সমাপনী সার্টিফিকেট'] : [])].map((h) => `<li>${ic('check')} ${h}</li>`).join('')}</ul></div>
    ${rv.length ? `<div class="card"><h3>⭐ ছাত্রদের কথা</h3>${rv.map((r) => `<div class="rv"><b>${esc(r.name)}</b> ${'★'.repeat(r.stars)}<p>${esc(r.text || '')}</p></div>`).join('')}</div>` : ''}
    ${(c.faq || []).map((f) => `<details class="card sec"><summary>${esc(f.q)}</summary><p class="pre">${esc(f.a)}</p></details>`).join('')}
    <h3 class="center">📞 কিছু জানতে চাও? আমরা ফোন করব</h3><div id="lcLead"></div>${cta}`;
  if ($('#lcT', X.root)) $('#lcT', X.root).onclick = () => openVideo(c.trailer, c.title);
  if ($('#lcF', X.root)) $('#lcF', X.root).onclick = () => openVideo(free.video, `ফ্রি ডেমো: ${free.title}`);
  leadForm($('#lcLead', X.root), X, c, { note: () => 'ল্যান্ডিং পেজ থেকে ফোন চেয়েছে', button: '📞 আমাকে ফোন করুন', done: () => { $('#lcLead', X.root).innerHTML = '<div class="card ok-text center">✅ ধন্যবাদ! শিগগিরই ফোন করব।</div>'; } });
}

// ---------------- #/free/<course> : a free model test, the result, then the course ----------------
export async function renderFreeTest(X, id) {
  X.setTop('ফ্রি মডেল টেস্ট', true);
  const c = await load(X, id);
  if (!c) return;
  const qs = c.sample || [];
  if (!qs.length) { X.root.innerHTML = '<div class="card">এই কোর্সে এখনো ফ্রি টেস্ট নেই।</div>'; return; }
  let end = 0;
  X.root.innerHTML = `<div class="card center"><h2>📝 ${esc(c.title)}</h2><p>${toBn(qs.length)}টি প্রশ্ন · ${toBn(qs.length)} মিনিট · একদম ফ্রি</p><button class="btn big" id="fs">পরীক্ষা শুরু করো</button></div>`;
  const result = (pick) => {
    const s = qs.filter((q, i) => pick[i] === q.a).length; const p = priceNow(c);
    X.root.innerHTML = `<div class="card qres"><h2>${toBn(s)} / ${toBn(qs.length)}</h2><p>${s / qs.length >= 0.8 ? 'দারুণ! 🎉' : s / qs.length >= 0.4 ? 'ভালো চেষ্টা 👍' : 'আরেকটু অনুশীলন দরকার 💪'}</p></div>
      <div class="card center"><h3>পুরো প্রস্তুতি নিতে</h3><p>${esc(c.title)}</p><a class="btn big block" href="#/course/${esc(c.id)}">${ic('unlock')} কোর্সটি দেখো — ${p ? fmtTk(p) : 'ফ্রি'}</a></div>
      ${qs.map((q, i) => `<div class="card"><div class="pre"><b>${toBn(i + 1)}.</b> ${qText(q)}</div>${q.o.map((_, j) => `<div class="qopt ${j === q.a ? 'right' : pick[i] === j ? 'wrong' : ''}">${L[j]}) ${qOpt(q, j)}</div>`).join('')}${q.e ? `<div class="small ex">💡 ${qExpl(q)}</div>` : ''}</div>`).join('')}`;
    window.scrollTo(0, 0);
  };
  const submit = () => {
    const pick = qs.map((q, i) => { const r = $(`input[name="f${i}"]:checked`, X.root); return r ? +r.value : -1; });
    const s = qs.filter((q, i) => pick[i] === q.a).length;
    end = 0;
    X.root.innerHTML = '<h3 class="center">ফলাফল দেখতে নাম আর নম্বর দাও</h3><div id="fl"></div>';
    leadForm($('#fl', X.root), X, c, { note: () => `ফ্রি টেস্টে ${s}/${qs.length}`, button: 'ফলাফল দেখো', done: () => result(pick) });
  };
  $('#fs', X.root).onclick = () => {
    end = Date.now() + qs.length * 60000;
    X.root.innerHTML = `<div class="card qtimer">⏱ <b id="ft"></b></div>${qs.map((q, i) => `<div class="card"><div class="pre"><b>${toBn(i + 1)}.</b> ${qText(q)}</div>${q.o.map((_, j) => `<label class="qopt"><input type="radio" name="f${i}" value="${j}"> ${L[j]}) ${qOpt(q, j)}</label>`).join('')}</div>`).join('')}<button class="btn big block" id="fd">জমা দাও</button>`;
    $('#fd', X.root).onclick = submit;
    const clock = () => { const x = $('#ft', X.root); if (!x || !end) return; const s = Math.max(0, Math.round((end - Date.now()) / 1000)); x.textContent = `${toBn(Math.floor(s / 60))}:${toBn(String(s % 60).padStart(2, '0'))}`; if (!s) return submit(); return setTimeout(clock, 500); };
    clock();
  };
}

// ---------------- points, badges ----------------
export function pointsOf(pg) {
  return Object.keys(pg.done || {}).length * 10 + Object.values(pg.quiz || {}).reduce((a, r) => a + Math.round(r.s * 2), 0) + Object.keys(pg.att || {}).length * 15;
}
export function badgesOf(pg, total) {
  const done = Object.values(pg.done || {}); const quiz = Object.values(pg.quiz || {});
  const days = [...new Set(done.map((t) => new Date(t).setHours(0, 0, 0, 0)))].sort((a, b) => a - b);
  let run = 0; let best = 0; days.forEach((d, i) => { run = i && Math.round((d - days[i - 1]) / 86400000) === 1 ? run + 1 : 1; best = Math.max(best, run); });
  return [
    ['🌱', 'প্রথম পা', 'প্রথম লেসন শেষ', done.length >= 1], ['📚', 'মনোযোগী', '৫টি লেসন', done.length >= 5],
    ['🔥', 'টানা ৩ দিন', 'পরপর ৩ দিন পড়া', best >= 3], ['⚡', 'টানা ৭ দিন', 'পরপর ৭ দিন পড়া', best >= 7],
    ['🎯', 'নিখুঁত', 'একটা পরীক্ষায় পূর্ণ নম্বর', quiz.some((r) => r.n >= 5 && r.s >= r.n)], ['🌓', 'অর্ধেক পথ', 'কোর্সের অর্ধেক', total > 1 && done.length >= total / 2],
    ['🏆', 'বিজয়ী', 'পুরো কোর্স শেষ', total > 0 && done.length >= total], ['🎙️', 'হাজির', '৩টি লাইভ ক্লাস', Object.keys(pg.att || {}).length >= 3],
  ];
}
export const badgeCard = (pg, total) => `<div class="card"><div class="row-between"><h3>🎖️ আমার ব্যাজ</h3><span class="chip ok">${toBn(pointsOf(pg))} পয়েন্ট</span></div><div class="badges">${badgesOf(pg, total).map(([i, n, how, on]) => `<div class="bdg ${on ? 'on' : ''}" title="${how}"><i>${i}</i><b>${n}</b><small>${how}</small></div>`).join('')}</div></div>`;
// the best of the last seven days, from first attempts on the merit list
export function weekBest(board) {
  const sum = {};
  for (const r of board.filter((x) => x.at > Date.now() - 7 * 86400000)) { const x = sum[r.uid] || (sum[r.uid] = { uid: r.uid, name: r.name, s: 0 }); x.s += r.s; }
  return Object.values(sum).sort((a, b) => b.s - a.s).slice(0, 3);
}

// ---------------- flashcards ----------------
export const cardsOf = (text) => String(text || '').split('\n').map((l) => l.split('|')).filter((x) => x.length > 1 && x[0].trim()).map(([f, ...b]) => ({ f: f.trim(), b: b.join('|').trim() }));
export function flashcards(el, cards) {
  let queue = cards.slice(); let flipped = false; let known = 0;
  const draw = () => {
    if (!queue.length) { el.innerHTML = `<div class="card center"><h2>🎉 সব কার্ড শেখা হলো!</h2><button class="btn" id="fr">আবার</button></div>`; $('#fr', el).onclick = () => { queue = cards.slice(); known = 0; flipped = false; draw(); }; return; }
    const c = queue[0];
    el.innerHTML = `<div class="card center"><p class="small muted">${toBn(known)}/${toBn(cards.length)} শেখা</p><button class="fcard ${flipped ? 'back' : ''}" id="fc">${esc(flipped ? c.b : c.f)}</button><p class="small muted">${flipped ? '' : 'উত্তর দেখতে কার্ডে চাপো'}</p>${flipped ? '<div class="row" style="justify-content:center"><button class="btn ghost" id="fn">আবার দেখব</button><button class="btn" id="fk">পারি ✓</button></div>' : ''}</div>`;
    $('#fc', el).onclick = () => { flipped = !flipped; draw(); };
    if ($('#fk', el)) { $('#fk', el).onclick = () => { queue.shift(); known++; flipped = false; draw(); }; $('#fn', el).onclick = () => { queue.push(queue.shift()); flipped = false; draw(); }; }
  };
  draw();
}
export const formulaSheet = (el, c, text) => {
  el.innerHTML = `<div class="card formula"><div class="row-between"><h3>📐 সূত্র ও সারসংক্ষেপ</h3><button class="btn small ghost" id="fp">🖨️ প্রিন্ট</button></div><h4>${esc(c.title)}</h4><p class="pre">${esc(text)}</p></div>`;
  $('#fp', el).onclick = () => window.print();
};
