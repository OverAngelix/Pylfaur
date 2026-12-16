"""Archer : tenue de rôdeur verte à capuche, peau foncée et barbe, arc dont la corde se tend, carquois.

Attente, course, roulade, désamorçage, coup reçu et mort viennent des bibliothèques ; le tir, la salve et la victoire,
absents, sont composés ici, ainsi que les gestes des six compétences à débloquer (repli, camouflage, flèche entravante,
colère de foudre, piège de chasseur, flèche de poison), bâtis sur les mêmes poses de tir et sur quelques clips de la bibliothèque.
"""

import math
import os

from mathutils import Matrix, Vector

import kit
import quaternius as q

WOOD = 0x5A3A26
METAL = 0x8A92A2
METAL_DARK = 0x3B404D
GREEN = 0x2F8F57
LEATHER = 0x6B4B31
ENERGY = 0x56F08A
# Demi-longueur de l'arc et retrait de la corde, à l'échelle du jeu.
HALF, STRING = 0.37, 0.085


def bow_bones(rig, hand, scale):
    """Os de la corde (« nock ») et de la flèche, et passage des cotes du jeu au repère du squelette."""
    back = -hand['forward']
    along = hand['along']
    turn = Matrix((along.cross(back), along, back)).transposed().to_4x4()
    place = Matrix.Translation(hand['point']) @ turn @ Matrix.Scale(1 / scale, 4)
    at = lambda x, y, z: place @ Vector((x, y, z))
    nock = at(0, 0, STRING)
    q.add_bones(rig, [('nock', 'hand_l', nock, nock + back * 0.08), ('arrow', 'nock', nock, nock + hand['forward'] * 0.4)])
    return at


def bow(gear, at, unit, energy=ENERGY, trim=GREEN):
    """unit : longueur, dans le squelette, d'une unité du jeu."""
    gear.strut('hand_l', 'hand_l', at(0, -0.055, 0), at(0, 0.055, 0), 0.0135 * unit, WOOD, sides=12)
    for end in (-1, 1):
        points = [(0.048, 0.0), (0.085, -0.016), (0.14, -0.022), (0.21, -0.002), (0.28, 0.038), (0.33, 0.078), (0.35, 0.094), (HALF, STRING)]
        for i, (a, b) in enumerate(zip(points, points[1:])):
            gear.strut('hand_l', 'hand_l', at(0, end * a[0], a[1]), at(0, end * b[0], b[1]), (0.0135 - 0.0013 * i) * unit,
                       METAL_DARK if i < 2 else METAL, sides=8, material='paint')
        for y, z in ((0.14, -0.022), (0.28, 0.038)):
            gear.strut('hand_l', 'hand_l', at(0, end * (y - 0.008), z), at(0, end * (y + 0.008), z), 0.014 * unit, trim)
        gear.strut('hand_l', 'nock', at(0, end * HALF, STRING), at(0, 0, STRING), 0.0024 * unit, energy, sides=5,
                   material=kit.glow(energy), ink=0)


def arrow(gear, rig, unit, energy=ENERGY, trim=GREEN):
    start = rig.data.bones['arrow'].head_local.copy()
    forward = (rig.data.bones['arrow'].tail_local - start).normalized()
    side = forward.orthogonal().normalized()
    tip = start + forward * 0.42 * unit
    gear.strut('arrow', 'arrow', start, tip, 0.0045 * unit, WOOD, sides=6)
    turn = Vector((0, 0, 1)).rotation_difference(forward).to_euler()
    gear.add('arrow', kit.cylinder(0.012 * unit, 0.04 * unit, 8, top=0.0), energy, at=tuple(tip + forward * 0.016 * unit),
             rotate=tuple(turn), material=kit.glow(energy), ink=0)
    for angle in (0.0, 2.1, 4.2):
        offset = (Matrix.Rotation(angle, 3, forward) @ side) * 0.01 * unit
        gear.strut('arrow', 'arrow', start + offset + forward * 0.012 * unit, start + offset + forward * 0.065 * unit, 0.004 * unit,
                   trim, sides=4)


