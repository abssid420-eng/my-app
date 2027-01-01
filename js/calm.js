// Two calm games: match each question with its answer (no clock), and a garden that grows with study.
import { $, $$, esc, toBn, toast } from './ui.js';
import { plant, sprout } from './game-art.js';
import { sound } from './sound.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const plain = (h) => { const d = document.createElement('div'); d.innerHTML = String(h); return d.textContent.trim(); };
const PAIRS = 6;
const ROUNDS = 4; // about five minutes

// only questions that still make sense with the options taken away
function pairsOf(all) {
  const seen = new Set();
  return shuffle(all.slice()).filter((q) => {
    if (q.stim || !q.opts || !Number.isInteger(q.ans)) return false;
    const s = plain(q.stem);
    const a = plain(q.opts[q.ans]);
    if (!a || s.length > 90 || a.length > 30 || seen.has(a) || /নিচের|কোনটি সঠিক|i\s*(ও|,)\s*ii|following/i.test(`${s} ${a}`)) return false;
    seen.add(a);
    return true;
  }).slice(0, PAIRS * ROUNDS);
}

export async function matchPairs(root, ctx, key, here) {
  if (!ctx.access(key)) throw new Error('এই অধ্যায়টি আগে একবার খোলো।');
  const list = pairsOf(await ctx.getQs(key));
  if (!here()) return;
  if (list.length < 4) throw new Error('এই অধ্যায়ে জোড়া মেলানোর মতো ছোট প্রশ্ন যথেষ্ট নেই। অন্য অধ্যায় বাছো।');
  if (!(await ctx.pay('জোড়া মিলাও'))) return;
  // boards of six; a few left over at the end make no board of their own
  const boards = [];
  for (let i = 0; i < list.length; i += PAIRS) if (!i || list.length - i >= 4) boards.push(list.slice(i, i + PAIRS));
  const all = boards.flat();
  let miss = 0;
  const play = (round) => {
  const qs = boards[round];
  const cards = shuffle(qs.flatMap((q, i) => [{ i, side: 'q', html: q.stem }, { i, side: 'a', html: q.opts[q.ans] }]));
  let first = null;
  let busy = false;
  let found = 0;
  root.innerHTML = `<div class="bt-head"><b>🃏 জোড়া মিলাও</b>${boards.length > 1 ? `<span class="bt-x2">রাউন্ড ${toBn(round + 1)}/${toBn(boards.length)}</span>` : ''}<span class="grow"></span><span id="mpScore">০/${toBn(qs.length)}</span></div><p class="muted small">প্রশ্ন আর তার উত্তর — দুটো কার্ড উল্টাও।</p>
    <div class="mp-grid">${cards.map((c, n) => `<button type="button" class="mp-card ${c.side}" data-n="${n}"><span class="back">${c.side === 'q' ? '?' : '✓'}</span><span class="face">${c.html}</span></button>`).join('')}</div>`;
  window.scrollTo(0, 0);
  $$('.mp-card').forEach((b) => {
    b.onclick = async () => {
      if (busy || b.classList.contains('open')) return;
      b.classList.add('open');
      const c = cards[Number(b.dataset.n)];
      if (!first) { first = { b, c }; return; }
      busy = true;
      const ok = first.c.i === c.i && first.c.side !== c.side;
      sound(ok ? 'right' : 'wrong');
      await sleep(ok ? 450 : 1300);
      if (!here()) return;
      if (ok) { first.b.classList.add('done'); b.classList.add('done'); found += 1; $('#mpScore').textContent = `${toBn(found)}/${toBn(qs.length)}`; } else { first.b.classList.remove('open'); b.classList.remove('open'); miss += 1; }
      first = null;
      busy = false;
      if (found < qs.length) return;
      if (round + 1 < boards.length) { sound('combo'); play(round + 1); return; }
      const each = miss / boards.length;
      const stars = each <= 2 ? 3 : each <= 5 ? 2 : 1;
      sound('win');
      root.innerHTML = `<section class="bt-end w"><div class="bt-big">${'⭐'.repeat(stars)}</div><h2>সব জোড়া মিলেছে!</h2><p>ভুল চেষ্টা ${toBn(miss)} বার।</p></section>
        <div class="card">${all.map((q) => `<div class="mp-list"><div>${q.stem}</div><b>${q.opts[q.ans]}</b></div>`).join('')}</div>
        <button type="button" class="btn big block" id="btAgain">🔁 আবার খেলো</button><a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
      $('#btAgain').onclick = () => matchPairs(root, ctx, key, here).catch((e) => toast(e.message, 'bad'));
    };
  });
  };
  play(0);
}

const PETALS = ['#ff8fb1', '#c4a1ff', '#ffd25e', '#7dd3fc', '#ff9f7a'];
const PER_PLANT = 30;

// every thirty real answers is one more flower; nothing to buy and nothing that dies
export function garden(root, ctx) {
  const days = ctx.prog.good || ctx.prog.days || {};
  const total = Object.values(days).reduce((a, n) => a + n, 0);
  const grown = Math.floor(total / PER_PLANT);
  const rest = total % PER_PLANT;
  const today = days[new Date().toLocaleDateString('en-CA')] || 0;
  const shown = Math.min(grown, 60);
  root.innerHTML = `<div class="gd-sky"><h2>🌸 আমার বাগান</h2><p>${grown ? `${toBn(grown)}টি ফুল ফুটেছে` : 'প্রথম ফুলটা ফোটার অপেক্ষায়'}</p>
      <div class="gd-bed">${Array.from({ length: shown }, (_, i) => `<span style="--d:${(i % 5) * 0.3}s">${plant(PETALS[(i * 3) % PETALS.length])}</span>`).join('')}<span class="new">${sprout(rest / PER_PLANT)}</span></div>
      ${grown > shown ? `<p class="small">আর ${toBn(grown - shown)}টি ফুল পেছনের বাগানে।</p>` : ''}</div>
    <div class="card"><p>পরের ফুলটা ফুটতে আর <b>${toBn(PER_PLANT - rest)}টি</b> MCQ।</p><p class="small muted">${today ? `আজ ${toBn(today)}টি পড়ে চারায় পানি দিয়েছ।` : 'আজ এখনো পানি দেওয়া হয়নি — কয়েকটা MCQ করো।'} ফুল কখনো শুকায় না।</p>
      <button type="button" class="btn block" id="gdStudy">পড়তে যাই</button></div>
    <a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
  $('#gdStudy').onclick = () => ctx.go('#/');
}

// a question with one of its options offered as the answer: true, or a trick? swipe or tap
export async function trueFalse(root, ctx, key, here) {
  if (!ctx.access(key)) throw new Error('এই অধ্যায়টি আগে একবার খোলো।');
  const all = shuffle((await ctx.getQs(key)).slice()).filter((q) => {
    if (q.stim || !q.opts || q.opts.length < 2 || !Number.isInteger(q.ans)) return false;
    const s = plain(q.stem);
    return s.length <= 120 && q.opts.every((o) => plain(o).length <= 40) && !/নিচের|কোনটি সঠিক|নয়|নহে|i\s*(ও|,)\s*ii|following| not /i.test(`${s} ${q.opts.map(plain).join(' ')}`);
  }).slice(0, 30);
  if (!here()) return;
  if (all.length < 5) throw new Error('এই অধ্যায়ে এই খেলার মতো ছোট প্রশ্ন যথেষ্ট নেই। অন্য অধ্যায় বাছো।');
  if (!(await ctx.pay('সত্যি না ধোঁকা'))) return;
  const cards = all.map((q) => {
    const truth = Math.random() < 0.5;
    const wrong = shuffle(q.opts.map((_, i) => i).filter((i) => i !== q.ans))[0];
    return { q, truth, shown: q.opts[truth ? q.ans : wrong] };
  });
  const good = Math.ceil(cards.length * 0.8);
  let i = 0;
  let right = 0;
  let combo = 0;
  let busy = false;
  const answer = async (says) => {
    if (busy) return;
    busy = true;
    const c = cards[i];
    const ok = says === c.truth;
    combo = ok ? combo + 1 : 0;
    if (ok) right += 1;
    sound(ok ? (combo > 2 ? 'combo' : 'right') : 'wrong');
    const el = $('.tf-card');
    el.style.transform = `translateX(${says ? 60 : -60}px) rotate(${says ? 6 : -6}deg)`;
    el.classList.add(ok ? 'ok' : 'no');
    $('#tfSay').innerHTML = ok ? '<b class="ok-text">ধরেছ!</b>' : `<b class="bad-text">ভুল</b> · ঠিক উত্তর: ${c.q.opts[c.q.ans]}`;
    await sleep(ok ? 550 : 1800);
    if (!here()) return;
    i += 1;
    busy = false;
    if (i < cards.length) { draw(); return; }
    if (right >= good) sound('win');
    root.innerHTML = `<section class="bt-end ${right >= good ? 'w' : ''}"><div class="bt-big">${right >= good ? '🏆' : '🤔'}</div><h2>${toBn(right)}/${toBn(cards.length)}</h2><p>${right >= good ? 'তোমাকে ধোঁকা দেওয়া কঠিন!' : 'কয়েকটা ধোঁকা খেয়েছ। আবার চেষ্টা করো।'}</p></section>
      <button type="button" class="btn big block" id="btAgain">🔁 আবার খেলো</button><a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
    $('#btAgain').onclick = () => trueFalse(root, ctx, key, here).catch((e) => toast(e.message, 'bad'));
  };
  function draw() {
    const c = cards[i];
    root.innerHTML = `<div class="bt-game"><div class="bt-head"><b>🕵️ সত্যি না ধোঁকা · ${toBn(i + 1)}/${toBn(cards.length)}</b><span class="grow"></span>${combo > 1 ? `<span class="bt-x2">🔥 ${toBn(combo)}</span>` : ''}</div>
      <div class="tf-card"><div class="tf-q">${c.q.stem}</div><small>উত্তর বলা হচ্ছে</small><div class="tf-a">${c.shown}</div></div>
      <p class="center small muted" id="tfSay">ডানে টানলে সত্যি, বামে টানলে ধোঁকা</p>
      <div class="bt-two"><button type="button" class="btn big lab-no" data-says="0">✖ ধোঁকা</button><button type="button" class="btn big lab-yes" data-says="1">✔ সত্যি</button></div></div>`;
    window.scrollTo(0, 0);
    $$('[data-says]').forEach((b) => { b.onclick = () => answer(b.dataset.says === '1'); });
    const el = $('.tf-card');
    let from = null;
    el.onpointerdown = (e) => { from = e.clientX; el.setPointerCapture(e.pointerId); };
    el.onpointermove = (e) => { if (from !== null && !busy) el.style.transform = `translateX(${e.clientX - from}px) rotate(${(e.clientX - from) / 20}deg)`; };
    el.onpointerup = (e) => { if (from === null) return; const dx = e.clientX - from; from = null; if (Math.abs(dx) > 70) answer(dx > 0); else el.style.transform = ''; };
  }
  draw();
}
