"""C · Carton découpé : décors de théâtre en papier, tranches claires visibles."""

import math
import random

import kit

KRAFT = 0xB98B57
EDGE = 0xF0DDB4
INKED = 0x4A3222
RED = 0xC24A3D
YELLOW = 0xF2C14E
FLOOR = (0xA87E52, 0x9D7449)


def card(part, points, thickness, color, at=(0, 0, 0), rotate=(0, 0, 0)):
    part.add(kit.prism(points, thickness), color, at=at, rotate=rotate, edge=EDGE)


def rect(w, h, x=0.0, z=0.0):
    return [(x - w / 2, z - h / 2), (x + w / 2, z - h / 2), (x + w / 2, z + h / 2), (x - w / 2, z + h / 2)]


def floor(variant=0):
    part = kit.Part()
    flat = (math.pi / 2, 0, 0)
    card(part, rect(0.98, 0.98), 0.07, FLOOR[variant], at=(0, 0, -0.035), rotate=flat)
    card(part, rect(0.7, 0.7), 0.012, kit.shade(FLOOR[variant], 0.9), at=(0.02, -0.01, 0.006), rotate=(math.pi / 2, 0, 0.03))
    return kit.node('floor', part)


def wall():
    part = kit.Part()
    part.add(kit.box(0.92, 0.92, 0.9), kit.shade(KRAFT, 0.8), at=(0, 0, 0.45))
    rng = random.Random(3)
    for quarter in range(4):
        angle = quarter * math.pi / 2
        out = (0.475 * math.sin(angle), -0.475 * math.cos(angle))
        turn = (0, 0, angle)
        card(part, rect(0.95, 0.92), 0.035, KRAFT, at=(out[0], out[1], 0.46), rotate=turn)
        for row, z in enumerate((0.18, 0.46, 0.74)):
            for x in ((-0.21, 0.21) if row % 2 == 0 else (-0.29, 0.06)):
                brick = kit.shade(KRAFT, rng.uniform(1.06, 1.22))
                push = 0.5
                along = (math.cos(angle) * x, math.sin(angle) * x)
                card(part, rect(0.34, 0.2), 0.024, brick,
                     at=(push * math.sin(angle) + along[0], -push * math.cos(angle) + along[1], z),
                     rotate=(0, rng.uniform(-0.05, 0.05), angle))
    card(part, rect(0.93, 0.93), 0.06, kit.shade(KRAFT, 1.15), at=(0, 0, 0.95), rotate=(math.pi / 2, 0, 0))
    card(part, rect(0.22, 0.93), 0.012, 0xD8C08A, at=(0.04, 0, 0.99), rotate=(math.pi / 2, 0, 0.08))
    return kit.node('wall', part)


def chest():
    root = kit.node('chest')
    base = kit.Part()
    base.add(kit.box(0.7, 0.46, 0.28), kit.shade(RED, 0.75), at=(0, 0, 0.18))
    for y in (-0.245, 0.245):
        card(base, rect(0.74, 0.32), 0.035, RED, at=(0, y, 0.19))
    for x in (-0.37, 0.37):
        card(base, rect(0.52, 0.32), 0.035, kit.shade(RED, 0.9), at=(x, 0, 0.19), rotate=(0, 0, math.pi / 2))
    for x in (-0.24, 0.24):
        card(base, rect(0.09, 0.34), 0.012, YELLOW, at=(x, -0.272, 0.19))
        for z in (0.08, 0.29):
            base.add(kit.ball(0.024, 1), 0x8A6A2A, at=(x, -0.28, z), material='metal')
    for i, (x, y) in enumerate(((-0.14, 0.02), (0.03, -0.07), (0.15, 0.05))):
        card(base, [(0.08 * math.cos(a * math.pi / 8), 0.08 * math.sin(a * math.pi / 8)) for a in range(16)],
             0.02, YELLOW, at=(x, y, 0.35 + 0.012 * i), rotate=(math.pi / 2 + 0.12, 0.2 * i, 0))
    kit.node('base', base, root)

    lid = kit.Part()
    profile = kit.arch(0.25, 0.21, 7)
    lid.add(kit.prism(profile, 0.7, axis='x'), RED, at=(0, -0.25, 0))
    for x in (-0.37, -0.24, 0.24, 0.37):
        grow = 0.02 if abs(x) > 0.3 else 0.012
        lid.add(kit.prism(kit.arch(0.25 + grow, 0.21 + grow, 7), 0.045 if abs(x) > 0.3 else 0.09, axis='x'),
                kit.shade(RED, 1.1) if abs(x) > 0.3 else YELLOW, at=(x, -0.25, 0))
    star = []
    for i in range(10):
        radius = 0.11 if i % 2 == 0 else 0.05
        a = math.pi / 2 + i * math.pi / 5
        star.append((radius * math.cos(a), radius * math.sin(a)))
    card(lid, star, 0.035, YELLOW, at=(0, -0.53, 0.04))
    top = kit.node('lid', lid, root, at=(0, 0.25, 0.34))
    opened = -math.radians(108)
    # Ouverture par à-coups, comme un décor manipulé à la main.
    kit.animate(top, 'open', [(0, {'rotation_euler': (0, 0, 0)}), (10, {'rotation_euler': (opened * 0.45, 0, 0)}),
                              (18, {'rotation_euler': (opened * 1.1, 0, 0)}), (26, {'rotation_euler': (opened * 0.93, 0, 0)}),
                              (34, {'rotation_euler': (opened, 0, 0)}), (65, {'rotation_euler': (opened, 0, 0)}),
                              (78, {'rotation_euler': (0, 0, 0)})])
    return root


def barricade():
    part = kit.Part()
    stake = [(-0.075, -0.4), (0.075, -0.4), (0.075, 0.28), (0, 0.44), (-0.075, 0.28)]
    for i, (x, lean) in enumerate(((-0.24, 0.42), (-0.2, -0.42), (0.22, 0.42), (0.26, -0.42))):
        card(part, stake, 0.05, kit.shade(KRAFT, 0.9 + 0.1 * (i % 2)), at=(x, -0.05 + 0.04 * i, 0.38), rotate=(0, lean, 0))
    card(part, rect(0.94, 0.12), 0.045, kit.shade(KRAFT, 0.75), at=(0, -0.12, 0.3))
    for x in (-0.3, 0.3):
        card(part, rect(0.1, 0.05), 0.02, RED, at=(x, -0.155, 0.3), rotate=(0, 0.6, 0))
        card(part, [(-0.2, 0), (0.2, 0), (0.06, 0.16), (-0.06, 0.16)], 0.04, KRAFT, at=(x, 0.14, 0), rotate=(0, 0, math.pi / 2))
    return kit.node('barricade', part)
