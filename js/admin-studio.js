// অ্যানালিটিক্স: realtime (last 60 minutes), today, 48 hours, 7/28/90 days or any dates, each compared with
// the period before. Numbers come from daily/{date} (one line per student, see logActivity in store.js).
import { $, $$, esc, toBn, fmtDate, ic, rankBadge } from './ui.js';

const DAY = 86400000;
const RANGES = [['60m', 'শেষ ৬০ মিনিট'], ['today', 'আজ'], ['48h', '৪৮ ঘণ্টা'], ['7d', '৭ দিন'], ['28d', '২৮ দিন'], ['90d', '৯০ দিন'], ['custom', 'তারিখ বেছে']];
const METRICS = [['active', 'সক্রিয় ছাত্র'], ['time', 'পড়ার মিনিট'], ['q', 'MCQ'], ['acc', 'সঠিক %'], ['x', 'মডেল টেস্ট'], ['signups', 'নতুন ছাত্র'], ['sales', 'বিক্রি ৳']];
const AREAS = { practice: 'প্র্যাকটিস', test: 'মডেল টেস্ট', weekly: 'শুক্রবারের পরীক্ষা', course: 'কোর্স', shop: 'বই ও দোকান', points: 'পয়েন্ট ও লিডারবোর্ড', review: 'রিভিশন', other: 'হোম ও অন্যান্য' };
const WEEK = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

let range = '28d';
let metric = 'active';
let only = ''; // one student
let from = '';
let to = '';
let timer = null;

const key = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const noon = (dk) => new Date(`${dk}T12:00:00`).getTime();
const dur = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? `${toBn(Math.floor(m / 60))} ঘ ${toBn(m % 60)} মি` : `${toBn(m)} মি`; };
const hourName = (h) => `${toBn(h % 12 || 12)}${h < 12 ? (h < 5 ? ' রাত' : ' সকাল') : h < 16 ? ' দুপুর' : h < 19 ? ' বিকাল' : ' রাত'}`;
const sum = (rows, f) => rows.reduce((a, r) => a + (r[f] || 0), 0);

