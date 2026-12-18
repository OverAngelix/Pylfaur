# Revue UI/UX n° 1 · ordinateur

Chantier transverse. Première revue de l'interface faite **pour l'ordinateur** (17 décembre 2026) : le mobile viendra plus tard, mais l'interface reste adaptable (responsive). Revue faite en jouant réellement, en nouveau joueur puis avec le compte de test, à 1440×900, 1920×1080, 1440×780, 1280×720 et 900×700.

## Principes retenus

- **Penser comme un jeu vidéo** : une composition posée sur une grille, qui occupe l'écran sans le saturer, pas une page web qui défile.
- **Pas de défilement pour ce qui se joue ou se règle en partie** : héros, compétences, arbre de talents, éditeur, raid. Le défilement reste acceptable pour les listes longues (réglages, journal, liste des châteaux).
- Une fenêtre trop petite pour tout afficher doit faire défiler proprement plutôt que d'écraser ou de chevaucher.
- Les textes parlent de souris et de clavier sur ordinateur (« Clique », « molette »), et gardent la version tactile sur un appareil tactile.

## Constats

Priorité 1 (casse l'expérience) :

- [x] **Les murs cachaient le héros et les gardiens** en raid, surtout dans un couloir (rendre le mur de devant transparent ou baissé, ou afficher la silhouette à travers).
- [x] **Quitter un raid coûtait 10 trophées sans prévenir** : « Retour à la liste » sort en un clic, la pénalité tombe plus tard (« Raid abandonné −10 » dans le journal). Demander confirmation.
- [x] **Menu : la barre du joueur recouvrait le titre** en 1280×720 et 1440×780 (fenêtre de portable avec la barre du navigateur) ; en 720 de haut, l'état du château est coupé.
- [x] **« Mon héros » cassait en hauteur** : « Arbre de talents » et « Changer » hors écran même en 1440×900, titre par-dessus les portraits en défilant, noms coupés (« Tourbillo-n »), compétences listées deux fois. Refait en écran de sélection de héros sans défilement (voir plus bas).
- [x] **Éditeur : « Tester mon château » recouvrait Annuler / Refaire** quand le tiroir des pièges est ouvert ; en 720 de haut, la dernière trappe est cachée.

Priorité 2 :

- [x] **Le raid n'expliquait pas ses commandes** : seules les touches 1, 2, 3 sont visibles ; ZQSD et Espace ne sont qu'en petit, page 2 du tutoriel.
- [x] **Le clavier manquait hors raid** (Échap et Ctrl/Cmd+Z / Y faits ; les raccourcis d'outils de l'éditeur restent à décider) : Échap ne fait pas « retour », l'éditeur n'a ni Ctrl/Cmd+Z ni raccourcis d'outils.
- [x] **Textes tactiles sur ordinateur** : « Touche une salle », « un doigt peint », « pince », vibrations du téléphone.
- [x] **Le compteur FPS était affiché par défaut** (« min 3 · retard ×1 » ressemble à du débogage) : désactivé par défaut.
- [x] **L'écran de défaite n'aidait pas à progresser** : pas de cause de la mort, pas de « Revoir » ; « Le serveur a rejoué le raid : résultat identique » était technique.
- [ ] **Liste des châteaux** : une colonne étroite même en 1920, « 224 pts » ne parle pas à un débutant. Grille sur 2 ou 3 colonnes avec un niveau de difficulté.

Finitions :

- [ ] Points de vie « 120 / 120 » écrits par-dessus les segments de la barre.
- [ ] Menu : icônes du bois et de la pierre peu reconnaissables sans survol ; barre du joueur sans alignement avec la colonne.
- [ ] Arbre de talents : noms des nœuds très petits.
- [ ] En-tête collant des écrans en liste (journal, châteaux) sans fond : le contenu passe dessous en défilant.

À garder : le bouton « Piller un château » domine le menu ; l'Atelier sur deux colonnes avec « Il te manque… » ; le replay ; l'éditeur vu de dessus ; l'arbre de talents.

## Ordre de travail

| Lot | Contenu | Statut |
|---|---|---|
| A | Écran héros, FPS, textes pour ordinateur, menu et éditeur en petite hauteur | Fait (à essayer en jeu) |
| B | Confirmation d'abandon, commandes en raid, Échap et raccourcis, écran de fin | Fait (à essayer en jeu) |
| C | Murs qui masquent l'action | Fait (à essayer en jeu) |
| D | Liste des châteaux avec difficulté | À faire |

## Prochaine étape · lot D, la liste « Piller un château »

À reprendre dans une nouvelle conversation : ce qui suit suffit pour repartir. Rien n'est codé pour ce lot.

**État actuel**
- Écran : `client/src/screens/RaidListScreen.vue`, styles `list-item*` dans `client/src/screens.css`, largeur de colonne `.list-screen > *` (640 px) dans `client/src/theme.css`. Tests : `tests/client/raid-list-screen.test.ts`.
- Données : `GET /api/castles` via `client/src/castles-api.ts` (`CastleSummary` : `id`, `cost` = points de défense, `updatedAt`, `owner { username, trophies, level }`, `loot` = butin estimé, `available`, `reason`, `retryAfterMs`). Tri côté serveur dans `listTargets` (`server/src/raid-store.ts`) : les châteaux attaquables d'abord, puis niveau de château proche du sien, puis trophées proches ; 15 au plus (`MATCH_LIST_SIZE`, `packages/sim/src/config.ts`).
- Une ligne montre : pseudo, trophées, niveau, « Butin : ~600 or », « Défense : 224 pts », ancienneté de publication ; un château fermé (bouclier, quota) est grisé avec sa raison.

**Problèmes constatés**
- Une seule colonne de 640 px, même en 1920 : il faut défiler pour comparer 15 châteaux, ce qui va contre l'idée d'un écran de jeu.
- « 224 pts » ne dit rien à un débutant : rien n'indique si un château est faisable pour lui.
- La raison d'un château grisé est discrète.

**Proposition**
- Une grille de 2 ou 3 colonnes selon la largeur de la fenêtre, cartes plus grandes (pseudo, niveau, trophées, butin, état).
- Un niveau de difficulté en couleur sur chaque carte : « Facile », « Moyen », « Difficile », « Très difficile ». La défense en points passe en infobulle.
- Les châteaux fermés regroupés en bas, grisés, avec leur raison bien lisible.

**Questions à trancher avec l'utilisateur**
1. Comment calculer la difficulté ? Suggestion : comparer la défense du château (`cost`) au budget de défense que le niveau du joueur permet (`limitsForLevel(niveau).budget`, déjà dans `packages/sim/src/levels.ts`), par exemple moins de 50 % = facile, jusqu'à 80 % = moyen, jusqu'à 110 % = difficile, au-delà = très difficile (seuils à ajuster en jouant). Alternative : comparer le niveau du château à celui du joueur.
2. 15 cartes sans défilement ne tiennent que sur grand écran. Pagination, ou léger défilement toléré sur petit écran ? (Les listes longues peuvent défiler, voir les principes.)
3. Filtre ou tri (par butin, par difficulté) en plus ?

**À faire à la fin du lot** : tests du composant (grille, difficulté, châteaux fermés), vérification à 1280×720, 1440×900 et 1920×1080 sans défilement inutile, mise à jour de ce fichier et du `README.md`.

**Reste de la revue après le lot D** : les « finitions » listées plus haut (PV écrits sur la barre de vie, icônes bois et pierre du menu, noms des nœuds de talents trop petits, en-tête collant des listes sans fond) et la décision sur les raccourcis d'outils de l'éditeur.

**Pour essayer l'application avec une base jetable** : `DB_PATH=/tmp/revue.db npm run seed:reset`, puis `DB_PATH=/tmp/revue.db ADMIN_USERNAMES=OverAngelix npm run dev`. Comptes de test : `OverAngelix` (niveau 10, mot de passe `castle-test-1234`) et les faux joueurs de `npm run seed`, même mot de passe. Pour voir le parcours d'un débutant, créer un nouveau compte.

## Lot C · ce qui a été fait

- **Les murs restent pleins** : un premier essai perçait les murs autour du héros ; il a été retiré (l'utilisateur veut voir les murs, `8dfd5d9`).
- **Silhouettes à travers les murs** (`scene/silhouette.ts`, `scene/room-scene.ts`, `game/raid-game.ts`, `game/replay-viewer.ts`) : quand un mur cache le héros, sa silhouette claire est peinte par-dessus le mur ; les gardiens vivants à 3,5 cases ou moins de lui sont montrés de la même façon, en rouge. Les gardiens plus loin ne sont jamais montrés à travers les murs : le château se découvre toujours en avançant. Le cercle d'ombre sous les pieds du héros n'est pas dessiné en silhouette. Deux passes avec un tampon de pochoir (le rendu demande `stencil: true`), pour que les membres cachés derrière le torse du héros ne soient pas peints sur lui.

## Lot B · ce qui a été fait

- **Abandon d'un raid** (`components/ConfirmDialog.vue`, `screens/RaidScreen.vue`, `ui/abandon-note.ts`) : « Retour à la liste » et Échap ouvrent une fenêtre qui met la partie en pause. Sur le château d'un autre, elle dit ce que coûte l'abandon (défaite, trophées perdus, raid décompté du quota) ; pour le test de son château, elle demande seulement de confirmer. « Reprendre » est le choix par défaut. Une fois le verdict affiché, on sort sans rien demander.
- **Échap** (`input/escape.ts`, `navigation.ts`, `App.vue`) : revient au menu depuis la liste, le journal, « Mon héros », les réglages, l'Atelier, les succès et l'administration ; de l'arbre vers « Mon héros » ; du replay vers le journal. Il ferme d'abord la fenêtre ouverte (choix de compétence, remise à zéro de l'arbre, avis, tutoriel). Dans l'éditeur : défait un déplacement de salle, puis quitte l'outil (retour à la main), puis revient au menu.
- **Éditeur** (`screens/EditorScreen.vue`) : Ctrl/Cmd+Z annule, Ctrl/Cmd+Y ou Ctrl/Cmd+Maj+Z refait.
- **Rappel des commandes** (`ui/controls-hint.ts`, `ui/hud.ts`) : avant le premier geste, le raid affiche déplacement, attaque et compétences avec les touches réglées par le joueur (rien sur la position du trésor). Au tactile, on garde la seule consigne.

## Écran de fin · ce qui a été fait

- **Cause de la défaite** (`game/death-cause.ts`) : l'écran dit ce qui a arrêté le héros (« Vaincu par un gardien : Soldat », « Tombé dans un piège : Pointes », « Le temps est écoulé… »), avec un conseil quand le héros est faible contre le gardien. La cause est estimée côté client d'après l'état de la simulation (elle ne retient pas l'auteur des dégâts) : c'est une indication, jamais utilisée pour le résultat.
- **Texte du serveur** : « Le serveur a rejoué le raid : résultat identique » n'est plus affiché ; seul un écart ou une erreur de vérification apparaît.
- **Suites** (`ui/hud.ts`, `App.vue`) : une fois le raid réglé par le serveur, « Revoir » ouvre le replay (retour à la liste ensuite) et, après un échec, « Retenter » lance un nouveau raid sur le même château (compté dans le quota ; s'il est refusé, la liste explique pourquoi). Le replay ouvert depuis cet écran propose lui aussi « Retenter » (en haut à droite, au-dessus de « Retour à la liste ») après un échec. Pas de suites pour le test de son château, qui a déjà « Rejouer ».

## Lot A · ce qui a été fait

- **Écran « Mon héros »** : trois colonnes qui remplissent la fenêtre, sans défilement dès 1280×720. Chaque colonne montre le portrait (qui prend la place restante), le nom, le rôle, les PV, la vitesse, l'expérience, l'attaque, les trois compétences équipées (le nom en gros et le temps de recharge, rien d'autre) et le bouton « Arbre de talents » toujours visibles. Cliquer sur le portrait choisit le héros, dont la carte prend un liseré doré tout autour ; cliquer sur une compétence ouvre le choix (avec les descriptions) ; la description d'une compétence équipée apparaît aussi au survol. En dessous d'environ 900 px de large ou 600 px de haut, l'écran passe en une colonne qui défile (version téléphone, à revoir avec le mobile).
- **FPS** : `showFps` faux par défaut (`client/src/settings.ts`). Les joueurs qui ont déjà enregistré leurs réglages gardent leur choix.
- **Textes** : l'éditeur, l'arbre de talents et les réglages parlent de clic et de molette sur ordinateur ; la version tactile est gardée quand le pointeur principal est tactile (`client/src/input/pointer.ts`). Le réglage « Vibrations » n'est plus proposé sur un appareil sans écran tactile.

- **Menu en fenêtre peu haute** (`client/src/menu.css`) : sur un écran large, la colonne de gauche se resserre quand la hauteur descend sous 840 px (titre plus petit, boutons plus bas), puis passe en deux colonnes de boutons sous 640 px, au lieu de déborder sous la barre du joueur. Vérifié sans chevauchement de 1024×560 à 1920×1080, avec le compte administrateur (le plus de boutons).
- **Éditeur sans défilement** (`client/src/editor-panel.css`, `screens/EditorPanel.vue`) : sur ordinateur (au moins 641 px de haut), le panneau ne défile plus et se tasse selon la hauteur. Les sous-menus Pièges et Gardiens s'ouvrent en palette flottante à gauche du panneau, par-dessus la grille, au lieu d'allonger le panneau. Elle reste ouverte tant qu'on peint avec ses outils (on change de piège ou de gardien d'un clic) ; elle se referme par sa ligne ou en choisissant un outil de base. Sous 641 px de haut (et sur téléphone), l'ancien accordéon qui défile est conservé.

## Captures

Prises le 17 décembre 2026 sur une base de test jetable, non gardées dans le dépôt.

## PV et touche d’attaque

- [x] La fiche « Mon héros » affiche les PV maximum avec les talents achetés.
- [x] Le message avant le premier geste du raid indique la touche d’attaque sur PC.
- [x] Sur PC, une tuile Attaque à côté des compétences indique sa touche et permet d’attaquer à la souris.

## Navigation des réglages

- [x] Une colonne d’icônes à gauche ouvre une catégorie à la fois. Sur téléphone, les mêmes boutons restent accessibles dans une colonne compacte.
