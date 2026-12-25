import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, getLayout, overlaps, pushOut, arenaRect, blockRect, BLOCKS } from '../src/hud.js';
import { poseOf, joints, DANCES } from '../src/rig.js';
import { TRACKS, tracksOf, chooseTrack, chordNotes } from '../src/music.js';

test('HUD : aucun des 4 préréglages ne chevauche l’arène réservée ni un autre bloc', () => {
  for (const n of [1, 2, 3, 4]) assert.deepEqual(overlaps(getLayout(n), n), [], `HUD ${n}`);
});

test('HUD : pushOut chasse un bloc hors de l’arène et ne touche pas un bloc déjà dehors', () => {
  const n = 1, A = arenaRect(n);
  const inside = { x: 50, y: 50, w: 20, o: 0.6 };
  const moved = pushOut(inside, 'teams', n);
  const ar = { l: A.l, t: A.t, r: 100 - A.r, b: 100 - A.b }, r = blockRect(moved, 'teams');
  assert.ok(r.r <= ar.l + 1 || r.l >= ar.r - 1 || r.b <= ar.t + 1 || r.t >= ar.b - 1, JSON.stringify([r, ar]));
  const ok = PRESETS[1].me;
  assert.deepEqual(pushOut(ok, 'me', 1), ok);
});

test('rig : poses finies, pieds jamais sous le sol, longueurs de membres constantes', () => {
  const kinds = ['idle', 'walk', 'cast', 'hit', 'block', 'heal', 'fall', 'dead', 'think'];
  const poses = [];
  for (const k of kinds) for (let i = 0; i <= 10; i++) poses.push([k, poseOf(k, { t: i / 3, ph: i / 10, k: i / 10, b: i })]);
  for (const st of DANCES) for (let b = 0; b < 4; b++) for (let i = 0; i < 10; i++) poses.push([st, poseOf('dance', { ph: i / 10, b, style: st })]);
  const h = 100;
  for (const [k, P] of poses) {
    const J = joints(P, h);
    for (const q of [J.ll[2], J.rl[2], J.ll[1], J.rl[1]]) assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y), k);
    assert.ok(Math.max(J.ll[2].y, J.rl[2].y) <= 1e-6 - P.air * h + 1e-6, `${k}: pied sous le sol`);
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    assert.ok(Math.abs(d(J.ll[0], J.ll[1]) - 22) < 1e-6 && Math.abs(d(J.ra[0], J.ra[1]) - 17) < 1e-6, `${k}: longueur`);
  }
});

test('rig : la danse change de pose d’un temps à l’autre et les poses ponctuelles évoluent', () => {
  for (const st of DANCES) {
    const a = JSON.stringify(poseOf('dance', { ph: 0.1, b: 0, style: st })), b = JSON.stringify(poseOf('dance', { ph: 0.6, b: 1, style: st }));
    assert.notEqual(a, b, st);
  }
  assert.notEqual(JSON.stringify(poseOf('cast', { k: 0.2 })), JSON.stringify(poseOf('cast', { k: 0.7 })));
  assert.notEqual(JSON.stringify(poseOf('hit', { k: 0.05 })), JSON.stringify(poseOf('hit', { k: 0.8 })));
});

test('musique : plusieurs morceaux par type, choix fixe respecté, tirage sans répétition immédiate', () => {
  assert.ok(tracksOf('menu').length >= 3 && tracksOf('battle').length >= 4);
  for (const m of ['tension', 'victory', 'defeat']) assert.ok(tracksOf(m).length >= 1, m);
  assert.equal(chooseTrack('battle', 'lemme').id, 'lemme');
  for (let i = 0; i < 40; i++) assert.notEqual(chooseTrack('battle', 'auto', 'theoreme', Math.random).id, 'theoreme');
  for (const t of TRACKS) { assert.ok(t.bpm > 40 && t.bpm < 140); for (const [b, ty] of t.prog) assert.equal(chordNotes(b, ty).length, 6); }
});
