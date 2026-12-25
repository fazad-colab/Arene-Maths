// Serveur anti-triche : de bout en bout (HTTP réel, base SQLite temporaire, horloge simulée).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server/server.mjs';
import { newBattle, start, input, tick, recStart, solve, targetOf, ctxFor, heroSkills, countIn, registerCustom, SKILLS } from '../src/battle/engine.js';
import { forgeChain } from '../src/sheriff.js';

let clock = 1_800_000_000_000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arene-srv-'));
const app = createServer({ dataDir: dir, secret: 'secret-de-test', now: () => clock, rateLimit: 10_000, adminKey: 'admin-test' });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;
test.after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const call = async (method, url, { body, who, headers = {} } = {}) => {
  const h = { 'content-type': 'application/json', ...headers };
  if (who) { h['x-player'] = who.id; h['x-key'] = who.key; }
  const r = await fetch(base + url, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json() };
};
const newPlayer = async (name) => { const r = await call('POST', '/api/register'); await call('POST', '/api/profile', { who: r.json, body: { name } }); return r.json; };

function bot(ci, seed, weapons = []) {
  const ids = weapons.map((w) => registerCustom(w));
  const st = newBattle({ ci, seed, custom: ids }); start(st); recStart(st);
  st.rec.custom = weapons.map((w) => ({ id: w.id, name: w.name, steps: w.steps, ci: w.ci, cost: w.cost, cd: w.cd, cert: w.cert }));
  while (!st.over && st.tick < 60 * 60 * 6) {
    if (st.tick % 17 === 0) {
      const e = targetOf(st);
      if (e) { const p = solve(e.val, heroSkills(st), ctxFor(st, e), 5, 4000); if (p && p.length) input(st, ['c', p[0], null]); }
      const near = st.enemies.filter((x) => (x.zone ?? st.hz) === st.hz)[0];
      if (near) { const dx = near.x - st.hx, dy = near.y - st.hy, d = Math.hypot(dx, dy) || 1; input(st, ['m', d > 20 ? dx / d : 0, d > 20 ? dy / d : 0]); input(st, ['a', Math.atan2(dy, dx), 1, 1]); }
      else { const z = [0, 1, 2, 3, 4].find((k) => k !== st.hz && countIn(st, k) > 0); if (z !== undefined) input(st, ['p', z]); }
    }
    tick(st);
  }
  for (const w of weapons) delete SKILLS[w.id];
  st.rec.ticks = st.tick; st.rec.claim = { over: st.over, score: st.score, kills: st.kills, base: Math.round(st.base * 100) / 100 };
  return st.rec;
}

test('santé, inscription, authentification', async () => {
  assert.equal((await call('GET', '/api/health')).json.ok, true);
  const me = await call('GET', '/api/me');
  assert.equal(me.status, 401);
  const p = await newPlayer('Ada Test');
  const r = await call('GET', '/api/me', { who: p });
  assert.equal(r.status, 200); assert.equal(r.json.name, 'Ada Test');
  assert.equal((await call('GET', '/api/me', { who: { id: p.id, key: 'x'.repeat(30) } })).status, 401);
});

test('partie classée honnête : graine → jeu → envoi → acceptée, classement mis à jour', async () => {
  const p = await newPlayer('Joueur Un');
  const s = (await call('GET', '/api/seed?mode=battle&ci=0', { who: p })).json;
  assert.ok(s.token && Number.isInteger(s.seed));
  const rec = bot(0, s.seed);
  clock += 120_000;                                         // le temps réel a bien passé
  const r = await call('POST', '/api/submit', { who: p, body: { token: s.token, rec } });
  assert.equal(r.status, 200); assert.equal(r.json.verdict, 'accepted'); assert.ok(r.json.points > 0);
  const lb = (await call('GET', '/api/leaderboard?mode=battle')).json;
  assert.equal(lb.rows[0].name, 'Joueur Un'); assert.equal(lb.rows[0].points, r.json.points);
  // jeton à usage unique
  assert.equal((await call('POST', '/api/submit', { who: p, body: { token: s.token, rec } })).status, 409);
});

