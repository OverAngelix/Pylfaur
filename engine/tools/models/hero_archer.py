"""Archer : queue haute aux pointes vertes, visière sur un œil, cape d'une épaule, arc à corde d'énergie."""

import math

import kit
from hero_body import Look, body, death_keys, face, hair_cap, hurt_keys, idle_keys, locks, run_keys
from rig import D, E, HAND, L, R, W, Character, clip

GREEN = 0x3FBF6A
ENERGY = 0x56F08A
CAPE = 0x2F8F57
VEST = 0x35453A
LEATHER = 0x6B4B31
METAL = 0x9098A6
METAL_DARK = 0x454C58
BLACK_HAIR = 0x22262B

LOOK = Look(skin=0x93603F, hair=BLACK_HAIR, eyes=GREEN, top=VEST, pants=0x31353F, boots=0x4B3A2C, gloves=0x25282F,
            chest=0.132, waist=0.073, hips=0.096, thigh=0.057, shin=0.041)


def hair(c):
    """Côtés ras et queue de cheval haute qui retombe."""
    hair_cap(c, BLACK_HAIR, 0.11)
    locks(c, 'head', BLACK_HAIR, [
        ((-0.05, -0.075, 1.125), (-0.02, -0.12, 1.085)), ((-0.01, -0.085, 1.135), (0.035, -0.125, 1.09)),
        ((0.035, -0.08, 1.13), (0.085, -0.108, 1.07)),
    ], radius=0.026)
    c.add('head', kit.cylinder(0.038, 0.045, 10), GREEN, at=(0, 0.072, 1.14), rotate=(-0.7, 0, 0))
    c.joint('hairTail', 'head', (0, 0.085, 1.15), (0, 0.2, 1.0))
    c.limb('hairTail', (0, 0.085, 1.155), (0, 0.17, 1.13), 0.042, 0.052, BLACK_HAIR, smooth=False)
    c.limb('hairTail', (0, 0.17, 1.13), (0, 0.205, 1.02), 0.052, 0.04, BLACK_HAIR, smooth=False)
    locks(c, 'hairTail', GREEN, [
        ((0, 0.205, 1.035), (0.0, 0.225, 0.9)), ((-0.022, 0.2, 1.04), (-0.055, 0.22, 0.93)), ((0.022, 0.2, 1.04), (0.052, 0.215, 0.92)),
    ], radius=0.028)


def gear(c):
    # Visière sur l'œil droit : un verre vert dans une monture, reliée à l'oreille.
    lens = [(-0.075, 1.035), (-0.012, 1.032), (-0.016, 0.995), (-0.068, 0.992)]
    c.add('head', kit.prism(lens, 0.008), ENERGY, at=(0, -0.117, 0), material=kit.glow(0x1F9A50))
    c.add('head', kit.box(0.075, 0.012, 0.01), METAL_DARK, at=(-0.044, -0.115, 1.04), ink=0)
    c.add('head', kit.box(0.012, 0.11, 0.012), METAL_DARK, at=(-0.092, -0.063, 1.028), ink=0)
    c.add('head', kit.cylinder(0.022, 0.022, 10), METAL, at=(-0.105, -0.005, 1.02), rotate=(0, math.pi / 2, 0), material='metal')
    # Col, sangle en travers, ceinture.
    c.add('chest', kit.lathe([(0.06, 0.885), (0.066, 0.91), (0.05, 0.935)], 12), CAPE, scale=(1, 0.85, 1))
    c.add('chest', kit.box(0.036, 0.012, 0.23), LEATHER, at=(-0.012, -0.09, 0.82), rotate=(0, 0.75, 0))
    c.add('chest', kit.box(0.04, 0.014, 0.04, 0.008), METAL, at=(-0.012, -0.098, 0.82), rotate=(0, 0.75, 0))
    c.add('hips', kit.lathe([(0.098, 0.592), (0.106, 0.61), (0.096, 0.632)], 14), LEATHER, scale=(1, 0.77, 1))
    c.add('hips', kit.box(0.06, 0.04, 0.07, 0.012), LEATHER, at=(0.085, -0.055, 0.56), rotate=(0, 0, 0.5))
    # Carquois dans le dos et trois flèches à pointe d'énergie.
    c.add('chest', kit.lathe([(0.032, 0.0), (0.042, 0.02), (0.046, 0.25), (0.05, 0.27)], 10), LEATHER, at=(-0.02, 0.135, 0.67),
          rotate=(0, -0.42, 0))
    for dx, extra in ((-0.02, 0.0), (0.005, 0.025), (0.028, -0.01)):
        base = (-0.125 + dx, 0.135, 0.91)
        tip = (-0.165 + dx, 0.135, 1.0 + extra)
        c.limb('chest', base, tip, 0.006, 0.006, METAL_DARK, sides=4, ink=0)
        c.spike('chest', tip, (tip[0] - 0.018, 0.135, tip[2] + 0.05), 0.02, ENERGY, material=kit.glow(ENERGY))
    # Cape d'une seule épaule.
    c.add('armL', kit.ball(0.062, 2), CAPE, at=(0.15, 0.005, 0.866), scale=(1.1, 1.05, 0.7))
    c.joint('tail', 'chest', (0.09, 0.1, 0.89), (0.13, 0.15, 0.5))
    cape = [(-0.02, 0.905), (0.16, 0.89), (0.215, 0.56), (0.16, 0.6), (0.13, 0.46), (0.07, 0.57), (0.01, 0.52)]
    c.add('tail', kit.prism(cape, 0.016), CAPE, at=(0, 0.118, 0))
    # Avant-bras gauche mécanique.
    c.limb('forearmL', (0.19, 0, 0.695), (0.215, 0, 0.535), 0.043, 0.034, METAL, material='metal')
    c.add('forearmL', kit.ball(0.04, 1), METAL_DARK, at=(0.19, 0, 0.69), material='metal')
    for z in (0.64, 0.59):
        c.add('forearmL', kit.lathe([(0.045, 0.0), (0.047, 0.012)], 10), ENERGY, at=(0.195 + (0.69 - z) * 0.16, 0, z), material=kit.glow(ENERGY), ink=0)
    c.limb('forearmR', (-0.198, 0, 0.66), (-0.213, 0, 0.55), 0.038, 0.032, LEATHER)
    # Genouillère d'un seul côté et lacets de bottes.
    c.add('shinL', kit.box(0.066, 0.032, 0.075, 0.014), METAL, at=(0.081, -0.04, 0.29), material='metal')
    c.add('thighR', kit.box(0.02, 0.075, 0.09, 0.008), LEATHER, at=(-0.137, 0, 0.43))


