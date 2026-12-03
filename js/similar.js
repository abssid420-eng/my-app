// Finding the same or nearly the same question when new questions are merged into a chapter.

// Plain comparable text: tags removed, equations as their symbols, no spaces or punctuation.
export function plainText(html) {
  return (html || '')
    .replace(/<math[\s\S]*?<\/math>/g, (m) => m.replace(/<[^>]+>/g, ''))
    .replace(/<img[^>]*>/g, '▣')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&amp;|&lt;|&gt;/g, ' ')
    .toLowerCase()
    .replace(/[\s .,;:!?।'"“”‘’()\[\]{}\-–—]+/g, '');
}

function bigrams(s) {
  const m = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    m.set(g, (m.get(g) || 0) + 1);
  }
  return m;
}

// Dice similarity of two texts (0..1).
function dice(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const A = bigrams(a), B = bigrams(b);
  let inter = 0;
  for (const [g, n] of A) if (B.has(g)) inter += Math.min(n, B.get(g));
  return (2 * inter) / (a.length - 1 + b.length - 1);
}

export function fingerprint(q) {
  return {
    stem: plainText((q.stim || '') + ' ' + q.stem),
    opts: (q.opts || []).map(plainText).sort().join('|'),
  };
}

// 1 = identical text. Options are compared in any order.
export function similarity(fa, fb) {
  return 0.7 * dice(fa.stem, fb.stem) + 0.3 * dice(fa.opts, fb.opts);
}

// Numbers and symbols of the question (matrices, values ...): if they differ it is a different question.
const digitsOf = (s) => (s.match(/[0-9০-৯×÷+−=<>≤≥√π]+/g) || []).join(' ');

// "Nearly the same" needs similar wording AND similar options AND the same numbers;
// math questions that only share a sentence pattern are different questions.
export function isNear(fa, fb) {
  const st = dice(fa.stem, fb.stem);
  // "i ও ii / i, ii ও iii" style options are the same in many questions: judge by the stem alone
  const generic = (o) => /^((i{1,3}|iv)(ও|and|&|,)?)+(\|((i{1,3}|iv)(ও|and|&|,)?)+)*$/.test(o);
  if (generic(fa.opts) && generic(fb.opts)) return { near: st >= 0.92 && digitsOf(fa.stem) === digitsOf(fb.stem), score: st };
  const op = dice(fa.opts, fb.opts);
  const score = 0.7 * st + 0.3 * op;
  return { near: score >= NEAR && st >= 0.75 && op >= 0.6 && digitsOf(fa.stem) === digitsOf(fb.stem), score };
}

export const NEAR = 0.85; // at or above this (but not identical) a person should decide

// Union of two tag strings "ঢা. বো. ২৫; রা. বো. ২৩" without repeats.
export function mergeTags(a, b) {
  const parts = [];
  for (const s of `${a || ''};${b || ''}`.split(';')) {
    const t = s.trim();
    if (t && !parts.some((p) => p.replace(/\s+/g, '') === t.replace(/\s+/g, ''))) parts.push(t);
  }
  return parts.join('; ');
}

// Merge `incoming` questions into `existing`:
// - same id (identical question): keep one, join their tags
// - nearly the same: not added, returned in `review` for a person to decide
// - otherwise: added
export function mergeQuestions(existing, incoming) {
  const out = existing.map((q) => ({ ...q }));
  const byId = new Map(out.map((q) => [q.id, q]));
  const fps = out.map((q) => ({ q, fp: fingerprint(q) }));
  const review = [];
  let added = 0, joined = 0;
  for (const q of incoming) {
    const baseId = q.id.replace(/_\d+$/, '');
    const same = byId.get(q.id) || byId.get(baseId);
    if (same) {
      const t = mergeTags(same.tags, q.tags);
      if (t !== (same.tags || '')) same.tags = t;
      joined++;
      continue;
    }
    const fp = fingerprint(q);
    let best = null, bestScore = 0, bestNear = false;
    for (const e of fps) {
      const r = isNear(fp, e.fp);
      if (r.score > bestScore) { bestScore = r.score; best = e.q; bestNear = r.near; }
    }
    if (best && bestScore >= 0.999) {
      // same words, different id (e.g. only formatting differs): treat as the same question
      best.tags = mergeTags(best.tags, q.tags);
      joined++;
      continue;
    }
    if (best && bestNear) {
      review.push({ newQ: q, oldId: best.id, score: Math.round(bestScore * 100) });
      continue;
    }
    out.push(q);
    byId.set(q.id, q);
    fps.push({ q, fp });
    added++;
  }
  return { questions: out, added, joined, review };
}
