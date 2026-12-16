"""Mage : tenue violette, chignons violets, cape courte et boule d'énergie dans la main qui agit (gauche pour les sorts).

Attente, course, sort, lancer, coup reçu et mort viennent des bibliothèques ; l'éclair, la barrière et la victoire,
absents, sont composés ici.
"""

import math
import os

import bmesh
from mathutils import Vector

import kit
import quaternius as q

ENERGY = 0xC08BFF
CORE = 0xF0DCFF
CAPE = 0x3A2560
LINING = 0x7E46C9
GOLD = 0xD9B45A


def orb(gear, bone, centre, unit, energy=ENERGY, core=CORE):
    gear.add(bone, kit.ball(0.03 * unit, 3), energy, at=tuple(centre), material=kit.glow(energy), smooth=True, ink=0)
    gear.add(bone, kit.ball(0.018 * unit, 2), core, at=tuple(centre + Vector((0.016, -0.012, 0.012)) * unit), material=kit.glow(core), ink=0)
    for turn in (0.0, 1.05, 2.1):
        ring = [(0.043 * unit, -0.0012 * unit), (0.046 * unit, 0.0), (0.043 * unit, 0.0012 * unit)]
        gear.add(bone, kit.lathe(ring, 24), core, at=tuple(centre), rotate=(turn, turn * 0.8, 0), material=kit.glow(core), ink=0)


def _cape_weights(z):
    """La cape suit le haut du dos en haut, le bassin en bas, avec une transition douce."""
    stops = (('pelvis', 0.98), ('spine_01', 1.1), ('spine_02', 1.22), ('spine_03', 1.34))
    if z <= stops[0][1]:
        return {'pelvis': 1.0}
    for (low, z0), (high, z1) in zip(stops, stops[1:]):
        if z <= z1:
            t = (z - z0) / (z1 - z0)
            return {low: 1 - t, high: t}
    return {'spine_03': 1.0}


def cape(gear, top, colors=(CAPE, LINING, GOLD), bottom=0.56, rows=14):
    """Panneau courbe dans le dos, doublé pour se voir des deux côtés, avec un ourlet doré."""
    outside, lining, hem = colors
    columns = 10

    def point(i, j, shift):
        u, v = i / columns * 2 - 1, j / rows
        half = 0.16 + 0.14 * v
        z = top - (top - bottom) * v - (0.05 * abs(u) ** 2 if j == rows else 0)
        y = 0.175 + 0.12 * v - 0.085 * u * u * (1 - 0.4 * v) + shift + 0.012 * math.sin(u * 7) * v
        return Vector((u * half, y, z))

    for shift, color, outward in ((0.006, outside, True), (-0.006, lining, False)):
        for first, last, tone in ((0, rows - 1, color), (rows - 1, rows, hem)):
            bm = bmesh.new()
            grid = [[bm.verts.new(point(i, j, shift)) for i in range(columns + 1)] for j in range(first, last + 1)]
            for upper, lower in zip(grid, grid[1:]):
                for i in range(columns):
                    quad = (upper[i], upper[i + 1], lower[i + 1], lower[i])
                    bm.faces.new(quad if outward else tuple(reversed(quad)))
            gear.add([_cape_weights(v.co.z) for v in bm.verts], bm, tone, smooth=True, ink=0)
    # Agrafes aux épaules.
    for x in (-0.14, 0.14):
        gear.add('spine_03', kit.ball(0.028, 2), hem, at=(x, 0.11, top - 0.01), material='paint')


