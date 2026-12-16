"""Épéiste : tenue de rôdeur recolorée en bleu (couleur de sa classe), cheveux argent et grande lame.

Animations prises dans les bibliothèques de Quaternius ; le tourbillon et la victoire, absents, sont composés ici.
"""

import math
import os

from mathutils import Matrix, Vector

import kit
import quaternius as q

ENERGY = 0x49B6FF
STEEL = 0x8A92A2
STEEL_DARK = 0x3B404D
EDGE = 0xCBD3E0
LEATHER = 0x5A3A26


def blade():
    """Lame dessinée poignée à l'origine, pointe vers -Y, largeur selon Z."""
    part = kit.Part()
    along = (math.pi / 2, 0, 0)
    part.add(kit.cylinder(0.0125, 0.17, 12), LEATHER, at=(0, 0.04, 0), rotate=along)
    for i in range(7):
        part.add(kit.lathe([(0.0138, -0.004), (0.0145, 0.0), (0.0138, 0.004)], 12), STEEL_DARK, at=(0, -0.03 + i * 0.022, 0), rotate=along)
    part.add(kit.cylinder(0.02, 0.03, 10, top=0.014), STEEL, at=(0, 0.138, 0), rotate=along)
    part.add(kit.box(0.034, 0.028, 0.12, 0.008, 2), STEEL_DARK, at=(0, -0.06, 0))
    for sign in (-1, 1):
        part.add(kit.prism([(-0.075, sign * 0.052), (-0.045, sign * 0.06), (-0.1, sign * 0.095)], 0.02, axis='x'), STEEL)
    part.add(kit.cylinder(0.017, 0.042, 16), ENERGY, at=(0, -0.062, 0), rotate=(0, math.pi / 2, 0), material=kit.glow(ENERGY))
    core = [(-0.08, -0.033), (-0.08, 0.038), (-0.25, 0.046), (-0.275, 0.032), (-0.62, 0.042), (-0.75, -0.004), (-0.62, -0.04)]
    part.add(kit.prism(core, 0.015, axis='x'), STEEL)
    bevel = [(-0.085, -0.033), (-0.62, -0.04), (-0.75, -0.004), (-0.63, -0.058), (-0.095, -0.05)]
    part.add(kit.prism(bevel, 0.007, axis='x'), EDGE)
    spine = [(-0.08, 0.038), (-0.25, 0.046), (-0.25, 0.056), (-0.09, 0.049)]
    part.add(kit.prism(spine, 0.022, axis='x'), STEEL_DARK)
    for side in (-1, 1):
        part.add(kit.box(0.002, 0.46, 0.008), ENERGY, at=(side * 0.0086, -0.34, 0.004), material=kit.glow(ENERGY))
        for i in range(4):
            part.add(kit.disc(0.0042, 8), STEEL_DARK, at=(side * 0.0088, -0.12 - 0.03 * i, 0.016), rotate=(0, side * math.pi / 2, 0))
    return part


def hold(rig, scale):
    """Place la lame dans le poing droit ; renvoie les repères de la main qui la tient."""
    hand = q.grip(rig, 'r')
    # La lame sort du poing côté pouce, le tranchant dans le prolongement des phalanges.
    back = -hand['along']
    turn = Matrix((back.cross(hand['forward']), back, hand['forward'])).transposed().to_4x4()
    part = blade()
    # La lame a été dessinée à l'échelle du jeu : on l'agrandit d'autant que le squelette sera réduit.
    place = Matrix.Translation(hand['point']) @ turn @ Matrix.Scale(1 / scale, 4)
    part.verts = [tuple(place @ Vector(v)) for v in part.verts]
    weapon = kit.node('blade', part)
    weapon.parent = rig
    weapon.vertex_groups.new(name='hand_r').add(range(len(part.verts)), 1.0, 'REPLACE')
    weapon.modifiers.new('rig', 'ARMATURE').object = rig
    return {'r': hand, 'axis': hand['along']}


# Attente : debout et détendue comme les deux autres héros, la lame tenue vers l'avant, pointe basse.
AT_EASE = {'arm_r': (-0.36, -0.02, -0.93), 'forearm_r': (-0.22, -0.52, -0.83), 'weapon': (-0.3, -0.76, -0.57), 'grip': ('r',)}


