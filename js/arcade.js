// Solo games beside the 1v1 battle: a chapter's boss fight (three lives), five minutes of rapid fire,
// and playing again the questions just missed. Answers count as ordinary practice.
import { $, $$, esc, toBn, toast, questionHtml } from './ui.js';
import { sound } from './sound.js';
import { weakCard } from './weak.js';
import { hooks } from './hooks.js';

const GAME_SEC = 300; // every game gives at least five minutes to play
const BOSS_N = 20;
const BOSS_MIN = 10; // a small chapter's boss has fewer questions, three lives and more time for each
const BOSS_SEC = 30;
const RAPID_SEC = GAME_SEC;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hearts = (n, all) => `<span class="bt-hearts" aria-label="${n} লাইফ">${'❤️'.repeat(n)}${'🤍'.repeat(all - n)}</span>`;
// seconds for each of n questions, so that the whole game has its five minutes
export const secFor = (n, least) => Math.max(least, Math.ceil(GAME_SEC / n));
// seconds left as text; a long clock reads as minutes
export const clockText = (s, all) => (all > 99 ? `${toBn(Math.floor(s / 60))}:${toBn(String(s % 60).padStart(2, '0'))}` : toBn(s));

// one question on screen; resolves with the chosen option (-1: time over, null: the screen was left)
export function ask(root, q, head, sec, here, long = false) {
  return new Promise((done) => {
    root.innerHTML = `<div class="bt-game">${head}${sec ? '<div class="bt-time"><u id="btTime"></u></div>' : ''}<div id="btQ">${questionHtml(q)}</div><div class="bt-pts" id="btPts" aria-live="polite"></div></div>`;
    window.scrollTo(0, 0);
    const began = Date.now();
    let over = false;
    let timer = 0;
    const end = (pick) => {
      if (over) return;
      over = true;
      clearInterval(timer);
      $$('#btQ .opt').forEach((b) => {
        b.disabled = true;
        const n = Number(b.dataset.opt);
        if (pick === null) return;
        if (n === q.ans) b.classList.add('correct'); else if (n === pick) b.classList.add('wrong');
      });
      done(pick);
    };
    $$('#btQ .opt').forEach((b) => b.addEventListener('click', () => end(Number(b.dataset.opt))));
    timer = setInterval(() => {
      if (!here()) { end(null); return; }
      if (!sec) return;
      const left = sec - (Date.now() - began) / 1000;
      const bar = $('#btTime');
      if (bar) { bar.style.width = `${Math.max(0, (left / sec) * 100)}%`; bar.classList.toggle('low', left < 6); }
      const s = $('#btSec');
      if (s) s.textContent = clockText(Math.max(0, Math.ceil(left)), long ? 999 : 0);
      if (left <= 0) end(-1);
    }, 200);
  });
}

const finish = (root, { icon, title, text, again, cls = '', big = '', sub = '' }) => {
  root.innerHTML = `<section class="bt-end ${cls}"><div class="bt-big">${icon}</div><h2>${title}</h2><p>${text}</p></section>
    <button type="button" class="btn big block" id="btAgain">🔁 আবার খেলো</button>
    ${big ? '<button type="button" class="btn ghost block" id="btCard">📤 ফলের ছবি শেয়ার করো</button>' : ''}<a class="btn ghost block" href="#/battle">ব্যাটল পাতা</a>`;
  window.scrollTo(0, 0);
  $('#btAgain').onclick = again;
  // the title may carry markup; the picture takes plain text
  const plain = (s) => String(s).replace(/<[^>]*>/g, '');
  if ($('#btCard')) $('#btCard').onclick = () => hooks.share && hooks.share(`আমি গেম জোনে ${plain(sub)}-এ ${plain(big)} করেছি!`, { title: plain(title), big: plain(big), sub: plain(sub) });
};

export async function bossFight(root, ctx, key, here) {
  const info = ctx.chapters.find((c) => c.key === key);
  if (!info || !ctx.access(key)) throw new Error('এই অধ্যায়টি আগে একবার খোলো।');
  const all = (await ctx.getQs(key)).filter((q) => q.opts && q.opts.length >= 2);
  if (!here()) return;
  if (all.length < BOSS_MIN) throw new Error('এই অধ্যায়ে বস ফাইটের মতো যথেষ্ট প্রশ্ন নেই।');
  // the boss asks first what this student has got wrong before, then board and admission questions
  const wrong = (ctx.prog.ch[key] || {}).w || {};
  const qs = shuffle(all.slice()).sort((a, b) => (wrong[b.id] ? 2 : b.tags ? 1 : 0) - (wrong[a.id] ? 2 : a.tags ? 1 : 0)).slice(0, BOSS_N);
  shuffle(qs);
  const n = qs.length;
  const sec = secFor(n, BOSS_SEC);
  const lives = n >= BOSS_N ? 5 : 3;
  if (!(await ctx.pay('বস ফাইট'))) return;
  let life = lives;
  let hit = 0;
  const missed = [];
  for (let i = 0; i < qs.length && life > 0; i += 1) {
    const head = `<div class="bt-head"><b>👹 বস</b>${hearts(life, lives)}<span class="grow"></span><b class="bt-sec" id="btSec">${toBn(sec)}</b></div><div class="bt-hp"><u style="width:${100 - hit * 100 / n}%"></u></div>`;
    const pick = await ask(root, qs[i], head, sec, here);
    if (pick === null) return;
    const ok = pick === qs[i].ans;
    if (pick >= 0) ctx.record(key, [{ id: qs[i].id, pick }]).catch(() => {});
    if (ok) hit += 1; else { life -= 1; missed.push(qs[i].id); }
    sound(ok ? 'right' : 'wrong');
    $('#btPts').innerHTML = ok ? '<b class="ok-text">আঘাত লেগেছে!</b>' : '<b class="bad-text">লাইফ গেল</b>';
    $('.bt-hp u', root).style.width = `${100 - hit * 100 / n}%`;
    await sleep(ok ? 900 : 1800);
    if (!here()) return;
  }
  const won = life > 0;
  if (won) { ctx.prog.boss = { ...(ctx.prog.boss || {}), [key]: Date.now() }; ctx.save(); sound('win'); }
  finish(root, {
    icon: won ? '🏅' : '👹', cls: won ? 'w' : '',
    title: won ? 'বস হারিয়ে দিয়েছ!' : 'বস এবার জিতে গেল',
    text: won ? `${esc(info.name)} অধ্যায়ের ব্যাজ পেলে${life === lives ? ' — একটাও ভুল নেই!' : ''}` : `${toBn(hit)}টি সঠিক হয়েছিল। ভুলগুলো রিভিশনে আছে, পড়ে আবার এসো।`,
    again: () => bossFight(root, ctx, key, here), big: `${toBn(hit)}/${toBn(n)}`, sub: `বস ফাইট · ${info.name}`,
  });
  weakCard($('#btAgain'), ctx, key, missed).catch(() => {});
}

