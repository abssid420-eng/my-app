// Board-year map, penalty shootout, the player card and the form arrow of a chapter.
import { $, esc, toBn, toast, ic } from './ui.js';
import { sourcesOf, sourceSummary } from './sources.js';
import { ask, secFor } from './arcade.js';
import { sound } from './sound.js';

const DAY = 86400000;
import { formOf } from './form.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export { formOf, formHtml } from './form.js';

const done = (root, { icon, title, text, again, back, cls = '' }) => {
  root.innerHTML = `<section class="bt-end ${cls}"><div class="bt-big">${icon}</div><h2>${title}</h2><p>${text}</p></section>
    <button type="button" class="btn big block" id="btAgain">🔁 আবার খেলো</button><a class="btn ghost block" href="${back || '#/battle'}">ফিরে যাও</a>`;
  window.scrollTo(0, 0);
  $('#btAgain').onclick = again;
};

export async function boardMap(root, ctx, key, here) {
  if (!ctx.access(key)) throw new Error('এই অধ্যায়টি আগে একবার খোলো।');
  const all = await ctx.getQs(key);
  if (!here()) return;
  const info = ctx.chapters.find((c) => c.key === key);
  const years = sourceSummary(all).years.slice().reverse(); // oldest first, like levels
  const stars = () => ((ctx.prog.map || {})[key]) || {};
  if (!years.length) { root.innerHTML = '<div class="card empty-state">এই অধ্যায়ে এখনো বোর্ড-সাল লেখা প্রশ্ন নেই।</div><a class="btn ghost block" href="#/battle">ফিরে যাও</a>'; return; }
  const total = Object.values(stars()).reduce((a, b) => a + b, 0);
  root.innerHTML = `<div class="card"><h3>${ic('target')} ${esc(info ? info.name : '')}</h3><p class="muted small">প্রতিটা সাল একটা লেভেল। ৬০% পেলে ১ তারা, ৮০% পেলে ২, সব ঠিক হলে ৩। মোট ★ ${toBn(total)}/${toBn(years.length * 3)}</p></div>
    <div class="bt-map">${years.map(([y, n]) => { const s = stars()[y] || 0; return `<button type="button" data-y="${y}" class="${s ? 'got' : ''}"><b>${toBn(y)}</b><span>${'★'.repeat(s)}${'☆'.repeat(3 - s)}</span><small>${toBn(Math.min(20, n))}টি প্রশ্ন</small></button>`; }).join('')}</div>
    <a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
  const play = async (year) => {
    if (!(await ctx.pay('বোর্ড ম্যাপ'))) return;
    const qs = shuffle(all.filter((q) => q.opts && q.opts.length >= 2 && sourcesOf(q.tags).years.has(year))).slice(0, 20);
    let right = 0;
    for (let i = 0; i < qs.length; i += 1) {
      const pick = await ask(root, qs[i], `<div class="bt-head"><b>বোর্ড ${toBn(year)} · ${toBn(i + 1)}/${toBn(qs.length)}</b></div>`, 0, here);
      if (pick === null) return;
      const ok = pick === qs[i].ans;
      ctx.record(key, [{ id: qs[i].id, pick }]).catch(() => {});
      if (ok) right += 1;
      sound(ok ? 'right' : 'wrong');
      await sleep(ok ? 700 : 1800);
      if (!here()) return;
    }
    const pct = Math.round((right / qs.length) * 100);
    const got = pct === 100 ? 3 : pct >= 80 ? 2 : pct >= 60 ? 1 : 0;
    ctx.prog.map = { ...(ctx.prog.map || {}), [key]: { ...stars(), [year]: Math.max(stars()[year] || 0, got) } };
    ctx.save();
    if (got) sound('win');
    done(root, { icon: got ? '⭐'.repeat(got) : '📘', cls: got ? 'w' : '', title: `${toBn(right)}/${toBn(qs.length)}`, text: got ? `${toBn(year)} সালের লেভেলে ${toBn(got)} তারা পেলে।` : '৬০% পেলে তারা মিলবে। পড়ে আবার চেষ্টা করো।', again: () => play(year), back: `#/battle/map/${key}` });
    // the same address is already open, so the link back is drawn here
    const back = root.querySelector('a.btn');
    back.onclick = (e) => { e.preventDefault(); boardMap(root, ctx, key, here); };
  };
  root.querySelectorAll('[data-y]').forEach((b) => { b.onclick = () => play(Number(b.dataset.y)); });
}

