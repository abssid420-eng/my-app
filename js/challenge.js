// A friend's 1v1 challenge: the card (who challenged, the chapter, the score to beat) and the share buttons.
// The card is the public doc challenges/{id}, read with one plain request (no Firebase SDK), so the invite
// link shows it at once, even to someone who has no account yet. The link carries the sender's refer code
// (?c=R…), so a new friend who signs up from it counts as a referral: both get free chapters.
import { esc, toBn, toast, ic } from './ui.js';
import { firebaseConfig } from './config.js';

export async function challengeOf(id) {
  if (!firebaseConfig || !/^[\w-]{6,40}$/.test(id || '')) return null;
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/challenges/${id}`);
    if (!r.ok) return null;
    const f = (await r.json()).fields || {};
    const v = (k) => (f[k] ? f[k].stringValue ?? (f[k].integerValue != null ? Number(f[k].integerValue) : f[k].booleanValue) : undefined);
    return { name: String(v('name') || ''), title: String(v('title') || ''), ok: Number(v('ok') || 0), n: Number(v('n') || 0), taken: !!v('taken') };
  } catch { return null; }
}

// the card's middle: who, which chapter, the score to beat
export const challengeHtml = (c) => (c && c.name ? `<p class="fc-who"><b>${esc(c.name)}</b> তোমাকে চ্যালেঞ্জ করেছে</p>
  <p class="fc-chap">${esc(c.title)}</p>
  <div class="fc-beat"><small>হারাতে হলে পেতে হবে</small><b>${toBn(Math.min(c.n, c.ok + 1))}/${toBn(c.n)}</b><small><i>${esc(c.name.split(' ')[0])}</i> পেয়েছে ${toBn(c.ok)}টি সঠিক</small></div>` : '');

// a guest opened the link: show the challenge, then sign up (or log in) and come straight back to it
export async function guestInvite(root, id, toAuth) {
  root.innerHTML = '<div class="card center fc-card"><div class="spinner"></div></div>';
  const c = await challengeOf(id);
  root.innerHTML = `<div class="card center fc-card"><div class="bt-big">⚔️</div>
    ${c && c.name ? challengeHtml(c) : '<h2>তোমাকে ১v১ MCQ ব্যাটলে চ্যালেঞ্জ করা হয়েছে!</h2>'}
    <p class="muted">একই প্রশ্ন, একই সময়। খেলতে কোনো টাকা বা জেম লাগে না।</p>
    <button type="button" class="btn big block" id="chUp">অ্যাকাউন্ট খুলে খেলো (১ মিনিট)</button>
    <p class="small">অ্যাকাউন্ট আছে? <button type="button" class="linkbtn" id="chIn">লগইন করো</button></p></div>`;
  root.querySelector('#chUp').onclick = () => toAuth('signup');
  root.querySelector('#chIn').onclick = () => toAuth('login');
}

const mobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
// the share buttons, opened under the button that was pressed
// url: a ready link (the friend link); else the challenge ${id}, with the refer code (c) and the friend code (f)
export function shareSheet(after, { id, code, fr, text, url: ready }) {
  const old = after.parentElement.querySelector('.fc-share');
  if (old) { old.remove(); return; }
  const qs = [code ? `c=${code}` : '', fr ? `f=${fr}` : ''].filter(Boolean).join('&');
  const url = ready || `${location.origin}${location.pathname}#/battle/join/${id}${qs ? `?${qs}` : ''}`;
  const all = `${text}\n${url}`;
  const box = document.createElement('div');
  box.className = 'fc-share';
  box.innerHTML = `<a class="fc-wa" href="https://wa.me/?text=${encodeURIComponent(all)}" target="_blank" rel="noopener">WhatsApp</a>
    ${mobile() ? `<a class="fc-ms" href="fb-messenger://share/?link=${encodeURIComponent(url)}">Messenger</a>` : ''}
    ${navigator.share ? '<button type="button" class="fc-more">অন্য অ্যাপে</button>' : ''}
    <button type="button" class="fc-copy">${ic('copy')} লিংক কপি</button>`;
  after.after(box);
  const more = box.querySelector('.fc-more');
  if (more) more.onclick = () => navigator.share({ text, url }).catch(() => {});
  box.querySelector('.fc-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(all); toast('লিংক কপি হয়েছে, বন্ধুকে পাঠাও', 'ok'); } catch { prompt('লিংকটা কপি করে নাও:', url); }
  };
}
