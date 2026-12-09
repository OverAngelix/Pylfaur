# 04 · Contenu du MVP

Statut : En cours (plan validé, 4a en cours)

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

### 4a · Fondations (en cours)

- [ ] Replay en version 2 : héros choisi et compétence dans les entrées (la compétence est enregistrée, pas encore utilisée) ; les replays v1 restent acceptés
- [ ] Définitions des héros pilotées par des données (`content.ts`) ; le héros actuel devient l'épéiste, mêmes valeurs : les raids existants donnent exactement les mêmes résultats
- [ ] Serveur : le héros est fixé au lancement du raid et le replay doit l'annoncer (refus sinon)
- [ ] Un robot joueur déterministe (`packages/sim`) qui gagne un château : sert aux comptes de test et plus tard à l'équilibrage
- [ ] Script de comptes de test : `npm run seed` (ajoute ou rafraîchit les faux comptes), `npm run seed:reset` (sauvegarde puis remet la base à zéro avec OverAngelix sans château)
- [ ] Tests : déterminisme inchangé (valeurs figées identiques), replays croisés, robot, script
- [ ] Base de développement remise à zéro avec les faux comptes
- [ ] Validation de l'utilisateur

Ajustement par rapport au plan présenté : le système d'entités (gardiens, projectiles) n'est pas créé en 4a. Il sera conçu en 4d avec son premier vrai besoin, plutôt que deviné maintenant. Le format de château ne change pas non plus en 4a (4c puis 4e).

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
