// Règles du Duel éclair : lien de défi, barème, série et XP (le serveur note avec ce même fichier). Aucune dépendance à la page ni au réseau.
import { FAMILIES, trapFromSeed } from './traps.js';

export const DURATION = 30;            // secondes
export const MAX_SCORE = 200;
const MAX_SEED = 0x7fffffff;

// Lien de défi (v2.4.1) : un identifiant opaque ; le piège, le score et le temps restent sur le serveur.
export const isChallengeId = (v) => typeof v === 'string' && /^[0-9a-z]{10}$/.test(v);
export const challengeIdFrom = (url) => /\/d\/([0-9a-z]{10})(?![0-9a-z])/.exec(String(url ?? ''))?.[1] ?? null;
export const challengeUrl = (base, id) => `${String(base).replace(/\/+$/, '')}/d/${id}`;

// Une mauvaise réponse vaut 0. Une bonne : 100 points + vitesse (100 à 0 s, 0 à 30 s).
export function scoreOf(correct, ms) {
  if (!correct) return { victory: 0, speed: 0, total: 0 };
  const speed = Math.max(0, Math.round(100 * (1 - ms / (DURATION * 1000))));
  return { victory: 100, speed, total: 100 + speed };
}
export const xpGain = (correct, streak) => (correct ? 10 + 2 * Math.min(5, Math.max(0, streak - 1)) : 1);

export const emptyDuel = () => ({ xp: 0, streak: 0, best: 0, played: 0, right: 0, seen: {} });
// Entraînement hors ligne (non vérifié, reste sur l'appareil). Enregistre une réponse. Un piège déjà joué (même graine) ne rapporte plus rien : on rend le premier résultat.
export function record(state, seed, choice, ms) {
  const st = { ...emptyDuel(), ...state, seen: { ...(state?.seen ?? {}) } };
  const key = String(seed);
  if (st.seen[key]) return { state: st, result: { ...st.seen[key], again: true } };
  const trap = trapFromSeed(seed), correct = !!trap.choices[choice]?.ok;
  const pts = scoreOf(correct, ms);
  st.played += 1; if (correct) st.right += 1;
  st.streak = correct ? st.streak + 1 : 0; st.best = Math.max(st.best, st.streak);
  const xp = xpGain(correct, st.streak); st.xp += xp;
  const result = { choice, ms, correct, ...pts, xp, streak: st.streak };
  st.seen[key] = result;
  const keys = Object.keys(st.seen); if (keys.length > 200) delete st.seen[keys[0]];
  return { state: st, result: { ...result, again: false } };
}
// Nouvelle graine, d'une famille différente des dernières jouées
export function newSeed(recent = [], rnd = Math.random) {
  const avoid = new Set(recent.slice(-6));
  for (let i = 0; i < 40; i++) { const s = Math.floor(rnd() * MAX_SEED); if (!avoid.has(s % FAMILIES)) return s; }
  return Math.floor(rnd() * MAX_SEED);
}
