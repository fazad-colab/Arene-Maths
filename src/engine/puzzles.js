// Puzzles, tutoriel et défi du jour. Chaque énoncé porte sa solution, vérifiée par les tests.
import { newGame, applyMove, startTurn, byId, pvF, CARDS } from './game.js';
import { holes } from './intervals.js';
import { makeRng } from '../ai.js';
import { PUZZLES2 } from './puzzles2.js';

export const ME = 't0p0', FOE = 't1p0';
const tx = (fr, en) => ({ fr, en });
const mv = (card, on, param) => ({ card, on, param });

const BASE = [
  // ---- Tutoriel ----
  { id: 'tuto1', tuto: true, level: 0, maxMoves: 1, allowed: ['sqrt'], goal: { foeMax: 105 },
    title: tx('1. Attaquer : la racine', '1. Attack: the square root'),
    intro: tx('Votre adversaire est la fonction g(x) = x, définie sur tous les réels : sa barre de vie est pleine. Une carte est une fonction f : en la jouant sur lui, on calcule f(g(x)). Jouez la carte « Racine » sur l’adversaire.',
      'Your opponent is the function g(x) = x, defined on all reals: its life bar is full. A card is a function f: playing it computes f(g(x)). Play the “Square root” card on the opponent.'),
    hint: tx('Touchez « Racine », puis « Jouer le coup ».', 'Tap “Square root”, then “Play the move”.'),
    explain: tx('√x n’existe pas pour x < 0 : tous les négatifs sont retirés du domaine. La moitié du domaine (au sens de la mesure de Cauchy) a disparu : l’adversaire passe de 200 à 100 PV. Aucune magie, juste le domaine de définition.',
      '√x does not exist for x < 0: every negative number is removed from the domain. Half of the domain (for the Cauchy measure) is gone: the opponent drops from 200 to 100 HP. No magic, just the domain of definition.'),
    solution: [mv('sqrt', 'foe')] },
  { id: 'tuto2', tuto: true, level: 1, maxMoves: 1, allowed: ['exp', 'shift', 'scale'], incoming: [{ card: 'ln' }], goal: { meMin: 199, meHolesMax: 0 },
    title: tx('2. Se défendre : exp contre ln', '2. Defend: exp against ln'),
    intro: tx('L’adversaire va lancer ln sur vous après votre coup. ln(y) n’existe que pour y > 0. Choisissez UNE carte à jouer sur vous-même pour ne rien perdre.',
      'The opponent will play ln on you after your move. ln(y) only exists for y > 0. Pick ONE card to play on yourself so that you lose nothing.'),
    hint: tx('Quelle fonction est toujours strictement positive ?', 'Which function is always strictly positive?'),
    explain: tx('Après exp, votre forme est eˣ > 0 pour tout x : ln(eˣ) existe partout et vaut x. La même carte attaque ou défend selon sa cible.',
      'After exp, your form is eˣ > 0 for every x: ln(eˣ) exists everywhere and equals x. The same card attacks or defends depending on its target.'),
    solution: [mv('exp', 'me')] },
  { id: 'tuto3', tuto: true, level: 0, maxMoves: 1, allowed: ['sq', 'shift', 'inv'], incoming: [{ card: 'sqrt' }], goal: { meMin: 160 },
    title: tx('3. Le piège √(x²)', '3. The √(x²) trap'),
    intro: tx('Une racine arrive sur vous. √y exige y ≥ 0. Une seule carte vous sauve, et elle ne fait pas ce qu’on croit : √(x²) = |x|, jamais x.',
      'A square root is coming at you. √y needs y ≥ 0. Exactly one card saves you, and it does not do what you might think: √(x²) = |x|, never x.'),
    hint: tx('Un carré est toujours positif ou nul.', 'A square is always non-negative.'),
    explain: tx('x² ≥ 0 pour tout réel x, donc √(x²) existe partout. Mais √(x²) = |x| : le signe est perdu (x² n’est pas injective). La protection a un prix : x² n’est pas injective, la jauge baisse un peu (200 → 175).',
      'x² ≥ 0 for every real x, so √(x²) exists everywhere. But √(x²) = |x|: the sign is lost (x² is not injective). Protection has a price: x² is not injective, the gauge drops a little (200 → 175).'),
    solution: [mv('sq', 'me')] },

  // ---- Puzzles ----
  { id: 'p1', level: 0, maxMoves: 2, allowed: ['shift', 'sqrt', 'scale', 'inv'], goal: { foeMax: 55 },
    title: tx('Deux coups pour couper', 'Two moves to cut'),
    intro: tx('Réduisez l’adversaire à 55 PV ou moins en 2 coups. Une seule racine lui en retire 100 ; il faut déplacer la coupure.', 'Reduce the opponent to 55 HP or less in 2 moves. One root removes 100; you have to move the cut.'),
    hint: tx('√(x−1) exige x ≥ 1. Quel est l’ordre des deux cartes ?', '√(x−1) needs x ≥ 1. In which order do the two cards go?'),
    explain: tx('Translation d’abord : g(x) = x − 1. Puis √ exige x − 1 ≥ 0, donc x ≥ 1 : il reste [1, +∞[, soit un quart du domaine : 50 PV. L’ordre compte : √ puis translation ne coupe rien de plus.', 'Translation first: g(x) = x − 1. Then √ needs x − 1 ≥ 0, so x ≥ 1: [1, +∞[ is left, a quarter of the domain: 50 HP. Order matters: √ then translation cuts nothing more.'),
    solution: [mv('shift', 'foe', -1), mv('sqrt', 'foe')] },
  { id: 'p2', level: 0, maxMoves: 1, allowed: ['inv', 'sq', 'shift', 'sqrt'], goal: { foeHolesMin: 1, foeMin: 150, foeMax: 175 },
    title: tx('Un trou : mesure nulle, continuité perdue', 'A hole: zero measure, continuity lost'),
    intro: tx('Créez un trou dans le domaine de l’adversaire sans toucher à la mesure de D : il doit rester entre 150 et 175 PV.', 'Punch a hole in the opponent’s domain without touching the measure of D: he must stay between 150 and 175 HP.'),
    hint: tx('Quelle carte interdit une seule valeur ?', 'Which card forbids a single value?'),
    explain: tx('1/g n’existe pas là où g = 0 : un point retiré a une mesure nulle (le domaine garde tout son poids) mais casse la continuité (et ici la monotonie), ce qui coûte des PV de propriétés. Un trou bloquera plus tard les cartes qui exigent un intervalle (∫, f⁻¹).', '1/g does not exist where g = 0: a removed point has zero measure (D keeps its full weight) but breaks continuity (and here monotonicity), which costs property HP. A hole later blocks cards that need an interval (∫, f⁻¹).'),
    solution: [mv('inv', 'foe')] },
  { id: 'p3', level: 1, maxMoves: 3, allowed: ['shift', 'ln', 'sqrt', 'exp', 'sq'], goal: { foeMax: 30 },
    title: tx('Chaîne de conditions', 'Chain of conditions'),
    intro: tx('Réduisez l’adversaire à 30 PV ou moins en 3 coups.', 'Reduce the opponent to 30 HP or less in 3 moves.'),
    hint: tx('ln(x−1) exige x > 1. Puis √(ln(x−1)) exige ln(x−1) ≥ 0.', 'ln(x−1) needs x > 1. Then √(ln(x−1)) needs ln(x−1) ≥ 0.'),
    explain: tx('x − 1 > 0 donne x > 1. Puis ln(x−1) ≥ 0 donne x − 1 ≥ 1, soit x ≥ 2. Chaque carte ajoute sa condition à celles d’avant.', 'x − 1 > 0 gives x > 1. Then ln(x−1) ≥ 0 gives x − 1 ≥ 1, i.e. x ≥ 2. Each card adds its condition to the previous ones.'),
    solution: [mv('shift', 'foe', -1), mv('ln', 'foe'), mv('sqrt', 'foe')] },
  { id: 'p4', level: 1, maxMoves: 2, allowed: ['exp', 'sq', 'abs', 'shift'], incoming: [{ card: 'ln' }, { card: 'sqrt' }], goal: { meMin: 175, meHolesMax: 0 },
    title: tx('Deux attaques à la suite', 'Two attacks in a row'),
    intro: tx('L’adversaire lancera ln puis √ sur vous. Gardez 175 PV ou plus, sans trou, avec 2 coups.', 'The opponent will play ln then √ on you. Keep 175 HP or more, with no hole, using 2 moves.'),
    hint: tx('Après ln, il faut encore que √ soit permise : que doit valoir ln(g) ?', 'After ln, √ must still be allowed: what must ln(g) be?'),
    explain: tx('Avec exp deux fois : g = e^(eˣ). ln(g) = eˣ > 0, puis √(eˣ) existe. Une seule exp ne suffit pas : ln(eˣ) = x, et √x coupe les négatifs.', 'With exp twice: g = e^(eˣ). ln(g) = eˣ > 0, then √(eˣ) exists. A single exp is not enough: ln(eˣ) = x, and √x cuts the negatives.'),
    solution: [mv('exp', 'me'), mv('exp', 'me')] },
  { id: 'p5', level: 1, maxMoves: 1, allowed: ['finv', 'exp', 'sq'], setup: [{ card: 'ln', by: 'foe', on: 'me' }], goal: { meMin: 180 },
    title: tx('La réciproque qui guérit', 'The healing inverse'),
    intro: tx('Un ln vient de vous frapper : vous êtes à 100 PV. Retrouvez 180 PV ou plus en 1 coup.', 'An ln just hit you: you are at 100 HP. Get back to 180 HP or more in 1 move.'),
    hint: tx('Quelle fonction défait ln ?', 'Which function undoes ln?'),
    explain: tx('g = ln x est bijective de ]0, +∞[ sur ℝ : sa réciproque est exp, et le nouveau domaine est l’image de l’ancien, soit ℝ tout entier. Attention : réciproque de √ donnerait x² sur [0, +∞[, sans rien guérir.', 'g = ln x is a bijection from ]0, +∞[ onto ℝ: its inverse is exp, and the new domain is the old one’s image, all of ℝ. Careful: the inverse of √ would give x² on [0, +∞[, healing nothing.'),
    solution: [mv('finv', 'me')] },
  { id: 'p6', level: 0, maxMoves: 1, allowed: ['shield', 'shift', 'scale'], incoming: [{ card: 'sqrt' }], goal: { meMin: 190 },
    title: tx('Le bouclier ℚ', 'The ℚ shield'),
    intro: tx('Une racine arrive. Vous n’avez ni carré ni valeur absolue : seulement un bouclier d’ensemble.', 'A square root is coming. You have no square and no absolute value: only a set shield.'),
    hint: tx('√2 n’est pas rationnel. Quel ensemble expulse les racines ?', '√2 is not rational. Which set expels roots?'),
    explain: tx('Dans ℚ, √ sort de l’ensemble (√2 ∉ ℚ) : le coup est expulsé, la forme reste intacte. Contrepartie : vous ne pourrez plus rien jouer qui sorte de ℚ.', 'In ℚ, √ leaves the set (√2 ∉ ℚ): the move is expelled, your form is untouched. Trade-off: you can no longer play anything that leaves ℚ.'),
    solution: [mv('shield', 'me', 2)] },
  { id: 'p7', level: 2, maxMoves: 1, allowed: ['dalembert', 'shift'], setup: [{ card: 'series_geo', param: 0.9, by: 'foe', on: 'me' }], wait: 6, goal: { meMin: 160 },
    title: tx('Certifier la série', 'Certify the series'),
    intro: tx('Une série géométrique de raison 0,9 pèse sur vous. Dans 6 tours, vous devez avoir 160 PV ou plus.', 'A geometric series with ratio 0.9 weighs on you. In 6 turns you must still have 160 HP or more.'),
    hint: tx('Prouvez que le rapport u_{k+1}/u_k tend vers une limite < 1.', 'Prove that the ratio u_{k+1}/u_k tends to a limit < 1.'),
    explain: tx('Le rapport vaut q = 0,9 < 1 : d’Alembert prouve la convergence. Borne certifiée : vous provisionnez, les dégâts restants sont divisés par 2 (règle de jeu).', 'The ratio is q = 0.9 < 1: d’Alembert proves convergence. Certified bound: you provision, remaining damage is halved (game rule).'),
    solution: [mv('dalembert', 'me')] },
  { id: 'p8', level: 3, maxMoves: 1, allowed: ['powgeo', 'shift', 'sqrt'], goal: { foeMax: 50 },
    title: tx('Rayon de convergence', 'Radius of convergence'),
    intro: tx('Réduisez l’adversaire à 50 PV ou moins en 1 coup.', 'Reduce the opponent to 50 HP or less in 1 move.'),
    hint: tx('Σ (y/ρ)ᵏ converge ssi |y| < ρ. Plus ρ est petit, plus le domaine est étroit.', 'Σ (y/ρ)ᵏ converges iff |y| < ρ. The smaller ρ, the narrower the domain.'),
    explain: tx('Avec ρ = 0,5 : |x| < 0,5, soit ]−0,5 ; 0,5[, de mesure (2/π)·arctan(0,5) ≈ 0,295 : environ 59 PV avant propriétés. La somme 1/(1 − 2x) n’est ni paire ni impaire : le total tombe à 45 PV. Elle explose au bord x = 0,5, exclu du domaine.', 'With ρ = 0.5: |x| < 0.5, i.e. ]−0.5; 0.5[, of measure (2/π)·arctan(0.5) ≈ 0.295: about 59 HP before properties. The sum 1/(1 − 2x) is neither even nor odd: the total falls to 45 HP. It blows up at the edge x = 0.5, excluded from the domain.'),
    solution: [mv('powgeo', 'foe', 0.5)] },
  { id: 'p9', level: 2, maxMoves: 2, allowed: ['abs', 'thr', 'sqrt', 'sq'], setup: [{ card: 'deployC', by: 'foe', on: 'foe' }], goal: { foeMax: 90 },
    title: tx('L’adversaire s’est réfugié dans ℂ', 'The opponent fled into ℂ'),
    intro: tx('Il est dans ℂ : aucun ordre, donc aucun seuil possible. Ramenez-le à 90 PV ou moins en 2 coups.', 'He is in ℂ: no order, so no threshold is possible. Bring him down to 90 HP or less in 2 moves.'),
    hint: tx('Quelle carte ramène de ℂ vers ℝ ?', 'Which card brings you back from ℂ to ℝ?'),
    explain: tx('|·| est réelle pour tout complexe : elle le ramène dans ℝ, où l’ordre existe. Le seuil |x| > 1 retire [−1, 1] : la moitié du domaine part, |·| n’est pas injective : il reste environ 81 PV.', '|·| is real for every complex number: it brings him back to ℝ, where order exists. The threshold |x| > 1 removes [−1, 1]: half the domain goes, |·| is not injective: about 81 HP remain.'),
    solution: [mv('abs', 'foe'), mv('thr', 'foe', 1)] },
  { id: 'p10', level: 1, maxMoves: 1, allowed: ['inv', 'shift', 'sq'], incoming: [{ card: 'integral' }], goal: { foeMax: 190, meMin: 150 },
    title: tx('Un trou bloque l’intégrale', 'A hole blocks the integral'),
    intro: tx('L’adversaire va vous intégrer. Faites en sorte que ce coup se retourne contre lui (il doit finir à 190 PV ou moins) en gardant 150 PV ou plus.', 'The opponent will integrate you. Make that move backfire (he must end at 190 HP or less) while keeping 150 HP or more.'),
    hint: tx('Une primitive exige la continuité sur un intervalle.', 'A primitive needs continuity on an interval.'),
    explain: tx('1/x retire 0 (mesure nulle) : votre domaine n’est plus un intervalle, la primitive échoue. C’est une rupture : le coup est nul et l’attaquant perd 16 PV. Votre trou vous coûte la continuité, mais moins que la primitive.', '1/x removes 0 (zero measure): your domain is no longer an interval, so the primitive fails. That is a rupture: the move is void and the attacker loses 16 HP. Your hole costs you continuity, but less than the primitive would.'),
    solution: [mv('inv', 'me')] },
  { id: 'p11', level: 3, maxMoves: 1, allowed: ['dalembert', 'cauchyroot', 'intcomp'], setup: [{ card: 'series_p', param: 1, by: 'foe', on: 'me' }], wait: 8, goal: { foeMax: 175 },
    title: tx('Le piège de la série harmonique', 'The harmonic series trap'),
    intro: tx('La série harmonique Σ 12/k pèse sur vous. Choisissez le bon critère : celui qui conclut. L’adversaire devra être à 175 PV ou moins dans 8 tours.', 'The harmonic series Σ 12/k weighs on you. Pick the right criterion: the one that concludes. The opponent must be at 175 HP or less in 8 turns.'),
    hint: tx('Le rapport u_{k+1}/u_k tend vers 1 : d’Alembert et Cauchy ne concluent pas.', 'The ratio u_{k+1}/u_k tends to 1: d’Alembert and Cauchy do not conclude.'),
    explain: tx('Pour Σ 1/k, ℓ = 1 : d’Alembert et Cauchy ne disent rien. La comparaison à ∫ dt/t = ∞ prouve la divergence : l’instabilité retombe en entier sur le lanceur.', 'For Σ 1/k, ℓ = 1: d’Alembert and Cauchy say nothing. Comparing with ∫ dt/t = ∞ proves divergence: the backlash falls entirely on the caster.'),
    solution: [mv('intcomp', 'me')] },
  { id: 'p12', level: 1, maxMoves: 2, allowed: ['factor', 'prolong', 'shift'], setup: [{ card: 'inv', by: 'foe', on: 'me' }], goal: { meHolesMax: 0, meMin: 130 },
    title: tx('Réparer le trou de 1/x', 'Repair the hole of 1/x'),
    intro: tx('Un 1/x vient de vous frapper : un trou en 0, et si vous tombiez dedans ? Réparez-le en 2 coups et finissez à 130 PV ou plus, sans trou.', 'A 1/x just hit you: a hole at 0. Repair it in 2 moves and end at 130 HP or more, with no hole.'),
    hint: tx('1/x n’a pas de limite finie en 0 (pôle). Multipliez d’abord par un facteur qui l’annule.', '1/x has no finite limit at 0 (a pole). First multiply by a factor that cancels it.'),
    explain: tx('Un pôle ne se prolonge pas. Mais (1/x)·x = 1 sur ℝ*, de limite 1 en 0 : on prolonge alors par continuité g(0) := 1. Toute réparation se paie : g est devenue constante, donc ni injective ni strictement monotone.', 'A pole cannot be extended. But (1/x)·x = 1 on ℝ*, with limit 1 at 0: then extend by continuity g(0) := 1. Every repair has a price: g became constant, hence neither injective nor strictly monotone.'),
    solution: [mv('factor', 'me', 0), mv('prolong', 'me', 0)] },
  { id: 'p13', level: 1, maxMoves: 1, allowed: ['prolong'], setup: [{ card: 'sin', by: 'foe', on: 'me' }, { card: 'factor', param: 4, by: 'foe', on: 'me' }], goal: { meHolesMax: 0, meMin: 140 },
    title: tx('Le sinus cardinal', 'The cardinal sine'),
    intro: tx('Vous êtes devenu sin(x)/x : un trou en 0. Une seule réparation, et elle doit être la bonne : 0/0 est indéterminé.', 'You became sin(x)/x: a hole at 0. One repair only, and it must be the right one: 0/0 is indeterminate.'),
    hint: tx('Quotient 0/0 : quelle méthode dérive le haut et le bas ?', 'A 0/0 quotient: which method differentiates top and bottom?'),
    explain: tx('La limite directe échoue (0/0). Les gendarmes ne s’appliquent pas (pas un produit borné × infiniment petit). L’Hôpital : sin′/x′ = cos x → 1, donc g(0) := 1. Un mauvais choix est une rupture : −16 PV.', 'The direct limit fails (0/0). Squeeze does not apply (not bounded × infinitesimal). L’Hôpital: sin′/x′ = cos x → 1, so g(0) := 1. A wrong choice is a rupture: −16 HP.'),
    solution: [mv('prolong', 'me', 2)] },
];

