import test from 'node:test';
import assert from 'node:assert/strict';
import { puzzleStart, puzzleMove } from '../src/engine/puzzles.js';
import { byId } from '../src/engine/game.js';
test('dériver à répétition ne fait pas exploser l’expression', () => {
  let st = puzzleStart({ level: 1 }); let refused = false;
  const t0 = Date.now();
  for (let i = 0; i < 60; i++) { const r = puzzleMove(st, { card: 'deriv', on: 'foe' }); if (r.result.illegal) { refused = true; break; } st = r.state; st = puzzleMove(st, { card: 'sq', on: 'foe' }).state; }
  assert.ok(Date.now() - t0 < 5000);
  assert.ok(refused || byId(st, 't1p0'));
});
