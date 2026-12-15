# CLAUDE.md

Ce fichier guide Claude Code (claude.ai/code) pour travailler dans ce dépôt.

## Projet

Pylfaur : jeu gratuit en 3D, dans le navigateur (ordinateur et mobile). Chaque joueur conçoit un château piégé, puis pille ceux des autres lors de raids courts (2 à 3 minutes). Jeu **asynchrone** : le défenseur est hors ligne pendant le raid, le client joue contre un instantané du plan et le serveur **rejoue le raid** pour valider score et butin.

Référence complète : [docs/Projet Pylfaur - GDD et choix de stack.md](docs/Projet%20Pylfaur%20-%20GDD%20et%20choix%20de%20stack.md) (GDD, stack, risques, feuille de route en 6 étapes). En cas de doute sur une règle de jeu, le GDD fait foi ; si on s'en écarte, le dire et mettre le GDD ou [docs/avancement/](docs/avancement/README.md) à jour.

## Façon de travailler (à respecter)

- **Toujours répondre et écrire en français** (messages, commentaires, docs, commits).
- **Par étapes, avec validation.** Avant chaque nouvelle étape : présenter un **plan** (ce qui sera fait, fichiers prévus, comment ce sera testé, points ouverts) et **attendre la validation** de l'utilisateur. Pas de code d'une étape non validée. Le découpage doit rester lisible en relecture ; si l'utilisateur dit que c'est trop court ou trop long, adapter la taille des étapes.
- **Fin d'étape** : dire ce qui a été fait, expliquer les fichiers et fonctionnalités importants, et **comment le tester** (commande, URL, scénario) quand c'est testable.
- **Commits** : on peut commiter en avance, au fil de l'étape, avec `/commit` (voir plus bas). Ne jamais pousser sans demande explicite.
- **Suivi** : tenir [docs/avancement/](docs/avancement/README.md) à jour au fur et à mesure (cases `[x]` / `[~]` / `[ ]`, statut dans le tableau). Un fichier par étape, créé quand son plan est validé.
- **Direction artistique retenue : béton futuriste** (style `e` : brutalisme, métal, lueurs rouges, contour encré, rien qui flotte), visible dans le lecteur `/model` ([docs/modeles.md](docs/modeles.md)). Le château (murs, sol, coffre, barricades, pièges) est dessiné avec ces modèles dans le raid, le replay et l'éditeur ; les trois héros, assemblés à partir des packs CC0 de Quaternius (hors du dépôt, `engine/vendor/` ; scripts `engine/tools/models/quaternius.py` et `hero_*.py`), sont animés dans le raid et le replay (`scene/hero-models.ts`, `scene/hero-view.ts` : clips calés sur l'état de la simulation). Les six gardiens (`guardians.py` : visage caché, couleurs aplaties sur les sommets, contour encré, couleur de leur affinité) sont animés de même (`scene/guardian-view.ts`) ; formes simples et cylindre servent de secours. Dans l'éditeur, vu de dessus, pièges, gardiens et départ sont des jetons (`scene/tokens.ts` : l'icône de l'outil, en rouge pour les pièges et en violet pour les gardiens ; la tête du héros, rendue par `npm run tokens`, sur le départ) ; en 3D, les modèles les remplacent, sans cercle au sol. L'éditeur a aussi une vue 3D inclinée (bouton « 3D », `editor/view.ts`) : mêmes modèles que le jeu, murs baissés, clic droit pour tourner la caméra. Modèles et animations sont fabriqués par nos scripts (`engine/tools/models/`), pas d'assets achetés ni Synty. Garder le chargement de modèles remplaçable (un identifiant → un fichier).

## Stack et architecture cible

TypeScript partout. Monorepo npm (workspaces) :

