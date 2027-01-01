# Arène Mathématique v2.4.1 — Où mettre quoi (compte PythonAnywhere : AreneMaths)

Serveur : **https://arenemaths.pythonanywhere.com** (HTTPS actif, adresse déjà écrite dans le jeu).

| Fichier du pack | Où le mettre |
|---|---|
| `2-PYTHONANYWHERE/mysite.zip` | Dossier personnel **`/home/AreneMaths/`** (Files → Téléverser), puis on le décompresse : il remplit `mysite/` |
| `1-GITHUB/arene-v2.4.1.zip` | **Racine** du dépôt GitHub (Upload files). Ne pas décompresser. |
| `1-GITHUB/omnimath.yml` | *Facultatif* : `.github/workflows/omnimath.yml` (Node 22) |
| `3-DOCS/` | Lecture seulement |

## PARTIE 1 — PythonAnywhere
Ton site est dans `/home/AreneMaths/mysite/` (là où il y a `bottle_app.py`). On y met le serveur du Robot Chérif ; **le fichier WSGI de l'onglet Web n'est pas à modifier**.

1. **Files** → va dans `/home/AreneMaths/` (clique « accueil » puis « AreneMaths ») → **Téléverser un fichier** → `mysite.zip`.
2. **Console Bash** :
   ```
   cd ~ && unzip -o mysite.zip && ls -a mysite
   ```
   Résultat attendu dans `/home/AreneMaths/mysite/` :
   ```
   bottle_app.py   ← remplacé : il branche le serveur du Robot Chérif
   .env.example    ← modèle du fichier de mots de passe
   server/         ← wsgi.py, verify-cli.mjs…
   src/            ← moteur du jeu (sert au rejeu des parties)
   data/           ← créé tout seul (joueurs, classement) — ne pas effacer
   ```
3. **Créer le fichier `.env`** (mots de passe générés au hasard, qui ne quittent jamais PythonAnywhere). Dans la même console :
   ```
   cd ~/mysite && cp .env.example .env && sed -i "s/^SECRET=.*/SECRET=$(openssl rand -hex 32)/; s/^ADMIN_KEY=.*/ADMIN_KEY=$(openssl rand -hex 12)/" .env && chmod 600 .env && ls -a
   ```
   Le fichier `.env` doit apparaître à côté de `bottle_app.py`. (Pour lire ton mot de passe de modération : `grep ADMIN_KEY ~/mysite/.env`.)
   *Si tu préfères le faire à la main :* Files → `mysite` → « Nouveau fichier » → nom `.env` → colle le contenu de `.env.example` et écris toi-même une longue phrase après `SECRET=` et un mot de passe après `ADMIN_KEY=`.
4. Onglet **Web** → section Security → **Force HTTPS** : activé.
5. Onglet **Web** → **Recharger**.
6. Teste : `https://arenemaths.pythonanywhere.com/api/health` → `"ok": true`, `"version": "2.4.1"`.

### Mise à jour vers la v2.4.1 (Duel éclair vérifié, liens de défi, App Links)
**Le serveur change** ; la base se met à jour toute seule. Dans cet ordre :
1. Téléverser `mysite.zip` dans `/home/AreneMaths/`, puis `cd ~ && unzip -o mysite.zip`.
2. **Clé de l'APK (une seule fois)** : `bash ~/mysite/server/make-android-key.sh`, puis suis les 3 étapes affichées (2 secrets GitHub).
3. Onglet **Web → Recharger**.
4. **Contrôle automatique** : `python3 ~/mysite/server/check_deploy.py` → chaque ligne doit dire `OK`.
5. GitHub : dépose `arene-v2.4.1.zip` à la racine (juste après : les défis ont besoin du site 2.4.1).
6. Sur ton téléphone : installe le nouvel APK (**désinstalle l'ancien d'abord**, la signature change ; la progression locale est perdue), fais un duel, envoie le lien sur WhatsApp, vérifie l'image d'aperçu et que le lien ouvre l'application.

⚠ Garde une copie du dossier `~/omnimath-key/` en lieu sûr et ne le publie jamais.

**Voir les compteurs** :
```
curl -s https://arenemaths.pythonanywhere.com/api/admin/stats -H "X-Admin: $(grep ADMIN_KEY ~/mysite/.env | cut -d= -f2)"
```
Un lien de défi est valable 30 jours. Si l'adresse du site du jeu change : `GAME_URL=https://…/` dans `~/mysite/.env`.

### Mise à jour depuis la v2.2.0 (mode invité, JOUER = matching en ligne, interface aérée)

**Le serveur change** (colonne `guest`, routes `/api/guest` et `/api/upgrade`, classements réservés aux comptes complets, purge des invités inactifs depuis 60 jours). La base se migre toute seule. Même procédure : téléverser `mysite.zip`, `cd ~ && unzip -o mysite.zip`, **Web → Recharger**, puis `/api/health` → `"version": "2.4.1"`. Dépose aussi `arene-v2.4.1.zip` à la racine du dépôt GitHub. Pense à **réactiver le site PythonAnywhere avant le 26 janvier 2027**.

