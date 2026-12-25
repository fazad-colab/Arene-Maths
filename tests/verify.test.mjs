// Rejeu et vérification des parties : le cœur de l'anti-triche du Robot Chérif.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newBattle, start, input, tick, recStart, solve, targetOf, ctxFor, heroSkills, countIn, DT, SKILLS, registerCustom } from '../src/battle/engine.js';
import { verifyBattle, verifyClash, clashOpts, battlePoints, clashPoints } from '../src/verify.js';
import { newGame, startTurn, advance, applyMove, currentFighter, byId, winner, pvF, moveTo } from '../src/engine/game.js';
import { chooseMove, aiPosition, makeRng } from '../src/ai.js';
import { forgeChain } from '../src/sheriff.js';

function playBattle(ci, seed, { weapons = [], jitter = true } = {}) {
  const ids = weapons.map((w) => registerCustom(w));
  const st = newBattle({ ci, seed, custom: ids }); start(st); recStart(st);
  st.rec.custom = weapons.map((w) => ({ id: w.id, name: w.name, steps: w.steps, ci: w.ci, cost: w.cost, cd: w.cd }));
  let n = 0;
  while (!st.over && st.tick < 60 * 60 * 6) {
    if (st.tick % 17 === 0) {
      const e = targetOf(st);
      if (e) { const p = solve(e.val, heroSkills(st), ctxFor(st, e), 5, 4000); if (p && p.length) input(st, ['c', p[0], null]); }
      const near = st.enemies.filter((x) => (x.zone ?? st.hz) === st.hz).sort((a, b) => Math.hypot(a.x - st.hx, a.y - st.hy) - Math.hypot(b.x - st.hx, b.y - st.hy))[0];
      if (near) { const dx = near.x - st.hx, dy = near.y - st.hy, d = Math.hypot(dx, dy) || 1; input(st, ['m', d > 20 ? dx / d : 0, d > 20 ? dy / d : 0]); input(st, ['a', Math.atan2(dy, dx), 1, 1]); }
      if (jitter && n++ % 3 === 0) input(st, ['n']);
      if (!near) { const z = [0, 1, 2, 3, 4].find((k) => k !== st.hz && countIn(st, k) > 0); if (z !== undefined) input(st, ['p', z]); }
    }
    tick(st);
  }
  for (const w of weapons) delete SKILLS[w.id];
  st.rec.ticks = st.tick; st.rec.claim = { over: st.over, score: st.score, kills: st.kills, base: Math.round(st.base * 100) / 100 };
  return st;
}
const clone = (o) => JSON.parse(JSON.stringify(o));

test('Battle : une partie honnête est acceptée après rejeu (plusieurs classes)', () => {
  for (const [ci, seed] of [[0, 5], [2, 99], [5, 1234]]) {
    const st = playBattle(ci, seed);
    const v = verifyBattle(clone(st.rec));
    assert.deepEqual(v.reasons, [], `classe ${ci}`);
    assert.equal(v.ok, true);
    assert.equal(v.result.score, st.score);
  }
});
test('Battle : le rejeu est identique même après une autre partie entre-temps', () => {
  const a = playBattle(1, 42), b = playBattle(1, 42);
  assert.equal(a.score, b.score); assert.deepEqual(a.rec.ev, b.rec.ev);
  playBattle(4, 7);
  assert.equal(verifyBattle(clone(a.rec)).ok, true);
});
test('Battle : un score annoncé trop beau est rejeté', () => {
  const st = playBattle(2, 17), rec = clone(st.rec);
  rec.claim.score += 500;
  const v = verifyBattle(rec);
  assert.equal(v.ok, false); assert.match(v.reasons.join(' '), /rejeu/);
});
test('Battle : supprimer ou ajouter une entrée change le résultat → rejeté', () => {
  const st = playBattle(3, 21), rec = clone(st.rec);
  const i = rec.ev.findIndex((e) => e[1] === 'c');
  const r2 = clone(rec); r2.ev.splice(i, 1);
  assert.equal(verifyBattle(r2).ok, false);
  const r3 = clone(rec); r3.seed += 1;
  assert.equal(verifyBattle(r3).ok, false);
});
test('Battle : entrées malformées, hors du temps ou inconnues sont rejetées', () => {
  const st = playBattle(0, 3), base = clone(st.rec);
  const bad = (f) => { const r = clone(base); f(r); return verifyBattle(r); };
  assert.equal(bad((r) => r.ev.push([r.ticks + 5, 'c', 'inc', null])).ok, false);
  assert.equal(bad((r) => r.ev.push([0, 'zz'])).ok, false);
  assert.equal(bad((r) => { r.ev.push([r.ticks, 'c', 'skill_qui_nexiste_pas', null]); }).ok, false);
  assert.equal(bad((r) => { r.ev.push([r.ticks, 'm', 9, 0]); }).ok, false);
  assert.equal(bad((r) => { r.ticks = 10 ** 9; }).ok, false);
  assert.equal(bad((r) => { r.ci = 77; }).ok, false);
  assert.equal(bad((r) => { r.role = 'alg'; }).ok, false);
});
test('Battle : chaîne forgée — coût recalculé, falsification détectée', () => {
  const f = forgeChain('Duo', ['abs', 'sqrt'], 4);
  assert.ok(f.ok);
  const st = playBattle(4, 8, { weapons: [f.weapon] });
  assert.equal(verifyBattle(clone(st.rec)).ok, true);
  const rec = clone(st.rec); rec.custom[0].cost = 0;
  const v = verifyBattle(rec); assert.equal(v.ok, false); assert.match(v.reasons.join(' '), /falsifié/);
  const rec2 = clone(st.rec); rec2.custom[0].steps = ['zero'];
  assert.equal(verifyBattle(rec2).ok, false);
  assert.equal(SKILLS[f.weapon.id], undefined, 'les armes sont désenregistrées après vérification');
});
test('Battle : un certificat serveur manquant est rejeté', () => {
  const f = forgeChain('Duo', ['abs', 'sqrt'], 4);
  const st = playBattle(4, 9, { weapons: [f.weapon] });
  assert.equal(verifyBattle(clone(st.rec), { certOk: () => false }).ok, false);
  assert.equal(verifyBattle(clone(st.rec), { certOk: () => true }).ok, true);
});
test('Battle : le comportement « métronome » est signalé', () => {
  const st = playBattle(2, 17), rec = clone(st.rec);
  rec.ev = rec.ev.filter((e) => e[1] !== 'c');
  for (let i = 0; i < 40; i++) rec.ev.push([100 + i * 30, 'c', 'abs', null]);
  rec.ev.sort((a, b) => a[0] - b[0]);
  const v = verifyBattle(rec);
  assert.ok(v.flags.some((f) => f.code === 'metronome'));
});

