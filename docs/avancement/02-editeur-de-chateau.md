# 02 · Éditeur de château

Statut : En cours (2a faite, à valider)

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
- [ ] Validation de l'utilisateur

### 2b · Stockage et API des châteaux (`server`)

- [ ] SQLite (`node:sqlite`) avec migrations, table des châteaux
- [ ] `POST /api/castles` : valide le plan, rejoue la preuve de victoire, refuse sinon
- [ ] `GET /api/castles/:id` et liste des châteaux d'autres propriétaires
- [ ] `POST /api/raids/verify` accepte un `castleId`
- [ ] Tests (base en mémoire) : publication valide, preuve fausse refusée, plan invalide refusé, propriétaire exclu de sa propre liste
- [ ] Validation de l'utilisateur

### 2c · Éditeur, logique pure (`client`)

- [ ] État d'édition, outils (mur, sol, départ, trésor, piège, barricade, gomme), budget en direct
- [ ] Annuler / refaire
- [ ] Conversion pointeur → case (caméra de dessus), glisser pour peindre, pincement pour zoomer, déplacement de la vue
- [ ] Tests sans navigateur
- [ ] Validation de l'utilisateur

### 2d · Écrans : menu et éditeur tactile (`client`, Vue 3)

- [ ] Introduction de Vue 3
- [ ] Menu : jouer la démo, éditer mon château, piller un château
- [ ] Écran d'édition tactile : palette, budget, messages d'invalidité, bouton Tester
- [ ] Tests des composants (jsdom), vérification en navigateur et en émulation tactile
- [ ] Validation de l'utilisateur

### 2e · Publication et pillage

- [ ] Tester son château, publier avec la preuve de victoire
- [ ] Piller le château d'un autre identifiant, avec vérification serveur
- [ ] Test croisé complet : deux identités, un château publié par l'une et pillé par l'autre
- [ ] Vérifié sur téléphone comme « autre compte »
- [ ] Validation de l'utilisateur
