// Analyseur d'expressions libres : f(x) avec + - * / ^ (exposant entier ou 1/2), fonctions usuelles.
import { num, X, add, sub, neg, mul, div, pow, fn } from './ast.js';

const FUNCS = { sqrt: 'sqrt', cbrt: 'cbrt', root4: 'root4', ln: 'ln', log: 'ln', exp: 'exp', abs: 'abs', sin: 'sin', cos: 'cos', re: 're', im: 'im' };

function tokenize(src) {
  const s = src.replace(/,/g, '.').replace(/²/g, '^2').replace(/³/g, '^3').replace(/√/g, 'sqrt').replace(/·/g, '*').replace(/π/g, 'pi');
  const toks = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    let m;
    if ((m = /^(\d+(\.\d*)?|\.\d+)/.exec(s.slice(i)))) { toks.push({ k: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
    if ((m = /^root4/i.exec(s.slice(i)) || /^[a-zA-Z]+/.exec(s.slice(i)))) { toks.push({ k: 'id', v: m[0].toLowerCase() }); i += m[0].length; continue; }
    if ('+-*/^()'.includes(c)) { toks.push({ k: 'op', v: c }); i++; continue; }
    throw new Error(`Caractère non reconnu : « ${c} »`);
  }
  if (toks.length > 120) throw new Error('Expression trop longue');
  return toks;
}

export function parse(src) {
  const toks = tokenize(src);
  if (!toks.length) throw new Error('Expression vide');
  let i = 0;
  const peek = () => toks[i];
  const isOp = (v) => peek() && peek().k === 'op' && peek().v === v;

  function expr() {
    let l = term();
    while (isOp('+') || isOp('-')) {
      const o = toks[i++].v;
      const r = term();
      l = o === '+' ? add(l, r) : sub(l, r);
    }
    return l;
  }
  function term() {
    let l = unary();
    for (;;) {
      const t = peek();
      if (!t) break;
      if (isOp('*')) { i++; l = mul(l, unary()); }
      else if (isOp('/')) { i++; l = div(l, unary()); }
      else if (t.k === 'num' || t.k === 'id' || isOp('(')) l = mul(l, power()); // multiplication implicite : 2x, 3(x+1)
      else break;
    }
    return l;
  }
  function unary() {
    if (isOp('-')) { i++; return neg(unary()); }
    if (isOp('+')) { i++; return unary(); }
    return power();
  }
  function power() {
    const base = atom();
    if (isOp('^')) {
      i++;
      const e = unary();
      if (base.t === 'num' && Math.abs(base.v - Math.E) < 1e-12 && e.t !== 'num') return fn('exp', e);
      if (e.t !== 'num') throw new Error("Exposant non constant : seuls n entier, 1/2 et e^(...) sont permis");
      if (e.v === 0.5) return fn('sqrt', base);
      if (Math.abs(e.v - 1 / 3) < 1e-12) return fn('cbrt', base);
      if (e.v === 0.25) return fn('root4', base);
      if (!Number.isInteger(e.v)) throw new Error('Exposant : entier, 1/2, 1/3 ou 1/4 uniquement');
      return pow(base, e.v);
    }
    return base;
  }
  function atom() {
    const t = toks[i++];
    if (!t) throw new Error("Expression incomplète");
    if (t.k === 'num') return num(t.v);
    if (t.k === 'op' && t.v === '(') {
      const e = expr();
      if (!isOp(')')) throw new Error('Parenthèse fermante manquante');
      i++;
      return e;
    }
    if (t.k === 'id') {
      if (t.v === 'x') return X;
      if (t.v === 'pi') return num(Math.PI);
      if (t.v === 'e') return num(Math.E);
      if (FUNCS[t.v]) {
        if (!isOp('(')) throw new Error(`« ${t.v} » attend des parenthèses : ${t.v}(…)`);
        i++;
        const e = expr();
        if (!isOp(')')) throw new Error('Parenthèse fermante manquante');
        i++;
        return fn(FUNCS[t.v], e);
      }
      throw new Error(`Symbole inconnu : « ${t.v} » (seule la variable x est permise)`);
    }
    throw new Error(`Symbole inattendu : « ${t.v} »`);
  }

  const ast = expr();
  if (i < toks.length) throw new Error(`Symbole inattendu : « ${toks[i].v} »`);
  return ast;
}
