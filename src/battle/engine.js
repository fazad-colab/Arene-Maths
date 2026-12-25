// Mode Battle : combat en temps réel contre des NOMBRES. Un ennemi est détruit quand sa valeur est annulée
// (valeur = 0), et chaque compétence est une vraie opération mathématique soumise à ses conditions d'existence.
// Moteur pur : aucune horloge ni DOM ; tout passe par step(st, dt) et cast(st, …).
import { makeRng } from '../ai.js';

const tx = (fr, en) => ({ fr, en });
export const EPS = 1e-9;
const near = (a, b) => Math.abs(a - b) < 1e-7;

// ---------- Valeurs ----------
// n : réel · p : polynôme (c[k] coefficient de x^k) · c : complexe · s : série · o : pôle 1/x (x→0) · v : espace ℝ^d · i : divergent dormant
export const N = (v) => ({ t: 'n', v });
export const P = (...c) => ({ t: 'p', c });
export const Z = (re, im) => ({ t: 'c', re, im });
export function isDead(val) {
  switch (val.t) {
    case 'n': return Math.abs(val.v) < EPS;
    case 'p': return val.c.every((x) => Math.abs(x) < EPS);
    case 'c': return Math.abs(val.re) < EPS && Math.abs(val.im) < EPS;
    case 'v': return val.dim <= 0;
    default: return false;
  }
}
const f = (x) => (Number.isInteger(+x.toFixed(6)) ? String(+x.toFixed(6)) : String(+x.toFixed(3)));
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n) => String(n).split('').map((c) => SUP[+c] ?? '⁻').join('');
export function show(val) {
  switch (val.t) {
    case 'n': {
      const lg = Math.log(Math.abs(val.v));
      if (val.v > 0 && val.v !== 1 && Math.abs(lg - Math.round(lg)) < 1e-9 && Math.round(lg) !== 0) return `e${sup(Math.round(lg))}`;
      return f(val.v);
    }
    case 'p': {
      const terms = [];
      for (let k = val.c.length - 1; k >= 0; k--) { const a = val.c[k]; if (Math.abs(a) < EPS) continue; terms.push(`${a < 0 ? '−' : terms.length ? '+' : ''}${Math.abs(a) === 1 && k > 0 ? '' : f(Math.abs(a))}${k > 0 ? 'x' + (k > 1 ? sup(k) : '') : ''}`); }
      return terms.join(' ') || '0';
    }
    case 'c': return `${f(val.re)}${val.im < 0 ? ' − ' : ' + '}${Math.abs(val.im) === 1 ? '' : f(Math.abs(val.im))}i`;
    case 's': return `Σ ${val.lab}`;
    case 'o': return '1/x';
    case 'v': return `ℝ${sup(val.dim)}`;
    case 'i': return '∞';
    default: return '?';
  }
}

// ---------- Compétences ----------
// min : indice de classe qui la débloque (0 = 6ᵉ) · cost : énergie · cd : recharge (s) · role : famille en mode équipe
// apply(val, ctx) → { val } | { fail: texte }   (ctx.C : ℂ déployé)
const fail = (fr, en) => ({ fail: tx(fr, en) });
const onNum = (fnc) => (v, ctx) => {
  if (v.t === 'n') return fnc(v.v, ctx);
  if (v.t === 'p') { const r = fnc(v.c[0], ctx); return r.fail ? r : { val: { t: 'p', c: [r.val.v, ...v.c.slice(1)] } }; }
  if (v.t === 'c') return null; // laissé à la version complexe
  return fail('Cette opération ne s’applique pas à cet ennemi.', 'This operation does not apply to this enemy.');
};
const shiftBy = (a) => (v, ctx) => {
  if (v.t === 'n') return { val: N(v.v + a) };
  if (v.t === 'p') return { val: { t: 'p', c: [v.c[0] + a, ...v.c.slice(1)] } };
  if (v.t === 'c') return ctx.C ? { val: Z(v.re + a, v.im) } : fail('Un complexe est hors de portée dans ℝ : ramenez-le avec Re, Im ou |z|.', 'A complex number is out of reach in ℝ: bring it back with Re, Im or |z|.');
  return fail('Cette opération ne s’applique pas à cet ennemi.', 'This operation does not apply to this enemy.');
};
const scaleBy = (k) => (v, ctx) => {
  if (v.t === 'n') return { val: N(v.v * k) };
  if (v.t === 'p') return { val: { t: 'p', c: v.c.map((x) => x * k) } };
  if (v.t === 'c') return ctx.C ? { val: Z(v.re * k, v.im * k) } : fail('Dans ℝ, un complexe est intouchable : utilisez Re, Im ou |z|.', 'In ℝ a complex number is untouchable: use Re, Im or |z|.');
  return fail('Cette opération ne s’applique pas à cet ennemi.', 'This operation does not apply to this enemy.');
};
const needC = (v, ctx) => (v.t === 'c' && !ctx.C ? fail('Seuls Re, Im et |z| atteignent un complexe depuis ℝ. Déployez ℂ pour les autres compétences.', 'Only Re, Im and |z| reach a complex number from ℝ. Deploy ℂ for the others.') : null);

