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
| `rig.py` | Personnages : squelette, peau, poses et animations |
| `hero_body.py` | Anatomie, visage et mouvements communs aux héros |
| `hero_sword.py`, `hero_archer.py`, `hero_mage.py` | Allure et animations de chaque héros |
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

Trois personnages originaux, dans l'esprit d'une bande dessinée futuriste : trait encré et aplats en trois tons (`client/src/models/toon.ts`).

| Héros | Allure |
|---|---|
| Épéiste | Carré argent à mèche bleue, plastron, épaulière, grande lame à tranchant d'énergie |
| Archer | Queue haute aux pointes vertes, visière sur un œil, cape d'une épaule, arc à corde d'énergie |
| Mage | Tresse violette, lunettes, manteau fendu, condensateur dans le dos, gantelet à orbe |

Chacun est **une seule peau sur un squelette** (4 ou 5 appels de dessin, environ 8 000 triangles) et porte neuf animations : `idle`, `run`, `attack`, `skill1` à `skill3` (dans l'ordre des compétences du jeu), `hurt`, `death`, `victory`. Sa droite est vers -X. Une pose se décrit par des rotations ou par la direction vers laquelle un membre ou une arme doit pointer (`rig.py`) ; le personnage est relevé automatiquement s'il passerait sous le sol.

Ils ne sont pas encore dans le jeu.

## Dans le jeu

Le raid, le replay et l'éditeur dessinent ces modèles. Les héros et les gardiens gardent leurs formes simples en attendant les leurs.

| Fichier de `client/src/scene/` | Rôle |
|---|---|
| `game-models.ts` | Chargement au démarrage (étape du splash), matériaux légers partagés. Si un modèle manque, tout retombe sur les formes simples |
| `room-models.ts` | Décor d'un raid : murs et sol répétés, barricades, coffre |
| `trap-views.ts` | Pose de chaque piège d'après la simulation : il blesse quand on le voit se déclencher |

Le jeu ne joue pas les clips des pièges : il déplace leurs nœuds (`points`, `pillars`, `flamesSides`, `flamesCorners`, `lamps`, `carriage`, `cap`, `lamp`, `blast`, `bubble0` à `2`). **Ces noms doivent survivre** à tout remplacement d'un modèle. Le clip `open` du coffre, lui, est joué à la victoire.

La lumière et le fond viennent du `mood` du style dans `model-catalog.ts`, sans la lampe d'appoint du lecteur. Sur le plus grand château d'essai : environ 160 000 triangles et 100 appels de dessin à l'écran.
