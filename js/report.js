// The MONTHLY REPORT CARD (#/battle/report): the month's questions, how many were right, study days, RP and
// the place in the country, the district, the college and among friends, drawn as a picture (1080 x 1350,
// the shape a Facebook post shows whole) to share or save. The places come from the server (league.report);
// the questions from this phone's progress (prog.days, prog.okd).
import { $, $$, esc, toBn, toast, ic } from './ui.js';
import { referCodeOf } from './coupon.js';

const MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const monthName = (m) => { const [y, mo] = String(m || '').split('-').map(Number); return mo ? `${MONTHS[mo - 1]} ${toBn(y)}` : ''; };
// the English site draws the picture in English too
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const isEn = () => localStorage.getItem('orbit-lang') === 'en';
const enOrd = (n) => { const t = n % 100; return `${n}${t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`; };
const ord = (n) => `${toBn(n)}${n === 1 ? 'ম' : n === 2 ? 'য়' : n === 3 ? 'য়' : n === 4 ? 'র্থ' : n === 6 ? 'ষ্ঠ' : n <= 10 ? 'ম' : 'তম'}`;

// the month's practice from this phone: questions, right ones, days studied
export function monthStats(prog, m) {
  const days = Object.entries(prog.days || {}).filter(([d]) => d.startsWith(m));
  const okd = prog.okd || {};
  const okStart = Object.keys(okd).sort()[0] || '';
  const q = days.reduce((a, [, n]) => a + n, 0);
  // right answers are counted from the day that count began: the share is over those days alone
  const counted = days.filter(([d]) => okStart && d >= okStart);
  const cq = counted.reduce((a, [, n]) => a + n, 0);
  const right = counted.reduce((a, [d]) => a + (okd[d] || 0), 0);
  const tot = prog.tot || {};
  const pct = cq >= 10 ? Math.round((100 * right) / cq) : tot.a ? Math.round((100 * (tot.c || 0)) / tot.a) : 0;
  return { q, days: days.filter(([, n]) => n > 0).length, pct: Math.min(100, pct), allTime: cq < 10 };
}

