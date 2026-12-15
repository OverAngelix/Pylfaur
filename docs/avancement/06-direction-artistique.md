# Direction artistique et modèles 3D

Demandée par l'utilisateur, en parallèle de la bêta fermée. Remplace la règle « design brut » au fil des lots. Modèles et animations fabriqués par des scripts Blender dans `engine/`, mode d'emploi : [modeles.md](../modeles.md).

## Lot 1 · Lecteur et essai de style (à valider)

- [x] Outils de sons déplacés dans `engine/tools/sounds/`, à côté de `engine/tools/models/`
- [x] Commande `npm run models` (Blender sans interface), fichiers GLB dans `client/public/models/`
- [x] Cinq styles : A figurine, B facettes, C carton découpé, D donjon sombre, E béton futuriste (assorti à l'image de référence donnée par l'utilisateur : personnages à l'encre, futuristes)
- [x] Par style : coin de salle, coffre (avec ouverture), mur, sol, barricade
- [x] Lecteur `/model` et `/model/<identifiant>` : vignettes, vues, animations, poids de chaque modèle
- [x] Tests ; essai dans Chrome sans écran (ordinateur et format téléphone)
- [x] Choix de l'utilisateur : E, le côté futuriste et le coffre avec son ouverture ; les petits blocs flottants sont retirés
- [x] Styles A à D écartés et supprimés à la demande de l'utilisateur
- [x] Quatre nouveaux styles atypiques à la place : A rétro-futur 1979, B carte mère, C vitrail, D kintsugi (coin de salle, coffre avec ouverture, mur, sol, barricade)
- [x] L'utilisateur garde B (carte mère) et E (béton futuriste) ; A, C et D supprimés
- [x] Nouvelle série : A station orbitale, C néon arcade, D vivant et mécanique
- [x] Choix de l'utilisateur : **E seul**, les autres styles (A à D) supprimés

## Lot 2 · Château

### 2a · Modèles (à valider)

- [x] Les sept pièges avec leurs animations (alerte, déclenchement, course de la lame, explosion de la mine)
- [x] Barricade abîmée et case d'entrée ; quelques pièges dans le coin de salle
- [x] Lecteur : objets rangés en « Château » et « Pièges », avec leurs vignettes
- [ ] Relecture par l'utilisateur

### 2b · Branchement dans le jeu et l'éditeur (à valider)

- [x] Raid, replay et éditeur dessinent les modèles ; formes simples en secours s'ils manquent
- [x] Pièges posés d'après la simulation (déclenchement, alerte, désarmement, mine explosée, lame sur son rail)
- [x] Coffre qui s'ouvre à la victoire ; le verdict attend la fin de l'ouverture
- [x] Lumière et fond du style ; murs et sol répétés (InstancedMesh), modèles de mur et de sol allégés
- [x] Chargement au démarrage, sous le splash ; compression des GLB par nginx
- [x] Tests (scène construite avec les vrais fichiers) ; essai dans Chrome sans écran, ordinateur et format téléphone
- [ ] Essai par l'utilisateur, et fluidité sur un vrai téléphone

## Lot 3 · Héros

### 3a · Corps de base et animations (à valider)

Deux essais refusés : personnages habillés faits de volumes emboîtés (trop de défauts), puis corps nus modelés avec visage (« fait peur »). La base retenue d'après l'image donnée par l'utilisateur est un **mannequin articulé, lisse, blanc et sans visage**.

- [x] Mannequin homme et femme : pièces lisses, rotules, mains à cinq doigts
- [x] Squelette complet (clavicules, doigts)
- [x] Animations : pieds posés au sol, deux mains sur la lame, tourbillon dont la lame tourne avec le corps, roulade et chute au sol
- [x] Lecteur : éclairage de studio et ombre, pose de base, squelette, maillage
- [x] Tests (tourbillon, appuis, seconde main, chute) ; planches des poses dans Chrome sans écran
- [ ] Relecture par l'utilisateur

### 3b · Héros à partir des packs de Quaternius (validé)

Choix de l'utilisateur : partir de leurs corps, tenues et animations (CC0) plutôt que de tout fabriquer. Le mannequin et ses scripts sont supprimés.

- [x] Packs gratuits dans `engine/vendor/`, hors de git
- [x] Épéiste, validée par l'utilisateur ; attente refaite à sa demande, debout comme les deux autres
- [x] Archer (tir et salve composés) et mage (sort, boule de feu, éclair, barrière composés)
- [x] Textures réduites, pièces fusionnées, pistes inutiles retirées, accessoires cachés au repos
- [x] Tests ; vues et planches des poses dans Chrome sans écran
- [x] Retours de l'utilisateur : tir de l'archer refait (flèche et bras), boule du mage dans la main qui agit, qui rétrécit puis regrossit à l'éclair ; mains refermées sur les armes
- [x] Seconds retours : à l'éclair, la mage rétrécit vraiment (la taille du corps était perdue) et réapparaît à l'arrivée ; tourbillon en saut, pieds qui ne glissent plus au sol (aussi pour la victoire, la barrière) ; à la fin du tourbillon, la lame redescend en garde image par image, pointe devant elle
- [x] Relecture par l'utilisateur

### 3c · Héros dans le jeu (validé)

Choix de l'utilisateur : taille en jeu d'environ 0,8 (murs de 0,86) ; attaque sur le haut du corps quand le héros court ; éclair avec un décalage visuel d'environ 0,2 s (rétrécit au départ, regrossit à l'arrivée), sans toucher à la simulation. Gardiens au lot 4, héros dans « Mon héros » plus tard.

