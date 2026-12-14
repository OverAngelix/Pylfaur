"""Épéiste : cheveux argent à mèche bleue, plastron, grande lame à tranchant d'énergie."""

import kit
from hero_body import Look, body, death_keys, face, hair_cap, hurt_keys, idle_keys, locks, run_keys
from rig import D, E, HAND, L, R, W, Character, clip

BLUE = 0x3A7BFF
ENERGY = 0x49B6FF
ARMOR = 0x98A2B5
ARMOR_DARK = 0x5A6274
LIME = 0xC5DF5C
BELT = 0x7A4A2C
STEEL = 0x6E7687
SILVER = 0xE4E9F2

LOOK = Look(skin=0xF0C4A2, hair=SILVER, eyes=BLUE, top=0x2A3857, pants=0x46525E, boots=0x262A33, gloves=0x23262E,
            chest=0.118, waist=0.068, hips=0.105, thigh=0.072, shin=0.056)


def hair(c):
    """Carré asymétrique : long du côté gauche, court à droite, une mèche bleue."""
    hair_cap(c, SILVER)
    locks(c, 'head', SILVER, [
        ((-0.07, -0.07, 1.125), (-0.092, -0.104, 1.035)), ((-0.03, -0.085, 1.14), (-0.055, -0.115, 1.055)),
        ((0.015, -0.085, 1.14), (-0.01, -0.118, 1.066)), ((0.06, -0.075, 1.13), (0.042, -0.114, 1.05)),
        ((-0.095, 0.0, 1.07), (-0.118, -0.02, 0.975)), ((-0.08, 0.06, 1.08), (-0.11, 0.075, 0.975)),
        ((-0.03, 0.095, 1.07), (-0.045, 0.125, 0.96)), ((0.035, 0.095, 1.07), (0.06, 0.125, 0.945)),
        ((0.085, 0.06, 1.08), (0.12, 0.07, 0.93)), ((0.1, 0.01, 1.085), (0.13, -0.005, 0.915)),
        ((0.092, -0.035, 1.085), (0.108, -0.075, 0.92)), ((-0.02, 0.02, 1.13), (-0.11, 0.05, 1.165)),
        ((0.04, 0.03, 1.13), (0.115, 0.09, 1.135)),
    ], radius=0.032)
    locks(c, 'head', BLUE, [((0.075, -0.06, 1.12), (0.118, -0.092, 0.93))], radius=0.02)


def armor(c):
    plate = [(-0.098, 0.868), (0.098, 0.868), (0.072, 0.775), (0.0, 0.748), (-0.072, 0.775)]
    c.add('chest', kit.prism(plate, 0.035), ARMOR, at=(0, -0.074, 0), material='metal')
    c.add('chest', kit.prism([(-0.05, 0.855), (0.05, 0.855), (0.0, 0.8)], 0.012), ARMOR_DARK, at=(0, -0.096, 0))
    c.add('chest', kit.box(0.012, 0.008, 0.07), ENERGY, at=(0, -0.102, 0.815), material=kit.glow(ENERGY), ink=0)
    for x in (-0.055, 0.055):
        c.add('chest', kit.box(0.022, 0.19, 0.012), BELT, at=(x, 0, 0.903), ink=0)
    # Épaulière d'un seul côté, à deux étages.
    c.add('armL', kit.ball(0.072, 2), ARMOR, at=(0.17, 0, 0.865), scale=(1.05, 1, 0.75), material='metal')
    c.add('armL', kit.box(0.11, 0.13, 0.022, 0.008), ARMOR_DARK, at=(0.188, 0, 0.832), rotate=(0, 0.35, 0), material='metal')
    c.add('armL', kit.box(0.018, 0.135, 0.014), LIME, at=(0.238, 0, 0.817), rotate=(0, 0.35, 0), ink=0)
    c.spike('armL', (0.19, 0, 0.9), (0.265, 0.01, 0.955), 0.03, ARMOR_DARK, material='metal')
    # Gantelet du bras armé, brassard de l'autre.
    c.limb('forearmR', (-0.196, 0, 0.665), (-0.214, 0, 0.54), 0.05, 0.044, ARMOR, material='metal')
    c.spike('forearmR', (-0.22, 0.02, 0.64), (-0.275, 0.09, 0.71), 0.026, ARMOR_DARK, material='metal')
    c.add('forearmR', kit.box(0.012, 0.012, 0.09), ENERGY, at=(-0.252, -0.012, 0.6), rotate=(0, 0.14, 0), material=kit.glow(ENERGY), ink=0)
    c.limb('forearmL', (0.199, 0, 0.65), (0.213, 0, 0.55), 0.04, 0.034, ARMOR_DARK, material='metal')
    c.add('hips', kit.lathe([(0.104, 0.592), (0.114, 0.612), (0.102, 0.636)], 14), BELT, scale=(1, 0.77, 1))
    c.add('hips', kit.box(0.034, 0.016, 0.034, 0.006), LIME, at=(0, -0.089, 0.613))
    for x, y in ((-0.108, -0.02), (0.112, -0.005)):
        c.add('hips', kit.box(0.05, 0.075, 0.085, 0.014), ARMOR_DARK, at=(x, y, 0.55))
        c.add('hips', kit.box(0.054, 0.079, 0.022, 0.006), BELT, at=(x, y, 0.586), ink=0)
    for side, s in (('R', R), ('L', L)):
        c.add(f'shin{side}', kit.box(0.07, 0.03, 0.07, 0.014), ARMOR, at=(s * 0.081, -0.047, 0.29), material='metal')
    # Pan de tissu derrière, qui suit la course.
    c.joint('tail', 'hips', (0, 0.075, 0.6), (0, 0.11, 0.34))
    c.add('tail', kit.prism([(-0.085, 0.6), (0.085, 0.6), (0.115, 0.36), (0.03, 0.4), (-0.05, 0.32), (-0.105, 0.37)], 0.014), BLUE,
          at=(0, 0.092, 0))


