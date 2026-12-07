# 01 · Prototype du raid

Statut : Terminé (validé sur Mac, Windows, simulateur mobile et téléphone, en portrait et en paysage)

Critère de passage (GDD) : résultat identique des deux côtés (client et serveur) et fluidité acceptable sur mobile.

Une salle en formes brutes, un héros, un piège, un chrono ; le client joue un raid et enregistre ses entrées, le serveur le rejoue avec le même code et renvoie le verdict. Chaque sous-étape se valide avant la suivante.

## Sous-étapes

### 1a · Socle technique

- [x] Monorepo npm (workspaces `packages/sim`, `client`, `server`), TypeScript strict
- [x] Vite (client), Fastify (serveur), `tsx` pour le dev serveur
- [x] Vitest pour tout, tests dans `/tests/{sim,server,client}`
- [x] Scripts racine : `dev`, `build`, `test`, `typecheck`
- [x] Un test de fumée par paquet
- [x] Commandes documentées dans `CLAUDE.md`
- [x] Ports 3100 (serveur) et 5190 (client)
- [x] Validation de l'utilisateur

### 1b · Simulation (`packages/sim`)

- [x] Générateur aléatoire à graine (mulberry32)
- [x] Pas de temps fixe (30 ticks/s), calculs en entiers (1 case = 1000 unités)
- [x] Salle décrite en ASCII, héros (déplacement avec collisions, attaque), piège cyclique, barricade, chrono de 60 s
- [x] Victoire / mort / temps écoulé, rejeu à partir de la graine et des entrées, empreinte d'état
- [x] Validation d'un replay venu d'un client (`InvalidReplayError`)
- [x] Tests : déterminisme, raids figés (valeurs d'or), absence d'API non déterministes dans les sources
- [x] Validation de l'utilisateur

### 1c · Vérification serveur

- [x] `POST /api/raids/verify` : rejoue le raid avec `packages/sim`, renvoie `{ result, match }` (`match` compare au résultat annoncé par le client, `null` s'il n'y en a pas)
- [x] 400 sur tout replay ou corps invalide, 413 au-delà de 128 Ko
- [x] Validation de replay durcie dans `sim` (entrées nulles, textes, trop d'entrées)
- [x] Tests de replays croisés : 2 raids scriptés, 200 raids aléatoires, tentatives de triche, cas invalides
- [x] Validation de l'utilisateur

### 1d · Client

- [x] Scène Three.js en formes primitives (murs et sol instanciés), caméra fixe qui cadre la salle en paysage comme en portrait
- [x] Entrées clavier (WASD / ZQSD, flèches, espace) et joystick virtuel plus bouton d'attaque tactiles
- [x] Boucle à pas fixe (30 ticks/s) avec interpolation du rendu ; le raid démarre au premier geste
- [x] Enregistrement des entrées (`RaidSession`), envoi au serveur, verdict avec confirmation « identique des deux côtés »
- [x] Tests : entrées, boucle, session, API, scène, HUD ; 100 raids du vrai code client confirmés par la vraie route serveur
- [x] Vérifié dans Chrome : un raid au clavier, victoire en 3,8 s, serveur « résultat identique », bouton Rejouer
- [x] Vérifié sur un vrai téléphone (relève de 1e)
- [x] Validation de l'utilisateur

### 1e · Test sur téléphone

Côté technique (fait) :

- [x] Compteur de FPS : réglage `showFps` (vrai par défaut, enregistré dans le navigateur, un futur menu le basculera), avec FPS moyens, pire image de la dernière seconde et nombre de retards de la simulation
- [x] Accès par l'adresse « Network » affichée par Vite (le client ouvre `/api` par son proxy, le serveur n'a pas à être joignable directement)
- [x] Accès par l'IP du Mac vérifié : page, proxy `/api`, vérification d'un raid
- [x] Contrôles tactiles essayés en émulation de téléphone portrait : joystick et attaque tenus ensemble, victoire, serveur « identique »
- [x] Gestes du navigateur bloqués (menu contextuel, zoom par pincement), viewport sans zoom, zones sûres
- [x] Test sur le vrai téléphone
- [x] Verdict de l'utilisateur : fluide

#### Checklist du test sur téléphone

Mac et téléphone sur le même Wi-Fi. `npm run dev`, puis ouvrir sur le téléphone l'adresse « Network » affichée par Vite (`http://<IP>:5190`). Si rien ne s'ouvre : autoriser Node dans le pare-feu du Mac (Réglages Système, Réseau, Pare-feu).

- [x] La page s'affiche, la salle est entièrement visible, le compteur de FPS est en haut à gauche
- [x] Le joystick déplace le héros dans toutes les directions, sans dérive au repos
- [x] Le bouton d'attaque fonctionne en même temps que le joystick (barricade détruite en deux coups)
- [x] Le piège orange puis rouge est lisible ; passer dessus enlève 10 points de vie
- [x] Un raid va jusqu'au trésor, le verdict affiche « résultat identique » du serveur
- [x] Rejouer relance un raid ; la rotation de l'écran garde la salle entière
- [x] Pas de zoom ni de défilement involontaire, pas de menu au toucher long
- [x] Fluidité : noter les FPS typiques et le minimum pendant un raid (et si « retard » apparaît)

#### Résultats

| Téléphone / navigateur | FPS typiques | FPS minimum | Retard de simulation | Ressenti |
|------------------------|--------------|-------------|----------------------|----------|
| Mac (navigateur) | 57 à 59 | 57 | non précisé | fluide |
| Téléphone (portrait et paysage) | 59 | 59 | non précisé | fluide |
| Windows, simulateur mobile du navigateur | non mesurés | non mesurés | non précisé | OK |

Critère de passage de l'étape 1 : résultat identique des deux côtés (acquis, voir 1c et 1d) et fluidité acceptable sur mobile (verdict ci-dessus).