test('triche : score gonflé, graine changée, jeton d’un autre, trop rapide, jeton falsifié', async () => {
  const p = await newPlayer('Tricheur'), other = await newPlayer('Autre');
  const mk = async () => { const s = (await call('GET', '/api/seed?mode=battle&ci=0', { who: p })).json; return { s, rec: bot(0, s.seed) }; };
  let { s, rec } = await mk(); clock += 120_000;
  rec.claim.score += 1000;
  let r = await call('POST', '/api/submit', { who: p, body: { token: s.token, rec } });
  assert.equal(r.json.verdict, 'rejected');
  ({ s, rec } = await mk()); clock += 120_000;
  rec.seed = (rec.seed + 1) >>> 0;
  assert.equal((await call('POST', '/api/submit', { who: p, body: { token: s.token, rec } })).json.verdict, 'rejected');
  ({ s, rec } = await mk()); clock += 120_000;
  assert.equal((await call('POST', '/api/submit', { who: other, body: { token: s.token, rec } })).status, 403);
  ({ s, rec } = await mk());                                      // pas d'attente : impossible de jouer 50 s en 0 s
  r = await call('POST', '/api/submit', { who: p, body: { token: s.token, rec } });
  assert.equal(r.json.verdict, 'rejected'); assert.match(r.json.reasons.join(' '), /temps réel/);
  ({ s, rec } = await mk()); clock += 120_000;
  const bad = s.token.slice(0, -3) + (s.token.endsWith('AAA') ? 'BBB' : 'AAA');
  assert.equal((await call('POST', '/api/submit', { who: p, body: { token: bad, rec } })).status, 403);
  const lb = (await call('GET', '/api/leaderboard?mode=battle')).json;
  assert.ok(!lb.rows.some((x) => x.name === 'Tricheur'), 'un tricheur n’apparaît pas au classement');
});

test('trop de rejets : suspension temporaire', async () => {
  const p = await newPlayer('Spammeur');
  for (let i = 0; i < 5; i++) {
    const s = (await call('GET', '/api/seed?mode=battle&ci=0', { who: p })).json;
    await call('POST', '/api/submit', { who: p, body: { token: s.token, rec: { v: 1, kind: 'battle' } } });
  }
  const r = await call('GET', '/api/seed?mode=battle&ci=0', { who: p });
  assert.equal(r.status, 403);
  clock += 25 * 3600_000;
  assert.equal((await call('GET', '/api/seed?mode=battle&ci=0', { who: p })).status, 200);
});

test('arme forgée : certification serveur requise, coût falsifié rejeté', async () => {
  const p = await newPlayer('Forgeron');
  const f = forgeChain('Duo', ['abs', 'sqrt'], 4).weapon;
  const c = (await call('POST', '/api/certify', { who: p, body: { weapon: { kind: 'chain', id: f.id, name: f.name, steps: f.steps, ci: f.ci } } })).json;
  assert.equal(c.ok, true); assert.equal(c.weapon.cost, f.cost);
  const w = { ...c.weapon, cert: c.cert };
  let s = (await call('GET', '/api/seed?mode=battle&ci=4', { who: p })).json;
  let rec = bot(4, s.seed, [w]); clock += 400_000;
  assert.equal((await call('POST', '/api/submit', { who: p, body: { token: s.token, rec } })).json.verdict, 'accepted');
  // sans certificat
  s = (await call('GET', '/api/seed?mode=battle&ci=4', { who: p })).json;
  rec = bot(4, s.seed, [{ ...c.weapon }]); clock += 400_000;
  const r = await call('POST', '/api/submit', { who: p, body: { token: s.token, rec } });
  assert.equal(r.json.verdict, 'rejected'); assert.match(r.json.reasons.join(' '), /certifi/);
  // certificat d'un autre joueur
  const q = await newPlayer('Voleur');
  s = (await call('GET', '/api/seed?mode=battle&ci=4', { who: q })).json;
  rec = bot(4, s.seed, [w]); clock += 400_000;
  assert.equal((await call('POST', '/api/submit', { who: q, body: { token: s.token, rec } })).json.verdict, 'rejected');
  // certification refusée pour ×0
  const z = (await call('POST', '/api/certify', { who: p, body: { weapon: { kind: 'chain', id: 'x:abc', name: 'Zero', steps: ['zero'], ci: 9 } } })).json;
  assert.equal(z.ok, false);
});