def animations(rig, hands):
    idle = ('Idle_Loop', 0)
    # La respiration de leur attente est gardée image par image, seule la prise de la lame est ajoutée.
    relaxed = q.compose(rig, 'atEase', [(frame, (source, at), AT_EASE) for frame, (source, at), _ in q.sequence('Idle_Loop', step=3)], hands)
    low = ('Sword_Block', 12)
    # Les pieds restent sur les appuis de l'attente : rien ne glisse quand le corps change de pose.
    ground = {'plant': q.footing(rig, idle, AT_EASE, hands)}
    extended = {'arm_r': (-1, -0.12, -0.05), 'forearm_r': (-1, -0.12, 0.02), 'weapon': (-1, 0, 0),
                'arm_l': (0.9, 0.3, -0.3), 'forearm_l': (0.8, -0.45, -0.2), **ground}
    windup = {'arm_r': (-0.6, 0.7, -0.35), 'forearm_r': (-0.25, 0.95, -0.1), 'weapon': (0.15, 1, -0.05),
              'arm_l': (-0.2, -0.9, -0.4), 'forearm_l': (-0.8, -0.5, 0.1),
              'turn': {'spine_01': -10, 'spine_02': -14, 'spine_03': -14}, **ground}
    # Tourbillon : élan en arrière pieds au sol, saut, un tour complet en l'air lame à l'horizontale, réception.
    takeoff, landing = 10, 24
    spin = []
    for frame in range(takeoff, landing + 1):
        u = (frame - takeoff) / (landing - takeoff)
        flight = {'lift': 0.3 * 4 * u * (1 - u), 'tuck': 0.14 * math.sin(math.pi * u)} if 0 < u < 1 else {}
        spin.append((frame, low, {**extended, 'spin': 360 * u, **flight}))
    # Retour en garde : bras et lame passent d'une direction à l'autre image par image, la pointe reste devant elle
    # et descend, au lieu de passer contre la jambe.
    follow = {**extended, 'weapon': (-0.8, -0.6, -0.05)}
    rest = {**q.reading(rig, idle, AT_EASE, hands), 'weapon': AT_EASE['weapon']}
    recover, end = 29, 42
    settle = []
    for frame in range(recover, end + 1):
        u = (frame - recover) / (end - recover)
        t = u * u * (3 - 2 * u)
        aims = {name: tuple(Vector(follow[name]).lerp(Vector(rest[name]), t).normalized()) for name in rest}
        settle.append((frame, (low, idle, t), {**aims, **ground, 'grip': ('r',), 'grip_strength': t, 'spin': 360}))
    whirl = q.compose(rig, 'whirlwind', [(0, idle, {**AT_EASE, **ground}), (7, low, windup), *spin, *settle], hands)
    raised = {'arm_r': (-0.35, -0.12, 0.93), 'forearm_r': (-0.02, -0.16, 0.99), 'weapon': (0.08, -0.12, 0.99),
              'arm_l': (0.7, 0.15, -0.7), 'forearm_l': (-0.75, -0.15, -0.65), **ground}
    victory = q.compose(rig, 'victory', [
        (0, idle, {**AT_EASE, **ground}), (12, low, ground), (22, idle, raised), (44, idle, {**raised, 'weapon': (0.2, -0.3, 0.93)}),
        (64, idle, raised), (84, idle, {**AT_EASE, **ground}),
    ], hands)
    q.publish(rig, {
        'idle': relaxed,
        'run': q.action('Jog_Fwd_Loop'),
        'attack': q.action('Sword_Attack'),
        'skill1': whirl,
        'skill2': q.action('Sword_Block'),
        'skill3': q.action('Sword_Dash'),
        'hurt': q.action('Hit_Chest'),
        'death': q.action('Death01'),
        'victory': victory,
        # Les compétences à débloquer : un geste de la bibliothèque chacune, nommé comme elle.
        'quake': q.action('Jump_Land'),
        'deathblow': q.action('Sword_Heavy_Combo'),
        'secondwind': q.action('Consume'),
        'bloodlust': q.action('Idle_Rail_Call'),
        'fury': q.action('Sword_Regular_Combo'),
        'divine': q.action('Yes'),
    })


def build():
    q.load_animations()
    rig, clothes = q.outfit('Female_Ranger', ('Arms', 'Body', 'Legs', 'Feet', 'Pauldrons'))
    head = q.attach(os.path.join(q.BASE, 'Base Characters', 'Godot - UE', 'Superhero_Female_FullBody.gltf'), rig, skin_only=True)
    hair = q.attach(os.path.join(q.BASE, 'Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)', 'Hair_Long.gltf'), rig)

    # Vert du rôdeur remplacé par le bleu de l'épéiste ; cuir et métal inchangés.
    ranger = q.material('outfit', q.texture(os.path.join(q.OUTFITS, 'Textures', 'Ranger', 'T_Ranger_BaseColor.png'), 1024,
                                            recolor=(0.16, 0.47, 0.6, 1.5)))
    textures = os.path.join(q.BASE, 'Base Characters', 'Textures')
    # La texture « claire » du pack est hâlée : on l'éclaircit.
    skin = q.material('skin', q.texture(os.path.join(textures, 'T_Superhero_Female_Light_BaseColor.png'), 1024, tint=(1.2, 1.27, 1.34)))
    silver = q.material('hair', q.texture(os.path.join(q.BASE, 'Hairstyles', 'Textures', 'T_Hair_2_BaseColor.png'), 512,
                                          tint=(1.45, 1.5, 1.65)))
    eyes = q.material('eyes', q.texture(os.path.join(textures, 'T_Eye_Brown.png'), 256, recolor=(0.0, 0.14, 0.58, 1.3)))
    for obj in clothes:
        q.paint(obj, ranger)
        if 'Boots' in obj.name or 'Bracer' in obj.name:
            q.simplify(obj, 0.5)
    for obj in head:
        q.paint(obj, silver if 'Eyebrows' in obj.name else eyes if 'Eyes' in obj.name else skin)
    for obj in hair:
        q.paint(obj, silver)

    meshes = q.merge(clothes + head + hair)
    scale = q.fit(rig, meshes)
    animations(rig, hold(rig, scale))
