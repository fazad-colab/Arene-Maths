// Duel éclair : chaque famille de piège est revérifiée par le calcul, sur beaucoup de graines.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { texQuestion, texChoice } from '../src/quick/tex.js';
import { trapFromSeed, FAMILIES, CATS } from '../src/quick/traps.js';
import { isChallengeId, challengeIdFrom, challengeUrl, scoreOf, record, emptyDuel, newSeed } from '../src/quick/duel.js';

const SEEDS = Array.from({ length: FAMILIES * 400 }, (_, i) => i);
const right = (p) => p.choices.find((c) => c.ok).fr;
const num = (s) => Number(String(s).replace('−', '-').replace(',', '.'));
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

test('forme : 2 à 4 réponses distinctes, une seule juste, textes bilingues', () => {
  for (const s of SEEDS) {
    const p = trapFromSeed(s);
    assert.ok(p.choices.length >= 2 && p.choices.length <= 4);
    assert.equal(p.choices.filter((c) => c.ok).length, 1, `graine ${s}`);
    for (const l of ['fr', 'en']) {
      assert.equal(new Set(p.choices.map((c) => c[l])).size, p.choices.length, `doublon, graine ${s} : ${p.choices.map((c) => c[l])}`);
      assert.ok(p.q[l] && p.why[l] && CATS[p.cat][l]);
      for (const x of [p.q[l], p.why[l], ...p.choices.map((c) => c[l])]) assert.doesNotMatch(x, /undefined|NaN|−−| - -/);
    }
  }
});
test('déterminisme : la même graine redonne exactement le même piège', () => {
  for (const s of [0, 1, 17, 123456, 0x7fffffff]) assert.deepEqual(trapFromSeed(s), trapFromSeed(s));
});
test('mathématiques : la bonne réponse de chaque famille est recalculée', () => {
  for (const s of SEEDS) {
    const p = trapFromSeed(s), c = p.check, a = right(p);
    switch (p.family) {
      case 0: for (const x of [-20, 0, c.a, 30]) near(Math.sqrt((x - c.a) ** 2), Math.abs(x - c.a)); assert.equal(a, `|x − ${c.a}|`); break;
      case 1: assert.ok(Number.isNaN((c.a ** 2 - c.a ** 2) / (c.a - c.a))); assert.equal(a, `ℝ ∖ {${c.a}}`); break;
      case 2: for (const x of [c.a - 3, c.a + 2.5]) near(Math.log((x - c.a) ** 2), 2 * Math.log(Math.abs(x - c.a))); assert.equal(a, `2 ln|x − ${c.a}|`); break;
      case 3: assert.ok(-c.k * (-c.c - 0.01) > c.b && !(-c.k * (-c.c + 0.01) > c.b)); assert.equal(a, `x < −${c.c}`); break;
      case 4: assert.equal(a, 'Elle n’a pas de sens'); break;
      case 5: { let sum = 0; for (let k = 0; k < 80; k++) sum += (1 / c.m) ** k; const [u, v = '1'] = a.split('/'); near(sum, u / v); break; }
      case 6: assert.equal(a.startsWith('Converge'), c.p > 1); break;
      case 7: {
        const holds = (x) => x + c.a >= 0 && Math.abs(Math.sqrt(x + c.a) - (x - c.b)) < 1e-9;
        assert.ok(holds(c.good) && !holds(c.bad));
        const found = []; for (let x = -60; x <= 60; x++) if (holds(x)) found.push(x);
        assert.deepEqual(found, [c.good]); assert.equal(num(a.slice(1, -1)), c.good); break;
      }
      case 8: assert.equal(a, 'Elle n’existe pas'); break;
      case 9: { const part = (e) => 2 * (1 / e - 1 / c.a); assert.ok(part(1e-9) > 1e8); assert.match(a, /diverge/); break; }
      case 10: assert.ok(Number.isNaN(Math.sqrt(c.a - 0.5 - c.a))); assert.equal(a, `[${c.a}, +∞[`); break;
      case 11: {
        const f = (x) => Math.log(x - c.a) + Math.sqrt(c.b - x);
        assert.ok(!Number.isFinite(f(c.a)) && Number.isFinite(f(c.b)) && Number.isNaN(f(c.b + 1e-6)) && Number.isFinite(f(c.a + 1e-6)));
        const m = /^\](.+), (.+)\]$/.exec(a); assert.equal(num(m[1]), c.a); assert.equal(num(m[2]), c.b); break;
      }
      case 12: near(Math.hypot(c.a, c.b), c.c); assert.equal(num(a), c.c); break;
      case 13: {
        const rad = (t) => { const m = /^(−?)(\d*)π\/(\d+)$/.exec(t); return (m[1] ? -1 : 1) * Number(m[2] || 1) * Math.PI / Number(m[3]); };
        near(Math.asin(Math.sin(rad(c.num))), rad(a)); break;
      }
      case 14: near(Math.pow(1 + c.k / 1e7, 1e7), Math.exp(c.k), 1e-5); assert.equal(a, c.k === 1 ? 'e' : `e${'⁰¹²³⁴'[c.k]}`); break;
      case 15: assert.equal(a, 'bornée mais divergente'); break;
      default: assert.fail('famille inconnue');
    }
  }
});
test('lien de défi : identifiant opaque, aucun score dans l’adresse', () => {
  const id = 'abc123def0';
  assert.ok(isChallengeId(id)); assert.equal(challengeUrl('https://x.test/', id), `https://x.test/d/${id}`);
  assert.equal(challengeIdFrom(`https://x.test/d/${id}?a=1`), id);
  for (const bad of [null, '', 'ABC123DEF0', 'abc', `${id}x`, '1a-150-124']) assert.ok(!isChallengeId(bad), String(bad));
  assert.equal(challengeIdFrom(`https://x.test/d/${id}x`), null);
});
test('barème : faux = 0 ; juste = 100 + vitesse', () => {
  assert.equal(scoreOf(false, 1000).total, 0);
  assert.equal(scoreOf(true, 0).total, 200);
  assert.equal(scoreOf(true, 15000).total, 150);
  assert.equal(scoreOf(true, 30000).total, 100);
});
test('série, XP et piège déjà joué', () => {
  const ok = (s) => trapFromSeed(s).choices.findIndex((c) => c.ok);
  let st = emptyDuel(), r;
  ({ state: st, result: r } = record(st, 5, ok(5), 3000)); assert.equal(r.streak, 1); assert.equal(r.xp, 10);
  ({ state: st, result: r } = record(st, 6, ok(6), 3000)); assert.equal(r.streak, 2); assert.equal(r.xp, 12);
  const again = record(st, 6, -1, 100); assert.ok(again.result.again && again.result.correct); assert.equal(again.state.xp, st.xp);
  ({ state: st, result: r } = record(st, 7, -1, 30000)); assert.equal(r.streak, 0); assert.equal(st.best, 2); assert.equal(st.played, 3);
});
test('nouvelle graine : évite les familles récentes', () => {
  for (let i = 0; i < 50; i++) { const s = newSeed([0, 1, 2, 3, 4, 5]); assert.ok(s % FAMILIES > 5); }
});
test('aperçu : chaque question possible a son image, et rien d’autre', () => {
  const names = new Set();
  for (let s = 0; s < FAMILIES * 4000; s++) names.add(crypto.createHash('sha256').update(trapFromSeed(s).q.fr).digest('hex').slice(0, 16) + '.png');
  assert.deepEqual(fs.readdirSync('server/og/q').sort(), [...names].sort());
  assert.ok(fs.existsSync('server/og/default.png'));
});
test('écriture mathématique : toutes les formules sont valides pour KaTeX', () => {
  for (const s of SEEDS) {
    const p = trapFromSeed(s);
    for (const l of ['fr', 'en']) for (const x of [texQuestion(p)[l], ...p.choices.map((c) => texChoice(c)[l])]) {
      assert.equal((x.match(/\$/g) ?? []).length % 2, 0, x);
      for (const [i, part] of x.split('$').entries()) if (i % 2) assert.doesNotMatch(part, /[√πℝℂ∅∞−²³]|undefined|NaN/, x);
    }
  }
});
