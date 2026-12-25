import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/engine/parser.js';
import { ev, X, toText } from '../src/engine/ast.js';
import { holes } from '../src/engine/intervals.js';
import { analyze } from '../src/engine/props.js';
import { integrate } from '../src/engine/calculus.js';
import { newGame, applyMove, startTurn, byId, pvF, availableCards, classViolation, RUPTURE_PV } from '../src/engine/game.js';
import { chooseMove, makeRng, enumerateMoves } from '../src/ai.js';

const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);
const fresh = (level = 3, extra = {}) => newGame({ mode: 'solo', level, humanRole: 'analyste', ...extra });
const give = (s, id, e = 10) => { byId(s, id).energy = e; return s; };
const play = (s, actor, target, card, param) => applyMove(give(s, actor), { kind: 'card', card, param, actor, target });

test('primitives : F′ = g numériquement', () => {
  for (const [src, x] of [['x^2', 1.3], ['3x+2', 1.3], ['e^(2x)', .4], ['sin(3x)', .7], ['1/(x+2)', 1.3], ['(x+1)^3', 1.3], ['sqrt(x+1)', 1.3], ['ln(x)', 1.3], ['abs(x)', -1.3]]) {
    const g = parse(src), F = integrate(g), h = 1e-5;
    const d = (ev(F, [x + h, 0])[0] - ev(F, [x - h, 0])[0]) / (2 * h);
    near(d, ev(g, [x, 0])[0], 1e-6);
  }
  assert.equal(integrate(parse('x*exp(x)')), null);
});

test('∫ : primitive de |x|, x·|x|/2, sans perte de PV', () => {
  let s = play(fresh(), 't1p0', 't1p0', 'abs').state;
  const r = play(s, 't0p0', 't1p0', 'integral');
  assert.ok(r.result.ok);
  const f = byId(r.state, 't1p0');
  near(ev(f.g, [-2, 0])[0], -2); // (1/2)(-2)|-2| = -2
  near(analyze(f).mu, 1, 1e-9);
  near(analyze(f).t.smooth, 0.5, 1e-9); // x|x|/2 est C¹ mais pas C² en 0
  near(pvF(f), 181.25, 1e-6); // impaire, bijective, croissante : seule la régularité d'ordre 2 coûte
});

test('∫ sur un domaine troué : rupture, le lanceur perd 16 PV', () => {
  let s = play(fresh(), 't1p0', 't1p0', 'inv').state; // trou en 0
  assert.deepEqual(holes(byId(s, 't1p0').D), [0]);
  const r = play(s, 't0p0', 't1p0', 'integral');
  assert.equal(r.result.ok, false);
  assert.equal(r.result.rupture, true);
  near(pvF(byId(r.state, 't0p0')), 200 - RUPTURE_PV, 1e-6);
  near(pvF(byId(r.state, 't1p0')), pvF(byId(s, 't1p0')), 1e-6);
});

test('f⁻¹ : ln⁻¹ = exp rend tout le domaine (guérison)', () => {
  let s = play(fresh(), 't0p0', 't1p0', 'ln').state;
  near(pvF(byId(s, 't1p0')), 100, 1e-6);
  const r = play(s, 't1p0', 't1p0', 'finv');
  assert.ok(r.result.ok, r.result.reason);
  const f = byId(r.state, 't1p0');
  near(analyze(f).mu, 1, 1e-9); // l'image de ]0,+∞[ par ln est ℝ
  near(pvF(f), 187.5, 1e-6); // exp n'est ni paire ni impaire
  near(ev(f.g, [1, 0])[0], Math.E, 1e-9);
});

test('f⁻¹ : √ puis inverse = x² sur [0,+∞[ (PV inchangés)', () => {
  let s = play(fresh(), 't0p0', 't1p0', 'sqrt').state;
  const r = play(s, 't1p0', 't1p0', 'finv');
  assert.ok(r.result.ok);
  const f = byId(r.state, 't1p0');
  near(analyze(f).mu, 0.5, 1e-9);
  near(pvF(f), 100, 1e-6);
  near(ev(f.g, [3, 0])[0], 9, 1e-9);
});

test('f⁻¹ : x² sur ℝ n’est pas injective → rupture ; dans ℂ → rupture', () => {
  let s = play(fresh(), 't1p0', 't1p0', 'sq').state;
  const r = play(s, 't1p0', 't1p0', 'finv');
  assert.equal(r.result.rupture, true);
  assert.ok(pvF(byId(r.state, 't1p0')) < pvF(byId(s, 't1p0')) - 10);
  let c = play(fresh(), 't1p0', 't1p0', 'deployC').state;
  assert.equal(play(c, 't1p0', 't1p0', 'finv').result.rupture, true);
});

test('bouclier ℚ : √ et ln sont expulsés ; 1/x passe ; ℤ bloque la division', () => {
  let s = play(fresh(), 't1p0', 't1p0', 'shield', 2).state;
  assert.equal(byId(s, 't1p0').S, 'Q');
  let r = play(s, 't0p0', 't1p0', 'sqrt');
  assert.equal(r.result.blocked, true);
  near(pvF(byId(r.state, 't1p0')), 200, 1e-9);
  r = play(s, 't0p0', 't1p0', 'ln');
  assert.equal(r.result.blocked, true);
  r = play(s, 't0p0', 't1p0', 'inv');
  assert.ok(!r.result.blocked);
  assert.deepEqual(holes(byId(r.state, 't1p0').D), [0]);
  let z = play(fresh(), 't1p0', 't1p0', 'shield', 1).state;
  assert.equal(play(z, 't0p0', 't1p0', 'inv').result.blocked, true);
  // prison : le combattant ne peut plus se jouer √ à lui-même
  assert.equal(play(s, 't1p0', 't1p0', 'sqrt').result.blocked, true);
});

