// Musique d'ambiance générée en direct (WebAudio) : aucun fichier, hors ligne, libre de droits.
// Plusieurs morceaux générés en boucle (menu, combat, tension, victoire, défaite), choisis automatiquement ou dans les réglages.
// Chaque morceau = progression d'accords + motif d'arpège + percussions ; l'horloge de temps (beat) sert aussi à faire danser les personnages.
import { settings } from './store.js';

let ctx = null, master = null, mode = 'off', timer = 0, nextT = 0, step = 0, want = 'menu', cur = null, trackT0 = 0, lastId = '';
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const SHAPES = { m: [0, 7, 12, 15, 19, 24], M: [0, 7, 12, 16, 19, 24], d: [0, 6, 12, 15, 18, 24] };
export const chordNotes = (bassMidi, type) => SHAPES[type].map((i) => bassMidi + 12 + i);

// bpm : noires par minute ; prog : [basse MIDI, type d'accord] ; patt : indices d'arpège sur 8 croches (null = silence)
export const TRACKS = [
  { id: 'aube', name: 'Aube', mode: 'menu', bpm: 62, prog: [[38, 'm'], [34, 'M'], [41, 'M'], [36, 'M']], patt: [0, 1, 2, 3, 4, 5, 4, 3], vol: 0.055 },
  { id: 'horizon', name: 'Horizon', mode: 'menu', bpm: 70, prog: [[33, 'm'], [29, 'M'], [36, 'M'], [31, 'M']], patt: [0, 2, 1, 3, 2, 4, 3, 5], vol: 0.055 },
  { id: 'etoiles', name: 'Étoiles', mode: 'menu', bpm: 56, prog: [[36, 'M'], [33, 'm'], [29, 'M'], [31, 'M']], patt: [0, 1, 2, 4, 3, 2, 1, 2], vol: 0.05 },
  { id: 'theoreme', name: 'Théorème', mode: 'battle', bpm: 84, prog: [[38, 'm'], [34, 'M'], [41, 'M'], [36, 'M']], patt: [0, 2, 3, 4, 3, 2, 4, 5], timp: [0, 4], vol: 0.06 },
  { id: 'corollaire', name: 'Corollaire', mode: 'battle', bpm: 96, prog: [[40, 'm'], [36, 'M'], [43, 'M'], [38, 'M']], patt: [0, 3, 2, 4, 3, 5, 4, 2], timp: [0, 4, 6], vol: 0.058 },
  { id: 'lemme', name: 'Lemme', mode: 'battle', bpm: 90, prog: [[43, 'm'], [39, 'M'], [34, 'M'], [41, 'M']], patt: [0, 2, 4, 2, 3, 5, 3, 2], timp: [0, 3, 4], vol: 0.058 },
  { id: 'recurrence', name: 'Récurrence', mode: 'battle', bpm: 100, prog: [[45, 'm'], [43, 'M'], [41, 'M'], [40, 'M']], patt: [0, 2, 4, 5, 4, 2, 3, 1], timp: [0, 4], vol: 0.058 },
  { id: 'tension', name: 'Tension', mode: 'tension', bpm: 112, prog: [[38, 'm'], [35, 'd'], [31, 'm'], [33, 'M']], patt: [0, 2, 0, 3, 0, 4, 0, 3], timp: [0, 2, 4, 6], pulse: true, vol: 0.06 },
  { id: 'victoire', name: 'Victoire', mode: 'victory', bpm: 104, prog: [[36, 'M'], [41, 'M'], [43, 'M'], [36, 'M']], patt: [0, 2, 4, 5, 4, 5, 3, 5], timp: [0], vol: 0.065 },
  { id: 'defaite', name: 'Défaite', mode: 'defeat', bpm: 54, prog: [[38, 'm'], [31, 'm'], [33, 'M'], [38, 'm']], patt: [0, null, 2, null, 4, null, 3, null], vol: 0.05 },
];
export const tracksOf = (m) => TRACKS.filter((t) => t.mode === m);
// choix du morceau : réglage fixe s'il existe, sinon tirage différent du précédent
export function chooseTrack(m, pref = 'auto', avoid = '', rnd = Math.random) {
  const list = tracksOf(m);
  if (!list.length) return null;
  const fixed = list.find((t) => t.id === pref);
  if (fixed) return fixed;
  const others = list.filter((t) => t.id !== avoid);
  return (others.length ? others : list)[Math.floor(rnd() * (others.length || list.length))];
}

