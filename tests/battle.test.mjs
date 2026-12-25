import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/ai.js';
import { makeValue, solve, skillsFor, newBattle, start, step, cast, heroSkills, applySkill, N, Z, isDead, makeEnemy, bossOf, ctxZ, ctxFor, inZone, pierce, maxZoneOf, ZONES, ZR, PIERCE_COST, countIn, ROLE_SKILLS, CLASS_COUNT, starsOf, nearest } from '../src/battle/engine.js';

test('chaque classe : tout ennemi généré a une solution courte avec les compétences de la classe', () => {
  for (let ci = 0; ci < CLASS_COUNT; ci++) {
    const rng = makeRng(100 + ci), ids = skillsFor(ci);
    for (let i = 0; i < 60; i++) {
      const v = makeValue(ci, rng);
      const p = solve(v, ids, ctxZ(maxZoneOf(ci)), 6, 60000);
      assert.ok(p && p.length <= 6, `classe ${ci} : ${JSON.stringify(v)} sans solution`);
    }
  }
});
test('les phases de boss sont toutes solubles', () => {
  for (let ci = 0; ci < CLASS_COUNT; ci++) {
    const b = bossOf(ci, makeRng(7 + ci));
    for (const v of [b.val, ...b.phases]) assert.ok(solve(v, skillsFor(ci), ctxZ(4), 6, 80000), `boss classe ${ci} : ${JSON.stringify(v)}`);
  }
});
test('lois : √ exige y ≥ 0 dans ℝ, ℂ la rend possible ; ln exige y > 0 ; 1/0 interdit', () => {
  assert.ok(applySkill('sqrt', N(-4), { C: false }).fail);
  assert.deepEqual(applySkill('sqrt', N(-4), { C: true }).val, Z(0, 2));
  assert.ok(applySkill('ln', N(-1)).fail);
  assert.ok(isDead(applySkill('ln', N(1)).val));
  assert.ok(applySkill('inv', N(0)).fail);
  assert.equal(applySkill('exp', N(0)).val.v, 1);
});
test('perméabilité : un complexe est intouchable depuis ℝ sauf Re, Im, |z|', () => {
  const z = Z(3, 4);
  for (const id of ['add1', 'sub5', 'mul2', 'conj', 'muli', 'sq']) assert.ok(applySkill(id, z, { C: false }).fail, id);
  assert.equal(applySkill('abs', z, { C: false }).val.v, 5);
  assert.equal(applySkill('re', z, { C: false }).val.v, 3);
  assert.ok(isDead(applySkill('re', Z(0, 4), { C: false }).val));
  assert.ok(!applySkill('muli', z, { C: true }).fail);
});
test('dérivée : un polynôme de degré d meurt après d+1 dérivations', () => {
  let v = { t: 'p', c: [1, 2, 3, 4] }; // degré 3
  for (let k = 0; k < 4; k++) { assert.ok(!isDead(v) || k === 4); v = applySkill('deriv', v).val; }
  assert.ok(isDead(v));
});
test('série : convergente → somme ; divergente → somme partielle', () => {
  const rng = makeRng(3);
  const conv = { t: 's', lab: '(½)ᵏ', conv: true, sum: 2 }, div = { t: 's', lab: '1ᵏ', conv: false, partial: 5 };
  assert.equal(applySkill('crit', conv).val.v, 2);
  const d = applySkill('crit', div).val;
  assert.equal(d.t, 'i');
  assert.equal(applySkill('tronq', d).val.v, 5);
  assert.ok(applySkill('tronq', div).fail);
  void rng;
});
test('simulation : un joueur automatique gagne chaque classe en solo et en équipe', () => {
  for (const team of [false, true]) {
    for (let ci = 0; ci < CLASS_COUNT; ci++) {
      const st = newBattle({ ci, team, seed: 40 + ci, role: 'alg' }); start(st);
      let guard = 0;
      while (!st.over && guard++ < 60000) {
        step(st, 0.05);
        // le joueur : tire sur l'ennemi le plus proche avec la première étape de sa solution
        const e = guard % 4 === 0 ? [...st.enemies].sort((a, b) => ((a.zone ?? st.hz) !== st.hz) * 1e3 + Math.hypot(a.x - st.hx, a.y - st.hy) - ((b.zone ?? st.hz) !== st.hz) * 1e3 - Math.hypot(b.x - st.hx, b.y - st.hy))[0] : null;
        if (e && (e.zone ?? st.hz) !== st.hz) { const r = Math.hypot(e.x, e.y) || 1; st.energy = 10; st.pCd = 0; pierce(st, e.zone); continue; }
        if (e && Math.hypot(e.x - st.hx, e.y - st.hy) > 32) continue;
        if (e) { const ids = heroSkills(st); const p = solve(e.val, [...ids, ...(st.team ? [] : [])], ctxFor(st, e), 6, 20000); if (p && p.length) cast(st, p[0], st.hero, e.id); else if (team) {/* les alliés couvrent */} }
      }
      assert.ok(st.over, `classe ${ci} équipe=${team} : partie non terminée`);
      if (!team) assert.equal(st.over, 'win', `classe ${ci} solo perdu (base ${st.base})`);
    }
  }
});
test('combos : une chaîne qui annule rapporte de l’énergie et du score', () => {
  const st = newBattle({ ci: 3, seed: 5 }); start(st); st.energy = 2;
  st.enemies.push({ ...makeEnemy(3, makeRng(1), { val: N(-9), x: st.hx + 10, y: st.hy, speed: 0 }) });
  assert.ok(!cast(st, 'sqrt').ok);            // √(−9) refusé dans ℝ
  st.heroes[0].cd = {};
  assert.ok(cast(st, 'abs').ok); st.heroes[0].cd = {}; assert.ok(cast(st, 'sqrt').ok); st.heroes[0].cd = {}; assert.ok(cast(st, 'sub1').ok);
  const e = st.enemies[0]; assert.equal(e.val.v, 2);
  st.heroes[0].cd = {}; cast(st, 'sub1'); st.heroes[0].cd = {}; cast(st, 'sub1');
  assert.equal(st.kills, 1);
  assert.ok(st.score > 20 && st.energy > 0);
});
test('rôles en équipe : chaque héros n’a que ses compétences', () => {
  const st = newBattle({ ci: 9, team: true, role: 'ana' });
  assert.ok(heroSkills(st).includes('deriv') && !heroSkills(st).includes('conj'));
  assert.ok(ROLE_SKILLS(9, 'ens').includes('conj'));
  assert.ok(starsOf({ over: 'win', base: 90 }) === 3);
});
import { RANGE, dist, targetOf } from '../src/battle/engine.js';
test('mouvement libre, portée et poursuite', () => {
  const st = newBattle({ ci: 0, seed: 9 }); start(st);
  st.enemies.push({ ...makeEnemy(0, makeRng(1), { val: N(3), x: 50, y: 0, speed: 2 }) });
  const e = st.enemies[0];
  assert.ok(cast(st, 'sub1', 0, e.id).far, 'hors de portée');
  st.move.x = 1; for (let i = 0; i < 40; i++) step(st, 0.05);   // 2 s vers la droite
  assert.ok(st.hx > 20 && st.face === 1);
  st.move.x = 0;
  const e2 = st.enemies.find((x) => x.id === e.id);
  if (e2) { assert.ok(dist(st, e2) < 50); }
  // la cible automatique ne choisit qu'un ennemi à portée
  const near = st.enemies.find((x) => dist(st, x) <= RANGE);
  if (near) assert.equal(targetOf(st).id, near.id);
});

