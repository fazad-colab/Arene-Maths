# Serveur de vérification du Robot Chérif — version Python (WSGI), pour PythonAnywhere gratuit.
# Python gère HTTP, base SQLite, jetons et limites ; le REJEU des parties est fait par le moteur du jeu (Node, verify-cli.mjs).
# Aucune dépendance externe (bibliothèque standard uniquement).
import base64, hashlib, hmac as _hmac, json, os, re, secrets, sqlite3, subprocess, time, glob, unicodedata
from urllib.parse import parse_qs

VERSION = '1.6.2'
HERE = os.path.dirname(os.path.abspath(__file__))


def _load_env():
    # Fichier .env (clé=valeur) placé dans le dossier du site (parent de server/) ou à côté de wsgi.py ; l'environnement réel reste prioritaire.
    for d in (os.path.join(HERE, '..'), HERE):
        f = os.path.join(d, '.env')
        if os.path.isfile(f):
            with open(f, encoding='utf-8') as h:
                for line in h:
                    line = line.strip()
                    if not line or line.startswith('#') or '=' not in line:
                        continue
                    k, v = line.split('=', 1)
                    k = k.strip()
                    if not os.environ.get(k):
                        os.environ[k] = v.strip().strip('"\'')


_load_env()
DT_MS = 1000 / 60
DATA = os.environ.get('DATA_DIR', os.path.join(HERE, '..', 'data'))
os.makedirs(DATA, exist_ok=True)
TRUST_PROXY = os.environ.get('TRUST_PROXY', '1') == '1'
ADMIN_KEY = os.environ.get('ADMIN_KEY', '')
ORIGINS = os.environ.get('ALLOW_ORIGINS', '*')
REQUIRE_HTTPS = os.environ.get('REQUIRE_HTTPS', '0') == '1'
LIMIT = int(os.environ.get('RATE_LIMIT', '120'))
DB_PATH = os.environ.get('DB_PATH', os.path.join(DATA, 'arene.sqlite'))
_now = lambda: int(time.time() * 1000)
_clock_file = os.environ.get('CHERIF_TEST_CLOCK')   # tests seulement : horloge simulée lue dans un fichier
NOW = (lambda: int(open(_clock_file).read().strip())) if _clock_file else _now


def _secret():
    s = os.environ.get('SECRET')
    if s:
        return s
    f = os.path.join(DATA, 'secret.key')
    if not os.path.exists(f):
        with open(f, 'w') as h:
            h.write(secrets.token_hex(32))
        os.chmod(f, 0o600)
    return open(f).read().strip()


SECRET = _secret()


def _node():
    if os.environ.get('NODE_BIN'):
        return os.environ['NODE_BIN']
    c = sorted(glob.glob(os.path.expanduser('~/.nvm/versions/node/*/bin/node')))
    return c[-1] if c else 'node'


def b64u(b):
    return base64.urlsafe_b64encode(b).decode().rstrip('=')


def unb64u(s):
    return base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))


def sign(s):
    return b64u(_hmac.new(SECRET.encode(), s.encode(), hashlib.sha256).digest())


def sha(s):
    return hashlib.sha256(s.encode()).hexdigest()


def safe_eq(a, b):
    return _hmac.compare_digest(str(a).encode(), str(b).encode())


def db():
    c = sqlite3.connect(DB_PATH, timeout=10)
    c.row_factory = sqlite3.Row
    c.executescript('''
      CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, keyhash TEXT NOT NULL, name TEXT, created INTEGER, strikes INTEGER DEFAULT 0, banned_until INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS issued (tid TEXT PRIMARY KEY, player TEXT, mode TEXT, params TEXT, seed INTEGER, issued INTEGER, used INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS games (id INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT, mode TEXT, bucket TEXT, seed INTEGER, verdict TEXT, points INTEGER, result TEXT, flags TEXT, reasons TEXT, created INTEGER);
      CREATE INDEX IF NOT EXISTS games_board ON games(mode, bucket, verdict);
    ''')
    return c


_hits = {}


def limited(key, mx, window_ms):
    t = NOW()
    a = [x for x in _hits.get(key, []) if t - x < window_ms]
    if len(a) >= mx:
        _hits[key] = a
        return True
    a.append(t)
    _hits[key] = a
    return False


def clean_name(s):
    s = unicodedata.normalize('NFC', str(s or ''))
    s = ''.join(ch for ch in s if ch.isalnum() or ch in ' _-')
    return s.strip()[:16]


def bridge(msg):
    env = dict(os.environ, CHERIF_SECRET=SECRET)
    try:
        r = subprocess.run([_node(), os.path.join(HERE, 'verify-cli.mjs')], input=json.dumps(msg), capture_output=True, text=True, timeout=25, env=env, cwd=HERE)
        return json.loads(r.stdout) if r.stdout else {'error': 'Vérificateur indisponible : ' + r.stderr[-160:]}
    except Exception as e:  # noqa: BLE001
        return {'error': 'Vérificateur indisponible : ' + str(e)[:120]}


