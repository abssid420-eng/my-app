// Small study helpers: today's revision card, readiness per subject, the month card to share,
// topics the boards ask most, and keeping chapters on the phone.
import { $, esc, toBn, toast, ic, icon, progressBar } from './ui.js';
import { sourcesOf } from './sources.js';

export const revisionCardHtml = (n) => (n ? `<a class="plan-card" href="#/revise/due"><span class="plan-ico">${icon('refresh')}</span>
  <span class="grow"><b>আজকের রিভিশন</b><small>আগে ভুল করা ${toBn(Math.min(n, 30))}টি প্রশ্ন আজ আবার দেখো</small></span>${ic('next')}</a>` : '');

// readiness: 60% from questions solved, 40% from chapters passed
export function readinessHtml(chapters) {
  const by = new Map();
  for (const c of chapters) {
    const x = by.get(c.subject) || { sum: 0, n: 0 };
    x.sum += (c.count ? Math.min(1, c.solved / c.count) * 0.6 : 0) + (c.passed ? 0.4 : 0);
    x.n += 1;
    by.set(c.subject, x);
  }
  if (!by.size) return '';
  const rows = [...by].map(([name, x]) => [name, Math.round((x.sum / x.n) * 100)]).sort((a, b) => a[1] - b[1]);
  const all = Math.round(rows.reduce((a, r) => a + r[1], 0) / rows.length);
  return `<div class="card"><div class="row-between"><h3>${ic('target')} পরীক্ষার প্রস্তুতি</h3><b class="ready-all">${toBn(all)}%</b></div>
    ${rows.map(([name, p]) => `<div class="ready-row"><span>${esc(name)}</span><b>${toBn(p)}%</b>${progressBar(p)}</div>`).join('')}
    <p class="muted small">সবচেয়ে পিছিয়ে থাকা বিষয় ওপরে। MCQ শেষ করলে আর অধ্যায় পাস করলে বাড়ে।</p></div>`;
}

// which topics of this chapter come most in board questions
export function boardTopicsHtml(questions) {
  const m = new Map();
  for (const q of questions) if (q.topic && sourcesOf(q.tags).board) m.set(q.topic, (m.get(q.topic) || 0) + 1);
  const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!top.length) return '';
  return `<div class="card"><h3>${ic('chart')} বোর্ডে বেশি আসা টপিক</h3>${top.map(([t, n], i) => `<div class="xp-part"><span>${toBn(i + 1)}. ${esc(t)}</span><b>${toBn(n)}টি বোর্ড প্রশ্ন</b></div>`).join('')}</div>`;
}

export async function keepOffline(btn, keys, getQs) {
  btn.disabled = true;
  let done = 0;
  for (const k of keys) {
    try { await getQs(k); done += 1; } catch { /* a locked chapter is skipped */ }
    btn.textContent = `${toBn(done)}/${toBn(keys.length)} অধ্যায় রাখা হচ্ছে…`;
  }
  btn.textContent = `${toBn(done)}টি অধ্যায় ফোনে রাখা হলো`;
  toast(done ? 'ইন্টারনেট না থাকলেও এগুলো পড়তে পারবে' : 'এখন রাখা গেল না', done ? 'ok' : 'bad');
}

// a picture of the last 30 days, to share
export async function shareMonth(name, r) {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1080;
  const g = c.getContext('2d');
  const text = (s, y, size, color, bold = 700) => { g.fillStyle = color; g.font = `${bold} ${size}px "Hind Siliguri", sans-serif`; g.textAlign = 'center'; g.fillText(s, 540, y, 960); };
  g.fillStyle = '#0b2b55';
  g.fillRect(0, 0, 1080, 1080);
  g.strokeStyle = '#e8b44c';
  g.lineWidth = 8;
  g.strokeRect(36, 36, 1008, 1008);
  try { await document.fonts.load('700 60px "Hind Siliguri"'); } catch { /* the plain font will do */ }
  text('Orbit Academy', 150, 54, '#e8b44c');
  text('আমার শেষ ৩০ দিন', 240, 44, '#ffffff', 500);
  text(name, 340, 72, '#ffffff');
  text(`লেভেল ${toBn(r.level.n)} · ${r.level.tier}`, 430, 46, '#e8b44c');
  [[r.stats.days30, 'দিন পড়েছি'], [r.stats.mcq30, 'MCQ করেছি'], [r.stats.tested ? `${toBn(r.stats.accuracy)}%` : '—', 'সঠিক']].forEach(([n, label], i) => {
    g.fillStyle = '#ffffff'; g.textAlign = 'center';
    g.font = '700 100px "Hind Siliguri", sans-serif'; g.fillText(toBn(n), 220 + i * 320, 640, 290);
    g.font = '500 40px "Hind Siliguri", sans-serif'; g.fillText(label, 220 + i * 320, 710, 290);
  });
  text(`সেরা টানা ${toBn(r.streak.best)} দিন`, 850, 44, '#ffffff', 500);
  text('orbitacademyonline.com', 980, 40, '#e8b44c', 500);
  const blob = await new Promise((done) => c.toBlob(done, 'image/png'));
  const file = new File([blob], 'orbit-my-month.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// the Friday exam result as a picture to share
export async function shareWeek(dateText, r, rank = null) {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext('2d');
  const text = (s, x, y, size, color, bold = 700, max = 960) => { g.fillStyle = color; g.font = `${bold} ${size}px "Hind Siliguri", sans-serif`; g.textAlign = 'center'; g.fillText(s, x, y, max); };
  g.fillStyle = '#0b2b55';
  g.fillRect(0, 0, 1080, 1350);
  g.strokeStyle = '#e8b44c';
  g.lineWidth = 8;
  g.strokeRect(36, 36, 1008, 1278);
  try { await document.fonts.load('700 60px "Hind Siliguri"'); } catch { /* the plain font will do */ }
  text('Orbit Academy', 540, 170, 60, '#e8b44c');
  text(`শুক্রবারের পরীক্ষা · ${dateText}`, 540, 270, 44, '#ffffff', 500);
  text(`${toBn(r.score)} / ${toBn(r.n)}`, 540, 600, 220, '#ffffff');
  [[`${toBn(Math.round((r.score / r.n) * 100))}%`, 'সঠিক'], [toBn(r.point), 'পয়েন্ট'], [toBn(r.mcq || 0), 'সপ্তাহের MCQ']].forEach(([n, label], i) => {
    text(n, 220 + i * 320, 850, 90, '#e8b44c', 700, 290);
    text(label, 220 + i * 320, 920, 40, '#ffffff', 500, 290);
  });
  if (rank && rank.all) {
    text(`আমার অবস্থান ${toBn(rank.all.rank)} / ${toBn(rank.of)}${rank.cls ? ` · ক্লাসে ${toBn(rank.cls.rank)}` : ''}`, 540, 1020, 52, '#e8b44c');
    if (rank.live) text('(আজ সবার জমা শেষ হলে বদলাতে পারে)', 540, 1070, 30, '#cbd5e1', 500);
  }
  text('আমি নিয়মিত পড়ছি — তুমিও এসো', 540, 1150, 46, '#ffffff', 500);
  text('orbitacademyonline.com', 540, 1250, 42, '#e8b44c', 500);
  const blob = await new Promise((done) => c.toBlob(done, 'image/png'));
  const file = new File([blob], 'orbit-friday.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