def quiver(gear, rig, unit, trim=GREEN):
    back = rig.data.bones['spine_03'].head_local + Vector((0.05, 0.2, -0.04))
    up = Vector((-0.45, 0.04, 0.9)).normalized()
    bottom, top = back - up * 0.13 * unit, back + up * 0.13 * unit
    gear.strut('spine_03', 'spine_03', bottom, top, 0.042 * unit, LEATHER, sides=12)
    gear.strut('spine_03', 'spine_03', top - up * 0.02 * unit, top + up * 0.008 * unit, 0.047 * unit, trim, sides=12)
    turn = Vector((0, 0, 1)).rotation_difference(up)
    # Pointes au fond du carquois : ce sont les empennages qui dépassent.
    for shift, extra in ((-0.022, 0.0), (0.002, 0.026), (0.024, -0.008)):
        base = top + Vector((shift, 0, 0)) * unit
        end = base + up * (0.08 + extra) * unit
        gear.strut('spine_03', 'spine_03', base, end, 0.0045 * unit, WOOD, sides=5)
        for vane in (0.0, math.pi / 2):
            angle = (turn @ Matrix.Rotation(vane, 3, 'Z').to_quaternion()).to_euler()
            gear.add('spine_03', kit.box(0.026 * unit, 0.003 * unit, 0.05 * unit), trim, at=tuple(end - up * 0.022 * unit),
                     rotate=tuple(angle))


# De profil : bassin et épaules tournés, tête ramenée vers la cible.
SIDE_ON = {'pelvis': -25, 'spine_02': -22, 'spine_03': -15, 'neck_01': 30, 'Head': 28}
HOLDING = {'grip': ('l',)}


def archer(direction, **shot):
    return {'turn': SIDE_ON, 'archery': {'direction': direction, **shot}}


def pull(first, last, direction, base, **extra):
    """La corde passe du repos à la joue image par image : la main glisse le long de la flèche."""
    keys = []
    for frame in range(first, last + 1):
        t = (frame - first) / (last - first)
        keys.append((frame, base, {**archer(direction, draw=t * t * (3 - 2 * t)), **extra}))
    return keys


def shot_clip(rig, hands):
    """Tir à l'horizontale : l'arc se lève, la corde se tend, la flèche part (image 20), retour au repos."""
    idle = ('Idle_Loop', 0)
    level = (0, -1, 0)
    # Entre l'attente et la visée : les deux mains se rejoignent devant le corps.
    rising = {'turn': {'pelvis': -12, 'spine_02': -11, 'spine_03': -8, 'neck_01': 15, 'Head': 14}, 'arm_l': (0.15, -0.8, -0.58),
              'forearm_l': (-0.05, -0.97, -0.24), 'arm_r': (-0.3, -0.3, -0.9), 'forearm_r': (0.35, -0.9, 0.25), 'grip': ('l',)}
    loosed = archer(level, arrow=False, hold=False)
    return q.compose(rig, 'shot', [(0, idle, HOLDING), (4, idle, rising), *pull(8, 15, level, idle), (19, idle, archer(level, draw=1.0)),
                                   (20, idle, loosed), (28, idle, loosed), (34, idle, rising), (40, idle, HOLDING)], hands)


def moment(name, share):
    """Une image d'un clip de la bibliothèque, à une fraction de sa durée (0 à 1)."""
    start, end = q.action(name).frame_range
    return (name, int(start + share * (end - start)))


