// The free weekly exam (server: functions/weekly.js): start, answer against the clock, see the merit list.
import { $, $$, esc, toBn, toast, confirmBox, once, ic, icon, fmtDate, fmtTime, questionHtml } from './ui.js';
import { shareWeek } from './extras.js';
import { guardRun, full } from './exam-guard.js';

const day = (week) => fmtDate(new Date(`${week}T09:00:00`).getTime());
const mins = (s) => `${toBn(Math.floor(s / 60))} মি. ${toBn(s % 60)} সে.`;

// (the minimum comes from the settings; the server checks the same)
// today in Bangladesh, and the Friday on or after it (as on the server)
const todayBd = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
function friday(after = 0) {
  const d = new Date(Date.now() + 6 * 3600000 + after * 86400000);
  d.setUTCDate(d.getUTCDate() + ((5 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}

// which exam practice counts for now: Saturday to Thursday for the coming Friday. On a Friday it
// counts again only for someone who has sat that day's exam, and then for the next Friday.
function countingFor(prog) {
  const f = friday();
  if (todayBd() !== f) return f;
  return prog.wkDone === f ? friday(1) : '';
}

// called for every answered question
export function noteWeek(prog, key, qid) {
  const id = countingFor(prog);
  if (!id) return;
  if (!prog.wk || prog.wk.id !== id) prog.wk = { id, q: {} };
  const list = prog.wk.q[key] || (prog.wk.q[key] = []);
  if (!list.includes(qid) && list.length < 400) list.push(qid);
}

const solvedIn = (prog, level) => {
  const id = countingFor(prog) || friday();
  return prog.wk && prog.wk.id === id ? Object.entries(prog.wk.q).filter(([k]) => k.startsWith(`${level}_`)).reduce((a, [, x]) => a + x.length, 0) : 0;
};
export function weeklyCardHtml(prog, level, NEED = 100) {
  const n = solvedIn(prog, level);
  // on the exam day nothing more counts for today, unless today's exam is already sat
  if (!countingFor(prog)) return `<a class="plan-card wk-card" href="#/weekly"><span class="plan-ico">${icon('trophy')}</span>
    <span class="grow"><b>আজ শুক্রবারের ফ্রি পরীক্ষা</b><small>${n > NEED ? 'তুমি যোগ্য — পরীক্ষা দিতে চাপ দাও' : 'এই সপ্তাহে যোগ্য হওনি — শনিবার থেকে আবার হিসাব শুরু'}</small></span>${ic('next')}</a>`;
  return `<a class="plan-card wk-card" href="#/weekly"><span class="plan-ico">${icon('trophy')}</span>
    <span class="grow"><b>শুক্রবারের ফ্রি পরীক্ষা</b><small>${n > NEED ? `তুমি যোগ্য — ${toBn(n)}টি MCQ হয়েছে` : `পরের পরীক্ষার জন্য ${toBn(n)} / ${toBn(NEED)}টি MCQ`}</small>
      <i class="wk-bar"><u style="width:${Math.min(100, Math.round((n / NEED) * 100))}%"></u></i></span>${ic('next')}</a>`;
}

export async function renderWeekly(root, { S, level, save, prog }) {
  // once today's exam is sat, practice starts counting for the next one
  const show = (r) => { result(root, r, () => S.weekly({ level, do: 'ranking' })); if (r.today && prog.wkDone !== r.week) { prog.wkDone = r.week; save(); } };
  root.innerHTML = '<div class="spinner"></div>';
  let r;
  try { await save(); r = await S.weekly({ level }); } catch (e) { root.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (!location.hash.startsWith('#/weekly')) return;
  if (r.done) { show(r); return; }
  const eligible = r.solved > r.need;
  const open = r.today && (r.approved || r.started);
  const missed = r.today && !eligible && !r.started; // today's practice no longer counts
  const status = missed ? `এই শুক্রবারে যোগ্য হওনি: ${toBn(r.solved)}টি MCQ হয়েছিল, লাগত ${toBn(r.need)}টির বেশি। আজকের প্র্যাকটিস পরীক্ষার হিসাবে যায় না — শনিবার থেকে আবার শুরু করো।` : !eligible && !r.started ? `আর ${toBn(r.need + 1 - r.solved)}টি MCQ করলে পরীক্ষা দিতে পারবে।`
    : open ? 'তোমার পরীক্ষা খোলা আছে।'
      : r.today ? 'এই শুক্রবার পরীক্ষা হচ্ছে না।' : `তুমি যোগ্য। ${day(r.week)} শুক্রবার পরীক্ষা দিতে পারবে।`;
  root.innerHTML = `<section class="plan-hero"><p>শুক্রবার, ${day(r.week)}</p><h1>সাপ্তাহিক পরীক্ষা</h1>
      <div class="plan-stats"><span><b>${toBn(r.solved)}</b>তোমার MCQ</span><span><b>${toBn(r.n)}</b>প্রশ্ন</span><span><b>${toBn(r.minutes)}</b>মিনিট</span></div></section>
    <div class="card center"><p><b>${status}</b></p></div>
    <div class="card"><b>নিয়ম</b><ul class="wk-rules"><li>শনিবার থেকে বৃহস্পতিবারে ${toBn(r.need)}টির বেশি আলাদা MCQ করতে হবে</li><li>শুক্রবার পরীক্ষা দিলে, দেওয়ার পর থেকেই পরের সপ্তাহের হিসাব শুরু</li><li>প্রশ্ন আসবে তোমার নিজের পড়া প্রশ্ন থেকে</li><li>শুধু শুক্রবারে, একবারই; শুরু করলে ঘড়ি চলবে</li><li>জমা দিলে সঠিক উত্তর আর মেধাতালিকা দেখবে</li></ul></div>
    ${open && (eligible || r.started) ? `<button type="button" class="btn block big" id="wkGo">${ic('play')} ${r.started ? 'পরীক্ষায় ফিরে যাও' : 'পরীক্ষা শুরু করো'}</button>` : eligible ? '' : '<a class="btn block big" href="#/">প্র্যাকটিস করো</a>'}`;
  const go = $('#wkGo');
  if (go) go.onclick = once(go, async () => {
    full();
    try { const s = await S.weekly({ level, do: 'start' }); if (s.done) show(s); else exam(root, { S, level, s, show }); } catch (e) { toast(e.message, 'bad'); }
  });
}
function exam(root, { S, level, s, show }) {
  const picks = Array(s.questions.length).fill(-1);
  root.innerHTML = `<div class="runbar"><span class="timer" id="wkT">--:--</span><span class="small grow"><b id="wkN">০</b>/${toBn(s.questions.length)} উত্তর</span></div>
    ${s.questions.map((q, i) => `<div id="wq${i}">${questionHtml(q, { number: i + 1, picked: -1 })}</div>`).join('')}
    <button type="button" class="btn ok block big" id="wkEnd">${ic('check')} জমা দাও</button>`;
  s.questions.forEach((q, i) => {
    const box = $(`#wq${i}`);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.opt');
      if (!b) return;
      picks[i] = +b.dataset.opt;
      $$('.opt', box).forEach((o) => o.classList.toggle('picked', +o.dataset.opt === picks[i]));
      $('#wkN').textContent = toBn(picks.filter((p) => p >= 0).length);
    });
  });
  let sent = false;
  let timer = 0;
  let guard = null;
  const send = async () => {
    if (sent) return;
    sent = true;
    clearInterval(timer);
    if (guard) guard.done();
    try { show(await S.weekly({ level, do: 'submit', picks: picks.map((p, i) => (p >= 0 ? s.questions[i].opts[p] : null)) })); } catch (e) { sent = false; toast(e.message, 'bad'); }
  };
  const tick = () => {
    const el = $('#wkT');
    if (!el) { clearInterval(timer); if (guard) guard.stop(); return; } // left the page: the start time is kept on the server
    const left = Math.max(0, (s.end - Date.now()) / 1000);
    el.textContent = fmtTime(left);
    el.classList.toggle('low', left < 60);
    if (!left) send();
  };
  guard = guardRun({ root, key: `wk_${level}_${s.end}`, submit: () => send() });
  timer = setInterval(tick, 500);
  tick();
  $('#wkEnd').onclick = async () => { const open = picks.filter((p) => p < 0).length; if (await confirmBox(open ? `${toBn(open)}টি বাকি আছে। তবুও জমা দেবে?` : 'উত্তর জমা দেবে?', 'জমা দাও', 'না')) send(); };
  window.scrollTo(0, 0);
}

function result(root, r, ranking) {
  root.innerHTML = `<section class="plan-hero"><p>${day(r.week)}-এর পরীক্ষা</p><h1>${toBn(r.score)} / ${toBn(r.n)}</h1>
      <div class="plan-stats"><span><b>${toBn(r.point)}</b>লিডারবোর্ড পয়েন্ট</span><span><b>${toBn(r.mcq || 0)}</b>সপ্তাহের MCQ</span><span><b>${toBn(Math.round((r.score / r.n) * 100))}%</b>সঠিক</span></div></section>
    <a class="btn block big" href="#/ranking">${ic('trophy')} লিডারবোর্ড দেখো</a>
    <button type="button" class="btn ghost block" data-share>${ic('sparkle')} ফলাফলের কার্ড শেয়ার করো</button>
    <div class="card"><h3>সঠিক উত্তর</h3><ol class="wk-ans">${r.answers.map((a) => `<li><div>${a.stem}</div><b>${a.right}</b></li>`).join('')}</ol></div>
    <p class="muted center"><a href="#/ranking">গত পরীক্ষার লিডারবোর্ড</a> · পরের পরীক্ষা শুক্রবারে।</p>`;
  const share = root.querySelector('[data-share]');
  share.onclick = once(share, async () => {
    const k = await ranking().catch(() => null);
    const mine = k && k.week === r.week ? { all: k.universal.mine, cls: k.class.mine, of: k.universal.total, live: k.today } : null;
    await shareWeek(day(r.week), r, mine);
  });
  window.scrollTo(0, 0);
}
// the Friday exam as one line of the home page's "today" card
export function weeklyTodo(prog, level, NEED = 100) {
  const n = solvedIn(prog, level);
  if (!countingFor(prog)) return n > NEED ? { href: '#/weekly', icon: 'trophy', title: 'আজ শুক্রবারের পরীক্ষা', note: 'তুমি যোগ্য — এখনই দাও' } : null;
  return { href: '#/weekly', icon: 'trophy', title: 'শুক্রবারের ফ্রি পরীক্ষা', note: n > NEED ? `তুমি যোগ্য — ${toBn(n)}টি MCQ হয়েছে` : `যোগ্য হতে ${toBn(n)} / ${toBn(NEED)}টি MCQ` };
}
