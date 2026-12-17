// The free weekly exam (server: functions/weekly.js): start, answer against the clock, see the merit list.
import { $, $$, esc, toBn, toast, confirmBox, once, ic, icon, fmtDate, fmtTime, questionHtml } from './ui.js';

const day = (week) => fmtDate(new Date(`${week}T09:00:00`).getTime());
const mins = (s) => `${toBn(Math.floor(s / 60))} মি. ${toBn(s % 60)} সে.`;

// the same Friday the server uses (Bangladesh time); the flag is set when the owner approves
export function weeklyOpen(settings, level) {
  const d = new Date(Date.now() + 6 * 3600000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 2) % 7));
  return !!(settings || {})[`weekly_${level === 'ssc' ? 'ssc' : 'hsc'}_${d.toISOString().slice(0, 10)}`];
}

export const weeklyCardHtml = () => `<a class="plan-card wk-card" href="#/weekly"><span class="plan-ico">${icon('trophy')}</span>
  <span class="grow"><b>শুক্রবারের ফ্রি পরীক্ষা</b><small>বিষয় বেছে পরীক্ষা দাও · মেধাতালিকা</small></span>${ic('next')}</a>`;

// #/weekly lists the open subjects; #/weekly/{subject} is one subject's exam
export async function renderWeekly(root, { S, level, sid = '', allowed = null, go }) {
  root.innerHTML = '<div class="spinner"></div>';
  let r;
  try { r = await S.weekly({ level, sid }); } catch (e) { root.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (!location.hash.startsWith('#/weekly')) return;
  if (!sid) {
    // only the subjects of the student's own group
    const list = (r.subjects || []).filter((s) => !allowed || allowed.includes(s.sid));
    if (!list.length) { root.innerHTML = '<div class="card center muted">এই সপ্তাহে কোনো পরীক্ষা খোলা নেই।</div>'; return; }
    root.innerHTML = `<section class="plan-hero"><p>${day(r.week)} থেকে এক সপ্তাহ</p><h1>সাপ্তাহিক পরীক্ষা</h1><p>যে বিষয় পড়ো সেটা বেছে নাও। প্রতিটার মেধাতালিকা আলাদা।</p></section>
      ${list.map((s) => `<button type="button" class="chap" data-ws="${esc(s.sid)}"><span class="no">${s.score === null ? icon('play') : toBn(s.score)}</span>
        <span class="body"><span class="nm">${esc(s.name)}</span><span class="meta"><span>${toBn(s.n)}টি প্রশ্ন · ${toBn(r.minutes)} মিনিট · ${toBn(s.joined)} জন দিয়েছে${s.score === null ? '' : ' · তোমার দেওয়া শেষ'}</span></span></span>${ic('next')}</button>`).join('')}`;
    $$('[data-ws]', root).forEach((b) => b.onclick = () => go(`#/weekly/${b.dataset.ws}`));
    return;
  }
  if (r.soon) { root.innerHTML = '<div class="card center muted">এই বিষয়ের পরীক্ষা এই সপ্তাহে খোলা নেই।</div>'; return; }
  if (r.done) { result(root, r); return; }
  root.innerHTML = `<section class="plan-hero"><p>${day(r.week)} থেকে এক সপ্তাহ</p><h1>সাপ্তাহিক পরীক্ষা</h1>
      <div class="plan-stats"><span><b>${toBn(r.n)}</b>প্রশ্ন</span><span><b>${toBn(r.minutes)}</b>মিনিট</span><span><b>${toBn(r.joined)}</b>জন দিয়েছে</span></div></section>
    <div class="card"><b>নিয়ম</b><ul class="wk-rules"><li>একবারই দেওয়া যাবে, শুরু করলে ঘড়ি চলবে</li><li>বেশি নম্বর আগে; সমান হলে যে আগে শেষ করেছে</li><li>জমা দিলে সঠিক উত্তর আর মেধাতালিকা দেখবে</li></ul></div>
    <button type="button" class="btn block big" id="wkGo">${ic('play')} ${r.started ? 'পরীক্ষায় ফিরে যাও' : 'পরীক্ষা শুরু করো'}</button>`;
  $('#wkGo').onclick = once($('#wkGo'), async () => {
    try { const s = await S.weekly({ level, sid, do: 'start' }); if (s.done) result(root, s); else exam(root, { S, level, sid, s }); } catch (e) { toast(e.message, 'bad'); }
  });
}
function exam(root, { S, level, sid, s }) {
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
  const send = async () => {
    if (sent) return;
    sent = true;
    clearInterval(timer);
    try { result(root, await S.weekly({ level, sid, do: 'submit', picks: picks.map((p, i) => (p >= 0 ? s.questions[i].opts[p] : null)) })); } catch (e) { sent = false; toast(e.message, 'bad'); }
  };
  const tick = () => {
    const el = $('#wkT');
    if (!el) { clearInterval(timer); return; } // left the page: the start time is kept on the server
    const left = Math.max(0, (s.end - Date.now()) / 1000);
    el.textContent = fmtTime(left);
    el.classList.toggle('low', left < 60);
    if (!left) send();
  };
  timer = setInterval(tick, 500);
  tick();
  $('#wkEnd').onclick = async () => { const open = picks.filter((p) => p < 0).length; if (await confirmBox(open ? `${toBn(open)}টি বাকি আছে। তবুও জমা দেবে?` : 'উত্তর জমা দেবে?', 'জমা দাও', 'না')) send(); };
  window.scrollTo(0, 0);
}

function result(root, r) {
  root.innerHTML = `<section class="plan-hero"><p>${day(r.week)}-এর পরীক্ষা</p><h1>${toBn(r.score)} / ${toBn(r.n)}</h1>
      <div class="plan-stats"><span><b>${r.rank ? toBn(r.rank) : '—'}</b>তোমার অবস্থান</span><span><b>${toBn(r.total)}</b>জন দিয়েছে</span><span><b>${toBn(Math.round((r.score / r.n) * 100))}%</b>সঠিক</span></div></section>
    <div class="card"><h3>${ic('trophy')} মেধাতালিকা</h3>${r.top.map((x, i) => `<div class="wk-row ${x.me ? 'me' : ''}"><i>${toBn(i + 1)}</i><span><b>${esc(x.name)}</b><small>${mins(x.took || 0)}</small></span><em>${toBn(x.score)}</em></div>`).join('')}</div>
    <div class="card"><h3>সঠিক উত্তর</h3><ol class="wk-ans">${r.answers.map((a) => `<li><div>${a.stem}</div><b>${a.right}</b></li>`).join('')}</ol></div>
    <p class="muted center">পরের পরীক্ষা শুক্রবারে।</p>`;
  window.scrollTo(0, 0);
}
