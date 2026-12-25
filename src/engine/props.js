// Jauge unique de 200 PV : PV = 200 · μ(D) · (Σ wᵢ·tᵢ)/Σ w  −  dégâts cumulés (séries, ruptures, chutes).
// L'existence (μ(D)) est un multiplicateur global ; chaque propriété mathématique mesurée sur D donne un score tᵢ ∈ [0,1].
import { ev, diff, toText, size } from './ast.js';
import { measure, holes, contains, normalize } from './intervals.js';
import { restrict, makeVal } from './domain.js';
import { limitAt } from './limits.js';

export const MAX_PV = 200;
// niveau minimal, poids
export const PROPS = {
  exist: { lv: 0, w: 3 }, cont: { lv: 0, w: 3 }, vals: { lv: 0, w: 2 }, parity: { lv: 0, w: 1 },
  inj: { lv: 0, w: 2 }, mono: { lv: 0, w: 1 },
  deriv: { lv: 1, w: 2 }, lim: { lv: 1, w: 1 }, smooth: { lv: 2, w: 1 },
};
export const activeProps = (level) => Object.entries(PROPS).filter(([, p]) => p.lv <= level).map(([k]) => k);
export const totalWeight = (level) => activeProps(level).reduce((a, k) => a + PROPS[k].w, 0);

const U = (x) => (2 / Math.PI) * Math.atan(x);
const Xu = (u) => Math.tan((Math.PI * u) / 2);
const N_SAMPLES = 220;

// Points d'échantillonnage par composante de D (uniformes en u = (2/π)·atan x, donc proportionnels à la mesure μ)
function sampleComponents(D) {
  const tot = measure(D) || 1;
  return D.map((I) => {
    if (I.lo === I.hi) return [I.lo];
    const share = ((Math.atan(I.hi) - Math.atan(I.lo)) / Math.PI) / tot;
    const n = Math.max(16, Math.round(N_SAMPLES * share));
    const a = U(I.lo), b = U(I.hi), pts = [];
    for (let i = 1; i <= n; i++) pts.push(Xu(a + ((b - a) * i) / (n + 1)));
    return pts;
  });
}

const realOf = (g, x) => {
  const z = ev(g, [x, 0]);
  if (!Number.isFinite(z[0]) && !Number.isNaN(z[0]) && Math.abs(z[1]) <= 1e-9) return z[0] > 0 ? 1e300 : -1e300;
  if (!Number.isFinite(z[0]) || !Number.isFinite(z[1])) return NaN;
  return Math.abs(z[1]) <= 1e-9 * (1 + Math.abs(z[0])) ? z[0] : NaN;
};

const symmetric = (D) => {
  const neg = normalize(D.map((I) => ({ lo: -I.hi, hi: -I.lo, loC: I.hiC, hiC: I.loC })));
  if (neg.length !== D.length) return false;
  return D.every((I, i) => {
    const J = neg[i], e = 1e-9;
    const same = (a, b) => (a === b) || Math.abs(a - b) <= e * (1 + Math.abs(a));
    return same(I.lo, J.lo) && same(I.hi, J.hi) && I.loC === J.loC && I.hiC === J.hiC;
  });
};

// pièces monotones : [{dir, lo, hi, first, last}] sur toutes les composantes (dans l'ordre de x)
function pieces(g, comps) {
  const out = [];
  let newComp = true;
  for (const pts of comps) {
    newComp = true;
    let cur = null, prev = null;
    for (const x of pts) {
      const v = realOf(g, x);
      if (Number.isNaN(v)) continue;
      if (prev !== null) {
        const d = v - prev, tol = 1e-9 * (1 + Math.abs(prev));
        const s = d > tol ? 1 : d < -tol ? -1 : 0;
        if (s !== 0) {
          if (cur && cur.dir === 0) cur.dir = s;
          if (!cur || (cur.dir !== s)) {
            cur = { dir: s, lo: Math.min(prev, v), hi: Math.max(prev, v), first: prev, last: v, comp: newComp };
            out.push(cur);
            newComp = false;
          } else { cur.lo = Math.min(cur.lo, v); cur.hi = Math.max(cur.hi, v); cur.last = v; }
        } else if (cur) { cur.last = v; } else { cur = { dir: 0, lo: v, hi: v, first: v, last: v, comp: newComp }; out.push(cur); newComp = false; }
      } else if (!cur) { cur = { dir: 0, lo: v, hi: v, first: v, last: v, comp: newComp }; out.push(cur); newComp = false; }
      prev = v;
    }
  }
  return out;
}