export const SKILLS = {
  add1: { tex: '+1', name: tx('Plus un', 'Plus one'), min: 0, cost: 0, cd: 0.3, role: 'alg', apply: shiftBy(1), law: tx('Translation : x ↦ x + 1.', 'Translation: x ↦ x + 1.') },
  sub1: { tex: '−1', name: tx('Moins un', 'Minus one'), min: 0, cost: 0, cd: 0.3, role: 'alg', apply: shiftBy(-1), law: tx('Translation : x ↦ x − 1.', 'Translation: x ↦ x − 1.') },
  add5: { tex: '+5', name: tx('Plus cinq', 'Plus five'), min: 0, cost: 0, cd: 0.4, role: 'alg', apply: shiftBy(5), law: tx('Translation : x ↦ x + 5.', 'Translation: x ↦ x + 5.') },
  sub5: { tex: '−5', name: tx('Moins cinq', 'Minus five'), min: 0, cost: 0, cd: 0.4, role: 'alg', apply: shiftBy(-5), law: tx('Translation : x ↦ x − 5.', 'Translation: x ↦ x − 5.') },
  zero: { tex: '×0', name: tx('Annihilateur', 'Annihilator'), min: 1, cost: 6, cd: 8, role: 'alg', apply: (v, ctx) => { const r = scaleBy(0)(v, ctx); return r; }, law: tx('Zéro est absorbant : x × 0 = 0. Puissant mais très coûteux en énergie.', 'Zero is absorbing: x × 0 = 0. Powerful but very expensive in energy.') },
  mul2: { tex: '×2', name: tx('Double', 'Double'), min: 2, cost: 0, cd: 0.4, role: 'alg', apply: scaleBy(2), law: tx('Homothétie de rapport 2 : bijection de ℝ.', 'Scaling by 2: a bijection of ℝ.') },
  half: { tex: '÷2', name: tx('Moitié', 'Half'), min: 2, cost: 0, cd: 0.4, role: 'alg', apply: scaleBy(0.5), law: tx('Homothétie de rapport ½ : bijection de ℝ.', 'Scaling by ½: a bijection of ℝ.') },
  neg: { tex: '−x', name: tx('Opposé', 'Opposite'), min: 1, cost: 0, cd: 0.4, role: 'alg', apply: (v, ctx) => scaleBy(-1)(v, ctx), law: tx('Opposé : x + (−x) = 0. Symétrie par rapport à 0.', 'Opposite: x + (−x) = 0. Symmetry about 0.') },
  inv: { tex: '1/x', name: tx('Inverse', 'Inverse'), min: 2, cost: 0, cd: 0.6, role: 'alg', law: tx('1/y existe pour y ≠ 0 ; inverse de lui-même : 1/(1/y) = y.', '1/y exists for y ≠ 0; it is its own inverse: 1/(1/y) = y.'),
    apply: (v, ctx) => { const e = needC(v, ctx); if (e) return e; if (v.t === 'n') return Math.abs(v.v) < EPS ? fail('1/0 n’existe pas.', '1/0 does not exist.') : { val: N(1 / v.v) }; if (v.t === 'c') { const m = v.re * v.re + v.im * v.im; return { val: Z(v.re / m, -v.im / m) }; } return fail('1/x ne s’applique pas à ce polynôme (le résultat n’en est plus un).', '1/x does not apply to this polynomial (the result is no longer one).'); } },
  sq: { tex: 'x²', name: tx('Carré', 'Square'), min: 3, cost: 0, cd: 0.6, role: 'alg', law: tx('x² est positif et efface le signe : (−3)² = 3².', 'x² is non-negative and erases the sign: (−3)² = 3².'),
    apply: (v, ctx) => { const e = needC(v, ctx); if (e) return e; if (v.t === 'n') return { val: N(v.v * v.v) }; if (v.t === 'c') return { val: Z(v.re * v.re - v.im * v.im, 2 * v.re * v.im) }; return fail('Le carré ne s’applique pas à cet ennemi.', 'The square does not apply to this enemy.'); } },
  sqrt: { tex: '√x', name: tx('Racine', 'Root'), min: 3, cost: 0, cd: 0.6, role: 'alg', law: tx('Dans ℝ, √y exige y ≥ 0 ; √(x²) = |x|. Dans ℂ, √(−a) = i√a.', 'In ℝ, √y requires y ≥ 0; √(x²) = |x|. In ℂ, √(−a) = i√a.'),
    apply: (v, ctx) => { if (v.t === 'n') { if (v.v >= 0) return { val: N(Math.sqrt(v.v)) }; return ctx.C ? { val: Z(0, Math.sqrt(-v.v)) } : fail('√ exige y ≥ 0 dans ℝ. Utilisez |x| avant, ou entrez dans la zone ℂ.', '√ requires y ≥ 0 in ℝ. Use |x| first, or enter the ℂ zone.'); } return fail('Cette racine ne s’applique pas ici (utilisez |z| pour un complexe).', 'This root does not apply here (use |z| for a complex number).'); } },
  abs: { tex: '|x|', name: tx('Valeur absolue', 'Absolute value'), min: 3, cost: 0, cd: 0.6, role: 'ens', law: tx('|z| est un réel ≥ 0, même pour z ∈ ℂ : c’est une sortie de ℂ vers ℝ.', '|z| is a real ≥ 0, even for z ∈ ℂ: it brings you out of ℂ into ℝ.'),
    apply: (v) => { if (v.t === 'n') return { val: N(Math.abs(v.v)) }; if (v.t === 'c') return { val: N(Math.hypot(v.re, v.im)) }; return fail('Valeur absolue impossible ici.', 'Absolute value is not possible here.'); } },
  exp: { tex: 'eˣ', name: tx('Exponentielle', 'Exponential'), min: 4, cost: 0, cd: 0.6, role: 'ana', law: tx('eˣ > 0 pour tout x : elle ne s’annule jamais. Elle fait grossir l’ennemi !', 'eˣ > 0 for all x: it never vanishes. It makes the enemy grow!'),
    apply: (v) => (v.t === 'n' ? { val: N(Math.exp(v.v)) } : fail('Exponentielle impossible ici.', 'Exponential is not possible here.')) },
  ln: { tex: 'ln', name: tx('Logarithme', 'Logarithm'), min: 4, cost: 0, cd: 0.6, role: 'ana', law: tx('ln y exige y > 0 ; ln 1 = 0 : un ennemi de valeur 1 s’annule. ln est la réciproque de exp.', 'ln y requires y > 0; ln 1 = 0: an enemy of value 1 is annulled. ln is the inverse of exp.'),
    apply: (v) => { if (v.t !== 'n') return fail('ln ne s’applique pas ici.', 'ln does not apply here.'); return v.v > 0 ? { val: N(Math.log(v.v)) } : fail('ln exige y > 0.', 'ln requires y > 0.'); } },
  deriv: { tex: 'd/dx', name: tx('Dériver', 'Differentiate'), min: 5, cost: 0, cd: 0.25, role: 'ana', law: tx('Dériver baisse le degré de 1 ; la dérivée d’une constante est 0. Un polynôme de degré d meurt après d + 1 dérivations.', 'Differentiating lowers the degree by 1; the derivative of a constant is 0. A degree-d polynomial dies after d + 1 derivations.'),
    apply: (v) => { if (v.t !== 'p') return fail('Seules les fonctions polynomiales se dérivent ici.', 'Only polynomial functions can be differentiated here.'); const c = v.c.slice(1).map((a, k) => a * (k + 1)); return { val: { t: 'p', c: c.length ? c : [0] } }; } },
  integ: { tex: '∫', name: tx('Primitive', 'Antiderivative'), min: 5, cost: 0, cd: 0.5, role: 'ana', law: tx('Intégrer monte le degré de 1 : c’est l’inverse de dériver, donc ça fait grossir l’ennemi.', 'Integrating raises the degree by 1: it is the inverse of differentiating, so it makes the enemy grow.'),
    apply: (v) => { if (v.t !== 'p') return fail('Primitive impossible ici.', 'Antiderivative is not possible here.'); return { val: { t: 'p', c: [0, ...v.c.map((a, k) => a / (k + 1))] } }; } },
  lever: { tex: '×x', name: tx('Lever l’indéterminée', 'Remove the pole'), min: 6, cost: 1, cd: 0.6, role: 'ana', law: tx('x · (1/x) = 1 pour x ≠ 0 : multiplier par x lève le pôle de 1/x en 0 et laisse la limite 1.', 'x · (1/x) = 1 for x ≠ 0: multiplying by x removes the pole of 1/x at 0 and leaves the limit 1.'),
    apply: (v) => (v.t === 'o' ? { val: N(1) } : fail('Aucun pôle à lever ici.', 'No pole to remove here.')) },
  crit: { tex: 'Σ?', name: tx('Critère', 'Test'), min: 6, cost: 1, cd: 0.8, role: 'ana', law: tx('Un critère (d’Alembert, Riemann, géométrique) décide : si la série converge, sa somme est un nombre ; sinon elle est divergente.', 'A test (d’Alembert, Riemann, geometric) decides: if the series converges its sum is a number; otherwise it diverges.'),
    apply: (v) => { if (v.t !== 's') return fail('Aucune série à examiner.', 'No series to examine.'); return v.conv ? { val: N(v.sum) } : { val: { t: 'i', lab: v.lab, partial: v.partial } }; } },
  tronq: { tex: 'S₅', name: tx('Tronquer', 'Truncate'), min: 6, cost: 1, cd: 0.8, role: 'ana', law: tx('Une série divergente n’a pas de somme, mais sa somme partielle S₅ (les 5 premiers termes) est un nombre fini.', 'A divergent series has no sum, but its partial sum S₅ (first 5 terms) is a finite number.'),
    apply: (v) => (v.t === 'i' ? { val: N(v.partial) } : v.t === 's' ? fail('Examinez d’abord la série avec le critère.', 'Examine the series first with the test.') : fail('Rien à tronquer ici.', 'Nothing to truncate here.')) },
  conj: { tex: 'z̄', name: tx('Conjugué', 'Conjugate'), min: 7, cost: 0, cd: 0.5, role: 'ens', law: tx('z̄ = a − bi ; z + z̄ = 2a est réel, z·z̄ = |z|².', 'z̄ = a − bi; z + z̄ = 2a is real, z·z̄ = |z|².'),
    apply: (v, ctx) => { if (v.t !== 'c') return fail('Le conjugué ne sert qu’aux complexes.', 'The conjugate is only for complex numbers.'); const e = needC(v, ctx); return e || { val: Z(v.re, -v.im) }; } },
  re: { tex: 'Re', name: tx('Partie réelle', 'Real part'), min: 7, cost: 1, cd: 0.5, role: 'ens', law: tx('Re(a + bi) = a. Elle projette ℂ sur ℝ : un imaginaire pur bi est annulé.', 'Re(a + bi) = a. It projects ℂ onto ℝ: a purely imaginary bi is annulled.'),
    apply: (v) => (v.t === 'c' ? { val: N(v.re) } : fail('Re ne sert qu’aux complexes.', 'Re is only for complex numbers.')) },
  im: { tex: 'Im', name: tx('Partie imaginaire', 'Imaginary part'), min: 7, cost: 1, cd: 0.5, role: 'ens', law: tx('Im(a + bi) = b : un réel pur a (b = 0) est annulé.', 'Im(a + bi) = b: a pure real a (b = 0) is annulled.'),
    apply: (v) => (v.t === 'c' ? { val: N(v.im) } : fail('Im ne sert qu’aux complexes.', 'Im is only for complex numbers.')) },
  muli: { tex: '×i', name: tx('Rotation ×i', 'Rotate ×i'), min: 7, cost: 1, cd: 0.5, role: 'ens', law: tx('Multiplier par i tourne de 90° : (a + bi)·i = −b + ai. Quatre rotations ramènent au départ (i⁴ = 1).', 'Multiplying by i rotates by 90°: (a + bi)·i = −b + ai. Four rotations bring you back (i⁴ = 1).'),
    apply: (v, ctx) => { if (v.t !== 'c') return fail('×i ne sert qu’aux complexes.', '×i is only for complex numbers.'); const e = needC(v, ctx); return e || { val: Z(-v.im, v.re) }; } },
  lin: { tex: 'dép.', name: tx('Dépendance', 'Dependence'), min: 7, cost: 2, cd: 1.5, role: 'ens', law: tx('Si un vecteur est combinaison linéaire des autres, il ne sert à rien : la dimension du Span baisse de 1. ℝ³ → ℝ² → ℝ → {0}.', 'If a vector is a linear combination of the others it adds nothing: the dimension of the span drops by 1. ℝ³ → ℝ² → ℝ → {0}.'),
    apply: (v) => (v.t === 'v' ? { val: { t: 'v', dim: v.dim - 1 } } : fail('Aucune famille de vecteurs ici.', 'No family of vectors here.')) },
};
// Les compétences qui s'appliquent aux complexes même depuis ℝ (projections)
const PROJECTIONS = ['re', 'im', 'abs'];
// complexes + compétences numériques génériques (add/mul) passent par shiftBy/scaleBy (ctx.C) ; neg et zero aussi.

