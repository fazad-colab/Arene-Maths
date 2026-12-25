# Dossier projet — Arène Mathématique v1.5.6

## Nouveautés
- **Battle** (`src/battle/engine.js`, `src/screens/battle.js`) : combat temps réel contre des nombres, solo ou équipe de 3 héros (Algébriste, Analyste, Ensembliste ; les deux autres jouent seuls). Ennemi détruit quand sa valeur vaut 0. Compétences = opérations réelles avec conditions d'existence : √ exige y ≥ 0 dans ℝ (ℂ la permet), ln exige y > 0, 1/0 interdit, complexe intouchable depuis ℝ sauf Re/Im/|z|, dérivée d'un polynôme de degré d : mort après d+1 coups, série : critère → somme ou divergence → tronquer, pôle 1/x : ×x, ℝ³ : dépendance linéaire, essaims e^{iπ} = −1 (une seule opération les annule tous). Chaînes de compétences = composition ; une chaîne qui annule rapporte score et énergie. 💡 indice par solveur BFS. 10 niveaux (une classe chacun), boss par niveau, 3 étoiles selon la base restante, XP (+40 par étoile).
- **Clash** : le mode libre devient le duel d'équipes (même moteur).
- **HUD** : hauteur et taille du contenu réglables par bloc.
- **Emotes / danse** : roue 💃 (16 emotes, 6 danses, arrêt), alliés et adversaires dansent ou font des emotes d'eux-mêmes.
- Correctifs : serveur multi-fils, port 8144 + /reset, bandeau d'erreur ne bloque plus les clics.

## Dégâts : état réel
- Brûlure Σ : existait déjà (cartes série géométrique/Riemann, multiplicateur selon la convergence).
- Pôle/trou : existe via la carte Inverse (zéros de g → trous).
- Saut/pôle (distance à x₀) et erreur de Taylor : PAS encore dans le moteur tour par tour ; présents sous forme de mécaniques Battle (pôle, série). À faire.

## Tests
87 tests (dont battle.test.mjs : solubilité de chaque ennemi par classe, lois, simulation IA solo/équipe sur les 10 classes).

## À valider / suite
Table classes/rangs (hypothèse). Équilibrage Battle sur téléphone réel. APK Capacitor + serveur.

## v1.5.1 (correctif + refonte Battle)
- HUD : le plafond CSS `--mh` bloquait hauteur/taille ; `place()` le recalcule maintenant (vérifié : largeur, zoom, hauteur, opacité appliqués en jeu).
- Battle : monde 2,5D libre (x réel, y imaginaire), mouvement, portée RANGE=32, ennemis qui poursuivent le héros, arène de rayon 95, radar, caméra avec regard avant/arrière, flèches hors écran, interface type jeu d'action (joystick à gauche, compétences en grappe à droite, barre de vie/énergie compacte au centre).
- Tests : 88 (mouvement, portée, cible automatique).


## v1.5.2 — Deux sticks, zones d'ensembles, fluidité (2026-12-20)
**Demande** : deux curseurs (déplacer à gauche, tourner à droite), fichiers d'aide/lois à jour, déplacement très fluide, « transpercer une espèce pour entrer dans une autre » (réponse : *zones d'ensembles*).

**Zones** (`src/battle/engine.js`) : ℕ(r<30) ⊂ ℤ(<52) ⊂ ℚ(<72) ⊂ ℝ(<92) ⊂ ℂ(<112). Zone max selon la classe (`maxZoneOf` : 0,1,2,3…3,4 pour L1+). `inZone(val,z)` : ℕ entiers ≥0 ; ℤ entiers ; ℚ rationnels ; ℝ finis ; ℂ tout ; polynômes/séries/pôles/vecteurs ≥ ℝ ; complexes = ℂ. `applySkill` expulse tout résultat hors de la zone. Cible dans une autre zone = refus. `makeValue(ci,rng,{zone})` génère des ennemis solubles dans la zone (testé). Garnisons : 1–2 ennemis par autre zone et par vague. Membranes infranchissables à pied.

**Percée ⇥** : 2 énergie, recharge 3 s, 24 u en 0,28 s dans la direction visée, invulnérable 0,7 s, ignore la membrane.

**Fluidité** : vitesse lissée v += (cible−v)(1−e^{−12dt}) ; caméra lissée en 1−e^{−k dt} ; avance dans la direction de visée.

**UI** : stick gauche (déplacer), stick droit (viser), onglets ＋ ∫ ℂ, ⇥, 🎯, 💡, radar à anneaux ; HUD indique la zone. Clavier : ZQSD, flèches, Espace, Tab, 1–9.

