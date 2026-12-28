// The study streak (days in a row with practice): its flame and the Streak Shield.
// A shield is earned every 7 days in a row (at most 2 kept); after one missed day, the next day's first
// answer spends it and the streak goes on instead of starting again (app.js recordAnswer). The streak lives
// in the student's own progress, like the rest of it.
const dayOf = (back) => new Date(Date.now() - back * 86400000 + 216e5).toISOString().slice(0, 10);
export const SHIELD_EVERY = 7;
export const SHIELD_MAX = 2;

// the streak to show now: kept through today and yesterday, and through the day before when a shield waits
export function liveStreak(prog) {
  const s = (prog && prog.streak) || {};
  if (!s.n) return 0;
  if (s.last === dayOf(0) || s.last === dayOf(1)) return s.n;
  if (s.last === dayOf(2) && (s.shield || 0) > 0) return s.n;
  return 0;
}
// a shield is protecting the streak right now (yesterday was missed)
export const shieldOn = (prog) => { const s = (prog && prog.streak) || {}; return !!s.n && s.last === dayOf(2) && (s.shield || 0) > 0; };

// the day's first answer: moves the streak on; says when a shield was spent
export function stepStreak(prog) {
  const s = prog.streak;
  const t = dayOf(0);
  if (s.last === t) return { saved: false, shieldGot: false };
  let saved = false;
  if (s.last === dayOf(1)) s.n += 1;
  else if (s.last === dayOf(2) && s.n > 0 && (s.shield || 0) > 0) { s.shield -= 1; s.n += 1; saved = true; }
  else s.n = 1;
  let shieldGot = false;
  if (s.n % SHIELD_EVERY === 0 && (s.shield || 0) < SHIELD_MAX) { s.shield = (s.shield || 0) + 1; shieldGot = true; }
  s.best = Math.max(s.best || 0, s.n);
  s.last = t;
  return { saved, shieldGot };
}

// the flame's colour by days in a row: 7 orange, 30 blue, 100 purple
export function flame(n) {
  if (n >= 100) return { cls: 'fl-mythic', name: 'MYTHIC FLAME' };
  if (n >= 30) return { cls: 'fl-blue', name: 'BLUE FLAME' };
  if (n >= 7) return { cls: 'fl-orange', name: 'FIRE' };
  return { cls: 'fl-plain', name: '' };
}
// how far to the next colour
export const nextFlame = (n) => (n < 7 ? 7 : n < 30 ? 30 : n < 100 ? 100 : 0);
