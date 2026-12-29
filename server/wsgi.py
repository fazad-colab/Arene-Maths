# Serveur de vérification du Robot Chérif — version Python (WSGI), pour PythonAnywhere gratuit.
# Python gère HTTP, base SQLite, jetons et limites ; le REJEU des parties est fait par le moteur du jeu (Node, verify-cli.mjs).
# Aucune dépendance externe (bibliothèque standard uniquement).
import base64, hashlib, hmac as _hmac, json, os, re, secrets, smtplib, sqlite3, ssl, subprocess, time, glob, unicodedata
from email.message import EmailMessage
from urllib.parse import parse_qs

VERSION = '1.9.0'
CONSENT_VERSION = '2026-12'   # version des conditions acceptées à l'inscription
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


_ready = set()


def _init(c):
    c.executescript('''
      CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, keyhash TEXT NOT NULL DEFAULT '', name TEXT, created INTEGER, strikes INTEGER DEFAULT 0, banned_until INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, player TEXT NOT NULL, keyhash TEXT NOT NULL, created INTEGER, last INTEGER);
      CREATE INDEX IF NOT EXISTS sessions_player ON sessions(player);
      CREATE TABLE IF NOT EXISTS issued (tid TEXT PRIMARY KEY, player TEXT, mode TEXT, params TEXT, seed INTEGER, issued INTEGER, used INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS games (id INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT, mode TEXT, bucket TEXT, seed INTEGER, verdict TEXT, points INTEGER, result TEXT, flags TEXT, reasons TEXT, created INTEGER);
      CREATE INDEX IF NOT EXISTS games_board ON games(mode, bucket, verdict);
      CREATE TABLE IF NOT EXISTS guilds (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, tag TEXT NOT NULL, motto TEXT DEFAULT '', owner TEXT, created INTEGER);
      CREATE TABLE IF NOT EXISTS guild_members (player TEXT PRIMARY KEY, guild INTEGER NOT NULL, role TEXT NOT NULL DEFAULT 'member', joined INTEGER);
      CREATE INDEX IF NOT EXISTS guild_members_g ON guild_members(guild);
    ''')
    have = {r[1] for r in c.execute('PRAGMA table_info(players)')}
    for col, typ in (('pseudo_key', 'TEXT'), ('code_hash', 'TEXT'), ('email', 'TEXT'), ('fails', 'INTEGER DEFAULT 0'), ('locked_until', 'INTEGER DEFAULT 0'),
                     ('rec_hash', 'TEXT'), ('rec_until', 'INTEGER DEFAULT 0'), ('rec_tries', 'INTEGER DEFAULT 0'), ('consent_v', 'TEXT'), ('consent_at', 'INTEGER')):
        if col not in have:
            c.execute('ALTER TABLE players ADD COLUMN %s %s' % (col, typ))
    c.execute('CREATE UNIQUE INDEX IF NOT EXISTS players_pseudo ON players(pseudo_key) WHERE pseudo_key IS NOT NULL')
    c.execute('CREATE INDEX IF NOT EXISTS players_email ON players(email)')
    # anciennes identités anonymes (v1.5 à v1.6) : leur clé devient une session
    c.execute("INSERT OR IGNORE INTO sessions (sid, player, keyhash, created, last) SELECT 'legacy-' || id, id, keyhash, created, created FROM players WHERE keyhash != ''")
    c.commit()


def db():
    c = sqlite3.connect(DB_PATH, timeout=10)
    c.row_factory = sqlite3.Row
    if DB_PATH not in _ready:
        _init(c)
        _ready.add(DB_PATH)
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


SESSION_DAYS = 180


def auth(c, env):
    pid = env.get('HTTP_X_PLAYER', '')
    key = env.get('HTTP_X_KEY', '')
    if not re.fullmatch(r'[0-9a-f]{32}', pid) or len(key) < 20:
        return None, None
    h = sha(key)
    ss = c.execute('SELECT * FROM sessions WHERE player = ? AND keyhash = ?', (pid, h)).fetchone()
    if not ss or NOW() - (ss['last'] or 0) > SESSION_DAYS * 86_400_000:
        return None, None
    p = c.execute('SELECT * FROM players WHERE id = ?', (pid,)).fetchone()
    if not p:
        return None, None
    if NOW() - (ss['last'] or 0) > 86_400_000:
        c.execute('UPDATE sessions SET last = ? WHERE sid = ?', (NOW(), ss['sid']))
        c.commit()
    return p, ss['sid']


