// Fixes accents over letters (î ĵ k̂, vectors) on screen, for every question already saved.
// Questions from Word keep the accent as a "combining" mark (U+0302, U+20D7 ...) inside
// <mo>. A combining mark has no base of its own, so browsers draw it off to the left of
// the letter. Here it is swapped for the spacing look-alike that MathML centres above the
// letter. Only the screen changes - the saved questions and Word files stay as they are.
const SPACING = {
  '̂': '^', // hat
  '̃': '~', // tilde
  '̄': '¯', // macron (bar)
  '̇': '˙', // dot above
  '̈': '¨', // two dots above
  '⃗': '→', // vector arrow
  '̌': 'ˇ', // caron
  '́': '´', // acute
  '̀': '`', // grave
};
const DOTLESS = { i: 'ı', j: 'ȷ' }; // î ĵ: the letter's dot would sit under the hat

function fixOne(mover) {
  if (mover.dataset.mfix) return;
  const top = mover.children[1];
  if (!top || top.localName !== 'mo') return;
  const raw = top.textContent;
  const rep = SPACING[raw];
  if (!rep) return;
  mover.dataset.mfix = '1';
  top.textContent = rep;
  top.setAttribute('stretchy', 'false');
  if (raw === '̂') {
    const base = mover.children[0];
    const mi = base && (base.localName === 'mi' ? base : base.children.length === 1 && base.children[0].localName === 'mi' ? base.children[0] : null);
    if (mi && DOTLESS[mi.textContent]) mi.textContent = DOTLESS[mi.textContent];
  }
}

export function fixMathAccents(root = document) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('mover[accent="true"]').forEach(fixOne);
}

if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined' && !window.__mathfix) {
  window.__mathfix = true;
  let queued = false;
  const run = () => { queued = false; fixMathAccents(document); };
  new MutationObserver((list) => {
    if (queued) return;
    for (const m of list) {
      for (const n of m.addedNodes) {
        if (n.nodeType === 1 && (n.localName === 'math' || n.querySelector?.('math'))) { queued = true; requestAnimationFrame(run); return; }
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
}
