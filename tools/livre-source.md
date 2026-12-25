# ARÈNE MATHÉMATIQUE — LE LIVRE

*Un manga en mots, pour comprendre le jeu comme on suit une saison d’anime.*
*Projet OmniMath — conçu par Fazad Nassur.*

> **Comment lire ce livre ?** Chaque épisode a trois parties : une **scène** (l’histoire), une **fiche** (la règle du jeu, en clair) et une **loi** (la vraie mathématique derrière). Rien dans le jeu n’est de la magie : si quelque chose arrive, c’est qu’un théorème le permet.

---

## Les personnages

- **Ada, la Fonction** — l’héroïne. Un bonhomme-bâton orange. Dans la main : une arme en forme d’équation, `= f( · )`. Elle *est* une fonction : sa force dépend de l’endroit où elle est définie.
- **Robot Chérif** 🤖 — le mentor et le shérif de l’Arène. Il vérifie chaque arme, chaque coup, chaque partie. Il ne triche pas, et il ne laisse personne tricher.
- **Σ (Sigma), le Sommeur** — le rival. Il attaque à petit feu : il additionne, terme après terme, jusqu’à ce que tu craques… ou qu’il diverge tout seul.
- **Les Euler** — un essaim de nombres `e^{iπ}` qui foncent en groupe. Ils valent tous −1, et tous tombent ensemble si on touche l’un d’eux.
- **Les Cinq Mondes** — ℕ, ℤ, ℚ, ℝ, ℂ. Cinq royaumes, cinq façons de compter, cinq règles de survie.

---

# TOME 1 — LES RÈGLES DU MONDE

## Épisode 1 — « Je suis une fonction »

**SCÈNE.** *Un ciel noir quadrillé de lignes bleues. Une silhouette orange tombe du ciel et atterrit en pliant les genoux.*

> **Ada :** Où suis-je ?
> **Robot Chérif :** Dans l’Arène. Ici, tu n’as pas de muscles : tu as une **forme**, `g(x)`, et un **domaine**, `D`. Tout ce que tu es, c’est l’ensemble des points où tu existes.
> **Ada :** Et si on me retire des points ?
> **Robot Chérif :** Alors tu rétrécis. Plus ton domaine est petit, moins tu as de vie.

**FICHE.**
- Chaque combattant est un triplet **(g, D, S)** : une forme `g`, un domaine d’existence `D` (une union d’intervalles de ℝ) et un ensemble de travail `S` (ℝ au départ).
- Sa vie, c’est la **mesure** de son domaine : **200 PV × μ(D)**. Un domaine plein (tout ℝ) vaut 200 PV. Chaque point retiré, chaque trou ouvert diminue la mesure.
- On gagne quand le domaine adverse est épuisé (moins d’1 PV).

**LOI.** La mesure utilisée compte les intervalles infinis : μ(]a, b[) = (arctan b − arctan a)/π. Ainsi ℝ tout entier vaut exactement 1, et un petit trou ne coûte presque rien, alors qu’un morceau infini coûte cher.

## Épisode 2 — « Le duel des cartes »

**SCÈNE.** *Σ lance une carte lumineuse : `√x`. Ada la voit foncer sur elle.*

> **Ada :** Elle va me couper en deux !
> **Robot Chérif :** Elle applique `√` à ta forme : ta forme devient `√g(x)`. Mais `√` n’existe que pour les valeurs **positives ou nulles**. Tous les `x` où `g(x) < 0` sortent de ton domaine.
> **Ada :** Alors je dois changer `g` avant qu’elle ne touche !

