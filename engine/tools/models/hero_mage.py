"""Mage : longue tresse violette, manteau fendu à doublure, condensateur dans le dos, gantelet à orbe."""

import math

import kit
from hero_body import Look, body, death_keys, face, hair_cap, hurt_keys, idle_keys, locks, run_keys
from rig import D, E, HAND, L, R, Character, clip

VIOLET = 0xA55BFF
ENERGY = 0xC08BFF
COAT = 0x35265C
LINING = 0x7E46C9
GOLD = 0xD9B45A
HAIR = 0x43295F
METAL = 0x9AA0B0
METAL_DARK = 0x4A4F5E

LOOK = Look(skin=0xD8A27E, hair=HAIR, eyes=VIOLET, top=COAT, pants=0x2A2736, boots=0x1F1D28, gloves=0x2A2736,
            chest=0.12, waist=0.07, hips=0.104, thigh=0.06, shin=0.043)


def hair(c):
    """Mèches qui encadrent le visage, grande frange de côté et tresse dans le dos."""
    hair_cap(c, HAIR, 0.116)
    locks(c, 'head', HAIR, [
        ((0.05, -0.065, 1.14), (-0.045, -0.12, 1.072)), ((0.075, -0.06, 1.125), (0.005, -0.122, 1.062)),
        ((0.02, -0.08, 1.14), (-0.075, -0.108, 1.05)), ((0.085, -0.055, 1.11), (0.1, -0.095, 0.95)),
        ((-0.085, -0.055, 1.11), (-0.108, -0.085, 0.965)), ((-0.1, -0.01, 1.08), (-0.125, -0.03, 0.94)),
        ((0.1, -0.01, 1.08), (0.128, -0.02, 0.93)),
    ], radius=0.033)
    locks(c, 'head', VIOLET, [((0.06, -0.07, 1.13), (0.07, -0.118, 1.02))], radius=0.02)
    c.joint('hairTail', 'head', (0, 0.1, 1.02), (0, 0.16, 0.66))
    for i, radius in enumerate((0.052, 0.046, 0.04, 0.034, 0.028)):
        z = 0.985 - i * 0.07
        c.add('hairTail', kit.ball(radius, 1, 1.15), HAIR if i % 2 == 0 else kit.shade(HAIR, 1.2),
              at=(0.008 * (-1) ** i, 0.115 + 0.012 * i, z))
    c.add('hairTail', kit.cylinder(0.022, 0.025, 8), GOLD, at=(0.0, 0.17, 0.65), material='metal')
    c.spike('hairTail', (0, 0.17, 0.64), (0.0, 0.185, 0.55), 0.03, VIOLET)


