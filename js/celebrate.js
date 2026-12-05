// A reward moment for good results: a full-screen card with a medal, rays, stars, the score counting
// up, badges for what was really achieved, real confetti, a soft chime and a little phone buzz.
// Levels: 'good' (well done), 'pass' (passed the chapter — e.g. 23/25), 'target' (reached the higher
// target), 'perfect' (every answer right). Only facts are shown — nothing invented.
import { esc, toBn } from './ui.js';

const LOOK = {
  good: { medal: '⭐', stars: 1, tone: '#3b82f6', title: 'খুব ভালো!' },
  pass: { medal: '🏅', stars: 2, tone: '#16a34a', title: 'অভিনন্দন!' },
  target: { medal: '🏆', stars: 3, tone: '#f59e0b', title: 'অসাধারণ!' },
  perfect: { medal: '💯', stars: 3, tone: '#e11d48', title: 'পারফেক্ট!' },
};
const PRAISE = {
  good: ['তুমি ঠিক পথে আছ — এভাবেই চালিয়ে যাও!', 'প্রতিদিনের এই চেষ্টাই তোমাকে এগিয়ে নিচ্ছে।', 'আরেকটু চেষ্টা করলেই পরের ধাপ তোমার!'],
  pass: ['তোমার পরিশ্রম কাজে লাগছে — দারুণ করছ!', 'এই অধ্যায় এখন তোমার দখলে। গর্ব করার মতো!', 'ধারাবাহিক থাকো — A+ তোমার হাতের নাগালে।'],
  target: ['তুমি সেরাদের কাতারে! নিজেকে একটা বাহবা দাও।', 'এই স্কোর সহজে আসে না — তুমি সত্যিই ভালো করছ!', 'অসাধারণ মনোযোগ — এভাবেই এগিয়ে যাও!'],
  perfect: ['একটাও ভুল নেই! তুমি একদম চ্যাম্পিয়ন!', 'পুরো নম্বর — এর চেয়ে ভালো আর হয় না!', 'নিখুঁত! তোমার প্রস্তুতি দারুণ মজবুত।'],
};
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// once per result (so going back to the result page does not repeat it)
export function celebrateOnce(key, opts) {
  const k = 'orbit_cel_' + key;
  if (localStorage.getItem(k)) return;
  localStorage.setItem(k, '1');
  celebrate(opts);
}

export function celebrate({ level = 'pass', score, total, name = '', sub = '', badges = [] } = {}) {
  const L = LOOK[level] || LOOK.pass;
  document.querySelector('.cel')?.remove();
  const first = String(name || '').trim().split(/\s+/)[0];
  const praise = PRAISE[level][Math.floor(Math.random() * PRAISE[level].length)];
  const ov = document.createElement('div');
  ov.className = `cel cel-${level}`;
  ov.style.setProperty('--tone', L.tone);
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-label', L.title);
  ov.innerHTML = `<canvas class="cel-fx"></canvas>
    <div class="cel-card">
      <div class="cel-hero"><div class="cel-rays"></div><div class="cel-ring"></div><div class="cel-medal">${L.medal}</div>
        <span class="cel-sp" style="--a:20deg">✨</span><span class="cel-sp" style="--a:140deg">⭐</span><span class="cel-sp" style="--a:250deg">✨</span></div>
      <h2>${L.title}${first ? ` <span>${esc(first)}</span>` : ''}</h2>
      ${sub ? `<p class="cel-sub">${esc(sub)}</p>` : ''}
      ${score != null ? `<div class="cel-score"><b id="celN">${toBn(0)}</b><span>/${toBn(total)}</span></div>` : ''}
      <div class="cel-stars">${[0, 1, 2].map((i) => `<i class="${i < L.stars ? 'on' : ''}" style="--i:${i}">★</i>`).join('')}</div>
      ${badges.length ? `<div class="cel-badges">${badges.map((b, i) => `<span style="--i:${i}">${esc(b)}</span>`).join('')}</div>` : ''}
      <p class="cel-praise">${esc(praise)}</p>
      <button class="btn big cel-go">চালিয়ে যাও 🚀</button>
    </div>`;
  document.body.appendChild(ov);
  const close = () => { ov.classList.add('out'); setTimeout(() => ov.remove(), 280); document.removeEventListener('keydown', key); };
  const key = (e) => { if (e.key === 'Escape' || e.key === 'Enter') close(); };
  document.addEventListener('keydown', key);
  ov.querySelector('.cel-go').onclick = close;
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  setTimeout(() => ov.querySelector('.cel-go')?.focus(), 400);
  // the score counts up
  const n = ov.querySelector('#celN');
  if (n) {
    if (calm()) n.textContent = toBn(score);
    else { const t0 = performance.now(); const step = (t) => { const k = Math.min(1, (t - t0) / 1100); n.textContent = toBn(Math.round(score * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); }; setTimeout(() => requestAnimationFrame(step), 350); }
  }
  chime(level);
  try { if (navigator.vibrate) navigator.vibrate(level === 'good' ? 60 : [60, 50, 120]); } catch { /* none */ }
  if (!calm()) confetti(ov.querySelector('.cel-fx'), level, L.tone);
}

// a short happy chime made in the browser (no sound file); quiet, and off if the student turned it off
function chime(level) {
  if (localStorage.getItem('orbit_sound') === 'off') return;
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const ctx = new A();
    const notes = level === 'good' ? [523, 659] : level === 'pass' ? [523, 659, 784] : [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const t = ctx.currentTime + 0.12 + i * 0.11;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.5);
    });
    setTimeout(() => ctx.close(), 1600);
  } catch { /* no sound, no harm */ }
}

// paper confetti from both lower corners, falling with a little flutter
function confetti(cv, level, tone) {
  const ctx = cv.getContext('2d'); if (!ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size();
  const cols = [tone, '#f59e0b', '#ec4899', '#22c55e', '#3b82f6', '#a855f7', '#facc15'];
  const N = { good: 60, pass: 120, target: 170, perfect: 220 }[level] || 120;
  const W = innerWidth, H = innerHeight;
  const P = [];
  const burst = (x, dir, n) => { for (let i = 0; i < n; i++) { const a = (-90 + dir * (15 + Math.random() * 40)) * Math.PI / 180; const v = 9 + Math.random() * 9; P.push({ x, y: H + 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35, c: cols[i % cols.length], f: Math.random() * 6, round: Math.random() < 0.25 }); } };
  burst(W * 0.08, 1, N / 2); burst(W * 0.92, -1, N / 2);
  if (level === 'target' || level === 'perfect') setTimeout(() => { burst(W * 0.3, 0.4, N / 4); burst(W * 0.7, -0.4, N / 4); }, 450);
  const t0 = performance.now();
  const frame = (t) => {
    if (!cv.isConnected) return;
    ctx.clearRect(0, 0, W, H);
    for (const p of P) {
      p.vy += 0.28; p.vx *= 0.99; p.vy = Math.min(p.vy, 4.2);
      p.x += p.vx + Math.sin((t / 260) + p.f) * 0.8; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2.4, 0, 6.3); ctx.fill(); }
      else { ctx.scale(1, Math.abs(Math.cos(t / 180 + p.f)) * 0.8 + 0.2); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      ctx.restore();
    }
    if (t - t0 < 5200) requestAnimationFrame(frame); else ctx.clearRect(0, 0, W, H);
  };
  requestAnimationFrame(frame);
}