// classes des puzzles d'origine (0 = 6ᵉ … 9 = L3)
const CLS = { tuto1: 0, tuto2: 4, tuto3: 3, p1: 2, p2: 3, p3: 4, p4: 5, p5: 6, p6: 1, p7: 7, p8: 8, p9: 7, p10: 5, p11: 8, p12: 6, p13: 6 };
export const PUZZLES = [...BASE.map((p) => ({ cls: CLS[p.id] ?? 0, ...p })), ...PUZZLES2].sort((a, b) => (a.cls - b.cls) || 0);
// type d'épreuve (pour l'icône et le thème) déduit des données : ⚔ attaque, 🛡 défense, 🔧 réparation, Σ série, ℂ ensembles
export function kindOf(p) {
  const cards = [...(p.setup ?? []).map((m) => m.card), ...(p.incoming ?? []).map((m) => m.card), ...(p.allowed ?? [])];
  if ((p.setup ?? []).some((m) => m.card?.startsWith('series')) || (p.allowed ?? []).some((c) => ['dalembert', 'cauchyroot', 'intcomp'].includes(c))) return 'series';
  if ((p.setup ?? []).some((m) => m.card === 'deployC') || (p.allowed ?? []).includes('deployC')) return 'sets';
  if ((p.allowed ?? []).includes('prolong')) return 'repair';
  if ((p.incoming ?? []).length) return 'defense';
  void cards;
  return 'attack';
}

