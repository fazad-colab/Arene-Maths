# Arène Mathématique — OmniMath (v1.4.2)

Jeu de combat tactique fondé sur de vraies lois mathématiques. 100 % hors ligne, sans serveur, pensé pour téléphone (PWA). Objectif pédagogique : faire sentir ce qu'une fonction impose à une autre ; les PV sont l'outil qui rend cela visible.

## Lancer
1. Copier KaTeX dans `vendor/katex/` : `katex.min.css`, `katex.min.js`, dossier `fonts/` (sans lui, les formules s'affichent en LaTeX brut).
2. Servir le dossier (`python -m http.server 8080`) puis ouvrir `http://localhost:8080`.
3. Recharger deux fois (ou vider les données du site) pour renouveler le cache `omnimath-arene-v1421`.
4. Les icônes PWA sont dans `icons/` (PNG 192, 512, maskable) : installation possible ; remplacez-les par les vôtres si besoin. Utiliser toujours le même port (8144) pour garder le cache et les réglages.

## Ajouts v1.4.2 (3) — arène, caméra, voix
- **Zoom automatique** : si la composante du domaine qui porte x₀ est trop petite sur le diamètre, la boule zoome presque instantanément (indicateur 🔍×n). Le bonhomme reste **strictement dans son domaine** : jamais interpolé à travers un trou (saut direct d'une composante à l'autre), dessin coupé à la boule.
- **Caméra** : si l'attaquant ou la cible n'est pas à l'écran (modes duo/équipe), la caméra glisse vers eux, zoome légèrement et suit le projectile jusqu'à sa cible, puis revient.
- **Animations** : charge de l'attaquant, projectiles à traînée et étincelles, ondes de choc, éclats, flash (bord rouge quand on est touché, blanc sur gros coup), recul et clignotement, nombres de dégâts qui « pop », explosion à la mort, soin ascendant, « BLOQUÉ ».
- **Chat** : 114 messages par langue (fr, en ; le shikomori retombe sur le français), 14 catégories (salutation, menace, raillerie, douleur, encouragement, tactique, discussion, victoire, défaite, PV bas, remerciement, excuse, échec, réponse). Bulles dans l'arène + fil de discussion + **voix** (synthèse vocale du navigateur, voix distincte par combattant) + **cris** de douleur plus aigus et plus forts selon les dégâts. 💬 : palette de discussion rapide du joueur (met le jeu en pause) ; les alliés et adversaires répondent. Réglages : messages de mon équipe / adverses, voix, volume.
- Nouveau fichier : `src/chat.js`.

## Ajouts v1.4.2 (suite)
- **Arène 2D partout** : puzzles, tutoriel, défi du jour et replays affichent la même arène 2D animée (à gauche), contrôles à droite.
- **Musique d'ambiance** générée en direct (WebAudio, ré mineur : harpe, cordes, basse ; timbales en combat). Aucun fichier, hors ligne. Réglages : activer/couper + volume. Démarre au premier toucher (règle des navigateurs).
- **Appli installée** : manifest en `landscape` + `fullscreen`. Après mise à jour, désinstaller puis réinstaller l'appli pour que Chrome prenne le nouveau manifest.
- Nouveaux fichiers : `src/music.js`, `src/snap.js`.

## Nouveautés v1.4.2 (interface)
- **Paysage plein écran** : l'arène 2D occupe tout l'écran ; en portrait, un écran invite à tourner l'appareil (bouton « jouer quand même »). Plein écran + verrou paysage tentés (selon le navigateur).
- **7 blocs HUD translucides** : barre/pause, ma jauge, jauge adverse, équipes (cibles), cartes + Jouer + expression, impact, position x₀.
- **4 HUD** (Classique, Cartes à droite (bas), Minimal, Colonne droite), chacun **modifiable** dans Paramètres : glisser chaque bloc, régler sa transparence et sa largeur, transparence globale, réinitialiser. Chaque HUD garde ses réglages.
- **❓ Expliquer** : met tout en pause (chronomètre, IA, animations différées), affiche l'impact et les preuves de chaque coup (« Pourquoi ? »), puis **Reprendre**.
- **Temps de riposte** : après une attaque adverse, 0 à 10 s (4 s par défaut, réglable) avant que votre chronomètre de tour démarre ; vous pouvez déjà viser, vous déplacer et jouer.
- **Animations** plus lisibles : le tour suivant attend l'impact ; projectiles avec traînée, particules, secousse d'écran, barres de PV qui descendent à l'impact, déplacement lissé de x₀.
- **Dégâts suivis** dans le tutoriel, les puzzles et le défi du jour : décomposition de l'impact après chaque coup et dans le bilan.
- Nouveaux fichiers : `src/hud.js`, `tests/v142.test.mjs` (61 tests).

## Nouveautés v0.4 (moteur)
- **Une seule jauge de 200 PV** : PV = 200 · μ(D) · (Σ wᵢtᵢ)/Σw − dégâts cumulés (séries, ruptures, chutes).
  μ = mesure de Cauchy dx/(π(1+x²)) ; tᵢ ∈ [0,1] = score de la propriété i mesuré sur D.
  Poids : existence 3, continuité 3, valeurs réelles 2, injectivité 2, parité 1, monotonie 1 (Collège) ; + dérivabilité 2, limites 1 (Lycée) ; + régularité C² 1 (L1).
- **Arène 2D** (Canvas) : chaque combattant est une boule ; le diamètre est la droite réelle, la courbe est le graphe de g, le bonhomme bâton se tient en x₀ ∈ D. Trous = cercles ouverts. Les nombres retirés volent vers la cible. Panneau d'impact : quelle propriété a baissé, de combien.
- **Position libre** dans D (gratuit). Si un coup retire x₀ : chute (−10 PV), remontée seule par la suite x₀ ± 1/n.
- **Réparer un trou** (carte « Réparer un trou ») : méthodes Directe, Gendarmes, L'Hôpital ; hypothèses vérifiées, sinon rupture (−16 PV). Carte « Facteur » : ×x, ÷(x−1)… ((p/q)·q se simplifie en p).
- Nouvelles cartes : x³, x⁴, ∛, ⁴√, sin, Facteur, Réparer un trou. Séries : dégâts plats (Σ12qᵏ, Σ12/kᵖ).
- Contre-exemples : ∛(x³)=x (vrai), ⁴√(x⁴)=x (faux).
- Puzzles recalibrés sur 200 PV + « Réparer le trou de 1/x » et « Le sinus cardinal ».

## Règles de jeu à valider (choix de conception, pas des théorèmes)
- Constantes : chute 10 PV, rupture 16 PV, séries 12, poids des propriétés, « parade » des séries certifiées (×0,5 / contrecoup ×1).
- Parité : 1 si D non symétrique ou g paire/impaire, 0 sinon. Injectivité/monotonie : 1/(multiplicité maximale des images) et 1/(nombre de tronçons monotones), constante = 0.
- Limites et dérivabilité sont jugées numériquement (balayage + vérification des quotients) ; une forme symbolique n'est jamais prise pour une preuve (∛(x³) reste dérivable).

## Pas encore là
- Théorème des valeurs intermédiaires et développements limités : chacun demande sa propre mécanique.
- Équilibrage non testé avec des humains : l'IA gagne parfois en 2-3 coups (ex. seuil g>1 puis série entière disjointe → D vide). Les kills rapides viennent de la mathématique (intersection vide), à régler par le rythme de jeu.
- Rendu sur téléphone réel et KaTeX non testés ici (captures Chromium seulement, formules en LaTeX brut).

## Tests
`npm test` (57 tests : moteur, propriétés, limites, chute, contenu, i18n).

## Correctifs v1.4.2 (build 1424)
- Fluidité : qualité graphique auto/élevée/économe (Réglages ou menu de jeu), cache de courbes, plafonds de particules, 30 i/s au repos.
- Caméra plus lente + bandeau « Attaquant ➜ Cible » + anneau ▼ sur le joueur actif.
- Voix : profils de hauteur/vitesse distincts par combattant, annulation de la voix précédente, cri lancé avant l'impact, musique atténuée pendant la parole.
- Musique : synthèse allégée (plus de grésillements à 84 bpm).
- Menu de jeu (☰) : pause + musique, voix, chat, temps de riposte, qualité, HUD, reprendre/quitter.
- Écran « Personnage & équipe » : nom, couleur, accessoire, voix, alliés, nom/couleur d'équipe.
- Paysage : verrouillage de l'orientation dès le démarrage (désinstaller puis réinstaller la PWA).

## v1.4.4
- Zone d'arène réservée : aucun bloc du HUD ne peut la recouvrir (4 préréglages vérifiés par test ; l'éditeur repousse un bloc posé dessus). Bande de cartes horizontale, panneau repliable (⌄), l'arène s'agrandit quand ce n'est pas votre tour.
- Cible : « Moi » ou n'importe quel combattant (boutons de cible, ou toucher une jauge). Les cartes sur soi sont évaluées par le moteur.
- Personnages articulés (tronc, bras, jambes) : repos, marche, lancer, coup reçu, blocage, soin, chute, réflexion ; danse sur le tempo de la musique (6 styles) après un gros coup ou pour le plaisir.
- 10 morceaux générés en boucle : 3 menu, 4 combat, tension (PV bas), victoire, défaite ; choix dans Réglages ou ⏭ dans le menu de jeu.
- Ralenti sur les gros coups, flèche attaquant→cible, journal des 3 derniers coups, conseil de riposte (valeurs du moteur), émoticônes, statistiques de fin de partie.
- Garde-fou anti-blocage (pause oubliée, tour qui ne finit pas).
- serveur.py : serveur local sur le port 8144 (lancer avec Pydroid 3, il utilise son propre dossier).
- Manifest : nouvel id et plein écran paysage ; il faut désinstaller puis réinstaller l'application.

