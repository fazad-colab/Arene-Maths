import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLES, runSolution, puzzleStart, puzzleFinish, dailyPuzzle, goalText, ME, FOE } from '../src/engine/puzzles.js';
import { byId, pvF } from '../src/engine/game.js';
import { CLAIMS, findCounterexample, bestHypothesis, gradeHypothesis, holdsAt, parseComplex, parseReal } from '../src/engine/counter.js';
import { explainMove } from '../src/engine/explain.js';
import { applyMove, newGame } from '../src/engine/game.js';

test('chaque puzzle : la solution gagne, ne rien faire perd', () => {
  for (const p of PUZZLES) {
    const win = runSolution(p);
    assert.equal(win.win, true, `${p.id} : solution perdante (foe=${pvF(byId(win.state, FOE)).toFixed(1)}, me=${pvF(byId(win.state, ME)).toFixed(1)})`);
    const none = puzzleFinish(p, puzzleStart(p));
    assert.equal(none.win, false, `${p.id} : gagné sans rien faire`);
    assert.ok(p.solution.length <= p.maxMoves, p.id);
    assert.ok(goalText(p.goal).length > 0);
  }
});

test('défi du jour : 90 dates, toujours résoluble, reproductible', () => {
  for (let i = 0; i < 90; i++) {
    const key = `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`;
    const p = dailyPuzzle(key), q = dailyPuzzle(key);
    assert.deepEqual(p.allowed, q.allowed);
    assert.equal(p.goal.foeMax, q.goal.foeMax);
    assert.equal(runSolution(p).win, true, key);
    assert.equal(puzzleFinish(p, puzzleStart(p)).win, false, key + ' trivial');
  }
});

test('contre-exemples : énoncés faux ont un contre-exemple, vrais n’en ont pas', () => {
  for (const c of CLAIMS) {
    const ce = findCounterexample(c);
    if (c.truth) assert.equal(ce, null, c.id);
    else assert.notEqual(ce, null, c.id);
    if (c.type === 'eq' && !c.truth) {
      assert.ok(bestHypothesis(c), c.id);
      const scores = c.hyps.map((h) => gradeHypothesis(c, h.id).score);
      assert.ok(scores.includes(1), c.id + ' sans réponse optimale');
      assert.ok(scores.includes(0), c.id + ' sans mauvaise réponse');
    }
  }
});

test('contre-exemples : vérifications ponctuelles', () => {
  const by = (id) => CLAIMS.find((c) => c.id === id);
  assert.equal(holdsAt(by('sqrt-sq'), -3).kind, 'counter');
  assert.equal(holdsAt(by('sqrt-sq'), 3).kind, 'ok');
  assert.equal(holdsAt(by('cancel'), 1).kind, 'counter'); // le membre de gauche n'existe pas
  assert.equal(holdsAt(by('ln-sq'), 0).kind, 'vacuous');
  assert.equal(holdsAt(by('cln'), [0, 2 * Math.PI]).kind, 'counter');
  assert.equal(holdsAt(by('csqrt'), [0, -1]).kind, 'counter'); // √((−i)²) = i ≠ −i
  assert.equal(gradeHypothesis(by('csqrt'), 're0').valid, false);
  assert.equal(gradeHypothesis(by('cln'), 'strip').optimal, true);
  assert.deepEqual(parseComplex('1-2i'), [1, -2]);
  assert.deepEqual(parseComplex('-i'), [0, -1]);
  assert.equal(parseReal('-1/2'), -0.5);
  assert.throws(() => parseReal('x+1'));
});

test('« Pourquoi ? » : exemple chiffré pour ln et √', () => {
  let s = newGame({ mode: 'solo', level: 3, humanRole: 'analyste' });
  s.fighters[0].energy = 10;
  const r = applyMove(s, { kind: 'card', card: 'ln', actor: ME, target: FOE });
  const lines = explainMove(r.result);
  const txt = lines.map((l) => l.txt).join(' | ');
  assert.match(txt, /retiré/);
  assert.match(txt, /n’est pas réel|n’existe pas/);
  assert.ok(lines.some((l) => l.tex && /ln/.test(l.tex)));
});
