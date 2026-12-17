// node functions/xp.test.js — three made-up students: regular and accurate, busy but careless, at risk
const { engage, guardianReport, dayOf, streaks, levelOf } = require('./xp');

const DAY = 86400000;
const now = Date.now();
let failed = 0;
const check = (name, ok) => { if (!ok) { failed += 1; console.log('FAIL', name); } };
const friday = (back) => { let t = now; while (new Date(t + 6 * 3600000).getUTCDay() !== 5) t -= DAY; return dayOf(t - back * 7 * DAY); };
const days = (list, n) => Object.fromEntries(list.map((i) => [dayOf(now - i * DAY), n]));
const range = (n) => Array.from({ length: n }, (_, i) => i);

const people = {
  'Rafi (regular, accurate)': { days: days(range(28), 35), tests: range(8).map((i) => ({ at: now - i * 3 * DAY, pct: 86 })), passes: [now - 5 * DAY], exams: range(4).map((i) => ({ week: friday(i), pct: 84 })), joins: [{ id: 'a', at: now - 4 * DAY }] },
  'Nusrat (lots of practice, low accuracy)': { days: days(range(22), 60), tests: range(6).map((i) => ({ at: now - i * 4 * DAY, pct: 48 })), exams: range(3).map((i) => ({ week: friday(i), pct: 52 })), weak: [{ topic: 'ভেক্টর গুণন' }] },
  'Sadman (at risk)': { days: days([12, 13, 20], 8), tests: [{ at: now - 12 * DAY, pct: 40 }], exams: [] },
};
const results = {};
for (const [name, data] of Object.entries(people)) {
  const r = engage(data, {}, {});
  results[name] = r;
  console.log(`\n== ${name}: XP ${r.xp}, level ${r.level.n}, streak ${r.streak.current}, pillars ${JSON.stringify(r.pillars)}`);
  console.log(guardianReport(name.split(' ')[0], r, 'en'));
  check(`${name} integers`, Number.isInteger(r.xp));
  // old records dropping off must not take XP away
  const later = engage({ days: {}, tests: [], exams: [] }, {}, r.ledger);
  check(`${name} never goes down`, later.xp >= r.xp);
  check(`${name} same twice`, engage(data, {}, r.ledger).xp === r.xp);
}
const [a, b, c] = Object.values(results);
check('regular beats careless beats at-risk', a.xp > b.xp && b.xp > c.xp);
check('careless is told about accuracy', b.why.some((w) => w.en.includes('accuracy')));
check('at risk is told about missed exams', c.why.some((w) => w.en.startsWith('Missed 4')));
check('consistency bonus after 4 Fridays', a.multiplier === 1.25);
check('a freeze saves one missed day', streaks([...range(7).map((i) => dayOf(now - (9 - i) * DAY)), dayOf(now - 1 * DAY)], dayOf(now)).current === 8);
check('campaign weight', engage({ joins: [{ id: 'm', at: now }] }, { weight: { m: 3 } }, {}).xp === 90);
check('levels rise to 50', levelOf(0).n === 1 && levelOf(1e9).n === 50);
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
if (failed) process.exit(1);
// every rule can be changed from the admin panel
const own = require('./xp');
const custom = engage({ days: { [dayOf(now)]: 10 } }, { quest20Need: 10, quest20: 7, per10: 1, daily: 0, levelStep: 0, levelBase: 1, tiers: ['নতুন'] }, {});
if (custom.xp !== 8 || custom.level.n !== 9 || custom.level.tier !== 'নতুন' || own.config({ tiers: [] }).tiers[4] !== 'লিজেন্ড') { console.log('FAIL custom rules', custom.xp, custom.level); process.exit(1); }
console.log('CUSTOM RULES PASSED');
// the level falls when study stops, the lifetime XP does not
const busy = engage({ days: Object.fromEntries(range(30).map((i) => [dayOf(now - i * DAY), 100])) }, {}, {});
const idle = engage({ days: {} }, {}, busy.ledger, now + 90 * DAY);
if (!(busy.level.n > 3 && idle.level.n === 1 && idle.xp >= busy.xp)) { console.log('FAIL decay', busy.level.n, idle.level.n); process.exit(1); }
if (own.config({ ladder: [0, -5, 999999] }).ladder.slice(0, 3).join() !== '0,2,4') { console.log('FAIL reward limits'); process.exit(1); }
console.log('LEVEL AND REWARD RULES PASSED');
// every level has a gift from 2 up, it only grows, and each has a plan
const steps = engage({ days: {} }, {}, {}).ladder;
if (steps.length !== 20 || steps[19].taka !== 200 || steps.some((s, i) => i && (s.taka < steps[i - 1].taka || s.xp <= steps[i - 1].xp || !s.plan))) { console.log('FAIL ladder'); process.exit(1); }
console.log(steps.filter((s) => [2, 5, 10, 15, 20].includes(s.level)).map((s) => `L${s.level} Tk${s.taka} ${s.perDay}/day`).join(' | '));
console.log('LADDER PASSED');
// redemption, duel wins, squad week and mystery box add XP, and each can be switched off
const extra = { days: {}, reds: { [dayOf(now)]: 50 }, wins: [now, now, now, now], boxes: [{ at: now, xp: 40 }], squads: [] };
const on = engage(extra, {}, {});
const off = engage(extra, { onRedeem: 0, onDuel: 0 }, {});
if (on.parts.redeem !== 60 || on.parts.duel !== 60 || on.parts.box !== 40 || off.xp !== 40) { console.log('FAIL extras', on.parts, off.parts); process.exit(1); }
console.log('EXTRAS PASSED');
// a freeze from a mystery box saves a missed day
const gap2 = [dayOf(now - 3 * DAY), dayOf(now - 1 * DAY)];
if (own.streaks(gap2, dayOf(now), 0, 2).current !== 1 || own.streaks(gap2, dayOf(now), 0, 2, [dayOf(now - 3 * DAY)]).current !== 2) { console.log('FAIL box freeze'); process.exit(1); }
console.log('BOX FREEZE PASSED');
