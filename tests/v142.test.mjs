import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS, PRESETS, HUD_COUNT, getLayout, saveBlock, resetHud, setAllOpacity } from '../src/hud.js';
import { settings, saveSettings } from '../src/store.js';

test('4 HUD, chacun avec les 7 blocs dans des bornes valides', () => {
  assert.equal(HUD_COUNT, 4);
  for (let n = 1; n <= 4; n++) {
    const L = getLayout(n);
    assert.deepEqual(Object.keys(L).sort(), [...BLOCKS].sort());
    for (const k of BLOCKS) { const b = L[k]; assert.ok(b.x >= 0 && b.x <= 100 && b.y >= 0 && b.y <= 100 && b.w >= 12 && b.w <= 90 && b.o >= 0 && b.o <= 1, `${n}/${k}`); }
  }
});

test('les 4 HUD sont des dispositions différentes', () => {
  const sig = (n) => JSON.stringify(PRESETS[n]);
  assert.equal(new Set([1, 2, 3, 4].map(sig)).size, 4);
});

test('réglages : modification, bornage, réinitialisation, transparence globale', () => {
  const base = getLayout(2).hand;
  saveBlock(2, 'hand', { x: 3, y: 100, o: 0.3 });
  assert.equal(getLayout(2).hand.x, 3);
  assert.equal(getLayout(2).hand.o, 0.3);
  assert.deepEqual(getLayout(1).hand, PRESETS[1].hand, 'les autres HUD ne bougent pas');
  saveBlock(2, 'hand', { x: 999, w: 1 });
  assert.equal(getLayout(2).hand.x, 100); assert.equal(getLayout(2).hand.w, 12);
  setAllOpacity(2, 0.9);
  assert.ok(BLOCKS.every((k) => getLayout(2)[k].o === 0.9));
  resetHud(2);
  assert.deepEqual(getLayout(2).hand, base);
});

test('temps de riposte : défaut 4 s, réglable', () => {
  assert.equal(settings().react, 4);
  saveSettings({ react: 10 });
  assert.equal(settings().react, 10);
  saveSettings({ react: 4 });
});

import { packFighters, unpackFighters } from '../src/snap.js';
import { newGame } from '../src/engine/game.js';
test('sérialisation des combattants pour le replay (aller-retour)', () => {
  const G = newGame({ mode: 'solo', level: 1, humanRole: 'polyvalent', seed: 3 });
  const back = unpackFighters(JSON.parse(JSON.stringify(packFighters(G))));
  assert.equal(back.length, G.fighters.length);
  assert.equal(back[0].id, G.fighters[0].id);
  assert.deepEqual(back[0].D, G.fighters[0].D);
});

import { MSGS, CATS, CRIES } from '../src/chat.js';
import { viewFor } from '../src/arena.js';
test('chat : ≥ 100 messages par langue, mêmes catégories, sans doublon', () => {
  for (const L of ['fr', 'en']) {
    let n = 0; const seen = new Set();
    for (const c of CATS) { assert.ok(MSGS[L][c]?.length, `${L}/${c}`); for (const m of MSGS[L][c]) { assert.ok(m.trim()); assert.ok(!seen.has(m), `doublon ${m}`); seen.add(m); n++; } }
    assert.ok(n >= 100, `${L}: ${n}`);
    assert.ok(CRIES[L].length >= 5);
  }
});
test('zoom : un domaine minuscule est agrandi, un grand domaine non', () => {
  const f = (D, x0) => ({ D, x0 });
  assert.equal(viewFor(f([{ lo: -Infinity, hi: Infinity }], 1)).s, 1);
  const z = viewFor(f([{ lo: 1, hi: 1.01, loC: true, hiC: true }], 1.005));
  assert.ok(z.s < 0.05);
  const u = (x) => (2 / Math.PI) * Math.atan(x);
  assert.ok(Math.abs(u(1.005) - z.uc) < z.s * 1.4); // x0 visible dans la fenêtre
  assert.ok(viewFor(f([{ lo: 1, hi: 1, loC: true, hiC: true }], 1)).s <= 0.001);
});

