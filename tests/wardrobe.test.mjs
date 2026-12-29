import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, ITEM, SLOTS, itemsOf, sanitizeOutfit, accToOutfit, equip, EMOTES } from '../src/wardrobe.js';
import { drawRig, poseOf, DANCES } from '../src/rig.js';
import { DUELS, TIPS } from '../src/lobby.js';
import fr from '../src/lang/fr.js';

const mock = () => { const calls = {}; const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { calls[k] = (calls[k] || 0) + 1; return undefined; }), set: (t, k, v) => { t[k] = v; return true; } }); return { ctx, calls }; };

test('armoire : 7 catégories, plusieurs objets chacune, ids uniques', () => {
  assert.equal(SLOTS.length, 7);
  for (const s of SLOTS) assert.ok(itemsOf(s).length >= 3, s);
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
});
test('tenue : nettoyage, équiper, retirer, migration de l’ancien accessoire', () => {
  assert.deepEqual(sanitizeOutfit({ head: 'zz', top: 'hat', shoes: 'boots', x: 1 }), { shoes: 'boots' });
  assert.deepEqual(sanitizeOutfit(null), {});
  let o = equip({}, 'head', 'crown'); o = equip(o, 'top', 'hoodie'); assert.deepEqual(o, { head: 'crown', top: 'hoodie' });
  assert.deepEqual(equip(o, 'head', ''), { top: 'hoodie' });
  assert.deepEqual(equip(o, 'top', 'crown'), o); // mauvais emplacement refusé
  assert.deepEqual(accToOutfit('glasses'), { face: 'glasses' });
  assert.deepEqual(accToOutfit('none'), {});
});
test('dessin : chaque objet, puis tout cumulé, sur plusieurs poses, sans erreur', () => {
  const { ctx } = mock();
  const poses = [poseOf('idle', { t: 1 }), poseOf('walk', { ph: 0.3 }), poseOf('cast', { k: 0.5 }), poseOf('hit', { k: 0.4 }), ...DANCES.map((style) => poseOf('dance', { ph: 0.2, b: 3, style }))];
  for (const it of ITEMS) for (const P of poses) drawRig(ctx, 10, 90, 100, '#93c5fd', P, { outfit: { [it.slot]: it.id } });
  const all = Object.fromEntries(SLOTS.map((s) => [s, itemsOf(s)[1].id]));
  for (const P of poses) drawRig(ctx, 10, 90, 100, '#93c5fd', P, { outfit: all, white: 1, dead: true, face: -1 });
  drawRig(ctx, 0, 0, 80, '#fff', poses[0], { acc: 'crown' }); // ancien format
});
test('emotes : valides', () => {
  assert.ok(EMOTES.length >= 8);
  for (const e of EMOTES) { assert.ok(e.ico); if (e.kind === 'dance') assert.ok(DANCES.includes(e.style)); }
});
test('lobby : toutes les identités des duels de nombres sont vraies', () => {
  assert.ok(DUELS.length >= 8);
  for (const d of DUELS) assert.equal(d.check(), true, d.out);
});
test('lobby : toutes les astuces existent en français', () => { for (let i = 1; i <= TIPS; i++) assert.ok(fr['lb.tip.' + i]); void ITEM; });
