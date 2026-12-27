// "আমার পয়েন্ট": engagement XP, level, streak, today's quests, four pillars and what would raise them.
// The numbers come from the server (functions/engage.js), the same for the student and the team.
import { $, esc, toBn, toast, ic, icon, progressBar } from './ui.js';
import { shareMonth } from './extras.js';

const PARTS = { practice: 'প্র্যাকটিস', daily: 'রোজ পড়া', test: 'মডেল টেস্ট', accuracy: 'ভালো নম্বর', pass: 'অধ্যায় পাস', weekly: 'শুক্রবারের পরীক্ষা', quest: 'কোয়েস্ট', streak: 'স্ট্রিক বোনাস', consistency: 'নিয়মিততার গুণক', campaign: 'ক্যাম্পেইন', comeback: 'ফিরে আসা', redeem: 'ভুল ঠিক করা', duel: 'চ্যালেঞ্জ জেতা', squad: 'দলীয় বোনাস', box: 'মিস্ট্রি বক্স' };
const PILLARS = [['regularity', 'নিয়মিততা'], ['accuracy', 'সঠিকতা'], ['volume', 'প্র্যাকটিস'], ['campaign', 'ক্যাম্পেইন']];

const pillarsHtml = (p) => `<div class="xp-pillars">${PILLARS.map(([k, n]) => `<div><span>${n}<b>${toBn(p[k])}</b></span>${progressBar(p[k])}</div>`).join('')}</div>`;
const partsHtml = (parts) => Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([k, x]) => `<div class="xp-part"><span>${PARTS[k] || k}</span><b>${toBn(x)}</b></div>`).join('') || '<p class="muted small">এখনো কোনো XP জমেনি।</p>';
const lines = (list) => `<ul class="wk-rules">${list.map((x) => `<li>${esc(x.bn)}</li>`).join('')}</ul>`;

const KEY = (uid) => `orbit_xp_${uid}`;
export async function loadXp(S, uid, fresh = false) {
  if (!fresh) { try { const x = JSON.parse(sessionStorage.getItem(KEY(uid)) || 'null'); if (x && Date.now() - x.at < 5 * 60000) return x.r; } catch (e) { /* ask again */ } }
  const r = await S.engage({});
  try { sessionStorage.setItem(KEY(uid), JSON.stringify({ at: Date.now(), r })); } catch (e) { /* private mode */ }
  return r;
}

export async function xpCard(slot, { S, uid }) {
  if (!slot || !S.engage) return;
  const r = await loadXp(S, uid).catch(() => null);
  if (!r || !slot.isConnected) return;
  const done = r.quests.filter((q) => q.done).length;
  slot.innerHTML = `<a class="xp-card" href="#/points"><div class="xp-lv ${r.frame ? `fr-${r.frame}` : ''}"><b>${toBn(r.level.n)}</b><small>${r.level.tier}</small></div>
    <div class="grow"><b>${toBn(r.levelXp ?? r.xp)} XP</b><small>${r.streak.current ? `🔥 টানা ${toBn(r.streak.current)} দিন · ` : ''}আজকের কোয়েস্ট ${toBn(done)}/${toBn(r.quests.length)}</small>${progressBar(r.level.pct)}</div>${ic('next')}</a>`;
}

