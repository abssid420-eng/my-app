// node functions/nudge.test.js
const { choose, allowed, usualHours, situation } = require('./nudge').pure;
const xp = require('./xp');

let failed = 0;
const check = (name, ok) => { if (!ok) { failed += 1; console.log('FAIL', name); } };
const base = { idle: 0, today: true, streak: 0, dow: 1, weekMcq: 0, weekNeed: 100, revDue: 0, monthEnd: false, gift: 0, expiring: 0, level: 3, toNext: 500 };
const kind = (s) => (choose({ ...base, ...s }) || {}).kind;

check('nothing to say', choose(base) === null);
check('streak first', kind({ today: false, streak: 5, revDue: 9 }) === 'streak');
check('idle 3 and 7 only', kind({ idle: 3, today: false }) === 'idle' && kind({ idle: 5, today: false }) === undefined && kind({ idle: 7, today: false }) === 'idle');
check('thursday exam', kind({ dow: 4, weekMcq: 80 }) === 'weekly' && kind({ dow: 4, weekMcq: 150 }) === undefined);
check('revision', kind({ revDue: 8 }) === 'revision');
check('gift at month end', kind({ monthEnd: true, gift: 35 }) === 'gift');
check('level close', kind({ toNext: 40 }) === 'level');
check('one a day', !allowed([{ day: '2026-12-17', kind: 'level' }], '2026-12-17', 4, 'streak'));
check('weekly cap', !allowed([1, 2, 3, 4].map((i) => ({ day: `2026-12-1${i}`, kind: 'x' })), '2026-12-17', 4, 'streak'));
check('daily line once a week', !allowed([{ day: '2026-12-15', kind: 'daily' }], '2026-12-17', 4, 'daily'));
check('usual hour', usualHours([{ a: { s: { 240: 1, 241: 1 } } }, { a: { s: { 242: 1, 100: 1 } } }]).a === 20);
const s = situation({ days: {}, ch: { k: { rv: { q1: [0, 1] } } } }, null, { lastActive: Date.now() }, xp.config(), Date.now());
check('situation', s.revDue === 1 && s.streak === 0 && s.level === 1);
if (failed) process.exit(1);
console.log('NUDGE RULES PASSED');