**FICHE.**
- Jouer une **carte** `f`, c’est remplacer la forme de la cible : **g ← f∘g** (on compose). Le moteur recalcule aussitôt le domaine.
- Les cartes ont un **coût en énergie ⚡**. Énergie maximale : 10. Tu en regagnes 3 par tour.
- Chaque carte est **double usage** : on peut s’en servir pour attaquer, mais aussi sur soi pour se transformer ou se défendre. `x²` rend `√` inoffensive : √(x²) = |x|, définie partout.
- **Rupture** : si tu joues une carte dont la condition est violée contre une règle fondamentale, le coup est nul et tu perds **16 PV**. Les erreurs de maths se paient.
- **Chute** : si ton point de départ n’est plus dans ton domaine, tu tombes (−10 PV) puis tu remontes en suivant la suite x₀ ± 1/n qui converge vers le bord.
- **Riposte** : si tu encaisses 10 PV ou plus, ta prochaine action coûte 1 ⚡ de moins.
- **Rôles** : Analyste, Algébriste, Ensembliste, ou Polyvalent (aucun rabais, aucune faiblesse). Les cartes de ta famille coûtent 1 ⚡ de moins.

**LOI.** `1/y` exige y ≠ 0 (chaque zéro devient un trou), `ln y` exige y > 0, `√y` exige y ≥ 0 dans ℝ. Les cartes réciproques (ln ↔ exp, x³ ↔ ∛x) se défont… sauf si la fonction n’est pas injective : x² perd le signe, et **personne ne peut le récupérer**.

## Épisode 3 — « Les cinq royaumes »

**SCÈNE.** *Ada franchit une porte de cristal. Le sol change : de gros chiffres entiers flottent, immobiles.*

> **Robot Chérif :** Bienvenue dans ℕ, le royaume des entiers. Ici, `3 − 5` n’existe pas.
> **Ada :** Je suis protégée ?
> **Robot Chérif :** Protégée **et** enfermée. Un bouclier ℕ, ℤ ou ℚ expulse tout coup qui sort de l’ensemble… mais toi non plus, tu ne peux plus rien jouer qui en sorte.

**FICHE.**
- **Bouclier ℕ ℤ ℚ** : protège, mais devient une prison pour son porteur.
- **Déployer ℝ** : lève le bouclier, √2 et π existent, mais tu redeviens vulnérable à `√`, `ln`, `exp`.
- **Déployer ℂ** : x² + 1 = 0 devient résoluble (x = ±i), les conditions de signe disparaissent. **Prix : ℂ n’a aucun ordre total.** Plus de seuil « g > a », ni pour toi ni contre toi.
- Pour revenir de ℂ vers ℝ : `|z|`, `Re` ou `Im`.

**LOI.** ℕ n’est pas stable par soustraction. ℤ n’est pas stable par division. ℚ n’est pas complet (√2 ∉ ℚ). ℝ n’est pas algébriquement clos (√−1 ∉ ℝ). ℂ est algébriquement clos mais sans ordre compatible avec ses opérations.

## Épisode 4 — « Σ attaque à petit feu »

**SCÈNE.** *Σ s’assoit, sourit, et lance une seule petite carte. Rien ne se passe. Puis, à chaque tour, une ombre grignote le domaine d’Ada.*

> **Σ :** Je ne tape pas fort. Je tape **toujours**. Terme après terme.
> **Ada :** Et si ta somme est infinie ?
> **Robot Chérif :** Tout dépend de si elle **converge**.

**FICHE.**
- **Série géométrique** Σ a·qᵏ : converge si et seulement si |q| < 1 (somme a/(1−q)). Sinon le terme ne tend même pas vers 0.
- **Série de Riemann** Σ 1/kᵖ : converge si et seulement si p > 1. **Piège** : p = 1 (la série harmonique) a un terme qui tend vers 0 et pourtant **diverge**.
- Une série **convergente** inflige moins de dégâts (×½) et revient moins sur son lanceur ; une série **divergente** frappe plein pot mais te mord en retour.
- **Critères** : d’Alembert (ℓ < 1 converge, ℓ > 1 diverge, ℓ = 1 ne conclut pas), Cauchy (racine k-ième), série–intégrale (tranche les cas de Riemann). Un critère **mesure** la pression d’une série pour la désamorcer à temps.
- **Séries entières** Σ (y/ρ)ᵏ : convergent pour |y| < ρ. Le domaine devient {x : |g(x)| < ρ}.

