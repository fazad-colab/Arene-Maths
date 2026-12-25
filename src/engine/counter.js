// Mode Contre-exemple : des énoncés (vrais ou faux) ; il faut trouver le x qui les met en défaut
// puis l'hypothèse minimale qui les rend vrais. Tout est vérifié numériquement par le moteur.
import { parse } from './parser.js';
import { ev } from './ast.js';
import { countX } from './calculus.js';
import { seriesNature } from './game.js';

// Évaluation strictement réelle : toute valeur intermédiaire non réelle donne NaN (√(−3) n'existe pas dans ℝ).
export function evReal(n, x) {
  switch (n.t) {
    case 'num': return n.v;
    case 'x': return x;
    case 'add': return evReal(n.a, x) + evReal(n.b, x);
    case 'sub': return evReal(n.a, x) - evReal(n.b, x);
    case 'mul': return evReal(n.a, x) * evReal(n.b, x);
    case 'neg': return -evReal(n.a, x);
    case 'fill': return Math.abs(x - n.at) < 1e-12 ? n.v : evReal(n.a, x);
    case 'div': { const b = evReal(n.b, x); return b === 0 ? NaN : evReal(n.a, x) / b; }
    case 'pow': { const a = evReal(n.a, x); return n.n < 0 && a === 0 ? NaN : Math.pow(a, n.n); }
    case 'fn': {
      const v = evReal(n.a, x);
      switch (n.f) {
        case 'ln': return v > 0 ? Math.log(v) : NaN;
        case 'exp': return Math.exp(v);
        case 'sqrt': return v >= 0 ? Math.sqrt(v) : NaN;
        case 'cbrt': return Math.cbrt(v);
        case 'root4': return v >= 0 ? Math.pow(v, 0.25) : NaN;
        case 'abs': return Math.abs(v);
        case 'sin': return Math.sin(v);
        case 'cos': return Math.cos(v);
        case 're': return v;
        case 'im': return 0;
      }
    }
  }
  return NaN;
}

const close = (a, b) => Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a) + Math.abs(b));
const defC = (z) => Number.isFinite(z[0]) && Number.isFinite(z[1]);

// 'counter' : l'énoncé est faux en x ; 'ok' : vrai en x ; 'vacuous' : aucun membre n'existe en x.
export function holdsAt(claim, x) {
  if (claim.dom === 'C') {
    const l = ev(claim.L, x), r = ev(claim.R, x);
    const dl = defC(l), dr = defC(r);
    if (!dl && !dr) return { kind: 'vacuous' };
    if (dl !== dr) return { kind: 'counter', l, r, undef: true };
    return Math.hypot(l[0] - r[0], l[1] - r[1]) <= 1e-8 * (1 + Math.hypot(l[0], l[1])) ? { kind: 'ok', l, r } : { kind: 'counter', l, r };
  }
  const l = evReal(claim.L, x), r = evReal(claim.R, x);
  const dl = Number.isFinite(l), dr = Number.isFinite(r);
  if (!dl && !dr) return { kind: 'vacuous' };
  if (dl !== dr) return { kind: 'counter', l, r, undef: true };
  return close(l, r) ? { kind: 'ok', l, r } : { kind: 'counter', l, r };
}

const GRID_R = (() => { const a = []; for (let i = -48; i <= 48; i++) a.push(i / 8); a.push(Math.PI, -Math.PI, Math.E, 0.1, -0.1, 1e-3, 10, -10); return a; })();
const GRID_C = (() => { const a = []; for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) a.push([i / 4, j / 4]); a.push([0, Math.PI], [0, -Math.PI], [0, 2 * Math.PI], [0, -2 * Math.PI], [1, 4], [1, -4], [1, 2 * Math.PI], [0.5, 5], [2, 7], [1, -2 * Math.PI]); return a; })();
const pts = (claim) => (claim.dom === 'C' ? GRID_C : GRID_R);

export function findCounterexample(claim) {
  if (claim.type === 'series') return claim.candidates.find((c) => claim.isCounter(c)) ?? null;
  for (const x of pts(claim)) if (holdsAt(claim, x).kind === 'counter') return x;
  return null;
}

// Une hypothèse est suffisante si aucun point qui la vérifie ne contredit l'énoncé.
export function hypothesisReport(claim, h) {
  let size = 0, bad = null;
  for (const x of pts(claim)) {
    const inH = claim.dom === 'C' ? h.pred(x[0], x[1]) : h.pred(x);
    if (!inH) continue;
    size++;
    if (!bad && holdsAt(claim, x).kind === 'counter') bad = x;
  }
  return { valid: bad === null && size > 0, size, bad };
}

export function bestHypothesis(claim) {
  let best = null;
  for (const h of claim.hyps ?? []) {
    const r = hypothesisReport(claim, h);
    if (r.valid && (!best || r.size > best.size)) best = { id: h.id, size: r.size };
  }
  return best;
}

export function gradeHypothesis(claim, hid) {
  const h = claim.hyps.find((x) => x.id === hid);
  const r = hypothesisReport(claim, h);
  const best = bestHypothesis(claim);
  if (!r.valid) return { score: 0, valid: false, bad: r.bad, best: best?.id };
  return { score: r.size === best.size ? 1 : 0.5, valid: true, optimal: r.size === best.size, best: best.id };
}

