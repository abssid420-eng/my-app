// Push notifications: the phone shows a notice even when the app is closed. The phone's address
// (an FCM token) is saved by a server function; every new note is then pushed to it (functions/index.js).
const VAPID = 'BJohy_Cfnz3fdYbWjZ7NaHx_G8tYO0zwgBZJi8mzfDr6Z4Dt5MfQa0E3Sw6EqwOGac4icGpSCI9vbOcBrv_XXyM';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushOn = (uid) => pushSupported() && Notification.permission === 'granted' && localStorage.getItem('orbit_push_uid') === uid;

// save this phone for this account; asks for permission only when `ask` is true (from a button)
export async function enablePush(S, uid, ask = false) {
  if (!pushSupported() || S.mode !== 'firebase') return false;
  if (Notification.permission === 'default' && ask) await Notification.requestPermission();
  if (Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.ready;
  await S.savePushToken(VAPID, reg);
  localStorage.setItem('orbit_push_uid', uid);
  return true;
}
// a card on the home page, until notifications are on or the student says no
export function pushCard(el, S, uid, { ic, toast }) {
  if (!el || S.mode !== 'firebase' || !pushSupported() || pushOn(uid) || Notification.permission === 'denied' || localStorage.getItem(`orbit_push_no_${uid}`)) return;
  el.innerHTML = `<div class="card push-card">${ic('bell')}<span class="grow"><b>নোটিফিকেশন চালু করো</b><small>পড়ার রিমাইন্ডার, রিচার্জ আর নতুন খবর ফোনে পাবে</small></span>
    <button type="button" class="btn small" data-on>চালু করো</button><button type="button" class="linkbtn small" data-no>পরে</button></div>`;
  el.querySelector('[data-no]').onclick = () => { localStorage.setItem(`orbit_push_no_${uid}`, '1'); el.innerHTML = ''; };
  el.querySelector('[data-on]').onclick = async () => {
    try {
      if (await enablePush(S, uid, true)) { el.innerHTML = ''; toast('নোটিফিকেশন চালু হয়েছে', 'ok'); } else toast('ফোনের সেটিংস থেকে অনুমতি দাও', 'bad');
    } catch (e) { toast(e.message, 'bad'); }
  };
}