function monoInj(g, comps) {
  const ps = pieces(g, comps);
  if (ps.length === 0) return { mono: 1, inj: 1 };
  if (ps.every((p) => p.dir === 0)) return { mono: 0, inj: 0 }; // fonction constante
  const act = ps.filter((p) => p.dir !== 0);
  // fusion des pièces consécutives de même sens dont les valeurs se raccordent dans le bon ordre
  const runs = [];
  for (const p of act) {
    const L = runs[runs.length - 1];
    const tol = 1e-9 * (1 + Math.abs(p.first));
    if (L && L.dir === p.dir && (p.dir > 0 ? p.first >= L.last - tol : p.first <= L.last + tol)) {
      L.last = p.last; L.lo = Math.min(L.lo, p.lo); L.hi = Math.max(L.hi, p.hi);
    } else runs.push({ ...p });
  }
  // multiplicité maximale des images
  const ev2 = [];
  for (const r of runs) { const t = 1e-9 * (1 + Math.abs(r.lo) + Math.abs(r.hi)); ev2.push([r.lo + t, 1], [r.hi - t, -1]); }
  ev2.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let c = 0, m = 1;
  for (const [, d] of ev2) { c += d; m = Math.max(m, c); }
  return { mono: 1 / runs.length, inj: 1 / m };
}

function parityScore(g, D, comps) {
  if (!symmetric(D)) return 1;
  let even = true, odd = true, n = 0;
  for (const pts of comps) for (const x of pts) {
    const a = realOf(g, x), b = realOf(g, -x);
    if (Number.isNaN(a) || Number.isNaN(b)) continue;
    n++;
    const tol = 1e-7 * (1 + Math.abs(a) + Math.abs(b));
    if (Math.abs(a - b) > tol) even = false;
    if (Math.abs(a + b) > tol) odd = false;
  }
  if (n < 3) return 1;
  return even || odd ? 1 : 0;
}

function restrictCons(D, cons, mode) {
  for (const c of cons) {
    let kind = c.kind, vm = mode;
    if (mode === 'C') { if (kind === 'nonneg') continue; if (kind === 'pos') kind = 'nonzero'; }
    D = restrict(D, makeVal(c.h, vm), kind);
    if (!D.length) break;
  }
  return D;
}

function lostPointList(D, D2) {
  const pts = [];
  const h1 = holes(D);
  for (const h of holes(D2)) if (!h1.some((q) => Math.abs(q - h) < 1e-7 * (1 + Math.abs(h)))) pts.push({ p: h, side: 0 });
  for (const I of D) {
    if (I.loC && Number.isFinite(I.lo) && !contains(D2, I.lo)) pts.push({ p: I.lo, side: 1 });
    if (I.hiC && Number.isFinite(I.hi) && I.hi !== I.lo && !contains(D2, I.hi)) pts.push({ p: I.hi, side: -1 });
  }
  return pts;
}

// La formule symbolique de g′ peut perdre un point où g est pourtant dérivable (∛(x³) = x) :
// on vérifie donc numériquement les quotients différentiels (ordre 1) ou les dérivées (ordre 2) de part et d'autre.
function derivOkAt(g, { p, side }, order) {
  const val = (x) => realOf(g, x);
  const sides = side === 0 ? [1, -1] : [side];
  const slope = (s, d) => (val(p + s * d) - val(p)) / (s * d);
  const dnum = (x, d) => (val(x + d) - val(x - d)) / (2 * d);
  const lim = (f) => {
    const a = f(1e-2), b = f(1e-4);
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 2e-3 * (1 + Math.abs(b)) ? b : NaN;
  };
  const L = sides.map((s) => (order === 1 ? lim((d) => slope(s, d)) : lim((d) => dnum(p + s * d, d / 100))));
  if (L.some(Number.isNaN)) return false;
  if (order === 2 && side === 0) return Math.abs(L[0] - L[1]) <= 1e-3 * (1 + Math.abs(L[0])) && true;
  return sides.length === 1 || Math.abs(L[0] - L[1]) <= 1e-3 * (1 + Math.abs(L[0]));
}