### Mise à jour depuis la v2.1.0 (matching, bots, salles publiées, visite guidée)
**Le serveur change** (table `queue`, colonnes `bot` et `bdiff`, routes `/api/match…`, `/api/room/bot`, `/api/room/public`). La base se migre toute seule au premier démarrage. Même procédure : téléverser `mysite.zip`, `cd ~ && unzip -o mysite.zip`, **Web → Recharger**, puis `/api/health` → `"version": "2.4.1"`. Dépose aussi `arene-v2.4.1.zip` à la racine du dépôt GitHub. Pense à **réactiver le site PythonAnywhere avant le 26 janvier 2027** (bouton jaune « Courir jusqu’à un mois à compter d’aujourd’hui » de l’onglet Web).

### Mise à jour depuis la v2.0.0 (identifiant, amis, invitations)
**Le serveur change** (tables `friends` et `invites`, colonnes `uid` et `seen`, routes `/api/social`, `/api/find`, `/api/invite…`, `/api/friend/remove`). Les comptes existants reçoivent automatiquement un identifiant à 7 chiffres au premier démarrage. Même procédure : téléverser `mysite.zip`, `cd ~ && unzip -o mysite.zip`, **Web → Recharger**, puis `/api/health` → `"version": "2.4.1"`. Dépose aussi `arene-v2.4.1.zip` à la racine du dépôt GitHub.

### Mise à jour depuis la v1.9.0 (salons classés, duels, avatar synchronisé)
**Le serveur change** (tables `rooms`, `room_members`, `duel_stats`, colonne `look`, routes `/api/room…`) : même procédure — téléverser `mysite.zip`, `cd ~ && unzip -o mysite.zip`, **Web → Recharger**, puis `/api/health` → `"version": "2.4.1"`. Le serveur utilise `node` (déjà nécessaire pour rejouer les parties) : chaque coup de duel est validé par lui.

### Mise à jour depuis la v1.7.0 (statistiques et guildes)
**Le serveur change** (nouvelles tables et routes) : refais les étapes 1 et 2 (téléverser `mysite.zip`, `cd ~ && unzip -o mysite.zip`), puis onglet **Web → Recharger**. Ton `.env` et `data/` ne sont pas touchés ; les nouvelles tables se créent toutes seules. Vérifie `/api/health` → `"version": "2.4.1"`.

### Mise à jour depuis la v1.6.2 (comptes)
Refais **seulement** les étapes 1 et 2 (téléverser `mysite.zip`, puis `cd ~ && unzip -o mysite.zip`), puis onglet **Web → Recharger**. Ton `.env` et `data/` ne sont **pas** touchés.
- Les anciens joueurs anonymes (tests) n'ont pas de pseudo : ils ne peuvent plus se connecter. Pour repartir d'un classement vide : `rm ~/mysite/data/arene.sqlite` (puis Recharger).
- **Récupération par e-mail (facultatif mais recommandé)** : crée une adresse Gmail dédiée (ex. `arene.omnimath@gmail.com`), active la validation en 2 étapes, puis Compte Google → Sécurité → **Mots de passe d'application** → crée-en un. Ajoute dans `~/mysite/.env` :
  ```
  SMTP_USER=arene.omnimath@gmail.com
  SMTP_PASS=le-mot-de-passe-d-application
  ```
  puis Recharger. (PythonAnywhere gratuit n'autorise que Gmail pour envoyer des e-mails.) Sans ça, la récupération passe par toi (ci-dessous).
- **Un joueur a oublié son code et n'a plus accès à son e-mail** : dans la console Bash :
  ```
  curl -s -X POST https://arenemaths.pythonanywhere.com/api/admin/reset -H "content-type: application/json" -H "X-Admin: $(grep ADMIN_KEY ~/mysite/.env | cut -d= -f2)" -d '{"pseudo":"LE_PSEUDO"}'
  ```
  Tu obtiens un code à 8 chiffres (valable 24 h) à donner au joueur : écran de connexion → « Code oublié ? » → « J'ai déjà un code de récupération ». Ne donne ce code qu'à la bonne personne.

## PARTIE 2 — GitHub
1. Dépôt → **Add file → Upload files** → `arene-v2.4.1.zip` à la racine → **Commit changes**.
2. Onglet **Actions** : attends les 3 coches vertes (≈ 10 min).
3. Site : https://fazad-colab.github.io/Arene-Maths-/ · APK : **Releases** → dernier `apk-N`.
4. Dans le jeu : « Jouer en invité » lance un premier Duel éclair ; le compte est facultatif.

⚠ Le fichier `.env` et le dossier `data/` ne vont **jamais** sur GitHub (ils n'existent pas dans ce zip et sont dans `.gitignore`).

## Entretien
- **Chaque mois** : onglet Web → bouton jaune **« Courir jusqu'à un mois à compter d'aujourd'hui »** (prochaine échéance : **26 janvier 2027**).
- Sauvegarde parfois `~/mysite/data/` (joueurs et classement).
- Erreur « Vérificateur indisponible » : `node` introuvable → ajoute dans `.env` la ligne `NODE_BIN=/home/AreneMaths/.nvm/versions/node/v22.24.0/bin/node` (version = résultat de `node -v`), puis Recharger.
- Si le test `/api/health` affiche « Something went wrong » : onglet Web → lien **Error log** → envoie-moi les dernières lignes.

## Sécurité
HTTPS partout (le jeu refuse `http://`, le serveur envoie HSTS et refuse le non-sécurisé) ; seuls ton site GitHub et l'application Android peuvent appeler le serveur ; mots de passe uniquement dans `.env` ; le serveur rejoue chaque partie au lieu de croire le score annoncé.