def gestures(rig, hands):
    """Les six gestes des compétences à débloquer. Les clips de tir démarrent près de la corde tendue : la flèche part presque
    tout de suite après l'appui, au tick où la simulation la fait toucher."""
    idle = ('Idle_Loop', 0)
    level = (0, -1, 0)
    loosed = archer(level, arrow=False, hold=False)

    # Repli : tir à l'horizontale, puis bond en arrière sur un saut de ninja (le héros recule de trois cases en 0,2 s).
    leaning = {'lean': {'spine_01': -14, 'spine_02': -10}}
    retreat = q.compose(rig, 'retreat', [
        (0, idle, HOLDING), *pull(2, 6, level, idle), (7, idle, loosed),
        (9, moment('NinjaJump_Start', 0.6), {**loosed, **leaning}), (14, moment('NinjaJump_Idle_Loop', 0.4), {**loosed, **leaning}),
        (20, moment('NinjaJump_Land', 0.5), HOLDING), (26, idle, HOLDING),
    ], hands)

    # Camouflage : il s'accroupit et se tasse sous sa capuche, le temps que la brume le gagne.
    camouflage = q.compose(rig, 'camouflage', [
        (0, idle, HOLDING), (6, moment('Crouch_Idle_Loop', 0.0), HOLDING), (14, moment('Crouch_Idle_Loop', 0.5), {**HOLDING, 'lean': {'spine_02': 8}}),
        (22, moment('Crouch_Idle_Loop', 0.0), HOLDING), (30, idle, HOLDING),
    ], hands)

    # Flèche entravante : un tir sec, l'arc s'abaisse comme pour clouer la cible au sol.
    pinning = {'lean': {'spine_01': 8, 'spine_02': 8}}
    bind = q.compose(rig, 'bind', [
        (0, idle, HOLDING), *pull(2, 6, level, idle), (7, idle, archer(level, draw=1.0)), (8, idle, loosed), (11, idle, {**loosed, **pinning}),
        (17, idle, HOLDING),
    ], hands)

    # Colère de foudre : une longue visée, tout le buste rejeté en arrière à la décoche, puis le retour au calme.
    recoil = {'lean': {'spine_01': -18, 'spine_02': -12}}
    thunder = q.compose(rig, 'thunder', [
        (0, idle, HOLDING), (4, idle, archer(level, draw=0.2)), *pull(6, 15, level, idle), (17, idle, archer(level, draw=1.0)),
        (18, idle, {**loosed, **recoil}), (26, idle, {**loosed, **recoil}), (34, idle, loosed), (42, idle, HOLDING),
    ], hands)

    # Piège de chasseur : le geste de la bibliothèque pour planter quelque chose en terre.
    huntertrap = q.action('Farm_PlantSeed')

    # Flèche de poison : trois tirs en éventail, à gauche, devant, à droite.
    left, right = (0.55, -0.83, 0), (-0.55, -0.83, 0)
    keys = [(0, idle, HOLDING), *pull(2, 4, left, idle), (5, idle, archer(left, draw=1.0)), (6, idle, archer(left, arrow=False, hold=False)),
            *pull(8, 10, level, idle), (11, idle, archer(level, draw=1.0)), (12, idle, loosed),
            *pull(14, 16, right, idle), (17, idle, archer(right, draw=1.0)), (18, idle, archer(right, arrow=False, hold=False)),
            (22, idle, HOLDING), (28, idle, HOLDING)]
    poison = q.compose(rig, 'poison', keys, hands)
    return {'retreat': retreat, 'camouflage': camouflage, 'bind': bind, 'thunder': thunder, 'huntertrap': huntertrap, 'poison': poison}


