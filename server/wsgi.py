# Serveur de vérification du Robot Chérif — version Python (WSGI), pour PythonAnywhere gratuit.
# Python gère HTTP, base SQLite, jetons et limites ; le REJEU des parties est fait par le moteur du jeu (Node, verify-cli.mjs).
# Aucune dépendance externe (bibliothèque standard uniquement).
import base64
import calendar, hashlib, hmac as _hmac, json, os, re, secrets, smtplib, sqlite3, ssl, subprocess, time, glob, unicodedata
from email.message import EmailMessage
from urllib.parse import parse_qs

VERSION = '2.8.0'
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


def _new_uid(c):
    while True:
        u = str(secrets.randbelow(9_000_000) + 1_000_000)
        if not c.execute('SELECT 1 FROM players WHERE uid = ?', (u,)).fetchone():
            return u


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
      CREATE TABLE IF NOT EXISTS rooms (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT, kind TEXT, size INTEGER, level INTEGER DEFAULT 0, ci INTEGER, seed INTEGER, state TEXT, host TEXT, created INTEGER, started INTEGER, ended INTEGER,
        deadline INTEGER DEFAULT 0, cur TEXT, log TEXT DEFAULT '[]', winner INTEGER, reason TEXT, ver INTEGER DEFAULT 0, public INTEGER DEFAULT 0, rated INTEGER DEFAULT 0);
      CREATE INDEX IF NOT EXISTS rooms_code ON rooms(code);
      CREATE TABLE IF NOT EXISTS room_members (room INTEGER NOT NULL, player TEXT NOT NULL, slot INTEGER NOT NULL, joined INTEGER, tos INTEGER DEFAULT 0, "left" INTEGER DEFAULT 0, verdict TEXT, points INTEGER, score INTEGER, PRIMARY KEY (room, player));
      CREATE INDEX IF NOT EXISTS room_members_p ON room_members(player);
      CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL, b TEXT NOT NULL, since INTEGER, PRIMARY KEY (a, b));
      CREATE INDEX IF NOT EXISTS friends_b ON friends(b);
      CREATE TABLE IF NOT EXISTS invites (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, frm TEXT NOT NULL, "to" TEXT NOT NULL, ref INTEGER, state TEXT DEFAULT 'pending', created INTEGER, expires INTEGER);
      CREATE INDEX IF NOT EXISTS invites_to ON invites("to", state);
      CREATE TABLE IF NOT EXISTS quick (id TEXT PRIMARY KEY, player TEXT NOT NULL, seed INTEGER NOT NULL, issued INTEGER, done INTEGER DEFAULT 0, choice INTEGER, correct INTEGER, ms INTEGER, score INTEGER, result TEXT, shared INTEGER DEFAULT 0);
      CREATE UNIQUE INDEX IF NOT EXISTS quick_once ON quick(player, seed);
      CREATE INDEX IF NOT EXISTS quick_age ON quick(issued);
      CREATE TABLE IF NOT EXISTS quick_stats (player TEXT PRIMARY KEY, played INTEGER DEFAULT 0, good INTEGER DEFAULT 0, streak INTEGER DEFAULT 0, best INTEGER DEFAULT 0, xp INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS quick_extra (player TEXT PRIMARY KEY, sure INTEGER DEFAULT 0, cats TEXT DEFAULT '[]');
      CREATE TABLE IF NOT EXISTS quick_claims (player TEXT NOT NULL, key TEXT NOT NULL, at INTEGER, PRIMARY KEY (player, key));
      CREATE TABLE IF NOT EXISTS tally (player TEXT NOT NULL, month TEXT NOT NULL, cat TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (player, month, cat));
      CREATE TABLE IF NOT EXISTS buys (player TEXT NOT NULL, item TEXT NOT NULL, price INTEGER NOT NULL, at INTEGER, PRIMARY KEY (player, item));
      CREATE TABLE IF NOT EXISTS blocks (a TEXT NOT NULL, b TEXT NOT NULL, PRIMARY KEY (a, b));
      CREATE TABLE IF NOT EXISTS says (id INTEGER PRIMARY KEY AUTOINCREMENT, frm TEXT NOT NULL, "to" TEXT, room INTEGER, k INTEGER NOT NULL, at INTEGER);
      CREATE INDEX IF NOT EXISTS says_to ON says("to", room);
      CREATE TABLE IF NOT EXISTS counters (day TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, name));
      CREATE TABLE IF NOT EXISTS queue (player TEXT PRIMARY KEY, kind TEXT NOT NULL, size INTEGER, level INTEGER, ci INTEGER, since INTEGER);
      CREATE TABLE IF NOT EXISTS duel_stats (player TEXT NOT NULL, size INTEGER NOT NULL, rating REAL DEFAULT 1000, games INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, losses INTEGER DEFAULT 0, PRIMARY KEY (player, size));
    ''')
    have = {r[1] for r in c.execute('PRAGMA table_info(players)')}
    for col, typ in (('pseudo_key', 'TEXT'), ('code_hash', 'TEXT'), ('email', 'TEXT'), ('fails', 'INTEGER DEFAULT 0'), ('locked_until', 'INTEGER DEFAULT 0'),
                     ('rec_hash', 'TEXT'), ('rec_until', 'INTEGER DEFAULT 0'), ('rec_tries', 'INTEGER DEFAULT 0'), ('consent_v', 'TEXT'), ('consent_at', 'INTEGER'), ('look', 'TEXT'), ('uid', 'TEXT'), ('seen', 'INTEGER DEFAULT 0'), ('guest', 'INTEGER DEFAULT 0')):
        if col not in have:
            c.execute('ALTER TABLE players ADD COLUMN %s %s' % (col, typ))
    for tbl, col, typ in (('room_members', 'bot', 'TEXT'), ('rooms', 'bdiff', "TEXT DEFAULT 'facile'")):
        if col not in {r[1] for r in c.execute('PRAGMA table_info(%s)' % tbl)}:
            c.execute('ALTER TABLE %s ADD COLUMN %s %s' % (tbl, col, typ))
    c.execute('CREATE UNIQUE INDEX IF NOT EXISTS players_pseudo ON players(pseudo_key) WHERE pseudo_key IS NOT NULL')
    c.execute('CREATE INDEX IF NOT EXISTS players_email ON players(email)')
    for r in c.execute("SELECT id FROM players WHERE uid IS NULL").fetchall():
        c.execute('UPDATE players SET uid = ? WHERE id = ?', (_new_uid(c), r[0]))
    c.execute('CREATE UNIQUE INDEX IF NOT EXISTS players_uid ON players(uid) WHERE uid IS NOT NULL')
    # v2.8 : la maîtrise est conservée à part (les duels eux-mêmes sont effacés après 30 jours) ; reprise unique des duels encore présents
    if c.execute("INSERT OR IGNORE INTO counters (day, name, n) VALUES ('-', 'tally_backfill', 1)").rowcount == 1:
        for r in c.execute('SELECT id, player, seed, issued, result FROM quick WHERE done = 1 AND correct = 1').fetchall():
            add_tally(c, r, json.loads(r['result']).get('cat'))
    # anciennes identités anonymes (v1.5 à v1.6) : leur clé devient une session
    c.execute("INSERT OR IGNORE INTO sessions (sid, player, keyhash, created, last) SELECT 'legacy-' || id, id, keyhash, created, created FROM players WHERE keyhash != ''")
    c.commit()


def month_of(ms):
    return time.strftime('%Y-%m', time.gmtime((ms + DAY_SHIFT) / 1000))


def add_tally(c, row, cat):
    """Compte une réussite. Les défis reçus (même graine déjà jouée par un autre) ne comptent pas : la réponse a pu être soufflée."""
    if not cat or c.execute('SELECT 1 FROM quick WHERE seed = ? AND player <> ? AND issued <= ?', (row['seed'], row['player'], row['issued'])).fetchone():
        return
    m = month_of(row['issued'])
    c.execute('INSERT OR IGNORE INTO tally (player, month, cat) VALUES (?,?,?)', (row['player'], m, cat))
    c.execute('UPDATE tally SET n = n + 1 WHERE player = ? AND month = ? AND cat = ?', (row['player'], m, cat))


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
        x.c.execute("INSERT INTO players (id, keyhash, name, pseudo_key, code_hash, email, created, consent_v, consent_at, uid) VALUES (?,'',?,?,?,?,?,?,?,?)",
                    (pid, name, pseudo_key(name), hash_code(b['code']), email, NOW(), CONSENT_VERSION, NOW(), _new_uid(x.c)))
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


def erase_player(c, pid):
    leave_guild(c, pid)
    room = active_room(c, pid)
    if room:
        leave_room(c, room, pid)
    c.execute('DELETE FROM queue WHERE player = ?', (pid,))
    for t in ('room_members', 'duel_stats'):
        c.execute('DELETE FROM %s WHERE player = ?' % t, (pid,))
    c.execute('DELETE FROM friends WHERE a = ? OR b = ?', (pid, pid))
    c.execute('DELETE FROM invites WHERE frm = ? OR "to" = ?', (pid, pid))
    c.execute('DELETE FROM blocks WHERE a = ? OR b = ?', (pid, pid))
    c.execute('DELETE FROM says WHERE frm = ? OR "to" = ?', (pid, pid))
    for t in ('games', 'issued', 'quick', 'quick_stats', 'quick_extra', 'quick_claims', 'tally', 'buys'):
        c.execute('DELETE FROM %s WHERE player = ?' % t, (pid,))
    c.execute('DELETE FROM sessions WHERE player = ?', (pid,))
    c.execute('DELETE FROM players WHERE id = ?', (pid,))
    c.commit()
    _board.clear()


def r_delete(x):
    if not x.player['guest']:   # un invité n'a pas de code : sa session suffit
        ok, err = try_code(x.c, x.player, x.body.get('code'))
        if not ok:
            return err
    erase_player(x.c, x.player['id'])
    return 200, {'ok': True}


# ---- mode invité (v2.3) : jouer en ligne sans compte (pas de pseudo choisi, pas de code, pas d'e-mail) ----
GUEST_PURGE_DAYS = 60


def purge_guests(c):
    old = c.execute('SELECT id FROM players WHERE guest = 1 AND MAX(IFNULL(seen, 0), IFNULL(created, 0)) < ? LIMIT 40', (NOW() - GUEST_PURGE_DAYS * 86_400_000,)).fetchall()
    for r in old:
        erase_player(c, r['id'])


def r_guest(x):
    if limited('gst:' + x.ip, 40, 3_600_000):
        return 429, {'error': 'Trop d’invités créés depuis cette adresse. Réessaie plus tard.'}
    if x.body.get('consent') != CONSENT_VERSION:
        return 400, {'error': 'Tu dois accepter les conditions d’utilisation et la politique de confidentialité.'}
    purge_guests(x.c)
    pid = secrets.token_hex(16)
    for _ in range(30):
        name = 'Invité%04d' % secrets.randbelow(10_000)
        try:
            x.c.execute("INSERT INTO players (id, keyhash, name, pseudo_key, code_hash, email, created, consent_v, consent_at, uid, guest) VALUES (?,'',?,?,NULL,NULL,?,?,?,?,1)",
                        (pid, name, pseudo_key(name), NOW(), CONSENT_VERSION, NOW(), _new_uid(x.c)))
            x.c.commit()
            break
        except sqlite3.IntegrityError:
            continue
    else:
        return 503, {'error': 'Impossible de créer un invité maintenant.'}
    out = session_reply(x.c, x.c.execute('SELECT * FROM players WHERE id = ?', (pid,)).fetchone())
    out['guest'] = True
    return 200, out


def r_upgrade(x):
    _board.clear()
    """Transforme l'invité en vrai compte (pseudo + code + e-mail) : sa progression en ligne est conservée."""
    if not x.player['guest']:
        return 409, {'error': 'Ce compte est déjà un vrai compte.'}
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
    try:
        x.c.execute('UPDATE players SET name = ?, pseudo_key = ?, code_hash = ?, email = ?, guest = 0, consent_v = ?, consent_at = ? WHERE id = ?',
                    (name, pseudo_key(name), hash_code(b['code']), email, CONSENT_VERSION, NOW(), x.player['id']))
        x.c.commit()
    except sqlite3.IntegrityError as e:
        if 'pseudo' not in str(e):
            raise
        return 409, {'error': 'Ce pseudo est déjà pris.'}
    return 200, {'ok': True, 'name': name}


def no_guest(x, what):
    if x.player['guest']:
        return 403, {'error': 'Crée un compte (Mon compte) pour %s : les invités jouent en ligne mais ne sont pas classés.' % what, 'guest': True}
    return None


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
        if P.get('r'):
            coop_report(x.c, P['r'], pid, 'rejected', 0, None)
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
    _board.clear()
    x.c.execute('INSERT INTO games (player, mode, bucket, seed, verdict, points, result, flags, reasons, created) VALUES (?,?,?,?,?,?,?,?,?,?)', (pid, P['m'], bucket, P['s'], verdict, v['points'], json.dumps(v['result']), json.dumps(v['flags']), '[]', t))
    x.c.commit()
    if P.get('r'):
        coop_report(x.c, P['r'], pid, verdict, v['points'], v['result'])
    return 200, {'verdict': verdict, 'points': v['points'], 'result': v['result'], 'flags': len(v['flags'])}


_board = {}              # classements gardés 30 s en mémoire (quota CPU) ; vidés dès qu'un résultat change
BOARD_TTL = 30_000


def r_board(x):
    key = (x.q.get('mode', [None])[0], x.q.get('bucket', [None])[0])
    hit = _board.get(key)
    if hit and 0 <= NOW() - hit[0] < BOARD_TTL:
        return 200, hit[1]
    code, out = _read_board(x)
    if code == 200 and len(_board) < 64:
        _board[key] = (NOW(), out)
    return code, out


def _read_board(x):
    mode, bucket = x.q.get('mode', [None])[0], x.q.get('bucket', [None])[0]
    if mode == 'duel':
        size = 4 if bucket == 'v2' else 2
        rows = x.c.execute('SELECT p.name AS name, d.rating AS points FROM duel_stats d JOIN players p ON p.id = d.player WHERE p.guest = 0 AND d.size = ? AND d.games > 0 ORDER BY d.rating DESC, d.wins DESC LIMIT 50', (size,)).fetchall()
        return 200, {'mode': mode, 'bucket': bucket, 'rows': [{'rank': i + 1, 'name': r['name'], 'points': round(r['points'])} for i, r in enumerate(rows)]}
    if mode not in ('battle', 'clash'):
        return 400, {'error': 'Mode inconnu.'}
    if bucket:
        rows = x.c.execute("SELECT p.name AS name, MAX(g.points) AS points FROM games g JOIN players p ON p.id = g.player WHERE p.guest = 0 AND g.mode = ? AND g.bucket = ? AND g.verdict = 'accepted' GROUP BY g.player ORDER BY points DESC LIMIT 50", (mode, bucket)).fetchall()
    else:
        rows = x.c.execute("SELECT p.name AS name, SUM(b.best) AS points FROM (SELECT player, bucket, MAX(points) AS best FROM games WHERE mode = ? AND verdict = 'accepted' GROUP BY player, bucket) b JOIN players p ON p.id = b.player WHERE p.guest = 0 GROUP BY b.player ORDER BY points DESC LIMIT 50", (mode,)).fetchall()
    return 200, {'mode': mode, 'bucket': bucket, 'rows': [{'rank': i + 1, 'name': r['name'], 'points': r['points']} for i, r in enumerate(rows)]}


def r_me(x):
    p = x.player

    def mine(m):
        return [dict(r) for r in x.c.execute("SELECT bucket, MAX(points) AS best, COUNT(*) AS games FROM games WHERE player = ? AND mode = ? AND verdict = 'accepted' GROUP BY bucket", (p['id'], m)).fetchall()]
    return 200, {'id': p['id'], 'uid': p['uid'], 'guest': bool(p['guest']), 'name': p['name'], 'email': mask_email(p['email']), 'mail': mail_ready(), 'strikes': p['strikes'], 'banned': p['banned_until'] > NOW(), 'battle': mine('battle'), 'clash': mine('clash')}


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
    out = {'name': p['name'], 'uid': p['uid'], 'since': time.strftime('%Y-%m', time.gmtime((p['created'] or 0) / 1000)), 'self': pid == x.player['id']}
    allp = points_by_player(x.c)
    week = points_by_player(x.c, NOW() - WEEK_MS)
    out['points'], out['weekly'] = allp.get(pid, 0), week.get(pid, 0)
    out['look'] = look_json(p['look'])
    out['duel'] = {}
    for sz, key in ((2, 'v1'), (4, 'v2')):
        d = x.c.execute('SELECT rating, games, wins FROM duel_stats WHERE player = ? AND size = ?', (pid, sz)).fetchone()
        out['duel'][key] = {'rating': round(d['rating']), 'games': d['games'], 'wins': d['wins']} if d else {'rating': 1000, 'games': 0, 'wins': 0}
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


# ---------- Profil personnel (v2.6) : statistiques, compétences, historique, fair-play — visibles par soi seul ----------
AXES = {'algebre': ('algebre', 'reciproque', 'ordre'), 'analyse': ('domaine', 'derivation', 'integration', 'limites'),
        'ensembles': ('ensembles',), 'suites': ('suites', 'series')}
DAY_MS = 86_400_000
FAIR_MS = 90 * DAY_MS        # un incident cesse de compter après 90 jours
FAIR_ABANDON, FAIR_REJECT = 5, 10


def r_profile(x):
    c, pid = x.c, x.player['id']
    history = []
    solo = {'games': 0, 'wins': 0}
    for r in c.execute('SELECT mode, verdict, points, result, created FROM games WHERE player = ? ORDER BY created DESC', (pid,)).fetchall():
        res = json.loads(r['result'] or '{}')
        won = (r['mode'] == 'battle' and res.get('over') == 'win') or (r['mode'] == 'clash' and res.get('winner') == 0)
        if r['verdict'] == 'accepted':
            solo['games'] += 1
            solo['wins'] += int(won)
        if len(history) < 15:
            history.append({'at': r['created'], 'kind': r['mode'], 'won': won, 'points': r['points'], 'verdict': r['verdict']})
    team = {}
    for sz, key in ((2, 'duo'), (4, 'team')):
        d = c.execute('SELECT games, wins FROM duel_stats WHERE player = ? AND size = ?', (pid, sz)).fetchone()
        team[key] = {'games': d['games'], 'wins': d['wins']} if d else {'games': 0, 'wins': 0}
    for r in c.execute("SELECT r.size, r.winner, r.ended, m.slot FROM room_members m JOIN rooms r ON r.id = m.room WHERE m.player = ? AND r.kind = 'duel' AND r.state = 'done' ORDER BY r.ended DESC LIMIT 15", (pid,)).fetchall():
        history.append({'at': r['ended'], 'kind': 'duo' if r['size'] == 2 else 'team', 'won': r['winner'] == r['slot'] % 2, 'draw': r['winner'] == -1})
    cats, quick = {}, {'games': 0, 'wins': 0}
    for r in c.execute('SELECT result, issued FROM quick WHERE player = ? AND done = 1 ORDER BY issued DESC', (pid,)).fetchall():
        res = json.loads(r['result'])
        quick['games'] += 1
        quick['wins'] += int(res['correct'])
        if res.get('cat'):
            n = cats.setdefault(res['cat'], [0, 0])
            n[0] += int(res['correct'])
            n[1] += 1
        if quick['games'] <= 15:
            history.append({'at': r['issued'], 'kind': 'quick', 'won': res['correct'], 'points': res.get('total', 0), 'cat': res.get('cat')})
    radar = [{'k': k, 'right': sum(cats.get(m, (0, 0))[0] for m in members), 'total': sum(cats.get(m, (0, 0))[1] for m in members)} for k, members in AXES.items()]
    since = NOW() - FAIR_MS
    abandons = c.execute('SELECT COUNT(*) FROM room_members m JOIN rooms r ON r.id = m.room WHERE m.player = ? AND m."left" = 1 AND COALESCE(r.ended, r.started, r.created) >= ?', (pid, since)).fetchone()[0]
    rejected = c.execute("SELECT COUNT(*) FROM games WHERE player = ? AND verdict = 'rejected' AND created >= ?", (pid, since)).fetchone()[0]
    fair = {'score': max(0, 100 - FAIR_ABANDON * abandons - FAIR_REJECT * rejected), 'abandons': abandons, 'rejected': rejected}
    history.sort(key=lambda h: h['at'] or 0, reverse=True)
    return 200, {'mastery': mastery(c, pid), 'owned': sorted(owned(c, pid)), 'solo': solo, 'duo': team['duo'], 'team': team['team'], 'quick': quick, 'radar': radar, 'fair': fair, 'history': history[:15]}


def _guild_row(c, gid, allp, week):
    g = c.execute('SELECT * FROM guilds WHERE id = ?', (gid,)).fetchone()
    mem = c.execute('SELECT m.player, m.role, m.joined, p.name, p.look, p.uid FROM guild_members m JOIN players p ON p.id = m.player WHERE m.guild = ? ORDER BY m.role = \'owner\' DESC, m.joined', (gid,)).fetchall()
    members = [{'name': r['name'], 'uid': r['uid'], 'role': r['role'], 'weekly': week.get(r['player'], 0), 'points': allp.get(r['player'], 0), 'look': look_json(r['look'])} for r in mem]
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
    deny = no_guest(x, 'créer une guilde')
    if deny:
        return deny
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
    deny = no_guest(x, 'rejoindre une guilde')
    if deny:
        return deny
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
    _board.clear()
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


# ---- avatar synchronisé (v2.0) : seulement l'apparence (couleur + tenue), rien de privé ----
LOOK_SLOTS = ('head', 'face', 'top', 'bottom', 'socks', 'shoes', 'cape')
ITEM_RE = re.compile(r'^[a-z0-9_]{1,24}$')


def clean_look(d):
    if not isinstance(d, dict) or not isinstance(d.get('color'), str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', d['color']):
        return None
    o = d.get('outfit')
    if o is None:
        o = {}
    if not isinstance(o, dict):
        return None
    return {'color': d['color'].lower(), 'outfit': {k: o[k] for k in LOOK_SLOTS if isinstance(o.get(k), str) and ITEM_RE.match(o[k])}}


def look_json(raw):
    try:
        return json.loads(raw) if raw else None
    except Exception:  # noqa: BLE001
        return None


# objets à mériter : mêmes identifiants et seuils que src/wardrobe.js (un test le vérifie)
LOCKED = {'alkhw': ('algebre', 3), 'galois': ('algebre', 10), 'noether': ('algebre', 30), 'cauchy': ('analyse', 3), 'riemann': ('analyse', 10), 'euler': ('analyse', 30),
          'venn': ('ensembles', 3), 'cantor': ('ensembles', 10), 'hilbert': ('ensembles', 30), 'fibo': ('suites', 3), 'zenon': ('suites', 10), 'gauss': ('suites', 30)}


def mastery(c, pid):
    """Réussites du Duel éclair par compétence, recomptées par le serveur."""
    have = {k: 0 for k in AXES}
    for r in c.execute('SELECT cat, SUM(n) AS n FROM tally WHERE player = ? GROUP BY cat', (pid,)).fetchall():
        for k, members in AXES.items():
            if r['cat'] in members:
                have[k] += r['n']
    return have


def r_look(x):
    lk = clean_look(x.body)
    if lk is None:
        return 400, {'error': 'Apparence invalide.'}
    have = mastery(x.c, x.player['id'])
    mine = owned(x.c, x.player['id'])
    lk['outfit'] = {k: v for k, v in lk['outfit'].items() if (v not in LOCKED or have[LOCKED[v][0]] >= LOCKED[v][1]) and (v not in PRICES or v in mine)}
    x.c.execute('UPDATE players SET look = ? WHERE id = ?', (json.dumps(lk, separators=(',', ':')), x.player['id']))
    x.c.commit()
    return 200, {'ok': True, 'look': lk}


# ---- salles en ligne (v2.0) : duels Clash 1c1 / 2c2 arbitrés par le serveur, Battle en coopération ----
TURN_SECONDS = (90, 70, 55, 45)
GRACE_MS = 6000
START_GRACE_MS = 12_000
MAX_TIMEOUTS = 3          # trois tours manqués d'affilée = forfait
OPEN_TTL = 30 * 60_000
COOP_TTL = 60 * 60_000
CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'


def turn_ms(level):
    return TURN_SECONDS[level] * 1000 + GRACE_MS


def get_room(c, rid):
    return c.execute('SELECT * FROM rooms WHERE id = ?', (rid,)).fetchone()


def room_seats(c, rid):
    return c.execute('SELECT m.*, COALESCE(p.name, m.bot) AS name, p.look AS look FROM room_members m LEFT JOIN players p ON p.id = m.player WHERE m.room = ? ORDER BY m.slot', (rid,)).fetchall()


def active_room(c, pid):
    return c.execute("SELECT r.* FROM rooms r JOIN room_members m ON m.room = r.id WHERE m.player = ? AND r.state IN ('open', 'playing') ORDER BY r.id DESC LIMIT 1", (pid,)).fetchone()


def cleanup_rooms(c):
    t = NOW()
    old = [r['id'] for r in c.execute("SELECT id FROM rooms WHERE (state = 'open' AND created < ?) OR (state = 'playing' AND kind = 'coop' AND started < ?) OR (state = 'playing' AND kind = 'duel' AND deadline < ?)", (t - OPEN_TTL, t - COOP_TTL, t - 3_600_000)).fetchall()]
    for rid in old:
        r = get_room(c, rid)
        if r['state'] == 'open':
            c.execute('DELETE FROM room_members WHERE room = ?', (rid,))
            c.execute('DELETE FROM rooms WHERE id = ?', (rid,))
        else:
            c.execute("UPDATE rooms SET state = 'done', ended = ?, reason = 'expired' WHERE id = ?", (t, rid))
    c.commit()


def duel_cfg(c, room):
    seats = room_seats(c, room['id'])
    names = [''] * room['size']
    for s in seats:
        if 0 <= s['slot'] < room['size']:
            names[s['slot']] = s['name']
    return {'level': room['level'], 'seed': room['seed'], 'size': room['size'], 'names': names}


def elo_update(c, room, winner):
    """Cote Elo par format (1c1 / 2c2). Pas de changement si le même duo s'est déjà affronté 3 fois en 24 h (anti-échange de victoires)."""
    seats = room_seats(c, room['id'])
    if winner not in (0, 1) or len(seats) != room['size'] or any(s['bot'] for s in seats):
        return 0   # entraînement avec bots : aucune cote
    t = NOW()
    teams = {0: [s['player'] for s in seats if s['slot'] % 2 == 0], 1: [s['player'] for s in seats if s['slot'] % 2 == 1]}
    recent = c.execute("SELECT id FROM rooms WHERE kind = 'duel' AND state = 'done' AND rated = 1 AND ended > ? AND id != ?", (t - 86_400_000, room['id'])).fetchall()
    pairs = {}
    for r in recent:
        ss = c.execute('SELECT player, slot FROM room_members WHERE room = ?', (r['id'],)).fetchall()
        for a in ss:
            for b in ss:
                if a['slot'] % 2 == 0 and b['slot'] % 2 == 1:
                    k = (a['player'], b['player'])
                    pairs[k] = pairs.get(k, 0) + 1
    for a in teams[0]:
        for b in teams[1]:
            if pairs.get((a, b), 0) + pairs.get((b, a), 0) >= 3:
                return 0

    def rating(p):
        r = c.execute('SELECT rating FROM duel_stats WHERE player = ? AND size = ?', (p, room['size'])).fetchone()
        return r['rating'] if r else 1000.0
    avg = {k: sum(rating(p) for p in v) / max(1, len(v)) for k, v in teams.items()}
    for k in (0, 1):
        exp = 1 / (1 + 10 ** ((avg[1 - k] - avg[k]) / 400))
        res = 1.0 if winner == k else 0.0
        for p in teams[k]:
            r0 = rating(p)
            c.execute('INSERT OR IGNORE INTO duel_stats (player, size, rating, games, wins, losses) VALUES (?,?,1000,0,0,0)', (p, room['size']))
            c.execute('UPDATE duel_stats SET rating = ?, games = games + 1, wins = wins + ?, losses = losses + ? WHERE player = ? AND size = ?', (round(r0 + 24 * (res - exp), 1), int(res), int(1 - res), p, room['size']))
    return 1


def finish_duel(c, room, winner, reason, summary=None):
    _board.clear()
    rated = 0
    if winner in (0, 1):
        rated = elo_update(c, room, winner)
    elif winner == -1:
        for s in [q for q in room_seats(c, room['id']) if not q['bot']]:
            c.execute('INSERT OR IGNORE INTO duel_stats (player, size, rating, games, wins, losses) VALUES (?,?,1000,0,0,0)', (s['player'], room['size']))
            c.execute('UPDATE duel_stats SET games = games + 1 WHERE player = ? AND size = ?', (s['player'], room['size']))
    c.execute("UPDATE rooms SET state = 'done', winner = ?, ended = ?, reason = ?, rated = ?, cur = NULL, ver = ver + 1 WHERE id = ?", (winner, NOW(), reason, rated, room['id']))
    c.commit()


def duel_apply(c, room, entries):
    """Valide les entrées avec le moteur (rejeu complet côté Node), enregistre le journal. Renvoie (ok, message, résumé)."""
    log = json.loads(room['log'])
    cfg = duel_cfg(c, room)
    new = log + entries
    res = bridge({'op': 'pvp', 'cfg': cfg, 'log': new})
    if res.get('error'):
        return False, res['error'], None
    if not res.get('ok'):
        return False, res.get('reason', 'Coup refusé.'), None
    t = NOW()
    ended = res.get('done')
    cur = None if ended else res.get('wait')
    deadline = 0 if ended else t + turn_ms(room['level'])
    cur_row = c.execute("UPDATE rooms SET log = ?, ver = ver + 1, cur = ?, deadline = ? WHERE id = ? AND ver = ?", (json.dumps(new, separators=(',', ':')), cur, deadline, room['id'], room['ver']))
    if cur_row.rowcount != 1:
        c.rollback()
        return False, 'Un autre coup vient d’être joué : réessaie.', None
    c.commit()
    if ended:
        room = get_room(c, room['id'])
        finish_duel(c, room, res.get('winner'), 'normal')
    return True, '', res


def process_timeouts(c, room):
    for _ in range(4):
        room = get_room(c, room['id'])
        if not room or room['state'] != 'playing' or room['kind'] != 'duel' or not room['cur'] or NOW() <= room['deadline']:
            return room
        actor = room['cur']
        slot = int(actor[3]) * 2 + int(actor[1])
        m = c.execute('SELECT * FROM room_members WHERE room = ? AND slot = ?', (room['id'], slot)).fetchone()
        if m and m['bot']:
            bot_play(c, room)
            continue
        tos = (m['tos'] if m else MAX_TIMEOUTS) + 1
        if not m or tos >= MAX_TIMEOUTS:
            if m:
                c.execute('UPDATE room_members SET "left" = 1 WHERE room = ? AND slot = ?', (room['id'], slot))
            finish_duel(c, room, 1 - (slot % 2), 'forfeit')
            return get_room(c, room['id'])
        c.execute('UPDATE room_members SET tos = ? WHERE room = ? AND slot = ?', (tos, room['id'], slot))
        c.commit()
        ok, _msg, _res = duel_apply(c, room, [{'a': actor, 'ev': ['mv', {'kind': 'id', 'target': actor}], 'to': 1}])
        if not ok:
            return get_room(c, room['id'])
    return get_room(c, room['id'])


# ---- bots d'entraînement (v2.2) : ils complètent une partie, ne rapportent aucune cote et sont toujours signalés « Bot » ----
BOT_NAMES = ['Euclide', 'Gauss', 'Noether', 'Euler', 'Fermat', 'Riemann', 'Cantor', 'Hypatie', 'Pascal', 'Fibonacci', 'Galois', 'Ramanujan']
BOT_COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#fb923c']
MATCH_WAIT_MS = 30_000


def bot_look(name):
    return {'color': BOT_COLORS[sum(ord(ch) for ch in str(name)) % len(BOT_COLORS)], 'outfit': {}}


def bot_name(c, rid):
    used = {s['bot'] for s in c.execute('SELECT bot FROM room_members WHERE room = ? AND bot IS NOT NULL', (rid,)).fetchall()}
    for n in BOT_NAMES:
        if 'Bot ' + n not in used:
            return 'Bot ' + n
    return 'Bot %d' % (len(used) + 1)


def bot_diff_for(c, humans):
    """Les nouveaux joueurs affrontent d'abord des bots faciles ; ils montent en force avec l'expérience."""
    for pid in humans:
        g = c.execute('SELECT COALESCE(SUM(games), 0) FROM duel_stats WHERE player = ?', (pid,)).fetchone()[0]
        if g < 5:
            return 'facile'
    return 'normal'


def add_bot(c, rid, slot):
    c.execute('INSERT INTO room_members (room, player, slot, joined, tos, "left", bot) VALUES (?,?,?,?,0,0,?)', (rid, 'bot-' + secrets.token_hex(4), slot, NOW(), bot_name(c, rid)))


def bot_play(c, room):
    """Fait jouer les bots tant que c'est à l'un d'eux de jouer (au plus 6 coups d'affilée)."""
    for _ in range(6):
        room = get_room(c, room['id'])
        if not room or room['state'] != 'playing' or room['kind'] != 'duel' or not room['cur']:
            return room
        actor = room['cur']
        slot = int(actor[3]) * 2 + int(actor[1])
        m = c.execute('SELECT bot FROM room_members WHERE room = ? AND slot = ?', (room['id'], slot)).fetchone()
        if not m or not m['bot']:
            return room
        log = json.loads(room['log'])
        res = bridge({'op': 'pvp_bot', 'cfg': duel_cfg(c, room), 'log': log, 'diff': room['bdiff'] or 'facile'})
        evs = res.get('evs') if res.get('ok') else None
        ok = False
        if evs:
            ok, _msg, _r = duel_apply(c, room, [{'a': actor, 'ev': ev} for ev in evs])
        if not ok:   # repli : le bot passe son tour (coup « id »)
            ok, _msg, _r = duel_apply(c, get_room(c, room['id']), [{'a': actor, 'ev': ['mv', {'kind': 'id', 'target': actor}]}])
            if not ok:
                return get_room(c, room['id'])
    return get_room(c, room['id'])


def room_view(c, room, me_id, since=0):
    seats = room_seats(c, room['id'])
    t = NOW()
    out = {'id': room['id'], 'code': room['code'], 'kind': room['kind'], 'size': room['size'], 'level': room['level'], 'ci': room['ci'], 'state': room['state'], 'public': bool(room['public']),
           'host': room['host'] == me_id, 'reason': room['reason'], 'winner': room['winner'], 'ver': room['ver'],
           'seats': [{'slot': s['slot'], 'name': s['name'], 'me': s['player'] == me_id, 'host': s['player'] == room['host'], 'look': bot_look(s['name']) if s['bot'] else look_json(s['look']), 'bot': bool(s['bot']), 'status': s['verdict'] or ('left' if s['left'] else None)} for s in seats]}
    out['training'] = any(s['bot'] for s in seats)
    me = next((s for s in seats if s['player'] == me_id), None)
    out['mySlot'] = me['slot'] if me else None
    slots = {s['player']: s['slot'] for s in seats}
    out['says'] = [{'id': r['id'], 'slot': slots[r['frm']], 'k': r['k']} for r in c.execute('SELECT id, frm, k FROM says WHERE room = ? AND at > ? ORDER BY id', (room['id'], t - ROOM_SAY_MS)).fetchall()
                   if r['frm'] in slots and not blocked(c, me_id, r['frm'])]
    if room['kind'] == 'duel':
        log = json.loads(room['log'])
        since = max(0, min(int(since), len(log)))
        out.update({'seed': room['seed'] if room['state'] != 'open' else None, 'n': len(log), 'log': log[since:], 'cur': room['cur'], 'left_ms': max(0, room['deadline'] - t) if room['state'] == 'playing' else 0,
                    'rated': bool(room['rated']), 'turn_ms': turn_ms(room['level'])})
        if room['state'] == 'done':
            ratings = {}
            for s in seats:
                r = c.execute('SELECT rating FROM duel_stats WHERE player = ? AND size = ?', (s['player'], room['size'])).fetchone()
                ratings[s['slot']] = r['rating'] if r else 1000.0
            out['ratings'] = ratings
    else:
        tot = sum((s['points'] or 0) for s in seats)
        out.update({'total': tot, 'results': [{'slot': s['slot'], 'name': s['name'], 'verdict': s['verdict'], 'points': s['points'] or 0, 'score': s['score'] or 0} for s in seats]})
    return out


def _slot_free(c, rid, slot):
    return not c.execute('SELECT 1 FROM room_members WHERE room = ? AND slot = ?', (rid, slot)).fetchone()


def r_room_create(x):
    pid = x.player['id']
    if limited('room:' + pid, 12, 60_000):
        return 429, {'error': 'Trop de salles créées : attends un instant.'}
    cleanup_rooms(x.c)
    kind = x.body.get('kind')
    size = x.body.get('size', 2)
    if kind == 'duel':
        if size not in (2, 4) or not isinstance(size, int) or isinstance(size, bool):
            return 400, {'error': 'Format invalide (1c1 ou 2c2).'}
        level = x.body.get('level', 1)
        if not isinstance(level, int) or isinstance(level, bool) or not 0 <= level <= 3:
            return 400, {'error': 'Niveau invalide.'}
        ci = None
    elif kind == 'coop':
        size, level = 2, 0
        ci = x.body.get('ci')
        if not isinstance(ci, int) or isinstance(ci, bool) or not 0 <= ci <= 9:
            return 400, {'error': 'Classe invalide.'}
    else:
        return 400, {'error': 'Type de salle inconnu.'}
    cur = active_room(x.c, pid)
    if cur:
        if cur['state'] == 'playing':
            return 409, {'error': 'Tu as déjà une partie en cours.', 'room': cur['id']}
        leave_room(x.c, cur, pid)
    for _ in range(20):
        code = ''.join(secrets.choice(CODE_CHARS) for _ in range(5))
        if not x.c.execute("SELECT 1 FROM rooms WHERE code = ? AND state != 'done'", (code,)).fetchone():
            break
    cu = x.c.execute('INSERT INTO rooms (code, kind, size, level, ci, state, host, created, public, log, ver, rated) VALUES (?,?,?,?,?,?,?,?,?,?,0,0)',
                     (code, kind, size, level, ci, 'open', pid, NOW(), 1 if x.body.get('public') else 0, '[]'))
    rid = cu.lastrowid
    x.c.execute('INSERT INTO room_members (room, player, slot, joined, tos, "left") VALUES (?,?,0,?,0,0)', (rid, pid, NOW()))
    x.c.commit()
    return 200, room_view(x.c, get_room(x.c, rid), pid)


def leave_room(c, room, pid):
    rid = room['id']
    if room['state'] == 'open':
        c.execute('DELETE FROM room_members WHERE room = ? AND player = ?', (rid, pid))
        rest = c.execute('SELECT player FROM room_members WHERE room = ? ORDER BY joined LIMIT 1', (rid,)).fetchone()
        if not rest:
            c.execute('DELETE FROM rooms WHERE id = ?', (rid,))
        elif room['host'] == pid:
            c.execute('UPDATE rooms SET host = ? WHERE id = ?', (rest['player'], rid))
    elif room['state'] == 'playing':
        if room['kind'] == 'duel':
            m = c.execute('SELECT slot FROM room_members WHERE room = ? AND player = ?', (rid, pid)).fetchone()
            if m:
                c.execute('UPDATE room_members SET "left" = 1 WHERE room = ? AND player = ?', (rid, pid))
                finish_duel(c, room, 1 - (m['slot'] % 2), 'forfeit')
        else:
            c.execute('UPDATE room_members SET "left" = 1 WHERE room = ? AND player = ? AND verdict IS NULL', (rid, pid))
            coop_check(c, rid)
    c.commit()


def r_room_join(x):
    pid = x.player['id']
    if limited('roomj:' + pid, 30, 60_000):
        return 429, {'error': 'Trop d’essais : attends un instant.'}
    cleanup_rooms(x.c)
    code = str(x.body.get('code', '')).strip().upper()
    room = x.c.execute("SELECT * FROM rooms WHERE code = ? AND state != 'done' ORDER BY id DESC", (code,)).fetchone() if code else (get_room(x.c, x.body['id']) if isinstance(x.body.get('id'), int) else None)
    if not room or room['state'] != 'open':
        return 404, {'error': 'Salle introuvable, déjà lancée ou fermée.'}
    seats = room_seats(x.c, room['id'])
    if any(s['player'] == pid for s in seats):
        return 200, room_view(x.c, room, pid)
    cur = active_room(x.c, pid)
    if cur:
        if cur['state'] == 'playing':
            return 409, {'error': 'Tu as déjà une partie en cours.', 'room': cur['id']}
        leave_room(x.c, cur, pid)
    want = x.body.get('slot')
    free = [s for s in range(room['size']) if _slot_free(x.c, room['id'], s)]
    if not free:
        return 409, {'error': 'Salle pleine.'}
    if isinstance(want, int) and not isinstance(want, bool):
        if want not in free:
            return 409, {'error': 'Cette place est prise.'}
        slot = want
    else:
        slot = free[0]
    x.c.execute('INSERT INTO room_members (room, player, slot, joined, tos, "left") VALUES (?,?,?,?,0,0)', (room['id'], pid, slot, NOW()))
    x.c.commit()
    return 200, room_view(x.c, get_room(x.c, room['id']), pid)


def r_room_seat(x):
    pid = x.player['id']
    room = get_room(x.c, x.body.get('id')) if isinstance(x.body.get('id'), int) else None
    slot = x.body.get('slot')
    if not room or room['state'] != 'open' or not isinstance(slot, int) or isinstance(slot, bool) or not 0 <= slot < room['size']:
        return 400, {'error': 'Place invalide.'}
    if not x.c.execute('SELECT 1 FROM room_members WHERE room = ? AND player = ?', (room['id'], pid)).fetchone():
        return 403, {'error': 'Tu n’es pas dans cette salle.'}
    if not _slot_free(x.c, room['id'], slot):
        return 409, {'error': 'Cette place est prise.'}
    x.c.execute('UPDATE room_members SET slot = ? WHERE room = ? AND player = ?', (slot, room['id'], pid))
    x.c.commit()
    return 200, room_view(x.c, get_room(x.c, room['id']), pid)


def r_room_leave(x):
    room = active_room(x.c, x.player['id'])
    if room:
        leave_room(x.c, room, x.player['id'])
    return 200, {'ok': True}


def r_room_start(x):
    pid = x.player['id']
    room = get_room(x.c, x.body.get('id')) if isinstance(x.body.get('id'), int) else None
    if not room or room['host'] != pid:
        return 403, {'error': 'Seul le chef de la salle peut lancer.'}
    if room['state'] != 'open':
        return 409, {'error': 'La partie est déjà lancée.'}
    n = x.c.execute('SELECT COUNT(*) n FROM room_members WHERE room = ?', (room['id'],)).fetchone()['n']
    if room['kind'] == 'duel' and n != room['size']:
        return 409, {'error': 'Il manque des joueurs (%d/%d).' % (n, room['size'])}
    if room['kind'] == 'coop' and n < 2:
        return 409, {'error': 'Il faut être deux pour une partie en coopération.'}
    t = NOW()
    seed = secrets.randbits(32)
    cur = 't0p0' if room['kind'] == 'duel' else None
    dl = t + turn_ms(room['level']) + START_GRACE_MS if room['kind'] == 'duel' else 0
    x.c.execute("UPDATE rooms SET state = 'playing', seed = ?, started = ?, cur = ?, deadline = ?, ver = ver + 1, bdiff = ? WHERE id = ? AND state = 'open'", (seed, t, cur, dl, bot_diff_for(x.c, [r['player'] for r in x.c.execute('SELECT player FROM room_members WHERE room = ? AND bot IS NULL', (room['id'],))]), room['id']))
    x.c.commit()
    if room['kind'] == 'duel':
        bot_play(x.c, get_room(x.c, room['id']))
    return 200, room_view(x.c, get_room(x.c, room['id']), pid)


def r_room_list(x):
    cleanup_rooms(x.c)
    kind = x.q.get('kind', ['duel'])[0]
    try:
        size = int(x.q.get('size', ['2'])[0])
    except ValueError:
        size = 2
    rows = x.c.execute("SELECT r.*, (SELECT COUNT(*) FROM room_members m WHERE m.room = r.id) AS n, (SELECT p.name FROM players p WHERE p.id = r.host) AS hostname FROM rooms r WHERE r.state = 'open' AND r.public = 1 AND r.kind = ? AND r.size = ? ORDER BY r.created DESC LIMIT 12", (kind, size)).fetchall()
    return 200, {'rows': [{'id': r['id'], 'code': r['code'], 'host': r['hostname'], 'n': r['n'], 'size': r['size'], 'level': r['level'], 'ci': r['ci']} for r in rows if r['n'] < r['size']]}


def r_room(x):
    pid = x.player['id']
    if limited('poll:' + pid, 90, 60_000):
        return 429, {'error': 'Trop de requêtes.'}
    try:
        rid = int(x.q.get('id', [''])[0])
        since = int(x.q.get('since', ['0'])[0])
    except ValueError:
        return 400, {'error': 'Salle invalide.'}
    room = get_room(x.c, rid)
    if not room or not x.c.execute('SELECT 1 FROM room_members WHERE room = ? AND player = ?', (rid, pid)).fetchone():
        return 404, {'error': 'Salle introuvable.'}
    if room['state'] == 'playing' and room['kind'] == 'duel':
        room = process_timeouts(x.c, room)
        room = bot_play(x.c, room) or room
    elif room['state'] == 'playing' and room['kind'] == 'coop':
        coop_check(x.c, rid)
        room = get_room(x.c, rid)
    return 200, room_view(x.c, room, pid, since)


def r_room_mine(x):
    room = active_room(x.c, x.player['id'])
    if room and room['state'] == 'playing' and room['kind'] == 'duel':
        room = process_timeouts(x.c, room)
        room = bot_play(x.c, room) or room
    if room and room['state'] in ('open', 'playing'):
        return 200, {'room': room_view(x.c, room, x.player['id'])}
    return 200, {'room': None}


def r_room_move(x):
    pid = x.player['id']
    room = get_room(x.c, x.body.get('id')) if isinstance(x.body.get('id'), int) else None
    evs = x.body.get('evs')
    if not room or room['kind'] != 'duel' or not isinstance(evs, list) or not 1 <= len(evs) <= 3:
        return 400, {'error': 'Coup invalide.'}
    m = x.c.execute('SELECT * FROM room_members WHERE room = ? AND player = ?', (room['id'], pid)).fetchone()
    if not m:
        return 403, {'error': 'Tu n’es pas dans cette salle.'}
    if room['state'] != 'playing':
        return 409, {'error': 'La partie n’est pas en cours.', 'state': room['state']}
    actor = 't%dp%d' % (m['slot'] % 2, m['slot'] // 2)
    if room['cur'] != actor:
        return 409, {'error': 'Ce n’est pas ton tour.'}
    if not isinstance(evs[-1], list) or not evs[-1] or evs[-1][0] != 'mv':
        return 400, {'error': 'Il faut finir par un coup.'}
    ok, msg, res = duel_apply(x.c, room, [{'a': actor, 'ev': ev} for ev in evs])
    if not ok:
        return 400, {'error': msg}
    x.c.execute('UPDATE room_members SET tos = 0 WHERE room = ? AND player = ?', (room['id'], pid))
    x.c.commit()
    bot_play(x.c, get_room(x.c, room['id']))
    return 200, room_view(x.c, get_room(x.c, room['id']), pid, int(x.body.get('since', 0)) if isinstance(x.body.get('since'), int) else 0)


def r_room_seed(x):
    pid = x.player['id']
    room = get_room(x.c, x.body.get('id')) if isinstance(x.body.get('id'), int) else None
    if not room or room['kind'] != 'coop' or room['state'] != 'playing':
        return 404, {'error': 'Partie en coopération introuvable.'}
    m = x.c.execute('SELECT * FROM room_members WHERE room = ? AND player = ?', (room['id'], pid)).fetchone()
    if not m or m['left']:
        return 403, {'error': 'Tu n’es pas dans cette partie.'}
    if m['verdict']:
        return 409, {'error': 'Ta partie est déjà envoyée.'}
    t = NOW()
    nonce = secrets.token_urlsafe(6)
    params = {'ci': room['ci']}
    payload = {'p': pid, 'm': 'battle', 'a': params, 's': room['seed'], 'i': t, 'n': nonce, 'r': room['id']}
    b = b64u(json.dumps(payload, separators=(',', ':')).encode())
    x.c.execute('INSERT INTO issued (tid, player, mode, params, seed, issued) VALUES (?,?,?,?,?,?)', (nonce, pid, 'battle', json.dumps(params), room['seed'], t))
    x.c.commit()
    return 200, {'seed': room['seed'], 'token': b + '.' + sign(b), 'mode': 'battle', 'ci': room['ci']}


def coop_report(c, rid, pid, verdict, points, result):
    score = 0
    if isinstance(result, dict):
        score = int(result.get('score') or 0)
    c.execute('UPDATE room_members SET verdict = ?, points = ?, score = ? WHERE room = ? AND player = ? AND verdict IS NULL', (verdict, points, score, rid, pid))
    c.commit()
    coop_check(c, rid)


def coop_check(c, rid):
    room = get_room(c, rid)
    if not room or room['kind'] != 'coop' or room['state'] != 'playing':
        return
    seats = c.execute('SELECT verdict, "left" FROM room_members WHERE room = ?', (rid,)).fetchall()
    late = NOW() - (room['started'] or 0) > 50 * 60_000
    if all(s['verdict'] or s['left'] or late for s in seats):
        c.execute("UPDATE room_members SET verdict = 'absent' WHERE room = ? AND verdict IS NULL", (rid,))
        c.execute("UPDATE rooms SET state = 'done', ended = ?, reason = 'normal', ver = ver + 1 WHERE id = ?", (NOW(), rid))
        c.commit()


# ---- identité, amis et invitations (v2.1) ----
ONLINE_MS = 45_000
INVITE_TTL = {'friend': 7 * 86_400_000, 'guild': 7 * 86_400_000, 'room': 180_000}
MAX_PENDING = 20


def pair(a, b):
    return (a, b) if a < b else (b, a)


def are_friends(c, a, b):
    x, y = pair(a, b)
    return bool(c.execute('SELECT 1 FROM friends WHERE a = ? AND b = ?', (x, y)).fetchone())


def add_friends(c, a, b):
    x, y = pair(a, b)
    c.execute('INSERT OR IGNORE INTO friends (a, b, since) VALUES (?,?,?)', (x, y, NOW()))


def where_is(c, p):
    """Où est ce joueur ? 'off' (hors ligne), 'lobby', 'room' (salle d'attente), 'playing' (en partie)."""
    if NOW() - (p['seen'] or 0) > ONLINE_MS:
        return 'off'
    r = active_room(c, p['id'])
    return 'playing' if r and r['state'] == 'playing' else 'room' if r else 'lobby'


def card(c, p, rel=None):
    g = guild_of(c, p['id'])
    out = {'name': p['name'], 'uid': p['uid'], 'look': look_json(p['look']), 'where': where_is(c, p), 'guild': g['tag'] if g else None}
    if rel is not None:
        out['rel'] = rel
    return out


def relation(c, me, other):
    if are_friends(c, me, other):
        return 'friend'
    if c.execute("SELECT 1 FROM invites WHERE kind = 'friend' AND frm = ? AND \"to\" = ? AND state = 'pending' AND expires > ?", (me, other, NOW())).fetchone():
        return 'sent'
    if c.execute("SELECT 1 FROM invites WHERE kind = 'friend' AND frm = ? AND \"to\" = ? AND state = 'pending' AND expires > ?", (other, me, NOW())).fetchone():
        return 'received'
    return 'none'


def r_social(x):
    """Sondage léger (toutes les ~6 s) : mes amis avec leur présence + mes invitations en attente. Sert aussi de signal « en ligne »."""
    pid = x.player['id']
    if limited('soc:' + pid, 60, 60_000):
        return 429, {'error': 'Trop de requêtes.'}
    c = x.c
    rows = c.execute('SELECT p.* FROM friends f JOIN players p ON p.id = CASE WHEN f.a = ? THEN f.b ELSE f.a END WHERE f.a = ? OR f.b = ?', (pid, pid, pid)).fetchall()
    friends = [card(c, p) for p in rows]
    order = {'room': 0, 'lobby': 1, 'playing': 2, 'off': 3}
    friends.sort(key=lambda f: (order[f['where']], f['name'].casefold()))
    inbox = []
    for r in c.execute("SELECT i.*, p.name, p.uid, p.look FROM invites i JOIN players p ON p.id = i.frm WHERE i.\"to\" = ? AND i.state = 'pending' AND i.expires > ? ORDER BY i.id DESC LIMIT 30", (pid, NOW())).fetchall():
        it = {'id': r['id'], 'kind': r['kind'], 'from': {'name': r['name'], 'uid': r['uid'], 'look': look_json(r['look'])}, 'left_ms': r['expires'] - NOW(), 'age_ms': NOW() - r['created']}
        if r['kind'] == 'guild':
            g = c.execute('SELECT name, tag FROM guilds WHERE id = ?', (r['ref'],)).fetchone()
            if not g:
                continue
            it['guild'] = {'name': g['name'], 'tag': g['tag']}
        elif r['kind'] == 'room':
            rm = get_room(c, r['ref'])
            if not rm or rm['state'] != 'open':
                continue
            it['room'] = {'kind': rm['kind'], 'size': rm['size'], 'level': rm['level'], 'ci': rm['ci']}
        inbox.append(it)
    says = []
    for r in c.execute('SELECT s.id, s.k, p.name, p.uid, p.look FROM says s JOIN players p ON p.id = s.frm WHERE s."to" = ? AND s.room IS NULL AND s.at > ? ORDER BY s.id LIMIT 10', (pid, NOW() - SAY_TTL)).fetchall():
        says.append({'k': r['k'], 'from': {'name': r['name'], 'uid': r['uid'], 'look': look_json(r['look'])}})
    if says:   # livré une seule fois
        c.execute('DELETE FROM says WHERE "to" = ? AND room IS NULL', (pid,))
        c.commit()
    blocks = [{'name': r['name'], 'uid': r['uid']} for r in c.execute('SELECT p.name, p.uid FROM blocks b JOIN players p ON p.id = b.b WHERE b.a = ? ORDER BY p.name', (pid,)).fetchall()]
    g = guild_of(c, pid)
    return 200, {'says': says, 'blocked': blocks, 'uid': x.player['uid'], 'guest': bool(x.player['guest']), 'where': where_is(c, x.player), 'guild': g['tag'] if g else None, 'friends': friends, 'inbox': inbox, 'online': sum(1 for f in friends if f['where'] != 'off')}


def r_find(x):
    pid = x.player['id']
    if limited('find:' + pid, 30, 60_000):
        return 429, {'error': 'Trop de recherches : attends un instant.'}
    q = str(x.q.get('q', [''])[0]).strip()
    digits = q.lstrip('#').replace(' ', '')
    rows = []
    if digits.isdigit() and 4 <= len(digits) <= 7:
        r = x.c.execute('SELECT * FROM players WHERE uid = ?', (digits,)).fetchone()
        if r:
            rows.append(r)
    if not rows:
        k = pseudo_key(q.lstrip('#')).replace('\\', '').replace('%', '').replace('_', '')
        if len(k) < 3:
            return 400, {'error': 'Tape au moins 3 lettres du pseudo, ou un identifiant (#1234567).'}
        rows = x.c.execute("SELECT * FROM players WHERE pseudo_key LIKE ? ESCAPE '\\' ORDER BY (pseudo_key = ?) DESC, pseudo_key LIMIT 8", (k + '%', k)).fetchall()
    out = [card(x.c, r, relation(x.c, pid, r['id'])) for r in rows if r['id'] != pid and not blocked(x.c, r['id'], pid) and not blocked(x.c, pid, r['id'])]
    return 200, {'rows': out}


def _target(c, body):
    u = str(body.get('uid') or '').lstrip('#').strip()
    return c.execute('SELECT * FROM players WHERE uid = ?', (u,)).fetchone() if u.isdigit() else None


def _in_playing(c, pid):
    r = active_room(c, pid)
    return bool(r and r['state'] == 'playing')


def r_invite(x):
    me = x.player
    pid = me['id']
    kind = x.body.get('kind')
    if kind not in INVITE_TTL:
        return 400, {'error': 'Invitation invalide.'}
    if limited('inv:' + pid, 40, 3_600_000):
        return 429, {'error': 'Trop d’invitations envoyées : réessaie plus tard.'}
    to = _target(x.c, x.body)
    if not to or to['id'] == pid:
        return 404, {'error': 'Joueur introuvable.'}
    tid = to['id']
    c = x.c
    if blocked(c, tid, pid):      # bloqué : réponse ordinaire, rien n'est livré
        return 200, {'ok': True}
    if blocked(c, pid, tid):
        return 409, {'error': 'Débloque d’abord ce joueur.'}
    pend = c.execute("SELECT COUNT(*) FROM invites WHERE \"to\" = ? AND state = 'pending' AND expires > ?", (tid, NOW())).fetchone()[0]
    ref = None
    if kind == 'friend':
        if are_friends(c, pid, tid):
            return 409, {'error': 'Vous êtes déjà amis.'}
        back = c.execute("SELECT id FROM invites WHERE kind = 'friend' AND frm = ? AND \"to\" = ? AND state = 'pending' AND expires > ?", (tid, pid, NOW())).fetchone()
        if back:   # il m'avait déjà invité : on devient amis tout de suite
            add_friends(c, pid, tid)
            c.execute("UPDATE invites SET state = 'accepted' WHERE id = ?", (back['id'],))
            c.commit()
            return 200, {'ok': True, 'friends': True}
    elif kind == 'guild':
        g = guild_of(c, pid)
        if not g:
            return 403, {'error': 'Tu n’as pas de guilde.'}
        if guild_of(c, tid):
            return 409, {'error': 'Ce joueur est déjà dans une guilde.'}
        if c.execute('SELECT COUNT(*) FROM guild_members WHERE guild = ?', (g['id'],)).fetchone()[0] >= GUILD_MAX:
            return 409, {'error': 'Ta guilde est pleine.'}
        ref = g['id']
    else:
        if not are_friends(c, pid, tid):
            return 403, {'error': 'Tu ne peux inviter en salle que tes amis.'}
        room = active_room(c, pid)
        if not room or room['state'] != 'open':
            return 409, {'error': 'Crée d’abord une salle d’attente, puis invite.'}
        if not any(_slot_free(c, room['id'], s) for s in range(room['size'])):
            return 409, {'error': 'Ta salle est pleine.'}
        if _in_playing(c, tid):
            return 409, {'error': 'Ce joueur est en pleine partie.'}
        if c.execute('SELECT 1 FROM room_members WHERE room = ? AND player = ?', (room['id'], tid)).fetchone():
            return 409, {'error': 'Il est déjà dans ta salle.'}
        ref = room['id']
    dup = c.execute("SELECT id FROM invites WHERE kind = ? AND frm = ? AND \"to\" = ? AND state = 'pending' AND expires > ? AND IFNULL(ref, 0) = IFNULL(?, 0)", (kind, pid, tid, NOW(), ref)).fetchone()
    if dup:
        if kind == 'room':   # on peut relancer une invitation de salle
            c.execute('UPDATE invites SET created = ?, expires = ? WHERE id = ?', (NOW(), NOW() + INVITE_TTL['room'], dup['id']))
            c.commit()
            return 200, {'ok': True, 'resent': True}
        return 409, {'error': 'Invitation déjà envoyée.'}
    if pend >= MAX_PENDING:
        return 429, {'error': 'Ce joueur a déjà beaucoup d’invitations en attente.'}
    c.execute('INSERT INTO invites (kind, frm, "to", ref, state, created, expires) VALUES (?,?,?,?,\'pending\',?,?)', (kind, pid, tid, ref, NOW(), NOW() + INVITE_TTL[kind]))
    c.commit()
    return 200, {'ok': True}


def r_invite_answer(x):
    pid = x.player['id']
    c = x.c
    try:
        iid = int(x.body.get('id'))
    except (TypeError, ValueError):
        return 400, {'error': 'Invitation invalide.'}
    inv = c.execute("SELECT * FROM invites WHERE id = ? AND \"to\" = ?", (iid, pid)).fetchone()
    if not inv or inv['state'] != 'pending' or inv['expires'] <= NOW():
        return 404, {'error': 'Cette invitation n’est plus valable.'}
    if not x.body.get('accept'):
        c.execute("UPDATE invites SET state = 'declined' WHERE id = ?", (iid,))
        c.commit()
        return 200, {'ok': True}
    if inv['kind'] == 'friend':
        add_friends(c, pid, inv['frm'])
    elif inv['kind'] == 'guild':
        if x.player['guest']:
            return 403, {'error': 'Crée un compte pour rejoindre une guilde.', 'guest': True}
        if guild_of(c, pid):
            return 409, {'error': 'Tu es déjà dans une guilde : quitte-la d’abord.'}
        if not c.execute('SELECT 1 FROM guilds WHERE id = ?', (inv['ref'],)).fetchone():
            return 404, {'error': 'Cette guilde n’existe plus.'}
        if c.execute('SELECT COUNT(*) FROM guild_members WHERE guild = ?', (inv['ref'],)).fetchone()[0] >= GUILD_MAX:
            return 409, {'error': 'Cette guilde est pleine.'}
        c.execute("INSERT INTO guild_members (player, guild, role, joined) VALUES (?,?,'member',?)", (pid, inv['ref'], NOW()))
    else:
        x.body = {'id': inv['ref']}
        code, obj = r_room_join(x)
        if code != 200:
            return code, obj
        c.execute("UPDATE invites SET state = 'accepted' WHERE id = ?", (iid,))
        c.commit()
        return 200, {'ok': True, 'room': obj}
    c.execute("UPDATE invites SET state = 'accepted' WHERE id = ?", (iid,))
    c.commit()
    return 200, {'ok': True}


PHRASES = 16            # nombre de phrases de src/phrases.js
SAY_TTL = 10 * 60_000
ROOM_SAY_MS = 8_000


def blocked(c, a, b):
    """a a-t-il bloqué b ?"""
    return bool(c.execute('SELECT 1 FROM blocks WHERE a = ? AND b = ?', (a, b)).fetchone())


def r_block(x):
    c, pid = x.c, x.player['id']
    to = _target(c, x.body)
    if not to or to['id'] == pid:
        return 404, {'error': 'Joueur introuvable.'}
    if x.body.get('on', True):
        if c.execute('SELECT COUNT(*) FROM blocks WHERE a = ?', (pid,)).fetchone()[0] >= 200:
            return 429, {'error': 'Liste de blocage pleine.'}
        c.execute('INSERT OR IGNORE INTO blocks (a, b) VALUES (?,?)', (pid, to['id']))
        c.execute('DELETE FROM friends WHERE a = ? AND b = ?', pair(pid, to['id']))
        c.execute('DELETE FROM invites WHERE (frm = ? AND "to" = ?) OR (frm = ? AND "to" = ?)', (pid, to['id'], to['id'], pid))
        c.execute('DELETE FROM says WHERE frm = ? AND "to" = ?', (to['id'], pid))
    else:
        c.execute('DELETE FROM blocks WHERE a = ? AND b = ?', (pid, to['id']))
    c.commit()
    return 200, {'ok': True}


def r_say(x):
    """Phrase rapide à un ami, ou dans la salle où l'on se trouve : seulement un numéro de la liste."""
    c, pid = x.c, x.player['id']
    k = x.body.get('k')
    if not isinstance(k, int) or isinstance(k, bool) or not 0 <= k < PHRASES:
        return 400, {'error': 'Phrase inconnue.'}
    if limited('say:' + pid, 12, 30_000):
        return 429, {'error': 'Doucement : attends un instant.'}
    c.execute('DELETE FROM says WHERE at < ?', (NOW() - SAY_TTL,))
    if x.body.get('uid'):
        to = _target(c, x.body)
        if not to or not (are_friends(c, pid, to['id']) or blocked(c, to['id'], pid)):
            return 403, {'error': 'Tu ne peux écrire qu’à tes amis.'}
        if not blocked(c, to['id'], pid):
            c.execute('INSERT INTO says (frm, "to", k, at) VALUES (?,?,?,?)', (pid, to['id'], k, NOW()))
    else:
        room = active_room(c, pid)
        if not room:
            return 409, {'error': 'Tu n’es dans aucune salle.'}
        c.execute('INSERT INTO says (frm, room, k, at) VALUES (?,?,?,?)', (pid, room['id'], k, NOW()))
    c.commit()
    return 200, {'ok': True}


def r_friend_remove(x):
    t = _target(x.c, x.body)
    if not t:
        return 404, {'error': 'Joueur introuvable.'}
    a, b = pair(x.player['id'], t['id'])
    cur = x.c.execute('DELETE FROM friends WHERE a = ? AND b = ?', (a, b))
    x.c.commit()
    return (200, {'ok': True}) if cur.rowcount else (404, {'error': 'Ce joueur n’est pas dans tes amis.'})


# ---- salles : bot ajouté à la main, salle publiée ; matching par niveau (v2.2) ----
def r_room_bot(x):
    pid = x.player['id']
    room = get_room(x.c, x.body.get('id')) if isinstance(x.body.get('id'), int) else None
    if not room or room['host'] != pid or room['state'] != 'open' or room['kind'] != 'duel':
        return 403, {'error': 'Seul le chef d’une salle de duel en attente peut gérer les bots.'}
    slot = x.body.get('slot')
    if x.body.get('remove'):
        cur = x.c.execute('DELETE FROM room_members WHERE room = ? AND slot = ? AND bot IS NOT NULL', (room['id'], slot))
        x.c.commit()
        return (200, room_view(x.c, get_room(x.c, room['id']), pid)) if cur.rowcount else (404, {'error': 'Pas de bot à cette place.'})
    free = [s for s in range(room['size']) if _slot_free(x.c, room['id'], s)]
    if not free:
        return 409, {'error': 'Salle pleine.'}
    if isinstance(slot, int) and not isinstance(slot, bool):
        if slot not in free:
            return 409, {'error': 'Cette place est prise.'}
    else:
        slot = free[-1]
    add_bot(x.c, room['id'], slot)
    x.c.commit()
    return 200, room_view(x.c, get_room(x.c, room['id']), pid)


def r_room_public(x):
    room = get_room(x.c, x.body.get('id')) if isinstance(x.body.get('id'), int) else None
    if not room or room['host'] != x.player['id'] or room['state'] != 'open':
        return 403, {'error': 'Seul le chef d’une salle en attente peut la publier.'}
    x.c.execute('UPDATE rooms SET public = ? WHERE id = ?', (1 if x.body.get('public') else 0, room['id']))
    x.c.commit()
    return 200, room_view(x.c, get_room(x.c, room['id']), x.player['id'])


def _match_params(body):
    kind = body.get('kind')
    if kind == 'duel':
        size, level = body.get('size', 2), body.get('level', 1)
        if size not in (2, 4) or isinstance(size, bool) or not isinstance(level, int) or isinstance(level, bool) or not 0 <= level <= 3:
            return None
        return ('duel', size, level, None)
    if kind == 'coop':
        ci = body.get('ci')
        if not isinstance(ci, int) or isinstance(ci, bool) or not 0 <= ci <= 9:
            return None
        return ('coop', 2, 0, ci)
    return None


def _purge_queue(c):
    c.execute('DELETE FROM queue WHERE since < ? OR player IN (SELECT id FROM players WHERE seen < ?)', (NOW() - 180_000, NOW() - ONLINE_MS))
    c.execute('DELETE FROM queue WHERE player IN (SELECT m.player FROM room_members m JOIN rooms r ON r.id = m.room WHERE r.state IN (\'open\', \'playing\') AND m.bot IS NULL AND r.state = \'playing\')')


def _queued(c, kind, size, level, ci):
    return c.execute('SELECT * FROM queue WHERE kind = ? AND size = ? AND level = ? AND IFNULL(ci, -1) = IFNULL(?, -1) ORDER BY since, player', (kind, size, level, ci)).fetchall()


def _make_match(c, rows, bots):
    """Crée et lance la salle pour ces joueurs en file ; réclame leurs places de façon atomique."""
    qs = [r['player'] for r in rows]
    cur = c.execute('DELETE FROM queue WHERE player IN (%s)' % ','.join('?' * len(qs)), qs)
    if cur.rowcount != len(qs):
        c.rollback()
        return None
    r0 = rows[0]
    for pid in qs:
        old = active_room(c, pid)
        if old and old['state'] == 'open':
            leave_room(c, old, pid)
    t = NOW()
    duel = r0['kind'] == 'duel'
    level = r0['level'] if duel else 0
    cu = c.execute("INSERT INTO rooms (code, kind, size, level, ci, state, host, created, started, public, log, ver, rated, seed, cur, deadline, bdiff) VALUES (?,?,?,?,?,'playing',?,?,?,0,'[]',1,0,?,?,?,?)",
                   ('M' + ''.join(secrets.choice(CODE_CHARS) for _ in range(4)), r0['kind'], r0['size'], level, r0['ci'], qs[0], t, t, secrets.randbits(32),
                    't0p0' if duel else None, t + turn_ms(level) + START_GRACE_MS if duel else 0, bot_diff_for(c, qs) if bots else 'facile'))
    rid = cu.lastrowid
    for i, pid in enumerate(qs):
        c.execute('INSERT INTO room_members (room, player, slot, joined, tos, "left") VALUES (?,?,?,?,0,0)', (rid, pid, i, t))
    for i in range(len(qs), r0['size']):
        add_bot(c, rid, i)
        if not duel:
            c.execute("UPDATE room_members SET verdict = 'bot', points = 0, score = 0 WHERE room = ? AND slot = ?", (rid, i))
    c.commit()
    if duel and bots:
        bot_play(c, get_room(c, rid))
    return rid


def _try_match(c, params):
    kind, size, level, ci = params
    rows = _queued(c, kind, size, level, ci)
    if len(rows) >= size:
        return _make_match(c, rows[:size], 0)
    return None


def r_match_join(x):
    pid = x.player['id']
    if limited('mj:' + pid, 20, 60_000):
        return 429, {'error': 'Trop d’essais : attends un instant.'}
    params = _match_params(x.body)
    if not params:
        return 400, {'error': 'Mode invalide.'}
    cur = active_room(x.c, pid)
    if cur and cur['state'] == 'playing':
        return 409, {'error': 'Tu as déjà une partie en cours.', 'room': cur['id']}
    _purge_queue(x.c)
    x.c.execute('INSERT OR REPLACE INTO queue (player, kind, size, level, ci, since) VALUES (?,?,?,?,?,?)', (pid, *params[:3], params[3], NOW()))
    x.c.commit()
    _try_match(x.c, params)
    return r_match(x)


def r_match_leave(x):
    x.c.execute('DELETE FROM queue WHERE player = ?', (x.player['id'],))
    x.c.commit()
    return 200, {'ok': True}


def r_match(x):
    pid = x.player['id']
    if limited('mp:' + pid, 90, 60_000):
        return 429, {'error': 'Trop de requêtes.'}
    c = x.c
    room = active_room(c, pid)
    if room and room['state'] == 'playing':
        return 200, {'status': 'found', 'room': room_view(c, room, pid)}
    q = c.execute('SELECT * FROM queue WHERE player = ?', (pid,)).fetchone()
    if not q:
        return 200, {'status': 'idle'}
    params = (q['kind'], q['size'], q['level'], q['ci'])
    _purge_queue(c)
    if not c.execute('SELECT 1 FROM queue WHERE player = ?', (pid,)).fetchone():
        return 200, {'status': 'idle'}
    _try_match(c, params)
    room = active_room(c, pid)
    if room and room['state'] == 'playing':
        return 200, {'status': 'found', 'room': room_view(c, room, pid)}
    waited = NOW() - q['since']
    rows = _queued(c, *params)
    if waited >= MATCH_WAIT_MS and rows and rows[0]['player'] == pid:   # le plus ancien en attente complète avec des bots
        _make_match(c, rows[:q['size']], 1)
        room = active_room(c, pid)
        if room and room['state'] == 'playing':
            return 200, {'status': 'found', 'room': room_view(c, room, pid), 'bots': True}
    return 200, {'status': 'waiting', 'waited_ms': waited, 'wait_ms': MATCH_WAIT_MS, 'queued': len(rows), 'need': q['size']}


# ---------- Duel éclair vérifié (v2.4.1) ----------
# Le serveur tire le piège, chronomètre et note. Le score d'un lien vient de la base : il ne se modifie pas.
QUICK_MS = 30_000
QUICK_GRACE = 2_000          # tolérance réseau : le temps retenu n'est jamais inférieur au temps serveur moins 2 s
QUICK_KEEP = 30 * 86_400_000
ID_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz'


def count(c, name):
    day = time.strftime('%Y-%m-%d', time.gmtime(NOW() / 1000))
    c.execute('INSERT OR IGNORE INTO counters (day, name, n) VALUES (?,?,0)', (day, name))
    c.execute('UPDATE counters SET n = n + 1 WHERE day = ? AND name = ?', (day, name))


def quick_origin(c, qid):
    if not isinstance(qid, str) or not re.fullmatch(r'[0-9a-z]{10}', qid):
        return None
    return c.execute('SELECT * FROM quick WHERE id = ? AND done = 1 AND issued > ?', (qid, NOW() - QUICK_KEEP)).fetchone()


def quick_stats(c, pid):
    r = c.execute('SELECT played, good AS "right", streak, best, xp FROM quick_stats WHERE player = ?', (pid,)).fetchone()
    return dict(r) if r else {'played': 0, 'right': 0, 'streak': 0, 'best': 0, 'xp': 0}


def quick_finish(c, row, res, score):
    """Enregistre UNE fois le résultat d'un duel et met à jour la série. Renvoie False s'il était déjà clos."""
    correct = res['correct']
    st = quick_stats(c, row['player'])
    streak = st['streak'] + 1 if correct else 0
    bet = res.get('bet')
    stake = (3 if correct else -2) if bet == 'risk' else (1 if correct and bet == 'safe' else 0)   # pari : voir BETS
    res['gain'] = (10 + 2 * min(5, streak - 1) if correct else 1) + stake
    cur = c.execute('UPDATE quick SET done = 1, choice = ?, correct = ?, ms = ?, score = ?, result = ? WHERE id = ? AND done = 0',
                    (res['choice'], int(correct), res['ms'], score, json.dumps(res), row['id']))
    if cur.rowcount != 1:
        return False
    c.execute('INSERT OR IGNORE INTO quick_stats (player) VALUES (?)', (row['player'],))
    c.execute('UPDATE quick_stats SET played = played + 1, good = good + ?, streak = ?, best = MAX(best, ?), xp = MAX(0, xp + ?) WHERE player = ?', (int(correct), streak, streak, res['gain'], row['player']))
    if correct:
        add_tally(c, row, res.get('cat'))
        c.execute('INSERT OR IGNORE INTO quick_extra (player) VALUES (?)', (row['player'],))
        cats = set(json.loads(c.execute('SELECT cats FROM quick_extra WHERE player = ?', (row['player'],)).fetchone()['cats']))
        if res.get('cat'):
            cats.add(res['cat'])
        c.execute('UPDATE quick_extra SET sure = sure + ?, cats = ? WHERE player = ?', (int(bet == 'risk'), json.dumps(sorted(cats)), row['player']))
    return True


def quick_abandon(c, pid):
    """Un duel quitté sans réponse est perdu (sinon on pourrait regarder la question puis fuir pour garder sa série)."""
    for r in c.execute('SELECT * FROM quick WHERE player = ? AND done = 0', (pid,)).fetchall():
        quick_finish(c, r, {'choice': -1, 'ms': QUICK_MS, 'correct': False, 'victory': 0, 'speed': 0, 'total': 0}, 0)


def r_quick_start(x):
    pid, c, t = x.player['id'], x.c, NOW()
    if limited('quick:' + pid, 120, 3_600_000):
        return 429, {'error': 'Trop de duels cette heure.'}
    c.execute('DELETE FROM quick WHERE id IN (SELECT id FROM quick WHERE issued <= ? LIMIT 100)', (t - QUICK_KEEP,))
    src = x.body.get('from')
    vs = None
    row = None
    if src is not None:
        o = quick_origin(c, src)
        if not o:
            c.commit()
            return 404, {'error': 'Ce défi n’existe pas ou a expiré.'}
        if o['player'] == pid:
            c.commit()
            return 409, {'error': 'C’est ton propre défi : envoie-le à un ami.'}
        seed = o['seed']
        vs = {'score': o['score'], 'ms': o['ms']}
        row = c.execute('SELECT * FROM quick WHERE player = ? AND seed = ?', (pid, seed)).fetchone()
    else:
        row = c.execute('SELECT * FROM quick WHERE player = ? AND done = 0 AND issued > ?', (pid, t - QUICK_MS)).fetchone()   # un duel en cours se reprend, le chrono continue
        seed = None
    if not row:
        while seed is None or c.execute('SELECT 1 FROM quick WHERE player = ? AND seed = ?', (pid, seed)).fetchone():
            seed = secrets.randbelow(0x7fffffff)
        quick_abandon(c, pid)
        qid = ''.join(secrets.choice(ID_CHARS) for _ in range(10))
        c.execute('INSERT INTO quick (id, player, seed, issued) VALUES (?,?,?,?)', (qid, pid, seed, t))
        count(c, 'duel_start')
        if src is not None:
            count(c, 'challenge_start')
        row = c.execute('SELECT * FROM quick WHERE id = ?', (qid,)).fetchone()
    c.commit()
    out = {'id': row['id'], 'seed': row['seed'], 'left_ms': max(0, QUICK_MS - (t - row['issued'])), 'vs': vs}
    if row['done']:
        out['result'] = dict(json.loads(row['result']), **quick_stats(c, pid), again=True)
    return 200, out


def r_quick_answer(x):
    pid, c = x.player['id'], x.c
    row = c.execute('SELECT * FROM quick WHERE id = ? AND player = ?', (str(x.body.get('id')), pid)).fetchone()
    if not row:
        return 404, {'error': 'Duel inconnu.'}
    if row['done']:
        return 200, dict(json.loads(row['result']), **quick_stats(c, pid), again=True)
    choice, claimed = x.body.get('choice'), x.body.get('ms')
    if not isinstance(choice, int) or not -1 <= choice <= 3 or not isinstance(claimed, (int, float)):
        return 400, {'error': 'Réponse invalide.'}
    bet = x.body.get('bet', 'safe')
    if bet not in BETS:
        return 400, {'error': 'Pari invalide.'}
    elapsed = max(1, NOW() - row['issued'])
    ms = int(min(elapsed, max(1, elapsed - QUICK_GRACE, min(claimed, QUICK_MS * 2))))
    if ms > QUICK_MS or elapsed > QUICK_MS + QUICK_GRACE:
        choice, ms = -1, QUICK_MS
    v = bridge({'op': 'quick', 'seed': row['seed'], 'choice': choice, 'ms': ms})
    if not v.get('ok'):
        return 503, {'error': v.get('error') or 'Vérificateur indisponible.'}
    correct = bool(v['correct'])
    res = {'choice': choice, 'ms': ms, 'correct': correct, 'victory': v['victory'], 'speed': v['speed'], 'total': v['total'], 'img': v.get('img'), 'cat': v.get('cat'), 'bet': bet}
    if not quick_finish(c, row, res, v['total']):
        c.rollback()
        return 409, {'error': 'Réponse déjà enregistrée.'}
    count(c, 'duel_done')
    c.commit()
    return 200, dict(res, **quick_stats(c, pid), again=False)


def r_quick_share(x):
    cur = x.c.execute('UPDATE quick SET shared = 1 WHERE id = ? AND player = ? AND done = 1 AND shared = 0', (str(x.body.get('id')), x.player['id']))
    if cur.rowcount == 1:
        count(x.c, 'share')
    x.c.commit()
    return 200, {'ok': True}


# ---------- Missions du jour et succès (v2.5) : tout est recompté par le serveur à partir des duels notés ----------
BETS = ('safe', 'risk')      # espérance : prudent = p, risqué = 5p − 2 ; le risque ne paie que si p > 1/2
DAY_SHIFT = 3 * 3_600_000    # le jour change à minuit, heure des Comores (UTC+3)
EASY = (('play3', 3, 15), ('right2', 2, 15))
NOTIONS = (('domaine', 1, 20), ('reciproque', 1, 20), ('series', 1, 25))
SKILLS = (('row2', 2, 20), ('risk1', 1, 20), ('fast1', 1, 20), ('share1', 1, 15))
BADGES = (('duels', (5, 25, 100)), ('right', (5, 25, 100)), ('streak', (3, 7, 15)), ('notions', (3, 6, 10)), ('risk', (3, 10, 30)))
BADGE_XP = (20, 60, 200)


def daily_picks(day):
    """Les mêmes 3 missions pour tout le monde un jour donné : une simple, une sur une notion, une d'adresse."""
    h = hashlib.sha256(b'missions:%d' % day).digest()
    return [EASY[h[0] % len(EASY)], NOTIONS[h[1] % len(NOTIONS)], SKILLS[h[2] % len(SKILLS)]]


def missions_of(c, pid):
    day = (NOW() + DAY_SHIFT) // DAY_MS
    rows = c.execute('SELECT result, shared FROM quick WHERE player = ? AND done = 1 AND issued >= ? ORDER BY issued', (pid, day * DAY_MS - DAY_SHIFT)).fetchall()
    res = [json.loads(r['result']) for r in rows]
    run = best = 0
    for r in res:
        run = run + 1 if r['correct'] else 0
        best = max(best, run)
    good = [r for r in res if r['correct']]
    have = {'play3': len(res), 'right2': len(good), 'row2': best, 'risk1': sum(r.get('bet') == 'risk' for r in good),
            'fast1': sum(r['ms'] <= 10_000 for r in good), 'share1': sum(r['shared'] for r in rows)}
    for cat, _, _ in NOTIONS:
        have[cat] = sum(r.get('cat') == cat for r in good)
    claimed = {r['key'] for r in c.execute('SELECT key FROM quick_claims WHERE player = ?', (pid,)).fetchall()}
    item = lambda key, name, goal, n, xp: {'key': key, 'id': name, 'goal': goal, 'n': min(n, goal), 'xp': xp, 'claimed': key in claimed}
    missions = [item('d%d:%s' % (day, name), name, goal, have[name], xp) for name, goal, xp in daily_picks(day)]
    st = quick_stats(c, pid)
    ex = c.execute('SELECT sure, cats FROM quick_extra WHERE player = ?', (pid,)).fetchone()
    total = {'duels': st['played'], 'right': st['right'], 'streak': st['best'], 'notions': len(json.loads(ex['cats'])) if ex else 0, 'risk': ex['sure'] if ex else 0}
    badges = [item('a:%s:%d' % (name, goal), name, goal, total[name], BADGE_XP[i]) for name, goals in BADGES for i, goal in enumerate(goals)]
    return {'missions': missions, 'badges': badges, 'reset_ms': (day + 1) * DAY_MS - DAY_SHIFT - NOW()}


def r_missions(x):
    return 200, missions_of(x.c, x.player['id'])


def r_claim(x):
    pid, c, key = x.player['id'], x.c, str(x.body.get('key'))
    all_ = missions_of(c, pid)
    it = next((i for i in all_['missions'] + all_['badges'] if i['key'] == key), None)
    if not it:
        return 404, {'error': 'Cette mission n’est plus disponible.'}
    if it['n'] < it['goal']:
        return 409, {'error': 'Objectif pas encore atteint.'}
    if c.execute('INSERT OR IGNORE INTO quick_claims (player, key, at) VALUES (?,?,?)', (pid, key, NOW())).rowcount != 1:
        c.rollback()
        return 409, {'error': 'Récompense déjà réclamée.'}
    c.execute('INSERT OR IGNORE INTO quick_stats (player) VALUES (?)', (pid,))
    c.execute('UPDATE quick_stats SET xp = xp + ? WHERE player = ?', (it['xp'], pid))
    c.commit()
    return 200, dict(missions_of(c, pid), gain=it['xp'])


# ---------- Saisons et boutique (v2.8) : jetons gagnés en jouant, jamais achetés ; solde recalculé à chaque fois par le serveur ----------
THEMES = ('suites', 'ensembles', 'analyse', 'algebre')     # un thème par mois, à tour de rôle (janvier 2027 : suites)
TIERS = ((3, 30), (10, 60), (20, 120))                      # (réussites dans le thème ce mois, jetons)
MISSION_TOKENS, BADGE_TOKENS = 10, 25
# mêmes identifiants et prix que src/wardrobe.js et src/pet.js (un test le vérifie)
PRICES = {'tee_pi': 40, 'set_glasses': 60, 'cap_sigma': 80, 'boot_delta': 100, 'gold_pants': 120, 'frac_cape': 200,
          'pet_cube': 60, 'pet_spiral': 90, 'pet_moebius': 120, 'pet_torus': 150}


def owned(c, pid):
    return {r['item'] for r in c.execute('SELECT item FROM buys WHERE player = ?', (pid,)).fetchall()}


def season_now():
    m = month_of(NOW())
    y, mo = int(m[:4]), int(m[5:])
    end = (calendar.timegm((y + (mo == 12), mo % 12 + 1, 1, 0, 0, 0)) * 1000) - DAY_SHIFT
    return m, THEMES[(y * 12 + mo - 1) % len(THEMES)], end - NOW()


def balance(c, pid):
    got = 0
    for r in c.execute('SELECT key FROM quick_claims WHERE player = ?', (pid,)).fetchall():
        k = r['key']
        if k.startswith('s:'):
            got += TIERS[int(k.rsplit(':', 1)[1])][1]
        else:
            got += BADGE_TOKENS if k.startswith('a:') else MISSION_TOKENS
    spent = c.execute('SELECT COALESCE(SUM(price), 0) FROM buys WHERE player = ?', (pid,)).fetchone()[0]
    return got - spent


def season_view(c, pid):
    month, theme, left = season_now()
    n = sum(r['n'] for r in c.execute('SELECT cat, n FROM tally WHERE player = ? AND month = ?', (pid, month)).fetchall() if r['cat'] in AXES[theme])
    claimed = {r['key'] for r in c.execute("SELECT key FROM quick_claims WHERE player = ? AND key LIKE 's:%'", (pid,)).fetchall()}
    tiers = [{'need': need, 'tokens': tok, 'claimed': 's:%s:%d' % (month, i) in claimed} for i, (need, tok) in enumerate(TIERS)]
    return {'month': month, 'theme': theme, 'left_ms': left, 'n': n, 'tiers': tiers, 'balance': balance(c, pid), 'owned': sorted(owned(c, pid))}


def r_season(x):
    return 200, season_view(x.c, x.player['id'])


def r_season_claim(x):
    pid, c, i = x.player['id'], x.c, x.body.get('tier')
    v = season_view(c, pid)
    if not isinstance(i, int) or isinstance(i, bool) or not 0 <= i < len(TIERS) or x.body.get('month') != v['month']:
        return 404, {'error': 'Ce palier n’est plus disponible.'}
    if v['n'] < TIERS[i][0]:
        return 409, {'error': 'Objectif pas encore atteint.'}
    if c.execute('INSERT OR IGNORE INTO quick_claims (player, key, at) VALUES (?,?,?)', (pid, 's:%s:%d' % (v['month'], i), NOW())).rowcount != 1:
        c.rollback()
        return 409, {'error': 'Récompense déjà réclamée.'}
    c.commit()
    return 200, season_view(c, pid)


def r_buy(x):
    pid, c, item = x.player['id'], x.c, str(x.body.get('item'))
    if item not in PRICES:
        return 404, {'error': 'Objet inconnu.'}
    c.commit()
    c.execute('BEGIN IMMEDIATE')      # deux achats simultanés ne peuvent pas dépenser deux fois les mêmes jetons
    if item in owned(c, pid):
        c.rollback()
        return 409, {'error': 'Tu possèdes déjà cet objet.'}
    if balance(c, pid) < PRICES[item]:
        c.rollback()
        return 409, {'error': 'Pas assez de jetons.'}
    c.execute('INSERT INTO buys (player, item, price, at) VALUES (?,?,?,?)', (pid, item, PRICES[item], NOW()))
    c.commit()
    return 200, season_view(c, pid)


def r_admin_stats(x):
    if not _admin(x):
        return 403, {'error': 'Accès réservé.'}
    rows = x.c.execute('SELECT day, name, n FROM counters ORDER BY day DESC, name LIMIT 200').fetchall()
    return 200, {'rows': [dict(r) for r in rows]}


ROUTES = {
    'GET /api/season': r_season, 'POST /api/season/claim': r_season_claim, 'POST /api/shop/buy': r_buy,
    'POST /api/say': r_say, 'POST /api/block': r_block, 'GET /api/profile': r_profile, 'GET /api/quick/missions': r_missions, 'POST /api/quick/claim': r_claim,
    'POST /api/quick/start': r_quick_start, 'POST /api/quick/answer': r_quick_answer, 'POST /api/quick/share': r_quick_share, 'GET /api/admin/stats': r_admin_stats,
    'GET /api/health': r_health, 'POST /api/signup': r_signup, 'POST /api/guest': r_guest, 'POST /api/upgrade': r_upgrade, 'POST /api/login': r_login, 'POST /api/logout': r_logout,
    'POST /api/recover/request': r_recover_request, 'POST /api/recover/confirm': r_recover_confirm, 'POST /api/code': r_code, 'POST /api/email': r_email,
    'POST /api/account/delete': r_delete, 'POST /api/admin/reset': r_admin_reset, 'POST /api/certify': r_certify,
    'GET /api/seed': r_seed, 'POST /api/submit': r_submit, 'GET /api/leaderboard': r_board, 'GET /api/me': r_me,
    'GET /api/admin/review': r_review, 'POST /api/admin/decide': r_decide,
    'GET /api/player': r_player, 'GET /api/guilds': r_guilds, 'GET /api/guild': r_guild, 'POST /api/guild/create': r_guild_create,
    'POST /api/guild/join': r_guild_join, 'POST /api/guild/leave': r_guild_leave, 'POST /api/guild/kick': r_guild_kick,
    'POST /api/room/bot': r_room_bot, 'POST /api/room/public': r_room_public, 'POST /api/match/join': r_match_join, 'POST /api/match/leave': r_match_leave, 'GET /api/match': r_match,
    'GET /api/social': r_social, 'GET /api/find': r_find, 'POST /api/invite': r_invite, 'POST /api/invite/answer': r_invite_answer, 'POST /api/friend/remove': r_friend_remove,
    'POST /api/look': r_look, 'POST /api/room/create': r_room_create, 'POST /api/room/join': r_room_join, 'POST /api/room/seat': r_room_seat, 'POST /api/room/leave': r_room_leave,
    'POST /api/room/start': r_room_start, 'GET /api/rooms': r_room_list, 'GET /api/room': r_room, 'GET /api/room/mine': r_room_mine, 'POST /api/room/move': r_room_move, 'POST /api/room/seed': r_room_seed,
}
PUBLIC = {'GET /api/health', 'POST /api/signup', 'POST /api/guest', 'POST /api/login', 'POST /api/recover/request', 'POST /api/recover/confirm', 'GET /api/leaderboard', 'GET /api/admin/review', 'POST /api/admin/decide', 'POST /api/admin/reset', 'GET /api/admin/stats'}

# ---------- Liens de défi (Duel éclair, v2.4) : aucune base, aucun Node, aucun stockage ----------
GAME_URL = os.environ.get('GAME_URL', 'https://fazad-colab.github.io/Arene-Maths/')
OG_DIR = os.path.join(HERE, 'og')
CHALLENGE = re.compile(r'^/d/([0-9a-z]{10})$')
ANDROID_CERT = os.environ.get('ANDROID_CERT_SHA256', '')   # empreinte(s) de la clé de signature de l'APK : active les App Links
ANDROID_PACKAGE = 'com.omnimath.arene'
OG_QUESTION = os.environ.get('OG_QUESTION', '1') == '1'   # 0 : l'aperçu ne montre pas la question (l'ami ne peut pas la préparer)
BOT_UA = re.compile(r'bot|crawl|spider|preview|facebookexternalhit|whatsapp|slack|curl|python', re.I)
REDIRECT_JS = "location.replace(document.getElementById('go').href)"
REDIRECT_HASH = base64.b64encode(hashlib.sha256(REDIRECT_JS.encode()).digest()).decode()


def challenge_page(env):
    path = env.get('PATH_INFO', '')
    m = CHALLENGE.match(path)
    row = None
    if m:
        c = db()
        try:
            row = quick_origin(c, m.group(1))
            if row and env.get('REQUEST_METHOD') == 'GET' and not BOT_UA.search(env.get('HTTP_USER_AGENT', '')):
                count(c, 'link_view')
                c.commit()
        finally:
            c.close()
    ok = row is not None
    host = re.sub(r'[^A-Za-z0-9.:-]', '', env.get('HTTP_HOST', ''))
    proto = 'http' if host.startswith(('127.0.0.1', 'localhost')) else 'https'
    base = '%s://%s' % (proto, host)
    if ok:
        secs = ('%.1f' % (row['ms'] / 1000)).replace('.', ',')
        title = 'Duel éclair : sauras-tu éviter le piège ?'
        desc = 'Un ami te défie : %d points en %s s, vérifié par le serveur. Un piège, 30 secondes.' % (row['score'], secs)
        target = GAME_URL + '?d=' + path[3:]
    else:
        title = 'Lien de défi non valide ou expiré'
        desc = 'Ce lien est incomplet, inconnu ou a plus de 30 jours. Tu peux quand même jouer un Duel éclair.'
        target = GAME_URL
    esc = lambda v: v.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')
    key = json.loads(row['result']).get('img') if ok else None
    if not (OG_QUESTION and key and re.fullmatch(r'[0-9a-f]{16}', key) and os.path.isfile(os.path.join(OG_DIR, 'q', key + '.png'))):
        key = None
    img = '%s/og/%s.png' % (base, 'q/' + key if key else 'default')
    page = ('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<title>%(t)s</title><meta name="robots" content="noindex">'
            '<meta property="og:type" content="website"><meta property="og:site_name" content="Arène Mathématique — OmniMath">'
            '<meta property="og:title" content="%(t)s"><meta property="og:description" content="%(d)s">'
            '<meta property="og:image" content="%(i)s"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">'
            '<meta property="og:url" content="%(u)s"><meta name="twitter:card" content="summary_large_image">'
            '<style>body{background:#0f1420;color:#e8edf7;font:18px system-ui;text-align:center;padding:40px 16px}a{color:#5ab0ff}</style></head>'
            '<body><h1>%(t)s</h1><p>%(d)s</p><p><a id="go" href="%(g)s">Jouer</a></p>%(js)s</body></html>') % {
        't': esc(title), 'd': esc(desc), 'i': esc(img), 'u': esc(base + (path if ok else '/')), 'g': esc(target),
        'js': '<script>%s</script>' % REDIRECT_JS if ok else ''}
    return (200 if ok else 404), page.encode()


def static_reply(env, start, code, ctype, body, extra=()):
    start('%d X' % code, [('Content-Type', ctype), ('Content-Length', str(len(body))), ('Cache-Control', 'public, max-age=%d' % (86400 if ctype == 'image/png' else 300)),
                          ('X-Content-Type-Options', 'nosniff'), ('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'), ('Referrer-Policy', 'no-referrer')] + list(extra))
    return [b''] if env.get('REQUEST_METHOD') == 'HEAD' else [body]


def public_page(env, start):
    path = env.get('PATH_INFO', '')
    if path == '/.well-known/assetlinks.json' and ANDROID_CERT:
        body = json.dumps([{'relation': ['delegate_permission/common.handle_all_urls'], 'target': {'namespace': 'android_app', 'package_name': ANDROID_PACKAGE,
                            'sha256_cert_fingerprints': [v.strip().upper() for v in ANDROID_CERT.split(',') if v.strip()]}}]).encode()
        return static_reply(env, start, 200, 'application/json', body)
    if path.startswith('/d/'):
        code, body = challenge_page(env)
        csp = "default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-%s'" % REDIRECT_HASH
        return static_reply(env, start, code, 'text/html; charset=utf-8', body, [('Content-Security-Policy', csp)])
    m = re.match(r'^/og/(default|q/[0-9a-f]{16})\.png$', path)
    if m:
        f = os.path.join(OG_DIR, m.group(1) + '.png')
        if os.path.isfile(f):
            with open(f, 'rb') as h:
                return static_reply(env, start, 200, 'image/png', h.read(), [('Access-Control-Allow-Origin', '*')])   # la carte de partage la recopie
    return None


def application(env, start):
    origin = '*' if ORIGINS == '*' else (env.get('HTTP_ORIGIN') if env.get('HTTP_ORIGIN') in ORIGINS.split(',') else 'null')
    cors = [('Access-Control-Allow-Origin', origin), ('Access-Control-Allow-Headers', 'content-type, x-player, x-key, x-admin'), ('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')]

    def out(code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        start('%d X' % code, [('Content-Type', 'application/json; charset=utf-8'), ('Cache-Control', 'no-store'), ('X-Content-Type-Options', 'nosniff'), ('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'), ('Referrer-Policy', 'no-referrer'), ('Content-Security-Policy', "default-src 'none'"), ('Content-Length', str(len(body)))] + cors)
        return [body]

    method = env.get('REQUEST_METHOD', 'GET')
    if env.get('HTTP_X_FORWARDED_PROTO') == 'http':   # jamais de http : les pages sont redirigées, le reste est refusé
        host = re.sub(r'[^A-Za-z0-9.:-]', '', env.get('HTTP_HOST', ''))
        if method in ('GET', 'HEAD') and env.get('PATH_INFO', '').startswith('/d/'):
            start('301 X', [('Location', 'https://%s%s' % (host, re.sub(r'[^a-z0-9/]', '', env['PATH_INFO']))), ('Content-Length', '0')])
            return [b'']
        return out(403, {'error': 'Connexion HTTPS obligatoire.'})
    if method == 'OPTIONS':
        start('204 No Content', cors + [('Access-Control-Max-Age', '86400')])
        return [b'']
    if method in ('GET', 'HEAD') and env.get('PATH_INFO', '').startswith(('/d/', '/og/', '/.well-known/')):
        ip = (env.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip() if TRUST_PROXY else '') or env.get('REMOTE_ADDR', '?')
        if env.get('PATH_INFO', '').startswith('/d/') and limited('d:' + ip, LIMIT, 60_000):
            return static_reply(env, start, 429, 'text/plain', b'Trop de requetes.')
        page = public_page(env, start)   # pages publiques en lecture seule : ni base, ni compte
        if page is not None:
            return page
    c = None
    try:
        # HTTPS obligatoire (derrière le proxy de l'hébergeur, le schéma d'origine est dans X-Forwarded-Proto)
        if REQUIRE_HTTPS and (env.get('HTTP_X_FORWARDED_PROTO') or env.get('wsgi.url_scheme')) != 'https':
            return out(403, {'error': 'Connexion HTTPS obligatoire.'})
        ip = (env.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip() if TRUST_PROXY else '') or env.get('REMOTE_ADDR', '?')
        path0 = env.get('PATH_INFO', '')
        if path0 not in ('/api/room', '/api/social', '/api/match') and limited('ip:' + ip, LIMIT, 60_000):   # les sondages de salle sont limités par joueur (plusieurs téléphones partagent souvent la même adresse)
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
            if NOW() - (x.player['seen'] or 0) > 15_000:
                c.execute('UPDATE players SET seen = ? WHERE id = ?', (NOW(), x.player['id']))
                c.commit()
            if x.player['banned_until'] > NOW():
                return out(403, {'error': 'Compte suspendu temporairement (parties rejetées trop souvent).'})
        code, obj = h(x)
        return out(code, obj)
    except Exception:  # noqa: BLE001
        return out(500, {'error': 'Erreur interne.'})
    finally:
        if c:
            c.close()
