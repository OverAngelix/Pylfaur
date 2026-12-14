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

Dans le lecteur, les héros ont un éclairage de studio (lumière douce, ombre au sol, fond bleu-vert), et « Pose de base », « Squelette » et « Maillage » pour les inspecter. Ils ne sont pas encore dans le jeu.

## Dans le jeu

Le raid, le replay et l'éditeur dessinent ces modèles. Les héros et les gardiens gardent leurs formes simples en attendant les leurs.

| Fichier de `client/src/scene/` | Rôle |
|---|---|
| `game-models.ts` | Chargement au démarrage (étape du splash), matériaux légers partagés. Si un modèle manque, tout retombe sur les formes simples |
| `room-models.ts` | Décor d'un raid : murs et sol répétés, barricades, coffre |
| `trap-views.ts` | Pose de chaque piège d'après la simulation : il blesse quand on le voit se déclencher |

Le jeu ne joue pas les clips des pièges : il déplace leurs nœuds (`points`, `pillars`, `flamesSides`, `flamesCorners`, `lamps`, `carriage`, `cap`, `lamp`, `blast`, `bubble0` à `2`). **Ces noms doivent survivre** à tout remplacement d'un modèle. Le clip `open` du coffre, lui, est joué à la victoire.

La lumière et le fond viennent du `mood` du style dans `model-catalog.ts`, sans la lampe d'appoint du lecteur. Sur le plus grand château d'essai : environ 160 000 triangles et 100 appels de dessin à l'écran.
