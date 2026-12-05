// Coupons and refer-and-earn.
// - coupons/{CODE}: made by the shop admin — % or ৳ off, optional cap, minimum order, end date.
// - A student's own refer code (R + 6 letters, from their student ID) is also a coupon: a friend who
//   uses it gets ৳ off, and when that order is delivered the student gets ৳ in their wallet.
// The database checks the discount again (firestore.rules), so a changed page cannot give more.
import { esc, toBn, toast, ic } from './ui.js';

const fmtTk = (n) => `৳${toBn(Math.round(n || 0))}`;
export const isReferCode = (code) => /^R[0-9A-Z]{6}$/.test(code || '');
export const referCodeOf = (sid) => 'R' + String(sid || '').replace(/^OA-/, '').padStart(6, '0').slice(-6);

// the same sum as the database rule; [discount, why-not]
export function discountOf(c, sub, uid) {
  if (!c || c.active !== true) return [0, 'কোডটা চালু নেই'];
  if (c.until && Date.now() > c.until) return [0, 'এই কোডের মেয়াদ শেষ'];
  if (sub < (c.min || 0)) return [0, `কমপক্ষে ${fmtTk(c.min)} টাকার অর্ডারে এই কোড চলে`];
  if (c.ref && uid && c.ref === uid) return [0, 'নিজের রেফার কোড নিজে ব্যবহার করা যায় না — বন্ধুদের দাও!'];
  const raw = c.kind === 'pct' ? Math.floor((sub * c.value) / 100) : c.value;
  const capped = c.max > 0 && raw > c.max ? c.max : raw;
  const d = Math.min(capped, sub);
  return d > 0 ? [d, ''] : [0, 'এই অর্ডারে কোডটা খাটে না'];
}

// "কুপন/রেফার কোড আছে?" box. getSub() gives the current subtotal; onChange(discount) redraws totals.
export function couponBox(box, { S, uid, getSub, onChange }) {
  let applied = null; // { code, c, d }
  const draw = (open) => {
    if (applied) {
      box.innerHTML = `<div class="cpn-on"><span>🎟️ <b>${esc(applied.code)}</b> — ${fmtTk(applied.d)} ছাড়${applied.c.ref ? ' (বন্ধুর রেফার)' : ''}</span><button class="linkbtn small" type="button" data-cx>সরাও</button></div>`;
      box.querySelector('[data-cx]').onclick = () => { applied = null; sessionStorage.removeItem('orbit_coupon'); draw(true); onChange(0); };
    } else if (open) {
      box.innerHTML = `<div class="cpn-in"><input class="input" data-ci placeholder="কোড লেখো" maxlength="20" autocapitalize="characters"><button class="btn ghost" type="button" data-cg>লাগাও</button></div><p class="small bad-text" data-ce></p>`;
      const inp = box.querySelector('[data-ci]');
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(inp.value); } };
      box.querySelector('[data-cg]').onclick = () => apply(inp.value);
    } else {
      box.innerHTML = `<button class="linkbtn cpn-open" type="button">🎟️ কুপন বা বন্ধুর রেফার কোড আছে?</button>`;
      box.querySelector('.cpn-open').onclick = () => { draw(true); box.querySelector('[data-ci]').focus(); };
    }
  };
  const apply = async (raw, quiet) => {
    const code = String(raw || '').trim().toUpperCase().replace(/\s/g, '');
    if (!code) return;
    const err = (m) => { if (quiet) return; const e = box.querySelector('[data-ce]'); if (e) e.textContent = m; else toast(m, 'bad'); };
    let c = null;
    try { c = await S.getOne('coupons', code); } catch { c = null; }
    if (!c) return err('এই কোড পাওয়া যায়নি — বানান দেখো');
    const [d, why] = discountOf(c, getSub(), uid);
    if (!d) return err(why);
    applied = { code, c, d };
    sessionStorage.setItem('orbit_coupon', code);
    draw();
    if (!quiet) toast(`🎉 ${fmtTk(d)} ছাড় পেলে!`, 'ok');
    onChange(d);
  };
  draw(false);
  const saved = sessionStorage.getItem('orbit_coupon');
  if (saved) apply(saved, true);
  return {
    // the subtotal changed (more books, fewer books): work the discount out again
    refresh() { if (!applied) return 0; const [d] = discountOf(applied.c, getSub(), uid); if (!d) { applied = null; draw(true); toast('কুপনটা এই অর্ডারে আর খাটছে না', 'bad'); return 0; } applied.d = d; draw(); return d; },
    get() { return applied ? { coupon: applied.code, discount: applied.d } : { coupon: '', discount: 0 }; },
  };
}

// a student's own refer card (wallet page): the code is made the first time they see it
export async function referCard(el, { S, user, sid, settings }) {
  const cfg = settings || {};
  if (cfg.refOn === false || !user) { el.remove(); return; }
  const code = referCodeOf(sid);
  const give = Math.round(cfg.refDisc ?? 30), get = Math.round(cfg.refReward ?? 30);
  let c = await S.getOne('coupons', code).catch(() => null);
  if (!c) {
    try { await S.setOne('coupons', code, { ref: user.uid, kind: 'flat', value: give, active: true, min: 0, createdAt: Date.now() }, false); c = { ref: user.uid, value: give }; } catch { el.remove(); return; }
  }
  const link = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#/shop?c=${code}`;
  const msg = `আমি Orbit Academy থেকে বই নিই — দারুণ! আমার কোড ${code} দিলে তুমি ${fmtTk(c.value || give)} ছাড় পাবে: ${link}`;
  el.innerHTML = `<div class="ref-card"><div class="ref-top"><span class="ref-gift">🎁</span><div><h3>বন্ধুকে বলো, আয় করো!</h3><p>তোমার কোডে বন্ধু বই কিনলে সে পাবে <b>${fmtTk(c.value || give)} ছাড়</b>, আর বই পৌঁছালে তুমি পাবে <b>${fmtTk(get)}</b> ওয়ালেটে।</p></div></div>
    <div class="ref-code"><span>তোমার কোড</span><b>${esc(code)}</b><button class="btn small ghost" type="button" data-rc>${ic('copy')} কপি</button></div>
    <div class="ref-share"><a class="btn small" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">WhatsApp-এ পাঠাও</a><a class="btn small ghost" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}">Facebook-এ শেয়ার</a>${navigator.share ? '<button class="btn small ghost" type="button" data-rs>অন্যভাবে শেয়ার</button>' : ''}</div>
    <div class="ref-stats"><span><b>${toBn(c.refCount || 0)}</b> জন বন্ধু কিনেছে</span><span><b>${fmtTk(c.refEarned || 0)}</b> আয় হয়েছে</span></div></div>`;
  el.querySelector('[data-rc]').onclick = async () => { try { await navigator.clipboard.writeText(code); toast('কোড কপি হয়েছে', 'ok'); } catch { toast(code); } };
  const sh = el.querySelector('[data-rs]');
  if (sh) sh.onclick = () => navigator.share({ title: 'Orbit Academy', text: msg }).catch(() => {});
}
