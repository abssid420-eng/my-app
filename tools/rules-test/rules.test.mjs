// Checks firestore.rules with made-up people before the rules go live.
// Run (needs Java + firebase CLI):  cd tools/rules-test && npm install && npm test
// It starts a local Firestore emulator (nothing touches the real database), tries what a student, a
// stranger and the owner may and may not do, and fails the deploy if any answer is wrong.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-orbit',
  firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
});
const DAY = 86400000;
const bdDay = (ms = Date.now()) => Math.floor((ms + 6 * 3600000) / DAY);
const today = bdDay();

let failed = 0, passed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '-', (e && e.message || e).toString().split('\n')[0]); }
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

// ---- settings, errors, admins ----
await seed();
await t('anyone reads the app settings', () => assertSucceeds(getDoc(doc(guest(), 'config/app'))));
await t('a student cannot change the settings', () => assertFails(setDoc(doc(student(), 'config/app'), { paywall: false })));
await t('a student cannot make himself admin', () => assertFails(setDoc(doc(student(), 'admins/rafi'), { role: 'owner' })));
await t('an app error can be reported', () => assertSucceeds(setDoc(doc(guest(), 'errors/e1'), { msg: 'x is not defined', at: 1 })));
await t('an oversized error report is refused', () => assertFails(setDoc(doc(guest(), 'errors/e2'), { msg: 'x'.repeat(700), at: 1 })));
await t('a student cannot read other students', () => assertFails(getDoc(doc(student(), 'users/nusrat'))));
await t('a student reads his own profile', () => assertSucceeds(getDoc(doc(student(), 'users/rafi'))));

await env.cleanup();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
