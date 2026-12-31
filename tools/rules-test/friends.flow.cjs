// The friends' whole flow on the Firestore EMULATOR (never the live database), with three made-up students:
//   cd tools/rules-test && firebase emulators:exec --only firestore --project demo-orbit "node friends.flow.cjs"
const assert = require('assert');
const path = require('path');
const fn = (m) => require(path.join(__dirname, '../../functions/node_modules', m));
if (!process.env.FIRESTORE_EMULATOR_HOST) { console.error('Run this inside the emulator (see the top of the file).'); process.exit(1); }
const admin = fn('firebase-admin');
admin.initializeApp({ projectId: 'demo-orbit' });
const db = admin.firestore();
const { friendRules: F } = require('../../functions/friends');
const { leagueRules: L } = require('../../functions/league');

const users = {
  A: { name: 'রাকিব হাসান', college: 'ঢাকা কলেজ', district: 'ঢাকা', level: 'hsc' },
  B: { name: 'সামিয়া আক্তার', college: 'ঢাকা কলেজ ', district: 'ঢাকা', level: 'hsc' },
  C: { name: 'Mujahid Islam', college: 'নটর ডেম কলেজ', district: 'ঢাকা', level: 'hsc' },
};
const uid = (k) => `user${k}000001`;
const ctx = (k) => ({ user: users[k], look: async () => ({}) });
const act = (k, d) => F.act(db, uid(k), d, ctx(k));
const notesTo = async (k) => (await db.collection('notes').where('to', '==', uid(k)).get()).docs.map((x) => x.data());
const fails = async (p, en) => { try { await p; } catch (e) { assert.ok(e.details && e.details.en, 'an English message'); if (en) assert.match(e.details.en, en); return e; } throw new Error('should have failed'); };
let n = 0;
const step = async (name, f) => { await f(); n += 1; console.log(`  ✓ ${name}`); };

