"""Gardiens du château : un corps de garde au visage caché, sur les packs CC0 de Quaternius (voir docs/modeles.md).

Ils sont nombreux dans un château : corps réduit à environ 2 000 triangles, couleurs aplaties sur les sommets (la texture
du pack ne sert qu'à choisir le ton de chaque face) et contour encré, comme le château. La couleur de chacun suit son
affinité, comme les classes de héros : bleu la mêlée, vert la distance, violet la magie ; le chef, neutre, est rouge.
"""

import math
import os

import bmesh
import bpy
import numpy
from mathutils import Euler, Matrix, Vector

import kit
import quaternius as q

RED = 0xFF2F22
CHARCOAL = 0x26282E
IRON = 0x4C525E
STEEL = 0x8C93A0
# Corps (avant pièces) et largeur du trait, en unités du jeu.
BODY_TRIANGLES = 1700
INK = 0.008
HANDS = ('lowerarm_', 'hand_', 'thumb_', 'index_', 'middle_', 'ring_', 'pinky_')
SLATE = 0x3A3E48


def _weight(weights, prefixes):
    return sum(w for name, w in weights.items() if name.startswith(prefixes))


def _base_image(obj):
    for mat in obj.data.materials:
        if not mat or not mat.node_tree:
            continue
        for node in mat.node_tree.nodes:
            if node.type == 'TEX_IMAGE' and node.image and 'Normal' not in node.image.name and 'ORM' not in node.image.name:
                return node.image
    return None


def _pixels(image, size=256):
    copy = image.copy()
    copy.scale(size, size)
    pixels = numpy.empty(size * size * 4, dtype=numpy.float32)
    copy.pixels.foreach_get(pixels)
    bpy.data.images.remove(copy)
    return pixels.reshape(size, size, 4)[:, :, :3]


def _tone(rgb):
    """Ton d'une couleur du pack : 0 sombre (cuir, ombres), 1 moyen, 2 clair (toile)."""
    light = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
    return 0 if light < 0.07 else 1 if light < 0.22 else 2


def bake(obj, tones):
    """Une couleur par face, tirée de la texture au centre de la face puis remplacée par tones[ton]."""
    mesh = obj.data
    image = _base_image(obj)
    pixels = _pixels(image) if image else None
    uv = mesh.uv_layers.active
    picked = []
    for polygon in mesh.polygons:
        tone = 1
        if pixels is not None and uv is not None:
            size = pixels.shape[0]
            centre = sum((uv.data[i].uv for i in polygon.loop_indices), Vector((0, 0))) / polygon.loop_total
            x = min(size - 1, max(0, int((centre.x % 1) * size)))
            y = min(size - 1, max(0, int((centre.y % 1) * size)))
            tone = _tone(pixels[y, x])
        picked.append(tone)
    picked = _smooth_tones(mesh, picked)
    colors = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for polygon, tone in zip(mesh.polygons, picked):
        color = (*kit.linear(tones[tone]), 1)
        for loop in polygon.loop_indices:
            colors.data[loop].color = color
    mesh.color_attributes.active_color = colors
    mesh.color_attributes.render_color_index = mesh.color_attributes.find('Col')
    mesh.materials.clear()
    mesh.materials.append(kit._material('paint'))


def _smooth_tones(mesh, tones, rounds=2):
    """Chaque face prend le ton le plus courant autour d'elle : plus d'éclats isolés après la réduction du maillage."""
    by_edge = {}
    for polygon in mesh.polygons:
        for key in polygon.edge_keys:
            by_edge.setdefault(key, []).append(polygon.index)
    neighbours = [set() for _ in mesh.polygons]
    for faces in by_edge.values():
        for a in faces:
            neighbours[a].update(f for f in faces if f != a)
    for _ in range(rounds):
        tones = [max((0, 1, 2), key=lambda t: (sum(tones[n] == t for n in near) + (tones[i] == t) * 1.5)) for i, near in enumerate(neighbours)]
    return tones


