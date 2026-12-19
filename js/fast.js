// A new visitor's home page, drawn before the rest of the app has arrived: its data comes in one request
// (/start.json, made ready by the server and kept on the CDN), and only the few files the page itself
// needs are loaded first. app.js takes the page over when it is ready, without drawing it again.
import { renderLanding } from './landing.js';
import { courseCard } from './course-card.js';

const home = () => !location.hash.replace(/^#\/?/, '').split('?')[0];

(async () => {
  if (!window.__start || !home()) return;
  const d = await window.__start;
  // the app got there first, or the visitor has already gone elsewhere
  if (!d || window.__orbitApp || !home()) return;
  const $ = (id) => document.getElementById(id);
  document.body.classList.add('browse');
  $('loginBtn').classList.remove('hidden');
  $('topnav').classList.remove('hidden');
  window.__startSettings = d.settings || {};
  await renderLanding({ root: $('root'), go: (h) => { location.hash = h; }, settings: d.settings || {}, courseCard, data: d });
})().catch((e) => console.warn('fast home', e));
