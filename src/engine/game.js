// Règles du jeu : combattants (g, D, S), cartes, suites/séries, tours. Moteur pur et déterministe.
import { X, num, add, sub, mul, div, pow, fn, ev, subst, diff, constraintsOf, toLatex as astTex, size, fnNames, fill, same } from './ast.js';
import { FULL, toLatex as setTex, holes, normalize, contains } from './intervals.js';
import { restrict, makeVal } from './domain.js';
import { hpOf, lossBreakdown, MAX_PV, PROPS, activeProps } from './props.js';
import { repairLimit } from './limits.js';
import { parse } from './parser.js';
import { integrate, invertAst, imageOfInterval, midOf } from './calculus.js';

export const LEVELS = ['Collège', 'Lycée', 'L1', 'L2'];
export const TURN_SECONDS = [90, 70, 55, 45];
export const MAX_ENERGY = 10;
export const SERIES_A = 12; // amplitude des séries (en PV, échelle 200)
export const MAX_ROUNDS = 30; // au-delà, la partie est décidée aux PV restants
export const RUPTURE_PV = 16; // règle de jeu : une rupture (hypothèse violée) coûte 16 PV au lanceur
export const FALL_PV = 10; // règle de jeu : tomber dans un trou ou hors du domaine coûte 10 PV
export { MAX_PV, PROPS, activeProps, lossBreakdown };
export const SYM = { N: 'ℕ', Z: 'ℤ', Q: 'ℚ', R: 'ℝ', C: 'ℂ' };
const FINITE_SETS = ['N', 'Z', 'Q'];

export const ROLES = {
  analyste: { name: 'Analyste', family: 'ana', desc: 'Limites, dérivées, suites et séries' },
  algebriste: { name: 'Algébriste', family: 'alg', desc: 'Ensembles, bouclier, transformations' },
  ensembliste: { name: 'Ensembliste', family: 'ens', desc: 'Domaines, conditions d’existence' },
  polyvalent: { name: 'Polyvalent', family: null, desc: 'Aucun rabais, aucune faiblesse' },
};

