"""Jetons de l'éditeur : la tête d'un gardien ou d'un héros, rendue d'après son GLB sur fond transparent.

Lancé par tokens.ts : blender -b --python tokens.py -- <dossier des GLB> <dossier des jetons> <échantillons> <objet>...
Un objet est un identifiant du catalogue sans le style : guardian-soldier, hero-sword...
Même éclairage que les portraits des héros (clé chaude, contre-jour rouge, fill froid).
"""

import math
import sys

import bpy
import mathutils

SIZE = 256


def linear(color):
    def channel(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return (channel((color >> 16) & 255), channel((color >> 8) & 255), channel(color & 255))


def load(directory, name):
    """Le personnage dans sa pose d'attente ; renvoie son squelette."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{directory}/e-{name}.glb')
    armature = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    # Les accessoires cachés au repos (boules, flèches) n'ont pas de parent : hors de l'image.
    for ob in bpy.data.objects:
        if ob.type == 'MESH' and ob.parent is None:
            ob.hide_render = True
    action = bpy.data.actions.get('idle')
    if action:
        armature.animation_data.action = action
        if armature.animation_data.action_slot is None and action.slots:
            armature.animation_data.action_slot = action.slots[0]
    bpy.context.scene.frame_set(0)
    bpy.context.view_layer.update()
    return armature


def light(name, energy, color, rotation):
    data = bpy.data.lights.new(name, 'SUN')
    data.energy = energy
    data.color = linear(color)
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    ob.rotation_euler = tuple(math.radians(a) for a in rotation)


def camera(target, elevation, span):
    """Caméra orthographique devant le personnage (il regarde vers -Y), levée de `elevation` degrés, cadrant `span` unités."""
    data = bpy.data.cameras.new('camera')
    data.type = 'ORTHO'
    data.ortho_scale = span
    ob = bpy.data.objects.new('camera', data)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.scene.camera = ob
    angle = math.radians(elevation)
    ob.location = target + mathutils.Vector((0, -math.cos(angle), math.sin(angle))) * 6
    ob.rotation_euler = (target - ob.location).to_track_quat('-Z', 'Y').to_euler()


def render(path, samples):
    scene = bpy.context.scene
    light('key', 3.2, 0xFFD2B0, (60, 0, -30))
    light('rim', 4.0, 0xFF3A28, (70, 0, 150))
    light('fill', 1.4, 0x8AA0FF, (80, 0, 40))
    world = bpy.data.worlds.new('world')
    scene.world = world
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (*linear(0x1A1220), 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100
    scene.eevee.taa_render_samples = samples
    scene.view_settings.view_transform = 'AgX'
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 85
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    models, output, samples = args[0], args[1], int(args[2])
    for name in args[3:]:
        armature = load(models, name)
        # Tête et épaules, de face, un peu d'en haut.
        head = armature.matrix_world @ armature.pose.bones['Head'].head
        camera(head + mathutils.Vector((0, 0, 0.05)), 12, 0.42)
        render(f'{output}/{name}.webp', samples)
        print('jeton écrit', name)


main()