function diffScore(g, D, S, order) {
  const mu = measure(D);
  if (mu <= 0 || S === 'C') return 1;
  try {
    const cons = [];
    let d = diff(g, cons);
    if (order === 2) { if (size(d) > 160) return null; d = diff(d, cons); }
    const D2 = restrictCons(D, cons, 'R');
    const bad = lostPointList(D, D2).filter((q) => !derivOkAt(g, q, order));
    return (measure(D2) / mu) / (1 + bad.length);
  } catch { return 1; }
}

function limScore(g, D, S) {
  const hs = holes(D);
  if (!hs.length || S === 'C') return 1;
  let ok = 0;
  for (const h of hs.slice(0, 6)) if (limitAt(g, h).k === 'fin') ok++;
  return ok / Math.min(hs.length, 6);
}

const CACHE = new Map();
const keyOf = (f) => `${toText(f.g)}|${JSON.stringify(f.D)}|${f.S}|${f.lv}`;

// Analyse pure (sans les dégâts cumulés)
export function analyze(f) {
  const key = keyOf(f);
  const hit = CACHE.get(key);
  if (hit) return hit;
  const mu = measure(f.D);
  const t = { exist: 1 };
  const lv = f.lv ?? 0;
  if (mu > 0) {
    const comps = sampleComponents(f.D);
    t.cont = 1 / (1 + holes(f.D).length);
    let real = 0, tot = 0;
    for (const pts of comps) for (const x of pts) { tot++; if (!Number.isNaN(realOf(f.g, x))) real++; }
    t.vals = tot ? real / tot : 1;
    t.parity = parityScore(f.g, f.D, comps);
    const mi = monoInj(f.g, comps);
    t.mono = mi.mono; t.inj = mi.inj;
    if (lv >= 1) { t.deriv = diffScore(f.g, f.D, f.S, 1); t.lim = limScore(f.g, f.D, f.S); }
    if (lv >= 2) { const s = diffScore(f.g, f.D, f.S, 2); t.smooth = s === null ? t.deriv : s; }
  } else for (const k of activeProps(lv)) t[k] = 0;
  const W = totalWeight(lv);
  const wbar = activeProps(lv).reduce((a, k) => a + PROPS[k].w * (t[k] ?? 1), 0) / W;
  const out = { mu, t, wbar, base: MAX_PV * mu * wbar, W, lv };
  if (CACHE.size > 6000) CACHE.clear();
  CACHE.set(key, out);
  return out;
}

export const hpOf = (f) => Math.max(0, analyze(f).base - (f.extra ?? 0));

// Perte de PV (positive) attribuée à chaque propriété entre deux états du même combattant.
export function lossBreakdown(a, b) {
  const A = analyze(a), B = analyze(b);
  const parts = [];
  const le = MAX_PV * (A.mu - B.mu) * B.wbar;
  if (Math.abs(le) > 0.05) parts.push({ key: 'exist', loss: le });
  for (const k of activeProps(A.lv)) {
    if (k === 'exist') continue;
    const l = (MAX_PV * A.mu * PROPS[k].w * ((A.t[k] ?? 1) - (B.t[k] ?? 1))) / A.W;
    if (Math.abs(l) > 0.05) parts.push({ key: k, loss: l });
  }
  for (const k of ['rupture', 'fall', 'series']) {
    const dx = (b.extras?.[k] ?? 0) - (a.extras?.[k] ?? 0);
    if (Math.abs(dx) > 0.05) parts.push({ key: k, loss: dx });
  }
  return parts.sort((p, q) => Math.abs(q.loss) - Math.abs(p.loss));
}