// type : compose | deriv | threshold | deploy | deployR | shield | series | integral | inverse | powser | criterion
export const CARDS = {
  sq: { name: 'Carré', tex: 'x^2', level: 0, cost: 1, family: 'alg', type: 'compose', build: () => pow(X, 2),
    law: 'x ↦ x² est définie sur ℝ mais non injective : le signe est perdu. Elle rend √ sûre : √(x²) = |x|.' },
  inv: { name: 'Inverse', tex: '1/x', level: 0, cost: 1, family: 'ens', type: 'compose', build: () => div(num(1), X),
    law: '1/y est définie pour y ≠ 0. Chaque zéro de g devient un trou (mesure nulle mais continuité perdue).' },
  sqrt: { name: 'Racine', tex: '\\sqrt{x}', level: 0, cost: 2, family: 'ens', type: 'compose', build: () => fn('sqrt', X),
    law: 'Dans ℝ, √y exige y ≥ 0. Dans ℂ (branche principale) aucune condition, mais l’ordre disparaît.' },
  abs: { name: 'Valeur absolue', tex: '|x|', level: 0, cost: 1, family: 'alg', type: 'compose', toR: true, build: () => fn('abs', X),
    law: '|z| est un réel ≥ 0 pour tout z ∈ ℂ : elle ramène validement de ℂ vers ℝ.' },
  shift: { name: 'Translation', tex: 'x+a', level: 0, cost: 1, family: 'alg', type: 'compose', param: { name: 'a', def: 1, min: -9, max: 9, step: 1 },
    build: (a) => add(X, num(a)), law: 'Translation : bijection de ℝ, elle déplace les singularités sans en créer.' },
  scale: { name: 'Homothétie', tex: 'a\\,x', level: 0, cost: 1, family: 'alg', type: 'compose', param: { name: 'a', def: 2, min: -9, max: 9, step: 0.5, nonzero: true },
    build: (a) => mul(num(a), X), law: 'x ↦ ax est une bijection de ℝ si a ≠ 0.' },
  thr: { name: 'Seuil', tex: 'g>a', level: 0, cost: 2, family: 'ens', type: 'threshold', needsOrder: true, param: { name: 'a', def: 0, min: -3, max: 1, step: 1 },
    law: 'Garder {x : g(x) > a} exige un ordre total. ℝ en possède un, ℂ n’en possède aucun compatible avec ses opérations.' },
  shield: { name: 'Bouclier ℕ ℤ ℚ', tex: '\\mathbb{Q}', level: 0, cost: 2, family: 'ens', type: 'shield', selfOnly: true,
    param: { name: 'S', def: 2, min: 0, max: 2, step: 1, labels: ['ℕ', 'ℤ', 'ℚ'] },
    law: 'Un bouclier S expulse tout coup dont le résultat sort de S : ℕ n’est pas stable par soustraction, ℤ par division, ℚ par √2. Prison aussi : vous ne pouvez plus rien jouer qui sorte de S.' },
  deployR: { name: 'Déployer ℝ', tex: '\\mathbb{R}', level: 0, cost: 1, family: 'alg', type: 'deployR', selfOnly: true,
    law: 'ℝ complète ℚ : √2 et π existent. Quitter ℕ, ℤ ou ℚ lève le bouclier, mais vous redevenez vulnérable à √, ln et exp.' },
  pow3: { name: 'Cube', tex: 'x^3', level: 0, cost: 1, family: 'alg', type: 'compose', build: () => pow(X, 3),
    law: 'x ↦ x³ est une bijection strictement croissante de ℝ : elle garde l’injectivité et le signe. Sa réciproque ∛ existe sur tout ℝ.' },
  pow4: { name: 'Puissance 4', tex: 'x^4', level: 0, cost: 1, family: 'alg', type: 'compose', build: () => pow(X, 4),
    law: 'x⁴ ≥ 0 et paire : elle rend ⁴√ sûre, mais ⁴√(x⁴) = |x| et non x ; l’injectivité est perdue comme pour x².' },
  cbrt: { name: 'Racine cubique', tex: '\\sqrt[3]{x}', level: 0, cost: 2, family: 'ens', type: 'compose', build: () => fn('cbrt', X),
    law: 'Racine impaire : ∛y existe pour tout réel y (aucune condition) et ∛(x³) = x. Contraste avec √(x²) = |x|.' },
  root4: { name: 'Racine quatrième', tex: '\\sqrt[4]{x}', level: 1, cost: 2, family: 'ens', type: 'compose', build: () => fn('root4', X),
    law: 'Racine paire : ⁴√y exige y ≥ 0, comme √. ⁴√(y⁴) = |y|.' },
  sin: { name: 'Sinus', tex: '\\sin x', level: 1, cost: 1, family: 'ana', type: 'compose', build: () => fn('sin', X),
    law: 'sin est définie sur ℝ, bornée par [−1, 1], périodique donc très peu injective. Bornée × infiniment petit tend vers 0 (gendarmes).' },
  factor: { name: 'Facteur', tex: 'g\\cdot h', level: 0, cost: 2, family: 'alg', type: 'factor',
    param: { name: 'h', def: 0, min: 0, max: 7, step: 1, labels: ['×x', '×(x−1)', '×(x+1)', '×x²', '÷x', '÷(x−1)', '÷(x+1)', '÷x²'] },
    law: 'Multiplier ne retire rien ; diviser par h retire les zéros de h (des trous). (p/q)·q se simplifie en p, mais le trou de q reste dans D tant qu’on ne le répare pas.' },
  prolong: { name: 'Réparer un trou', tex: '\\lim', level: 1, cost: 3, family: 'ana', type: 'repair', selfOnly: true,
    param: { name: 'm', def: 0, min: 0, max: 2, step: 1, labels: ['Directe', 'Gendarmes', 'L’Hôpital'] },
    law: 'Si g a une limite finie ℓ en un trou a, on prolonge par continuité : g(a) := ℓ. Il faut démontrer la limite avec une méthode valide ; un pôle (limite infinie) ou une oscillation ne se réparent pas.' },
  exp: { name: 'Exponentielle', tex: 'e^{x}', level: 1, cost: 1, family: 'alg', type: 'compose', build: () => fn('exp', X),
    law: 'exp est définie sur ℝ, à valeurs dans ]0,+∞[ : toute condition « > 0 » ultérieure (ln) est alors satisfaite.' },
  ln: { name: 'Logarithme', tex: '\\ln x', level: 1, cost: 2, family: 'ens', type: 'compose', build: () => fn('ln', X),
    law: 'ln y est définie pour y > 0. ln(e^y) = y sur ℝ, mais e^{ln y} = y seulement pour y > 0.' },
  deriv: { name: 'Dérivée', tex: "\\tfrac{d}{dx}", level: 1, cost: 3, family: 'ana', type: 'deriv',
    law: 'g′ existe aux points où g est dérivable : |·| ne l’est pas en 0, √ ne l’est pas en 0 (tangente verticale).' },
  integral: { name: 'Primitive', tex: '\\int', level: 1, cost: 3, family: 'ana', type: 'integral',
    law: 'Une primitive exige la continuité sur un intervalle : un trou la fait échouer (∫ dx/x sur [−1,1] diverge). Elle sort parfois de l’ensemble : x ↦ x²/2 n’est plus à coefficients entiers.' },
  finv: { name: 'Réciproque', tex: 'f^{-1}', level: 1, cost: 4, family: 'alg', type: 'inverse',
    law: 'g⁻¹ existe si g est bijective de D sur son image : le nouveau domaine est g(D). ln⁻¹ = exp rend tout ℝ ; x² n’est pas injective sur ℝ ; dans ℂ le logarithme est multivalué.' },
  series_geo: { name: 'Série géométrique', tex: '\\sum a q^k', level: 1, cost: 3, family: 'ana', type: 'series', kindSeries: 'geo',
    param: { name: 'q', def: 0.5, min: 0.1, max: 2, step: 0.1 },
    law: 'Σ a·qᵏ converge ssi |q| < 1, de somme a/(1−q). Pour q ≥ 1 le terme ne tend pas vers 0 : divergence grossière.' },
  series_p: { name: 'Série de Riemann', tex: '\\sum \\tfrac{a}{k^p}', level: 2, cost: 3, family: 'ana', type: 'series', kindSeries: 'p',
    param: { name: 'p', def: 1, min: 0.2, max: 4, step: 0.1 },
    law: 'Σ 1/kᵖ converge ssi p > 1. Piège : pour p = 1 (harmonique) le terme tend vers 0 et pourtant la série diverge.' },
  deployC: { name: 'Déployer ℂ', tex: '\\mathbb{C}', level: 2, cost: 3, family: 'alg', type: 'deploy', selfOnly: true,
    law: 'ℂ résout x²+1 = 0 et lève les conditions de signe, mais n’a aucun ordre total : plus de seuil ni de comparaison.' },
  re: { name: 'Partie réelle', tex: '\\mathrm{Re}', level: 2, cost: 1, family: 'alg', type: 'compose', toR: true, build: () => fn('re', X),
    law: 'Re : ℂ → ℝ, ℝ-linéaire. Ramène un nombre complexe dans ℝ.' },
  im: { name: 'Partie imaginaire', tex: '\\mathrm{Im}', level: 2, cost: 1, family: 'alg', type: 'compose', toR: true, build: () => fn('im', X),
    law: 'Im : ℂ → ℝ. Attention : Im est nulle sur ℝ, la forme g devient 0.' },
  dalembert: { name: 'Critère de d’Alembert', tex: '\\tfrac{u_{k+1}}{u_k}', level: 2, cost: 2, family: 'ana', type: 'criterion', crit: 'ratio', selfOnly: true,
    law: 'Si u_{k+1}/u_k → ℓ : ℓ < 1 converge, ℓ > 1 diverge, ℓ = 1 ne conclut pas (toutes les séries de Riemann sont dans ce cas).' },
  cauchyroot: { name: 'Critère de Cauchy', tex: '\\sqrt[k]{|u_k|}', level: 3, cost: 2, family: 'ana', type: 'criterion', crit: 'root', selfOnly: true,
    law: 'Si ᵏ√|u_k| → ℓ : ℓ < 1 converge, ℓ > 1 diverge, ℓ = 1 ne conclut pas.' },
  intcomp: { name: 'Série–intégrale', tex: '\\int_1^{\\infty}', level: 3, cost: 2, family: 'ana', type: 'criterion', crit: 'integral', selfOnly: true,
    law: 'Pour u_k = f(k) positive décroissante : Σ u_k et ∫₁^∞ f(t)dt ont même nature. Tranche le cas des séries de Riemann où d’Alembert échoue.' },
  powgeo: { name: 'Série entière Σ(y/ρ)ᵏ', tex: '\\sum (y/\\rho)^k', level: 3, cost: 3, family: 'ana', type: 'powser', kindP: 'geo',
    param: { name: 'ρ', def: 1, min: 0.5, max: 3, step: 0.5 },
    law: 'Σ (y/ρ)ᵏ a pour rayon de convergence ρ : elle converge ssi |y| < ρ, de somme 1/(1−y/ρ). Le domaine devient {x : |g(x)| < ρ}.' },
  powlog: { name: 'Série entière Σ(y/ρ)ᵏ/k', tex: '\\sum \\tfrac{(y/\\rho)^k}{k}', level: 3, cost: 3, family: 'ana', type: 'powser', kindP: 'log',
    param: { name: 'ρ', def: 1, min: 0.5, max: 3, step: 0.5 },
    law: 'Rayon ρ, somme −ln(1−y/ρ). Au bord : y = −ρ converge (harmonique alternée), y = +ρ diverge (harmonique). Dans ℂ le moteur ne garde que le disque ouvert.' },
};

