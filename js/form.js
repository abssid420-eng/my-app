// How a chapter is going: green up (keep it up), yellow, red down (needs revision). Its own small file,
// because the chapter list needs it and the games (modes.js) are loaded only when played.
const DAY = 86400000;

export function formOf(c) {
  if (!c || !c.t1 || !c.pa) return null;
  const acc = (c.pc || 0) / c.pa;
  if (Date.now() - c.t1 > 7 * DAY || acc < 0.5) return { cls: 'down', mark: '▼', text: 'রিভিশন দরকার' };
  if (acc >= 0.7) return { cls: 'up', mark: '▲', text: 'ভালো ফর্ম' };
  return { cls: 'mid', mark: '●', text: 'মাঝারি' };
}
export const formHtml = (c) => { const f = formOf(c); return f ? `<span class="fa ${f.cls}" title="${f.text}">${f.mark}</span>` : ''; };
