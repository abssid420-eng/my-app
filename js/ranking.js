// The Friday exam's two leaderboards (whole academy, own class), the champions' cards and badges.
// Names are shown only to logged-in students; a winner can save a card of their own to share.
import { $, $$, esc, toBn, modal, ic, fmtDate } from './ui.js';

const day = (week) => fmtDate(new Date(`${week}T09:00:00`).getTime());
const CLASS = { hsc: 'HSC', ssc: 'SSC' };
const MEDAL = ['🥇', '🥈', '🥉'];
const initial = (name) => esc((name || '?').trim().slice(0, 1).toUpperCase());

const BADGES = [['gold', '🥇', '১ম স্থান'], ['silver', '🥈', '২য় স্থান'], ['bronze', '🥉', '৩য় স্থান'], ['top10', '🏅', 'টপ ১০'], ['wins', '🏆', 'পুরস্কার জয়']];
export const badgesHtml = (b) => {
  const has = BADGES.filter(([k]) => (b || {})[k] > 0);
  return has.length ? `<div class="badge-row">${has.map(([k, icon, label]) => `<span class="ex-badge ${k}"><i>${icon}</i><b>${label}</b><small>×${toBn(b[k])}</small></span>`).join('')}</div>` : '';
};

// a picture the winner can keep or share
async function shareCard(row, week, board) {
  const cv = document.createElement('canvas');
  cv.width = 1080;
  cv.height = 1080;
  const c = cv.getContext('2d');
  const font = "'Hind Siliguri', 'Noto Sans Bengali', sans-serif";
  try { await document.fonts.load(`700 60px ${font}`); } catch (e) { /* system font */ }
  const g = c.createLinearGradient(0, 0, 0, 1080);
  g.addColorStop(0, '#0b2b55');
  g.addColorStop(1, '#14509c');
  c.fillStyle = g;
  c.fillRect(0, 0, 1080, 1080);
  c.strokeStyle = '#f2b632';
  c.lineWidth = 14;
  c.strokeRect(40, 40, 1000, 1000);
  const line = (t, y, size, color = '#fff', weight = 700) => { c.font = `${weight} ${size}px ${font}`; c.fillStyle = color; c.textAlign = 'center'; c.fillText(t, 540, y, 920); };
  line('Orbit Academy', 150, 54, '#f2b632');
  line(row.rank <= 3 ? MEDAL[row.rank - 1] : '🏅', 360, 170);
  line('অভিনন্দন!', 470, 76, '#f2b632');
  line(row.name || '', 590, 68);
  line(`${board} · ${toBn(row.rank)}${row.rank === 1 ? 'ম' : row.rank === 2 ? 'য়' : row.rank === 3 ? 'য়' : 'তম'} স্থান`, 690, 52);
  line(`সাপ্তাহিক পরীক্ষা, ${day(week)}`, 770, 40, '#cfe0ff', 500);
  line(`নম্বর ${toBn(row.score)}/${toBn(row.n)}  ·  পয়েন্ট ${toBn(row.point)}`, 850, 44);
  line('orbitacademyonline.com', 990, 36, '#f2b632', 600);
  const url = cv.toDataURL('image/png');
  modal(`<h2>${ic('trophy')} তোমার কৃতিত্বের কার্ড</h2><img class="rc-view" src="${url}" alt=""><div class="row-end"><a class="btn" download="orbit-champion.png" href="${url}">${ic('download')} ডাউনলোড</a></div>`);
}

function profile(row) {
  modal(`<div class="champ ${row.rank <= 3 ? `r${row.rank}` : ''}"><div class="champ-av">${initial(row.name)}<em>${row.rank <= 3 ? MEDAL[row.rank - 1] : '🏅'}</em></div>
    <h2>${esc(row.name)}</h2><p class="muted">${CLASS[row.level] || ''} · এই সপ্তাহে ${toBn(row.rank)} নম্বরে</p>
    <div class="plan-stats champ-stats"><span><b>${toBn(row.point)}</b>পয়েন্ট</span><span><b>${toBn(row.score)}/${toBn(row.n)}</b>নম্বর</span><span><b>${toBn(row.mcq)}</b>MCQ</span></div>
    ${badgesHtml(row.badges) || '<p class="muted small">ব্যাজ জমা হবে পুরস্কার পাওয়ার পর।</p>'}</div>`);
}