export const availableCards = (level, allowed = null) =>
  Object.entries(CARDS).filter(([id, c]) => c.level <= level && (!allowed || allowed.includes(id))).map(([id]) => id);

export function newFighter(id, name, team, role, lv = 0) {
  return { id, name, team, role, lv, g: X, D: FULL(), S: 'R', x0: 1, extra: 0, extras: { rupture: 0, fall: 0, series: 0 }, energy: 4, series: [], riposte: false, alive: true };
}
export const pvF = (f) => hpOf(f);
const addExtra = (f, kind, amt) => { f.extra = (f.extra ?? 0) + amt; f.extras[kind] = (f.extras[kind] ?? 0) + amt; };

export function newGame({ mode, level, humanRole, seed = 1, allowed = null, noExpr = false, turnSeconds = null, weaponsOnly = false, armory = null }) {
  const n = mode === 'solo' ? 1 : mode === 'duo' ? 2 : 3;
  const roles = ['analyste', 'algebriste', 'ensembliste'];
  const fighters = [];
  const myRole = mode === 'solo' ? 'polyvalent' : humanRole;
  const mates = roles.filter((r) => r !== myRole);
  const aiNames = ['Euler', 'Gauss', 'Riemann', 'Cauchy', 'Noether', 'Hilbert'];
  fighters.push(newFighter('t0p0', 'Vous', 0, myRole, level));
  for (let i = 1; i < n; i++) fighters.push(newFighter(`t0p${i}`, aiNames[i - 1] + ' (allié)', 0, mates[(i - 1) % mates.length], level));
  for (let i = 0; i < n; i++) fighters.push(newFighter(`t1p${i}`, aiNames[3 + i], 1, mode === 'solo' ? 'polyvalent' : roles[i % 3], level));
  const order = [];
  for (let i = 0; i < n; i++) { order.push(`t0p${i}`); order.push(`t1p${i}`); }
  return { fighters, order, turnIdx: 0, round: 1, level, mode, seed, allowed, noExpr, turnSeconds, weaponsOnly, armory, done: false, winner: null };
}

export const byId = (s, id) => s.fighters.find((f) => f.id === id);
export const currentFighter = (s) => byId(s, s.order[s.turnIdx]);
export function cloneState(s) {
  return { ...s, fighters: s.fighters.map((f) => ({ ...f, extras: { ...f.extras }, series: f.series.map((x) => ({ ...x })) })) };
}

const teamPVof = (s, team) => s.fighters.filter((f) => f.team === team && f.alive).reduce((a, f) => a + pvF(f), 0);

export function winner(s) {
  if (s.verdict !== undefined) return s.verdict; // limite de tours atteinte
  const alive = new Set(s.fighters.filter((f) => f.alive).map((f) => f.team));
  if (alive.size === 1) return [...alive][0];
  if (alive.size === 0) return -1; // match nul
  return null;
}

export function advance(s) {
  const t = cloneState(s);
  for (let k = 0; k < t.order.length; k++) {
    t.turnIdx = (t.turnIdx + 1) % t.order.length;
    if (t.turnIdx === 0) t.round++;
    if (byId(t, t.order[t.turnIdx]).alive) break;
  }
  if (t.round > MAX_ROUNDS && t.verdict === undefined) {
    const a = teamPVof(t, 0), b = teamPVof(t, 1);
    t.verdict = Math.abs(a - b) < 0.5 ? -1 : a > b ? 0 : 1; // -1 = nul
    t.done = true;
    t.winner = t.verdict;
  }
  return t;
}

// ----- Suites / séries ---------------------------------------------------------------
export const seriesTerm = (se, k) => (se.kind === 'geo' ? SERIES_A * Math.pow(se.param, k) : SERIES_A / Math.pow(k + 1, se.param));

export function seriesNature(se) {
  const a = SERIES_A;
  if (se.kind === 'geo') {
    const q = se.param;
    if (q < 1) return { conv: true, bound: a / (1 - q),
      txt: `Série géométrique de raison q = ${q} avec |q| < 1 : elle converge, de somme totale a/(1−q) = ${(a / (1 - q)).toFixed(2)} PV.`,
      tex: `\\sum_{k\\ge 0} ${a}\\,${q}^k=\\frac{${a}}{1-${q}}=${(a / (1 - q)).toFixed(2)}` };
    return { conv: false,
      txt: `Raison q = ${q} ≥ 1 : le terme ne tend pas vers 0, donc la série diverge (divergence grossière). Les dégâts croissent sans borne, et le lanceur subit l’instabilité.`,
      tex: `u_k=${a}\\,${q}^k\\not\\to 0` };
  }
  const p = se.param;
  if (p > 1) { const b = (a * p) / (p - 1);
    return { conv: true, bound: b,
      txt: `Série de Riemann d’exposant p = ${p} > 1 : elle converge (comparaison série–intégrale). Total ≤ a·p/(p−1) = ${b.toFixed(2)} PV.`,
      tex: `\\sum_{n\\ge1}\\frac{${a}}{n^{${p}}}\\le ${a}\\left(1+\\int_1^{\\infty}\\frac{dt}{t^{${p}}}\\right)=${b.toFixed(2)}` };
  }
  return { conv: false,
    txt: p === 1
      ? 'Série harmonique (p = 1) : le terme tend vers 0 et pourtant la série diverge (Σ 1/n ≥ ln(n+1)). La condition u_n → 0 est nécessaire, pas suffisante.'
      : `Série de Riemann d’exposant p = ${p} ≤ 1 : divergence (comparaison à ∫ dt/t^p).`,
    tex: `\\sum_{n\\ge1}\\frac{${a}}{n^{${p}}}\\ \\text{diverge}` };
}

