// Sons (WebAudio, aucun fichier) et vibrations. Désactivables dans les réglages.
import { settings } from './store.js';

let ctx = null;
function tone(freq, dur, type = 'sine', vol = 0.12, delay = 0, slide = 0) {
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.03);
}

const SFX = {
  click: () => tone(620, 0.05, 'square', 0.05),
  turn: () => tone(440, 0.07, 'sine', 0.07),
  hit: () => tone(240, 0.14, 'square', 0.12, 0, -140),
  bighit: () => { tone(170, 0.28, 'sawtooth', 0.14, 0, -110); tone(90, 0.3, 'square', 0.09, 0.05); },
  fail: () => { tone(150, 0.18, 'sawtooth', 0.11); tone(100, 0.24, 'sawtooth', 0.11, 0.13); },
  block: () => tone(880, 0.12, 'triangle', 0.12),
  star: () => tone(1200, 0.1, 'triangle', 0.09),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.13, i * 0.12)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.24, 'triangle', 0.12, i * 0.15)),
};

export function sfx(name) {
  if (!settings().sound) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    SFX[name]?.();
  } catch { /* audio indisponible */ }
}
export function buzz(pattern) {
  try { if (settings().vibrate && navigator.vibrate) navigator.vibrate(pattern); } catch { /* ignoré */ }
}

// Retour sensoriel pour le résultat d'un coup
export function feedback(result) {
  if (!result) return;
  if (result.rupture || result.ok === false) { sfx('fail'); buzz([60, 40, 60]); }
  else if (result.blocked) { sfx('block'); buzz(30); }
  else if (result.dPV >= 30) { sfx('bighit'); buzz(140); }
  else if (result.dPV >= 5) { sfx('hit'); buzz(50); }
  else sfx('click');
}