export const SKILL_IDS = Object.keys(SKILLS);
export const skillsFor = (ci) => SKILL_IDS.filter((id) => SKILLS[id].min <= ci);
const hasRoleSkills = (ci, role) => skillsFor(ci).filter((id) => (SKILLS[id].role ?? 'alg') === role);
export const ROLE_SKILLS = (ci, role) => hasRoleSkills(ci, role);
export const ROLES_B = [
  { id: 'alg', name: tx('Algébriste', 'Algebraist'), ico: '➕' },
  { id: 'ana', name: tx('Analyste', 'Analyst'), ico: '∫' },
  { id: 'ens', name: tx('Ensembliste', 'Set theorist'), ico: 'ℂ' },
];

// Applique une compétence à une valeur (sans état de jeu) : sert aux tests, au solveur et au jeu
export const ctxZ = (z) => ({ C: z >= 4, Z: z });
export const ctxFor = (st, e) => ctxZ(e?.zone ?? st.hz);
export function applySkill(id, val, ctx = { C: false }) {
  const s = SKILLS[id];
  if (!s || !s.apply) return { fail: tx('Compétence inconnue.', 'Unknown skill.') };
  if (val.t === 'c' && !ctx.C && !PROJECTIONS.includes(id)) return fail('Dans ℝ, un complexe est intouchable : utilisez Re, Im ou |z|, ou entrez dans la zone ℂ.', 'In ℝ a complex number is untouchable: use Re, Im or |z|, or enter the ℂ zone.');
  if (val.t === 'c') {
    if (id === 'neg') return ctx.C ? { val: Z(-val.re, -val.im) } : s.apply(val, ctx);
    if (id === 'zero') return ctx.C ? { val: Z(0, 0) } : s.apply(val, ctx);
  }
  let r = s.apply(val, ctx);
  if (r === null) r = fail('Opération impossible.', 'Operation not possible.');
  // perméabilité : le résultat doit rester dans l'ensemble de la zone, sinon il est expulsé
  if (r.val && ctx.Z !== undefined && !inZone(r.val, ctx.Z)) return { fail: tx(`Résultat hors de ${ZSYM[ctx.Z]} : expulsé. ${ZLAW[ctx.Z].fr}`, `Result outside ${ZSYM[ctx.Z]}: expelled. ${ZLAW[ctx.Z].en}`) };
  return r;
}