**LOI.** Un terme qui tend vers 0 est *nécessaire* mais pas *suffisant*. C’est la leçon de l’harmonique, et la raison pour laquelle le jeu ne te laisse pas deviner : il te fait prouver.

---

# TOME 2 — BATTLE : LE COMBAT CONTRE LES NOMBRES

## Épisode 5 — « Annuler un nombre »

**SCÈNE.** *Une vague de pastilles lumineuses déferle sur Ada : `−9`, `x²−3`, `Σ 2ᵏ`, `3 + 4i`. Chérif crie depuis le radar.*

> **Robot Chérif :** Chaque nombre a une **masse**. S’il te touche, il t’enlève de la vie. Pour le détruire, il faut **l’annuler** : le ramener à **0** avec une opération qui existe vraiment.
> **Ada :** `−9`… je lui ajoute 9 ?
> **Robot Chérif :** Tu n’as pas de « +9 ». Mais tu as `|x|`, `√x` et `−1`. Cherche.
> *(Ada : |−9| = 9, √9 = 3, 3 − 1 = 2, 2 − 1 = 1, 1 − 1 = 0. Le nombre éclate.)*

**FICHE.**
- Mode **temps réel**, solo ou équipe de 3 rôles (algèbre, analyse, ensembles). Les alliés IA agissent à portée.
- **Vagues** : chaque classe a ses vagues, puis un **boss**. Ta barre de vie est ta « base » (100). Un ennemi qui te touche coûte sa masse (×1,5 pour un boss).
- **Compétences** : `+1 −1 +5 −5 ×2 ÷2 −x 1/x x² √x |x| eˣ ln d/dx ∫ ×x Σ? S₅ z̄ Re Im ×i dép.` — chacune déverrouillée par la classe, chacune avec **sa condition exacte**. Un coup qui viole une condition échoue, brise ton combo, et te dit pourquoi.
- **Combos** : une chaîne de coups enchaînée en moins de 2,5 s qui tue multiplie le score et rend de l’énergie (+ longueur de la chaîne − 1).
- **Essaim** (les Euler) : toucher l’un d’eux touche tous ceux de même valeur.
- **Étoiles** selon la vie restante : ≥ 80 → ⭐⭐⭐, ≥ 50 → ⭐⭐, sinon ⭐.
- **💡 Indice** : le moteur cherche la plus courte solution et te montre la **prochaine** touche.

**LOI.** Le polynôme de degré d meurt après d + 1 dérivations. Un pôle 1/x se lève en multipliant par x (limite 1, puis −1 → 0). Une série convergente donne sa somme ; une divergente se **tronque** (somme partielle S₅). Un ennemi complexe ne se touche, depuis ℝ, que par `Re`, `Im` ou `|z|`.

## Épisode 6 — « Percer d’un monde à l’autre »

**SCÈNE.** *Ada court. Soudain, l’horizon tremble : un cercle immense entoure le sol, marqué d’un énorme ℝ. Chérif pose la main sur un bouton qui brille.*

> **Robot Chérif :** Tu crois être dans *le* monde. Tu es dans **un** monde. Il y en a cinq, et chacun est un espace à lui tout seul.
> **Ada :** Je les vois ?
> **Robot Chérif :** Un à la fois. Celui où tu es est le seul visible. Pour changer, **perce**.
> *(Ada appuie sur ⇥. Cinq symboles s’ouvrent : ℕ ℤ ℚ ℝ ℂ. Elle touche ℂ. Le monde se retourne comme un gant.)*

**FICHE.**
- Les cinq **ensembles** sont des **espaces séparés**, chacun immense, qui remplissent tout l’écran. Seul celui où tu es est dessiné ; le radar ne montre que lui.
- **⇥ Percée** : tu choisis l’ensemble où aller (ℕ ℤ ℚ ℝ ℂ). Coût **2 ⚡**, recharge **3 s**, **1 s d’invulnérabilité** à l’arrivée. Le petit nombre à côté d’un symbole te dit combien d’ennemis y attendent ; ✓ marque où tu es.
- On ne peut **viser que dans son ensemble**. Les ennemis des autres ensembles sont **figés** jusqu’à ce que tu y ailles.
- **Chaque coup doit rester dans l’ensemble** où tu es : sinon il est **expulsé**, avec l’explication.
  - Dans **ℕ** : 2 − 5 = −3 est expulsé.
  - Dans **ℤ** : 3 ÷ 2 = 1,5 est expulsé.
  - Dans **ℚ** : e et π sont expulsés.
  - Dans **ℝ** : √(−4) est expulsé.
  - Dans **ℂ** : tout passe, mais plus d’ordre.
