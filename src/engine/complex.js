// Nombres complexes minimalistes : un complexe est un tableau [re, im].
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const div = (a, b) => {
  if (b[1] === 0) return [a[0] / b[0], a[1] === 0 ? 0 : a[1] / b[0]];
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
export const abs = (a) => Math.hypot(a[0], a[1]);
export const neg = (a) => [-a[0], -a[1]];

export function powInt(a, n) {
  if (n < 0) return div([1, 0], powInt(a, -n));
  let r = [1, 0], b = a, e = n;
  while (e > 0) {
    if (e & 1) r = mul(r, b);
    b = mul(b, b);
    e >>= 1;
  }
  return r;
}

// Racine principale : arg dans ]-pi/2, pi/2]
export function sqrt(a) {
  if (a[1] === 0) return a[0] >= 0 ? [Math.sqrt(a[0]), 0] : [0, Math.sqrt(-a[0])];
  const r = Math.sqrt(abs(a));
  const t = Math.atan2(a[1], a[0]) / 2;
  return [r * Math.cos(t), r * Math.sin(t)];
}

// Racine cubique : réelle (unique) pour un réel, branche principale pour un complexe non réel.
export function cbrt(a) {
  if (a[1] === 0) return [Math.cbrt(a[0]), 0];
  const r = Math.cbrt(abs(a)), t = Math.atan2(a[1], a[0]) / 3;
  return [r * Math.cos(t), r * Math.sin(t)];
}
// Racine quatrième : branche principale (pour un réel négatif le résultat est non réel).
export function root4(a) {
  if (a[1] === 0 && a[0] >= 0) return [Math.pow(a[0], 0.25), 0];
  const r = Math.pow(abs(a), 0.25), t = Math.atan2(a[1], a[0]) / 4;
  return [r * Math.cos(t), r * Math.sin(t)];
}

// Logarithme principal : Im dans ]-pi, pi]
export const ln = (a) => [Math.log(abs(a)), Math.atan2(a[1], a[0])];

export const exp = (a) => {
  const e = Math.exp(a[0]);
  return a[1] === 0 ? [e, 0] : [e * Math.cos(a[1]), e * Math.sin(a[1])];
};
export const sin = (a) => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])];
export const cos = (a) => [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])];

export const isFin = (a) => Number.isFinite(a[0]) && Number.isFinite(a[1]);
export const isReal = (a) => Math.abs(a[1]) <= 1e-9 * (1 + Math.abs(a[0]));