def ink(obj, width):
    """Contour encré : coque gonflée et retournée, qui suit les mêmes os que le corps."""
    mesh = obj.data
    mesh.materials.append(kit._material(kit.INK))
    slot = len(mesh.materials) - 1
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    deform = bm.verts.layers.deform.verify()
    originals = list(bm.verts)
    faces = list(bm.faces)
    copies = {}
    for vertex in originals:
        copy = bm.verts.new(vertex.co + vertex.normal * width)
        for group, weight in vertex[deform].items():
            copy[deform][group] = weight
        copies[vertex] = copy
    for face in faces:
        corners = [copies[v] for v in reversed(face.verts)]
        if len(set(corners)) < 3:
            continue
        try:
            shell = bm.faces.new(corners)
        except ValueError:
            continue
        shell.material_index = slot
        shell.smooth = False
    bm.to_mesh(mesh)
    bm.free()


# Pièces du rôdeur trop fines pour survivre à la réduction (sangles, boucles) : retirées.
FRAGILE = ('Bracer', 'Belts', 'Kneepads', 'KneePads')


def body(outfit, keep, tones, gloves, height=q.HEIGHT, female=False, dark=('Feet',)):
    """Tenue du pack réduite et repeinte, mains gantées, tête retirée (un casque ou une capuche la remplace).

    Renvoie le squelette, l'échelle, le maillage et la tête (centre et demi-tailles, dans le repère du squelette).
    """
    rig, clothes = q.outfit(outfit, keep)
    for obj in [o for o in clothes if any(word in o.name for word in FRAGILE)]:
        clothes.remove(obj)
        bpy.data.objects.remove(obj)
    figure = 'Superhero_Female_FullBody.gltf' if female else 'Superhero_Male_FullBody.gltf'
    skin = q.attach(os.path.join(q.BASE, 'Base Characters', 'Godot - UE', figure), rig,
                    keep=lambda w: _weight(w, ('Head', 'neck_01')) >= 0.45 or _weight(w, HANDS) >= 0.3)
    scale = q.fit(rig, clothes + skin, height)

    to_rig = lambda obj, co: rig.matrix_world.inverted() @ obj.matrix_world @ co
    points = []
    for obj in skin:
        names = {g.index: g.name for g in obj.vertex_groups}
        points += [to_rig(obj, v.co) for v in obj.data.vertices if _weight({names[g.group]: g.weight for g in v.groups}, ('Head',)) >= 0.5]
    low = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    high = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    head = {'centre': (low + high) / 2, 'size': (high - low) / 2}
    for obj in skin:
        q._keep_where(obj, lambda w: _weight(w, HANDS) >= 0.3)

    total = sum(len(p.vertices) - 2 for obj in clothes + skin for p in obj.data.polygons)
    for obj in clothes + skin:
        q.simplify(obj, min(1.0, BODY_TRIANGLES / total))
    for obj in clothes:
        # Bottes et autres pièces sombres : jamais de la couleur vive.
        bake(obj, (tones[0], tones[1], tones[1]) if any(word in obj.name for word in dark) else tones)
    for obj in skin:
        bake(obj, (gloves, gloves, gloves))
    merged = q.merge(clothes + skin)
    assert len(merged) == 1, [o.name for o in merged]
    ink(merged[0], INK / scale)
    return rig, scale, merged[0], head


class Armour:
    """Pièces d'un gardien (casque, plaques, armes) dessinées en unités du jeu, posées sur ses os, encrées."""

    def __init__(self, rig, scale):
        self.rig = rig
        self.scale = scale
        self.unit = 1 / scale
        self.gear = q.Gear(ink=INK / scale)

    def at(self, anchor, offset=(0, 0, 0), rotate=(0, 0, 0)):
        """Du repère d'une pièce (unités du jeu) au squelette : posée en `anchor` (squelette) + `offset` (jeu)."""
        return Matrix.Translation(Vector(anchor) + Vector(offset) * self.unit) @ Euler(rotate).to_matrix().to_4x4() @ Matrix.Scale(self.unit, 4)

    def bone(self, name):
        return self.rig.data.bones[name].head_local.copy()

    def add(self, bone, bm, color, matrix, glow=False, smooth=False):
        bm.transform(matrix)
        if glow:
            self.gear.add(bone, bm, color, material=kit.glow(color), ink=0)
        else:
            self.gear.add(bone, bm, color, smooth=smooth)

    def build(self):
        return self.gear.build('armour', self.rig)


