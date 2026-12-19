# Suivi d'avancement

Une ligne par étape de la feuille de route du [GDD](../Projet%20Pylfaur%20-%20GDD%20et%20choix%20de%20stack.md). Chaque étape a son fichier (créé quand son plan est validé) avec ses sous-tâches : cocher `[x]` quand c'est fait, `[~]` quand c'est en cours, `[ ]` sinon. Mis à jour au fil du développement.

Statuts : À faire · Plan à valider · En cours · À valider (fait, attend la relecture) · Terminé · V2 (reporté).

| # | Étape | Critère de passage (GDD) | Statut | Fichier |
|---|-------|--------------------------|--------|---------|
| 0 | Socle du dépôt (git, CLAUDE.md, suivi, commandes) | Dépôt prêt, conventions écrites | Terminé | (ce fichier) |
| 1 | Prototype du raid | Résultat identique des deux côtés (client / serveur) et fluidité acceptable sur mobile | Terminé | [01-prototype-raid.md](01-prototype-raid.md) |
| 2 | Éditeur de château | Un château publié est jouable par un autre compte | Terminé | [02-editeur-de-chateau.md](02-editeur-de-chateau.md) |
| 3 | Comptes et boucle asynchrone | Deux testeurs s'attaquent mutuellement sans intervention manuelle | Terminé | [03-comptes-et-boucle-asynchrone.md](03-comptes-et-boucle-asynchrone.md) |
| 4 | Contenu du MVP | Aucune classe ne domine dans les tests | Terminé | [04-contenu-du-mvp.md](04-contenu-du-mvp.md) |
| 5 | Bêta fermée communautaire | Une partie complète sans bug bloquant, sur ordinateur et mobile | En cours (5h retours des joueurs et page admin : faite et validée) | [05-beta-fermee.md](05-beta-fermee.md) |
| 6 | Ouverture publique (PWA) | — | À faire (manifest et icônes faits en avance, voir ci-dessous) | — |
| transverse | Direction artistique et modèles 3D | — | En cours (héros validés ; interface « citadelle » : menu, connexion et décor faits, à valider ; gardiens ensuite) | [06-direction-artistique.md](06-direction-artistique.md) |
| transverse | 4g · La mine et la clairière (bois, pierre, mineurs, bûcherons) | Une grille de mine prend des heures ; l'or reste le nerf de la guerre | Terminé (validé par l'utilisateur) | [07-mine-et-clairiere.md](07-mine-et-clairiere.md) |
| transverse | Héros : compétences à emplacements, expérience, arbre de talents | Les 3 héros progressent ; l'arbre débloque compétences et bonus | En cours (étapes 1 à 3 faites, 3c finitions ; archer terminé ; épéiste et mage validés : [10-epeiste.md](10-epeiste.md), [11-mage.md](11-mage.md)) | [08-heros-competences.md](08-heros-competences.md) |
| transverse | Revue UI/UX n° 1 (ordinateur) | Interface pensée comme un jeu : peu de défilement, textes adaptés à la souris et au clavier | Lots A à F faits, menu 3D à essayer sur téléphone | [12-revue-ui-ux-pc.md](12-revue-ui-ux-pc.md) |
| transverse | [Succès et récompenses](13-succes.md) | Récupération manuelle de l’or | À essayer en jeu | [13-succes.md](13-succes.md) |
| transverse | Portes cassables et brouillard par salle | Le château se découvre salle après salle | En cours (étape 1, brouillard : faite, à essayer ; étape 2, portes : plan à écrire) | [14-portes-brouillard.md](14-portes-brouillard.md) |
| bonus | Déploiement sur le VPS | Le jeu répond en HTTPS sur son domaine | À valider (en ligne, à essayer) | [bonus-deploiement.md](bonus-deploiement.md) |
| bonus | Renommage en Pylfaur | Comptes et châteaux retrouvés sur la nouvelle adresse | Terminé | [bonus-renommage.md](bonus-renommage.md) |

## Étape 0 · Socle du dépôt

- [x] `git init` (branche `main`), `.gitignore`
- [x] GDD versionné dans `docs/`
- [x] `CLAUDE.md` (façon de travailler, architecture cible, règles techniques, tests, commits)
- [x] Commande `/commit` (gitmoji, scopes `sim` / `server` / `client` / `conf`)
- [x] Suivi d'avancement (cette page)
- [x] Validation de l'utilisateur

## Chantier transverse · Habillage de l'interface (menus)

En parallèle de l'étape 4, hors feuille de route du GDD. Plans validés par l'utilisateur ; reste à valider les versions faites.

