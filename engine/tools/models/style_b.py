"""B · Facettes : low-poly anguleux, pierre, bois et fer."""

import math
import random

import kit

STONES = (0x9A9483, 0x857F72, 0xA79F8B, 0x78756C)
MORTAR = 0x4E4B45
MOSS = 0x6F8244
WOOD = 0x8A5A33
IRON = 0x54575F
GOLD = 0xE0AC45
FLOOR = (0x6B665C, 0x615D55)


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(1.0, 1.0, 0.08), MORTAR, at=(0, 0, -0.06))
    rng = random.Random(10 + variant)
    for i, (x, y) in enumerate(((-0.25, -0.25), (0.25, -0.25), (-0.25, 0.25), (0.25, 0.25))):
        stone = kit.jitter(kit.box(0.46, 0.46, 0.08, 0.04), 0.018, 30 + variant * 4 + i)
        part.add(stone, kit.shade(FLOOR[variant], rng.uniform(0.9, 1.12)), at=(x, y, -0.035))
    return kit.node('floor', part)


def wall():
    part = kit.Part()
    part.add(kit.box(0.9, 0.9, 0.94), MORTAR, at=(0, 0, 0.47))
    rng = random.Random(4)
    seed = 0
    for row, z in enumerate((0.16, 0.48, 0.8)):
        cuts = (-0.5, -0.08, 0.5) if row % 2 == 0 else (-0.5, 0.14, 0.5)
        for i in range(2):
            for j in range(2):
                x0, x1 = cuts[i], cuts[i + 1]
                seed += 1
                stone = kit.jitter(kit.box(x1 - x0 - 0.03, 0.48, 0.3, 0.05), 0.022, seed)
                part.add(stone, rng.choice(STONES), at=((x0 + x1) / 2, -0.25 + 0.5 * j, z))
    for i, (x, y) in enumerate(((-0.28, -0.3), (0.3, 0.18), (-0.05, 0.36))):
        part.add(kit.jitter(kit.ball(0.14, 1, 0.3), 0.025, 80 + i), MOSS, at=(x, y, 0.96))
    return kit.node('wall', part)


def chest():
    root = kit.node('chest')
    base = kit.Part()
    base.add(kit.box(0.66, 0.44, 0.26), kit.shade(WOOD, 0.5), at=(0, 0, 0.18))
    for i, x in enumerate((-0.27, -0.09, 0.09, 0.27)):
        base.add(kit.jitter(kit.box(0.17, 0.5, 0.3, 0.015), 0.006, i), kit.shade(WOOD, 0.9 + 0.07 * (i % 3)), at=(x, 0, 0.19))
    for x in (-0.36, 0.36):
        for y in (-0.24, 0.24):
            base.add(kit.box(0.08, 0.08, 0.36, 0.02), IRON, at=(x, y, 0.19), material='metal')
    base.add(kit.box(0.76, 0.54, 0.05, 0.015), IRON, at=(0, 0, 0.05), material='metal')
    base.add(kit.box(0.6, 0.38, 0.03), GOLD, at=(0, 0, 0.345))
    for i, (x, y) in enumerate(((-0.14, 0.0), (0.06, -0.06), (0.16, 0.08))):
        base.add(kit.ball(0.07, 1, 0.7), GOLD, at=(x, y, 0.37), rotate=(0.4 * i, 0.2, i), material=kit.glow(0x7A540C))
    kit.node('base', base, root)

    lid = kit.Part()
    lid.add(kit.prism(kit.arch(0.26, 0.2, 4), 0.74, axis='x'), WOOD, at=(0, -0.25, 0))
    for x in (-0.3, 0.3):
        lid.add(kit.prism(kit.arch(0.28, 0.225, 4), 0.08, axis='x'), IRON, at=(x, -0.25, 0), material='metal')
    lid.add(kit.prism([(-0.09, 0.06), (0.09, 0.06), (0.07, -0.08), (0, -0.13), (-0.07, -0.08)], 0.05), GOLD, at=(0, -0.53, 0.02), material='metal')
    top = kit.node('lid', lid, root, at=(0, 0.25, 0.36))
    opened = -math.radians(100)
    kit.animate(top, 'open', [(0, {'rotation_euler': (0, 0, 0)}), (8, {'rotation_euler': (0, 0, 0)}),
                              (26, {'rotation_euler': (opened, 0, 0)}), (65, {'rotation_euler': (opened, 0, 0)}),
                              (78, {'rotation_euler': (0, 0, 0)})])
    return root


def barricade():
    part = kit.Part()
    for i, (x, lean) in enumerate(((-0.3, 0.28), (-0.1, -0.3), (0.12, 0.3), (0.32, -0.26))):
        y = -0.06 if i % 2 else 0.06
        part.add(kit.cylinder(0.075, 0.68, 6), kit.shade(WOOD, 0.92 + 0.06 * (i % 3)), at=(x, y, 0.33), rotate=(0, lean, 0))
        part.add(kit.cylinder(0.075, 0.2, 6, top=0.0), 0xC79B6B, at=(x + 0.44 * math.sin(lean), y, 0.33 + 0.44 * math.cos(lean)), rotate=(0, lean, 0))
    part.add(kit.jitter(kit.box(0.92, 0.1, 0.11, 0.02), 0.008, 5), kit.shade(WOOD, 0.7), at=(0, -0.14, 0.26))
    for x in (-0.34, 0.34):
        part.add(kit.box(0.09, 0.13, 0.15, 0.02), IRON, at=(x, -0.14, 0.26), material='metal')
    for i, (x, y) in enumerate(((-0.34, 0.22), (0.3, 0.26))):
        part.add(kit.jitter(kit.ball(0.14, 1, 0.65), 0.03, 90 + i), STONES[i], at=(x, y, 0.07))
    return kit.node('barricade', part)
