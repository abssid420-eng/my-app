// Calm movement on the pages people browse: parts rise into place as they are reached, and the
// headline's last words change. Nothing moves if the phone asks for less motion, and nothing stays
// hidden if something goes wrong (a timer shows everything).
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const PARTS = '.lp-head, .course, .lp-bk-card, .lp-bk-main, .lp-ex a, .lp-price, .lp-steps > div, .lp-faq details, .lp-final, .lpx-s, .course-grid > *, .hub, .card.inst-card, .inst-steps, .course-hero2, .bk-grid > *';

let io = null;
const show = (el) => {
  el.classList.add('mo-in');
  // after it has arrived, hand the element back to its own hover effects
  setTimeout(() => el.classList.remove('mo', 'mo-in'), 900);
};
function prepare(root) {
  if (!document.body.classList.contains('browse') || calm() || !io) return;
  const seen = new Map();
  root.querySelectorAll(PARTS).forEach((el) => {
    if (el.dataset.mo || el.closest('.reveal:not(.in)') || el.closest('.ed')) return;
    el.dataset.mo = '1';
    const n = seen.get(el.parentElement) || 0; seen.set(el.parentElement, n + 1);
    el.style.transitionDelay = `${Math.min(n, 5) * 70}ms`;
    el.classList.add('mo');
    io.observe(el);
    setTimeout(() => { if (el.classList.contains('mo') && !el.classList.contains('mo-in')) { io.unobserve(el); show(el); } setTimeout(() => { el.style.transitionDelay = ''; }, 1000); }, 3000);
  });
}
export function initMotion(root) {
  if (!('IntersectionObserver' in window) || !root) return;
  io = new IntersectionObserver((list) => list.forEach((x) => { if (x.isIntersecting) { io.unobserve(x.target); show(x.target); } }), { rootMargin: '0px 0px -6% 0px' });
  let t = null;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => prepare(root), 30); }).observe(root, { childList: true, subtree: true });
}

// <span data-rotate="এক জায়গায়|ধাপে ধাপে"> — the words take turns
export function rotate(el, ms = 2800) {
  if (!el || calm()) return;
  const words = String(el.dataset.rotate || '').split('|').filter(Boolean);
  if (words.length < 2) return;
  let i = 0;
  const id = setInterval(() => {
    if (!document.body.contains(el)) return clearInterval(id);
    i = (i + 1) % words.length;
    el.classList.add('rot-out');
    return setTimeout(() => { el.textContent = words[i]; el.classList.remove('rot-out'); el.classList.add('rot-in'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('rot-in'))); }, 280);
  }, ms);
}
// a slow strip of words; the list is repeated so it never runs out
export const ticker = (items) => {
  const row = items.map((x) => `<span>${x}</span>`).join('');
  return `<div class="ticker" aria-label="${items.join(', ')}"><div class="ticker-run" aria-hidden="true">${row}${row}</div></div>`;
};
