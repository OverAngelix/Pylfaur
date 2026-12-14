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

import kit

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


def attach(path, rig, skin_only=False, keep=None):
    """Ajoute des pièces d'un autre fichier sur le squelette, chaque sommet replacé d'après les os qu'il suit.

    skin_only : d'un corps entier, ne garder que ce que la tenue laisse voir (tête, cou, bouts des doigts).
    keep : à la place, ne garder que les sommets pour lesquels keep({os: poids}) est vrai.
    """
    parts = _import(path)
    other = next(o for o in parts if o.type == 'ARMATURE')
    offsets = {b.name: rig.data.bones[b.name].head_local - b.head_local for b in other.data.bones if b.name in rig.data.bones}
    meshes = []
    for obj in [o for o in parts if o.type == 'MESH']:
        if skin_only:
            _keep_skin(obj)
        elif keep:
            _keep_where(obj, keep)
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

    def shown(weights):
        head = sum(w for name, w in weights.items() if name in ('Head', 'neck_01'))
        tips = sum(w for name, w in weights.items() if name.startswith(FINGERTIPS))
        # Seuil bas : la peau passe un peu sous les mitaines, sans jour entre les deux.
        return head >= 0.45 or tips >= 0.12

    _keep_where(obj, shown)


def _keep_where(obj, shown):
    names = {group.index: group.name for group in obj.vertex_groups}
    hidden = [v.index for v in obj.data.vertices if not shown({names[g.group]: g.weight for g in v.groups})]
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
        _lighten(pieces[0])
        result.append(pieces[0])
    return result


def _lighten(obj):
    """Retire les couches des packs que rien n'utilise : environ un tiers du poids du fichier.

    Une seule carte de texture suffit ; les couleurs par sommet, toutes blanches sous une texture, ne servent qu'aux
    pièces peintes sans texture.
    """
    mesh = obj.data
    for layer in [layer for layer in mesh.uv_layers if not layer.active_render][::-1]:
        mesh.uv_layers.remove(layer)
    material = mesh.materials[0]
    textured = material.node_tree and any(node.type == 'TEX_IMAGE' for node in material.node_tree.nodes)
    keep = None if textured else mesh.color_attributes.render_color_index
    for index in reversed(range(len(mesh.color_attributes))):
        if index != keep:
            mesh.color_attributes.remove(mesh.color_attributes[index])


# --- Mains, os et accessoires ------------------------------------------------------

def grip(rig, side):
    """Repères d'une poignée tenue dans le poing, au repos : point, axe (côté pouce), avant de la main et paume."""
    bone = lambda name: rig.data.bones[f'{name}_{side}'].head_local
    wrist = bone('hand')
    knuckles = (bone('index_01') + bone('middle_01') + bone('pinky_01')) / 3
    along = (bone('index_01') - bone('pinky_01')).normalized()
    forward = (knuckles - wrist).normalized()
    forward = (forward - along * forward.dot(along)).normalized()
    palm = along.cross(forward).normalized()
    if palm.z > 0:
        palm = -palm
    return {'point': wrist.lerp(knuckles, 0.78) + palm * 0.032, 'along': along, 'forward': forward, 'palm': palm}


