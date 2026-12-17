// Small chimes for the games, made in the browser (no files). The student can switch them off.
let ac = null;
const TUNES = { right: [[660, 0], [880, 0.08]], wrong: [[200, 0]], combo: [[660, 0], [880, 0.07], [1100, 0.14]], win: [[523, 0], [659, 0.12], [784, 0.24], [1046, 0.36]] };

export const soundOn = () => localStorage.getItem('orbit_sound') !== '0';
export const setSound = (on) => localStorage.setItem('orbit_sound', on ? '1' : '0');

export function sound(name, step = 0) {
  if (!soundOn()) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    for (const [freq, at] of TUNES[name] || []) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = name === 'wrong' ? 'triangle' : 'sine';
      // a longer streak climbs the scale
      o.frequency.value = freq * 2 ** (Math.min(step, 8) / 12);
      g.gain.setValueAtTime(0.08, ac.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + at + 0.18);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + at);
      o.stop(ac.currentTime + at + 0.2);
    }
  } catch { /* no sound on this phone */ }
}
