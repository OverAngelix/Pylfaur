# Modèles 3D

Les modèles sont des fichiers GLB de `client/public/models/`. La table `client/src/models/model-catalog.ts` associe chaque identifiant à son fichier et fixe sa limite de triangles. Ils sont fabriqués par des scripts Blender (`engine/tools/models/`), sans ouvrir Blender et donc sans licence tierce.

## Les regarder

`npm run dev`, puis `http://localhost:5190/model` (liste) ou `/model/<identifiant>`, par exemple `/model/e-chest`. La page ne demande pas de compte. On tourne à la souris ou au doigt, on zoome à la molette ou par pincement.

## Les fabriquer

Il faut Blender (`brew install --cask blender`), seulement sur le poste qui fabrique : le jeu, les tests et le déploiement se contentent des fichiers enregistrés. Ailleurs que sur macOS, indiquer son chemin avec la variable `BLENDER`.

```bash
npm run models                    # crée les fichiers manquants, ne touche à aucun fichier présent
npm run models -- e-chest e-wall  # régénère ceux-là (écrase)
npm run models -- --all           # régénère tout (écrase aussi les remplacements)
```

| Fichier de `engine/tools/models/` | Rôle |
|---|---|
| `kit.py` | Formes, couleurs, contour encré, animations, export |
| `style_e.py` | Château du style futuriste : sol, mur, coffre, barricade |
| `style_e_traps.py` | Ses pièges, la barricade abîmée et l'entrée |
| `quaternius.py` | Assemblage des héros : tenue, tête, textures, mains, poses, accessoires |
| `hero_sword.py`, `hero_archer.py`, `hero_mage.py` | Chaque héros : allure, arme et animations |
| `build.py` | Point d'entrée lancé par Blender, assemblage du coin de salle |
| `generate.ts` | La commande `npm run models` |

## Conventions

- 1 unité = 1 case ; dans Blender, la face avant regarde vers -Y.
- Une couleur par sommet et un seul matériau peint : très peu d'appels de dessin, aucune texture à charger.
- Les animations portent un nom de clip : `open` (ouverture), `idle` (ambiance en boucle), `warning` (alerte) et `active` (déclenchement).
- Pointes, brasier et herse : `warning` et `active` durent 3 s et se complètent ; joués ensemble, ils montrent le cycle.
- Lames : le nœud `carriage` parcourt une case de chaque côté en 4 s aller-retour ; dans le jeu, sa place viendra de la simulation.
- Le contour encré est une copie gonflée et retournée de la forme : les matériaux ne dessinent que la face avant.

## Style retenu

Identifiants `<style>-<objet>`.

| Famille | Objets |
|---|---|
| Château | `room` (coin de salle), `chest`, `wall`, `floor`, `entrance`, `barricade`, `barricade-broken` |
| Pièges | `spikes`, `fire`, `glue`, `gate`, `blade-h`, `blade-v`, `mine` |
| Héros | `hero-sword`, `hero-archer`, `hero-mage` |

Le style `e`, **béton futuriste** (brutalisme, métal, lueurs rouges, contour encré, rien qui flotte), est le seul gardé. Ont été essayés puis supprimés : figurine, facettes, carton, donjon sombre, rétro-futur, vitrail, kintsugi, carte mère, station orbitale, néon arcade et vivant mécanique. Ils restent dans l'historique git.

## Héros

