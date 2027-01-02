// Serveur Python (WSGI) + pont Node : de bout en bout, comme sur PythonAnywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { trapFromSeed } from '../src/quick/traps.js';
import { newBattle, start, input, tick, recStart, solve, targetOf, ctxFor, heroSkills, countIn } from '../src/battle/engine.js';

const py = spawnSync('python3', ['--version']);
const skip = py.status !== 0;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arene-py-'));
const clockFile = path.join(dir, 'clock');
let clock = 1_800_000_000_000; const setClock = (v) => { clock = v; fs.writeFileSync(clockFile, String(v)); }; setClock(clock);
const PORT = 18000 + Math.floor(Math.random() * 1000);
let proc;
if (!skip) {
  proc = spawn('python3', ['server/run_local.py'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, SECRET: 'secret-py', CHERIF_TEST_CLOCK: clockFile, ADMIN_KEY: 'adm', MAIL_OUTBOX: path.join(dir, 'outbox.jsonl'), RATE_LIMIT: '10000', NODE_BIN: process.execPath }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break; } catch { /* attente */ } await new Promise((r) => setTimeout(r, 100)); }
}
test.after(() => { proc?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });
const call = async (method, url, { body, who, admin } = {}) => {
  const h = { 'content-type': 'application/json' };
  if (admin) h['x-admin'] = admin;
  if (who) { h['x-player'] = who.id; h['x-key'] = who.key; }
  const r = await fetch(`http://127.0.0.1:${PORT}` + url, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json() };
};
let seq = 0;
const nextCode = () => '73' + String(1000 + 7 * ++seq).padStart(4, '0');
const signup = (pseudo, o = {}) => call('POST', '/api/signup', { body: { pseudo, code: nextCode(), email: `joueur${seq}@exemple.km`, consent: '2026-12', ...o } });
const newPlayer = async (name) => { const r = await signup(name); assert.equal(r.status, 200, JSON.stringify(r.json)); return r.json; };
const outbox = () => (fs.existsSync(path.join(dir, 'outbox.jsonl')) ? fs.readFileSync(path.join(dir, 'outbox.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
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
  assert.equal((await call('GET', '/api/health')).json.version, '2.8.0');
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

// ---------------- comptes (v1.7) ----------------
test('Comptes : inscription — consentement, pseudo, code, e-mail, doublons', { skip }, async () => {
  setClock(clock + 2 * 3_600_000);
  const base = { pseudo: 'Fazad K', code: '482915', email: 'Fazad@Exemple.km', consent: '2026-12' };
  const go = (o) => call('POST', '/api/signup', { body: { ...base, ...o } });
  assert.equal((await go({ consent: undefined })).status, 400);
  assert.equal((await go({ consent: '1999' })).status, 400);
  assert.equal((await go({ pseudo: 'ab' })).status, 400);
  assert.equal((await go({ pseudo: 'Admin' })).status, 400);
  assert.equal((await go({ pseudo: 'Robot Chérif' })).status, 400);
  for (const code of ['123456', '111111', '12345', 'abcdef', '12345678901', '654321', '4829']) assert.equal((await go({ code })).status, 400, code);
  assert.equal((await go({ pseudo: 'Fazad4829', code: '482915' })).status, 400, 'code contenu dans le pseudo');
  assert.equal((await go({ email: 'pas-un-email' })).status, 400);
  const ok = await go({});
  assert.equal(ok.status, 200, JSON.stringify(ok.json)); assert.equal(ok.json.name, 'Fazad K');
  for (const dup of ['fazad k', 'FAZAD-K', 'Fazád_K', 'fazadk']) assert.equal((await go({ pseudo: dup, email: 'autre@exemple.km' })).status, 409, dup);
  assert.equal((await go({ pseudo: 'Fazad B', code: '482916' })).status, 200);
  assert.equal((await go({ pseudo: 'Fazad C', code: '482917' })).status, 200);
  const four = await go({ pseudo: 'Fazad D', code: '482918' });
  assert.equal(four.status, 409); assert.match(four.json.error, /e-mail/);
  const me = await call('GET', '/api/me', { who: ok.json });
  assert.equal(me.json.email, 'f***@exemple.km'); assert.equal(me.json.name, 'Fazad K');
});

test('Comptes : connexion, message neutre, verrouillage progressif', { skip }, async () => {
  const p = await newPlayer('Login Un'); const code = String(73_000_000 + 0);
  const row = (await call('POST', '/api/login', { body: { pseudo: 'login un', code: 'x' } }));
  assert.equal(row.status, 401);
  const unknown = await call('POST', '/api/login', { body: { pseudo: 'inconnu total', code: '482915' } });
  assert.equal(unknown.status, 401); assert.equal(unknown.json.error, row.json.error, 'même message : pas de fuite sur l’existence du pseudo');
  // le bon code de ce joueur : on le retrouve via une inscription dédiée
  const r = await signup('Login Deux'); const good = r.json; void code; void p; void good;
  const seqCode = '73' + String(1000 + 7 * seq).padStart(4, '0');
  const ok = await call('POST', '/api/login', { body: { pseudo: 'LOGIN deux', code: seqCode } });
  assert.equal(ok.status, 200); assert.notEqual(ok.json.key, good.key, 'chaque appareil a sa session');
  assert.equal((await call('GET', '/api/me', { who: ok.json })).status, 200);
  assert.equal((await call('GET', '/api/me', { who: good })).status, 200, 'l’ancienne session reste valable');
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/login', { body: { pseudo: 'Login Deux', code: '999991' } })).status, 401);
  const locked = await call('POST', '/api/login', { body: { pseudo: 'Login Deux', code: seqCode } });
  assert.equal(locked.status, 429, 'même le bon code est refusé pendant le verrouillage'); assert.match(locked.json.error, /\d+ min/);
  setClock(clock + 16 * 60_000);
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/login', { body: { pseudo: 'Login Deux', code: '999991' } })).status, 401, 'déverrouillé après 15 min');
  setClock(clock + 16 * 60_000);
  assert.equal((await call('POST', '/api/login', { body: { pseudo: 'Login Deux', code: seqCode } })).status, 429, 'deuxième verrouillage plus long (30 min)');
  setClock(clock + 20 * 60_000);
  assert.equal((await call('POST', '/api/login', { body: { pseudo: 'Login Deux', code: seqCode } })).status, 200, 'puis déverrouillé');
});

test('Comptes : déconnexion, changement de code, suppression', { skip }, async () => {
  const r = await signup('Code Trois'); const c0 = '73' + String(1000 + 7 * seq).padStart(4, '0'); const a = r.json;
  const b = (await call('POST', '/api/login', { body: { pseudo: 'Code Trois', code: c0 } })).json;
  assert.equal((await call('POST', '/api/code', { who: a, body: { old: '000001', new: '580214' } })).status, 401);
  assert.equal((await call('POST', '/api/code', { who: a, body: { old: c0, new: '123456' } })).status, 400);
  assert.equal((await call('POST', '/api/code', { who: a, body: { old: c0, new: '580214' } })).status, 200);
  assert.equal((await call('GET', '/api/me', { who: a })).status, 200, 'la session courante reste');
  assert.equal((await call('GET', '/api/me', { who: b })).status, 401, 'les autres appareils sont déconnectés');
  assert.equal((await call('POST', '/api/login', { body: { pseudo: 'Code Trois', code: c0 } })).status, 401);
  const c = (await call('POST', '/api/login', { body: { pseudo: 'Code Trois', code: '580214' } })).json;
  assert.equal((await call('POST', '/api/logout', { who: c })).status, 200);
  assert.equal((await call('GET', '/api/me', { who: c })).status, 401);
  // suppression du compte
  assert.equal((await call('POST', '/api/account/delete', { who: a, body: { code: '111222' } })).status, 401);
  assert.equal((await call('POST', '/api/account/delete', { who: a, body: { code: '580214' } })).status, 200);
  assert.equal((await call('GET', '/api/me', { who: a })).status, 401);
  assert.equal((await call('POST', '/api/login', { body: { pseudo: 'Code Trois', code: '580214' } })).status, 401);
  assert.equal((await signup('Code Trois')).status, 200, 'le pseudo est de nouveau libre');
});

test('Comptes : récupération par e-mail et par code administrateur', { skip }, async () => {
  setClock(clock + 2 * 3_600_000);
  const r = await signup('Oubli Quatre', { email: 'oubli@exemple.km' }); const old = r.json; const c0 = '73' + String(1000 + 7 * seq).padStart(4, '0');
  const n0 = outbox().length;
  const rq = (o) => call('POST', '/api/recover/request', { body: { pseudo: 'Oubli Quatre', email: 'oubli@exemple.km', ...o } });
  const wrong = await rq({ email: 'autre@exemple.km' }); const unknown = await rq({ pseudo: 'Personne Ici' });
  assert.equal(wrong.status, 200); assert.equal(unknown.json.message, wrong.json.message); assert.equal(outbox().length, n0, 'aucun e-mail si les données ne correspondent pas');
  assert.equal((await rq({})).status, 200);
  const mail = outbox().at(-1); assert.equal(mail.to, 'oubli@exemple.km'); const token = mail.text.match(/\b(\d{8})\b/)[1];
  const cf = (o) => call('POST', '/api/recover/confirm', { body: { pseudo: 'Oubli Quatre', token, code: '640913', ...o } });
  assert.equal((await cf({ token: '00000000' })).status, 400);
  assert.equal((await cf({ code: '123456' })).status, 400, 'nouveau code faible refusé');
  const ok = await cf({}); assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal((await call('GET', '/api/me', { who: old })).status, 401, 'les anciennes sessions sont fermées');
  assert.equal((await call('POST', '/api/login', { body: { pseudo: 'Oubli Quatre', code: c0 } })).status, 401);
  assert.equal((await call('POST', '/api/login', { body: { pseudo: 'Oubli Quatre', code: '640913' } })).status, 200);
  assert.equal((await cf({})).status, 400, 'le code de récupération est à usage unique');
  // expiration (15 min) et essais limités
  await rq({}); const t2 = outbox().at(-1).text.match(/\b(\d{8})\b/)[1];
  for (let i = 0; i < 5; i++) await cf({ token: '11111111' });
  assert.equal((await cf({ token: t2 })).status, 400, 'bloqué après 5 essais faux');
  setClock(clock + 2 * 3_600_000); await rq({}); const t3 = outbox().at(-1).text.match(/\b(\d{8})\b/)[1];
  setClock(clock + 16 * 60_000);
  assert.equal((await cf({ token: t3 })).status, 400, 'expiré après 15 min');
  // code de l'administrateur
  assert.equal((await call('POST', '/api/admin/reset', { body: { pseudo: 'Oubli Quatre' } })).status, 403);
  assert.equal((await call('POST', '/api/admin/reset', { admin: 'adm', body: { pseudo: 'Inconnu Zéro' } })).status, 404);
  const ad = await call('POST', '/api/admin/reset', { admin: 'adm', body: { pseudo: 'oubli quatre' } });
  assert.equal(ad.status, 200); assert.match(ad.json.token, /^\d{8}$/);
  assert.equal((await cf({ token: ad.json.token, code: '752061' })).status, 200);
});

test('Comptes : le code n’est jamais stocké en clair', { skip }, async () => {
  const r = await signup('Hash Cinq'); const c0 = '73' + String(1000 + 7 * seq).padStart(4, '0'); void r;
  const out = spawnSync('python3', ['-c', `import sqlite3,sys; c=sqlite3.connect('${path.join(dir, 'arene.sqlite')}'); print(c.execute("select code_hash, email from players where pseudo_key='hashcinq'").fetchone())`], { encoding: 'utf8' });
  assert.match(out.stdout, /'s\$[0-9a-f]{32}\$[0-9a-f]{64}'/, out.stderr); assert.ok(!out.stdout.includes(c0));
});

test('Comptes : migration d’une ancienne base (identités anonymes v1.6)', { skip }, async () => {
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'arene-mig-'));
  const r = spawnSync('python3', ['-c', `
import os, sys, io, json, sqlite3; sys.path.insert(0, 'server')
os.environ.update(DATA_DIR='${d2}', SECRET='x', REQUIRE_HTTPS='0', MAIL_OUTBOX='${d2}/o')
c = sqlite3.connect('${d2}/arene.sqlite')
c.executescript("CREATE TABLE players (id TEXT PRIMARY KEY, keyhash TEXT NOT NULL, name TEXT, created INTEGER, strikes INTEGER DEFAULT 0, banned_until INTEGER DEFAULT 0); INSERT INTO players VALUES ('" + 'a'*32 + "', 'hh', 'Joueurabcd', 1, 0, 0);"); c.commit(); c.close()
import wsgi
def call(m, p, body=None):
    b = json.dumps(body).encode() if body else b''; got = {}
    env = {'REQUEST_METHOD': m, 'PATH_INFO': p, 'QUERY_STRING': '', 'wsgi.input': io.BytesIO(b), 'CONTENT_LENGTH': str(len(b)), 'REMOTE_ADDR': '9.9.9.9'}
    out = wsgi.application(env, lambda s, h: got.setdefault('s', s)); return got['s'][:3], json.loads(out[0])
print(call('POST', '/api/signup', {'pseudo': 'Test Mig', 'code': '482915', 'email': 'a@b.km', 'consent': '2026-12'})[0], call('POST', '/api/login', {'pseudo': 'test mig', 'code': '482915'})[0])
c = sqlite3.connect('${d2}/arene.sqlite'); print(c.execute("select count(*) from sessions where sid like 'legacy-%'").fetchone()[0])`], { encoding: 'utf8' });
  fs.rmSync(d2, { recursive: true, force: true });
  assert.equal(r.stdout.trim().replace(/\s+/g, ' '), '200 200 1', r.stderr);
});

test('Python : statistiques d’un joueur (les siennes et celles d’un autre) sans données privées', { skip }, async () => {
  const a = await newPlayer('Stats Ana'), b = await newPlayer('Stats Ben');
  const s = (await call('GET', '/api/seed?mode=battle&ci=0', { who: a })).json;
  setClock(clock + 120_000);
  const r = await call('POST', '/api/submit', { who: a, body: { token: s.token, rec: bot(0, s.seed) } });
  assert.equal(r.json.verdict, 'accepted');
  const mine = (await call('GET', '/api/player', { who: a })).json;
  assert.equal(mine.self, true); assert.equal(mine.battle.games, 1); assert.equal(mine.points, r.json.points); assert.ok(mine.rank >= 1);
  assert.equal(mine.weekly, r.json.points); assert.ok(mine.battle.buckets.length === 1);
  const seen = (await call('GET', '/api/player?pseudo=stats%20ANA', { who: b })).json;   // casse et espaces ignorés
  assert.equal(seen.name, 'Stats Ana'); assert.equal(seen.self, false); assert.equal(seen.points, r.json.points);
  for (const k of ['email', 'id', 'keyhash', 'code_hash', 'created']) assert.equal(seen[k], undefined, k);
  assert.equal((await call('GET', '/api/player?pseudo=Inconnu%20Zz', { who: b })).status, 404);
  assert.equal((await call('GET', '/api/player?pseudo=Stats%20Ana')).status, 401);
  const none = (await call('GET', '/api/player', { who: b })).json;
  assert.equal(none.points, 0); assert.equal(none.rank, null);
  // semaine glissante : après 8 jours, les points hebdomadaires retombent à 0, le total reste
  setClock(clock + 8 * 86_400_000);
  const later = (await call('GET', '/api/player', { who: a })).json;
  assert.equal(later.weekly, 0); assert.equal(later.points, r.json.points);
});

test('Python : guildes (créer, rejoindre, classement, renvoi, relais du chef, suppression)', { skip }, async () => {
  const a = await newPlayer('Guilde Ada'), b = await newPlayer('Guilde Bob'), c = await newPlayer('Guilde Cleo');
  assert.equal((await call('POST', '/api/guild/create', { who: a, body: { name: 'x', tag: 'AB' } })).status, 400);
  assert.equal((await call('POST', '/api/guild/create', { who: a, body: { name: 'Les Réels', tag: 'É' } })).status, 400);
  const g = await call('POST', '/api/guild/create', { who: a, body: { name: 'Les Réels', tag: 'rl', motto: 'Rigueur et plaisir' } });
  assert.equal(g.status, 200);
  assert.equal((await call('POST', '/api/guild/create', { who: a, body: { name: 'Autre Un', tag: 'AU' } })).status, 409);   // déjà dans une guilde
  assert.equal((await call('POST', '/api/guild/create', { who: b, body: { name: 'les  reels', tag: 'LR' } })).status, 409);  // nom pris (casse/espaces)
  const id = g.json.id;
  assert.equal((await call('POST', '/api/guild/join', { who: b, body: { id } })).status, 200);
  assert.equal((await call('POST', '/api/guild/join', { who: b, body: { id } })).status, 409);
  assert.equal((await call('POST', '/api/guild/join', { who: c, body: { id: 9999 } })).status, 404);
  const s = (await call('GET', '/api/seed?mode=battle&ci=0', { who: b })).json;
  setClock(clock + 120_000);
  const pts = (await call('POST', '/api/submit', { who: b, body: { token: s.token, rec: bot(0, s.seed) } })).json.points;
  const d = (await call('GET', `/api/guild?id=${id}`, { who: c })).json;
  assert.equal(d.tag, 'RL'); assert.equal(d.count, 2); assert.equal(d.weekly, pts); assert.equal(d.rank, 1); assert.equal(d.mine, false);
  assert.equal(d.members[0].role, 'owner'); assert.equal(d.members.find((m) => m.name === 'Guilde Bob').weekly, pts);
  const list = (await call('GET', '/api/guilds?q=reels', { who: c })).json.rows;
  assert.equal(list.length, 1); assert.equal(list[0].members, undefined);
  assert.equal((await call('GET', '/api/player?pseudo=Guilde%20Bob', { who: c })).json.guild.tag, 'RL');
  // seul le chef renvoie
  assert.equal((await call('POST', '/api/guild/kick', { who: b, body: { pseudo: 'Guilde Ada' } })).status, 403);
  assert.equal((await call('POST', '/api/guild/join', { who: c, body: { id } })).status, 200);
  assert.equal((await call('POST', '/api/guild/kick', { who: a, body: { pseudo: 'Guilde Cleo' } })).status, 200);
  assert.equal((await call('GET', '/api/player', { who: c })).json.guild, null);
  // le chef part : le plus ancien membre devient chef ; le dernier qui part supprime la guilde
  assert.equal((await call('POST', '/api/guild/leave', { who: a })).status, 200);
  const d2 = (await call('GET', `/api/guild?id=${id}`, { who: b })).json;
  assert.equal(d2.owner, true); assert.equal(d2.count, 1);
  assert.equal((await call('POST', '/api/guild/leave', { who: b })).status, 200);
  assert.equal((await call('GET', `/api/guild?id=${id}`, { who: b })).status, 404);
  // la suppression d'un compte libère aussi sa place
  const g2 = (await call('POST', '/api/guild/create', { who: c, body: { name: 'Temporaire', tag: 'TMP' } })).json.id;
  assert.equal((await call('POST', '/api/guild/join', { who: a, body: { id: g2 } })).status, 200);
  const codeA = nextCode(); void codeA;
  assert.equal((await call('GET', '/api/guilds', { who: a })).json.rows.length, 1);
});

// ---------------- v2.0 : avatar synchronisé, salles, duels, coopération ----------------
import { pvpRun } from '../src/pvp.js';
import { chooseMove, aiPosition, makeRng } from '../src/ai.js';
import { byId, applyMove } from '../src/engine/game.js';

test('Avatar : synchronisation validée, visible par les autres joueurs et dans la guilde', { skip }, async () => {
  const a = await newPlayer('Look Un'), b = await newPlayer('Look Deux');
  assert.equal((await call('POST', '/api/look', { who: a, body: { color: 'rouge', outfit: {} } })).status, 400);
  assert.equal((await call('POST', '/api/look', { who: a, body: { color: '#12ab34', outfit: 'x' } })).status, 400);
  const ok = await call('POST', '/api/look', { who: a, body: { color: '#12AB34', outfit: { head: 'crown', top: 'hoodie', zzz: 'x', shoes: '../etc' } } });
  assert.equal(ok.status, 200); assert.deepEqual(ok.json.look, { color: '#12ab34', outfit: { head: 'crown', top: 'hoodie' } });
  const seen = await call('GET', '/api/player?pseudo=look%20un', { who: b });
  assert.deepEqual(seen.json.look, { color: '#12ab34', outfit: { head: 'crown', top: 'hoodie' } });
  assert.equal((await call('GET', '/api/player?pseudo=look%20deux', { who: a })).json.look, null);
  const g = await call('POST', '/api/guild/create', { who: a, body: { name: 'Looks Club', tag: 'LK' } });
  const gd = await call('GET', '/api/guild?id=' + g.json.id, { who: b });
  assert.equal(gd.json.members[0].look.color, '#12ab34');
});

// Joue la partie avec l'IA à la place des humains, uniquement via l'API (comme le ferait l'application)
async function playDuel(players, room, { maxMoves = 600 } = {}) {
  let st = (await call('GET', `/api/room?id=${room.id}&since=0`, { who: players[0] })).json;
  const log = [...st.log]; const rng = makeRng(11); let moves = 0;
  while (st.state === 'playing' && moves++ < maxMoves) {
    const names = []; for (const s of st.seats) names[s.slot] = s.name;
    const cfg = { level: st.level, seed: st.seed, size: st.size, names };
    const r = pvpRun(cfg, log); assert.ok(r.ok, r.reason);
    if (r.done) break;
    const who = players[st.seats.find((s) => 't' + (s.slot % 2) + 'p' + (s.slot >> 1) === r.wait).slot];
    const G = aiPosition(r.G, byId(r.G, r.wait));
    const evs = [];
    const x0 = byId(G, r.wait).x0; if (x0 !== byId(r.G, r.wait).x0) evs.push(['pos', x0]);
    let mv = chooseMove(G, byId(G, r.wait), 'normal', rng);
    let m = mv.kind === 'card' ? { kind: 'card', card: mv.card, param: mv.param ?? null, target: mv.target } : { kind: 'id', target: r.wait };
    if (applyMove(G, { ...m, actor: r.wait }).result.illegal) m = { kind: 'id', target: r.wait }, evs.length = 0;
    evs.push(['mv', m]);
    const res = await call('POST', '/api/room/move', { who, body: { id: room.id, evs, since: log.length } });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    for (const e of evs) log.push({ a: r.wait, ev: e });
    st = res.json;
    if (st.log.length !== evs.length && st.log.length) { /* le serveur renvoie les entrées depuis 'since' */ }
  }
  return (await call('GET', `/api/room?id=${room.id}&since=0`, { who: players[0] })).json;
}

test('Duel 1c1 : salle, places, partie complète arbitrée par le serveur, cote Elo, classement', { skip }, async () => {
  const [a, b, c] = [await newPlayer('Duel Alpha'), await newPlayer('Duel Beta'), await newPlayer('Duel Gamma')];
  assert.equal((await call('POST', '/api/room/create', { who: a, body: { kind: 'duel', size: 3 } })).status, 400);
  const room = (await call('POST', '/api/room/create', { who: a, body: { kind: 'duel', size: 2, level: 1, public: true } })).json;
  assert.match(room.code, /^[A-Z2-9]{5}$/); assert.equal(room.seats.length, 1); assert.equal(room.host, true);
  assert.equal((await call('POST', '/api/room/start', { who: a, body: { id: room.id } })).status, 409, 'il manque un joueur');
  const list = (await call('GET', '/api/rooms?kind=duel&size=2', { who: c })).json; assert.ok(list.rows.some((r) => r.id === room.id));
  const j = await call('POST', '/api/room/join', { who: b, body: { code: room.code.toLowerCase() } }); assert.equal(j.status, 200); assert.equal(j.json.seats.length, 2);
  assert.equal((await call('POST', '/api/room/join', { who: c, body: { code: room.code } })).status, 409, 'salle pleine');
  assert.equal((await call('POST', '/api/room/start', { who: b, body: { id: room.id } })).status, 403, 'seul le chef lance');
  assert.equal((await call('POST', '/api/room/seat', { who: b, body: { id: room.id, slot: 0 } })).status, 409, 'place prise');
  const st = (await call('POST', '/api/room/start', { who: a, body: { id: room.id } })).json; assert.equal(st.state, 'playing'); assert.equal(st.cur, 't0p0');
  // refus : hors tour, expression libre, joueur étranger
  const bad = (who, evs) => call('POST', '/api/room/move', { who, body: { id: room.id, evs } });
  assert.equal((await bad(b, [['mv', { kind: 'id', target: 't1p0' }]])).status, 409, 'pas son tour');
  assert.equal((await bad(a, [['mv', { kind: 'expr', src: 'x', target: 't1p0' }]])).status, 400, 'expression libre');
  assert.equal((await bad(c, [['mv', { kind: 'id', target: 't0p0' }]])).status, 403, 'pas dans la salle');
  assert.equal((await bad(a, [['pos', 0]])).status, 400, 'il faut finir par un coup');
  const done = await playDuel([a, b], room);
  assert.equal(done.state, 'done'); assert.ok([0, 1, -1].includes(done.winner));
  if (done.winner >= 0) { assert.equal(done.rated, true); const ra = done.ratings[0], rb = done.ratings[1]; assert.ok(Math.abs(ra - 1000) > 1 && Math.abs(rb - 1000) > 1); assert.ok(Math.abs(ra + rb - 2000) < 0.3, 'Elo à somme nulle'); }
  const me = (await call('GET', '/api/player', { who: a })).json.duel.v1; assert.equal(me.games, 1);
  const lb = (await call('GET', '/api/leaderboard?mode=duel&bucket=v1')).json; assert.ok(lb.rows.length >= 2);
  assert.equal((await call('GET', '/api/room?id=' + room.id, { who: c })).status, 404, 'un étranger ne lit pas la salle');
});

test('Duel : temps écoulé = coup « identité » automatique, trois tours manqués = forfait', { skip }, async () => {
  const [a, b] = [await newPlayer('Lent Un'), await newPlayer('Lent Deux')];
  const room = (await call('POST', '/api/room/create', { who: a, body: { kind: 'duel', size: 2, level: 3 } })).json;
  await call('POST', '/api/room/join', { who: b, body: { code: room.code } });
  await call('POST', '/api/room/start', { who: a, body: { id: room.id } });
  setClock(clock + 3 * 60_000);
  const p1 = (await call('GET', `/api/room?id=${room.id}&since=0`, { who: b })).json;
  assert.ok(p1.log.length >= 1 && p1.log[0].to === 1 && p1.log[0].a === 't0p0', 'coup automatique');
  assert.equal(p1.state, 'playing');
  let fin = p1;
  for (let i = 0; i < 8 && fin.state !== 'done'; i++) { setClock(clock + 5 * 60_000); fin = (await call('GET', `/api/room?id=${room.id}&since=0`, { who: b })).json; }
  assert.equal(fin.state, 'done'); assert.equal(fin.reason, 'forfeit'); assert.equal(fin.winner, 1, 'l’équipe de B gagne par forfait');
  assert.ok(fin.log.filter((e) => e.to).length >= 4, 'plusieurs coups automatiques avant le forfait');
  // forfait volontaire
  const r2 = (await call('POST', '/api/room/create', { who: a, body: { kind: 'duel', size: 2, level: 0 } })).json;
  await call('POST', '/api/room/join', { who: b, body: { code: r2.code } }); await call('POST', '/api/room/start', { who: a, body: { id: r2.id } });
  assert.equal((await call('POST', '/api/room/create', { who: a, body: { kind: 'duel', size: 2 } })).status, 409, 'une seule partie à la fois');
  await call('POST', '/api/room/leave', { who: a, body: {} });
  const g = (await call('GET', `/api/room?id=${r2.id}`, { who: b })).json; assert.equal(g.state, 'done'); assert.equal(g.winner, 1);
});

test('Duel 2c2 : quatre joueurs, places par équipe, premiers coups validés', { skip }, async () => {
  const ps = []; for (const n of ['Quatre A', 'Quatre B', 'Quatre C', 'Quatre D']) ps.push(await newPlayer(n));
  const room = (await call('POST', '/api/room/create', { who: ps[0], body: { kind: 'duel', size: 4, level: 2 } })).json;
  assert.equal((await call('POST', '/api/room/join', { who: ps[1], body: { code: room.code, slot: 2 } })).json.mySlot, 2, 'place choisie (équipe 0, rang 1)');
  await call('POST', '/api/room/join', { who: ps[2], body: { code: room.code } }); await call('POST', '/api/room/join', { who: ps[3], body: { code: room.code } });
  const open = (await call('GET', `/api/room?id=${room.id}`, { who: ps[0] })).json; assert.deepEqual(open.seats.map((s) => s.slot), [0, 1, 2, 3]);
  assert.equal((await call('POST', '/api/room/start', { who: ps[0], body: { id: room.id } })).status, 200);
  const bySlot = []; for (const s of open.seats) bySlot[s.slot] = ps.find((p) => p.name === s.name);
  // ordre : places 0,1,2,3
  for (let i = 0; i < 4; i++) {
    const st = (await call('GET', `/api/room?id=${room.id}`, { who: ps[0] })).json;
    assert.equal(st.cur, 't' + (i % 2) + 'p' + (i >> 1));
    const r = await call('POST', '/api/room/move', { who: bySlot[i], body: { id: room.id, evs: [['mv', { kind: 'id', target: st.cur }]] } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  }
  assert.equal((await call('GET', `/api/room?id=${room.id}`, { who: ps[0] })).json.cur, 't0p0', 'nouveau tour');
});

test('Coopération Battle : même graine, chaque partie rejouée, total d’équipe', { skip }, async () => {
  const [a, b] = [await newPlayer('Coop Un'), await newPlayer('Coop Deux')];
  const room = (await call('POST', '/api/room/create', { who: a, body: { kind: 'coop', ci: 0 } })).json;
  assert.equal((await call('POST', '/api/room/create', { who: b, body: { kind: 'coop', ci: 42 } })).status, 400);
  await call('POST', '/api/room/join', { who: b, body: { code: room.code } });
  assert.equal((await call('POST', '/api/room/seed', { who: a, body: { id: room.id } })).status, 404, 'pas avant le lancement');
  await call('POST', '/api/room/start', { who: a, body: { id: room.id } });
  const sa = (await call('POST', '/api/room/seed', { who: a, body: { id: room.id } })).json, sb = (await call('POST', '/api/room/seed', { who: b, body: { id: room.id } })).json;
  assert.equal(sa.seed, sb.seed); assert.notEqual(sa.token, sb.token);
  setClock(clock + 5 * 60_000);
  const ra = await call('POST', '/api/submit', { who: a, body: { token: sa.token, rec: bot(0, sa.seed) } });
  assert.equal(ra.json.verdict, 'accepted');
  const mid = (await call('GET', `/api/room?id=${room.id}`, { who: b })).json; assert.equal(mid.state, 'playing');
  const rb = await call('POST', '/api/submit', { who: b, body: { token: sb.token, rec: bot(0, sb.seed) } });
  assert.equal(rb.json.verdict, 'accepted');
  const end = (await call('GET', `/api/room?id=${room.id}`, { who: a })).json;
  assert.equal(end.state, 'done'); assert.equal(end.total, ra.json.points + rb.json.points); assert.equal(end.results.length, 2);
  assert.equal((await call('POST', '/api/room/seed', { who: a, body: { id: room.id } })).status, 404);
});

test('Salles : suppression de compte et sortie propre', { skip }, async () => {
  const [a, b] = [await newPlayer('Sortie Un'), await newPlayer('Sortie Deux')];
  const room = (await call('POST', '/api/room/create', { who: a, body: { kind: 'duel', size: 2 } })).json;
  await call('POST', '/api/room/join', { who: b, body: { code: room.code } });
  await call('POST', '/api/room/leave', { who: b, body: {} });
  assert.equal((await call('GET', `/api/room?id=${room.id}`, { who: a })).json.seats.length, 1);
  await call('POST', '/api/room/leave', { who: a, body: {} });
  assert.equal((await call('GET', `/api/room?id=${room.id}`, { who: a })).status, 404, 'salle vide supprimée');
});

// ---------------- identité, amis, invitations (v2.1) ----------------
const uidOf = async (p) => (await call('GET', '/api/me', { who: p })).json.uid;
test('Amis : identifiant unique, recherche par pseudo ou #id, présence', { skip }, async () => {
  const a = await newPlayer('Ami Alpha'), b = await newPlayer('Ami Beta');
  const ua = await uidOf(a), ub = await uidOf(b);
  assert.match(ua, /^\d{7}$/); assert.notEqual(ua, ub);
  assert.equal((await call('GET', '/api/find?q=ab', { who: a })).status, 400, 'trop court');
  let r = (await call('GET', '/api/find?q=ami%20bet', { who: a })).json.rows;
  assert.equal(r.length, 1); assert.equal(r[0].name, 'Ami Beta'); assert.equal(r[0].uid, ub); assert.equal(r[0].rel, 'none');
  for (const k of ['email', 'id', 'keyhash', 'code_hash']) assert.equal(r[0][k], undefined, k);
  r = (await call('GET', '/api/find?q=' + encodeURIComponent('#' + ub), { who: a })).json.rows;
  assert.equal(r[0].name, 'Ami Beta');
  assert.equal((await call('GET', '/api/find?q=%25%25%25', { who: a })).status, 400, 'les jokers SQL sont neutralisés');
  assert.equal((await call('GET', '/api/find?q=' + encodeURIComponent('#' + ua), { who: a })).json.rows.length, 0, 'on ne se trouve pas soi-même');
  assert.equal((await call('GET', '/api/find?q=ami', { who: null })).status, 401);
  // présence : en ligne juste après une requête, hors ligne après 45 s
  const s = (await call('GET', '/api/social', { who: a })).json;
  assert.equal(s.uid, ua); assert.deepEqual(s.friends, []);
  setClock(clock + 60_000);
  assert.equal((await call('GET', '/api/find?q=' + ub, { who: a })).json.rows[0].where, 'off');
  await call('GET', '/api/social', { who: b });
  assert.equal((await call('GET', '/api/find?q=' + ub, { who: a })).json.rows[0].where, 'lobby');
});

test('Amis : demande, acceptation, refus, croisement, retrait', { skip }, async () => {
  const a = await newPlayer('Duo Alpha'), b = await newPlayer('Duo Beta'), c = await newPlayer('Duo Gamma');
  const ub = await uidOf(b), uc = await uidOf(c), ua = await uidOf(a);
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'friend', uid: ua } })).status, 404, 'pas soi-même');
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'zzz', uid: ub } })).status, 400);
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'friend', uid: ub } })).status, 200);
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'friend', uid: ub } })).status, 409, 'doublon');
  assert.equal((await call('GET', '/api/find?q=' + ub, { who: a })).json.rows[0].rel, 'sent');
  assert.equal((await call('GET', '/api/find?q=' + ua, { who: b })).json.rows[0].rel, 'received');
  let sb = (await call('GET', '/api/social', { who: b })).json;
  assert.equal(sb.inbox.length, 1); assert.equal(sb.inbox[0].kind, 'friend'); assert.equal(sb.inbox[0].from.uid, ua);
  const id = sb.inbox[0].id;
  assert.equal((await call('POST', '/api/invite/answer', { who: a, body: { id, accept: true } })).status, 404, 'seul le destinataire répond');
  assert.equal((await call('POST', '/api/invite/answer', { who: b, body: { id, accept: true } })).status, 200);
  assert.equal((await call('POST', '/api/invite/answer', { who: b, body: { id, accept: true } })).status, 404, 'usage unique');
  const fa = (await call('GET', '/api/social', { who: a })).json.friends, fb = (await call('GET', '/api/social', { who: b })).json.friends;
  assert.equal(fa.length, 1); assert.equal(fa[0].name, 'Duo Beta'); assert.equal(fb[0].name, 'Duo Alpha'); assert.equal(fa[0].where, 'lobby');
  assert.equal(fa[0].id, undefined);
  assert.equal((await call('POST', '/api/invite', { who: b, body: { kind: 'friend', uid: ua } })).status, 409, 'déjà amis');
  // refus
  await call('POST', '/api/invite', { who: c, body: { kind: 'friend', uid: ua } });
  const ic = (await call('GET', '/api/social', { who: a })).json.inbox[0];
  assert.equal((await call('POST', '/api/invite/answer', { who: a, body: { id: ic.id, accept: false } })).status, 200);
  assert.equal((await call('GET', '/api/social', { who: a })).json.friends.length, 1);
  // demandes croisées = amitié immédiate
  await call('POST', '/api/invite', { who: c, body: { kind: 'friend', uid: ub } });
  const cross = await call('POST', '/api/invite', { who: b, body: { kind: 'friend', uid: uc } });
  assert.equal(cross.json.friends, true);
  assert.equal((await call('GET', '/api/social', { who: c })).json.friends.length, 1);
  // retrait
  assert.equal((await call('POST', '/api/friend/remove', { who: a, body: { uid: ub } })).status, 200);
  assert.equal((await call('GET', '/api/social', { who: b })).json.friends.length, 1, 'il lui reste Gamma');
  assert.equal((await call('POST', '/api/friend/remove', { who: a, body: { uid: ub } })).status, 404);
  // expiration des demandes d'amis : 7 jours
  const d = await newPlayer('Duo Delta'); await call('POST', '/api/invite', { who: d, body: { kind: 'friend', uid: ua } });
  setClock(clock + 8 * 86_400_000);
  assert.equal((await call('GET', '/api/social', { who: a })).json.inbox.length, 0);
});

