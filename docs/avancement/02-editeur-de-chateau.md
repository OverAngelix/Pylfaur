# 02 · Éditeur de château

Statut : En cours (2a à 2d validées, 2e faite : étape 2 prête à être clôturée)

Critère de passage (GDD) : un château publié est jouable par un autre compte. L'éditeur doit se manier au doigt (glisser-déposer, zoom par pincement), avec un budget de défense et une validation par le propriétaire.

## Décisions actées

- **Éditeur au niveau des cases**, pas encore par salles : un château est une grille de cases comme la salle de démonstration, avec murs, éléments, un départ et un trésor. Les modèles de salle arrivent à l'étape 4 avec les assets.
- **Identité anonyme** en attendant les comptes (étape 3) : un identifiant tiré au hasard et conservé dans le navigateur est le « propriétaire » d'un château. Pour jouer avec « un autre compte » : un autre appareil ou un autre profil de navigateur.
- **SQLite dès 2b** (`node:sqlite`, migrations), fichier ignoré par git, base en mémoire dans les tests.
- **Vue 3 à partir de 2d** pour le menu et les panneaux de l'éditeur. Three.js et la simulation restent hors de sa réactivité ; le HUD du raid reste en DOM natif.

## Règles du prototype (réglables dans `packages/sim/src/config.ts`)

- Grille fixe de 15 × 9, contour en murs non modifiable.
- Murs intérieurs gratuits ; piège : 10 points ; barricade : 5 points.
- Budget de défense : 60 points (niveau de château 1 ; les 10 niveaux viendront avec la progression).
- Château valide : un seul départ, un seul trésor, un chemin du départ au trésor (les barricades et les pièges sont franchissables, seuls les murs bloquent), budget respecté.
- Publication : le propriétaire doit réussir son propre château ; le serveur rejoue la preuve (replay de la victoire) sur le plan reçu avant de l'accepter.

## Hors périmètre

Gardiens, 8 modèles de salle, niveaux de château, comptes, boucliers et butin (étapes 3 et 4).

## Sous-étapes

### 2a · Format de château et validation (`packages/sim`)

- [x] Format versionné (`CastlePlan` : version + lignes ASCII, même légende que la salle), coûts, budget, dimensions (`config.ts`)
- [x] Validation qui remonte toutes les erreurs à la fois (pour l'éditeur) : format, version, taille, contour, cases inconnues, départ, trésor, budget, chemin
- [x] Recherche de chemin départ → trésor (4 voisins : seuls les murs bloquent, une jonction en diagonale ne compte pas)
- [x] Conversion d'un château valide en salle jouable ; `emptyCastle()` valide pour démarrer l'édition
- [x] Tests : cas valides et invalides, données quelconques sans plantage, château vide jouable jusqu'à la victoire
- [x] Validation de l'utilisateur

### 2b · Stockage et API des châteaux (`server`)

- [x] SQLite (`node:sqlite`) avec migrations versionnées (`PRAGMA user_version`), table `castles`, fichier créé au premier démarrage (`DB_PATH`, par défaut `server/data/castle-raid.db`, ignoré par git)
- [x] `POST /api/castles` : valide le plan, rejoue la preuve de victoire sur le plan reçu, refuse sinon
- [x] `GET /api/castles/:id`, `GET /api/castles/mine`, `GET /api/castles` (châteaux des autres propriétaires)
- [x] `POST /api/raids/verify` accepte un `castleId`
- [x] Tests (base en mémoire et base fichier) : publication, preuve fausse ou d'un autre plan refusée, plan invalide, propriétaire exclu de sa liste, persistance après redémarrage
- [x] Vérifié sur un vrai serveur avec curl (deux identités)
- [x] Au démarrage, le serveur affiche la base utilisée et l'état des migrations (`Base … : schéma à jour (v1, dernière migration « create-castles »)`, ou la liste des migrations qu'il vient d'appliquer)
- [ ] Validation de l'utilisateur

#### API des châteaux

Identité : en-tête `x-player-id` (16 à 64 caractères `A-Za-z0-9_-`), tiré au hasard par le navigateur. Ce n'est pas une authentification (les comptes viennent à l'étape 3) : il sert à reconnaître le propriétaire.

