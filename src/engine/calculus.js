// Calcul : primitives usuelles, fonction réciproque symbolique, image d'un intervalle.
import { X, num, add, sub, mul, div, pow, fn, neg, ev } from './ast.js';

// n = a·x + b (a, b numériques) ou null
export function linear(n) {
  switch (n.t) {
    case 'num': return { a: 0, b: n.v };
    case 'x': return { a: 1, b: 0 };
    case 'neg': { const l = linear(n.a); return l && { a: -l.a, b: -l.b }; }
    case 'add': { const l = linear(n.a), r = linear(n.b); return l && r && { a: l.a + r.a, b: l.b + r.b }; }
    case 'sub': { const l = linear(n.a), r = linear(n.b); return l && r && { a: l.a - r.a, b: l.b - r.b }; }
    case 'mul': {
      const l = linear(n.a), r = linear(n.b);
      if (!l || !r) return null;
      if (l.a === 0) return { a: l.b * r.a, b: l.b * r.b };
      if (r.a === 0) return { a: r.b * l.a, b: r.b * l.b };
      return null;
    }
    case 'div': {
      const l = linear(n.a), r = linear(n.b);
      return l && r && r.a === 0 && r.b !== 0 ? { a: l.a / r.b, b: l.b / r.b } : null;
    }
    default: return null;
  }
}

// Primitive F de n (constante d'intégration nulle) pour les formes usuelles, sinon null.
export function integrate(n) {
  const lin = linear(n);
  if (lin) {
    let F = num(0);
    if (lin.a !== 0) F = add(F, mul(num(lin.a / 2), pow(X, 2)));
    if (lin.b !== 0) F = add(F, mul(num(lin.b), X));
    return F;
  }
  switch (n.t) {
    case 'add': { const l = integrate(n.a), r = integrate(n.b); return l && r ? add(l, r) : null; }
    case 'sub': { const l = integrate(n.a), r = integrate(n.b); return l && r ? sub(l, r) : null; }
    case 'neg': { const l = integrate(n.a); return l ? neg(l) : null; }
    case 'mul': {
      if (n.a.t === 'num') { const i = integrate(n.b); return i ? mul(n.a, i) : null; }
      if (n.b.t === 'num') { const i = integrate(n.a); return i ? mul(n.b, i) : null; }
      return null;
    }
    case 'div': {
      if (n.b.t === 'num' && n.b.v !== 0) { const i = integrate(n.a); return i ? div(i, n.b) : null; }
      if (n.a.t === 'num') {
        const lb = linear(n.b);
        if (lb && lb.a !== 0) return mul(num(n.a.v / lb.a), fn('ln', fn('abs', n.b)));
      }
      return null;
    }
    case 'pow': {
      const l = linear(n.a);
      if (!l || l.a === 0) return null;
      if (n.n === -1) return mul(num(1 / l.a), fn('ln', fn('abs', n.a)));
      return mul(num(1 / (l.a * (n.n + 1))), pow(n.a, n.n + 1));
    }
    case 'fn': {
      const l = linear(n.a);
      if (!l || l.a === 0) return null;
      switch (n.f) {
        case 'exp': return mul(num(1 / l.a), n);
        case 'sin': return mul(num(-1 / l.a), fn('cos', n.a));
        case 'cos': return mul(num(1 / l.a), fn('sin', n.a));
        case 'ln': return mul(num(1 / l.a), sub(mul(n.a, n), n.a));
        case 'sqrt': return mul(num(2 / (3 * l.a)), mul(n.a, n));
        case 'abs': return mul(num(1 / (2 * l.a)), mul(n.a, n));
        default: return null;
      }
    }
    default: return null;
  }
}

export function countX(n) {
  switch (n.t) {
    case 'x': return 1;
    case 'num': return 0;
    case 'neg': case 'pow': case 'fn': return countX(n.a);
    default: return countX(n.a) + countX(n.b);
  }
}

