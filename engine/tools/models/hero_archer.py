"""Archer : corps de base masculin, arc à corde qui se tend et flèche encochée."""

import math

import kit
from anatomy import MAN, character, curl
from mathutils import Vector
from moves import death, feet, hurt, idle, run, stance
from rig import D, E, FOLLOW_HAND, IK, W, clip

WOOD = 0x5A3A26
METAL = 0x8A92A2
METAL_DARK = 0x3B404D
GREEN = 0x2F8F57
ENERGY = 0x56F08A
# Retrait de la corde par rapport à la poignée, et demi-longueur de l'arc.
STRING = 0.085
HALF = 0.37


def bow(c):
    """Au repos l'arc est couché d'avant en arrière ; la corde a son propre os, qui suit la main qui tire."""
    grip = c.grips['L']
    x, y, z = grip
    c.joint('weapon', 'handL', grip, grip + Vector((0, -0.2, 0)))
    nock = grip + Vector((0, 0, STRING))
    c.joint('nock', 'handL', nock, nock + Vector((0, 0, 0.08)))
    c.joint('arrow', 'nock', nock, nock + Vector((0, 0, -0.2)))
    along = (math.pi / 2, 0, 0)
    c.add('weapon', kit.cylinder(0.0128, 0.1, 12), WOOD, at=(x, y, z), rotate=along)
    for i in range(5):
        c.add('weapon', kit.lathe([(0.014, -0.003), (0.0148, 0.0), (0.014, 0.003)], 12), METAL_DARK, at=(x, y - 0.034 + 0.017 * i, z),
              rotate=along, ink=0)
    for end in (-1, 1):
        points = [(0.048, 0.0), (0.085, -0.016), (0.14, -0.022), (0.21, -0.002), (0.28, 0.038), (0.33, 0.078), (0.35, 0.094), (HALF, STRING)]
        for i, (a, b) in enumerate(zip(points, points[1:])):
            width = 0.0135 - 0.0013 * i
            c.limb('weapon', (x, y + end * a[0], z + a[1]), (x, y + end * b[0], z + b[1]), width, width * 0.92,
                   METAL_DARK if i < 2 else METAL, sides=10, smooth=False, ink=0.0022)
        for at, color in ((0.14, GREEN), (0.28, GREEN)):
            c.add('weapon', kit.lathe([(0.0125, -0.008), (0.0135, 0.0), (0.0125, 0.008)], 12), color,
                  at=(x, y + end * at, z + (-0.022 if at < 0.2 else 0.038)), rotate=along, ink=0)
        c.add('weapon', kit.ball(0.0105, 2), ENERGY, at=(x, y + end * HALF, z + STRING), material=kit.glow(ENERGY), ink=0)

    # Corde : deux brins dont le milieu appartient à l'os « nock ».
    for end in (-1, 1):
        start, stop = Vector((x, y + end * HALF, z + STRING)), Vector(nock)
        bm = kit.cylinder(0.0022, (stop - start).length, 6)
        turn = Vector((0, 0, 1)).rotation_difference((stop - start).normalized()).to_euler()
        middle = (start + stop) / 2
        weights = [{'nock': 1} if v.co.z > 0 else {'weapon': 1} for v in bm.verts]
        c.add(weights, bm, ENERGY, at=tuple(middle), rotate=tuple(turn), material=kit.glow(ENERGY), ink=0)

    # Flèche : fût, pointe et empennage, vers l'avant de l'arc.
    tail = nock + Vector((0, 0, 0.006))
    head = nock + Vector((0, 0, -0.34))
    c.limb('arrow', tail, head, 0.0042, 0.0042, WOOD, sides=6, ink=0.0015)
    c.add('arrow', kit.cylinder(0.011, 0.036, 8, top=0.0), ENERGY, at=tuple(head + Vector((0, 0, -0.016))), rotate=(math.pi, 0, 0),
          material=kit.glow(ENERGY), ink=0)
    for turn in (0.0, 2.1, 4.2):
        side = Vector((math.cos(turn), math.sin(turn), 0))
        c.limb('arrow', tail + side * 0.009 + Vector((0, 0, -0.012)), tail + side * 0.009 + Vector((0, 0, -0.06)), 0.0045, 0.0012, GREEN,
               sides=4, ink=0)