export async function renderPoints(root, { S, uid, save, name }) {
  root.innerHTML = '<div class="spinner"></div>';
  let r;
  try { await save(); r = await loadXp(S, uid, true); } catch (e) { root.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (!location.hash.startsWith('#/points')) return;
  const s = r.stats;
  const diff = s.week - s.weekBefore;
  root.innerHTML = `<section class="plan-hero ${r.frame ? `fr-${r.frame}` : ''}"><p>লেভেল ${toBn(r.level.n)} · ${r.level.tier}</p><h1>${toBn(r.levelXp)} XP</h1><p class="small">শেষ ${toBn(r.levelDays)} দিনের পয়েন্ট · সর্বমোট ${toBn(r.xp)}</p>
      <div class="plan-stats"><span><b>${toBn(r.streak.current)}</b>দিনের স্ট্রিক</span><span><b>${toBn(r.streak.freezes)}</b>স্ট্রিক বাঁচানো</span><span><b>${r.multiplier > 1 ? `${toBn(r.multiplier)}×` : '১×'}</b>গুণক</span></div>
      ${r.level.next ? `<p class="small">পরের লেভেলে আর ${toBn(r.level.next - r.levelXp)} XP</p>${progressBar(r.level.pct)}` : ''}
      ${r.expiring ? `<p class="small xp-exp">⏳ ৭ দিনের মধ্যে ${toBn(r.expiring)} XP-র মেয়াদ শেষ হবে — না পড়লে লেভেল নেমে যেতে পারে</p>` : ''}</section>
    ${rewardsHtml(r)}
    <div class="card"><h3>${ic('target')} আজকের কোয়েস্ট</h3>${r.quests.map((q) => `<div class="xp-quest ${q.done ? 'done' : ''}"><i>${q.done ? ic('check') : ''}</i><span><b>${q.bn}</b>${progressBar((q.have / q.need) * 100)}</span><em>+${toBn(q.xp)}</em></div>`).join('')}<p class="muted small">পূরণ হলে XP নিজে থেকে যোগ হয়।</p></div>
    <div class="card"><h3>${ic('chart')} চারটি দিক</h3>${pillarsHtml(r.pillars)}</div>
    <div class="card"><h3>কীভাবে তাড়াতাড়ি বাড়াবে</h3>${lines(r.next)}</div>
    <div class="card"><h3>এখন কেন এমন</h3>${lines(r.why)}
      <p class="small">এই ৭ দিনে ${toBn(s.week)}টি MCQ${s.weekBefore || s.week ? ` — আগের ৭ দিনের চেয়ে ${diff >= 0 ? `${toBn(diff)}টি বেশি 👍` : `${toBn(-diff)}টি কম`}` : ''}। এক দিনে সবচেয়ে বেশি: ${toBn(s.bestDay)}টি।</p></div>
    <div class="card"><h3>XP কোথা থেকে এলো</h3>${partsHtml(r.parts)}</div>
    <button type="button" class="btn block" data-month>${ic('sparkle')} আমার মাসের কার্ড শেয়ার করো</button>
    <div class="card small muted"><b>নিয়ম</b><br>লেভেল গোনা হয় শেষ ${toBn(r.levelDays)} দিনের XP দিয়ে — ভালো পড়লে ওঠে, ঢিল দিলে নামে। আন্দাজে দেওয়া, একই প্রশ্ন বারবার আর অ্যাপ খুলে ফেলে রাখা গোনা হয় না। XP সরাসরি টাকা নয়; পুরস্কার পেতে অনুরোধ করতে হয়, আমরা যাচাই করে ওয়ালেটে গিফট দিই।</div>`;
  root.querySelector('[data-month]').onclick = () => shareMonth(name || 'আমি', r);
  root.querySelectorAll('[data-claim]').forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { await S.engage({ do: 'claim' }); sessionStorage.removeItem(KEY(uid)); toast('অনুরোধ পাঠানো হয়েছে', 'ok'); renderPoints(root, { S, uid, save, name }); } catch (e) { toast(e.message, 'bad'); b.disabled = false; }
  });
}