// Une série certifiée convergente est « parée » (dégâts ×0.5) ; certifiée divergente, son lanceur subit tout le contrecoup.
export const seriesMult = (se) => (se.cert === 'conv' ? 0.5 : 1);
export const backlashRate = (se) => (se.cert === 'div' ? 1 : 0.5);

export function seriesProjection(kind, param, h = 6) {
  const se = { kind, param };
  const nat = seriesNature(se);
  let d = 0;
  for (let k = 0; k < h; k++) d += seriesTerm(se, k);
  return { dmg: nat.conv ? Math.min(d, nat.bound) : d, selfDmg: nat.conv ? 0 : 0.5 * d, conv: nat.conv };
}
// Pression totale d'un combattant sur les h prochains tours (sert à l'IA et aux puzzles)
export function pressure(f, h = 6) {
  let tot = 0;
  for (const se of f.series) for (let k = se.k; k < se.k + h; k++) tot += seriesTerm(se, k) * seriesMult(se);
  return tot;
}

export function criterionVerdict(crit, se) {
  const geo = se.kind === 'geo', p = se.param;
  if (crit === 'integral') {
    const conv = geo ? p < 1 : p > 1;
    return { verdict: conv ? 'conv' : 'div',
      txt: geo ? `∫ ${p}^t dt ${conv ? 'converge' : 'diverge'} (q ${conv ? '<' : '≥'} 1) : la série a la même nature.`
        : `∫₁^∞ dt/t^${p} ${conv ? 'converge' : 'diverge'} (p ${conv ? '>' : '≤'} 1) : la série a la même nature.`,
      tex: geo ? `\\int_1^{\\infty} ${p}^t\\,dt\\ ${conv ? '<\\infty' : '=\\infty'}` : `\\int_1^{\\infty}\\frac{dt}{t^{${p}}}\\ ${conv ? '<\\infty' : '=\\infty'}` };
  }
  const ell = geo ? p : 1;
  const tex = crit === 'ratio' ? `\\frac{u_{k+1}}{u_k}\\to ${ell}` : `\\sqrt[k]{|u_k|}\\to ${ell}`;
  const nm = crit === 'ratio' ? 'd’Alembert' : 'de Cauchy';
  if (ell < 1) return { verdict: 'conv', txt: `ℓ = ${ell} < 1 : le critère ${nm} prouve la convergence.`, tex };
  if (ell > 1) return { verdict: 'div', txt: `ℓ = ${ell} > 1 : le critère ${nm} prouve la divergence.`, tex };
  return { verdict: 'inc', tex,
    txt: geo ? `ℓ = 1 : le critère ${nm} ne conclut pas (ici pourtant u_k ne tend pas vers 0 : divergence grossière).`
      : `ℓ = 1 : le critère ${nm} ne conclut pas — c’est le cas de toutes les séries de Riemann. Essayez la comparaison série–intégrale.` };
}

// ----- Boucliers ℕ ℤ ℚ : fermeture des opérations ----------------------------------------
const isRat = (v) => Number.isFinite(v) && Math.abs(v - Math.PI) > 1e-12 && Math.abs(v - Math.E) > 1e-12;
const fm = (v) => String(parseFloat(v.toPrecision(5)));
export function classViolation(n, S) {
  if (!FINITE_SETS.includes(S)) return null;
  const okNum = S === 'N' ? (v) => Number.isInteger(v) && v >= 0 : S === 'Z' ? Number.isInteger : isRat;
  const rec = (n) => {
    switch (n.t) {
      case 'num': return okNum(n.v) ? null : `le nombre ${fm(n.v)} n’est pas dans ${SYM[S]}`;
      case 'x': return null;
      case 'add': case 'mul': return rec(n.a) || rec(n.b);
      case 'sub': return S === 'N' ? 'ℕ n’est pas stable par soustraction' : rec(n.a) || rec(n.b);
      case 'neg': return S === 'N' ? 'ℕ ne contient pas les opposés' : rec(n.a);
      case 'div': return S !== 'Q' ? `la division sort de ${SYM[S]} (1/2 ∉ ℤ)` : rec(n.a) || rec(n.b);
      case 'pow': return n.n < 0 && S !== 'Q' ? 'un exposant négatif est une division' : rec(n.a);
      case 'fn':
        if (['abs', 're', 'im'].includes(n.f)) return rec(n.a);
        return n.f === 'sqrt' ? `√ sort de ${SYM[S]} (√2 ∉ ℚ)` : `${n.f} est transcendante : elle sort de ${SYM[S]}`;
    }
    return null;
  };
  return rec(n);
}

// ----- Coût d'une action -------------------------------------------------------------
export const exprCost = (ast) => 1 + Math.ceil(size(ast) / 3);

export function moveCost(actor, move, ast) {
  if (move.kind === 'id') return 0;
  let c = move.kind === 'card' ? CARDS[move.card].cost : exprCost(ast);
  if (move.kind === 'card' && ROLES[actor.role]?.family && CARDS[move.card].family === ROLES[actor.role].family) c -= 1;
  if (actor.riposte) c -= 1;
  return Math.max(1, c);
}

export function levelOfAst(ast) {
  const names = fnNames(ast);
  let lv = 0;
  for (const n of names) {
    if (['ln', 'exp', 'sin', 'cos', 'root4'].includes(n)) lv = Math.max(lv, 1);
    if (['re', 'im'].includes(n)) lv = Math.max(lv, 2);
  }
  return lv;
}

// ----- Restriction de domaine -------------------------------------------------------
const condTex = (h, kind) => `${astTex(h)}${kind === 'pos' ? '>0' : kind === 'nonneg' ? '\\ge 0' : '\\ne 0'}`;

function restrictAll(target, cons, proof) {
  let D = target.D;
  const mode = target.S === 'C' ? 'C' : 'R';
  for (const c of cons) {
    let kind = c.kind;
    let vmode = mode;
    if (c.real) vmode = 'R'; // condition déjà réelle par construction (ex. ρ − |g|)
    else if (mode === 'C') {
      if (kind === 'nonneg') { proof.push({ txt: 'Dans ℂ (branche principale), la racine est définie partout : aucune condition.' }); continue; }
      if (kind === 'pos') kind = 'nonzero';
    }
    proof.push({ txt: kind === 'nonzero' ? 'Condition d’existence (zéro interdit) :' : kind === 'pos' ? 'Condition d’existence (strictement positif) :' : 'Condition d’existence (positif ou nul) :', tex: condTex(c.h, kind) });
    D = restrict(D, makeVal(c.h, vmode), kind);
    if (!D.length) break;
  }
  return D;
}

