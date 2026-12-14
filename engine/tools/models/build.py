"""Point d'entrée lancé par Blender :
blender --background --factory-startup --python build.py -- <dossier de sortie> <style>-<objet> ...
"""

import importlib
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

import kit  # noqa: E402

OBJECTS = ('chest', 'wall', 'floor', 'barricade', 'room')


def room(style):
    """Coin de salle pour comparer les styles : sol, mur du fond et des côtés, coffre et barricades."""
    root = kit.node('room')
    tiles = [style.floor(0), style.floor(1)]
    placed = [False, False]
    for row, y in enumerate((-1.5, -0.5, 0.5, 1.5)):
        for x in range(-2, 3):
            variant = (x + row) % 2
            if placed[variant]:
                kit.instance(tiles[variant], root, at=(x, y, 0))
            else:
                tiles[variant].parent = root
                tiles[variant].location = (x, y, 0)
                placed[variant] = True
    wall = style.wall()
    wall.parent = root
    wall.location = (-3, 2.5, 0)
    for x in range(-2, 4):
        kit.instance(wall, root, at=(x, 2.5, 0))
    for x in (-3, 3):
        for y in (-1.5, -0.5, 0.5, 1.5):
            kit.instance(wall, root, at=(x, y, 0))
    chest = style.chest()
    chest.parent = root
    chest.location = (0, 1.4, 0)
    barricade = style.barricade()
    barricade.parent = root
    barricade.location = (-1.5, 0.3, 0)
    second = style.barricade()
    second.parent = root
    second.location = (1.5, -0.6, 0)
    if hasattr(style, 'torch'):
        for x in (-1.4, 1.4):
            torch = style.torch()
            torch.parent = root
            torch.location = (x, 1.96, 0.55)
    if hasattr(style, 'cube'):
        style.cube(root, (-2.6, 2.2, 1.55), 0.34, 0.15, 'highA')
        style.cube(root, (2.5, 2.4, 1.75), 0.24, 0.55, 'highB')
        style.cube(root, (1.7, 2.6, 1.4), 0.14, 0.85, 'highC')


def build(model, directory):
    style_id, name = model.split('-', 1)
    if name not in OBJECTS:
        raise ValueError(f'Objet inconnu : {name}')
    kit.reset()
    style = importlib.import_module(f'style_{style_id}')
    if name == 'room':
        room(style)
    else:
        getattr(style, name)()
    kit.export(os.path.join(directory, f'{model}.glb'))


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    directory, models = args[0], args[1:]
    os.makedirs(directory, exist_ok=True)
    for model in models:
        build(model, directory)
        print(f'MODEL {model}')


if __name__ == '__main__':
    try:
        main()
    except Exception:
        # Sans code de sortie explicite, Blender se termine « avec succès » malgré l'erreur.
        import traceback

        traceback.print_exc()
        sys.exit(1)