export async function reportPage(root, ctx, here) {
  root.innerHTML = '<div class="rc-page"><div class="card center"><div class="spinner"></div></div></div>';
  let r;
  try { r = await ctx.S.battle({ do: 'report' }); } catch (e) { root.innerHTML = `<div class="card"><p>${esc(e.message)}</p><a class="btn" href="#/battle">← গেম জোন</a></div>`; return; }
  if (!here()) return;
  // the first days of a month show the month just ended first
  let which = Number(new Date(Date.now() + 216e5).getUTCDate()) <= 5 && r.last.n ? 'last' : 'now';
  const pic = { url: '', file: null };

  const data = () => {
    const x = r[which];
    return { ...x, ...monthStats(ctx.prog, x.month), name: ctx.name || r.name, col: (x.col && x.col.name) || '', colRank: (x.col && x.col.place) || 0 };
  };
  const draw = async () => {
    const d = data();
    root.innerHTML = `<div class="rc-page">
      <section class="rc-head"><small>REPORT CARD · মাসিক রিপোর্ট</small><h1>তোমার মাসের হিসাব</h1>
        <div class="fr-seg"><button type="button" data-w="now" class="${which === 'now' ? 'on' : ''}">${esc(monthName(r.now.month))}</button><button type="button" data-w="last" class="${which === 'last' ? 'on' : ''}">${esc(monthName(r.last.month))}</button></div></section>
      <div class="rc-pic"><div class="spinner"></div></div>
      <div class="rc-acts"><button type="button" class="fr-btn big" id="rcShare">${ic('send')} Facebook বা WhatsApp-এ শেয়ার</button><button type="button" class="fr-btn line" id="rcSave">ছবি নামাও</button></div>
      <p class="small center muted">${d.allTime ? 'এ মাসের সঠিকের হার গোনা শুরু হয়েছে সবে, তাই এখানে সব সময়ের হার দেখানো হলো। ' : ''}প্রশ্নের হিসাব এই ফোনের। RP আর অবস্থান সার্ভারের।</p>
      <a class="btn ghost block" href="#/battle">← গেম জোন</a></div>`;
    $$('[data-w]', root).forEach((b) => { b.onclick = () => { which = b.dataset.w; draw(); }; });
    const blob = await cardImage(d, ctx.sid ? referCodeOf(ctx.sid) : '');
    if (!here()) return;
    if (pic.url) URL.revokeObjectURL(pic.url);
    pic.url = URL.createObjectURL(blob);
    pic.file = new File([blob], `orbit-report-${d.month}.png`, { type: 'image/png' });
    $('.rc-pic', root).innerHTML = `<img src="${pic.url}" alt="রিপোর্ট কার্ড">`;
    const link = `${location.origin}/${ctx.sid ? `#/signup?c=${referCodeOf(ctx.sid)}` : ''}`;
    const text = isEn() ? `This month on Orbit Academy I practised ${d.q} questions, ${d.pct}% correct${d.place ? `, ${enOrd(d.place)} in Bangladesh` : ''}! 💪 Start too: ${link}` : `${monthName(d.month)}-এ Orbit Academy-তে ${toBn(d.q)}টা প্রশ্ন প্র্যাকটিস করেছি, ${toBn(d.pct)}% সঠিক${d.place ? `, সারা দেশে ${ord(d.place)}` : ''}! 💪 তুমিও শুরু করো: ${location.origin}/${ctx.sid ? `#/signup?c=${referCodeOf(ctx.sid)}` : ''}`;
    const save = () => { const a = document.createElement('a'); a.href = pic.url; a.download = pic.file.name; a.click(); };
    $('#rcSave', root).onclick = save;
    $('#rcShare', root).onclick = async () => {
      if (navigator.canShare && navigator.canShare({ files: [pic.file] })) {
        try { await navigator.share({ files: [pic.file], text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      save();
      try { await navigator.clipboard.writeText(text); } catch { /* the picture alone */ }
      toast('ছবিটা নামানো হয়েছে, লেখাটাও কপি হয়েছে। Facebook-এ পোস্ট দিয়ে ছবিটা যোগ করো।', 'ok');
    };
  };
  draw();
}

// the picture, in the game zone's look (deep navy, butter yellow, sky blue)
async function cardImage(d, code) {
  const en = isEn();
  const N = (x) => (en ? String(x) : toBn(x));
  const O = (x) => (en ? enOrd(x) : ord(x));
  const T = en
    ? { head: 'MONTHLY REPORT CARD', right: d.allTime ? 'correct (all time)' : 'correct answers', q: 'questions practised', days: 'days studied', rp: 'RP earned', land: d.place && d.total > 1 ? `in Bangladesh (of ${d.total})` : 'in Bangladesh', dist: (x) => `${O(x)} in ${d.dist.name}`, fr: (x) => `${O(x)} among friends`, col: (x) => `College rank: ${O(x)} in the country`, code: 'Refer code', month: (() => { const [y, mo] = String(d.month).split('-').map(Number); return `${EN_MONTHS[mo - 1]} ${y}`; })() }
    : { head: 'মাসিক রিপোর্ট কার্ড', right: d.allTime ? 'সঠিক (সব সময়)' : 'সঠিক উত্তর', q: 'প্রশ্ন প্র্যাকটিস', days: 'দিন পড়েছি', rp: 'RP অর্জন', land: d.place && d.total > 1 ? `সারা দেশে (${toBn(d.total)} জনে)` : 'সারা দেশে', dist: (x) => `${d.dist.name} জেলায় ${ord(x)}`, fr: (x) => `বন্ধুদের মধ্যে ${ord(x)}`, col: (x) => `কলেজের র‍্যাংক: দেশে ${ord(x)}`, code: 'রেফার কোড', month: monthName(d.month) };
  const W = 1080; const H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const F = '"Baloo Da 2", "Hind Siliguri", sans-serif';
  try { await Promise.all([document.fonts.load(`800 60px "Baloo Da 2"`), document.fonts.load(`700 40px "Hind Siliguri"`)]); } catch { /* the plain font will do */ }
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#1b2150'); bg.addColorStop(0.55, '#0d1330'); bg.addColorStop(1, '#080c17');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 470, 40, W / 2, 470, 520); glow.addColorStop(0, 'rgba(255,210,94,.20)'); glow.addColorStop(1, 'rgba(255,210,94,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const text = (s, x, y, size, color, weight = 700, align = 'center') => { g.font = `${weight} ${size}px ${F}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(String(s), x, y); };
  const fit = (s, max, size) => { let z = size; g.font = `800 ${z}px ${F}`; while (g.measureText(s).width > max && z > 26) { z -= 2; g.font = `800 ${z}px ${F}`; } return z; };
  const round = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  text('ORBIT ACADEMY', 80, 110, 34, '#ffd25e', 800, 'left');
  text(T.head, W - 80, 110, 34, 'rgba(255,255,255,.75)', 700, 'right');
  text(T.month, W / 2, 205, 50, '#ffffff', 800);
  const nm = String(d.name || 'ছাত্র');
  text(nm, W / 2, 285, fit(nm, W - 160, 72), '#ffffff', 800);
  if (d.col) text(d.col, W / 2, 335, 32, 'rgba(255,255,255,.65)', 600);

  // the ring: the share of right answers
  const cx = W / 2; const cy = 560; const R = 170;
  g.lineWidth = 34; g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.10)'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  const ring = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); ring.addColorStop(0, '#ffd25e'); ring.addColorStop(1, '#ff8a3d');
  g.strokeStyle = ring; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(0.02, d.pct / 100))); g.stroke();
  text(`${N(d.pct)}%`, cx, cy + 30, 108, '#ffffff', 800);
  text(T.right, cx, cy + 82, 32, 'rgba(255,255,255,.7)', 700);

  // four tiles
  const tiles = [
    [N(d.q), T.q],
    [N(d.days), T.days],
    [N(d.n), T.rp],
    [d.place ? `#${N(d.place)}` : '—', T.land],
  ];
  const tw = 440; const th = 150; const gx = 40; const top = 800;
  tiles.forEach(([big, small], i) => {
    const x = (W - tw * 2 - gx) / 2 + (i % 2) * (tw + gx); const y = top + Math.floor(i / 2) * (th + 30);
    round(x, y, tw, th, 28); g.fillStyle = 'rgba(255,255,255,.06)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; g.stroke();
    text(big, x + tw / 2, y + 82, 64, i === 3 ? '#7dd3fc' : '#ffd25e', 800);
    text(small, x + tw / 2, y + 124, 28, 'rgba(255,255,255,.72)', 700);
  });

  // the places in one line: district, college, friends
  const bits = [
    d.dist && d.dist.place ? T.dist(d.dist.place) : '',
    d.friends && d.friends.of > 1 ? T.fr(d.friends.place) : '',
  ].filter(Boolean);
  const colLine = d.col && r0(d) ? T.col(r0(d)) : '';
  if (bits.length) text(bits.join('  ·  '), W / 2, 1185, 34, '#ffffff', 700);
  if (colLine) text(colLine, W / 2, 1232, 30, 'rgba(255,255,255,.7)', 600);
  text('orbitacademyonline.com', W / 2, 1300, 30, '#ffd25e', 800);
  if (code) text(`${T.code} ${code}`, W - 60, 1300, 24, 'rgba(255,255,255,.5)', 600, 'right');
  return new Promise((res) => c.toBlob(res, 'image/png'));
}
// the college's place among colleges, if the server sent one
const r0 = (d) => (d.colRank && d.colRank > 0 ? d.colRank : 0);