def grip_matrix(armour, side='r'):
    """Repère d'une arme tenue dans le poing (poignée à l'origine, lame vers -Y, plat selon Z), et les repères de la main."""
    hand = q.grip(armour.rig, side)
    back = -hand['along']
    turn = Matrix((back.cross(hand['forward']), back, hand['forward'])).transposed().to_4x4()
    return Matrix.Translation(hand['point']) @ turn @ Matrix.Scale(armour.unit, 4), hand


def helmet(armour, head, crest):
    """Casque fermé à visière rouge : le visage ne se voit pas."""
    s = head['size'] * armour.scale
    r = max(s.x, s.z) * 1.15
    c = head['centre']
    armour.add('Head', kit.ball(r, 2, squash=1.06), IRON, armour.at(c, (0, 0.006, 0.006)), smooth=True)
    armour.add('Head', kit.box(r * 1.6, r * 0.6, r * 1.15, r * 0.15, 2), CHARCOAL, armour.at(c, (0, -r * 0.6, -r * 0.22)))
    armour.add('Head', kit.box(r * 1.25, r * 0.1, r * 0.14), RED, armour.at(c, (0, -r * 0.93, r * 0.02)), glow=True)
    armour.add('Head', kit.box(r * 0.22, r * 1.8, r * 0.3, r * 0.05), crest, armour.at(c, (0, r * 0.05, r * 1.0)))


def pauldrons(armour, color, size=1.0):
    for side, sign in (('l', 1), ('r', -1)):
        anchor = armour.bone(f'upperarm_{side}')
        armour.add(f'upperarm_{side}', kit.box(0.1 * size, 0.12 * size, 0.045 * size, 0.012), color, armour.at(anchor, (sign * 0.015, 0, 0.035)))
        armour.add(f'upperarm_{side}', kit.box(0.1 * size, 0.012, 0.012), RED, armour.at(anchor, (sign * 0.015, -0.061 * size, 0.045)), glow=True)


def chest_plate(armour, color):
    anchor = armour.bone('spine_03')
    armour.add('spine_03', kit.box(0.19, 0.05, 0.15, 0.015), color, armour.at(anchor, (0, -0.075, 0.02)))
    armour.add('spine_03', kit.box(0.022, 0.012, 0.1), RED, armour.at(anchor, (0, -0.1, 0.02)), glow=True)


def short_sword(armour, place, length=0.34):
    piece = lambda offset, rotate=(0, 0, 0): place @ Matrix.Translation(offset) @ Euler(rotate).to_matrix().to_4x4()
    armour.add('hand_r', kit.cylinder(0.011, 0.1, 8), CHARCOAL, piece((0, 0.03, 0), (math.pi / 2, 0, 0)))
    armour.add('hand_r', kit.box(0.09, 0.022, 0.026), IRON, piece((0, -0.025, 0)))
    armour.add('hand_r', kit.box(0.036, length, 0.008), STEEL, piece((0, -0.04 - length / 2, 0)))
    armour.add('hand_r', kit.box(0.006, length * 0.8, 0.011), RED, piece((0, -0.04 - length * 0.45, 0)), glow=True)


def hood_face(armour, head):
    """Sous une capuche : tête sombre et masque à deux fentes rouges."""
    s = head['size'] * armour.scale
    r = max(s.x, s.z)
    c = head['centre']
    # Assez petite pour rester dans la capuche, même vue de dos.
    armour.add('Head', kit.ball(r * 0.78, 2), CHARCOAL, armour.at(c, (0, -r * 0.12, -r * 0.05)), smooth=True)
    armour.add('Head', kit.box(r * 1.35, r * 0.35, r * 1.2, r * 0.12, 2), IRON, armour.at(c, (0, -r * 0.72, -r * 0.12)))
    for side in (-1, 1):
        armour.add('Head', kit.box(r * 0.34, r * 0.1, r * 0.1), RED, armour.at(c, (side * r * 0.3, -r * 0.92, r * 0.08)), glow=True)