// Saisie d'un contre-exemple : réel (« -3 », « pi », « 1/2 ») ou complexe (« 1-2i »)
export function parseReal(str) {
  const ast = parse(str.trim());
  if (countX(ast) > 0) throw new Error('Entrez un nombre, pas une expression en x');
  const v = evReal(ast, 0);
  if (!Number.isFinite(v)) throw new Error('Nombre invalide');
  return v;
}
export function parseComplex(str) {
  const s = str.replace(/\s/g, '').replace(',', '.').replace(/π|pi/gi, String(Math.PI));
  let m = /^([+-]?)(\d*\.?\d*)i$/.exec(s);
  if (m) return [0, (m[1] === '-' ? -1 : 1) * (m[2] === '' ? 1 : Number(m[2]))];
  m = /^([+-]?\d*\.?\d+)(?:([+-])(\d*\.?\d*)i)?$/.exec(s);
  if (!m) throw new Error('Format attendu : a+bi (ex. 1-2i, 3, -i)');
  return [Number(m[1]), m[2] ? (m[2] === '-' ? -1 : 1) * (m[3] === '' ? 1 : Number(m[3])) : 0];
}

const R = (id, level, lhs, rhs, tex, truth, hyps, text) => ({ id, level, dom: 'R', type: 'eq', lhs, rhs, tex, truth, hyps, text });
const C = (id, level, lhs, rhs, tex, truth, hyps, text) => ({ id, level, dom: 'C', type: 'eq', lhs, rhs, tex, truth, hyps, text });
const H = (id, tex, pred) => ({ id, tex, pred });

export const CLAIMS = [
  R('sqrt-sq', 0, 'sqrt(x^2)', 'x', '\\sqrt{x^2}=x', false, [H('all', 'x\\in\\mathbb{R}', () => true), H('nn', 'x\\ge 0', (x) => x >= 0), H('pos', 'x>0', (x) => x > 0), H('np', 'x\\le 0', (x) => x <= 0)],
    { fr: 'Pour tout réel x : √(x²) = x', en: 'For every real x: √(x²) = x' }),
  R('binom', 0, '(x+1)^2', 'x^2+1', '(x+1)^2=x^2+1', false, [H('zero', 'x=0', (x) => x === 0), H('nn', 'x\\ge 0', (x) => x >= 0), H('all', 'x\\in\\mathbb{R}', () => true), H('np', 'x\\le 0', (x) => x <= 0)],
    { fr: 'Pour tout réel x : (x+1)² = x²+1', en: 'For every real x: (x+1)² = x²+1' }),
  R('cancel', 0, '(x^2-1)/(x-1)', 'x+1', '\\frac{x^2-1}{x-1}=x+1', false, [H('ne1', 'x\\neq 1', (x) => x !== 1), H('ne-1', 'x\\neq -1', (x) => x !== -1), H('gt1', 'x>1', (x) => x > 1), H('all', 'x\\in\\mathbb{R}', () => true)],
    { fr: 'Pour tout réel x : (x²−1)/(x−1) = x+1', en: 'For every real x: (x²−1)/(x−1) = x+1' }),
  R('abs-id', 0, 'abs(x)', 'x', '|x|=x', false, [H('all', 'x\\in\\mathbb{R}', () => true), H('nn', 'x\\ge 0', (x) => x >= 0), H('np', 'x\\le 0', (x) => x <= 0), H('pos', 'x>0', (x) => x > 0)],
    { fr: 'Pour tout réel x : |x| = x', en: 'For every real x: |x| = x' }),
  R('cbrt-cube', 0, 'cbrt(x^3)', 'x', '\\sqrt[3]{x^3}=x', true, [], { fr: 'Pour tout réel x : ∛(x³) = x (racine impaire)', en: 'For every real x: ∛(x³) = x (odd root)' }),
  R('root4-pow4', 1, 'root4(x^4)', 'x', '\\sqrt[4]{x^4}=x', false, [H('all', 'x\\in\\mathbb{R}', () => true), H('nn', 'x\\ge 0', (x) => x >= 0), H('pos', 'x>0', (x) => x > 0), H('np', 'x\\le 0', (x) => x <= 0)],
    { fr: 'Pour tout réel x : ⁴√(x⁴) = x', en: 'For every real x: ⁴√(x⁴) = x' }),
  R('inv-sum', 0, '1/x+1/x', '2/x', '\\frac1x+\\frac1x=\\frac2x', true, [], { fr: 'Pour tout réel x : 1/x + 1/x = 2/x (là où c’est défini)', en: 'For every real x: 1/x + 1/x = 2/x (where defined)' }),
  R('ln-sq', 1, 'ln(x^2)', '2*ln(x)', '\\ln(x^2)=2\\ln x', false, [H('pos', 'x>0', (x) => x > 0), H('ne0', 'x\\neq 0', (x) => x !== 0), H('neg', 'x<0', (x) => x < 0), H('all', 'x\\in\\mathbb{R}', () => true)],
    { fr: 'Pour tout réel x : ln(x²) = 2 ln x', en: 'For every real x: ln(x²) = 2 ln x' }),
  R('exp-ln', 1, 'exp(ln(x))', 'x', 'e^{\\ln x}=x', false, [H('pos', 'x>0', (x) => x > 0), H('nn', 'x\\ge 0', (x) => x >= 0), H('ne0', 'x\\neq 0', (x) => x !== 0), H('all', 'x\\in\\mathbb{R}', () => true)],
    { fr: 'Pour tout réel x : e^(ln x) = x', en: 'For every real x: e^(ln x) = x' }),
  R('ln-exp', 1, 'ln(exp(x))', 'x', '\\ln(e^x)=x', true, [], { fr: 'Pour tout réel x : ln(e^x) = x', en: 'For every real x: ln(e^x) = x' }),
  R('sqrt-prod', 1, 'sqrt(x)*sqrt(x)', 'x', '\\sqrt{x}\\cdot\\sqrt{x}=x', false, [H('nn', 'x\\ge 0', (x) => x >= 0), H('pos', 'x>0', (x) => x > 0), H('all', 'x\\in\\mathbb{R}', () => true), H('np', 'x\\le 0', (x) => x <= 0)],
    { fr: 'Pour tout réel x : √x·√x = x', en: 'For every real x: √x·√x = x' }),
  R('pyth', 1, 'sin(x)^2+cos(x)^2', '1', '\\sin^2 x+\\cos^2 x=1', true, [], { fr: 'Pour tout réel x : sin²x + cos²x = 1', en: 'For every real x: sin²x + cos²x = 1' }),
  R('sqrt-abs', 1, 'sqrt(x^2)', 'abs(x)', '\\sqrt{x^2}=|x|', true, [], { fr: 'Pour tout réel x : √(x²) = |x|', en: 'For every real x: √(x²) = |x|' }),
  C('csqrt', 2, 'sqrt(x^2)', 'x', '\\sqrt{z^2}=z', false,
    [H('all', 'z\\in\\mathbb{C}', () => true), H('re0', '\\mathrm{Re}\\,z\\ge 0', (a) => a >= 0), H('repos', '\\mathrm{Re}\\,z>0', (a) => a > 0), H('im0', '\\mathrm{Im}\\,z\\ge 0', (a, b) => b >= 0)],
    { fr: 'Pour tout complexe z : √(z²) = z (racine principale)', en: 'For every complex z: √(z²) = z (principal root)' }),
  C('cln', 2, 'ln(exp(x))', 'x', '\\ln(e^{z})=z', false,
    [H('all', 'z\\in\\mathbb{C}', () => true), H('strip', '-\\pi<\\mathrm{Im}\\,z\\le\\pi', (a, b) => b > -Math.PI + 1e-9 && b <= Math.PI + 1e-9), H('real', 'z\\in\\mathbb{R}', (a, b) => b === 0), H('repos', '\\mathrm{Re}\\,z>0', (a) => a > 0)],
    { fr: 'Pour tout complexe z : ln(e^z) = z (logarithme principal)', en: 'For every complex z: ln(e^z) = z (principal logarithm)' }),
];

