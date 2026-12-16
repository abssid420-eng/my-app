// Throw-away test accounts: write "demo" as the name on the sign-up form. A brand-new student
// account opens with no password to type, and it is deleted after 20 minutes (or as soon as the
// next one is made). The sign-in of each one is kept only in this browser, so this browser can delete it.
export const TEST_DOMAIN = '@demo.orbitacademyonline.com';
export const TEST_TTL = 20 * 60000;
const KEY = 'orbit_test_accts';
let busy = false;

export const isTestName = (name) => /^(demo|ডেমো)$/i.test(String(name || '').trim());
export const isTestUser = (u) => !!u && String(u.email || '').endsWith(TEST_DOMAIN);

const list = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const keep = (items) => localStorage.setItem(KEY, JSON.stringify(items));

async function remove(S, item) {
  if (await S.removeTestAccount(item.email, item.pw)) keep(list().filter((x) => x.email !== item.email));
}
// delete every old test account of this browser, except the one that is logged in now
export async function sweep(S, user) {
  if (busy) return;
  busy = true;
  try { for (const item of list()) if (!user || item.email !== user.email) await remove(S, item); } finally { busy = false; }
}

export async function createTest(S) {
  await sweep(S, null);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const item = { email: 'demo-' + id + TEST_DOMAIN, pw: 'Demo-' + Math.random().toString(36).slice(2, 12), at: Date.now() };
  busy = true; // the sweep that runs on login must not touch the one being made
  try {
    keep([...list(), item]);
    await S.signUp('ডেমো ছাত্র', item.email, item.pw);
  } finally { busy = false; }
}

export const timeLeft = (user) => {
  const item = list().find((x) => x.email === user.email);
  return item ? item.at + TEST_TTL - Date.now() : 0;
};

// log out and delete the test account that is open now
export async function endTest(S, user) {
  const item = list().find((x) => x.email === user.email);
  await S.signOut();
  if (item) await remove(S, item);
}

// a small bar with the time left and a button to delete it at once
let timer = null;
export function watchTest(S, user, onEnd) {
  stopWatch();
  if (!isTestUser(user)) return;
  const bar = document.createElement('div');
  bar.className = 'test-bar';
  bar.innerHTML = '<span></span><button type="button">এখনই মুছো</button>';
  document.body.appendChild(bar);
  let done = false;
  const finish = () => { if (done) return; done = true; stopWatch(); onEnd(); };
  bar.querySelector('button').onclick = finish;
  const tick = () => {
    const left = timeLeft(user);
    if (left <= 0) return finish();
    bar.querySelector('span').textContent = 'ডেমো অ্যাকাউন্ট · ' + Math.ceil(left / 60000).toLocaleString('bn-BD') + ' মিনিট পর মুছে যাবে';
  };
  timer = setInterval(tick, 5000);
  tick();
}
export function stopWatch() {
  clearInterval(timer);
  document.querySelector('.test-bar')?.remove();
}
