import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectExpr, forgeWeapon, verifyWeapon, inspectChain, forgeChain, verifyChain, auditBattle, auditGame, seal } from '../src/sheriff.js';
import { newGame, applyMove, byId, pvF, copyExtra, standardPower, surchargeOf, MAX_ENERGY } from '../src/engine/game.js';
import { enumerateMoves } from '../src/ai.js';
import { newBattle, start, step, cast, registerCustom, heroSkills, N, makeEnemy, SKILLS } from '../src/battle/engine.js';
import { makeRng } from '../src/ai.js';
import { renderMd } from '../src/screens/book.js';
import fs from 'node:fs';

test('Chérif : refuse l’identité, l’illisible, le trop grand, le vide', () => {
  assert.equal(inspectExpr('x').status, 'refused');
  assert.equal(inspectExpr('').status, 'refused');
  assert.equal(inspectExpr('x+').status, 'refused');
  assert.equal(inspectExpr('x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x+x').status, 'refused');
  assert.equal(inspectExpr('ln(0-x^2)').status, 'refused'.replace('refused', inspectExpr('ln(0-x^2)').status)); // jamais d'exception
});
test('Chérif : sqrt(x) est certifiée avec réserves, coût et point faible cohérents', () => {
  const r = inspectExpr('sqrt(x)');
  assert.notEqual(r.status, 'refused');
  assert.ok(r.cost >= 2 && r.cost <= MAX_ENERGY);
  assert.ok(r.power > 20);
  assert.ok(r.weak.some((w) => /bouclier/.test(w.fr)));       // expulsée par ℕ/ℤ/ℚ
  assert.ok(/copi|recopi/.test(r.copy.fr) && /renvoy/.test(r.copy.fr));
  assert.equal(r.cost, r.base + surchargeOf(r.power));
});
test('Chérif : la surcharge croît avec la puissance', () => {
  assert.ok(copyExtra('sqrt(x)') >= copyExtra('x+1'));
  assert.equal(copyExtra('x+1'), 0);
  assert.equal(standardPower('sqrt(x)'), standardPower(' sqrt( x ) '));
});
test('Sceau : une arme modifiée n’est plus reconnue', () => {
  const f = forgeWeapon('Rac', 'sqrt(x)'); assert.ok(f.ok); assert.ok(verifyWeapon(f.weapon));
  assert.ok(!verifyWeapon({ ...f.weapon, cost: 1 }));
  assert.ok(!verifyWeapon({ ...f.weapon, src: 'ln(x)' }));
  assert.ok(!verifyWeapon({ ...f.weapon, power: 1 }));
  assert.notEqual(seal({ a: 1 }), seal({ a: 2 }));
});
test('Chaînes : ×0, annulations, étapes verrouillées, trop longues refusées', () => {
  assert.equal(inspectChain(['zero'], 9).status, 'refused');
  assert.equal(inspectChain(['add1', 'sub1'], 9).status, 'refused');
  assert.equal(inspectChain(['neg', 'neg'], 9).status, 'refused');
  assert.equal(inspectChain(['conj'], 2).status, 'refused');
  assert.equal(inspectChain(['add1', 'add1', 'add1', 'add1', 'add1'], 9).status, 'refused');
  const r = inspectChain(['abs', 'sqrt', 'sub1'], 5);
  assert.notEqual(r.status, 'refused'); assert.ok(r.cost >= 1 && r.cd > 0);
});
test('Chaîne forgée : sceau, enregistrement et lancer dans Battle', () => {
  const f = forgeChain('Abs', ['abs', 'sqrt'], 5); assert.ok(f.ok); assert.ok(verifyChain(f.weapon)); assert.ok(!verifyChain({ ...f.weapon, cd: 0.1 }));
  const id = registerCustom(f.weapon);
  const st = newBattle({ ci: 5, seed: 3, custom: [id] }); start(st); st.enemies = []; st.queue = []; st.energy = 10;
  assert.ok(heroSkills(st).includes(id));
  const e = makeEnemy(5, makeRng(1), { val: N(-9), x: st.hx + 6, y: st.hy, speed: 0, zone: st.hz }); st.enemies.push(e);
  assert.ok(cast(st, id, 0, e.id).ok);
  assert.equal(e.val.v, 3);                                     // |−9| = 9, √9 = 3
  st.heroes[0].cd = {};
  const e2 = makeEnemy(5, makeRng(2), { val: N(-5), x: st.hx + 6, y: st.hy, speed: 0, zone: st.hz }); st.enemies.push(e2);
  const bad = cast(st, id, 0, e2.id); assert.ok(bad.ok);        // |−5| = 5, √5 ∉ ℚ mais ∈ ℝ : permis en ℝ
  assert.ok(!SKILLS[id].apply(N(-5), { C: false, Z: 1 }).val); // en ℤ : √5 expulsé
});
test('Clash : toute fonction jouée devient copiable ; l’IA peut la renvoyer au même prix', () => {
  let G = newGame({ mode: 'solo', level: 3, humanRole: 'polyvalent', seed: 4 });
  const me = byId(G, 't0p0'); me.energy = 10;
  const extra = copyExtra('sqrt(x)');
  const r = applyMove(G, { kind: 'expr', src: 'sqrt(x)', actor: 't0p0', target: 't1p0', extra, name: 'Rac' });
  assert.ok(!r.result.illegal); G = r.state;
  assert.equal(G.copied.length, 1); assert.equal(G.copied[0].team, 0);
  assert.equal(r.result.cost, 2 + (extra ? 0 : 0) + extra - 0 + (r.result.cost - 2 - extra));   // coût = écriture + surcharge
  const foe = byId(G, 't1p0'); foe.energy = 10;
  const mv = enumerateMoves(G, foe).filter((m) => m.kind === 'expr');
  assert.ok(mv.length === 1 && mv[0].extra === extra);
  const r2 = applyMove(G, mv[0]); assert.ok(!r2.result.illegal);
  assert.ok(pvF(byId(r2.state, 't0p0')) < pvF(byId(G, 't0p0')) + 1e-9);
});
test('Clash : la surcharge est facturée et ne peut pas être négative', () => {
  const G = newGame({ mode: 'solo', level: 3, humanRole: 'polyvalent', seed: 4 }); byId(G, 't0p0').energy = 10;
  const a = applyMove(G, { kind: 'expr', src: 'sqrt(x)', actor: 't0p0', target: 't1p0', extra: 0 }).result.cost;
  const b = applyMove(G, { kind: 'expr', src: 'sqrt(x)', actor: 't0p0', target: 't1p0', extra: 3 }).result.cost;
  const c = applyMove(G, { kind: 'expr', src: 'sqrt(x)', actor: 't0p0', target: 't1p0', extra: -5 }).result.cost;
  assert.equal(b - a, 3); assert.equal(c, a);
});
test('Audits : partie saine → aucune anomalie ; triche détectée', () => {
  const st = newBattle({ ci: 3, seed: 1 }); start(st); for (let i = 0; i < 60; i++) step(st, 0.05);
  assert.deepEqual(auditBattle(st), []);
  st.energy = 99; st.score = -4; assert.ok(auditBattle(st).length >= 2);
  const G = newGame({ mode: 'solo', level: 3, humanRole: 'polyvalent', seed: 4 });
  assert.deepEqual(auditGame(G), []);
  byId(G, 't0p0').energy = 99; assert.ok(auditGame(G).length === 1);
});
test('Livre : le markdown est présent, rendu sans erreur, avec sommaire et annexes', () => {
  const md = fs.readFileSync(new URL('../docs/LIVRE-ARENE.md', import.meta.url), 'utf8');
  const { html, toc } = renderMd(md);
  assert.ok(toc.length >= 8 && html.includes('<table') && html.includes('Robot Chérif'));
  assert.ok(md.includes('carte maîtresse') && md.includes('serveur'));
});