def animations(rig, hands):
    idle = ('Idle_Loop', 0)
    holding = HOLDING
    # L'attente de la bibliothèque, doigts refermés sur l'arc.
    relaxed = q.compose(rig, 'atEase', [(frame, (source, at), holding) for frame, (source, at), _ in q.sequence('Idle_Loop', step=3)], hands)
    shot = shot_clip(rig, hands)

    # Salve : un genou à terre, une seule flèche bandée vers le ciel pendant la demi-seconde de charge, lâchée à
    # l'image 15 (quand la simulation la fait toucher), puis relevé.
    kneel = ('Fixing_Kneeling', 40)
    high = (0, -0.77, 0.64)
    upright = {'lean': {'spine_01': -20, 'spine_02': -12}}
    away = {**archer(high, arrow=False, hold=False), **upright}
    keys = [(0, idle, holding), *pull(3, 13, high, kneel, **upright), (14, kneel, {**archer(high, draw=1.0), **upright}),
            (15, kneel, away), (19, kneel, away), (27, idle, holding)]
    volley = q.compose(rig, 'volley', keys, hands)

    cheer = {'arm_l': (0.35, -0.15, 0.92), 'forearm_l': (0.08, -0.1, 1), 'bow': ((0, -1, 0.1), (0, 0.1, 1)),
             'arm_r': (-0.6, -0.4, -0.35), 'forearm_r': (0.15, -0.45, 0.88), 'grip': ('l', 'r')}
    pump = {**cheer, 'forearm_r': (0.05, -0.75, 0.65)}
    victory = q.compose(rig, 'victory', [
        (0, idle, holding), (16, idle, cheer), (28, idle, pump), (38, idle, cheer), (48, idle, pump), (60, idle, cheer),
        (84, idle, holding),
    ], hands)

    q.publish(rig, {
        'idle': relaxed,
        'run': q.action('Jog_Fwd_Loop'),
        'attack': shot,
        'skill1': q.action('Roll'),
        'skill2': volley,
        'skill3': q.action('Fixing_Kneeling'),
        'hurt': q.action('Hit_Chest'),
        'death': q.action('Death01'),
        'victory': victory,
        **gestures(rig, hands),
    }, hidden=('arrow',))


def build():
    q.load_animations()
    rig, clothes = q.outfit('Male_Ranger', ('Arms', 'Body', 'Legs', 'Feet', 'Pauldron', 'Head_Hood'))
    head = q.attach(os.path.join(q.BASE, 'Base Characters', 'Godot - UE', 'Superhero_Male_FullBody.gltf'), rig, skin_only=True)
    beard = q.attach(os.path.join(q.BASE, 'Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)', 'Hair_Beard.gltf'), rig)

    textures = os.path.join(q.BASE, 'Base Characters', 'Textures')
    ranger = q.material('outfit', q.texture(os.path.join(q.OUTFITS, 'Textures', 'Ranger', 'T_Ranger_BaseColor.png'), 1024,
                                            tint=(1.15, 1.2, 1.15)))
    skin = q.material('skin', q.texture(os.path.join(textures, 'T_Superhero_Male_Dark.png'), 1024, tint=(0.9, 0.86, 0.84)))
    black = q.material('hair', q.texture(os.path.join(q.BASE, 'Hairstyles', 'Textures', 'T_Hair_2_BaseColor.png'), 512,
                                         tint=(0.28, 0.25, 0.24)))
    eyes = q.material('eyes', q.texture(os.path.join(textures, 'T_Eye_Brown.png'), 256))
    for obj in clothes:
        q.paint(obj, ranger)
        if 'Boots' in obj.name or 'Bracer' in obj.name:
            q.simplify(obj, 0.5)
    for obj in head:
        q.paint(obj, black if 'Eyebrows' in obj.name else eyes if 'Eyes' in obj.name else skin)
    for obj in beard:
        q.paint(obj, black)

    scale = q.fit(rig, q.merge(clothes + head + beard))
    hands = {'r': q.grip(rig, 'r'), 'l': q.grip(rig, 'l')}
    hands['axis'] = hands['r']['along']
    at = bow_bones(rig, hands['l'], scale)
    gear = q.Gear()
    bow(gear, at, 1 / scale)
    arrow(gear, rig, 1 / scale)
    quiver(gear, rig, 1 / scale)
    gear.build('gear', rig)
    animations(rig, hands)
