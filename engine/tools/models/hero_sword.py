"""Épéiste : corps de base féminin et grande lame, tenue à deux mains pour frapper."""

import math

import kit
from anatomy import WOMAN, character, curl
from mathutils import Vector
from moves import death, feet, hurt, idle, run, stance
from rig import D, E, GRIP, IK, W, clip

STEEL = 0x8A92A2
STEEL_DARK = 0x3B404D
EDGE = 0xCBD3E0
ENERGY = 0x49B6FF
LEATHER = 0x5A3A26


def blade(c):
    """Au repos la lame pointe vers l'avant : l'orientation de la main lui donne sa direction."""
    grip = c.grips['R']
    x, y, z = grip
    c.joint('weapon', 'handR', grip, grip + Vector((0, -0.2, 0)))
    along = (math.pi / 2, 0, 0)
    c.add('weapon', kit.cylinder(0.0125, 0.17, 12), LEATHER, at=(x, y + 0.04, z), rotate=along)
    for i in range(7):
        c.add('weapon', kit.lathe([(0.0138, -0.004), (0.0145, 0.0), (0.0138, 0.004)], 12), STEEL_DARK, at=(x, y - 0.03 + i * 0.022, z),
              rotate=along, ink=0)
    c.add('weapon', kit.cylinder(0.02, 0.03, 10, top=0.014), STEEL, at=(x, y + 0.138, z), rotate=along, material='metal')
    # Garde à deux ailes et cœur d'énergie.
    c.add('weapon', kit.box(0.034, 0.028, 0.12, 0.008, 2), STEEL_DARK, at=(x, y - 0.06, z), material='metal')
    for sign in (-1, 1):
        c.add('weapon', kit.prism([(y - 0.075, z + sign * 0.052), (y - 0.045, z + sign * 0.06), (y - 0.1, z + sign * 0.095)], 0.02, axis='x'),
              STEEL, at=(x, 0, 0), material='metal')
    c.add('weapon', kit.cylinder(0.017, 0.042, 16), ENERGY, at=(x, y - 0.062, z), rotate=(0, math.pi / 2, 0), material=kit.glow(ENERGY), ink=0)
    # Lame : âme, tranchants biseautés, gorge et rainure lumineuse.
    core = [(y - 0.08, z - 0.033), (y - 0.08, z + 0.038), (y - 0.25, z + 0.046), (y - 0.275, z + 0.032), (y - 0.62, z + 0.042),
            (y - 0.75, z - 0.004), (y - 0.62, z - 0.04)]
    c.add('weapon', kit.prism(core, 0.015, axis='x'), STEEL, at=(x, 0, 0), material='metal')
    bevel = [(y - 0.085, z - 0.033), (y - 0.62, z - 0.04), (y - 0.75, z - 0.004), (y - 0.63, z - 0.058), (y - 0.095, z - 0.05)]
    c.add('weapon', kit.prism(bevel, 0.007, axis='x'), EDGE, at=(x, 0, 0), material='metal', ink=0.0022)
    spine = [(y - 0.08, z + 0.038), (y - 0.25, z + 0.046), (y - 0.25, z + 0.056), (y - 0.09, z + 0.049)]
    c.add('weapon', kit.prism(spine, 0.022, axis='x'), STEEL_DARK, at=(x, 0, 0), material='metal')
    for side in (-1, 1):
        c.add('weapon', kit.box(0.002, 0.46, 0.008), ENERGY, at=(x + side * 0.0086, y - 0.34, z + 0.004), material=kit.glow(ENERGY), ink=0)
        c.add('weapon', kit.box(0.002, 0.46, 0.003), STEEL_DARK, at=(x + side * 0.0086, y - 0.34, z - 0.016), ink=0)
        for i in range(4):
            c.add('weapon', kit.disc(0.0042, 8), STEEL_DARK, at=(x + side * 0.0088, y - 0.12 - 0.03 * i, z + 0.016),
                  rotate=(0, side * math.pi / 2, 0), ink=0)