# ---- comptes : pseudo + code secret (chiffres), e-mail de récupération ----
RESERVED = {'admin', 'administrateur', 'administrator', 'moderateur', 'support', 'robot', 'robotcherif', 'cherif', 'omnimath', 'arene', 'systeme', 'system', 'null', 'undefined'}
WEAK = {'000000', '111111', '123456', '654321', '121212', '112233', '123123', '696969', '101010', '159753', '142536', '123321', '1234567', '12345678', '123456789', '1234567890', '0123456789', '9876543210', '0000000', '00000000'}
EMAIL_RE = re.compile(r'^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$')
MAX_PER_EMAIL = 3
MAX_SESSIONS = 10
SMTP_HOST, SMTP_PORT = os.environ.get('SMTP_HOST', 'smtp.gmail.com'), int(os.environ.get('SMTP_PORT', '587'))
SMTP_USER, SMTP_PASS = os.environ.get('SMTP_USER', ''), os.environ.get('SMTP_PASS', '').replace(' ', '')
SMTP_FROM = os.environ.get('SMTP_FROM', SMTP_USER)
MAIL_OUTBOX = os.environ.get('MAIL_OUTBOX')   # tests seulement : écrit les e-mails dans un fichier au lieu de les envoyer


def pseudo_key(name):
    s = unicodedata.normalize('NFKD', name)
    s = ''.join(ch for ch in s if not unicodedata.combining(ch)).casefold()
    return re.sub(r'[ _-]', '', s)


def valid_pseudo(raw):
    name = re.sub(r' +', ' ', clean_name(raw))
    k = pseudo_key(name)
    if len(name) < 3 or len(k) < 3:
        return None, 'Pseudo trop court (3 à 16 lettres ou chiffres).'
    if k in RESERVED:
        return None, 'Ce pseudo est réservé.'
    return name, None


def valid_code(code, pseudo=''):
    if not isinstance(code, str) or not re.fullmatch(r'\d{6,10}', code):
        return 'Le code secret doit avoir 6 à 10 chiffres.'
    if code in WEAK or len(set(code)) == 1:
        return 'Code trop facile à deviner : change-le.'
    digits = re.sub(r'\D', '', pseudo)
    if len(digits) >= 4 and digits in code:
        return 'Le code ne doit pas être dans ton pseudo.'
    return None


def hash_code(code, salt=None):
    salt = salt or secrets.token_bytes(16)
    pre = _hmac.new(SECRET.encode(), code.encode(), 'sha256').digest()   # poivre : une base volée seule ne suffit pas à deviner un code à 6 chiffres
    if hasattr(hashlib, 'scrypt'):
        h = hashlib.scrypt(pre, salt=salt, n=2 ** 14, r=8, p=1, dklen=32)
        return 's$' + salt.hex() + '$' + h.hex()
    h = hashlib.pbkdf2_hmac('sha256', pre, salt, 200_000, 32)
    return 'p$' + salt.hex() + '$' + h.hex()


def check_code(stored, code):
    try:
        kind, salt, _ = stored.split('$')
        if kind == 's' and not hasattr(hashlib, 'scrypt'):
            return False
        return safe_eq(stored, hash_code(code, bytes.fromhex(salt)))
    except Exception:  # noqa: BLE001
        return False


_DUMMY = None


def dummy_check(code):   # temps de calcul identique quand le pseudo n'existe pas
    global _DUMMY
    _DUMMY = _DUMMY or hash_code('000000')
    check_code(_DUMMY, code)


def new_session(c, pid):
    key = secrets.token_urlsafe(24)
    c.execute('INSERT INTO sessions (sid, player, keyhash, created, last) VALUES (?,?,?,?,?)', (secrets.token_hex(8), pid, sha(key), NOW(), NOW()))
    old = c.execute('SELECT sid FROM sessions WHERE player = ? ORDER BY last DESC LIMIT -1 OFFSET ?', (pid, MAX_SESSIONS)).fetchall()
    for r in old:
        c.execute('DELETE FROM sessions WHERE sid = ?', (r['sid'],))
    c.commit()
    return key


