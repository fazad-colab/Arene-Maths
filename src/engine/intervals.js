// Réunions d'intervalles de R et mesure de Cauchy dx / (pi (1 + x^2)).
// Un intervalle : { lo, hi, loC, hiC } (C = borne fermée). Les bornes infinies sont toujours ouvertes.
export const iv = (lo, hi, loC = false, hiC = false) => ({ lo, hi, loC, hiC });
export const FULL = () => [iv(-Infinity, Infinity)];

const empty = (I) => I.lo > I.hi || (I.lo === I.hi && !(I.loC && I.hiC));

export function normalize(list) {
  const s = list.filter((I) => !empty(I)).map((I) => ({ ...I })).sort((a, b) => a.lo - b.lo || (b.loC ? 1 : 0) - (a.loC ? 1 : 0));
  const out = [];
  for (const I of s) {
    const L = out[out.length - 1];
    if (L && (I.lo < L.hi || (I.lo === L.hi && (L.hiC || I.loC)))) {
      if (I.hi > L.hi) { L.hi = I.hi; L.hiC = I.hiC; }
      else if (I.hi === L.hi) L.hiC = L.hiC || I.hiC;
    } else out.push(I);
  }
  return out;
}

export const mu1 = (I) => (Math.atan(I.hi) - Math.atan(I.lo)) / Math.PI;
export const measure = (D) => D.reduce((s, I) => s + mu1(I), 0);
// Mesure brute en PV (échelle 200) ; les PV réels viennent de props.js
export const pvOf = (D) => 200 * measure(D);

// Points isolés retirés (trous) : deux intervalles ouverts qui se touchent.
export function holes(D) {
  const h = [];
  for (let k = 0; k + 1 < D.length; k++) {
    const A = D[k], B = D[k + 1];
    if (!A.hiC && !B.loC && B.lo - A.hi <= 1e-9 * (1 + Math.abs(A.hi))) h.push((A.hi + B.lo) / 2);
  }
  return h;
}

// Retire une mesure m (en proportion, entre 0 et 1) en partant de la droite.
export function removeMeasure(D, m) {
  const out = D.map((I) => ({ ...I }));
  let rest = m;
  for (let i = out.length - 1; i >= 0 && rest > 1e-12; i--) {
    const I = out[i];
    const w = mu1(I);
    if (w <= rest + 1e-15) { rest -= w; out.splice(i, 1); }
    else {
      const nx = Math.tan(Math.atan(I.hi) - Math.PI * rest);
      out[i] = { ...I, hi: nx, hiC: false };
      rest = 0;
    }
  }
  return normalize(out);
}

export function contains(D, x) {
  return D.some((I) => (x > I.lo || (x === I.lo && I.loC)) && (x < I.hi || (x === I.hi && I.hiC)));
}

const fmt = (x) => (x === Infinity ? '+\\infty' : x === -Infinity ? '-\\infty' : String(parseFloat(x.toPrecision(5))));

export function toLatex(D, max = 5) {
  if (!D.length) return '\\varnothing';
  const parts = D.slice(0, max).map((I) =>
    I.lo === I.hi ? `\\{${fmt(I.lo)}\\}` : `${I.loC ? '[' : ']'}${fmt(I.lo)},\\,${fmt(I.hi)}${I.hiC ? ']' : '['}`
  );
  return parts.join(' \\cup ') + (D.length > max ? ' \\cup \\dots' : '');
}
