// Small drawings for the game cards, drawn here so no picture files are needed. Flat shapes on a
// 64×64 board: white for the body, gold and pink for the accents.
const W = '#fff';
const G = '#ffd25e';
const P = '#ff8fb1';
const D = 'rgba(15,23,42,.35)';
const svg = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${body}</svg>`;
const star = (cx, cy, r, fill) => {
  const pts = Array.from({ length: 10 }, (_, i) => { const a = (Math.PI / 5) * i - Math.PI / 2; const k = i % 2 ? r * 0.45 : r; return `${(cx + k * Math.cos(a)).toFixed(1)},${(cy + k * Math.sin(a)).toFixed(1)}`; });
  return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;
};

export const flower = (petal, centre = G, cx = 32, cy = 26, r = 9) => `${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="${cx}" cy="${cy - r}" rx="${r * 0.62}" ry="${r * 0.9}" fill="${petal}" transform="rotate(${a} ${cx} ${cy})"/>`).join('')}<circle cx="${cx}" cy="${cy}" r="${r * 0.55}" fill="${centre}"/>`;

const ART = {
  boss: `<path d="M12 24 6 8l14 9zM52 24l6-16-14 9z" fill="${G}"/><circle cx="32" cy="36" r="22" fill="${W}"/><circle cx="24" cy="32" r="5" fill="${D}"/><circle cx="40" cy="32" r="5" fill="${D}"/><path d="M20 45q12 10 24 0z" fill="${D}"/><path d="m26 46 3 6 3-5 3 5 3-6z" fill="${W}"/>`,
  shield: `<path d="M32 5 54 13v18c0 15-10 24-22 28C20 55 10 46 10 31V13z" fill="${W}"/><path d="M32 12v40c9-4 15-11 15-21V18z" fill="${D}"/>${star(32, 31, 11, G)}`,
  bolt: `<circle cx="32" cy="32" r="27" fill="${D}"/><path d="M36 6 14 36h15l-4 22 24-32H34z" fill="${G}"/>`,
  ball: `<circle cx="32" cy="32" r="25" fill="${W}"/><polygon points="32,21 43,29 39,42 25,42 21,29" fill="${D}"/><path d="M32 21V8M43 29l12-5M39 42l8 11M25 42l-8 11M21 29 9 24" stroke="${D}" stroke-width="3"/>`,
  ladder: `<path d="M20 58 26 8M44 58 38 8" stroke="${W}" stroke-width="5" stroke-linecap="round"/><path d="M22 46h20M23 35h18M24 24h16" stroke="${W}" stroke-width="4" stroke-linecap="round"/>${star(50, 14, 10, G)}`,
  chest: `<rect x="8" y="28" width="48" height="28" rx="6" fill="${W}"/><path d="M8 30c0-12 10-18 24-18s24 6 24 18z" fill="${G}"/><rect x="27" y="26" width="10" height="14" rx="3" fill="${D}"/><circle cx="50" cy="10" r="5" fill="${G}"/><circle cx="14" cy="12" r="3" fill="${W}"/>`,
  cards: `<rect x="8" y="14" width="30" height="40" rx="7" fill="${W}" transform="rotate(-10 23 34)"/><rect x="28" y="12" width="30" height="40" rx="7" fill="${G}" transform="rotate(9 43 32)"/><path d="M43 41c-12-8-9-18 0-13 9-5 12 5 0 13z" fill="${P}"/>`,
  flower: `<path d="M32 34v24" stroke="${W}" stroke-width="4" stroke-linecap="round"/><path d="M32 50c-12 0-14-8-14-8s12-3 14 8zM32 46c12 0 14-9 14-9s-13-3-14 9z" fill="${W}"/>${flower(P, G, 32, 22, 10)}`,
  map: `<path d="M6 14 22 8l20 6 16-6v42l-16 6-20-6-16 6z" fill="${W}"/><path d="M22 8v42M42 14v42" stroke="${D}" stroke-width="2"/><path d="M14 42q10-18 20-10t16-12" stroke="${D}" stroke-width="3" fill="none" stroke-dasharray="4 4"/><circle cx="50" cy="20" r="6" fill="${P}"/>`,
  star: `${star(32, 34, 26, G)}${star(12, 14, 8, W)}${star(52, 14, 8, W)}`,
  ghost: `<path d="M12 56V28a20 20 0 0 1 40 0v28l-7-6-6 6-7-6-7 6-6-6z" fill="${W}"/><circle cx="24" cy="28" r="5" fill="${D}"/><circle cx="40" cy="28" r="5" fill="${D}"/><circle cx="18" cy="38" r="4" fill="${P}"/><circle cx="46" cy="38" r="4" fill="${P}"/>`,
  badge: `<rect x="12" y="6" width="40" height="52" rx="8" fill="${W}"/><circle cx="32" cy="24" r="9" fill="${D}"/><path d="M19 46c2-11 24-11 26 0z" fill="${D}"/>${star(46, 12, 9, G)}`,
  flask: `<path d="M24 8h16M27 8v18L12 50c-2 4 0 8 5 8h30c5 0 7-4 5-8L37 26V8" fill="${W}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/><path d="M19 40h26l7 11c1 2 0 4-3 4H15c-3 0-4-2-3-4z" fill="${P}"/><circle cx="28" cy="46" r="3" fill="${W}"/><circle cx="37" cy="50" r="2" fill="${W}"/>`,
  duel: `<circle cx="20" cy="30" r="15" fill="${W}"/><circle cx="44" cy="38" r="15" fill="${G}"/><circle cx="15" cy="28" r="2.5" fill="${D}"/><circle cx="25" cy="28" r="2.5" fill="${D}"/><path d="M14 35q6 5 12 0" stroke="${D}" stroke-width="2.5" fill="none"/><circle cx="39" cy="36" r="2.5" fill="${D}"/><circle cx="49" cy="36" r="2.5" fill="${D}"/><path d="M38 43q6 5 12 0" stroke="${D}" stroke-width="2.5" fill="none"/>${star(50, 12, 8, P)}`,
  vs: `<circle cx="32" cy="32" r="27" fill="rgba(255,255,255,.1)" stroke="#7dd3fc" stroke-width="2" stroke-dasharray="6 5"/><path d="M20 4 6 30h9l-4 18 19-28h-9z" fill="${G}"/><path d="M50 16 36 40h9l-4 20 19-28h-9z" fill="#38e1ff"/><text x="32" y="40" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="20" font-weight="900" fill="${W}" stroke="#141a3c" stroke-width="4" paint-order="stroke">VS</text>`,
  ask: `<rect x="10" y="10" width="44" height="44" rx="12" fill="${W}" transform="rotate(-7 32 32)"/><path d="M24 26c0-11 17-11 17-1 0 6-9 6-9 13" stroke="${D}" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="32" cy="47" r="4" fill="${D}"/>${star(52, 12, 9, G)}`,
  gem: `<path d="M18 10h28l12 16-26 30L6 26z" fill="#5ad1ff"/><path d="M6 26h52L32 56z" fill="#2aa8f2"/><path d="m18 10 6 16-18 0zM46 10l-6 16h18z" fill="#8be0ff"/>`,
};

export const art = (name) => svg(ART[name] || ART.star);
export const plant = (petal) => svg(`<path d="M32 34v26" stroke="#4ade80" stroke-width="4" stroke-linecap="round"/><path d="M32 52c-13 0-15-9-15-9s13-3 15 9zM32 48c13 0 15-10 15-10s-14-3-15 10z" fill="#4ade80"/>${flower(petal, G, 32, 24, 11)}`);
export const sprout = (stage) => svg(`<ellipse cx="32" cy="58" rx="20" ry="5" fill="#8b5a3c"/><path d="M32 58V${56 - stage * 26}" stroke="#4ade80" stroke-width="4" stroke-linecap="round"/><path d="M32 ${58 - stage * 18}c-12 0-13-9-13-9s12-2 13 9zM32 ${58 - stage * 22}c12 0 13-10 13-10s-12-2-13 10z" fill="#4ade80"/>`);

// metal rank crests: a cut hexagon with the tier's colours; more stars the higher the tier
const METAL = { 'ব্রোঞ্জ': ['#f0b27a', '#a45a24', 1], 'সিলভার': ['#f1f5f9', '#7c8aa0', 2], 'গোল্ড': ['#ffe58a', '#c58a12', 3], 'প্লাটিনাম': ['#c9fbf4', '#2f9e96', 3], 'ডায়মন্ড': ['#bfe9ff', '#3b6fe0', 4], 'মাস্টার': ['#f3c6ff', '#8b2fd6', 5] };
export function crest(tier) {
  const [light, dark, n] = METAL[tier] || METAL['ব্রোঞ্জ'];
  const stars = Array.from({ length: n }, (_, i) => star(32 + (i - (n - 1) / 2) * 8, 50, 3.6, '#fff')).join('');
  return `<svg class="crest" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 2 58 17v30L32 62 6 47V17z" fill="${dark}"/><path d="M32 7 53 19v26L32 57 11 45V19z" fill="${light}"/><path d="M32 7 53 19 32 32 11 19z" fill="#fff" opacity=".45"/><path d="M32 32 53 45 32 57z" fill="${dark}" opacity=".35"/><path d="M32 16 44 28 32 44 20 28z" fill="${dark}"/><path d="M32 16 44 28H20z" fill="#fff" opacity=".55"/>${stars}</svg>`;
}