def animations(rig, hands):
    idle = ('Idle_Loop', 0)

    def glowing(keys, sizes, bone='orb'):
        """Ajoute à des clés la taille de la boule, interpolée entre les repères (image, taille)."""
        result = []
        for frame, source, tweaks in keys:
            size = sizes[-1][1]
            for (f0, s0), (f1, s1) in zip(sizes, sizes[1:]):
                if f0 <= frame <= f1:
                    size = s0 + (s1 - s0) * (frame - f0) / max(1, f1 - f0)
                    break
            result.append((frame, source, {**tweaks, bone: size}))
        return result

    spell = q.sequence('Spell_Simple_Enter', 'Spell_Simple_Shoot', 'Spell_Simple_Exit')
    end = spell[-1][0]
    attack = q.compose(rig, 'spell', glowing(spell, [(0, 0.001), (12, 1.3), (18, 1.3), (20, 0.001), (end, 0.001)]), hands)
    throw = q.sequence('OverhandThrow')
    end = throw[-1][0]
    fireball = q.compose(rig, 'fireball', glowing(throw, [(0, 0.001), (8, 2.4), (10, 2.6), (12, 0.001), (end, 0.001)], 'orb_r'), hands)

    # Les pieds restent sur les appuis de l'attente : rien ne glisse quand le corps change de pose.
    ground = {'plant': q.footing(rig, idle, {}, hands)}

    # Éclair : la mage et sa boule rétrécissent en tournant au-dessus du sol jusqu'à disparaître, puis regrossissent
    # à l'arrivée ; elle s'y pose et la boule s'y ravive.
    crouch = ('Crouch_Idle_Loop', 0)
    spread = {'arm_r': (-0.86, -0.22, 0.45), 'forearm_r': (-0.8, -0.3, 0.52), 'arm_l': (0.86, -0.22, 0.45), 'forearm_l': (0.8, -0.3, 0.52)}
    blink = q.compose(rig, 'blink', [
        (0, idle, ground), (9, crouch, {**ground, 'orb': 1.6}),
        (13, crouch, {**ground, 'tuck': 0.08, 'lift': 0.12, 'size': 0.5, 'spin': 110, 'orb': 0.8}),
        (17, crouch, {**ground, 'tuck': 0.08, 'lift': 0.15, 'size': 0.03, 'spin': 220}),
        (22, crouch, {**ground, 'tuck': 0.08, 'lift': 0.15, 'size': 0.03, 'spin': 320}),
        (28, idle, {**spread, **ground, 'tuck': 0.05, 'lift': 0.12, 'size': 0.6, 'spin': 360, 'orb': 0.15}),
        (33, idle, {**spread, **ground, 'spin': 360, 'orb': 0.9}), (38, idle, {**spread, **ground, 'spin': 360, 'orb': 2.0}),
        (46, idle, {**spread, **ground, 'spin': 360, 'orb': 1.6}), (60, idle, {**ground, 'spin': 360}),
    ], hands)

    # Barrière : les avant-bras se croisent, puis s'ouvrent en repoussant.
    cross = {'arm_r': (0.3, -0.86, -0.42), 'forearm_r': (0.8, -0.2, 0.56), 'arm_l': (-0.3, -0.86, -0.42), 'forearm_l': (-0.8, -0.25, 0.55),
             'orb': 1.0, **ground}
    ward = {'arm_r': (-0.82, -0.5, 0.2), 'forearm_r': (-0.45, -0.6, 0.66), 'arm_l': (0.82, -0.5, 0.2), 'forearm_l': (0.45, -0.6, 0.66),
            'orb': 1.7, **ground}
    barrier = q.compose(rig, 'barrier', [
        (0, idle, ground), (10, crouch, cross), (17, crouch, cross), (22, idle, ward), (40, idle, {**ward, 'orb': 2.0}), (46, idle, ward),
        (62, idle, ground),
    ], hands)

    triumph = {'arm_l': (0.36, -0.42, 0.83), 'forearm_l': (-0.1, -0.16, 0.98), 'arm_r': (-0.7, 0.15, -0.7), 'forearm_r': (0.75, -0.15, -0.65),
               'orb': 1.7, **ground}
    victory = q.compose(rig, 'victory', [
        (0, idle, ground), (20, idle, triumph), (44, idle, {**triumph, 'orb': 2.3}), (68, idle, triumph), (90, idle, ground),
    ], hands)

    q.publish(rig, {
        'idle': q.action('Idle_Loop'),
        'run': q.action('Jog_Fwd_Loop'),
        'attack': attack,
        'skill1': fireball,
        'skill2': blink,
        'skill3': barrier,
        'hurt': q.action('Hit_Chest'),
        'death': q.action('Death01'),
        'victory': victory,
        # Les compétences à débloquer : un geste de la bibliothèque chacune, nommé comme elle.
        'frostnova': q.action('Spell_Simple_Enter'),
        'chainlightning': q.action('Spell_Simple_Shoot'),
        'rift': q.action('Spell_Simple_Idle_Loop'),
        'dominate': q.action('Interact'),
        'sanctuary': q.action('Fixing_Kneeling'),
        'timebreak': q.action('Idle_Rail_Call'),
    }, hidden=('orb', 'orb_r'))


def build():
    q.load_animations()
    rig, clothes = q.outfit('Female_Ranger', ('Arms', 'Body', 'Legs', 'Feet'))
    head = q.attach(os.path.join(q.BASE, 'Base Characters', 'Godot - UE', 'Superhero_Female_FullBody.gltf'), rig, skin_only=True)
    hair = q.attach(os.path.join(q.BASE, 'Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)', 'Hair_Buns.gltf'), rig)

    textures = os.path.join(q.BASE, 'Base Characters', 'Textures')
    # Vert du rôdeur remplacé par le violet du mage.
    robe = q.material('outfit', q.texture(os.path.join(q.OUTFITS, 'Textures', 'Ranger', 'T_Ranger_BaseColor.png'), 1024,
                                          recolor=(0.16, 0.47, 0.75, 1.45)))
    skin = q.material('skin', q.texture(os.path.join(textures, 'T_Superhero_Female_Light_BaseColor.png'), 1024, tint=(1.08, 1.1, 1.14)))
    violet = q.material('hair', q.texture(os.path.join(q.BASE, 'Hairstyles', 'Textures', 'T_Hair_2_BaseColor.png'), 512,
                                          tint=(0.72, 0.42, 1.25)))
    eyes = q.material('eyes', q.texture(os.path.join(textures, 'T_Eye_Brown.png'), 256, recolor=(0.0, 0.14, 0.76, 1.35)))
    for obj in clothes:
        q.paint(obj, robe)
        if 'Boots' in obj.name or 'Bracer' in obj.name:
            q.simplify(obj, 0.5)
    for obj in head:
        q.paint(obj, violet if 'Eyebrows' in obj.name else eyes if 'Eyes' in obj.name else skin)
    for obj in hair:
        q.paint(obj, violet)

    scale = q.fit(rig, q.merge(clothes + head + hair))
    hands = {'r': q.grip(rig, 'r'), 'l': q.grip(rig, 'l')}
    hands['axis'] = hands['r']['along']
    centres = {side: hands[side]['point'] + hands[side]['palm'] * 0.05 / scale for side in ('l', 'r')}
    orbs = {'orb': 'l', 'orb_r': 'r'}
    q.add_bones(rig, [(bone, f'hand_{side}', centres[side], centres[side] + Vector((0, 0, 0.1))) for bone, side in orbs.items()])
    gear = q.Gear()
    for bone, side in orbs.items():
        orb(gear, bone, centres[side], 1 / scale)
    cape(gear, rig.data.bones['spine_03'].head_local.z + 0.13)
    gear.build('gear', rig)
    animations(rig, hands)
