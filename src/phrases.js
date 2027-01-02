// Phrases rapides (v2.7) : liste fermée, aucun texte libre. Le serveur ne reçoit qu'un numéro ; chacun lit dans sa langue.
// Ne jamais changer l'ordre (les numéros circulent entre joueurs) ; ajouter à la fin et mettre à jour PHRASES dans server/wsgi.py.
import { getLang } from './i18n.js';
import { settings } from './store.js';

export const PHRASES = [
  ['Bien joué, belle démonstration !', 'Well played, nice proof!'],
  ['Vérifie ton domaine.', 'Check your domain.'],
  ['Attention : ln(x) exige x > 0.', 'Careful: ln(x) needs x > 0.'],
  ['Je me défends avec |x|.', 'I defend with |x|.'],
  ['On passe dans ℂ ?', 'Shall we move to ℂ?'],
  ['Reste dans ℝ !', 'Stay in ℝ!'],
  ['La série diverge, protège-toi !', 'The series diverges, take cover!'],
  ['Ça converge, tiens bon.', 'It converges, hold on.'],
  ['CQFD !', 'QED!'],
  ['À toi de composer.', 'Your turn to compose.'],
  ['Prêt ?', 'Ready?'],
  ['Une revanche ?', 'Rematch?'],
  ['👏', '👏'],
  ['🤔', '🤔'],
  ['🔥', '🔥'],
  ['😅', '😅'],
];
export const phrase = (k) => PHRASES[k]?.[getLang() === 'en' ? 1 : 0] ?? '';
// Favorites (jusqu'à 8) d'abord, puis le reste
export function ordered() {
  const fav = (settings().favPhrases ?? []).filter((k) => PHRASES[k]);
  return [...fav, ...PHRASES.map((_, k) => k).filter((k) => !fav.includes(k))];
}