def bow(c):
    """Au repos, l'arc est couché d'avant en arrière ; bras tendu vers l'avant, il se dresse."""
    hand = HAND[L]
    c.joint('weapon', 'handL', tuple(hand), (hand.x, hand.y - 0.2, hand.z))
    x, z = hand.x, hand.z
    c.add('weapon', kit.box(0.036, 0.11, 0.036, 0.012), LEATHER, at=(x, 0, z))
    for end in (-1, 1):
        points = [(0, end * 0.05, 0), (0, end * 0.14, -0.012), (0, end * 0.23, 0.02), (0, end * 0.31, 0.085), (0, end * 0.36, 0.075)]
        for i, (a, b) in enumerate(zip(points, points[1:])):
            width = 0.032 - 0.005 * i
            c.limb('weapon', (x, a[1], z + a[2]), (x, b[1], z + b[2]), width / 2 + 0.004, width / 2, METAL if i % 2 == 0 else CAPE, sides=6, smooth=False)
        c.add('weapon', kit.ball(0.016, 1), ENERGY, at=(x, end * 0.36, z + 0.075), material=kit.glow(ENERGY), ink=0)
    c.add('weapon', kit.box(0.007, 0.72, 0.007), ENERGY, at=(x, 0, z + 0.078), material=kit.glow(ENERGY), ink=0)