const SHOTS = 15;
export async function penalty(root, ctx, key, here) {
  if (!ctx.access(key)) throw new Error('এই অধ্যায়টি আগে একবার খোলো।');
  const all = (await ctx.getQs(key)).filter((q) => q.opts && q.opts.length >= 2 && !q.stim);
  if (!here()) return;
  // short questions first: the clock is short for a shot
  const short = all.filter((q) => String(q.stem).replace(/<[^>]*>/g, '').length < 110);
  const qs = shuffle((short.length >= SHOTS ? short : all).slice()).slice(0, SHOTS);
  if (qs.length < 5) throw new Error('এই অধ্যায়ে যথেষ্ট প্রশ্ন নেই।');
  if (!(await ctx.pay('পেনাল্টি শুটআউট'))) return;
  const n = qs.length;
  const sec = secFor(n, 20);
  const need = Math.ceil(n * 0.6);
  const shots = [];
  const dots = () => `<div class="bt-shots ${n > 8 ? 'many' : ''}">${Array.from({ length: n }, (_, i) => `<s class="${shots[i] === true ? 'ok' : shots[i] === false ? 'no' : ''}">${shots[i] === true ? '⚽' : shots[i] === false ? '✖' : ''}</s>`).join('')}</div>`;
  for (let i = 0; i < n; i += 1) {
    const pick = await ask(root, qs[i], `<div class="bt-head"><b>🥅 পেনাল্টি ${toBn(i + 1)}/${toBn(n)}</b><span class="grow"></span><b class="bt-sec" id="btSec">${toBn(sec)}</b></div>${dots()}`, sec, here);
    if (pick === null) return;
    const ok = pick === qs[i].ans;
    if (pick >= 0) ctx.record(key, [{ id: qs[i].id, pick }]).catch(() => {});
    shots.push(ok);
    sound(ok ? 'combo' : 'wrong');
    $('#btPts').innerHTML = ok ? '<b class="ok-text">গোল!</b>' : '<b class="bad-text">সেভ হয়ে গেল</b>';
    await sleep(ok ? 900 : 1700);
    if (!here()) return;
  }
  const goals = shots.filter(Boolean).length;
  if (goals >= need) sound('win');
  done(root, { icon: goals >= need ? '🏆' : '🥅', cls: goals >= need ? 'w' : '', title: `${toBn(goals)} – ${toBn(n - goals)}`, text: goals === n ? 'সবগুলোই গোল!' : goals >= need ? 'শুটআউট তোমার।' : 'গোলকিপার এবার এগিয়ে। আবার নাও।', again: () => penalty(root, ctx, key, here) });
}

function statsOfPlayer(ctx, rank) {
  const p = ctx.prog;
  const tot = p.tot || {};
  const days = p.good || p.days || {};
  const active = Object.entries(days).filter(([d, n]) => n > 0 && Date.now() - Date.parse(d) < 30 * DAY).length;
  const tried = ctx.chapters.filter((c) => c.solved > 0);
  const list = [
    ['সঠিকতা', tot.a ? (tot.c / tot.a) * 100 : null],
    ['নিয়মিততা', (active / 30) * 100],
    ['গতি', rank.speed],
    ['চাপে খেলা', rank.clutch],
    ['অধ্যায় দখল', tried.length ? (tried.filter((c) => c.passed).length / tried.length) * 100 : null],
    ['ব্যাটল', Math.min(100, rank.rp / 10)],
  ].map(([n, v]) => [n, v === null || v === undefined ? null : Math.max(0, Math.min(99, Math.round(v)))]);
  const have = list.filter((x) => x[1] !== null);
  const ovr = 60 + Math.round((have.reduce((a, x) => a + x[1], 0) / Math.max(1, have.length)) * 0.39);
  const tier = ovr >= 90 ? ['আইকনিক', '#3b2a63', '#f2b63d'] : ovr >= 80 ? ['গোল্ড', '#5c4310', '#f7d774'] : ovr >= 70 ? ['সিলভার', '#334155', '#e2e8f0'] : ['বেস', '#0f172a', '#93b4ff'];
  return { list, ovr, tier };
}

