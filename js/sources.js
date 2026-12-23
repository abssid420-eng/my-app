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

// which board: Bangla short forms ("ঢা. বো."), full names, English names and short forms (DB '26, CtgB '25)
export const BOARD_NAMES = { dha: 'ঢাকা', raj: 'রাজশাহী', com: 'কুমিল্লা', jes: 'যশোর', ctg: 'চট্টগ্রাম', bar: 'বরিশাল', syl: 'সিলেট', din: 'দিনাজপুর', mym: 'ময়মনসিংহ', mad: 'মাদ্রাসা' };
const BOARD_PATTERNS = [
  ['mad', /মাদ্রাসা\s*বো|মা\.\s*বো|madras\w*\s*board/i],
  ['mym', /ময়মনসিংহ|ময়মনসিংহ|ময়\.\s*বো|(?:^|[^া-ৌ\u0980-\u09FF])ম\.\s*বো|mymensingh|\bMB\s*'?\s*\d/i],
  ['dha', /ঢাকা|ঢা\.\s*বো|dhaka|\bDB\s*'?\s*\d/i],
  ['raj', /রাজশাহী|রা\.\s*বো|rajshahi|\bRB\s*'?\s*\d/i],
  ['com', /কুমিল্লা|কু\.\s*বো|c[ou]milla|\bCB\s*'?\s*\d|\bCuB/i],
  ['jes', /যশোর|য\.\s*বো|jess?ore|jashore|\bJB\s*'?\s*\d/i],
  ['ctg', /চট্টগ্রাম|চ\.\s*বো|chittagong|chattogram|\bCtgB/i],
  ['bar', /বরিশাল|(?:^|[^\u0980-\u09FF])ব\.\s*বো|barisal|barishal|\bBB\s*'?\s*\d/i],
  ['syl', /সিলেট|সি\.\s*বো|sylhet|\bSB\s*'?\s*\d/i],
  ['din', /দিনাজপুর|দি\.\s*বো|dinajpur|\bDjB|\bDiB/i],
];
const boardsIn = (s) => BOARD_PATTERNS.filter(([, re]) => re.test(s)).map(([c]) => c);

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
  const out = { board: false, school: false, years: new Set(), boards: new Set(), pairs: new Set() };
  let lastBoard = false, lastCodes = [];
  const pair = (codes, y) => { for (const c of codes) out.pairs.add(`${c}-${y}`); };
  for (const raw of key.split(/[;।]/)) {
    const s = toLatin(raw).trim();
    if (!s) continue;
    if (BOARD_RE.test(s) && !SCHOOL_RE.test(s)) {
      out.board = true;
      lastBoard = true;
      // "DB '26, CtgB '25": each year goes with the board named just before it
      lastCodes = [];
      for (const part of s.split(',')) {
        const named = boardsIn(part);
        if (named.length) { lastCodes = named; for (const c of named) out.boards.add(c); }
        for (const m of part.matchAll(/(?:^|[^0-9])(\d{4}|\d{2})(?![0-9])/g)) { const y = yearOf(m[1]); if (y) { out.years.add(y); pair(lastCodes, y); } }
      }
    } else if (/^[\d\s,'’-]+$/.test(s) && lastBoard) {
      for (const m of s.matchAll(/\d{4}|\d{2}/g)) { const y = yearOf(m[0]); if (y) { out.years.add(y); pair(lastCodes, y); } }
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
  const years = new Map(), boards = new Map(), pairs = new Map();
  let board = 0, school = 0;
  const add = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const q of questions) {
    const s = sourcesOf(q.tags);
    if (s.board) board++;
    if (s.school) school++;
    for (const y of s.years) add(years, y);
    for (const b of s.boards) add(boards, b);
    for (const p of s.pairs) add(pairs, p);
  }
  return {
    board, school, years: [...years.entries()].sort((a, b) => b[0] - a[0]),
    boards: [...boards.entries()].sort((a, b) => b[1] - a[1]),
    // board + year, newest year first
    pairs: [...pairs.entries()].sort((a, b) => b[0].slice(4) - a[0].slice(4) || b[1] - a[1]),
  };
}

// Practice set ids: "yr-2026", "board", "school", "bd-dha" (a board), "bd-dha-2024" (a board in a year)
export function inSource(q, set) {
  const s = sourcesOf(q.tags);
  if (set === 'board') return s.board;
  if (set === 'school') return s.school;
  if (set.startsWith('yr-')) return s.years.has(+set.slice(3));
  if (set.startsWith('bd-')) { const k = set.slice(3); return k.length > 3 ? s.pairs.has(k) : s.boards.has(k); }
  return true;
}
// the title of a source set, e.g. "ঢাকা বোর্ড ২০২৪"
export function sourceTitle(set, toBn) {
  if (set === 'board') return 'সব বোর্ড প্রশ্ন';
  if (set === 'school') return 'স্কুল-কলেজের প্রশ্ন';
  if (set.startsWith('yr-')) return `${toBn(set.slice(3))} সালের বোর্ড প্রশ্ন`;
  if (set.startsWith('bd-')) { const [b, y] = set.slice(3).split('-'); return `${BOARD_NAMES[b] || ''} বোর্ড${y ? ' ' + toBn(y) : ''}`; }
  return '';
}
