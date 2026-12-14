"""Assemblage d'un héros à partir des packs CC0 de Quaternius (voir docs/modeles.md) : tenue, tête, cheveux,
animations de leurs bibliothèques et retouches de pose. Les packs restent hors du dépôt, dans engine/vendor/.

Le squelette de référence est celui de la tenue : mêmes os que les bibliothèques, donc mêmes animations.
"""

import math
import os

import bmesh
import bpy
import numpy
from mathutils import Matrix, Quaternion, Vector

VENDOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'vendor', 'quaternius')
BASE = os.path.join(VENDOR, 'base', 'Universal Base Characters[Standard]')
OUTFITS = os.path.join(VENDOR, 'outfits', 'Modular Character Outfits - Fantasy[Standard]')
LIBRARIES = (
    os.path.join(VENDOR, 'anim1', 'Universal Animation Library[Standard]', 'Unreal-Godot', 'UAL1_Standard.glb'),
    os.path.join(VENDOR, 'anim2', 'Universal Animation Library 2[Standard]', 'Unreal-Godot', 'UAL2_Standard.glb'),
)
# Taille d'un héros dans le jeu, en cases.
HEIGHT = 1.24


def _import(path):
    if not os.path.exists(path):
        raise FileNotFoundError(f'Pack manquant : {path}\nTélécharge les packs de Quaternius (docs/modeles.md).')
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    added = [o for o in bpy.data.objects if o not in before]
    # Repères d'affichage des os, inutiles.
    for obj in [o for o in added if o.name.startswith('Icosphere')]:
        added.remove(obj)
        bpy.data.objects.remove(obj)
    return added


def load_animations():
    for path in LIBRARIES:
        for obj in _import(path):
            bpy.data.objects.remove(obj)


def action(name):
    found = bpy.data.actions.get(name) or next((a for a in bpy.data.actions if a.name.startswith(name + '_Arma')), None)
    if found is None:
        raise KeyError(f'Animation inconnue : {name}')
    return found


def outfit(name, keep):
    """Importe une tenue complète : son squelette et les pièces dont le nom contient un des mots de `keep`."""
    parts = _import(os.path.join(OUTFITS, 'Exports', 'glTF (Godot-Unreal)', 'Outfits', f'{name}.gltf'))
    rig = next(o for o in parts if o.type == 'ARMATURE')
    meshes = []
    for obj in [o for o in parts if o.type == 'MESH']:
        if any(word in obj.name for word in keep):
            if obj.data.shape_keys:
                obj.shape_key_clear()
            meshes.append(obj)
        else:
            bpy.data.objects.remove(obj)
    rig.animation_data_clear()
    return rig, meshes


def attach(path, rig, skin_only=False):
    """Ajoute des pièces d'un autre fichier sur le squelette, chaque sommet replacé d'après les os qu'il suit.

    skin_only : d'un corps entier, ne garder que ce que la tenue laisse voir (tête, cou, bouts des doigts).
    """
    parts = _import(path)
    other = next(o for o in parts if o.type == 'ARMATURE')
    offsets = {b.name: rig.data.bones[b.name].head_local - b.head_local for b in other.data.bones if b.name in rig.data.bones}
    meshes = []
    for obj in [o for o in parts if o.type == 'MESH']:
        if skin_only:
            _keep_skin(obj)
        world = obj.matrix_world.copy()
        obj.parent = rig
        obj.matrix_world = world
        names = {group.index: group.name for group in obj.vertex_groups}
        for vertex in obj.data.vertices:
            total = sum(g.weight for g in vertex.groups)
            if total > 0:
                vertex.co += sum((offsets.get(names[g.group], Vector()) * g.weight for g in vertex.groups), Vector()) / total
        for modifier in obj.modifiers:
            if modifier.type == 'ARMATURE':
                modifier.object = rig
        meshes.append(obj)
    bpy.data.objects.remove(other)
    return meshes


FINGERTIPS = tuple(f'{finger}_0{joint}' for finger in ('thumb', 'index', 'middle', 'ring', 'pinky') for joint in (2, 3, 4))


