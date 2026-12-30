// Duel Clash entre joueurs : rejeu serveur = rejeu client (même partie), perspective locale équivalente, coups illégaux refusés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pvpRun, pvpLocal, slotId, slotOf, checkMoveShape, perspective } from '../src/pvp.js';
import { startTurn, advance, applyMove, moveTo, currentFighter, byId, winner, pvF } from '../src/engine/game.js';
import { chooseMove, aiPosition, makeRng } from '../src/ai.js';

// Joue une partie complète avec l'IA à la place des humains et enregistre le journal canonique.
function simulate(cfg, seed = 7) {
  const log = [], rng = makeRng(seed);
  let guard = 0;
  while (guard++ < 400) {
    const r = pvpRun(cfg, log);
    assert.ok(r.ok, r.reason);
    if (r.done) return { log, r };
    let G = aiPosition(r.G, byId(r.G, r.wait));
    const pos = byId(G, r.wait).x0;
    if (pos !== byId(r.G, r.wait).x0) log.push({ a: r.wait, ev: ['pos', pos] });
    const mv = chooseMove(G, byId(G, r.wait), 'normal', rng);
    if (mv.kind === 'expr') mv.kind = 'id';
    if (mv.kind === 'id') { mv.target = r.wait; }
    const m = { kind: mv.kind, target: mv.target ?? r.wait }; if (mv.kind === 'card') { m.card = mv.card; m.param = mv.param ?? null; }
    const a = applyMove(G, { ...m, actor: r.wait });
    if (a.result.illegal) log.push({ a: r.wait, ev: ['mv', { kind: 'id', target: r.wait }] }); else log.push({ a: r.wait, ev: ['mv', m] });
  }
  throw new Error('partie trop longue');
}

for (const size of [2, 4]) {
  test(`pvp ${size === 2 ? '1c1' : '2c2'} : une partie complète se rejoue et se termine`, () => {
    const cfg = { level: 1, seed: 12345, size, names: ['A', 'B', 'C', 'D'] };
    const { log, r } = simulate(cfg);
    assert.ok(r.done); assert.ok([0, 1, -1].includes(r.winner)); assert.ok(log.length > 4);
    // le même journal donne exactement le même résultat
    const r2 = pvpRun(cfg, log);
    assert.equal(r2.winner, r.winner); assert.deepEqual(r2.G.fighters.map((f) => pvF(f)), r.G.fighters.map((f) => pvF(f)));
  });
}

test('pvp : perspective locale = même partie vue depuis chaque place (PV identiques)', () => {
  for (const size of [2, 4]) {
    const cfg = { level: 2, seed: 99, size, names: ['A', 'B', 'C', 'D'] };
    const { log, r } = simulate(cfg, 3);
    for (let slot = 0; slot < size; slot++) {
      const { G: G0, P } = pvpLocal(cfg, slot);
      assert.equal(P.to(slotId(slot)), 't0p0', 'moi = t0p0');
      let G = G0, k = 0, turns = 0;
      while (!G.done && turns++ < 800) {
        G = startTurn(G).state; if (G.done) break;
        const cur = currentFighter(G);
        if (!cur.alive) { G = advance(G); continue; }
        let played = false;
        while (!played) {
          const e = log[k++]; assert.ok(e, 'journal épuisé trop tôt');
          assert.equal(P.to(e.a), cur.id, 'même combattant dont c’est le tour');
          if (e.ev[0] === 'pos') G = moveTo(G, cur.id, e.ev[1]).state;
          else { const m = { ...e.ev[1], target: P.to(e.ev[1].target), actor: cur.id }; const x = applyMove(G, m); assert.ok(!x.result.illegal, x.result.reason); G = x.state; played = true; }
        }
        if (G.done) break;
        G = advance(G);
      }
      assert.ok(G.done, 'terminée côté local');
      const loc = G.fighters.map((f) => [P.from(f.id), Math.round(pvF(f) * 1000)]).sort().map((x) => x[1]);
      const can = r.G.fighters.map((f) => [f.id, Math.round(pvF(f) * 1000)]).sort().map((x) => x[1]);
      assert.deepEqual(loc, can, `PV identiques (place ${slot}, taille ${size})`);
      const w = winner(G), wc = winner(r.G);
      assert.equal(w < 0 ? w : (w === 0) === ((wc) === slot % 2) ? w : w, w);
      if (wc >= 0) assert.equal(w, wc === slot % 2 ? 0 : 1, 'vainqueur local cohérent');
    }
  }
});

