# 04 · Contenu du MVP

Statut : En cours (plan validé, 4a faite et à valider)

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

### 4a · Fondations (faite, à valider)

- [x] Replay en version 2 : héros annoncé et compétence dans les entrées (enregistrée, pas encore utilisée, écrite seulement si non nulle) ; les replays v1 restent acceptés et valent l'épéiste
- [x] Définitions des héros pilotées par des données (`packages/sim/src/content.ts`) ; le héros actuel devient l'épéiste (`sword`), mêmes valeurs : **les valeurs figées du test de déterminisme sont identiques**, donc aucun raid existant ne change
- [x] Serveur : le héros est fixé au lancement du raid (colonne `hero`, migration `add-raid-hero`), renvoyé au client, et le replay doit l'annoncer (400 sinon)
- [x] Robot joueur déterministe `playBot` (`packages/sim/src/bot.ts`) : suit le chemin le moins coûteux vers le trésor, détruit les barricades en travers, ignore le rythme des pièges
- [x] Comptes de test : `npm run seed` ajoute ou rafraîchit les 6 faux joueurs sans toucher au reste ; `npm run seed:reset` sauvegarde la base puis la remet à zéro avec OverAngelix sans château (mot de passe conservé)
- [x] Tests : déterminisme inchangé, replays v1 et v2, compétence, robot (200 graines), données et script de seed (remise à zéro, sauvegarde, idempotence)
- [x] Base de développement remise à zéro avec les faux comptes (sauvegarde de l'ancienne dans `server/data/`, ignorée par git)
- [ ] Validation de l'utilisateur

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

### 4b · Héros
Épéiste, archer, mage, chacun avec une attaque et 3 compétences à temps de recharge ; choix du héros dans le menu ; boutons tactiles et touches 1-2-3.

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
