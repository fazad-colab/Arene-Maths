import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import fr from '../src/lang/fr.js';
import en from '../src/lang/en.js';
import { CARDS } from '../src/engine/game.js';

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk('src').filter((f) => f.endsWith('.js') && !f.includes('/lang/'));

// Clés statiques t('…') + clés construites (préfixes) vérifiées à part
const used = new Set();
for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)) used.add(m[1]);
for (const m of fs.readFileSync('index.html', 'utf8').matchAll(/data-i18n(?:-ph|-html)?="([a-zA-Z0-9_.]+)"/g)) used.add(m[1]);
const dynamic = [...['head', 'face', 'top', 'bottom', 'socks', 'shoes', 'cape'].map((s) => `wd.slot.${s}`), ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `lb.tip.${i}`), 'au.code.fmt', 'au.code.weak', 'end.win', 'end.lose', 'end.draw', 'end.winsub', 'end.losesub', 'end.drawsub', 'prev.rupture', 'prev.fail', 'cx.enterR', 'cx.enterC',
  'sheet.games', 'sheet.campaign', 'sheet.puzzles', 'sheet.daily', 'sheet.counter', 'sheet.laws',
  ...['exist', 'cont', 'vals', 'parity', 'inj', 'mono', 'deriv', 'lim', 'smooth', 'rupture', 'fall', 'series'].map((k) => `prop.${k}`),
  ...[1, 2, 3, 4].map((i) => `hud.${i}`), ...['none', 'hat', 'crown', 'glasses', 'cape', 'halo', 'band'].map((a) => `acc.${a}`), ...['auto', 'high', 'low'].map((a) => `perf.${a}`), ...['greet', 'threat', 'taunt', 'chat', 'tactic', 'thanks', 'sorry'].map((c) => `chat.cat.${c}`), ...['top', 'me', 'foe', 'teams', 'hand', 'impact', 'pos'].map((k) => `hud.block.${k}`),
  ...[0, 1, 2, 3].map((i) => `lvl.${i}`), ...['solo', 'duo', 'team'].map((m) => `mode.${m}`), ...['bounce', 'disco', 'wave', 'robot', 'floss', 'spin'].map((d) => `dance.${d}`), ...['attack', 'defense', 'repair', 'sets', 'series'].map((k) => `kind.${k}`), ...['facile', 'normal', 'difficile'].map((d) => `diff.${d}`)];
for (const k of dynamic) used.add(k);
used.delete('diff.'); used.delete('kind.'); used.delete('dance.'); used.delete('cls.'); used.delete('rk.'); used.delete('au.'); used.delete('lvl.'); used.delete('mode.'); used.delete('prop.'); used.delete('hud.'); used.delete('acc.'); used.delete('perf.'); used.delete('chat.cat.'); used.delete('hud.block.'); used.delete('wd.slot.'); used.delete('lvl.'); used.delete('lb.tip.');

test('toutes les clés utilisées existent en français et en anglais', () => {
  const missFr = [...used].filter((k) => fr[k] === undefined), missEn = [...used].filter((k) => en[k] === undefined);
  assert.deepEqual(missFr, [], 'manque en fr');
  assert.deepEqual(missEn, [], 'manque en en');
});

test('anglais : mêmes variables {x} que le français, toutes les cartes traduites', () => {
  const vars = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  for (const k of Object.keys(fr)) if (en[k] !== undefined) assert.equal(vars(en[k]), vars(fr[k]), k);
  for (const id of Object.keys(CARDS)) { assert.ok(en[`c.${id}.n`], id + ' nom'); assert.ok(en[`c.${id}.l`], id + ' loi'); }
});
