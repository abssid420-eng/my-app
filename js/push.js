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