def _keep_skin(obj):
    """Retire d'un corps tout ce que la tenue couvre."""
    names = {group.index: group.name for group in obj.vertex_groups}

    def shown(vertex):
        head = sum(g.weight for g in vertex.groups if names[g.group] in ('Head', 'neck_01'))
        tips = sum(g.weight for g in vertex.groups if names[g.group].startswith(FINGERTIPS))
        return head >= 0.45 or tips >= 0.3

    hidden = [v.index for v in obj.data.vertices if not shown(v)]
    if not hidden or len(hidden) == len(obj.data.vertices):
        return
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in hidden], context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()


def simplify(obj, ratio):
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new('lighter', 'DECIMATE')
    modifier.ratio = ratio
    bpy.ops.object.modifier_move_to_index(modifier=modifier.name, index=0)
    bpy.ops.object.modifier_apply(modifier=modifier.name)


# --- Textures et matières ------------------------------------------------------

def texture(path, size, recolor=None, tint=None):
    """Texture réduite, éventuellement recolorée : on garde la couleur seule, sans relief ni reflets."""
    image = bpy.data.images.load(path)
    image.scale(size, size)
    pixels = numpy.empty(size * size * 4, dtype=numpy.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(-1, 4)
    rgb = pixels[:, :3]
    if recolor:
        rgb = _shift_hue(rgb, *recolor)
    if tint:
        rgb = numpy.clip(rgb * numpy.array(tint, dtype=numpy.float32), 0, 1)
    result = bpy.data.images.new(f'{os.path.splitext(os.path.basename(path))[0]}_game', size, size, alpha=True)
    result.pixels.foreach_set(numpy.concatenate([rgb, pixels[:, 3:]], axis=1).astype(numpy.float32).ravel())
    result.pack()
    bpy.data.images.remove(image)
    return result


def _shift_hue(rgb, low, high, target, value=1.0):
    """Remplace les teintes entre low et high (0 à 1) par `target`, sans toucher au cuir ni à la peau."""
    r, g, b = rgb[:, 0], rgb[:, 1], rgb[:, 2]
    top, bottom = rgb.max(axis=1), rgb.min(axis=1)
    span = top - bottom
    safe = numpy.where(span > 1e-5, span, 1)
    hue = numpy.where(top == r, ((g - b) / safe) % 6, numpy.where(top == g, (b - r) / safe + 2, (r - g) / safe + 4)) / 6
    saturation = numpy.where(top > 1e-5, span / numpy.where(top > 1e-5, top, 1), 0)
    picked = (hue >= low) & (hue <= high) & (saturation > 0.25)
    brightness = numpy.clip(top * value, 0, 1)
    sector = target * 6
    index = int(sector) % 6
    fraction = sector - int(sector)
    p = brightness * (1 - saturation)
    q = brightness * (1 - saturation * fraction)
    t = brightness * (1 - saturation * (1 - fraction))
    table = ((brightness, t, p), (q, brightness, p), (p, brightness, t), (p, q, brightness), (t, p, brightness), (brightness, p, q))
    shifted = numpy.stack(table[index], axis=1)
    return numpy.where(picked[:, None], shifted, rgb)


def material(name, image, two_sided=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = not two_sided
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = 0.85
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    mat.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    return mat


def paint(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def merge(meshes):
    """Fusionne les pièces de même matière : un appel de dessin chacune au lieu d'un par pièce."""
    groups = {}
    for obj in meshes:
        groups.setdefault(obj.data.materials[0].name, []).append(obj)
    result = []
    for pieces in groups.values():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in pieces:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = pieces[0]
        if len(pieces) > 1:
            bpy.ops.object.join()
        result.append(pieces[0])
    return result


# --- Poses et animations --------------------------------------------------------

def _evaluate(rig, source, frame):
    """Pose d'une animation à une image : les canaux de chaque os."""
    rig.animation_data_create()
    rig.animation_data.action = source
    rig.animation_data.action_slot = source.slots[0]
    bpy.context.scene.frame_set(int(frame))
    bpy.context.view_layer.update()
    pose = {b.name: (b.location.copy(), b.rotation_quaternion.copy()) for b in rig.pose.bones}
    rig.animation_data.action = None
    return pose


def _set(rig, pose):
    for bone in rig.pose.bones:
        bone.location, bone.rotation_quaternion = pose[bone.name]
    bpy.context.view_layer.update()


def _turn(rig, name, rotation):
    """Tourne un os (et sa descendance) autour de sa tête, dans le repère du squelette."""
    bone = rig.pose.bones[name]
    head = bone.head.copy()
    bone.matrix = Matrix.Translation(head) @ rotation.to_matrix().to_4x4() @ Matrix.Translation(-head) @ bone.matrix
    bpy.context.view_layer.update()


def aim(rig, name, child, direction):
    """Pointe le segment qui va de l'os `name` à l'os `child` dans une direction."""
    current = (rig.pose.bones[child].head - rig.pose.bones[name].head).normalized()
    _turn(rig, name, current.rotation_difference(Vector(direction).normalized()))


def aim_held(rig, hand, axis, direction):
    """Oriente la main pour que l'axe `axis` (défini au repos) d'un objet tenu pointe dans une direction."""
    bone = rig.pose.bones[hand]
    current = (bone.matrix @ bone.bone.matrix_local.inverted()).to_3x3() @ axis
    _turn(rig, hand, current.normalized().rotation_difference(Vector(direction).normalized()))


def compose(rig, name, keys, grip_axis=None):
    """Nouvelle animation : keys = [(image, (animation, image), retouches)].

    Retouches : 'arm_r', 'forearm_r', 'arm_l', 'forearm_l' (directions), 'weapon' (direction de l'arme),
    'spin' (degrés autour de la verticale). Le personnage regarde vers -Y, sa droite est vers -X.
    """
    poses = []
    for frame, (source, at), tweaks in keys:
        _set(rig, _evaluate(rig, action(source), at))
        for side in ('r', 'l'):
            if f'arm_{side}' in tweaks:
                aim(rig, f'upperarm_{side}', f'lowerarm_{side}', tweaks[f'arm_{side}'])
            if f'forearm_{side}' in tweaks:
                aim(rig, f'lowerarm_{side}', f'hand_{side}', tweaks[f'forearm_{side}'])
        if 'weapon' in tweaks:
            aim_held(rig, 'hand_r', grip_axis, tweaks['weapon'])
        if 'spin' in tweaks:
            _turn(rig, 'root', Quaternion((0, 0, 1), math.radians(tweaks['spin'])))
        poses.append((frame, {b.name: (b.location.copy(), b.rotation_quaternion.copy()) for b in rig.pose.bones}))

    result = bpy.data.actions.new(name)
    rig.animation_data.action = result
    previous = {}
    for frame, pose in poses:
        for bone in rig.pose.bones:
            location, rotation = pose[bone.name]
            if bone.name in previous:
                rotation.make_compatible(previous[bone.name])
            previous[bone.name] = rotation
            bone.location, bone.rotation_quaternion = location, rotation
            bone.keyframe_insert('location', frame=frame)
            bone.keyframe_insert('rotation_quaternion', frame=frame)
    rig.animation_data.action = None
    return result


def publish(rig, clips):
    """clips : {nom dans le jeu: animation}. Chaque clip devient une piste, seule exportée."""
    rig.animation_data_create()
    rig.animation_data.action = None
    for track in list(rig.animation_data.nla_tracks):
        rig.animation_data.nla_tracks.remove(track)
    for name, source in clips.items():
        copy = source.copy()
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, copy)
        strip.action_slot = copy.slots[0]
    for bone in rig.pose.bones:
        bone.location, bone.rotation_quaternion, bone.scale = (0, 0, 0), (1, 0, 0, 0), (1, 1, 1)


def fit(rig, meshes):
    """Met le héros à la taille du jeu (l'échelle est portée par le squelette)."""
    top = max((obj.matrix_world @ v.co).z for obj in meshes for v in obj.data.vertices)
    rig.scale = (HEIGHT / top,) * 3
    return HEIGHT / top
