// Checks firestore.rules with made-up people before the rules go live.
// Run (needs Java + firebase CLI):  cd tools/rules-test && npm install && npm test
// It starts a local Firestore emulator (nothing touches the real database), tries what a student, a
// stranger and the owner may and may not do, and fails the deploy if any answer is wrong.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp, writeBatch } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-orbit',
  firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 },
});
const DAY = 86400000;
const bdDay = (ms = Date.now()) => Math.floor((ms + 6 * 3600000) / DAY);
const today = bdDay();

let failed = 0, passed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '-', (e && e.message || e).toString().replace(/\s+/g, ' ').slice(0, 400)); }
}
// a fresh database for each group of checks
async function seed(paywall = false, extra = async () => {}) {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'config/app'), { paywall, chapterDayLimit: 3, freeChapters: 3 });
    await setDoc(doc(db, 'admins/boss'), { role: 'owner' });
    await setDoc(doc(db, 'chapters/ssc_physics_c01'), { published: true });
    await setDoc(doc(db, 'chapters/ssc_physics_c01/parts/0'), { q: [] });
    await setDoc(doc(db, 'chapters/ssc_physics_c02'), { published: false });
    await setDoc(doc(db, 'chapters/ssc_physics_c02/parts/0'), { q: [] });
    await extra(db);
  });
}
const student = () => env.authenticatedContext('rafi').firestore();
const other = () => env.authenticatedContext('nusrat').firestore();
const owner = () => env.authenticatedContext('boss').firestore();
const guest = () => env.unauthenticatedContext().firestore();
const open = (db, all, n, day = today, uid = 'rafi') => setDoc(doc(db, `opens/${uid}`), { all, day, n, at: Date.now(), updatedAt: serverTimestamp() });

// ---- daily cap on opening new chapters (opens/{uid}) ----
await seed();
await t('student opens a first chapter today', () => assertSucceeds(open(student(), ['a'], 1)));
await t('student adds one more the same day', () => assertSucceeds(open(student(), ['a', 'b'], 2)));
await t('count must match what was added', () => assertFails(open(student(), ['a', 'b', 'c'], 2)));
await t('cannot go over the daily cap (3)', () => assertFails(open(student(), ['a', 'b', 'c', 'd'], 4)));
await t('list never shrinks', () => assertFails(open(student(), ['a'], 2)));
await t('next day the count starts again', () => assertSucceeds(open(student(), ['a', 'b', 'c'], 1, today + 1)));
await t('cannot go back to an earlier day', () => assertFails(open(student(), ['a', 'b', 'c', 'd'], 3, today)));
await seed();
await t('a phone a day behind still works', () => assertSucceeds(open(student(), ['a'], 1, today - 1)));
await seed();
await t('a day two days off is refused', () => assertFails(open(student(), ['a'], 1, today + 2)));
await t('cannot write another student\'s list', () => assertFails(open(other(), ['a'], 1, today, 'rafi')));
await t('a guest cannot write a list', () => assertFails(open(guest(), ['a'], 1, today, 'rafi')));
await t('no extra fields', () => assertFails(setDoc(doc(student(), 'opens/rafi'), { all: ['a'], day: today, n: 1, at: 1, hack: true })));
await seed(false, (db) => setDoc(doc(db, 'opens/rafi'), { all: ['a'], day: today, n: 1, at: 1 }));
await t('student cannot delete the list', () => assertFails(deleteDoc(doc(student(), 'opens/rafi'))));
await t('owner can delete a list', () => assertSucceeds(deleteDoc(doc(owner(), 'opens/rafi'))));

// ---- reading questions ----
await seed();
await t('questions of a chapter not opened are refused', () => assertFails(getDoc(doc(student(), 'chapters/ssc_physics_c01/parts/0'))));
await t('after opening, the questions can be read', async () => {
  await open(student(), ['ssc_physics_c01'], 1);
  await assertSucceeds(getDoc(doc(student(), 'chapters/ssc_physics_c01/parts/0')));
});
await t('an unpublished chapter stays closed', async () => {
  await open(student(), ['ssc_physics_c01', 'ssc_physics_c02'], 2);
  await assertFails(getDoc(doc(student(), 'chapters/ssc_physics_c02/parts/0')));
});
await t('a guest cannot read questions', () => assertFails(getDoc(doc(guest(), 'chapters/ssc_physics_c01/parts/0'))));
await t('the owner reads any chapter', () => assertSucceeds(getDoc(doc(owner(), 'chapters/ssc_physics_c02/parts/0'))));
await seed(true);
await t('with payments on, no plan and no free chapter: refused', async () => {
  await open(student(), ['ssc_physics_c01'], 1);
  await assertFails(getDoc(doc(student(), 'chapters/ssc_physics_c01/parts/0')));
});