test('bouclier ℤ : ∫ x donne x²/2 → expulsé ; sortie par Déployer ℝ', () => {
  let s = play(fresh(), 't1p0', 't1p0', 'shield', 1).state;
  const r = play(s, 't0p0', 't1p0', 'integral');
  assert.equal(r.result.blocked, true);
  s = play(s, 't1p0', 't1p0', 'deployR').state;
  assert.equal(byId(s, 't1p0').S, 'R');
  assert.equal(play(s, 't0p0', 't1p0', 'sqrt').result.blocked, undefined);
});

test('bouclier : rupture si la forme est déjà hors de l’ensemble', () => {
  let s = play(fresh(), 't0p0', 't1p0', 'sqrt').state; // g = √x
  const r = play(s, 't1p0', 't1p0', 'shield', 2);
  assert.equal(r.result.rupture, true);
  assert.equal(byId(r.state, 't1p0').S, 'R');
  assert.match(classViolation(parse('sqrt(x)'), 'Q'), /√/);
  assert.match(classViolation(parse('x-1'), 'N'), /ℕ|nombre/);
});

test('séries entières : rayon ρ = 1 → ]−1,1[ (μ = 1/2) ; ρ = 0.5 → μ = (2/π)·arctan(0.5)', () => {
  let r = play(fresh(), 't0p0', 't1p0', 'powgeo', 1);
  near(analyze(byId(r.state, 't1p0')).mu, 0.5, 1e-9);
  r = play(fresh(), 't0p0', 't1p0', 'powgeo', 0.5);
  near(analyze(byId(r.state, 't1p0')).mu, (2 / Math.PI) * Math.atan(0.5), 1e-9);
  near(ev(byId(r.state, 't1p0').g, [0.25, 0])[0], 2, 1e-9); // 1/(1−0.25/0.5)
});

test('série entière log : bord −ρ inclus, +ρ exclu', () => {
  const r = play(fresh(), 't0p0', 't1p0', 'powlog', 1);
  const D = byId(r.state, 't1p0').D;
  assert.equal(D.length, 1);
  assert.equal(D[0].loC, true);
  assert.equal(D[0].hiC, false);
  near(D[0].lo, -1, 1e-6); near(D[0].hi, 1, 1e-6);
});

test('critères : d’Alembert tranche la géométrique, pas Riemann ; intégrale tranche Riemann', () => {
  let s = play(fresh(), 't0p0', 't1p0', 'series_geo', 0.8).state;
  s = play(s, 't0p0', 't1p0', 'series_p', 1).state;
  const t = byId(s, 't1p0');
  let r = play(s, 't1p0', 't1p0', 'dalembert');
  const se = byId(r.state, 't1p0').series;
  assert.equal(se[0].cert, 'conv');
  assert.equal(se[1].cert, null); // Riemann : ℓ = 1, ne conclut pas
  r = play(r.state, 't1p0', 't1p0', 'intcomp');
  assert.equal(byId(r.state, 't1p0').series[1].cert, 'div');
  void t;
});

test('critère : série convergente certifiée = dégâts moitié moindres', () => {
  const base = play(fresh(), 't0p0', 't1p0', 'series_geo', 0.8).state;
  const cert = play(base, 't1p0', 't1p0', 'dalembert').state;
  const go = (st) => { let x = { ...st, turnIdx: st.order.indexOf('t1p0') }; for (let i = 0; i < 6; i++) x = startTurn(x).state; return pvF(byId(x, 't1p0')); };
  const lossA = 200 - go(base), lossB = 200 - go(cert);
  near(lossB, lossA / 2, 0.01);
});

test('critère sur un adversaire : refusé ; sans série : sans effet', () => {
  const s = fresh();
  assert.equal(play(s, 't0p0', 't1p0', 'dalembert').result.ok, false);
  assert.equal(play(s, 't0p0', 't0p0', 'dalembert').result.ok, true);
});

test('cartes autorisées / expression libre désactivée (mode enseignant)', () => {
  const s = fresh(3, { allowed: ['sq', 'sqrt'], noExpr: true });
  assert.deepEqual(availableCards(3, s.allowed), ['sq', 'sqrt']);
  assert.equal(play(s, 't0p0', 't1p0', 'ln').result.illegal, true);
  assert.equal(play(s, 't0p0', 't1p0', 'sqrt').result.ok, true);
  assert.equal(applyMove(give(s, 't0p0'), { kind: 'expr', src: 'x+1', actor: 't0p0', target: 't1p0' }).result.illegal, true);
  const ids = new Set(enumerateMoves(s, byId(s, 't1p0')).filter((m) => m.kind === 'card').map((m) => m.card));
  assert.ok([...ids].every((i) => ['sq', 'sqrt'].includes(i)));
});

test('IA : choisit un coup légal avec toutes les cartes (niveau L2)', () => {
  const s = fresh(3);
  for (const d of ['facile', 'normal', 'difficile']) {
    const mv = chooseMove(s, byId(s, 't1p0'), d, makeRng(5));
    assert.ok(!applyMove(s, mv).result.illegal, JSON.stringify(mv));
  }
});