class Ctx:
    pass


def auth(c, env):
    pid = env.get('HTTP_X_PLAYER', '')
    key = env.get('HTTP_X_KEY', '')
    if not re.fullmatch(r'[0-9a-f]{32}', pid) or len(key) < 20:
        return None
    p = c.execute('SELECT * FROM players WHERE id = ?', (pid,)).fetchone()
    return p if p and safe_eq(p['keyhash'], sha(key)) else None


# ---- routes ----
def r_health(x):
    return 200, {'ok': True, 'version': VERSION, 'time': NOW()}


def r_register(x):
    if limited('reg:' + x.ip, 8, 3_600_000):
        return 429, {'error': 'Trop d’inscriptions depuis cette adresse.'}
    pid, key = secrets.token_hex(16), secrets.token_urlsafe(24)
    name = 'Joueur' + pid[:4]
    x.c.execute('INSERT INTO players (id, keyhash, name, created) VALUES (?,?,?,?)', (pid, sha(key), name, NOW()))
    x.c.commit()
    return 200, {'id': pid, 'key': key, 'name': name}


def r_profile(x):
    name = clean_name(x.body.get('name'))
    if len(name) < 2:
        return 400, {'error': 'Nom trop court (2 à 16 lettres ou chiffres).'}
    x.c.execute('UPDATE players SET name = ? WHERE id = ?', (name, x.player['id']))
    x.c.commit()
    return 200, {'ok': True, 'name': name}


def r_certify(x):
    if limited('cert:' + x.player['id'], 60, 3_600_000):
        return 429, {'error': 'Trop de certifications ; réessaie plus tard.'}
    out = bridge({'op': 'certify', 'weapon': x.body.get('weapon'), 'player': x.player['id']})
    if out.get('error'):
        return (400 if 'invalide' in out['error'] or 'manquante' in out['error'] or 'inconnu' in out['error'] else 500), out
    return 200, out


def r_seed(x):
    mode = x.q.get('mode', [None])[0]
    if mode == 'battle':
        try:
            ci = int(x.q.get('ci', ['x'])[0])
        except ValueError:
            return 400, {'error': 'Classe invalide.'}
        if not 0 <= ci <= 9:
            return 400, {'error': 'Classe invalide.'}
        params = {'ci': ci}
    elif mode == 'clash':
        try:
            level = int(x.q.get('level', ['x'])[0])
        except ValueError:
            return 400, {'error': 'Niveau ou difficulté invalide.'}
        diff = x.q.get('diff', ['normal'])[0]
        if not 0 <= level <= 3 or diff not in ('normal', 'difficile'):
            return 400, {'error': 'Niveau ou difficulté invalide.'}
        params = {'level': level, 'diff': diff}
    else:
        return 400, {'error': 'Mode inconnu.'}
    t = NOW()
    pid = x.player['id']
    if x.c.execute('SELECT COUNT(*) n FROM issued WHERE player = ? AND issued > ?', (pid, t - 3_600_000)).fetchone()['n'] >= 60:
        return 429, {'error': 'Trop de parties lancées cette heure.'}
    if x.c.execute('SELECT COUNT(*) n FROM issued WHERE player = ? AND used = 0 AND issued < ? AND issued > ?', (pid, t - 3_600_000, t - 86_400_000)).fetchone()['n'] >= 40:
        return 429, {'error': 'Termine tes parties en cours avant d’en lancer d’autres.'}
    seed = secrets.randbits(32)
    nonce = secrets.token_urlsafe(6)
    payload = {'p': pid, 'm': mode, 'a': params, 's': seed, 'i': t, 'n': nonce}
    b = b64u(json.dumps(payload, separators=(',', ':')).encode())
    x.c.execute('INSERT INTO issued (tid, player, mode, params, seed, issued) VALUES (?,?,?,?,?,?)', (nonce, pid, mode, json.dumps(params), seed, t))
    x.c.commit()
    return 200, {'seed': seed, 'token': b + '.' + sign(b), 'mode': mode, **params}