// ---- admission course: its buyer reads the admission banks, never the board bank ----
const admSeed = (paid) => seed(true, async (db) => {
  await setDoc(doc(db, 'courses/ju1'), { level: 'admission', published: true, price: 199 });
  await setDoc(doc(db, 'courses/plain'), { level: 'hsc', published: true, price: 199 });
  await setDoc(doc(db, 'courseContent/ju1'), { keys: ['course_ju1'] });
  await setDoc(doc(db, 'courseContent/plain'), { keys: ['course_plain'] });
  await setDoc(doc(db, 'wallets/rafi'), { balance: 0, planUntil: 0, free: [], paid: paid ? { [paid]: 1 } : {} });
  for (const k of ['ssc_physics_c01.varsity', 'adm-ju1-qb-x1', 'adm-other-qb-x1']) {
    await setDoc(doc(db, `chapters/${k}`), { published: true });
    await setDoc(doc(db, `chapters/${k}/parts/0`), { json: '[]' });
  }
});
const pass = (db, cid) => setDoc(doc(db, 'admPass/rafi'), { cid, at: 1 });
await admSeed('course_ju1');
await t('buyer of an admission course gets the admission pass', () => assertSucceeds(pass(student(), 'ju1')));
await t('with the pass, a chapter\'s admission bank opens', async () => {
  await open(student(), ['ssc_physics_c01.varsity', 'ssc_physics_c01', 'adm-ju1-qb-x1'], 3);
  await assertSucceeds(getDoc(doc(student(), 'chapters/ssc_physics_c01.varsity/parts/0')));
});
await t('the pass does not open the board bank (payments on)', () => assertFails(getDoc(doc(student(), 'chapters/ssc_physics_c01/parts/0'))));
await t('the course\'s own past-year bank opens for its buyer', () => assertSucceeds(getDoc(doc(student(), 'chapters/adm-ju1-qb-x1/parts/0'))));
await admSeed('course_ju1');
await t('another course\'s own bank stays closed', async () => {
  await open(student(), ['adm-other-qb-x1'], 1);
  await assertFails(getDoc(doc(student(), 'chapters/adm-other-qb-x1/parts/0')));
});
await admSeed('');
await t('no pass without buying', () => assertFails(pass(student(), 'ju1')));
await admSeed('course_plain');
await t('no pass from an ordinary (non-admission) course', () => assertFails(pass(student(), 'plain')));
await t('a pass cannot be made for someone else', () => assertFails(setDoc(doc(other(), 'admPass/rafi'), { cid: 'plain', at: 1 })));

// ---- a Higher Math course buyer: that paper's admission chapters free ----
const hmSeed = (paid) => seed(true, async (db) => {
  await setDoc(doc(db, 'wallets/rafi'), { balance: 0, planUntil: 0, free: [], paid: paid ? { [paid]: 1 } : {} });
  for (const k of ['hsc_hmath1_c01.varsity', 'hsc_hmath2_c01.varsity', 'hsc_physics1_c01.varsity', 'hsc_hmath1_c01', 'hsc_hmath1_c01.board.en', 'hsc_hmath2_c01']) {
    await setDoc(doc(db, `chapters/${k}`), { published: true });
    await setDoc(doc(db, `chapters/${k}/parts/0`), { json: '[]' });
  }
});
await hmSeed('course_hm1-course');
await t('a HM 1st paper buyer reads its admission chapter', async () => {
  await open(student(), ['hsc_hmath1_c01.varsity', 'hsc_hmath2_c01.varsity', 'hsc_physics1_c01.varsity'], 3);
  await assertSucceeds(getDoc(doc(student(), 'chapters/hsc_hmath1_c01.varsity/parts/0')));
});
await t('but not the 2nd paper\'s', () => assertFails(getDoc(doc(student(), 'chapters/hsc_hmath2_c01.varsity/parts/0'))));
await hmSeed('course_hm1-course');
await t('and its board bank, both versions (payments on)', async () => {
  await open(student(), ['hsc_hmath1_c01', 'hsc_hmath1_c01.board.en', 'hsc_hmath2_c01'], 3);
  await assertSucceeds(getDoc(doc(student(), 'chapters/hsc_hmath1_c01/parts/0')));
  await assertSucceeds(getDoc(doc(student(), 'chapters/hsc_hmath1_c01.board.en/parts/0')));
});
await t('but not the 2nd paper\'s board bank', () => assertFails(getDoc(doc(student(), 'chapters/hsc_hmath2_c01/parts/0'))));
await t('nor another subject\'s', () => assertFails(getDoc(doc(student(), 'chapters/hsc_physics1_c01.varsity/parts/0'))));
await hmSeed('');
await t('without the HM course the admission chapter stays closed', async () => {
  await open(student(), ['hsc_hmath1_c01.varsity'], 1);
  await assertFails(getDoc(doc(student(), 'chapters/hsc_hmath1_c01.varsity/parts/0')));
});

