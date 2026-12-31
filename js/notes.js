// Notifications for students and teachers: a bell with a red number, a list page, a toast when a
// new one arrives while the app is open, and a phone/computer notification if allowed.
// A closed app gets the same news as a push notification (push.js + functions/index.js).
import { $, $$, esc, toBn, toast, ic, icon, fmtDate } from './ui.js';
import { pushSupported, pushOn, enablePush } from './push.js';

let list = [];
let unwatch = null;
let seen = null; // ids already known, so only really new ones pop up
let hooks = {};
export const notesList = () => list;
export const unread = () => list.filter((n) => !n.read).length;

export function startNotes(S, uid, { onChange, open } = {}) {
  stopNotes();
  hooks = { S, onChange, open, uid };
  seen = null;
  enablePush(S, uid).catch(() => {}); // already allowed: keep this phone's address fresh
  unwatch = S.watchNotes(uid, (all) => {
    // the English site shows a note's English when the server sent one (n.en); the icon still reads the Bangla title
    if (localStorage.getItem('orbit-lang') === 'en') all = all.map((n) => (n.en && n.en.title ? { ...n, bnTitle: n.title, title: n.en.title, body: n.en.body || '' } : n));
    const fresh = seen ? all.filter((n) => !seen.has(n.id) && !n.read) : [];
    seen = new Set(all.map((n) => n.id));
    list = all;
    if (onChange) onChange(unread());
    for (const n of fresh.slice(0, 3)) {
      toast(`${n.title}${n.body ? ' — ' + n.body : ''}`, 'ok');
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted' && !pushOn(uid)) {
        try { const sys = new Notification(n.title, { body: n.body || '', icon: 'icons/icon-192.png', tag: n.id }); sys.onclick = () => { window.focus(); if (open) open(n.link); }; } catch { /* some phones allow it only from the service worker */ }
      }
    }
  });
}
export function stopNotes() { if (unwatch) { unwatch(); unwatch = null; } list = []; seen = null; }

const KIND_ICON = (n) => (/বাতিল|ফিরিয়ে|ফেরত/.test(n.bnTitle || n.title) ? 'undo' : /বুক|ক্লাস|টিউশন/.test(n.bnTitle || n.title) ? 'calendar' : /অর্ডার|পাঠানো|পৌঁছ/.test(n.bnTitle || n.title) ? 'book' : /টাকা|রিচার্জ|ওয়ালেট|তোলা/.test(n.bnTitle || n.title) ? 'wallet' : 'bell');
export function renderNotes(v) {
  const draw = () => {
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const askPush = pushSupported() && hooks.S.mode === 'firebase' && perm !== 'denied' && !pushOn(hooks.uid);
    v.innerHTML = `${askPush ? `<div class="card note-perm"><span>${ic('bell')} অ্যাপ বন্ধ থাকলেও নতুন খবর ফোনে পেতে নোটিফিকেশন চালু করো।</span><button class="btn small" id="nPerm">চালু করো</button></div>` : ''}
      ${list.length ? `<div class="row-between" style="margin:0 2px 8px"><span class="muted small">${toBn(unread())}টি নতুন</span>${unread() ? `<button class="linkbtn" id="nAll">সব পড়া হয়েছে</button>` : ''}</div>
        <div class="notes">${list.slice(0, 100).map((n) => `<button class="note-row ${n.read ? '' : 'new'}" data-n="${esc(n.id)}"><span class="note-ico">${icon(KIND_ICON(n))}</span>
          <span class="grow"><b>${esc(n.title)}</b>${n.body ? `<span>${esc(n.body)}</span>` : ''}<span class="muted small">${fmtDate(n.at)}</span></span>${n.read ? '' : '<i class="dot"></i>'}</button>`).join('')}</div>`
      : `<div class="card empty-state"><div class="big">${icon('bell')}</div>এখনো কোনো নোটিফিকেশন নেই।<br><span class="small muted">বুকিং, অর্ডার, টাকা ফেরত ইত্যাদির খবর এখানে আসবে।</span></div>`}`;
    if ($('#nPerm', v)) $('#nPerm', v).onclick = async () => { try { if (await enablePush(hooks.S, hooks.uid, true)) toast('নোটিফিকেশন চালু হয়েছে', 'ok'); else toast('ফোনের সেটিংস থেকে অনুমতি দাও', 'bad'); } catch (e) { toast(e.message, 'bad'); } draw(); };
    if ($('#nAll', v)) $('#nAll', v).onclick = async () => { const un = list.filter((n) => !n.read); un.forEach((n) => { n.read = true; }); draw(); if (hooks.onChange) hooks.onChange(0); await Promise.all(un.map((n) => hooks.S.setOne('notes', n.id, { read: true }).catch(() => {}))); };
    $$('[data-n]', v).forEach((b) => b.onclick = async () => {
      const n = list.find((x) => x.id === b.dataset.n);
      if (!n.read) { n.read = true; if (hooks.onChange) hooks.onChange(unread()); hooks.S.setOne('notes', n.id, { read: true }).catch(() => {}); }
      if (n.link && hooks.open) hooks.open(n.link); else draw();
    });
  };
  draw();
}
export const bellBadge = (btn, n) => { if (!btn) return; btn.innerHTML = `${ic('bell')}${n ? `<span class="bell-n">${n > 9 ? '৯+' : toBn(n)}</span>` : ''}`; btn.setAttribute('aria-label', n ? `${toBn(n)}টি নতুন নোটিফিকেশন` : 'নোটিফিকেশন'); };