- Chaque vague laisse des **garnisons** dans les autres mondes : il faut aller les chercher pour finir la vague.
- Les mondes accessibles dépendent de ta classe : ℕ en 6ᵉ, jusqu’à ℤ en 5ᵉ, ℚ en 4ᵉ, ℝ de la 3ᵉ à la Terminale, ℂ à partir de la L1.

**LOI.** Les inclusions ℕ ⊂ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ sont strictes. Changer d’ensemble change ce que « existe » veut dire : une opération est légale dans ℂ et illégale dans ℝ (la racine d’un négatif), c’est exactement la perméabilité des ensembles.

## Épisode 7 — « Les commandes »

**SCÈNE.** *Entraînement. Ada court en cercle, cône jaune devant elle.*

> **Robot Chérif :** Main gauche : le stick qui **déplace**. Main droite : le stick qui **tourne et vise**.

**FICHE.**
- **Stick gauche** : se déplacer, avec une accélération lissée (pas d’à-coups).
- **Stick droit** : viser. Le **cône jaune** montre la direction ; la caméra anticipe dans ce sens. Sans toucher au stick droit, tu regardes là où tu cours.
- **Onglets ＋ ∫ ℂ ★** : familles de compétences (algèbre, analyse, ensembles, tes armes forgées).
- **⇥** : percer. **🎯** : changer de cible. **💡** : indice. **⏸** : pause.
- **⚙ Réglages des boutons** : choisis un bloc (stick de déplacement, stick de visée, ⇥/🎯, compétences) ; glisse-le avec le doigt ou règle **position X/Y, taille, transparence** et, pour les sticks, la **sensibilité**. Tout est mémorisé.
- **Radar** (en haut à gauche) : ta position, la direction visée et les ennemis de ton ensemble.
- Au clavier : ZQSD/WASD déplacer, flèches viser, 1–9 compétences, Espace choisir l’ensemble, Tab cible, Échap pause.

## Épisode 8 — « Classes, rangs et boss »

**FICHE.**
- **Dix classes** : 6ᵉ, 5ᵉ, 4ᵉ, 3ᵉ, 2nde, 1ʳᵉ, Terminale, L1, L2, L3. Plus la classe est haute, plus les compétences, les mondes et les ennemis se complexifient.
- **Rangs** (selon ton expérience) : 🥉 Bronze, 🥈 Argent, 🥇 Or, 💠 Platine, 💎 Diamant, 🏵️ Maître, 🔥 Légende, 👑 Leadership.
- **Boss** : chaque classe se termine par un boss à plusieurs **phases**. En L1, il y a *ℝ³* : pour le détruire, il faut le **réduire**, dimension par dimension (ℝ³ → ℝ² → ℝ → {0}), grâce à la **dépendance linéaire** — c’est vrai : si un vecteur est combinaison des autres, il ne sert à rien, la dimension baisse de 1. En L3, le boss est assemblé à partir de la formule d’Euler `e^{iπ} + 1 = 0`.

---

# TOME 3 — LA FORGE ET LE ROBOT CHÉRIF

## Épisode 9 — « Fabrique ton arme »

**SCÈNE.** *Une enclume dans un coin de l’Arène, des étincelles en forme de symboles. Chérif tient un tampon rouge.*

> **Robot Chérif :** Tu ne veux pas jouer avec les armes des autres ? Alors **forge**-en une. Mais tout ce que tu forges passe sous mon scanner.
> **Ada :** Et si je fabrique une arme invincible ?
> **Robot Chérif :** Elle sera très chère. Et peut-être qu’un autre la retournera contre toi.

