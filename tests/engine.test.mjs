import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/engine/parser.js';
import { ev, X, toLatex, toText } from '../src/engine/ast.js';
import { holes, FULL } from '../src/engine/intervals.js';
import { analyze } from '../src/engine/props.js';
import { newGame, applyMove, startTurn, advance, byId, pvF, winner, currentFighter, seriesNature, CARDS } from '../src/engine/game.js';
import { chooseMove, makeRng } from '../src/ai.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);
const fresh = (level = 3, mode = 'solo') => {
  const s = newGame({ mode, level, humanRole: 'analyste' });
  return s;
};
const play = (s, actor, target, card, param) => applyMove(s, { kind: 'card', card, param, actor, target });
const give = (s, id, e = 10) => { byId(s, id).energy = e; return s; };

test('parseur : priorités, multiplication implicite, e^x, 1/2', () => {
  const v = (src, x) => ev(parse(src), [x, 0])[0];
  near(v('2x^2+3', 2), 11);
  near(v('-x^2', 3), -9);
  near(v('x^(1/2)', 9), 3);
  near(v('e^x', 1), Math.E);
  near(v('1/x', 4), 0.25);
  near(v('sqrt(x^2)', -3), 3);
  assert.throws(() => parse('x^y'));
  assert.throws(() => parse('foo(x)'));
});

test('ln : retire {g ≤ 0}, μ(D) = 1/2 (mesure de Cauchy de ]0,+∞[), PV = 100', () => {
  const s = give(fresh(), 't0p0');
  const { state, result } = play(s, 't0p0', 't1p0', 'ln');
  assert.ok(result.ok);
  near(analyze(byId(state, 't1p0')).mu, 0.5, 1e-9);
  near(pvF(byId(state, 't1p0')), 100, 1e-6);
});

test('1/x : un trou en 0, mesure intacte mais continuité et limite perdues', () => {
  const s = give(fresh(), 't0p0');
  const { state } = play(s, 't0p0', 't1p0', 'inv');
  const f = byId(state, 't1p0');
  near(analyze(f).mu, 1, 1e-9);
  assert.ok(pvF(f) < 170 && pvF(f) > 150, String(pvF(f)));
  near(analyze(f).t.cont, 0.5, 1e-9);
  assert.deepEqual(holes(f.D), [0]);
});

test('exp puis ln : aucune perte (exp > 0 partout), ln(eˣ) = x', () => {
  let s = give(fresh(), 't1p0');
  s = play(s, 't1p0', 't1p0', 'exp').state;           // défense : le combattant se compose avec exp
  s = give(s, 't0p0');
  const r = play(s, 't0p0', 't1p0', 'ln');
  near(pvF(byId(r.state, 't1p0')), 200, 1e-6);
});

test('ln puis exp : ln seul coûte la moitié du domaine, exp ne le rend pas', () => {
  let s = give(fresh(), 't0p0');
  s = play(s, 't0p0', 't1p0', 'ln').state;
  s = give(s, 't0p0');
  s = play(s, 't0p0', 't1p0', 'exp').state;
  near(analyze(byId(s, 't1p0')).mu, 0.5, 1e-9);
  near(pvF(byId(s, 't1p0')), 100, 1e-6);
});

test('√(x²) = |x| : le carré protège la racine', () => {
  let s = give(fresh(), 't1p0');
  s = play(s, 't1p0', 't1p0', 'sq').state;
  s = give(s, 't0p0');
  const r = play(s, 't0p0', 't1p0', 'sqrt');
  const f = byId(r.state, 't1p0');
  near(analyze(f).mu, 1, 1e-9);
  near(ev(f.g, [-3, 0])[0], 3);
  near(analyze(f).t.inj, 0.5, 1e-9); // le signe est perdu : la protection a un prix
});

test('racine sur R sans protection : μ(D) = 1/2', () => {
  const s = give(fresh(), 't0p0');
  near(analyze(byId(play(s, 't0p0', 't1p0', 'sqrt').state, 't1p0')).mu, 0.5, 1e-9);
});

test('ℂ : la racine ne coupe pas, le seuil est une rupture', () => {
  let s = give(fresh(), 't1p0');
  s = play(s, 't1p0', 't1p0', 'deployC').state;
  assert.equal(byId(s, 't1p0').S, 'C');
  s = give(s, 't0p0');
  const r = play(s, 't0p0', 't1p0', 'sqrt');
  near(analyze(byId(r.state, 't1p0')).mu, 1, 1e-9); // la racine ne coupe pas dans ℂ…
  assert.ok(analyze(byId(r.state, 't1p0')).t.vals < 0.6); // …mais les valeurs ne sont plus réelles
  s = give(r.state, 't0p0');
  const thr = play(s, 't0p0', 't1p0', 'thr', 0);
  assert.equal(thr.result.ok, false);
  assert.match(thr.result.reason, /ordre/);
  near(pvF(byId(thr.state, 't1p0')), pvF(byId(r.state, 't1p0')), 1e-6);
});