export async function playerCard(root, ctx, here) {
  const rank = await ctx.S.battle({ do: 'home' });
  if (!here()) return;
  const s = statsOfPlayer(ctx, rank);
  const name = String(ctx.name || 'ছাত্র').slice(0, 24);
  root.innerHTML = `<div class="bt-card" style="--a:${s.tier[1]};--b:${s.tier[2]}"><div class="bt-ovr"><b>${toBn(s.ovr)}</b><small>${s.tier[0]}</small></div><h2>${esc(name)}</h2><p>${esc(rank.tier.name)} · ${toBn(rank.w)} জয়</p>
      <ul>${s.list.map(([n, v]) => `<li><b>${v === null ? '—' : toBn(v)}</b><span>${n}</span></li>`).join('')}</ul><em>Orbit Academy</em></div>
    <button type="button" class="btn big block" id="btShare">${ic('send')} কার্ড শেয়ার করো</button>
    <div class="card"><p class="small muted">পড়লে কার্ড বাড়ে: সঠিক উত্তর (সঠিকতা), রোজ পড়া (নিয়মিততা), ব্যাটলে দ্রুত উত্তর (গতি), শেষ প্রশ্ন ঠিক করা (চাপে খেলা), অধ্যায় পাস (দখল), র‍্যাঙ্ক পয়েন্ট (ব্যাটল)। "—" মানে এখনো যথেষ্ট খেলা হয়নি।</p></div>
    <a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
  $('#btShare').onclick = async () => {
    const cv = document.createElement('canvas');
    cv.width = 600; cv.height = 800;
    const g = cv.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 600, 800);
    grad.addColorStop(0, s.tier[1]); grad.addColorStop(1, '#05070f');
    g.fillStyle = grad; g.fillRect(0, 0, 600, 800);
    g.strokeStyle = s.tier[2]; g.lineWidth = 8; g.strokeRect(20, 20, 560, 760);
    const text = (t, x, y, size, color, weight = 700) => { g.fillStyle = color; g.font = `${weight} ${size}px "Hind Siliguri", "Noto Sans Bengali", sans-serif`; g.textAlign = 'center'; g.fillText(t, x, y); };
    text(toBn(s.ovr), 300, 190, 150, s.tier[2]);
    text(s.tier[0], 300, 245, 36, '#ffffff', 500);
    text(name, 300, 340, 46, '#ffffff');
    text(`${rank.tier.name} · ${toBn(rank.w)} জয়`, 300, 390, 28, '#c3cde0', 500);
    s.list.forEach(([n, v], i) => { const x = i % 2 ? 430 : 170; const y = 480 + Math.floor(i / 2) * 90; text(v === null ? '—' : toBn(v), x, y, 44, s.tier[2]); text(n, x, y + 30, 22, '#c3cde0', 500); });
    text('orbitacademyonline.com', 300, 755, 24, '#ffffff', 500);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const file = new File([blob], 'orbit-card.png', { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'orbit-card.png'; a.click(); toast('কার্ডের ছবি নামানো হলো', 'ok'); }
    } catch { /* closed */ }
  };
}

const share = async (text) => {
  const url = `${location.origin}${location.pathname}#/battle`;
  try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); toast('কপি হয়েছে, বন্ধুকে পাঠাও', 'ok'); } } catch { /* closed */ }
};
const addShare = (root, text) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ghost big block';
  b.textContent = '👥 বন্ধুকে চ্যালেঞ্জ জানাও';
  b.onclick = () => share(text);
  root.querySelector('#btAgain').after(b);
};
const usable = async (ctx, key) => {
  if (!ctx.access(key)) throw new Error('এই অধ্যায়টি আগে একবার খোলো।');
  const all = (await ctx.getQs(key)).filter((q) => q.opts && q.opts.length >= 2);
  if (all.length < 5) throw new Error('এই অধ্যায়ে যথেষ্ট প্রশ্ন নেই।');
  return all;
};

