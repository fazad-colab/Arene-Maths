import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/engine/parser.js';
import { ev, toLatex } from '../src/engine/ast.js';
import { holes } from '../src/engine/intervals.js';
import { analyze, lossBreakdown, totalWeight, MAX_PV } from '../src/engine/props.js';
import { limitAt, repairLimit } from '../src/engine/limits.js';
import { newGame, applyMove, byId, pvF, moveTo, startTurn, FALL_PV, RUPTURE_PV } from '../src/engine/game.js';
import { aiPosition } from '../src/ai.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);
const fresh = (level = 3) => newGame({ mode: 'solo', level, humanRole: 'analyste' });
const play = (s, actor, target, card, param) => {
  byId(s, actor).energy = 10;
  return applyMove(s, { kind: 'card', card, param, actor, target });
};
const F = 't1p0', M = 't0p0';

test('jauge unique : 200 PV au départ, poids par niveau', () => {
  assert.equal(MAX_PV, 200);
  near(pvF(byId(fresh(), F)), 200);
  assert.equal(totalWeight(0), 12);
  assert.equal(totalWeight(1), 15);
  assert.equal(totalWeight(2), 16);
});

test('x² perd l’injectivité et la monotonie, pas la parité ; 1/x reste injective mais perd la monotonie', () => {
  let s = play(fresh(), M, F, 'sq').state;
  let a = analyze(byId(s, F));
  near(a.t.inj, 0.5); near(a.t.mono, 0.5); near(a.t.parity, 1);
  s = play(fresh(), M, F, 'inv').state;
  a = analyze(byId(s, F));
  near(a.t.inj, 1); near(a.t.mono, 0.5); near(a.t.cont, 0.5);
});

test('∛(x³) = x garde tout ; √(x²) = |x| perd le signe ; ⁴√(x⁴) = |x|', () => {
  let s = play(play(fresh(), F, F, 'pow3').state, M, F, 'cbrt').state;
  near(pvF(byId(s, F)), 200);
  s = play(play(fresh(), F, F, 'pow4').state, M, F, 'root4').state;
  const f = byId(s, F);
  near(ev(f.g, [-2, 0])[0], 2);
  near(analyze(f).t.inj, 0.5);
});

test('racine paire : coupe ; racine impaire : aucune condition', () => {
  const a = analyze(byId(play(fresh(), M, F, 'cbrt').state, F));
  near(a.mu, 1);
  const b = analyze(byId(play(fresh(), M, F, 'root4').state, F));
  near(b.mu, 0.5);
  near(ev(parse('x^(1/3)'), [-8, 0])[0], -2);
});

test('√ : tangente verticale en 0 (non dérivable), ∛ aussi, mais ∛(x³) dérivable', () => {
  near(analyze(byId(play(fresh(), M, F, 'sqrt').state, F)).t.deriv, 0.5);
  near(analyze(byId(play(fresh(), M, F, 'cbrt').state, F)).t.deriv, 0.5);
  near(analyze(byId(play(play(fresh(), F, F, 'pow3').state, M, F, 'cbrt').state, F)).t.deriv, 1);
});

test('décomposition des pertes : la somme des parts = la perte totale', () => {
  for (const [card, p] of [['ln'], ['inv'], ['sq'], ['sqrt'], ['abs'], ['shift', -1], ['sin']]) {
    const s0 = fresh();
    const r = play(s0, M, F, card, p);
    const parts = r.result.impact.parts;
    const sum = parts.reduce((a, x) => a + x.loss, 0);
    near(sum, r.result.dPV, 0.05);
    near(r.result.impact.a - r.result.impact.b, r.result.dPV, 1e-9);
  }
});

test('limites : sin(x)/x → 1, 1/x sans limite, x·sin(1/x) → 0', () => {
  near(limitAt(parse('sin(x)/x'), 0).v, 1, 1e-3);
  assert.equal(limitAt(parse('1/x'), 0).k, 'none');
  assert.equal(limitAt(parse('1/x^2'), 0).k, 'inf');
  near(limitAt(parse('x*sin(1/x)'), 0).v, 0, 1e-3);
  assert.equal(limitAt(parse('sin(1/x)'), 0).k, 'none');
});

