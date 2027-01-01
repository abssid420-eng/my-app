// Admin page "SMS রিপোর্ট": how many SMS went out for what, to whom, with a way to the student's profile.
import { $, $$, esc, toBn, ic, toast } from './ui.js';

const PURPOSE = { signup: 'অ্যাকাউন্ট খোলার OTP', reset: 'পাসওয়ার্ড ভোলার OTP', pending: 'রিচার্জ রিকোয়েস্ট', added: 'টাকা যোগ', rejected: 'রিচার্জ বাতিল', course: 'কোর্স কেনা', order: 'বই অর্ডার', shipped: 'কুরিয়ারে পাঠানো', delivered: 'অর্ডার পৌঁছেছে', paid: 'টাকা পাওয়া গেছে', owner: 'মালিককে নতুন অর্ডার', guardian: 'অভিভাবকের সাপ্তাহিক রিপোর্ট' };
const RATE = 0.35; // taka per message
// BulkSMSBD's refusal codes, in plain words
const WHY = {
  1013: 'SMS কোম্পানিতে Sender ID চালু নেই — BulkSMSBD-কে জানাতে হবে',
  1007: 'SMS কোম্পানিতে টাকা শেষ',
  1011: 'SMS কোম্পানির অ্যাকাউন্ট পাওয়া যায়নি',
  1032: 'সার্ভারের IP অনুমতি পায়নি (BulkSMSBD-তে IP whitelist)',
  1002: 'Sender ID ভুল বা বন্ধ',
  1001: 'নম্বর ভুল',
  net: 'SMS কোম্পানির সার্ভার সাড়া দেয়নি',
};
const why = (r) => (r.code ? (WHY[r.code] || `কোড ${r.code}: ${r.err || ''}`) : 'কারণ জানা নেই (পুরনো SMS)');
const empty = (t) => `<p class="muted">${t}</p>`;