// Solveur : plus court enchaînement de compétences qui annule la valeur (parcours en largeur)
export function solve(val, ids, ctx = { C: false }, maxDepth = 6, maxNodes = 30000) {
  const key = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' ? Math.round(x * 1e6) / 1e6 : x));
  let useIds = ids.filter((i) => i !== 'zero' && !i.startsWith('x:'));
  // un polynôme ne s'attaque qu'en dérivant : on n'explore pas les autres opérations (même résultat, bien moins de nœuds)
  if (val.t === 'p' && useIds.includes('deriv')) useIds = ['deriv', 'sub1', 'sub5', 'add1', 'add5'].filter((i) => useIds.includes(i));
  let frontier = [{ v: val, path: [] }];
  const seen = new Set([key(val)]);
  if (isDead(val)) return [];
  let nodes = 0;
  for (let d = 0; d < maxDepth; d++) {
    const next = [];
    for (const n of frontier) {
      for (const id of useIds) {
        if (++nodes > maxNodes) return null;
        const r = applySkill(id, n.v, ctx);
        if (r.fail || !r.val) continue;
        if (r.val.t === 'n' && Math.abs(r.val.v) > 1e6) continue;
        const path = [...n.path, id];
        if (isDead(r.val)) return path;
        const k = key(r.val);
        if (seen.has(k)) continue;
        seen.add(k); next.push({ v: r.val, path });
      }
    }
    frontier = next;
  }
  return null;
}

