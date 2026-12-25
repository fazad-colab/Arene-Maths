// « Pourquoi ? » : un exemple chiffré qui montre pourquoi un coup a retiré (ou gardé) des points.
import { ev, subst, num, toLatex as astTex } from './ast.js';
import { contains } from './intervals.js';

const fmt = (v) => String(parseFloat(Number(v).toPrecision(5)));
const fmtC = (z) => (Math.abs(z[1]) < 1e-9 ? fmt(z[0]) : `${fmt(z[0])} ${z[1] < 0 ? '−' : '+'} ${fmt(Math.abs(z[1]))}i`);
const PTS = [-10, -5, -3, -2, -1, -0.5, 0, 0.5, 1, 2, 3, 5, 10];

function example(d, x, kept) {
  const out = [];
  const gv = ev(d.gBefore, [x, 0]);
  const fv = ev(d.f, gv);
  out.push({ txt: `${kept ? 'Un point gardé' : 'Un point retiré'} : x = ${fmt(x)}. Avant le coup g(${fmt(x)}) = ${fmtC(gv)}.` });
  if (Math.abs(gv[1]) < 1e-9) {
    out.push({ txt: 'On calcule f(g(x)) :', tex: `f(g(${fmt(x)}))=${astTex(subst(d.f, num(gv[0])))}` });
  }
  if (!Number.isFinite(fv[0]) || !Number.isFinite(fv[1])) {
    out.push({ txt: `Résultat : le calcul n’existe pas (division par zéro ou valeur infinie) : x = ${fmt(x)} est retiré du domaine.` });
  } else if (Math.abs(fv[1]) > 1e-9 * (1 + Math.abs(fv[0])) && d.S !== 'C') {
    out.push({ txt: `Résultat : ${fmtC(fv)} n’est pas réel. Le bouclier ℝ l’expulse : x = ${fmt(x)} est retiré.` });
  } else {
    out.push({ txt: `Résultat : ${fmtC(fv)} existe, donc x = ${fmt(x)} reste dans le domaine.` });
  }
  return out;
}

export function explainMove(result) {
  if (!result) return [];
  const out = [];
  const d = result.detail;
  if (d && d.type === 'domain') {
    const before = PTS.filter((x) => contains(d.Dbefore, x));
    const removed = before.filter((x) => !contains(d.Dafter, x));
    const kept = before.filter((x) => contains(d.Dafter, x));
    if (removed.length) out.push(...example(d, removed.find((v) => v < 0) ?? removed[0], false));
    else out.push({ txt: 'Parmi les points testés (−10 … 10), aucun n’est retiré : ce coup ne coupe pas le domaine.' });
    if (kept.length) out.push(...example(d, kept.find((v) => v > 0) ?? kept[0], true));
  }
  if (result.reason && !result.ok) out.push({ txt: result.reason });
  if (result.law) out.push({ txt: result.law, law: true });
  return out;
}