// ----- Exécution ---------------------------------------------------------------------
export function puzzleStart(p) {
  let s = newGame({ mode: 'solo', level: p.level, humanRole: 'polyvalent', allowed: null, noExpr: true });
  s.fighters[1].name = 'Adversaire';
  for (const m of p.setup ?? []) {
    const by = m.by === 'foe' ? FOE : ME, on = m.on === 'foe' ? FOE : ME;
    s = applyMove(s, { kind: 'card', card: m.card, param: m.param, actor: by, target: on }, { free: true }).state;
  }
  return { ...s, allowed: p.allowed };
}

export function puzzleMove(st, m) {
  return applyMove(st, { kind: 'card', card: m.card, param: m.param, actor: ME, target: m.on === 'foe' ? FOE : ME }, { free: true });
}

export function goalMet(goal, st) {
  const me = byId(st, ME), foe = byId(st, FOE);
  const g = goal;
  const ok = (c) => c;
  return ok(g.foeMax === undefined || pvF(foe) <= g.foeMax) && ok(g.foeMin === undefined || pvF(foe) >= g.foeMin)
    && ok(g.meMin === undefined || pvF(me) >= g.meMin)
    && ok(g.meHolesMax === undefined || holes(me.D).length <= g.meHolesMax)
    && ok(g.foeHolesMin === undefined || holes(foe.D).length >= g.foeHolesMin);
}