// ---------- Génération d'ennemis par classe ----------
export const CLASS_COUNT = 10;
const pickF = (rng, a) => a[Math.floor(rng() * a.length)];
const int = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
const SQUARES = [4, 9, 16, 25, 36, 49, 64, 81];
const SERIES = [
  { lab: '(½)ᵏ', conv: true, sum: 2 }, { lab: '(⅓)ᵏ', conv: true, sum: 1.5 }, { lab: '1/(k(k+1))', conv: true, sum: 1 }, { lab: 'k/2ᵏ', conv: true, sum: 2 },
  { lab: '1ᵏ', conv: false, partial: 5 }, { lab: '2ᵏ', conv: false, partial: 31 }, { lab: 'k', conv: false, partial: 10 },
];
const KIND_MIN = { n0: 0, sq: 0, n1: 1, neg2: 1, q: 2, ex: 3, poly: 3, ser: 3, pole: 3, cx: 4, cxp: 4 };
export function makeValue(ci, rng, opts = {}) {
  const kinds = ci === 0 ? ['n0'] : ci === 1 ? ['n0', 'n1'] : ci === 2 ? ['n1', 'q'] : ci === 3 ? ['n1', 'q', 'sq', 'neg2'] : ci === 4 ? ['sq', 'n1', 'ex', 'ex'] : ci === 5 ? ['poly', 'poly', 'ex', 'n1'] : ci === 6 ? ['ser', 'pole', 'poly', 'ex'] : ci === 7 ? ['cx', 'cx', 'pole', 'ser'] : ci === 8 ? ['cx', 'ser', 'poly', 'neg2', 'cxp'] : ['cx', 'cxp', 'ser', 'poly', 'pole', 'neg2'];
  const z = opts.zone ?? 9;
  let pool = kinds.filter((x) => KIND_MIN[x] <= z);
  if (!pool.length) pool = [z <= 0 ? 'n0' : z === 1 ? 'n1' : 'q'];
  const k = opts.kind ?? pickF(rng, pool);
  switch (k) {
    case 'n0': return N(int(rng, 1, 9));
    case 'n1': return N(int(rng, -9, 9) || 4);
    case 'q': return N(pickF(rng, [0.5, 1.5, 2.5, 0.25, 0.75, -0.5, -1.5, 3.5]));
    case 'sq': return N(pickF(rng, SQUARES));
    case 'neg2': return N(-pickF(rng, SQUARES));
    case 'ex': return N(Math.exp(pickF(rng, [0, 1, 1, 2, 3])));
    case 'poly': { const d = int(rng, 1, ci >= 8 ? 4 : 3); const c = Array.from({ length: d }, () => int(rng, -5, 5)); c.push(pickF(rng, [1, 2, 3, -1, -2])); return { t: 'p', c }; }
    case 'ser': { const s = pickF(rng, SERIES); return { t: 's', lab: s.lab, conv: s.conv, sum: s.sum, partial: s.partial }; }
    case 'pole': return { t: 'o' };
    case 'cx': return pickF(rng, [Z(0, 4), Z(0, -3), Z(3, 4), Z(5, 12), Z(6, 8), Z(0, 7), Z(-8, 6)]);
    case 'cxp': return pickF(rng, [Z(2, 0.5), Z(1.5, -2), Z(0, 2.5)]);
    default: return N(1);
  }
}
// Un ennemi : position x ∈ [0, 100] (la base est en 0), vitesse en unités/s
let _id = 0;
export function makeEnemy(ci, rng, o = {}) {
  const val = o.val ?? makeValue(ci, rng, o);
  const sp = (o.speed ?? (3.2 + ci * 0.35)) * (0.85 + rng() * 0.3);
  const e = { id: ++_id, x: o.x ?? 0, y: o.y ?? 0, placed: o.x !== undefined, zone: o.zone ?? null, speed: sp, val, group: o.group ?? 0, lab: o.lab ?? null, phases: o.phases ?? [], boss: !!o.boss, born: 0 };
  return e;
}
const euler = (rng, n) => { const g = ++_id; return Array.from({ length: n }, (_, i) => ({ ...makeEnemy(7, rng, { val: N(-1), lab: 'e^{iπ}', speed: 3.4 }), group: g })); };
export function bossOf(ci, rng) {
  if (ci <= 3) return makeEnemy(ci, rng, { boss: true, speed: 1.6, val: N(int(rng, 9, 19)), phases: [N(int(rng, 6, 12)), N(int(rng, 3, 9))] });
  if (ci === 4) return makeEnemy(ci, rng, { boss: true, speed: 1.4, val: N(Math.exp(3)), phases: [N(Math.exp(2)), N(Math.exp(1))] });
  if (ci === 5) return makeEnemy(ci, rng, { boss: true, speed: 1.3, val: { t: 'p', c: [2, -3, 1, 1, 1] }, phases: [{ t: 'p', c: [1, 2, 0, 1] }] });
  if (ci === 6) return makeEnemy(ci, rng, { boss: true, speed: 1.3, val: { t: 's', lab: '2ᵏ', conv: false, partial: 31 }, phases: [{ t: 'o' }, { t: 's', lab: '(½)ᵏ', conv: true, sum: 2 }] });
  if (ci === 7) return makeEnemy(ci, rng, { boss: true, speed: 1.2, lab: 'ℝ³', val: { t: 'v', dim: 3 }, phases: [Z(3, 4), Z(0, 5)] });
  if (ci === 8) return makeEnemy(ci, rng, { boss: true, speed: 1.2, val: { t: 'p', c: [1, 1, 1, 1, 1] }, phases: [{ t: 's', lab: '1ᵏ', conv: false, partial: 5 }, Z(5, 12)] });
  return makeEnemy(ci, rng, { boss: true, speed: 1.1, lab: 'e^{iπ} + 1', val: Z(-1, 0), phases: [Z(0, 3), { t: 'p', c: [1, 1, 1, 1, 1] }, { t: 's', lab: '2ᵏ', conv: false, partial: 31 }] });
}

// ---------- Partie ----------
export const MAX_ENERGY_B = 10;
// Zones : ℕ ⊂ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ en anneaux concentriques séparés par des membranes. On ne les franchit qu'en les transperçant (Percée).
export const ZONES = ['N', 'Z', 'Q', 'R', 'C'];
export const ZSYM = ['ℕ', 'ℤ', 'ℚ', 'ℝ', 'ℂ'];
export const ZR = 170;                      // chaque ensemble est un espace à lui seul : un très grand disque (rayon 170)
export const ZLAW = [
  tx('ℕ n’est pas stable par soustraction : 3 − 5 ∉ ℕ.', 'ℕ is not closed under subtraction: 3 − 5 ∉ ℕ.'),
  tx('ℤ n’est pas stable par division : 1 ÷ 2 ∉ ℤ.', 'ℤ is not closed under division: 1 ÷ 2 ∉ ℤ.'),
  tx('ℚ n’est pas complet : √2, e et π n’y sont pas.', 'ℚ is not complete: √2, e and π are not in it.'),
  tx('ℝ n’est pas algébriquement clos : √(−1) ∉ ℝ.', 'ℝ is not algebraically closed: √(−1) ∉ ℝ.'),
  tx('ℂ est algébriquement clos, mais sans ordre total.', 'ℂ is algebraically closed, but has no total order.'),
];
export const maxZoneOf = (ci) => (ci === 0 ? 0 : ci === 1 ? 1 : ci === 2 ? 2 : ci < 7 ? 3 : 4);
export const startZoneOf = (ci) => Math.min(maxZoneOf(ci), 3);
export const arenaRadius = () => ZR;
const isRat = (v) => { if (!Number.isFinite(v)) return false; for (const q of [1, 2, 3, 4, 5, 6, 8, 10, 16, 32, 64]) if (Math.abs(v * q - Math.round(v * q)) < 1e-9) return true; return false; };
// la valeur appartient-elle à l'ensemble de la zone z ?
export function inZone(val, z) {
  switch (val.t) {
    case 'n': return z >= 4 || (z === 3 ? Number.isFinite(val.v) : z === 2 ? isRat(val.v) : z === 1 ? Math.abs(val.v - Math.round(val.v)) < 1e-9 : (Math.abs(val.v - Math.round(val.v)) < 1e-9 && val.v > -1e-9));
    case 'c': return z >= 4;
    default: return z >= 3;
  }
}
export const RANGE_PLACEHOLDER = 0;
export const RANGE = 32;        // portée des compétences (unités du monde)
export const HERO_SPEED = 15;   // unités / s
export const ARENA_R = ZR;
export const RADAR_R = 90;      // portée du radar
export const dist = (st, e) => Math.hypot(e.x - st.hx, e.y - st.hy);
export function newBattle({ ci = 0, team = false, seed = 1, role = 'alg', custom = [] } = {}) {
  _id = 0;                                  // identifiants d'ennemis repartent de 1 : deux parties identiques donnent exactement les mêmes identifiants
  const rng = makeRng(seed);
  const heroes = team ? ROLES_B.map((r) => ({ role: r.id, cd: {}, ai: r.id !== role, aiT: 0 })) : [{ role: 'all', cd: {}, ai: false, aiT: 0 }];
  const waves = 3 + Math.floor(ci / 3), per = 4 + ci;
  return { custom, seed, spawned: 0, tick: 0, ci, team, rng, t: 0, base: 100, baseMax: 100, hx: 0, hy: 0, face: 1, aim: 0, aimOn: false, vx: 0, vy: 0, pCd: 0, inv: 0, hz: startZoneOf(ci), move: { x: 0, y: 0 }, aimT: 0, aimGain: 1, walked: 0, energy: 6, C: 0, hero: team ? heroes.findIndex((h) => !h.ai) : 0, heroes,
    enemies: [], queue: [], wave: 0, waves, per, kills: 0, score: 0, combo: 0, comboT: 0, chain: [], chainT: 0, target: null,
    log: [], events: [], over: null, spawnT: 1.5, bossDone: false };
}
const emit = (st, e) => { st.events.push({ ...e, t: st.t }); };
export const heroSkills = (st, hi = st.hero) => [...(st.heroes[hi].role === 'all' ? skillsFor(st.ci) : ROLE_SKILLS(st.ci, st.heroes[hi].role)), ...(st.custom ?? [])];

