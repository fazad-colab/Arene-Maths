// Limites numériques en un point h (trou du domaine) et méthodes de réparation : directe, gendarmes, L'Hôpital.
import { ev, diff, div, same } from './ast.js';

const DELTAS = [1e-2, 1e-3, 1e-4, 1e-5, 1e-6];

function val(g, x) {
  const z = ev(g, [x, 0]);
  if (Number.isNaN(z[0]) || Number.isNaN(z[1])) return NaN;
  if (Math.abs(z[1]) > 1e-9 * (1 + Math.abs(z[0]))) return NaN; // non réel
  return z[0];
}

// Limite à gauche (side = −1) ou à droite (side = +1) : { k:'fin', v } | { k:'inf', s } | { k:'none' } | { k:'undef' }
export function limitSide(g, h, side) {
  const vs = DELTAS.map((d) => val(g, h + side * d * Math.max(1, Math.abs(h))));
  if (vs.every(Number.isNaN)) return { k: 'undef' };
  if (vs.some(Number.isNaN)) return { k: 'none' };
  const a = vs[vs.length - 1], b = vs[vs.length - 2], c = vs[vs.length - 3];
  const tol = (v) => 2e-4 * (1 + Math.abs(v));
  if (Math.abs(a - b) <= tol(a) && Math.abs(b - c) <= 4 * tol(a) + 1e-3 && Math.abs(a) < 1e8) return { k: 'fin', v: a };
  const grow = Math.abs(a) > 1e4 && Math.abs(a) > Math.abs(b) && Math.abs(b) > Math.abs(c) && Math.sign(a) === Math.sign(b);
  if (grow) return { k: 'inf', s: Math.sign(a) };
  return { k: 'none' };
}

export function limitAt(g, h) {
  const L = limitSide(g, h, -1), R = limitSide(g, h, +1);
  if (L.k === 'undef') return R;
  if (R.k === 'undef') return L;
  if (L.k === 'fin' && R.k === 'fin') return Math.abs(L.v - R.v) <= 2e-3 * (1 + Math.abs(L.v)) ? { k: 'fin', v: (L.v + R.v) / 2 } : { k: 'none', why: 'limites à gauche et à droite différentes' };
  if (L.k === 'inf' && R.k === 'inf' && L.s === R.s) return L;
  if (L.k === 'inf' && R.k === 'inf') return { k: 'none', why: `à gauche ${L.s > 0 ? '+' : '−'}∞, à droite ${R.s > 0 ? '+' : '−'}∞ : les deux côtés divergent en sens contraires` };
  return { k: 'none' };
}

const isFin = (l) => l.k === 'fin';
const isZero = (l) => l.k === 'fin' && Math.abs(l.v) < 1e-6;
const clean = (v) => (Math.abs(v - Math.round(v)) < 1e-4 ? Math.round(v) : parseFloat(v.toPrecision(6)));

// Forme indéterminée au sommet de l'arbre (la méthode directe n'y a aucune prise)
function indeterminate(g, h) {
  if (g.t === 'div') {
    const p = limitAt(g.a, h), q = limitAt(g.b, h);
    if (isZero(q) && (isZero(p) || !isFin(p))) return '0/0 ou ∞/0';
    if (!isFin(p) && !isFin(q) && p.k === 'inf' && q.k === 'inf') return '∞/∞';
  }
  if (g.t === 'mul') {
    const a = limitAt(g.a, h), b = limitAt(g.b, h);
    if ((isZero(a) && !isFin(b)) || (isZero(b) && !isFin(a))) return '0·∞ (ou 0 × quantité sans limite)';
  }
  if (g.t === 'add' || g.t === 'sub') {
    const a = limitAt(g.a, h), b = limitAt(g.b, h);
    if (a.k === 'inf' && b.k === 'inf') return '∞ − ∞';
  }
  return null;
}

const bounded = (n) => {
  if (n.t === 'num') return true;
  if (n.t === 'fn') return n.f === 'sin' || n.f === 'cos';
  if (n.t === 'neg') return bounded(n.a);
  if (n.t === 'mul') return bounded(n.a) && bounded(n.b);
  return false;
};

// methode : 0 directe, 1 gendarmes, 2 L'Hôpital. Renvoie { ok, v, txt, tex } ou { ok:false, why }
export function repairLimit(g, h, methode) {
  const lim = limitAt(g, h);
  if (lim.k === 'inf') return { ok: false, why: `la limite en ${clean(h)} est infinie (${lim.s > 0 ? '+' : '−'}∞) : un pôle n’est pas réparable en gardant la forme de g` };
  if (lim.k === 'none') return { ok: false, why: `g n’a pas de limite en ${clean(h)} (${lim.why ?? 'oscillation ou valeurs différentes de part et d’autre'})` };
  if (lim.k === 'undef') return { ok: false, why: `g n’est définie d’aucun côté de ${clean(h)}` };
  const v = clean(lim.v);
  if (methode === 0) {
    const ind = indeterminate(g, h);
    if (ind) return { ok: false, why: `forme indéterminée ${ind} en ${clean(h)} : la limite directe ne conclut pas. Il faut une méthode (gendarmes, L’Hôpital) ou une simplification` };
    return { ok: true, v, txt: `Limite directe en ${clean(h)} : aucune forme indéterminée, g(x) → ${v}.`, tex: `\\lim_{x\\to ${clean(h)}} g(x)=${v}` };
  }
  if (methode === 1) {
    const [A, B] = g.t === 'mul' ? [g.a, g.b] : [null, null];
    const pair = A && ((bounded(A) && isZero(limitAt(B, h))) ? [A, B] : (bounded(B) && isZero(limitAt(A, h))) ? [B, A] : null);
    if (!pair) return { ok: false, why: 'les gendarmes exigent un produit (fonction bornée) × (fonction qui tend vers 0), comme sin(·)·x' };
    return { ok: true, v: 0, txt: `Gendarmes : |g| ≤ |facteur → 0| car la partie bornée reste dans [−1, 1] ; donc g(x) → 0.`, tex: `|g(x)|\\le |x-${clean(h)}|\\to 0` };
  }
  if (methode === 2) {
    if (g.t !== 'div') return { ok: false, why: 'L’Hôpital exige un quotient p/q' };
    const p = limitAt(g.a, h), q = limitAt(g.b, h);
    const zz = isZero(p) && isZero(q), ii = p.k === 'inf' && q.k === 'inf';
    if (!zz && !ii) return { ok: false, why: 'L’Hôpital exige une forme 0/0 ou ∞/∞ ; ici le quotient n’est pas indéterminé' };
    const dp = diff(g.a, []), dq = diff(g.b, []);
    if (same(dq, { t: 'num', v: 0 })) return { ok: false, why: 'q′ est identiquement nulle' };
    const l2 = limitAt(div(dp, dq), h);
    if (l2.k !== 'fin') return { ok: false, why: 'la limite de p′/q′ n’existe pas (ou est infinie) : L’Hôpital ne conclut pas' };
    return { ok: true, v: clean(l2.v), txt: `L’Hôpital (${zz ? '0/0' : '∞/∞'}) : p′/q′ → ${clean(l2.v)}, donc g(x) → ${clean(l2.v)}.`, tex: `\\lim\\frac{p}{q}=\\lim\\frac{p'}{q'}=${clean(l2.v)}` };
  }
  return { ok: false, why: 'méthode inconnue' };
}
