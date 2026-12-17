// "পরীক্ষা অনুমোদন": no exam reaches a student until the owner has seen its questions and approved it.
import { $, $$, esc, toBn, toast, confirmBox, once, ic, fmtDate } from './ui.js';

const day = (week) => fmtDate(new Date(`${week}T09:00:00`).getTime());
let when = 'this';

export async function renderExamDesk(v, { S }) {
  v.innerHTML = '<div class="spinner"></div>';
  let r;
  try { r = await S.weekly({ do: 'desk', when }); } catch (e) { v.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (!v.isConnected) return;
  v.innerHTML = `<div class="metric-tabs">${[['this', 'এই শুক্রবার'], ['next', 'আগামী শুক্রবার']].map(([k, t]) => `<button type="button" data-wh="${k}" class="${k === when ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="card"><div class="row-between"><h2>${ic('trophy')} শুক্রবারের পরীক্ষা · ${day(r.week)}</h2><span class="chip ${r.approved ? 'ok' : 'warn'}">${r.approved ? 'পরীক্ষা হবে' : 'অনুমোদন হয়নি'}</span></div>
      <p class="muted small">প্রত্যেক ছাত্রের প্রশ্ন তার নিজের এ সপ্তাহের পড়া থেকে আসবে, তাই প্রশ্ন দেখে অনুমোদনের দরকার নেই। যোগ্য হতে ${toBn(r.need)}টির বেশি MCQ লাগবে।</p>
      <p>${when === 'this' ? `এখন পর্যন্ত যোগ্য <b>${toBn(r.ready)}</b> জন · পড়ছে কিন্তু এখনো যোগ্য নয় <b>${toBn(r.practising)}</b> জন${r.joined ? ` · পরীক্ষা দিয়েছে <b>${toBn(r.joined)}</b> জন` : ''}` : 'আগেই ঠিক করে রাখতে পারেন।'}</p>
      <div class="row-end">${r.approved ? '<button type="button" class="btn ghost" id="exOff">পরীক্ষা বন্ধ করুন</button>' : `<button type="button" class="btn ok" id="exOk">${ic('check')} পরীক্ষা হবে — অনুমোদন দিন</button>`}</div></div>
    <div class="card"><h3>${ic('pencil')} লগইন-ছাড়া ফ্রি মডেল টেস্ট</h3><p class="muted small">অ্যাডমিন → ওয়েবসাইটের পাতা থেকে অধ্যায় বেছে সেভ করলেই চালু হয়; "বন্ধ" রাখলে কোনো টেস্ট দেখা যায় না।</p><button type="button" class="btn ghost" id="exFree">ওয়েবসাইটের পাতা খুলুন</button></div>`;
  const again = () => renderExamDesk(v, { S });
  $$('[data-wh]', v).forEach((b) => b.onclick = () => { when = b.dataset.wh; again(); });
  $('#exFree', v).onclick = () => document.querySelector('.side button[data-t="pages"]')?.click();
  const run = (id, action, ask, done) => {
    const btn = $(id, v);
    if (btn) btn.onclick = once(btn, async () => {
      if (!(await confirmBox(ask, 'হ্যাঁ', 'না'))) return;
      try { await S.weekly({ do: action, when }); toast(done, 'ok'); again(); } catch (e) { toast(e.message, 'bad'); }
    });
  };
  run('#exOk', 'approve', `${day(r.week)} শুক্রবার পরীক্ষা হবে — অনুমোদন দেবেন?`, 'অনুমোদন হয়েছে');
  run('#exOff', 'cancel', 'এই শুক্রবারের পরীক্ষা বন্ধ করবেন?', 'পরীক্ষা বন্ধ করা হয়েছে');
}