// one wrong answer and it is over: how far can you get
export async function survival(root, ctx, key, here) {
  const qs = shuffle((await usable(ctx, key)).slice());
  if (!here()) return;
  if (!(await ctx.pay('সারভাইভাল'))) return;
  const old = ((ctx.prog.surv || {})[key]) || 0;
  let n = 0;
  for (; n < qs.length; n += 1) {
    const pick = await ask(root, qs[n], `<div class="bt-head"><b>🛡️ টিকে আছ: ${toBn(n)}</b><span class="bt-x2">সেরা ${toBn(old)}</span><span class="grow"></span><b class="bt-sec" id="btSec">২০</b></div>`, 20, here);
    if (pick === null) return;
    const ok = pick === qs[n].ans;
    if (pick >= 0) ctx.record(key, [{ id: qs[n].id, pick }]).catch(() => {});
    sound(ok ? 'right' : 'wrong');
    await sleep(ok ? 500 : 2200);
    if (!here()) return;
    if (!ok) break;
  }
  if (n > old) { ctx.prog.surv = { ...(ctx.prog.surv || {}), [key]: n }; ctx.save(); sound('win'); }
  done(root, { icon: n > old ? '🚀' : '🛡️', cls: n > old ? 'w' : '', title: `${toBn(n)}টি টানা সঠিক`, text: n > old ? 'নতুন রেকর্ড!' : `তোমার সেরা ${toBn(old)}।`, again: () => survival(root, ctx, key, here) });
  addShare(root, `আমি Orbit Academy-তে টানা ${toBn(n)}টি MCQ সঠিক দিয়েছি। তুমি পারবে?`);
}

const PER_LEVEL = 20; // about five minutes of questions
// stars won when a level had eight questions, carried over to the longer levels
const oldStars = (old, count) => Object.fromEntries(Array.from({ length: count }, (_, i) => {
  const from = Math.floor((i * PER_LEVEL) / 8);
  const to = Math.ceil(((i + 1) * PER_LEVEL) / 8);
  let sum = 0;
  for (let k = from; k < to; k += 1) sum += old[k] || 0;
  return [i, Math.round(sum / (to - from))];
}).filter(([, s]) => s > 0));

// the chapter cut into levels, opened one after another; the last one takes what is left
export async function levels(root, ctx, key, here) {
  const all = await usable(ctx, key);
  if (!here()) return;
  const info = ctx.chapters.find((c) => c.key === key);
  const count = Math.max(1, Math.round(all.length / PER_LEVEL));
  const stars = () => (ctx.prog.lv20 || {})[key] || oldStars((ctx.prog.lv || {})[key] || {}, count);
  const map = () => {
    const have = stars();
    const total = Object.values(have).reduce((a, b) => a + b, 0);
    root.innerHTML = `<div class="card"><h3>🗺️ ${esc(info ? info.name : '')}</h3><p class="muted small">প্রতি লেভেলে প্রায় ২০টা প্রশ্ন। ১ তারা পেলে পরের লেভেল খুলবে। মোট ★ ${toBn(total)}/${toBn(count * 3)}</p></div>
      <div class="bt-path">${Array.from({ length: count }, (_, i) => { const s = have[i] || 0; const open = i === 0 || have[i - 1] > 0; return `<button type="button" data-l="${i}" class="${s ? 'got' : open ? 'now' : ''}" ${open ? '' : 'disabled'}><b>${open ? toBn(i + 1) : '🔒'}</b><span>${'★'.repeat(s)}${'☆'.repeat(3 - s)}</span></button>`; }).join('')}</div>
      <a class="btn ghost block" href="#/battle">ফিরে যাও</a>`;
    root.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => play(Number(b.dataset.l)); });
    root.querySelector('.now')?.scrollIntoView({ block: 'center' });
  };
  const play = async (i) => {
    if (!(await ctx.pay('লেভেল ম্যাপ'))) return;
    const qs = all.slice(i * PER_LEVEL, i === count - 1 ? all.length : (i + 1) * PER_LEVEL);
    let right = 0;
    for (let k = 0; k < qs.length; k += 1) {
      const pick = await ask(root, qs[k], `<div class="bt-head"><b>লেভেল ${toBn(i + 1)} · ${toBn(k + 1)}/${toBn(qs.length)}</b><span class="grow"></span><b class="ok-text">✔ ${toBn(right)}</b></div>`, 0, here);
      if (pick === null) return;
      const ok = pick === qs[k].ans;
      ctx.record(key, [{ id: qs[k].id, pick }]).catch(() => {});
      if (ok) right += 1;
      sound(ok ? 'right' : 'wrong');
      await sleep(ok ? 600 : 1800);
      if (!here()) return;
    }
    const pct = (right / qs.length) * 100;
    const got = pct === 100 ? 3 : pct >= 75 ? 2 : pct >= 50 ? 1 : 0;
    ctx.prog.lv20 = { ...(ctx.prog.lv20 || {}), [key]: { ...stars(), [i]: Math.max(stars()[i] || 0, got) } };
    ctx.save();
    if (got) sound('win');
    done(root, { icon: got ? '⭐'.repeat(got) : '📘', cls: got ? 'w' : '', title: `${toBn(right)}/${toBn(qs.length)}`, text: got ? (i + 1 < count ? 'পরের লেভেল খুলে গেছে!' : 'সব লেভেল শেষ!') : 'অর্ধেক ঠিক হলে ১ তারা। আবার চেষ্টা করো।', again: () => play(i) });
    const back = root.querySelector('a.btn');
    back.textContent = 'লেভেল ম্যাপ';
    back.onclick = (e) => { e.preventDefault(); map(); };
  };
  map();
}