| Dossier | Rôle |
| --- | --- |
| `packages/sim/` | Simulation déterministe **partagée** client et serveur : règles, entités, pièges, validation d'un plan, rejeu d'un raid. Aucune dépendance au rendu, au DOM, à Node ni à Vue. Point d'entrée : `createRaid` / `step` (en direct), `runRaid` (rejeu complet, côté serveur), `createReplayPlayer` (rejeu tick par tick, pour regarder un raid), `createInputRecorder` (client), `validateCastle` (plan d'un château, éditeur et serveur), `economy.ts` (butin, trophées, bouclier, quotas, revenu passif du trésor : fonctions pures, valeurs dans `config.ts`), `levels.ts` (dix niveaux de château : salles, budget, plafond du trésor, prix d'amélioration en or + bois + pierre, contenus débloqués ; `limitsForLevel` pour `validateCastle`), `workshop.ts` (l'Atelier, étape 4g : mine en grilles de plus en plus profondes que des mineurs creusent seuls, clairière de bûcherons, entrepôt qui plafonne les gains hors ligne, prix des travailleurs et de la descente en or ; tout est calculé à la lecture depuis le dernier instant compté, en entiers), `content.ts` (trois héros et leurs compétences décrits par des données), `playBot` (robot joueur déterministe : preuves des comptes de test), `bots.ts` (robots d'équilibrage par classe, styles « combat » et « rush ») et `balance.ts` (scénarios de référence et banc d'essai). Replay version 2 : héros annoncé, compétence dans les entrées ; la version 1 reste lue. Plan de château en version 4 : un carré de 2 × 2 salles prédéfinies (`rooms.ts`, huit modèles, pose libre sur tout le sol, murs et portes payants), champs `rooms` + `rows`, six types de pièges (`^ F G H W V X`, voir `TRAPS`) et six gardiens (`1` à `6`, voir `GUARDIANS`, simulés dans `guardians.ts`, géométrie partagée dans `collision.ts`) ; les versions 1 à 3 (grilles libres de 15 × 9) restent valides et jouables telles quelles. Version 5 (modulable, 4f) : `rooms` de 12 cases de salle sur une grille de 4 × 3 (modèle ou `null`), `rows` de 33 × 19, salles d'un seul bloc, nombre limité par `limits.maxRooms` (le niveau). Version 6 (actuelle) : la même grille avec une quatrième rangée (16 cases de salle, 33 × 25) ; l'éditeur la produit et convertit un château en version 5 au chargement (`upgradeCastlePlan`, sans perte) ; les versions 1 à 4 restent lisibles et jouables, mais ne s'éditent plus. Niveaux : de 6 salles et 250 points (niveau 1) à 16 salles et 800 points (niveau 10). |
| `client/` | Three.js (rendu, caméra, entrées clavier/souris/tactile), Vite ; interface en HTML/CSS ; **Vue 3** pour les écrans (`client/src/screens/` : menu, raid, éditeur, replay) ; le HUD du raid reste en DOM natif ; Three.js, la simulation et l'éditeur (`client/src/editor/`, classes simples) restent hors de la réactivité de Vue. |
| `server/` | Node.js + Fastify : API, appariement, **rejeu et validation des raids** (`POST /api/raids/start` puis `/:id/finish` : graine tirée par le serveur, butin, trophées et bouclier réglés dans une transaction ; `/verify` rejoue un raid sans rien régler, le client ne l'appelle plus), replays (`GET /api/raids/:id/replay`, attaquant et défenseur seulement, rejoué avant envoi et effacé après 14 jours), châteaux publiés (`/api/castles`, détail dans [docs/avancement/02-editeur-de-chateau.md](docs/avancement/02-editeur-de-chateau.md)). Base **SQLite** (`node:sqlite`) à partir de l'étape 2b : châteaux, puis comptes et replays. |
| `tests/` | Tous les tests : `tests/sim/`, `tests/server/`, `tests/client/` (voir plus bas). |
| `engine/` | Outils qui fabriquent les fichiers du jeu, hors de l'application : `tools/sounds/` (synthétiseur TypeScript) et `tools/models/` (scripts Python lancés par Blender sans interface). Seuls leurs résultats vont dans `client/public/`. |
| `docs/` | GDD, suivi d'avancement (`docs/avancement/`), modèles de manifestes K3s (`docs/deploy/`). |

Outils retenus (à confirmer dans le plan de l'étape 1) : Vitest pour tous les tests, jsdom pour le client, Playwright seulement si un test de bout en bout devient utile.

## Langue du code

- **Identifiants en anglais** (`hero`, `trap`, `tick`, fichiers, API, noms de tests).
- **Commentaires en français, au strict minimum** : seulement quand le *pourquoi* n'est pas évident. Pas de commentaire qui répète le code.
- Textes d'interface, docs et commits en français.

## Base de données

**SQLite** via `node:sqlite` intégré à Node, un fichier de base créé au premier démarrage avec ses tables par migrations ; en production, fichier sur un volume persistant (PVC K3s). Ça remplace PostgreSQL prévu dans le GDD : même besoin, moins d'infrastructure. La base arrive à l'étape 2b (châteaux publiés) ; le propriétaire d'un château est un compte (étape 3a : pseudo + mot de passe haché `scrypt`, sans e-mail ; jeton de session `Authorization: Bearer` valable 90 jours, stocké haché ; 5 échecs de connexion au maximum puis blocage de 15 min ; horloge injectée dans `buildApp` pour les tests ; étape 4f : niveau du château et matériaux par compte, `POST /api/castle/upgrade`, publication validée avec les limites du niveau ; étape 5h : table `feedback` (retours des joueurs), `POST /api/feedback` (5 par jour et par compte), routes `/api/admin/feedback` réservées aux pseudos de la variable d'environnement `ADMIN_USERNAMES` (séparés par des virgules, casse ignorée ; vérifié côté serveur sur chaque route, `isAdmin` et `pendingFeedback` dans le profil de l'admin seulement) ; étape 4g : table `workshops` par compte, `POST /api/workshop/hire`, `/descend` et `/warehouse`, bois et pierre dans le profil, ancienne colonne `accounts.materials` abandonnée). Fichier `server/data/pylfaur.db` (variable `DB_PATH` pour le changer) ignoré par git, base en mémoire dans les tests. Évolutions du schéma : ajouter une migration à la fin de `server/src/db.ts`, jamais modifier une migration existante. Chaque migration a un nom, affiché au démarrage du serveur avec la version du schéma.

## Règles techniques non négociables

- **Déterminisme de `packages/sim`** : pas de pas de temps variable (pas fixe), pas de `Math.random()` (générateur à graine), pas de `Date.now()` / `performance.now()`, pas d'itération dépendant de l'ordre d'objets non maîtrisé, calculs en entiers ou virgule fixe pour tout ce qui influe sur le résultat. Le rendu peut interpoler en flottants, la simulation non.
- **Séparation simulation / rendu** : le client lit l'état de la simulation pour dessiner, jamais l'inverse. L'état de la simulation ne passe pas par la réactivité de Vue.
- **Le serveur ne fait pas confiance au client** : il reçoit graine + entrées, rejoue avec le même code `packages/sim`, plafonne le butin, limite les raids par jour. Toute règle de jeu vit dans `packages/sim`, jamais dupliquée dans le client ou le serveur.
- **Mobile dès le départ** : toute fonctionnalité d'interaction est pensée tactile (joystick virtuel, glisser-déposer, pincement), pas seulement clavier/souris.
- **Données de château versionnées** (champ de version dans le format), pour pouvoir migrer.
- **Originalité** : noms, héros, monstres, univers et visuels originaux ; ne rien copier de The Mighty Quest for Epic Loot ni de son contenu.

## Tests

- Tous dans `/tests`, un sous-dossier par paquet : `tests/sim/`, `tests/server/`, `tests/client/`. Nommage `*.test.ts`.
- Le code livré doit avoir ses tests, **backend comme frontend** : logique du client (entrées, caméra, conversion état → scène, éditeur) testée sans navigateur autant que possible ; rendu Three.js vérifié par des tests sur la scène construite, pas sur des pixels.
- Tests clés à toujours garder verts : **replays croisés** (même graine + mêmes entrées → même résultat côté client et côté serveur) et déterminisme de la simulation.
- Avant de dire qu'une étape est terminée : lancer toute la suite et le type-check, et le dire honnêtement s'il reste un échec.

## Commandes

Environnement : Node 24, npm 11. Tout se lance depuis la racine :

```bash
npm install            # une seule fois, installe les 3 paquets (workspaces)
npm run dev            # serveur (http://localhost:3100) + client Vite (http://localhost:5190, ouvert au réseau local)
npm test               # Vitest, tous les tests de /tests (sim, server, client)
npm run test:watch     # idem en continu
npm run typecheck      # vue-tsc sur chaque paquet et sur /tests (TypeScript 6 : vue-tsc ne supporte pas la version 7)
npm run build          # build du client (dist/)
npm run seed           # faux joueurs avec leur château (ajoute ou rafraîchit, ne touche pas au reste de la base)
npm run seed:reset     # sauvegarde la base, la remet à zéro : compte OverAngelix niveau 5 avec un château neuf en version 6 + faux joueurs (niveaux de 1 à 10)
npm run economy        # jours pour atteindre chaque niveau selon le rythme de jeu (--win=, --fill=) : tableau Markdown pour le suivi
npm run sounds         # fabrique les fichiers son manquants (client/public/sounds/), voir docs/sons.md
npm run models         # fabrique les modèles 3D manquants (client/public/models/, Blender requis), voir docs/modeles.md
npm run tokens         # fabrique les jetons de l'éditeur manquants (têtes des gardiens et des héros, client/public/tokens/, Blender requis)
npm run backdrop       # fabrique les images du décor des menus (client/public/backdrop/, Blender requis), voir docs/modeles.md
npm run portraits      # fabrique les portraits des héros (client/public/portraits/, Blender requis), voir docs/modeles.md
npm run balance        # taux de victoire des robots de chaque classe (--seeds=N, --testers) : tableaux Markdown pour le suivi
```

- Test sur téléphone : `npm run dev`, puis ouvrir l'adresse « Network » affichée par Vite (`http://<IP>:5190`), le téléphone sur le même Wi-Fi. Le serveur n'a pas besoin d'être joignable directement : Vite relaie `/api`.
- Modèles 3D : fichiers GLB de `client/public/models/`, table `client/src/models/model-catalog.ts` ; lecteur `/model` et `/model/<identifiant>` (sans compte, chargé à part du jeu par `main.ts`). Détail dans [docs/modeles.md](docs/modeles.md).
- Sons : fichiers remplaçables de `client/public/sounds/`, table `client/src/audio/sound-manifest.ts`, déclenchés par les événements de `client/src/game/raid-events.ts` (comparaison de deux états, la simulation n'émet rien) ; menus et éditeur : `client/src/audio/ui-sounds.ts` ; musique en boucle hors raid et replay (`SoundPlayer.setMusic`) ; détail dans [docs/sons.md](docs/sons.md).
- Effets visuels : `client/src/scene/effects.ts`, mêmes événements que le son ; à appeler après `updateRoomScene` ; rien de fort avec « Animations réduites ». Particules groupées dans `scene/particles.ts`, projectiles dans `scene/projectiles.ts`, formes des compétences dans `scene/skill-effects.ts` ; page `/model/effets` pour les voir un par un (détail dans [docs/modeles.md](docs/modeles.md)).
- Réglages du joueur (`client/src/settings.ts`) : `showFps` (vrai par défaut), `reduceMotion` (faux), `backdrop3d` (« Décor animé » : coupe seulement l'animation du décor) et `vibration` (vrais), `musicVolume` et `sfxVolume` (0 à 100, 80 par défaut ; curseurs `VolumeSliders.vue`, aussi accessibles par le haut-parleur en raid, replay et éditeur) ; l'écran Réglages (engrenage du menu) appelle `SettingsStore.set` via `use-settings.ts`. Pas de réglage par l'URL.
- Atelier (étape 4g, détail dans [docs/avancement/07-mine-et-clairiere.md](docs/avancement/07-mine-et-clairiere.md)) : deux ressources, **bois** (clairière) et **pierre** (mine), produites sans clic par des bûcherons et des mineurs achetés avec de l'or (nombre maximal selon le niveau du château) ; une grille de mine finie fait attendre les mineurs jusqu'à ce qu'on paie la descente en or ; l'entrepôt plafonne chaque ressource et s'agrandit contre de l'or ; les raids ne rapportent que peu de bois et de pierre (l'or reste le nerf de la guerre). `npm run economy` simule aussi ces achats. L'écran Atelier (`WorkshopScreen`, sans animation : les cartes 2D essayées en 4g-2 ont été retirées) liste mineurs, bûcherons, profondeur de la mine et entrepôt avec leurs boutons d'achat, deux colonnes sur ordinateur (Atelier à gauche, château à droite). Le client rejoue la production avec le code de `packages/sim` (`workshop-live.ts`, horloge recalée sur celle du serveur), si bien que les compteurs montrent exactement ce que le serveur compte ; `workshop-visit.ts` annonce « depuis ta dernière visite ». Sons : `hire`, `descend`, `warehouse`.
- Retours des joueurs (étape 5h, détail dans [docs/avancement/05-beta-fermee.md](docs/avancement/05-beta-fermee.md)) : bouton « Donner mon avis » du menu (`components/FeedbackModal.vue` : catégorie, message de 10 à 1 000 caractères, infos techniques toujours jointes sans rien afficher (ni case à cocher, ni écran d'origine), `feedback-context.ts`) ; l'admin a un bouton « Retours des joueurs » (`screens/AdminScreen.vue` : filtres, valider, supprimer avec 3 secondes pour annuler, messages toujours en texte brut). En local : `ADMIN_USERNAMES=OverAngelix npm run dev` ; en production, la valeur se règle dans le manifeste du serveur sur le VPS (`docs/deploy/pylfaur-server/deployment.yaml`).
- Tutoriel d'accueil : `components/TutorialModal.vue`, ouvert une fois par compte (`tutorialSeen` dans le profil), rouvert par le « ? » du menu ; ses chiffres viennent de la simulation.
- Écrans : `App.vue` affiche d'abord `AuthScreen` (compte obligatoire : connexion ou création, session dans `client/src/session.ts` ; un jeton refusé par le serveur ramène à la connexion), puis navigue entre menu, éditeur, test du château, liste des châteaux, raid sur un château, journal et replay d'un raid (`ReplayScreen` : même scène que le raid, pilotée par `game/replay-viewer.ts` ; vue d'ensemble réservée au défenseur). Publier = gagner son château en test puis « Publier mon château » ; piller = choisir un château d'un autre compte dans la liste (rouge ⚔️ disponible, grisé 🛡️ protégé ou quota atteint ; deux comptes, deux navigateurs ou deux appareils). Le menu affiche niveau, trophées, or, matériaux et état de son château (`GET /api/profile`), ouvre l'Atelier (`WorkshopScreen`, `POST /api/castle/upgrade`) et le journal des raids subis et lancés (`/api/raids/received` et `/sent`, bouton « Revoir », pastille `newRaids` tant que les raids subis n'ont pas été consultés). Le raid utilise une caméra qui suit le héros de près (`scene/camera.ts`) avec un voile sur les bords, pour que le château se découvre en avançant. Tout écran qui crée un rendu WebGL le libère dans `onBeforeUnmount` (`dispose`), sans quoi le navigateur limite le nombre de contextes. Au démarrage, un splash (`components/SplashScreen.vue`, suivi par `boot.ts`) attend le serveur, le profil et le décor ; les écrans changent avec un fondu ; les messages passent par `components/Banner.vue` (erreur, info, succès, avertissement). Les écrans de menu (connexion, menu, héros, liste, journal, réglages, atelier) partagent le thème « citadelle » sombre (`client/src/theme.css`, `menu.css`, `screens.css` : plaques de métal pleines à coins coupés, lueurs rouges, polices Cinzel et Chakra Petch de `client/public/fonts/`), des icônes SVG (`client/src/ui/Icon.vue`) et un décor unique (`components/BackdropLayer.vue`, choisi par `backdrop-mode.ts` : net, flou ou absent) : une image de citadelle rendue par Blender (`npm run backdrop`, `client/public/backdrop/`) et un canevas 2D qui l'anime (`scene/menu-backdrop.ts` : braises, balises, projecteurs, porte) ; l'écran « Mon héros » et le tutoriel montrent les portraits rendus à partir des modèles des héros (`npm run portraits`) ; l'éditeur a son panneau « citadelle » (`editor-panel.css`, pièges et gardiens en sous-menus accordéon, icônes d'outils dans `editor/tool-icons.ts` ; la **main** est l'outil de base, active à l'ouverture, et le panneau se réduit à une barre sur téléphone en portrait) autour d'une grille 3D qui garde son fond sombre ; le raid et le replay reprennent les plaques pleines du même thème (`raid.css`, `replay.css`, HUD en DOM natif avec `ui/icon-dom.ts` pour les icônes ; leurs écrans portent `themed` et le verdict dessine son fond en pseudo-élément pour que l'écu de l'emblème dépasse).
- Dans le navigateur : `?seed=123` rejoue toujours la même graine, `?touch=1` affiche les contrôles tactiles sur ordinateur. Le raid démarre au premier geste (déplacement, attaque ou compétence). Commandes : ZQSD/WASD ou flèches, espace pour attaquer, touches 1 à 3 pour les compétences (ou les boutons à l'écran). Le héros se choisit dans le menu (« Mon héros »).
- Le client appelle l'API en `/api/...` ; Vite la redirige vers le serveur (port 3100). Ports du projet : 3100 (serveur) et 5190 (client, `strictPort`).
- Un paquet seul : `npm run dev -w server`, `npm run dev -w client`. Un seul test : `npx vitest run tests/sim/rng.test.ts`.
- `packages/sim` est consommé en TypeScript source (pas de build) par le client (Vite), le serveur (`tsx`) et les tests (Vitest). Imports relatifs avec l'extension `.ts`.

## Déploiement

Guide : [DEPLOY.md](DEPLOY.md). Deux images (`server/Dockerfile`, `client/Dockerfile`, contexte = racine), construites et poussées par `.github/workflows/deploy.yml` sur `main` ; K3s, Traefik et Keel sur le VPS. Le dépôt est public : les vraies valeurs vivent dans `real-deploiement/`, ignoré par git.

## Conventions de commit

Définies dans [.claude/commands/commit.md](.claude/commands/commit.md) (commande `/commit`) :

- Titre : `<gitmoji> <scope> : <description courte>`, 72 caractères au plus (emoji et scope compris), en français, au présent ou à l'infinitif, sans point final.
- `<gitmoji>` : l'emoji lui-même en tête du titre ; **il porte le type du commit**, il n'y a pas d'autre étiquette (✨ fonctionnalité, 🐛 bug, ♻️ refactor, 📝 documentation, ✅ tests, 🔧 maintenance et configuration ; 🎨, ⚡️, 🔒️, 🗃️, 🚚, 🔥, 🚧 quand ils décrivent mieux).
- `<scope>` : `sim`, `server`, `client` ou `conf` (outillage, configuration racine, `CLAUDE.md`, `.claude/`, `.gitignore`, `docs/`). Deux scopes au plus, séparés par une virgule ; au-delà, scinder le commit.
- Corps : une ligne `- <fichier ou zone> : <changement>` par élément modifié, séparé du titre par une ligne vide.
- Aucune signature ni ligne `Co-Authored-By`.
- Indexer les fichiers explicitement (jamais `git add -A` à l'aveugle), ne pas embarquer de fichier généré ni de secret (`.env`, `node_modules`, `dist`), ne jamais pousser sans demande explicite.