def animations(c, rig):
    # Porté presque droit, un peu en avant : sa silhouette se lit de face comme de haut.
    carried = W((0.25, -0.45, 0.85), (0, 0.9, 0.45))
    upright = W((0, 0, 1), (0, 1, 0))
    stance = {
        'armR': E(0, 11), 'forearmR': E(-14), 'armL': E(-6, -14), 'forearmL': E(-26), 'weapon': carried,
        'thighR': E(2, 5), 'thighL': E(-4, -5), 'shinL': E(6), 'chest': E(0, 0, -4), 'head': E(0, 0, 4),
    }
    play = lambda name, keys, **options: clip(rig, c.joints, name, keys, stance, **options)

    play('idle', idle_keys({'armR': E(2, 13), 'armL': E(-9, -16), 'tail': E(4), 'hairTail': E(6)}))
    run = run_keys(lean=17)
    for frame, pose in run:
        swing = 1 if frame in (0, 20) else -1 if frame == 10 else 0
        pose.update({'armL': E(-10 - 14 * swing, -14), 'forearmL': E(-44), 'weapon': W((0.15, -1, -0.1), (0, 0, 1)),
                     'tail': E(34 + 8 * abs(swing)), 'hairTail': E(32 - 10 * abs(swing))})
    play('run', run)

    # Tir : l'arc se dresse au bout du bras, la main droite ramène la corde jusqu'à la joue, puis lâche.
    aim = {'chest': E(0, 0, -22), 'head': E(0, 0, 20), 'armL': D(0.08, -0.99, 0.02), 'forearmL': D(-0.05, -1, 0.02), 'weapon': upright,
           'armR': D(-0.45, -0.85, 0.05), 'forearmR': D(0.75, -0.65, 0.12), 'thighL': E(-20), 'shinL': E(20), 'thighR': E(16)}
    drawn = {**aim, 'chest': E(0, 0, -36), 'head': E(0, 0, 32), 'armR': D(-0.95, 0.25, 0.14), 'forearmR': D(0.93, -0.33, 0.14)}
    released = {**drawn, 'armR': D(-0.75, 0.65, 0.05), 'forearmR': D(-0.2, 0.9, 0.3), 'chest': E(-4, 0, -40), 'tail': E(20)}
    play('attack', [(0, {}), (5, aim), (10, drawn), (12, released), (16, released), (24, {})])

    # Roulade : un tour vers l'avant, roulé en boule, autour du milieu du corps et non des pieds.
    tuck = {'spine': E(42), 'chest': E(26), 'head': E(30), 'thighR': E(-112), 'shinR': E(132), 'thighL': E(-112), 'shinL': E(132),
            'armR': D(-0.2, -0.9, -0.35), 'armL': D(0.2, -0.9, -0.35), 'forearmR': D(0.2, -0.4, -0.9), 'forearmL': D(-0.2, -0.4, -0.9),
            'hips@': (0, 0, -0.27), 'weapon': W((1, 0, 0), (0, 0, 1))}
    roll = [(0, {}), (4, tuck)]
    centre, raised = 0.36, 0.0
    # Des clés tous les huitièmes de tour : entre deux, le centre ne dévie presque pas.
    for i in range(1, 9):
        angle = math.radians(45 * i)
        orbit = (0, math.sin(angle) * centre, (1 - math.cos(angle)) * centre + raised)
        roll.append((4 + 2 * i, {**tuck, 'root': E(45 * i), 'root@': orbit}))
    roll += [(26, {'root': E(360), 'hips@': (0, 0, -0.08), 'thighL': E(-40), 'shinL': E(62), 'shinR': E(34)}), (32, {'root': E(360)})]
    play('skill1', roll, linear=True)

    # Salve : genou à terre, arc levé, trois tirs rapprochés.
    kneel = {'hips@': (0, 0.02, -0.2), 'thighL': E(-82), 'shinL': E(84), 'thighR': E(8), 'shinR': E(100), 'footR': E(30)}
    high = {**kneel, 'chest': E(-14, 0, -28), 'head': E(-22, 0, 24), 'armL': D(0.05, -0.72, 0.7), 'forearmL': D(-0.04, -0.72, 0.7),
            'weapon': W((0, 0.68, 0.73), (0, 0.73, -0.68)), 'armR': D(-0.55, -0.6, 0.55), 'forearmR': D(0.75, -0.4, 0.5)}
    pull = {**high, 'armR': D(-0.9, 0.3, 0.3), 'forearmR': D(0.9, -0.42, 0.1)}
    loose = {**high, 'armR': D(-0.7, 0.68, 0.2), 'forearmR': D(-0.15, 0.9, 0.4)}
    play('skill2', [(0, {}), (8, high), (13, pull), (16, loose), (20, pull), (23, loose), (27, pull), (30, loose), (36, loose), (46, {})])

    # Désamorçage : accroupi, les deux mains au sol.
    squat = {'hips@': (0, 0.03, -0.25), 'thighR': E(-58, 12), 'shinR': E(118), 'thighL': E(-92, -10), 'shinL': E(112), 'spine': E(26),
             'chest': E(12), 'head': E(6), 'armR': D(-0.12, -0.7, -0.7), 'forearmR': D(0.28, -0.6, -0.75),
             'armL': D(0.55, -0.35, -0.75), 'forearmL': D(0.15, -0.7, -0.7), 'weapon': W((1, -0.2, 0), (0, 0, 1))}
    twist = {**squat, 'forearmR': D(0.45, -0.66, -0.6), 'handR': E(0, 0, 40), 'head': E(12, 0, -8)}
    play('skill3', [(0, {}), (9, squat), (15, twist), (21, squat), (27, twist), (33, squat), (44, {})])

    play('hurt', hurt_keys())
    dead = death_keys()
    for frame, pose in dead[3:]:
        pose['weapon'] = W((0.3, -1, 0), (1, 0, 0))
        pose['tail'] = E(-4)
    play('death', dead)

    cheer = {'armL': D(0.35, -0.2, 0.92), 'forearmL': D(0.1, -0.1, 0.99), 'weapon': W((0, -1, 0.1), (0, 0, 1)),
             'armR': D(-0.5, -0.45, -0.35), 'forearmR': D(0.2, -0.45, 0.87), 'chest': E(-8, 0, 8), 'head': E(-8, 0, -10),
             'thighR': E(0, 11), 'thighL': E(0, -11), 'hairTail': E(16)}
    play('victory', [(0, {}), (9, {'hips@': (0, 0, -0.08), 'thighR': E(-22), 'shinR': E(44), 'thighL': E(-22), 'shinL': E(44)}),
                     (17, {**cheer, 'hips@': (0, 0, 0.08), 'shinR': E(40), 'shinL': E(20), 'tail': E(30)}), (25, cheer),
                     (56, {**cheer, 'head': E(-4, 0, 12)}), (70, {})])


def build():
    c = Character()
    body(c, LOOK)
    face(c, LOOK)
    hair(c)
    gear(c)
    bow(c)
    animations(c, c.build('archer'))
