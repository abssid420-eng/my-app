// Meta (Facebook) Pixel: loaded only when the owner has entered a Pixel ID in the admin panel
// (one for the whole site, and/or one for a single product landing page).
// Standard shop events so Facebook ads can be measured and optimised for sales:
// PageView (every page), ViewContent (a book/course page), AddToCart, InitiateCheckout (cart),
// Purchase (order placed / course bought), CompleteRegistration (new account).
// No names, phone numbers or emails are sent — only product ids, names, amounts and counts.
let ready = false;
const ids = new Set();

export function initPixel(pixelId) {
  pixelId = String(pixelId || '').trim();
  if (!/^\d{6,20}$/.test(pixelId) || ids.has(pixelId)) return;
  if (!ready) {
    /* Meta's standard base code */
    (function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  }
  window.fbq('init', pixelId);
  ids.add(pixelId);
  import('./analytics.js').then((a) => a.pixelSent()).catch(() => {});
  ready = true;
  lastPage = '';
  pageView();
}
export const pixelOn = () => ready;
const send = (ev, data) => { try { if (ready && window.fbq) window.fbq('track', ev, data || {}); } catch { /* never break the page */ } };
let lastPage = '';
export function pageView() { const h = location.pathname + location.hash; if (h === lastPage) return; lastPage = h; send('PageView'); }

const item = (p, qty = 1) => ({ id: p.id, quantity: qty, item_price: p.price });
export const viewProduct = (p, kind = 'product') => { if (!p.demo) send('ViewContent', { content_ids: [p.id], content_name: p.title, content_type: kind, contents: [item(p)], value: p.price || 0, currency: 'BDT' }); };
export const addToCart = (p, qty) => { if (!p.demo) send('AddToCart', { content_ids: [p.id], content_name: p.title, content_type: 'product', contents: [item(p, qty)], value: (p.price || 0) * qty, currency: 'BDT' }); };
export const checkout = (lines, value) => send('InitiateCheckout', { content_ids: lines.map((x) => x.id), contents: lines.map((x) => ({ id: x.id, quantity: x.qty, item_price: x.price })), num_items: lines.reduce((a, x) => a + x.qty, 0), value, currency: 'BDT' });
export const purchase = (lines, value, kind = 'product') => send('Purchase', { content_ids: lines.map((x) => x.id), content_type: kind, contents: lines.map((x) => ({ id: x.id, quantity: x.qty || 1, item_price: x.price })), num_items: lines.reduce((a, x) => a + (x.qty || 1), 0), value, currency: 'BDT' });
export const registered = () => send('CompleteRegistration', { status: true });