**FICHE.** Depuis le menu : **⚒ La Forge**. Deux ateliers.

**Atelier Clash — une fonction f(x).** Tu écris par exemple `sqrt(x)`, `1/(x-1)` ou `ln(x)`. En Clash elle devient **g ← f∘g** : le moteur recalcule le domaine de la cible. Le Robot Chérif :
1. **Lit** l’expression (taille maximale 40 nœuds, 80 caractères) ;
2. **Refuse** l’identité (f(g)=g ne change rien) et toute fonction définie nulle part ;
3. **Mesure** sa puissance contre une forme standard (g = x sur ℝ) : PV retirés, PV que **tu** perdrais en la jouant sur toi, ensembles où un bouclier ℕ/ℤ/ℚ l’expulse, effet contre un adversaire en ℂ ;
4. **Fixe son prix** : coût d’écriture + **surcharge de puissance** ⌊dégâts/40⌋ (au plus 6). Plus l’arme est forte, plus elle coûte. Si le total dépasse 10 ⚡, elle est refusée : on ne pourrait jamais la lancer ;
5. **Classe** l’arme : 🟢 légère, 🟡 moyenne, 🟠 lourde, 🔴 maîtresse ;
6. **Scelle** l’arme : une empreinte est calculée sur son nom, sa formule, son coût et sa puissance. Si quelqu’un modifie l’arme dans le stockage de l’appareil, le sceau ne correspond plus : l’arme n’est plus reconnue.

**Atelier Battle — une chaîne.** Tu assembles jusqu’à **4 compétences** de ta classe en un seul geste. Le Robot Chérif :
1. **Interdit** `×0` (annuler n’importe qui d’un geste serait une puissance sans loi) ;
2. **Interdit** les chaînes qui s’annulent d’elles-mêmes (+1 puis −1, −x puis −x, 1/x puis 1/x…) ;
3. **Teste** la chaîne sur 40 ennemis de **chaque ensemble** accessible : combien elle en annule, où elle échoue et à quelle étape, avec la phrase de la loi violée ;
4. **Fixe son prix** : coûts des étapes + 1 par étape + surcharge selon son taux d’annulation, et une recharge en conséquence ;
5. **Scelle** la chaîne, qui apparaît ensuite dans l’onglet **★** en Battle.

### Les points faibles que Chérif signale

> **Robot Chérif :** Voilà ce que mon scanner repère. Écoute bien, c’est ta survie.

- **Indéfinie** sur une partie de ℝ : un adversaire peut te pousser dans ces zones.
- **Pôle** (un trou s’ouvre, la continuité est perdue).
- **Sort de ℝ** pour certains x : refusée sans ℂ ; avec ℂ, plus d’ordre.
- **Non injective** : l’information est perdue, la réciproque ne peut pas la défaire.
- **Constante** : elle écrase tout, mais c’est irréversible pour toi aussi.
- **Explose** (valeurs > 10⁶) : instable.
- **Expulsée par un bouclier** ℕ/ℤ/ℚ : un adversaire qui s’y enferme neutralise l’arme.
- **Auto-dégâts** : jouée sur toi-même, elle te coûte des PV.
- **Moins efficace contre ℂ**, où les conditions de signe disparaissent.

### Les limites à connaître

- Taille maximale, niveau minimal (une arme qui utilise `ln` n’existe qu’à partir du Lycée), coût maximal 10 ⚡.
- Désactivée quand un enseignant coupe « l’expression libre ».
- La Forge ne crée **aucune loi** : l’arme passe par le même moteur que les cartes. Elle ne contourne rien.

### ⚠ La carte maîtresse peut se retourner contre toi

> **Robot Chérif :** Dernière chose, la plus importante. Dans le **Clash**, **toute fonction que tu joues devient lisible par l’adversaire**.
> **Ada :** Il peut la copier ?
> **Robot Chérif :** Il la copie, il paie le même prix que toi — et il te la renvoie. Ton arme la plus forte, **la carte maîtresse**, est celle qui te fera le plus de mal si elle change de main.

