// Arbre syntaxique des expressions f(x) + évaluation, substitution, dérivation, conditions d'existence.
import * as Z from './complex.js';

export const num = (v) => ({ t: 'num', v });
export const X = { t: 'x' };
const isNum = (n, v) => n.t === 'num' && (v === undefined || n.v === v);

export function add(a, b) {
  if (a.t === 'num' && b.t === 'num') return num(a.v + b.v);
  if (isNum(a, 0)) return b;
  if (isNum(b, 0)) return a;
  if (a.t === 'num') return add(b, a); // constantes à droite : x+1 plutôt que 1+x
  if (b.t === 'num') {
    if (a.t === 'add' && a.b.t === 'num') return add(a.a, num(a.b.v + b.v)); // (u+c1)+c2 = u+(c1+c2)
    if (a.t === 'sub' && a.b.t === 'num') return add(a.a, num(b.v - a.b.v));
  }
  return { t: 'add', a, b };
}
export function sub(a, b) {
  if (a.t === 'num' && b.t === 'num') return num(a.v - b.v);
  if (isNum(b, 0)) return a;
  if (b.t === 'num') return add(a, num(-b.v));
  return { t: 'sub', a, b };
}
export function neg(a) {
  if (a.t === 'num') return num(-a.v);
  if (a.t === 'neg') return a.a;
  return { t: 'neg', a };
}
export function mul(a, b) {
  if (a.t === 'num' && b.t === 'num') return num(a.v * b.v);
  if (isNum(a, 0) || isNum(b, 0)) return num(0);
  if (isNum(a, 1)) return b;
  if (isNum(b, 1)) return a;
  if (b.t === 'num') return mul(b, a); // constante à gauche : 2x plutôt que x·2
  if (a.t === 'num' && b.t === 'mul' && b.a.t === 'num') return mul(num(a.v * b.a.v), b.b); // c1(c2 u) = (c1c2) u
  if (a.t === 'num' && b.t === 'neg') return mul(num(-a.v), b.a);
  return { t: 'mul', a, b };
}
export function div(a, b) {
  if (isNum(b, 1)) return a;
  if (a.t === 'num' && b.t === 'num' && b.v !== 0) return num(a.v / b.v);
  return { t: 'div', a, b };
}
// Puissance entière n (n est un entier JS, pas un noeud).
export function pow(a, n) {
  if (n === 0) return num(1);
  if (n === 1) return a;
  if (a.t === 'num') return num(Math.pow(a.v, n));
  return { t: 'pow', a, n };
}
export const fn = (f, a) => ({ t: 'fn', f, a });
// g prolongée par continuité : la valeur v est imposée au point « at » (réparation d'un trou)
export const fill = (a, at, v) => ({ t: 'fill', a, at, v });
export const same = (p, q) => JSON.stringify(p) === JSON.stringify(q);

// Évaluation complexe de n en z (z = [re, im])
export function ev(n, z) {
  switch (n.t) {
    case 'num': return [n.v, 0];
    case 'x': return z;
    case 'add': return Z.add(ev(n.a, z), ev(n.b, z));
    case 'sub': return Z.sub(ev(n.a, z), ev(n.b, z));
    case 'mul': return Z.mul(ev(n.a, z), ev(n.b, z));
    case 'div': return Z.div(ev(n.a, z), ev(n.b, z));
    case 'neg': return Z.neg(ev(n.a, z));
    case 'pow': return Z.powInt(ev(n.a, z), n.n);
    case 'fill': {
      // g prolongée par continuité : la valeur v est imposée au point « at »
      if (z[1] === 0 && Math.abs(z[0] - n.at) <= 1e-12 * (1 + Math.abs(n.at))) return [n.v, 0];
      return ev(n.a, z);
    }
    case 'fn': {
      const v = ev(n.a, z);
      switch (n.f) {
        case 'ln': return Z.ln(v);
        case 'exp': return Z.exp(v);
        case 'sqrt': return Z.sqrt(v);
        case 'cbrt': return Z.cbrt(v);
        case 'root4': return Z.root4(v);
        case 'abs': return [Z.abs(v), 0];
        case 'sin': return Z.sin(v);
        case 'cos': return Z.cos(v);
        case 're': return [v[0], 0];
        case 'im': return [v[1], 0];
      }
    }
  }
  throw new Error('noeud inconnu ' + n.t);
}

