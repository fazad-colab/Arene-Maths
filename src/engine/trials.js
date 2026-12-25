// Épreuves éclair (défi du jour et entraînement) : « Domaine éclair » et « Série éclair ».
// Les domaines viennent directement du moteur ; les séries ont une vérité connue, contrôlée numériquement par les tests.
import { puzzleStart, puzzleMove, ME, FOE } from './puzzles.js';
import { byId, astTex, pvF } from './game.js';
import { toLatex } from './intervals.js';

const tx = (fr, en) => ({ fr, en });
const pickFrom = (rng, a) => a[Math.floor(rng() * a.length)];
const shuffle = (rng, a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// ---------- Domaine éclair ----------
const POOL = [['sqrt'], ['ln'], ['inv'], ['shift'], ['scale'], ['abs'], ['sq'], ['exp']];
const PARAMS = { shift: [-3, -2, -1, 1, 2], scale: [-2, -1, 0.5, 2] };
function build(seq) {
  let st = puzzleStart({ level: 3 });
  for (const m of seq) { const r = puzzleMove(st, { card: m.card, param: m.param, on: 'foe' }); if (!r.result.ok || r.result.illegal) return null; st = r.state; }
  const f = byId(st, FOE);
  return { tex: `f(x)=${astTex(f.g)}`, dom: toLatex(f.D), pv: pvF(f), holes: f.D.length };
}
function randomSeq(rng, k) {
  const seq = [];
  for (let i = 0; i < k; i++) { const card = pickFrom(rng, POOL)[0]; seq.push({ card, param: PARAMS[card] ? pickFrom(rng, PARAMS[card]) : undefined }); }
  return seq;
}
export function domainQuestion(rng) {
  for (let tries = 0; tries < 300; tries++) {
    const seq = randomSeq(rng, 2 + (rng() < 0.4 ? 1 : 0));
    const q = build(seq);
    if (!q || q.dom.length > 38 || q.dom.includes('\\dots') || q.dom === '\\varnothing') continue;
    // distracteurs : mêmes cartes avec un paramètre ou un ordre modifié, ou un domaine voisin
    const opts = new Set([q.dom]);
    const cands = [];
    for (let j = 0; j < 40; j++) {
      const alt = seq.map((m) => (PARAMS[m.card] && rng() < 0.6 ? { ...m, param: pickFrom(rng, PARAMS[m.card]) } : m));
      if (rng() < 0.35) alt.reverse();
      if (rng() < 0.25) alt.pop();
      const a = build(alt);
      if (a && a.dom !== q.dom) cands.push(a.dom);
    }
    for (const d of shuffle(rng, cands)) { if (opts.size >= 4) break; opts.add(d); }
    if (opts.size < 4) continue;
    return { type: 'domain', tex: q.tex, options: shuffle(rng, [...opts]), answer: q.dom, seq };
  }
  throw new Error('question de domaine introuvable');
}

// ---------- Série éclair ----------
// u(k) sert aux tests : on vérifie que les sommes partielles se comportent comme annoncé.
const S = [];
const add = (tex, conv, why, u) => S.push({ tex, conv, why, u });
for (const [num, den, q] of [[1, 2, 0.5], [2, 3, 2 / 3], [3, 2, 1.5], [1, 1, 1], [5, 4, 1.25], [4, 5, 0.8]]) {
  const t = num === den ? '1' : `\\tfrac{${num}}{${den}}`;
  add(`\\sum_{k\\ge 0} \\left(${t}\\right)^{k}`, q < 1, tx(`Série géométrique de raison ${num === den ? '1' : num + '/' + den} : elle converge ssi |q| < 1.`, `Geometric series with ratio ${num === den ? '1' : num + '/' + den}: it converges iff |q| < 1.`), (k) => q ** k);
}
for (const p of [0.5, 1, 1.5, 2, 3]) add(`\\sum_{k\\ge 1} \\frac{1}{k^{${p}}}`, p > 1, tx(`Série de Riemann de paramètre p = ${p} : elle converge ssi p > 1.`, `Riemann series with p = ${p}: it converges iff p > 1.`), (k) => 1 / k ** p);
add('\\sum_{k\\ge 1} \\frac{k}{2^{k}}', true, tx('Rapport u_{k+1}/u_k = (k+1)/(2k) → 1/2 < 1 : d’Alembert, convergence.', 'Ratio u_{k+1}/u_k = (k+1)/(2k) → 1/2 < 1: d’Alembert, convergence.'), (k) => k / 2 ** k);
add('\\sum_{k\\ge 0} \\frac{1}{k!}', true, tx('Rapport 1/(k+1) → 0 < 1 : d’Alembert, convergence (la somme vaut e).', 'Ratio 1/(k+1) → 0 < 1: d’Alembert, convergence (the sum is e).'), (k) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return 1 / f; });
add('\\sum_{k\\ge 1} \\frac{k^{2}}{3^{k}}', true, tx('Rapport (k+1)²/(3k²) → 1/3 < 1 : convergence.', 'Ratio (k+1)²/(3k²) → 1/3 < 1: convergence.'), (k) => k * k / 3 ** k);
add('\\sum_{k\\ge 1} \\frac{2^{k}}{k}', false, tx('Rapport 2k/(k+1) → 2 > 1 : d’Alembert, divergence (le terme tend vers +∞).', 'Ratio 2k/(k+1) → 2 > 1: d’Alembert, divergence (the term tends to +∞).'), (k) => 2 ** k / k);
add('\\sum_{k\\ge 1} \\frac{1}{2k}', false, tx('C’est la moitié de la série harmonique : elle diverge.', 'It is half the harmonic series: it diverges.'), (k) => 1 / (2 * k));
add('\\sum_{k\\ge 1} \\frac{k}{k^{3}+1}', true, tx('Équivalent à 1/k² (Riemann, p = 2 > 1) : convergence.', 'Equivalent to 1/k² (Riemann, p = 2 > 1): convergence.'), (k) => k / (k ** 3 + 1));
add('\\sum_{k\\ge 1} \\left(\\frac{k}{k+1}\\right)^{k}', false, tx('Le terme tend vers 1/e ≠ 0 : la série diverge grossièrement.', 'The term tends to 1/e ≠ 0: the series diverges trivially.'), (k) => (k / (k + 1)) ** k);
add('\\sum_{k\\ge 1} \\frac{1}{\\sqrt{k}}', false, tx('Riemann avec p = 1/2 ≤ 1 : divergence.', 'Riemann with p = 1/2 ≤ 1: divergence.'), (k) => 1 / Math.sqrt(k));
add('\\sum_{k\\ge 1} \\frac{1}{k(k+1)}', true, tx('Télescopique : 1/k − 1/(k+1), somme 1 : convergence.', 'Telescoping: 1/k − 1/(k+1), sum 1: convergence.'), (k) => 1 / (k * (k + 1)));
export const SERIES = S;
export function seriesQuestion(rng, avoid = []) {
  const pool = S.map((s, i) => [s, i]).filter(([, i]) => !avoid.includes(i));
  const [s, i] = pickFrom(rng, pool.length ? pool : S.map((x, j) => [x, j]));
  return { type: 'series', idx: i, tex: s.tex, answer: s.conv ? 'conv' : 'div', why: s.why };
}

export const trialSet = (kind, n, rng) => {
  const out = [], seen = [];
  for (let i = 0; i < n; i++) {
    const q = kind === 'domain' ? domainQuestion(rng) : seriesQuestion(rng, seen);
    if (q.idx !== undefined) seen.push(q.idx);
    out.push(q);
  }
  return out;
};
void ME;
