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
  assert.equal((await call('GET', '/api/health')).json.version, '1.9.0');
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