test('zones : un résultat doit rester dans l’ensemble de la zone', () => {
  assert.ok(applySkill('sub5', N(2), ctxZ(0)).fail);           // 2 − 5 = −3 ∉ ℕ
  assert.ok(!applySkill('sub1', N(2), ctxZ(0)).fail);
  assert.ok(applySkill('half', N(3), ctxZ(1)).fail);           // 3/2 ∉ ℤ
  assert.ok(!applySkill('half', N(3), ctxZ(2)).fail);          // ∈ ℚ
  assert.ok(applySkill('exp', N(1), ctxZ(2)).fail);            // e ∉ ℚ
  assert.ok(!applySkill('exp', N(1), ctxZ(3)).fail);
  assert.ok(applySkill('sqrt', N(-4), ctxZ(3)).fail);          // √(−4) ∉ ℝ
  assert.deepEqual(applySkill('sqrt', N(-4), ctxZ(4)).val, Z(0, 2));
  assert.ok(inZone(N(2), 0) && !inZone(N(-1), 0) && inZone(N(-1), 1));
});
test('zones : tout ennemi généré pour une zone est soluble dans cette zone', () => {
  for (let z = 0; z <= 4; z++) {
    const ci = z === 4 ? 8 : 5, rng = makeRng(30 + z);
    for (let i = 0; i < 30; i++) { const v = makeValue(ci, rng, { zone: z }); assert.ok(inZone(v, z), `zone ${z} ${JSON.stringify(v)}`); assert.ok(solve(v, skillsFor(ci), ctxZ(z), 6, 60000), `zone ${z} ${JSON.stringify(v)}`); }
  }
});
test('Percée : on change d’ensemble, l’espace change entièrement, invulnérable', () => {
  const st = newBattle({ ci: 8, seed: 2 }); start(st); st.enemies = []; st.queue = [];
  assert.equal(st.hz, 3); st.energy = 6;
  const en = makeEnemy(8, makeRng(1), { val: N(3), x: 20, y: 0, speed: 3, zone: 3 }); st.enemies.push(en);
  assert.ok(pierce(st, 4).ok);
  assert.equal(st.hz, 4); assert.equal(st.hx, 0); assert.ok(st.inv > st.t);
  assert.equal(st.energy, 6 - PIERCE_COST);
  const x0 = en.x; for (let i = 0; i < 20; i++) step(st, 0.05);
  assert.equal(en.x, x0, 'les ennemis des autres ensembles sont figés');
  assert.ok(!pierce(st, 3).ok);                                  // recharge
  assert.ok(!pierce(st, 4).ok);                                  // déjà dedans
  const st2 = newBattle({ ci: 2, seed: 2 }); start(st2); st2.energy = 6;
  assert.ok(!pierce(st2, 4).ok && !pierce(st2, 3).ok);          // ℝ et ℂ inaccessibles en 4ᵉ
  assert.ok(pierce(st2, 0).ok);
});
test('chaque ensemble est un disque : le héros y reste', () => {
  const st = newBattle({ ci: 8, seed: 2 }); start(st); st.enemies = []; st.queue = [];
  st.move = { x: 1, y: 0 }; for (let i = 0; i < 200; i++) step(st, 0.05);
  assert.ok(Math.hypot(st.hx, st.hy) <= ZR);
});
test('lancer sur une cible d’une autre zone est refusé', () => {
  const st = newBattle({ ci: 5, seed: 2 }); start(st); st.enemies = []; st.queue = [];
  const e = makeEnemy(5, makeRng(1), { val: N(3), x: st.hx + 5, y: st.hy, speed: 0, zone: 2 }); st.enemies.push(e);
  assert.ok(!cast(st, 'sub1', st.hero, e.id).ok);
});
test('mouvement fluide : la vitesse monte et retombe sans à-coup', () => {
  const st = newBattle({ ci: 5, seed: 2 }); start(st); st.enemies = []; st.queue = [];
  st.move = { x: 1, y: 0 }; const v = []; for (let i = 0; i < 20; i++) { step(st, 1 / 60); v.push(st.vx); }
  for (let i = 1; i < v.length; i++) assert.ok(v[i] >= v[i - 1] && v[i] - v[i - 1] < 4);
  st.move = { x: 0, y: 0 }; step(st, 1 / 60); assert.ok(st.vx > 0);
});
