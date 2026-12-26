// Orders that were started but not finished: once a name and a right mobile number are on the order
// form, they are kept (leads/{number}) so the shop can call. An order from that number clears it
// from the list by itself.
import { normalizePhone } from './store.js';

// watch a form; get() gives { name, title, value, src }
// more = { addr, dist }: the address and district fields, kept too so the call can confirm the order at once
export function watchLead(S, nameEl, phoneEl, get, onLead, more = {}) {
  let last = '';
  const save = () => {
    const phone = normalizePhone(phoneEl.value);
    const name = nameEl.value.trim().slice(0, 80);
    if (!phone || name.length < 2) return;
    const d = get();
    const data = { name, phone, title: String(d.title || '').slice(0, 160), value: Math.max(0, Math.round(d.value || 0)), src: String(d.src || '').slice(0, 40), at: Date.now() };
    const addr = more.addr ? more.addr.value.trim().slice(0, 300) : '';
    const dist = more.dist ? more.dist.value.trim().slice(0, 60) : '';
    if (addr) data.addr = addr;
    if (dist) data.dist = dist;
    const key = `${phone}|${name}|${data.title}|${addr}|${dist}`;
    if (key === last) return;
    last = key;
    S.setOne('leads', phone, data, false).catch(() => { /* never gets in the buyer's way */ });
    if (onLead) try { onLead(data); } catch { /* never gets in the buyer's way */ }
  };
  [nameEl, phoneEl, more.addr, more.dist].filter(Boolean).forEach((el) => el.addEventListener('blur', save));
}
export const LEAD_NOTE = 'অর্ডার শেষ না করলে সাহায্যের জন্য আমরা এই নম্বরে ফোন করতে পারি।';