export async function rapidFire(root, ctx, key, here) {
  if (!ctx.access(key)) throw new Error('এই অধ্যায়টি আগে একবার খোলো।');
  const qs = shuffle((await ctx.getQs(key)).filter((q) => q.opts && q.opts.length >= 2 && !q.stim));
  if (!here()) return;
  if (qs.length < 5) throw new Error('এই অধ্যায়ে যথেষ্ট প্রশ্ন নেই।');
  if (!(await ctx.pay('র‍্যাপিড ফায়ার'))) return;
  const end = Date.now() + RAPID_SEC * 1000;
  let score = 0;
  let right = 0;
  let combo = 0;
  let best = 0;
  const missed = [];
  for (let i = 0; Date.now() < end; i += 1) {
    // a small chapter runs out before the clock: its questions come round again, and count as practice only once
    const at = i % qs.length;
    if (i && !at) shuffle(qs);
    const q = qs[at];
    const head = `<div class="bt-head"><b>⚡ ${toBn(score)}</b>${combo > 1 ? `<span class="bt-x2">🔥 কম্বো ${toBn(combo)}</span>` : ''}<span class="grow"></span><b class="bt-sec" id="btSec"></b></div>`;
    const pick = await ask(root, q, head, (end - Date.now()) / 1000, here, true);
    if (pick === null) return;
    if (pick < 0) break;
    const ok = pick === q.ans;
    if (i < qs.length) ctx.record(key, [{ id: q.id, pick }]).catch(() => {});
    combo = ok ? combo + 1 : 0;
    best = Math.max(best, combo);
    if (!ok && !missed.includes(q.id)) missed.push(q.id);
    // a combo pays up to three times; a wrong answer ends it
    if (ok) { right += 1; score += 10 * Math.min(3, Math.ceil(combo / 3)); }
    sound(ok ? (combo > 2 ? 'combo' : 'right') : 'wrong');
    await sleep(ok ? 450 : 1100);
    if (!here()) return;
  }
  const old = ((ctx.prog.rapid || {})[key]) || 0;
  if (score > old) { ctx.prog.rapid = { ...(ctx.prog.rapid || {}), [key]: score }; ctx.save(); }
  finish(root, {
    icon: score > old ? '🚀' : '⏱️', cls: score > old ? 'w' : '',
    title: score > old && old ? 'নতুন রেকর্ড!' : `${toBn(score)} পয়েন্ট`,
    text: `${toBn(right)}টি সঠিক · সবচেয়ে লম্বা কম্বো ${toBn(best)}${old ? ` · আগের সেরা ${toBn(old)}` : ''}`,
    again: () => rapidFire(root, ctx, key, here), big: toBn(score), sub: `র‍্যাপিড ফায়ার · ${(ctx.chapters.find((c) => c.key === key) || {}).name || ''}`,
  });
  weakCard($('#btAgain'), ctx, key, missed).catch(() => {});
}

// the questions missed in the match, once more without a clock
export async function replayWrong(root, list, here) {
  let right = 0;
  for (let i = 0; i < list.length; i += 1) {
    const pick = await ask(root, list[i], `<div class="bt-head"><b>ভুল প্রশ্ন ${toBn(i + 1)}/${toBn(list.length)}</b></div>`, 0, here);
    if (pick === null) return;
    const ok = pick === list[i].ans;
    if (ok) right += 1;
    sound(ok ? 'right' : 'wrong');
    $('#btPts').innerHTML = ok ? '<b class="ok-text">এবার ঠিক!</b>' : `<span class="small">${list[i].expl || ''}</span>`;
    await sleep(ok ? 900 : 3500);
    if (!here()) return;
  }
  toast(`${toBn(right)}/${toBn(list.length)} এবার ঠিক হয়েছে`, 'ok');
  finish(root, { icon: right === list.length ? '✅' : '📘', title: right === list.length ? 'সব ভুল শুধরে ফেলেছ!' : `${toBn(right)}টি শুধরেছ`, text: 'বাকিগুলো রিভিশনে থাকবে।', again: () => replayWrong(root, list, here) });
}