def r_submit(x):
    token, rec = x.body.get('token'), x.body.get('rec')
    if not isinstance(token, str) or not isinstance(rec, dict):
        return 400, {'error': 'Jeton ou enregistrement manquant.'}
    parts = token.split('.')
    if len(parts) != 2 or not safe_eq(parts[1], sign(parts[0])):
        return 403, {'error': 'Jeton invalide.'}
    try:
        P = json.loads(unb64u(parts[0]))
    except Exception:  # noqa: BLE001
        return 403, {'error': 'Jeton illisible.'}
    pid = x.player['id']
    if P.get('p') != pid:
        return 403, {'error': 'Ce jeton appartient à un autre joueur.'}
    if not x.c.execute('SELECT 1 FROM issued WHERE tid = ?', (P['n'],)).fetchone():
        return 403, {'error': 'Jeton inconnu.'}
    t = NOW()
    if t - P['i'] > 40 * 60_000:
        return 403, {'error': 'Jeton expiré.'}
    cur = x.c.execute('UPDATE issued SET used = 1 WHERE tid = ? AND used = 0', (P['n'],))
    x.c.commit()
    if cur.rowcount != 1:
        return 409, {'error': 'Cette partie a déjà été envoyée.'}

    def reject(reasons):
        x.c.execute('INSERT INTO games (player, mode, bucket, seed, verdict, points, result, flags, reasons, created) VALUES (?,?,?,?,?,?,?,?,?,?)', (pid, P['m'], '-', P['s'], 'rejected', 0, '{}', '[]', json.dumps(reasons[:6]), t))
        x.c.execute('UPDATE players SET strikes = strikes + 1 WHERE id = ?', (pid,))
        if x.c.execute('SELECT strikes FROM players WHERE id = ?', (pid,)).fetchone()['strikes'] >= 5:
            x.c.execute('UPDATE players SET banned_until = ?, strikes = 0 WHERE id = ?', (t + 86_400_000, pid))
        x.c.commit()
        return 200, {'verdict': 'rejected', 'reasons': reasons[:4], 'points': 0}

    if rec.get('seed') != P['s']:
        return reject(['La graine ne correspond pas au jeton.'])
    if P['m'] == 'battle':
        if rec.get('ci') != P['a']['ci']:
            return reject(['La classe ne correspond pas au jeton.'])
        bucket = 'ci%d' % P['a']['ci']
    else:
        if rec.get('level') != P['a']['level'] or rec.get('diff') != P['a']['diff']:
            return reject(['Le niveau ne correspond pas au jeton.'])
        bucket = 'lv%d%s' % (P['a']['level'], 'd' if P['a']['diff'] == 'difficile' else 'n')
    v = bridge({'op': 'verify', 'mode': P['m'], 'rec': rec, 'player': pid})
    if v.get('error'):
        return 500, {'error': v['error']}
    reasons = list(v.get('reasons', []))
    ok = v.get('ok')
    if ok and P['m'] == 'battle' and v.get('result') and (t - P['i']) < v['result']['ticks'] * DT_MS * 0.85 - 1500:
        reasons.append('Partie terminée plus vite que le temps réel.')
        ok = False
    if not ok:
        return reject(reasons)
    sev = sum(f.get('sev', 0) for f in v.get('flags', []))
    verdict = 'review' if sev >= 4 else 'accepted'
    x.c.execute('INSERT INTO games (player, mode, bucket, seed, verdict, points, result, flags, reasons, created) VALUES (?,?,?,?,?,?,?,?,?,?)', (pid, P['m'], bucket, P['s'], verdict, v['points'], json.dumps(v['result']), json.dumps(v['flags']), '[]', t))
    x.c.commit()
    return 200, {'verdict': verdict, 'points': v['points'], 'result': v['result'], 'flags': len(v['flags'])}


def r_board(x):
    mode, bucket = x.q.get('mode', [None])[0], x.q.get('bucket', [None])[0]
    if mode not in ('battle', 'clash'):
        return 400, {'error': 'Mode inconnu.'}
    if bucket:
        rows = x.c.execute("SELECT p.name AS name, MAX(g.points) AS points FROM games g JOIN players p ON p.id = g.player WHERE g.mode = ? AND g.bucket = ? AND g.verdict = 'accepted' GROUP BY g.player ORDER BY points DESC LIMIT 50", (mode, bucket)).fetchall()
    else:
        rows = x.c.execute("SELECT p.name AS name, SUM(b.best) AS points FROM (SELECT player, bucket, MAX(points) AS best FROM games WHERE mode = ? AND verdict = 'accepted' GROUP BY player, bucket) b JOIN players p ON p.id = b.player GROUP BY b.player ORDER BY points DESC LIMIT 50", (mode,)).fetchall()
    return 200, {'mode': mode, 'bucket': bucket, 'rows': [{'rank': i + 1, 'name': r['name'], 'points': r['points']} for i, r in enumerate(rows)]}


def r_me(x):
    p = x.player

    def mine(m):
        return [dict(r) for r in x.c.execute("SELECT bucket, MAX(points) AS best, COUNT(*) AS games FROM games WHERE player = ? AND mode = ? AND verdict = 'accepted' GROUP BY bucket", (p['id'], m)).fetchall()]
    return 200, {'id': p['id'], 'name': p['name'], 'strikes': p['strikes'], 'banned': p['banned_until'] > NOW(), 'battle': mine('battle'), 'clash': mine('clash')}