export function size(n) {
  switch (n.t) {
    case 'num': case 'x': return 1;
    case 'neg': return 1 + size(n.a);
    case 'pow': return 1 + size(n.a);
    case 'fn': return 1 + size(n.a);
    case 'fill': return 2 + size(n.a);
    default: return 1 + size(n.a) + size(n.b);
  }
}

// Remplace x par g dans n (composition n∘g).
export function subst(n, g) {
  switch (n.t) {
    case 'num': return n;
    case 'x': return g;
    case 'add': return add(subst(n.a, g), subst(n.b, g));
    case 'sub': return sub(subst(n.a, g), subst(n.b, g));
    case 'mul': return mul(subst(n.a, g), subst(n.b, g));
    case 'div': return div(subst(n.a, g), subst(n.b, g));
    case 'neg': return neg(subst(n.a, g));
    case 'pow': return pow(subst(n.a, g), n.n);
    case 'fn': return fn(n.f, subst(n.a, g));
    case 'fill': return n; // un prolongement n'est jamais substitué : il est déjà une forme complète
  }
}

export function fnNames(n, out = new Set()) {
  if (n.t === 'fn') { out.add(n.f); fnNames(n.a, out); }
  else if (n.a) { fnNames(n.a, out); if (n.b) fnNames(n.b, out); }
  return out;
}

// Dérivée symbolique. cons reçoit les conditions de dérivabilité supplémentaires.
export function diff(n, cons) {
  switch (n.t) {
    case 'num': return num(0);
    case 'x': return num(1);
    case 'add': return add(diff(n.a, cons), diff(n.b, cons));
    case 'sub': return sub(diff(n.a, cons), diff(n.b, cons));
    case 'neg': return neg(diff(n.a, cons));
    case 'mul': return add(mul(diff(n.a, cons), n.b), mul(n.a, diff(n.b, cons)));
    case 'div': return div(sub(mul(diff(n.a, cons), n.b), mul(n.a, diff(n.b, cons))), pow(n.b, 2));
    case 'pow': return mul(mul(num(n.n), pow(n.a, n.n - 1)), diff(n.a, cons));
    case 'fill': return diff(n.a, cons); // la dérivée du prolongement coïncide avec celle de g hors du point
    case 'fn': {
      const h = n.a, dh = diff(h, cons);
      switch (n.f) {
        case 'ln': return div(dh, h);
        case 'exp': return mul(dh, n);
        case 'sqrt': cons.push({ h, kind: 'pos' }); return div(dh, mul(num(2), n));
        case 'cbrt': cons.push({ h, kind: 'nonzero' }); return div(dh, mul(num(3), pow(n, 2)));
        case 'root4': cons.push({ h, kind: 'pos' }); return div(dh, mul(num(4), pow(n, 3)));
        case 'abs': cons.push({ h, kind: 'nonzero' }); return mul(dh, div(h, n));
        case 'sin': return mul(dh, fn('cos', h));
        case 'cos': return neg(mul(dh, fn('sin', h)));
        case 're': return fn('re', dh);
        case 'im': return fn('im', dh);
      }
    }
  }
}

// Conditions d'existence introduites par f lorsqu'on calcule f∘g.
// Ordre post-fixe : les conditions intérieures sont imposées avant les extérieures.
export function constraintsOf(f, g) {
  const out = [];
  (function walk(n) {
    switch (n.t) {
      case 'num': case 'x': return;
      case 'neg': walk(n.a); return;
      case 'fill': walk(n.a); return;
      case 'add': case 'sub': case 'mul': walk(n.a); walk(n.b); return;
      case 'div': walk(n.a); walk(n.b); out.push({ h: n.b, kind: 'nonzero' }); return;
      case 'pow': walk(n.a); if (n.n < 0) out.push({ h: n.a, kind: 'nonzero' }); return;
      case 'fn':
        walk(n.a);
        if (n.f === 'ln') out.push({ h: n.a, kind: 'pos' });
        else if (n.f === 'sqrt' || n.f === 'root4') out.push({ h: n.a, kind: 'nonneg' });
        return;
    }
  })(f);
  return out.map((c) => ({ kind: c.kind, h: subst(c.h, g) }));
}