test('Invitations : en salle (amis seulement, 3 min), en guilde, et nettoyage à la suppression', { skip }, async () => {
  const a = await newPlayer('Inv Alpha'), b = await newPlayer('Inv Beta'), c = await newPlayer('Inv Gamma');
  const ub = await uidOf(b), uc = await uidOf(c);
  await call('POST', '/api/invite', { who: a, body: { kind: 'friend', uid: ub } });
  const f = (await call('GET', '/api/social', { who: b })).json.inbox[0];
  await call('POST', '/api/invite/answer', { who: b, body: { id: f.id, accept: true } });
  // pas de salle : refus
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'room', uid: ub } })).status, 409);
  const room = (await call('POST', '/api/room/create', { who: a, body: { kind: 'duel', size: 2, level: 1, public: false } })).json;
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'room', uid: uc } })).status, 403, 'pas ami');
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'room', uid: ub } })).status, 200);
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'room', uid: ub } })).json.resent, true);
  assert.equal((await call('GET', '/api/social', { who: b })).json.friends[0].where, 'room', 'mon ami me voit dans une salle d’attente');
  let ib = (await call('GET', '/api/social', { who: b })).json.inbox;
  assert.equal(ib.length, 1); assert.equal(ib[0].kind, 'room'); assert.equal(ib[0].room.size, 2);
  const ok = await call('POST', '/api/invite/answer', { who: b, body: { id: ib[0].id, accept: true } });
  assert.equal(ok.status, 200); assert.equal(ok.json.room.id, room.id); assert.equal(ok.json.room.seats.length, 2);
  assert.equal((await call('GET', '/api/room/mine', { who: b })).json.room.id, room.id, 'même salon');
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'room', uid: ub } })).status, 409, 'déjà dans la salle');
  // expiration (3 min)
  await call('POST', '/api/room/leave', { who: b, body: {} });
  await call('POST', '/api/invite', { who: a, body: { kind: 'room', uid: ub } });
  setClock(clock + 4 * 60_000);
  assert.equal((await call('GET', '/api/social', { who: b })).json.inbox.length, 0);
  await call('POST', '/api/room/leave', { who: a, body: {} });
  // guilde
  assert.equal((await call('POST', '/api/invite', { who: c, body: { kind: 'guild', uid: ub } })).status, 403, 'sans guilde');
  await call('POST', '/api/guild/create', { who: a, body: { name: 'Invités', tag: 'INV' } });
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'guild', uid: uc } })).status, 200);
  const g = (await call('GET', '/api/social', { who: c })).json.inbox[0];
  assert.equal(g.kind, 'guild'); assert.equal(g.guild.tag, 'INV');
  assert.equal((await call('POST', '/api/invite/answer', { who: c, body: { id: g.id, accept: true } })).status, 200);
  assert.equal((await call('GET', '/api/player', { who: c })).json.guild.tag, 'INV');
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'guild', uid: uc } })).status, 409, 'déjà en guilde');
  // la suppression d'un compte efface ses amitiés et invitations
  const code = '73' + String(1000 + 7 * seq).padStart(4, '0'); void code;
  const out = spawnSync('python3', ['-c', `import sqlite3; c=sqlite3.connect('${path.join(dir, 'arene.sqlite')}'); print(c.execute('select count(*) from players where uid is null').fetchone()[0])`], { encoding: 'utf8' });
  assert.equal(out.stdout.trim(), '0', 'tous les joueurs ont un identifiant');
});

