// Campagne : 10 étapes, étoiles selon le résultat. Les données sont séparées de l'interface.
import { winner, MAX_ROUNDS, pvF } from './engine/game.js';

const tx = (fr, en) => ({ fr, en });

// cls : indice de classe (0 = 6ᵉ … 9 = L3) ; allowed : cartes autorisées (la leçon du combat) ; null = toutes celles du niveau.
export const STAGES = [
  { id: 's1', cls: 0, mode: 'solo', level: 0, diff: 'facile', title: tx('6ᵉ : premiers pas', '6th grade: first steps'), text: tx('Un duel simple : coupez son domaine avec √.', 'A simple duel: cut his domain with √.') },
  { id: 's11', cls: 1, mode: 'solo', level: 0, diff: 'facile', allowed: ['sq', 'sqrt', 'abs', 'shift', 'scale'], title: tx('5ᵉ : l’atelier des carrés', '7th grade: the squares workshop'), text: tx('Carré, valeur absolue, racine : trois cartes, un seul signe à retenir.', 'Square, absolute value, root: three cards, one sign to remember.') },
  { id: 's2', cls: 2, mode: 'solo', level: 0, diff: 'normal', title: tx('4ᵉ : duel de collège', '8th grade: middle-school duel'), text: tx('Il se protège avec des boucliers ℕ ℤ ℚ.', 'He protects himself with ℕ ℤ ℚ shields.') },
  { id: 's12', cls: 2, mode: 'solo', level: 0, diff: 'normal', allowed: ['inv', 'shift', 'scale', 'sqrt', 'sq'], title: tx('4ᵉ : chasseur de zéros', '8th grade: zero hunter'), text: tx('Chaque 1/g ouvre un trou là où g s’annule. Placez-les bien.', 'Each 1/g opens a hole where g vanishes. Place them well.') },
  { id: 's3', cls: 3, mode: 'duo', level: 0, diff: 'facile', role: 'algebriste', title: tx('3ᵉ : première équipe', '9th grade: first team'), text: tx('Vous et un allié contre deux adversaires.', 'You and an ally against two opponents.') },
  { id: 's13', cls: 3, mode: 'duo', level: 0, diff: 'normal', role: 'ensembliste', allowed: ['shield', 'deployR', 'sqrt', 'sq', 'abs', 'shift'], title: tx('3ᵉ : les boucliers en équipe', '9th grade: shields as a team'), text: tx('Un bouclier protège, déployer ℝ le lève : à vous de choisir quand.', 'A shield protects, deploying ℝ lifts it: you choose when.') },
  { id: 's4', cls: 4, mode: 'solo', level: 1, diff: 'normal', title: tx('2nde : exp et ln', '10th grade: exp and ln'), text: tx('ln coupe, exp protège. Essayez aussi la réciproque.', 'ln cuts, exp protects. Try the inverse too.') },
  { id: 's14', cls: 4, mode: 'solo', level: 1, diff: 'normal', allowed: ['exp', 'ln', 'shift', 'sq', 'sqrt'], title: tx('2nde : le duel exp / ln', '10th grade: the exp / ln duel'), text: tx('Seulement cinq cartes : toutes les conditions de signe y passent.', 'Only five cards: every sign condition comes into play.') },
  { id: 's5', cls: 5, mode: 'duo', level: 1, diff: 'normal', role: 'analyste', title: tx('1ʳᵉ : dérivées et primitives', '11th grade: derivatives and primitives'), text: tx('Un trou bloque les primitives.', 'A hole blocks primitives.') },
  { id: 's15', cls: 5, mode: 'solo', level: 1, diff: 'normal', allowed: ['deriv', 'integral', 'inv', 'abs', 'shift', 'sq', 'exp'], title: tx('1ʳᵉ : dérivées contre trous', '11th grade: derivatives against holes'), text: tx('|x| ne se dérive pas en 0, 1/x ne s’intègre pas en 0 : utilisez-le.', '|x| is not differentiable at 0, 1/x cannot be integrated at 0: use it.') },
  { id: 's6', cls: 6, mode: 'solo', level: 1, diff: 'difficile', title: tx('Terminale : séries sérieuses', '12th grade: serious series'), text: tx('Convergente : bornée. Divergente : le lanceur trinque.', 'Convergent: bounded. Divergent: the caster pays.') },
  { id: 's16', cls: 6, mode: 'duo', level: 1, diff: 'difficile', role: 'analyste', allowed: ['finv', 'exp', 'ln', 'sq', 'sqrt', 'shift', 'prolong', 'factor'], title: tx('Terminale : réciproques et réparations', '12th grade: inverses and repairs'), text: tx('g⁻¹ exige la bijectivité ; un trou se répare par prolongement.', 'g⁻¹ needs bijectivity; a hole is repaired by continuous extension.') },
  { id: 's7', cls: 7, mode: 'solo', level: 2, diff: 'normal', title: tx('L1 : le plan complexe', 'Year 1: the complex plane'), text: tx('ℂ lève les signes mais détruit l’ordre. Critères de d’Alembert.', 'ℂ lifts signs but destroys order. d’Alembert’s test.') },
  { id: 's17', cls: 7, mode: 'solo', level: 2, diff: 'normal', allowed: ['deployC', 're', 'im', 'abs', 'thr', 'sqrt', 'shift', 'sq'], title: tx('L1 : sans ordre dans ℂ', 'Year 1: no order in ℂ'), text: tx('Aucun seuil dans ℂ : Re et |·| servent de passerelles vers ℝ.', 'No thresholds in ℂ: Re and |·| are bridges back to ℝ.') },
  { id: 's8', cls: 7, mode: 'team', level: 2, diff: 'normal', role: 'ensembliste', title: tx('L1 : équipe', 'Year 1: team'), text: tx('Trois contre trois.', 'Three against three.') },
  { id: 's9', cls: 8, mode: 'duo', level: 3, diff: 'normal', role: 'analyste', title: tx('L2 : rayon de convergence', 'Year 2: radius of convergence'), text: tx('Les séries entières coupent par des disques.', 'Power series cut with discs.') },
  { id: 's18', cls: 8, mode: 'duo', level: 3, diff: 'normal', role: 'ensembliste', allowed: ['deployC', 're', 'im', 'abs', 'thr', 'sqrt', 'shift', 'powgeo', 'powlog', 'sq'], title: tx('L2 : deux dans ℂ', 'Year 2: two in ℂ'), text: tx('À deux, l’un passe dans ℂ pendant que l’autre garde ℝ pour les seuils.', 'As a pair, one goes into ℂ while the other keeps ℝ for thresholds.') },
  { id: 's19', cls: 8, mode: 'solo', level: 3, diff: 'normal', allowed: ['series_geo', 'series_p', 'dalembert', 'cauchyroot', 'intcomp', 'powgeo', 'powlog', 'shift', 'sqrt'], title: tx('L2 : le duel des critères', 'Year 2: the duel of tests'), text: tx('Quand d’Alembert ne conclut pas (ℓ = 1), la comparaison série–intégrale prend le relais.', 'When d’Alembert does not conclude (ℓ = 1), the series–integral comparison takes over.') },
  { id: 's10', cls: 9, mode: 'team', level: 3, diff: 'difficile', role: 'analyste', title: tx('Le Jury', 'The Jury'), text: tx('Dernier combat : tout est permis.', 'Last fight: everything goes.') },
  { id: 's20', cls: 9, mode: 'team', level: 3, diff: 'difficile', role: 'ensembliste', title: tx('L3 : la soutenance', 'Year 3: the defence'), text: tx('Trois contre trois, tout le programme : une seule erreur de domaine et le jury sanctionne.', 'Three against three, the whole syllabus: one domain mistake and the jury penalises you.') },
];

export const stageById = (id) => STAGES.find((s) => s.id === id);

// 0 étoile : défaite ; 1 : victoire ; 2 : victoire avec ≥ 100 PV par allié restant ; 3 : et avant le tour 20 (pas de décision aux PV)
export function starsFor(G) {
  const w = winner(G);
  if (w !== 0) return 0;
  const mine = G.fighters.filter((f) => f.team === 0);
  const pv = mine.reduce((a, f) => a + (f.alive ? pvF(f) : 0), 0);
  let st = 1;
  if (pv >= 100 * mine.length) st = 2;
  if (st === 2 && G.verdict === undefined && G.round <= 20) st = 3;
  return st;
}

export const isUnlocked = (progress, i) => i === 0 || (progress.stages[STAGES[i - 1].id] ?? 0) >= 1;
export { MAX_ROUNDS };