def blade(c):
    """Lame tenue vers l'avant au repos (-Y) : les poses lui donnent sa direction."""
    hand = HAND[R]
    c.joint('weapon', 'handR', tuple(hand), (hand.x, hand.y - 0.2, hand.z))
    x, z = hand.x, hand.z
    c.add('weapon', kit.cylinder(0.017, 0.17, 8), BELT, at=(x, 0.005, z), rotate=(1.5708, 0, 0))
    c.add('weapon', kit.ball(0.028, 1), ARMOR, at=(x, 0.095, z), material='metal')
    c.add('weapon', kit.box(0.05, 0.05, 0.18, 0.012), ARMOR_DARK, at=(x, -0.098, z), material='metal')
    c.add('weapon', kit.cylinder(0.026, 0.058, 12), ENERGY, at=(x, -0.098, z), rotate=(0, 1.5708, 0), material=kit.glow(ENERGY), ink=0)
    outline = [(-0.12, z - 0.055), (-0.12, z + 0.07), (-0.34, z + 0.085), (-0.37, z + 0.06), (-0.64, z + 0.07), (-0.84, z - 0.01),
               (-0.7, z - 0.072)]
    c.add('weapon', kit.prism(outline, 0.024, axis='x'), STEEL, at=(x, 0, 0), material='metal')
    edge = [(-0.13, z - 0.052), (-0.7, z - 0.07), (-0.84, z - 0.01), (-0.71, z - 0.098), (-0.14, z - 0.085)]
    c.add('weapon', kit.prism(edge, 0.012, axis='x'), ENERGY, at=(x, 0, 0), material=kit.glow(ENERGY))
    for y in (-0.24, -0.31, -0.45, -0.52):
        c.add('weapon', kit.box(0.028, 0.045, 0.018), 0x1C1F27, at=(x, y, z + 0.018), ink=0)