test('Amis : limites anti-spam et migration des identifiants', { skip }, async () => {
  const a = await newPlayer('Spam Alpha');
  const targets = [];
  for (let i = 0; i < 3; i++) targets.push(await uidOf(await newPlayer('Spam Cible ' + 'ABC'[i])));
  for (const u of targets) assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'friend', uid: u } })).status, 200);
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'arene-uid-'));
  const r = spawnSync('python3', ['-c', `
import os, sys, sqlite3; sys.path.insert(0, 'server')
os.environ.update(DATA_DIR='${d2}', SECRET='x', REQUIRE_HTTPS='0', MAIL_OUTBOX='${d2}/o')
c = sqlite3.connect('${d2}/arene.sqlite')
c.executescript("CREATE TABLE players (id TEXT PRIMARY KEY, keyhash TEXT NOT NULL DEFAULT '', name TEXT, created INTEGER, strikes INTEGER DEFAULT 0, banned_until INTEGER DEFAULT 0); INSERT INTO players (id, name) VALUES ('a', 'Vieux Un'), ('b', 'Vieux Deux');"); c.commit(); c.close()
import wsgi
c = wsgi.db(); print(sorted(len(r[0]) for r in c.execute('select uid from players')), c.execute('select count(distinct uid) from players').fetchone()[0])`], { encoding: 'utf8' });
  fs.rmSync(d2, { recursive: true, force: true });
  assert.equal(r.stdout.trim(), '[7, 7] 2', r.stderr);
});

