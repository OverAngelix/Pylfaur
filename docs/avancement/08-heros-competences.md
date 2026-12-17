# 08 · Progression des héros : compétences à emplacements, expérience, arbre de talents

Chantier ajouté à la demande de l'utilisateur, hors feuille de route du GDD. Plan validé par l'utilisateur.

## Décisions de l'utilisateur

- **3 emplacements fixes** par héros (boutons et touches 1, 2, 3) et **3 compétences possibles par emplacement** : 9 par héros. Les 3 compétences actuelles restent, chacune à son emplacement actuel (les anciens replays se rejouent à l'identique) ; il faut donc **18 compétences nouvelles** (6 par héros). Choix libre depuis « Mon héros ».
- **L'arbre de talents est le seul système de progression d'un héros.** Il part des 3 compétences de base. On y dépense des points pour des bonus (vie, dégâts…), des améliorations de compétences et pour **débloquer les 2 autres compétences de chaque emplacement**.
- **Points : 2 par niveau de héros** (100 au niveau 50, le niveau 1 en donne 2). Un bonus coûte **2** points, une compétence **4**. On ne peut donc pas tout prendre : le joueur revoit son arbre au fil des points.
- **Expérience par héros** (trois barres), gagnée en raid sur un château : **30** pour une victoire (atteindre le trésor) ; **10 pour une défaite** (mort ou temps écoulé) si le joueur est resté au moins 10 secondes ; **+ X par ennemi tué** selon son type (soldat 2, archer 3, mage blanc 3, bouclier 4, mage noir 5, chef 10). **Un raid abandonné ou jamais terminé (navigateur fermé) ne compte pas.** Réglage provisoire `XP_BOOST` (×3 pour l'instant) qui multiplie tout le gain, le temps d'équilibrer les niveaux plus tard.
- **Niveau 50 au maximum**, courbe progressive. **Le niveau maximal d'un héros dépend du château : 5 niveaux de héros par niveau de château** (château 10 → héros 50). L'expérience au-delà du plafond est gardée : le héros rattrape ses niveaux quand le château monte. Pas d'autre plafond de bonus : le but est de réussir les châteaux compliqués en montant ses héros.
- **Remise à zéro de l'arbre :** coût en or selon le nombre de compétences (proposition : 100 or par compétence débloquée en plus des 3 de base, minimum 100) ; tous les points sont rendus.
- **Animations** des nouvelles compétences : écrites dans les scripts de chaque héros, vues dans `/model` avant d'être branchées dans le jeu.
- **L'arbre doit avoir un vrai style** : un sphérier façon *Final Fantasy X*, avec des chemins courbes et des motifs (écran de l'étape 3).
- Le catalogue de compétences est pensé **classe par classe** : pour chaque héros, le catalogue (6 compétences nouvelles, leur emplacement, leur rôle, leurs nœuds) est proposé à l'utilisateur avant d'écrire le code de ce héros.

## Étapes

| # | Étape | Statut |
|---|-------|--------|
| 1 | Socle : le « build » (choix des 3 emplacements + talents) fait partie du raid et du replay, enregistré par compte, vérifié par le serveur ; le jeu reste identique | Terminé (validé) |
| 2 | Expérience : ennemis tués comptés par la simulation, expérience donnée par le serveur, niveau avec plafond selon le château, trois barres sur « Mon héros », expérience dans le verdict | Terminé (validé) |
| 3 | Arbre de talents (écran en sphérier) avec bonus et améliorations des 3 compétences de base, points, achat, remise à zéro payante | En cours (3a et 3b faites, 3c finitions) |
| 4 | Archer : moteur d'arbre commun puis 6 compétences (données, son, effet, icône, animation) et leurs nœuds, voir [09-archer.md](09-archer.md) | Terminé (4a à 4e validées, 4f faite, à valider) |
| 5 | Épéiste, comme l'étape 4, voir [10-epeiste.md](10-epeiste.md) | Faite en l'absence de l'utilisateur, à valider |
| 6 | Mage, comme l'étape 4, voir [11-mage.md](11-mage.md) | Faite en l'absence de l'utilisateur, à valider |
| 7 | Équilibrage global (`npm run balance` avec des builds typiques au niveau 5 × niveau du château) et tutoriel | À faire |

## Étape 1 · Socle

Hypothèses de l'étape (à relire) : le niveau d'un héros vaut 1 tant que l'expérience n'existe pas (étape 2), donc un build ne peut contenir que ce que 2 points achètent ; aucune route n'écrit encore un build (elles arrivent avec l'écran, étape 3), le jeu est donc identique pour les joueurs. Bonus de dégâts : ils s'appliquent aux gardiens (points de vie en dixièmes) et aux dégâts des compétences sur les gardiens ; les barricades n'ont que 2 points de vie, un pourcentage n'y aurait aucun sens.