export function puzzleFinish(p, st) {
  let s = { ...st, allowed: null };
  const log = [];
  for (const inc of p.incoming ?? []) {
    const r = applyMove(s, { kind: 'card', card: inc.card, param: inc.param, actor: FOE, target: ME }, { free: true });
    s = r.state;
    log.push({ title: `Adversaire → Vous : ${CARDS[inc.card].name}`, result: r.result });
  }
  for (let i = 0; i < (p.wait ?? 0); i++) {
    s = { ...s, turnIdx: s.order.indexOf(ME) };
    const r = startTurn(s);
    s = r.state;
    if (i === 0 || i === (p.wait ?? 0) - 1) log.push({ title: `Tour ${i + 1}/${p.wait}`, lines: r.proof });
  }
  return { state: s, win: goalMet(p.goal, s), log };
}

export function runSolution(p, solution = p.solution) {
  let st = puzzleStart(p);
  for (const m of solution) st = puzzleMove(st, m).state;
  return puzzleFinish(p, st);
}

// 3 étoiles : solution optimale sans indice ; 2 : réussi avec plus de coups ou un indice ; 1 : sinon (réussi)
export function puzzleStars(p, used, hintUsed) {
  let st = used <= p.solution.length ? 3 : 2;
  if (hintUsed) st = Math.min(st, 2);
  return st;
}