// this month's gift and the ladder above: what each level gives and how to get there
function rewardsHtml(r) {
  const m = r.month;
  if (!m || !(r.ladder || []).length) return '';
  const now = r.level.n;
  const max = r.ladder[r.ladder.length - 1];
  const step = (s) => {
    const mine = s.level === Math.min(now, max.level);
    const passed = s.level < now && !mine;
    return `<div class="xp-step ${mine ? 'mine' : ''} ${passed ? 'passed' : ''}"><i>${toBn(s.level)}</i><span><b>${s.taka ? `মাসে ৳${toBn(s.taka)} গিফট` : 'শুরু'}</b>${mine ? '<small>তুমি এখানে</small>' : passed ? '' : `<small>আর ${toBn(Math.max(0, s.xp - r.levelXp))} XP · ${esc(s.plan)}</small>`}</span></div>`;
  };
  const next = r.ladder.filter((s) => s.level > now).slice(0, 3);
  const goal = next[0];
  const action = m.taka && !m.need.length ? `<button type="button" class="btn block" data-claim>${ic('gift')} এ মাসের ৳${toBn(m.taka)} পুরস্কার চাই</button>`
    : m.waiting ? `<p class="small"><b>৳${toBn(m.waiting)} যাচাই চলছে</b></p>` : m.got ? `<p class="small xp-got"><b>এ মাসে ৳${toBn(m.got)} পেয়েছ ✓</b> আরও ওপরের লেভেলে উঠলে বাকিটাও চাইতে পারবে।</p>` : '';
  return `<div class="card"><h3>${ic('gift')} প্রতি মাসের লেভেল পুরস্কার</h3>
    <p class="xp-gift">${m.gift ? `<b>৳${toBn(m.gift)}</b> লেভেল ${toBn(now)}-এ এ মাসের গিফট` : 'লেভেল ২ থেকেই প্রতি মাসে গিফট শুরু'} · সবচেয়ে ওপরে ৳${toBn(max.taka)}</p>
    ${m.need.length && m.gift ? `<p class="small muted">পেতে হলে: ${esc(toBn(m.need.join(', ')))}</p>` : ''}${action}
    ${goal ? `<div class="xp-goal"><b>পরের ধাপ: লেভেল ${toBn(goal.level)} → মাসে ৳${toBn(goal.taka)}</b><p class="small">আর ${toBn(Math.max(0, goal.xp - r.levelXp))} XP লাগবে। এখন তুমি দিনে গড়ে ${toBn(r.perDayNow)} XP পাচ্ছ, ওই লেভেল ধরে রাখতে লাগে ${toBn(goal.perDay)}।</p><p class="small">করণীয়: <b>${esc(goal.plan)}</b></p><a class="btn ghost small" href="#/">এখনই পড়া শুরু</a></div>` : '<p class="small"><b>তুমি সবচেয়ে ওপরের পুরস্কারের লেভেলে! ধরে রাখো।</b></p>'}
    ${next.slice(1).map(step).join('')}
    <details><summary>সব লেভেলের পুরস্কার দেখো</summary>${r.ladder.map(step).join('')}</details></div>`;
}

// the same picture inside the team's student report, with the message for the guardian
export async function teamXpCard(el, { S, uid, self = false }) {
  if (!el || !S.engage) return;
  let r;
  try { r = await S.engage(self ? {} : { of: uid }); } catch (e) { return; }
  const box = document.createElement('div');
  box.className = 'card sr-noprint';
  box.innerHTML = `<h3>${icon('target')} এনগেজমেন্ট: ${toBn(r.xp)} XP · লেভেল ${toBn(r.level.n)} (${r.level.tier})</h3>${pillarsHtml(r.pillars)}
    <p class="small"><b>কেন:</b></p>${lines(r.why)}<p class="small"><b>কী করলে বাড়বে:</b></p>${lines(r.next)}
    <details><summary>XP কোথা থেকে</summary>${partsHtml(r.parts)}</details>
    <h4>অভিভাবকের জন্য</h4><div class="metric-tabs"><button type="button" data-lg="bn" class="on">বাংলা</button><button type="button" data-lg="en">English</button></div>
    <textarea class="input" rows="10" data-rep></textarea>
    <div class="row-end"><button type="button" class="btn ghost" data-copy>${ic('copy')} কপি</button><a class="btn" target="_blank" rel="noopener" data-wa>${ic('chat')} WhatsApp</a></div>`;
  el.appendChild(box);
  const area = box.querySelector('[data-rep]');
  const wa = box.querySelector('[data-wa]');
  const phone = String(r.guardianPhone || '').replace(/^\+?88/, '');
  const link = () => { wa.href = `https://wa.me/${/^01\d{9}$/.test(phone) ? `88${phone}` : ''}?text=${encodeURIComponent(area.value)}`; };
  const show = (lang) => { area.value = r.report[lang]; box.querySelectorAll('[data-lg]').forEach((b) => b.classList.toggle('on', b.dataset.lg === lang)); link(); };
  box.querySelectorAll('[data-lg]').forEach((b) => b.onclick = () => show(b.dataset.lg));
  area.oninput = link;
  box.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(area.value); toast('কপি হয়েছে', 'ok'); } catch (e) { area.select(); } };
  show('bn');
}