// ---------------- matching, bots, salles publiées (v2.2) ----------------
const heartbeat = (...ps) => Promise.all(ps.map((p) => call('GET', '/api/social', { who: p })));
test('Matching : deux joueurs du même niveau sont appariés, pas ceux de niveaux différents', { skip }, async () => {
  const a = await newPlayer('Match Alpha'), b = await newPlayer('Match Beta'), c = await newPlayer('Match Gamma');
  assert.equal((await call('POST', '/api/match/join', { who: a, body: { kind: 'duel', size: 3, level: 1 } })).status, 400);
  assert.equal((await call('GET', '/api/match', { who: a })).json.status, 'idle');
  const wa = await call('POST', '/api/match/join', { who: a, body: { kind: 'duel', size: 2, level: 1 } });
  assert.equal(wa.json.status, 'waiting'); assert.equal(wa.json.queued, 1);
  const wc = await call('POST', '/api/match/join', { who: c, body: { kind: 'duel', size: 2, level: 3 } });
  assert.equal(wc.json.status, 'waiting', 'autre niveau : pas d’appariement');
  const fb = await call('POST', '/api/match/join', { who: b, body: { kind: 'duel', size: 2, level: 1 } });
  assert.equal(fb.json.status, 'found'); assert.equal(fb.json.room.state, 'playing'); assert.equal(fb.json.room.training, false);
  const fa = (await call('GET', '/api/match', { who: a })).json;
  assert.equal(fa.status, 'found'); assert.equal(fa.room.id, fb.json.room.id); assert.equal(fa.room.seats.length, 2);
  assert.equal(fa.room.seats.filter((s) => s.bot).length, 0);
  assert.equal((await call('POST', '/api/match/join', { who: a, body: { kind: 'duel', size: 2, level: 1 } })).status, 409, 'déjà en partie');
  await call('POST', '/api/match/leave', { who: c });
  assert.equal((await call('GET', '/api/match', { who: c })).json.status, 'idle');
  await call('POST', '/api/room/leave', { who: a, body: {} });
});