const FACTORS = [
  { op: 'mul', h: X, name: 'x' }, { op: 'mul', h: add(X, num(-1)), name: '(x−1)' }, { op: 'mul', h: add(X, num(1)), name: '(x+1)' }, { op: 'mul', h: pow(X, 2), name: 'x²' },
  { op: 'div', h: X, name: 'x' }, { op: 'div', h: add(X, num(-1)), name: '(x−1)' }, { op: 'div', h: add(X, num(1)), name: '(x+1)' }, { op: 'div', h: pow(X, 2), name: 'x²' },
];

// Chute : si le point x0 n'est plus dans D, le personnage tombe (−FALL_PV) puis remonte seul par la suite x0 ± 1/n.
function settle(f, proof) {
  if (!f.alive || !f.D.length || contains(f.D, f.x0)) return;
  const from = f.x0;
  let found = null;
  for (let n = 1; n <= 40 && !found; n++) for (const sg of [1, -1]) {
    const c = from + sg / n;
    if (contains(f.D, c)) { found = { x: c, n, sg }; break; }
  }
  const fmtx = (v) => String(parseFloat(v.toPrecision(4)));
  if (!found) {
    let best = null;
    for (const I of f.D) {
      const d = from < I.lo ? I.lo - from : from > I.hi ? from - I.hi : 0;
      if (!best || d < best.d) best = { I, d };
    }
    const I = best.I;
    let x = from < I.lo ? I.lo : I.hi;
    if (Number.isFinite(x) && ((from < I.lo && !I.loC) || (from > I.hi && !I.hiC))) x = from < I.lo ? I.lo + Math.min(0.5, (I.hi - I.lo) / 2) : I.hi - Math.min(0.5, (I.hi - I.lo) / 2);
    if (!Number.isFinite(x)) x = midOf(I);
    found = { x, n: 0 };
  }
  addExtra(f, 'fall', FALL_PV);
  f.x0 = found.x;
  proof.push({ txt: found.n
    ? `${f.name} se tenait en x = ${fmtx(from)}, qui n’est plus dans D : il tombe (−${FALL_PV} PV). La suite ${fmtx(from)} ${found.sg > 0 ? '+' : '−'} 1/n converge vers ce point ; son premier terme dans D est n = ${found.n} : il remonte seul en x = ${fmtx(found.x)}.`
    : `${f.name} se tenait en x = ${fmtx(from)}, hors de D : il tombe (−${FALL_PV} PV) et se rattrape au point du domaine le plus proche, x = ${fmtx(found.x)}.` });
}

// Déplacement libre dans D (n'utilise ni énergie ni tour)
export function moveTo(state, id, x) {
  const f = byId(state, id);
  if (!f || !f.alive) return { ok: false, reason: 'Combattant invalide', state };
  if (!Number.isFinite(x) || !contains(f.D, x)) return { ok: false, reason: 'Ce point n’est pas dans le domaine', state };
  const s = cloneState(state);
  byId(s, id).x0 = x;
  return { ok: true, state: s };
}

const fail = (reason, law) => ({ ok: false, reason, law, proof: [{ txt: reason }, ...(law ? [{ txt: law }] : [])], dPV: 0 });
const sgn = (v) => (v >= 0 ? '+' : '−');

