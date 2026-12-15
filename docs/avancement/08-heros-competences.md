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

## Étape 3 · Arbre de talents

Plan validé par l'utilisateur ; maquette à ouvrir : [maquettes/arbre-de-talents.html](../maquettes/arbre-de-talents.html). Découpage : **3a** simulation et serveur (aucun changement visible), **3b** l'écran, **3c** finitions (pastille sur « Mon héros » dans le menu, sons, essai sur téléphone, étiquettes de la maquette).

Règles retenues :
- **Sphérier :** on part du moyeu et des 3 compétences de base ; un nœud s'achète s'il touche un nœud déjà acquis. Les chemins tracés sont le build ; le serveur vérifie que tout nœud acheté est relié au moyeu (plus de prérequis écrits à la main). On peut entrer dans un bras par un anneau de bonus et inversement.
- **Arbre de chaque héros (même forme)** : 3 bras (un par emplacement) avec chacun 4 paliers de recharge (−5 %), 4 paliers de puissance (+12 % : dégâts, portée ou durée selon la compétence), reliés par des barreaux, et 2 compétences à débloquer (4 points) ; 3 anneaux de bonus : vie 8 × +6 %, dégâts sur les gardiens 8 × +6 %, vitesse 4 × +4 %. **Neuf pièces maîtresses à 3 points** (décision de l'utilisateur : certains bonus très forts coûtent plus) : le dernier palier de chaque branche (recharge −15 %, puissance +30 %, vie +15 %, dégâts +15 %, vitesse +10 %). **Les compétences à débloquer ne sont pas toutes au bout d'un bras** (décision de l'utilisateur) : sur chaque bras elles s'ouvrent après le palier 2 et 4 (emplacement 1), 1 et 3 (emplacement 2), 3 et 4 (emplacement 3). **44 bonus + 6 compétences** par héros : 121 points pour tout prendre, pour 100 au niveau 50 : on choisit toujours. Valeurs à régler à l'équilibrage.
- **Compétences scellées :** les 6 nœuds de compétence existent mais ne s'achètent pas tant que la compétence n'existe pas (étapes 4 à 6) : ils s'ouvrent tout seuls quand elle est ajoutée au catalogue.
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
- [ ] 3c · finitions

## Catalogue des compétences (deuxième proposition, à valider)

Première version rejetée : plusieurs choix n'étaient que des versions améliorées d'une autre compétence (Charge et Ruée, Désamorçage et Retournement), donc on ne choisissait plus vraiment. Règle retenue : **les trois compétences d'un emplacement répondent au même besoin de façons différentes** (dégâts, contrôle, soin, déplacement…), aucune n'est une version « en mieux » d'une autre. Les compétences voulues par l'utilisateur sont telles qu'il les a décrites ; **★ = proposé pour compléter**, à confirmer. Valeurs indicatives, réglées à l'équilibrage.

### Épéiste · « casser et tenir »

| Emplacement | Base | Choix 2 | Choix 3 |
| --- | --- | --- | --- |
| 1 · Frapper | **Tourbillon** : 2 dégâts autour de lui, 1,5 case, 5 s | **Séisme** : onde de 3 cases autour de lui, 1 dégât, gardiens **étourdis** 1,5 s, 9 s | ★ **Fracasse-mur** : estoc de 1,5 case devant lui, détruit une barricade d'un coup, 5 dégâts à un gardien, 10 s |
| 2 · Tenir | **Garde** : invulnérable 1,5 s, 12 s | **Second souffle** : rend 30 % de ses points de vie, 20 s | ★ **Riposte** : 3 s pendant lesquelles chaque coup reçu renvoie 2 dégâts en zone, 14 s |
| 3 · Engager | **Charge** : bond de 3 cases, 8 s | ★ **Fureur** : 5 s, attaque 60 % plus rapide et +1 dégât par coup, 14 s | ★ **Javelot** : lance son arme en ligne droite sur 5 cases, 3 dégâts au premier gardien touché, 8 s |

### Archer · « voir, tirer, piéger »

| Emplacement | Base | Choix 2 | Choix 3 |
| --- | --- | --- | --- |
| 1 · Se déplacer | **Roulade** : bond de 2 cases, invulnérable 0,5 s, 6 s | **Repli** : tire une grosse flèche (3 dégâts) sur la cible la plus proche puis recule de 3 cases, 8 s | **Camouflage** : 4 s pendant lesquelles les gardiens qui ne l'ont pas encore vu ne le voient pas, 14 s |
| 2 · Tirer | **Salve** : flèche chargée 0,5 s, touche toutes les barricades à 5 cases | **Flèche entravante** : ses 5 prochaines flèches **immobilisent** la cible 1 s, 12 s | ★ **Pluie de flèches** : zone à 5 cases, rayon de 2 cases, pendant 4 s : 1 dégât toutes les 0,5 s aux gardiens dedans, 12 s |
| 3 · Pièges | **Désamorçage** : coupe les pièges à 3 cases pendant 3 s | **Piège de chasseur** : pose 3 pièges (jusqu'à 5 avec l'arbre) dans la pièce où il se trouve ; ils durent 10 s, blessent (3) et ralentissent les gardiens qui marchent dessus, 14 s | ★ **Leurre** : un mannequin pendant 5 s ; les gardiens à 6 cases le visent à sa place, 16 s |

### Mage · « feu, givre, foudre »

| Emplacement | Base | Choix 2 | Choix 3 |
| --- | --- | --- | --- |
| 1 · Frapper | **Boule de feu** : 3 dégâts en zone | **Nova de givre** : autour de lui, 2,5 cases, 1 dégât, gardiens **ralentis** de moitié 3 s, 10 s | **Chaîne d'éclair** : frappe le gardien le plus proche puis rebondit sur 2 autres (jusqu'à 4 avec l'arbre), 3 cases de rebond, dégâts moindres à chaque saut selon la distance, 9 s |
| 2 · Manœuvrer | **Éclair** : téléportation de 4 cases dans le regard | **Pas d'ombre** : disparaît et réapparaît derrière le gardien le plus proche à 6 cases, qu'il frappe (2 dégâts), 9 s | **Faille** : attire pendant 2 s les gardiens à moins de 4,5 cases vers lui, 14 s |
| 3 · Se protéger | **Barrière** : absorbe 30 dégâts, 5 s | **Sanctuaire** : zone de 2 cases pendant 5 s, il s'y soigne de 1 point toutes les 0,5 s et les gardiens y sont ralentis, 18 s | ★ **Reflet** : absorbe 15 et renvoie les projectiles des gardiens à leur tireur pendant 3 s, 15 s |

À confirmer : « tp des ombres » lu comme une téléportation **sur un gardien** (alors qu'Éclair va **dans une direction**), pour qu'il y ait un vrai choix.

### Mécaniques à ajouter dans la simulation

1. **Statuts de gardien** (minuteurs en ticks, dans l'empreinte) : étourdi, ralenti, brûlé, et **immobilisé** (il ne bouge plus mais attaque encore : Flèche entravante).
2. **Zone au sol** : un disque posé (centre, rayon, durée, effet) : dégâts sur le temps (Pluie de flèches), soin et ralentissement (Sanctuaire), attraction (Faille). Les pièges du Piège de chasseur s'appuient sur les pièges existants.
3. **Petits ajouts** : soin du héros, cadence et dégâts temporaires (Fureur), camouflage, riposte, tir en ligne (Javelot), renvoi de projectile (il faudra donner un tireur aux projectiles), leurre pour les gardiens, téléportation ciblée, chaîne avec rebonds, estoc qui détruit une barricade, recul.

### Forme de l'arbre

- Comme aujourd'hui : le centre, les trois compétences de base (acquises), et les anneaux de bonus généraux du héros (vie, dégâts, vitesse).
- **Chaque compétence a sa grappe** : des bonus généraux qui lui sont liés (recharge, puissance) et des **ramifications propres** (exemples : Boule de feu qui brûle, plus de zone, une seconde boule ; Tourbillon plus large ; Roulade en double).
- Les 3 compétences de base ont leur grappe ouverte dès le départ. Chacune des 6 autres se **débloque** par un nœud de 4 points, placé à des profondeurs variées, qui ouvre sa grappe.
- Les bonus d'une grappe ne comptent que quand sa compétence est équipée : changer de compétence est un vrai choix, et les points d'une grappe non équipée dorment (remise à zéro payante pour les reprendre).
- Taille : 9 grappes d'environ 7 nœuds, 3 anneaux de bonus, 6 déblocages, soit environ 90 nœuds par héros (50 aujourd'hui). Des nœuds de lien entre compétences voisines restent possibles (ex. « choc thermique » : Boule de feu plus forte sur un gardien ralenti).