test('ℂ → ℝ : |·| ramène dans R', () => {
  let s = give(fresh(), 't1p0');
  s = play(s, 't1p0', 't1p0', 'deployC').state;
  s = give(s, 't1p0');
  s = play(s, 't1p0', 't1p0', 'abs').state;
  assert.equal(byId(s, 't1p0').S, 'R');
});

test('dérivée de |x| : trou en 0', () => {
  let s = give(fresh(), 't1p0');
  s = play(s, 't1p0', 't1p0', 'abs').state;
  s = give(s, 't0p0');
  const r = play(s, 't0p0', 't1p0', 'deriv');
  const f = byId(r.state, 't1p0');
  assert.deepEqual(holes(f.D), [0]);
  near(ev(f.g, [2, 0])[0], 1);
  near(ev(f.g, [-2, 0])[0], -1);
});

test('expression libre ln(x²−1) : μ(D) = 1/2 ; fonction non débloquée refusée', () => {
  let s = give(fresh(), 't0p0');
  const r = applyMove(s, { kind: 'expr', src: 'ln(x^2-1)', actor: 't0p0', target: 't1p0' });
  assert.ok(r.result.ok);
  near(analyze(byId(r.state, 't1p0')).mu, 0.5, 1e-9);
  const low = give(fresh(0), 't0p0');
  const r2 = applyMove(low, { kind: 'expr', src: 'ln(x)', actor: 't0p0', target: 't1p0' });
  assert.equal(r2.result.illegal, true);
});

test('énergie insuffisante : coup illégal, rien ne change', () => {
  const s = fresh(); byId(s, 't0p0').energy = 0;
  const r = play(s, 't0p0', 't1p0', 'ln');
  assert.equal(r.result.illegal, true);
});

test('séries : critères de convergence', () => {
  assert.equal(seriesNature({ kind: 'geo', param: 0.5 }).conv, true);
  near(seriesNature({ kind: 'geo', param: 0.5 }).bound, 24);
  assert.equal(seriesNature({ kind: 'geo', param: 1.2 }).conv, false);
  assert.equal(seriesNature({ kind: 'p', param: 2 }).conv, true);
  const h = seriesNature({ kind: 'p', param: 1 });
  assert.equal(h.conv, false);
  assert.match(h.txt, /nécessaire, pas suffisante/);
});

test('série convergente : dégâts totaux bornés par a/(1−q)', () => {
  let s = give(fresh(), 't0p0');
  s = play(s, 't0p0', 't1p0', 'series_geo', 0.5).state;
  // faire jouer uniquement les tours de t1p0
  s.turnIdx = s.order.indexOf('t1p0');
  let total = 0;
  for (let i = 0; i < 40; i++) {
    const before = pvF(byId(s, 't1p0'));
    s = startTurn(s).state;
    total += before - pvF(byId(s, 't1p0'));
  }
  assert.ok(total <= 24.001 && total > 23.8, `total=${total}`);
});

test('série divergente : le lanceur subit l’instabilité', () => {
  let s = give(fresh(), 't0p0');
  s = play(s, 't0p0', 't1p0', 'series_geo', 1.2).state;
  s.turnIdx = s.order.indexOf('t1p0');
  const mine0 = pvF(byId(s, 't0p0'));
  s = startTurn(s).state;
  assert.ok(pvF(byId(s, 't0p0')) < mine0);
});

test('formules : les constantes fusionnent (x−1−1+1 = x−1)', () => {
  let s = give(fresh(), 't1p0', 10);
  s = play(s, 't1p0', 't1p0', 'shift', -1).state;
  s = give(s, 't1p0', 10); s = play(s, 't1p0', 't1p0', 'shift', -1).state;
  s = give(s, 't1p0', 10); s = play(s, 't1p0', 't1p0', 'shift', 1).state;
  assert.equal(toText(byId(s, 't1p0').g), 'x-1');
  near(ev(byId(s, 't1p0').g, [5, 0])[0], 4);
});

test('limite de tours : décision aux PV, jamais de partie sans fin', () => {
  const s = fresh(); s.round = 30; s.turnIdx = 1;
  byId(s, 't1p0').D = [{ lo: 0, hi: Infinity, loC: false, hiC: false }]; // 100 PV contre 200
  const t = advance(s);
  assert.equal(t.done, true);
  assert.equal(winner(t), 0);
  const u = fresh(); u.round = 30; u.turnIdx = 1;
  assert.equal(winner(advance(u)), -1); // égalité = nul
});

test('partie complète IA contre IA (3v3, déterministe, sans plantage)', () => {
  const run = (seed) => {
    let s = newGame({ mode: 'team', level: 3, humanRole: 'analyste' });
    const rng = makeRng(seed);
    let turns = 0;
    while (winner(s) === null && turns < 120) {
      s = startTurn(s).state;
      if (winner(s) !== null) break;
      const cur = currentFighter(s);
      const mv = chooseMove(s, cur, 'normal', rng);
      s = applyMove(s, mv).state;
      s = advance(s);
      turns++;
    }
    return { turns, w: winner(s) };
  };
  const t0 = Date.now();
  const a = run(7), b = run(7);
  console.log('3v3 normal :', a, `en ${Date.now() - t0} ms pour 2 parties`);
  assert.deepEqual(a, b); // déterminisme
});
