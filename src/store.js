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
export const saveSettings = (patch) => store.set('omnimath.settings', { ...settings(), ...patch });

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

export const DEFAULT_PROFILE = { name: '', color: '#93c5fd', acc: 'none', pitch: 1, allies: ['', ''], teamColor: '#5ab0ff', teamName: '', cls: '3e' };
export const getProfile = () => ({ ...DEFAULT_PROFILE, ...(settings().profile || {}), allies: [...(settings().profile?.allies ?? ['', ''])] });

export const getTeacher = () => store.get('omnimath.teacher', null);
export const setTeacher = (v) => store.set('omnimath.teacher', v);