#### 3c-1 · Héros visible, qui court, meurt et gagne

- [x] Chargement du seul héros choisi (au démarrage, puis à la demande) ; cylindre en secours
- [x] Matériaux légers avec textures ; copie par scène, squelette compris
- [x] Attente, course à la vitesse réelle, mort, victoire ; orientation douce vers le déplacement ou la cible
- [x] Ombre ronde sous les pieds ; éclat rouge quand il est touché
- [x] Replay : pause, vitesse et sauts dans le temps suivis
- [x] Tests ; vues dans Chrome sans écran (ordinateur, format téléphone)
- [x] Fichiers des héros allégés de 30 % (couches des packs inutilisées retirées ; environ 1 Mo compressé chacun, inchangé)

#### 3c-2 · Attaques et compétences calées sur le jeu

- [x] Attaque rejouée à chaque coup, sur le haut du corps en courant ; clip de l'épéiste raccourci au coup
- [x] Neuf compétences à leur durée en jeu (désarmement, charge, roulade raccourcis) ; coup reçu
- [x] Éclair : rétrécit au départ, regrossit à l'arrivée
- [x] Tests ; vues dans Chrome sans écran (ordinateur, format téléphone)
- [x] Retours de l'utilisateur : l'épéiste frappe devant lui, dans un arc de 120° (règle de la simulation, `inFront` ; l'effet visuel balaie cet arc de sa droite vers sa gauche, comme la lame) au lieu de tout autour ; tirs de l'archer et de la mage de nouveau visibles (le geste lâche le projectile au tick du tir, vol un peu plus lent ; sans cible à portée, un tir dessiné seulement part droit devant jusqu'au premier mur). Les robots d'équilibrage gagnent autant qu'avant ; les replays enregistrés avant ce changement où l'épéiste frappait derrière lui ne correspondent plus
- [x] Essai par l'utilisateur : validé
- [ ] Fluidité mesurée sur un vrai téléphone

Les clips ne sont pas recoupés dans les fichiers : le jeu en joue des passages (table `TIMINGS` de `hero-view.ts`), calés sur l'âge de l'action dans la simulation. Un héros ajoute environ 28 000 triangles et 7 appels de dessin.

## Lot 4 · Gardiens (plan validé)

Choix de l'utilisateur : gardiens au visage caché (masques, casques, capuches), un corps de garde anonyme du château ; couleurs aplaties sur les sommets avec contour encré, comme le château ; la couleur de chacun suit son affinité, comme les trois classes de héros (bleu mêlée : soldat, bouclier ; vert distance : archer ; violet magie : mage blanc, mage noir ; le chef, neutre, garde le rouge du château) ; à la mort, chute puis effacement (rendu seulement) ; modèles aussi dans l'éditeur.

### 4a · Six gardiens et leurs animations, dans le lecteur

- [x] Six modèles sur les packs de Quaternius, pièces faites par script : soldat, archer, mage blanc, bouclier, chef, mage noir
- [x] Animations : attente, marche, attaque (coup, tir, sort ou soin), coup reçu, mort
- [x] Légers : environ 2 000 triangles (le double avec le contour encré), 3 à 5 appels de dessin, 250 à 320 Ko compressés chacun
- [x] Groupe « Gardiens » dans le lecteur `/model` ; le lecteur ne joue au départ que l'ambiance des autres modèles
- [x] Tests ; planches des poses dans Chrome sans écran
- [x] Retours de l'utilisateur pendant l'étape : bouclier devant l'avant-bras ; carquois des archers avec les empennages dehors (aussi pour le héros) ; salve du héros archer en une seule flèche chargée 0,5 s, immobile, qui touche à la décoche (règle de la simulation)
- [ ] Relecture par l'utilisateur

### 4b · Gardiens dans le jeu

- [x] Raid et replay : modèle animé d'après l'état de la simulation (attente, marche, coup donné, coup reçu, mort), formes simples en secours ; chargés au démarrage avec le château
- [x] Orientation (vers le héros une fois alerté, sinon vers où il va), position lissée d'un tick à l'autre, barres de vie et alerte au-dessus de la tête ; éclat blanc et léger écrasement quand il est touché ; à la mort, chute, 3 s à terre, puis il s'enfonce dans le sol
- [x] Couleurs des formes simples alignées sur les affinités
- [x] Performance : au-delà de 12 cases du héros (et à partir de 13 gardiens), pose figée ; rien de dessiné hors écran. Plus grand château d'essai (55 gardiens) : environ 198 000 triangles, 96 appels de dessin, 60 images/s dans Chrome sans écran sur ordinateur
- [x] Éditeur, à la demande de l'utilisateur (de dessus, les modèles se lisaient mal) : jetons posés au sol, tête des gardiens (rendue par Blender, `npm run tokens`), icône du panneau pour les pièges, héros sur le départ ; liseré de leur couleur ; rail des lames pour voir leur course
- [x] Tests ; vues dans Chrome sans écran (ordinateur)
- [ ] Essai par l'utilisateur, et fluidité sur un vrai téléphone

### 4c · Éditeur en 3D (validé)

Demandé par l'utilisateur : voir et placer les éléments en 3D, les pièges et ennemis bien mis en avant ; la vue de dessus reste pour la précision et la vue de départ.

- [x] Bouton « 3D / Dessus » posé sur la carte ; la vue de dessus (jetons) reste la vue de départ
- [x] Vue 3D : caméra inclinée en perspective, modèles (pièges déclenchés, gardiens qui respirent, héros sur le départ, coffre, barricades), murs baissés, anneau de couleur sous chaque piège et gardien
- [x] Placement : rayon du curseur jusqu'au sol, case visée surlignée à la souris
- [x] Commandes : clic gauche pour l'outil, main ou clic du milieu pour déplacer, clic droit glissé pour tourner et incliner, molette pour zoomer ; au tactile deux doigts pincent, déplacent et tournent (inclinaison fixe)
- [x] Tests (case sous le curseur à plusieurs angles, caméra, gestes, scène, bascule) ; vues dans Chrome sans écran (ordinateur, format téléphone) : 60 images/s sur ordinateur avec un grand château
- [x] Essai par l'utilisateur : validé
- [ ] Fluidité mesurée sur un vrai téléphone

## Lot 5 · Effets visuels (plan validé)

Choix de l'utilisateur : éclats anguleux et lueurs nettes, dans l'esprit béton futuriste ; chaque effet à la couleur de celui qui le lance ; une page `/model/effets` pour les voir un par un. Tout est fabriqué par le code, aucun fichier à télécharger.

### 5a · Socle de particules et projectiles (validé)

- [x] Système de particules commun, une forme par famille dessinée en groupe (éclat, étincelle, halo, fumée, pièce) : cinq appels de dessin au plus au lieu d'un par particule
- [x] Flèches (héros et gardien archer) à pointe lumineuse et empennage, orbes à halo (mage, mage noir), boule de feu avec flammes et fumée ; couleur du tireur
- [x] Traînées des projectiles (aucune avec « Animations réduites » ni en pause)
- [x] Tests ; vues dans Chrome sans écran
- [x] Essai par l'utilisateur : validé

### 5b · Impacts, compétences et page des effets

- [x] Coups (lueur et étincelles), barricades (éclats et poussière), mine (souffle, onde, fumée), pièges (étincelles des pointes et de la lame, flammes, gouttes de toile)
- [x] Une forme propre à chaque compétence : lames du tourbillon, bouclier de la garde, traînée de la charge et de la roulade, flèche vers le ciel puis pluie d'impacts, onde du désamorçage, déchirures de l'éclair, dôme de la barrière ; les projectiles éclatent à l'arrivée
- [x] Gardiens : départ des tirs et des coups, « + » montant des gardiens soignés ; victoire (pièces et halo) et défaite
- [x] Page `/model/effets` : un bouton par effet, chacun jouant un petit raid avec la vraie simulation
- [x] Tests ; chaque effet vu dans Chrome sans écran
- [x] Essai par l'utilisateur : validé
- [ ] Fluidité mesurée sur un vrai téléphone

## Lot 6 · Interface médiévale futuriste

Demandée par l'utilisateur : revoir toute la DA du jeu, en commençant par le menu. Un premier essai (thème clair repeint en sombre) a été refusé ; parmi trois maquettes (citadelle de nuit, bastion d'aube héraldique, table de guerre holographique), choix de la **citadelle de nuit**, sans l'anneau autour de la lune, avec plus d'éléments futuristes et des boutons bien contrastés (fonds pleins, pas de texte posé sur le décor).

### 6a · Menu, connexion et décor (à valider)

- [x] Décor : citadelle de béton fabriquée par un script Blender (`engine/tools/models/backdrop.py`, commande `npm run backdrop`) : donjon en gradins, flèches, fenêtres en ogive rouges, bannières, antennes et balises, projecteurs, conduits lumineux sur la falaise, sigle projeté au-dessus de la porte, citadelles lointaines ; deux images WebP (paysage, portrait, environ 35 Ko chacune) et un fichier de repères (`client/src/scene/citadel-anchors.json`)
- [x] Animation légère par-dessus l'image, sur un canevas 2D (`scene/menu-backdrop.ts`) : braises, balises qui clignotent, projecteurs qui balaient le ciel, porte qui pulse ; image fixe avec « Animations réduites », figée derrière les écrans flous ; le réglage « Décor animé » coupe seulement l'animation
- [x] Thème sombre partagé (`theme.css`) : plaques de métal pleines à coins coupés, contour encré, lueurs rouges, polices Cinzel (titres) et Chakra Petch (interface), hébergées par le jeu (`client/public/fonts/`, licence OFL jointe)
- [x] Menu principal (entrées en plaques pleines et contrastées, sans numéros, jauge du trésor), connexion, écran de chargement et page d'attente refaits ; mises en page ordinateur, tablette, téléphone et téléphone en paysage
- [x] Écrans secondaires lisibles avec le nouveau thème (héros, liste, journal, réglages, atelier) ; leur finition reste en 6b
- [x] Tests (repères, recadrage, animation déterministe, cycle de vie, composant, fichiers du décor, polices, menu) ; captures dans Chrome sans écran ; suite complète, type-check et build verts
- [ ] Relecture par l'utilisateur

### 6b · Écrans secondaires (à valider)

Plan validé par l'utilisateur avec ses options recommandées : portraits des héros et jauge de niveau en dix crans ; réglages groupés et journal par jour décidés par défaut.

- [x] Portraits des héros : le GLB du jeu est posé sur son clip d'attente et rendu par Blender sur fond transparent (`engine/tools/models/portraits.py`, commande `npm run portraits`), 25 à 33 Ko chacun (`client/public/portraits/`), même éclairage que la citadelle
- [x] Héros : carte avec portrait sur un halo à la couleur du héros, nom gravé, chiffres, compétences en lignes ; carte choisie cerclée d'ambre ; portrait à côté du nom sur téléphone
- [x] Atelier : niveau en dix crans (`components/LevelGauge.vue`), lignes de chiffres avec leur icône, contenus débloqués en plaques, état « Citadelle achevée »
- [x] Liste des châteaux : butin, défense et âge en chiffres alignés avec icônes ; château protégé en liseré cyan avec sa raison ; état vide dessiné
- [x] Journal : raids rangés par jour (Aujourd'hui, Hier, Il y a N jours, date), variation de trophées en pastille avec l'icône du jeu, état vide dessiné
- [x] Réglages groupés (Son, Jeu, Affichage)
- [x] Tutoriel en plaque sombre : écu, losanges de pages, étapes numérotées par des losanges, portraits sur la page des héros
- [x] Éléments communs : `ListSkeleton.vue` (chargement partagé), fondu d'entrée des écrans (coupé avec « Animations réduites »), états vides
- [x] Tests (jauge, portraits, regroupement par jour, séparation des trophées, groupes de réglages, tutoriel, états vides, fichiers des portraits, commande) ; captures dans Chrome sans écran (ordinateur, téléphone) ; suite complète, type-check et build verts
- [ ] Relecture par l'utilisateur

### 6c · Éditeur de château (à valider)

Plan validé par l'utilisateur avec l'option recommandée (panneau repliable sur téléphone) ; demande en plus : **la main est l'outil de base**. Les cases de salle vides de la grille 3D et la couleur de fond de la grille (partagées avec le raid) restent inchangées.

- [x] Panneau en plaque d'acier (`editor-panel.css`, classe `themed`) : cartes, boutons et bandeaux du thème citadelle
- [x] La main est l'outil de base : premier de la rangée, active à l'ouverture (aucun autre outil allumé), reprise d'un clic ; choisir un outil la quitte ; elle ne change pas l'outil de l'éditeur ; l'aide du panneau l'explique
- [x] Outils en plaques à alvéole sombre et icône lumineuse, couleur par famille (ambre structure, rouge pièges, violet gardiens, cyan main) ; outil actif cerclé de rouge ; outil verrouillé hachuré avec cadenas et niveau
- [x] Budget de défense en dix segments ambre, rouge et « Plein » quand il est atteint
- [x] Panneau repliable sur téléphone en portrait (poignée) : réduit, il garde budget, outils et « Tester »
- [x] Messages en bandeaux sombres (information cyan, refus ambre, erreurs rouges) ; bouton de volume de l'éditeur en plaque sombre
- [x] Tests (main par défaut et reprise, mise en avant des outils et des sous-menus, poignée, budget plein, thème, volume) ; captures dans Chrome sans écran (ordinateur, téléphone, paysage) ; suite complète, type-check et build verts
- [ ] Relecture par l'utilisateur

### 6d · Raid, replay et verdict (à valider)

Plan validé par l'utilisateur avec les options recommandées : jauge de vie vert acide (rouge sous 30 %) et bouton d'attaque en écu octogonal. Les effets visuels (chiffres de dégâts, flashs de couleur, voile sur les bords) ne changent pas.

- [x] Écrans du raid et du replay thémés (`raid-screen`, `replay-screen` + `themed`, sans le défilement ni le geste vertical de `.themed`)
- [x] HUD : vie en plaque avec écu-cœur et jauge à dix segments (rouge et pulsée sous 30 %), chrono en plaque (alerte rouge dans les 10 dernières secondes), FPS en relevé, message d'amorçage en plaque à liseré rouge
- [x] Compétences en plaques à alvéole sombre et icône ambre, touche en badge, voile de recharge conservé ; prête : cerclée d'ambre
- [x] Contrôles tactiles : joystick en anneau de métal à crans avec pommeau ambre, bouton d'attaque en écu octogonal rouge (même zone de toucher de 96 px)
- [x] Verdict : carte en plaque sombre dont le fond est un pseudo-élément (l'écu de l'emblème dépasse sans être rogné), titre gravé, emblème or, rouge ou acier selon l'issue, bandeaux de vérification (cyan, vert, rouge) et de règlement (ambre)
- [x] Replay : barre en plaque d'acier, curseur segmenté avec losange, lecture/pause en rouge, vitesses et vue d'ensemble à bascule
- [x] Volume en plaque citadelle partout (éditeur, raid, replay)
- [x] Tests (écrans, nouveau test du replay, feuilles de style : aucun reste de parchemin, écu non rogné, plaques pleines, zone de toucher) ; captures dans Chrome sans écran du vrai raid, du vrai replay et de chaque verdict ; suite complète, type-check et build verts
- [ ] Relecture par l'utilisateur

### 6e · Icônes et sons d'interface (à valider)

Plan validé par l'utilisateur avec ses options recommandées : nouvelle musique de menu, aucun son au survol.

- [x] Sons d'interface en métal et en pierre : six refaits (clic, pose, effacement, amélioration, publication, refus) et trois nouveaux (choix, interrupteur, lancer un raid) ; le son d'un bouton est choisi d'après ce qu'il est (`audio/ui-sounds.ts`), sans rien au survol ; un outil verrouillé fait entendre le refus
- [x] Musique du menu recomposée (la citadelle la nuit, en ré mineur : nappe, tambours lents, cloche, cor, impulsions claires), avec assez de médium pour s'entendre sur un téléphone
- [x] Icône de l'application : écu d'acier crénelé, porte à herse qui luit en rouge (SVG et trois PNG)
- [x] 58 icônes redessinées en formes anguleuses, validées sur planche par l'utilisateur ; style du trait commun aux trois rendus (`ICON_STROKE`) ; épées croisées affinées pour ne pas se lire comme une croix
- [x] À la demande de l'utilisateur, dans l'éditeur : en 2D, les gardiens prennent leur icône (violet) comme les pièges (rouge) à la place des têtes ; en 3D, plus aucun cercle au sol sous les pièges et les gardiens (le héros garde le sien, sur le départ)
- [x] Texte de l'aide qui dépassait sous « Tester mon château » (défaut de la 6c)
- [x] Tests (grille, formes droites, trait commun, sons, jetons) ; captures dans Chrome sans écran
- [ ] Jugement à l'oreille et relecture par l'utilisateur

### Suite (plans à valider)

- [ ] 6b · Écrans secondaires (déjà fait, à valider ci-dessus)
- [ ] 6c · Panneau de l'éditeur (déjà fait, à valider ci-dessus)
- [ ] 6d · HUD du raid et du replay, verdict (déjà fait, à valider ci-dessus)
- [ ] 6e · Icônes et sons d'interface
- [ ] 6f · Château du jeu plus médiéval (à discuter)

## Lots suivants (plan à valider)