Concrètement : après qu’une fonction est jouée, elle apparaît dans la liste **📋** de l’autre camp, qui peut la rejouer au même coût. Le rapport du Chérif te dit déjà combien de PV elle retire à une forme standard : **c’est ce que tu risques d’encaisser**. Garde ta carte maîtresse pour le bon moment, ou protège-toi d’avance (un bouclier qui l’expulse, ℂ, ou un domaine qui n’y est pas fragile).

En **Battle**, personne ne copie tes compétences forgées. En **Clash**, la règle est la même pour tout le monde, y compris pour l’IA.

## Épisode 10 — « Le shérif de l’Arène »

**SCÈNE.** *Une alarme douce. Un voyant passe au rouge sur l’épaule de Chérif.*

> **Robot Chérif :** Un nombre qui ne devrait pas exister. Mon radar l’a vu.

**FICHE.** Le Robot Chérif **audite** les parties à partir d’invariants que le jeu ne peut pas violer :
- **Battle** : vie entre 0 et le max, énergie entre 0 et 10, score ≤ maximum théorique, pas plus d’ennemis détruits que d’ennemis apparus, héros dans l’espace, recharges ≤ leur valeur de base. À la fin d’une partie, tu vois : *« Le Robot Chérif n’a relevé aucune anomalie »* ou la liste des anomalies.
- **Clash** : énergie entre 0 et 10, PV jamais au-dessus de 200, aucune forme anormalement grande, aucun bonus de PV illégitime.
- **Armes** : le sceau est revérifié à chaque chargement, et le **coût est recalculé par le moteur** à chaque coup : on ne peut pas jouer une arme forte à bas prix en trichant sur le coût.

**LA VÉRITÉ SUR LA TRICHE.** Aujourd’hui, le jeu tourne **sur ton appareil** : un utilisateur très déterminé qui modifie le code lui-même peut tout contourner. Le Chérif d’aujourd’hui est donc un **garde-fou honnête**, pas un coffre-fort. Quand le jeu deviendra **public**, ses fonctions de vérification — pures, déterministes, déjà écrites — tourneront **aussi sur le serveur** : le serveur refera chaque coup, chaque coût, chaque score. C’est là que la lutte contre la triche devient réellement fiable — et c’est ce que fait le **mode Classé** (épisode 11) : les parties hors classé restent sur ton appareil, les parties classées sont rejouées par le serveur.

## Épisode 11 — « Le tribunal des parties »

**SCÈNE.** *Une salle immense, des écrans partout. Chérif porte une toge minuscule et un marteau. Ada pose sa partie sur le comptoir, comme un cahier de maths à corriger.*

> **Robot Chérif :** Tu dis avoir gagné ? Je ne te crois pas. Je **refais** ta partie.
> **Ada :** Tout ? Geste par geste ?
> **Robot Chérif :** Exactement. Même graine, mêmes entrées, même moteur. Si ton score sort pareil, tu as raison. Sinon… *(il lève le marteau)*

**FICHE.** Depuis le menu : **🏆 Classé**. Il faut un serveur du Robot Chérif (adresse à saisir, ou intégrée plus tard par OmniMath).
- **Identité anonyme** : ni e-mail ni mot de passe, un pseudo seulement.
- **Graine imposée** : le serveur choisit ta partie. Impossible de « piocher » une partie facile.
- **Battle classé** : solo, sans indices 💡, armes certifiées seulement. **Clash classé** : contre l’IA, sans expression libre — seules tes armes certifiées (et les fonctions que l’adversaire a déjà jouées) sont permises.
- **Certification** : le serveur recalcule le coût d’une arme et la signe avec une clé secrète. Le sceau du téléphone, lui, pouvait être imité.
- **Rejeu** : à la fin, ton téléphone envoie la graine et la liste de tes gestes (pas ton score). Le serveur rejoue tout avec le même moteur et n’enregistre que ce qu’il a lui-même calculé.
- **Verdicts** : ✅ *vérifiée* (points au classement) · 🕵 *en examen* (comportement de robot : hors classement) · ⛔ *rejetée* (le rejeu ne correspond pas).
- **Points** : Battle gagné = score + 100 par étoile ; Battle perdu = score ÷ 4. Clash gagné = 200 + PV restants + 40 par niveau (+100 en difficile).

