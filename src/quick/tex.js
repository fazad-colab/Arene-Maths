// Écriture mathématique des pièges (KaTeX). Séparé de traps.js pour ne jamais modifier la banque publiée.
// Les formules sont entre $…$ ; un choix sans formule (phrase) reste du texte.
const n = (v) => (v < 0 ? `-${-v}` : String(v));
const plus = (x, a) => (a === 0 ? x : a > 0 ? `${x}+${a}` : `${x}-${-a}`);
const R = '\\mathbb{R}';

const Q = [
  (c) => [`Sur $${R}$, $\\sqrt{(x-${c.a})^2}$ est égal à…`, `On $${R}$, $\\sqrt{(x-${c.a})^2}$ equals…`],
  (c) => [`Domaine de $f(x)=\\dfrac{x^2-${c.a * c.a}}{x-${c.a}}$ ?`, `Domain of $f(x)=\\dfrac{x^2-${c.a * c.a}}{x-${c.a}}$?`],
  (c) => [`Pour tout $x\\neq ${c.a}$, $\\ln\\big((x-${c.a})^2\\big)$ vaut…`, `For every $x\\neq ${c.a}$, $\\ln\\big((x-${c.a})^2\\big)$ equals…`],
  (c) => [`Résoudre dans $${R}$ : $-${c.k}x>${c.b}$`, `Solve in $${R}$: $-${c.k}x>${c.b}$`],
  (c, p) => { const z = /« (\S+) > 0 »/.exec(p.q.fr)[1]; return [`Dans $\\mathbb{C}$, que dire de l’inégalité « $${z}>0$ » ?`, `In $\\mathbb{C}$, what about the inequality “$${z}>0$”?`]; },
  (c) => { const s = `$\\displaystyle\\sum_{k=0}^{+\\infty}\\left(\\dfrac{1}{${c.m}}\\right)^{k}$`; return [`Somme de la série ${s}`, `Sum of the series ${s}`]; },
  (c) => { const d = { 1: 'k', 0.5: '\\sqrt{k}', 2: 'k^2', 3: 'k^3' }[c.p], s = `$\\displaystyle\\sum_{k\\geq 1}\\dfrac{1}{${d}}$`; return [`La série ${s}…`, `The series ${s}…`]; },
  (c) => { const e = `$\\sqrt{${plus('x', c.a)}}=x-${c.b}$`; return [`Ensemble des solutions réelles de ${e} ?`, `Set of real solutions of ${e}?`]; },
  (c) => [`$f(x)=|x-${c.a}|$. Que vaut $f'(${c.a})$ ?`, `$f(x)=|x-${c.a}|$. What is $f'(${c.a})$?`],
  (c) => { const s = `$\\displaystyle\\int_{-${c.a}}^{${c.a}}\\dfrac{dx}{x^2}$`; return [`L’intégrale ${s}…`, `The integral ${s}…`]; },
  (c) => [`Domaine de $f(x)=\\big(\\sqrt{x-${c.a}}\\big)^2$ ?`, `Domain of $f(x)=\\big(\\sqrt{x-${c.a}}\\big)^2$?`],
  (c) => { const f = `$\\ln(${plus('x', -c.a)})+\\sqrt{${c.b === 0 ? '-x' : `${n(c.b)}-x`}}$`; return [`Domaine de ${f} ?`, `Domain of ${f}?`]; },
  (c) => [`$\\sqrt{${c.a}^2+${c.b}^2}=$ ?`, `$\\sqrt{${c.a}^2+${c.b}^2}=$ ?`],
  (c) => { const e = `$\\arcsin\\!\\big(\\sin ${mathTex(c.num)}\\big)=$ ?`; return [e, e]; },
  (c) => { const e = `$\\left(1+\\dfrac{${c.k}}{n}\\right)^{n}$`; return [`Limite de ${e} quand $n\\to+\\infty$ ?`, `Limit of ${e} as $n\\to+\\infty$?`]; },
  (c) => { const u = `$u_n=${c.a === 1 ? '' : `${c.a}\\cdot `}(-1)^n$`; return [`La suite ${u} est…`, `The sequence ${u} is…`]; },
];

// Notation Unicode des réponses → TeX (formes produites par la banque)
export function mathTex(s) {
  return s.replace(/[{}]/g, '\\$&')
    .replace(/√(\d+)/g, '\\sqrt{$1}')
    .replace(/(\d*)π\/(\d+)/g, (m, a, b) => `\\dfrac{${a}\\pi}{${b}}`)
    .replace(/(\d+)\/(\d+)/g, '\\dfrac{$1}{$2}')
    .replace(/e([⁰¹²³⁴])/g, (m, e) => `e^{${'⁰¹²³⁴'.indexOf(e)}}`)
    .replace(/²/g, '^{2}').replace(/−/g, '-').replace(/ℝ/g, R).replace(/∖/g, '\\setminus ').replace(/∅/g, '\\varnothing ')
    .replace(/∞/g, '\\infty ').replace(/π/g, '\\pi ').replace(/±/g, '\\pm ').replace(/·/g, '\\cdot ').replace(/ln/g, '\\ln ');
}
const isProse = (s) => /[A-Za-zÀ-ÿ’]{3,}/.test(s.replace(/ln/g, ''));

export function texQuestion(trap) { const [fr, en] = Q[trap.family](trap.check, trap); return { fr, en }; }
export const texChoice = (c) => ({ fr: isProse(c.fr) ? c.fr : `$${mathTex(c.fr)}$`, en: isProse(c.en) ? c.en : `$${mathTex(c.en)}$` });