def add_bones(rig, bones):
    """bones : [(nom, parent, tête, queue)] dans le repère du squelette."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, parent, head, tail in bones:
        bone = rig.data.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        bone.parent = rig.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for bone in rig.pose.bones:
        bone.rotation_mode = 'QUATERNION'


class Gear:
    """Accessoires dessinés par nos scripts, réunis en un seul maillage qui suit les os."""

    def __init__(self, ink=0.0):
        self.part = kit.Part(ink=ink)
        self.weights = []

    def add(self, weights, bm, color, **options):
        """weights : un nom d'os, ou un {os: poids} par sommet de la forme."""
        each = [{weights: 1.0}] * len(bm.verts) if isinstance(weights, str) else list(weights)
        before = len(self.part.verts)
        self.part.add(bm, color, **options)
        # Avec un contour encré, la coque reprend les sommets de la forme : ils suivent les mêmes os.
        self.weights += each * ((len(self.part.verts) - before) // len(each))

    def strut(self, weights_a, weights_b, start, end, radius, color, sides=8, **options):
        """Barre ronde dont chaque bout suit son os : membrure d'arc, corde."""
        a, b = Vector(start), Vector(end)
        bm = kit.cylinder(radius, (b - a).length, sides)
        each = [{weights_b: 1.0} if v.co.z > 0 else {weights_a: 1.0} for v in bm.verts]
        turn = Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_euler()
        self.add(each, bm, color, at=tuple((a + b) / 2), rotate=tuple(turn), **options)

    def build(self, name, rig):
        obj = kit.node(name, self.part)
        obj.parent = rig
        groups = {}
        for index, weights in enumerate(self.weights):
            for bone, weight in weights.items():
                groups.setdefault(bone, obj.vertex_groups.new(name=bone)).add([index], weight, 'REPLACE')
        obj.modifiers.new('rig', 'ARMATURE').object = rig
        return obj


# --- Poses et animations --------------------------------------------------------

def _rest(rig):
    for bone in rig.pose.bones:
        bone.rotation_mode = 'QUATERNION'
        bone.location, bone.rotation_quaternion, bone.scale = (0, 0, 0), (1, 0, 0, 0), (1, 1, 1)


def _capture(rig):
    return {b.name: (b.location.copy(), b.rotation_quaternion.copy(), b.scale.copy()) for b in rig.pose.bones}


def _evaluate(rig, source, frame):
    """Met le squelette dans la pose d'une animation à une image."""
    _rest(rig)
    rig.animation_data_create()
    rig.animation_data.action = source
    rig.animation_data.action_slot = source.slots[0]
    bpy.context.scene.frame_set(int(frame))
    bpy.context.view_layer.update()
    pose = _capture(rig)
    rig.animation_data.action = None
    for bone in rig.pose.bones:
        bone.location, bone.rotation_quaternion, bone.scale = pose[bone.name]
    bpy.context.view_layer.update()


def _source(rig, source):
    """Pose de départ d'une clé : (animation, image), ou (pose, pose, t) pour passer peu à peu de l'une à l'autre."""
    if len(source) == 2:
        _evaluate(rig, action(source[0]), source[1])
        return
    first, second, t = source
    _evaluate(rig, action(first[0]), first[1])
    start = _capture(rig)
    _evaluate(rig, action(second[0]), second[1])
    end = _capture(rig)
    for bone in rig.pose.bones:
        (l0, r0, s0), (l1, r1, s1) = start[bone.name], end[bone.name]
        bone.location, bone.rotation_quaternion, bone.scale = l0.lerp(l1, t), r0.slerp(r1, t), s0.lerp(s1, t)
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


def _moved(rig, bone):
    """Transformation subie par un os depuis le repos : ce que suit un objet qu'il porte."""
    pose = rig.pose.bones[bone]
    return pose.matrix @ pose.bone.matrix_local.inverted()


def aim_held(rig, hand, axis, direction):
    """Oriente la main pour que l'axe `axis` (défini au repos) d'un objet tenu pointe dans une direction."""
    current = _moved(rig, hand).to_3x3() @ axis
    _turn(rig, hand, current.normalized().rotation_difference(Vector(direction).normalized()))


def _frame(axis, up):
    axis = Vector(axis).normalized()
    up = Vector(up) - axis * Vector(up).dot(axis)
    up.normalize()
    return Matrix((axis.cross(up), axis, up)).transposed()


def orient_held(rig, hand, axis, up, direction, upward):
    """Comme aim_held, en fixant aussi le second axe (de quel côté est la corde d'un arc)."""
    wanted = _frame(direction, upward) @ _frame(axis, up).inverted()
    current = _moved(rig, hand).to_quaternion()
    _turn(rig, hand, wanted.to_quaternion() @ current.inverted())


def reach(rig, side, target, pole):
    """Amène le poignet sur une cible en pliant le coude vers `pole`."""
    _limb(rig, *(f'{n}_{side}' for n in ('upperarm', 'lowerarm', 'hand')), target, pole)


def _limb(rig, upper, lower, end, target, pole):
    """Résolution à deux os : amène la tête de `end` sur une cible, l'articulation pliée vers `pole`."""
    upper, lower, hand = (rig.pose.bones[name] for name in (upper, lower, end))
    start = upper.head.copy()
    a, b = (lower.head - upper.head).length, (hand.head - lower.head).length
    span = Vector(target) - start
    distance = min(max(span.length, abs(a - b) + 1e-3), a + b - 1e-3)
    axis = span.normalized()
    bend = Vector(pole) - axis * Vector(pole).dot(axis)
    bend.normalize()
    cosine = max(-1.0, min(1.0, (a * a + distance * distance - b * b) / (2 * a * distance)))
    first = axis * cosine + bend * math.sqrt(1 - cosine * cosine)
    elbow = start + first * a
    aim(rig, upper.name, lower.name, first)
    aim(rig, lower.name, hand.name, start + axis * distance - elbow)


def curl(rig, side, hand, angles, fingers=('index', 'middle', 'ring', 'pinky')):
    """Plie les doigts vers la paume ; angles : un par phalange, en degrés."""
    turned = _moved(rig, f'hand_{side}').to_3x3()
    axis = (turned @ hand['forward']).cross(turned @ hand['palm']).normalized()
    for finger in fingers:
        for joint, degrees in enumerate(angles, start=1):
            _turn(rig, f'{finger}_0{joint}_{side}', Quaternion(axis, math.radians(degrees)))


FIST = (62, 78, 50)


def footing(rig, source, tweaks=None, hands=None):
    """Appuis des pieds (position et orientation) d'une pose, à garder ensuite avec la retouche 'plant'."""
    _source(rig, source)
    _adjust(rig, tweaks or {}, hands or {})
    return {side: rig.pose.bones[f'foot_{side}'].matrix.copy() for side in ('l', 'r')}


def reading(rig, source, tweaks=None, hands=None):
    """Directions des bras et avant-bras d'une pose, dans le format des retouches arm_*/forearm_*."""
    _source(rig, source)
    _adjust(rig, tweaks or {}, hands or {})
    bones = rig.pose.bones
    result = {}
    for side in ('l', 'r'):
        shoulder, elbow, wrist = (bones[f'{n}_{side}'].head for n in ('upperarm', 'lowerarm', 'hand'))
        result[f'arm_{side}'] = tuple((elbow - shoulder).normalized())
        result[f'forearm_{side}'] = tuple((wrist - elbow).normalized())
    return result


def _plant(rig, feet, tuck=0.0):
    """Repose les pieds sur leurs appuis (relevés de `tuck`), genoux pliés vers l'avant du bassin."""
    forward = _moved(rig, 'pelvis').to_3x3() @ Vector((0, -1, 0))
    for side, sign in (('l', 1), ('r', -1)):
        place = _moved(rig, 'root') @ Matrix.Translation((0, 0, tuck)) @ feet[side]
        _limb(rig, f'thigh_{side}', f'calf_{side}', f'foot_{side}', place.to_translation(), forward + Vector((0.15 * sign, 0, 0)))
        rig.pose.bones[f'foot_{side}'].matrix = place
        bpy.context.view_layer.update()


def _place(rig, side, point, target, orient, pole):
    """Amène un point porté par la main sur une cible : le bras puis la main, quelques fois jusqu'à converger."""
    for _ in range(4):
        offset = point() - rig.pose.bones[f'hand_{side}'].head
        reach(rig, side, target - offset, pole)
        orient()


def _archery(rig, hands, direction, draw=0.0, arrow=True, hold=True):
    """Tir à l'arc construit autour de la flèche : droite, sous l'œil, les deux mains posées dessus.

    direction : où part la flèche ; draw : 0 corde au repos, 1 corde à la joue ; hold : la main tient la corde.
    """
    bones = rig.pose.bones
    aim_at = Vector(direction).normalized()
    upright = (Vector((0, 0, 1)) - aim_at * aim_at.z).normalized()
    anchor = bones['Head'].head + Vector((-0.035, -0.085, 0.01))
    left, right = hands['l'], hands['r']

    # Bras d'arc presque tendu : on cherche jusqu'où porter la poignée le long de la flèche.
    shoulder = bones['upperarm_l'].head.copy()
    length = (bones['lowerarm_l'].head - shoulder).length + (bones['hand_l'].head - bones['lowerarm_l'].head).length
    grip_point = lambda: _moved(rig, 'hand_l') @ left['point']
    orient_bow = lambda: orient_held(rig, 'hand_l', left['along'], -left['forward'], upright, -aim_at)
    orient_bow()
    offset = grip_point() - bones['hand_l'].head
    near, far = 0.2, 1.1
    for _ in range(24):
        middle = (near + far) / 2
        wrist = anchor + aim_at * middle - upright * 0.035 - offset
        near, far = (middle, far) if (wrist - shoulder).length < length * 0.985 else (near, middle)
    target = anchor + aim_at * near - upright * 0.035
    _place(rig, 'l', grip_point, target, orient_bow, (0.4, 0.2, -1))
    curl(rig, 'l', left, FIST)

    rest = _moved(rig, 'hand_l') @ rig.data.bones['nock'].head_local
    pull = rest.lerp(anchor, draw)
    # La corde se prend sur les deuxièmes phalanges de l'index et du majeur.
    hook = lambda: (bones['index_02_r'].head + bones['middle_02_r'].head) / 2
    orient_hand = lambda: orient_held(rig, 'hand_r', right['along'], right['forward'], upright, aim_at)
    if hold:
        curl(rig, 'r', right, (18, 70, 55), ('index', 'middle'))
        curl(rig, 'r', right, FIST, ('ring', 'pinky'))
        orient_hand()
        _place(rig, 'r', hook, pull, orient_hand, (-0.55, 0.8, 0.1))
    else:
        # Après la décoche, la main continue vers l'arrière.
        curl(rig, 'r', right, (8, 12, 8))
        _place(rig, 'r', hook, anchor + Vector((-0.09, 0.12, 0.0)), orient_hand, (-0.8, 0.6, 0.1))

    bones['arrow'].scale = (1, 1, 1) if arrow else (0.001,) * 3
    if arrow:
        bones['nock'].matrix = Matrix.Translation(pull) @ bones['nock'].matrix.to_3x3().to_4x4()
        bpy.context.view_layer.update()
        line = (grip_point() + upright * 0.035 - pull).normalized()
        _turn(rig, 'arrow', (bones['arrow'].tail - bones['arrow'].head).normalized().rotation_difference(line))


def _adjust(rig, tweaks, hands):
    """Retouches d'une pose, dans l'ordre : tronc, bras, mains, accessoires, puis tout le corps.

    turn {os: degrés autour de la verticale}, lean {os: degrés vers l'avant}, arm_r/forearm_r/arm_l/forearm_l
    (directions), weapon (direction de l'arme), bow (direction, corde), archery (voir _archery), grip (mains refermées),
    orb (taille), plant (appuis de footing, relevés de tuck), size, lift (hauteur) et spin (corps).
    Le personnage regarde vers -Y, sa droite est vers -X.
    """
    bones = rig.pose.bones
    for name, degrees in tweaks.get('turn', {}).items():
        _turn(rig, name, Quaternion((0, 0, 1), math.radians(degrees)))
    for name, degrees in tweaks.get('lean', {}).items():
        _turn(rig, name, Quaternion((1, 0, 0), math.radians(degrees)))
    for side in ('r', 'l'):
        if f'arm_{side}' in tweaks:
            aim(rig, f'upperarm_{side}', f'lowerarm_{side}', tweaks[f'arm_{side}'])
        if f'forearm_{side}' in tweaks:
            aim(rig, f'lowerarm_{side}', f'hand_{side}', tweaks[f'forearm_{side}'])
    if 'bow' in tweaks:
        direction, string = tweaks['bow']
        orient_held(rig, 'hand_l', hands['l']['along'], -hands['l']['forward'], direction, string)
    if 'weapon' in tweaks:
        aim_held(rig, 'hand_r', hands['axis'], tweaks['weapon'])
    if 'nock' in bones:
        bones['arrow'].scale = (0.001,) * 3
    if 'archery' in tweaks:
        _archery(rig, hands, **tweaks['archery'])
    # grip_strength (0 à 1) : poing à moitié serré, quand la pose de départ tient déjà l'arme à moitié.
    strength = tweaks.get('grip_strength', 1.0)
    for side in tweaks.get('grip', ()):
        curl(rig, side, hands[side], tuple(a * strength for a in FIST))
        curl(rig, side, hands[side], tuple(a * strength for a in (25, 35, 20)), ('thumb',))
    # Boule d'énergie de chaque main : 'orb' à gauche (la main des sorts), 'orb_r' à droite (celle du lancer).
    for name in ('orb', 'orb_r'):
        if name in bones:
            bones[name].scale = (max(0.001, tweaks.get(name, 0.001)),) * 3
    if 'plant' in tweaks:
        _plant(rig, tweaks['plant'], tweaks.get('tuck', 0.0))
    if 'size' in tweaks:
        bones['root'].scale = (tweaks['size'],) * 3
        # Sans cette mise à jour, la rotation suivante repartirait de l'ancienne matrice et annulerait la taille.
        bpy.context.view_layer.update()
    if 'lift' in tweaks:
        bones['root'].matrix = Matrix.Translation((0, 0, tweaks['lift'])) @ bones['root'].matrix
        bpy.context.view_layer.update()
    if 'spin' in tweaks:
        _turn(rig, 'root', Quaternion((0, 0, 1), math.radians(tweaks['spin'])))
    bpy.context.view_layer.update()


def compose(rig, name, keys, hands=None):
    """Nouvelle animation : keys = [(image, source, retouches)], source comme pour _source."""
    poses = []
    for frame, source, tweaks in keys:
        _source(rig, source)
        _adjust(rig, tweaks, hands or {})
        poses.append((frame, _capture(rig)))

    result = bpy.data.actions.new(name)
    rig.animation_data.action = result
    previous = {}
    for frame, pose in poses:
        for bone in rig.pose.bones:
            location, rotation, scale = pose[bone.name]
            if bone.name in previous:
                rotation.make_compatible(previous[bone.name])
            previous[bone.name] = rotation
            bone.location, bone.rotation_quaternion, bone.scale = location, rotation, scale
            for channel in ('location', 'rotation_quaternion', 'scale'):
                bone.keyframe_insert(channel, frame=frame)
    rig.animation_data.action = None
    _hold_feet(rig, result, [(frame, tweaks) for frame, _, tweaks in keys])
    return result


LEGS = tuple(f'{bone}_{side}' for side in ('l', 'r') for bone in ('thigh', 'calf', 'foot'))


def _grounded(start, end):
    """Deux clés aux mêmes appuis, sans que le corps ne bouge d'un bloc entre elles."""
    if 'plant' not in start or start.get('plant') is not end.get('plant'):
        return False
    if any(key in tweaks for tweaks in (start, end) for key in ('lift', 'tuck')):
        return False
    return start.get('spin', 0) == end.get('spin', 0) and start.get('size', 1) == end.get('size', 1)


def _hold_feet(rig, result, keys):
    """Entre deux clés posées au sol, l'interpolation ferait glisser les pieds : on recale les jambes image par image."""
    scene = bpy.context.scene
    for (start, tweaks), (end, following) in zip(keys, keys[1:]):
        if not _grounded(tweaks, following):
            continue
        for frame in range(start + 1, end):
            rig.animation_data.action = result
            rig.animation_data.action_slot = result.slots[0]
            scene.frame_set(frame)
            bpy.context.view_layer.update()
            pose = _capture(rig)
            rig.animation_data.action = None
            for bone in rig.pose.bones:
                bone.location, bone.rotation_quaternion, bone.scale = pose[bone.name]
            bpy.context.view_layer.update()
            _plant(rig, tweaks['plant'])
            legs = {name: (rig.pose.bones[name].location.copy(), rig.pose.bones[name].rotation_quaternion.copy()) for name in LEGS}
            rig.animation_data.action = result
            rig.animation_data.action_slot = result.slots[0]
            for name, (location, rotation) in legs.items():
                bone = rig.pose.bones[name]
                rotation.make_compatible(pose[name][1])
                bone.location, bone.rotation_quaternion = location, rotation
                bone.keyframe_insert('location', frame=frame)
                bone.keyframe_insert('rotation_quaternion', frame=frame)
            rig.animation_data.action = None


def sequence(*sources, step=2):
    """Clés qui rejouent plusieurs animations à la suite, pour n'en faire qu'une."""
    keys, offset = [], 0
    for source in sources:
        start, end = action(source).frame_range
        frames = list(range(int(start), int(end), step)) + [int(end)]
        keys += [(offset + frame - int(start), (source, frame), {}) for frame in frames]
        offset += int(end - start) + step
    return keys


def publish(rig, clips, hidden=()):
    """clips : {nom dans le jeu: animation}. Chaque clip devient une piste, seule exportée.

    `hidden` : os d'accessoires réduits à rien tant qu'une animation ne les montre pas.
    """
    rig.animation_data_create()
    rig.animation_data.action = None
    for track in list(rig.animation_data.nla_tracks):
        rig.animation_data.nla_tracks.remove(track)
    for name, source in clips.items():
        copy = source.copy()
        # Les animations des bibliothèques ignorent nos accessoires : on les y réduit à rien.
        channels = copy.layers[0].strips[0].channelbags[0].fcurves
        for bone in hidden:
            if not any(curve.data_path == f'pose.bones["{bone}"].scale' for curve in channels):
                rig.animation_data.action = copy
                rig.animation_data.action_slot = copy.slots[0]
                rig.pose.bones[bone].scale = (0.001,) * 3
                rig.pose.bones[bone].keyframe_insert('scale', frame=int(copy.frame_range[0]))
                rig.animation_data.action = None
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, copy)
        strip.action_slot = copy.slots[0]
    _rest(rig)
    # Lu à l'export : ces os sont cachés dans la pose par défaut du fichier.
    bpy.context.scene['hidden_bones'] = ','.join(hidden)


def fit(rig, meshes, height=HEIGHT):
    """Met le personnage à la taille du jeu (l'échelle est portée par le squelette)."""
    top = max((obj.matrix_world @ v.co).z for obj in meshes for v in obj.data.vertices)
    rig.scale = (height / top,) * 3
    return height / top
