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
| `style_a.py` … `style_e.py` | Les objets de chaque style |
| `build.py` | Point d'entrée lancé par Blender, assemblage du coin de salle |
| `generate.ts` | La commande `npm run models` |

## Conventions

- 1 unité = 1 case ; dans Blender, la face avant regarde vers -Y.
- Une couleur par sommet et un seul matériau peint : très peu d'appels de dessin, aucune texture à charger.
- Les animations portent un nom de clip : `open` (ouverture), `idle` (ambiance en boucle).
- Le contour encré est une copie gonflée et retournée de la forme : les matériaux ne dessinent que la face avant.

## Styles à l'essai

Identifiants `<style>-<objet>` avec les objets `room`, `chest`, `wall`, `floor`, `barricade`.

| Style | Idée |
|---|---|
| `a` Figurine | Formes rondes et trapues, couleurs franches |
| `b` Facettes | Low-poly anguleux, pierre, bois et fer |
| `c` Carton découpé | Décors de théâtre en papier |
| `d` Donjon sombre | Pierre foncée, fer noir, torches |
| `e` Béton futuriste (préféré) | Brutalisme, métal, lueurs rouges, contour encré ; rien qui flotte |

Le jeu dessine encore ses formes simples : les modèles y entreront une fois le style choisi. Les styles `d` et `e` comptent sur leur propre lumière, qu'il faudra porter dans le jeu s'ils sont retenus.