def coat(c):
    # Col montant, ouvert devant.
    for x, y, turn, width in ((-0.07, -0.022, 1.15, 0.075), (0.07, -0.022, -1.15, 0.075), (-0.042, 0.052, 0.55, 0.075),
                              (0.042, 0.052, -0.55, 0.075)):
        c.add('chest', kit.prism([(-width / 2, 0.875), (width / 2, 0.875), (width / 2 + 0.012, 0.955), (-width / 2 - 0.006, 0.945)], 0.014),
              COAT, at=(x, y, 0), rotate=(0, 0, turn))
    # Revers et fermoirs dorés.
    for s in (R, L):
        c.add('chest', kit.prism([(s * 0.012, 0.79), (s * 0.075, 0.885), (s * 0.028, 0.895)], 0.012), LINING, at=(0, -0.09, 0))
    for z in (0.775, 0.73):
        c.add('spine' if z < 0.74 else 'chest', kit.box(0.05, 0.012, 0.012), GOLD, at=(0, -0.085 + (0.01 if z < 0.74 else 0), z), material='metal', ink=0)
    c.add('hips', kit.lathe([(0.108, 0.59), (0.116, 0.615), (0.104, 0.64)], 14), METAL_DARK, scale=(1, 0.77, 1))
    c.add('hips', kit.disc(0.026, 8), VIOLET, at=(0, -0.092, 0.615), rotate=(math.pi / 2, 0, 0), material=kit.glow(VIOLET), ink=0)
    # Pans longs : un derrière, un de chaque côté, avec leur liseré.
    c.joint('coatBack', 'hips', (0, 0.085, 0.6), (0, 0.13, 0.22))
    back = [(-0.095, 0.61), (0.095, 0.61), (0.15, 0.17), (0.05, 0.22), (0.0, 0.3), (-0.05, 0.22), (-0.15, 0.17)]
    c.add('coatBack', kit.prism(back, 0.018), COAT, at=(0, 0.1, 0))
    c.add('coatBack', kit.prism([(-0.1, 0.2), (0.1, 0.2), (0.0, 0.34)], 0.006), LINING, at=(0, 0.113, 0))
    for side, s in (('R', R), ('L', L)):
        bone = f'coat{side}'
        c.joint(bone, 'hips', (s * 0.105, 0.02, 0.6), (s * 0.15, 0.02, 0.24))
        # Tournés de trois quarts pour se voir de face ; le liseré suit le même plan.
        place = {'at': (s * 0.112, 0.022, 0), 'rotate': (0, -s * 0.12, s * 0.9)}
        panel = [(-0.075, 0.61), (0.07, 0.61), (0.095, 0.2), (0.0, 0.25), (-0.095, 0.2)]
        c.add(bone, kit.prism(panel, 0.016, axis='x'), COAT, **place)
        trim = [(-0.095, 0.2), (0.0, 0.25), (0.095, 0.2), (0.093, 0.228), (0.0, 0.278), (-0.093, 0.228)]
        c.add(bone, kit.prism(trim, 0.021, axis='x'), GOLD, ink=0, **place)
    for side, s in (('R', R), ('L', L)):
        # Manches larges qui s'évasent au poignet.
        c.limb(f'arm{side}', (s * 0.145, 0, 0.86), (s * 0.19, 0, 0.69), 0.05, 0.04, COAT)
        c.limb(f'forearm{side}', (s * 0.19, 0, 0.69), (s * 0.213, 0, 0.56), 0.042, 0.052, COAT)
        c.add(f'forearm{side}', kit.lathe([(0.054, 0.0), (0.057, 0.018)], 10), LINING, at=(s * 0.212, 0, 0.548))
        c.add(f'shin{side}', kit.lathe([(0.052, 0.205), (0.058, 0.23)], 12), GOLD, at=(s * 0.082, 0, 0), material='metal')


def gear(c):
    # Condensateur : boîtier et deux bobines annelées.
    c.add('chest', kit.box(0.17, 0.07, 0.17, 0.018), METAL_DARK, at=(0, 0.125, 0.79), material='metal')
    c.add('chest', kit.box(0.07, 0.012, 0.09), ENERGY, at=(0, 0.163, 0.79), material=kit.glow(VIOLET), ink=0)
    for x in (-0.085, 0.085):
        c.add('chest', kit.cylinder(0.03, 0.2, 10), METAL, at=(x, 0.13, 0.86), material='metal')
        for z in (0.91, 0.94):
            c.add('chest', kit.lathe([(0.036, 0.0), (0.036, 0.012)], 10), ENERGY, at=(x, 0.13, z), material=kit.glow(ENERGY), ink=0)
        c.add('chest', kit.ball(0.028, 1), METAL, at=(x, 0.13, 0.972), material='metal')
    # Gantelet droit : l'orbe est serti dans un anneau sur le dos de la main.
    c.limb('forearmR', (-0.198, 0, 0.66), (-0.216, 0, 0.53), 0.05, 0.043, METAL, material='metal')
    for z in (0.635, 0.56):
        c.add('forearmR', kit.lathe([(0.056, 0.0), (0.056, 0.014)], 10), GOLD, at=(-0.2 - (0.66 - z) * 0.14, 0, z), material='metal')
    hand = HAND[R]
    c.add('handR', kit.box(0.02, 0.066, 0.07, 0.008), METAL, at=(hand.x - 0.03, 0, hand.z + 0.008), material='metal')
    c.add('handR', kit.ball(0.034, 2), ENERGY, at=(hand.x - 0.052, -0.004, hand.z + 0.008), material=kit.glow(ENERGY))
    c.add('handR', kit.lathe([(0.038, -0.008), (0.046, 0.0), (0.038, 0.008)], 12), GOLD, at=(hand.x - 0.045, -0.004, hand.z + 0.008),
          rotate=(0, math.pi / 2, 0), material='metal', ink=0)
    # Lunettes fines.
    for s in (R, L):
        for dx, dz, w, h in ((0, 0.027, 0.056, 0.005), (0, -0.027, 0.056, 0.005), (-0.028, 0, 0.005, 0.054), (0.028, 0, 0.005, 0.054)):
            c.add('head', kit.box(w, 0.005, h), GOLD, at=(s * 0.039 + dx, -0.114, 1.01 + dz), material='metal', ink=0)
    c.add('head', kit.box(0.02, 0.005, 0.005), GOLD, at=(0, -0.114, 1.02), material='metal', ink=0)