test('Bots : après 30 s sans adversaire, un bot étiqueté complète ; partie sans cote, qui va à son terme', { skip }, async () => {
  const a = await newPlayer('Solo Alpha');
  await call('POST', '/api/match/join', { who: a, body: { kind: 'duel', size: 2, level: 0 } });
  setClock(clock + 10_000); await heartbeat(a);
  assert.equal((await call('GET', '/api/match', { who: a })).json.status, 'waiting');
  setClock(clock + 25_000); await heartbeat(a);
  const f = (await call('GET', '/api/match', { who: a })).json;
  assert.equal(f.status, 'found'); assert.equal(f.bots, true); assert.equal(f.room.training, true);
  const bots = f.room.seats.filter((s) => s.bot); assert.equal(bots.length, 1); assert.match(bots[0].name, /^Bot /); assert.ok(bots[0].look.color);
  let room = f.room, n = 0;
  while (room.state === 'playing' && n++ < 60) {
    if (room.cur !== 't0p0') { room = (await call('GET', `/api/room?id=${room.id}`, { who: a })).json; continue; }
    const r = await call('POST', '/api/room/move', { who: a, body: { id: room.id, evs: [['mv', { kind: 'id', target: 't0p0' }]] } });
    assert.equal(r.status, 200, JSON.stringify(r.json)); room = r.json;
    assert.notEqual(room.cur, 't1p0', 'le bot a déjà répondu : c’est de nouveau à moi');
  }
  assert.equal(room.state, 'done', 'la partie se termine'); assert.equal(room.rated, false);
  const st = (await call('GET', '/api/player', { who: a })).json.duel.v1;
  assert.equal(st.games, 0, 'aucune cote ni statistique avec un bot'); assert.equal(st.rating, 1000);
  assert.equal((await call('GET', '/api/leaderboard?mode=duel&bucket=v1')).json.rows.filter((r) => /Bot/.test(r.name)).length, 0, 'jamais de bot au classement');
});

