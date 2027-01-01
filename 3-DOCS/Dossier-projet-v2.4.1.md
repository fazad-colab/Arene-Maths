# Dossier projet — Arène Mathématique v2.4.1 (1er janvier 2027)

Remplace la 2.4.0 (jamais déployée).

## Anti-triche du Duel éclair
- En ligne, le serveur tire le piège, chronomètre (tolérance réseau 2 s) et note avec le même code que le jeu (Node, `verify-cli.mjs`, op `quick`).
- Une seule réponse par piège ; duel abandonné = perdu (série remise à zéro).
- Lien `/d/<identifiant aléatoire>` : score et temps lus en base, piège inconnu avant le départ du chrono, 30 jours.
- Hors ligne : entraînement « non vérifié », sans lien de défi.

## Autres ajouts
App Links Android (`@capacitor/app`, assetlinks.json, `make-android-key.sh`), compteurs anonymes (`/api/admin/stats`), cache des classements 30 s, étape de visite guidée, `check_deploy.py`, mentions légales, fiche de relecture juridique.

## Vérifications
177 tests ; parcours navigateur en local (liens d'application simulés) ; clé générée et lue par keytool ; manifeste Android modifié valide ; `check_deploy.py` réussi sur le serveur extrait du pack.

## Ce qui reste falsifiable ou non vérifié
- Un programme peut répondre vite et juste (les réponses sont calculables depuis le code).
- Un second profil invité permet de voir un piège avant de le rejouer avec le premier.
- Jusqu'à 2 s peuvent être retirées du temps réel.
- XP et division locaux, progression hors ligne : modifiables sur l'appareil (visibles du joueur seul).
- Compteurs gonflables par des requêtes répétées (limitées en débit). La carte image peut être retouchée : seul le lien fait foi.
- Non testés : vrai PythonAnywhere, téléphone, compilation APK, App Links réels, aperçu WhatsApp. Relecture juridique à faire.