// ----- Application d'un coup -----------------------------------------------------------
// move : { kind:'id'|'card'|'expr', actor, target, card?, param?, src? }
// opts.free : ignore l'énergie (IA, puzzles)
export function applyMove(state, move, opts = {}) {
  const s = cloneState(state);
  const actor = byId(s, move.actor);
  const target = byId(s, move.target ?? move.actor);
  const illegal = (reason) => ({ state, result: { ok: false, illegal: true, reason, proof: [], dPV: 0 } });
  if (!actor || !target || !actor.alive || !target.alive) return illegal('Cible invalide');

  let ast = null;
  if (move.kind === 'expr') {
    if (s.noExpr) return illegal('Expression libre désactivée');
    if (s.weaponsOnly) {      // mode classé : seules les armes certifiées de son camp, ou celles que l'adversaire a déjà jouées (copie), sont permises
      const src = String(move.src ?? '').trim();
      const own = (s.armory?.[actor.team] ?? []).includes(src), copied = (s.copied ?? []).some((c) => c.team !== actor.team && c.src === src);
      if (!own && !copied) return illegal('Arme non certifiée (mode classé)');
    }
    try { ast = parse(move.src); } catch (e) { return illegal(e.message); }
    if (levelOfAst(ast) > s.level) return illegal('Fonction non débloquée à ce niveau');
    if (size(ast) > 40) return illegal('Expression trop grande');
  }
  const card = move.kind === 'card' ? CARDS[move.card] : null;
  if (move.kind === 'card' && !card) return illegal('Carte inconnue');
  if (card && card.level > s.level) return illegal('Carte non débloquée');
  if (card && s.allowed && !s.allowed.includes(move.card)) return illegal('Carte non autorisée dans cet exercice');

  const extra = move.kind === 'expr' ? (s.weaponsOnly ? surchargeOf(standardPower(String(move.src).trim())) : Math.max(0, Math.min(6, Math.round(Number(move.extra) || 0)))) : 0; // surcharge de puissance fixée par le Robot Chérif (armes forgées)
  const cost = opts.free ? 0 : moveCost(actor, move, ast) + extra;
  if (!opts.free && actor.energy < cost) return illegal('Énergie insuffisante');
  actor.energy -= cost;

  const label = move.kind === 'id' ? 'id' : move.kind === 'card' ? card.name : (move.name ? `${move.name} : ` : '') + `f(x) = ${astTex(ast)}`;
  const pvBefore = pvF(target);
  const tBefore = { ...target, extras: { ...target.extras } };
  const gBefore = target.g, Dbefore = target.D;
  const foe = target.team !== actor.team;
  let result;
  let plan = null; // changement de forme à appliquer : { newG, cons, newD?, proof }

  // rupture : coup nul, le lanceur perd une part de son domaine
  const rupture = (reason, law) => {
    const before = pvF(actor);
    addExtra(actor, 'rupture', RUPTURE_PV);
    const lost = before - pvF(actor);
    return { ok: false, rupture: true, reason, law, dPV: 0, selfLoss: lost,
      proof: [{ txt: reason }, ...(law ? [{ txt: law, law: true }] : []), { txt: `Rupture : le coup est nul et ${actor.name} perd ${lost.toFixed(1)} PV.` }] };
  };

  if (move.kind === 'id') {
    result = { ok: true, dPV: 0, proof: [{ txt: `${actor.name} joue l’élément neutre : id(g) = g, aucun effet.`, tex: '\\mathrm{id}\\circ g=g' }] };
  } else if (card && card.selfOnly && foe) {
    result = fail(`Rupture : « ${card.name} » ne peut viser qu’un allié ; l’offrir à un adversaire serait lui ouvrir une issue.`, card.law);
  } else if (card && card.needsOrder && target.S === 'C') {
    result = fail(`Rupture : ${target.name} est dans ℂ, qui n’admet aucun ordre total. Le seuil « g > a » n’a pas de sens.`, card.law);
  } else if (card && card.type === 'series') {
    const se = { kind: card.kindSeries, param: Number(move.param ?? card.param.def), owner: actor.id, k: 0, cert: null };
    const ok = Number.isFinite(se.param) && se.param >= card.param.min - 1e-9 && se.param <= card.param.max + 1e-9;
    if (!ok) result = fail('Paramètre hors limites', null);
    else {
      target.series.push(se);
      if (target.series.length > 3) target.series.shift();
      const nat = seriesNature(se);
      result = { ok: true, dPV: 0, proof: [{ txt: `${actor.name} arme une série sur ${target.name}.` }, { txt: nat.txt, tex: nat.tex }, { txt: card.law, law: true }] };
    }
  } else if (card && card.type === 'deploy') {
    if (target.S === 'C') result = { ok: true, dPV: 0, proof: [{ txt: `${target.name} est déjà dans ℂ.` }] };
    else {
      target.S = 'C';
      result = { ok: true, dPV: 0, proof: [
        { txt: `${target.name} déploie ℂ : x² + 1 = 0 devient résoluble (x = ±i), les conditions de signe disparaissent.`, tex: 'x^2+1=0\\iff x=\\pm i' },
        { txt: 'Prix : ℂ n’a aucun ordre total. Les seuils « > » lui sont interdits à lui comme à ses adversaires. Les séries, elles, le frappent toujours.' }] };
    }
  } else if (card && card.type === 'deployR') {
    if (FINITE_SETS.includes(target.S)) {
      const old = SYM[target.S];
      target.S = 'R';
      result = { ok: true, dPV: 0, proof: [{ txt: `${target.name} quitte ${old} pour ℝ : √2, π et e existent, mais le bouclier ${old} est levé.` }, { txt: card.law, law: true }] };
    } else result = { ok: true, dPV: 0, proof: [{ txt: target.S === 'R' ? `${target.name} est déjà dans ℝ.` : `${target.name} est dans ℂ : on y revient dans ℝ par |·|, Re ou Im, pas par ce coup.` }] };
  } else if (card && card.type === 'shield') {
    const S = ['N', 'Z', 'Q'][Math.round(Number(move.param ?? card.param.def))];
    if (!S) return illegal('Paramètre invalide');
    const v = classViolation(target.g, S);
    if (v) result = rupture(`Rupture : la forme de ${target.name} n’est pas dans ${SYM[S]} (${v}). On ne peut pas s’enfermer dans un ensemble dont on est déjà sorti.`, card.law);
    else {
      target.S = S;
      result = { ok: true, dPV: 0, proof: [
        { txt: `${target.name} se protège dans ${SYM[S]} : tout coup dont le résultat sort de ${SYM[S]} sera expulsé.` },
        { txt: `Contrepartie : il ne pourra lui-même plus rien jouer qui sorte de ${SYM[S]} (√, ln, exp${S !== 'Q' ? ', division' : ''}…).` },
        { txt: card.law, law: true }] };
    }
  } else if (card && card.type === 'criterion') {
    if (!target.series.length) result = { ok: true, dPV: 0, proof: [{ txt: `${target.name} n’a aucune série à examiner : le critère ne sert à rien ici.` }, { txt: card.law, law: true }] };
    else {
      const proof = [{ txt: `${actor.name} applique « ${card.name} » aux séries de ${target.name}.` }];
      for (const se of target.series) {
        const name = se.kind === 'geo' ? `Σ ${SERIES_A}·${se.param}ᵏ` : `Σ ${SERIES_A}/kᵖ (p=${se.param})`;
        if (se.cert) { proof.push({ txt: `${name} : déjà certifiée (${se.cert === 'conv' ? 'convergente' : 'divergente'}).` }); continue; }
        const v = criterionVerdict(card.crit, se);
        proof.push({ txt: `${name} : ${v.txt}`, tex: v.tex });
        if (v.verdict === 'conv') { se.cert = 'conv'; proof.push({ txt: 'Borne certifiée : vous pouvez provisionner, les dégâts restants sont divisés par 2 (règle de jeu).' }); }
        else if (v.verdict === 'div') { se.cert = 'div'; proof.push({ txt: 'Divergence démontrée : l’instabilité retombe en entier sur le lanceur de la série (règle de jeu).' }); }
      }
      proof.push({ txt: card.law, law: true });
      result = { ok: true, dPV: 0, proof };
    }
  } else if (card && card.type === 'integral') {
    if (target.D.length !== 1) {
      result = rupture(`Rupture : le domaine de ${target.name} n’est pas un intervalle (trou ou coupure). Une primitive exige la continuité sur un intervalle.`, card.law);
    } else {
      const F = integrate(target.g);
      if (!F) return illegal('Primitive hors du catalogue du moteur (formes usuelles : polynômes, exp, sin, cos, ln, √, |·|, 1/(ax+b)…)');
      plan = { newG: F, cons: constraintsOf(F, X), proof: [{ txt: `${actor.name} intègre la forme de ${target.name} (constante d’intégration nulle).`, tex: `G(x)=${astTex(F)}` }] };
    }
  } else if (card && card.type === 'inverse') {
    if (target.S === 'C') result = rupture(`Rupture : ${target.name} est dans ℂ où les fonctions usuelles sont multivaluées (ln z, √z) : il faut choisir une branche, la réciproque n’est pas unique.`, card.law);
    else if (target.D.length !== 1) result = rupture(`Rupture : le domaine de ${target.name} n’est pas un intervalle : la réciproque serait ambiguë.`, card.law);
    else {
      const I = target.D[0];
      const im = imageOfInterval(target.g, I);
      if (!im.ok) result = rupture(`Rupture : g n’est pas bijective de D sur son image (${im.reason}). Exemple : x² ne distingue pas x de −x.`, card.law);
      else {
        const mid = midOf(I);
        const signOf = (n) => Math.sign(ev(n, [mid, 0])[0]);
        const newG = invertAst(target.g, X, signOf);
        if (!newG) return illegal('Inverse non exprimable par le moteur (x doit apparaître une seule fois, avec des fonctions du catalogue)');
        // garde-fou : g⁻¹(g(x)) = x sur quelques points du domaine
        const lo = Number.isFinite(I.lo) ? I.lo : mid - 10, hi = Number.isFinite(I.hi) ? I.hi : mid + 10;
        for (const u of [0.2, 0.4, 0.6, 0.8]) {
          const x = lo + (hi - lo) * u;
          const y = ev(target.g, [x, 0]);
          const back = ev(newG, y);
          if (!(Math.abs(back[0] - x) <= 1e-6 * (1 + Math.abs(x))) && Number.isFinite(x)) return illegal('Inversion non fiable pour cette forme');
        }
        plan = { newG, newD: [im.iv], cons: [], proof: [
          { txt: `${actor.name} inverse la forme de ${target.name} : g est bijective de D sur son image.` },
          { txt: 'Nouveau domaine = image de l’ancien :', tex: `g(D)=${setTex([im.iv])}` },
          { txt: 'Nouvelle forme :', tex: `g^{-1}(x)=${astTex(newG)}` }] };
      }
    }
  } else if (card && card.type === 'powser') {
    const rho = Number(move.param ?? card.param.def);
    if (!Number.isFinite(rho) || rho < card.param.min - 1e-9 || rho > card.param.max + 1e-9) return illegal('Rayon invalide');
    const y = target.g;
    const z = sub(num(1), mul(num(1 / rho), y));
    const newG = card.kindP === 'geo' ? div(num(1), z) : mul(num(-1), fn('ln', z));
    let cons;
    if (card.kindP === 'log' && target.S !== 'C') cons = [{ h: sub(num(rho), y), kind: 'pos' }, { h: add(num(rho), y), kind: 'nonneg' }];
    else cons = [{ h: sub(num(rho), fn('abs', y)), kind: 'pos', real: true }];
    plan = { newG, cons, proof: [
      { txt: `${actor.name} déploie une série entière de rayon ρ = ${rho} sur ${target.name} : elle converge ssi |g(x)| < ρ.`, tex: card.kindP === 'geo' ? `\\sum_{k\\ge0}\\left(\\frac{g}{${rho}}\\right)^k=\\frac{1}{1-g/${rho}}` : `\\sum_{k\\ge1}\\frac{(g/${rho})^k}{k}=-\\ln\\left(1-\\frac{g}{${rho}}\\right)` },
      ...(card.kindP === 'log' && target.S !== 'C' ? [{ txt: 'Au bord : g = −ρ converge (série harmonique alternée), g = +ρ diverge (harmonique) : le domaine est [−ρ, ρ[.' }] : [{ txt: 'Au bord |g| = ρ le terme ne tend pas vers 0 : divergence, le bord est exclu.' }])] };
  } else if (card && card.type === 'factor') {
    const F = FACTORS[Math.round(Number(move.param ?? card.param.def))];
    if (!F) return illegal('Paramètre invalide');
    const g = target.g;
    if (F.op === 'mul') {
      const canc = g.t === 'div' && same(g.b, F.h);
      const newG = canc ? g.a : mul(g, F.h);
      plan = { newG, cons: [], proof: [{ txt: `${actor.name} multiplie la forme de ${target.name} par ${F.name}.`, tex: `g\\mapsto ${astTex(newG)}` },
        ...(canc ? [{ txt: 'Simplification : (p/q)·q = p. Mais le domaine garde le trou de q = 0 : il faut le réparer par une limite.' }] : [])] };
    } else {
      const newG = div(g, F.h);
      plan = { newG, cons: [{ h: F.h, kind: 'nonzero' }], proof: [{ txt: `${actor.name} divise la forme de ${target.name} par ${F.name}.`, tex: `g\\mapsto ${astTex(newG)}` }] };
    }
  } else if (card && card.type === 'repair') {
    const hs = holes(target.D).map((h) => (Math.abs(h) < 1e-9 ? 0 : parseFloat(h.toPrecision(10))));
    const method = Math.round(Number(move.param ?? card.param.def));
    const mname = card.param.labels[method];
    if (!hs.length) result = { ok: true, dPV: 0, proof: [{ txt: `${target.name} n’a aucun trou à réparer : le domaine est déjà sans point isolé retiré.` }, { txt: card.law, law: true }] };
    else {
      let g = target.g, D = target.D;
      const proof = [{ txt: `${actor.name} tente de réparer les trous de ${target.name} par la méthode « ${mname} ».` }];
      const fixed = [], bad = [];
      for (const h of hs) {
        const r = repairLimit(target.g, h, method);
        if (r.ok) {
          g = fill(g, h, r.v);
          D = normalize([...D, { lo: h, hi: h, loC: true, hiC: true }]);
          fixed.push(h);
          proof.push({ txt: r.txt, tex: r.tex });
          proof.push({ txt: `Prolongement par continuité : g(${h}) := ${r.v}. Le trou en x = ${h} est comblé.` });
        } else bad.push({ h, why: r.why });
      }
      if (!fixed.length) result = rupture(`Rupture : réparation impossible — ${bad[0].why}.`, card.law);
      else {
        for (const b of bad) proof.push({ txt: `Le trou en x = ${b.h} reste ouvert : ${b.why}.` });
        plan = { newG: g, newD: D, cons: [], proof };
      }
    }
  } else if (card && card.type === 'deriv') {
    const cons = [];
    const newG = diff(target.g, cons);
    if (size(newG) > 250) return illegal('Expression trop complexe pour être dérivée à nouveau');
    plan = { newG, cons, proof: [{ txt: `${actor.name} dérive la forme de ${target.name}.`, tex: `g'(x)=${astTex(newG)}` }] };
  } else if (card && card.type === 'threshold') {
    const a = Number(move.param ?? card.param.def);
    if (!Number.isFinite(a)) return illegal('Paramètre invalide');
    plan = { newG: target.g, cons: [{ h: sub(target.g, num(a)), kind: 'pos' }], proof: [{ txt: `${actor.name} impose le seuil g(x) > ${a} à ${target.name}.` }] };
  } else {
    // compose (carte) ou expression libre
    let f, param;
    if (card) {
      if (card.param) {
        param = Number(move.param ?? card.param.def);
        if (!Number.isFinite(param) || param < card.param.min || param > card.param.max || (card.param.nonzero && param === 0)) return illegal('Paramètre invalide');
      }
      f = card.build(param);
    } else f = ast;
    const newG = subst(f, target.g);
    plan = { newG, cons: constraintsOf(f, target.g), f, proof: [{ txt: `${actor.name} compose ${label} avec la forme de ${target.name}.`, tex: `g\\ \\mapsto\\ ${astTex(newG)}` }] };
  }

  if (plan) {
    const proof = [...plan.proof];
    const viol = classViolation(plan.newG, target.S);
    if (viol) {
      proof.push({ txt: `Bouclier ${SYM[target.S]} : ${viol}. Le résultat est expulsé de ${SYM[target.S]} : la forme de ${target.name} reste inchangée.` });
      if (card) proof.push({ txt: card.law, law: true });
      result = { ok: true, blocked: true, dPV: 0, proof };
    } else {
      let D;
      if (plan.newD) D = plan.newD;
      else {
        if (!plan.cons.length) proof.push({ txt: 'Aucune condition d’existence nouvelle : le domaine est inchangé.' });
        D = restrictAll(target, plan.cons, proof);
      }
      target.g = plan.newG;
      target.D = D;
      if (card && card.toR && target.S === 'C') { target.S = 'R'; proof.push({ txt: `${target.name} revient dans ℝ : la valeur obtenue est réelle.` }); }
      const dPV = pvBefore - pvF(target);
      const hs = holes(D);
      proof.push({ txt: 'Nouveau domaine :', tex: `D'=${setTex(D)}` });
      if (hs.length) proof.push({ txt: `Trou(s) en x = ${hs.slice(0, 4).map((h) => parseFloat(h.toPrecision(4))).join(', ')} : mesure nulle, mais la continuité y est perdue.` });
      proof.push({ txt: `Intégrité de ${target.name} : ${pvBefore.toFixed(1)} → ${pvF(target).toFixed(1)} PV (${dPV >= 0 ? '−' : '+'}${Math.abs(dPV).toFixed(1)}).` });
      if (card) proof.push({ txt: card.law, law: true });
      result = { ok: true, dPV, proof };
      if (plan.f) result.detail = { type: 'domain', f: plan.f, gBefore, Dbefore, Dafter: D, S: target.S };
      if (foe && dPV >= 10) target.riposte = true;
    }
  }

  for (const f of new Set([target, actor])) settle(f, result.proof);
  if (result.ok && !result.rupture && target !== undefined) {
    result.dPV = pvBefore - pvF(target);
    result.impact = { a: pvBefore, b: pvF(target), parts: lossBreakdown(tBefore, target), target: target.id };
  }
  for (const f of [target, actor]) {
    if (f.alive && pvF(f) < 1) { f.alive = false; result.proof.push({ txt: `Domaine épuisé : ${f.name} est vaincu.` }); }
  }
  if (move.kind !== 'id') actor.riposte = false; // le rabais de riposte est consommé par toute action
  if (card && !result.law) result.law = card.law;
  result.cost = cost;
  // toute fonction jouée devient lisible par l'adversaire (elle peut être recopiée)
  if (move.kind === 'expr' && !opts.free) {
    const key = String(move.src).replace(/\s+/g, '');
    s.copied = [...(s.copied ?? []).filter((c) => !(c.team === actor.team && c.key === key)), { team: actor.team, src: String(move.src).trim(), key, name: move.name ?? null }].slice(-12);
  }
  result.label = label;
  result.ok = result.ok !== false;
  s.done = winner(s) !== null;
  s.winner = winner(s);
  return { state: s, result };
}

