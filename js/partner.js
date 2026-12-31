// The influencer partner's dashboard (#/partner): their promo code, who used it, what they earned, how much
// of the advance is settled, their videos and the money sent. All figures come from the server
// (functions/promo.js). #/partner/demo is a sample with made-up names, to show a new partner before a deal.
import { $, $$, esc, toBn, toast, ic, once, fmtDate, confirmBox } from './ui.js';

export const tk = (n) => `৳${toBn(Math.round(n || 0).toLocaleString('en-IN'))}`;
const linkOf = (code) => `${location.origin}/#/shop?c=${code}`;
const STATE = { new: ['নতুন অর্ডার', 'new'], sent: ['কুরিয়ারে', 'sent'], done: ['পৌঁছেছে', 'done'], lost: ['বাতিল / ফেরত', 'lost'] };
const TABS = [['all', 'সব', () => true], ['way', 'চলমান', (r) => r.st === 'new' || r.st === 'sent'], ['done', 'পৌঁছেছে', (r) => r.st === 'done'], ['lost', 'বাতিল', (r) => r.st === 'lost']];

export function css() {
  if (document.querySelector('link[data-partner]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/partner.css'; l.dataset.partner = '1'; document.head.appendChild(l);
}
// what the student gets with the code, in words ('' = nothing yet)
export function offerText(o) {
  const off = o.value > 0 ? (o.kind === 'pct' ? `${toBn(o.value)}% ছাড়${o.max ? ` (সর্বোচ্চ ${tk(o.max)})` : ''}` : `${tk(o.value)} ছাড়`) : '';
  return [off, o.gift ? `বইয়ের সাথে ${o.gift} ফ্রি` : ''].filter(Boolean).join(' + ');
}
const shareText = (b) => { const o = offerText(b.offer); return `উচ্চতর গণিত কম্বাইন্ড বুক অর্ডার করতে আমার প্রোমো কোড ${b.code} ব্যবহার করো${o ? `। পাবে ${o}` : ''}: ${linkOf(b.code)}`; };
const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg, 'ok'); } catch { toast(t); } };
const host = (u) => { try { return new URL(u).hostname.replace(/^(www|m)\./, ''); } catch { return 'লিংক'; } };

export async function renderPartner(root, { S, setTop, demo = false }) {
  css();
  if (setTop) setTop('পার্টনার ড্যাশবোর্ড', true);
  root.innerHTML = '<div class="spinner"></div>';
  let at = 0;
  const load = async () => {
    let b;
    try { b = demo ? sample() : await S.battle({ do: 'promoMine' }); } catch (e) {
      root.innerHTML = `<div class="card empty-state">ড্যাশবোর্ড আনা গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।<br><small class="muted">${esc(e.message)}</small><br><button class="btn" id="ptRe">আবার চেষ্টা করুন</button></div>`;
      $('#ptRe', root).onclick = load; return;
    }
    at = Date.now();
    if (!b.ok) {
      root.innerHTML = `<div class="card empty-state"><b>এই অ্যাকাউন্টে এখনো কোনো প্রোমো কোড নেই</b><p>চুক্তির পর Orbit Academy আপনার এই অ্যাকাউন্টের মোবাইল নম্বরে কোড চালু করে দেবে। তখন এখানেই সব দেখতে পাবেন।</p><a class="btn" href="#/partner/demo">নমুনা ড্যাশবোর্ড দেখুন</a></div>`;
      return;
    }
    const act = demo ? async () => { toast('এটা নমুনা, এখানে কিছু সেভ হয় না'); return false; } : async (d) => { await S.battle(d); await load(); return true; };
    drawBoard(root, b, { demo, act, reload: load });
  };
  await load();
  // coming back to the tab brings the new orders in by itself
  const back = () => { if (!root.querySelector('.pt')) { document.removeEventListener('visibilitychange', back); return; } if (!document.hidden && !demo && Date.now() - at > 60000 && !root.querySelector('.pt :focus')) load(); };
  document.addEventListener('visibilitychange', back);
}