def animations(c, rig):
    carry = W((0.08, -0.86, 0.5), (0, 0.5, 0.86))
    base = stance({
        'armL': D(0.3, 0.02, -0.95), 'forearmL': D(0.22, -0.42, -0.88), 'handL': carry, **curl('L'), 'scale:arrow': 0.001,
        'armR': E(2, -9), 'forearmR': E(-16), **curl('R', 0.35),
    })
    play = lambda name, keys, **options: clip(c, rig, name, keys, base, **options)

    play('idle', idle(base, {'forearmL': D(0.22, -0.45, -0.86), 'handL': W((0.08, -0.82, 0.56), (0, 0.56, 0.82))}))

    def carried(phase):
        swing = math.cos(2 * math.pi * phase)
        return {'armL': D(0.34, 0.1 - 0.2 * swing, -0.93), 'forearmL': D(0.2, -0.7, -0.7), 'handL': W((0.1, -0.98, 0.1), (0, 0.1, 1)),
                'armR': E(8 + 46 * swing, -6), 'forearmR': E(-75 + 24 * swing), **curl('R', 0.55)}

    play('run', run(lean=18, extra=carried), linear=True)

    # Tir : de profil, bras d'arc tendu, corde ramenée à la joue, puis lâchée.
    sideways = {**feet(right=(-0.085, 0.14), left=(0.045, -0.16), yaw_right=-70, yaw_left=-28), 'hips': E(0, 0, -34),
                'hips@': (0, 0.01, -0.035), 'spine': E(0, 0, -20), 'chest': E(-3, 0, -20), 'neck': E(2, 0, 30), 'head': E(2, 0, 40)}
    upright = W((0, 0, 1), (0, 1, 0))
    raised = {**sideways, 'clavicleL': E(0, -6), 'armL': D(0.08, -0.99, 0.02), 'forearmL': D(-0.1, -0.99, 0.04), 'handL': upright,
              'scale:arrow': 1.0, **curl('R', 0.8)}
    nocked = {**raised, 'ik:handR': IK(-0.015, -0.25, 0.985, pole=(-1, 0.2, -0.3)), 'follow:nock': FOLLOW_HAND}
    drawn = {**raised, 'ik:handR': IK(-0.035, -0.035, 1.055, pole=(-0.9, 0.45, 0.25)), 'follow:nock': FOLLOW_HAND, 'clavicleR': E(0, 8),
             'chest': E(-6, 0, -26), 'head': E(2, 0, 46), 'handL': upright}
    loosed = {**raised, 'ik:handR': IK(-0.11, 0.09, 1.055, pole=(-0.8, 0.7, 0.2)), 'scale:arrow': 0.001, 'handL': W((0, -0.35, 0.94), (0, 0.94, 0.35)),
              **curl('R', 0.1)}
    play('attack', [(0, {}), (8, nocked), (15, drawn), (19, drawn), (21, loosed), (27, loosed), (40, {})])

    # Roulade : un tour vers l'avant, roulé en boule, autour du milieu du corps et non des pieds.
    tuck = {'ik:footR': None, 'ik:footL': None, 'hips@': (0, 0, -0.31), 'spine': E(42), 'chest': E(28), 'neck': E(18), 'head': E(30),
            'thighR': E(-112), 'shinR': E(132), 'thighL': E(-112), 'shinL': E(132), 'footR': E(20), 'footL': E(20),
            'armR': D(-0.2, -0.9, -0.35), 'armL': D(0.3, -0.85, -0.35), 'forearmR': D(0.2, -0.4, -0.9), 'forearmL': D(-0.1, -0.5, -0.85),
            'handL': W((1, -0.1, 0), (0, 0, 1)), **curl('R', 0.7)}
    dive = {'hips@': (0, -0.05, -0.2), 'spine': E(34), 'head': E(-10), 'armR': D(-0.2, -0.95, -0.2), **feet(right=(-0.09, 0.14), left=(0.09, -0.06))}
    roll = [(0, {}), (4, dive), (8, tuck)]
    centre = 0.36
    for i in range(1, 9):
        angle = math.radians(45 * i)
        roll.append((8 + 2 * i, {**tuck, 'root': E(45 * i), 'root@': (0, math.sin(angle) * centre, (1 - math.cos(angle)) * centre)}))
    landed = {'root': E(360), 'hips@': (0, -0.01, -0.22), 'spine': E(18), 'head': E(-12),
              **feet(right=(-0.1, 0.12), left=(0.09, -0.1))}
    roll += [(29, landed), (40, {'root': E(360)})]
    play('skill1', roll, linear=True, floor=True, rolling=range(8, 25))

    # Salve : un genou à terre, l'arc levé, trois flèches d'affilée.
    kneel = {'ik:footL': IK(0.085, -0.17, 0.065), 'footL': E(0, 0, -20), 'ik:footR': IK(-0.085, 0.24, 0.1, pole=(0, -0.3, -1)),
             'footR': E(75, 0, -20), 'hips@': (0, 0.02, -0.27), 'hips': E(0, 0, -24), 'spine': E(-6, 0, -18), 'chest': E(-10, 0, -18),
             'neck': E(-8, 0, 24), 'head': E(-14, 0, 32)}
    aim_up = {**kneel, 'armL': D(0.06, -0.76, 0.65), 'forearmL': D(-0.06, -0.76, 0.65), 'handL': W((0, 0.65, 0.76), (0, 0.76, -0.65)),
              'scale:arrow': 1.0, **curl('R', 0.8)}
    pick = {**aim_up, 'ik:handR': IK(-0.02, -0.19, 0.93, pole=(-1, 0.1, -0.4)), 'follow:nock': FOLLOW_HAND}
    full = {**aim_up, 'ik:handR': IK(-0.05, 0.015, 0.82, pole=(-1, 0.5, -0.1)), 'follow:nock': FOLLOW_HAND, 'chest': E(-14, 0, -24)}
    loose = {**aim_up, 'ik:handR': IK(-0.13, 0.1, 0.82, pole=(-1, 0.7, -0.1)), 'scale:arrow': 0.001, **curl('R', 0.1)}
    grab = {**aim_up, 'ik:handR': IK(-0.1, 0.1, 1.05, pole=(-1, 0.3, 0)), 'scale:arrow': 0.001}
    volley = [(0, {}), (10, pick), (16, full), (18, loose)]
    volley += [(21, grab), (24, pick), (28, full), (30, loose), (33, grab), (36, pick), (40, full), (42, loose), (48, loose), (62, {})]
    play('skill2', volley)

    # Désamorçage : accroupi, une main qui fouille le mécanisme, l'autre posant l'arc.
    crouch = {**feet(right=(-0.11, 0.13), left=(0.1, -0.11), yaw_right=-34, yaw_left=22), 'hips@': (0, 0.05, -0.31), 'hips': E(14),
              'spine': E(24), 'chest': E(16), 'neck': E(-6), 'head': E(2), 'footR': E(46, 0, -30),
              'ik:handR': IK(-0.045, -0.25, 0.13, pole=(-1, 0.4, 0)), 'handR': E(-20), 'armL': D(0.62, -0.5, -0.6),
              'forearmL': D(0.2, -0.85, -0.48), 'handL': W((0.95, -0.3, 0), (0, 0, 1)), **curl('R', 0.55)}
    turn = {**crouch, 'ik:handR': IK(-0.005, -0.27, 0.11, pole=(-1, 0.4, 0)), 'handR': E(-20, 0, 50), 'head': E(6, 0, -8), **curl('R', 0.8)}
    back = {**crouch, 'ik:handR': IK(-0.085, -0.24, 0.12, pole=(-1, 0.4, 0)), 'handR': E(-20, 0, -40), 'head': E(2, 6, 6)}
    play('skill3', [(0, {}), (12, crouch), (18, turn), (24, back), (30, turn), (36, back), (42, turn), (48, crouch), (64, {})])

    play('hurt', hurt())
    fall = death()
    lost = W((0.45, -0.89, 0), (1, 0.5, 0))
    play('death', [(frame, {**pose, 'handL': lost, **curl('L', 0.7)} if frame >= 50 else pose) for frame, pose in fall], floor=True)

    cheer = {'armL': D(0.42, -0.12, 0.9), 'forearmL': D(0.12, -0.08, 0.99), 'handL': W((0, -0.99, 0.12), (0, 0.12, 0.99)),
             'clavicleL': E(0, -16), 'armR': D(-0.55, -0.35, -0.3), 'forearmR': D(0.15, -0.4, 0.9), **curl('R', 1.0), 'chest': E(-8, 0, 8),
             'head': E(-10, 0, -12), **feet(right=(-0.11, 0.03), left=(0.11, -0.04), yaw_right=-22, yaw_left=18)}
    dip = {'hips@': (0, 0, -0.12), 'spine': E(12), 'head': E(8)}
    play('victory', [(0, {}), (10, dip), (18, {**cheer, 'hips@': (0, 0, 0.02)}), (24, cheer),
                     (32, {**cheer, 'forearmR': D(0.1, -0.7, 0.7)}), (38, cheer), (66, {**cheer, 'head': E(-6, 4, 6)}), (86, {})])


def build():
    c = character(MAN)
    bow(c)
    animations(c, c.build('archer'))