// ----- Défi du jour (reproductible, hors ligne) ---------------------------------------------
const hash = (str) => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function dailyPuzzle(dateKey) {
  const rng = makeRng(hash(dateKey));
  const pool = ['sq', 'inv', 'sqrt', 'abs', 'shift', 'scale', 'exp', 'ln'];
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const k = rng() < 0.5 ? 2 : 3;
  for (let attempt = 0; attempt < 200; attempt++) {
    const solution = [];
    for (let i = 0; i < k; i++) {
      const card = pick(pool);
      const param = card === 'shift' ? pick([-3, -2, -1, 1, 2]) : card === 'scale' ? pick([-1, 0.5, 2]) : undefined;
      solution.push(mv(card, 'foe', param));
    }
    let st = puzzleStart({ level: 1, allowed: null });
    let good = true;
    for (const m of solution) { const r = puzzleMove(st, m); if (!r.result.ok || r.result.illegal) { good = false; break; } st = r.state; }
    if (!good) continue;
    const pv = pvF(byId(st, FOE));
    if (pv < 16 || pv > 120) continue;
    const used = [...new Set(solution.map((m) => m.card))];
    const extra = pool.filter((c) => !used.includes(c)).sort(() => rng() - 0.5).slice(0, 3);
    const allowed = [...used, ...extra].sort(() => rng() - 0.5);
    return { id: `daily-${dateKey}`, daily: true, level: 1, maxMoves: k, allowed, goal: { foeMax: Math.ceil(pv) + 1 }, solution,
      title: tx('Défi du jour', 'Daily challenge'),
      intro: tx(`Réduisez l’adversaire à ${Math.ceil(pv) + 1} PV ou moins en ${k} coups. Même défi pour tout le monde aujourd’hui.`, `Reduce the opponent to ${Math.ceil(pv) + 1} HP or less in ${k} moves. Same challenge for everyone today.`),
      hint: tx('Chaque carte ajoute sa condition d’existence : l’ordre compte.', 'Each card adds its existence condition: order matters.'),
      explain: tx('Chaque carte retire les x pour lesquels le calcul est impossible ; les conditions s’accumulent.', 'Each card removes the x for which the computation is impossible; conditions accumulate.') };
  }
  throw new Error('défi du jour introuvable');
}

