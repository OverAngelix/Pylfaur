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
- [x] **Liste des châteaux** : une colonne étroite même en 1920, « 224 pts » ne parle pas à un débutant. Grille sur 2 ou 3 colonnes ; la difficulté a été écartée (voir le lot D).

Finitions :

- [x] Points de vie « 120 / 120 » écrits par-dessus les segments de la barre : laissé tel quel (décision du 19 décembre).
- [x] Menu : icônes du bois et de la pierre peu reconnaissables sans survol (lot E). Barre du joueur sans alignement avec la colonne : essayé (barre dans la colonne de gauche), refusé et annulé le 19 décembre.
- [x] Arbre de talents : noms des nœuds très petits ; déplacement trop limité une fois zoomé (lot E).
- [x] En-tête collant des écrans en liste (journal, châteaux) sans fond : le contenu passe dessous en défilant.

À garder : le bouton « Piller un château » domine le menu ; l'Atelier sur deux colonnes avec « Il te manque… » ; le replay ; l'éditeur vu de dessus ; l'arbre de talents.

## Ordre de travail

| Lot | Contenu | Statut |
|---|---|---|
| A | Écran héros, FPS, textes pour ordinateur, menu et éditeur en petite hauteur | Validé (19 décembre, à 1280×720 et 1440×780) |
| B | Confirmation d'abandon, commandes en raid, Échap et raccourcis, écran de fin | Validé (19 décembre : rappel des commandes et abandon vus en raid ; écran de fin non rejoué) |
| C | Murs qui masquent l'action | Fait (silhouette derrière un mur pas encore vue en jeu) |
| D | Liste des châteaux en grille (sans niveau de difficulté) | Validé (19 décembre, 1280×720 à 1920×1080 et téléphone) |
| E | Icônes bois et pierre, noms et déplacement de l'arbre de talents | Fait (arbre commité ; icônes à essayer en jeu) |
| F | En-têtes fixes des écrans en liste, retour en haut à gauche | Fait |

## Lot F et refonte du menu

- [x] Le menu reprend la [maquette](../maquettes/menu.html) et la [citadelle Three.js](../modeles.md#décor-des-menus). La porte est centrée au-dessus du titre en portrait. En paysage, les six actions sont à gauche et le trésor en bas à droite.
- [x] La citadelle garde le même cadrage pendant la transition vers les sous-menus. Le décor se floute et l’animation reprend au retour à partir de la dernière image affichée.
- [x] Les ressources sont réunies dans la barre du joueur. Le portrait ouvre « Mes héros », le blason ouvre l’éditeur et les retours des joueurs sont dans la barre des administrateurs.
- [x] L’en-tête opaque reste visible lorsque les listes défilent. Le retour est en haut à gauche, avec la destination de l’écran précédent pour les talents, le choix avant raid, le raid et le replay. La confirmation d’abandon reste active.
- [x] Vérification dans Chromium aux formats téléphone et ordinateur, y compris après rotation et défilement. Les tests de cadrage sont dans `tests/client/citadel.test.ts`.
- [ ] Essai sur téléphone physique et décision sur les raccourcis d’outils de l’éditeur.

**Pour essayer l'application avec une base jetable** : `DB_PATH=/tmp/revue.db npm run seed:reset`, puis `DB_PATH=/tmp/revue.db ADMIN_USERNAMES=OverAngelix npm run dev`. Comptes de test : `OverAngelix` (niveau 10, mot de passe `castle-test-1234`) et les faux joueurs de `npm run seed`, même mot de passe. Pour voir le parcours d'un débutant, créer un nouveau compte.


## Lot E · ce qui a été fait

- **Icônes** (`ui/icons.ts`, `Icon.vue`, `icon-dom.ts`, `scene/tokens.ts`) : le bois est une bûche couchée vue de côté (dessus plein, flanc à demi-ton, bout cerné), la pierre un rocher à trois faces. Une icône peut maintenant avoir des formes à demi-ton (`soft`, même couleur à moitié d'opacité) pour le relief, et les pastilles prennent un brun (bois) et un gris (pierre) au lieu de l'ambre et du vert acide (`theme.css`). Essayés puis écartés : sapin et cube (illisibles), bûches en bout (pile de trois : plus lisible en grand qu'en petit, et proche de la pièce d'or).
- **Noms des nœuds** (`talent-view.ts`, `TalentScreen.vue`) : écrits à taille constante à l'écran (11 à 15 px, plus petits qu'avant à l'échelle de départ mais jamais en dessous de 11 px au zoom) et par niveaux : compétences toujours, clés de voûte dès 0,4 de zoom, notables dès 0,8, petits bonus dès 1,4 ; un nœud choisi montre toujours son nom.
- **Déplacement de l'arbre** (`keepInside`, `treeBounds`) : la limite suit les bords réels de l'arbre (marge de 60 px) au lieu de garder son centre dans l'écran ; zoomé, on atteint chaque bord, dézoomé, l'arbre reste entier.
- Les points de vie du raid restent comme avant (décision du 19 décembre).

## Lot D · ce qui a été fait

- **Pas de niveau de difficulté** (décision du 18 décembre 2026). Comparer la défense du château (`cost`) au budget du joueur ne dit rien : tout le monde remplit son budget, donc `cost` suit le niveau du propriétaire, déjà affiché (« Niv. X »). Une pastille d'écart de niveau serait aussi inutile si, plus tard, on ne peut attaquer que des châteaux de son niveau. Une vraie difficulté serait un taux de réussite mesuré des attaquants par château (serveur), à reprendre quand il y aura assez de raids.
- **Grille de cartes** (`screens/RaidListScreen.vue`, `screens.css`) : 3 colonnes au plus (jusqu'à 1 200 px), 2 vers 800 px, 1 sur téléphone, avec le pseudo, les trophées, le niveau, le butin et l'ancienneté. La défense en points passe en infobulle sur la carte. En dessous de 800 px de haut, les cartes se resserrent.
- **Châteaux fermés regroupés en bas** sous « Indisponibles pour l'instant » (titre seulement s'il y a aussi des châteaux ouverts), grisés, avec leur raison en plus gros (bouclier, quota).
- Mesuré sans défilement à 1440×900 et 1920×1080 avec 12 châteaux ; à 1280×720 un léger défilement reste (751 px de contenu pour 720). Tests : `tests/client/raid-list-screen.test.ts`.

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

## Portée de l’archer et du mage

- [x] « Mon héros » regroupe les PV, la vitesse et la portée d’attaque calculés avec les talents. Le rayon d’impact du mage figure aussi parmi ces statistiques.
- [x] En raid, le repère au sol suit la cible de l’attaque de base. Il disparaît si aucune cible ne peut être atteinte.

## Connexion sur téléphone

- [x] Le formulaire de connexion et d’inscription s’adapte à la zone visible, y compris quand le clavier est ouvert. Sur les fenêtres basses, seul le panneau défile.
- [x] En paysage sur téléphone, le titre est à gauche et le formulaire à droite. Le panneau ne défile que si la hauteur disponible est insuffisante. En inscription, le pseudo occupe sa propre ligne au-dessus des deux champs de mot de passe.