**Docs** : aide (`help.body2`), Codex (zones + compétences Battle découvertes via `discover('b:'+id)`), `docs/COMMENT-JOUER.md`, `docs/LOIS.md` (généré depuis le code).

**Tests** : suite complète + zones, Percée, cast inter-zones, fluidité. Navigateur (Chromium 844×390) : sticks, Percée ℝ→ℂ, aucune erreur de page.

**À valider / ouvert** : équilibrage sur vrai téléphone (portée, vitesse, coût de la Percée) ; table classes/rangs ; sauts/pôles et Taylor dans le moteur de tours ; APK (Capacitor).


## v1.5.3 — Un ensemble = un espace, Percée par sélecteur, boutons réglables (2026-12-20)
**Retour de Fazad** : coincé dans de petits anneaux ; l'ensemble où l'on est doit être le seul espace visible ; changer via le bouton de perçage en choisissant l'ensemble ; réglage de position, taille, transparence et sensibilité des boutons.
**Moteur** : `ZR = 64`, chaque zone est un disque entier ; `st.hz` explicite ; `pierce(st, z)` (2 ⚡, cd 3 s, invulnérable 1 s, arrivée au centre) remplace la Percée directionnelle ; ennemis des autres zones figés ; `countIn(st,z)`.
**UI** : un seul disque dessiné (teinte + symbole de l'ensemble au sol, paroi lumineuse), radar mono-zone, sélecteur d'ensemble (⇥), éditeur ⚙ (glisser ou curseurs X/Y/taille/transparence/sensibilité par bloc : stick déplacer, stick viser, ⇥/🎯, compétences ; stocké dans `omnimath.btui`). Sensibilité = gain du stick + vitesse de rotation de la visée (lissage exponentiel).
**Tests** : 16 tests Battle (pierce, disque, figeage, accès par classe). Chromium : sélecteur, Percée ℝ→ℂ, éditeur, sauvegarde.


## v1.5.5 — Robot Chérif, Forge, Livre, espaces plein écran (2026-12-22)
**Demandes de Fazad** : rayon d'ensemble trop petit → l'espace doit prendre tout l'écran ; explications (comment jouer, lois) dans l'application ; un espace d'édition où l'utilisateur fabrique ses armes (fonctions destructrices ou autres) vérifiées par le moteur, appelé **Robot Chérif**, qui surveille aussi les joueurs / anti-triche à terme, signale points faibles et limites, et avertit que la carte maîtresse peut être recopiée et utilisée contre soi ; un livre .md « comme un manga », intégré à l'app et téléchargeable (PDF abandonné).
**Décisions** : (1) ZR=170, fond teinté plein écran. (2) `src/sheriff.js` : `inspectExpr`, `inspectChain`, `forgeWeapon/forgeChain`, `verifyWeapon/verifyChain` (sceau cyrb53 + recalcul du coût), `auditBattle`, `auditGame`. (3) Coût d'une arme Clash = écriture (1+⌈taille/3⌉) + surcharge ⌊puissance/40⌋ (≤6), puissance = PV retirés à une forme standard (`standardPower`, `copyExtra` dans game.js, recalculés par le moteur : `move.extra` ne peut qu'ajouter). (4) Copie : `applyMove` enregistre toute fonction jouée dans `state.copied` ; l'IA (`enumerateMoves`) peut les rejouer au même prix ; l'UI affiche 📋. (5) Chaîne Battle : ≤ 4 étapes, ×0 interdit, paires inverses interdites, test sur 40 ennemis par ensemble, coût = Σcoûts + 1/étape + ⌈3·taux d'annulation⌉ ; enregistrée via `registerCustom` (id « x:… », onglet ★). (6) Livre : `tools/livre-source.md` + annexes générées → `docs/LIVRE-ARENE.md` ; lecteur md minimal (`src/screens/book.js`), téléchargement .md.
**Honnêteté anti-triche** : tout tourne côté client ; le Chérif local est un garde-fou. Le serveur futur refera les mêmes calculs (fonctions pures).
**Tests** : 104 (dont tests/sheriff.test.mjs). Chromium : Forge Clash/Battle, sceau, Livre + téléchargement, onglet ★ en Battle, puce d'arme en Clash (coût 4 ⚡ affiché).
**Ouvert** : livre en anglais ; mode « classé » public sans expression libre (armes forgées seulement) ; validation de la table classes/rangs ; APK Capacitor + serveur.


---

## Ajout v1.5.5 (25 déc. 2026) — Android, GitHub, légal, livre PDF/EN