export async function renderStudio(v, ctx) {
  const { S } = ctx;
  clearInterval(timer);
  v.innerHTML = '<div class="spinner"></div>';
  const now = Date.now();
  let days; // the days shown
  if (range === 'custom' && from && to) {
    days = [];
    for (let t = noon(from); t <= noon(to) && days.length < 366; t += DAY) days.push(key(t));
  } else {
    const n = { '60m': 1, today: 1, '48h': 2, '7d': 7, '28d': 28, '90d': 90, custom: 28 }[range];
    days = Array.from({ length: n }, (_, i) => key(now - (n - 1 - i) * DAY));
  }
  if (!days.length) days = [key(now)];
  const before = days.map((_, i) => key(noon(days[0]) - (days.length - i) * DAY));
  const need = [...new Set([...before, ...days, key(now - DAY), key(now)])];
  let daily;
  let list;
  let tx;
  try {
    [daily, list, tx] = await Promise.all([S.getDaily(need), ctx.students(), S.allTx().catch(() => [])]);
  } catch (e) { v.innerHTML = `<div class="card">তথ্য আনা যায়নি: ${esc(e.message)}</div>`; return; }
  if (!v.isConnected) return;
  const names = new Map(list.map((u) => [u.uid, u.name || '—']));
  const rows = (dk) => Object.entries(daily[dk] || {}).filter(([uid]) => !only || uid === only).map(([uid, u]) => ({ uid, ...u }));
  const joinedOn = (dk) => list.filter((u) => u.createdAt && key(u.createdAt) === dk && (!only || u.uid === only)).length;
  const soldOn = (dk) => tx.filter((x) => ['plan', 'join'].includes(x.kind) && key(x.at) === dk && (!only || x.uid === only)).reduce((a, x) => a + Math.abs(x.amount), 0);
  const one = (rs, m, dk) => {
    if (m === 'active') return rs.length;
    if (m === 'time') return Math.round(sum(rs, 'ms') / 60000);
    if (m === 'q') return sum(rs, 'q');
    if (m === 'x') return sum(rs, 'x');
    if (m === 'acc') { const n = sum(rs, 'c') + sum(rs, 'w'); return n ? Math.round((sum(rs, 'c') / n) * 100) : 0; }
    return m === 'signups' ? joinedOn(dk) : soldOn(dk);
  };
  const whole = (ds, m) => {
    const all = ds.flatMap(rows);
    if (m === 'active') return new Set(all.map((r) => r.uid)).size;
    if (m === 'acc') return one(all, 'acc');
    if (m === 'signups' || m === 'sales') return ds.reduce((a, dk) => a + one([], m, dk), 0);
    return one(all, m);
  };

  // ---- the chart: by hour for one or two days, else by day ----
  const hourly = range === 'today' || range === '48h';
  const slotsOf = (dk, from12, n) => rows(dk).filter((r) => Object.keys(r.s || {}).some((s) => +s >= from12 && +s < from12 + n));
  const hoursOf = (ds) => ds.flatMap((dk) => Array.from({ length: 24 }, (_, h) => ({ label: `${fmtDate(noon(dk))} ${hourName(h)}`, v: slotsOf(dk, h * 12, 12).length })));
  const useHours = hourly && metric === 'active';
  const cur = useHours ? hoursOf(days) : days.map((dk) => ({ label: fmtDate(noon(dk)), v: one(rows(dk), metric, dk) }));
  const prev = useHours ? hoursOf(before) : before.map((dk) => ({ label: fmtDate(noon(dk)), v: one(rows(dk), metric, dk) }));

  // ---- realtime: the last 60 minutes in 5-minute steps ----
  const real = Array.from({ length: 12 }, (_, i) => {
    const t = new Date(now - (11 - i) * 300000);
    const slot = t.getHours() * 12 + Math.floor(t.getMinutes() / 5);
    return { ago: (11 - i) * 5, who: slotsOf(key(t.getTime()), slot, 1).map((r) => r.uid) };
  });
  const online = rows(key(now)).filter((r) => now - (r.last || 0) < 5 * 60000);
  const lastHour = new Set(real.flatMap((r) => r.who));
  const peak = Math.max(1, ...real.map((r) => r.who.length));

  // ---- the period: students, features, chapters, hours ----
  const span = range === '60m' ? [key(now)] : days;
  const per = new Map();
  const areas = {};
  const chapters = {};
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const dk of span) {
    const wd = new Date(noon(dk)).getDay();
    for (const r of rows(dk)) {
      if (range === '60m' && !lastHour.has(r.uid)) continue;
      const p = per.get(r.uid) || { uid: r.uid, name: r.n || names.get(r.uid) || '—', ms: 0, q: 0, c: 0, w: 0, x: 0, j: 0, days: 0 };
      for (const f of ['ms', 'q', 'c', 'w', 'x', 'j']) p[f] += r[f] || 0;
      p.days += 1;
      per.set(r.uid, p);
      for (const [a, ms] of Object.entries(r.p || {})) areas[a] = (areas[a] || 0) + ms;
      for (const [c, n] of Object.entries(r.ch || {})) chapters[c] = (chapters[c] || 0) + n;
      for (const h of new Set(Object.keys(r.s || {}).map((s) => Math.floor(+s / 12)))) heat[wd][h] += 1;
    }
  }
  const sortBy = metric === 'q' || metric === 'acc' ? 'q' : metric === 'x' ? 'x' : 'ms';
  const top = [...per.values()].sort((a, b) => b[sortBy] - a[sortBy] || b.ms - a.ms);
  const was = new Set(before.flatMap(rows).map((r) => r.uid));
  const is = new Set(days.flatMap(rows).map((r) => r.uid));
  const back = [...was].filter((u) => is.has(u)).length;
  const fresh = [...is].filter((u) => !was.has(u)).length;
  const trend = (a, b) => (b ? `<small class="${a >= b ? 'up' : 'down'}">${a >= b ? '▲' : '▼'} ${toBn(Math.round((Math.abs(a - b) / b) * 100))}%</small>` : a ? '<small class="up">▲ নতুন</small>' : '<small class="muted">—</small>');
  const label = METRICS.find((m) => m[0] === metric)[1];
  const a = whole(days, metric);
  const b = whole(before, metric);
  const rangeText = range === 'custom' ? `${toBn(days.length)} দিন` : RANGES.find((r) => r[0] === range)[1];
  const say = !b ? 'আগের সময়ের তথ্য নেই, তাই তুলনা করা যাচ্ছে না।' : a === b ? `${label} আগের সমান সময়ের মতোই আছে।` : `${label} আগের সমান সময়ের চেয়ে ${toBn(Math.round((Math.abs(a - b) / b) * 100))}% ${a > b ? 'বেশি 👍' : 'কম'}।`;
  const bars = (obj, fmt, name) => { const e = Object.entries(obj).sort((x, y) => y[1] - x[1]).slice(0, 8); const mx = Math.max(1, ...e.map((x) => x[1])); return e.length ? e.map(([k, n]) => `<div class="hbar"><span>${esc(name(k))}</span><span class="track"><span class="fill" style="display:block;width:${(n / mx) * 100}%"></span></span><b>${fmt(n)}</b></div>`).join('') : '<p class="muted small">এই তথ্য আজ থেকে জমা হচ্ছে।</p>'; };
  const chName = (k) => { const c = ctx.chapter(k); return c ? c.title || c.name || k : k; };
  const hmax = Math.max(1, ...heat.flat());

  v.innerHTML = `<div class="st">
    <div class="rangebar">${RANGES.map(([r, n]) => `<button type="button" data-r="${r}" class="${r === range ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${range === 'custom' ? `<div class="card st-dates"><label class="field"><span>থেকে</span><input type="date" id="stFrom" value="${from || days[0]}"></label><label class="field"><span>পর্যন্ত</span><input type="date" id="stTo" value="${to || days[days.length - 1]}"></label><button type="button" class="btn" id="stGo">দেখাও</button></div>` : ''}
    ${only ? `<div class="card st-only"><b>শুধু ${esc(names.get(only) || '—')}</b><button type="button" class="btn ghost small" data-profile="${esc(only)}">প্রোফাইল</button><button type="button" class="btn ghost small" id="stAll">সবার হিসাব</button></div>` : ''}
    <div class="card st-real"><div class="row-between"><h3><i class="st-dot"></i> এখন চলছে</h3><span class="muted small">প্রতি মিনিটে নিজে হালনাগাদ হয়</span></div>
      <div class="st-realnum"><span><b>${toBn(online.length)}</b>এখন অনলাইন</span><span><b>${toBn(lastHour.size)}</b>শেষ ৬০ মিনিটে</span></div>
      <div class="st-mini">${real.map((r) => `<span tabindex="0" data-tip="${r.ago ? `${toBn(r.ago)} মিনিট আগে` : 'এখন'}: ${toBn(r.who.length)} জন"><i style="height:${Math.max(3, (r.who.length / peak) * 100)}%"></i></span>`).join('')}</div>
      <div class="st-axis"><span>৬০ মিনিট আগে</span><span>এখন</span></div>
      <p class="small">${online.length ? online.slice(0, 12).map((r) => `<button type="button" class="linkbtn" data-one="${esc(r.uid)}">${esc(r.n || names.get(r.uid) || '—')}</button>`).join(' · ') : '<span class="muted">এই মুহূর্তে কেউ অনলাইনে নেই।</span>'}</p></div>
    ${range === '60m' ? '' : `<div class="card"><h3>${say}</h3>
      <div class="st-tabs">${METRICS.map(([m, n]) => { const x = whole(days, m); const y = whole(before, m); return `<button type="button" data-m="${m}" class="${m === metric ? 'on' : ''}"><span>${n}</span><b>${m === 'time' ? dur(sum(days.flatMap(rows), 'ms')) : toBn(x)}${m === 'acc' ? '%' : ''}</b>${trend(x, y)}</button>`; }).join('')}</div>
      <div class="st-legend"><span><i></i>${rangeText}</span><span><i class="old"></i>আগের সমান সময়</span></div>
      <div class="st-chart" id="stChart"></div></div>`}
    <div class="split">
      <div class="card"><div class="row-between"><h3>${ic('clock')} কে কত সময় দিল (${rangeText})</h3><button type="button" class="btn ghost small" id="stCsv">ডাউনলোড</button></div>
        ${top.length ? top.slice(0, 15).map((p, i) => `<button type="button" class="st-row" data-one="${esc(p.uid)}">${rankBadge(i + 1)}<span class="grow"><b>${esc(p.name)}</b><small>${toBn(p.q)} MCQ${p.c + p.w ? ` · সঠিক ${toBn(Math.round((p.c / (p.c + p.w)) * 100))}%` : ''}${p.x ? ` · ${toBn(p.x)} টেস্ট` : ''}${span.length > 1 ? ` · ${toBn(p.days)} দিন` : ''}${p.j >= 5 && p.j > p.q * 0.2 ? ` <em class="st-warn">· ⚠ ${toBn(p.j)}টি আন্দাজে</em>` : ''}</small></span><b>${dur(p.ms)}</b></button>`).join('') : '<p class="muted">এই সময়ে কেউ পড়েনি।</p>'}</div>
      <div class="card"><h3>কোন অংশে সময় যাচ্ছে</h3>${bars(areas, dur, (k) => AREAS[k] || k)}
        <h3 style="margin-top:14px">সবচেয়ে বেশি পড়া অধ্যায়</h3>${bars(chapters, toBn, chName)}
        ${only || !was.size ? '' : `<h3 style="margin-top:14px">ফিরে আসছে কিনা</h3><p class="small">আগের সময়ের <b>${toBn(was.size)}</b> জনের মধ্যে <b>${toBn(back)}</b> জন (${toBn(was.size ? Math.round((back / was.size) * 100) : 0)}%) আবার এসেছে। নতুন বা ফিরে আসা <b>${toBn(fresh)}</b> জন।</p>`}</div>
    </div>
    <div class="card"><h3>কোন সময়ে বেশি পড়ে</h3><p class="small muted">গাঢ় ঘর মানে বেশি ছাত্র। নোটিফিকেশন বা লাইভ ক্লাস এই সময়ে দিন।</p>
      <div class="st-heat">${heat.map((row, d) => `<div><em>${WEEK[d]}</em>${row.map((n, h) => `<i tabindex="0" data-tip="${WEEK[d]} ${hourName(h)}: ${toBn(n)} জন" style="--a:${n ? 0.18 + (n / hmax) * 0.82 : 0}"></i>`).join('')}</div>`).join('')}
      <div class="st-hours"><em></em>${[0, 6, 12, 18].map((h) => `<span>${hourName(h)}</span>`).join('')}</div></div></div>
    <div class="st-tip" id="stTip" hidden></div></div>`;

  if (range !== '60m') chart($('#stChart', v), cur, prev, metric === 'acc' ? '%' : '');

  const again = () => renderStudio(v, ctx);
  $$('[data-r]', v).forEach((x) => x.onclick = () => { range = x.dataset.r; again(); });
  $$('[data-m]', v).forEach((x) => x.onclick = () => { metric = x.dataset.m; again(); });
  $$('[data-one]', v).forEach((x) => x.onclick = () => { only = x.dataset.one; again(); scrollTo(0, 0); });
  $$('[data-profile]', v).forEach((x) => x.onclick = () => ctx.openStudent(list.find((u) => u.uid === x.dataset.profile)));
  if ($('#stAll', v)) $('#stAll', v).onclick = () => { only = ''; again(); };
  if ($('#stGo', v)) $('#stGo', v).onclick = () => { from = $('#stFrom', v).value; to = $('#stTo', v).value; if (from > to) [from, to] = [to, from]; again(); };
  $('#stCsv', v).onclick = () => {
    const cell = (s) => `"${String(s).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const csv = [['নাম', 'মিনিট', 'MCQ', 'ঠিক', 'ভুল', 'টেস্ট', 'দিন', 'আন্দাজে'], ...top.map((p) => [p.name, Math.round(p.ms / 60000), p.q, p.c, p.w, p.x, p.days, p.j])].map((r) => r.map(cell).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `orbit-analytics-${key(now)}.csv` });
    link.click();
    URL.revokeObjectURL(url);
  };
  const tip = $('#stTip', v);
  const showTip = (e) => { const el = e.target.closest('[data-tip]'); if (!el) { tip.hidden = true; return; } tip.hidden = false; tip.textContent = el.dataset.tip; const r = el.getBoundingClientRect(); tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2))}px`; tip.style.top = `${r.top - tip.offsetHeight - 6}px`; };
  const st = $('.st', v);
  st.onpointerover = showTip;
  st.onfocusin = showTip;
  st.onpointerleave = () => { tip.hidden = true; };

  // refresh by itself while this page stays open
  timer = setInterval(() => {
    if (!v.isConnected || !$('.st', v)) return clearInterval(timer);
    if (!document.hidden && !$('input:focus', v)) { const y = scrollY; renderStudio(v, ctx).then(() => scrollTo(0, y)); }
  }, 60000);
}

// this period (solid) against the one before (grey dashes), with a crosshair that reads both
function chart(el, cur, prev, unit) {
  const W = Math.max(280, el.clientWidth || 600);
  const H = 190;
  const P = { l: 34, r: 8, t: 10, b: 20 };
  const max = Math.max(1, ...cur.map((d) => d.v), ...prev.map((d) => d.v));
  const top = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
  const x = (i) => P.l + (cur.length > 1 ? (i / (cur.length - 1)) * (W - P.l - P.r) : (W - P.l - P.r) / 2);
  const y = (n) => P.t + (1 - n / top) * (H - P.t - P.b);
  const line = (data) => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join('');
  const ticks = cur.length > 1 ? [0, Math.floor((cur.length - 1) / 2), cur.length - 1] : [0];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="সময় অনুযায়ী গ্রাফ">
    ${[0, 0.5, 1].map((f) => `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${y(top * f)}" y2="${y(top * f)}"/><text x="${P.l - 6}" y="${y(top * f) + 4}" text-anchor="end">${toBn(top * f)}</text>`).join('')}
    <path class="old" d="${line(prev)}"/>
    <path class="area" d="${line(cur)}L${x(cur.length - 1)},${y(0)}L${x(0)},${y(0)}Z"/>
    <path class="now" d="${line(cur)}"/>
    ${cur.length === 1 ? `<circle class="pt" cx="${x(0)}" cy="${y(cur[0].v)}" r="5"/>` : ''}
    ${ticks.map((i) => `<text x="${x(i)}" y="${H - 5}" text-anchor="${cur.length === 1 ? 'middle' : i === 0 ? 'start' : i === cur.length - 1 ? 'end' : 'middle'}">${esc(cur[i].label)}</text>`).join('')}
    <line class="cross" y1="${P.t}" y2="${H - P.b}" hidden/><circle class="pt" r="4" hidden/></svg><div class="st-read muted small">গ্রাফে আঙুল বা মাউস রাখলে সংখ্যা দেখাবে।</div>`;
  const svg = el.querySelector('svg');
  const cross = svg.querySelector('.cross');
  const dot = svg.querySelector('circle.pt[hidden]');
  const read = el.querySelector('.st-read');
  const move = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(cur.length - 1, Math.round(((px - P.l) / (W - P.l - P.r)) * (cur.length - 1))));
    cross.removeAttribute('hidden'); cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
    dot.removeAttribute('hidden'); dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(cur[i].v));
    read.innerHTML = `<b>${esc(cur[i].label)}: ${toBn(cur[i].v)}${unit}</b> · আগে (${esc(prev[i].label)}): ${toBn(prev[i].v)}${unit}`;
  };
  svg.onpointermove = move;
  svg.onpointerdown = move;
}