def animations(c, rig):
    stance = {
        'armR': E(-6, 16), 'forearmR': E(-46, 0, 0), 'armL': E(0, -13), 'forearmL': E(-12),
        'thighR': E(0, 3), 'thighL': E(-3, -4), 'shinL': E(5), 'head': E(2, 0, 0), 'coatR': E(0, 6), 'coatL': E(0, -6),
    }
    play = lambda name, keys, **options: clip(rig, c.joints, name, keys, stance, **options)

    play('idle', idle_keys({'armR': E(-10, 18), 'forearmR': E(-54), 'armL': E(2, -15), 'coatBack': E(4), 'hairTail': E(4)}))
    run = run_keys(lean=14)
    for frame, pose in run:
        swing = 1 if frame in (0, 20) else -1 if frame == 10 else 0
        pose.update({'coatBack': E(44 + 8 * abs(swing)), 'coatR': E(34, 14), 'coatL': E(34, -14), 'hairTail': E(34 - 8 * abs(swing))})
    play('run', run)

    # Trait d'énergie : le gantelet part en avant, recul bref.
    ready = {'chest': E(0, 0, -28), 'head': E(0, 0, 24), 'armR': D(-0.75, 0.3, -0.25), 'forearmR': D(-0.25, -0.5, 0.8),
             'thighL': E(-18), 'shinL': E(22)}
    cast = {'chest': E(4, 0, 26), 'spine': E(8), 'head': E(-4, 0, -22), 'armR': D(-0.05, -0.99, 0.05), 'forearmR': D(0.08, -1, 0.06),
            'armL': D(0.55, 0.6, -0.55), 'thighL': E(-30), 'shinL': E(32), 'thighR': E(20), 'hips@': (0, -0.03, -0.03)}
    recoil = {**cast, 'forearmR': D(0.0, -0.85, 0.5), 'spine': E(0), 'coatBack': E(18)}
    play('attack', [(0, {}), (7, ready), (11, cast), (15, recoil), (19, cast), (28, {})])

    # Boule de feu : les deux mains la forment sur le côté, puis la lancent.
    gather = {'chest': E(-6, 0, -46), 'spine': E(-4, 0, -12), 'head': E(0, 0, 50), 'hips@': (0, 0.02, -0.07),
              'armR': D(-0.65, 0.55, -0.1), 'forearmR': D(0.15, -0.35, 0.3), 'armL': D(-0.25, -0.75, -0.3), 'forearmL': D(-0.85, 0.15, 0.1),
              'thighL': E(-26), 'shinL': E(36), 'shinR': E(28)}
    throw = {'chest': E(12, 0, 18), 'spine': E(14), 'head': E(-14, 0, -18), 'hips@': (0, -0.07, -0.08),
             'armR': D(-0.1, -0.98, 0.1), 'forearmR': D(0.2, -0.98, 0.05), 'armL': D(0.1, -0.98, 0.1), 'forearmL': D(-0.2, -0.98, 0.05),
             'thighL': E(-48), 'shinL': E(48), 'thighR': E(26), 'shinR': E(20), 'coatBack': E(26), 'hairTail': E(20)}
    play('skill1', [(0, {}), (10, gather), (18, {**gather, 'chest': E(-8, 0, -52)}), (23, throw), (32, throw), (44, {})])

    # Téléportation : elle se ramasse, disparaît, puis resurgit.
    fold = {'hips@': (0, 0, -0.16), 'thighR': E(-46), 'shinR': E(86), 'thighL': E(-46), 'shinL': E(86), 'spine': E(26), 'head': E(14),
            'armR': D(0.55, -0.75, -0.2), 'forearmR': D(0.75, -0.2, 0.6), 'armL': D(-0.55, -0.75, -0.2), 'forearmL': D(-0.75, -0.2, 0.6)}
    open_up = {'armR': D(-0.9, -0.2, 0.3), 'forearmR': D(-0.75, -0.3, 0.6), 'armL': D(0.9, -0.2, 0.3), 'forearmL': D(0.75, -0.3, 0.6),
               'chest': E(-10), 'head': E(-8), 'coatR': E(0, 34), 'coatL': E(0, -34), 'coatBack': E(30), 'thighR': E(0, 9), 'thighL': E(0, -9)}
    play('skill2', [(0, {}), (8, fold), (13, {**fold, 'root*': 0.04, 'root': E(0, 0, 90)}), (17, {**fold, 'root*': 0.04, 'root': E(0, 0, 180)}),
                    (23, {**open_up, 'root*': 1.08, 'root': E(0, 0, 270)}), (28, {**open_up, 'root': E(0, 0, 360)}),
                    (40, {'root': E(0, 0, 360)})])

    # Barrière : bras croisés, puis grands ouverts.
    cross = {'armR': D(0.3, -0.85, -0.2), 'forearmR': D(0.8, -0.25, 0.55), 'armL': D(-0.3, -0.85, -0.2), 'forearmL': D(-0.8, -0.25, 0.55),
             'hips@': (0, 0, -0.07), 'thighR': E(-20, 8), 'shinR': E(38), 'thighL': E(-20, -8), 'shinL': E(38), 'head': E(14), 'spine': E(10)}
    ward = {'armR': D(-0.85, -0.45, 0.28), 'forearmR': D(-0.5, -0.55, 0.67), 'armL': D(0.85, -0.45, 0.28), 'forearmL': D(0.5, -0.55, 0.67),
            'chest': E(-10), 'head': E(-10), 'thighR': E(0, 10), 'thighL': E(0, -10), 'coatBack': E(28), 'coatR': E(0, 28),
            'coatL': E(0, -28), 'hairTail': E(24), 'hips@': (0, 0, 0.012)}
    play('skill3', [(0, {}), (8, cross), (14, cross), (20, ward), (36, {**ward, 'chest': E(-13)}), (48, {})])

    play('hurt', hurt_keys())
    dead = death_keys()
    for frame, pose in dead[3:]:
        # Couché sur le dos : les pans se mettent à plat.
        pose.update({'coatBack': E(-2), 'coatR': E(0, 0, -38), 'coatL': E(0, 0, 38)})
    play('death', dead)

    pose = {'armR': D(-0.35, -0.55, 0.76), 'forearmR': D(0.15, -0.2, 0.97), 'armL': E(0, -36), 'forearmL': E(-102), 'chest': E(-6, 0, -10),
            'head': E(-6, 0, 14), 'thighR': E(0, 8), 'thighL': E(-8, -9), 'shinL': E(14)}
    play('victory', [(0, {}), (10, {'hips@': (0, 0, -0.06), 'armR': E(-30, 26), 'head': E(10)}), (20, {**pose, 'coatBack': E(24)}),
                     (28, pose), (58, {**pose, 'forearmR': D(0.25, -0.3, 0.92), 'head': E(-4, 0, 4)}), (70, {})])


def build():
    c = Character()
    body(c, LOOK)
    face(c, LOOK)
    hair(c)
    coat(c)
    gear(c)
    animations(c, c.build('mage'))
