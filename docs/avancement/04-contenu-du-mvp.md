# 04 · Contenu du MVP

Statut : Terminé (validé le 13/12/2026)

Critère de passage (GDD) : aucune classe ne domine dans les tests.

## Décisions actées

- **Ordre des sous-étapes** : 4a → 4g tel quel, une validation entre chaque.
- **Héros : triangle épéiste > mage > archer > épéiste** (le GDD parlait de « soutien magique », remplacé par le mage : un soutien ne sert à rien dans un raid solo). Le GDD est mis à jour. Le triangle s'exprime par la composition des châteaux (gardiens et pièges de type mêlée, distance ou magie) ; le détail se fixe en 4d et 4g.
- **Choix du héros depuis le menu**, valable pour tous les prochains raids tant qu'on n'en change pas. Plus tard, chaque héros évoluera et aura ses équipements ; dans le futur monde 3D, on choisira le héros sur la route vers les châteaux ennemis.
- **Compétences : temps de recharge uniquement**, pas de mana.
- **Gardiens : dès qu'ils ont vu le joueur, ils le poursuivent jusqu'à sa mort** (pas d'abandon de la poursuite).
- **Salles** : formes de salle prédéfinies, où le joueur pose pièges, gardiens et autres sur n'importe quelle case de sol (pas d'emplacements imposés). On ne dessine pas le contour d'une salle. Le joueur place les salles de son château, puis les adapte avec ses pièges et peut ajouter des murs, **à un petit coût** (pour éviter les labyrinthes sans que ce soit gratuit).
- **Matériaux** : butin de raid et petit revenu lié au niveau du château, pour commencer.
- **Ressources et ateliers plus tard** : mini-jeux pour les matériaux et les ateliers, puis une interface 3D où l'on clique sur son château pour l'éditer, avec les ressources d'un côté, un atelier d'améliorations de l'autre, et une route vers les châteaux ennemis. Pour l'instant, de simples boutons dans le menu.
- **Comptes de test** : un script de génération de faux comptes avec leur propre château, pour tester aussi du côté de l'utilisateur. La base de développement est remise à zéro avec ces comptes, plus le compte OverAngelix **sans château** (il garde son mot de passe).
- Format de château : versionné, chaque évolution (types de pièges en 4c, salles en 4e) ajoute sa version avec sa migration.

## Hors périmètre

Assets 3D et style (design brut conservé), bâtiments producteurs, mini-jeux, monde 3D, équipements des héros, classement public, replays visionnables (étape 5).

## Sous-étapes

### 4a · Fondations (validée)