def animations(c, rig):
    rest = W((-0.22, -0.66, -0.72), (0, -0.7, 0.66))
    base = stance({
        'armR': D(-0.34, 0.02, -0.94), 'forearmR': D(-0.22, -0.55, -0.8), 'handR': rest, **curl('R'),
    })
    play = lambda name, keys, **options: clip(c, rig, name, keys, base, **options)

    play('idle', idle(base, {'forearmR': D(-0.23, -0.57, -0.79), 'handR': W((-0.22, -0.68, -0.7), (0, -0.7, 0.68))}))

    def carried(phase):
        swing = math.cos(2 * math.pi * phase)
        return {'armR': D(-0.45, 0.2 + 0.12 * swing, -0.87), 'forearmR': D(-0.4, -0.45, -0.8),
                'handR': W((-0.72, 0.6, -0.34 + 0.06 * swing), (0.2, 0.3, 0.93))}

    play('run', run(lean=14, extra=carried), linear=True)

    wide = feet(right=(-0.11, 0.13), left=(0.1, -0.13), yaw_right=-35, yaw_left=4)
    both = {'ik:handL': GRIP, **curl('L')}
    # Taille : armée loin derrière, abattue en diagonale, accompagnée jusqu'au bout.
    windup = {**both, **wide, 'hips@': (0, 0.045, -0.055), 'hips': E(-3, 0, -20), 'spine': E(-6, 0, -16), 'chest': E(-10, 0, -16),
              'head': E(4, 0, 40), 'clavicleR': E(0, 14), 'armR': D(-0.72, 0.18, 0.4), 'forearmR': D(0.3, -0.12, 0.95),
              'handR': W((0.05, 0.7, 0.72), (0, -0.7, 0.7))}
    coil = {**windup, 'hips@': (0, 0.06, -0.07), 'chest': E(-13, 0, -23), 'head': E(5, 0, 48), 'handR': W((-0.05, 0.86, 0.5), (0, -0.5, 0.86))}
    impact = {**both, **feet(right=(-0.11, 0.15), left=(0.1, -0.21), yaw_right=-45, yaw_left=0), 'hips@': (0, -0.075, -0.11),
              'hips': E(8, 0, 14), 'spine': E(16, 0, 14), 'chest': E(12, 0, 14), 'head': E(-10, 0, -30), 'armR': D(-0.12, -0.87, -0.48),
              'forearmR': D(0.3, -0.83, -0.47), 'handR': W((0.34, -0.72, -0.6), (0.2, -0.55, 0.8))}
    follow = {**impact, 'hips@': (0, -0.08, -0.125), 'chest': E(14, 0, 30), 'spine': E(18, 0, 20), 'head': E(-6, 0, -44),
              'armR': D(0.25, -0.73, -0.63), 'forearmR': D(0.58, -0.55, -0.6), 'handR': W((0.78, -0.3, -0.55), (0.4, -0.2, 0.9))}
    play('attack', [(0, {}), (9, windup), (15, coil), (18, {**impact, 'handR': W((0.1, -0.95, 0.25), (0, -0.2, 1))}), (20, impact),
                    (26, follow), (31, follow), (44, {})])

    # Tourbillon : elle se ramasse, puis tout le corps tourne, lame tendue à l'horizontale.
    low = feet(right=(-0.13, 0.08), left=(0.12, -0.08), yaw_right=-40, yaw_left=25)
    coiled = {**low, 'hips@': (0, 0.02, -0.11), 'spine': E(10, 0, -24), 'chest': E(4, 0, -24), 'head': E(0, 0, 40),
              'armR': D(-0.75, 0.62, -0.2), 'forearmR': D(-0.35, 0.9, -0.12), 'handR': W((0.15, 0.98, -0.1), (0, 0, 1)),
              'armL': D(-0.25, -0.85, -0.4), 'forearmL': D(-0.85, -0.45, 0.1), **curl('L', 0.8)}
    swung = {**low, 'hips@': (0, 0, -0.09), 'spine': E(6, 0, 8), 'chest': E(4, 0, 10), 'head': E(2, 0, -6), 'armR': D(-0.97, -0.22, -0.08),
             'forearmR': D(-0.99, -0.1, -0.02), 'handR': W((-1, -0.05, 0), (0, 0, 1)), 'armL': D(0.9, 0.25, -0.35),
             'forearmL': D(0.8, -0.4, -0.2), **curl('L', 0.8)}
    play('skill1', [
        (0, {}), (8, {**coiled, 'root': E(0, 0, -30)}), (11, {**swung, 'root': E(0, 0, 0)}), (16, {**swung, 'root': E(0, 0, 160)}),
        (21, {**swung, 'root': E(0, 0, 320)}), (25, {**swung, 'root': E(0, 0, 400), 'chest': E(6, 0, 24)}),
        (30, {**swung, 'root': E(0, 0, 385), 'handR': W((-0.75, -0.65, -0.1), (0, 0, 1))}), (44, {'root': E(0, 0, 360)}),
    ], linear=True)

    # Garde : campée bas, les deux mains, la lame en travers devant le visage.
    braced = feet(right=(-0.13, 0.13), left=(0.11, -0.13), yaw_right=-40, yaw_left=6)
    guard = {**both, **braced, 'hips@': (0, 0.025, -0.14), 'spine': E(12, 0, -6), 'chest': E(8, 0, -8), 'head': E(-10, 0, 12),
             'armR': D(-0.52, -0.45, -0.72), 'forearmR': D(0.3, -0.8, 0.52), 'handR': W((0.82, -0.14, 0.55), (-0.5, -0.1, 0.86))}
    play('skill2', [(0, {}), (7, {**guard, 'hips@': (0, -0.01, -0.12)}), (10, guard), (32, {**guard, 'hips@': (0, 0.03, -0.15)}),
                    (36, {**guard, 'hips@': (0, 0.065, -0.15), 'spine': E(4, 0, -6), 'head': E(-4, 0, 12)}), (42, guard), (56, {})])

    # Charge : appui arrière, puis grande fente, lame pointée.
    load = {**both, **feet(right=(-0.11, 0.14), left=(0.09, -0.08), yaw_right=-35, yaw_left=2), 'hips@': (0, 0.1, -0.17),
            'hips': E(4, 0, -16), 'spine': E(20, 0, -12), 'chest': E(10, 0, -10), 'head': E(-24, 0, 30), 'armR': D(-0.55, 0.62, -0.56),
            'forearmR': D(0.05, -0.55, -0.83), 'handR': W((0.08, -0.99, 0.05), (0, 0, 1))}
    lunge = {**both, 'ik:footR': IK(-0.085, 0.27, 0.12), 'footR': E(55, 0, -20), 'ik:footL': IK(0.085, -0.31, 0.065), 'footL': E(0, 0, 0),
             'hips@': (0, -0.13, -0.17), 'hips': E(12, 0, 6), 'spine': E(22, 0, 8), 'chest': E(10, 0, 8), 'head': E(-30, 0, -16),
             'armR': D(-0.28, -0.86, -0.43), 'forearmR': D(0.18, -0.97, -0.12), 'handR': W((0.02, -1, 0.02), (0, 0, 1))}
    play('skill3', [(0, {}), (10, load), (14, {**load, 'hips@': (0, 0.12, -0.19)}), (18, lunge), (30, {**lunge, 'hips@': (0, -0.15, -0.18)}), (46, {})])

    play('hurt', hurt())
    dropped = W((-0.55, -0.83, 0.02), (0, 0, 1))
    fall = death()
    play('death', [(frame, {**pose, 'handR': dropped} if frame >= 50 else pose) for frame, pose in fall], floor=True)

    raised = {'armR': D(-0.32, -0.08, 0.94), 'forearmR': D(-0.04, -0.14, 0.99), 'handR': W((0.1, -0.12, 0.99), (0, 1, 0.12)),
              'clavicleR': E(0, 18), 'ik:handL': IK(0.112, -0.015, 0.71, pole=(1, 0.3, 0)), **curl('L', 0.9), 'chest': E(-9, 0, -6),
              'spine': E(-4), 'head': E(-12, 0, 8), **feet(right=(-0.12, 0.05), left=(0.11, -0.05), yaw_right=-24, yaw_left=20)}
    dip = {'hips@': (0, 0, -0.13), 'spine': E(14), 'head': E(10), 'handR': W((-0.6, -0.7, -0.35), (0, -0.3, 0.95))}
    play('victory', [(0, {}), (11, dip), (19, {**raised, 'hips@': (0, 0, 0.02)}), (25, raised), (50, {**raised, 'chest': E(-12, 0, -4), 'head': E(-8, 4, -8)}),
                     (70, raised), (88, {})])


def build():
    c = character(WOMAN)
    blade(c)
    animations(c, c.build('sword'))