// ----- Puissance standard d'une fonction jouée comme arme (utilisée par le Robot Chérif, l'IA et l'interface) -----
// PV retirés à une forme standard (g = x sur ℝ) ; la surcharge d'énergie en découle : plus l'arme est forte, plus elle coûte.
const _pw = new Map();
export function standardPower(src) {
  const key = String(src).replace(/\s+/g, '');
  if (_pw.has(key)) return _pw.get(key);
  let p = 0;
  try {
    const me = newFighter('me', 'Vous', 0, 'polyvalent', 3); me.energy = MAX_ENERGY;
    const foe = newFighter('foe', 'Cible', 1, 'polyvalent', 3);
    const st = { fighters: [me, foe], order: ['me', 'foe'], turnIdx: 0, round: 1, level: 3, mode: 'solo', seed: 1, allowed: null, noExpr: false, turnSeconds: null, done: false, winner: null };
    const r = applyMove(st, { kind: 'expr', src, actor: 'me', target: 'foe' }, { free: true }).result;
    p = r.illegal ? 0 : Math.max(0, r.dPV ?? 0);
  } catch { p = 0; }
  _pw.set(key, p); return p;
}
export const surchargeOf = (power) => Math.max(0, Math.min(6, Math.floor(power / 40)));
export const copyExtra = (src) => surchargeOf(standardPower(src));