function fmtNum(v) {
  if (Number.isInteger(v)) return String(v);
  return String(parseFloat(v.toFixed(4)));
}

export function toLatex(n, p = 0) {
  const wrap = (s, cond) => (cond ? `\\left(${s}\\right)` : s);
  switch (n.t) {
    case 'num': return wrap(fmtNum(n.v), n.v < 0 && p > 1);
    case 'x': return 'x';
    case 'add':
      if (n.b.t === 'num' && n.b.v < 0) return wrap(`${toLatex(n.a, 1)}-${fmtNum(-n.b.v)}`, p > 1);
      return wrap(`${toLatex(n.a, 1)}+${toLatex(n.b, 1)}`, p > 1);
    case 'sub': return wrap(`${toLatex(n.a, 1)}-${toLatex(n.b, 2)}`, p > 1);
    case 'neg': return wrap(`-${toLatex(n.a, 2)}`, p > 1);
    case 'mul': {
      if (n.a.t === 'num' && n.a.v === -1) return wrap(`-${toLatex(n.b, 2)}`, p > 1);
      const sep = n.a.t === 'num' && n.a.v >= 0 && n.b.t !== 'num' ? '' : '\\cdot ';
      return wrap(`${toLatex(n.a, 2)}${sep}${toLatex(n.b, 2)}`, p > 2);
    }
    case 'div': return `\\frac{${toLatex(n.a, 0)}}{${toLatex(n.b, 0)}}`;
    case 'pow': return `${toLatex(n.a, 4)}^{${n.n}}`;
    case 'fill': return `\\begin{cases}${toLatex(n.a, 0)} & x\\ne ${fmtNum(n.at)}\\\\ ${fmtNum(n.v)} & x=${fmtNum(n.at)}\\end{cases}`;
    case 'fn': {
      const a = toLatex(n.a, 0);
      switch (n.f) {
        case 'sqrt': return `\\sqrt{${a}}`;
        case 'cbrt': return `\\sqrt[3]{${a}}`;
        case 'root4': return `\\sqrt[4]{${a}}`;
        case 'abs': return `\\left|${a}\\right|`;
        case 'exp': return wrap(`e^{${a}}`, p > 3);
        case 're': return `\\operatorname{Re}\\left(${a}\\right)`;
        case 'im': return `\\operatorname{Im}\\left(${a}\\right)`;
        default: return `\\${n.f}\\left(${a}\\right)`;
      }
    }
  }
}

export function toText(n, p = 0) {
  const wrap = (s, c) => (c ? `(${s})` : s);
  switch (n.t) {
    case 'num': return wrap(fmtNum(n.v), n.v < 0 && p > 1);
    case 'x': return 'x';
    case 'add':
      if (n.b.t === 'num' && n.b.v < 0) return wrap(`${toText(n.a, 1)}-${fmtNum(-n.b.v)}`, p > 1);
      return wrap(`${toText(n.a, 1)}+${toText(n.b, 1)}`, p > 1);
    case 'sub': return wrap(`${toText(n.a, 1)}-${toText(n.b, 2)}`, p > 1);
    case 'neg': return wrap(`-${toText(n.a, 2)}`, p > 1);
    case 'mul': return wrap(`${toText(n.a, 2)}*${toText(n.b, 2)}`, p > 2);
    case 'div': return wrap(`${toText(n.a, 2)}/${toText(n.b, 3)}`, p > 2);
    case 'pow': return `${toText(n.a, 4)}^${n.n}`;
    case 'fill': return `fill(${toText(n.a, 0)};x=${fmtNum(n.at)}->${fmtNum(n.v)})`;
    case 'fn': return `${n.f}(${toText(n.a, 0)})`;
  }
}
