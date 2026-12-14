"""D · Donjon sombre : pierre foncée, fer noir, lumière des torches."""

import math
import random

import kit

BRICKS = (0x565461, 0x4A4955, 0x605C66, 0x45444E)
MORTAR = 0x24232B
IRON = 0x34363F
WOOD = 0x5C3A28
GOLD = 0xC79B38
BONE = 0xCFC5A8
FLOOR = (0x403F4A, 0x383741)
FLAME = 0xFF8A2A


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(1.0, 1.0, 0.08), MORTAR, at=(0, 0, -0.065))
    part.add(kit.jitter(kit.box(0.95, 0.95, 0.08, 0.025), 0.01, 7 + variant), FLOOR[variant], at=(0, 0, -0.04))
    crack = -0.18 + 0.3 * variant
    part.add(kit.box(0.34, 0.018, 0.012), MORTAR, at=(crack, 0.12, 0.004), rotate=(0, 0, 0.7))
    part.add(kit.box(0.2, 0.016, 0.012), MORTAR, at=(crack + 0.17, 0.2, 0.004), rotate=(0, 0, -0.3))
    return kit.node('floor', part)


def wall():
    part = kit.Part()
    part.add(kit.box(0.94, 0.94, 0.9), MORTAR, at=(0, 0, 0.45))
    rng = random.Random(9)
    seed = 0
    for row in range(4):
        z = 0.11 + row * 0.22
        cuts = (-0.5, -0.17, 0.17, 0.5) if row % 2 == 0 else (-0.5, 0.0, 0.5)
        for i in range(len(cuts) - 1):
            for j in range(2):
                seed += 1
                brick = kit.jitter(kit.box(cuts[i + 1] - cuts[i] - 0.025, 0.485, 0.195, 0.022), 0.009, seed)
                part.add(brick, rng.choice(BRICKS), at=((cuts[i] + cuts[i + 1]) / 2, -0.25 + 0.5 * j, z))
    part.add(kit.box(1.02, 1.02, 0.11, 0.025), 0x302F39, at=(0, 0, 0.945))
    return kit.node('wall', part)


def torch():
    root = kit.node('torch')
    part = kit.Part()
    part.add(kit.box(0.14, 0.05, 0.22, 0.012), IRON, at=(0, 0, 0), material='metal')
    part.add(kit.cylinder(0.035, 0.32, 8), WOOD, at=(0, -0.09, 0.05), rotate=(0.35, 0, 0))
    part.add(kit.cylinder(0.06, 0.08, 8, top=0.08), IRON, at=(0, -0.145, 0.2), material='metal')
    kit.node('holder', part, root)

    fire = kit.Part()
    fire.add(kit.cylinder(0.07, 0.2, 7, top=0.0), FLAME, at=(0, 0, 0.1), material=kit.glow(FLAME))
    fire.add(kit.ball(0.07, 1, 0.8), FLAME, material=kit.glow(FLAME))
    fire.add(kit.cylinder(0.035, 0.13, 6, top=0.0), 0xFFE08A, at=(0, -0.035, 0.08), material=kit.glow(0xFFE08A))
    flame = kit.node('flame', fire, root, at=(0, -0.145, 0.27))
    sizes = (1.0, 1.18, 0.9, 1.1, 0.95, 1.22, 0.88, 1.0)
    kit.animate(flame, 'idle', [(i * 4, {'scale': (1.1 - (s - 1) * 0.5, 1.1 - (s - 1) * 0.5, s),
                                          'rotation_euler': (0, 0.14 * (s - 1), i * 0.4)})
                                 for i, s in enumerate(sizes)])
    return root


def chest():
    root = kit.node('chest')
    base = kit.Part()
    base.add(kit.box(0.74, 0.5, 0.3, 0.02), WOOD, at=(0, 0, 0.19))
    for x in (-0.3, 0.0, 0.3):
        base.add(kit.box(0.075, 0.54, 0.33, 0.012), IRON, at=(x, 0, 0.19), material='metal')
        for z in (0.08, 0.29):
            base.add(kit.ball(0.022, 1), 0x8E8F99, at=(x, -0.275, z), material='metal')
    for x in (-0.33, 0.33):
        for y in (-0.21, 0.21):
            base.add(kit.cylinder(0.05, 0.07, 8, top=0.065), IRON, at=(x, y, 0.035), material='metal')
    base.add(kit.box(0.64, 0.4, 0.02), 0xB5701C, at=(0, 0, 0.345), material=kit.glow(0x9A5A10))
    for i, (x, y) in enumerate(((-0.15, 0.0), (0.0, -0.07), (0.14, 0.06), (0.05, 0.1))):
        base.add(kit.cylinder(0.065, 0.03, 10), GOLD, at=(x, y, 0.365 + 0.009 * i), rotate=(0.2, 0.15 * i, 0), material='metal')
    kit.node('base', base, root)

    lid = kit.Part()
    lid.add(kit.prism(kit.arch(0.26, 0.2, 6), 0.74, axis='x'), WOOD, at=(0, -0.25, 0))
    for x in (-0.3, 0.0, 0.3):
        lid.add(kit.prism(kit.arch(0.277, 0.217, 6), 0.075, axis='x'), IRON, at=(x, -0.25, 0), material='metal')
    lid.add(kit.ball(0.085, 2, 0.95), BONE, at=(0, -0.525, 0.04), smooth=True)
    lid.add(kit.box(0.085, 0.06, 0.05, 0.012), BONE, at=(0, -0.53, -0.04))
    for x in (-0.033, 0.033):
        lid.add(kit.ball(0.023, 1), 0x1A1418, at=(x, -0.598, 0.05))
    top = kit.node('lid', lid, root, at=(0, 0.25, 0.34))
    opened = -math.radians(100)
    kit.animate(top, 'open', [(0, {'rotation_euler': (0, 0, 0)}), (6, {'rotation_euler': (opened * 0.08, 0, 0)}),
                              (12, {'rotation_euler': (0, 0, 0)}), (40, {'rotation_euler': (opened, 0, 0)}),
                              (68, {'rotation_euler': (opened, 0, 0)}), (80, {'rotation_euler': (0, 0, 0)})])
    return root


def barricade():
    part = kit.Part()
    for i, (z, tilt) in enumerate(((0.17, 0.04), (0.39, -0.05), (0.6, 0.03))):
        part.add(kit.jitter(kit.box(0.9, 0.12, 0.17, 0.015), 0.01, 60 + i), kit.shade(WOOD, 0.9 + 0.12 * i), at=(0, 0, z), rotate=(0, tilt, 0))
    for x in (-0.33, 0.33):
        part.add(kit.box(0.09, 0.19, 0.76, 0.015), IRON, at=(x, 0, 0.38), material='metal')
        part.add(kit.cylinder(0.045, 0.16, 4, top=0.0), IRON, at=(x, 0, 0.84), material='metal')
    for x, z in ((-0.14, 0.2), (0.13, 0.42), (-0.06, 0.62)):
        part.add(kit.cylinder(0.04, 0.2, 6, top=0.0), 0x8E8F99, at=(x, -0.14, z), rotate=(math.pi / 2, 0, 0), material='metal')
    return kit.node('barricade', part)
