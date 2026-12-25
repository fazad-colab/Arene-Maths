// Juge de domaines : restreint D à {x : val(x) vérifie une condition} avec des bornes exactes
// (ouvertes ou fermées). La résolution est numérique : balayage en variable u = (2/pi)·atan(x)
// (couvre R entier, ±∞ compris), puis dichotomie sur chaque changement de signe, et raffinement
// des minima de |val| pour les racines doubles (ex. x^2 = 0).
import { normalize } from './intervals.js';
import { ev } from './ast.js';

// Valeur testée d'une condition h(x) : réelle (mode R) ou module (mode C). NaN si non définie.
export function makeVal(h, mode) {
  return (x) => {
    const z = ev(h, [x, 0]);
    if (!Number.isFinite(z[0]) || !Number.isFinite(z[1])) return NaN;
    if (mode === 'C') return Math.hypot(z[0], z[1]);
    if (Math.abs(z[1]) > 1e-9 * (1 + Math.abs(z[0]))) return NaN;
    return z[0];
  };
}

const N = 900;
const TOL = 1e-9;
const U = (x) => (2 / Math.PI) * Math.atan(x);
const Xu = (u) => Math.tan((Math.PI * u) / 2);

// kind : 'pos' (val > 0), 'nonneg' (val >= 0), 'nonzero' (val != 0)
const predOf = (kind) =>
  kind === 'pos' ? (v) => v > TOL : kind === 'nonneg' ? (v) => v >= -TOL : (v) => Math.abs(v) > TOL;

function findRoots(val, lo, hi) {
  const ulo = U(lo), uhi = U(hi);
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const x = i === 0 ? lo : i === N ? hi : Xu(ulo + ((uhi - ulo) * i) / N);
    if (Number.isFinite(x)) pts.push(x);
  }
  const vs = pts.map((x) => { const v = val(x); return Number.isFinite(v) ? v : NaN; });
  const roots = [];
  const push = (r) => {
    if (Math.abs(r) < 1e-10) r = 0; // racine « propre » en 0
    else r = parseFloat(r.toPrecision(12));
    if (!roots.some((q) => Math.abs(q - r) <= 1e-9 * (1 + Math.abs(r)))) roots.push(r);
  };

  for (let i = 0; i + 1 < pts.length; i++) {
    const a = vs[i], b = vs[i + 1];
    if (Number.isNaN(a) || Number.isNaN(b) || !(a * b < 0)) continue;
    let l = pts[i], r = pts[i + 1], fl = a;
    for (let k = 0; k < 90; k++) {
      const m = (l + r) / 2, fm = val(m);
      if (!Number.isFinite(fm)) break;
      if (fl * fm <= 0) r = m; else { l = m; fl = fm; }
    }
    const x = (l + r) / 2, v = val(x);
    if (Number.isFinite(v) && Math.abs(v) < 1e-6) push(x); // écarte les faux zéros dus à un pôle
  }
  for (let i = 1; i + 1 < pts.length; i++) {
    const a = Math.abs(vs[i - 1]), b = Math.abs(vs[i]), c = Math.abs(vs[i + 1]);
    if ([a, b, c].some(Number.isNaN)) continue;
    if (b <= a && b <= c && b < 1e-2) {
      let l = pts[i - 1], r = pts[i + 1];
      for (let k = 0; k < 120; k++) {
        const m1 = l + (r - l) / 3, m2 = r - (r - l) / 3;
        const f1 = Math.abs(val(m1)), f2 = Math.abs(val(m2));
        if (!Number.isFinite(f1) || !Number.isFinite(f2)) break;
        if (f1 < f2) r = m2; else l = m1;
      }
      const x = (l + r) / 2, v = val(x);
      if (Number.isFinite(v) && Math.abs(v) < TOL) push(x);
    }
  }
  roots.sort((p, q) => p - q);
  return roots.slice(0, 400);
}

function restrictInterval(I, val, kind) {
  const ok = predOf(kind);
  if (I.lo === I.hi) {
    const v = val(I.lo);
    return I.loC && I.hiC && Number.isFinite(v) && ok(v) ? [I] : [];
  }
  const eps = (x) => 1e-9 * (1 + (Number.isFinite(x) ? Math.abs(x) : 0));
  const roots = findRoots(val, I.lo, I.hi).filter((r) => r > I.lo + eps(I.lo) && r < I.hi - eps(I.hi));
  const B = [I.lo, ...roots, I.hi];
  const k = B.length - 1;

  const bInc = B.map((b, i) => {
    if (i === 0 || i === k) {
      const closed = i === 0 ? I.loC : I.hiC;
      if (!closed || !Number.isFinite(b)) return false;
      const v = val(b);
      return Number.isFinite(v) && ok(v);
    }
    return kind === 'nonneg'; // en un zéro isolé : seule la condition « ≥ 0 » est satisfaite
  });
  const cInc = [];
  for (let i = 0; i < k; i++) {
    const mid = Xu((U(B[i]) + U(B[i + 1])) / 2);
    const v = val(mid);
    cInc.push(Number.isFinite(v) && ok(v));
  }

  const atoms = [];
  for (let i = 0; i <= k; i++) {
    atoms.push({ inc: bInc[i], b: true, i });
    if (i < k) atoms.push({ inc: cInc[i], b: false, i });
  }
  const out = [];
  let run = null;
  const flush = () => {
    const s = atoms[run.s], e = atoms[run.e];
    out.push({
      lo: B[s.i], loC: s.b,
      hi: e.b ? B[e.i] : B[e.i + 1], hiC: e.b,
    });
    run = null;
  };
  for (let j = 0; j < atoms.length; j++) {
    if (atoms[j].inc) { if (!run) run = { s: j, e: j }; else run.e = j; }
    else if (run) flush();
  }
  if (run) flush();
  return out;
}

export function restrict(D, val, kind) {
  return normalize(D.flatMap((I) => restrictInterval(I, val, kind)));
}
