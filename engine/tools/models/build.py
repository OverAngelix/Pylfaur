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


def room(style):
    """Coin de salle pour juger les modèles ensemble : sol, murs, coffre, barricades et quelques pièges."""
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
    # Posés au centre de leur case, comme dans le jeu ; les platines recouvrent le sol.
    for build_object, x, y in ((style.chest, 0, 1.5), (style.barricade, -2, 0.5), (style.barricade_broken, 2, -0.5),
                               (style.spikes, -1, -0.5), (style.mine, 1, 0.5), (style.glue, 0, -0.5), (style.entrance, 0, -1.5)):
        item = build_object()
        item.parent = root
        item.location = (x, y, 0.002)


def build(model, directory):
    style_id, name = model.split('-', 1)
    kit.reset()
    style = importlib.import_module(f'style_{style_id}')
    if name == 'room':
        room(style)
    else:
        getattr(style, name.replace('-', '_'))()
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