// the board itself; the admin page draws the same one for any partner
export function drawBoard(root, b, { demo = false, admin = false, act, reload }) {
  const offer = offerText(b.offer);
  const slots = Math.max(b.videosDue, b.videos.length);
  const pc = b.advance ? Math.round((b.adjusted / b.advance) * 100) : 0;
  root.innerHTML = `<div class="pt">
    ${demo ? '<p class="pt-demo">এটা নমুনা ড্যাশবোর্ড। নাম, অর্ডার ও টাকার অঙ্ক কাল্পনিক।</p>' : ''}
    <section class="pt-code">
      <div class="pt-who"><h2>${esc(b.name)}</h2>${b.page ? `<a href="${esc(b.page)}" target="_blank" rel="noopener">${esc(host(b.page))}</a>` : ''}${b.active ? '' : '<span class="pt-off">কোড এখন বন্ধ</span>'}</div>
      <div class="pt-ticket"><small>আপনার প্রোমো কোড</small><button type="button" class="pt-big" data-copy="code" title="কোড কপি করুন"><b>${esc(b.code)}</b>${ic('copy')}</button></div>
      <dl class="pt-deal"><div><dt>আপনার কমিশন</dt><dd>${toBn(b.pct)}%</dd></div><div><dt>শিক্ষার্থী পাবে</dt><dd>${esc(offer) || 'শিগগিরই ঠিক হবে'}</dd></div></dl>
      <div class="pt-acts"><button type="button" class="btn pt-gold" data-copy="link">${ic('copy')} অর্ডারের লিংক কপি</button><a class="btn ghost pt-line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareText(b))}">${ic('share')} WhatsApp</a></div>
      <p class="pt-tip">লিংকে ঢুকে বই কার্টে নিলে কোড নিজে থেকেই বসে যায়।</p>
    </section>

    <section class="card pt-money">
      <div class="pt-h"><h3>আয়ের হিসাব</h3>${reload && !demo ? `<button type="button" class="linkbtn small" id="ptNow">${ic('refresh')} রিফ্রেশ</button>` : ''}</div>
      <p class="pt-due"><span>এখন পাবেন</span><b>${tk(b.due)}</b></p>
      <div class="pt-led">
        <div><span>পৌঁছানো অর্ডার থেকে আয়</span><b>${tk(b.earned)}</b></div>
        ${b.advance ? `<div><span>অগ্রিমের সাথে সমন্বয়</span><b>−${tk(b.adjusted)}</b></div>` : ''}
        ${b.paid ? `<div><span>আপনাকে পাঠানো হয়েছে</span><b>−${tk(b.paid)}</b></div>` : ''}
      </div>
      ${b.advance ? `<div class="pt-adv"><div class="pt-bar" role="img" aria-label="অগ্রিমের ${toBn(pc)}% সমন্বয় হয়েছে"><i style="width:${pc}%"></i></div>
        <p>${b.advLeft ? `অগ্রিম ${tk(b.advance)}। আর <b>${tk(b.advLeft)}</b> আয় হলেই নগদ কমিশন শুরু।` : `অগ্রিম ${tk(b.advance)} পুরোটা সমন্বয় হয়ে গেছে।`}</p></div>` : ''}
      ${b.coming ? `<p class="pt-coming">${ic('truck')} <span>চলমান অর্ডারগুলো পৌঁছালে আরও <b>${tk(b.coming)}</b> যোগ হবে।</span></p>` : ''}
    </section>

    <section class="card pt-orders">
      <h3>কে কোড ব্যবহার করেছে</h3>
      <div class="pt-tabs" role="tablist">${TABS.map(([k, n, f], i) => `<button type="button" role="tab" aria-selected="${!i}" data-t="${k}">${n} <em>${toBn({ all: b.orders, way: b.way, done: b.done, lost: b.lost }[k] ?? b.rows.filter(f).length)}</em></button>`).join('')}</div>
      <div id="ptRows"></div>
    </section>

    <div class="pt-side"><section class="card pt-videos">
      <h3>ভিডিও ${b.videosDue ? `<small>${toBn(b.videos.length)}/${toBn(b.videosDue)} জমা</small>` : ''}</h3>
      <ol>${Array.from({ length: slots }, (_, i) => { const v = b.videos[i]; return v
    ? `<li class="on"><i>${ic('play')}</i><span><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.title || `ভিডিও ${toBn(i + 1)}`)}</a><small>${esc(host(v.url))} · ${fmtDate(v.at)}</small></span><button type="button" class="pt-x" data-vx="${esc(v.id)}" aria-label="ভিডিও সরান">${ic('close')}</button></li>`
    : `<li><i>${toBn(i + 1)}</i><span>ভিডিওর লিংক বাকি</span></li>`; }).join('')}</ol>
      <form id="ptV"><input class="input" name="title" maxlength="80" placeholder="ভিডিওর নাম (ঐচ্ছিক)" aria-label="ভিডিওর নাম"><input class="input" name="url" type="url" inputmode="url" required placeholder="https:// ভিডিওর লিংক" aria-label="ভিডিওর লিংক"><button class="btn ghost" type="submit">${ic('plus')} ভিডিও যোগ করুন</button></form>
    </section>

    <section class="card pt-pays">
      <h3>টাকা পাওয়ার তালিকা</h3>
      ${b.pays.length || b.advance ? `<ul>${b.pays.map((p) => `<li><span>${esc(p.note || 'কমিশন')}<small>${fmtDate(p.at)}</small></span><b>${tk(p.amt)}</b>${admin ? `<button type="button" class="pt-x" data-px="${esc(p.id)}" aria-label="পেমেন্ট সরান">${ic('close')}</button>` : ''}</li>`).join('')}${b.advance ? `<li><span>অগ্রিম<small>${b.advanceAt ? fmtDate(b.advanceAt) : ''}</small></span><b>${tk(b.advance)}</b></li>` : ''}</ul>` : '<p class="muted small">এখনো কোনো টাকা পাঠানো হয়নি।</p>'}
    </section>

    <details class="card pt-rules"><summary>হিসাব কীভাবে হয়</summary><ul>
      <li>কমিশন ধরা হয় ${b.course ? 'কম্বাইন্ড বুক ও তার ভিডিও কোর্সের' : 'কম্বাইন্ড বুকের'} দামের ওপর। ডেলিভারি চার্জ আর প্রোমো কোডের ছাড় এর মধ্যে পড়ে না।</li>
      <li>অর্ডার হলেই তালিকায় আসে, বই পৌঁছানোর পর আয়ে যোগ হয়। বাতিল বা ফেরত অর্ডারে কমিশন নেই।</li>
      <li>নিজের মোবাইল নম্বরের অর্ডার গোনা হয় না। ক্রেতার গোপনীয়তার জন্য শুধু নামের প্রথম অংশ আর জেলা দেখানো হয়।</li></ul></details></div>
  </div>`;

  let shown = 8; let tab = 'all';
  const rows = () => {
    const list = b.rows.filter(TABS.find((t) => t[0] === tab)[2]);
    $('#ptRows', root).innerHTML = list.length ? `<ul class="pt-list">${list.slice(0, shown).map((r) => `<li class="s-${STATE[r.st][1]}"><span class="pt-n"><b>${esc(r.who)}</b>${r.area ? ` <small>${esc(r.area)}</small>` : ''}<small class="pt-t">${esc(r.title)}</small></span><span class="pt-a"><b>${tk(r.amt)}</b><small><i>${STATE[r.st][0]}</i> · ${fmtDate(r.at)}</small></span></li>`).join('')}</ul>${list.length > shown ? '<button type="button" class="btn ghost block" id="ptMore">আরও দেখুন</button>' : ''}`
      : `<p class="pt-none">${tab === 'all' ? 'এখনো কেউ কোড ব্যবহার করেনি। ভিডিওর বর্ণনায় অর্ডারের লিংকটা দিন, প্রথম অর্ডার এলেই এখানে দেখাবে।' : 'এই তালিকায় কিছু নেই।'}</p>`;
    if ($('#ptMore', root)) $('#ptMore', root).onclick = () => { shown += 30; rows(); };
  };
  rows();
  $$('[data-t]', root).forEach((x) => x.onclick = () => { tab = x.dataset.t; shown = 8; $$('[data-t]', root).forEach((y) => y.setAttribute('aria-selected', y === x)); rows(); });
  $$('[data-copy]', root).forEach((x) => x.onclick = () => (x.dataset.copy === 'code' ? copy(b.code, 'কোড কপি হয়েছে') : copy(linkOf(b.code), 'লিংক কপি হয়েছে')));
  if ($('#ptNow', root)) $('#ptNow', root).onclick = once($('#ptNow', root), reload);
  const run = async (d) => { try { if (await act(d)) toast('সেভ হয়েছে', 'ok'); } catch (e) { toast(e.message, 'bad'); } };
  $('#ptV', root).onsubmit = (e) => { e.preventDefault(); const f = e.target; const go = $('button', f); if (go.disabled) return; go.disabled = true; run({ do: 'promoVideo', url: f.url.value.trim(), title: f.title.value.trim() }).finally(() => { go.disabled = false; }); };
  $$('[data-vx]', root).forEach((x) => x.onclick = async () => { if (await confirmBox('ভিডিওটা তালিকা থেকে সরাবেন?', 'সরান')) run({ do: 'promoVideo', remove: x.dataset.vx }); });
  $$('[data-px]', root).forEach((x) => x.onclick = async () => { if (await confirmBox('এই পেমেন্টের হিসাব মুছবেন? টাকার অঙ্ক আবার পাওনায় ফিরে যাবে।', 'মুছুন')) run({ do: 'promoPayDel', id: x.dataset.px }); });
}

