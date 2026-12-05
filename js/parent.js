// A parent's view (#/parent/<link code>): the student shares a private link; the parent sees this
// week's practice, accuracy, streak, chapters passed and what needs more work — no account needed.
// The student's app keeps parents/{code} up to date (only a summary, no answers or contacts).
import { esc, toBn, fmtDate } from './ui.js';

export async function renderParent(code, { S, root, setTop }) {
  setTop('অভিভাবকের জন্য', false);
  root.innerHTML = '<div class="spinner"></div>';
  const p = code ? await S.getOne('parents', code).catch(() => null) : null;
  if (!p) { root.innerHTML = '<div class="card empty-state">লিংকটা ঠিক নেই বা বন্ধ করা হয়েছে। সন্তানের অ্যাপ থেকে নতুন লিংক নিন।</div>'; return; }
  const ago = Date.now() - (p.last || 0);
  const act = !p.last ? 'এখনো প্র্যাকটিস শুরু করেনি — একটু উৎসাহ দিন' : ago < 86400000 ? '<span class="ok-text">আজ পড়েছে ✅</span>' : ago < 3 * 86400000 ? 'গত ৩ দিনের মধ্যে পড়েছে' : `<span class="bad-text">${toBn(Math.floor(ago / 86400000))} দিন পড়েনি</span>`;
  root.innerHTML = `<div class="card par-head"><span class="par-ic">👨‍👩‍👧</span><h2>${esc(p.name || 'আপনার সন্তান')}-এর পড়াশোনা</h2><p class="small muted">${esc(p.level || '')} · Orbit Academy · হালনাগাদ ${fmtDate(p.updatedAt || p.at || Date.now())}</p><p>${act}</p></div>
    <div class="gr-stats"><span><b>${toBn(p.week || 0)}</b>এই সপ্তাহে MCQ</span><span><b>${toBn(p.acc || 0)}%</b>সঠিক উত্তর</span><span><b>🔥 ${toBn(p.streak || 0)}</b>দিন টানা</span><span><b>${toBn(p.ch || 0)}</b>অধ্যায়ে পাস</span><span><b>${toBn(p.tests || 0)}</b>মডেল টেস্ট</span><span><b>${toBn(p.lv || 1)}</b>লেভেল</span></div>
    ${(p.weak || []).length ? `<div class="card"><h3>📉 যেখানে আরও জোর দেওয়া দরকার</h3>${p.weak.map((w) => `<div class="txrow"><span>${esc(w.n)}</span><b class="bad-text">${toBn(w.p)}% সঠিক</b></div>`).join('')}</div>` : ''}
    ${p.exam ? `<div class="card"><h3>🗓️ পরীক্ষা</h3><p>${esc(p.exam)}</p></div>` : ''}
    <div class="card small muted">পরামর্শ: প্রতিদিন ২০–৩০ মিনিট নিয়মিত প্র্যাকটিস সবচেয়ে কাজের। সন্তানকে উৎসাহ দিন — ছোট ছোট সাফল্যের প্রশংসা করুন। 💙</div>`;
}
