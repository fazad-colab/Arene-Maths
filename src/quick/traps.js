// Duel éclair (v2.4) : 16 familles de pièges paramétrés, entièrement hors ligne.
// Une graine détermine la famille, les nombres et l'ordre des réponses : le même lien donne le même piège, sans serveur.
// ⚠ Banque n°1 : ne jamais changer l'ordre ni le tirage d'une famille déjà publiée (les liens envoyés en dépendent).
//   Pour modifier la banque, créer la banque n°2 et garder la n°1.
const tx = (fr, en) => ({ fr, en });
const same = (s) => tx(s, s);
export const BANK = '1';
export const FAMILIES = 16;

function makeRng(seed) {   // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (r, list) => list[Math.floor(r() * list.length)];
const n = (v) => (v < 0 ? `−${-v}` : String(v));
const minus = (a) => (a >= 0 ? `x − ${a}` : `x + ${-a}`);

// Chaque générateur rend { cat, q, a (bonne réponse), w (mauvaises), why (justification en une ligne), check (données pour les tests) }
const GEN = [
  function sqrtSquare(r) {
    const a = int(r, 1, 9), u = `x − ${a}`;
    return { cat: 'reciproque', q: tx(`Sur ℝ, √((${u})²) est égal à…`, `On ℝ, √((${u})²) equals…`),
      a: same(`|${u}|`), w: [same(u), same(`±(${u})`), same(`x + ${a}`)],
      why: tx(`√ désigne la racine positive : √(y²) = |y|. En x = 0, on trouve ${a}, pas −${a}.`, `√ is the non-negative root: √(y²) = |y|. At x = 0 you get ${a}, not −${a}.`), check: { a } };
  },
  function hole(r) {
    const a = int(r, 2, 9);
    return { cat: 'domaine', q: tx(`Domaine de f(x) = (x² − ${a * a}) / (x − ${a}) ?`, `Domain of f(x) = (x² − ${a * a}) / (x − ${a})?`),
      a: same(`ℝ ∖ {${a}}`), w: [same('ℝ'), same(`ℝ ∖ {−${a}}`), same(`ℝ ∖ {−${a}, ${a}}`)],
      why: tx(`On simplifie en x + ${a} seulement là où x ≠ ${a} : le domaine se lit avant de simplifier.`, `It simplifies to x + ${a} only where x ≠ ${a}: read the domain before simplifying.`), check: { a } };
  },
  function lnSquare(r) {
    const a = int(r, 1, 9), u = `x − ${a}`;
    return { cat: 'domaine', q: tx(`Pour tout x ≠ ${a}, ln((${u})²) vaut…`, `For every x ≠ ${a}, ln((${u})²) equals…`),
      a: same(`2 ln|${u}|`), w: [same(`2 ln(${u})`), same(`(ln|${u}|)²`), same(`ln(2·|${u}|)`)],
      why: tx(`2 ln(${u}) n'existe que pour x > ${a}, alors que ln((${u})²) existe aussi pour x < ${a}.`, `2 ln(${u}) only exists for x > ${a}, while ln((${u})²) also exists for x < ${a}.`), check: { a } };
  },
  function negate(r) {
    const k = int(r, 2, 6), c = int(r, 2, 8), b = k * c;
    return { cat: 'ordre', q: tx(`Résoudre dans ℝ : −${k}x > ${b}`, `Solve in ℝ: −${k}x > ${b}`),
      a: same(`x < −${c}`), w: [same(`x > −${c}`), same(`x < ${c}`), same(`x > ${c}`)],
      why: tx(`Diviser par −${k} < 0 renverse l'inégalité. Test : x = 0 donne 0 > ${b}, faux.`, `Dividing by −${k} < 0 flips the inequality. Test: x = 0 gives 0 > ${b}, false.`), check: { k, b, c } };
  },
  function noOrder(r) {
    const z = pick(r, ['i', '2i', '3i', '5i']);
    return { cat: 'ensembles', q: tx(`Dans ℂ, que dire de l'inégalité « ${z} > 0 » ?`, `In ℂ, what about the inequality “${z} > 0”?`),
      a: tx('Elle n’a pas de sens', 'It is meaningless'), w: [tx('Elle est vraie', 'It is true'), tx('Elle est fausse car i < 0', 'False, since i < 0'), tx(`Vraie car |${z}| > 0`, `True since |${z}| > 0`)],
      why: tx('Aucun ordre total de ℂ n’est compatible avec + et × : i > 0 comme i < 0 donneraient −1 > 0.', 'No total order on ℂ is compatible with + and ×: both i > 0 and i < 0 would give −1 > 0.'), check: {} };
  },
  function geometric(r) {
    const m = int(r, 2, 6);
    return { cat: 'series', q: tx(`Somme de la série Σ (1/${m})ᵏ pour k = 0, 1, 2, …`, `Sum of the series Σ (1/${m})ᵏ for k = 0, 1, 2, …`),
      a: same(m === 2 ? '2' : `${m}/${m - 1}`), w: [same(m === 2 ? '1' : `1/${m - 1}`), same('+∞'), same(m === 2 ? '3/2' : `${m}`)],
      why: tx(`|q| = 1/${m} < 1 : la somme depuis k = 0 vaut 1/(1 − q)${m === 2 ? ' = 2' : ` = ${m}/${m - 1}`}.`, `|q| = 1/${m} < 1: the sum from k = 0 is 1/(1 − q)${m === 2 ? ' = 2' : ` = ${m}/${m - 1}`}.`), check: { m } };
  },
  function riemann(r) {
    const s = pick(r, [['1/k', 1], ['1/√k', 0.5], ['1/k²', 2], ['1/k³', 3]]), conv = s[1] > 1;
    const yes = tx('Converge, car p > 1', 'Converges, since p > 1'), no = tx('Diverge, car p ≤ 1', 'Diverges, since p ≤ 1');
    return { cat: 'series', q: tx(`La série Σ ${s[0]} (k ≥ 1)…`, `The series Σ ${s[0]} (k ≥ 1)…`),
      a: conv ? yes : no, w: conv
        ? [no, tx('Diverge, car ses termes sont positifs', 'Diverges, since its terms are positive'), tx('Diverge, car elle a une infinité de termes', 'Diverges, since it has infinitely many terms')]
        : [yes, tx('Converge, car son terme tend vers 0', 'Converges, since its term tends to 0'), tx('Converge, car ses termes décroissent', 'Converges, since its terms decrease')],
      why: tx(`Critère de Riemann : p = ${s[1] === 0.5 ? '1/2' : s[1]}. Un terme qui tend vers 0 ne suffit pas (Σ 1/k diverge).`, `p-series test: p = ${s[1] === 0.5 ? '1/2' : s[1]}. A term tending to 0 is not enough (Σ 1/k diverges).`), check: { p: s[1] } };
  },
  function extraneous(r) {
    const b = int(r, 1, 5), m = int(r, 2, 4), a = m * m - m - b, good = b + m, bad = b + 1 - m;
    const inside = a === 0 ? 'x' : a > 0 ? `x + ${a}` : `x − ${-a}`;
    return { cat: 'reciproque', q: tx(`Ensemble des solutions réelles de √(${inside}) = x − ${b} ?`, `Set of real solutions of √(${inside}) = x − ${b}?`),
      a: same(`{${n(good)}}`), w: [same(`{${n(bad)}, ${n(good)}}`), same(`{${n(bad)}}`), same('∅')],
      why: tx(`Élever au carré ajoute x = ${n(bad)}, mais alors x − ${b} < 0 : une racine carrée n'est jamais négative.`, `Squaring adds x = ${n(bad)}, but then x − ${b} < 0: a square root is never negative.`), check: { a, b, good, bad } };
  },
  function corner(r) {
    const a = int(r, 1, 9);
    return { cat: 'derivation', q: tx(`f(x) = |x − ${a}|. Que vaut f′(${a}) ?`, `f(x) = |x − ${a}|. What is f′(${a})?`),
      a: tx('Elle n’existe pas', 'It does not exist'), w: [same('0'), same('1'), same('−1')],
      why: tx(`La pente vaut −1 à gauche de ${a} et +1 à droite : les deux limites du taux diffèrent.`, `The slope is −1 left of ${a} and +1 right of it: the two one-sided limits differ.`), check: { a } };
  },
  function divergentIntegral(r) {
    const a = int(r, 1, 5), two = ['2', '1', '2/3', '1/2', '2/5'][a - 1];
    return { cat: 'integration', q: tx(`L'intégrale de −${a} à ${a} de dx / x² …`, `The integral from −${a} to ${a} of dx / x² …`),
      a: tx('diverge (+∞)', 'diverges (+∞)'), w: [same(`= −${two}`), same('= 0'), same(`= ${two}`)],
      why: tx('1/x² n’est pas bornée près de 0 : la primitive −1/x ne s’applique pas à travers 0, et ∫ diverge de chaque côté.', '1/x² is unbounded near 0: the antiderivative −1/x cannot be used across 0, and each side diverges.'), check: { a } };
  },
  function squareOfRoot(r) {
    const a = int(r, 1, 9);
    return { cat: 'domaine', q: tx(`Domaine de f(x) = (√(x − ${a}))² ?`, `Domain of f(x) = (√(x − ${a}))²?`),
      a: same(`[${a}, +∞[`), w: [same('ℝ'), same(`]${a}, +∞[`), same('[0, +∞[')],
      why: tx(`f(x) = x − ${a}, mais seulement là où √(x − ${a}) existe : x ≥ ${a}.`, `f(x) = x − ${a}, but only where √(x − ${a}) exists: x ≥ ${a}.`), check: { a } };
  },
  function mixedDomain(r) {
    const a = int(r, -3, 3), b = a + int(r, 2, 6);
    const u = a === 0 ? 'x' : minus(a);
    return { cat: 'domaine', q: tx(`Domaine de ln(${u}) + √(${b === 0 ? '−x' : `${n(b)} − x`}) ?`, `Domain of ln(${u}) + √(${b === 0 ? '−x' : `${n(b)} − x`})?`),
      a: same(`]${n(a)}, ${n(b)}]`), w: [same(`[${n(a)}, ${n(b)}]`), same(`]${n(a)}, ${n(b)}[`), same(`[${n(a)}, ${n(b)}[`)],
      why: tx(`ln exige x > ${n(a)} (strict) ; √ exige x ≤ ${n(b)} (large) : on prend l'intersection.`, `ln needs x > ${n(a)} (strict); √ needs x ≤ ${n(b)} (non-strict): take the intersection.`), check: { a, b } };
  },
  function pythagoras(r) {
    const [a, b, c] = pick(r, [[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15], [7, 24, 25]]);
    return { cat: 'algebre', q: tx(`√(${a}² + ${b}²) = ?`, `√(${a}² + ${b}²) = ?`),
      a: same(`${c}`), w: [same(`${a + b}`), same(`${a * a + b * b}`), same(`√${a + b}`)],
      why: tx(`√ n'est pas additive : √(${a * a} + ${b * b}) = √${c * c} = ${c}, et non ${a} + ${b}.`, `√ is not additive: √(${a * a} + ${b * b}) = √${c * c} = ${c}, not ${a} + ${b}.`), check: { a, b, c } };
  },
  function arcsin(r) {
    const [num, ans, wr] = pick(r, [['5π/6', 'π/6', '−π/6'], ['2π/3', 'π/3', '−π/3'], ['3π/4', 'π/4', '−π/4'], ['7π/6', '−π/6', 'π/6']]);
    return { cat: 'reciproque', q: tx(`arcsin(sin(${num})) = ?`, `arcsin(sin(${num})) = ?`),
      a: same(ans), w: [same(num), same(wr), tx('N’existe pas', 'Undefined')],
      why: tx(`arcsin rend un angle de [−π/2, π/2] : on cherche celui qui a le même sinus que ${num}.`, `arcsin returns an angle in [−π/2, π/2]: take the one with the same sine as ${num}.`), check: { num, ans } };
  },
  function eLimit(r) {
    const k = int(r, 1, 4), s = k === 1 ? '1/n' : `${k}/n`, e = k === 1 ? 'e' : `e${'⁰¹²³⁴'[k]}`;
    return { cat: 'limites', q: tx(`Limite de (1 + ${s})ⁿ quand n → +∞ ?`, `Limit of (1 + ${s})ⁿ as n → +∞?`),
      a: same(e), w: [same('1'), same('+∞'), same(k === 1 ? '2' : `${1 + k}`)],
      why: tx(`Forme « 1^∞ » indéterminée : n·ln(1 + ${s}) → ${k}, donc la limite est ${e}.`, `Indeterminate form “1^∞”: n·ln(1 + ${s}) → ${k}, so the limit is ${e}.`), check: { k } };
  },
  function bounded(r) {
    const a = int(r, 1, 9);
    return { cat: 'suites', q: tx(`La suite uₙ = ${a === 1 ? '' : a + '·'}(−1)ⁿ est…`, `The sequence uₙ = ${a === 1 ? '' : a + '·'}(−1)ⁿ is…`),
      a: tx('bornée mais divergente', 'bounded but divergent'), w: [tx('convergente vers 0', 'convergent to 0'), tx('convergente, car bornée', 'convergent, since bounded'), tx('non bornée', 'unbounded')],
      why: tx(`Les termes pairs valent ${a}, les impairs −${a} : deux limites différentes, donc pas de limite.`, `Even terms equal ${a}, odd ones −${a}: two different limits, hence no limit.`), check: { a } };
  },
];

export const CATS = {
  reciproque: tx('Réciproques', 'Inverses'), domaine: tx('Domaines', 'Domains'), ordre: tx('Ordre', 'Order'), ensembles: tx('Ensembles', 'Number sets'),
  series: tx('Séries', 'Series'), derivation: tx('Dérivation', 'Differentiation'), integration: tx('Intégration', 'Integration'),
  algebre: tx('Algèbre', 'Algebra'), limites: tx('Limites', 'Limits'), suites: tx('Suites', 'Sequences'),
};
export const familyCat = (f) => GEN[f](makeRng(1)).cat;

export function trapFromSeed(seed) {
  const s = seed >>> 0, family = s % FAMILIES, r = makeRng(Math.floor(s / FAMILIES) * 31 + family + 1);
  const g = GEN[family](r);
  const choices = [{ ...g.a, ok: true }, ...g.w.map((w) => ({ ...w, ok: false }))];
  for (let i = choices.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [choices[i], choices[j]] = [choices[j], choices[i]]; }
  return { seed: s, family, cat: g.cat, q: g.q, choices, why: g.why, check: g.check };
}
