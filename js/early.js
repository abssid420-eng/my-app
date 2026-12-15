// Runs before the app: the browser offers "install" only once, often before the app has loaded,
// so the offer is kept here. Also handles the link that brings a visitor out of Facebook's browser.
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__install = e; window.dispatchEvent(new Event('orbit-install')); });
window.addEventListener('appinstalled', function () { window.__install = null; });
if (/[?&]go=app\b/.test(location.search) && !location.hash) location.replace(location.pathname + location.search + '#/app');
