// Orders that were started but not finished: once a right mobile number is on the order form, it is
// kept (leads/{number}) with whatever else is filled in, so the shop can call. An order from that
// number clears it from the list by itself.
import { normalizePhone } from './phone.js';

// a lead that could not be saved (no internet, the page closed first) waits here and is sent on the next visit
const PEND = 'orbit_lead_wait';
const keep = (data) => { try { localStorage.setItem(PEND, JSON.stringify(data)); } catch { /* private mode */ } };
const drop = (phone) => { try { const w = JSON.parse(localStorage.getItem(PEND) || 'null'); if (!w || w.phone === phone) localStorage.removeItem(PEND); } catch { /* private mode */ } };
// the write itself (a full write, so marks left on an old entry never block it); tried again a few
// times, and kept in the browser until it goes through
export function sendLead(S, data, tries = 3) {
  keep(data);
  const go = (n) => S.setOne('leads', data.phone, data, false).then(() => drop(data.phone)).catch(() => { if (n > 0) setTimeout(() => go(n - 1), 4000); });
  go(tries);
}
let resent = false;
function resend(S) {
  if (resent) return; resent = true;
  try {
    const w = JSON.parse(localStorage.getItem(PEND) || 'null');
    if (w && w.phone && Date.now() - (w.at || 0) < 7 * 864e5) sendLead(S, w, 2); else localStorage.removeItem(PEND);
  } catch { /* private mode */ }
}

// watch a form; get() gives { name, title, value, src }
// more = { addr, dist }: the address and district fields, kept too so the call can confirm the order at once
export function watchLead(S, nameEl, phoneEl, get, onLead, more = {}) {
  let last = ''; let t = 0;
  const save = () => {
    clearTimeout(t);
    const phone = normalizePhone(phoneEl.value);
    if (!phone) return; // a right number is enough: the name may still be empty
    const name = nameEl.value.trim().slice(0, 80);
    const d = get();
    const data = { name, phone, title: String(d.title || '').slice(0, 160), value: Math.max(0, Math.round(d.value || 0)), src: String(d.src || '').slice(0, 40), at: Date.now() };
    const addr = more.addr ? more.addr.value.trim().slice(0, 300) : '';
    const dist = more.dist ? more.dist.value.trim().slice(0, 60) : '';
    if (addr) data.addr = addr;
    if (dist) data.dist = dist;
    const key = `${phone}|${name}|${data.title}|${addr}|${dist}`;
    if (key === last) return;
    last = key;
    sendLead(S, data);
    if (onLead) try { onLead(data); } catch { /* never gets in the buyer's way */ }
  };
  // kept a moment after typing stops, when a box is left, and when the page is closed or put away
  const soon = () => { clearTimeout(t); t = setTimeout(save, 1200); };
  [nameEl, phoneEl, more.addr, more.dist].filter(Boolean).forEach((el) => { el.addEventListener('blur', save); el.addEventListener('change', save); el.addEventListener('input', soon); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  window.addEventListener('pagehide', save);
  resend(S);
}
export const LEAD_NOTE = 'অর্ডার শেষ না করলে সাহায্যের জন্য আমরা এই নম্বরে ফোন করতে পারি।';
