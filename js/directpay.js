// Paying for one thing straight through the gateway when the wallet is not enough. The money paid
// goes in and at once out for that thing, so what was already in the wallet stays as it was; the
// history keeps both lines as the record. If anything stops in between, the money is safe in the wallet.
import { modal, toast, toBn, fmtDate } from './ui.js';
import { agreeHtml, agreed, bindAgree } from './agree.js';
import { inApp, APP_NO } from './playapp.js';

const KEY = 'orbit_pay_intent';
const KEEP = 60 * 60 * 1000;

export const canPayDirect = (C) => !inApp() && !!((C.settings || {}).sslOn && C.S.startRecharge);

// run: { type: 'spend', op } or { type: 'purchase', args } — exactly what would be done with wallet money
export async function payDirect(C, { price, title, run, back = '#/wallet', done = '', note = null }) {
  if (inApp()) return void toast(APP_NO, 'bad');
  const amount = Math.ceil(price);
  // the gateway asks for the policies to be accepted right before paying: a blank box the student ticks
  const ok = await new Promise((resolve) => {
    const m = modal(`<p class="confirm-text"><b>${title}</b> — ৳${toBn(amount)}<br>বিকাশ, নগদ, রকেট বা কার্ডে সরাসরি পেমেন্ট করবে।<br><span class="small muted">তোমার ওয়ালেটের টাকা যেমন আছে তেমনই থাকবে।</span></p>
      ${agreeHtml()}<div class="row-end"><button class="btn ghost" data-a="no">না</button><button class="btn" data-a="yes">পেমেন্ট করো</button></div>`, { onClose: () => resolve(false) });
    bindAgree(m.el);
    m.el.querySelector('[data-a=yes]').onclick = () => { if (!agreed(m.el, toast)) return; resolve(true); m.close(); };
    m.el.querySelector('[data-a=no]').onclick = () => { resolve(false); m.close(); };
  });
  if (!ok) return false;
  try {
    const url = await C.S.startRecharge(Math.max(10, amount), true);
    localStorage.setItem(KEY, JSON.stringify({ uid: C.user.uid, at: Date.now(), run, back, done, note }));
    location.href = url;
    return true;
  } catch (e) { toast(e.message, 'bad'); return false; }
}

// called when the gateway sends the student back; returns the page to open, or '' when nothing was waiting
export async function finishDirect(S, uid, result) {
  let x = null;
  try { x = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* unreadable: nothing to do */ }
  if (!x) return '';
  localStorage.removeItem(KEY);
  if (result !== 'ok' || x.uid !== uid || Date.now() - x.at > KEEP) return '';
  try {
    if (x.run.type === 'gems') {
      await S.battle({ do: 'buy', taka: x.run.taka });
      toast(x.done || 'জেম যোগ হয়েছে', 'ok');
    } else if (x.run.type === 'spend') {
      const w = await S.spend(uid, { ...x.run.op, direct: true });
      toast(x.done || `চালু হয়েছে — ${fmtDate(w.planUntil)} পর্যন্ত`, 'ok');
    } else {
      await S.purchase({ ...x.run.args, direct: true });
      toast(x.done || 'কেনা সম্পন্ন হয়েছে', 'ok');
    }
    if (x.note) S.notify(x.note.to || uid, x.note.title, x.note.body, x.back).catch(() => {});
    return x.back;
  } catch (e) {
    toast(`টাকা তোমার ওয়ালেটে জমা আছে। কেনা শেষ হয়নি: ${e.message}`, 'bad');
    return '';
  }
}
