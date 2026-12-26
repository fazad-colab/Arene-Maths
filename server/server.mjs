// Serveur de vérification du Robot Chérif — Arène Mathématique (OmniMath).
// Zéro dépendance : Node ≥ 22 (http, crypto, node:sqlite). Il fait tourner le MÊME moteur que le jeu (dossier ../src) :
//   • il émet des graines signées (le joueur ne choisit pas sa partie),
//   • il certifie les armes forgées (coût recalculé, signature HMAC),
//   • il REJOUE chaque partie envoyée et n'enregistre que le résultat qu'il a lui-même recalculé,
//   • il tient le classement et repère les comportements de robot.
// Lancement : SECRET=… node server/server.mjs   (voir server/README.md)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { verifyBattle, verifyClash, battlePoints, clashPoints } from '../src/verify.js';
import { inspectChain, inspectExpr } from '../src/sheriff.js';
import { DT } from '../src/battle/engine.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const VERSION = '1.6.2';

export function createServer(opts = {}) {
  const DATA = opts.dataDir ?? process.env.DATA_DIR ?? path.join(HERE, 'data');
  const TRUST_PROXY = (opts.trustProxy ?? process.env.TRUST_PROXY) === '1' || opts.trustProxy === true;
  const ADMIN_KEY = opts.adminKey ?? process.env.ADMIN_KEY ?? '';
  const ORIGINS = opts.origins ?? process.env.ALLOW_ORIGINS ?? '*';
  const LIMIT = opts.rateLimit ?? 120;                 // requêtes / minute / IP
  const now = opts.now ?? (() => Date.now());
  fs.mkdirSync(DATA, { recursive: true });

  // Secret de signature : variable d'environnement, sinon fichier créé une fois (jamais dans le dépôt)
  let SECRET = opts.secret ?? process.env.SECRET;
  if (!SECRET) {
    const f = path.join(DATA, 'secret.key');
    if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
    SECRET = fs.readFileSync(f, 'utf8').trim();
  }
  const hmac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

  const db = new DatabaseSync(opts.dbPath ?? path.join(DATA, 'arene.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, keyhash TEXT NOT NULL, name TEXT, created INTEGER, strikes INTEGER DEFAULT 0, banned_until INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS issued (tid TEXT PRIMARY KEY, player TEXT, mode TEXT, params TEXT, seed INTEGER, issued INTEGER, used INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS games (id INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT, mode TEXT, bucket TEXT, seed INTEGER, verdict TEXT, points INTEGER, result TEXT, flags TEXT, reasons TEXT, created INTEGER);
    CREATE INDEX IF NOT EXISTS games_board ON games(mode, bucket, verdict);
  `);
  const q = {
    player: db.prepare('SELECT * FROM players WHERE id = ?'),
    newPlayer: db.prepare('INSERT INTO players (id, keyhash, name, created) VALUES (?,?,?,?)'),
    setName: db.prepare('UPDATE players SET name = ? WHERE id = ?'),
    strike: db.prepare('UPDATE players SET strikes = strikes + 1 WHERE id = ?'),
    ban: db.prepare('UPDATE players SET banned_until = ?, strikes = 0 WHERE id = ?'),
    issue: db.prepare('INSERT INTO issued (tid, player, mode, params, seed, issued) VALUES (?,?,?,?,?,?)'),
    issuedGet: db.prepare('SELECT * FROM issued WHERE tid = ?'),
    use: db.prepare('UPDATE issued SET used = 1 WHERE tid = ? AND used = 0'),
    issuedCount: db.prepare('SELECT COUNT(*) n FROM issued WHERE player = ? AND issued > ?'),
    unusedCount: db.prepare('SELECT COUNT(*) n FROM issued WHERE player = ? AND used = 0 AND issued < ? AND issued > ?'),
    addGame: db.prepare('INSERT INTO games (player, mode, bucket, seed, verdict, points, result, flags, reasons, created) VALUES (?,?,?,?,?,?,?,?,?,?)'),
    board: db.prepare(`SELECT p.name AS name, SUM(b.best) AS points FROM (SELECT player, bucket, MAX(points) AS best FROM games WHERE mode = ? AND verdict = 'accepted' GROUP BY player, bucket) b JOIN players p ON p.id = b.player GROUP BY b.player ORDER BY points DESC LIMIT 50`),
    boardBucket: db.prepare(`SELECT p.name, MAX(g.points) AS points FROM games g JOIN players p ON p.id = g.player WHERE g.mode = ? AND g.bucket = ? AND g.verdict = 'accepted' GROUP BY g.player ORDER BY points DESC LIMIT 50`),
    mine: db.prepare(`SELECT bucket, MAX(points) AS best, COUNT(*) AS games FROM games WHERE player = ? AND mode = ? AND verdict = 'accepted' GROUP BY bucket`),
    review: db.prepare(`SELECT id, player, mode, bucket, points, flags, result, created FROM games WHERE verdict = 'review' ORDER BY id DESC LIMIT 100`),
    decide: db.prepare('UPDATE games SET verdict = ? WHERE id = ? AND verdict = ?'),
    recent: db.prepare('SELECT COUNT(*) n FROM games WHERE player = ? AND verdict = ? AND created > ?'),
  };

  // ---- limiteur de débit (mémoire) ----
  const hits = new Map();
  const limited = (key, max, windowMs) => {
    const t = now(), a = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
    if (a.length >= max) { hits.set(key, a); return true; }
    a.push(t); hits.set(key, a); return false;
  };

  const cleanName = (s) => String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 16);
  const canonW = (w, player) => (w.kind === 'chain' ? `chain|${w.id}|${w.name}|${w.steps.join(',')}|${w.ci}|${w.cost}|${w.cd.toFixed(6)}|${player}` : `expr|${w.src}|${w.cost}|${player}`);
  // certOk : la signature doit correspondre à l'arme TELLE QUE LE SERVEUR LA RECALCULE
  const certOkFor = (player) => (w) => typeof w.cert === 'string' && safeEq(w.cert, hmac(w.steps ? canonW({ ...w, kind: 'chain' }, player) : canonW({ kind: 'expr', src: String(w.src).trim(), cost: inspectExpr(w.src).cost }, player)));

  const send = (res, code, obj, origin) => {
    const body = JSON.stringify(obj);
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, x-player, x-key, x-admin', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000', 'referrer-policy': 'no-referrer' });
    res.end(body);
  };
  const readBody = (req, max = 400_000) => new Promise((resolve, reject) => {
    let n = 0; const ch = [];
    req.on('data', (c) => { n += c.length; if (n > max) { reject(Object.assign(new Error('Corps trop gros'), { code: 413 })); req.destroy(); } else ch.push(c); });
    req.on('end', () => { try { resolve(ch.length ? JSON.parse(Buffer.concat(ch).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('JSON invalide'), { code: 400 })); } });
    req.on('error', reject);
  });

  const auth = (req) => {
    const id = String(req.headers['x-player'] ?? ''), key = String(req.headers['x-key'] ?? '');
    if (!/^[0-9a-f]{32}$/.test(id) || key.length < 20) return null;
    const p = q.player.get(id);
    return p && safeEq(p.keyhash, sha(key)) ? p : null;
  };

  // ---- routes ----
  const routes = {
    'GET /api/health': async () => [200, { ok: true, version: VERSION, time: now() }],

    'POST /api/register': async (ctx) => {
      if (limited('reg:' + ctx.ip, 8, 3_600_000)) return [429, { error: 'Trop d’inscriptions depuis cette adresse.' }];
      const id = crypto.randomBytes(16).toString('hex'), key = crypto.randomBytes(24).toString('base64url');
      q.newPlayer.run(id, sha(key), 'Joueur' + id.slice(0, 4), now());
      return [200, { id, key, name: 'Joueur' + id.slice(0, 4) }];
    },

    'POST /api/profile': async (ctx) => {
      const name = cleanName(ctx.body.name);
      if (name.length < 2) return [400, { error: 'Nom trop court (2 à 16 lettres ou chiffres).' }];
      q.setName.run(name, ctx.player.id);
      return [200, { ok: true, name }];
    },

    // Certification d'une arme : le serveur refait l'inspection et signe le résultat (liée au joueur)
    'POST /api/certify': async (ctx) => {
      const w = ctx.body.weapon;
      if (!w || typeof w !== 'object') return [400, { error: 'Arme manquante.' }];
      if (limited('cert:' + ctx.player.id, 60, 3_600_000)) return [429, { error: 'Trop de certifications ; réessaie plus tard.' }];
      if (w.kind === 'chain') {
        if (!Array.isArray(w.steps) || !w.steps.every((x) => typeof x === 'string') || !Number.isInteger(w.ci) || typeof w.id !== 'string' || !/^x:[0-9a-z]{1,12}$/.test(w.id)) return [400, { error: 'Chaîne invalide.' }];
        const rep = inspectChain(w.steps, w.ci);
        if (rep.status === 'refused') return [200, { ok: false, reason: rep.errors.map((e) => e.fr).join(' ') }];
        const full = { kind: 'chain', id: w.id, name: String(w.name ?? 'Combo').slice(0, 14), steps: w.steps, ci: w.ci, cost: rep.cost, cd: rep.cd };
        return [200, { ok: true, weapon: full, cert: hmac(canonW(full, ctx.player.id)) }];
      }
      if (w.kind === 'expr') {
        if (typeof w.src !== 'string' || w.src.length > 80) return [400, { error: 'Expression invalide.' }];
        const rep = inspectExpr(w.src);
        if (rep.status === 'refused') return [200, { ok: false, reason: rep.errors.map((e) => e.fr).join(' ') }];
        const full = { kind: 'expr', src: w.src.trim(), name: String(w.name ?? 'Arme').slice(0, 24), cost: rep.cost };
        return [200, { ok: true, weapon: full, cert: hmac(canonW(full, ctx.player.id)) }];
      }
      return [400, { error: 'Type d’arme inconnu.' }];
    },

    // Émission d'une partie classée : graine choisie par le serveur, jeton signé à usage unique
    'GET /api/seed': async (ctx) => {
      const mode = ctx.url.searchParams.get('mode');
      let params;
      if (mode === 'battle') { const ci = Number(ctx.url.searchParams.get('ci')); if (!Number.isInteger(ci) || ci < 0 || ci > 9) return [400, { error: 'Classe invalide.' }]; params = { ci }; }
      else if (mode === 'clash') {
        const level = Number(ctx.url.searchParams.get('level')), diff = ctx.url.searchParams.get('diff') ?? 'normal';
        if (!Number.isInteger(level) || level < 0 || level > 3 || !['normal', 'difficile'].includes(diff)) return [400, { error: 'Niveau ou difficulté invalide.' }];
        params = { level, diff };
      } else return [400, { error: 'Mode inconnu.' }];
      const t = now();
      if (q.issuedCount.get(ctx.player.id, t - 3_600_000).n >= 60) return [429, { error: 'Trop de parties lancées cette heure.' }];
      // quelqu'un qui abandonne systématiquement les mauvaises graines est repéré
      const abandoned = q.unusedCount.get(ctx.player.id, t - 3_600_000, t - 86_400_000).n;
      if (abandoned >= 40) return [429, { error: 'Termine tes parties en cours avant d’en lancer d’autres.' }];
      const seed = crypto.randomBytes(4).readUInt32BE(0), nonce = crypto.randomBytes(6).toString('base64url');
      const payload = { p: ctx.player.id, m: mode, a: params, s: seed, i: t, n: nonce };
      const b = Buffer.from(JSON.stringify(payload)).toString('base64url'), token = b + '.' + hmac(b);
      q.issue.run(nonce, ctx.player.id, mode, JSON.stringify(params), seed, t);
      return [200, { seed, token, mode, ...params }];
    },

    // Envoi d'une partie : on REJOUE, on ne croit pas
    'POST /api/submit': async (ctx) => {
      const { token, rec } = ctx.body;
      if (typeof token !== 'string' || !rec) return [400, { error: 'Jeton ou enregistrement manquant.' }];
      const [b, sig] = token.split('.');
      if (!b || !sig || !safeEq(sig, hmac(b))) return [403, { error: 'Jeton invalide.' }];
      let P; try { P = JSON.parse(Buffer.from(b, 'base64url').toString('utf8')); } catch { return [403, { error: 'Jeton illisible.' }]; }
      if (P.p !== ctx.player.id) return [403, { error: 'Ce jeton appartient à un autre joueur.' }];
      const row = q.issuedGet.get(P.n);
      if (!row) return [403, { error: 'Jeton inconnu.' }];
      const t = now();
      if (t - P.i > 40 * 60_000) return [403, { error: 'Jeton expiré.' }];
      if (!q.use.run(P.n).changes) return [409, { error: 'Cette partie a déjà été envoyée.' }];   // usage unique
      const reject = (reasons, extra = {}) => {
        q.addGame.run(ctx.player.id, P.m, '-', P.s, 'rejected', 0, '{}', '[]', JSON.stringify(reasons.slice(0, 6)), t);
        q.strike.run(ctx.player.id);
        const pl = q.player.get(ctx.player.id);
        if (pl.strikes >= 5) { q.ban.run(t + 86_400_000, ctx.player.id); }
        return [200, { verdict: 'rejected', reasons: reasons.slice(0, 4), points: 0, ...extra }];
      };
      // la partie doit correspondre à ce que le serveur a émis
      if (rec.seed !== P.s) return reject(['La graine ne correspond pas au jeton.']);
      let v, bucket, points = 0;
      if (P.m === 'battle') {
        if (rec.ci !== P.a.ci) return reject(['La classe ne correspond pas au jeton.']);
        v = verifyBattle(rec, { certOk: certOkFor(ctx.player.id) });
        bucket = 'ci' + P.a.ci;
        // on ne peut pas jouer plus vite que le temps réel : le temps écoulé depuis l'émission doit couvrir la durée de la partie
        if (v.result && (t - P.i) < v.result.ticks * DT * 1000 * 0.85 - 1500) v.reasons.push('Partie terminée plus vite que le temps réel.'), v.ok = false;
        if (v.ok) points = battlePoints(v.result);
      } else {
        if (rec.level !== P.a.level || rec.diff !== P.a.diff) return reject(['Le niveau ne correspond pas au jeton.']);
        v = verifyClash(rec, { certOk: certOkFor(ctx.player.id) });
        bucket = `lv${P.a.level}${P.a.diff === 'difficile' ? 'd' : 'n'}`;
        if (v.ok) points = clashPoints(v.result);
      }
      if (!v.ok) return reject(v.reasons);
      const sev = v.flags.reduce((a, f) => a + f.sev, 0);
      const verdict = sev >= 4 ? 'review' : 'accepted';     // trop de signaux de robot : en attente d'un examen humain, hors classement
      q.addGame.run(ctx.player.id, P.m, bucket, P.s, verdict, points, JSON.stringify(v.result), JSON.stringify(v.flags), '[]', t);
      return [200, { verdict, points, result: v.result, flags: v.flags.length }];
    },

    'GET /api/leaderboard': async (ctx) => {
      const mode = ctx.url.searchParams.get('mode'), bucket = ctx.url.searchParams.get('bucket');
      if (!['battle', 'clash'].includes(mode)) return [400, { error: 'Mode inconnu.' }];
      const rows = bucket ? q.boardBucket.all(mode, bucket) : q.board.all(mode);
      return [200, { mode, bucket: bucket ?? null, rows: rows.map((r, i) => ({ rank: i + 1, name: r.name, points: r.points })) }];
    },

    'GET /api/me': async (ctx) => {
      const p = ctx.player;
      return [200, { id: p.id, name: p.name, strikes: p.strikes, banned: p.banned_until > now(), battle: q.mine.all(p.id, 'battle'), clash: q.mine.all(p.id, 'clash') }];
    },

    'GET /api/admin/review': async (ctx) => {
      if (!ADMIN_KEY || !safeEq(ctx.req.headers['x-admin'] ?? '', ADMIN_KEY)) return [403, { error: 'Interdit.' }];
      return [200, { rows: q.review.all() }];
    },
    'POST /api/admin/decide': async (ctx) => {
      if (!ADMIN_KEY || !safeEq(ctx.req.headers['x-admin'] ?? '', ADMIN_KEY)) return [403, { error: 'Interdit.' }];
      const { id, verdict } = ctx.body;
      if (!['accepted', 'rejected'].includes(verdict)) return [400, { error: 'Verdict invalide.' }];
      return [200, { ok: q.decide.run(verdict, Number(id), 'review').changes === 1 }];
    },
  };
  const PUBLIC = new Set(['GET /api/health', 'POST /api/register', 'GET /api/leaderboard', 'GET /api/admin/review', 'POST /api/admin/decide']);

  const server = http.createServer(async (req, res) => {
    const origin = ORIGINS === '*' ? '*' : (ORIGINS.split(',').includes(req.headers.origin) ? req.headers.origin : 'null');
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, x-player, x-key, x-admin', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400' }); return res.end(); }
      const ip = (TRUST_PROXY && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
      if (limited('ip:' + ip, LIMIT, 60_000)) return send(res, 429, { error: 'Trop de requêtes.' }, origin);
      const url = new URL(req.url, 'http://x'), key = `${req.method} ${url.pathname}`, h = routes[key];
      if (!h) return send(res, 404, { error: 'Route inconnue.' }, origin);
      const ctx = { req, url, ip, body: {}, player: null };
      if (req.method === 'POST') ctx.body = await readBody(req);
      if (!PUBLIC.has(key)) {
        ctx.player = auth(req);
        if (!ctx.player) return send(res, 401, { error: 'Identification requise : inscris-toi d’abord.' }, origin);
        if (ctx.player.banned_until > now()) return send(res, 403, { error: 'Compte suspendu temporairement (parties rejetées trop souvent).' }, origin);
      }
      const [code, obj] = await h(ctx);
      send(res, code, obj, origin);
    } catch (e) {
      send(res, e.code === 413 ? 413 : e.code === 400 ? 400 : 500, { error: e.code ? e.message : 'Erreur interne.' }, origin);
    }
  });
  return { server, db, close: () => new Promise((r) => server.close(() => { db.close(); r(); })), hmac };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8787);
  const { server } = createServer();
  server.listen(port, process.env.HOST ?? '0.0.0.0', () => console.log(`Robot Chérif — serveur ${VERSION} sur le port ${port}`));
}