## v1.4.4
- Classes (6ᵉ→L3) et rangs (Bronze→Leadership) : table à valider dans `src/classes.js`.
- Puzzles groupés par classe, 13 leçons « Parcours des lois » avec démo « Montre-moi », 7 puzzles de plus.
- Défi du jour en 3 épreuves (combat attaque/défense, Domaine éclair, Série éclair) + série de jours.
- Campagne : 20 étapes par classe. Correctif du freeze : plafond de taille d'expression après dérivation.

## v1.5.0
- **Battle** (nouveau mode) : combat temps réel contre des nombres ; solo ou équipe (3 héros). Un ennemi est détruit quand sa valeur est annulée (0). Compétences = vraies opérations avec leurs conditions (√ exige y ≥ 0 dans ℝ, ln exige y > 0, ℂ intouchable depuis ℝ sauf Re/Im/|z|…). 10 niveaux = 10 classes, boss par niveau (polynômes → dérivées, séries → critère/troncature, pôles, ℝ³ → ℂ, identité d'Euler).
- **Clash** : le mode libre devient le duel d'équipes.
- **HUD** : hauteur et taille du contenu réglables pour chaque bloc (en plus de largeur, position, opacité).
- **Emotes et danse** : roue 💃 (16 emotes, 6 danses, arrêt), alliés et adversaires dansent ou font des emotes d'eux-mêmes.

## v1.5.1
- Battle en monde libre : joystick (ou flèches/ZQSD), caméra qui suit avec avance dans le regard, 👁 pour regarder derrière, 🎯 pour changer de cible, radar circulaire (cône de regard, ennemis par type, boss qui pulsent), flèches de bord pour les ennemis hors écran, portée des compétences (cercle jaune). Plan ℂ : l'axe réel est l'horizontale, l'imaginaire la profondeur.
- Correctif HUD : les réglages de hauteur/taille/opacité étaient bloqués par un plafond CSS (--mh) ; ils sont maintenant appliqués en jeu.

## v1.5.2
- **Deux sticks** : gauche = se déplacer, droite = tourner/viser (cône de visée, caméra qui anticipe). Plus de 👁.
- **Zones d'ensembles** : arène en anneaux ℕ ⊂ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ séparés par des membranes ; **Percée ⇥** pour les traverser ; on ne vise que dans sa zone ; un résultat hors de l'ensemble est expulsé ; garnisons à chaque vague. `deployC` est remplacé par la zone ℂ.
- **Fluidité** : vitesse lissée, caméra à lissage exponentiel indépendant de la fréquence d'images.
- **Aide et lois** : aide intégrée, Codex (zones + compétences Battle), `docs/COMMENT-JOUER.md`, `docs/LOIS.md`.

## v1.5.3
- **Un seul ensemble visible** : ℕ, ℤ, ℚ, ℝ, ℂ sont chacun un espace entier (disque de rayon 64) ; plus d'anneaux étroits. **⇥ Percée** ouvre un sélecteur d'ensemble (avec le nombre d'ennemis qui y attendent). Les ennemis des autres ensembles sont figés.
- **⚙ Réglage des boutons** en Battle : position (glisser ou X/Y), taille, transparence, sensibilité des sticks ; mémorisé.

## v1.5.4
- **Espaces plein écran** : chaque ensemble est un disque de rayon 170 qui remplit tout l'écran (radar élargi).
- **Robot Chérif** (`src/sheriff.js`) : inspecte, chiffre et scelle les armes ; points faibles, limites, avertissement « carte maîtresse recopiable » ; audits Battle/Clash.
- **⚒ La Forge** (`src/screens/forge.js`) : armes Clash (fonction f(x)) et Battle (chaîne de ≤ 4 compétences, onglet ★). Surcharge d'énergie ⌊dégâts/40⌋ recalculée par le moteur. Copie : toute fonction jouée en Clash est recopiable (IA comprise).
- **📚 Le Livre** (`docs/LIVRE-ARENE.md`, généré par `node tools/build-livre.mjs`) : manga en mots, lisible dans l'application et téléchargeable en .md. Les fichiers `docs/COMMENT-JOUER.md` et `docs/LOIS.md` sont supprimés : l'aide, le Codex et le Livre (annexes générées) les remplacent dans l'application.

## v1.5.5 — Android, GitHub, légal, livre PDF/EN
- **Android** : projet Capacitor 6 (`capacitor.config.json`). `tools/make-www.mjs` prépare `www/` (KaTeX pris dans npm si `vendor/katex` est absent) ; `tools/patch-android.py` règle paysage, plein écran immersif, vibration, icônes, version.
- **GitHub** : `.github/workflows/omnimath.yml` — (1) déballe un zip déposé à la racine, (2) publie le site sur GitHub Pages, (3) compile l'APK et le publie dans *Releases*. Signature : secrets `ANDROID_KEYSTORE_B64` et `ANDROID_KEYSTORE_PASS` (sinon APK de test).
- **Légal** : `LICENSE` (tous droits réservés), `docs/LEGAL.fr.md` / `.en.md` (licence, confidentialité, conditions), `legal.html`, bouton ⚖ dans Réglages.
- **Livre** : version anglaise (`tools/livre-source.en.md`), PDF FR/EN (`node tools/build-pdf.mjs`, nécessite pandoc + playwright), lecteur bilingue, bouton PDF. Export de fichiers natif via `src/native.js` (Filesystem + Share).

## v1.5.6 — Mode Classé et serveur anti-triche
- **Moteur Battle rejouable** : pas de temps fixe (60 Hz), identifiants d'ennemis réinitialisés, visée lissée dans le moteur, enregistrement des entrées (`input`, `recStart`, `replay` dans `src/battle/engine.js`).
- **`src/verify.js`** : `verifyBattle`, `verifyClash` (rejeu + audits + signaux de comportement), partagé par l'app, les tests et le serveur.
- **`server/`** : serveur Node sans dépendance (voir `server/README.md`) : graines signées, certification des armes (HMAC), rejeu, classement, limites de débit, examen des cas suspects.
- **Application** : menu 🏆 Classé (`src/screens/ranked.js`, `src/ranked.js`, `src/config.js`), Clash `weaponsOnly` (armes certifiées + copies de l'adversaire).
- Livre : épisode 11 « Le tribunal des parties » (FR/EN) + PDF mis à jour ; mentions légales : section Classé.

## v1.6.0 — Sécurité des requêtes et pack de déploiement
- Le client du Classé n'accepte **que des adresses `https://`** (http:// seulement pour `localhost`, pour les essais).
- Le serveur envoie `Strict-Transport-Security`, `Referrer-Policy`, `Content-Security-Policy`, `X-Content-Type-Options` ; `REQUIRE_HTTPS=1` refuse toute requête qui n'est pas arrivée en HTTPS ; CORS limité à `https://fazad-colab.github.io` et `https://localhost` (l'application Android).
- Pack `Arene-v1.6.0-PACK.zip` : 1-GITHUB, 2-PYTHONANYWHERE, 3-DOCS + `LISEZMOI-DEPLOIEMENT.md`.

## Duel éclair (v2.4.1)
- En ligne : le serveur tire le piège, chronomètre, note (`/api/quick/start`, `/api/quick/answer`) ; hors ligne : entraînement non vérifié.
- Lien de défi : `https://<serveur>/d/<identifiant>`, valable 30 jours. Banque : `src/quick/traps.js` (ne pas modifier l'ordre ni le tirage des familles publiées).
- APK : `bash server/make-android-key.sh` (une fois) active la signature et les App Links.
- Compteurs : `GET /api/admin/stats` (en-tête `X-Admin`). Contrôle du site : `python3 server/check_deploy.py`.