**LOI.** Un calcul déterministe est une preuve : mêmes entrées, mêmes sorties. Le serveur n’a pas besoin de te faire confiance, il vérifie. C’est la même idée qu’en mathématiques : on ne croit pas l’énoncé, on revérifie la démonstration.

### Ce que le serveur voit… et ce qu’il ne voit pas

- Il vérifie : coût des armes, légalité de chaque geste, score final, durée (on ne joue pas plus vite que le temps réel), cadence (plus de 9 lancers par seconde, rythme de métronome, réactions de moins d’un quart de seconde).
- Il **ne peut pas** distinguer avec certitude un très bon joueur d’un robot qui joue des coups légaux avec un rythme humain. Il signale, il ne condamne pas sur un seul indice : les cas douteux vont en examen.
- Cinq parties rejetées de suite suspendent le compte 24 heures.
- Envoyé au serveur : un identifiant anonyme, ton pseudo, tes parties classées. Rien d’autre.

---

# TOME 4 — GUIDE DE SURVIE

## Les modes de jeu

- **⚔️ Battle** : temps réel contre des nombres (solo ou équipe).
- **🏁 Clash** : duel d’équipes au tour par tour (c’était le « mode libre »). Solo (1 contre 1), Duo (2 contre 2), Équipe (3 contre 3), avec rôles complémentaires : l’Analyste gère limites, dérivées et séries ; l’Algébriste les ensembles et la transformation ; l’Ensembliste les domaines et conditions d’existence.
- **📖 Campagne** : 20 étapes par classe.
- **🧩 Parcours des lois** et **puzzles** : une loi à la fois, avec la démonstration « Montre-moi ».
- **Défi du jour** : trois épreuves (combat attaque/défense, Domaine éclair, Série éclair) et une série de jours consécutifs.
- **💃 Emotes et danses** : s’exprimer sans parler ; les alliés et les adversaires dansent aussi.

## Dix conseils d’Ada

1. **Lis le domaine avant d’attaquer.** Un bon coup retire beaucoup, un coup illégal te coûte 16 PV.
2. `x²` puis `√` : √(x²) = |x|, la combinaison qui protège.
3. **ln(eˣ) = x** sur tout ℝ ; **e^{ln y} = y** seulement pour y > 0.
4. Un bouclier ℚ, ℤ ou ℕ te protège **et** t’enferme.
5. ℂ est une porte de secours, jamais une cachette : plus d’ordre, plus de seuil.
6. Contre une série, **mesure la pression** avant de la subir (critère).
7. En Battle, **cherche d’abord le zéro**, puis recule : `|x|` pour le signe, `√` pour la taille, `−1` pour finir.
8. **Perce** quand ton monde est vide : les garnisons attendent, figées.
9. Forge des armes **légères et précises** : les armes maîtresses coûtent cher et se retournent.
10. Lis le rapport du Chérif **en entier**, surtout les points faibles.

## Petit lexique

- **Domaine D** : l’ensemble des x où la forme existe. **Mesure μ** : sa taille, qui fixe la vie.
- **Composition f∘g** : appliquer g puis f.
- **Injective** : deux x différents donnent deux valeurs différentes.
- **Réciproque** : la fonction qui défait f, quand elle existe.
- **Pôle** : un point où la valeur explose (1/x en 0).
- **Série convergente/divergente** : une somme infinie qui a, ou n’a pas, une valeur finie.
- **Membrane / ensemble** : la frontière entre deux mondes de nombres.
- **Surcharge** : le supplément d’énergie fixé par le Chérif pour une arme puissante.
- **Sceau** : l’empreinte qui prouve qu’une arme n’a pas été modifiée.

<!--ANNEXES-->

---

*Fin de la saison 1. La suite s’écrit avec toi : forge, perce, démontre.*