// ---- Clash ----
function playClash({ level = 2, diff = 'normal', seed = 7, weapons = [] } = {}) {
  const rec = { v: 1, kind: 'clash', level, seed, diff, weapons, ev: [], claim: null };
  let G = newGame(clashOpts(rec)); const rng = makeRng(seed), HUMAN = 't0p0';
  let guard = 0;
  while (!G.done && guard++ < 400) {
    G = startTurn(G).state; if (G.done) break;
    const cur = currentFighter(G);
    if (!cur.alive) { G = advance(G); continue; }
    if (cur.id === HUMAN) {
      // le « joueur » est l'IA difficile, qui joue avec son propre générateur (le serveur ne le recalcule pas)
      const g2 = aiPosition(G, cur); if (g2.fighters[0].x0 !== G.fighters[0].x0) { rec.ev.push(['pos', byId(g2, HUMAN).x0]); G = g2; }
      const mv = chooseMove(G, cur, 'facile', makeRng(guard * 31 + 1));
      const r = applyMove(G, mv);
      if (!r.result.illegal) { rec.ev.push(['mv', { kind: mv.kind, card: mv.card, param: mv.param, src: mv.src, extra: mv.extra, target: mv.target, name: mv.name ?? null }, 1500 + (guard % 7) * 311]); G = r.state; }
      else { const id = { kind: 'id', actor: HUMAN, target: HUMAN }; rec.ev.push(['mv', { kind: 'id', target: HUMAN }, 2000 + guard]); G = applyMove(G, id).state; }
    } else {
      G = aiPosition(G, cur);
      const mv = chooseMove(G, cur, diff, rng);
      const r = applyMove(G, mv); if (!r.result.illegal) G = r.state;
    }
    if (G.done) break;
    G = advance(G);
  }
  const me = byId(G, HUMAN);
  rec.claim = { winner: winner(G), rounds: G.round, pv: Math.round(pvF(me) * 10) / 10 };
  return rec;
}
test('Clash classé : une partie honnête est acceptée', () => {
  const rec = playClash({ level: 2, seed: 11 });
  const v = verifyClash(clone(rec));
  assert.deepEqual(v.reasons, []);
  assert.equal(v.ok, true);
});
test('Clash classé : changer un coup ou le vainqueur → rejeté', () => {
  const rec = playClash({ level: 1, seed: 5 });
  const r1 = clone(rec); const i = r1.ev.findIndex((e) => e[0] === 'mv' && e[1].kind === 'card'); if (i >= 0) { r1.ev[i][1] = { kind: 'id', target: 't0p0' }; }
  const r2 = clone(rec); r2.claim.winner = r2.claim.winner === 0 ? 1 : 0;
  assert.equal(verifyClash(r2).ok, false);
  // la graine, elle, est contrôlée par le serveur (jeton signé) : voir tests/server.test.mjs
  if (i >= 0) assert.equal(verifyClash(r1).ok, false);
});
test('Clash classé : une expression libre est refusée, une arme certifiée est acceptée', () => {
  const rec = playClash({ level: 2, seed: 3 });
  const bad = clone(rec); const j = bad.ev.findIndex((e) => e[0] === 'mv'); bad.ev[j][1] = { kind: 'expr', src: 'sqrt(x)', target: 't1p0' };
  const v = verifyClash(bad); assert.equal(v.ok, false); assert.match(v.reasons.join(' '), /certifi/);
  const rec2 = playClash({ level: 2, seed: 3, weapons: [{ src: 'abs(x)', name: 'Abs' }] });
  assert.equal(verifyClash(clone(rec2)).ok, true);
});
test('Clash classé : enregistrement incomplet ou avec coups en trop → rejeté', () => {
  const rec = playClash({ level: 1, seed: 9 });
  const a = clone(rec); a.ev.pop();
  const b = clone(rec); b.ev.push(['mv', { kind: 'id', target: 't0p0' }, 1000]);
  assert.equal(verifyClash(a).ok, false);
  assert.equal(verifyClash(b).ok, false);
});
test('Points du classement : formules déterministes', () => {
  assert.equal(battlePoints({ over: 'win', score: 1000, stars: 3 }), 1300);
  assert.equal(battlePoints({ over: 'lose', score: 1000, stars: 0 }), 250);
  assert.equal(clashPoints({ winner: 1, pv: 100, level: 3, diff: 'normal' }), 0);
  assert.equal(clashPoints({ winner: 0, pv: 100, level: 2, diff: 'difficile' }), 200 + 100 + 80 + 100);
});
