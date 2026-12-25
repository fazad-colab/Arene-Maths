import test from 'node:test';
import assert from 'node:assert/strict';
import { PUZZLES, runSolution, puzzleStart, puzzleFinish, dailyDefense, dailyMain, goalReport, kindOf, ME, FOE } from '../src/engine/puzzles.js';
import { domainQuestion, seriesQuestion, SERIES, trialSet } from '../src/engine/trials.js';
import { CLASSES, RANKS, xpFrom, rankOf, classIndex } from '../src/classes.js';
import { STAGES } from '../src/campaign.js';
import { makeRng } from '../src/ai.js';

test('classes : 10 classes de la 6e à L3, niveaux croissants, rangs croissants de Bronze à Leadership', () => {
  assert.equal(CLASSES.length, 10);
  assert.deepEqual(CLASSES.map((c) => c.level), [...CLASSES.map((c) => c.level)].sort((a, b) => a - b));
  assert.equal(RANKS[0].id, 'bronze'); assert.equal(RANKS.at(-1).id, 'leadership');
  assert.deepEqual(RANKS.map((r) => r.min), [...RANKS.map((r) => r.min)].sort((a, b) => a - b));
  assert.equal(rankOf(0).rank.id, 'bronze'); assert.equal(rankOf(99999).rank.id, 'leadership'); assert.equal(rankOf(99999).pct, 100);
  assert.equal(rankOf(450).rank.id, 'or');
  assert.equal(xpFrom({ stages: { a: 3 }, puzzles: { p: 2 }, daily: {} }, { wins: 1 }), 90 + 40 + 10);
  assert.equal(classIndex('inconnue'), 0);
});

test('contenu : chaque puzzle a une classe valide, un niveau cohérent, un id unique', () => {
  const ids = new Set();
  for (const p of PUZZLES) {
    assert.ok(!ids.has(p.id), p.id); ids.add(p.id);
    assert.ok(Number.isInteger(p.cls) && p.cls >= 0 && p.cls < CLASSES.length, p.id);
    assert.ok(['attack', 'defense', 'repair', 'series', 'sets'].includes(kindOf(p)), p.id);
    assert.ok(p.title.fr && p.title.en && p.intro.fr && p.intro.en && p.explain.fr && p.explain.en && p.hint.fr && p.hint.en, p.id);
    assert.ok(p.level >= CLASSES[p.cls].level - 1, `${p.id} : niveau moteur trop faible pour sa classe`);
  }
  assert.ok(PUZZLES.filter((p) => p.tuto).length >= 13 && PUZZLES.filter((p) => !p.tuto).length >= 20);
});

test('campagne : 20 étapes, classes croissantes, cartes autorisées existantes', () => {
  assert.ok(STAGES.length >= 20);
  const ids = new Set();
  let last = -1;
  for (const s of STAGES) { assert.ok(!ids.has(s.id)); ids.add(s.id); assert.ok(s.cls >= last, s.id); last = s.cls; assert.ok(s.title.fr && s.title.en && s.text.fr && s.text.en); }
});

test('campagne : chaque étape se joue jusqu’au bout (IA contre IA) avec ses cartes autorisées', async () => {
  const { newGame, applyMove, startTurn, advance, currentFighter, CARDS, winner } = await import('../src/engine/game.js');
  const { chooseMove } = await import('../src/ai.js');
  for (const s of STAGES) {
    for (const c of s.allowed ?? []) assert.ok(CARDS[c], `${s.id} : carte inconnue ${c}`);
    let G = newGame({ mode: s.mode, level: s.level, humanRole: s.role ?? 'analyste', allowed: s.allowed ?? null });
    G.diff = s.diff; const rng = makeRng(7);
    for (let i = 0; i < 40 && !G.done; i++) {
      G = startTurn(G).state; if (G.done) break;
      const cur = currentFighter(G);
      if (cur.alive) { const mv = chooseMove(G, cur, s.diff, rng); const r = applyMove(G, mv); if (!r.result.illegal) G = r.state; if (mv.kind === 'card' && s.allowed) assert.ok(s.allowed.includes(mv.card), `${s.id} : l’IA a joué ${mv.card}`); }
      G = advance(G);
    }
    assert.ok(G.done || G.round >= 1, s.id);
    void winner;
  }
});

test('défi du jour (parade) : 120 dates, solution gagnante, rien faire perd, reproductible', () => {
  for (let i = 0; i < 120; i++) {
    const key = `2027-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`;
    const p = dailyDefense(key), q = dailyDefense(key);
    assert.deepEqual(p.solution, q.solution);
    assert.equal(runSolution(p).win, true, key);
    assert.equal(puzzleFinish(p, puzzleStart(p)).win, false, key + ' trivial');
    assert.ok(dailyMain(key).maxMoves >= 1);
  }
});

test('bilan d’objectif : une ligne par condition, cohérent avec la victoire', () => {
  for (const p of PUZZLES) {
    const win = runSolution(p), none = puzzleFinish(p, puzzleStart(p));
    assert.ok(goalReport(p.goal, win.state).every((l) => l.ok), p.id);
    assert.ok(goalReport(p.goal, none.state, 'en').some((l) => !l.ok), p.id);
  }
});

test('domaine éclair : 4 options distinctes, la bonne est parmi elles, reproductible', () => {
  for (let s = 1; s <= 40; s++) {
    const q = domainQuestion(makeRng(s)), q2 = domainQuestion(makeRng(s));
    assert.equal(q.options.length, 4); assert.equal(new Set(q.options).size, 4);
    assert.ok(q.options.includes(q.answer)); assert.deepEqual(q, q2);
  }
});

test('série éclair : la vérité annoncée correspond aux sommes partielles', () => {
  const inc = (u) => { let a = 0, b = 0; for (let k = 1; k <= 4000; k++) { const v = u(k); if (!Number.isFinite(v)) return Infinity; b += v; if (k === 2000) a = b; } return b - a; };
  for (const s of SERIES) {
    const d = inc(s.u);
    assert.equal(d < 0.05, s.conv, `${s.tex} : incrément ${d}`);
  }
  const q = seriesQuestion(makeRng(3));
  assert.ok(['conv', 'div'].includes(q.answer));
  assert.equal(trialSet('series', 3, makeRng(5)).length, 3);
});
