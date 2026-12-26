# Serveur du Robot Chérif (mode Classé)

Zéro dépendance : **Node ≥ 22** (modules `http`, `crypto`, `node:sqlite`). Il exécute le **même moteur** que le jeu (dossier `../src`).

## Lancer
```bash
SECRET="$(openssl rand -hex 32)" ADMIN_KEY="un-mot-de-passe-admin" node server/server.mjs
```
| Variable | Rôle | Défaut |
|---|---|---|
| `SECRET` | clé de signature (jetons, certificats d'armes). **Garde-la : si elle change, les armes certifiées et les jetons en cours deviennent invalides.** | créée dans `DATA_DIR/secret.key` |
| `DATA_DIR` | dossier de la base SQLite (`arene.sqlite`) | `server/data` |
| `PORT`, `HOST` | écoute | `8787`, `0.0.0.0` |
| `ALLOW_ORIGINS` | origines autorisées (CORS), séparées par des virgules | `*` |
| `TRUST_PROXY=1` | lire l'IP dans `X-Forwarded-For` (derrière un proxy HTTPS) | non |
| `ADMIN_KEY` | active `/api/admin/*` (examen des parties suspectes) | désactivé |

**HTTPS obligatoire en production** (le site GitHub Pages est en HTTPS : le navigateur refuse d'appeler un serveur `http://` depuis une page `https://`). Place le serveur derrière un proxy HTTPS (Caddy, Nginx, ou la plateforme d'hébergement).

## Hébergement
Il faut une machine **toujours allumée** avec un **disque persistant** (la base SQLite y vit). Pistes : un petit VPS (quelques € / mois), Fly.io avec un volume, Railway/Render *avec disque persistant* (le niveau gratuit de Render n'en a pas : les données disparaîtraient). Un `Dockerfile` est fourni : `docker build -f server/Dockerfile -t cherif .`.
Ensuite, mets l'adresse dans `src/config.js` (`RANKED_URL`) — ou laisse vide : chaque joueur peut saisir l'adresse dans le jeu.

## API (JSON)
Identification : en-têtes `X-Player` et `X-Key` (donnés par `/api/register`).
- `GET /api/health` · `POST /api/register` · `POST /api/profile {name}` · `GET /api/me`
- `POST /api/certify {weapon}` → arme recalculée + signature HMAC liée au joueur
- `GET /api/seed?mode=battle&ci=3` ou `mode=clash&level=2&diff=normal` → `{seed, token}` (jeton signé, usage unique, 40 min)
- `POST /api/submit {token, rec}` → `{verdict: accepted|review|rejected, points, reasons}`
- `GET /api/leaderboard?mode=battle|clash[&bucket=ci3]`
- `GET /api/admin/review` · `POST /api/admin/decide {id, verdict}` (en-tête `X-Admin`)

## Ce que le serveur vérifie
Format de l'enregistrement · graine et paramètres = ceux du jeton · coût de chaque arme (recalculé) + certificat · **rejeu complet** (score, ennemis, PV de la base ; coups, vainqueur, PV pour le Clash) · audit des invariants · durée ≥ temps réel · cadence (≤ 9 lancers/s, pas de métronome, réactions ≥ 0,25 s) · 5 rejets de suite = suspension 24 h · limites de débit.

## Limites honnêtes
- Il ne distingue pas avec certitude un excellent joueur d'un robot jouant des coups légaux à rythme humain : il signale (mise en *examen*), il ne bannit pas sur un seul indice.
- Le rejeu suppose le même résultat des fonctions mathématiques (`Math.exp`, `Math.atan2`…) sur toutes les machines : c'est vrai entre Chrome/Android (V8) et Node (V8) ; Safari/Firefox peuvent différer d'un cheveu et être rejetés à tort — d'où l'APK (WebView V8) comme client de référence du classé.
- Les parties **hors classé** restent calculées uniquement sur l'appareil.

## Tests
`node --test tests/verify.test.mjs tests/server.test.mjs`

---

# Version Python pour PythonAnywhere (gratuit)

Le compte gratuit n'exécute que des applications **WSGI Python**. `server/wsgi.py` fait donc HTTP, base SQLite, jetons et limites en Python ; le **rejeu** des parties reste fait par le moteur du jeu (Node, via `server/verify-cli.mjs`). Même API, mêmes règles que la version Node.

## Installation (depuis le téléphone, sur pythonanywhere.com)
1. **Fichiers** : onglet *Files* → crée `~/arene` puis envoie dedans le contenu du zip : dossiers `src/` et `server/` (le reste est inutile pour le serveur).
2. **Node 22** (une seule fois, console Bash) :
   ```
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
   source ~/.bashrc && nvm install 22 && node -v
   ```
3. **Application web** : onglet *Web* → *Add a new web app* → *Manual configuration* → Python 3.10 ou plus récent.
4. **Secrets** : ils sont lus dans le fichier `~/mysite/.env` (voir `GUIDE-DEPLOIEMENT.md`) ; plus rien à écrire dans le fichier WSGI.
5. Bouton vert **Reload**. Teste : `https://TON_NOM.pythonanywhere.com/api/health` doit répondre `{"ok":true,...}`.
6. Dans le jeu : 🏆 Classé → adresse du serveur = `https://TON_NOM.pythonanywhere.com`.

## À savoir (compte gratuit)
- Sur l'onglet *Web*, clique **« Courir jusqu'à un mois à compter d'aujourd'hui »** au moins une fois par mois, sinon l'application s'éteint.
- Les ressources de calcul sont limitées par jour : suffisant pour démarrer, pas pour des milliers de joueurs.
- Si `node` est introuvable depuis l'application web, ajoute dans le fichier WSGI : `os.environ['NODE_BIN'] = '/home/TON_NOM/.nvm/versions/node/v22.24.0/bin/node'` (adapte la version affichée par `node -v`).
- Ne mets **jamais** `SECRET` ni `ADMIN_KEY` dans GitHub.
- Test local : `python3 server/run_local.py` ; tests : `node --test tests/wsgi.test.mjs`.