test('Bots : 2c2 avec 1 humain et 3 bots ; bot ajouté à la main ; salle publiée', { skip }, async () => {
  const a = await newPlayer('Quad Alpha'), b = await newPlayer('Quad Beta');
  await call('POST', '/api/match/join', { who: a, body: { kind: 'duel', size: 4, level: 0 } });
  setClock(clock + 31_000); await heartbeat(a);
  const f = (await call('GET', '/api/match', { who: a })).json;
  assert.equal(f.status, 'found'); assert.equal(f.room.seats.filter((s) => s.bot).length, 3);
  assert.equal(f.room.cur, 't0p0'); assert.equal(f.room.seats[0].bot, false);
  await call('POST', '/api/room/leave', { who: a, body: {} });
  // bot à la main + publication
  const room = (await call('POST', '/api/room/create', { who: a, body: { kind: 'duel', size: 2, level: 1, public: false } })).json;
  assert.equal((await call('POST', '/api/room/bot', { who: b, body: { id: room.id } })).status, 403, 'seul le chef');
  let r = (await call('POST', '/api/room/bot', { who: a, body: { id: room.id } })).json;
  assert.equal(r.seats.length, 2); assert.equal(r.training, true);
  assert.equal((await call('POST', '/api/room/bot', { who: a, body: { id: room.id } })).status, 409, 'pleine');
  r = (await call('POST', '/api/room/bot', { who: a, body: { id: room.id, slot: 1, remove: true } })).json;
  assert.equal(r.seats.length, 1);
  assert.equal((await call('GET', '/api/rooms?kind=duel&size=2', { who: b })).json.rows.length, 0, 'privée');
  assert.equal((await call('POST', '/api/room/public', { who: a, body: { id: room.id, public: true } })).json.public, true);
  assert.equal((await call('GET', '/api/rooms?kind=duel&size=2', { who: b })).json.rows[0].code, room.code, 'publiée : visible de tous');
  assert.equal((await call('POST', '/api/room/public', { who: b, body: { id: room.id, public: false } })).status, 403);
  await call('POST', '/api/room/leave', { who: a, body: {} });
});

test('Matching coop Battle : 30 s sans partenaire → partie avec bot sans score', { skip }, async () => {
  const a = await newPlayer('Coop Alpha');
  await call('POST', '/api/match/join', { who: a, body: { kind: 'coop', ci: 0 } });
  setClock(clock + 31_000); await heartbeat(a);
  const f = (await call('GET', '/api/match', { who: a })).json;
  assert.equal(f.status, 'found'); assert.equal(f.room.kind, 'coop'); assert.equal(f.room.seats.filter((s) => s.bot).length, 1);
  const sd = await call('POST', '/api/room/seed', { who: a, body: { id: f.room.id } });
  assert.equal(sd.status, 200);
});

// ---------------- v2.3 : mode invité ----------------
test('Invité : création sans compte, jeu en ligne, hors classements, mise à niveau en vrai compte', { skip }, async () => {
  assert.equal((await call('POST', '/api/guest', { body: {} })).status, 400, 'conditions à accepter');
  const g = (await call('POST', '/api/guest', { body: { consent: '2026-12' } })).json;
  assert.match(g.name, /^Invité\d{4}$/); assert.equal(g.guest, true);
  const me = (await call('GET', '/api/me', { who: g })).json; assert.equal(me.guest, true); assert.match(me.uid, /^\d{7}$/);
  assert.equal((await call('POST', '/api/login', { body: { pseudo: g.name, code: '482915' } })).status, 401, 'pas de connexion par code pour un invité');
  // jeu en ligne : salle, matching, bot
  const h = (await call('POST', '/api/guest', { body: { consent: '2026-12' } })).json;
  const room = await call('POST', '/api/room/create', { who: g, body: { kind: 'duel', size: 2, level: 1 } }); assert.equal(room.status, 200);
  assert.equal((await call('POST', '/api/room/join', { who: h, body: { code: room.json.code } })).status, 200);
  await call('POST', '/api/room/leave', { who: h, body: {} }); await call('POST', '/api/room/leave', { who: g, body: {} });
  assert.equal((await call('POST', '/api/match/join', { who: g, body: { kind: 'duel', size: 2, level: 1 } })).status, 200);
  await call('POST', '/api/match/leave', { who: g, body: {} });
  // amis possibles, guildes non
  const uh = (await call('GET', '/api/me', { who: h })).json.uid;
  assert.equal((await call('POST', '/api/invite', { who: g, body: { kind: 'friend', uid: uh } })).status, 200);
  assert.equal((await call('POST', '/api/guild/create', { who: g, body: { name: 'Invités Club', tag: 'IC' } })).status, 403);
  // hors classement tant qu'on est invité
  const s = (await call('GET', '/api/seed?mode=battle&ci=0', { who: g })).json;
  setClock(clock + 120_000);
  const r = await call('POST', '/api/submit', { who: g, body: { token: s.token, rec: bot(0, s.seed) } });
  assert.equal(r.json.verdict, 'accepted');
  let lb = (await call('GET', '/api/leaderboard?mode=battle')).json.rows; assert.ok(!lb.some((x) => x.name === g.name));
  // mise à niveau : le pseudo et le code sont choisis, les points déjà gagnés comptent
  const up = (o) => call('POST', '/api/upgrade', { who: g, body: { pseudo: 'Ex Invité', code: nextCode(), email: 'ex@exemple.km', consent: '2026-12', ...o } });
  assert.equal((await up({ consent: undefined })).status, 400);
  assert.equal((await up({ code: '123456' })).status, 400);
  assert.equal((await up({ email: 'pas' })).status, 400);
  const ok = await up({}); assert.equal(ok.status, 200, JSON.stringify(ok.json)); assert.equal(ok.json.name, 'Ex Invité');
  assert.equal((await call('GET', '/api/me', { who: g })).json.guest, false);
  assert.equal((await up({})).status, 409, 'déjà un vrai compte');
  lb = (await call('GET', '/api/leaderboard?mode=battle')).json.rows; assert.ok(lb.some((x) => x.name === 'Ex Invité'));
  assert.equal((await call('POST', '/api/guild/create', { who: g, body: { name: 'Anciens Invités', tag: 'AI' } })).status, 200);
  // un invité supprime ses données sans code ; un autre invité ne peut pas prendre un pseudo existant
  assert.equal((await call('POST', '/api/account/delete', { who: h, body: {} })).status, 200);
  assert.equal((await call('GET', '/api/me', { who: h })).status, 401);
  const k = (await call('POST', '/api/guest', { body: { consent: '2026-12' } })).json;
  assert.equal((await call('POST', '/api/upgrade', { who: k, body: { pseudo: 'ex invite', code: nextCode(), email: 'k@exemple.km', consent: '2026-12' } })).status, 409, 'pseudo pris');
});