// ---- admission course: free parts, monthly fee, access ends 7 days after the exam ----
const bdM = (t = Date.now()) => { const d = new Date(t + 6 * 3600000); return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`; };
const admSeed2 = (paid, course = {}) => seed(true, async (db) => {
  await setDoc(doc(db, 'courses/ju1'), { level: 'admission', published: true, price: 199, ...course });
  await setDoc(doc(db, 'courseContent/ju1'), { keys: ['course_ju1'], adm: {} });
  await setDoc(doc(db, 'wallets/rafi'), { balance: 0, planUntil: 0, free: [], paid: paid ? { [paid]: 1 } : {} });
  await setDoc(doc(db, 'config/admFree'), { keys: { 'ssc_physics_c01.varsity': true, 'adm-ju1-qb-free': true } });
  for (const k of ['ssc_physics_c01.varsity', 'ssc_physics_c02.varsity', 'adm-ju1-qb-free', 'adm-ju1-qb-paid']) {
    await setDoc(doc(db, `chapters/${k}`), { published: true });
    await setDoc(doc(db, `chapters/${k}/parts/0`), { json: '[]' });
  }
});
await admSeed2('');
await t('a non-buyer opens a free chapter of an admission course', async () => {
  await open(student(), ['ssc_physics_c01.varsity', 'adm-ju1-qb-free', 'ssc_physics_c02.varsity'], 3);
  await assertSucceeds(getDoc(doc(student(), 'chapters/ssc_physics_c01.varsity/parts/0')));
});
await t('a non-buyer opens a free past year', () => assertSucceeds(getDoc(doc(student(), 'chapters/adm-ju1-qb-free/parts/0'))));
await t('a non-buyer cannot open the third chapter', () => assertFails(getDoc(doc(student(), 'chapters/ssc_physics_c02.varsity/parts/0'))));
await t('a non-buyer cannot read the full course plan', () => assertFails(getDoc(doc(student(), 'courseContent/ju1'))));
await admSeed2(`course_ju1_m${bdM()}`, { billing: 'monthly' });
await t('this month\'s monthly fee opens the course', () => assertSucceeds(getDoc(doc(student(), 'courseContent/ju1'))));
await t('this month\'s monthly fee opens a paid past year', async () => {
  await open(student(), ['adm-ju1-qb-paid'], 1);
  await assertSucceeds(getDoc(doc(student(), 'chapters/adm-ju1-qb-paid/parts/0')));
});
await admSeed2(`course_ju1_m${bdM(Date.now() - 40 * DAY)}`, { billing: 'monthly' });
await t('last month\'s fee does not open it this month', () => assertFails(getDoc(doc(student(), 'courseContent/ju1'))));
await admSeed2('course_ju1', { accessUntil: Date.now() - DAY });
await t('7 days after the exam the course is closed', () => assertFails(getDoc(doc(student(), 'courseContent/ju1'))));
await t('a closed course gives no admission pass', () => assertFails(setDoc(doc(student(), 'admPass/rafi'), { cid: 'ju1', at: 1 })));
await t('a closed course\'s own past year stays shut', async () => {
  await open(student(), ['adm-ju1-qb-paid'], 1);
  await assertFails(getDoc(doc(student(), 'chapters/adm-ju1-qb-paid/parts/0')));
});
await admSeed2('course_ju1', { accessUntil: Date.now() + 5 * DAY });
await t('before that day the course is open', () => assertSucceeds(getDoc(doc(student(), 'courseContent/ju1'))));

// ---- a subscriber (monthly/yearly plan) still reads every bank, with payments on ----
await seed(true, async (db) => {
  await setDoc(doc(db, 'wallets/rafi'), { balance: 0, planUntil: Date.now() + 10 * DAY, plan: 'monthly', free: [], paid: {} });
  await setDoc(doc(db, 'config/admFree'), { keys: {} });
  for (const k of ['ssc_physics_c01.varsity', 'ssc_physics_c03']) {
    await setDoc(doc(db, `chapters/${k}`), { published: true });
    await setDoc(doc(db, `chapters/${k}/parts/0`), { json: '[]' });
  }
});
await t('a subscriber reads an admission-standard bank', async () => {
  await open(student(), ['ssc_physics_c01.varsity', 'ssc_physics_c03'], 2);
  await assertSucceeds(getDoc(doc(student(), 'chapters/ssc_physics_c01.varsity/parts/0')));
});
await t('a subscriber reads a board bank', () => assertSucceeds(getDoc(doc(student(), 'chapters/ssc_physics_c03/parts/0'))));

// ---- flash sale: the cheap price only within the student's own window after their first visit ----
// "direct": money just paid through the gateway for this purchase (only that money buys a course)
const wallet0 = { balance: 5000, direct: 5000, planUntil: 0, plan: '', free: [], joined: {}, lastJoin: '', paid: {}, lastPaid: '' };
const buy = (db, spent) => setDoc(doc(db, 'wallets/rafi'), { ...wallet0, balance: 5000 - spent, direct: 5000 - spent, paid: { course_med: Date.now() }, lastPaid: 'course_med', updatedAt: Date.now() });
const flashSeed = (seenAt) => seed(true, async (db) => {
  await setDoc(doc(db, 'courses/med'), { level: 'admission', published: true, price: 3999, mrp: 4999, flashPrice: 499, flashHours: 48 });
  await setDoc(doc(db, 'wallets/rafi'), wallet0);
  if (seenAt) await setDoc(doc(db, 'flashSeen/med_rafi'), { cid: 'med', uid: 'rafi', at: seenAt });
});
await flashSeed(0);
await t('a student records the first visit with the real time', () => assertSucceeds(setDoc(doc(student(), 'flashSeen/med_rafi'), { cid: 'med', uid: 'rafi', at: Date.now() })));
await flashSeed(0);
await t('a first visit cannot be dated back', () => assertFails(setDoc(doc(student(), 'flashSeen/med_rafi'), { cid: 'med', uid: 'rafi', at: Date.now() - 3 * DAY })));
await t('a first visit cannot be made for someone else', () => assertFails(setDoc(doc(other(), 'flashSeen/med_rafi'), { cid: 'med', uid: 'rafi', at: Date.now() })));
await t('without a first visit, no flash price', () => assertFails(buy(student(), 499)));
await t('the full price always works', () => assertSucceeds(buy(student(), 3999)));
await flashSeed(Date.now() - 3600000);
await t('inside the 2 days: the flash price works', () => assertSucceeds(buy(student(), 499)));
await flashSeed(Date.now() - 3 * DAY);
await t('after the 2 days: the flash price is refused', () => assertFails(buy(student(), 499)));
await t('after the 2 days: the new price works', () => assertSucceeds(buy(student(), 3999)));
await flashSeed(Date.now() - 3600000);
await t('a price below the flash price is refused', () => assertFails(buy(student(), 199)));
// ---- the wallet's own money buys only a plan ----
const wSeed = (direct) => seed(true, async (db) => {
  await setDoc(doc(db, 'courses/med'), { level: 'admission', published: true, price: 3999, mrp: 4999 });
  await setDoc(doc(db, 'wallets/rafi'), { ...wallet0, direct });
});
await wSeed(0);
await t('wallet money cannot buy a course', () => assertFails(setDoc(doc(student(), 'wallets/rafi'), { ...wallet0, direct: 0, balance: 5000 - 3999, paid: { course_med: Date.now() }, lastPaid: 'course_med', updatedAt: Date.now() })));
await t('a student cannot give himself direct money', () => assertFails(setDoc(doc(student(), 'wallets/rafi'), { ...wallet0, direct: 9999, updatedAt: Date.now() })));
await wSeed(1000);
await t('direct money less than the price cannot buy a course', () => assertFails(setDoc(doc(student(), 'wallets/rafi'), { ...wallet0, direct: 0, balance: 5000 - 3999, paid: { course_med: Date.now() }, lastPaid: 'course_med', updatedAt: Date.now() })));
await wSeed(3999);
await t('a course bought with direct money must use it up', () => assertFails(setDoc(doc(student(), 'wallets/rafi'), { ...wallet0, direct: 3999, balance: 5000 - 3999, paid: { course_med: Date.now() }, lastPaid: 'course_med', updatedAt: Date.now() })));
await wSeed(0);
await t('wallet money still buys the monthly plan', () => assertSucceeds(setDoc(doc(student(), 'wallets/rafi'), { ...wallet0, direct: 0, balance: 4500, plan: 'monthly', planUntil: Date.now() + 30 * DAY, updatedAt: Date.now() })));
await wSeed(3999);
await t('direct money paid for the course buys it', () => assertSucceeds(setDoc(doc(student(), 'wallets/rafi'), { ...wallet0, direct: 0, balance: 5000 - 3999, paid: { course_med: Date.now() }, lastPaid: 'course_med', updatedAt: Date.now() })));

// ---- settings, errors, admins ----
await seed();
await t('anyone reads the app settings', () => assertSucceeds(getDoc(doc(guest(), 'config/app'))));
await t('a student cannot change the settings', () => assertFails(setDoc(doc(student(), 'config/app'), { paywall: false })));
await seed(true, async (db) => { await setDoc(doc(db, 'roomsPub/r1'), { code: '123456', status: 'lobby' }); await setDoc(doc(db, 'rooms/r1'), { qs: [{ ans: 1 }] }); });
await t('a player sees a squad room', () => assertSucceeds(getDoc(doc(student(), 'roomsPub/r1'))));
await t('a guest does not see a squad room', () => assertFails(getDoc(doc(guest(), 'roomsPub/r1'))));
await seed(true, async (db) => { await setDoc(doc(db, 'challenges/c1'), { name: 'রাকিব', title: 'অধ্যায় ১', ok: 7, n: 10 }); });
await t('a guest sees a friend\'s challenge card', () => assertSucceeds(getDoc(doc(guest(), 'challenges/c1'))));
await t('nobody writes a challenge card', () => assertFails(setDoc(doc(student(), 'challenges/c2'), { ok: 10 })));
await t('nobody writes a squad room from the browser', () => assertFails(setDoc(doc(student(), 'roomsPub/r1'), { status: 'end' })));
await t('the answers of a squad room stay closed', () => assertFails(getDoc(doc(student(), 'rooms/r1'))));
await seed(true, async (db) => { await setDoc(doc(db, 'leaguePub/champ'), { hsc: { m: '2026-11', name: 'R' } }); await setDoc(doc(db, 'lg/2026-12_s1'), { n: 5 }); });
await t('a player sees the month\'s champion', () => assertSucceeds(getDoc(doc(student(), 'leaguePub/champ'))));
await t('nobody writes the champion from the browser', () => assertFails(setDoc(doc(student(), 'leaguePub/champ'), { hsc: { name: 'me' } })));
await t('a student cannot read a courier report', () => assertFails(getDoc(doc(student(), 'fraudCheck/1700000000'))));
await t('a student cannot write a courier report', () => assertFails(setDoc(doc(student(), 'fraudCheck/1700000000'), { t: 9, s: 9 })));
await t('the owner keeps a courier report', () => assertSucceeds(setDoc(doc(owner(), 'fraudCheck/1700000000'), { t: 9, s: 8, c: 1, at: 1 })));
await t('the league points stay closed', () => assertFails(getDoc(doc(student(), 'lg/2026-12_s1'))));
await seed(true, async (db) => { await setDoc(doc(db, 'characters/c1'), { name: 'X', published: true }); await setDoc(doc(db, 'characters/c2'), { name: 'Y', published: false }); await setDoc(doc(db, 'charArt/c1'), { imgs: [] }); });
await t('a player sees a published character and its pictures', async () => { await assertSucceeds(getDoc(doc(student(), 'characters/c1'))); await assertSucceeds(getDoc(doc(student(), 'charArt/c1'))); });
await t('a hidden character stays hidden', () => assertFails(getDoc(doc(student(), 'characters/c2'))));
await t('a student cannot make a character', () => assertFails(setDoc(doc(student(), 'characters/c3'), { name: 'Z', published: true })));
await t('a student cannot make himself admin', () => assertFails(setDoc(doc(student(), 'admins/rafi'), { role: 'owner' })));
await t('an app error can be reported', () => assertSucceeds(setDoc(doc(guest(), 'errors/e1'), { msg: 'x is not defined', at: 1 })));
await t('an oversized error report is refused', () => assertFails(setDoc(doc(guest(), 'errors/e2'), { msg: 'x'.repeat(700), at: 1 })));
await t('a student cannot read other students', () => assertFails(getDoc(doc(student(), 'users/nusrat'))));
await t('a student reads his own profile', () => assertSucceeds(getDoc(doc(student(), 'users/rafi'))));

// ---- online payment bonus on a guest order: exactly 2% off the price, only when paid online ----
const gOrder = (extra) => ({ name: 'Rafi', phone: '01712345678', district: 'Dhaka', address: 'House 1, Road 2, Savar', items: [{ id: 'hm1-bv', title: 'HM 1', qty: 1, price: 799 }],
  title: 'HM 1', qty: 1, subtotal: 799, delivery: 60, status: 'new', guest: true, src: 'hm-offer', code: 'OATEST12', ...extra });
await seed(false, async (db) => {
  await setDoc(doc(db, 'config/app'), { advOn: true, sslOn: true, onlineBonusPct: 2, deliveryFee: 60 });
  await setDoc(doc(db, 'products/hm1-bv'), { published: true, price: 799 });
});
// 799 + 60 = 859 -> 2% = 17.18 -> 17 off -> 842
await t('online order takes exactly 2% off', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/g1'), gOrder({ payment: 'advance', trx: 'ONLINE', payFrom: 'SSLCommerz', onlineOff: 17, total: 842 }))));
await t('a bigger online discount is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/g2'), gOrder({ payment: 'advance', trx: 'ONLINE', payFrom: 'SSLCommerz', onlineOff: 30, total: 829 }))));
await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'products/hm2-bv'), { published: true, price: 799 }); });
// two items (the full set with its course): 1598 + 60 = 1658 -> 2% = 33 off -> 1625; this hit the rules' work limit before
await t('online order of two items takes exactly 2% off', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/g24'), gOrder({ items: [{ id: 'hm1-bv', title: 'HM 1', qty: 1, price: 799 }, { id: 'hm2-bv', title: 'HM 2', qty: 1, price: 799 }], qty: 2, subtotal: 1598, payment: 'advance', trx: 'ONLINE', payFrom: 'SSLCommerz', onlineOff: 33, total: 1625 }))));
await t('online order of two items: a wrong discount is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/g25'), gOrder({ items: [{ id: 'hm1-bv', title: 'HM 1', qty: 1, price: 799 }, { id: 'hm2-bv', title: 'HM 2', qty: 1, price: 799 }], qty: 2, subtotal: 1598, payment: 'advance', trx: 'ONLINE', payFrom: 'SSLCommerz', onlineOff: 40, total: 1618 }))));
await t('cash on delivery gets no online discount', () => assertFails(setDoc(doc(guest(), 'guestOrders/g3'), gOrder({ payment: 'cod', onlineOff: 17, total: 842 }))));
await t('cash on delivery at full price still works', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/g4'), gOrder({ payment: 'cod', total: 859 }))));

// ---- the gift books of a Combined Book course: free, only together with buying the course, once ----
const giftOrder = (extra = {}) => ({ uid: 'rafi', status: 'new', payment: 'gift', name: 'Rafi', phone: '01712345678', district: 'Dhaka', address: 'House 1, Savar',
  items: [{ id: 'gift-hm1-bv', title: 'Gift', qty: 1, price: 0 }], subtotal: 0, delivery: 0, total: 0, ...extra });
const giftSeed = (owned) => seed(true, async (db) => {
  await setDoc(doc(db, 'config/app'), { deliveryFee: 60 });
  await setDoc(doc(db, 'courses/hm1-course'), { level: 'hsc', published: true, price: 2999, mrp: 0 });
  await setDoc(doc(db, 'products/gift-hm1-bv'), { published: true, price: 0, giftFor: 'hm1-course', hidden: true });
  await setDoc(doc(db, 'wallets/rafi'), { ...wallet0, paid: owned ? { 'course_hm1-course': 1 } : {} });
});
const buyWithGift = (db, order = giftOrder(), id = 'gift_hm1-course_rafi') => {
  const b = writeBatch(db);
  b.set(doc(db, 'wallets/rafi'), { ...wallet0, balance: 5000 - 2999, direct: 5000 - 2999, paid: { 'course_hm1-course': Date.now() }, lastPaid: 'course_hm1-course', updatedAt: Date.now() });
  b.set(doc(db, `orders/${id}`), order);
  return b.commit();
};
await giftSeed(false);
await t('buying the course makes its free gift order', () => assertSucceeds(buyWithGift(student())));
await giftSeed(false);
await t('a gift order alone, without buying, is refused', () => assertFails(setDoc(doc(student(), 'orders/gift_hm1-course_rafi'), giftOrder())));
await giftSeed(true);
await t('a student who had the course already gets no new gift', () => assertFails(setDoc(doc(student(), 'orders/gift_hm1-course_rafi'), giftOrder())));
await giftSeed(false);
await t('a gift order under another id is refused', () => assertFails(buyWithGift(student(), giftOrder(), 'gift_hm1-course_nusrat')));
await giftSeed(false);
await t('a gift order with a price is refused', () => assertFails(buyWithGift(student(), giftOrder({ total: 60 }))));
await giftSeed(false);
await t('a gift book in an ordinary order is refused', () => assertFails(setDoc(doc(student(), 'orders/o9'), giftOrder({ payment: 'cod', total: 60 }))));
await t('a gift book in a guest order is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/g9'), { name: 'Rafi', phone: '01712345678', district: 'Dhaka', address: 'Savar', items: [{ id: 'gift-hm1-bv', title: 'Gift', qty: 1, price: 0 }], title: 'Gift', qty: 1, subtotal: 0, delivery: 60, total: 60, status: 'new', guest: true, payment: 'cod', src: 'x', code: 'OATEST99' })));

// ---- cash on delivery: the course with its gift books, the books and the delivery free ----
const codGift = (extra = {}) => ({ name: 'Rafi', phone: '01712345678', district: 'Rajshahi', address: 'House 1', title: 'HM course', qty: 1, subtotal: 2999, delivery: 0, status: 'new', guest: true, src: 'hm-offer', code: 'OATEST55', payment: 'cod',
  items: [{ id: 'crs-hm1', title: 'Course', qty: 1, price: 2999 }, { id: 'gift-hm1-bv', title: 'Gift', qty: 1, price: 0 }], total: 2999, ...extra });
await seed(false, async (db) => {
  await setDoc(doc(db, 'config/app'), { deliveryFee: 60 });
  await setDoc(doc(db, 'products/crs-hm1'), { published: true, price: 2999, giftBooks: ['gift-hm1-bv', 'gift-hm1-ev'] });
  await setDoc(doc(db, 'products/crs-hm2'), { published: true, price: 2999, giftBooks: ['gift-hm2-bv'] });
  await setDoc(doc(db, 'products/gift-hm1-bv'), { published: true, price: 0, giftFor: 'hm1-course' });
});
await t('the course on cash on delivery takes its gift books, delivery free', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/gc1'), codGift())));
await t('a gift book after another course is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/gc2'), codGift({ items: [{ id: 'crs-hm2', title: 'C2', qty: 1, price: 2999 }, { id: 'gift-hm1-bv', title: 'Gift', qty: 1, price: 0 }] }))));
await t('the gift book cannot come first', () => assertFails(setDoc(doc(guest(), 'guestOrders/gc3'), codGift({ items: [{ id: 'gift-hm1-bv', title: 'Gift', qty: 1, price: 0 }, { id: 'crs-hm1', title: 'Course', qty: 1, price: 2999 }] }))));
await t('two of a gift book are refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/gc4'), codGift({ items: [{ id: 'crs-hm1', title: 'Course', qty: 1, price: 2999 }, { id: 'gift-hm1-bv', title: 'Gift', qty: 2, price: 0 }] }))));
await t('the course alone still pays the delivery', () => assertFails(setDoc(doc(guest(), 'guestOrders/gc5'), codGift({ items: [{ id: 'crs-hm1', title: 'Course', qty: 1, price: 2999 }] }))));

// ---- a checked number is written by the server only ----
await t('a student cannot mark their own number as checked', () => assertFails(setDoc(doc(student(), 'phoneOk/rafi'), { phone: '01700000001', at: 1 })));
await t('a student can read their own number check', () => assertSucceeds(getDoc(doc(student(), 'phoneOk/rafi'))));
await t('a student cannot read another student\'s number check', () => assertFails(getDoc(doc(other(), 'phoneOk/rafi'))));

// ---- exams marked on the server: no browser writes a mark, answers hidden while answering ----
await seed(false, async (db) => {
  await setDoc(doc(db, 'texams/ex1'), { tid: 'teach', to: ['rafi', 'nusrat'], showAns: true, minutes: 30 });
  await setDoc(doc(db, 'texamQs/ex1'), { mcq: [{ stem: 'q', opts: ['a', 'b'], ans: 1 }], cq: [] });
  await setDoc(doc(db, 'tsubs/ex1_nusrat'), { eid: 'ex1', tid: 'teach', uid: 'nusrat', score: 1, total: 1, status: 'done' });
  await setDoc(doc(db, 'events/ev1'), { published: true, startAt: 0, endAt: Date.now() + DAY, parts: 1 });
  await setDoc(doc(db, 'events/ev1/parts/0'), { json: '[]' });
  await setDoc(doc(db, 'wallets/rafi'), { joined: { ev1: 1 }, paid: {} });
});
await t('a student cannot read a teacher exam\'s answers before handing in', () => assertFails(getDoc(doc(student(), 'texamQs/ex1'))));
await t('after handing in, the answers open (teacher shows them)', () => assertSucceeds(getDoc(doc(other(), 'texamQs/ex1'))));
await t('a student cannot write their own teacher-exam marks', () => assertFails(setDoc(doc(student(), 'tsubs/ex1_rafi'), { eid: 'ex1', tid: 'teach', uid: 'rafi', score: 1, total: 1 })));
await t('a photo of the written script may still be added', () => assertSucceeds(setDoc(doc(student(), 'tsubs/ex1_rafi/pages/0_0'), { cq: 0, n: 0, img: 'x' })));
await t('a joined student cannot read a special exam\'s answers', () => assertFails(getDoc(doc(student(), 'events/ev1/parts/0'))));
await t('a student cannot write their own special-exam result', () => assertFails(setDoc(doc(student(), 'eventResults/ev1_rafi'), { name: 'R', score: 1, total: 1, ms: 1, ev: 'ev1', uid: 'rafi', at: 1 })));
await t('a student cannot write their own course merit-list mark', () => assertFails(setDoc(doc(student(), 'courseBoard/c1_l1_rafi'), { cid: 'c1', lid: 'l1', uid: 'rafi', s: 10, n: 10, secs: 5 })));
await t('owner still reads a special exam\'s questions', () => assertSucceeds(getDoc(doc(owner(), 'events/ev1/parts/0'))));

// ---- influencer partners' promo codes ----
const pOrder = (extra) => gOrder({ payment: 'cod', ...extra });
await seed(false, async (db) => {
  await setDoc(doc(db, 'config/app'), { advOn: true, sslOn: true, onlineBonusPct: 2, deliveryFee: 60 });
  await setDoc(doc(db, 'products/hm1-bv'), { published: true, price: 799 });
  await setDoc(doc(db, 'coupons/SAKIB'), { inf: 'inf1', kind: 'pct', value: 0, max: 0, min: 0, until: 0, active: true, pgift: 'Sticker' });
  await setDoc(doc(db, 'coupons/MIM5'), { inf: 'inf2', kind: 'pct', value: 5, max: 0, min: 0, until: 0, active: true, pgift: 'Sticker' });
  await setDoc(doc(db, 'coupons/OFFNOW'), { inf: 'inf3', kind: 'pct', value: 0, active: false, pgift: '' });
  await setDoc(doc(db, 'coupons/PLAIN'), { kind: 'pct', value: 10, active: true });
  await setDoc(doc(db, 'influencers/inf1'), { name: 'Sakib', code: 'SAKIB' });
  await setDoc(doc(db, 'products/hm2-bv'), { published: true, price: 899 });
  await setDoc(doc(db, 'coupons/SHIPALL'), { kind: 'pct', value: 0, active: true, ship: true, hm: true });
  await setDoc(doc(db, 'coupons/SHIP10'), { kind: 'pct', value: 10, active: true, ship: true, pids: ['hm1-bv'] });
  await setDoc(doc(db, 'coupons/ONLYHM2'), { kind: 'flat', value: 100, active: true, pids: ['hm2-bv'] });
  await setDoc(doc(db, 'coupons/SHIPHM2'), { kind: 'pct', value: 0, active: true, ship: true, pids: ['hm2-bv'] });
});
await t('promo code with a gift and no discount', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/i1'), pOrder({ total: 859, coupon: 'SAKIB', discount: 0, pgift: 'Sticker' }))));
await t('promo code: the video number is kept', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/iv1'), pOrder({ total: 859, coupon: 'SAKIB', discount: 0, pgift: 'Sticker', pv: 2 }))));
await t('a video number that is not a small number is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/iv2'), pOrder({ total: 859, coupon: 'SAKIB', discount: 0, pgift: 'Sticker', pv: 'x' }))));
await t('a video number without a code is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/iv3'), pOrder({ total: 859, pv: 2 }))));
await t('promo code: an order from our own ad is marked', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/ia1'), pOrder({ total: 859, coupon: 'SAKIB', discount: 0, oad: true }))));
await t('the ad mark is only yes, and only with a code', async () => { await assertFails(setDoc(doc(guest(), 'guestOrders/ia2'), pOrder({ total: 859, coupon: 'SAKIB', discount: 0, oad: 'no' }))); await assertFails(setDoc(doc(guest(), 'guestOrders/ia3'), pOrder({ total: 859, oad: true }))); });
await t('nobody reads the partners list or the applications from a browser', async () => { await assertFails(getDoc(doc(student(), 'influencerTop/2026-12'))); await assertFails(getDoc(doc(student(), 'influencerAsks/rafi'))); await assertFails(setDoc(doc(student(), 'influencerAsks/rafi'), { st: 'ok' })); });
await t('influencer link: an order without a code', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/ak1'), pOrder({ total: 859, aff: 'SAKIB', pv: 1 }))));
await t('influencer link: our ad with their video', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/ak2'), pOrder({ total: 859, aff: 'SAKIB', oad: true }))));
await t('influencer link: a code that is not an influencer’s is refused', async () => { await assertFails(setDoc(doc(guest(), 'guestOrders/ak3'), pOrder({ total: 859, aff: 'NOSUCH' }))); await assertFails(setDoc(doc(guest(), 'guestOrders/ak4'), pOrder({ total: 859, aff: 5 }))); });
await t('an order has one influencer: a code and another one’s link together are refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/ak5'), pOrder({ total: 820, coupon: 'MIM5', discount: 39, pgift: 'Sticker', aff: 'SAKIB' }))));
await t('promo code: another gift than the code gives is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/i2'), pOrder({ total: 859, coupon: 'SAKIB', discount: 0, pgift: 'Free book' }))));
await t('promo code: a made-up discount is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/i3'), pOrder({ total: 759, coupon: 'SAKIB', discount: 100 }))));
await t('promo code with 5% off and a gift', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/i4'), pOrder({ total: 820, coupon: 'MIM5', discount: 39, pgift: 'Sticker' }))));
await t('promo code with 5% off, paid online (2% on what is left)', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/i5'), pOrder({ payment: 'advance', trx: 'ONLINE', payFrom: 'SSLCommerz', coupon: 'MIM5', discount: 39, onlineOff: 16, total: 804, pgift: 'Sticker' }))));
await t('a closed promo code is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/i6'), pOrder({ total: 859, coupon: 'OFFNOW', discount: 0 }))));
await t('an ordinary coupon with no discount is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/i7'), pOrder({ total: 859, coupon: 'PLAIN', discount: 0 }))));
await t('a gift without a code is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/i8'), pOrder({ total: 859, pgift: 'Sticker' }))));
await t('nobody reads a partner\'s record from a browser', () => assertFails(getDoc(doc(env.authenticatedContext('inf1').firestore(), 'influencers/inf1'))));
await t('basic coupon: free delivery only', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/s1'), pOrder({ delivery: 0, total: 799, coupon: 'SHIPALL', discount: 0 }))));
await t('basic coupon: free delivery still charged is refused', () => assertFails(setDoc(doc(guest(), 'guestOrders/s2'), pOrder({ delivery: 60, total: 859, coupon: 'SHIPALL', discount: 0 }))));
await t('basic coupon: 10% on its product and free delivery', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/s3'), pOrder({ delivery: 0, total: 720, coupon: 'SHIP10', discount: 79 }))));
await t('basic coupon: no discount when its product is not in the order', () => assertFails(setDoc(doc(guest(), 'guestOrders/s4'), pOrder({ total: 759, coupon: 'ONLYHM2', discount: 100 }))));
await t('basic coupon: the discount with its product in the order', () => assertSucceeds(setDoc(doc(guest(), 'guestOrders/s5'), pOrder({ ...{ items: [{ id: 'hm1-bv', title: 'HM 1', qty: 1, price: 799 }, { id: 'hm2-bv', title: 'HM 2', qty: 1, price: 899 }], qty: 2, subtotal: 1698 }, total: 1658, coupon: 'ONLYHM2', discount: 100 }))));
await t('basic coupon: no free delivery without its product', () => assertFails(setDoc(doc(guest(), 'guestOrders/s6'), pOrder({ delivery: 0, total: 799, coupon: 'SHIPHM2', discount: 0 }))));
await t('a student cannot make a promo code', () => assertFails(setDoc(doc(student(), 'coupons/MINE'), { inf: 'rafi', kind: 'pct', value: 50, active: true })));

// the /hm call list: a visitor who pressed confirm but stopped is kept with the reason
await seed();
await t('a visitor leaves a number with why the order stopped', () => assertSucceeds(setDoc(doc(guest(), 'leads/01700000001'), { ...{ name: 'Test Student', phone: '01700000001', title: 'সেট', value: 2499, src: 'hm-offer', at: 1 }, stuck: 'agree' })));
await t('the reason is only one of the known ones', () => assertFails(setDoc(doc(guest(), 'leads/01700000001'), { ...{ name: 'Test Student', phone: '01700000001', title: 'সেট', value: 2499, src: 'hm-offer', at: 1 }, stuck: 'anything long and made up' })));
await t('a number without a name is kept too', () => assertSucceeds(setDoc(doc(guest(), 'leads/01700000001'), { name: '', phone: '01700000001', title: 'সেট', value: 2499, src: 'hm-offer', at: 1 })));
await t('the name or address left out is a known reason', () => assertSucceeds(setDoc(doc(guest(), 'leads/01700000001'), { name: 'Test Student', phone: '01700000001', title: 'সেট', value: 2499, src: 'hm-offer', at: 1, stuck: 'form' })));
await t('a visitor still cannot read the call list', () => assertFails(getDoc(doc(guest(), 'leads/01700000001'))));

// ---- a course bought in the app: its second buyer, an influencer's code on it, and the note of the sale ----
const cSeed = (tx = null) => seed(true, async (db) => {
  await setDoc(doc(db, 'courses/med'), { level: 'admission', published: true, price: 3999, mrp: 4999 });
  await setDoc(doc(db, 'wallets/rafi'), wallet0);
  await setDoc(doc(db, 'coupons/SAKIB'), { inf: 'inf1', kind: 'pct', value: 0, active: true });
  await setDoc(doc(db, 'coupons/MIM5'), { inf: 'inf2', kind: 'pct', value: 5, active: true });
  await setDoc(doc(db, 'coupons/SHOP5'), { kind: 'pct', value: 5, active: true });
  await setDoc(doc(db, 'walletTx/pay_course_med_nusrat'), { uid: 'nusrat', amount: -3999, kind: 'pay', ref: 'course_med', at: Date.now() });
  if (tx) await setDoc(doc(db, 'walletTx/pay_course_med_rafi'), { uid: 'rafi', amount: -3999, kind: 'pay', ref: 'course_med', at: tx });
});
const buyC = (spent, code) => setDoc(doc(student(), 'wallets/rafi'), { ...wallet0, balance: 5000 - spent, direct: 5000 - spent, paid: { course_med: Date.now() }, lastPaid: 'course_med', lastCoupon: code, updatedAt: Date.now() });
await cSeed();
await t('a course’s second buyer gets a payment record of their own', () => assertSucceeds(setDoc(doc(student(), 'walletTx/pay_course_med_rafi'), { uid: 'rafi', amount: -3999, kind: 'pay', ref: 'course_med', at: Date.now() })));
await t('an influencer’s 5% code on a course', () => assertSucceeds(buyC(3800, 'MIM5')));
await cSeed(); await t('an influencer’s code gives a course no more than its own discount', () => assertFails(buyC(3700, 'MIM5')));
await t('the shop’s coupon does not work on a course', () => assertFails(buyC(3800, 'SHOP5')));
await t('an influencer’s code with no discount: the full price', () => assertSucceeds(buyC(3999, 'SAKIB')));
const sale = (o = {}) => ({ uid: 'rafi', name: 'Rafi', cid: 'med', ref: 'course_med', title: 'Medical', aff: 'SAKIB', by: 'link', price: 3999, createdAt: Date.now(), ...o });
const note = (o, id = 'affSales/course_med_rafi') => setDoc(doc(student(), id), sale(o));
await cSeed(Date.now());
await t('course sale: a wrong price, code, buyer or course is refused', async () => { await assertFails(note({ price: 39990 })); await assertFails(note({ aff: 'SHOP5' })); await assertFails(note({ uid: 'nusrat' })); await assertFails(note({ ref: 'course_x' }, 'affSales/course_x_rafi')); await assertFails(note({ createdAt: Date.now() - DAY })); });
await t('course sale: noted once, right after the payment', async () => { await assertSucceeds(note({})); await assertFails(note({ aff: 'MIM5' })); });
await t('course sale: a student cannot read the list', () => assertFails(getDoc(doc(student(), 'affSales/course_med_rafi'))));
await cSeed(Date.now() - DAY); await t('course sale: not for an old payment', () => assertFails(note({})));
await env.cleanup();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