// the sample: made-up buyers, sums worked out the same way as the real ones
function sample() {
  const H = 3600000; const now = Date.now();
  const T = { m: ['HM কম্বাইন্ড বুক: ১ম ও ২য় পত্র মূল বই', 1499], a: ['HM কম্বাইন্ড বুক: মূল বই + সমাধান (৪টি বই)', 2499] };
  const L = [[2, 'তানভীর', 'ঢাকা', 'a', 'new'], [7, 'নুসরাত', 'চট্টগ্রাম', 'm', 'new'], [26, 'সাদিয়া', 'কুমিল্লা', 'a', 'sent'], [31, 'রাফি', 'রাজশাহী', 'm', 'sent'], [50, 'মেহেদী', 'বগুড়া', 'a', 'sent'],
    ...['আরিফ,সিলেট,a', 'জান্নাত,খুলনা,a', 'ফাহিম,ঢাকা,m', 'তাসনিম,ময়মনসিংহ,a', 'ইমরান,রংপুর,a', 'সুমাইয়া,গাজীপুর,m', 'নাঈম,যশোর,a', 'মাহি,ঢাকা,a', 'রিদওয়ান,ফেনী,m', 'আনিকা,নোয়াখালী,a', 'শাওন,পাবনা,a', 'তৃষা,বরিশাল,a', 'সিয়াম,ঢাকা,m', 'মিম,টাঙ্গাইল,a', 'আবির,দিনাজপুর,a', 'লামিয়া,সাভার,a', 'হাসিব,কুষ্টিয়া,a', 'প্রীতি,চাঁদপুর,m', 'জুবায়ের,ঢাকা,a', 'অর্পিতা,সিলেট,a', 'রাহাত,নাটোর,a'].map((x, i) => [90 + i * 19, ...x.split(','), 'done']),
    [140, 'সজীব', 'নরসিংদী', 'm', 'lost']];
  const rows = L.map(([h, who, area, k, st]) => ({ at: now - h * H, who, area, title: T[k][0], base: T[k][1], pct: 8, amt: Math.floor(T[k][1] * 0.08), st })).sort((a, b) => b.at - a.at);
  const add = (...s) => rows.filter((r) => s.includes(r.st)).reduce((a, r) => a + r.amt, 0); const cnt = (...s) => rows.filter((r) => s.includes(r.st)).length;
  const earned = add('done'); const advance = 3000; const paid = 500;
  return { ok: true, name: 'আপনার চ্যানেলের নাম', page: '', code: 'YOURNAME', active: true, pct: 8, course: false, offer: { kind: 'pct', value: 0, max: 0, gift: 'আপনার স্টিকার' }, videosDue: 3,
    videos: [{ id: '1', url: 'https://www.youtube.com/', title: 'HSC উচ্চতর গণিত: ৬ বই এক বইয়ে', at: now - 480 * H }, { id: '2', url: 'https://www.facebook.com/', title: 'কম্বাইন্ড বুকের ভেতরটা দেখুন', at: now - 260 * H }],
    pays: [{ id: 'a', amt: paid, note: 'বিকাশ', at: now - 40 * H }], advanceAt: now - 600 * H, orders: rows.length, way: cnt('new', 'sent'), done: cnt('done'), lost: cnt('lost'), earned, coming: add('new', 'sent'), advance, adjusted: Math.min(advance, earned), advLeft: Math.max(0, advance - earned), paid, due: Math.max(0, earned - advance - paid), rows };
}