- [x] Replay en version 2 : héros annoncé et compétence dans les entrées (enregistrée, pas encore utilisée, écrite seulement si non nulle) ; les replays v1 restent acceptés et valent l'épéiste
- [x] Définitions des héros pilotées par des données (`packages/sim/src/content.ts`) ; le héros actuel devient l'épéiste (`sword`), mêmes valeurs : **les valeurs figées du test de déterminisme sont identiques**, donc aucun raid existant ne change
- [x] Serveur : le héros est fixé au lancement du raid (colonne `hero`, migration `add-raid-hero`), renvoyé au client, et le replay doit l'annoncer (400 sinon)
- [x] Robot joueur déterministe `playBot` (`packages/sim/src/bot.ts`) : suit le chemin le moins coûteux vers le trésor, détruit les barricades en travers, ignore le rythme des pièges
- [x] Comptes de test : `npm run seed` ajoute ou rafraîchit les 6 faux joueurs sans toucher au reste ; `npm run seed:reset` sauvegarde la base puis la remet à zéro avec OverAngelix sans château (mot de passe conservé)
- [x] Tests : déterminisme inchangé, replays v1 et v2, compétence, robot (200 graines), données et script de seed (remise à zéro, sauvegarde, idempotence)
- [x] Base de développement remise à zéro avec les faux comptes (sauvegarde de l'ancienne dans `server/data/`, ignorée par git)
- [x] Validation de l'utilisateur

Ajustement par rapport au plan présenté : le système d'entités (gardiens, projectiles) n'est pas créé en 4a. Il sera conçu en 4d avec son premier vrai besoin, plutôt que deviné maintenant. Le format de château ne change pas non plus en 4a (4c puis 4e).

#### Comptes de test
Mot de passe de tous les faux joueurs : `castle-test-1234` (variable `SEED_PASSWORD` pour en choisir un autre). Chacun a son château, son or, ses trophées, et peut être attaqué ou se connecter.

| Pseudo | Trophées | Particularité |
|---|---|---|
| Gaspard_Fer | 140 | Serpent : trois longs couloirs, quatre pièges, deux barricades |
| Ysaure_Lune | 100 | Trésor au centre muré par huit barricades |
| Bram_Sylve | 90 | Mur central, une porte barricadée, cinq pièges |
| Mathilde_Brume | 60 | Salle ouverte, six pièges en grille, trésor presque vidé (400) |
| Roland_Acier | 180 | Forteresse à une porte, **sous bouclier 24 h** (grisé dans la liste) |
| Edwige_Cendre | 110 | Deux murs à une porte chacun : barricade puis piège |

`OverAngelix` : compte du propriétaire, 100 trophées, mot de passe inchangé ; sans château à l'origine, avec un château neuf en version 5 depuis 4f-2.

Commandes : `npm run seed` (rafraîchit les châteaux des faux joueurs sans toucher à leur progression ni au compte OverAngelix) et `npm run seed:reset` (sauvegarde `pylfaur.db.sauvegarde-<date>`, vide tout, recrée OverAngelix et les faux joueurs). À relancer au fil des sous-étapes pour que les faux châteaux utilisent les nouveaux contenus.

### 4b · Héros (validée)

- [x] Trois héros décrits par des données (`content.ts`) : épéiste, archer, mage, avec leurs points de vie, leur vitesse, leur attaque et leurs trois compétences à temps de recharge
- [x] Moteur : attaques de mêlée, à distance sur la cible la plus proche (visée automatique) ou en zone ; compétences (tourbillon, garde, charge, roulade, salve, désamorçage, boule de feu, éclair, barrière) ; bonds, invulnérabilité, barrière d'énergie, pièges désarmés ; toutes en entiers
- [x] Une compétence maintenue se relance dès qu'elle est prête ; sans cible, elle ne se recharge pas
- [x] Choix du héros dans le menu (« Mon héros »), enregistré dans le compte (`PUT /api/profile/hero`, colonne `hero`), repris par le serveur à chaque raid ; le replay doit annoncer le héros du raid
- [x] Commandes : touches 1, 2, 3 (rangée de chiffres et pavé numérique) ; barre de trois boutons avec la recharge restante, utilisable au doigt et à la souris ; un appui plus court qu'un tick de simulation est gardé jusqu'à ce qu'il soit vu
- [x] Rendu brut : une couleur par classe, anneau de barrière, éclat de compétence (sur la barricade visée pour la boule de feu), pièges désarmés, garde en bleu clair, barre de vie réglée sur la classe
- [x] Tests : un test par compétence et par héros, déterminisme (mage = anciennes valeurs de base, résultats figés identiques à ceux d'avant), rejeu croisé de 30 raids au hasard par héros, API du choix, cartes du menu, barre de compétences, clavier, rendu, `RaidGame`
- [x] Vérifié dans de vrais navigateurs (ordinateur et téléphone émulé) : choix conservé après rechargement, barres de vie 130 / 80 / 100, recharges affichées, boutons de compétence sans chevauchement avec le joystick et l'attaque, toucher bref pris en compte
- [x] Validation de l'utilisateur

#### Les trois héros
| | Épéiste | Archer | Mage |
|---|---|---|---|
| Points de vie / vitesse | 130 / 3,5 cases/s | 80 / 4,5 cases/s | 100 / 3,9 cases/s |
| Attaque | Mêlée, tout ce qui est à 1,3 case dans un arc de 120° devant lui (au départ : tout autour ; changé à la demande de l'utilisateur, voir [06](06-direction-artistique.md)) | 4 cases, la plus proche | 3 cases, la plus proche + zone d'une case |
| Compétence 1 | Tourbillon : 2 dégâts à 1,5 case (5 s) | Roulade : bond de 2 cases, invulnérable 0,5 s (6 s) | Boule de feu : 3 dégâts, zone de 2 cases (7 s) |
| Compétence 2 | Garde : invulnérable 1,5 s (12 s) | Salve : une flèche chargée 0,5 s sans bouger, puis 1 dégât à tout à 5 cases (9 s ; au départ immédiate, changée à la demande de l'utilisateur) | Éclair : téléportation de 4 cases (10 s) |
| Compétence 3 | Charge : fonce de 3 cases (8 s) | Désamorçage : pièges à 3 cases coupés 3 s (14 s) | Barrière : absorbe 30 dégâts pendant 5 s (15 s) |

Le triangle archer > épéiste > mage > archer est affiché sur les cartes ; il prend effet avec les gardiens (4d), le réglage fin viendra en 4g.

#### Choix faits dans cette sous-étape
- **Valeurs figées modifiées pour l'épéiste** (130 PV, vitesse 115) : les anciens résultats figés ne s'appliquent plus à lui. Le **mage a gardé les valeurs de base du prototype** (100 PV, vitesse 130) et reproduit **exactement** les anciens résultats figés : c'est la preuve que la mécanique commune n'a pas changé.
- Le regard (direction du dernier déplacement) sert aux bonds et à l'éclair ; il part vers la droite au début du raid.
- L'éclair s'arrête contre un mur ou une barricade et passe par-dessus les pièges sans les déclencher.
- Un héros ne peut pas être changé en cours de raid : le serveur fige celui du lancement.
- Le test de son propre château et la démo se jouent avec le héros choisi ; la preuve de publication reste valable avec n'importe quel héros.

### 4c · Pièges (validée)

- [x] Six types de pièges décrits par des données (`TRAPS` dans `content.ts`) : caractère du plan, coût, comportement, dégâts, zone
- [x] Moteur : pointes, brasier (zone 3 × 3), toile (ralentissement), herse (blocage périodique), lame coulissante (horizontale ou verticale), mine (usage unique) ; phases tirées de la graine ; tout en entiers
- [x] Format de château en **version 2** ; la version 1 reste acceptée telle quelle (ses caractères n'ont pas changé de sens), les nouveaux plans s'enregistrent en v2
- [x] Éditeur : douze outils (cinq de base, sept pour les pièges), coûts affichés, budget respecté ; panneau compacté sur téléphone
- [x] Rendu brut : une forme et une couleur par type, zone du brasier annoncée puis allumée, herse qui se dresse, lame qui coulisse, mine qui disparaît, pièges désarmés teintés
- [x] Interactions avec les héros : Désamorçage, Barrière, Garde, Roulade, Éclair, Charge
- [x] Robot joueur : coût de traversée par type, gagne chaque piège placé sur l'unique passage avec les trois héros
- [x] Comptes de test : quatre faux châteaux utilisent les nouveaux pièges (`npm run seed` les a rafraîchis dans ta base, sans toucher à OverAngelix)
- [x] Tests : un test par piège et par interaction, format v2 (coûts, budget, v1 acceptée, v3 refusée), éditeur, scène de l'éditeur, rendu en jeu, publication et raids avec les nouveaux pièges (replays croisés avec chaque héros, 30 raids au hasard dans une salle de tous les pièges)
- [x] Vérifié dans de vrais navigateurs : douze outils, budget 55 / 60 avec cinq pièges, refus au-delà, test du château, raids sur les faux châteaux, éditeur sur téléphone
- [x] Validation de l'utilisateur (avec l'écrasement par la herse demandé à la relecture)

#### Les six pièges
| Piège | Caractère | Coût | Comportement |
|---|---|---|---|
| Pointes | `^` | 10 | Se hérissent 0,5 s sur 1 s : 10 dégâts (inchangé) |
| Brasier | `F` | 15 | Jet de flammes sur la case et ses 8 voisines (3×3), 1 s sur 3 s, 15 dégâts |
| Toile collante | `G` | 5 | Vitesse divisée par deux tant qu'on est dessus, aucun dégât |
| Herse | `H` | 10 | Fermée 1,5 s sur 3 s : bloque comme un mur ; un héros dessus quand elle se ferme prend 15 dégâts et est chassé de la case |
| Lame coulissante | `W` horizontale, `V` verticale | 15 | Va et vient sur 3 cases (période 4 s), 20 dégâts au contact, **ne bloque pas** ; un mur l'arrête de son côté |
| Mine | `X` | 10 | Explose au premier contact : 25 dégâts, puis disparaît |

#### Choix faits dans cette sous-étape
- **Désarmé = inoffensif** : plus de dégâts, plus de ralentissement, herse ouverte, lame inoffensive (elle continue de bouger), mine intacte (elle se déclenche à la fin du désamorçage si on est encore dessus).
- **Mine et invulnérabilité** : une mine explose au contact même si le héros est invulnérable (Garde, Roulade) : elle est alors gaspillée.
- **L'Éclair** saute par-dessus les pièges sans les déclencher mais s'arrête contre une herse fermée.
- **Un coup de piège à la fois** : après un coup, 0,5 s d'invulnérabilité, comme avant.
- **Écrasement** : un héros déjà dans une herse qui se ferme prend 15 dégâts (absorbés par la barrière, annulés par l'invulnérabilité) et est éjecté vers le côté libre le plus proche, avant le déplacement du tick, sinon la collision le rejetait de l'autre côté de la case. Une herse fermée bloque ensuite le retour.
- Les valeurs sont à régler en 4g.

### 4d · Gardiens (validée)

- [x] Cinq gardiens décrits par des données (`GUARDIANS` dans `content.ts`) : caractère du plan (`1` à `5`), coût, points de vie, vitesse, affinité, rôle, dégâts, portée
- [x] Système d'entités : `state.guardians` et `state.projectiles` dans `RaidState`, traités dans l'ordre des tableaux, hachés seulement s'il y en a (les anciens rejeux gardent leur empreinte)
- [x] Vision (5 cases, ligne droite sans mur), **poursuite jusqu'à la mort** une fois alerté (ou touché), chemin autour des murs, barricades et herses fermées qui les arrêtent
- [x] Quatre comportements : mêlée (soldat, bouclier, chef), distance (archer, projectile esquivable), soigneur (prêtre), bloqueur (le bouclier est solide pour le héros)
- [x] **Le triangle prend effet** : distance > mêlée > magie > distance, +50 % / −33 %, dans les deux sens (coups des gardiens et coups du héros) ; le chef est neutre
- [x] Le héros frappe aussi les gardiens : attaque de base, Tourbillon, Salve, Boule de feu ; ligne de vue obligatoire (pas à travers un mur) ; les héros à distance visent un gardien avant une barricade
- [x] Format de château en **version 3** (versions 1 et 2 toujours valides) ; aucun gardien à moins de 3 cases du départ ; budget de 60 partagé avec les pièges
- [x] Éditeur : dix-sept outils (cinq de base, sept pièges, cinq gardiens) ; rangée des gardiens compacte sur téléphone
- [x] Rendu brut : une forme et une couleur par gardien, barre de vie, « ! » une fois alerté, flash blanc quand il est touché, projectiles des gardiens
- [x] **Projectiles visibles du héros** : flèche de l'archer, trait magique du mage et boule de feu qui part vers sa cible (l'éclat n'apparaît qu'à l'arrivée) ; rendu seulement, les dégâts sont posés par la simulation au moment du tir
- [x] Robot joueur : il frappe les gardiens à portée sans s'arrêter ; il perce un couloir barré par un soldat (trois héros) ou un bouclier (épéiste, archer)
- [x] Comptes de test : quatre faux châteaux gardés (Ysaure_Lune : bouclier + soldat, Mathilde_Brume : archer + soldat, Roland_Acier : soldat + prêtre) et un nouveau faux joueur, **Hildegarde_Roc**, gardée par un chef
- [x] Tests : 1 054 au total ; gardiens (vision, poursuite, chaque type, triangle, projectiles, déterminisme, rejeu croisé), format v3, robot, publication et raids gardés, éditeur, scène et tirs visibles
- [x] Vérifié dans de vrais navigateurs : éditeur (17 outils, budget, refus près du départ), test d'un château gardé, raids avec l'archer (flèches des gardiens, barres de vie, alertes) et le mage (boule de feu en vol, flash de coup), éditeur sur téléphone
- [x] Validation de l'utilisateur

#### Les cinq gardiens
| Gardien | Car. | Coût | PV | Vitesse (cases/s) | Affinité | Comportement |
|---|---|---|---|---|---|---|
| Soldat | `1` | 15 | 5 | 2,7 | mêlée | Coup au contact : 8 dégâts, 1 coup par seconde |
| Archer | `2` | 20 | 4 | 2,1 | distance | S'arrête à 3,5 cases et tire un projectile esquivable (8 dégâts, toutes les 1,5 s) |
| Prêtre | `3` | 15 | 4 | 2,1 | magie | Ne frappe pas, garde 4,5 cases de distance, rend 3 PV toutes les 2 s aux alliés blessés à moins de 3 cases |
| Bouclier | `4` | 20 | 12 | 1,5 | mêlée | Solide : le héros ne peut pas le traverser ; 5 dégâts au contact |
| Chef | `5` | 40 | 25 | 2,4 | neutre | Mêlée : 20 dégâts toutes les 2 s |

Les points de vie sont stockés en dixièmes (un coup de base vaut 10) pour que le triangle donne des entiers (15 et 6 au lieu de 1,5 et 0,67).

#### Choix faits dans cette sous-étape
- **Alerte individuelle** : chaque gardien voit pour lui seul ; toucher un gardien l'alerte même s'il ne voyait pas le héros.
- **Immobiles au poste** : pas de patrouille (les salles de 4e pourront en apporter).
- **Un coup de gardien à la fois** : un coup au contact ou un projectile donne 0,5 s d'invulnérabilité au héros, comme un piège. Une Garde ou une Roulade annule le coup (le gardien attend), un projectile est perdu.
- **Ils ne déclenchent pas les pièges.** Une herse qui se ferme sur un gardien le chasse de la case, sans dégât.
- **Un gardien ne franchit ni barricade ni herse fermée** ; sans chemin, il reste sur place. Ils peuvent se chevaucher, sauf avec le héros.
- **Tir à distance en rendu seulement** : la flèche et le trait du héros volent quelques ticks après le coup ; la cible a déjà reçu les dégâts.
- Les valeurs (PV, vitesses, dégâts, ±50 %) sont à régler en 4g. Un mage face à un bouclier qui barre un couloir perd en combat rapproché ; il doit le tuer à distance en reculant (le robot ne le fait pas).

### 4e · Salles (validée)

- [x] Huit modèles de salle de 7 × 5 cases (`ROOM_TEMPLATES` dans `rooms.ts`) : carrée, piliers, croix, chicane, couloirs, arène, nef, alcôves ; murs fixes, 23 à 35 cases de sol libres, milieu des quatre côtés toujours praticable et relié
- [x] Un château = un carré de 2 × 2 salles (grille de 17 × 13), portes d'une case au milieu de chaque mur commun
- [x] Format de château en **version 4** (`rooms` + `rows`) ; les versions 1 à 3 (grilles libres de 15 × 9) restent valides et jouables ; le validateur partagé vérifie tuile par tuile (murs fixes, départ fixe, contenus sur le sol d'une salle (pas sur une porte), trésor dans l'une des trois dernières salles) et refuse les plans truqués
- [x] Coûts : mur ajouté 3 points, porte fermée 10 points ; budget de 60 partagé avec pièges, gardiens et barricades ; le chemin du départ au trésor reste obligatoire
- [x] Éditeur réécrit : outil « Salle » (ou boutons des quatre salles) pour changer le modèle, murs payants, pose libre sur tout le sol, trésor mobile, départ fixe, refus expliqués ; murs ajoutés en teinte différente, une teinte par salle ; panneau compact sur téléphone
- [x] **Caméra de raid rapprochée** : elle suit le héros et ne montre qu'une fenêtre de 7 cases de profondeur (6 à 11 de large selon l'écran), avec un voile sombre sur les bords ; le château et le trésor se découvrent en avançant
- [x] Comptes de test : deux châteaux en salles (Odile_Marne ; Thibault_Rivage, porte du haut fermée) à côté des grilles libres d'avant
- [x] Tests : modèles, disposition, validation et triche, coûts, robot gagnant avec chaque héros sur chaque modèle, publication et raids en version 4, éditeur réécrit, scène, caméra
- [x] Vérifié dans de vrais navigateurs : éditeur (choix des modèles, murs, porte fermée, refus), test du château, raids sur les châteaux en salles et sur une ancienne grille libre, téléphone
- [x] Validation de l'utilisateur, avec un ajustement (4e bis ci-dessous)

#### Les huit modèles
| Modèle | Cases de sol | Idée |
|---|---|---|
| Carrée | 35 | Salle ouverte |
| Piliers | 31 | Quatre piliers, des angles à couvert |
| Croix | 23 | Quatre coins condamnés |
| Chicane | 23 | Deux demi-murs en quinconce : un long détour |
| Couloirs | 25 | Deux couloirs parallèles autour d'une travée centrale |
| Arène | 31 | Coins coupés |
| Nef | 33 | Un mur central qui fend la salle |
| Alcôves | 29 | Niches sur les côtés |

#### 4e bis · Pose libre (faite)
Demande de l'utilisateur : pas de repères d'emplacement imposés, le joueur place ses pièges, gardiens et barricades où il veut pour personnaliser son château.
- [x] Plus d'emplacements : contenu sur n'importe quelle case de sol d'une salle ; seuls restent interdits les murs, les portes, le départ et le trésor ; le budget (60 points) et le chemin obligatoire limitent seuls
- [x] Code d'erreur `floor` à la place de `slot` ; pas de nouvelle version de plan (un plan v4 existant reste valide)
- [x] Éditeur : repères jaunes retirés ; chaque salle affiche ses **cases libres** (sol encore vide) et chaque modèle son nombre de cases de sol (`freeCellsPerRoom`, `roomFloorCells` dans `rooms.ts`)
- [x] Tests adaptés (sim, serveur, éditeur, scène, panneau)
- [ ] Validation de l'utilisateur

#### Choix faits dans cette sous-étape
- **Le départ est fixe** (milieu du côté gauche de la première salle) ; **le trésor se déplace** sur n'importe quel sol des trois autres salles (pas sur une porte).
- **Pas de rotation ni de miroir** des modèles.
- **Changer le modèle d'une salle** efface son contenu et ses murs ajoutés (un pas d'annulation) ; les portes gardent leur état ; si le trésor y était, il est reposé au milieu du côté droit d'une autre salle.
- **Ancien château libre** : il reste en ligne et jouable ; dans l'éditeur, un message le dit et on repart d'un château neuf en salles ; le prochain château publié le remplace.
- **Raid** : la teinte par salle n'est pas reprise (elle aurait trahi la disposition) ; durée maximale inchangée (60 s), à revoir en 4g.
- Les durées et valeurs de la caméra (7 cases de profondeur) sont à régler à l'usage.

### 4f · Niveaux, château modulable et ressources
Plan validé par l'utilisateur. Dix niveaux de château, matériaux, écran d'amélioration (boutons du menu), et un château **modulable** : le joueur choisit la disposition de ses salles (ligne, croix, L, serpent…), avec un nombre de salles qui grandit avec le niveau.

#### Décisions
- **Salles par niveau** (incrémental) : niveaux 1-2 → 4 salles ; 3-4 → 6 ; 5-6 → 8 ; 7-8 → 10 ; 9-10 → 12 (toute la grille de 4 × 3).
- **Plafond du trésor par niveau** : 1 000 (niveaux 1-2), 3 000 (3-4), 6 000 (5-6), 10 000 (7-8), 15 000 (9-10, valeur proposée).
- **Monter de niveau coûte de l'or et des matériaux** (prix à régler en 4g, croissants).
- **Budget de défense croissant** (proposé : 60, 70, 80, 95, 110, 125, 140, 160, 180, 200) et **déblocages** de pièges et de gardiens par niveau (proposé : 1 barricade, pointes, glu, soldat ; 2 feu, archer ; 3 mine, prêtre ; 4 herse, bouclier ; 5 lame horizontale ; 6 lame verticale ; 8 chef).
- **Matériaux** : revenu passif du château (plafonné, calculé à la lecture, comme le trésor) et butin de raid.
- **Disposition modulable** : les salles se posent librement sur une grille de 4 × 3 cases de salle, d'un seul bloc (voisines par un côté) ; une porte relie deux salles voisines ; le départ est au milieu du côté gauche de la première salle (haut puis gauche), le trésor se place dans une autre salle.
- **Matching** : la liste affiche le niveau et trie par niveau proche puis par trophées.

#### Découpage
- **4f-1 · Format modulaire** (sim et serveur) : validée.
- **4f-2 · Éditeur modulable** (client) : validée.
- **4f-3 · Niveaux et économie** (sim et serveur) : faite, validée avec l'interface en 4f-4.
- **4f-4 · Atelier** (client) : validée (écran d'amélioration, niveau et matériaux dans le menu, éditeur limité par le niveau).

#### 4f-1 · Format modulaire (validée)
- [x] Plan en **version 5** : `rooms` de 12 cases de salle (modèle ou `null`) sur une grille de 4 × 3, `rows` de 33 × 19 ; les versions 1 à 4 restent valides et jouables ; `CASTLE_VERSION` (version produite par l'éditeur) reste 4 jusqu'à 4f-2
- [x] `rooms.ts` : `gridOf`, `RoomSlot`, `occupiedSlots`, `startCellOf` / `defaultTreasureCellOf`, `roomsConnected` ; `roomLayout` généralisée (porte seulement entre deux salles occupées, case vide = mur fixe)
- [x] `validateCastle` : 2 salles au minimum, d'un seul bloc, au plus `limits.maxRooms` (toute la grille sans valeur) ; départ fixe dans la première salle, trésor dans une autre, contenus sur le sol d'une salle occupée, murs fixes intouchables ; `emptyModularCastle`
- [x] Comptes de test : **Aelis_Vent** (croix de cinq salles, trésor dans un bras, salles leurres) et **Corentin_Lac** (serpent de sept salles)
- [x] Tests : grille, départ et trésor, connexité, portes, validation et triche, coûts, robot gagnant avec chaque héros sur la croix, publication et raids serveur en version 5
- [x] Validation de l'utilisateur
- Limite : un château de 8 à 12 salles allonge le trajet ; la durée maximale de 60 s sera à revoir en 4g.

#### 4f-2 · Éditeur modulable (validée)
Décisions de l'utilisateur : tout passe en version 5, **pas de conversion** des anciens châteaux, les anciens châteaux de la base de développement sont effacés, et son compte OverAngelix reçoit un château neuf (le niveau 5 viendra avec les niveaux, en 4f-3).
- [x] Outil « Salle » : toucher une case verte « + » (voisine d'une salle) ajoute une salle carrée et ouvre le choix de modèle ; toucher une salle la désigne ; « Déplacer » (puis une case bleue) déplace une salle avec son contenu ; « Retirer » la retire ; compteur « Salles n / max »
- [x] Règles (`castle-layout.ts`, fonctions pures) : le château reste d'un seul bloc, deux salles au minimum, au plus `limits.maxRooms` ; le départ suit la première salle (haut puis gauche), le trésor est reposé dans la dernière salle s'il se retrouve dans la salle du départ ou une salle retirée ; contenu, murs ajoutés et portes fermées conservés quand leur salle ne change pas ; portes recalculées
- [x] Chaque opération est un pas d'annulation ; un toucher qui glisse n'ajoute qu'une salle ; un second doigt annule l'ajout du premier
- [x] Scène : l'intérieur d'une case de salle vide n'est pas dessiné, repères « + » verts (ajout) et bleus (déplacement), teinte des salles selon leur place
- [x] `CASTLE_VERSION` passe à 5 (`ROOM_CASTLE_VERSION` = 4 reste lisible) ; château neuf de l'éditeur : quatre salles carrées en carré dans l'angle de la grille ; un château en version 4 ou libre s'ouvre avec un message et l'éditeur repart d'un château neuf
- [x] Comptes de test : les onze châteaux sont en version 5 ; `npm run seed:reset` donne à OverAngelix un château neuf (anneau de huit salles, deux chemins du départ au trésor)
- [x] Tests : fonctions de disposition, éditeur (ajout, retrait, déplacement, limites, annulation), scène, panneau, écran, gestes ; vérifié dans Chrome (ordinateur et téléphone) : ajout, déplacement, retrait, annulation, test du château
- [x] Validation de l'utilisateur
- Fait en 4f-3 : niveau 5 pour OverAngelix dans `seed:reset`, limite de salles selon le niveau
- Limites : la fenêtre de l'éditeur montre toute la grille de 33 × 19 cases (zoom et déplacement à deux doigts existent déjà) ; sur téléphone, la section « Salles » est en bas du panneau, à faire défiler
- **À faire plus tard (demandé par l'utilisateur)** : nettoyer le support des châteaux d'avant la version 5 (versions 1 à 4 : validation, `emptyCastle`, `emptyRoomCastle`, `FREE_CASTLE_VERSION`, `ROOM_CASTLE_VERSION`, tests qui s'appuient sur les grilles libres). Le sim et le serveur les acceptent encore, des centaines de tests en dépendent : ce sera une étape de nettoyage à part

#### 4f-3 · Niveaux et économie (validée)
Valeurs de départ validées par l'utilisateur avec le plan ; toutes dans `packages/sim/src/levels.ts` et `config.ts`, à régler en 4g.
- [x] **Table de dix niveaux** (`levels.ts`) : salles 4, 4, 6, 6, 8, 8, 10, 10, 12, 12 ; budget 60, 70, 80, 95, 110, 125, 140, 160, 180, 200 ; plafond du trésor 1 000, 1 000, 3 000, 3 000, 6 000, 6 000, 10 000, 10 000, 15 000, 15 000 ; prix pour atteindre le niveau 2 à 10 : or 500, 1 000, 2 000, 3 500, 5 500, 8 000, 12 000, 17 000, 24 000 et matériaux 20, 40, 70, 110, 160, 220, 300, 400, 520
- [x] **Déblocages** : niveau 1 barricade, pointes, toile, soldat ; 2 brasier, archer ; 3 mine, prêtre ; 4 herse, bouclier ; 5 lame horizontale ; 6 lame verticale ; 8 chef. `validateCastle` reçoit `limitsForLevel(niveau)` (budget, `maxRooms`, contenus permis) et refuse avec le code `locked` (« Contenu verrouillé : Brasier (niveau 2). ») ; sans limites de niveau, tout reste permis (démo, test du château)
- [x] **Économie liée au niveau** (`economy.ts`) : le trésor se reconstitue de 10 % de son plafond par heure (100 par heure au niveau 1, comme avant) ; le butin d'un raid est plafonné à 20 % du plafond du château pillé ; matériaux : 2 par heure et par niveau, plafond de 50 par niveau (un stock au-dessus, venu d'un butin, n'est pas rogné), et un raid gagné rapporte 5 plus le niveau du château pillé
- [x] **Serveur** : migration `add-levels` (`accounts.level`, `materials`, `materials_at`) ; `POST /api/castle/upgrade` (une transaction ; refus 409 `not-enough-gold`, `not-enough-materials`, `max-level` ; deux demandes simultanées ne montent qu'une fois) ; le trésor est mis à jour avec l'ancien plafond avant le nouveau (pas de revenu rétroactif) ; publication validée avec les limites du niveau du propriétaire (un château déjà publié n'est pas revalidé) ; `GET /api/profile` renvoie niveau, matériaux, limites du niveau et niveau suivant (prix, salles, budget, plafond, contenu débloqué) ; la liste des adversaires affiche leur niveau et classe par niveau proche puis trophées ; le règlement d'un raid renvoie les matériaux gagnés
- [x] **Comptes de test** : chaque faux joueur a le plus petit niveau qui permet son château (testé, de 2 à 8) et un trésor plein pour ce niveau ; **OverAngelix niveau 5**, 6 000 or et 500 matériaux, de quoi monter au niveau 6 (5 500 or, 160 matériaux)
- [x] Tests : table et déblocages, validation par niveau, économie (plafonds, matériaux), serveur (profil, amélioration, refus, double appel, trésor sans revenu rétroactif, publication par niveau, butin et matériaux, liste), faux joueurs ; vérifié sur un vrai serveur (profil, amélioration refusée faute d'or, liste)
- [x] Validation de l'utilisateur
- Limite : tant que l'éditeur n'est pas relié au niveau (4f-4), il laisse construire jusqu'à 12 salles ; le serveur refuse alors la publication d'un château qui dépasse ton niveau, avec un message
- Les tests serveur qui publient des châteaux riches utilisent des comptes au niveau 10 (`maxOutLevels`)

#### 4f-4 · Atelier (validée)
Validation de 4f-3 et de 4f-4 ensemble, par l'interface (demande de l'utilisateur).
- [x] **Écran Atelier** (menu, bouton « Atelier ») : niveau actuel (salles, défense, plafond et revenu du trésor, revenu de matériaux), niveau suivant (avant → après, contenu débloqué), prix en or et matériaux (en rouge quand il manque), bouton « Passer au niveau N » grisé avec ce qui manque, message de réussite ou de refus du serveur, niveau maximum
- [x] **Menu** : puces niveau, or et matériaux ; état du château avec « trésor n / plafond » ; l'Atelier annonce le niveau
- [~] **Pastille sur « Atelier »** quand l’or et les matériaux suffisent pour monter d’un niveau (`canUpgrade` dans la simulation), avec « Ton château peut passer au niveau N ! » ; à valider
- [x] **Éditeur limité par le niveau** : budget et nombre de salles du niveau (« Salles n / max », ajout refusé au maximum), outils verrouillés avec cadenas et « Niv. N » (inutilisables, infobulle « Niveau N requis »), refus `locked` en cas de geste direct
- [x] **Liste des adversaires** : niveau de chaque château ; verdict d'un raid : matériaux gagnés
- [x] Le client lit seulement niveau, matériaux et plafonds dans le profil : salles, budget, déblocages et prix viennent du sim (`levels.ts`), la même règle que le serveur
- [x] Tests : profil et amélioration (API client), écran Atelier, menu, éditeur (limites, outils verrouillés), panneau, liste, verdict ; vérifié dans Chrome (ordinateur et téléphone) : amélioration niveau 5 → 6, éditeur à 125 points, chef verrouillé, liste avec niveaux
- [x] Validation de l'utilisateur
- Les prix et les revenus restent des valeurs de départ, à régler en 4g
- À faire plus tard : nettoyer le support des châteaux d'avant la version 5

### 4g · Équilibrage
Plan validé par l'utilisateur, avec ces changements : **pas de fontaines de soin pour le moment** (l'ancienne sous-étape 4g-3 est retirée), durée maximale du raid **entre 120 et 180 s**, seuils de victoire acceptés, et une exigence nouvelle : **foncer vers le trésor en ignorant les gardiens ne doit pas être la stratégie gagnante** (les gardiens pourront être plus rapides).

#### Découpage
- **4g-1 · Robots par classe et banc d'essai** : validée (aucune valeur de jeu changée).
- **4g-2 · Réglage des valeurs et test de seuil** : validée (gardiens solides et plus rapides, coûts réduits, mage noir, test `balance.test.ts`).
- **4g-3 · Durée du raid (150 s) et économie** : validée (durée, chronomètre, script de progression, prix de l'Atelier).

#### Seuils visés (4g-2)
- chaque classe gagne entre 60 % et 90 % de ses raids sur le jeu de référence, avec ses robots « combat » ;
- au plus 15 points d'écart entre la meilleure et la pire classe ;
- chaque classe a au moins un type de gardien qu'elle bat à plus de 90 % et un qu'elle bat à moins de 60 % ;
- le robot « rush » (qui ignore les gardiens) gagne nettement moins que le robot « combat » sur les châteaux gardés.

#### 4g-1 · Robots par classe et banc d'essai (validée)
- [x] **Robots « combat »** (`bots.ts`, `playStyled`) : l'épéiste fonce sur le gardien le plus proche, tourbillon et garde ; l'archer et le mage s'arrêtent à portée, reculent devant un gardien de mêlée (archer 2,6 cases, mage 2,2), l'archer lance la salve et désarme les pièges devant lui, le mage lance la boule de feu et la barrière, la roulade et la téléportation servent à fuir à faible vie
- [x] **Robot « rush »** : suit le chemin vers le trésor, ne frappe que les barricades, aucune compétence
- [x] `playBot` (preuve des châteaux publiés et des faux joueurs) est inchangé ; son suivi de chemin est factorisé (`followField`, `headTo`) sans changer son comportement
- [x] **13 scénarios de référence** (`balance.ts`, `SCENARIOS`) : un thème chacun (soldats, archers, prêtres, bouclier dans la porte, boucliers, chef, pointes et brasiers, lames et herses, mines et toiles, barricades, longue marche, forteresse), de 20 à 110 points
- [x] `benchmark`, `winRate` et la commande **`npm run balance`** (options `--seeds=N`, `--testers`) qui imprime les tableaux ci-dessous
- [x] Tests (`tests/sim/bots.test.ts`) : scénarios, déterminisme, replay rejoué à l'identique par le serveur, compétences utilisées, recul, banc d'essai
- [x] Validation de l'utilisateur

##### Mesure de départ (avant tout réglage), 10 graines par cas, victoires · PV restants · secondes
Points de vie : sword 130, archer 80, mage 100 · 10 graines par cas

###### Robots « combat »

| Scénario | Points | sword (victoires · PV · s) | archer (victoires · PV · s) | mage (victoires · PV · s) |
|---|---|---|---|---|
| Trois soldats | 45 | 10/10 · 98 · 7 | 10/10 · 80 · 8 | 10/10 · 70 · 12 |
| Trois archers | 60 | 10/10 · 58 · 10 | 10/10 · 48 · 8 | 10/10 · 95 · 5 |
| Soldats soignés par des prêtres | 60 | 10/10 · 114 · 8 | 10/10 · 75 · 15 | 10/10 · 100 · 21 |
| Bouclier dans la porte, soldat derrière | 35 | 10/10 · 102 · 9 | 10/10 · 80 · 10 | 0/10 |
| Deux boucliers et un archer | 60 | 10/10 · 54 · 13 | 10/10 · 64 · 14 | 10/10 · 62 · 26 |
| Le chef garde le trésor | 40 | 10/10 · 30 · 12 | 10/10 · 60 · 14 | 10/10 · 100 · 14 |
| Chef et soldat | 55 | 10/10 · 22 · 13 | 10/10 · 55 · 16 | 10/10 · 60 · 22 |
| Pointes et brasiers | 75 | 10/10 · 85 · 6 | 10/10 · 53 · 4 | 10/10 · 60 · 5 |
| Lames et herse | 50 | 10/10 · 99 · 5 | 10/10 · 62 · 4 | 10/10 · 74 · 5 |
| Mines et toiles | 40 | 10/10 · 130 · 6 | 10/10 · 80 · 5 | 10/10 · 100 · 6 |
| Barricades en série | 20 | 10/10 · 130 · 6 | 10/10 · 80 · 6 | 10/10 · 100 · 6 |
| Longue marche : quatre salles, un soldat par salle et des pointes | 90 | 10/10 · 82 · 14 | 10/10 · 75 · 17 | 10/10 · 100 · 26 |
| Forteresse : bouclier, archer, prêtre, soldats, pièges | 110 | 10/10 · 19 · 18 | 10/10 · 24 · 24 | 5/10 · 17 · 32 |
| **Total** | | **100 %** | **100 %** | **88 %** |

###### Robots « rush » (ignorent les gardiens)

| Scénario | Points | sword (victoires · PV · s) | archer (victoires · PV · s) | mage (victoires · PV · s) |
|---|---|---|---|---|
| Trois soldats | 45 | 10/10 · 114 · 4 | 10/10 · 70 · 3 | 10/10 · 76 · 3 |
| Trois archers | 60 | 10/10 · 106 · 4 | 10/10 · 64 · 3 | 10/10 · 90 · 3 |
| Soldats soignés par des prêtres | 60 | 10/10 · 114 · 4 | 10/10 · 70 · 3 | 10/10 · 76 · 3 |
| Bouclier dans la porte, soldat derrière | 35 | 0/10 | 0/10 | 0/10 |
| Deux boucliers et un archer | 60 | 0/10 | 0/10 | 0/10 |
| Le chef garde le trésor | 40 | 10/10 · 110 · 4 | 10/10 · 60 · 3 | 10/10 · 80 · 3 |
| Chef et soldat | 55 | 10/10 · 102 · 4 | 10/10 · 55 · 3 | 10/10 · 68 · 3 |
| Pointes et brasiers | 75 | 10/10 · 85 · 6 | 10/10 · 45 · 4 | 10/10 · 60 · 5 |
| Lames et herse | 50 | 10/10 · 99 · 5 | 10/10 · 53 · 4 | 10/10 · 74 · 5 |
| Mines et toiles | 40 | 10/10 · 130 · 6 | 10/10 · 80 · 5 | 10/10 · 100 · 6 |
| Barricades en série | 20 | 10/10 · 130 · 6 | 10/10 · 80 · 6 | 10/10 · 100 · 6 |
| Longue marche : quatre salles, un soldat par salle et des pointes | 90 | 10/10 · 98 · 9 | 10/10 · 60 · 7 | 10/10 · 52 · 8 |
| Forteresse : bouclier, archer, prêtre, soldats, pièges | 110 | 0/10 | 0/10 | 0/10 |
| **Total** | | **77 %** | **77 %** | **77 %** |

###### Faux joueurs, robots « combat »

| Scénario | Points | sword (victoires · PV · s) | archer (victoires · PV · s) | mage (victoires · PV · s) |
|---|---|---|---|---|
| Gaspard_Fer (niv. 2) | 55 | 10/10 · 130 · 6 | 10/10 · 80 · 5 | 10/10 · 100 · 6 |
| Ysaure_Lune (niv. 4) | 50 | 10/10 · 95 · 8 | 10/10 · 69 · 10 | 10/10 · 32 · 17 |
| Bram_Sylve (niv. 4) | 50 | 10/10 · 126 · 7 | 10/10 · 80 · 5 | 10/10 · 97 · 6 |
| Mathilde_Brume (niv. 6) | 60 | 10/10 · 112 · 6 | 10/10 · 80 · 7 | 10/10 · 90 · 10 |
| Roland_Acier (niv. 3) | 60 | 10/10 · 114 · 7 | 10/10 · 80 · 11 | 10/10 · 100 · 10 |
| Edwige_Cendre (niv. 5) | 40 | 10/10 · 77 · 7 | 10/10 · 60 · 6 | 10/10 · 51 · 6 |
| Hildegarde_Roc (niv. 8) | 50 | 10/10 · 30 · 14 | 10/10 · 80 · 8 | 10/10 · 100 · 8 |
| Odile_Marne (niv. 3) | 55 | 10/10 · 81 · 7 | 10/10 · 64 · 6 | 10/10 · 95 · 5 |
| Thibault_Rivage (niv. 4) | 53 | 10/10 · 110 · 11 | 10/10 · 80 · 11 | 10/10 · 58 · 19 |
| Aelis_Vent (niv. 3) | 55 | 10/10 · 90 · 6 | 10/10 · 50 · 6 | 10/10 · 67 · 9 |
| Corentin_Lac (niv. 5) | 60 | 10/10 · 98 · 17 | 10/10 · 64 · 18 | 10/10 · 95 · 19 |
| **Total** | | **100 %** | **100 %** | **100 %** |

###### Faux joueurs, robots « rush »

| Scénario | Points | sword (victoires · PV · s) | archer (victoires · PV · s) | mage (victoires · PV · s) |
|---|---|---|---|---|
| Gaspard_Fer (niv. 2) | 55 | 10/10 · 130 · 6 | 10/10 · 80 · 5 | 10/10 · 100 · 6 |
| Ysaure_Lune (niv. 4) | 50 | 0/10 | 0/10 | 0/10 |
| Bram_Sylve (niv. 4) | 50 | 10/10 · 126 · 7 | 10/10 · 77 · 5 | 10/10 · 97 · 6 |
| Mathilde_Brume (niv. 6) | 60 | 10/10 · 112 · 5 | 10/10 · 69 · 4 | 10/10 · 78 · 5 |
| Roland_Acier (niv. 3) | 60 | 10/10 · 114 · 5 | 10/10 · 60 · 12 | 0/10 |
| Edwige_Cendre (niv. 5) | 40 | 10/10 · 77 · 7 | 10/10 · 35 · 6 | 10/10 · 51 · 6 |
| Hildegarde_Roc (niv. 8) | 50 | 10/10 · 110 · 6 | 0/10 | 0/10 |
| Odile_Marne (niv. 3) | 55 | 10/10 · 93 · 5 | 10/10 · 47 · 4 | 10/10 · 95 · 5 |
| Thibault_Rivage (niv. 4) | 53 | 0/10 | 0/10 | 0/10 |
| Aelis_Vent (niv. 3) | 55 | 10/10 · 90 · 5 | 10/10 · 46 · 4 | 10/10 · 57 · 4 |
| Corentin_Lac (niv. 5) | 60 | 10/10 · 98 · 13 | 10/10 · 67 · 10 | 10/10 · 78 · 12 |
| **Total** | | **82 %** | **73 %** | **64 %** |

##### Ce que dit la mesure
- **Le rush gagne partout** (77 % avec les trois classes ; 82 % / 73 % / 64 % sur les faux joueurs) : les gardiens sont trop lents (50 à 90 contre 115 à 150 pour les héros) et trop faibles pour inquiéter un héros qui fonce. Seuls les boucliers qui barrent un passage l'arrêtent. C'est la première chose à corriger en 4g-2.
- **Les robots « combat » gagnent presque tout** (100 % épéiste et archer, 88 % mage) : à 60 points ou moins, les défenses sont trop faibles. Seule la forteresse (110 points) les met en difficulté.
- **Le mage perd contre les gardiens de mêlée solides** (bouclier dans la porte) : c'est le triangle, mais il est trop dur (affinités ±50 %).
- **Le triangle n'a pas d'effet pour l'épéiste** : le seul gardien de magie est le prêtre, qui n'inflige aucun dégât. L'épéiste n'a donc pas de gardien qu'il bat « grâce » au triangle. À traiter en 4g-2.
- Les raids du robot durent de 3 à 32 s : la limite de 60 s n'est jamais atteinte ; la durée sera décidée en 4g-3.

#### 4g-2 · Réglage des valeurs et test de seuil (validée)
Demandes de l'utilisateur prises en compte : plus d'ennemis et de pièges possibles (coûts réduits), gardiens plus rapides, un **mage blanc** (le prêtre actuel, qui soigne) et un **mage noir** (nouveau).
- [x] **Changement de règle principal : tous les gardiens sont solides.** Un gardien posé dans une porte (une case de large) la barre tant qu'il n'est pas vaincu, comme le bouclier avant. C'est ce qui empêche de « rusher » : le robot qui ignore les gardiens ne passe plus jamais un gardien de porte. Les pièges seuls se contournent toujours en fonçant (rien ne bloque).
- [x] **Mage noir** (`6`, niveau 6) : tire des sorts de magie à 4 cases (15 de dégâts, un tir toutes les 2 s), fragile (30 PV). Fort contre l'archer, faible contre l'épéiste. Son sort est violet. **Mage blanc** : nom du prêtre (`3`, identifiant `priest` inchangé), soigne 2 PV toutes les 2 s dans 3 cases au lieu de 3 : à 3 PV, aucun héros à distance ne pouvait le dépasser.
- [x] **Projectiles** : portent l'affinité du tireur, le triangle s'applique aux sorts comme aux flèches.
- [x] **Coûts réduits d'environ 40 %** pour remplir les châteaux (budgets inchangés) : pointes 6, brasier 9, toile 3, herse 6, lames 9, mine 6, barricade 3 ; soldat 10, archer 12, mage blanc 10, bouclier 12, chef 25, mage noir 16 (**mur 1 point** — 3 avant —, porte fermée 10 inchangée). Un château de niveau 1 (60 points) tient six soldats.
- [x] **Gardiens plus rapides et la vue plus longue** : vision 7 cases (5 avant) ; soldat 110 (90), archer 80 (70), mage blanc 80 (70), bouclier 60 (50), chef 100 (80), mage noir 90 ; héros inchangés (épéiste 115, archer 150, mage 130).
- [x] **Valeurs de combat** : soldat 40 PV (50) et 10 de dégâts (8) ; archer gardien 10 de dégâts (8) et 45 PV ; chef 180 PV (250) et 25 de dégâts (20) ; bouclier 6 de dégâts (5) ; **héros** : épéiste 120 PV (130), archer 95 PV (80), mage 115 PV (100) ; **triangle** +25 % / −20 % (+50 % / −33 %), trop dur pour le mage et l'archer.
- [x] Méthode : recherche automatique (descente par perturbations) d'un jeu de valeurs qui tienne tous les seuils, puis arrondi à la main et contrôle sur d'autres graines (101 à 116 et 301 à 316).
- [x] **Test de seuil** (`tests/sim/balance.test.ts`, 18 tests) : chaque classe 60 à 90 % de victoires sur les châteaux gardés (« meilleur des deux » robots : combat ou rush), 15 points d'écart au plus, chacune a un point fort (plus de 90 %) et un point faible (moins de 60 %), le triangle se voit (épéiste contre archers gardiens, archer contre mages noirs, mage contre le chef), le rush gagne au plus 55 % des châteaux gardés, un gardien de porte arrête toujours le rush
- [x] Scénarios de référence refaits (14, de 45 à 119 points) pour remplir les budgets, avec des gardes de porte ; la forteresse (119 points) reste trop dure pour les robots, c'est voulu (contenu de fin de partie)
- [x] Tests existants mis à jour aux nouvelles valeurs (coûts, dégâts, vision, PV, résultats figés)
- [x] Validation de l'utilisateur (« niveau 6 contre un niveau 6 : je galère » : difficulté jugée bonne)

##### Mesure après réglage, 10 graines par cas, victoires · PV restants · secondes
Points de vie : sword 120, archer 95, mage 100 · 10 graines par cas

###### Robots « combat »

| Scénario | Points | sword (victoires · PV · s) | archer (victoires · PV · s) | mage (victoires · PV · s) |
|---|---|---|---|---|
| Six soldats | 60 | 10/10 · 70 · 7 | 10/10 · 31 · 14 | 10/10 · 88 · 13 |
| Cinq archers | 60 | 0/10 | 10/10 · 25 · 13 | 10/10 · 82 · 9 |
| Quatre mages noirs | 64 | 10/10 · 87 · 6 | 0/10 | 10/10 · 72 · 8 |
| Soldats soignés par des mages blancs | 70 | 10/10 · 50 · 11 | 10/10 · 7 · 21 | 10/10 · 82 · 22 |
| Bouclier dans la porte, soldats et archer derrière | 62 | 10/10 · 47 · 11 | 10/10 · 46 · 16 | 10/10 · 16 · 17 |
| Deux boucliers, archer et mage noir | 62 | 10/10 · 40 · 13 | 10/10 · 25 · 19 | 10/10 · 1 · 21 |
| Le chef garde la porte, deux soldats derrière | 45 | 10/10 · 15 · 11 | 0/10 | 0/10 |
| Pointes et brasiers | 72 | 10/10 · 68 · 6 | 10/10 · 48 · 4 | 10/10 · 53 · 5 |
| Lames et herses | 60 | 10/10 · 74 · 6 | 10/10 · 47 · 4 | 10/10 · 55 · 5 |
| Mines et toiles | 48 | 10/10 · 70 · 6 | 10/10 · 45 · 4 | 10/10 · 25 · 5 |
| Barricades en série et soldats | 53 | 10/10 · 100 · 7 | 10/10 · 95 · 9 | 10/10 · 100 · 8 |
| Château de niveau 1 plein : soldats, pointes, toiles, barricades | 60 | 10/10 · 80 · 8 | 10/10 · 87 · 9 | 10/10 · 88 · 10 |
| Longue marche : quatre salles, un garde par porte et des pointes | 80 | 10/10 · 43 · 14 | 10/10 · 47 · 16 | 10/10 · 76 · 16 |
| Forteresse : bouclier, archer, mages, soldats, pièges | 119 | 0/10 | 3/10 · 1 · 29 | 0/10 |
| **Total** | | **86 %** | **81 %** | **86 %** |

###### Robots « rush » (ignorent les gardiens)

| Scénario | Points | sword (victoires · PV · s) | archer (victoires · PV · s) | mage (victoires · PV · s) |
|---|---|---|---|---|
| Six soldats | 60 | 0/10 | 0/10 | 0/10 |
| Cinq archers | 60 | 0/10 | 0/10 | 0/10 |
| Quatre mages noirs | 64 | 0/10 | 0/10 | 0/10 |
| Soldats soignés par des mages blancs | 70 | 0/10 | 0/10 | 0/10 |
| Bouclier dans la porte, soldats et archer derrière | 62 | 0/10 | 0/10 | 0/10 |
| Deux boucliers, archer et mage noir | 62 | 0/10 | 0/10 | 0/10 |
| Le chef garde la porte, deux soldats derrière | 45 | 0/10 | 0/10 | 0/10 |
| Pointes et brasiers | 72 | 10/10 · 68 · 6 | 10/10 · 48 · 4 | 10/10 · 53 · 5 |
| Lames et herses | 60 | 10/10 · 74 · 6 | 10/10 · 46 · 5 | 10/10 · 55 · 5 |
| Mines et toiles | 48 | 10/10 · 70 · 6 | 10/10 · 20 · 4 | 10/10 · 25 · 5 |
| Barricades en série et soldats | 53 | 0/10 | 10/10 · 95 · 9 | 10/10 · 100 · 14 |
| Château de niveau 1 plein : soldats, pointes, toiles, barricades | 60 | 0/10 | 0/10 | 0/10 |
| Longue marche : quatre salles, un garde par porte et des pointes | 80 | 0/10 | 0/10 | 0/10 |
| Forteresse : bouclier, archer, mages, soldats, pièges | 119 | 0/10 | 0/10 | 0/10 |
| **Total** | | **21 %** | **29 %** | **29 %** |

###### Faux joueurs, robots « combat »

| Scénario | Points | sword (victoires · PV · s) | archer (victoires · PV · s) | mage (victoires · PV · s) |
|---|---|---|---|---|
| Gaspard_Fer (niv. 2) | 33 | 10/10 · 120 · 6 | 10/10 · 95 · 5 | 10/10 · 100 · 6 |
| Ysaure_Lune (niv. 4) | 31 | 10/10 · 69 · 8 | 10/10 · 85 · 12 | 10/10 · 86 · 15 |
| Bram_Sylve (niv. 4) | 30 | 10/10 · 116 · 7 | 10/10 · 95 · 5 | 10/10 · 97 · 6 |
| Mathilde_Brume (niv. 6) | 53 | 10/10 · 89 · 7 | 10/10 · 78 · 9 | 10/10 · 100 · 7 |
| Roland_Acier (niv. 3) | 38 | 0/10 | 10/10 · 95 · 7 | 10/10 · 100 · 8 |
| Edwige_Cendre (niv. 5) | 24 | 10/10 · 67 · 7 | 10/10 · 75 · 6 | 10/10 · 51 · 6 |
| Hildegarde_Roc (niv. 8) | 31 | 10/10 · 45 · 11 | 10/10 · 70 · 6 | 10/10 · 80 · 16 |
| Odile_Marne (niv. 3) | 34 | 10/10 · 83 · 6 | 10/10 · 75 · 6 | 10/10 · 92 · 5 |
| Thibault_Rivage (niv. 4) | 37 | 10/10 · 96 · 11 | 10/10 · 91 · 12 | 10/10 · 86 · 15 |
| Aelis_Vent (niv. 3) | 34 | 10/10 · 78 · 5 | 10/10 · 64 · 7 | 10/10 · 87 · 5 |
| Corentin_Lac (niv. 5) | 38 | 10/10 · 86 · 17 | 10/10 · 75 · 17 | 10/10 · 92 · 15 |
| **Total** | | **91 %** | **100 %** | **100 %** |

###### Faux joueurs, robots « rush »

| Scénario | Points | sword (victoires · PV · s) | archer (victoires · PV · s) | mage (victoires · PV · s) |
|---|---|---|---|---|
| Gaspard_Fer (niv. 2) | 33 | 10/10 · 120 · 6 | 10/10 · 95 · 5 | 10/10 · 100 · 6 |
| Ysaure_Lune (niv. 4) | 31 | 0/10 | 0/10 | 0/10 |
| Bram_Sylve (niv. 4) | 30 | 10/10 · 116 · 7 | 10/10 · 92 · 5 | 10/10 · 97 · 6 |
| Mathilde_Brume (niv. 6) | 53 | 0/10 | 0/10 | 0/10 |
| Roland_Acier (niv. 3) | 38 | 0/10 | 0/10 | 0/10 |
| Edwige_Cendre (niv. 5) | 24 | 10/10 · 67 · 7 | 10/10 · 50 · 6 | 10/10 · 51 · 6 |
| Hildegarde_Roc (niv. 8) | 31 | 0/10 | 0/10 | 0/10 |
| Odile_Marne (niv. 3) | 34 | 10/10 · 83 · 5 | 10/10 · 60 · 4 | 10/10 · 92 · 5 |
| Thibault_Rivage (niv. 4) | 37 | 0/10 | 0/10 | 0/10 |
| Aelis_Vent (niv. 3) | 34 | 0/10 | 0/10 | 0/10 |
| Corentin_Lac (niv. 5) | 38 | 0/10 | 0/10 | 0/10 |
| **Total** | | **36 %** | **36 %** | **36 %** |

##### Ce que dit la mesure après réglage
- Sur les châteaux gardés : épéiste **82 %**, archer **73 %**, mage **82 %** (écart de 9 points) ; le rush gagne **0 %, 9 %, 9 %** (contre 73 % avant).
- Le triangle est net : l'épéiste perd contre cinq archers gardiens (0 %) et bat les mages noirs, l'archer perd contre les mages noirs (0 %) et bat les archers gardiens, le mage perd contre le chef (0 %) et bat les archers.
- Les châteaux de test (niveaux 2 à 8, plus petits) restent faciles pour les robots (91 à 100 %) : ils sont peu remplis. À la main, un château au budget plein est nettement plus dur.

##### À essayer avec l'interface
- Piller **Mathilde_Brume** (niveau 6, mage noir dans le deuxième couloir) avec chaque héros : le sort violet, le triangle.
- Les gardiens de porte : aucun passage tant qu'ils vivent ; les gardiens rapides te poursuivent de près.
- L'éditeur : « Mage noir » (niveau 6) et « Mage blanc » ; remplir un château de niveau 1 de soldats (six pour 60 points).
- Dire si un héros paraît trop faible ou trop fort : les robots jouent correctement, pas comme un expert.

##### Ajouts après la première livraison de 4g-2
- [x] **Mur à 1 point** (3 avant), demandé par l'utilisateur : soixante murs remplissent maintenant un budget de 60. La porte fermée reste à 10 points.
- [x] **Donjon très dur de test : `Gontran_Forteresse`** (niveau 6, 119 points : bouclier derrière la porte, archer, mage noir, mage blanc, soldats, pointes, brasier, mine). Les robots le battent au plus 35 % du temps, le robot de preuve jamais ; il est publié sans preuve (`hard` dans `seed-data.ts`). `npm run seed` l'ajoute à ta base sans toucher à ton compte.
- [x] **Défaut corrigé** : les scénarios plaçaient des gardes **sur** les portes, ce que l'éditeur et le serveur refusent (rien ne se pose sur une porte). Ils sont maintenant juste derrière la porte, ce qui la barre tout autant (le héros ne peut pas se glisser à côté d'un gardien solide dans un passage d'une case). Valeurs réajustées en conséquence : archer gardien 45 PV, mage noir 15 de dégâts et 30 PV, mage 115 PV.
- [x] **Défaut de 4f-3 corrigé** : un château publié de plus de 60 points (tout château de niveau 2 et plus bien rempli) était refusé au moment de le piller, car le raid le revalidait avec le budget du niveau 1. Le raid utilise maintenant `PLAYABLE_LIMITS` (seules les règles de forme comptent ; budget, salles et contenus se vérifient à la publication). Test de non-régression ajouté.
- [x] La liste des adversaires montre jusqu'à 15 châteaux (10 avant), pour voir tous les faux joueurs.
- Mesure après ces ajustements : épéiste 82 %, archer 75 %, mage 82 % sur les châteaux gardés, rush 0 / 9 / 9 %. Triangle : l'épéiste perd contre les archers gardiens, l'archer contre le chef, le mage contre deux boucliers ; chacun bat son contraire (épéiste contre mages noirs, archer et mage contre archers gardiens).

#### 4g-3 · Durée du raid et économie (validée)
Choix de l'utilisateur : durée **fixe de 150 s**, rythme de progression proposé accepté.
- [x] **Durée maximale 150 s** (`RAID_MAX_SECONDS`, `RAID_MAX_TICKS` = 4 500 ticks). Ce n'est pas que le chronomètre : la limite se lit à quatre endroits, tous dérivés de cette constante : la **fin du raid** dans la simulation (`step.ts`, statut `timeout`), la **validation des replays** par le serveur (`replay.ts` : au plus 4 500 entrées, aucun tick au-delà), le **chronomètre du HUD** (`hud.ts`) et la **limite de taille des requêtes** (`BODY_LIMIT` passe de 128 à 320 Ko : un replay maximal, une entrée par tick comme le fait un joystick analogique, pèse environ 235 Ko). Les replays plus courts restent valides. Le délai de 5 min laissé pour terminer un raid suffit.
- [x] **Script de progression** : `simulateProgression` (`progression.ts`, fonction pure) et la commande **`npm run economy`** (options `--win=`, `--fill=`) donnent le nombre de jours pour atteindre chaque niveau selon le rythme (3, 8 ou 15 raids par jour). Hypothèses : 70 % de raids gagnés, trésors pillés remplis à 60 %, châteaux pillés du même niveau, amélioration dès qu'on en a les moyens.
- [x] **Prix de l'Atelier réglés** pour tenir le rythme visé en jeu assidu (niveau 3 en 1 jour, 5 en 3 jours, 8 en 14 jours, 10 en 30 jours) : or 600, 1 000, 3 500, 3 800, 15 000, 22 500, 75 000, 88 000, 170 000 (niveaux 2 à 10) ; matériaux 20, 40, 70, 110, 160, 220, 300, 380, 440 (jamais au-delà du plafond passif du niveau précédent, pour ne pas bloquer sur les matériaux). Ton compte de départ (`seed:reset`) a 20 000 or pour essayer l'amélioration du niveau 5 au niveau 6.
- [x] Tests : durée, simulation (monotone, déterministe, plus de jeu = plus vite, délai maximal, rythme visé), chronomètre 2:30, requêtes de 400 Ko refusées, prix de l'Atelier ; la suite d'équilibrage passe sans changement avec 150 s ; vérifié dans Chrome (chrono 2:30, Atelier à 15 000 or)

##### Jours pour atteindre chaque niveau
Hypothèses : 70 % de raids gagnés, trésors pillés remplis à 60 %, châteaux du même niveau.
| Niveau | Or | Matériaux | occasionnel (3/j) | régulier (8/j) | assidu (15/j) |
|---|---|---|---|---|---|
| 2 | 600 | 20 | 2 j | 0.9 j | 0.5 j |
| 3 | 1000 | 40 | 6 j | 2 j | 1 j |
| 4 | 3500 | 70 | 11 j | 4 j | 2 j |
| 5 | 3800 | 110 | 16 j | 6 j | 3 j |
| 6 | 15000 | 160 | 26 j | 10 j | 5 j |
| 7 | 22500 | 220 | 41 j | 15 j | 8 j |
| 8 | 75000 | 300 | 71 j | 27 j | 14 j |
| 9 | 88000 | 380 | 106 j | 40 j | 21 j |
| 10 | 170000 | 440 | 151 j | 57 j | 30 j |

- Les prix en or des niveaux élevés sont grands parce que les trésors le sont (15 000 au niveau 9) ; le réel dépendra des joueurs (nombre de châteaux, trésors déjà pillés) : à revoir avec de vrais joueurs.
- [x] Validation de l'utilisateur

#### Bilan de l'étape 4 face au critère du GDD (« aucune classe ne domine »)
Après 4g-3 : épéiste 82 %, archer 75 %, mage 82 % de victoires sur les châteaux gardés (écart 7 points, seuil 15), le rush 0 / 9 / 9 %, un test de seuil (`balance.test.ts`) protège ces valeurs. Étape 4 terminée le 13/12/2026, à la validation de 4g-3.
