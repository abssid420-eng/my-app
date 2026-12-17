// "খেলা ও চ্যালেঞ্জ": mystery box, this week's rival, friend challenges, group, chapter crowns and
// personal records, on one page. XP and boxes come from the server (functions/engage.js).
import { $, esc, toBn, toast, modal, ic, icon, progressBar } from './ui.js';
import { loadXp } from './engage.js';
import { weekId } from './growth.js';

// the student just above this week, among their own level
export async function rivalOf(S, uid, level) {
  const d = await S.getOne('lbw', weekId()).catch(() => null);
  const rows = Object.entries((d && d.u) || {}).map(([id, x]) => ({ id, ...x })).filter((x) => x.lv === level).sort((a, b) => b.p - a.p);
  const me = rows.findIndex((x) => x.id === uid);
  if (me === 0) return { first: true };
  const above = me < 0 ? rows[rows.length - 1] : rows[me - 1];
  if (!above) return null;
  return { name: above.n, gap: above.p - (me < 0 ? 0 : rows[me].p) + 1 };
}
const rivalHtml = (r) => (!r ? '' : r.first ? '<a class="plan-card" href="#/ranking"><span class="plan-ico">🥇</span><span class="grow"><b>এই সপ্তাহে তুমি সবার ওপরে!</b><small>জায়গাটা ধরে রাখো</small></span></a>'
  : `<a class="plan-card" href="#/arena"><span class="plan-ico">⚔️</span><span class="grow"><b>প্রতিদ্বন্দ্বী: ${esc(r.name)}</b><small>আর ${toBn(r.gap)}টি MCQ করলেই টপকে যাবে</small></span>${ic('next')}</a>`);

export async function rivalSlot(slot, S, uid, level, on) {
  if (!slot || !on) return;
  const r = await rivalOf(S, uid, level).catch(() => null);
  if (slot.isConnected) slot.innerHTML = rivalHtml(r);
}

// crown by how much of a chapter is solved and how often it is right
export function crownOf(coverage, accuracy, passed) {
  if (coverage >= 0.9 && accuracy >= 0.8 && passed) return { name: 'সোনা', cls: 'gold' };
  if (coverage >= 0.7 && accuracy >= 0.6) return { name: 'রুপা', cls: 'silver' };
  if (coverage >= 0.4) return { name: 'ব্রোঞ্জ', cls: 'bronze' };
  return null;
}