const seriesCand = (kind, param, label) => ({ kind, param, label });
CLAIMS.push(
  { id: 's-nec', level: 1, type: 'series', truth: false,
    text: { fr: 'Si u_k → 0, alors la série Σ u_k converge.', en: 'If u_k → 0 then the series Σ u_k converges.' },
    tex: 'u_k\\to 0\\ \\Rightarrow\\ \\sum u_k\\ \\text{converge}',
    candidates: [seriesCand('p', 1, '12/k'), seriesCand('p', 2, '12/k²'), seriesCand('geo', 0.5, '12·0,5ᵏ'), seriesCand('p', 0.5, '12/√k')],
    isCounter: (c) => (c.kind === 'geo' ? c.param < 1 : c.param > 0) && !seriesNature(c).conv },
  { id: 's-ratio', level: 2, type: 'series', truth: false,
    text: { fr: 'Si u_{k+1}/u_k → 1, alors Σ u_k diverge.', en: 'If u_{k+1}/u_k → 1 then Σ u_k diverges.' },
    tex: '\\frac{u_{k+1}}{u_k}\\to 1\\ \\Rightarrow\\ \\sum u_k\\ \\text{diverge}',
    candidates: [seriesCand('p', 1, '12/k'), seriesCand('p', 2, '12/k²'), seriesCand('geo', 0.5, '12·0,5ᵏ'), seriesCand('geo', 1, '12·1ᵏ')],
    isCounter: (c) => c.kind === 'p' && seriesNature(c).conv },
);

for (const c of CLAIMS) if (c.type === 'eq') { c.L = parse(c.lhs); c.R = parse(c.rhs); }

// Tirage reproductible de n énoncés de niveau ≤ maxLevel
export function pickClaims(maxLevel, n, rng) {
  const pool = CLAIMS.filter((c) => c.level <= maxLevel);
  const a = pool.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, Math.min(n, a.length));
}
