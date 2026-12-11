# 04 · Contenu du MVP

Statut : En cours (4a validée, 4b faite et à valider)

Critère de passage (GDD) : aucune classe ne domine dans les tests.

## Décisions actées

- **Ordre des sous-étapes** : 4a → 4g tel quel, une validation entre chaque.
- **Héros : triangle épéiste > mage > archer > épéiste** (le GDD parlait de « soutien magique », remplacé par le mage : un soutien ne sert à rien dans un raid solo). Le GDD est mis à jour. Le triangle s'exprime par la composition des châteaux (gardiens et pièges de type mêlée, distance ou magie) ; le détail se fixe en 4d et 4g.
- **Choix du héros depuis le menu**, valable pour tous les prochains raids tant qu'on n'en change pas. Plus tard, chaque héros évoluera et aura ses équipements ; dans le futur monde 3D, on choisira le héros sur la route vers les châteaux ennemis.
- **Compétences : temps de recharge uniquement**, pas de mana.
- **Gardiens : dès qu'ils ont vu le joueur, ils le poursuivent jusqu'à sa mort** (pas d'abandon de la poursuite).
- **Salles** : formes de salle prédéfinies, avec leurs cases d'emplacement pour pièges, gardiens et autres. On ne dessine pas le contour d'une salle. Le joueur place les salles de son château, puis les adapte avec ses pièges et peut ajouter des murs, **à un petit coût** (pour éviter les labyrinthes sans que ce soit gratuit).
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

`OverAngelix` : compte du propriétaire, sans château, 100 trophées, mot de passe inchangé.

Commandes : `npm run seed` (rafraîchit les châteaux des faux joueurs sans toucher à leur progression ni au compte OverAngelix) et `npm run seed:reset` (sauvegarde `castle-raid.db.sauvegarde-<date>`, vide tout, recrée OverAngelix et les faux joueurs). À relancer au fil des sous-étapes pour que les faux châteaux utilisent les nouveaux contenus.

### 4b · Héros (faite, à valider)

- [x] Trois héros décrits par des données (`content.ts`) : épéiste, archer, mage, avec leurs points de vie, leur vitesse, leur attaque et leurs trois compétences à temps de recharge
- [x] Moteur : attaques de mêlée, à distance sur la cible la plus proche (visée automatique) ou en zone ; compétences (tourbillon, garde, charge, roulade, salve, désamorçage, boule de feu, éclair, barrière) ; bonds, invulnérabilité, barrière d'énergie, pièges désarmés ; toutes en entiers
- [x] Une compétence maintenue se relance dès qu'elle est prête ; sans cible, elle ne se recharge pas
- [x] Choix du héros dans le menu (« Mon héros »), enregistré dans le compte (`PUT /api/profile/hero`, colonne `hero`), repris par le serveur à chaque raid ; le replay doit annoncer le héros du raid
- [x] Commandes : touches 1, 2, 3 (rangée de chiffres et pavé numérique) ; barre de trois boutons avec la recharge restante, utilisable au doigt et à la souris ; un appui plus court qu'un tick de simulation est gardé jusqu'à ce qu'il soit vu
- [x] Rendu brut : une couleur par classe, anneau de barrière, éclat de compétence (sur la barricade visée pour la boule de feu), pièges désarmés, garde en bleu clair, barre de vie réglée sur la classe
- [x] Tests : un test par compétence et par héros, déterminisme (mage = anciennes valeurs de base, résultats figés identiques à ceux d'avant), rejeu croisé de 30 raids au hasard par héros, API du choix, cartes du menu, barre de compétences, clavier, rendu, `RaidGame`
- [x] Vérifié dans de vrais navigateurs (ordinateur et téléphone émulé) : choix conservé après rechargement, barres de vie 130 / 80 / 100, recharges affichées, boutons de compétence sans chevauchement avec le joystick et l'attaque, toucher bref pris en compte
- [ ] Validation de l'utilisateur

#### Les trois héros
| | Épéiste | Archer | Mage |
|---|---|---|---|
| Points de vie / vitesse | 130 / 3,5 cases/s | 80 / 4,5 cases/s | 100 / 3,9 cases/s |
| Attaque | Mêlée, toutes les barricades à 1,3 case | 4 cases, la plus proche | 3 cases, la plus proche + zone d'une case |
| Compétence 1 | Tourbillon : 2 dégâts à 1,5 case (5 s) | Roulade : bond de 2 cases, invulnérable 0,5 s (6 s) | Boule de feu : 3 dégâts, zone de 2 cases (7 s) |
| Compétence 2 | Garde : invulnérable 1,5 s (12 s) | Salve : 1 dégât à toutes les barricades à 5 cases (9 s) | Éclair : téléportation de 4 cases (10 s) |
| Compétence 3 | Charge : fonce de 3 cases (8 s) | Désamorçage : pièges à 3 cases coupés 3 s (14 s) | Barrière : absorbe 30 dégâts pendant 5 s (15 s) |

Le triangle archer > épéiste > mage > archer est affiché sur les cartes mais **n'a pas encore d'effet** : il faut des gardiens de types différents (4d), puis le réglage (4g).

#### Choix faits dans cette sous-étape
- **Valeurs figées modifiées pour l'épéiste** (130 PV, vitesse 115) : les anciens résultats figés ne s'appliquent plus à lui. Le **mage a gardé les valeurs de base du prototype** (100 PV, vitesse 130) et reproduit **exactement** les anciens résultats figés : c'est la preuve que la mécanique commune n'a pas changé.
- Le regard (direction du dernier déplacement) sert aux bonds et à l'éclair ; il part vers la droite au début du raid.
- L'éclair s'arrête contre un mur ou une barricade et passe par-dessus les pièges sans les déclencher.
- Un héros ne peut pas être changé en cours de raid : le serveur fige celui du lancement.
- Le test de son propre château et la démo se jouent avec le héros choisi ; la preuve de publication reste valable avec n'importe quel héros.

### 4c · Pièges
6 pièges (dégâts de zone, ralentissement, blocage, mur mobile…), palette de l'éditeur, coûts.

### 4d · Gardiens
5 gardiens (mêlée, distance, soigneur, bloqueur, mini-boss), poursuite jusqu'à la mort, système d'entités.

### 4e · Salles
8 formes de salle prédéfinies avec emplacements, éditeur par salle, murs payants.

### 4f · Niveaux et ressources
10 niveaux de château, matériaux, écran d'amélioration (boutons du menu).

### 4g · Équilibrage
Robots par classe, taux de victoire, réglage des valeurs, fontaines de soin ; test de seuil sur l'écart entre classes.