// ----- Début de tour : énergie + pression des suites/séries --------------------------------
export function startTurn(state) {
  const s = cloneState(state);
  const f = currentFighter(s);
  const proof = [];
  f.energy = Math.min(MAX_ENERGY, f.energy + 3);
  const keep = [];
  for (const se of f.series) {
    const nat = seriesNature(se);
    const d = seriesTerm(se, se.k) * seriesMult(se);
    addExtra(f, 'series', d);
    const tag = se.cert === 'conv' ? ' (parée)' : se.cert === 'div' ? ' (divergence démontrée)' : '';
    let line = `Série ${se.kind === 'geo' ? `géométrique (q=${se.param})` : `de Riemann (p=${se.param})`}${tag} : terme u_${se.k} = ${d.toFixed(2)} → −${d.toFixed(2)} PV sur ${f.name}.`;
    if (!nat.conv) {
      const owner = byId(s, se.owner);
      if (owner && owner.alive) {
        const back = backlashRate(se) * d;
        addExtra(owner, 'series', back);
        line += ` Divergente : ${owner.name} subit l’instabilité (−${back.toFixed(2)} PV).`;
        if (pvF(owner) < 1) { owner.alive = false; line += ` ${owner.name} est vaincu.`; }
      }
    }
    proof.push({ txt: line });
    se.k++;
    if (!(nat.conv && d < 0.05) && se.k < 80) keep.push(se);
  }
  f.series = keep;
  if (f.alive && pvF(f) < 1) { f.alive = false; proof.push({ txt: `${f.name} est vaincu par l’accumulation.` }); }
  s.done = winner(s) !== null;
  s.winner = winner(s);
  return { state: s, proof };
}

export { astTex, setTex, holes };