def lock_msg(p):
    mins = max(1, -(-(p['locked_until'] - NOW()) // 60_000))
    return {'error': 'Trop d’essais. Réessaie dans %d min.' % mins, 'retry_min': mins}


def try_code(c, p, code):
    """Vérifie le code d'un joueur avec verrouillage progressif. Renvoie (ok, réponse d'erreur)."""
    if p['locked_until'] > NOW():
        return False, (429, lock_msg(p))
    if p['code_hash'] and check_code(p['code_hash'], str(code or '')):
        if p['fails']:
            c.execute('UPDATE players SET fails = 0, locked_until = 0 WHERE id = ?', (p['id'],))
            c.commit()
        return True, None
    fails = (p['fails'] or 0) + 1
    lock = 0
    if fails % 5 == 0:
        lock = NOW() + min(15 * 60_000 * 2 ** (fails // 5 - 1), 86_400_000)
    c.execute('UPDATE players SET fails = ?, locked_until = ? WHERE id = ?', (fails, lock, p['id']))
    c.commit()
    return False, (401, {'error': 'Pseudo ou code incorrect.'})


def mask_email(e):
    if not e or '@' not in e:
        return ''
    u, d = e.split('@', 1)
    return u[:1] + '***@' + d


def send_mail(to, subject, text):
    if MAIL_OUTBOX:
        with open(MAIL_OUTBOX, 'a', encoding='utf-8') as h:
            h.write(json.dumps({'to': to, 'subject': subject, 'text': text}, ensure_ascii=False) + '\n')
        return True
    if not (SMTP_USER and SMTP_PASS):
        return False
    m = EmailMessage()
    m['From'], m['To'], m['Subject'] = 'Arène Mathématique <%s>' % SMTP_FROM, to, subject
    m.set_content(text)
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as sm:
        sm.starttls(context=ssl.create_default_context())
        sm.login(SMTP_USER, SMTP_PASS)
        sm.send_message(m)
    return True


def mail_ready():
    return bool(MAIL_OUTBOX or (SMTP_USER and SMTP_PASS))


def find_by_pseudo(c, raw):
    k = pseudo_key(clean_name(raw))
    return c.execute('SELECT * FROM players WHERE pseudo_key = ?', (k,)).fetchone() if len(k) >= 3 else None


# ---- routes ----
def r_health(x):
    return 200, {'ok': True, 'version': VERSION, 'time': NOW()}


def session_reply(c, p):
    return {'id': p['id'], 'key': new_session(c, p['id']), 'name': p['name']}


def r_signup(x):
    if limited('reg:' + x.ip, 30, 3_600_000):
        return 429, {'error': 'Trop d’inscriptions depuis cette adresse. Réessaie plus tard.'}
    b = x.body
    if b.get('consent') != CONSENT_VERSION:
        return 400, {'error': 'Tu dois accepter les conditions d’utilisation et la politique de confidentialité.'}
    name, err = valid_pseudo(b.get('pseudo'))
    if err:
        return 400, {'error': err}
    err = valid_code(b.get('code'), name)
    if err:
        return 400, {'error': err}
    email = str(b.get('email') or '').strip().lower()
    if len(email) > 254 or not EMAIL_RE.match(email):
        return 400, {'error': 'Adresse e-mail invalide (elle sert à retrouver ton compte).'}
    if x.c.execute('SELECT COUNT(*) FROM players WHERE email = ?', (email,)).fetchone()[0] >= MAX_PER_EMAIL:
        return 409, {'error': 'Cet e-mail est déjà utilisé par %d comptes.' % MAX_PER_EMAIL}
    pid = secrets.token_hex(16)
    try:
        x.c.execute("INSERT INTO players (id, keyhash, name, pseudo_key, code_hash, email, created, consent_v, consent_at) VALUES (?,'',?,?,?,?,?,?,?)",
                    (pid, name, pseudo_key(name), hash_code(b['code']), email, NOW(), CONSENT_VERSION, NOW()))
        x.c.commit()
    except sqlite3.IntegrityError as e:
        if 'pseudo' not in str(e):
            raise
        return 409, {'error': 'Ce pseudo est déjà pris.'}
    return 200, session_reply(x.c, x.c.execute('SELECT * FROM players WHERE id = ?', (pid,)).fetchone())


def r_login(x):
    if limited('login:' + x.ip, 40, 600_000):
        return 429, {'error': 'Trop d’essais depuis cette adresse. Patiente quelques minutes.'}
    p = find_by_pseudo(x.c, x.body.get('pseudo'))
    code = str(x.body.get('code') or '')
    if not p or not p['code_hash']:
        dummy_check(code)
        return 401, {'error': 'Pseudo ou code incorrect.'}
    ok, err = try_code(x.c, p, code)
    if not ok:
        return err
    if p['banned_until'] > NOW():
        return 403, {'error': 'Compte suspendu temporairement (parties rejetées trop souvent).'}
    return 200, session_reply(x.c, p)


def r_logout(x):
    x.c.execute('DELETE FROM sessions WHERE sid = ?', (x.sid,))
    x.c.commit()
    return 200, {'ok': True}


def r_recover_request(x):
    if limited('rec:' + x.ip, 6, 3_600_000):
        return 429, {'error': 'Trop de demandes. Réessaie plus tard.'}
    if not mail_ready():
        return 503, {'error': 'La récupération par e-mail n’est pas encore activée. Demande un code de récupération à l’administrateur.'}
    p = find_by_pseudo(x.c, x.body.get('pseudo'))
    email = str(x.body.get('email') or '').strip().lower()
    if p and p['email'] and safe_eq(p['email'], email) and not limited('rec:' + p['id'], 3, 3_600_000):
        token = '%08d' % secrets.randbelow(10 ** 8)
        x.c.execute('UPDATE players SET rec_hash = ?, rec_until = ?, rec_tries = 0 WHERE id = ?', (sign('rec.' + p['id'] + '.' + token), NOW() + 15 * 60_000, p['id']))
        x.c.commit()
        try:
            send_mail(p['email'], 'Arène Mathématique : code de récupération',
                      'Bonjour %s,\n\nTon code de récupération : %s\n\nIl est valable 15 minutes. Si tu n’as rien demandé, ignore ce message : ton compte reste protégé.\n\nArène Mathématique · OmniMath' % (p['name'], token))
        except Exception:  # noqa: BLE001
            return 503, {'error': 'L’envoi de l’e-mail a échoué. Réessaie plus tard ou contacte l’administrateur.'}
    return 200, {'ok': True, 'message': 'Si le pseudo et l’e-mail correspondent, un code vient d’être envoyé (valable 15 minutes).'}


def r_recover_confirm(x):
    if limited('recc:' + x.ip, 20, 3_600_000):
        return 429, {'error': 'Trop d’essais. Réessaie plus tard.'}
    p = find_by_pseudo(x.c, x.body.get('pseudo'))
    token = re.sub(r'\D', '', str(x.body.get('token') or ''))
    bad = (400, {'error': 'Code de récupération incorrect ou expiré.'})
    if not p or not p['rec_hash'] or p['rec_until'] < NOW() or (p['rec_tries'] or 0) >= 5:
        return bad
    x.c.execute('UPDATE players SET rec_tries = rec_tries + 1 WHERE id = ?', (p['id'],))
    x.c.commit()
    if not safe_eq(p['rec_hash'], sign('rec.' + p['id'] + '.' + token)):
        return bad
    err = valid_code(x.body.get('code'), p['name'])
    if err:
        return 400, {'error': err}
    x.c.execute('UPDATE players SET code_hash = ?, fails = 0, locked_until = 0, rec_hash = NULL, rec_until = 0, rec_tries = 0 WHERE id = ?', (hash_code(x.body['code']), p['id']))
    x.c.execute('DELETE FROM sessions WHERE player = ?', (p['id'],))
    x.c.commit()
    return 200, session_reply(x.c, p)


def r_code(x):
    ok, err = try_code(x.c, x.player, x.body.get('old'))
    if not ok:
        return err
    e = valid_code(x.body.get('new'), x.player['name'])
    if e:
        return 400, {'error': e}
    x.c.execute('UPDATE players SET code_hash = ? WHERE id = ?', (hash_code(x.body['new']), x.player['id']))
    x.c.execute('DELETE FROM sessions WHERE player = ? AND sid != ?', (x.player['id'], x.sid))
    x.c.commit()
    return 200, {'ok': True}


def r_email(x):
    ok, err = try_code(x.c, x.player, x.body.get('code'))
    if not ok:
        return err
    email = str(x.body.get('email') or '').strip().lower()
    if len(email) > 254 or not EMAIL_RE.match(email):
        return 400, {'error': 'Adresse e-mail invalide.'}
    if x.c.execute('SELECT COUNT(*) FROM players WHERE email = ? AND id != ?', (email, x.player['id'])).fetchone()[0] >= MAX_PER_EMAIL:
        return 409, {'error': 'Cet e-mail est déjà utilisé par %d comptes.' % MAX_PER_EMAIL}
    x.c.execute('UPDATE players SET email = ? WHERE id = ?', (email, x.player['id']))
    x.c.commit()
    return 200, {'ok': True, 'email': mask_email(email)}


def r_delete(x):
    ok, err = try_code(x.c, x.player, x.body.get('code'))
    if not ok:
        return err
    pid = x.player['id']
    leave_guild(x.c, pid)
    for t in ('games', 'issued'):
        x.c.execute('DELETE FROM %s WHERE player = ?' % t, (pid,))
    x.c.execute('DELETE FROM sessions WHERE player = ?', (pid,))
    x.c.execute('DELETE FROM players WHERE id = ?', (pid,))
    x.c.commit()
    return 200, {'ok': True}


def r_admin_reset(x):
    if not _admin(x):
        return 403, {'error': 'Interdit.'}
    p = find_by_pseudo(x.c, x.body.get('pseudo'))
    if not p:
        return 404, {'error': 'Pseudo inconnu.'}
    token = '%08d' % secrets.randbelow(10 ** 8)
    x.c.execute('UPDATE players SET rec_hash = ?, rec_until = ?, rec_tries = 0 WHERE id = ?', (sign('rec.' + p['id'] + '.' + token), NOW() + 24 * 3_600_000, p['id']))
    x.c.commit()
    return 200, {'pseudo': p['name'], 'token': token, 'valid_hours': 24}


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
    return 200, {'id': p['id'], 'name': p['name'], 'email': mask_email(p['email']), 'mail': mail_ready(), 'strikes': p['strikes'], 'banned': p['banned_until'] > NOW(), 'battle': mine('battle'), 'clash': mine('clash')}


# ---- statistiques publiques et guildes (v1.9) ----
WEEK_MS = 7 * 86_400_000
GUILD_MAX = 30


def points_by_player(c, since=0, mode=None):
    """Points = somme, par (mode, catégorie), du meilleur score accepté (même règle que le classement)."""
    q = "SELECT player, SUM(best) AS pts FROM (SELECT player, mode, bucket, MAX(points) AS best FROM games WHERE verdict = 'accepted' AND created >= ?%s GROUP BY player, mode, bucket) GROUP BY player"
    if mode:
        return {r['player']: r['pts'] for r in c.execute(q % ' AND mode = ?', (since, mode))}
    return {r['player']: r['pts'] for r in c.execute(q % '', (since,))}


def guild_of(c, pid):
    return c.execute('SELECT g.id, g.name, g.tag, m.role FROM guild_members m JOIN guilds g ON g.id = m.guild WHERE m.player = ?', (pid,)).fetchone()


def leave_guild(c, pid):
    m = c.execute('SELECT guild, role FROM guild_members WHERE player = ?', (pid,)).fetchone()
    if not m:
        return
    c.execute('DELETE FROM guild_members WHERE player = ?', (pid,))
    rest = c.execute('SELECT player FROM guild_members WHERE guild = ? ORDER BY joined, player LIMIT 1', (m['guild'],)).fetchone()
    if not rest:
        c.execute('DELETE FROM guilds WHERE id = ?', (m['guild'],))
    elif m['role'] == 'owner':
        c.execute("UPDATE guild_members SET role = 'owner' WHERE player = ?", (rest['player'],))
        c.execute('UPDATE guilds SET owner = ? WHERE id = ?', (rest['player'], m['guild']))
    c.commit()


def r_player(x):
    raw = x.q.get('pseudo', [''])[0]
    p = find_by_pseudo(x.c, raw) if raw else x.player
    if not p:
        return 404, {'error': 'Joueur introuvable.'}
    pid = p['id']
    out = {'name': p['name'], 'since': time.strftime('%Y-%m', time.gmtime((p['created'] or 0) / 1000)), 'self': pid == x.player['id']}
    allp = points_by_player(x.c)
    week = points_by_player(x.c, NOW() - WEEK_MS)
    out['points'], out['weekly'] = allp.get(pid, 0), week.get(pid, 0)
    out['rank'] = 1 + sum(1 for v in allp.values() if v > out['points']) if out['points'] else None
    for m in ('battle', 'clash'):
        pm = points_by_player(x.c, 0, m)
        mine = pm.get(pid, 0)
        rows = x.c.execute("SELECT bucket, MAX(points) AS best, COUNT(*) AS games FROM games WHERE player = ? AND mode = ? AND verdict = 'accepted' GROUP BY bucket ORDER BY bucket", (pid, m)).fetchall()
        wins = 0
        for r in x.c.execute("SELECT result FROM games WHERE player = ? AND mode = ? AND verdict = 'accepted'", (pid, m)):
            try:
                res = json.loads(r['result'])
            except Exception:  # noqa: BLE001
                continue
            if (m == 'battle' and res.get('over') == 'win') or (m == 'clash' and res.get('winner') == 0):
                wins += 1
        out[m] = {'points': mine, 'rank': 1 + sum(1 for v in pm.values() if v > mine) if mine else None, 'games': sum(r['games'] for r in rows), 'wins': wins,
                  'buckets': [{'bucket': r['bucket'], 'best': r['best'], 'games': r['games']} for r in rows]}
    g = guild_of(x.c, pid)
    out['guild'] = {'id': g['id'], 'name': g['name'], 'tag': g['tag'], 'role': g['role']} if g else None
    return 200, out


def _guild_row(c, gid, allp, week):
    g = c.execute('SELECT * FROM guilds WHERE id = ?', (gid,)).fetchone()
    mem = c.execute('SELECT m.player, m.role, m.joined, p.name FROM guild_members m JOIN players p ON p.id = m.player WHERE m.guild = ? ORDER BY m.role = \'owner\' DESC, m.joined', (gid,)).fetchall()
    members = [{'name': r['name'], 'role': r['role'], 'weekly': week.get(r['player'], 0), 'points': allp.get(r['player'], 0)} for r in mem]
    members.sort(key=lambda m: (m['role'] != 'owner', -m['weekly'], -m['points']))
    return {'id': g['id'], 'name': g['name'], 'tag': g['tag'], 'motto': g['motto'] or '', 'count': len(members), 'max': GUILD_MAX,
            'weekly': sum(m['weekly'] for m in members), 'points': sum(m['points'] for m in members), 'members': members}


def r_guilds(x):
    allp, week = points_by_player(x.c), points_by_player(x.c, NOW() - WEEK_MS)
    q = pseudo_key(clean_name(x.q.get('q', [''])[0]))
    rows = [_guild_row(x.c, r['id'], allp, week) for r in x.c.execute('SELECT id FROM guilds').fetchall()]
    for r in rows:
        r.pop('members')
    if q:
        rows = [r for r in rows if q in pseudo_key(r['name']) or q == r['tag'].lower()]
    rows.sort(key=lambda r: (-r['weekly'], -r['points'], r['name']))
    return 200, {'rows': [dict(r, rank=i + 1) for i, r in enumerate(rows[:40])]}


def r_guild(x):
    try:
        gid = int(x.q.get('id', [''])[0])
    except ValueError:
        return 400, {'error': 'Guilde invalide.'}
    if not x.c.execute('SELECT 1 FROM guilds WHERE id = ?', (gid,)).fetchone():
        return 404, {'error': 'Guilde introuvable.'}
    allp, week = points_by_player(x.c), points_by_player(x.c, NOW() - WEEK_MS)
    row = _guild_row(x.c, gid, allp, week)
    ranks = sorted(((_guild_row(x.c, r['id'], allp, week)) for r in x.c.execute('SELECT id FROM guilds').fetchall()), key=lambda r: (-r['weekly'], -r['points'], r['name']))
    row['rank'] = 1 + [r['id'] for r in ranks].index(gid)
    mine = guild_of(x.c, x.player['id'])
    row['mine'] = bool(mine and mine['id'] == gid)
    row['owner'] = bool(mine and mine['id'] == gid and mine['role'] == 'owner')
    return 200, row


def r_guild_create(x):
    pid = x.player['id']
    if guild_of(x.c, pid):
        return 409, {'error': 'Tu es déjà dans une guilde : quitte-la d’abord.'}
    if limited('gc:' + pid, 3, 86_400_000):
        return 429, {'error': 'Trop de créations de guildes aujourd’hui.'}
    name = re.sub(r' +', ' ', ''.join(ch for ch in unicodedata.normalize('NFC', str(x.body.get('name') or '')) if ch.isalnum() or ch in ' _-').strip())[:20]
    k = pseudo_key(name)
    if len(name) < 3 or len(k) < 3:
        return 400, {'error': 'Nom de guilde trop court (3 à 20 caractères).'}
    if k in RESERVED:
        return 400, {'error': 'Ce nom est réservé.'}
    tag = ''.join(ch for ch in str(x.body.get('tag') or '') if ch.isalnum() and ch.isascii()).upper()
    if not 2 <= len(tag) <= 4:
        return 400, {'error': 'Le tag fait 2 à 4 lettres ou chiffres (sans accents).'}
    motto = ''.join(ch for ch in unicodedata.normalize('NFC', str(x.body.get('motto') or '')) if ch.isprintable())[:60].strip()
    try:
        cur = x.c.execute('INSERT INTO guilds (name, name_key, tag, motto, owner, created) VALUES (?,?,?,?,?,?)', (name, k, tag, motto, pid, NOW()))
    except sqlite3.IntegrityError:
        return 409, {'error': 'Ce nom de guilde est déjà pris.'}
    x.c.execute("INSERT INTO guild_members (player, guild, role, joined) VALUES (?,?,'owner',?)", (pid, cur.lastrowid, NOW()))
    x.c.commit()
    return 200, {'ok': True, 'id': cur.lastrowid}


def r_guild_join(x):
    pid = x.player['id']
    try:
        gid = int(x.body.get('id'))
    except (TypeError, ValueError):
        return 400, {'error': 'Guilde invalide.'}
    if guild_of(x.c, pid):
        return 409, {'error': 'Tu es déjà dans une guilde : quitte-la d’abord.'}
    if not x.c.execute('SELECT 1 FROM guilds WHERE id = ?', (gid,)).fetchone():
        return 404, {'error': 'Guilde introuvable.'}
    if x.c.execute('SELECT COUNT(*) FROM guild_members WHERE guild = ?', (gid,)).fetchone()[0] >= GUILD_MAX:
        return 409, {'error': 'Cette guilde est pleine (%d membres).' % GUILD_MAX}
    x.c.execute("INSERT INTO guild_members (player, guild, role, joined) VALUES (?,?,'member',?)", (pid, gid, NOW()))
    x.c.commit()
    return 200, {'ok': True}


def r_guild_leave(x):
    leave_guild(x.c, x.player['id'])
    return 200, {'ok': True}


def r_guild_kick(x):
    me = guild_of(x.c, x.player['id'])
    if not me or me['role'] != 'owner':
        return 403, {'error': 'Seul le chef de la guilde peut renvoyer un membre.'}
    t = find_by_pseudo(x.c, x.body.get('pseudo'))
    if not t or t['id'] == x.player['id']:
        return 400, {'error': 'Membre invalide.'}
    cur = x.c.execute('DELETE FROM guild_members WHERE player = ? AND guild = ?', (t['id'], me['id']))
    x.c.commit()
    return (200, {'ok': True}) if cur.rowcount else (404, {'error': 'Ce joueur n’est pas dans ta guilde.'})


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
    'GET /api/health': r_health, 'POST /api/signup': r_signup, 'POST /api/login': r_login, 'POST /api/logout': r_logout,
    'POST /api/recover/request': r_recover_request, 'POST /api/recover/confirm': r_recover_confirm, 'POST /api/code': r_code, 'POST /api/email': r_email,
    'POST /api/account/delete': r_delete, 'POST /api/admin/reset': r_admin_reset, 'POST /api/certify': r_certify,
    'GET /api/seed': r_seed, 'POST /api/submit': r_submit, 'GET /api/leaderboard': r_board, 'GET /api/me': r_me,
    'GET /api/admin/review': r_review, 'POST /api/admin/decide': r_decide,
    'GET /api/player': r_player, 'GET /api/guilds': r_guilds, 'GET /api/guild': r_guild, 'POST /api/guild/create': r_guild_create,
    'POST /api/guild/join': r_guild_join, 'POST /api/guild/leave': r_guild_leave, 'POST /api/guild/kick': r_guild_kick,
}
PUBLIC = {'GET /api/health', 'POST /api/signup', 'POST /api/login', 'POST /api/recover/request', 'POST /api/recover/confirm', 'GET /api/leaderboard', 'GET /api/admin/review', 'POST /api/admin/decide', 'POST /api/admin/reset'}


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
        x.env, x.ip, x.q, x.body, x.player, x.sid = env, ip, parse_qs(env.get('QUERY_STRING', '')), {}, None, None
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
            x.player, x.sid = auth(c, env)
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
