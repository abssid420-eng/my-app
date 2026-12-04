// Campaigns: special exams and challenges. Pure rules shared by the student app and the admin panel.
import { splitBank } from './config.js';

export const DAY = 86400000;

// Kinds of campaign the admin can run.
export const KINDS = {
  exam: { id: 'exam', ic: 'file', icon: '📝', name: 'বিশেষ পরীক্ষা', hint: 'নির্দিষ্ট দিনে নির্দিষ্ট অধ্যায়ের উপর পরীক্ষা; আলাদা Word আপলোড; মেধাতালিকা ও পুরস্কার' },
  practice: { id: 'practice', ic: 'target', icon: '🎯', name: 'প্র্যাকটিস চ্যালেঞ্জ', hint: 'সময়ের মধ্যে নির্দিষ্ট সংখ্যক MCQ-এর উত্তর দিলে পুরস্কার' },
  streak: { id: 'streak', ic: 'fire', icon: '🔥', name: 'ধারাবাহিকতা চ্যালেঞ্জ', hint: 'টানা কয়েক দিন প্র্যাকটিস করলে পুরস্কার' },
  mastery: { id: 'mastery', ic: 'medal', icon: '🏅', name: 'অধ্যায় জয়', hint: 'সময়ের মধ্যে কয়েকটি অধ্যায়ের মডেল টেস্টে পাস করলে পুরস্কার' },
  notice: { id: 'notice', ic: 'megaphone', icon: '📢', name: 'শুধু ঘোষণা/অফার', hint: 'ব্যানারে একটা খবর বা অফার দেখানো, অংশগ্রহণ লাগে না' },
};

export const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// where the campaign is in time
export function phase(ev, t = Date.now()) {
  if (ev.kind === 'notice') return t > (ev.endAt || Infinity) ? 'over' : 'live';
  if (t < (ev.joinFrom || 0)) return 'soon';
  if (t < ev.startAt) return 'upcoming';
  if (t <= ev.endAt) return 'live';
  return 'over';
}

// Who may take part: e.g. 23+ in every listed chapter's model test within the last 60 days.
// elig = { chapters: [bankKey], minScore, withinDays, minAnswered }
export function eligibility(ev, prog, t = Date.now()) {
  const el = ev.elig || {};
  const rows = [];
  const since = el.withinDays ? t - el.withinDays * DAY : 0;
  for (const key of el.chapters || []) {
    const { track } = splitBank(key);
    const c = prog.ch[key];
    const hist = (c && c.ex && c.ex[track] && c.ex[track].hist) || [];
    const inTime = hist.filter((x) => (x.at || 0) >= since);
    const best = inTime.reduce((m, x) => Math.max(m, x.s), 0);
    const bestEver = hist.reduce((m, x) => Math.max(m, x.s), 0);
    rows.push({ key, best, bestEver, ok: !el.minScore || best >= el.minScore });
  }
  let answeredOk = true;
  if (el.minAnswered) answeredOk = (prog.tot.a || 0) >= el.minAnswered;
  const ok = rows.every((r) => r.ok) && answeredOk;
  return { ok, rows, answeredOk, since };
}

// How far a student is in a challenge (practice / streak / mastery), from their own progress.
export function challengeProgress(ev, prog) {
  const from = dayKey(ev.startAt);
  const to = dayKey(ev.endAt);
  const days = Object.entries(prog.days || {}).filter(([d]) => d >= from && d <= to);
  if (ev.kind === 'practice') {
    const done = days.reduce((a, [, n]) => a + n, 0);
    return { done, goal: ev.goal || 0, unit: 'টি উত্তর' };
  }
  if (ev.kind === 'streak') {
    // longest run of days in a row with practice, inside the campaign
    const set = new Set(days.filter(([, n]) => n > 0).map(([d]) => d));
    let best = 0;
    for (const d of set) {
      const prev = dayKey(new Date(d + 'T12:00:00').getTime() - DAY);
      if (set.has(prev)) continue;
      let n = 0;
      let cur = d;
      while (set.has(cur)) { n++; cur = dayKey(new Date(cur + 'T12:00:00').getTime() + DAY); }
      best = Math.max(best, n);
    }
    return { done: best, goal: ev.goal || 0, unit: 'দিন টানা' };
  }
  if (ev.kind === 'mastery') {
    let done = 0;
    const list = ev.elig && ev.elig.chapters && ev.elig.chapters.length ? ev.elig.chapters : Object.keys(prog.ch);
    for (const key of list) {
      const { track } = splitBank(key);
      const c = prog.ch[key];
      const hist = (c && c.ex && c.ex[track] && c.ex[track].hist) || [];
      const pass = ev.passScore || 0;
      if (hist.some((x) => x.at >= ev.startAt && x.at <= ev.endAt && (!pass || x.s >= pass) && (pass || x.s >= Math.ceil(x.n * 0.92)))) done++;
    }
    return { done, goal: ev.goal || 0, unit: 'অধ্যায়' };
  }
  return { done: 0, goal: 0, unit: '' };
}

// ranks: best score first, then less time
export function rankResults(list) {
  return [...list].sort((a, b) => b.score - a.score || (a.ms || 0) - (b.ms || 0)).map((r, i) => ({ ...r, rank: i + 1 }));
}

export const fmtCountdown = (ms) => {
  if (ms <= 0) return '০ মিনিট';
  const d = Math.floor(ms / DAY);
  const hh = Math.floor((ms % DAY) / 3600000);
  const mm = Math.floor((ms % 3600000) / 60000);
  const bn = (n) => String(n).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
  return d ? `${bn(d)} দিন ${bn(hh)} ঘণ্টা` : hh ? `${bn(hh)} ঘণ্টা ${bn(mm)} মিনিট` : `${bn(mm)} মিনিট`;
};

// Subscription prices: monthly from settings (default 500), yearly = monthly × 6 unless set.
export function plans(settings) {
  const p = (settings && settings.prices) || {};
  const monthly = Number(p.monthly) || 500;
  const yearly = Number(p.yearly) || monthly * 6;
  return [
    { id: 'monthly', name: 'মাসিক', price: monthly, days: 30, note: '৩০ দিন সব অধ্যায় খোলা' },
    { id: 'yearly', name: 'বাৎসরিক', price: yearly, days: 365, note: `৩৬৫ দিন সব অধ্যায় খোলা — ${String(Math.round((1 - yearly / (monthly * 12)) * 100)).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x])}% সাশ্রয়` },
  ];
}
export const freeLimit = (settings) => (settings && settings.freeChapters != null ? Number(settings.freeChapters) : 3);
export const paywallOn = (settings) => !(settings && settings.paywall === false);
// a chapter key without standard and version: the same chapter in any standard counts once
export const chapterOf = (key) => splitBank(key).ck;