// Résout t = n(x) en x. signOf(node) donne le signe de node sur le domaine (pour x² et |·|).
export function invertAst(n, t, signOf) {
  if (n.t === 'x') return t;
  if (countX(n) !== 1) return null;
  const inA = countX(n.a) === 1;
  switch (n.t) {
    case 'neg': return invertAst(n.a, neg(t), signOf);
    case 'add': return inA ? invertAst(n.a, sub(t, n.b), signOf) : invertAst(n.b, sub(t, n.a), signOf);
    case 'sub': return inA ? invertAst(n.a, add(t, n.b), signOf) : invertAst(n.b, sub(n.a, t), signOf);
    case 'mul': return inA ? invertAst(n.a, div(t, n.b), signOf) : invertAst(n.b, div(t, n.a), signOf);
    case 'div': return inA ? invertAst(n.a, mul(t, n.b), signOf) : invertAst(n.b, div(n.a, t), signOf);
    case 'pow':
      if (n.n === -1) return invertAst(n.a, div(num(1), t), signOf);
      if (n.n === 2) {
        const root = fn('sqrt', t);
        return invertAst(n.a, signOf(n.a) < 0 ? neg(root) : root, signOf);
      }
      return null;
    case 'fn':
      switch (n.f) {
        case 'exp': return invertAst(n.a, fn('ln', t), signOf);
        case 'ln': return invertAst(n.a, fn('exp', t), signOf);
        case 'sqrt': return invertAst(n.a, pow(t, 2), signOf);
        case 'abs': return invertAst(n.a, signOf(n.a) < 0 ? neg(t) : t, signOf);
        default: return null;
      }
    default: return null;
  }
}

const U = (x) => (2 / Math.PI) * Math.atan(x);
const Xu = (u) => Math.tan((Math.PI * u) / 2);
export const midOf = (I) => Xu((U(I.lo) + U(I.hi)) / 2);

function realVal(g, x) {
  const z = ev(g, [x, 0]);
  return Number.isFinite(z[0]) && Math.abs(z[1]) <= 1e-9 * (1 + Math.abs(z[0])) ? z[0] : NaN;
}

// Image de l'intervalle I par g si g y est strictement monotone, sinon { ok:false, reason }.
export function imageOfInterval(g, I) {
  const ulo = U(I.lo), uhi = U(I.hi), N = 500;
  const vs = [];
  for (let i = 1; i <= N; i++) vs.push(realVal(g, Xu(ulo + ((uhi - ulo) * i) / (N + 1))));
  if (vs.some(Number.isNaN)) return { ok: false, reason: 'valeurs non réelles' };
  let up = 0, down = 0;
  for (let i = 0; i + 1 < vs.length; i++) {
    const d = vs[i + 1] - vs[i], tol = 1e-9 * (1 + Math.abs(vs[i]));
    if (d > tol) up++; else if (d < -tol) down++;
  }
  if (up && down) return { ok: false, reason: 'non injective' };
  if (!up && !down) return { ok: false, reason: 'constante' };
  const dir = up ? 1 : -1;

  const endVal = (e, side) => {
    const closed = side > 0 ? I.loC : I.hiC;
    if (closed && Number.isFinite(e)) {
      const v = realVal(g, e);
      if (Number.isFinite(v)) return { v, closed: true };
    }
    const pts = Number.isFinite(e)
      ? [1e-3, 1e-7, 1e-11].map((d) => e + side * d * Math.max(1, Math.abs(e)))
      : (e > 0 ? [1e2, 1e4, 1e6] : [-1e2, -1e4, -1e6]);
    const lim = (x) => { // comme realVal, mais un débordement (exp(1e4)) vaut ±∞ au lieu d'être rejeté
      const z = ev(g, [x, 0]);
      if (Number.isNaN(z[0]) || Number.isNaN(z[1])) return NaN;
      if (Number.isFinite(z[0]) && Math.abs(z[1]) > 1e-9 * (1 + Math.abs(z[0]))) return NaN;
      return z[0];
    };
    const [a, b, c] = pts.map(lim);
    if ([a, b, c].some(Number.isNaN)) return null;
    if (Math.abs(c - b) <= 2e-3 * (1 + Math.abs(c))) return { v: Math.abs(c) < 1e-5 ? 0 : c, closed: false };
    return { v: c > 0 ? Infinity : -Infinity, closed: false };
  };
  const eLo = endVal(I.lo, +1), eHi = endVal(I.hi, -1);
  if (!eLo || !eHi) return { ok: false, reason: 'limite indéterminée' };
  const [A, B] = dir > 0 ? [eLo, eHi] : [eHi, eLo];
  return { ok: true, iv: { lo: A.v, hi: B.v, loC: A.closed, hiC: B.closed } };
}
