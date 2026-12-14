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

Le style `e`, **béton futuriste** (brutalisme, métal, lueurs rouges, contour encré, rien qui flotte), est le seul gardé. Ont été essayés puis supprimés : figurine, facettes, carton, donjon sombre, rétro-futur, vitrail, kintsugi, carte mère, station orbitale, néon arcade et vivant mécanique. Ils restent dans l'historique git.

Le jeu dessine encore ses formes simples : les modèles y entreront après leur relecture. La lumière du style (`mood` dans `model-catalog.ts`) devra suivre.
