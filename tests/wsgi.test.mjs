// Serveur Python (WSGI) + pont Node : de bout en bout, comme sur PythonAnywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { newBattle, start, input, tick, recStart, solve, targetOf, ctxFor, heroSkills, countIn } from '../src/battle/engine.js';

const py = spawnSync('python3', ['--version']);
const skip = py.status !== 0;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arene-py-'));
const clockFile = path.join(dir, 'clock');
let clock = 1_800_000_000_000; const setClock = (v) => { clock = v; fs.writeFileSync(clockFile, String(v)); }; setClock(clock);
const PORT = 18000 + Math.floor(Math.random() * 1000);
let proc;
if (!skip) {
  proc = spawn('python3', ['server/run_local.py'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, SECRET: 'secret-py', CHERIF_TEST_CLOCK: clockFile, ADMIN_KEY: 'adm', RATE_LIMIT: '10000', NODE_BIN: process.execPath }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break; } catch { /* attente */ } await new Promise((r) => setTimeout(r, 100)); }
}
test.after(() => { proc?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });
const call = async (method, url, { body, who } = {}) => {
  const h = { 'content-type': 'application/json' };
  if (who) { h['x-player'] = who.id; h['x-key'] = who.key; }
  const r = await fetch(`http://127.0.0.1:${PORT}` + url, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json() };
};
const newPlayer = async (name) => { const r = await call('POST', '/api/register'); await call('POST', '/api/profile', { who: r.json, body: { name } }); return r.json; };
function bot(ci, seed) {
  const st = newBattle({ ci, seed, custom: [] }); start(st); recStart(st);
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
  st.rec.ticks = st.tick; st.rec.claim = { over: st.over, score: st.score, kills: st.kills, base: Math.round(st.base * 100) / 100 };
  return st.rec;
}

test('Python : en-têtes de sécurité et HTTPS obligatoire', { skip }, async () => {
  const r = await fetch(`http://127.0.0.1:${PORT}/api/health`);
  assert.match(r.headers.get('strict-transport-security'), /max-age/); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  const py = spawnSync('python3', ['-c', `
import os, sys; sys.path.insert(0, 'server'); os.environ['REQUIRE_HTTPS']='1'; os.environ['DATA_DIR']='${dir}'; os.environ['SECRET']='x'
import wsgi, io
def run(proto):
    got = {}
    env = {'REQUEST_METHOD':'GET','PATH_INFO':'/api/health','QUERY_STRING':'','wsgi.input':io.BytesIO(b''),'wsgi.url_scheme':'http'}
    if proto: env['HTTP_X_FORWARDED_PROTO'] = proto
    body = wsgi.application(env, lambda s,h: got.setdefault('s', s))
    return got['s']
print(run('http')[:3], run('https')[:3], run(None)[:3])`], { encoding: 'utf8' });
  assert.equal(py.stdout.trim(), '403 200 403', py.stderr);
});

test('Python : lecture du fichier .env (mysite/.env) et pont bottle_app', { skip }, async () => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'mysite-'));
  fs.cpSync('server', path.join(site, 'server'), { recursive: true }); fs.cpSync('server/pa/bottle_app.py', path.join(site, 'bottle_app.py'));
  fs.writeFileSync(path.join(site, '.env'), '# commentaire\nSECRET="mon-secret-env"\nADMIN_KEY=cle-admin\nDATA_DIR=' + path.join(site, 'data') + '\n');
  const r = spawnSync('python3', ['-c', "import sys; sys.path.insert(0, '" + site + "'); import bottle_app, wsgi; print(wsgi.SECRET, wsgi.ADMIN_KEY, callable(bottle_app.application))"], { encoding: 'utf8', env: { ...process.env, SECRET: '', ADMIN_KEY: '' } });
  fs.rmSync(site, { recursive: true, force: true });
  assert.equal(r.stdout.trim(), 'mon-secret-env cle-admin True', r.stderr);
});

test('Python : santé, inscription, authentification', { skip }, async () => {
  assert.equal((await call('GET', '/api/health')).json.version, '1.6.2');
  assert.equal((await call('GET', '/api/me')).status, 401);
  const p = await newPlayer('Ada Py');
  const r = await call('GET', '/api/me', { who: p });
  assert.equal(r.status, 200); assert.equal(r.json.name, 'Ada Py');
  assert.equal((await call('GET', '/api/me', { who: { id: p.id, key: 'x'.repeat(30) } })).status, 401);
});

test('Python : partie honnête acceptée, classement, usage unique ; triche rejetée', { skip }, async () => {
  const p = await newPlayer('Joueur Py');
  const s = (await call('GET', '/api/seed?mode=battle&ci=0', { who: p })).json;
  const rec = bot(0, s.seed);
  setClock(clock + 120_000);
  const r = await call('POST', '/api/submit', { who: p, body: { token: s.token, rec } });
  assert.equal(r.json.verdict, 'accepted'); assert.ok(r.json.points > 0);
  const lb = (await call('GET', '/api/leaderboard?mode=battle')).json;
  assert.equal(lb.rows[0].name, 'Joueur Py'); assert.equal(lb.rows[0].points, r.json.points);
  assert.equal((await call('POST', '/api/submit', { who: p, body: { token: s.token, rec } })).status, 409);
  // score gonflé
  const s2 = (await call('GET', '/api/seed?mode=battle&ci=0', { who: p })).json;
  const rec2 = bot(0, s2.seed); rec2.claim.score += 5000;
  setClock(clock + 120_000);
  assert.equal((await call('POST', '/api/submit', { who: p, body: { token: s2.token, rec: rec2 } })).json.verdict, 'rejected');
  // jeton falsifié et jeton d'un autre joueur
  const o = await newPlayer('Autre Py');
  const s3 = (await call('GET', '/api/seed?mode=battle&ci=0', { who: p })).json;
  assert.equal((await call('POST', '/api/submit', { who: o, body: { token: s3.token, rec } })).status, 403);
  assert.equal((await call('POST', '/api/submit', { who: p, body: { token: s3.token.slice(0, -2) + 'xx', rec } })).status, 403);
  // trop rapide : pas de temps réel écoulé
  const rec3 = bot(0, s3.seed);
  assert.equal((await call('POST', '/api/submit', { who: p, body: { token: s3.token, rec: rec3 } })).json.verdict, 'rejected');
});

test('Python : certification d’arme et entrées invalides', { skip }, async () => {
  const p = await newPlayer('Forgeron Py');
  const c = (await call('POST', '/api/certify', { who: p, body: { weapon: { kind: 'expr', src: 'sqrt(x)', name: 'Racine' } } })).json;
  assert.equal(c.ok, true); assert.ok(c.cert);
  assert.equal((await call('POST', '/api/certify', { who: p, body: { weapon: { kind: 'expr', src: 'x', name: 'Id' } } })).json.ok, false);
  assert.equal((await call('GET', '/api/seed?mode=battle&ci=99', { who: p })).status, 400);
  assert.equal((await call('GET', '/api/leaderboard?mode=zzz')).status, 400);
  assert.equal((await call('GET', '/api/admin/review')).status, 403);
});
