// Inside the Play Store app (a Trusted Web Activity that opens /?app=twa) nothing digital is sold:
// Google Play's payments rule allows only its own billing for courses, plans, gems, classes and
// wallet money. Things bought elsewhere still open in the app; books (physical) can still be bought.
// sessionStorage, not localStorage: the app shares Chrome's storage, and the same site opened in
// Chrome itself must keep every button.
const KEY = 'orbit_twa';
try {
  if (/[?&]app=twa\b/.test(location.search) || String(document.referrer).startsWith('android-app://com.orbitacademy.app')) sessionStorage.setItem(KEY, '1');
} catch { /* storage blocked */ }

export const inApp = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
export const APP_NO = 'অ্যাপ থেকে এটা কেনা যায় না।';
export const appNote = () => `<p class="play-note">${APP_NO}</p>`;

if (inApp()) document.documentElement.classList.add('in-play');