**Décisions**
- Distribution : dépôt GitHub public `fazad-colab/Arene-Maths` (code visible, **licence tous droits réservés**), site sur GitHub Pages (`https://fazad-colab.github.io/Arene-Maths/`), APK via GitHub Releases. Pas de Play Store pour l'instant, pas de domaine omnimath.dev pour l'instant.
- Capacitor 6 (JDK 17) : embarque les fichiers dans l'APK → hors ligne sans serveur. Compilation par GitHub Actions (aucun PC nécessaire).
- Import depuis téléphone : un seul zip déposé à la racine du dépôt ; le workflow le déballe (sans toucher à `.github/`, que GITHUB_TOKEN ne peut pas modifier), puis publie le site et compile l'APK.
- Signature : clé `omnimath.jks` générée ici (alias `omnimath`), à stocker en secrets GitHub et à **sauvegarder** (sinon impossible de publier des mises à jour installables par-dessus).
- KaTeX : récupéré par `npm install` dans le workflow, donc inutile d'envoyer `vendor/katex/`.
- Légal : LICENSE, confidentialité (aucune donnée collectée, tout reste local), conditions, mentions des composants tiers (KaTeX MIT, Capacitor MIT).
- Livre : version anglaise + PDF FR/EN pré-générés (pandoc + Chromium), servis comme fichiers statiques ; téléchargement natif via Filesystem+Share.

**Non testé** : compilation Android réelle (pas de réseau dans le sandbox), partage de fichier natif, plein écran immersif, workflow YAML (syntaxe vérifiée seulement). À valider au premier run GitHub.

**Reste à faire** : valider l'APK sur téléphone ; domaine omnimath.dev ; Play Store (AAB signé, fiche, politique de confidentialité hébergée = `legal.html`) ; serveur anti-triche du Chérif ; mode classé sans expression libre ; équilibrage ZR/garnisons/surcharge.

---

## Ajout v1.5.6 (25 déc. 2026) — Classé + serveur anti-triche du Robot Chérif

**Méthode** : on ne croit jamais le score annoncé ; le serveur REJOUE la partie avec le même moteur (pur, déterministe) et n'enregistre que son propre calcul.
1. **Moteur Battle rejouable** : `DT = 1/60`, `_id` remis à 0 à chaque partie, visée lissée dans `step`, entrées quantifiées et datées en ticks (`input`, `applyInput`, `recStart`, `replay`). Test : rejeu identique après d'autres parties.
2. **Format + `src/verify.js`** : Battle `{v,kind:'battle',ci,seed,role:'all',custom,ev,ticks,claim}`, Clash `{v,kind:'clash',level,seed,diff,weapons,ev:[['pos',x],['mv',coup,ms]],claim}`. Contrôles : forme, graine/jeton, coût des armes recalculé, certificat, rejeu = résultat annoncé, audits, signaux (rafale > 9/s, métronome, réactions < 0,25 s, aucun déplacement, visée figée).
3. **`server/server.mjs`** (Node 22, `node:sqlite`, 0 dépendance) : `/api/register|profile|certify|seed|submit|leaderboard|me|admin/*`. Jeton signé à usage unique (40 min), durée ≥ temps réel, 5 rejets → suspension 24 h, signaux ≥ 4 → *examen*, limites de débit, corps ≤ 400 Ko.
4. **Application** : 🏆 Classé (connexion/inscription anonyme, Battle classé solo sans indices, Clash classé `weaponsOnly` contre l'IA, certification des armes, classements, compte). Config : `src/config.js` (`RANKED_URL` vide → saisie manuelle).
- Clash : nouveaux champs `weaponsOnly` + `armory` ; extra recalculé par le moteur (`surchargeOf(standardPower)`).
- Points : Battle gagné = score + 100/étoile, perdu = score/4 ; Clash gagné = 200 + PV + 40·niveau (+100 difficile).

**Vérifié** : 13 tests de rejeu/vérification, 7 tests serveur HTTP (triche : score gonflé, graine changée, jeton d'un autre, trop rapide, jeton falsifié, certificat manquant/volé, suspension), et 2 parties RÉELLES jouées dans Chromium (Clash et Battle) acceptées par le serveur local.
**Non fait / limites** : pas encore d'hébergement (HTTPS + disque persistant requis) ; duel joueur contre joueur ; la détection de robots reste statistique ; Safari/Firefox peuvent différer sur certaines fonctions flottantes (client de référence = APK/Chrome) ; `RANKED_URL` à renseigner quand le serveur existera.
**Reste à faire** : hébergement + HTTPS, domaine omnimath.dev, Play Store, équilibrage des points, mode classé PvP.
