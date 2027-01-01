// Classes et rangs (même échelle que Math Quiz Comores : de la 6ᵉ à l'université ; rangs de Bronze à Leadership).
// ATTENTION : la répartition précise des classes et les seuils de rangs sont à valider avec la page Math Quiz Comores ; tout est dans ce tableau.
const tx = (fr, en) => ({ fr, en });

// level : niveau du moteur (0 Collège, 1 Lycée, 2 L1, 3 L2 et plus) qui débloque les cartes
export const CLASSES = [
  { id: '6e', cycle: 'college', level: 0, name: tx('6ᵉ', 'Grade 6'), themes: tx('nombres, domaine, racine carrée', 'numbers, domain, square root') },
  { id: '5e', cycle: 'college', level: 0, name: tx('5ᵉ', 'Grade 7'), themes: tx('signes, carrés, valeur absolue', 'signs, squares, absolute value') },
  { id: '4e', cycle: 'college', level: 0, name: tx('4ᵉ', 'Grade 8'), themes: tx('composer, translater, homothétie', 'composition, shifts, scaling') },
  { id: '3e', cycle: 'college', level: 0, name: tx('3ᵉ', 'Grade 9'), themes: tx('racines, boucliers ℕ ℤ ℚ, fonctions', 'roots, ℕ ℤ ℚ shields, functions') },
  { id: '2nde', cycle: 'lycee', level: 1, name: tx('2nde', 'Grade 10'), themes: tx('exp, ln, domaines de définition', 'exp, ln, domains') },
  { id: '1ere', cycle: 'lycee', level: 1, name: tx('1ʳᵉ', 'Grade 11'), themes: tx('dérivation, primitives, trous', 'derivatives, primitives, holes') },
  { id: 'tle', cycle: 'lycee', level: 1, name: tx('Terminale', 'Grade 12'), themes: tx('réciproques, limites, réparations', 'inverses, limits, repairs') },
  { id: 'l1', cycle: 'univ', level: 2, name: tx('L1', 'Year 1'), themes: tx('ℂ, séries, critères', 'ℂ, series, tests') },
  { id: 'l2', cycle: 'univ', level: 3, name: tx('L2', 'Year 2'), themes: tx('séries entières, rayon de convergence', 'power series, radius of convergence') },
  { id: 'l3', cycle: 'univ', level: 3, name: tx('L3', 'Year 3'), themes: tx('synthèse et soutenance', 'synthesis and defence') },
];
export const CYCLES = { college: tx('Collège', 'Middle school'), lycee: tx('Lycée', 'High school'), univ: tx('Université', 'University') };
export const classIndex = (id) => Math.max(0, CLASSES.findIndex((c) => c.id === id));
export const classById = (id) => CLASSES[classIndex(id)];

export const RANKS = [
  { id: 'bronze', min: 0, ico: '🥉', name: tx('Bronze', 'Bronze') },
  { id: 'argent', min: 150, ico: '🥈', name: tx('Argent', 'Silver') },
  { id: 'or', min: 400, ico: '🥇', name: tx('Or', 'Gold') },
  { id: 'platine', min: 800, ico: '💠', name: tx('Platine', 'Platinum') },
  { id: 'diamant', min: 1400, ico: '💎', name: tx('Diamant', 'Diamond') },
  { id: 'maitre', min: 2200, ico: '🏵️', name: tx('Maître', 'Master') },
  { id: 'legende', min: 3300, ico: '🔥', name: tx('Légende', 'Legend') },
  { id: 'leadership', min: 5000, ico: '👑', name: tx('Leadership', 'Leadership') },
];

// XP calculé à partir de la progression enregistrée (aucun compteur à désynchroniser)
export function xpFrom(pr, stats = {}) {
  const sum = (o, k) => Object.values(o ?? {}).reduce((a, v) => a + (typeof v === 'number' ? v : (v?.[k] ?? 0)), 0);
  const stages = sum(pr.stages) * 30, puzzles = sum(pr.puzzles) * 20;
  const daily = Object.values(pr.daily ?? {}).reduce((a, d) => a + (d.stars ?? 0) * 25 + (d.dom ? 20 : 0) + (d.ser ? 20 : 0), 0);
  const trials = Object.values(pr.trials ?? {}).reduce((a, v) => a + (v.xp ?? 0), 0);
  const battle = sum(pr.battle, 'stars') * 40;
  return stages + puzzles + daily + trials + battle + (stats.wins ?? 0) * 10 + (pr.duel?.xp ?? 0);
}
export function rankOf(xp) {
  let i = 0;
  RANKS.forEach((r, k) => { if (xp >= r.min) i = k; });
  const cur = RANKS[i], next = RANKS[i + 1] ?? null;
  return { rank: cur, next, pct: next ? Math.round(((xp - cur.min) / (next.min - cur.min)) * 100) : 100, toNext: next ? next.min - xp : 0 };
}