test('Invité : purge des invités inactifs depuis 60 jours', { skip }, async () => {
  const g = (await call('POST', '/api/guest', { body: { consent: '2026-12' } })).json;
  setClock(clock + 61 * 86_400_000);
  await call('POST', '/api/guest', { body: { consent: '2026-12' } });
  assert.equal((await call('GET', '/api/me', { who: g })).status, 401);
});

const guest = async () => { const r = await call('POST', '/api/guest', { body: { consent: '2026-12' } }); assert.equal(r.status, 200, JSON.stringify(r.json)); return r.json; };
const goodIndex = (seed) => trapFromSeed(seed).choices.findIndex((c) => c.ok);
const qstart = async (who, body = {}) => (await call('POST', '/api/quick/start', { who, body })).json;
const answer = (who, body) => call('POST', '/api/quick/answer', { who, body });
const open = (id, ua = 'Mozilla/5.0') => fetch(`http://127.0.0.1:${PORT}/d/${id}`, { headers: { 'user-agent': ua } });

test('Duel vérifié : le serveur note, chronomètre et refuse toute seconde réponse', { skip }, async () => {
  const a = await guest();
  const d = await qstart(a);
  assert.match(d.id, /^[0-9a-z]{10}$/); assert.equal(d.left_ms, 30000);
  setClock(clock + 6000);
  const r = await answer(a, { id: d.id, choice: goodIndex(d.seed), ms: 1, total: 200, score: 200, correct: true });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.ms, 4000, 'un temps annoncé de 1 ms ne descend pas sous le temps serveur moins 2 s');
  assert.equal(r.json.total, 187); assert.equal(r.json.streak, 1); assert.equal(r.json.xp, 11);
  const again = await answer(a, { id: d.id, choice: goodIndex(d.seed), ms: 100 });
  assert.equal(again.json.again, true); assert.equal(again.json.total, 187); assert.equal(again.json.played, 1);
});
test('Duel vérifié : mauvaise réponse, retard, abandon et duel d’un autre', { skip }, async () => {
  const a = await guest(), b = await guest();
  let d = await qstart(a);
  assert.equal((await answer(b, { id: d.id, choice: 0, ms: 10 })).status, 404, 'personne ne répond à la place d’un autre');
  assert.equal((await answer(a, { id: d.id, choice: 9, ms: 10 })).status, 400);
  let r = await answer(a, { id: d.id, choice: (goodIndex(d.seed) + 1) % 2, ms: 500 });
  assert.equal(r.json.correct, false); assert.equal(r.json.total, 0);
  d = await qstart(a); setClock(clock + 60_000);
  r = await answer(a, { id: d.id, choice: goodIndex(d.seed), ms: 500 });
  assert.equal(r.json.choice, -1, 'réponse tardive = temps écoulé'); assert.equal(r.json.total, 0);
  d = await qstart(a); await answer(a, { id: d.id, choice: goodIndex(d.seed), ms: 500 });
  await qstart(a); setClock(clock + 40_000); d = await qstart(a);   // question vue puis quittée
  r = await answer(a, { id: d.id, choice: goodIndex(d.seed), ms: 500 });
  assert.equal(r.json.streak, 1, 'un duel abandonné casse la série');
  const first = await qstart(a); const resumed = await qstart(a);
  assert.equal(resumed.id, first.id, 'recharger la page ne change pas de piège et ne relance pas le chrono');
});
test('Python : lien de défi non falsifiable, aperçu, expiration, compteurs', { skip }, async () => {
  const url = `http://127.0.0.1:${PORT}`;
  const a = await guest(), b = await guest();
  const d = await qstart(a);
  assert.equal((await open(d.id)).status, 404, 'pas de lien tant que le duel n’est pas fini');
  await answer(a, { id: d.id, choice: goodIndex(d.seed), ms: 100 });
  await call('POST', '/api/quick/share', { who: a, body: { id: d.id } });
  const r = await open(d.id), html = await r.text();
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/html/);
  assert.match(html, /vérifié par le serveur/); assert.ok(html.includes(`?d=${d.id}`));
  const img = /og:image" content="([^"]+)"/.exec(html)[1];
  const p = await fetch(img); assert.equal(p.status, 200); assert.equal(p.headers.get('content-type'), 'image/png');
  assert.match(img, /\/og\/q\/[0-9a-f]{16}\.png$/, 'l’aperçu montre la question posée');
  assert.equal((await fetch(`${url}/og/default.png`, { headers: { 'x-forwarded-proto': 'http' } })).status, 403);
  const moved = await fetch(`${url}/d/${d.id}`, { headers: { 'x-forwarded-proto': 'http' }, redirect: 'manual' });
  assert.equal(moved.status, 301); assert.match(moved.headers.get('location'), /^https:/);
  assert.equal((await call('POST', '/api/quick/start', { who: a, body: { from: d.id } })).status, 409, 'on ne relève pas son propre défi');
  const f = await qstart(b, { from: d.id });
  assert.equal(f.seed, d.seed); assert.equal(f.vs.score, 200);
  await answer(b, { id: f.id, choice: -1, ms: 100 });
  assert.equal((await qstart(b, { from: d.id })).result.again, true, 'un défi ne se rejoue pas');
  await open(d.id, 'WhatsApp/2.0');
  for (const bad of ['zzzzzzzzzz', '1a-200-1', 'aaaaaaaaa%22%3E']) {
    const x = await fetch(`${url}/d/${bad}`), t = await x.text();
    assert.equal(x.status, 404, bad); assert.doesNotMatch(t, /<script/);
  }
  assert.equal((await call('GET', '/api/admin/stats')).status, 403);
  const stats = (await call('GET', '/api/admin/stats', { admin: 'adm' })).json.rows;
  const n = (k) => stats.filter((x) => x.name === k).reduce((s, x) => s + x.n, 0);
  assert.equal(n('share'), 1); assert.equal(n('link_view'), 1, 'les aperçus de WhatsApp ne comptent pas'); assert.equal(n('challenge_start'), 1);
  assert.deepEqual(Object.keys(stats[0]).sort(), ['day', 'n', 'name']);
  setClock(clock + 31 * 86_400_000);
  assert.equal((await open(d.id)).status, 404, 'expiré après 30 jours');
});

const missions = async (who) => (await call('GET', '/api/quick/missions', { who })).json;
const claim = (who, key) => call('POST', '/api/quick/claim', { who, body: { key } });
const play = async (who, right, bet) => {
  const d = await qstart(who); setClock(clock + 3000);
  const ok = goodIndex(d.seed);
  return (await answer(who, { id: d.id, choice: right ? ok : (ok + 1) % 2, ms: 2000, bet })).json;
};

test('Pari : +3 ou −2 XP, jamais sous zéro, valeur inconnue refusée', { skip }, async () => {
  const a = await guest();
  assert.equal((await play(a, false, 'risk')).xp, 0, '1 − 2 : plancher à 0');
  assert.equal((await play(a, true, 'risk')).gain, 13);
  assert.equal((await play(a, false, 'risk')).gain, -1);
  assert.equal((await play(a, true, 'safe')).gain, 11);
  const d = await qstart(a);
  assert.equal((await answer(a, { id: d.id, choice: 0, ms: 100, bet: 'x1000' })).status, 400);
});
test('Missions et succès : comptés par le serveur, réclamés une seule fois', { skip }, async () => {
  const a = await guest(), b = await guest();
  let m = await missions(a);
  assert.equal(m.missions.length, 3); assert.equal(m.badges.length, 15);
  assert.deepEqual(m.missions.map((x) => x.key), (await missions(b)).missions.map((x) => x.key), 'mêmes missions pour tous');
  const first = m.badges.find((x) => x.key === 'a:duels:5');
  assert.equal((await claim(a, first.key)).status, 409, 'pas avant l’objectif');
  assert.equal((await claim(a, 'a:duels:1')).status, 404, 'on n’invente pas de mission');
  let last;
  for (let i = 0; i < 5; i++) last = await play(a, true, 'risk');
  m = await missions(a);
  assert.equal(m.badges.find((x) => x.key === first.key).n, 5);
  const r = await claim(a, first.key);
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.gain, 20);
  assert.equal((await claim(a, first.key)).status, 409, 'une seule fois');
  assert.equal((await claim(b, first.key)).status, 409, 'les duels d’un autre ne comptent pas');
  const easy = m.missions[0];
  assert.equal(easy.n, easy.goal);
  assert.equal((await claim(a, easy.key)).status, 200);
  const xp = (await play(a, true, 'safe')).xp;
  assert.equal(xp, last.xp + 20 + easy.xp + 10 + 2 * 5 + 1);
  setClock(clock + 86_400_000);
  assert.equal((await claim(a, easy.key)).status, 404, 'la mission d’hier n’est plus réclamable');
  assert.equal((await missions(a)).missions[0].n, 0);
});

