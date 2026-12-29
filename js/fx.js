// The game zone's life: a little planet friend who cheers, sparks on a right answer, a shake on a wrong
// one, combo shouts, confetti and rays on a win, and the gem prize. It only watches the screen, so no
// game has to know about it.
import { toBn } from './ui.js';
import { sound } from './sound.js';

const RIGHT = ['দারুণ!', 'ফাটিয়ে দিলে!', 'একদম ঠিক!', 'চালিয়ে যাও!', 'বাহ!', 'তুমি পারো!'];
const WRONG = ['সমস্যা নেই, পরেরটা!', 'এটা মনে রেখো', 'আবার হবে!', 'ভুল থেকেই শেখা'];
const WIN = ['অসাধারণ খেলেছ!', 'আজ তোমার দিন!', 'এভাবেই এগিয়ে যাও!'];
const LOSE = ['আরেকবার চেষ্টা করলেই পারবে', 'ভুলগুলো দেখে আবার এসো', 'হাল ছেড়ো না!'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// our own mascot: a round planet with a ring; mood is happy, wow, sad or think
export function buddy(mood = 'happy') {
  const mouth = { happy: '<path d="M38 60q12 11 24 0" fill="none" stroke="#1b1440" stroke-width="4" stroke-linecap="round"/>', wow: '<path d="M37 57h26q-2 17-13 17T37 57z" fill="#1b1440"/><path d="M43 70q7-6 14 0-3 4-7 4t-7-4z" fill="#ff8fb1"/>', sad: '<path d="M39 66q11-9 22 0" fill="none" stroke="#1b1440" stroke-width="4" stroke-linecap="round"/>', think: '<path d="M41 63h18" stroke="#1b1440" stroke-width="4" stroke-linecap="round"/>' }[mood];
  const eyes = mood === 'wow' ? '<path d="m38 37 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1zM62 37l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffd25e"/>' : '<ellipse cx="39" cy="45" rx="6" ry="8" fill="#1b1440"/><ellipse cx="61" cy="45" rx="6" ry="8" fill="#1b1440"/><circle cx="41" cy="42" r="2.4" fill="#fff"/><circle cx="63" cy="42" r="2.4" fill="#fff"/>';
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="58" rx="47" ry="13" fill="none" stroke="#ffd25e" stroke-width="5" transform="rotate(-14 50 58)"/><circle cx="50" cy="50" r="33" fill="#8b7bff"/><path d="M27 29a33 33 0 0 1 36-9c-18 0-30 10-36 26z" fill="#b3a8ff"/>${eyes}<circle cx="30" cy="58" r="5" fill="#ff8fb1" opacity=".75"/><circle cx="70" cy="58" r="5" fill="#ff8fb1" opacity=".75"/>${mouth}<path d="M4 70q20 9 52-1t40-22" fill="none" stroke="#ffd25e" stroke-width="5" stroke-linecap="round"/></svg>`;
}

const COLOURS = ['#ffd25e', '#ff8fb1', '#38e1ff', '#4ade80', '#a78bfa', '#fb923c'];
const layer = () => { let el = document.getElementById('fxLayer'); if (!el) { el = document.createElement('div'); el.id = 'fxLayer'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); } return el; };
const drop = (el, ms) => setTimeout(() => el.remove(), ms);

function sparks(at) {
  if (calm() || !at) return;
  const r = at.getBoundingClientRect();
  for (let i = 0; i < 16; i += 1) {
    const s = document.createElement('i');
    s.className = 'fx-spark';
    const a = (Math.PI * 2 * i) / 16;
    const d = 46 + Math.random() * 60;
    s.style.cssText = `left:${r.left + 30}px;top:${r.top + r.height / 2}px;background:${COLOURS[i % COLOURS.length]};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px`;
    layer().appendChild(s);
    drop(s, 800);
  }
}

export function confetti(n = 90) {
  if (calm()) return;
  // the victory effect bought in the gem shop
  const effect = localStorage.getItem('orbit_fx');
  if (effect === 'e_bolt') { const z = document.createElement('div'); z.className = 'fx-bolt'; layer().appendChild(z); drop(z, 1500); }
  for (let i = 0; i < n; i += 1) {
    const s = document.createElement('i');
    s.className = effect === 'e_stars' ? 'fx-conf star' : 'fx-conf';
    if (effect === 'e_stars') s.textContent = '★';
    s.style.cssText = `left:${Math.random() * 100}vw;background:${COLOURS[i % COLOURS.length]};animation-delay:${Math.random() * 0.8}s;animation-duration:${2 + Math.random() * 1.6}s;--sway:${(Math.random() - 0.5) * 160}px`;
    layer().appendChild(s);
    drop(s, 4600);
  }
}

function say(mood, text) {
  layer().querySelector('.fx-buddy')?.remove();
  const el = document.createElement('div');
  el.className = 'fx-buddy';
  el.innerHTML = `${buddy(mood)}<b>${text}</b>`;
  layer().appendChild(el);
  drop(el, 1400);
}

function shout(text) {
  const el = document.createElement('div');
  el.className = 'fx-shout';
  el.textContent = text;
  layer().appendChild(el);
  drop(el, 1200);
}

// shake the box, then the prize
export async function openChest(S, box) {
  box?.classList.add('opening');
  sound('combo');
  const out = await S.battle({ do: 'chest' }).catch(() => null);
  await new Promise((r) => setTimeout(r, 900));
  box?.classList.remove('opening', 'ready');
  if (out && out.gems) { confetti(60); gemRain(out.gems); }
  return out;
}

export function gemRain(amount) {
  if (!amount) return;
  const el = document.createElement('div');
  el.className = 'fx-prize';
  el.innerHTML = `<span>💎</span><b>+${toBn(amount)}</b><small>জেম পুরস্কার</small>`;
  layer().appendChild(el);
  drop(el, 2600);
  sound('combo');
  if (calm()) return;
  // gems fly to a little purse in the corner
  const purse = document.createElement('div');
  purse.className = 'fx-purse';
  purse.innerHTML = `💎 <b>+${toBn(amount)}</b>`;
  layer().appendChild(purse);
  drop(purse, 2800);
  for (let i = 0; i < 8; i += 1) {
    const f = document.createElement('i');
    f.className = 'fx-fly';
    f.textContent = '💎';
    f.style.cssText = `--sx:${(Math.random() - 0.5) * 140}px;animation-delay:${0.5 + i * 0.09}s`;
    layer().appendChild(f);
    drop(f, 2600);
  }
  for (let i = 0; i < Math.min(10, amount + 4); i += 1) {
    const s = document.createElement('i');
    s.className = 'fx-gem';
    s.textContent = '💎';
    s.style.cssText = `left:${15 + Math.random() * 70}vw;animation-delay:${i * 0.09}s`;
    layer().appendChild(s);
    drop(s, 2600);
  }
}

let started = false;
let combo = 0;
let tapped = 0;
let shown = 0;

export function initFx(root, ctx) {
  if (started) return;
  started = true;
  const inGame = () => location.hash.startsWith('#/battle');
  root.addEventListener('click', (e) => { if (e.target.closest('.opt')) tapped = Date.now(); }, true);
  window.addEventListener('hashchange', () => { combo = 0; document.body.classList.remove('fever', 'clutch'); document.getElementById('fxLayer')?.replaceChildren(); });

  const answered = () => {
    const box = root.querySelector('#btQ');
    if (!box || box.dataset.fx) return;
    if (!box.dataset.seen) { box.dataset.seen = '1'; shown = Date.now(); }
    const good = box.querySelector('.opt.correct');
    const bad = box.querySelector('.opt.wrong');
    if (!good && !bad) return;
    box.dataset.fx = '1';
    if (!bad && Date.now() - tapped < 6000) {
      combo += 1;
      sparks(good);
      sound('right', combo);
      if (combo === 4) { document.body.classList.add('fever'); shout('🔥 ফিভার!'); say('wow', 'আগুন ঝরাচ্ছ!'); } else if (combo >= 3) { shout(`🔥 ${toBn(combo)} কম্বো!`); say('wow', pick(RIGHT)); } else say('happy', pick(RIGHT));
    } else {
      combo = 0;
      document.body.classList.remove('fever');
      if (!calm()) box.classList.add('fx-shake');
      // a wrong tap in the first three seconds is a guess: say so, kindly
      say(tapped && tapped - shown < 3000 ? 'think' : 'sad', tapped && tapped - shown < 3000 ? 'তাড়াহুড়ো নয়, ভেবে দাও!' : pick(WRONG));
    }
    tapped = 0;
  };

  const ending = async () => {
    const end = root.querySelector('.bt-end');
    // the screens that ask something (deeper or out, not enough gems) are not a result
    if (!end || end.dataset.fx || root.querySelector('#btOut, #gmStudy, #dyGo')) return;
    end.dataset.fx = '1';
    combo = 0;
    const won = end.classList.contains('w');
    const lost = end.classList.contains('l');
    document.getElementById('fxLayer')?.replaceChildren();
    const face = document.createElement('div');
    face.className = 'fx-face';
    face.innerHTML = `${won ? '<i class="fx-rays"></i>' : ''}${buddy(won ? 'wow' : 'think')}<p>${pick(won ? WIN : LOSE)}</p>`;
    end.prepend(face);
    if (won) confetti();
    document.body.classList.remove('fever');
    if (won) {
      const stars = document.createElement('div');
      stars.className = 'fx-stars';
      stars.innerHTML = '<i>★</i><i>★</i><i>★</i>';
      face.appendChild(stars);
    }
    if (end.dataset.gems) { gemRain(Number(end.dataset.gems)); return; }
    // a solo game that was paid for: ask the server for the prize (once, and only up to the day's limit)
    if (window.__soloWatch) { window.__soloWatch.stop(); window.__soloWatch = null; }
    if (!won || /#\/battle\/[a-z0-9]{8,}$/i.test(location.hash)) return;
    if (window.__soloAway) { window.__soloAway = false; return; } // left the game while playing: no prize
    const out = await ctx().S.battle({ do: 'win' }).catch(() => null);
    if (out && out.gems && inGame()) {
      gemRain(out.gems);
      const chip = document.createElement('p');
      chip.className = 'fx-won';
      chip.textContent = `+${toBn(out.gems)} জেম জিতেছ 💎`;
      if (end.isConnected) end.appendChild(chip);
    }
  };

  let due = 0;
  new MutationObserver(() => {
    if (!inGame() || due) return;
    due = setTimeout(() => { due = 0; answered(); ending(); }, 40);
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
}
