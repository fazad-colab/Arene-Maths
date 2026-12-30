import { sanitizeOutfit, accToOutfit } from './wardrobe.js';
// Stockage local (localStorage) avec repli en mémoire : rien ne quitte l'appareil.
const mem = {};
export const store = {
  get(k, d) {
    try { const v = localStorage.getItem(k); return v === null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch { return k in mem ? mem[k] : d; }
  },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch { /* ignoré */ } },
};

export const settings = () => ({ lang: 'fr', sound: true, vibrate: true, react: 4, hud: 1, huds: {}, music: true, musicVol: 0.6, perf: 'auto', profile: null, trackBattle: 'auto', trackMenu: 'auto', coach: true, dance: true, chatTeam: true, chatFoe: true, voice: true, voiceVol: 0.9, ...store.get('omnimath.settings', {}) });
export const saveSettings = (patch) => { store.set('omnimath.settings', { ...settings(), ...patch }); if (patch && 'profile' in patch) { try { document.dispatchEvent(new Event('omnimath:look')); } catch { /* hors navigateur */ } } };

export const progress = () => {
  const p = store.get('omnimath.progress', {});
  return { stages: {}, puzzles: {}, daily: {}, trials: {}, counter: { best: 0, plays: 0 }, tuto: false, ...p };
};
export const saveProgress = (p) => store.set('omnimath.progress', p);

export const stats = () => ({ games: 0, wins: 0, moves: 0, fails: {}, ...store.get('omnimath.stats', {}) });
export function bumpStats(fn) { const s = stats(); fn(s); store.set('omnimath.stats', s); }

export const getCodex = () => new Set(store.get('omnimath.codex', []));
export function discover(id) { const s = getCodex(); if (!s.has(id)) { s.add(id); store.set('omnimath.codex', [...s]); } }

export const getHistory = () => store.get('omnimath.history', []);
export function pushHistory(entry) { store.set('omnimath.history', [entry, ...getHistory()].slice(0, 8)); }

export const DEFAULT_PROFILE = { name: '', color: '#93c5fd', acc: 'none', outfit: {}, pitch: 1, allies: ['', ''], alliesLook: [{ color: '#5ab0ff', outfit: {} }, { color: '#5ab0ff', outfit: {} }], teamColor: '#5ab0ff', teamName: '', cls: '3e' };
// Profil complet : migre l'ancien accessoire unique vers la tenue, garde 2 coéquipiers avec leur propre apparence
export const getProfile = () => {
  const raw = settings().profile || {};
  const p = { ...DEFAULT_PROFILE, ...raw, allies: [...(raw.allies ?? ['', ''])] };
  p.outfit = sanitizeOutfit(raw.outfit ?? accToOutfit(raw.acc));
  p.alliesLook = [0, 1].map((i) => { const a = raw.alliesLook?.[i] ?? {}; return { color: a.color || raw.teamColor || DEFAULT_PROFILE.teamColor, outfit: sanitizeOutfit(a.outfit) }; });
  return p;
};

export const getTeacher = () => store.get('omnimath.teacher', null);
export const setTeacher = (v) => store.set('omnimath.teacher', v);
