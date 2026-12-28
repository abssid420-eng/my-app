// Admin page "SMS রিপোর্ট": how many SMS went out for what, to whom, with a way to the student's profile.
import { $, $$, esc, toBn, ic, toast } from './ui.js';

const PURPOSE = { signup: 'অ্যাকাউন্ট খোলার OTP', reset: 'পাসওয়ার্ড ভোলার OTP', pending: 'রিচার্জ রিকোয়েস্ট', added: 'টাকা যোগ', rejected: 'রিচার্জ বাতিল', course: 'কোর্স কেনা', order: 'বই অর্ডার', shipped: 'কুরিয়ারে পাঠানো', delivered: 'অর্ডার পৌঁছেছে', paid: 'টাকা পাওয়া গেছে', owner: 'মালিককে নতুন অর্ডার', guardian: 'অভিভাবকের সাপ্তাহিক রিপোর্ট' };
const RATE = 0.35; // taka per message
const empty = (t) => `<p class="muted">${t}</p>`;

export async function renderSmsReport(v, { S, openStudent }) {
  let days = 30;
  let only = '';
  let q = '';
  let rows = [];
  const load = async () => {
    v.innerHTML = '<div class="spinner"></div>';
    try { rows = (await S.smsReport(days)).rows; draw(); } catch (e) { v.innerHTML = `<div class="card muted">${esc(e.message)}</div>`; }
  };
  const list = () => rows.filter((r) => (!only || r.purpose === only) && (!q || `${r.phone} ${r.name} ${r.text || ''}`.toLowerCase().includes(q)));
  const drawList = () => {
    const l = list();
    $('#smsList', v).innerHTML = l.length ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>সময়</th><th>কাকে</th><th>কেন · কী লেখা গেছে</th><th>অবস্থা</th></tr></thead><tbody>
      ${l.slice(0, 300).map((r) => `<tr><td>${new Date(r.at).toLocaleString('bn-BD', { dateStyle: 'short', timeStyle: 'short' })}</td>
        <td>${r.uid ? `<button type="button" class="linkbtn" data-st="${esc(r.uid)}">${esc(r.name || 'নাম নেই')}</button>` : esc(r.name || 'অ্যাকাউন্ট নেই')}<br><span class="small muted">${esc(r.phone)}</span></td>
        <td><b class="small">${esc(PURPOSE[r.purpose] || r.purpose)}</b>${r.text ? `<div class="sms-text">${esc(r.text)}</div>` : '<div class="small muted">লেখা রাখা হয়নি (পুরনো SMS)</div>'}</td><td><span class="chip ${r.ok ? 'ok' : 'bad'}">${r.ok ? 'গেছে' : 'যায়নি'}</span></td></tr>`).join('')}</tbody></table></div>` : empty('কোনো SMS নেই।');
    $$('[data-st]', v).forEach((b) => b.onclick = async () => { try { await openStudent(b.dataset.st); } catch (e) { toast(e.message, 'bad'); } });
  };
  const draw = () => {
    const sent = rows.filter((r) => r.ok);
    const by = Object.keys(PURPOSE).map((k) => [k, sent.filter((r) => r.purpose === k).length]);
    v.innerHTML = `<div class="metric-tabs">${[[1, 'আজ (২৪ ঘণ্টা)'], [7, 'গত ৭ দিন'], [30, 'গত ৩০ দিন'], [90, 'গত ৯০ দিন']].map(([d, n]) => `<button type="button" data-d="${d}" class="${d === days ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="card"><h3>${ic('send')} মোট ${toBn(sent.length)}টি SMS · আনুমানিক ৳${toBn((sent.length * RATE).toFixed(2))}</h3>
        <div class="metric-tabs"><button type="button" data-p="" class="${only ? '' : 'on'}">সব</button>${by.map(([k, n]) => `<button type="button" data-p="${k}" class="${only === k ? 'on' : ''}">${PURPOSE[k]} ${toBn(n)}</button>`).join('')}</div></div>
      <div class="card"><input class="input" id="smsQ" type="search" placeholder="নাম, নম্বর বা লেখা দিয়ে খুঁজুন" value="${esc(q)}"><div id="smsList"></div></div>`;
    $$('[data-d]', v).forEach((b) => b.onclick = () => { days = +b.dataset.d; load(); });
    $$('[data-p]', v).forEach((b) => b.onclick = () => { only = b.dataset.p; draw(); });
    $('#smsQ', v).oninput = (e) => { q = e.target.value.trim().toLowerCase(); drawList(); };
    drawList();
  };
  await load();
}