// the questions got wrong before are monsters: answer right to clear them
export async function hunt(root, ctx, key, here) {
  const all = await usable(ctx, key);
  if (!here()) return;
  const wrong = ((ctx.prog.ch[key] || {}).w) || {};
  const qs = shuffle(all.filter((q) => wrong[q.id])).slice(0, 20);
  if (!qs.length) { root.innerHTML = '<div class="card empty-state">এই অধ্যায়ে তোমার কোনো ভুল জমে নেই। আগে অন্য খেলা খেলো।</div><a class="btn ghost block" href="#/battle">ফিরে যাও</a>'; return; }
  let right = 0;
  for (let i = 0; i < qs.length; i += 1) {
    const pick = await ask(root, qs[i], `<div class="bt-head"><b>👾 দানব ${toBn(i + 1)}/${toBn(qs.length)}</b><span class="grow"></span><b class="ok-text">💥 ${toBn(right)}</b></div>`, 0, here);
    if (pick === null) return;
    const ok = pick === qs[i].ans;
    ctx.record(key, [{ id: qs[i].id, pick }]).catch(() => {});
    if (ok) right += 1;
    sound(ok ? 'combo' : 'wrong');
    await sleep(ok ? 700 : 2400);
    if (!here()) return;
  }
  done(root, { icon: right === qs.length ? '🏆' : '👾', cls: right === qs.length ? 'w' : '', title: `${toBn(right)}টি দানব শেষ`, text: right === qs.length ? 'সব ভুল শোধ!' : 'বাকিগুলো পড়ে আবার শিকার করো।', again: () => hunt(root, ctx, key, here) });
}

// there is no difficulty mark on a question, so a rough one: a passage, numbers and length make it harder
const weight = (q) => (q.stim ? 4 : 0) + (/[0-9০-৯]/.test(q.stem) ? 2 : 0) + Math.min(4, String(q.stem).replace(/<[^>]*>/g, '').length / 40);

