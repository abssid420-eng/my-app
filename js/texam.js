// Student side of teacher-made exams: the list of exams teachers sent, a timed MCQ part, a written
// part answered on paper (photos of the answer script are sent), and the result — MCQ at once,
// the written part after the teacher marks it.
import { celebrateOnce } from './celebrate.js';
import { guardExam } from './exam-guard.js';
import { $, $$, esc, toBn, toast, modal, confirmBox, questionHtml, ic, icon, fmtTime, fmtDate, compressImage, savingText, stimLayout, spreadTopics, optionOrder, permuteOpts } from './ui.js';

let C = null; // { S, user, profile, root, go, setTop, setLeave }
export const setTexCtx = (ctx) => { C = ctx; };
const stKey = () => 'mcqpro_tex_' + C.user.uid;
export const runningTex = () => { try { return JSON.parse(localStorage.getItem(stKey()) || 'null'); } catch { return null; } };
const subIdOf = (eid) => `${eid}_${C.user.uid}`;
const overdue = (e) => e.due && Date.now() > new Date(e.due + 'T23:59:59+06:00').getTime();
let photos = {}; // written-part photos while the exam runs: { cqIndex: [dataURL] }

async function myExams() {
  const [list, subs] = await Promise.all([C.S.listHas('texams', 'to', C.user.uid).catch(() => []), C.S.list('tsubs', 'uid', C.user.uid).catch(() => [])]);
  const done = new Map(subs.map((s) => [s.eid, s]));
  return list.map((e) => ({ ...e, sub: done.get(e.id) || null })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

// a card on the home page when a teacher has sent something not yet taken
export async function fillCard(slot) {
  if (!slot) return;
  const list = await myExams().catch(() => []);
  const open = list.filter((e) => !e.sub && !overdue(e));
  const checked = list.filter((e) => e.sub && e.sub.status === 'checked' && !e.sub.seen);
  if (!open.length && !list.length) { slot.innerHTML = ''; return; }
  slot.innerHTML = `<button class="tex-card ${open.length ? 'hot' : ''}" id="texGo"><span class="tex-ico">${icon('edit')}</span>
    <span class="grow"><b>শিক্ষকের দেওয়া পরীক্ষা</b><span>${open.length ? `${toBn(open.length)}টি পরীক্ষা দেওয়া বাকি` : `${toBn(list.length)}টি পরীক্ষা`}${checked.length ? ` · ${toBn(checked.length)}টির খাতা দেখা হয়েছে` : ''}</span></span>${open.length ? `<em>${toBn(open.length)}</em>` : ''}${ic('next')}</button>`;
  $('#texGo').onclick = () => C.go('#/tex');
}

// ---------------- list ----------------
export async function renderTexList() {
  C.setTop('শিক্ষকের দেওয়া পরীক্ষা', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const list = await myExams();
  const row = (e) => { const s = e.sub; const st = s ? (s.status === 'submitted' ? ['warn', 'খাতা দেখা চলছে'] : ['ok', 'ফল এসেছে']) : overdue(e) ? ['bad', 'সময় শেষ'] : ['', 'দেওয়া বাকি'];
    return `<button class="tex-row" data-e="${esc(e.id)}"><span class="grow"><b>${esc(e.title)}</b><span class="small muted">${esc(e.tname || '')} · ${toBn(e.nMcq || 0)} MCQ${e.nCq ? ` + ${toBn(e.nCq)} লিখিত` : ''} · ${toBn(e.minutes)} মিনিট${e.due ? ` · শেষ তারিখ ${fmtDate(new Date(e.due + 'T23:59').getTime())}` : ''}</span></span>
      ${s ? `<span class="tx-stat"><b>${toBn(s.score)}/${toBn(s.total)}</b><span>MCQ</span></span>` : ''}<span class="chip ${st[0]}">${st[1]}</span></button>`; };
  const open = list.filter((e) => !e.sub && !overdue(e));
  const rest = list.filter((e) => !open.includes(e));
  C.root.innerHTML = list.length ? `${open.length ? `<div class="section-h"><h3>দেওয়া বাকি</h3></div><div class="tex-list">${open.map(row).join('')}</div>` : ''}
    ${rest.length ? `<div class="section-h"><h3>আগের</h3></div><div class="tex-list">${rest.map(row).join('')}</div>` : ''}`
    : `<div class="card empty-state"><div class="big">${icon('edit')}</div>এখনো কোনো শিক্ষক পরীক্ষা পাঠাননি।<br><span class="small muted">লাইভ শিক্ষকের কাছে ক্লাস নিলে তিনি এখানে পরীক্ষা পাঠাতে পারবেন।</span></div>`;
  $$('[data-e]').forEach((b) => b.onclick = () => C.go('#/tex/' + b.dataset.e));
}

// ---------------- one exam: start, or the result ----------------
export async function renderTex(id) {
  C.setTop('শিক্ষকের পরীক্ষা', true);
  C.root.innerHTML = '<div class="spinner"></div>';
  const e = await C.S.getOne('texams', id).catch(() => null);
  if (!e) { C.root.innerHTML = '<div class="card">পরীক্ষাটি পাওয়া যায়নি।</div>'; return; }
  const sub = await C.S.getOne('tsubs', subIdOf(id)).catch(() => null);
  if (sub) return renderResult(e, sub);
  const late = overdue(e);
  C.root.innerHTML = `<section class="full-hero"><span class="small">${ic('user')} ${esc(e.tname || 'শিক্ষক')} পাঠিয়েছেন · ${fmtDate(e.createdAt)}</span><h2>${esc(e.title)}</h2>
      ${e.info ? `<p style="white-space:pre-line">${esc(e.info)}</p>` : ''}
      <div class="full-stats"><span><b>${toBn(e.nMcq || 0)}</b> MCQ</span>${e.nCq ? `<span><b>${toBn(e.nCq)}</b> লিখিত (${toBn(e.cqMax)} নম্বর)</span>` : ''}<span><b>${toBn(e.minutes)}</b> মিনিট</span>${e.due ? `<span>শেষ তারিখ <b>${fmtDate(new Date(e.due + 'T23:59').getTime())}</b></span>` : ''}</div></section>
    ${e.nCq ? `<div class="card demo-note small">${ic('image')} লিখিত অংশ খাতায় লিখবে, তারপর প্রতিটি প্রশ্নের উত্তরের পাতার ছবি তুলে দেবে (একটা প্রশ্নে কয়েকটা পাতাও দেওয়া যায়)। খাতা আর কলম সাথে রাখো। ছবি দেওয়ার পর জমা দেওয়ার আগে পেজ রিফ্রেশ কোরো না।</div>` : ''}
    ${late ? '<div class="card bad-text">শেষ তারিখ পার হয়ে গেছে — এই পরীক্ষা আর দেওয়া যাবে না।</div>' : `<button class="btn block big" id="texStart">${ic('check')} পরীক্ষা শুরু করো</button>`}`;
  if ($('#texStart')) $('#texStart').onclick = async () => {
    if (!(await confirmBox(`<b>${esc(e.title)}</b><br>সময় ${toBn(e.minutes)} মিনিট। শুরু করলে সময় চলতে থাকবে, আর একবারই দেওয়া যাবে। প্রস্তুত?`, 'শুরু করো', 'পরে'))) return;
    const qd = await C.S.getOne('texamQs', id).catch(() => null);
    if (!qd) return toast('প্রশ্ন আনা যায়নি', 'bad');
    const mcq = qd.mcq || [];
    // own order and option order for each student, same-topic questions not side by side
    const order = e.shuffle ? spreadTopics(mcq.map((q, i) => ({ ...q, _i: i }))).map((q) => q._i) : mcq.map((_, i) => i);
    const perms = order.map((i) => (e.shuffle ? optionOrder(mcq[i]) : [0, 1, 2, 3]));
    photos = {};
    localStorage.setItem(stKey(), JSON.stringify({ eid: id, order, perms, picks: Array(order.length).fill(-1), start: Date.now(), end: Date.now() + e.minutes * 60000 }));
    C.go('#/texx/' + id);
  };
}

// ---------------- taking the exam ----------------
export async function renderTexRun(id) {
  const state = runningTex();
  if (!state || state.eid !== id) return C.go('#/tex/' + id);
  C.setTop('শিক্ষকের পরীক্ষা', false);
  C.root.innerHTML = '<div class="spinner"></div>';
  const [e, qd] = await Promise.all([C.S.getOne('texams', id), C.S.getOne('texamQs', id)]);
  if (!e || !qd) { C.root.innerHTML = '<div class="card">প্রশ্ন আনা যায়নি।</div>'; return; }
  const mcq = qd.mcq || [];
  const cq = qd.cq || [];
  const qs = state.order.map((i, j) => permuteOpts(mcq[i], state.perms[j]));
  const lay = stimLayout(qs);
  const persist = () => localStorage.setItem(stKey(), JSON.stringify(state));
  const answered = () => state.picks.filter((p) => p >= 0).length;
  C.root.innerHTML = `
    <div class="runbar"><span class="timer" id="tm">--:--</span><span class="small grow"><b id="an">${toBn(answered())}</b>/${toBn(qs.length)} MCQ${cq.length ? ` · লিখিত <b id="ph">${toBn(Object.values(photos).flat().length)}</b> ছবি` : ''}</span></div>
    <p class="muted small" style="margin:0 4px 10px">${esc(e.title)} · ${esc(e.tname || '')}</p>
    ${qs.length ? `<div class="full-sec">MCQ — ${toBn(qs.length)}টি</div>${qs.map((q, i) => `<div id="tq${i}">${questionHtml(q, { number: i + 1, picked: state.picks[i], ...lay[i] })}</div>`).join('')}` : ''}
    ${cq.length ? `<div class="full-sec">লিখিত অংশ — খাতায় লিখে ছবি দাও</div>${cq.map((c, i) => `<div class="card cq-ans"><div class="row-between"><b>প্রশ্ন ${toBn(i + 1)}</b><span class="small muted">${toBn(c.marks)} নম্বর</span></div>
      <p style="white-space:pre-line;margin:6px 0">${esc(c.text)}</p>${c.img ? `<img src="${esc(c.img)}" class="cq-img" alt="">` : ''}
      <div class="khata" id="kh${i}"></div>
      <label class="btn ghost block" style="cursor:pointer">${ic('image')} খাতার ছবি তোলো / বাছো<input type="file" accept="image/*" capture="environment" multiple data-up="${i}" hidden></label></div>`).join('')}` : ''}
    <div style="height:70px"></div>
    <div class="bottombar"><button class="btn ok big" id="submit">${ic('check')} জমা দাও</button></div>`;
  qs.forEach((q, i) => {
    const box = $(`#tq${i}`);
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('.opt');
      if (!b) return;
      state.picks[i] = +b.dataset.opt;
      persist();
      $$('.opt', box).forEach((o) => o.classList.toggle('picked', +o.dataset.opt === state.picks[i]));
      $('#an').textContent = toBn(answered());
    });
  });
  const drawKhata = (i) => {
    const list = photos[i] || [];
    $(`#kh${i}`).innerHTML = list.map((p, k) => `<span class="kh-th"><img src="${p}" alt=""><button data-rm="${i}_${k}" aria-label="সরাও">✕</button></span>`).join('');
    $$(`#kh${i} [data-rm]`).forEach((b) => b.onclick = () => { const [a, k] = b.dataset.rm.split('_').map(Number); photos[a].splice(k, 1); drawKhata(a); if ($('#ph')) $('#ph').textContent = toBn(Object.values(photos).flat().length); });
  };
  cq.forEach((_, i) => drawKhata(i));
  $$('[data-up]').forEach((inp) => inp.onchange = async () => {
    const i = +inp.dataset.up;
    photos[i] = photos[i] || [];
    for (const f of inp.files) {
      if (photos[i].length >= 6) { toast('একটা প্রশ্নে সর্বোচ্চ ৬টি ছবি', 'bad'); break; }
      try { photos[i].push(await compressImage(f, 1300, 300000)); toast(`ছবি ছোট করা হলো (${savingText()}) — লেখা পরিষ্কার থাকবে`, 'ok'); } catch (er) { toast(er.message, 'bad'); }
    }
    inp.value = '';
    drawKhata(i);
    if ($('#ph')) $('#ph').textContent = toBn(Object.values(photos).flat().length);
  });
  let timer = null;
  let sent = false;
  let guard = null;
  const submit = async (auto) => {
    if (sent) return;
    if (!auto) {
      const left = qs.length - answered();
      const noPh = cq.filter((_, i) => !(photos[i] || []).length).length;
      const warn = [left ? `${toBn(left)}টি MCQ-র উত্তর দাওনি` : '', noPh ? `${toBn(noPh)}টি লিখিত প্রশ্নের ছবি দাওনি` : ''].filter(Boolean).join(', ');
      if (!(await confirmBox(warn ? `${warn}। তবুও জমা দেবে? একবার জমা দিলে আর বদলানো যাবে না।` : 'জমা দেবে? একবার জমা দিলে আর বদলানো যাবে না।', 'জমা দাও', 'না'))) return;
    }
    sent = true;
    clearInterval(timer);
    if (guard) guard.stop();
    C.setLeave(null);
    $('#submit').disabled = true;
    $('#submit').innerHTML = 'জমা হচ্ছে…';
    try { await sendAnswers(e, mcq, cq, state); }
    catch (er) { sent = false; $('#submit').disabled = false; $('#submit').innerHTML = `${ic('check')} আবার জমা দাও`; toast('জমা হয়নি: ' + er.message, 'bad'); }
  };
  const tick = () => {
    const el = $('#tm');
    if (!el) { clearInterval(timer); return; }
    const left = (state.end - Date.now()) / 1000;
    el.textContent = fmtTime(left);
    el.classList.toggle('low', left < 60);
    if (left <= 0) { clearInterval(timer); toast('সময় শেষ! যা দিয়েছ তা জমা হচ্ছে…'); submit(true); }
  };
  timer = setInterval(tick, 500);
  tick();
  guard = guardExam({ root: C.root, state, persist, submit: (a) => submit(a) });
  C.setLeave(() => { clearInterval(timer); guard.stop(); });
  $('#submit').onclick = () => submit(false);
}

async function sendAnswers(e, mcq, cq, state) {
  // answers back in the teacher's order and option order
  const picks = Array(mcq.length).fill(-1);
  state.order.forEach((orig, j) => { const p = state.picks[j]; if (p >= 0) picks[orig] = state.perms[j][p]; });
  const score = mcq.reduce((a, q, i) => a + (picks[i] === q.ans ? 1 : 0), 0);
  const sid = subIdOf(e.id);
  let nPages = 0;
  for (const [i, list] of Object.entries(photos)) for (const [n, img] of list.entries()) { await C.S.setOne(`tsubs/${sid}/pages`, `${i}_${n}`, { cq: +i, n, img }); nPages++; }
  const p = C.profile;
  await C.S.setOne('tsubs', sid, { eid: e.id, tid: e.tid, uid: C.user.uid, sname: p.name || '', sphone: p.phone || '', ssid: p.sid || '', picks, score, total: mcq.length,
    durS: Math.round((Math.min(Date.now(), state.end) - state.start) / 1000), at: Date.now(), nPages, status: cq.length ? 'submitted' : 'done' }, false);
  C.S.notify(e.tid, `পরীক্ষা জমা: ${p.name || 'ছাত্র'}`.slice(0, 120), `${e.title} · MCQ ${score}/${mcq.length}${cq.length ? ` · ${nPages}টি খাতার ছবি — দেখে নম্বর দিন` : ''}`, '#/sub/' + sid);
  localStorage.removeItem(stKey());
  photos = {};
  toast('জমা হয়েছে!', 'ok');
  C.go('#/tex/' + e.id);
}

// ---------------- result ----------------
async function renderResult(e, s) {
  C.setTop('পরীক্ষার ফল', true);
  if (s.total && s.score / s.total >= 0.8) setTimeout(() => {
    const p = Math.round((s.score / s.total) * 100);
    const card = C.root.querySelector('.card'); if (card) card.classList.add('win-card');
    celebrateOnce('tex_' + s.id, { level: p === 100 ? 'perfect' : p >= 90 ? 'target' : 'pass', score: s.score, total: s.total, name: (C.profile || {}).name,
      sub: `${e.tname || 'শিক্ষক'}-এর পরীক্ষায় ${toBn(p)}%!`, badges: [p === 100 ? 'সব সঠিক' : '', 'শিক্ষক তোমার ফল দেখবেন'].filter(Boolean) });
  }, 400);
  const qd = e.showAns !== false || s.status === 'checked' ? await C.S.getOne('texamQs', e.id).catch(() => null) : null;
  const mcq = (qd && qd.mcq) || [];
  const cq = (qd && qd.cq) || [];
  const pct = s.total ? Math.round((s.score / s.total) * 100) : 0;
  const color = pct >= 80 ? 'var(--ok)' : pct >= 50 ? 'var(--warn)' : 'var(--bad)';
  const pages = e.nCq ? await C.S.list(`tsubs/${s.id}/pages`).catch(() => []) : [];
  C.root.innerHTML = `
    <div class="card" style="text-align:center"><p class="small muted" style="margin:0">${esc(e.title)} · ${esc(e.tname || '')}</p>
      ${s.total ? `<div class="score-ring" style="background:conic-gradient(${color} ${pct}%, var(--line) 0)"><div class="in"><div><b>${toBn(s.score)}</b><div class="muted small">/${toBn(s.total)} MCQ</div></div></div></div>` : ''}
      ${e.nCq ? (s.status === 'checked' ? `<div class="grade-badge ok">লিখিত: ${toBn(s.cqTotal || 0)}/${toBn(e.cqMax)}</div>` : `<div class="grade-badge warn">লিখিত অংশ: শিক্ষক খাতা দেখছেন</div>`) : ''}
      <p class="small muted">জমা ${fmtDate(s.at)} · সময় লেগেছে ${fmtTime(s.durS || 0)}</p>
      ${s.cqComment ? `<div class="expl" style="text-align:left"><div class="expl-h">শিক্ষকের মন্তব্য</div><div>${esc(s.cqComment)}</div></div>` : ''}</div>
    ${e.nCq ? `<div class="card"><h3>${ic('edit')} লিখিত অংশ</h3>${(cq.length ? cq : Array.from({ length: e.nCq }, () => ({}))).map((c, i) => `<div class="cq-check"><div class="row-between"><b>প্রশ্ন ${toBn(i + 1)}</b>${s.status === 'checked' ? `<span class="chip ok">${toBn((s.cqMarks || {})[i] ?? 0)}${c.marks ? `/${toBn(c.marks)}` : ''}</span>` : ''}</div>
      ${c.text ? `<p style="white-space:pre-line;margin:6px 0" class="small">${esc(c.text)}</p>` : ''}<div class="khata">${pages.filter((p) => p.cq === i).sort((a, b) => a.n - b.n).map((p) => `<img src="${esc(p.img)}" alt="">`).join('') || '<span class="muted small">ছবি দাওনি</span>'}</div></div>`).join('')}</div>` : ''}
    ${mcq.length ? `<div class="row-between" style="margin:4px 4px 10px"><h3>MCQ উত্তরপত্র</h3><label class="check small"><input type="checkbox" id="onlyWrong"> শুধু ভুল/বাদ</label></div><div id="rev"></div>`
      : e.nMcq ? '<div class="card muted small">শিক্ষক সঠিক উত্তর এখন দেখাতে চাননি।</div>' : ''}`;
  const draw = (only) => {
    if (!$('#rev')) return;
    $('#rev').innerHTML = mcq.map((q, i) => { const p = (s.picks || [])[i]; if (only && p === q.ans) return ''; return questionHtml(q, { number: i + 1, picked: p ?? -1, reveal: true, showExpl: true }); }).join('');
    $$('#rev .opts').forEach((o) => o.classList.add('locked'));
  };
  draw(false);
  if ($('#onlyWrong')) $('#onlyWrong').onchange = (ev) => draw(ev.target.checked);
  $$('.khata img').forEach((img) => img.onclick = () => modal(`<img src="${img.src}" style="width:100%;border-radius:8px" alt="">`, { wide: true }));
}
