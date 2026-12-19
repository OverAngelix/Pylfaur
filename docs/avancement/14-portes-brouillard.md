# Portes cassables et brouillard par salle

Idée du joueur : entre les salles, des portes qu'on casse, et un brouillard qui cache la suite. Deux étapes, la première d'abord.

## Étape 1 · Brouillard par salle (client seulement)

Plan validé par l'utilisateur. Un brouillard très sombre recouvre chaque salle tant que le héros n'y est pas entré ; il se dissipe presque d'un coup (0,15 s) et ne revient pas. Premier essai : bloc noir plein, jugé trop plat ; remplacé par un volume dont la densité dérive.

- [x] `scene/room-fog.ts` : zones déduites de la salle de raid (grille 4, 12 ou 16 cases de salle ; les anciens plans n'ont pas de brouillard), mémoire des salles découvertes avec le tick de la première visite
- [x] Règle de révélation : entrer dans une salle, ou poser le pied sur une de ses portes
- [x] `scene/room-fog-view.ts` : un volume par salle (juste plus haut que les murs), shader de bruit animé (opacité de 0,58 aux poches minces à 0,97 aux plus épaisses, réglable par `FOG_DENSITY`), fondu de 0,15 s, retour d'un coup si un replay recule, ni fondu ni mouvement avec « Animations réduites »
- [x] `room-scene.ts` : gardiens, pièges et barricades restent dessinés sous le brouillard (on les devine dans les poches minces) ; trésor, barres de vie, alertes, silhouettes à travers les murs et zone du brasier d'une salle cachée ne sont pas dessinés
- [x] Raid et test du château (même écran) : le brouillard repart à zéro à chaque nouveau raid
- [x] Replay : `ReplayPlayback` note la visite à chaque tick, même ceux sautés par la barre de lecture ; la vue d'ensemble du défenseur montre tout
- [x] Tests : `tests/client/room-fog.test.ts` et `room-fog-view.test.ts`
- [ ] Validation visuelle par l'utilisateur (densité, vitesse de dérive, hauteur du volume, gêne éventuelle de la caméra ; shader non vérifié à l'écran par Claude)

## Étape 2 · Portes cassables (à planifier)

Décisions de l'utilisateur :

- Une porte est toujours là entre deux salles, aux emplacements actuels (au milieu de chaque séparation). Le héros la casse en un coup (1 PV).
- Porte renforcée : 5 points de budget, 5 PV (environ 3 coups).
- Condamner la porte avec un mur : 10 points, comme aujourd'hui.
- Casser une porte n'alerte pas les gardiens.
- La salle derrière une porte cassée se découvre (à brancher sur le brouillard).

À trancher au plan : la porte ferme la ligne de vue des gardiens ; une nouvelle version de plan (7) est nécessaire pour que les anciens raids se rejouent avec des portes ouvertes ; modèle 3D, son, outil d'éditeur, robots d'équilibrage.