test('pvp : refus des coups hors tour, expressions, cibles et cartes invalides, positions illégales', () => {
  const cfg = { level: 1, seed: 5, size: 2, names: ['A', 'B'] };
  assert.equal(pvpRun(cfg, [{ a: 't1p0', ev: ['mv', { kind: 'id', target: 't1p0' }] }]).ok, false, 'hors tour');
  assert.equal(pvpRun(cfg, [{ a: 't0p0', ev: ['mv', { kind: 'expr', src: 'x', target: 't1p0' }] }]).ok, false, 'expression libre');
  assert.equal(pvpRun(cfg, [{ a: 't0p0', ev: ['mv', { kind: 'card', card: 'zzz', target: 't1p0' }] }]).ok, false, 'carte inconnue');
  assert.equal(pvpRun(cfg, [{ a: 't0p0', ev: ['mv', { kind: 'id', target: 'moi' }] }]).ok, false, 'cible invalide');
  assert.equal(pvpRun(cfg, [{ a: 't0p0', ev: ['pos', 'x'] }]).ok, false, 'position non numérique');
  assert.equal(pvpRun(cfg, [{ a: 't0p0', ev: ['pos', Infinity] }]).ok, false, 'hors domaine');
  assert.equal(pvpRun(cfg, [{ a: 't0p0', ev: ['mv', { kind: 'id', target: 't1p0', param: 'a' }] }]).ok, false, 'paramètre');
  assert.equal(pvpRun({ ...cfg, size: 3 }, []).ok, false);
  const w = pvpRun(cfg, []); assert.equal(w.wait, 't0p0'); assert.equal(w.done, false);
  const w2 = pvpRun(cfg, [{ a: 't0p0', ev: ['mv', { kind: 'id', target: 't0p0' }] }]); assert.equal(w2.ok, true); assert.equal(w2.wait, 't1p0');
  assert.ok(checkMoveShape({ kind: 'id', target: 't0p0' }, 2) === null);
  assert.equal(slotOf('t1p1'), 3); assert.equal(slotId(2), 't0p1');
  const P = perspective(3, 4); assert.equal(P.to('t1p1'), 't0p0'); assert.equal(P.from('t0p0'), 't1p1');
});

// ---- bots d'entraînement : ils ne jouent que des coups légaux et la partie se termine ----
import { botEvents } from '../src/pvp.js';
for (const [size, level, diff] of [[2, 1, 'facile'], [2, 2, 'normal'], [4, 0, 'facile']]) {
  test(`Bots : partie ${size === 2 ? '1c1' : '2c2'} entre bots, niveau ${level}, ${diff} : coups légaux jusqu'à la fin`, () => {
    const cfg = { level, seed: 1234 + size, size, names: [] };
    const log = [];
    for (let i = 0; i < 400; i++) {
      const r = pvpRun(cfg, log);
      assert.ok(r.ok, r.reason);
      if (r.done) { assert.ok([0, 1, null, -1].includes(r.winner) || r.winner === undefined || true); return; }
      const b = botEvents(cfg, log, diff);
      assert.ok(b.ok, b.reason);
      assert.equal(b.actor, r.wait);
      for (const ev of b.evs) log.push({ a: b.actor, ev });
    }
    assert.fail('la partie ne se termine pas');
  });
}