export const goalText = (goal, lang = 'fr') => {
  const fr = lang !== 'en';
  const parts = [];
  if (goal.foeMax !== undefined) parts.push(fr ? `adversaire ≤ ${goal.foeMax} PV` : `opponent ≤ ${goal.foeMax} HP`);
  if (goal.foeMin !== undefined) parts.push(fr ? `adversaire ≥ ${goal.foeMin} PV` : `opponent ≥ ${goal.foeMin} HP`);
  if (goal.meMin !== undefined) parts.push(fr ? `vous ≥ ${goal.meMin} PV` : `you ≥ ${goal.meMin} HP`);
  if (goal.meHolesMax !== undefined) parts.push(fr ? 'sans trou chez vous' : 'no hole on you');
  if (goal.foeHolesMin !== undefined) parts.push(fr ? `au moins ${goal.foeHolesMin} trou chez lui` : `at least ${goal.foeHolesMin} hole on him`);
  return parts.join(fr ? ' · ' : ' · ');
};

// ----- Défi du jour, version défense : une attaque annoncée, une parade cherchée par le moteur ---------------
export function dailyDefense(dateKey) {
  const rng = makeRng(hash('def' + dateKey));
  const incomings = [[{ card: 'sqrt' }], [{ card: 'ln' }], [{ card: 'inv' }], [{ card: 'root4' }], [{ card: 'ln' }, { card: 'sqrt' }]];
  const SELF = ['sq', 'abs', 'exp', 'pow4', 'shift', 'scale'];
  const inc = incomings[Math.floor(rng() * incomings.length)];
  const k = inc.length;
  const seqs = [];
  const rec = (cur) => { if (cur.length) seqs.push(cur); if (cur.length < k + 1) for (const c of SELF) rec([...cur, c]); };
  rec([]);
  let best = null;
  for (const seq of seqs) {
    const sol = seq.map((card) => mv(card, 'me'));
    const base = { level: 1, maxMoves: seq.length, allowed: null, incoming: inc, goal: {}, solution: sol };
    const r = runSolution(base);
    const me = byId(r.state, ME);
    const score = pvF(me) - (holes(me.D).length ? 30 : 0) - seq.length * 3;
    if (!best || score > best.score) best = { score, sol, pv: pvF(me), h: holes(me.D).length };
  }
  const used = [...new Set(best.sol.map((m) => m.card))];
  const extra = SELF.filter((c) => !used.includes(c)).sort(() => rng() - 0.5).slice(0, 3);
  const allowed = [...used, ...extra].sort(() => rng() - 0.5);
  const goal = { meMin: Math.floor(best.pv - 0.5), ...(best.h === 0 ? { meHolesMax: 0 } : {}) };
  const names = inc.map((m) => CARDS[m.card].name).join(' + ');
  return { id: `dailydef-${dateKey}`, daily: true, cls: 4, level: 1, maxMoves: best.sol.length, allowed, incoming: inc, goal, solution: best.sol,
    title: tx('Défi du jour : la parade', 'Daily challenge: the parry'),
    intro: tx(`L’adversaire va jouer sur vous : ${names}. Choisissez vos cartes pour finir à ${goal.meMin} PV ou plus${goal.meHolesMax === 0 ? ', sans trou' : ''}. Même défi pour tout le monde aujourd’hui.`, `The opponent will play on you: ${names}. Pick your cards to finish at ${goal.meMin} HP or more${goal.meHolesMax === 0 ? ', with no hole' : ''}. Same challenge for everyone today.`),
    hint: tx('Quelle carte rend la condition de l’attaque toujours vraie ?', 'Which card makes the attack’s condition always true?'),
    explain: tx('Chaque attaque exige une condition d’existence (y > 0, y ≥ 0, y ≠ 0). La bonne parade rend cette condition vraie pour tout x.', 'Each attack needs an existence condition (y > 0, y ≥ 0, y ≠ 0). The right parry makes that condition true for every x.') };
}
// défi principal du jour : attaque les jours pairs, parade les jours impairs
export const dailyMain = (dateKey) => (hash(dateKey) % 2 ? dailyDefense(dateKey) : dailyPuzzle(dateKey));