function init() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -20; lim.knee.value = 12; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.2;
  // ambiance légère : un écho filtré (beaucoup moins coûteux qu'une réverbération à convolution)
  const dl = ctx.createDelay(1); dl.delayTime.value = 0.31;
  const fb = ctx.createGain(); fb.gain.value = 0.32;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
  const wet = ctx.createGain(); wet.gain.value = 0.28;
  master.connect(lim); master.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(lim);
  lim.connect(ctx.destination);
  verb = null;
}
function pluck(f, t, dur, vol) { // harpe / piano doux
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}
function pad(notes, t, dur, vol) { // cordes : sinus + triangle superposés, attaque lente (sans dents de scie : plus de grésillements)
  for (const n of notes) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = midi(n); o.detune.value = n % 2 ? 5 : -5;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
}
function bass(n, t, dur, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = midi(n);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function timp(t, vol) { // timbale feutrée
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.25);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.55);
}

// Une mesure = 8 croches ; renvoie sa durée
function bar(t0, idx, tr) {
  const e = 60 / tr.bpm / 2, ci = idx % tr.prog.length, [bs, ty] = tr.prog[ci], ch = chordNotes(bs, ty);
  tr.patt.forEach((p, i) => { if (p !== null) pluck(midi(ch[p]), t0 + i * e, e * 4, tr.vol); });
  if (tr.mode !== 'menu' || idx % 2 === 0) pad(ch.slice(1, 4), t0, e * 8 + 0.4, 0.014);
  if (tr.pulse) for (let i = 0; i < 8; i++) bass(bs, t0 + i * e, e * 0.9, i % 2 ? 0.05 : 0.09);
  else bass(bs, t0, e * 7, 0.11);
  (tr.timp ?? []).forEach((o, i) => timp(t0 + o * e, i === 0 ? 0.17 : 0.11));
  if (tr.mode === 'menu' && idx % 4 === 3) pluck(midi(ch[5] + 12), t0 + e * 6, e * 5, 0.035);
  return e * 8;
}
function startTrack(m, at) {
  const s = settings();
  const pref = m === 'battle' ? s.trackBattle : m === 'menu' ? s.trackMenu : 'auto';
  const tr = chooseTrack(m, pref ?? 'auto', lastId);
  if (!tr) return;
  cur = tr; lastId = tr.id; step = 0; nextT = at; trackT0 = at;
}
function tick() {
  if (!ctx || mode === 'off' || !cur) return;
  // rotation automatique : un nouveau morceau du même type toutes les 28 mesures (si aucun morceau fixe)
  if (step >= 28 && (mode === 'menu' || mode === 'battle')) { const pf = mode === 'battle' ? settings().trackBattle : settings().trackMenu; if (!pf || pf === 'auto') startTrack(mode, nextT); }
  while (nextT < ctx.currentTime + 1.6) { nextT += bar(Math.max(nextT, ctx.currentTime + 0.05), step++, cur); }
}
let duckF = 1, lobbyF = 1;
function applyVol() {
  if (!ctx) return;
  const s = settings(), v = s.music === false || want === 'off' ? 0 : (s.musicVol ?? 0.6) * 0.32 * duckF * lobbyF;
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(master.gain.value, t);
  master.gain.linearRampToValueAtTime(v, t + 0.6);
}
let armed = false;
export const music = {
  // premier geste de l'utilisateur : la musique est autorisée
  arm() { armed = true; this.play(want); },
  go(m) { want = m; if (armed) this.play(m); },
  // ne démarre qu'après un geste de l'utilisateur (règle des navigateurs)
  play(m) {
    want = m;
    try {
      init(); if (ctx.state === 'suspended') ctx.resume();
      if (mode !== m || !cur) { mode = m; startTrack(m, ctx.currentTime + 0.1); }
      if (!timer) timer = setInterval(tick, 300);
      tick(); applyVol();
    } catch { /* audio indisponible */ }
  },
  // morceau suivant du même type (bouton ⏭)
  next() { try { if (ctx && (mode === 'menu' || mode === 'battle')) { const keep = settings(); void keep; startTrack(mode, ctx.currentTime + 0.1); tick(); } } catch { /* ignoré */ } },
  trackName() { return cur ? cur.name : ''; },
  // horloge de temps : null si la musique ne joue pas (alors les personnages ne dansent pas « pour le plaisir »)
  beat() {
    if (!ctx || !cur || mode === 'off' || ctx.state !== 'running') return null;
    const s = settings();
    if (s.music === false || (s.musicVol ?? 0.6) <= 0) return null;
    const bt = (ctx.currentTime - trackT0) * cur.bpm / 60;
    if (bt < 0) return null;
    return { b: Math.floor(bt), ph: bt % 1, bpm: cur.bpm };
  },
  refresh() { applyVol(); },
  // baisse la musique pendant qu'une voix parle
  lobby(on) { const f = on ? 1.35 : 1; if (f !== lobbyF) { lobbyF = f; applyVol(); } }, // le lobby est un peu plus fort
  duck(on) { duckF = on ? 0.35 : 1; applyVol(); },
  pause(on) { try { if (!ctx) return; on ? ctx.suspend() : ctx.resume(); } catch { /* ignoré */ } },
};
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) music.pause(true); else music.pause(false); });