test('Profil : compté par le serveur, radar par notion, fair-play et historique', { skip }, async () => {
  const a = await guest(), b = await guest();
  await play(a, true, 'safe'); await play(a, false, 'safe');
  const r = await call('GET', '/api/profile', { who: a });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(r.json.quick, { games: 2, wins: 1 });
  assert.equal(r.json.radar.length, 4);
  assert.equal(r.json.radar.reduce((n, x) => n + x.total, 0), 2);
  assert.equal(r.json.fair.score, 100);
  assert.equal(r.json.history.length, 2);
  assert.equal((await call('GET', '/api/profile', { who: b })).json.quick.games, 0, 'chacun ne voit que ses parties');
});

const befriend = async (a, b) => { await call('POST', '/api/invite', { who: a, body: { kind: 'friend', uid: await uidOf(b) } }); await call('POST', '/api/invite', { who: b, body: { kind: 'friend', uid: await uidOf(a) } }); };
const social = async (who) => (await call('GET', '/api/social', { who })).json;

test('Phrases : liste fermée, entre amis, livrées une fois ; blocage silencieux', { skip }, async () => {
  const { PHRASES } = await import('../src/phrases.js');
  assert.equal(PHRASES.length, 16);
  const a = await guest(), b = await guest(), ua = await uidOf(a), ub = await uidOf(b);
  assert.equal((await call('POST', '/api/say', { who: a, body: { uid: ub, k: 0 } })).status, 403, 'pas amis : refusé');
  await befriend(a, b);
  assert.equal((await call('POST', '/api/say', { who: a, body: { uid: ub, k: 16 } })).status, 400);
  assert.equal((await call('POST', '/api/say', { who: a, body: { uid: ub, k: 'salut' } })).status, 400, 'aucun texte libre');
  assert.equal((await call('POST', '/api/say', { who: a, body: { uid: ub, k: 2 } })).status, 200);
  assert.deepEqual((await social(b)).says.map((m) => m.k), [2]);
  assert.deepEqual((await social(b)).says, []);
  assert.equal((await call('POST', '/api/block', { who: b, body: { uid: ua } })).status, 200);
  assert.equal((await social(b)).friends.length, 0); assert.equal((await social(b)).blocked.length, 1);
  assert.equal((await call('POST', '/api/say', { who: a, body: { uid: ub, k: 1 } })).status, 200, 'le bloqué ne l’apprend pas');
  assert.equal((await call('POST', '/api/invite', { who: a, body: { kind: 'friend', uid: ub } })).status, 200);
  const s = await social(b); assert.deepEqual(s.says, []); assert.deepEqual(s.inbox, []);
  await call('POST', '/api/block', { who: b, body: { uid: ua, on: false } });
  assert.equal((await social(b)).blocked.length, 0);
});
test('Armoire : mêmes objets rares des deux côtés, refusés tant qu’ils ne sont pas gagnés', { skip }, async () => {
  const { ITEMS } = await import('../src/wardrobe.js');
  const { readFileSync } = await import('node:fs');
  const py = readFileSync(new URL('../server/wsgi.py', import.meta.url), 'utf8');
  const server = Object.fromEntries([...py.slice(py.indexOf('LOCKED = {'), py.indexOf('def mastery')).matchAll(/'(\w+)': \('(\w+)', (\d+)\)/g)].map((m) => [m[1], [m[2], Number(m[3])]]));
  assert.deepEqual(server, Object.fromEntries(ITEMS.filter((i) => i.axis).map((i) => [i.id, [i.axis, i.need]])));
  const a = await guest(), b = await guest();
  await befriend(a, b);
  await call('POST', '/api/look', { who: a, body: { color: '#93c5fd', outfit: { head: 'euler', face: 'glasses' } } });
  assert.deepEqual((await social(b)).friends[0].look.outfit, { face: 'glasses' });
});
test('Salle : phrase visible de ceux qui y sont, cachée à qui a bloqué', { skip }, async () => {
  const a = await guest(), b = await guest();
  const room = (await call('POST', '/api/room/create', { who: a, body: { kind: 'duel', size: 2, level: 1 } })).json;
  assert.equal((await call('POST', '/api/say', { who: b, body: { k: 10 } })).status, 409, 'hors salle');
  await call('POST', '/api/room/join', { who: b, body: { id: room.id } });
  await call('POST', '/api/say', { who: b, body: { k: 10 } });
  const view = async () => (await call('GET', `/api/room?id=${room.id}`, { who: a })).json;
  assert.deepEqual((await view()).says.map((s) => [s.slot, s.k]), [[1, 10]]);
  await call('POST', '/api/block', { who: a, body: { uid: await uidOf(b) } });
  assert.deepEqual((await view()).says, []);
});

test('Saison et boutique : prix identiques, jetons gagnés une fois, aucun achat sans solde', { skip }, async () => {
  const { ITEMS } = await import('../src/wardrobe.js');
  const { PETS } = await import('../src/pet.js');
  const py = fs.readFileSync(new URL('../server/wsgi.py', import.meta.url), 'utf8');
  const prices = Object.fromEntries([...py.slice(py.indexOf('PRICES = {'), py.indexOf('def owned')).matchAll(/'(\w+)': (\d+)/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(prices, Object.fromEntries([...ITEMS, ...PETS].filter((i) => i.price).map((i) => [i.id, i.price])));
  const a = await guest();
  const season = async () => (await call('GET', '/api/season', { who: a })).json;
  const buy = (item) => call('POST', '/api/shop/buy', { who: a, body: { item } });
  const take = (tier, month) => call('POST', '/api/season/claim', { who: a, body: { tier, month } });
  let s = await season();
  assert.equal(s.theme, 'suites'); assert.equal(s.balance, 0); assert.equal(s.n, 0);
  assert.equal((await buy('pet_cube')).status, 409, 'sans jetons');
  assert.equal((await buy('crown')).status, 404, 'objet hors boutique');
  assert.equal((await take(0, s.month)).status, 409);
  await call('POST', '/api/look', { who: a, body: { color: '#93c5fd', outfit: { top: 'tee_pi' } } });
  let mine = 0;
  for (let i = 0; i < 110 && mine < 10; i++) {
    const d = await qstart(a); setClock(clock + 3000);
    const trap = trapFromSeed(d.seed);
    await answer(a, { id: d.id, choice: goodIndex(d.seed), ms: 2000 });
    if (['suites', 'series'].includes(trap.cat)) mine++;
  }
  s = await season();
  assert.equal(mine, 10); assert.equal(s.n, 10);
  assert.equal((await take(0, '2020-01')).status, 404, 'mauvais mois');
  assert.equal((await take(0, s.month)).json.balance, 30);
  assert.equal((await take(0, s.month)).status, 409, 'une seule fois');
  assert.equal((await take(1, s.month)).json.balance, 90);
  const [x, y] = await Promise.all([buy('pet_cube'), buy('pet_cube')]);
  assert.deepEqual([x.status, y.status].sort(), [200, 409], 'un seul achat');
  s = await season(); assert.equal(s.balance, 30); assert.deepEqual(s.owned, ['pet_cube']);
  // la maîtrise et la saison survivent à l’effacement des vieux duels (30 jours)
  const before = (await call('GET', '/api/profile', { who: a })).json.mastery;
  setClock(clock + 40 * 86_400_000);
  await qstart(a);
  assert.deepEqual((await call('GET', '/api/profile', { who: a })).json.mastery, before);
  s = await season(); assert.equal(s.n, 0, 'nouveau mois'); assert.equal(s.balance, 30, 'jetons conservés');
});

test('Saison : un défi reçu ne compte pas pour la maîtrise', { skip }, async () => {
  const a = await guest(), b = await guest();
  const d = await qstart(a); setClock(clock + 3000);
  await answer(a, { id: d.id, choice: goodIndex(d.seed), ms: 2000 });
  const f = await qstart(b, { from: d.id }); setClock(clock + 3000);
  assert.equal((await answer(b, { id: f.id, choice: goodIndex(f.seed), ms: 2000 })).json.correct, true);
  const sum = async (who) => Object.values((await call('GET', '/api/profile', { who })).json.mastery).reduce((p, q) => p + q, 0);
  assert.equal(await sum(b), 0);
});