| Route | Rôle |
|-------|------|
| `POST /api/castles` | Corps `{ plan, proof }`. 201 (créé) ou 200 (remplacé), `{ id, cost, result }` ; 400 si plan invalide (liste d'erreurs), preuve invalide ou qui ne gagne pas ; 413 au-delà de 128 Ko |
| `GET /api/castles/mine` | Mon château (404 si aucun) |
| `GET /api/castles/:id` | Un château : plan, coût, `mine` ; jamais l'identifiant du propriétaire |
| `GET /api/castles` | Les 20 derniers châteaux publiés par d'autres (id, coût, date) |
| `POST /api/raids/verify` | Comme avant, avec `castleId` facultatif pour rejouer sur un château publié |

Règles : un seul château par propriétaire (publier à nouveau le remplace et garde l'identifiant, donc le lien de partage reste valable) ; la preuve est rejouée sur le plan envoyé, une victoire obtenue sur un autre plan ne vaut rien.

### 2c · Éditeur, logique pure (`client`)

- [x] État d'édition (`client/src/editor/castle-editor.ts`) : outils mur, piège, barricade, départ, trésor et gomme (le sol sert de gomme), budget jamais dépassé, validité en direct
- [x] Contour intouchable ; départ et trésor protégés des autres outils, déplacés par leur propre outil
- [x] Annuler / refaire : un geste entier = un pas d'annulation, 100 pas au plus, geste abandonnable sans trace
- [x] Glisser rapide : les cases sautées sont interpolées (Bresenham)
- [x] Vue de dessus (`view.ts`) : zoom borné, déplacement borné, conversion pointeur → case, rotation d'écran ; caméra orthographique alignée dessus (`camera.ts`)
- [x] Gestes (`gestures.ts`) : un doigt peint, deux doigts pincent et déplacent (le second doigt défait ce que le premier avait peint), molette, mode déplacement pour la souris, geste annulé par le système
- [x] Pincement calculé depuis son début (indépendant de l'ordre des événements, sans dérive aux limites de zoom)
- [x] Tests sans navigateur (client : modèle, vue et caméra, gestes)
- [ ] Validation de l'utilisateur

#### Comment l'écran de 2d s'y branchera

Le panneau et le canvas ne feront que relayer : événements pointeur → `EditorGestures.pointerDown/Move/Up/Cancel` (et `wheel`), palette → `editor.setTool`, boutons → `undo` / `redo` / `reset`, `editor.subscribe` et `view.subscribe` pour redessiner, `editor.validation` pour les messages. Les refus (`editor.lastRefusal` : budget, contour, case protégée) servent à prévenir le joueur.

### 2d · Écrans : menu et éditeur tactile (`client`, Vue 3)

- [x] Vue 3 introduit (plugin Vite, tests de composants) ; TypeScript 6 pour `vue-tsc` (non compatible avec la version 7) ; le HUD du raid reste en DOM natif
- [x] Raid extrait de `main.ts` dans `RaidGame` (rendu, entrées, boucle, vérification facultative, nettoyage complet à la fermeture)
- [x] Menu : jouer la démo, éditer mon château, piller un château (grisé jusqu'à 2e)
- [x] Écran d'édition : grille en 3D de dessus, palette des six outils, budget en direct, erreurs de validité et refus de pose en français, annuler / refaire / main / recentrer / tout effacer (annulable)
- [x] Tester mon château : lance un raid sur le plan en cours (non vérifié par le serveur : la vérification se fera à la publication), retour à l'éditeur avec l'état conservé
- [x] Au premier accès à l'éditeur : reprise de mon château publié s'il existe (identifiant anonyme conservé dans le navigateur)
- [x] Tactile : un doigt peint, un second doigt défait le geste du premier et passe en navigation, pincement et déplacement à deux doigts, cibles d'au moins 40 px, panneau sous la grille en portrait, à côté en paysage, bouton Tester toujours visible
- [x] Tests des composants (panneau, menu), des briques (état, pointeurs, scène, identité, API) sous jsdom
- [x] Vérifié dans Chrome : souris (dessin, budget, erreurs, zoom, clic droit, test du château, retours au menu) ; téléphone émulé en portrait et en paysage avec de vrais gestes tactiles
- [ ] Vérifié sur un vrai téléphone (par l'utilisateur)
- [ ] Validation de l'utilisateur

#### Comment tester

`npm run dev`, puis ouvrir l'adresse Vite (ordinateur, ou « Network » sur téléphone) :

1. **Éditer mon château** : choisir un outil, peindre en glissant (un doigt, ou souris). Le budget et les messages se mettent à jour.
2. Poser des pièges jusqu'à 60 points : la pose suivante est refusée avec un message. Couper la salle d'un mur : « Aucun chemin… » et le bouton Tester se grise.
3. Téléphone : deux doigts pour zoomer et déplacer ; poser un second doigt pendant un glissement annule ce que le premier avait peint. Souris : molette (zoom), clic droit ou bouton « Main » (déplacer).
4. **Tester mon château** : jouer son château, puis « Retour à l'éditeur » (rien n'est perdu).

### 2e · Publication et pillage

- [x] Publier : au verdict d'un test **gagné**, bouton « Publier mon château » ; le plan testé part avec le replay de la victoire, le serveur rejoue la preuve sur ce plan et accepte ou refuse avec le motif (premier envoi : « Château publié », ensuite : « mis à jour », même numéro)
- [x] Piller un château : liste des châteaux publiés par d'autres identifiants (défense, âge), le sien n'y figure jamais ; raid sur le plan choisi, vérifié par le serveur sur ce plan (`castleId`) ; « Rejouer » et « Retour à la liste »
- [x] Couche d'API du client (`api.ts`, `castles-api.ts`) : publier, lister, lire, vérifier sur un château ; erreurs en messages clairs
- [x] Test croisé complet : le vrai code du client face à la vraie API, deux identités (dessin, test, publication, liste, lecture, 25 raids confirmés, remplacement, preuve d'un autre plan refusée, plan invalide refusé, résultat falsifié détecté)
- [x] Vérifié dans de vrais navigateurs : Alice (ordinateur) dessine, teste, publie ; Bob (téléphone émulé, autre identité) voit son château dans la liste, le pille, le serveur confirme « résultat identique » ; Alice recharge la page et retrouve son château publié
- [ ] Vérifié par l'utilisateur avec deux appareils (Mac et téléphone, chacun son identité)
- [ ] Validation de l'utilisateur

#### Comment tester avec deux appareils

`npm run dev`, puis ouvrir l'adresse Vite sur le Mac et l'adresse « Network » sur le téléphone. **Chaque appareil a son propre identifiant**, donc c'est bien « un autre compte ».

1. **Mac** : Éditer mon château, poser quelques pièges et barricades, **Tester mon château**, gagner, puis **Publier mon château**.
2. **Téléphone** : Piller un château, choisir le château du Mac, le jouer : le verdict affiche « Le serveur a rejoué le raid : résultat identique ».
3. **Mac** : Piller un château : la liste est vide (on ne pille pas le sien). Changer d'appareil pour voir celui de l'autre.
4. Modifier le château sur le Mac, le tester à nouveau et le republier : le téléphone voit la nouvelle version au prochain « Actualiser ».

Limites assumées à ce stade : pas de comptes (l'identifiant est lié au navigateur : vider ses données du site fait perdre l'accès à son château publié), pas de butin, de bouclier ni de limite quotidienne de raids (étape 3), pas de lien de partage ouvrable directement (le numéro du château existe déjà et le serveur ne change pas).