// Compétences forgées (chaînes certifiées par le Robot Chérif) : enregistrées sous l'identifiant « x:… »
export function registerCustom(w) {
  const steps = w.steps;
  SKILLS[w.id] = { tex: '★' + w.name.slice(0, 3), name: tx(w.name, w.name), min: 0, cost: w.cost, cd: w.cd, role: 'cus', custom: true,
    law: tx(`Chaîne forgée : ${steps.map((i) => SKILLS[i].tex).join(' → ')} (certifiée par le Robot Chérif).`, `Forged chain: ${steps.map((i) => SKILLS[i].tex).join(' → ')} (certified by Robot Chérif).`),
    apply: (v, ctx) => { let cur = v; for (let k = 0; k < steps.length; k++) { const r = applySkill(steps[k], cur, ctx); if (r.fail) return { fail: tx(`Étape ${k + 1} (${SKILLS[steps[k]].tex}) : ${r.fail.fr}`, `Step ${k + 1} (${SKILLS[steps[k]].tex}): ${r.fail.en}`) }; cur = r.val; } return { val: cur }; } };
  return w.id;
}

function planWave(st) {
  const { ci, rng } = st;
  const last = st.wave === st.waves - 1;
  const q = [];
  const n = st.per + st.wave;
  for (let i = 0; i < n; i++) q.push({ at: 1 + i * Math.max(1.4, 3.6 - ci * 0.18 - st.wave * 0.15), mk: () => [makeEnemy(ci, rng)] });
  if (ci >= 7 && st.wave >= 1) q.push({ at: 4, mk: () => euler(rng, 4) });
  if (last) q.push({ at: n * 2.2 + 3, mk: () => [bossOf(ci, rng)] });
  // garnisons : chaque autre ensemble accessible abrite ses propres ennemis, qu'il faut aller chercher en transperçant la membrane
  for (let z = 0; z <= maxZoneOf(ci); z++) {
    if (z === st.hz && z === startZoneOf(ci) && maxZoneOf(ci) > 0) continue;
    if (maxZoneOf(ci) === 0) break;
    const cnt = 1 + (st.wave >= 2 ? 1 : 0);
    q.push({ at: 2 + z * 0.6, mk: () => Array.from({ length: cnt }, () => makeEnemy(ci, rng, { zone: z, val: makeValue(ci, rng, { zone: z }) })) });
  }
  st.queue = q; st.spawnT = 0; st.waveT = 0;
}
export function start(st) { planWave(st); }

export function nearest(st) { return st.enemies.reduce((a, e) => (!a || dist(st, e) < dist(st, a) ? e : a), null); }
// Cible automatique : la cible choisie, sinon l'ennemi à portée le plus proche (un léger avantage à ceux qui sont devant)
export function targetOf(st) {
  const sel = st.enemies.find((e) => e.id === st.target);
  if (sel) return sel;
  let best = null, bs = 1e9;
  for (const e of st.enemies) { const d = dist(st, e); if (d > RANGE) continue; const front = ((e.x - st.hx) * Math.cos(st.aim) + (e.y - st.hy) * Math.sin(st.aim)) > 0 ? 6 : 0; if (d - front < bs) { bs = d - front; best = e; } }
  return best;
}
export function nextTarget(st) {
  const list = st.enemies.filter((e) => dist(st, e) <= RANGE * 1.4).sort((a, b) => dist(st, a) - dist(st, b));
  if (!list.length) { st.target = null; return null; }
  const i = list.findIndex((e) => e.id === st.target);
  st.target = list[(i + 1) % list.length].id; return st.target;
}

