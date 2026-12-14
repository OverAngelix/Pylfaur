"""A · Figurine : formes rondes et trapues, couleurs franches."""

import math

import kit

WOOD = 0xD9712E
GOLD = 0xFFC933
STONE = 0x8E9FD6
CAP = 0xC6D3F7
FLOOR = (0x5F6CA3, 0x55619A)


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(0.97, 0.97, 0.1, 0.035, 3), FLOOR[variant], at=(0, 0, -0.05), smooth=True)
    return kit.node('floor', part)


def wall():
    part = kit.Part()
    part.add(kit.box(0.97, 0.97, 0.66, 0.11, 3), STONE, at=(0, 0, 0.33), smooth=True)
    part.add(kit.box(1.0, 1.0, 0.38, 0.14, 3), CAP, at=(0, 0, 0.81), smooth=True)
    for x, z, w in ((-0.2, 0.42, 0.36), (0.24, 0.18, 0.3)):
        part.add(kit.box(w, 0.08, 0.17, 0.035, 2), kit.shade(STONE, 1.14), at=(x, -0.475, z), smooth=True)
    return kit.node('wall', part)


def chest():
    root = kit.node('chest')
    base = kit.Part()
    base.add(kit.box(0.74, 0.52, 0.3, 0.07, 3), WOOD, at=(0, 0, 0.19), smooth=True)
    for x in (-0.25, 0.25):
        base.add(kit.box(0.11, 0.56, 0.32, 0.03, 2), GOLD, at=(x, 0, 0.19), smooth=True, material='metal')
        for y in (-0.19, 0.19):
            base.add(kit.ball(0.065, 2, 0.8), GOLD, at=(x * 1.2, y, 0.05), smooth=True, material='metal')
    base.add(kit.box(0.62, 0.4, 0.04), kit.shade(GOLD, 0.8), at=(0, 0, 0.335))
    for i, (x, y) in enumerate(((-0.14, 0.02), (0.02, -0.08), (0.15, 0.06), (-0.02, 0.1))):
        base.add(kit.cylinder(0.075, 0.035, 14), GOLD, at=(x, y, 0.365 + 0.008 * i), rotate=(0.15, 0.2 * i, 0), material=kit.glow(0x8A6410))
    kit.node('base', base, root)

    lid = kit.Part()
    half = 0.27
    lid.add(kit.prism(kit.arch(half, 0.22, 10), 0.75, axis='x'), WOOD, at=(0, -0.26, 0), smooth=True)
    for x in (-0.25, 0.25):
        lid.add(kit.prism(kit.arch(half + 0.02, 0.245, 10), 0.11, axis='x'), GOLD, at=(x, -0.26, 0), smooth=True, material='metal')
    lid.add(kit.box(0.17, 0.07, 0.17, 0.045, 3), GOLD, at=(0, -0.54, 0.02), smooth=True, material='metal')
    lid.add(kit.ball(0.03, 2), 0x5A3A0A, at=(0, -0.578, 0.02))
    top = kit.node('lid', lid, root, at=(0, 0.26, 0.34))
    opened = -math.radians(105)
    kit.animate(top, 'open', [(0, {'rotation_euler': (0, 0, 0)}), (8, {'rotation_euler': (0.06, 0, 0)}),
                              (22, {'rotation_euler': (opened * 1.08, 0, 0)}), (30, {'rotation_euler': (opened, 0, 0)}),
                              (65, {'rotation_euler': (opened, 0, 0)}), (78, {'rotation_euler': (0, 0, 0)})])
    return root


def barricade():
    part = kit.Part()
    for x in (-0.32, 0.0, 0.32):
        height = 0.78 if x == 0 else 0.68
        part.add(kit.cylinder(0.13, height, 16), WOOD, at=(x, 0, height / 2), smooth=True)
        part.add(kit.ball(0.13, 2, 0.6), kit.shade(WOOD, 1.25), at=(x, 0, height), smooth=True)
    for z, tilt in ((0.24, 0.05), (0.52, -0.06)):
        part.add(kit.box(0.92, 0.14, 0.14, 0.055, 3), kit.shade(WOOD, 0.78), at=(0, -0.13, z), rotate=(0, tilt, 0), smooth=True)
        for x in (-0.32, 0.0, 0.32):
            part.add(kit.ball(0.04, 2), GOLD, at=(x, -0.21, z - x * tilt), smooth=True, material='metal')
    return kit.node('barricade', part)
