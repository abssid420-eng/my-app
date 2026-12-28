// Meta (Facebook) Pixel: loaded only when the owner has entered a Pixel ID in the admin panel
// (one for the whole site, and/or one for a single landing page).
// Events (Meta's standard names, so ads can optimise for them):
//   PageView, ViewContent (book/course/landing page), Search, AddToCart, AddToWishlist (price alert),
//   InitiateCheckout, AddPaymentInfo (advance payment chosen), Purchase (with value in BDT),
//   Lead (bulk request, "tell me when it is back"), Contact (WhatsApp/Messenger), CompleteRegistration.
// Every event carries an eventID (ready for the Conversions API later, which needs a server).
// Advanced matching (owner's choice, off unless turned on): the buyer's phone/name/district go to the
// Pixel, which hashes them in the browser before sending — Facebook then matches more buyers to ads.
let ready = false;
let am = false;
const ids = new Set();
let lastUser = null;

const LOGK = 'orbit_px_log';
function log(ev, data) {
  try {
    const l = JSON.parse(localStorage.getItem(LOGK) || '[]');
    l.unshift({ ev, at: Date.now(), v: data && data.value, id: data && (data.content_ids || [])[0], page: location.hash || '#/' });
    localStorage.setItem(LOGK, JSON.stringify(l.slice(0, 40)));
  } catch { /* full storage: no log */ }
}
export const pxLog = () => { try { return JSON.parse(localStorage.getItem(LOGK) || '[]'); } catch { return []; } };

export function initPixel(pixelId, opts = {}) {
  if (opts.am !== undefined) am = !!opts.am;
  pixelId = String(pixelId || '').trim();
  if (!/^\d{6,20}$/.test(pixelId) || ids.has(pixelId)) return;
  if (!ready) {
    /* Meta's standard base code */
    (function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      // its 200 KB file waits until the page itself is up (events wait in the queue meanwhile)
      const add = () => setTimeout(() => { t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }, opts.now ? 0 : 1500);
      if (opts.now || b.readyState === 'complete') add(); else f.addEventListener('load', add, { once: true });
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  }
  window.fbq('init', pixelId, am && lastUser ? lastUser : {});
  ids.add(pixelId);
  ready = true;
  lastPage = '';
  pageView();
  import('./analytics.js').then((a) => a.pixelSent()).catch(() => {});
}
export const pixelOn = () => ready;
export const pixelIds = () => [...ids];

// advanced matching: who is buying (the Pixel hashes these before they leave the browser)
export function setUser({ phone, name, district, uid } = {}) {
  if (!am) return;
  const d = {};
  const ph = String(phone || '').replace(/\D/g, '').replace(/^0/, '880').replace(/^8800/, '880');
  if (ph.length >= 12) d.ph = ph;
  const parts = String(name || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (parts[0]) d.fn = parts[0];
  if (parts.length > 1) d.ln = parts[parts.length - 1];
  if (district) d.ct = String(district).trim().toLowerCase().replace(/\s+/g, '');
  d.country = 'bd';
  if (uid) d.external_id = uid;
  lastUser = d;
  try { if (ready && window.fbq) for (const id of ids) window.fbq('init', id, d); } catch { /* ignore */ }
}

const eid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const send = (ev, data) => {
  log(ev, data);
  try { if (ready && window.fbq) window.fbq('track', ev, data || {}, { eventID: eid() }); } catch { /* never break the page */ }
  // the Higher Math offer's report counts what reached the Pixel from its page
  if (ready && (location.hash.startsWith('#/hm') || location.pathname.startsWith('/hm'))) import('./analytics.js').then((a) => a.hit(`hmpx_${ev}`, { always: ev === 'Purchase' })).catch(() => {});
};
let lastPage = '';
export function pageView() { const h = location.pathname + location.hash; if (h === lastPage) return; lastPage = h; send('PageView'); }

const item = (p, qty = 1) => ({ id: p.id, quantity: qty, item_price: p.price });
export const viewProduct = (p, kind = 'product') => { if (!p.demo) send('ViewContent', { content_ids: [p.id], content_name: p.title, content_type: kind, content_category: p.subject || p.type || '', contents: [item(p)], value: p.price || 0, currency: 'BDT' }); };
export const addToCart = (p, qty) => { if (!p.demo) send('AddToCart', { content_ids: [p.id], content_name: p.title, content_type: 'product', contents: [item(p, qty)], value: (p.price || 0) * qty, currency: 'BDT' }); };
export const wishlist = (p) => { if (!p.demo) send('AddToWishlist', { content_ids: [p.id], content_name: p.title, value: p.price || 0, currency: 'BDT' }); };
export const checkout = (lines, value) => send('InitiateCheckout', { content_ids: lines.map((x) => x.id), contents: lines.map((x) => ({ id: x.id, quantity: x.qty, item_price: x.price })), num_items: lines.reduce((a, x) => a + x.qty, 0), value, currency: 'BDT' });
export const payInfo = (value) => send('AddPaymentInfo', { value, currency: 'BDT' });
export const purchase = (lines, value, kind = 'product') => send('Purchase', { content_ids: lines.map((x) => x.id), content_type: kind, contents: lines.map((x) => ({ id: x.id, quantity: x.qty || 1, item_price: x.price })), num_items: lines.reduce((a, x) => a + (x.qty || 1), 0), value, currency: 'BDT' });
export const search = (q) => { if (String(q || '').trim().length >= 3) send('Search', { search_string: String(q).trim().slice(0, 60) }); };
export const lead = (kind, value = 0) => send('Lead', { content_name: kind, value, currency: 'BDT' });
export const contact = (via) => send('Contact', { content_name: via });
export const registered = () => send('CompleteRegistration', { status: true });
