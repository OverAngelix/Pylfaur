"""Portraits des héros pour l'écran « Mon héros » : le GLB du jeu, posé sur une image d'un clip, rendu sur fond transparent.

Lancé par portraits.ts : blender -b --python portraits.py -- <dossier des GLB> <dossier des portraits> [échantillons] [héros…]
Même éclairage que le décor des menus (clé chaude, contre-jour rouge, fill froid) pour que les héros se posent dessus sans raccord.
"""

import math
import sys

import bpy
import mathutils

SIZE = (560, 720)

# Clip et image choisis pour chaque héros : la pose qui montre le mieux son arme.
POSES = {
    'sword': ('idle', 0),
    'archer': ('idle', 0),
    'mage': ('idle', 0),
}


def linear(color):
    def channel(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return (channel((color >> 16) & 255), channel((color >> 8) & 255), channel(color & 255))


def import_hero(directory, hero):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{directory}/e-hero-{hero}.glb')
    clip, frame = POSES[hero]
    armature = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    # Les accessoires cachés au repos dans le jeu (boules, flèches) n'ont pas de parent : ils restent hors de l'image.
    for ob in bpy.data.objects:
        if ob.type == 'MESH' and ob.parent is None:
            ob.hide_render = True
    armature.animation_data.action = bpy.data.actions[clip]
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
    return armature


def pose_bounds():
    """Boîte englobante du héros tel qu'il est posé (maillages évalués), en repère du monde."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    low = mathutils.Vector((1e9, 1e9, 1e9))
    high = mathutils.Vector((-1e9, -1e9, -1e9))
    for ob in bpy.data.objects:
        if ob.type != 'MESH' or ob.hide_render:
            continue
        evaluated = ob.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        for vertex in mesh.vertices:
            point = evaluated.matrix_world @ vertex.co
            for i in range(3):
                low[i] = min(low[i], point[i])
                high[i] = max(high[i], point[i])
        evaluated.to_mesh_clear()
    return low, high


def add_light(name, kind, energy, color, rotation=None, location=None):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = linear(color)
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    if rotation:
        ob.rotation_euler = tuple(math.radians(a) for a in rotation)
    if location:
        ob.location = location
    return ob


def setup_scene(low, high, samples):
    scene = bpy.context.scene
    center = (low + high) / 2
    height = high.z - low.z
    camera_data = bpy.data.cameras.new('camera')
    camera_data.lens = 70
    camera = bpy.data.objects.new('camera', camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    # Le héros regarde vers -Y : la caméra est devant, un peu au-dessus de la taille, et vise le haut du torse.
    # Le capteur de 36 mm couvre la hauteur de l'image : on laisse une marge autour du héros.
    distance = height * 1.12 * camera_data.lens / 36
    camera.location = (center.x, center.y - distance, low.z + height * 0.5)
    target = mathutils.Vector((center.x, center.y, low.z + height * 0.5))
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    add_light('key', 'SUN', 3.2, 0xffd2b0, rotation=(60, 0, -30))
    add_light('rim', 'SUN', 5.0, 0xff3a28, rotation=(70, 0, 150))
    add_light('fill', 'SUN', 1.1, 0x8aa0ff, rotation=(80, 0, 40))
    world = bpy.data.worlds.new('world')
    scene.world = world
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (*linear(0x1a1220), 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100
    scene.eevee.taa_render_samples = samples
    scene.view_settings.view_transform = 'AgX'
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 88


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    models, output = args[0], args[1]
    samples = int(args[2]) if len(args) > 2 else 32
    heroes = args[3:] or list(POSES)
    for hero in heroes:
        import_hero(models, hero)
        low, high = pose_bounds()
        setup_scene(low, high, samples)
        bpy.context.scene.render.filepath = f'{output}/{hero}.webp'
        bpy.ops.render.render(write_still=True)
        print('portrait écrit', hero, [round(v, 2) for v in low], [round(v, 2) for v in high])


main()
