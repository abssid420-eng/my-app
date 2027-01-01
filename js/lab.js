// Subject games made from what the team writes in the admin panel (admin > গেম ও কন্টেন্ট):
// spot the wrong line, put in order, wire by wire, true or false, and pin on a picture.
// The list is config/puzzles; each puzzle is config/pz_{id}.
import { $, $$, esc, toBn, toast, ic } from './ui.js';
import { loadKatex, tex } from './course-extra.js';
import { sound } from './sound.js';
import { clockText } from './arcade.js';

const SEC = 300; // five minutes for a puzzle

export const TYPES = {
  impostor: ['🕵️', 'ভুল ধরো', 'ভুল লাইনটা খুঁজে বের করো'],
  order: ['🧩', 'সাজাও', 'ধাপগুলো ঠিক ক্রমে সাজাও'],
  steps: ['💣', 'ডিফিউজ', 'ধাপে ধাপে সমাধান করো, সময় শেষের আগে'],
  swipe: ['⚡', 'ঠিক না ভুল', 'ঝটপট বেছে নাও'],
  pin: ['📍', 'ছবিতে খোঁজো', 'ছবির ঠিক জায়গায় চাপ দাও'],
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const T = (s) => tex(esc(s || ''));

export async function puzzleList(S, level) {
  const d = await S.getOne('config', 'puzzles').catch(() => null);
  return Object.entries((d && d.items) || {}).map(([id, x]) => ({ id, ...x })).filter((x) => x.on && TYPES[x.type] && (!level || x.level === level));
}

export async function labHome(root, ctx, here) {
  const list = await puzzleList(ctx.S, ctx.level);
  if (!here()) return;
  const best = ctx.prog.lab || {};
  const subjects = [...new Set(list.map((x) => x.subject))];
  root.innerHTML = `${list.length ? subjects.map((s) => `<div class="card"><h3>${esc(s)}</h3>${list.filter((x) => x.subject === s).map((x) => `<a class="bt-row" href="#/battle/lab/${esc(x.id)}"><em class="bt-ico">${TYPES[x.type][0]}</em><span class="grow"><b>${esc(x.title)}</b><small>${TYPES[x.type][1]} · ${TYPES[x.type][2]}</small></span>${best[x.id] ? `<b>${toBn(best[x.id])}%</b>` : ic('next')}</a>`).join('')}</div>`).join('')
    : '<div class="card empty-state">সাবজেক্ট গেম শিগগিরই আসছে।</div>'}
    <a class="btn ghost block" href="#/battle">ব্যাটল পাতা</a>`;
}

const head = (p, left) => `<div class="bt-head"><b>${TYPES[p.type][0]} ${esc(p.title)}</b><span class="grow"></span><b class="bt-sec" id="btSec">${left ? clockText(left, SEC) : ''}</b></div>`;

// counts down in #btSec; calls done() at zero; stops by itself when the screen is left
function clock(sec, here, done) {
  const began = Date.now();
  const t = setInterval(() => {
    const el = $('#btSec');
    if (!here() || !el) { clearInterval(t); return; }
    const left = sec - Math.floor((Date.now() - began) / 1000);
    el.textContent = clockText(Math.max(0, left), SEC);
    if (left <= 0) { clearInterval(t); done(); }
  }, 250);
  return () => clearInterval(t);
}

export async function labPlay(root, ctx, id, here) {
  const p = await ctx.S.getOne('config', `pz_${String(id).replace(/[^\w-]/g, '')}`);
  if (!here()) return;
  if (!p || !TYPES[p.type]) throw new Error('খেলাটি পাওয়া যায়নি।');
  if (JSON.stringify(p.data).includes('$')) await loadKatex();
  if (!here()) return;
  if (!(await ctx.pay(p.title))) return;
  const d = p.data || {};
  const again = () => labPlay(root, ctx, id, here);
  const end = (pct, why) => {
    const old = (ctx.prog.lab || {})[id] || 0;
    ctx.prog.lab = { ...(ctx.prog.lab || {}), [id]: Math.max(old, pct) };
    ctx.save();
    sound(pct >= 80 ? 'win' : pct >= 50 ? 'right' : 'wrong');
    const box = document.createElement('div');
    box.innerHTML = `<section class="bt-end ${pct >= 80 ? 'w' : ''}"><div class="bt-big">${pct >= 80 ? '🏆' : pct >= 50 ? '💪' : '📘'}</div><h2>${toBn(pct)}%</h2></section>
      ${why ? `<div class="card"><h3>ব্যাখ্যা</h3><p class="pre">${T(why)}</p></div>` : ''}
      ${p.key ? `<a class="btn ghost big block" href="#/c/${esc(p.key)}">${ic('book')} অধ্যায়ে গিয়ে পড়ো</a>` : ''}
      <button type="button" class="btn big block" id="labAgain">🔁 আবার খেলো</button><a class="btn ghost block" href="#/battle/lab">অন্য সাবজেক্ট গেম</a>`;
    root.appendChild(box);
    $('#labAgain').onclick = again;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  window.scrollTo(0, 0);

  if (p.type === 'impostor') {
    root.innerHTML = `${head(p, SEC)}<p class="muted">একটা লাইনে ভুল আছে। সেটায় চাপ দাও।</p>${(d.lines || []).map((l, i) => `<button type="button" class="lab-line" data-i="${i}"><em>${toBn(i + 1)}</em><span>${T(l)}</span></button>`).join('')}`;
    let over = false;
    const pick = (i) => {
      if (over) return;
      over = true;
      $$('.lab-line').forEach((b) => { b.disabled = true; const n = Number(b.dataset.i); if (n === d.bad) b.classList.add('ok'); else if (n === i) b.classList.add('no'); });
      end(i === d.bad ? 100 : 0, d.why);
    };
    const stop = clock(SEC, here, () => pick(-1));
    $$('.lab-line').forEach((b) => { b.onclick = () => { stop(); pick(Number(b.dataset.i)); }; });
    return;
  }

  if (p.type === 'order') {
    const items = shuffle((d.steps || []).map((t, i) => ({ t, i })));
    const chosen = [];
    let over = false;
    const draw = () => {
      $('#labDone').innerHTML = chosen.map((x, n) => `<div class="lab-line ${over ? (x.i === n ? 'ok' : 'no') : ''}"><em>${toBn(n + 1)}</em><span>${T(x.t)}</span></div>`).join('');
      $('#labLeft').innerHTML = over ? '' : items.filter((x) => !chosen.includes(x)).map((x) => `<button type="button" class="lab-line" data-i="${x.i}"><em>+</em><span>${T(x.t)}</span></button>`).join('');
      $$('#labLeft [data-i]').forEach((b) => { b.onclick = () => { chosen.push(items.find((x) => x.i === Number(b.dataset.i))); if (chosen.length === items.length) finish(); else draw(); }; });
    };
    const finish = () => {
      if (over) return;
      over = true;
      stop();
      draw();
      const right = chosen.filter((x, n) => x.i === n).length;
      const pct = Math.round((right / items.length) * 100);
      end(pct, `${pct < 100 ? `সঠিক ক্রম: ${(d.steps || []).join(' → ')}\n` : ''}${d.why || ''}`);
    };
    root.innerHTML = `${head(p, SEC)}<p class="muted">${T(d.intro) || 'প্রথমটা থেকে শুরু করে ক্রমে চাপ দাও।'}</p><div id="labDone"></div><div id="labLeft" class="lab-pool"></div><button type="button" class="linkbtn" id="labUndo">↩ শেষটা ফেরত নাও</button>`;
    const stop = clock(SEC, here, finish);
    $('#labUndo').onclick = () => { if (!over) { chosen.pop(); draw(); } };
    draw();
    return;
  }

  if (p.type === 'steps') {
    const wires = d.wires || [];
    let right = 0;
    let n = 0;
    let dead = false;
    root.innerHTML = `${head(p, SEC)}<div class="card pre">${T(d.intro)}</div><div class="lab-wires">${wires.map((_, i) => `<s data-w="${i}"></s>`).join('')}</div><div id="labStep"></div>`;
    const finish = () => { if (dead) return; dead = true; stop(); $('#labStep').innerHTML = ''; end(Math.round((right / wires.length) * 100), d.why); };
    const stop = clock(SEC, here, finish);
    const draw = () => {
      const w = wires[n];
      $('#labStep').innerHTML = `<p><b>ধাপ ${toBn(n + 1)}: ${T(w.ask)}</b></p>${shuffle(w.opts.map((t, i) => ({ t, i }))).map((o) => `<button type="button" class="lab-line" data-i="${o.i}"><span>${T(o.t)}</span></button>`).join('')}`;
      $$('#labStep [data-i]').forEach((b) => {
        b.onclick = async () => {
          const ok = Number(b.dataset.i) === w.ans;
          $$('#labStep [data-i]').forEach((x) => { x.disabled = true; if (Number(x.dataset.i) === w.ans) x.classList.add('ok'); });
          if (ok) right += 1; else b.classList.add('no');
          $(`[data-w="${n}"]`).className = ok ? 'ok' : 'no';
          sound(ok ? 'right' : 'wrong');
          await sleep(ok ? 700 : 1600);
          if (!here() || dead) return;
          n += 1;
          if (n < wires.length) draw(); else finish();
        };
      });
    };
    draw();
    return;
  }

  if (p.type === 'swipe') {
    const cards = shuffle((d.cards || []).slice());
    let i = 0;
    let right = 0;
    let dead = false;
    const wrong = [];
    root.innerHTML = `${head(p, SEC)}<div id="labStep"></div>`;
    const finish = () => { if (dead) return; dead = true; stop(); $('#labStep').innerHTML = ''; end(Math.round((right / cards.length) * 100), wrong.length ? `যেগুলো ভুল হয়েছে:\n${wrong.map((c) => `${c.t} — আসলে ${c.ok ? 'ঠিক' : 'ভুল'}`).join('\n')}` : ''); };
    const stop = clock(SEC, here, finish);
    const draw = () => {
      $('#labStep').innerHTML = `<p class="muted small center">${toBn(i + 1)}/${toBn(cards.length)}</p><div class="lab-swipe">${T(cards[i].t)}</div><div class="bt-two"><button type="button" class="btn big lab-no" data-a="0">✖ ভুল</button><button type="button" class="btn big lab-yes" data-a="1">✔ ঠিক</button></div>`;
      $$('#labStep [data-a]').forEach((b) => {
        b.onclick = async () => {
          const ok = (b.dataset.a === '1') === !!cards[i].ok;
          $$('#labStep [data-a]').forEach((x) => { x.disabled = true; });
          if (ok) right += 1; else wrong.push(cards[i]);
          $('.lab-swipe').classList.add(ok ? 'ok' : 'no');
          sound(ok ? 'right' : 'wrong');
          await sleep(ok ? 300 : 900);
          if (!here() || dead) return;
          i += 1;
          if (i < cards.length) draw(); else finish();
        };
      });
    };
    draw();
    return;
  }

  // pin: tap the right place on the picture
  const spots = shuffle((d.spots || []).slice());
  let i = 0;
  let right = 0;
  if (!/^(data:image\/|https:\/\/)/.test(d.img || '')) { toast('ছবি পাওয়া যায়নি', 'bad'); return; }
  root.innerHTML = `${head(p)}<p id="labAsk"></p><div class="lab-pin"><img src="${esc(d.img)}" alt=""></div>`;
  const ask = () => { $('#labAsk').innerHTML = `<b>${toBn(i + 1)}/${toBn(spots.length)}. ${T(spots[i].ask)}</b>`; };
  let busy = false;
  $('.lab-pin img').onclick = async (e) => {
    if (busy || i >= spots.length) return;
    busy = true;
    const r = e.target.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    const s = spots[i];
    const ok = Math.hypot(x - s.x, (y - s.y) * (r.height / r.width)) <= 7;
    const dot = document.createElement('i');
    dot.className = ok ? 'ok' : 'no';
    dot.style.left = `${s.x}%`;
    dot.style.top = `${s.y}%`;
    $('.lab-pin').appendChild(dot);
    if (ok) right += 1;
    sound(ok ? 'right' : 'wrong');
    await sleep(ok ? 600 : 1500);
    if (!here()) return;
    dot.remove();
    i += 1;
    busy = false;
    if (i < spots.length) ask(); else end(Math.round((right / spots.length) * 100), d.why);
  };
  ask();
}