// Lance une compétence : { ok, fail?, killed:[] }
export function cast(st, id, hi = st.hero, targetId = null) {
  if (st.over) return { ok: false };
  const s = SKILLS[id], h = st.heroes[hi];
  if (!s || !heroSkills(st, hi).includes(id)) return { ok: false, fail: tx('Compétence indisponible.', 'Skill unavailable.') };
  if ((h.cd[id] ?? 0) > 0) return { ok: false, cooling: true };
  if (st.energy < s.cost) return { ok: false, fail: tx('Pas assez d’énergie.', 'Not enough energy.') };
  const tg = (targetId && st.enemies.find((e) => e.id === targetId)) || targetOf(st);
  if (!tg) return { ok: false, far: true, fail: tx('Aucun ennemi à portée : approchez-vous.', 'No enemy in range: move closer.') };
  if ((tg.zone ?? st.hz) !== st.hz) return { ok: false, far: true, fail: tx(`Cette cible est dans ${ZSYM[tg.zone]} : transpercez la membrane (⇥) pour entrer dans son ensemble.`, `That target is in ${ZSYM[tg.zone]}: pierce the membrane (⇥) to enter its set.`) };
  if (dist(st, tg) > RANGE + 0.5) return { ok: false, far: true, fail: tx('Cible trop loin : approchez-vous ou choisissez-en une autre.', 'Target too far: move closer or pick another.') };
  const r = applySkill(id, tg.val, ctxFor(st, tg));
  if (r.fail) { emit(st, { type: 'fail', id, enemy: tg.id, why: r.fail }); st.combo = 0; st.chain = []; h.cd[id] = Math.min(0.3, s.cd); return { ok: false, fail: r.fail }; }
  st.energy -= s.cost; h.cd[id] = s.cd;
  const grp = tg.group ? st.enemies.filter((e) => e.group === tg.group && e.id !== tg.id && JSON.stringify(e.val) === JSON.stringify(tg.val)) : [];
  const killed = [];
  for (const e of [tg, ...grp]) {
    e.val = r.val; e.lab = null;
    if (isDead(e.val)) {
      if (e.phases.length) { e.val = e.phases.shift(); e.lab = null; e.hit = st.t; emit(st, { type: 'phase', enemy: e.id, left: e.phases.length }); }
      else { killed.push(e); }
    }
  }
  const chain = st.t - st.chainT < 2.5 ? [...st.chain, id] : [id];
  st.chain = chain; st.chainT = st.t;
  emit(st, { type: 'hit', id, enemy: tg.id, val: tg.val });
  if (killed.length) {
    const mult = Math.min(5, chain.length) * (1 + Math.min(st.combo, 6) * 0.25);
    for (const e of killed) {
      st.enemies = st.enemies.filter((x) => x.id !== e.id);
      st.kills++; st.combo++; st.comboT = st.t;
      const pts = Math.round((e.boss ? 200 : 20) * mult);
      st.score += pts;
      emit(st, { type: 'kill', enemy: e.id, x: e.x, y: e.y, pts, chain: chain.length, group: killed.length > 1 });
    }
    if (chain.length > 1) st.energy = Math.min(MAX_ENERGY_B, st.energy + chain.length - 1);
    st.chain = []; if (st.target && killed.some((e) => e.id === st.target)) st.target = null;
  }
  return { ok: true, killed };
}

// Dégâts subis par la base quand un ennemi l'atteint : proportionnels à sa « masse »
export function massOf(val) {
  switch (val.t) {
    case 'n': return 4 + Math.min(20, Math.abs(val.v));
    case 'p': return 5 + val.c.length * 3;
    case 'c': return 8 + Math.min(14, Math.hypot(val.re, val.im));
    case 'i': return 25; case 's': return 10; case 'o': return 12; case 'v': return 30;
    default: return 8;
  }
}

export function step(st, dt) {
  if (st.over) return;
  st.t += dt; st.waveT = (st.waveT ?? 0) + dt;
  st.energy = Math.min(MAX_ENERGY_B, st.energy + dt * (st.team ? 0.7 : 0.55));
  if (st.combo && st.t - st.comboT > 4) st.combo = 0;
  for (const h of st.heroes) for (const k of Object.keys(h.cd)) h.cd[k] = Math.max(0, h.cd[k] - dt);
  // apparitions
  for (const q of st.queue) if (!q.done && st.waveT >= q.at) {
    q.done = true;
    const a = st.rng() * Math.PI * 2;
    q.mk().forEach((e, i) => {
      if (!e.placed) {
        if (e.zone !== null) { const rr = 10 + st.rng() * (ZR - 22), aa = st.rng() * 6.283; e.x = Math.cos(aa) * rr; e.y = Math.sin(aa) * rr; }
        else {
          // vague : à ≈ 44 u du héros, dans l'espace où il se trouve
          let x = 0, y = 0;
          for (let k = 0; k < 16; k++) { const aa = a + k * 0.7, rr = 44 + i * 4; x = st.hx + Math.cos(aa) * rr; y = st.hy + Math.sin(aa) * rr; if (Math.hypot(x, y) < ZR - 4) break; }
          const r = Math.hypot(x, y) || 1, cl = Math.min(r, ZR - 3); e.x = (x / r) * cl; e.y = (y / r) * cl;
          e.zone = st.hz;
          if (e.val && !inZone(e.val, st.hz) && !e.boss) e.val = makeValue(st.ci, st.rng, { zone: st.hz });
        }
      }
      e.born = st.t; st.spawned++; st.enemies.push(e); emit(st, { type: 'spawn', enemy: e.id, boss: e.boss, x: e.x, y: e.y });
    });
  }
  // le héros se déplace : vitesse lissée (accélération exponentielle), confiné à son anneau sauf pendant la Percée
  const mv = st.move, ml = Math.hypot(mv.x, mv.y);
  {
    const k = ml > 0.05 ? Math.min(1, ml) / ml : 0;
    const tx = mv.x * k * HERO_SPEED, ty = mv.y * k * HERO_SPEED, a = 1 - Math.exp(-dt * 12);
    st.vx += (tx - st.vx) * a; st.vy += (ty - st.vy) * a;
    st.hx += st.vx * dt; st.hy += st.vy * dt;
    st.walked += Math.hypot(st.vx, st.vy) * dt;
    const r = Math.hypot(st.hx, st.hy); if (r > ZR - 1.5) { st.hx *= (ZR - 1.5) / r; st.hy *= (ZR - 1.5) / r; }
  }
  if (ml > 0.05 && !st.aimOn) st.aim = Math.atan2(mv.y, mv.x);
  if (st.aimOn) { let da = st.aimT - st.aim; da = Math.atan2(Math.sin(da), Math.cos(da)); st.aim += da * (1 - Math.exp(-dt * 14 * (st.aimGain || 1))); } else st.aimT = st.aim;
  st.face = Math.cos(st.aim) >= 0 ? 1 : -1;
  // les ennemis foncent sur le héros (dans leur ensemble : ils ne franchissent pas non plus les membranes)
  for (const e of [...st.enemies]) {
    if ((e.zone ?? st.hz) !== st.hz) continue;       // les autres ensembles sont figés tant qu'on n'y est pas
    const dx = st.hx - e.x, dy = st.hy - e.y, d = Math.hypot(dx, dy) || 1;
    e.x += (dx / d) * e.speed * dt; e.y += (dy / d) * e.speed * dt;
    const re = Math.hypot(e.x, e.y); if (re > ZR - 1.5) { e.x *= (ZR - 1.5) / re; e.y *= (ZR - 1.5) / re; }
    if (d <= 3.4 && st.t >= st.inv) {
      const dm = massOf(e.val) * (e.boss ? 1.5 : 1);
      st.base = Math.max(0, st.base - dm); st.combo = 0;
      st.enemies = st.enemies.filter((x) => x.id !== e.id);
      emit(st, { type: 'breach', enemy: e.id, dmg: dm, x: e.x, y: e.y });
    }
  }
  // alliés (mode équipe) : chacun s'occupe d'un ennemi qu'il sait annuler en peu de coups
  st.heroes.forEach((h, hi) => {
    if (!h.ai || hi === st.hero) return;
    h.aiT -= dt; if (h.aiT > 0) return;
    h.aiT = 1.1 + st.rng() * 0.5;
    const ids = heroSkills(st, hi);
    const list = st.enemies.filter((e) => dist(st, e) <= RANGE && (e.zone ?? st.hz) === st.hz).sort((a, b) => dist(st, a) - dist(st, b));
    for (const e of list.slice(0, 4)) {
      const p = solve(e.val, ids, ctxFor(st, e), 3, 3000);
      if (p && p.length && (st.energy >= SKILLS[p[0]].cost)) { cast(st, p[0], hi, e.id); return; }
    }
  });
  // fin de vague / de partie
  if (st.base <= 0) { st.over = 'lose'; emit(st, { type: 'over', win: false }); return; }
  if (st.queue.every((q) => q.done) && !st.enemies.length) {
    st.wave++;
    if (st.wave >= st.waves) { st.over = 'win'; emit(st, { type: 'over', win: true }); return; }
    emit(st, { type: 'wave', n: st.wave + 1 }); planWave(st); st.energy = Math.min(MAX_ENERGY_B, st.energy + 3);
  }
}
export const starsOf = (st) => (st.over !== 'win' ? 0 : st.base >= 80 ? 3 : st.base >= 50 ? 2 : 1);

