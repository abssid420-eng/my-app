// From a game to the lesson and back: after a game, show where the mistakes were with buttons into that
// chapter, and keep a "back to the game" button on screen while the student reads there.
import { esc, toBn, ic } from './ui.js';

const BACK = 'orbit_game_back';

// the card under a game's result; `ids` are the questions answered wrong
export async function weakCard(before, ctx, key, ids) {
  if (!before || !ids.length) return;
  const all = await ctx.getQs(key).catch(() => []);
  const topics = ctx.topics(key);
  const count = new Map();
  for (const q of all) if (ids.includes(q.id) && q.topic) count.set(q.topic, (count.get(q.topic) || 0) + 1);
  const weak = [...count].sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (!before.isConnected) return;
  const info = ctx.chapters.find((c) => c.key === key);
  const box = document.createElement('div');
  box.className = 'card bt-weak';
  box.innerHTML = `<h3>${ic('target')} দুর্বল জায়গাটা ঠিক করো</h3>
    <p class="muted small">${esc(info ? info.name : 'এই অধ্যায়')}-এ ${toBn(ids.length)}টি ভুল হয়েছে। পড়ে আবার খেলতে আসো।</p>
    ${weak.map(([t, n]) => { const i = topics.indexOf(t); return i < 0 ? '' : `<button type="button" class="bt-topic" data-to="#/practice/${esc(key)}/topic-${i}"><span class="grow"><b>${esc(t)}</b><small>${toBn(n)}টি ভুল</small></span><em>প্র্যাকটিস</em></button>`; }).join('')}
    <div class="bt-two"><button type="button" class="btn ghost" data-to="#/practice/${esc(key)}/wrong">ভুল প্রশ্ন প্র্যাকটিস</button><button type="button" class="btn ghost" data-to="#/c/${esc(key)}">অধ্যায়ে গিয়ে পড়ো</button></div>`;
  before.parentNode.insertBefore(box, before);
  box.querySelectorAll('[data-to]').forEach((b) => {
    b.onclick = async () => {
      sessionStorage.setItem(BACK, location.hash.startsWith('#/battle/') && !/\/(boss|rapid)\//.test(location.hash) ? location.hash : '#/battle');
      await ctx.flush(); // the mistakes must be saved before the practice page lists them
      ctx.go(b.dataset.to);
    };
  });
}

// the floating button, on every page except the game's own
function drawBack() {
  const to = sessionStorage.getItem(BACK);
  let el = document.getElementById('gameBack');
  if (!to || location.hash.startsWith('#/battle')) {
    if (to && location.hash.startsWith('#/battle')) sessionStorage.removeItem(BACK);
    el?.remove();
    return;
  }
  if (el) return;
  el = document.createElement('div');
  el.id = 'gameBack';
  el.innerHTML = '<a>🎮 গেমে ফিরে যাও</a><button type="button" aria-label="বন্ধ করো">✕</button>';
  el.querySelector('a').href = to;
  el.querySelector('button').onclick = () => { sessionStorage.removeItem(BACK); el.remove(); };
  document.body.appendChild(el);
}
window.addEventListener('hashchange', drawBack);
drawBack();