let tab = 'universal';
export async function renderRanking(root, { S, level }) {
  root.innerHTML = '<div class="spinner"></div>';
  let r;
  try { r = await S.weekly({ do: 'ranking', level }); } catch (e) { root.innerHTML = `<div class="card">${esc(e.message)}</div>`; return; }
  if (!location.hash.startsWith('#/ranking')) return;
  const draw = () => {
    const board = tab === 'universal' ? r.universal : r.class;
    const boardName = tab === 'universal' ? 'ইউনিভার্সাল' : `${CLASS[level]} ক্লাস`;
    const podium = [1, 0, 2].map((i) => board.top[i]).filter(Boolean);
    const mine = board.mine;
    root.innerHTML = `<div class="rk-tabs"><button type="button" data-t="universal" class="${tab === 'universal' ? 'on' : ''}">ইউনিভার্সাল</button><button type="button" data-t="class" class="${tab === 'class' ? 'on' : ''}">আমার ক্লাস (${CLASS[level]})</button></div>
      <section class="rk-hero"><p>${day(r.week)}-এর পরীক্ষা · ${toBn(board.total)} জন</p>
        ${podium.length ? `<div class="podium">${podium.map((p) => `<button type="button" class="pod r${p.rank}" data-i="${p.rank - 1}"><span class="pod-av">${initial(p.name)}<em>${MEDAL[p.rank - 1]}</em></span><b>${esc(p.name)}</b><small>${toBn(p.point)} পয়েন্ট</small>${p.reward ? `<i>+${toBn(p.reward)}</i>` : ''}<u></u></button>`).join('')}</div>` : '<h2>এখনো কেউ পরীক্ষা দেয়নি</h2>'}</section>
      ${r.myReward && !r.today ? `<div class="card rk-mine"><b>${r.paid ? 'তুমি জিতেছ' : 'তোমার সম্ভাব্য পুরস্কার'}: ${toBn(r.myReward.total)} পয়েন্ট</b><span>ইউনিভার্সাল ${toBn(r.myReward.universal)} + ক্লাস ${toBn(r.myReward.class)}</span></div>` : ''}
      ${mine ? `<div class="card rk-me"><span>তোমার অবস্থান <b>${toBn(mine.rank)}</b> / ${toBn(board.total)} · ${toBn(mine.point)} পয়েন্ট</span>${mine.rank <= 10 || mine.reward ? `<button type="button" class="btn small" id="rkCard">${ic('download')} কার্ড বানাও</button>` : ''}</div>` : ''}
      <div class="card">${board.top.map((p, i) => `<button type="button" class="wk-row rk-row ${p.me ? 'me' : ''}" data-i="${i}"><i>${toBn(p.rank)}</i><span><b>${esc(p.name)}</b><small>${CLASS[p.level]} · ${toBn(p.score)}/${toBn(p.n)} · ${toBn(p.mcq)} MCQ</small></span><em>${toBn(p.point)}</em></button>`).join('') || '<p class="muted">তালিকা খালি।</p>'}</div>
      <div class="card small muted">পয়েন্ট = পরীক্ষার নম্বর × ∛(সপ্তাহে পড়া MCQ)। পুরস্কার পায় শীর্ষ ৫%, পরীক্ষায় কমপক্ষে ${toBn(r.minAccuracy)}% নম্বর আর ${toBn(r.minMcq)}টি MCQ থাকলে।</div>
      ${badgesHtml(r.badges) ? `<div class="card"><h3>তোমার ব্যাজ</h3>${badgesHtml(r.badges)}</div>` : ''}`;
    $$('[data-t]', root).forEach((b) => b.onclick = () => { tab = b.dataset.t; draw(); });
    $$('[data-i]', root).forEach((b) => b.onclick = () => profile(board.top[+b.dataset.i]));
    if ($('#rkCard', root)) $('#rkCard', root).onclick = () => shareCard(mine, r.week, boardName);
  };
  draw();
}

// a congratulation on the home page for whoever won the last exam (asked once a visit)
export async function winnerBanner(slot, { S, uid }) {
  if (!slot || !S.weekly) return;
  const key = `orbit_badges_${uid}`;
  let x = null;
  try { x = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (e) { x = null; }
  if (!x) { try { x = await S.weekly({ do: 'mine' }); sessionStorage.setItem(key, JSON.stringify(x)); } catch (e) { return; } }
  const last = (x.badges || {}).last;
  if (!last || last.week !== x.week) return;
  slot.innerHTML = `<a class="win-banner" href="#/ranking"><span>${last.rank <= 3 ? MEDAL[last.rank - 1] : '🏆'}</span><div><b>অভিনন্দন! তুমি জিতেছ</b><small>${toBn(last.reward)} পয়েন্ট · লিডারবোর্ড দেখো</small></div></a>`;
}