// Bilan lisible d'un objectif : chaque condition, atteinte ou non, avec la valeur réelle (pour encourager plutôt que sanctionner)
export function goalReport(goal, st, lang = 'fr') {
  const fr = lang !== 'en', me = byId(st, ME), foe = byId(st, FOE), f1 = (v) => v.toFixed(1).replace('.', fr ? ',' : '.');
  const out = [];
  const add = (ok, a, b) => out.push({ ok, txt: fr ? a : b });
  if (goal.foeMax !== undefined) add(pvF(foe) <= goal.foeMax, `Adversaire : ${f1(pvF(foe))} PV (objectif ≤ ${goal.foeMax})`, `Opponent: ${f1(pvF(foe))} HP (goal ≤ ${goal.foeMax})`);
  if (goal.foeMin !== undefined) add(pvF(foe) >= goal.foeMin, `Adversaire : ${f1(pvF(foe))} PV (objectif ≥ ${goal.foeMin})`, `Opponent: ${f1(pvF(foe))} HP (goal ≥ ${goal.foeMin})`);
  if (goal.meMin !== undefined) add(pvF(me) >= goal.meMin, `Vous : ${f1(pvF(me))} PV (objectif ≥ ${goal.meMin})`, `You: ${f1(pvF(me))} HP (goal ≥ ${goal.meMin})`);
  if (goal.meHolesMax !== undefined) add(holes(me.D).length <= goal.meHolesMax, `Trous chez vous : ${holes(me.D).length} (objectif ${goal.meHolesMax})`, `Holes on you: ${holes(me.D).length} (goal ${goal.meHolesMax})`);
  if (goal.foeHolesMin !== undefined) add(holes(foe.D).length >= goal.foeHolesMin, `Trous chez lui : ${holes(foe.D).length} (objectif ≥ ${goal.foeHolesMin})`, `Holes on him: ${holes(foe.D).length} (goal ≥ ${goal.foeHolesMin})`);
  return out;
}
