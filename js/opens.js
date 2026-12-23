// A daily cap on opening NEW chapters, so one account cannot copy the whole question bank.
// The database rule lets a student read a chapter's questions only once that chapter is listed in
// opens/{uid}; it adds at most config/app.chapterDayLimit (default 60) new chapters per Bangladesh day.
// Chapters opened before can be read again any time. Several chapters asked for at once (a full-book
// exam, a mock test) are added in one write.
const DAY = 86400000;
const bdDay = (ms = Date.now()) => Math.floor((ms + 6 * 3600000) / DAY);
let ctx = null; // { S, uid, cap }
let doc = null; // { all: [], day, n }
let pending = new Map(); // key -> [resolve, reject]
let timer = null;
let busy = null;

export function initOpens(S, uid, cap) { ctx = { S, uid, cap: cap > 0 ? cap : 60 }; doc = null; }
export const setOpenCap = (cap) => { if (ctx && cap > 0) ctx.cap = cap; };
// how many new chapters may still be opened today (null before the first read)
export const todayLeft = () => (ctx && doc ? Math.max(0, ctx.cap - (doc.day === bdDay() ? doc.n : 0)) : null);
export const LIMIT_MSG = 'আজ নতুন অধ্যায় খোলার সীমা শেষ — আগে খোলা অধ্যায়গুলো পড়তে পারবে, নতুন অধ্যায় কাল আবার খোলা যাবে।';

async function load() {
  if (doc) return doc;
  const d = await ctx.S.getOne('opens', ctx.uid).catch(() => null);
  doc = d ? { all: d.all || [], day: d.day || 0, n: d.n || 0 } : null;
  return doc;
}

async function flush() {
  timer = null;
  const want = pending; pending = new Map();
  const settle = (key, err) => { const p = want.get(key); if (p) p[err ? 1 : 0](err); };
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const cur = await load();
      const have = new Set(cur ? cur.all : []);
      const fresh = [...want.keys()].filter((k) => !have.has(k));
      if (!fresh.length) { want.forEach((_, k) => settle(k)); return; }
      const today = bdDay();
      const used = cur && cur.day === today ? cur.n : 0;
      const room = Math.max(0, ctx.cap - used);
      const take = fresh.slice(0, room);
      const over = fresh.slice(room);
      if (take.length) {
        const next = { all: [...(cur ? cur.all : []), ...take], day: today, n: used + take.length, at: Date.now() };
        try {
          await ctx.S.setOne('opens', ctx.uid, next, false);
          doc = next;
        } catch (e) {
          doc = null; // someone else (another tab) changed it, or the clock is off: read again and retry once
          if (attempt === 0) continue;
          throw e;
        }
      }
      want.forEach((_, k) => settle(k, over.includes(k) ? new Error(LIMIT_MSG) : null));
      return;
    }
  } catch (e) {
    want.forEach((_, k) => settle(k, e));
  }
}

// resolves once the chapter may be read (or was opened before); rejects with LIMIT_MSG when today's cap is used up
export async function ensureOpen(key) {
  if (!ctx) return;
  if (doc && doc.all.includes(key)) return;
  return new Promise((resolve, reject) => {
    pending.set(key, [resolve, reject]);
    if (!timer) timer = setTimeout(() => { busy = (busy || Promise.resolve()).then(flush); }, 30);
  });
}