// Percée ⇥ : on perce vers l'ensemble choisi ; cet espace devient le seul visible (2 énergie, recharge 3 s, invulnérable 1 s)
export const PIERCE_COST = 2, PIERCE_CD = 3;
export function pierce(st, z) {
  if (st.over || z === st.hz || z < 0 || z > maxZoneOf(st.ci)) return { ok: false };
  if (st.t < st.pCd || st.energy < PIERCE_COST) return { ok: false, cooling: st.t < st.pCd };
  st.energy -= PIERCE_COST; st.pCd = st.t + PIERCE_CD; st.inv = st.t + 1;
  const from = st.hz; st.hz = z; st.hx = 0; st.hy = 0; st.vx = 0; st.vy = 0; st.target = null;
  emit(st, { type: 'pierce', from, to: z });
  return { ok: true };
}
export const countIn = (st, z) => st.enemies.filter((e) => (e.zone ?? st.hz) === z).length;

// ---------- Rejeu : pas de temps fixe + enregistrement des entrées -------------------------------------
// Une partie est entièrement déterminée par (classe, graine, armes forgées) et la liste des entrées du joueur datées en « ticks ».
// Le serveur (et les tests) rejouent exactement ces entrées avec ce même moteur et retrouvent le même score.
export const DT = 1 / 60;                      // pas de simulation fixe (60 par seconde)
export const MAX_TICKS = 60 * 60 * 12;          // 12 minutes de jeu au plus
const q = (x, k) => Math.round(x * k) / k;
export function recStart(st) {
  st.rec = { v: 1, kind: 'battle', ci: st.ci, seed: st.seed, role: st.heroes[st.hero].role, custom: [], ev: [] };
  return st.rec;
}
// Entrées : ['m',x,y] déplacement · ['a',angle,on,gain] visée · ['c',id,cibleId|null] compétence · ['p',z] percée · ['t',id] cible · ['n'] cible suivante
export function input(st, ev) {
  const e = [...ev];
  if (e[0] === 'm') { e[1] = q(Math.max(-1, Math.min(1, e[1])), 100); e[2] = q(Math.max(-1, Math.min(1, e[2])), 100); }
  else if (e[0] === 'a') { e[1] = q(e[1], 100); e[2] = e[2] ? 1 : 0; e[3] = q(Math.max(0.3, Math.min(3, e[3] || 1)), 10); }
  if (st.rec) {
    const L = st.rec.ev;
    if (e[0] === 'm' || e[0] === 'a') {
      for (let i = L.length - 1; i >= 0; i--) if (L[i][1] === e[0]) {
        if (L[i].slice(2).join() === e.slice(1).join()) return applyInput(st, e);   // valeur inchangée : rien à enregistrer
        if (L[i][0] === st.tick) L.splice(i, 1);                                    // dans le même tick, seule la dernière valeur compte
        break;
      }
    }
    L.push([st.tick, ...e]);
  }
  return applyInput(st, e);
}
export function applyInput(st, e) {
  switch (e[0]) {
    case 'm': st.move.x = e[1]; st.move.y = e[2]; return null;
    case 'a': st.aimT = e[1]; st.aimOn = !!e[2]; st.aimGain = e[3]; return null;
    case 'c': return cast(st, e[1], st.hero, e[2] ?? null);
    case 'p': return pierce(st, e[1]);
    case 't': st.target = e[1]; return null;
    case 'n': return nextTarget(st);
    default: return null;
  }
}
export function tick(st) { step(st, DT); st.tick++; }

// Rejoue un enregistrement : renvoie l'état final. `reg(w)` enregistre les armes forgées (déjà recalculées par l'appelant).
export function replay(rec, { custom = [] } = {}) {
  const st = newBattle({ ci: rec.ci, seed: rec.seed, role: rec.role === 'all' ? 'alg' : rec.role, custom: custom.map((w) => w.id) });
  start(st);
  const ev = rec.ev, ticks = Math.min(rec.ticks ?? MAX_TICKS, MAX_TICKS);
  let k = 0;
  while (!st.over && st.tick < ticks) {
    while (k < ev.length && ev[k][0] <= st.tick) { applyInput(st, ev[k].slice(1)); k++; }
    tick(st);
  }
  return st;
}