- [x] Décor Three.js de la [citadelle](../modeles.md#décor-des-menus) avec lune, pont, bannières au vent et braises
- [x] Décor net derrière la connexion et le menu, **flou** derrière héros, liste et journal ; absent pendant un raid ou dans l'éditeur (`client/src/backdrop-mode.ts`)
- [x] Menu : titre, carte joueur (avatar, héros, trophées, or, état du château), cases d'action avec « Piller » en case principale
- [x] Responsive : téléphone portrait, paysage peu haut, écran large (décor à gauche, panneau à droite) ; zones sûres, cibles tactiles ≥ 48 px
- [x] Icônes SVG dessinées à la main (`client/src/ui/icons.ts`, composant `Icon.vue`), sans emoji
- [x] Thème partagé (`theme.css`, `menu.css`, `screens.css`) appliqué à la connexion, au menu, aux écrans héros, liste et journal ; raid et éditeur gardent leur style sombre
- [x] Accessibilité : focus clavier visible, `prefers-reduced-motion` (décor figé, animations coupées), sans WebGL le ciel CSS reste
- [x] Tests : scène du décor, caméra, cadrage, cycle de vie du rendu, icônes, choix du décor par écran, écrans adaptés
- [x] Habillage du raid (`client/src/raid.css`) : HUD en parchemin translucide (vie avec alerte sous 30 %, chrono avec alerte aux 10 dernières secondes), tuiles de compétences avec une icône par compétence et balayage de recharge circulaire, joystick et bouton d'attaque redessinés, verdict en carte avec emblème (victoire, défaite, temps écoulé), pastilles de durée, PV, vérification et butin
- [x] Écran Réglages (`SettingsScreen.vue`, engrenage dans la barre du joueur) : afficher les FPS, animations réduites (décor figé, animations coupées via `body.reduce-motion`), décor 3D animé (coupé, le rendu Blender reste visible) ; réglages gardés dans le navigateur (`settings.ts`, `use-settings.ts`)
- [x] Éditeur en parchemin translucide (`client/src/editor.css`, `screens/EditorPanel.vue`) : budget et salles en cartes, outils de base en tuiles à icône, **pièges et gardiens rangés dans deux sous-menus en accordéon** (un seul ouvert, refermé après le choix, la ligne repliée montre l'outil choisi), actions en icônes ; sur petit écran le budget tient sur une ligne et les salles passent après les sous-menus ; la grille 3D garde son fond sombre (scène partagée avec le raid)
- [x] Transitions et chargement : fondu entre les écrans (`<Transition name="screen">` dans `App.vue`), splash screen de démarrage (`components/SplashScreen.vue`, `boot.ts` : serveur, profil et décor attendus, 0,7 s minimum et 8 s maximum, écran d'attente statique dans `index.html`), squelettes et pastille de chargement dans la liste et le journal, bandeaux colorés avec icône (`components/Banner.vue`) pour les erreurs et informations
- [x] Écran Héros : une icône devant chaque compétence
- [ ] Les assets Synty remplaceront les blocs (chaque `build…` du décor est isolé pour ça) ; les emojis restants dans les textes du journal (trophée) viennent de `journal.ts`

## Chantier transverse · Manifest PWA (anticipé de l'étape 6)

- [x] `client/public/manifest.webmanifest` (nom, plein écran, couleurs du thème clair, icônes), `index.html` (lien du manifest, icône, balises iOS)
- [x] Icônes : `icon.svg` (château doré sur ciel) et PNG 192 / 512 / maskable 512 dans `client/public/`
- [x] Test : `tests/client/manifest.test.ts`
- [ ] Service worker (cache hors ligne du client) : volontairement pas fait, à décider avec l'étape 6 (le jeu a besoin du serveur pour tout sauf l'éditeur)

## Décisions actées

- Identité git du dépôt : OverAngelix. Pas de remote ni de push tant que l'utilisateur ne le demande pas.
- Code : identifiants en anglais, commentaires en français et rares, UI / docs / commits en français.
- Base de données : SQLite (`node:sqlite`), volume persistant en production (remplace PostgreSQL du GDD). La base arrive à l'étape 2b (châteaux publiés).
- Pas de commande `/etape` pour l'instant.
- Design brut (formes primitives) dans le jeu tant que le style n'est pas choisi ; les modèles sont fabriqués par nos scripts ([06](06-direction-artistique.md)), à la place des assets Synty. Les écrans de menu ont un thème nocturne avec citadelle en 3D (voir le chantier d'habillage ci-dessus) ; raid et éditeur restent sombres.
- Travail par étapes : plan validé avant chaque étape, compte rendu et mode d'emploi du test à la fin.
- Tests dans `/tests` (`sim`, `server`, `client`).
- Tout en français.
- Étape 2 : éditeur au niveau des cases (les modèles de salle viennent à l'étape 4) ; propriétaire = identifiant anonyme du navigateur jusqu'aux comptes (étape 3) ; SQLite dès 2b ; Vue 3 à partir de 2d.