def animations(c, rig):
    ground = W((-0.05, -0.72, -0.55))
    stance = {
        'armR': E(-10, 13), 'forearmR': E(-18), 'weapon': ground, 'armL': E(0, -13), 'forearmL': E(-16),
        'thighR': E(0, 4), 'thighL': E(-3, -5), 'shinL': E(5), 'head': E(2),
    }
    play = lambda name, keys, **options: clip(rig, c.joints, name, keys, stance, **options)

    play('idle', idle_keys({'armR': E(-12, 15), 'armL': E(2, -15), 'tail': E(5)}))
    run = run_keys(arms=False)
    for frame, pose in run:
        swing = 1 if frame in (0, 20) else -1 if frame == 10 else 0
        pose.update({'armR': E(24 + 8 * swing, 20), 'forearmR': E(-32), 'weapon': W((-0.25, 0.85, -0.3)),
                     'armL': E(-42 * swing, -10), 'forearmL': E(-66), 'tail': E(38 + 6 * abs(swing))})
    play('run', run)

    windup = {'chest': E(-6, 0, -34), 'spine': E(-6, 0, -16), 'head': E(0, 0, 38), 'armR': D(-0.55, 0.3, 0.78),
              'forearmR': D(0.15, 0.35, 0.92), 'weapon': W((0.1, 0.92, 0.3)), 'armL': D(0.35, -0.85, -0.1), 'thighL': E(-26), 'shinL': E(30)}
    strike = {'chest': E(10, 0, 34), 'spine': E(16, 0, 12), 'head': E(-10, 0, -30), 'armR': D(0.1, -0.92, 0.02),
              'forearmR': D(0.45, -0.86, -0.22), 'weapon': W((0.65, -0.62, -0.42)), 'armL': D(0.6, 0.55, -0.5), 'hips@': (0, -0.05, -0.07),
              'thighL': E(-42), 'shinL': E(46), 'thighR': E(26), 'shinR': E(22), 'tail': E(30)}
    play('attack', [(0, {}), (7, windup), (10, {**windup, 'chest': E(-8, 0, -40)}), (14, strike), (19, strike), (28, {})])

    # Tourbillon : lame à l'horizontale, un tour complet.
    spread = {'armR': D(-1, 0, 0.08), 'forearmR': D(-1, -0.12, 0), 'weapon': W((-1, -0.1, 0)), 'armL': D(0.85, 0.35, -0.3),
              'hips@': (0, 0, -0.08), 'thighR': E(-24, 12), 'shinR': E(48), 'thighL': E(-24, -12), 'shinL': E(48), 'tail': E(46)}
    spin = [(0, {})] + [(6 + 4 * i, {**spread, 'root': E(0, 0, 90 * i)}) for i in range(5)] + [(32, {'root': E(0, 0, 360)})]
    play('skill1', spin, linear=True)

    # Garde : lame en travers devant le corps.
    block = {'hips@': (0, 0.02, -0.11), 'thighR': E(-18, 14), 'shinR': E(52), 'thighL': E(-46, -8), 'shinL': E(62), 'spine': E(10),
             'armR': D(-0.25, -0.75, -0.55), 'forearmR': D(0.35, -0.9, 0.3), 'weapon': W((1, -0.12, 0.22)),
             'armL': D(0.2, -0.85, -0.45), 'forearmL': D(-0.5, -0.7, 0.45), 'head': E(-6)}
    play('skill2', [(0, {}), (8, block), (34, {**block, 'spine': E(13)}), (44, {})])

    # Charge : il se ramasse puis fonce, lame en avant.
    crouch = {'hips@': (0, 0.07, -0.13), 'spine': E(22), 'thighR': E(-10), 'shinR': E(64), 'thighL': E(-56), 'shinL': E(70),
              'armR': D(-0.45, 0.5, -0.6), 'weapon': W((-0.2, -0.95, -0.1)), 'armL': D(0.3, -0.8, -0.3), 'head': E(-20)}
    lunge = {'hips@': (0, -0.16, -0.1), 'spine': E(34), 'chest': E(6, 0, 14), 'head': E(-34, 0, -10), 'armR': D(-0.1, -0.98, -0.12),
             'forearmR': D(0.12, -0.99, 0), 'weapon': W((0.05, -1, 0.02)), 'armL': D(0.45, 0.82, -0.32), 'forearmL': D(0.3, 0.9, -0.2),
             'thighL': E(-58), 'shinL': E(40), 'thighR': E(46), 'shinR': E(34), 'footR': E(40), 'tail': E(70)}
    play('skill3', [(0, {}), (8, crouch), (13, lunge), (24, lunge), (34, {})])

    play('hurt', hurt_keys())
    dead = death_keys()
    for frame, pose in dead[3:]:
        pose['weapon'] = W((-0.4, -0.9, 0.02), (0, 0, 1))
    play('death', dead)

    raised = {'armR': D(-0.28, -0.1, 0.95), 'forearmR': D(-0.05, -0.12, 0.99), 'weapon': W((0.05, -0.1, 1), (0, 1, 0)),
              'armL': E(0, -34), 'forearmL': E(-95), 'chest': E(-8), 'head': E(-10, 0, 10), 'thighR': E(0, 10), 'thighL': E(0, -10)}
    hop = {**raised, 'hips@': (0, 0, 0.07), 'shinR': E(34), 'shinL': E(34), 'tail': E(30)}
    play('victory', [(0, {}), (10, {'hips@': (0, 0, -0.09), 'shinR': E(48), 'shinL': E(48), 'thighR': E(-24), 'thighL': E(-24)}),
                     (18, hop), (26, raised), (58, {**raised, 'head': E(-6, 0, -8)}), (70, {})])


def build():
    c = Character()
    body(c, LOOK)
    face(c, LOOK)
    hair(c)
    armor(c)
    blade(c)
    animations(c, c.build('sword'))