export async function renderSmsReport(v, { S, openStudent }) {
  let days = 30;
  let only = '';
  let q = '';
  let rows = [];
  let balance = null; let bal = {};
  const resend = async (ids, btn) => {
    if (!ids.length) return;
    if (btn) btn.disabled = true;
    try {
      const r = await S.smsResend(ids);
      toast(`গেছে ${toBn(r.sent)}টি${r.failed ? ` · আবার যায়নি ${toBn(r.failed)}টি` : ''}${r.skipped ? ` · বাদ ${toBn(r.skipped)}টি` : ''}`, r.failed ? 'bad' : 'ok');
      await load();
    } catch (e) { toast(e.message, 'bad'); if (btn) btn.disabled = false; }
  };
  const load = async () => {
    v.innerHTML = '<div class="spinner"></div>';
    try { const r = await S.smsReport(days); rows = r.rows; balance = r.balance; bal = r; draw(); } catch (e) { v.innerHTML = `<div class="card muted">${esc(e.message)}</div>`; }
  };
  const list = () => rows.filter((r) => (!only || r.purpose === only) && (!q || `${r.phone} ${r.name} ${r.text || ''}`.toLowerCase().includes(q)));
  const drawList = () => {
    const l = list();
    $('#smsList', v).innerHTML = l.length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>সময়</th><th>কাকে</th><th>কেন · কী লেখা গেছে</th><th>অবস্থা</th></tr></thead><tbody>
      ${l.slice(0, 300).map((r) => `<tr><td>${new Date(r.at).toLocaleString('bn-BD', { dateStyle: 'short', timeStyle: 'short' })}</td>
        <td>${r.uid ? `<button type="button" class="linkbtn" data-st="${esc(r.uid)}">${esc(r.name || 'নাম নেই')}</button>` : esc(r.name || 'অ্যাকাউন্ট নেই')}<br><span class="small muted">${esc(r.phone)}</span></td>
        <td><b class="small">${esc(PURPOSE[r.purpose] || r.purpose)}</b>${r.text ? `<div class="sms-text">${esc(r.text)}</div>` : '<div class="small muted">লেখা রাখা হয়নি (পুরনো SMS)</div>'}</td><td><span class="chip ${r.ok ? 'ok' : 'bad'}">${r.ok ? 'গেছে' : 'যায়নি'}</span>${r.gw ? `<div class="small muted">${r.gw === 'alpha' ? 'Alpha SMS' : 'BulkSMSBD'}</div>` : ''}${r.ok ? '' : `<div class="small muted" style="margin-top:4px">${esc(why(r))}</div>${r.resent ? `<div class="small">${r.resentOk ? '✅ আবার পাঠানো হয়েছে' : '❌ আবার পাঠিয়েও যায়নি'}</div>` : r.canResend ? `<button type="button" class="btn small" data-rs="${esc(r.id)}" style="margin-top:6px">🔁 আবার পাঠান</button>` : (['signup', 'reset'].includes(r.purpose) ? '<div class="small muted">OTP কোড — আবার পাঠানো যায় না</div>' : '')}`}</td></tr>`).join('')}</tbody></table></div>` : empty('কোনো SMS নেই।');
    $$('[data-st]', v).forEach((b) => b.onclick = async () => { try { await openStudent(b.dataset.st); } catch (e) { toast(e.message, 'bad'); } });
    $$('[data-rs]', v).forEach((b) => b.onclick = () => resend([b.dataset.rs], b));
  };
  const draw = () => {
    const sent = rows.filter((r) => r.ok);
    const by = Object.keys(PURPOSE).map((k) => [k, sent.filter((r) => r.purpose === k).length]);
    v.innerHTML = `<div class="metric-tabs">${[[1, 'আজ (২৪ ঘণ্টা)'], [7, 'গত ৭ দিন'], [30, 'গত ৩০ দিন'], [90, 'গত ৯০ দিন']].map(([d, n]) => `<button type="button" data-d="${d}" class="${d === days ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${(() => {
        const bad = rows.filter((r) => r.canResend);
        const fail = rows.filter((r) => !r.ok && !r.resent);
        return `<div class="card"><h3>${ic('send')} SMS কোম্পানিতে আছে: ${balance === null ? 'জানা যায়নি' : `৳${toBn(balance.toFixed(2))}`}</h3>
          ${bal.hasBulk || bal.hasAlpha ? `<p class="small">${[['bulk', 'BulkSMSBD', bal.hasBulk, bal.balBulk], ['alpha', 'Alpha SMS', bal.hasAlpha, bal.balAlpha]].filter((x) => x[2]).map(([g, n, , b]) => `${n}${bal.primary === g ? ' (মূল)' : ''}: <b>${b == null ? 'জানা যায়নি' : `৳${toBn(Number(b).toFixed(2))}`}</b>`).join(' · ')}${bal.hasBulk && bal.hasAlpha ? ' — মূলটা SMS না নিলে অন্যটা দিয়ে যায়' : ' — দ্বিতীয় কোম্পানির key রাখলে একটা বন্ধ হলেও SMS যাবে (টাকা ও হিসাব পাতা)'}</p>` : ''}
          <p class="small muted">শুধু যে SMS গেছে, তার টাকা কাটে। যেটা যায়নি, তার টাকা কাটে না, আর আমাদের দৈনিক সীমাতেও গোনা হয় না।</p>
          ${fail.length ? `<p><span class="chip bad">যায়নি ${toBn(fail.length)}টি</span> ${bad.length ? `<button type="button" class="btn" id="rsAll">🔁 সব না-যাওয়া আবার পাঠান (${toBn(Math.min(50, bad.length))}টি)</button>` : ''}</p>` : '<p class="small">✅ সব SMS গেছে।</p>'}</div>`;
      })()}
      <div class="card"><h3>${ic('send')} মোট ${toBn(sent.length)}টি SMS · আনুমানিক ৳${toBn((sent.length * RATE).toFixed(2))}</h3>
        <div class="metric-tabs"><button type="button" data-p="" class="${only ? '' : 'on'}">সব</button>${by.map(([k, n]) => `<button type="button" data-p="${k}" class="${only === k ? 'on' : ''}">${PURPOSE[k]} ${toBn(n)}</button>`).join('')}</div></div>
      <div class="card"><input class="input" id="smsQ" type="search" placeholder="নাম, নম্বর বা লেখা দিয়ে খুঁজুন" value="${esc(q)}"><div id="smsList"></div></div>`;
    $$('[data-d]', v).forEach((b) => b.onclick = () => { days = +b.dataset.d; load(); });
    const all = $('#rsAll', v);
    if (all) all.onclick = () => { if (confirm('না-যাওয়া SMS-গুলো আবার পাঠাব? (একবারে সর্বোচ্চ ৫০টি)')) resend(rows.filter((r) => r.canResend).slice(0, 50).map((r) => r.id), all); };
    $$('[data-p]', v).forEach((b) => b.onclick = () => { only = b.dataset.p; draw(); });
    $('#smsQ', v).oninput = (e) => { q = e.target.value.trim().toLowerCase(); drawList(); };
    drawList();
  };
  await load();
}