def _admin(x):
    return bool(ADMIN_KEY) and safe_eq(x.env.get('HTTP_X_ADMIN', ''), ADMIN_KEY)


def r_review(x):
    if not _admin(x):
        return 403, {'error': 'Interdit.'}
    return 200, {'rows': [dict(r) for r in x.c.execute("SELECT id, player, mode, bucket, points, flags, result, created FROM games WHERE verdict = 'review' ORDER BY id DESC LIMIT 100").fetchall()]}


def r_decide(x):
    if not _admin(x):
        return 403, {'error': 'Interdit.'}
    verdict = x.body.get('verdict')
    if verdict not in ('accepted', 'rejected'):
        return 400, {'error': 'Verdict invalide.'}
    try:
        gid = int(x.body.get('id'))
    except (TypeError, ValueError):
        return 400, {'error': 'Identifiant invalide.'}
    cur = x.c.execute("UPDATE games SET verdict = ? WHERE id = ? AND verdict = 'review'", (verdict, gid))
    x.c.commit()
    return 200, {'ok': cur.rowcount == 1}


ROUTES = {
    'GET /api/health': r_health, 'POST /api/register': r_register, 'POST /api/profile': r_profile, 'POST /api/certify': r_certify,
    'GET /api/seed': r_seed, 'POST /api/submit': r_submit, 'GET /api/leaderboard': r_board, 'GET /api/me': r_me,
    'GET /api/admin/review': r_review, 'POST /api/admin/decide': r_decide,
}
PUBLIC = {'GET /api/health', 'POST /api/register', 'GET /api/leaderboard', 'GET /api/admin/review', 'POST /api/admin/decide'}


def application(env, start):
    origin = '*' if ORIGINS == '*' else (env.get('HTTP_ORIGIN') if env.get('HTTP_ORIGIN') in ORIGINS.split(',') else 'null')
    cors = [('Access-Control-Allow-Origin', origin), ('Access-Control-Allow-Headers', 'content-type, x-player, x-key, x-admin'), ('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')]

    def out(code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        start('%d X' % code, [('Content-Type', 'application/json; charset=utf-8'), ('Cache-Control', 'no-store'), ('X-Content-Type-Options', 'nosniff'), ('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'), ('Referrer-Policy', 'no-referrer'), ('Content-Security-Policy', "default-src 'none'"), ('Content-Length', str(len(body)))] + cors)
        return [body]

    method = env.get('REQUEST_METHOD', 'GET')
    if method == 'OPTIONS':
        start('204 No Content', cors + [('Access-Control-Max-Age', '86400')])
        return [b'']
    c = None
    try:
        # HTTPS obligatoire (derrière le proxy de l'hébergeur, le schéma d'origine est dans X-Forwarded-Proto)
        if REQUIRE_HTTPS and (env.get('HTTP_X_FORWARDED_PROTO') or env.get('wsgi.url_scheme')) != 'https':
            return out(403, {'error': 'Connexion HTTPS obligatoire.'})
        ip = (env.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip() if TRUST_PROXY else '') or env.get('REMOTE_ADDR', '?')
        if limited('ip:' + ip, LIMIT, 60_000):
            return out(429, {'error': 'Trop de requêtes.'})
        path = env.get('PATH_INFO', '')
        key = method + ' ' + path
        h = ROUTES.get(key)
        if not h:
            return out(404, {'error': 'Route inconnue.'})
        x = Ctx()
        x.env, x.ip, x.q, x.body, x.player = env, ip, parse_qs(env.get('QUERY_STRING', '')), {}, None
        if method == 'POST':
            n = int(env.get('CONTENT_LENGTH') or 0)
            if n > 400_000:
                return out(413, {'error': 'Corps trop gros'})
            raw = env['wsgi.input'].read(n) if n else b''
            try:
                x.body = json.loads(raw.decode('utf-8')) if raw else {}
            except Exception:  # noqa: BLE001
                return out(400, {'error': 'JSON invalide'})
            if not isinstance(x.body, dict):
                return out(400, {'error': 'JSON invalide'})
        c = x.c = db()
        if key not in PUBLIC:
            x.player = auth(c, env)
            if not x.player:
                return out(401, {'error': 'Identification requise : inscris-toi d’abord.'})
            if x.player['banned_until'] > NOW():
                return out(403, {'error': 'Compte suspendu temporairement (parties rejetées trop souvent).'})
        code, obj = h(x)
        return out(code, obj)
    except Exception:  # noqa: BLE001
        return out(500, {'error': 'Erreur interne.'})
    finally:
        if c:
            c.close()