- [x] `packages/sim/src/skills.ts` : catalogue des compétences par héros et par emplacement (pour l'instant : les compétences de base)
- [x] `packages/sim/src/talents.ts` : modèle de l'arbre (nœuds, coûts 2 et 4, prérequis), `validateBuild`, `applyBuild` (héros effectif, entiers), points par niveau
- [x] `RaidState.def` (héros effectif du raid) à la place de `HEROES[heroId]` partout où le raid lit ses valeurs ; bonus de dégâts sur les gardiens
- [x] Replay version 3 avec `build` facultatif (absent = build par défaut) ; versions 1 et 2 inchangées
- [x] Serveur : migration `add-hero-builds` (build par compte et par héros, build du raid), lecture au lancement du raid, vérification à la fin (`build-mismatch`)
- [x] Client : le raid et le replay lisent le build (`state.def` à la place de la table de base ; barre de compétences, effets, sons)
- [x] Tests : anciens replays rejoués à l'identique, replays croisés avec un build non trivial, builds invalides refusés, modificateurs en entiers, migration

Ce qui a été fait, en deux mots :
- Le héros qui joue un raid est `state.def` (`applyBuild(HEROES[héros], build)`), calculé en entiers par `createRaid` ; le client et le serveur lisent la même chose. Sans build (ou avec celui de base), il est identique à `HEROES[héros]` : les empreintes des anciens raids n'ont pas bougé (test sur `hash: 1191629283`).
- L'arbre de cette étape est **provisoire** (11 nœuds par héros : vie, dégâts, vitesse, recharge et puissance de chaque emplacement), juste de quoi tester la mécanique ; le vrai arbre et sa disposition en sphérier arrivent à l'étape 3.
- Replay version 3 : `build` n'est écrit que s'il n'est pas celui de base ; les versions 1 et 2 ne peuvent pas en porter un (refusé) et se rejouent avec le build de base.
- Serveur : `hero_builds` (build par compte et par héros ; une ligne devenue invalide redonne le build de base, un raid n'est jamais bloqué), `raids.build` (build fixé au lancement, annoncé au client), refus `build-mismatch` si le replay en annonce un autre. Le niveau du héros vaut 1 jusqu'à l'étape 2 : au plus 2 points, et aucune route n'écrit encore de build.
- Remise à zéro (`seed:reset`) : efface aussi `feedback` et `hero_builds` (ils auraient laissé des lignes orphelines).

## Étape 2 · Expérience

Choix faits (à relire) : la courbe est `40 + 12 × niveau` d'expérience pour passer au niveau suivant (52 pour le niveau 2, 628 pour le 50, environ **16 660 au total** pour le niveau 50 : un raid gagné sur un gros château rapporte autour de 70 ; compter des semaines pour un héros) ; **« si on termine » = gagner** (atteindre le trésor) ; une victoire rapporte 30 quelle que soit sa durée (les 10 sont réservés aux défaites) ; `XP_BOOST = 3` multiplie tout le gain (à ramener à 1 après équilibrage). Les ennemis : soldat 2, archer 3, mage blanc 3, bouclier 4, mage noir 5, chef 10 (à régler avec les vrais chiffres de jeu).

- [x] `packages/sim/src/experience.ts` : gain d'un raid (`raidExperience`), ennemis vaincus (`raidKills`), niveaux (`levelFromXp`, `xpForLevel`), plafond 5 × château (`heroLevelCap`), barre (`heroProgress`)
- [x] `runRaidReport` : le rejeu donne aussi les ennemis vaincus par type (`runRaid` inchangé)
- [x] Serveur : migration `add-hero-xp` (expérience par compte et par héros, expérience gagnée par raid) ; `HeroStore` (expérience, niveau, builds ; renommé depuis `HeroBuildStore`) ; l'expérience est calculée **par le rejeu du serveur**, jamais par le client, donnée même en perdant, pas pour un raid abandonné ou expiré, une seule fois par raid
- [x] Le niveau du héros (plafonné par le château) fixe les points permis à un build ; l'expérience au-delà du plafond est gardée
- [x] `GET /api/profile` : `heroes` (niveau, barre, plafond, « retenu par le château » pour chacun) ; le règlement du raid renvoie `xp` (gagnée, total, niveau avant et après)
- [x] Client : trois barres d'expérience sur « Mon héros » (avec le message quand le château retient le héros), expérience et montée de niveau dans le verdict du raid
- [x] `seed:reset` : le compte de l'utilisateur a de l'expérience (épéiste ~niveau 13, archer ~niveau 7, mage niveau 1) pour voir des niveaux différents
- [x] Tests : formules aux bornes, rejeu avec ennemis vaincus, serveur (gain, perte, abandon, plafond, doublon, profil), client (barres, verdict, profil)

## Étape 3 · Arbre de talents

Plan validé par l'utilisateur ; maquette à ouvrir : [maquettes/arbre-de-talents.html](../maquettes/arbre-de-talents.html). Découpage : **3a** simulation et serveur (aucun changement visible), **3b** l'écran, **3c** finitions (pastille sur « Mon héros » dans le menu, sons, essai sur téléphone, étiquettes de la maquette).

Règles retenues :
- **Sphérier :** on part du moyeu et des 3 compétences de base ; un nœud s'achète s'il touche un nœud déjà acquis. Les chemins tracés sont le build ; le serveur vérifie que tout nœud acheté est relié au moyeu (plus de prérequis écrits à la main). On peut entrer dans un bras par un anneau de bonus et inversement.
- **Arbre de chaque héros (même forme)** : 3 bras (un par emplacement) avec chacun 4 paliers de recharge (−5 %), 4 paliers de puissance (+12 % : dégâts, portée ou durée selon la compétence), reliés par des barreaux, et 2 compétences à débloquer (4 points) ; 3 anneaux de bonus : vie 8 × +6 %, dégâts sur les gardiens 8 × +6 %, vitesse 4 × +4 %. **Neuf pièces maîtresses à 3 points** (décision de l'utilisateur : certains bonus très forts coûtent plus) : le dernier palier de chaque branche (recharge −15 %, puissance +30 %, vie +15 %, dégâts +15 %, vitesse +10 %). **Les compétences à débloquer ne sont pas toutes au bout d'un bras** (décision de l'utilisateur) : sur chaque bras elles s'ouvrent après le palier 2 et 4 (emplacement 1), 1 et 3 (emplacement 2), 3 et 4 (emplacement 3). **44 bonus + 6 compétences** par héros : 121 points pour tout prendre, pour 100 au niveau 50 : on choisit toujours. Valeurs à régler à l'équilibrage.
- **Compétences scellées :** les 6 nœuds de compétence existent mais ne s'achètent pas tant que la compétence n'existe pas (étapes 4 à 6) : ils s'ouvrent tout seuls quand elle est ajoutée au catalogue.
- **Remboursement d'un nœud** (à la demande de l'utilisateur, pour corriger une clé de voûte qui ne plaît pas) : un nœud se rembourse seul tant qu'aucun autre nœud acquis n'en dépend (tout ce qui reste doit encore toucher le centre) ; il coûte **10 or par point rendu**, sinon on referait son arbre gratuitement nœud par nœud ; rembourser la compétence équipée rééquipe celle de base. `POST /api/heroes/:hero/refund`.
- **Remise à zéro** : 100 or par compétence débloquée en plus des 3 de base (100 au minimum), tous les points rendus, rien à payer s'il n'y a rien à rendre.
- Bonus de dégâts : un reste est gardé d'un coup à l'autre (`hero.damageCarry`), sinon +6 % ne ferait rien sur un coup d'un point ; absent de l'empreinte tant qu'il est nul (les anciens raids gardent la leur).
- Les bonus de portée d'un bond s'arrondissent vers le haut (sinon +12 % sur 4 ou 6 ticks ne change jamais rien) : un bond de 6 ticks passe à 7, 8, 9, 12 aux quatre paliers (à regarder à l'équilibrage, le dernier palier est fort).

### 3a · Simulation et serveur

- [x] `talents.ts` : l'arbre devient un graphe (`TALENTS`, `TALENT_EDGES`, racines `hub`, `s1`, `s2`, `s3`), `talentStatus`, `buyTalent`, validation par chemins reliés au moyeu, compétences scellées, `respecCost`, 50 nœuds par héros
- [x] Serveur : `POST /api/heroes/:hero/talents` (acheter), `PUT /api/heroes/:hero/slots` (équiper), `POST /api/heroes/:hero/reset` (remise à zéro payante, refusée s'il n'y a rien à rendre ou pas assez d'or) ; chacune répond par le profil à jour
- [x] Le profil donne pour chaque héros son build, ses points (gagnés et dépensés) et le prix de la remise à zéro
- [x] Tests : graphe (connexe, liens dans les deux sens, 44 + 6), achat et refus, validation, compétence débloquée, remise à zéro, concurrence, plafond du château
- [x] 3b · écran (`screens/TalentScreen.vue`, `talents.css`) : l'arbre en SVG, nœuds octogonaux colorés par état (acquis, achetable, verrouillé, à venir), chemins courbes qui s'allument entre nœuds acquis (flux animé, coupé avec « Animations réduites »), halo aux couleurs du héros (cyan, vert, violet)
  - Disposition polaire : moyeu au centre, trois bras à 120° (emplacement 1 en haut), recharge d'un côté de chaque bras et puissance de l'autre, anneaux de bonus entre les bras (`talent-layout.ts`) ; textes tirés de la définition des nœuds (`talent-text.ts`)
  - Déplacement (glisser), zoom (molette, boutons, pincement) et « tout voir » (`talent-view.ts`, calculs purs) ; un glissement ne sélectionne pas le nœud sous le doigt
  - Panneau de détail : à droite sur PC (340 px), feuille qui monte du bas sous 760 px ; nature, effet, coût, raison du refus (points qui manquent, nœud pas relié, compétence à venir), acheter, équiper
  - En-tête : niveau, points à dépenser sur points gagnés, « Réinitialiser » avec confirmation (prix en or, points rendus, or qui manque)
  - « Mon héros » : bouton « Arbre de talents » par carte, avec la pastille « N points à dépenser » ; sons de l'achat, de l'équipement, de la remise à zéro et de l'erreur
  - Tests : disposition (positions, pas de chevauchement), vue, textes, écran (états, panneau, achat, équiper, remise à zéro, glissement, pincement, démontage), API du profil (build, points, routes d'achat)
  - Vérifié en rendu réel (Chrome sans interface) sur ordinateur et à 500 px de large ; pas encore essayé sur un vrai téléphone
  - Au centre de l'arbre : la tête de la classe (`tokens/hero-<classe>.webp`, le jeton de l'éditeur)
- [~] 3c · finitions : pastille « des points à dépenser » sur « Mon héros » faite (un nœud doit être réellement achetable) ; reste l'essai de l'arbre sur téléphone et les ajustements d'étiquettes

## Catalogue des compétences (décidé avec l'utilisateur)

Règle : **les trois compétences d'un emplacement répondent au même besoin de façons différentes**, aucune n'est une version « en mieux » d'une autre. Ce qui n'était qu'une amélioration (Riposte, Reflet, Pièges retournés, zone persistante de la Salve, Charge qui traverse, Brasier, Pas d'ombre) est devenu un **nœud de l'arbre** de la compétence concernée. Valeurs indicatives, réglées à l'équilibrage. Maquette à ouvrir : [maquettes/arbres-de-talents.html](../maquettes/arbres-de-talents.html) (les trois arbres, avec tous les bonus).

| Héros | Emplacement 1 | Emplacement 2 | Emplacement 3 |
| --- | --- | --- | --- |
| **Épéiste** · casser et tenir | **Frapper** : Tourbillon · Séisme (onde qui étourdit) · Frappe fatale (un gros coup d'épée) | **Tenir** : Garde · Second souffle (soin) · Soif de sang (les coups donnés rendent de la vie) | **Engager** : Charge · Fureur (attaque plus rapide et plus forte, sur une durée) · Éveil des sentinelles (invoque un petit allié temporaire) |
| **Archer** · voir, tirer, piéger | **Se déplacer** : Roulade · Repli (grosse flèche puis recul) · Camouflage | **Tirer** : Salve · Flèche entravante (les 5 prochaines flèches immobilisent) · Colère de foudre (flèche à travers la salle, très long temps de recharge) | **Pièges et poisons** : Désamorçage · Piège de chasseur (3 pièges posés dans la pièce, jusqu'à 6) · Flèche de poison (X flèches sur X gardiens proches, dégâts sur la durée) |
| **Mage** · feu, givre, foudre | **Frapper** : Boule de feu · Nova de givre (ralentit) · Chaîne d'éclair (rebondit sur X gardiens selon la distance) | **Manœuvrer** : Flash (téléportation de X cases devant lui, X grandit) · Faille (attire les gardiens à moins de 4,5 cases pendant 2 s, combo avec la Boule de feu) · Emprise (contrôle un gardien de la pièce, 10 s au début) | **Se protéger** : Barrière · Sanctuaire (zone qui soigne et ralentit) · Brise-temps (fige les gardiens X secondes, ils peuvent subir des dégâts) |

Le téléport du mage s'appelle **Flash** (ancien « Éclair », renommé pour ne plus ressembler à la Chaîne d'éclair) ; « traverser les murs » est un nœud notable (« Flash spectral »).

### Dégâts et points

- **Repères :** points de vie des gardiens mage noir 3, soldat 4, prêtre 4, archer 4,5, bouclier 12, chef 18 ; coup de base du héros = 1 (l'épéiste en donne 2,5 par seconde). Règle retenue : une compétence de dégâts doit **tuer un petit gardien en un coup** et entamer sérieusement le bouclier ou le chef. Valeurs revues dans la maquette : Tourbillon 3 (2 aujourd'hui), Séisme 2, Frappe fatale 12, Salve 2 (1), Repli 5, Colère de foudre 10, Piège de chasseur 5 par piège, Boule de feu 5 (3), Nova de givre 2, Chaîne d'éclair 4 puis 3 puis 2. Les trois compétences de base montent donc aussi : à régler avec `npm run balance` à l'étape de chaque héros.
- **Clés de voûte :** chaque compétence en a deux (un grand avantage payé par un inconvénient, qui change souvent sa nature : le Séisme devient une onde en ligne, la Boule de feu fait exploser les gardiens qui brûlent, le Désamorçage fait frapper les pièges…).
- **Points :** **4 points par niveau** (validé par l'utilisateur) : 200 points au niveau 50 pour un arbre complet de 321 points (121 nœuds), soit 62 % de l'arbre ; à 2 points par niveau, ce n'aurait été que 31 %. `POINTS_PER_LEVEL` passe de 2 à 4 à l'étape 4.
- **Bonus généraux :** les soins du mage n'avaient pas de sens (seul le Sanctuaire soigne) ; remplacés par des bonus de durée des statuts (ralentissement, brûlure, étourdissement).

### Mécaniques à ajouter dans la simulation

1. **Statuts de gardien** (minuteurs en ticks, dans l'empreinte) : étourdi, ralenti, brûlé, immobilisé (il ne bouge plus mais attaque encore), empoisonné (dégâts sur la durée), figé (Brise-temps, il subit les dégâts), contrôlé (Emprise).
2. **Zone au sol** : un disque posé (centre, rayon, durée, effet) : dégâts sur le temps (Salve améliorée, Brasier), soin et ralentissement (Sanctuaire), attraction (Faille).
3. **Autres** : soin et vol de vie temporaire, cadence et dégâts temporaires (Fureur), camouflage, renvoi de coups (Riposte) et de projectiles (Reflet), invocation d'un allié (Éveil des sentinelles), contrôle d'un gardien (Emprise), tir qui traverse la salle (Colère de foudre), chaîne avec rebonds, pièges posés par le héros, téléportation sur une distance variable.

### Forme de l'arbre

- Tout part des **trois compétences de base** (acquises d'emblée) ; il n'y a plus d'anneaux de bonus séparés : **les bonus sont sur le chemin** des compétences, et les bonus généraux (vie, vitesse, dégâts, recharges, soins) sont posés entre les bras, où l'on veut.
- **Chaque compétence a sa grappe** : recharge, deux paliers de puissance, deux petits bonus propres (qui ne sont pas que recharge ou puissance), trois notables (3 points) et parfois une clé de voûte (4 points, un grand avantage payé par un inconvénient).
- Les deux compétences liées à une compétence de base se débloquent depuis elle, **à des profondeurs différentes** (nœud de 4 points), et ouvrent chacune leur grappe.
- Les bonus d'une grappe ne comptent que quand sa compétence est équipée ; les points d'une grappe non équipée dorment (remise à zéro payante pour les reprendre).
- Des raccourcis relient les branches voisines et des échelles relient les bras ; trois clés de voûte générales par héros. Environ 110 nœuds par héros dans la maquette (50 dans le jeu aujourd'hui).