(async () => {
  for (const k of Object.keys(users)) await db.doc(`users/${uid(k)}`).set(users[k]);
  await db.doc('phones/01712345678').set({ uid: uid('B') });

  await step('opening the page puts each student in the directory', async () => {
    await act('A', { do: 'frHome' });
    await act('C', { do: 'frHome' });
    const h = await act('B', { do: 'frHome' });
    assert.ok((await db.doc(`dir/${uid('A')}`).get()).exists);
    const a = h.suggest.find((x) => x.uid === uid('A'));
    assert.ok(a, 'a classmate is suggested');
    assert.strictEqual(a.why, 'col', 'because of the same college (typed with a space)');
    const c = h.suggest.find((x) => x.uid === uid('C'));
    assert.strictEqual(c && c.why, 'dist', 'the same district');
  });

  await step('search by a part of the name, in Bangla and English', async () => {
    const r = await act('A', { do: 'frSearch', q: 'সামিয়া' });
    assert.deepStrictEqual(r.list.map((x) => x.uid), [uid('B')]);
    const r2 = await act('A', { do: 'frSearch', q: 'mujahid' });
    assert.deepStrictEqual(r2.list.map((x) => x.uid), [uid('C')]);
  });

  await step('search by the number in any shape; the number is never sent back', async () => {
    const r = await act('A', { do: 'frSearch', q: '+880 1712-345678' });
    assert.strictEqual(r.byPhone, true);
    assert.deepStrictEqual(r.list.map((x) => x.uid), [uid('B')]);
    assert.ok(!JSON.stringify(r).includes('1712345678'), 'no number in the answer');
  });

  await step('a student who turns number search off is not found by number', async () => {
    await act('B', { do: 'frPrivacy', noPhone: true });
    const r = await act('A', { do: 'frSearch', q: '01712345678' });
    assert.strictEqual(r.list.length, 0);
    await act('B', { do: 'frPrivacy', noPhone: false });
  });

  await step('a request, a notification in both languages, then accepted', async () => {
    const r = await act('A', { do: 'frAsk', to: uid('B') });
    assert.strictEqual(r.done, 'ask');
    const nb = await notesTo('B');
    assert.ok(nb.some((x) => /বন্ধু হতে চায়/.test(x.title) && x.en && /wants to be your friend/.test(x.en.title)));
    const hb = await act('B', { do: 'frHome' });
    assert.deepStrictEqual(hb.inn.map((x) => x.uid), [uid('A')]);
    await act('B', { do: 'frYes', from: uid('A') });
    const ha = await act('A', { do: 'frHome' });
    assert.deepStrictEqual(ha.friends.map((x) => x.uid), [uid('B')]);
    assert.strictEqual(ha.out.length, 0);
    assert.ok((await notesTo('A')).some((x) => x.en && /accepted your request/.test(x.en.title)));
  });

  await step('asking someone who asked first makes friends at once', async () => {
    await act('C', { do: 'frAsk', to: uid('B') });
    const r = await act('B', { do: 'frAsk', to: uid('C') });
    assert.strictEqual(r.done, 'accept');
    assert.ok((await act('C', { do: 'frHome' })).friends.some((x) => x.uid === uid('B')));
  });

  await step('a friend of a friend is suggested with the number in common', async () => {
    const h = await act('A', { do: 'frHome' });
    const c = h.suggest.find((x) => x.uid === uid('C'));
    assert.ok(c, 'C is suggested to A');
    assert.strictEqual(c.mutual, 1);
  });

  await step('a nudge once a day', async () => {
    await act('A', { do: 'frPoke', to: uid('B'), k: 0 });
    assert.ok((await notesTo('B')).some((x) => /চলো আজ একসাথে পড়ি/.test(x.title) && /study together/.test(x.en.title)));
    await fails(act('A', { do: 'frPoke', to: uid('B'), k: 1 }), /already nudged/);
    await fails(act('A', { do: 'frPoke', to: uid('C'), k: 1 }), /only nudge a friend/);
  });

  await step('the friends\' league: this week and this month, from the RP of any game', async () => {
    await L.add(db, uid('A'), users.A.name, 'hsc', 30);
    await L.add(db, uid('B'), users.B.name, 'hsc', 50);
    const h = await act('A', { do: 'frHome' });
    assert.strictEqual(h.me.wk, 30);
    const b = h.friends.find((x) => x.uid === uid('B'));
    assert.strictEqual(b.wk, 50);
    assert.strictEqual(b.mo, 50);
  });

  await step('the report card: the place in the country and among friends', async () => {
    const r = await L.report(db, uid('A'), 'hsc', users.A.name);
    assert.strictEqual(r.now.n, 30);
    assert.strictEqual(r.now.place, 2);
    assert.strictEqual(r.now.exact, true);
    assert.deepStrictEqual(r.now.friends, { place: 2, of: 2 });
    assert.strictEqual(r.now.dist.place, 2);
    assert.strictEqual(r.now.col.place, 1, 'Dhaka College (A and B together) is first');
  });

  await step('a played 1v1 counts in the score between two friends', async () => {
    await F.played(db, uid('A'), 'রাকিব', uid('B'), 'সামিয়া', 'l'); // B lost: A won
    await F.played(db, uid('A'), 'রাকিব', uid('B'), 'সামিয়া', 'w');
    await F.played(db, uid('A'), 'রাকিব', uid('B'), 'সামিয়া', 'l');
    const a = (await act('A', { do: 'frHome' })).friends.find((x) => x.uid === uid('B'));
    assert.deepStrictEqual({ w: a.h2h.w || 0, l: a.h2h.l || 0 }, { w: 2, l: 1 });
    const b = (await act('B', { do: 'frHome' })).friends.find((x) => x.uid === uid('A'));
    assert.deepStrictEqual({ w: b.h2h.w || 0, l: b.h2h.l || 0 }, { w: 1, l: 2 });
  });

  await step('a challenge sent to a friend opens the match from the notification', async () => {
    await db.doc('battles/battle00001').set({ by: uid('A'), kind: 'friend', title: 'ভেক্টর', players: { [uid('A')]: { name: 'রাকিব' } } });
    await act('A', { do: 'frSend', to: uid('B'), id: 'battle00001' });
    assert.ok((await notesTo('B')).some((x) => x.link === '#/battle/join/battle00001' && /has challenged you/.test(x.en.title)));
    await fails(act('A', { do: 'frSend', to: uid('C'), id: 'battle00001' }));
  });

  await step('calling a friend into a squad room', async () => {
    await db.doc('roomCodes/123456').set({ id: 'room00001', at: Date.now() });
    await db.doc('rooms/room00001').set({ code: '123456', status: 'lobby', size: 3, title: '', players: { [uid('A')]: {} } });
    await act('A', { do: 'frRoom', to: uid('B'), code: '123456' });
    assert.ok((await notesTo('B')).some((x) => x.link === '#/battle/squad/c123456'));
  });

  await step('a friend link makes friends at once, and tells the owner', async () => {
    const { code } = await act('A', { do: 'frCode' });
    assert.match(code, /^[A-Z0-9]{6}$/);
    assert.strictEqual((await act('A', { do: 'frCode' })).code, code, 'the same code each time');
    const r = await act('C', { do: 'frLink', code });
    assert.strictEqual(r.done, 'new');
    assert.ok((await act('A', { do: 'frHome' })).friends.some((x) => x.uid === uid('C')));
    assert.ok((await notesTo('A')).some((x) => x.en && /through your link/.test(x.en.title)));
    assert.strictEqual((await act('C', { do: 'frLink', code })).done, 'friends');
  });

  await step('block: the friendship ends and no request can come', async () => {
    await act('C', { do: 'frBlock', uid: uid('A'), on: true });
    assert.ok(!(await act('A', { do: 'frHome' })).friends.some((x) => x.uid === uid('C')));
    await fails(act('A', { do: 'frAsk', to: uid('C') }), /cannot send a friend request/);
    assert.strictEqual((await act('C', { do: 'frHome' })).blocked[0].uid, uid('A'));
    await act('C', { do: 'frBlock', uid: uid('A'), on: false });
    assert.strictEqual((await act('A', { do: 'frAsk', to: uid('C') })).done, 'ask');
  });

  await step('unfriend from either side', async () => {
    await act('B', { do: 'frDrop', uid: uid('A') });
    assert.ok(!(await act('A', { do: 'frHome' })).friends.some((x) => x.uid === uid('B')));
  });

  await step('no more than 40 searches a day', async () => {
    await db.doc(`fr/${uid('C')}`).set({ sd: require('../../functions/xp').dayOf(Date.now()), sn: 40 }, { merge: true });
    await fails(act('C', { do: 'frSearch', q: 'রাকিব' }), /searched many times/);
  });

  console.log(`friends flow: ${n} passed`);
  process.exit(0);
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
