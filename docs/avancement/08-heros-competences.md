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
| 2 | Expérience : ennemis tués comptés par la simulation, expérience donnée par le serveur, niveau avec plafond selon le château, trois barres sur « Mon héros », expérience dans le verdict | À valider |
| 3 | Arbre de talents (écran en sphérier) avec bonus et améliorations des 3 compétences de base, points, achat, remise à zéro payante | À faire |
| 4 | Archer : catalogue à valider, puis 6 compétences (données, son, effet, icône, animation) et leurs nœuds | À faire |
| 5 | Épéiste, comme l'étape 4 | À faire |
| 6 | Mage, comme l'étape 4 | À faire |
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