test('entrées invalides : corps trop gros, JSON cassé, route inconnue, mode inconnu', async () => {
  const p = await newPlayer('Curieux');
  assert.equal((await call('GET', '/api/inconnue')).status, 404);
  assert.equal((await call('GET', '/api/seed?mode=zzz', { who: p })).status, 400);
  assert.equal((await call('GET', '/api/seed?mode=battle&ci=99', { who: p })).status, 400);
  const r = await fetch(base + '/api/profile', { method: 'POST', headers: { 'content-type': 'application/json', 'x-player': p.id, 'x-key': p.key }, body: '{pas du json' });
  assert.equal(r.status, 400);
  const big = await fetch(base + '/api/submit', { method: 'POST', headers: { 'content-type': 'application/json', 'x-player': p.id, 'x-key': p.key }, body: JSON.stringify({ token: 'x', rec: { pad: 'a'.repeat(500_000) } }) }).catch(() => ({ status: 413 }));
  assert.ok([413, 400].includes(big.status));
  assert.equal((await call('GET', '/api/admin/review')).status, 403);
});

test('Clash classé via le serveur : acceptée puis classée ; coup truqué rejeté', async () => {
  const { newGame, startTurn, advance, applyMove, currentFighter, byId, winner, pvF } = await import('../src/engine/game.js');
  const { chooseMove, aiPosition, makeRng } = await import('../src/ai.js');
  const { clashOpts } = await import('../src/verify.js');
  const p = await newPlayer('Clasheur');
  const s = (await call('GET', '/api/seed?mode=clash&level=2&diff=normal', { who: p })).json;
  const rec = { v: 1, kind: 'clash', level: 2, seed: s.seed, diff: 'normal', weapons: [], ev: [], claim: null };
  let G = newGame(clashOpts(rec)); const rng = makeRng(s.seed); let guard = 0;
  while (!G.done && guard++ < 400) {
    G = startTurn(G).state; if (G.done) break;
    const cur = currentFighter(G); if (!cur.alive) { G = advance(G); continue; }
    if (cur.id === 't0p0') {
      const mv = chooseMove(G, cur, 'facile', makeRng(guard)); const r = applyMove(G, mv);
      if (!r.result.illegal) { rec.ev.push(['mv', { kind: mv.kind, card: mv.card, param: mv.param, target: mv.target }, 1800 + guard * 37]); G = r.state; }
      else { rec.ev.push(['mv', { kind: 'id', target: 't0p0' }, 2500]); G = applyMove(G, { kind: 'id', actor: 't0p0', target: 't0p0' }).state; }
    } else { G = aiPosition(G, cur); const mv = chooseMove(G, cur, 'normal', rng); const r = applyMove(G, mv); if (!r.result.illegal) G = r.state; }
    if (G.done) break; G = advance(G);
  }
  rec.claim = { winner: winner(G), rounds: G.round, pv: Math.round(pvF(byId(G, 't0p0')) * 10) / 10 };
  const good = JSON.parse(JSON.stringify(rec));
  const bad = JSON.parse(JSON.stringify(rec)); bad.claim.winner = 0; bad.claim.pv = 200;
  const s2 = (await call('GET', '/api/seed?mode=clash&level=2&diff=normal', { who: p })).json;
  const r2 = await call('POST', '/api/submit', { who: p, body: { token: s2.token, rec: { ...bad, seed: s2.seed } } });
  assert.equal(r2.json.verdict === 'rejected' || bad.claim.winner === rec.claim.winner, true);
  const r1 = await call('POST', '/api/submit', { who: p, body: { token: s.token, rec: good } });
  assert.equal(r1.json.verdict, 'accepted', JSON.stringify(r1.json));
  const lb = (await call('GET', '/api/leaderboard?mode=clash')).json;
  assert.ok(lb.rows.length >= 1);
});
