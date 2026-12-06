# 01 · Prototype du raid

Statut : En cours (1a terminée ; plan de 1b à valider)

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

- [ ] Générateur aléatoire à graine
- [ ] Pas de temps fixe, calculs en entiers (virgule fixe)
- [ ] Salle en grille, héros (déplacement, attaque), piège (zone de dégâts), chrono
- [ ] Victoire / défaite, rejeu à partir de la graine et des entrées, empreinte d'état
- [ ] Tests de déterminisme

### 1c · Vérification serveur

- [ ] `POST /api/raids/verify` : rejoue le raid avec `packages/sim`, renvoie le verdict
- [ ] Tests de replays croisés (client = serveur)

### 1d · Client

- [ ] Scène Three.js en formes primitives, caméra fixe
- [ ] Entrées clavier et joystick tactile
- [ ] Boucle à pas fixe avec interpolation du rendu
- [ ] Enregistrement des entrées, envoi au serveur, affichage du verdict
- [ ] Tests de la logique d'entrées et de la construction de scène

### 1e · Test sur téléphone

- [ ] Accès par le réseau local, compteur de FPS
- [ ] Checklist de test manuel
- [ ] Verdict de l'utilisateur : fluidité acceptable ?