def held(rig, hands, source, grips, step=2, **tweaks):
    """Un clip des bibliothèques rejoué image par image, poings refermés sur ce qu'ils tiennent."""
    return q.compose(rig, f'{source}Held', [(f, src, {'grip': grips, **tweaks}) for f, src, _ in q.sequence(source, step=step)], hands)


def finish(rig, clips, hidden=()):
    # Corps et pièces en un seul maillage : un appel de dessin par matière (peinture, encre, lueurs).
    meshes = [o for o in rig.children if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    q.publish(rig, {**clips, 'hurt': clips.get('hurt', q.action('Hit_Chest')), 'death': q.action('Death01')}, hidden=hidden)


# --- Les six gardiens -------------------------------------------------------------
# Couleurs : affinité du triangle (bleu mêlée, vert distance, violet magie), comme les héros ; le chef est neutre.

SOLDIER = 0x2F6FE0
SHIELD = 0x23468F
BOWMAN = 0x2FA860
PRIEST = 0xC9B8FF
DARKMAGE = 0x5B2A9E
CHIEF = 0xB0222F


def soldier():
    """Soldat : casque fermé, plastron, épée courte."""
    q.load_animations()
    rig, scale, _, head = body('Male_Peasant', ('Arms', 'Body', 'Legs', 'Feet'), (CHARCOAL, SLATE, SOLDIER), IRON)
    armour = Armour(rig, scale)
    helmet(armour, head, SOLDIER)
    pauldrons(armour, IRON)
    chest_plate(armour, kit.shade(SOLDIER, 0.8))
    place, hand = grip_matrix(armour)
    short_sword(armour, place)
    armour.build()
    hands = {'r': hand, 'l': q.grip(rig, 'l'), 'axis': hand['along']}
    finish(rig, {
        'idle': held(rig, hands, 'Idle_Loop', ('r',), step=3),
        'move': held(rig, hands, 'Jog_Fwd_Loop', ('r',)),
        'attack': q.compose(rig, 'strike', q.sequence('Sword_Regular_A', 'Sword_Regular_A_Rec'), hands),
    })


def tower_shield(armour, color):
    """Grand bouclier-dalle au bras gauche : béton, bandes de couleur, liseré rouge."""
    place, _ = grip_matrix(armour, 'l')
    piece = lambda offset: place @ Matrix.Translation(offset)
    # Repère de la poignée : y le long de la poignée, z vers les doigts ; le bouclier est du côté -x, devant l'avant-bras.
    armour.add('hand_l', kit.box(0.035, 0.36, 0.52, 0.01), 0x8A877F, piece((-0.06, 0, -0.08)))
    armour.add('hand_l', kit.box(0.04, 0.37, 0.07), color, piece((-0.062, 0, 0.1)))
    armour.add('hand_l', kit.box(0.04, 0.37, 0.07), color, piece((-0.062, 0, -0.26)))
    armour.add('hand_l', kit.box(0.012, 0.03, 0.4), RED, piece((-0.082, 0, -0.08)), glow=True)


def mace(armour, place, length=0.3):
    piece = lambda offset, rotate=(0, 0, 0): place @ Matrix.Translation(offset) @ Euler(rotate).to_matrix().to_4x4()
    armour.add('hand_r', kit.cylinder(0.012, length, 8), CHARCOAL, piece((0, -length / 2 + 0.05, 0), (math.pi / 2, 0, 0)))
    armour.add('hand_r', kit.box(0.07, 0.09, 0.07, 0.01), IRON, piece((0, -length + 0.03, 0)))
    armour.add('hand_r', kit.box(0.075, 0.015, 0.075), RED, piece((0, -length + 0.01, 0)), glow=True)


def shield():
    """Bouclier : plus massif, casque fermé, grand bouclier-dalle, masse ; marche lente, bouclier levé."""
    q.load_animations()
    rig, scale, _, head = body('Male_Peasant', ('Arms', 'Body', 'Legs', 'Feet'), (CHARCOAL, SLATE, SHIELD), IRON, height=q.HEIGHT * 1.04)
    armour = Armour(rig, scale)
    helmet(armour, head, SHIELD)
    pauldrons(armour, kit.shade(SHIELD, 1.2), size=1.35)
    chest_plate(armour, IRON)
    tower_shield(armour, SHIELD)
    place, hand = grip_matrix(armour)
    mace(armour, place)
    armour.build()
    hands = {'r': hand, 'l': q.grip(rig, 'l'), 'axis': hand['along']}
    # En marchant, le bouclier reste levé comme à l'attente.
    guard = {k: v for k, v in q.reading(rig, ('Idle_Shield_Loop', 0)).items() if k.endswith('_l')}
    finish(rig, {
        'idle': held(rig, hands, 'Idle_Shield_Loop', ('r', 'l'), step=3),
        'move': held(rig, hands, 'Walk_Loop', ('r', 'l'), **guard),
        'attack': held(rig, hands, 'Shield_OneShot', ('r', 'l')),
    })


def bowman():
    """Archer : capuche et masque, arc à corde rouge, carquois ; le tir est celui de notre archer."""
    import hero_archer
    q.load_animations()
    rig, scale, _, head = body('Male_Ranger', ('Arms', 'Body', 'Legs', 'Feet_Boots', 'Head_Hood'), (CHARCOAL, SLATE, BOWMAN), IRON,
                               dark=('Feet', 'Bracer', 'Belts'))
    armour = Armour(rig, scale)
    hood_face(armour, head)
    hands = {'r': q.grip(rig, 'r'), 'l': q.grip(rig, 'l')}
    hands['axis'] = hands['r']['along']
    at = hero_archer.bow_bones(rig, hands['l'], scale)
    hero_archer.bow(armour.gear, at, armour.unit, energy=RED, trim=BOWMAN)
    hero_archer.arrow(armour.gear, rig, armour.unit, energy=RED, trim=BOWMAN)
    hero_archer.quiver(armour.gear, rig, armour.unit, trim=BOWMAN)
    armour.build()
    finish(rig, {
        'idle': held(rig, hands, 'Idle_Loop', ('l',), step=3),
        'move': held(rig, hands, 'Jog_Fwd_Loop', ('l',)),
        'attack': hero_archer.shot_clip(rig, hands),
    }, hidden=('arrow',))


def caster(cloth, cape_colors, orb_energy, orb_core):
    """Mages : capuche, masque, cape ; boule d'énergie à la main gauche pour le sort (ou le soin)."""
    import hero_mage
    q.load_animations()
    rig, scale, _, head = body('Female_Ranger', ('Arms', 'Body', 'Legs', 'Feet', 'Head_Hood'), cloth, IRON, female=True,
                               dark=('Feet', 'Bracer', 'Belts'))
    armour = Armour(rig, scale)
    hood_face(armour, head)
    hands = {'r': q.grip(rig, 'r'), 'l': q.grip(rig, 'l')}
    hands['axis'] = hands['r']['along']
    centre = hands['l']['point'] + hands['l']['palm'] * 0.05 / scale
    q.add_bones(rig, [('orb', 'hand_l', centre, centre + Vector((0, 0, 0.1)))])
    hero_mage.orb(armour.gear, 'orb', centre, armour.unit, energy=orb_energy, core=orb_core)
    hero_mage.cape(armour.gear, rig.data.bones['spine_03'].head_local.z + 0.13, colors=cape_colors, bottom=0.32, rows=16)
    armour.build()

    spell = q.sequence('Spell_Simple_Enter', 'Spell_Simple_Shoot', 'Spell_Simple_Exit')
    end = spell[-1][0]
    sizes = [(0, 0.001), (12, 1.3), (18, 1.3), (20, 0.001), (end, 0.001)]
    keys = []
    for frame, source, tweaks in spell:
        size = sizes[-1][1]
        for (f0, s0), (f1, s1) in zip(sizes, sizes[1:]):
            if f0 <= frame <= f1:
                size = s0 + (s1 - s0) * (frame - f0) / max(1, f1 - f0)
                break
        keys.append((frame, source, {**tweaks, 'orb': size}))
    finish(rig, {
        'idle': q.compose(rig, 'idle', q.sequence('Idle_Loop', step=3), hands),
        'move': q.compose(rig, 'move', q.sequence('Jog_Fwd_Loop'), hands),
        'attack': q.compose(rig, 'spell', keys, hands),
    }, hidden=('orb',))


def priest():
    """Mage blanc (soigneur) : longue cape claire, boule blanche ; son geste soigne au lieu de frapper."""
    caster((CHARCOAL, kit.shade(PRIEST, 0.55), PRIEST), (0xE8E4F2, kit.shade(PRIEST, 0.75), RED), PRIEST, 0xFFFFFF)


def darkmage():
    """Mage noir : cape sombre, boule violet-noir lancée de la main gauche."""
    caster((CHARCOAL, CHARCOAL, DARKMAGE), (0x1E1726, DARKMAGE, RED), DARKMAGE, 0xE070FF)


def great_blade(armour, place, length=0.55):
    piece = lambda offset, rotate=(0, 0, 0): place @ Matrix.Translation(offset) @ Euler(rotate).to_matrix().to_4x4()
    armour.add('hand_r', kit.cylinder(0.013, 0.14, 8), CHARCOAL, piece((0, 0.05, 0), (math.pi / 2, 0, 0)))
    armour.add('hand_r', kit.box(0.13, 0.03, 0.035), IRON, piece((0, -0.03, 0)))
    armour.add('hand_r', kit.box(0.075, length, 0.012), STEEL, piece((0, -0.05 - length / 2, 0)))
    armour.add('hand_r', kit.box(0.01, length * 0.85, 0.016), RED, piece((0.02, -0.05 - length * 0.47, 0)), glow=True)


def chief():
    """Chef : plus grand et massif, armure lourde rouge, cimier, grande lame."""
    q.load_animations()
    rig, scale, _, head = body('Male_Peasant', ('Arms', 'Body', 'Legs', 'Feet'), (CHARCOAL, SLATE, CHIEF), IRON, height=q.HEIGHT * 1.15)
    armour = Armour(rig, scale)
    helmet(armour, head, CHIEF)
    s = head['size'] * armour.scale
    r = max(s.x, s.z) * 1.15
    for side in (-1, 1):
        armour.add('Head', kit.box(r * 0.18, r * 0.25, r * 0.9, r * 0.04), IRON,
                   armour.at(head['centre'], (side * r * 0.95, 0, r * 0.55), (0, side * 0.35, 0)))
    pauldrons(armour, CHIEF, size=1.6)
    chest_plate(armour, IRON)
    pelvis = armour.bone('pelvis')
    armour.add('pelvis', kit.box(0.17, 0.03, 0.24, 0.01), CHIEF, armour.at(pelvis, (0, -0.09, -0.12)))
    armour.add('pelvis', kit.box(0.02, 0.012, 0.18), RED, armour.at(pelvis, (0, -0.108, -0.12)), glow=True)
    place, hand = grip_matrix(armour)
    great_blade(armour, place)
    armour.build()
    hands = {'r': hand, 'l': q.grip(rig, 'l'), 'axis': hand['along']}
    finish(rig, {
        'idle': held(rig, hands, 'Idle_Loop', ('r',), step=3),
        'move': held(rig, hands, 'Jog_Fwd_Loop', ('r',)),
        'attack': q.compose(rig, 'cleave', q.sequence('Sword_Regular_C'), hands),
    })
