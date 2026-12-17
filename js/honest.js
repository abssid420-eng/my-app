// Which answers count towards XP, the weekly exam and the leaderboard. Random rapid tapping does not count;
// a quick student who is getting them right loses nothing, and a slow wrong answer counts like any other.
let last = Date.now();
const recent = []; // the last 10 answers: was it fast, was it right

export const screenShown = () => { last = Date.now(); };

// gapSec: seconds spent on this question (worked out from the last answer or screen when not given)
export function judge(ok, fastSec = 4, gapSec) {
  const now = Date.now();
  const gap = gapSec ?? (now - last) / 1000;
  last = now;
  const fast = gap < fastSec;
  recent.push({ fast, ok });
  if (recent.length > 10) recent.shift();
  if (!fast) return true;
  const quick = recent.filter((x) => x.fast);
  const guessing = quick.length >= 6 && quick.filter((x) => x.ok).length / quick.length < 0.4;
  return ok && !guessing;
}

// a question already answered right counts again only after repeatDays (no farming easy ones)
export function learnedLately(chapter, id, ok, repeatDays = 7, now = Date.now()) {
  if (!ok) return false;
  const day = Math.floor((now + 6 * 3600000) / 86400000);
  chapter.gd = chapter.gd || {};
  if (chapter.gd[id] && day - chapter.gd[id] < repeatDays) return true;
  chapter.gd[id] = day;
  return false;
}

// the same question counts once a day; once more if it was wrong before and is right now
export function firstToday(prog, day, id, ok) {
  if (!prog.gq || prog.gq.d !== day) prog.gq = { d: day, m: {} };
  const had = prog.gq.m[id];
  if (had === 1 || (had === 0 && !ok)) return false;
  prog.gq.m[id] = ok ? 1 : 0;
  return true;
}
