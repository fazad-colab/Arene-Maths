#!/usr/bin/env python3
"""Contrôle du site en ligne. Usage : python3 ~/mysite/server/check_deploy.py [adresse]
Crée un invité de test, joue un duel, vérifie le lien de défi, puis supprime l'invité."""
import json, sys, urllib.request, urllib.error

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'https://arenemaths.pythonanywhere.com').rstrip('/')
VERSION = '2.8.0'
who, failed = {}, []


def call(path, body=None):
    h = {'content-type': 'application/json', 'User-Agent': 'arene-check (python)'}
    if who:
        h.update({'x-player': who['id'], 'x-key': who['key']})
    req = urllib.request.Request(BASE + path, data=None if body is None else json.dumps(body).encode(), headers=h)
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return r.status, r.read(), r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.read(), e.headers


def check(label, ok, detail=''):
    print(('OK    ' if ok else 'ÉCHEC ') + label + ('' if ok else '  → ' + str(detail)[:200]))
    if not ok:
        failed.append(label)
    return ok


try:
    s, b, _ = call('/api/health')
    check('serveur en version %s' % VERSION, s == 200 and json.loads(b).get('version') == VERSION, b)
    s, b, _ = call('/api/guest', {'consent': '2026-12'})
    if check('création d’un invité', s == 200, b):
        who.update({k: json.loads(b)[k] for k in ('id', 'key')})
        s, b, _ = call('/api/quick/start', {})
        if check('départ d’un duel', s == 200, b):
            qid = json.loads(b)['id']
            s, b, _ = call('/api/quick/answer', {'id': qid, 'choice': 0, 'ms': 1500})
            check('réponse notée par le serveur (Node)', s == 200 and 'total' in json.loads(b), b)
            s, b, _ = call('/d/' + qid)
            check('page du lien de défi', s == 200 and b'og:image' in b, s)
            game = b.split(b'id="go" href="')[-1].split(b'"')[0].decode()
            try:
                with urllib.request.urlopen(game, timeout=40) as r:
                    check('le lien mène bien au jeu', r.status == 200, game)
            except Exception as e:  # noqa: BLE001
                check('le lien mène bien au jeu', False, '%s : %s' % (game, e))
            img = b.split(b'og:image" content="')[-1].split(b'"')[0].decode()
            s2, _, h = call(img.replace(BASE, '')) if img.startswith(BASE) else (0, b'', {})
            check('image d’aperçu', s2 == 200 and h.get('Content-Type') == 'image/png', img)
        s, b, _ = call('/api/profile')
        check('profil personnel', s == 200 and len(json.loads(b).get('radar', [])) == 4, b)
        s, b, _ = call('/api/quick/missions')
        check('missions du jour', s == 200 and len(json.loads(b).get('missions', [])) == 3, b)
        s, b, _ = call('/api/season')
        check('saison et boutique', s == 200 and len(json.loads(b).get('tiers', [])) == 3, b)
        s, b, _ = call('/api/account/delete', {})
        if s != 200:
            print('      (invité de test non supprimé : il sera purgé automatiquement)')
    s, b, _ = call('/.well-known/assetlinks.json')
    print(('OK    ' if s == 200 else 'INFO  ') + ('App Links activés' if s == 200 else 'App Links non activés (lance make-android-key.sh puis Recharger)'))
except Exception as e:  # noqa: BLE001
    check('connexion au site', False, e)
print('\nTout est bon.' if not failed else '\n%d contrôle(s) en échec.' % len(failed))
sys.exit(1 if failed else 0)