test('réparation : (1/x)·x = 1 puis prolongement ; sinon rupture', () => {
  let s = play(fresh(), M, F, 'inv').state;
  assert.deepEqual(holes(byId(s, F).D), [0]);
  // réparer directement 1/x : pôle, impossible
  let r = play(s, F, F, 'prolong', 0);
  assert.equal(r.result.rupture, true);
  near(pvF(byId(r.state, F)), pvF(byId(s, F)) - RUPTURE_PV);
  // facteur puis prolongement
  s = play(s, F, F, 'factor', 0).state;
  assert.equal(toLatex(byId(s, F).g), '1');
  r = play(s, F, F, 'prolong', 0);
  assert.ok(r.result.ok);
  assert.equal(holes(byId(r.state, F).D).length, 0);
  assert.equal(byId(r.state, F).D.length, 1);
  assert.ok(r.result.dPV < 0); // réparation = soin
  assert.ok(r.result.impact.parts.some((p) => p.key === 'cont' && p.loss < 0));
});

test('méthodes : directe échoue sur 0/0, L’Hôpital réussit ; gendarmes pour x·sin(1/x)', () => {
  const sinc = parse('sin(x)/x');
  assert.equal(repairLimit(sinc, 0, 0).ok, false);
  assert.match(repairLimit(sinc, 0, 0).why, /indéterminée/);
  assert.equal(repairLimit(sinc, 0, 2).ok, true);
  near(repairLimit(sinc, 0, 2).v, 1);
  assert.equal(repairLimit(sinc, 0, 1).ok, false);
  const xs = parse('sin(1/x)*x');
  assert.equal(repairLimit(xs, 0, 0).ok, false);
  assert.equal(repairLimit(xs, 0, 1).ok, true);
  assert.equal(repairLimit(xs, 0, 1).v, 0);
  assert.equal(repairLimit(xs, 0, 2).ok, false);
  assert.equal(repairLimit(parse('1/x'), 0, 2).ok, false);
  const q = parse('(x^2-1)/(x-1)');
  near(repairLimit(q, 1, 2).v, 2);
});

test('chute : x0 retiré de D → −10 PV, remontée par la suite x0 + 1/n', () => {
  let s = fresh();
  s = play(s, M, F, 'shift', -1).state;           // g = x − 1
  assert.equal(byId(s, F).x0, 1);
  const before = pvF(byId(s, F));
  const r = play(s, M, F, 'inv');                  // trou en x = 1 : x0 tombe
  const f = byId(r.state, F);
  assert.equal(f.x0, 2);
  near(f.extras.fall, FALL_PV);
  assert.ok(r.result.proof.some((p) => /tombe/.test(p.txt) && /1\/n/.test(p.txt)));
  assert.ok(pvF(f) < before - FALL_PV + 1e-9);
  assert.ok(r.result.impact.parts.some((p) => p.key === 'fall'));
});

test('chute hors d’un intervalle coupé : rattrapage au point le plus proche', () => {
  let s = fresh();
  s = moveTo(s, F, -2).state;
  const r = play(s, M, F, 'sqrt');
  const f = byId(r.state, F);
  assert.equal(f.x0, 0);
  near(f.extras.fall, FALL_PV);
});

test('déplacement libre : seulement dans D (jamais dans un trou)', () => {
  let s = play(fresh(), M, F, 'inv').state;
  assert.equal(moveTo(s, F, 0).ok, false);
  assert.equal(moveTo(s, F, Infinity).ok, false);
  const m = moveTo(s, F, -3);
  assert.ok(m.ok);
  assert.equal(byId(m.state, F).x0, -3);
  assert.equal(byId(s, F).x0, 1); // état d'origine intact
  const q = play(fresh(), M, F, 'ln').state;
  assert.equal(moveTo(q, F, -1).ok, false);
});

test('IA : se place bien à l’intérieur de D', () => {
  let s = play(fresh(), M, F, 'ln').state;
  const t = aiPosition(s, byId(s, F));
  const f = byId(t, F);
  assert.ok(f.x0 >= 2);
});

test('séries : dégâts plats cumulés, sans toucher au domaine', () => {
  let s = play(fresh(), M, F, 'series_geo', 0.5).state;
  s.turnIdx = s.order.indexOf(F);
  const D0 = JSON.stringify(byId(s, F).D);
  s = startTurn(s).state;
  assert.equal(JSON.stringify(byId(s, F).D), D0);
  near(byId(s, F).extras.series, 12);
  near(pvF(byId(s, F)), 188);
});

test('ℂ : la jauge « valeurs réelles » baisse quand √ sort de ℝ', () => {
  let s = play(fresh(), F, F, 'deployC').state;
  s = play(s, M, F, 'sqrt').state;
  near(analyze(byId(s, F)).t.vals, 0.5, 0.05);
});

test('niveau Collège : seules les propriétés de collège comptent', () => {
  const s = play(fresh(0), M, F, 'sqrt').state;
  const a = analyze(byId(s, F));
  assert.equal(a.t.deriv, undefined);
  near(pvF(byId(s, F)), 100);
});
