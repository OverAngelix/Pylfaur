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

## Lot 6 · Interface médiévale futuriste

Demandée par l'utilisateur : revoir toute la DA du jeu, en commençant par le menu. Un premier essai (thème clair repeint en sombre) a été refusé ; parmi trois maquettes (citadelle de nuit, bastion d'aube héraldique, table de guerre holographique), choix de la **citadelle de nuit**, sans l'anneau autour de la lune, avec plus d'éléments futuristes et des boutons bien contrastés (fonds pleins, pas de texte posé sur le décor).

### 6a · Menu, connexion et décor (plan validé)

- [ ] Décor : citadelle de béton fabriquée par un script Blender (donjon en gradins, flèches, fenêtres en ogive rouges, bannières, antennes et balises, conduits lumineux, sigle projeté au-dessus de la porte, citadelles lointaines), rendue en deux cadrages (paysage, portrait)
- [ ] Animation légère par-dessus l'image : braises, balises qui clignotent, projecteurs qui balaient le ciel, porte qui pulse ; image fixe avec « Animations réduites » ou décor animé coupé
- [ ] Thème sombre partagé (`theme.css`) : couleurs, polices Cinzel et Chakra Petch (OFL, hébergées par le jeu), cadres, boutons, puces, bandeaux
- [ ] Menu principal, connexion et écran de chargement refaits
- [ ] Écrans secondaires lisibles avec le nouveau thème (finition en 6b)
- [ ] Tests ; captures dans Chrome sans écran (ordinateur, téléphone, téléphone en paysage)

### Suite (plans à valider)

- [ ] 6b · Écrans secondaires (héros, liste, journal, atelier, réglages, tutoriel)
- [ ] 6c · Panneau de l'éditeur
- [ ] 6d · HUD du raid et du replay, verdict
- [ ] 6e · Icônes et sons d'interface
- [ ] 6f · Château du jeu plus médiéval (à discuter)

## Lots suivants (plan à valider)

- [ ] 4 · Gardiens et leurs animations
- [ ] 5 · Effets visuels, dans le code du jeu