Les trois héros sont assemblés à partir des packs de [Quaternius](https://quaternius.itch.io/) (corps, tenues, cheveux, animations) ; armes, cape, carquois et animations manquantes sont faits par nos scripts.

### Packs à télécharger

Versions gratuites (« Standard »), licence **CC0** (domaine public, redistribution libre). Elles sont lourdes et **restent hors du dépôt**, dans `engine/vendor/quaternius/`, chaque zip décompressé dans son dossier :

| Dossier | Pack |
|---|---|
| `anim1/` | [Universal Animation Library](https://quaternius.itch.io/universal-animation-library) |
| `anim2/` | [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2) |
| `base/` | [Universal Base Characters](https://quaternius.itch.io/universal-base-characters) |
| `outfits/` | [Modular Character Outfits - Fantasy](https://quaternius.itch.io/modular-character-outfits-fantasy) |

Sans eux, le jeu, les tests et le déploiement fonctionnent : seuls les fichiers GLB enregistrés servent. Ils ne sont nécessaires que pour refaire les héros.

### Allure

| Héros | Allure | Arme |
|---|---|---|
| Épéiste | femme, tenue de rôdeur bleue, épaulière, cheveux argent | grande lame |
| Archer | homme, capuche et tenue vertes, barbe, carquois | arc à corde lumineuse, flèche encochée |
| Mage | femme, tenue et cape violettes, chignons violets | boule d'énergie dans la main qui agit |

Le squelette est celui de la tenue (65 os, les mêmes que les bibliothèques d'animations, plus `nock` et `arrow`, ou `orb` et `orb_r`, la boule de chaque main) ; la tête et les bouts des doigts viennent du corps de base, replacés os par os. Environ 27 000 triangles, 6 ou 7 appels de dessin et 1 Mo compressé par héros : prévu pour un seul héros à l'écran, **pas pour les gardiens** tels quels.

### Animations

Le tir de l'archer est construit autour de la flèche (droite, sous l'œil, les deux mains posées dessus, image par image). Dans les clips composés, la retouche `plant` garde les pieds sur les appuis de l'attente (jambes recalculées, image par image entre deux clés au sol) : le tourbillon prend son élan pieds posés et fait son tour en l'air (`lift`), l'éclair fait rétrécir la mage au-dessus du sol (`size`) puis la repose. À l'export, les pistes immobiles sont gardées : sans elles, des doigts fermés du début à la fin reviendraient ouverts.

Neuf clips : `idle`, `run`, `attack`, `skill1` à `skill3` (dans l'ordre des compétences du jeu), `hurt`, `death`, `victory`. Ceux « composés » sont écrits dans le script du héros à partir de poses des bibliothèques (directions des bras et des armes, cible d'une main).

| Clip | Épéiste | Archer | Mage |
|---|---|---|---|
| `idle` | composé sur `Idle_Loop` | `Idle_Loop` | `Idle_Loop` |
| `run` | `Jog_Fwd_Loop` | `Jog_Fwd_Loop` | `Jog_Fwd_Loop` |
| `attack` | `Sword_Attack` | composé (tir) | composé (`Spell_Simple_*`) |
| `skill1` | composé (tourbillon) | `Roll` | composé (`OverhandThrow`) |
| `skill2` | `Sword_Block` | composé (salve) | composé (éclair) |
| `skill3` | `Sword_Dash` | `Fixing_Kneeling` | composé (barrière) |
| `hurt`, `death` | `Hit_Chest`, `Death01` | idem | idem |
| `victory` | composé | composé | composé |

L'archer a **six clips de plus**, un par compétence à débloquer, nommés comme elle dans la simulation : `retreat` (tir puis bond en arrière sur `NinjaJump_*`), `camouflage` (accroupi, `Crouch_Idle_Loop`), `bind` (tir sec, l'arc s'abaisse), `thunder` (longue visée, buste rejeté en arrière à la décoche), `huntertrap` (`Farm_PlantSeed`), `poison` (trois tirs en éventail). Le client joue le clip de la compétence équipée (`SKILL_CLIPS`, `SKILL_TIMINGS` dans `hero-view.ts`) et, si un modèle ne l'a pas, celui de son emplacement. Pour les voir : `/model/e-hero-archer`.

Dans le lecteur, les héros ont un éclairage de studio (lumière douce, ombre au sol, fond bleu-vert), et « Pose de base », « Squelette » et « Maillage » pour les inspecter. À l'assemblage, les couches des packs que rien n'utilise (cartes de texture et couleurs par sommet en trop) sont retirées : environ 2,4 Mo par héros, 1 Mo compressé.

La salve de l'archer est une seule flèche bandée lentement, un genou à terre, lâchée à l'image 15 : à cet instant, la simulation, qui l'a gardé sur place une demi-seconde, applique les dégâts.

## Gardiens

Script `engine/tools/models/guardians.py`, mêmes packs que les héros. Un corps de garde au visage caché, pensé pour être nombreux à l'écran :

- **Corps** : tenue de paysan (soldat, bouclier, chef) ou de rôdeur à capuche (archer, mages), mains et avant-bras du corps de base en gants sombres, tête retirée. Le tout réduit à environ 1 700 triangles.
- **Couleurs aplaties** : la texture du pack ne sert qu'à classer chaque face en trois tons (sombre, moyen, clair), lissés entre faces voisines, puis repeints : charbon, ardoise et la couleur du gardien. Pas de texture dans le fichier.
- **Contour encré** : coque gonflée et retournée, qui suit les mêmes os (le double des triangles, mais un seul appel de dessin).
- **Pièces** (`Armour`) dessinées en unités du jeu et posées sur les os : casque fermé à visière rouge ou masque sous la capuche, plaques, armes, bouclier-dalle ; l'arc, le carquois, la boule et la cape viennent des scripts des héros, avec d'autres couleurs.

| Gardien | Affinité, couleur | Allure | `attack` |
|---|---|---|---|
| Soldat | mêlée, bleu | casque, plastron, épée courte | `Sword_Regular_A` puis `_Rec` |
| Bouclier | mêlée, bleu nuit | plus massif, bouclier-dalle levé même en marchant, masse | `Shield_OneShot` |
| Archer | distance, vert | capuche, masque, arc à corde rouge | le tir de notre archer |
| Mage blanc | magie, violet pâle | capuche, cape claire, boule blanche | sort (`Spell_Simple_*`), qui soigne |
| Mage noir | magie, violet profond | capuche, cape sombre, boule violette | sort (`Spell_Simple_*`) |
| Chef | neutre, rouge | plus grand (×1,15), armure lourde, cornes, grande lame | `Sword_Regular_C` |

Cinq clips : `idle`, `move` (course, marche pour le bouclier), `attack`, `hurt` (`Hit_Chest`), `death` (`Death01`). Environ 4 300 à 5 600 triangles contour compris, 3 à 5 appels de dessin, 250 à 320 Ko compressés chacun. Dans le lecteur, comme les héros : une animation à la fois, éclairage de studio. Les autres modèles n'y jouent au départ que leur ambiance.

## Sentinelle (allié de l'Éveil des sentinelles)

Script `engine/tools/models/ally.py`, modèle `e-ally-sentinel`, fabriqué à la main (pas de pack Quaternius, pas de squelette) : une stèle de béton chanfreinée sur deux piliers, sans visage, un trait doré pour regard et un losange doré sur la poitrine, un bras-lame d'acier, un halo octogonal tenu par deux potences dans le dos (rien ne flotte). Le doré est la couleur du divin. Environ 0,7 case de haut, quelques centaines de triangles, contour encré. Trois clips : `idle`, `move` (marche lourde), `attack` (coup de lame). Dans le jeu (`scene/ally-view.ts`, appelé par `sword-effects.ts`) : le geste suit la simulation (marche si elle se déplace, `attack` quand sa recharge repart de son maximum, tournée vers le gardien le plus proche), elle surgit du sol à son invocation et s'y enfonce pendant la dernière demi-seconde, le halo tourne lentement. Sans le modèle, l'ancien corps de lumière sert de secours.

## Dans le jeu

Le raid, le replay et l'éditeur dessinent ces modèles ; le raid et le replay, les héros et les gardiens animés. L'éditeur, vu de dessus, montre les pièges, les gardiens et le départ en jetons (voir plus bas).

| Fichier de `client/src/scene/` | Rôle |
|---|---|
| `game-models.ts` | Chargement au démarrage (étape du splash), matériaux légers partagés. Si un modèle manque, tout retombe sur les formes simples |
| `room-models.ts` | Décor d'un raid : murs et sol répétés, barricades, coffre |
| `trap-views.ts` | Pose de chaque piège d'après la simulation : il blesse quand on le voit se déclencher |
| `hero-models.ts` | Chargement d'un héros à la demande (le héros choisi au démarrage, un autre pour un replay), copie par scène ; cylindre tant qu'il manque |
| `hero-view.ts` | Le héros dans la scène : clip d'après l'état de la simulation, orientation, ombre, clignotement rouge au coup reçu |
| `guardian-view.ts` | Un gardien dans la scène : clip d'après la simulation (dernier coup donné `actTick`, dernier coup reçu `hitTick`, déplacement), orientation, position lissée, chute puis enfoncement dans le sol à la mort ; pose figée loin du héros |
| `tokens.ts` | Jetons de l'éditeur : icônes des pièges (rouge) et des gardiens (violet), tête du héros (`client/public/tokens/`, `npm run tokens`), sur un disque au sol |

**Gardiens.** À l'échelle des héros (le bouclier un peu plus grand, le chef nettement). La table `ATTACK` de `guardian-view.ts` choisit le passage joué de chaque attaque : le coup ou le tir tombe juste après le tick où la simulation l'applique, et le geste tient dans la recharge. Matériaux partagés, sauf la peinture de chacun (son éclat blanc).

**Éditeur en 3D.** Le bouton « 3D » (`editor/editor-canvas.ts`) passe de la vue de dessus à une caméra en perspective (`editor/view.ts` : rotation, inclinaison bornée, case sous le curseur trouvée par un rayon jusqu'au sol). La scène (`editor-scene.ts`) y remplace le disque des jetons par les modèles (pièges déclenchés, gardiens animés dans leur attente avec une figure par case, héros sur le départ), cache le jeton en entier (aucun cercle au sol, sauf sous le héros) et baisse les murs (`TILT_WALL_SCALE`). La boucle de rendu ne tourne en continu que dans cette vue ; de dessus, la scène ne se redessine que sur changement.

**Jetons de l'éditeur.** `engine/tools/models/tokens.py` (lancé par `npm run tokens`) rend la tête de chaque gardien et de chaque héros d'après son GLB, en WebP transparent de 256 pixels. Sur la grille, seule la tête du héros sert (sur le départ) : les pièges et les gardiens prennent l'icône de leur outil (`editor/tool-icons.ts`), dessinée en SVG à la couleur de leur famille (`TOKEN_TONE`) ; les têtes des gardiens restent fabriquées mais ne sont plus affichées. Pour qu'on les reconnaisse d'un coup d'œil, un piège est un disque à fond rouge sombre et un gardien un hexagone à fond violet sombre, le trésor un carré doré à fond brun sombre et une barricade un octogone ambre (`tokenGeometries`, `TOKEN_BACK_TONE`) ; le modèle de la barricade ne sert qu'en 3D, où elle pose sur une plaque ambre , l'icône remplit presque tout le jeton, et le mage noir a sa propre icône (une tête de mort). Au survol à la souris, le nom de ce qui est posé s'affiche près du curseur (`editor/cell-label.ts`, étiquette `.editor-hover-label`). Les lames ont en plus leur rail, une case de chaque côté sauf contre un mur. Les cases que brûle un brasier (la sienne et ses 8 voisines, murs compris : comme dans la simulation, ils n'arrêtent pas les flammes) sont teintées en rouge et cernées d'un contour, en vue de dessus comme en 3D (`fireZone` dans `editor-scene.ts`, portée lue dans `TRAPS.fire.area`). En 3D, chaque piège (rouge, comme la zone du brasier), gardien (violet), le héros (sa couleur) et le trésor (or) posent sur une plaque colorée cernée d'un liseré, et gardiens et héros sont grossis de 25 % (`standMarks`, `PLACED_SCALE`) pour se repérer d'un coup d'œil. Les murs ajoutés par le joueur (payants) sont les mêmes que ceux des salles, marqués de hachures ambre sur leur dessus (`extraWallHatch`, `hatchTexture`) ; leur nom au survol est « Mur ajouté ». Dans l'éditeur, les murs du jeu sont assombris (`WALL_DIM`) pour ne pas écraser ce qu'on pose, les emplacements de salle vides ont une plaque et un cadre (`emptySlots`) et un quadrillage discret couvre le sol (`grid`).

**Héros.** Taille de 0,8 case (`HERO_HEIGHT` ; les murs font 0,86). Attente et course sont des boucles, la course va à la vitesse réelle du héros (`RUN_GROUND_SPEED`, la toile la ralentit). Attaque, compétences et coup reçu sont calés sur la simulation : leur instant dans le clip vient de l'âge de l'action (recharge de l'attaque, tick de la compétence), ce qui tient la pause, la vitesse et les sauts du replay. La table `TIMINGS` choisit les passages joués de chaque clip et leur durée à l'écran (l'attaque de l'épéiste ne garde que le coup, le désamorçage passe de « à genoux » au relevé). En courant, attaques et compétences sans déplacement ne jouent que sur le haut du corps (os sous `spine_01`), les jambes continuent de courir. L'archer et la mage se tournent vers leur cible. L'éclair est dessiné au point de départ pendant 0,2 s (`BLINK_VANISH_SECONDS`), le temps que la mage y rétrécisse, puis à l'arrivée : un décalage du dessin seulement, la simulation n'en sait rien. Les clips doivent garder leurs noms (`idle`, `run`, `attack`, `skill1` à `3`, `hurt`, `death`, `victory`), comme les os `spine_01`, `Head` et `foot_l`/`foot_r`.

Le jeu ne joue pas les clips des pièges : il déplace leurs nœuds (`points`, `pillars`, `flamesSides`, `flamesCorners`, `lamps`, `carriage`, `cap`, `lamp`, `blast`, `bubble0` à `2`). **Ces noms doivent survivre** à tout remplacement d'un modèle. Le clip `open` du coffre, lui, est joué à la victoire.

La lumière et le fond viennent du `mood` du style dans `model-catalog.ts`, sans la lampe d'appoint du lecteur. Sur le plus grand château d'essai : environ 160 000 triangles et 100 appels de dessin à l'écran ; un héros en ajoute environ 28 000 et 7.

## Effets

Fabriqués par le code, sans fichier. `scene/particles.ts` : six formes (éclat, étincelle, halo, fumée, pièce, « + »), chacune dessinée en une fois (InstancedMesh), 360 particules au plus. `scene/projectiles.ts` : flèches et orbes à halo, de la couleur du tireur. `scene/skill-effects.ts` : les formes propres aux compétences (lames, bouclier, dôme, déchirures, onde au sol, flèche de la salve). `scene/effects.ts` associe un effet à chaque événement du raid (le même que les sons) ; « Animations réduites » ne garde que le bouclier et le dôme, qui disent une protection.

La page **`/model/effets`** montre chaque effet en situation, avec son bruitage (au volume des Réglages) : `models/effect-demos.ts` décrit un petit raid scripté par effet (salle, héros, entrées), joué par la vraie simulation ; un test vérifie que chacun provoque bien son événement.

## Décor des menus

La connexion et le menu utilisent une scène Three.js. `client/src/scene/citadel.ts` assemble le pont, les rochers, les tours et les bannières en une géométrie. `citadel-view.ts` dessine la lune, anime les drapeaux et les braises et déplace légèrement la caméra. Le ciel et les montagnes lointaines sont une illustration générée avec ImageGen, enregistrée dans `client/public/backdrop/sky.webp`. En portrait, la porte et la flèche centrale restent au milieu de l’écran. En paysage, le décalage de la projection réserve la gauche aux boutons.

`menu-backdrop.ts` limite le rendu à 30 images par seconde et suspend la boucle dans les sous-menus et en mouvement réduit. Le réglage « Décor animé » désactivé conserve seulement le rendu Blender. Si WebGL 2 manque, les effets 2D s’ajoutent à ce rendu. Les commandes suivantes ne reconstruisent que les images de secours.

```bash
npm run backdrop                # crée les images si elles manquent
npm run backdrop -- --force     # les refait (environ 30 s)
npm run backdrop -- --draft     # rendu rapide, pour régler la scène
```

`engine/tools/models/backdrop.py` écrit `client/public/backdrop/citadel-wide.webp` (paysage) et `citadel-tall.webp` (portrait), puis `client/src/scene/citadel-anchors.json` : la place des balises, des projecteurs et de la porte dans chaque image, que le client anime par-dessus (braises, clignotements, faisceaux). Changer la scène sans refaire les repères est impossible : les deux fichiers viennent du même rendu.

## Portraits des héros

Les portraits de l'écran « Mon héros » et du tutoriel sont des images rendues à partir des modèles du jeu : le GLB de chaque héros est posé sur l'image 0 de son clip `idle`, éclairé comme la citadelle (clé chaude, contre-jour rouge), sur fond transparent.

```bash
npm run portraits                 # crée les portraits manquants
npm run portraits -- mage         # refait celui-là (écrase)
npm run portraits -- --all        # les refait tous ; --draft : rendu rapide
```

`engine/tools/models/portraits.py` écrit `client/public/portraits/<héros>.webp` (560 × 720, avec transparence). Les accessoires cachés au repos dans le jeu (boules, flèches, sans parent dans le GLB) restent hors de l'image. Pour changer la pose d'un héros, modifier la table `POSES` (clip, image). À refaire après tout changement de tenue ou d'arme d'un héros.