// climb twenty steps (fewer in a small chapter): a right answer goes up, a wrong one comes one down
export async function ladder(root, ctx, key, here) {
  const sorted = (await usable(ctx, key)).slice().sort((a, b) => weight(a) - weight(b));
  if (!here()) return;
  const top = Math.min(20, Math.max(10, Math.floor(sorted.length / 2)));
  const most = top * 2;
  const bands = Array.from({ length: top }, (_, i) => shuffle(sorted.slice(Math.floor((i * sorted.length) / top), Math.ceil(((i + 1) * sorted.length) / top))));
  if (!(await ctx.pay('লেভেল-আপ ল্যাডার'))) return;
  let lv = 0;
  let asked = 0;
  const used = new Set();
  while (lv < top && asked < most) {
    const q = bands[lv].find((x) => !used.has(x.id)) || sorted.find((x) => !used.has(x.id));
    if (!q) break;
    used.add(q.id);
    asked += 1;
    const pick = await ask(root, q, `<div class="bt-head"><b>🪜 লেভেল ${toBn(lv + 1)}/${toBn(top)}</b><span class="grow"></span><span class="bt-x2">প্রশ্ন ${toBn(asked)}/${toBn(most)}</span></div><div class="bt-hp up"><u style="width:${(lv * 100) / top}%"></u></div>`, 0, here);
    if (pick === null) return;
    const ok = pick === q.ans;
    ctx.record(key, [{ id: q.id, pick }]).catch(() => {});
    lv = ok ? lv + 1 : Math.max(0, lv - 1);
    sound(ok ? 'combo' : 'wrong');
    $('#btPts').innerHTML = ok ? '<b class="ok-text">▲ এক ধাপ ওপরে</b>' : '<b class="bad-text">▼ এক ধাপ নিচে</b>';
    await sleep(ok ? 800 : 2000);
    if (!here()) return;
  }
  const won = lv >= top;
  if (won) sound('win');
  done(root, { icon: won ? '👑' : '🪜', cls: won ? 'w' : '', title: won ? 'চূড়ায় পৌঁছে গেছ!' : `লেভেল ${toBn(lv)} পর্যন্ত`, text: `${toBn(asked)}টি প্রশ্নে।`, again: () => ladder(root, ctx, key, here) });
}

// fill the bag with the first twenty, then after every five decide: walk out with it, or go deeper for double and risk it all
export async function vault(root, ctx, key, here) {
  const qs = shuffle((await usable(ctx, key)).slice());
  if (!here()) return;
  if (!(await ctx.pay('ভল্ট'))) return;
  let bag = 0;
  let round = 1;
  let i = 0;
  let lost = false;
  while (i < qs.length) {
    const double = 2 ** (round - 1);
    let wrong = 0;
    for (let k = 0; k < (round > 1 ? 5 : 20) && i < qs.length; k += 1, i += 1) {
      const pick = await ask(root, qs[i], `<div class="bt-head"><b>💰 ব্যাগে ${toBn(bag)}</b><span class="bt-x2">রাউন্ড ${toBn(round)} · প্রতিটা ${toBn(10 * double)}</span><span class="grow"></span>${round > 1 ? `<span>ভুল ${toBn(wrong)}/৩</span>` : ''}</div>`, 0, here);
      if (pick === null) return;
      const ok = pick === qs[i].ans;
      ctx.record(key, [{ id: qs[i].id, pick }]).catch(() => {});
      if (ok) bag += 10 * double; else wrong += 1;
      sound(ok ? 'right' : 'wrong');
      await sleep(ok ? 600 : 1800);
      if (!here()) return;
      if (round > 1 && wrong >= 3) { lost = true; break; }
    }
    if (lost || i >= qs.length) break;
    const deeper = await new Promise((r) => {
      root.innerHTML = `<section class="bt-end"><div class="bt-big">💰</div><h2>ব্যাগে ${toBn(bag)}</h2><p>নিয়ে বের হবে, নাকি আরও ভেতরে যাবে? ভেতরে পুরস্কার দ্বিগুণ, কিন্তু ৩টা ভুল হলে পুরো ব্যাগ শেষ।</p></section>
        <button type="button" class="btn big block" id="btOut">✅ নিরাপদে বের হই</button><button type="button" class="btn ghost big block" id="btIn">🔥 আরও ভেতরে</button>`;
      $('#btOut').onclick = () => r(false);
      $('#btIn').onclick = () => r(true);
    });
    if (!here()) return;
    if (!deeper) break;
    round += 1;
  }
  const got = lost ? 0 : bag;
  const old = ((ctx.prog.vault || {})[key]) || 0;
  if (got > old) { ctx.prog.vault = { ...(ctx.prog.vault || {}), [key]: got }; ctx.save(); sound('win'); }
  done(root, { icon: lost ? '💥' : '💰', cls: got > old ? 'w' : '', title: lost ? 'ব্যাগ হারিয়ে গেল!' : `${toBn(got)} নিয়ে বের হলে`, text: lost ? 'এবার লোভটা একটু বেশি হয়ে গেল।' : got > old ? 'নতুন রেকর্ড!' : `তোমার সেরা ${toBn(old)}।`, again: () => vault(root, ctx, key, here) });
}