export async function renderArena(root, { S, uid, level, prog, chapters, go, save, cfg }) {
  root.innerHTML = '<div class="spinner"></div>';
  let r = null;
  let rival = null;
  try {
    await save();
    [r, rival] = await Promise.all([S.engage ? loadXp(S, uid, true) : null, rivalOf(S, uid, level).catch(() => null)]);
  } catch (e) { root.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (!location.hash.startsWith('#/arena')) return;
  const on = (k) => cfg[k] === undefined || Number(cfg[k]) === 1;
  const goal = Number(prog.goalWk) || 0;
  const week = r ? r.stats.week : 0;
  const rows = chapters.map((c) => {
    const p = prog.ch[c.key] || {};
    const coverage = c.count ? c.solved / c.count : 0;
    return { ...c, coverage, crown: crownOf(coverage, p.pa ? (p.pc || 0) / p.pa : 0, c.passed) };
  }).filter((c) => c.coverage > 0).sort((a, b) => b.coverage - a.coverage);
  const crowns = rows.filter((c) => c.crown).length;
  const best = Math.max(0, ...Object.values(prog.good || prog.days || {}));
  const today = (prog.good || prog.days || {})[new Date().toLocaleDateString('en-CA')] || 0;
  const box = r && on('onBox') ? `<div class="card ar-box"><h3>${ic('gift')} মিস্ট্রি বক্স</h3>${r.boxes.waiting ? `<p><b>${toBn(r.boxes.waiting)}টি বাক্স খোলার অপেক্ষায়!</b></p><button type="button" class="btn big block" id="arBox">বাক্স খোলো</button>` : '<p class="muted">শুক্রবারের পরীক্ষা দিলে বা টানা ৭ দিন পড়লে একটা বাক্স পাবে।</p>'}${r.boxes.opened ? `<p class="small muted">এ পর্যন্ত খুলেছ ${toBn(r.boxes.opened)}টি</p>` : ''}</div>` : '';
  root.innerHTML = `${S.battle && on('onBattle') ? '<a class="bt-home" href="#/battle"><span>⚔️</span><span class="grow"><b>1v1 ব্যাটল</b><small>র‍্যাঙ্ক, ডেইলি মিশন আর সিজন লিডারবোর্ড</small></span><em>খেলো</em></a>' : ''}${box}
    ${on('onRival') ? rivalHtml(rival) : ''}
    <div class="card"><h3>${ic('target')} এই সপ্তাহের নিজের লক্ষ্য</h3>${goal ? `<p><b>${toBn(week)} / ${toBn(goal)}</b> MCQ ${week >= goal ? '🎉 লক্ষ্য পূরণ!' : ''}</p>${progressBar(Math.min(100, (week / goal) * 100))}` : '<p class="muted small">নিজেই ঠিক করো এই সপ্তাহে কত MCQ করবে।</p>'}
      <div class="pills">${[100, 200, 350, 500].map((n) => `<button type="button" data-goal="${n}" class="${n === goal ? 'on' : ''}">${toBn(n)}</button>`).join('')}</div></div>
    ${on('onDuel') ? `<div class="card"><h3>${ic('users')} বন্ধুর সাথে চ্যালেঞ্জ</h3><p class="small muted">যেকোনো অধ্যায়ের প্র্যাকটিস পাতার "বন্ধুকে চ্যালেঞ্জ করো" চেপে লিংক পাঠাও। জিতলে XP পাবে।</p>
      ${r && r.duels.length ? r.duels.map((d) => `<a class="xp-part" href="#/ch/${esc(d.id)}"><span>${esc(d.title)} · ${toBn(d.mine)}/${toBn(d.of)}</span><b>${d.players < 2 ? 'বন্ধুর অপেক্ষা' : d.won ? 'জিতেছ 🏆' : 'আবার চেষ্টা'}</b></a>`).join('') : ''}
      ${rows[0] ? `<button type="button" class="btn ghost block" data-ch="${esc(rows[0].key)}">${esc(rows[0].name)} থেকে চ্যালেঞ্জ পাঠাও</button>` : ''}</div>` : ''}
    ${on('onSquad') ? `<div class="card"><h3>${ic('users')} পড়ার দল</h3><p class="small muted">দলে কমপক্ষে ৩ জন থাকলে আর সবাই শুক্রবারের পরীক্ষা দিলে, সবাই ওই সপ্তাহের XP-তে বাড়তি বোনাস পাবে।</p><a class="btn ghost block" href="#/growth">দল বানাও বা যোগ দাও</a></div>` : ''}
    <div class="card"><h3>${ic('trophy')} অধ্যায়ের মুকুট <span class="muted small">(${toBn(crowns)}টি)</span></h3>
      ${rows.length ? rows.slice(0, 8).map((c) => `<a class="ar-ch" href="#/c/${esc(c.key)}"><span>${c.crown ? `<i class="crown ${c.crown.cls}">♛</i>` : '<i class="crown">♛</i>'}<b>${esc(c.name)}</b><small>${c.crown ? c.crown.name : `${toBn(Math.round(c.coverage * 100))}% শেষ`}</small></span>${progressBar(c.coverage * 100)}</a>`).join('') : '<p class="muted small">প্র্যাকটিস শুরু করলে এখানে মুকুট জমবে।</p>'}
      <p class="muted small">৪০% করলে ব্রোঞ্জ, ৭০% আর ৬০%+ সঠিক হলে রুপা, ৯০%, ৮০%+ সঠিক আর অধ্যায় পাস হলে সোনা।</p></div>
    <div class="card"><h3>${ic('sparkle')} নিজের রেকর্ড</h3>
      <div class="xp-part"><span>এক দিনে সবচেয়ে বেশি MCQ</span><b>${toBn(best)}</b></div>
      <div class="xp-part"><span>সবচেয়ে লম্বা স্ট্রিক</span><b>${toBn(r ? r.streak.best : (prog.streak || {}).best || 0)} দিন</b></div>
      ${r ? `<div class="xp-part"><span>চ্যালেঞ্জ জিতেছ</span><b>${toBn(r.wins)}</b></div>` : ''}
      ${best > 0 && today < best ? `<p class="small">আজ করেছ ${toBn(today)}টি — আর ${toBn(best - today + 1)}টি করলেই নতুন রেকর্ড!</p>` : ''}</div>`;
  const again = () => renderArena(root, { S, uid, level, prog, chapters, go, save, cfg });
  root.querySelectorAll('[data-goal]').forEach((b) => { b.onclick = () => { prog.goalWk = Number(b.dataset.goal); save(); again(); }; });
  root.querySelectorAll('[data-ch]').forEach((b) => { b.onclick = () => go(`#/practice/${b.dataset.ch}`) ; });
  const open = $('#arBox');
  if (open) {
    open.onclick = async () => {
      open.disabled = true;
      try {
        const x = await S.engage({ do: 'box' });
        sessionStorage.removeItem(`orbit_xp_${uid}`);
        const g = x.boxes.last;
        const won = g.freeze ? ['স্ট্রিক বাঁচানো +১', 'একদিন পড়তে না পারলেও স্ট্রিক থাকবে'] : g.frame ? ['নতুন ফ্রেম!', 'তোমার লেভেল ব্যাজে এখন নতুন রঙের ফ্রেম'] : [`+${toBn(g.xp)} XP!`, 'তোমার পরিশ্রমের পুরস্কার'];
        modal(`<div class="center ar-open"><div class="ar-gift">${icon('gift')}</div><h2>${won[0]}</h2><p class="muted">${won[1]}</p></div>`);
        again();
      } catch (e) { toast(e.message, 'bad'); open.disabled = false; }
    };
  }
}
