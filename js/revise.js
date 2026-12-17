// Spaced revision: a wrong question comes back after 1 day, then 3, then 7, and is then learnt.
// chapter.rv[id] = [step, day number it is due]
export const dayNo = (t = Date.now()) => Math.floor((t + 6 * 3600000) / 86400000);
const NEXT = [3, 7];

export function mark(chapter, id, ok, day = dayNo()) {
  chapter.rv = chapter.rv || {};
  const e = chapter.rv[id];
  if (!ok) { chapter.rv[id] = [0, day + 1]; return false; }
  if (!e || day < e[1]) return false; // right too early does not move it on
  if (NEXT[e[0]] === undefined) delete chapter.rv[id];
  else chapter.rv[id] = [e[0] + 1, day + NEXT[e[0]]];
  return true; // an old mistake answered right on its day
}

// due today: the scheduled ones, plus older mistakes made before revision days were kept
export function dueIds(chapter, day = dayNo()) {
  const rv = (chapter && chapter.rv) || {};
  return [...new Set([...Object.keys(rv).filter((id) => rv[id][1] <= day), ...Object.keys((chapter && chapter.w) || {}).filter((id) => !rv[id])])];
}
export const dueCount = (prog, keys) => keys.reduce((a, k) => a + dueIds(prog.ch[k]).length, 0);
