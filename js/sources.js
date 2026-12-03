// Where a question came from, read from its tag, e.g.
//   "দি. বো. ২৬, ২৫; ম. বো. ২৫"            -> board, years 2026 + 2025
//   "রা. বো. ২৫, ২৩; ১৭"                    -> board, years 2025, 2023, 2017
//   "ময়মনসিংহ জিলা স্কুল"                    -> school / college
//   "ময়মনসিংহ বোর্ড-২০২৫", "Dhaka Board 2025" -> board, 2025
const toLatin = (s) => String(s).replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
// Bangla 'বো.'/'বোর্ড', English 'Board', and English short forms like DB '26, CtgB '25, DjB '26
const BOARD_RE = /বো\.|বোর্ড|\bboard\b|\bB\.\s*[0-9']|(?:^|[\s,(])[A-Z][A-Za-z]{0,3}B\s*'?\s*\d{2}\b/i;
// word stems, so both spellings of য় match
const SCHOOL_RE = /স্কুল|কলেজ|বিদ্যাল|মাদ্রাস|ক্যাডেট|একাডেম|school|scholars|college|cadet|academy|institute|madrasa/i;

const yearOf = (n) => {
  const v = parseInt(n, 10);
  if (n.length === 4 && v >= 1990 && v <= 2100) return v;
  if (n.length === 2) return v <= 60 ? 2000 + v : 1900 + v;
  return null;
};

const cache = new Map();
export function sourcesOf(tags) {
  const key = tags || '';
  if (cache.has(key)) return cache.get(key);
  const out = { board: false, school: false, years: new Set() };
  let lastBoard = false;
  for (const raw of key.split(/[;।]/)) {
    const s = toLatin(raw).trim();
    if (!s) continue;
    if (BOARD_RE.test(s) && !SCHOOL_RE.test(s)) {
      out.board = true;
      lastBoard = true;
      for (const m of s.matchAll(/(?:^|[^0-9])(\d{4}|\d{2})(?![0-9])/g)) { const y = yearOf(m[1]); if (y) out.years.add(y); }
    } else if (/^[\d\s,'’-]+$/.test(s) && lastBoard) {
      for (const m of s.matchAll(/\d{4}|\d{2}/g)) { const y = yearOf(m[0]); if (y) out.years.add(y); }
    } else if (SCHOOL_RE.test(s)) {
      out.school = true;
      lastBoard = false;
    } else {
      lastBoard = false;
    }
  }
  cache.set(key, out);
  return out;
}

// Counts for a chapter's question list: years (newest first), board and school totals.
export function sourceSummary(questions) {
  const years = new Map();
  let board = 0, school = 0;
  for (const q of questions) {
    const s = sourcesOf(q.tags);
    if (s.board) board++;
    if (s.school) school++;
    for (const y of s.years) years.set(y, (years.get(y) || 0) + 1);
  }
  return { board, school, years: [...years.entries()].sort((a, b) => b[0] - a[0]) };
}

// Practice set ids: "yr-2026", "board", "school"
export function inSource(q, set) {
  const s = sourcesOf(q.tags);
  if (set === 'board') return s.board;
  if (set === 'school') return s.school;
  if (set.startsWith('yr-')) return s.years.has(+set.slice(3));
  return true;
}
