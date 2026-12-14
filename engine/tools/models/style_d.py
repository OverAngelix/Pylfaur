"""D · Kintsugi : porcelaine blanche et laque noire, fissures réparées à l'or."""

import math
import random

import kit

PORCELAIN = 0xEDE9DF
PORCELAIN_BLUE = 0xC9D3DF
LACQUER = 0x23242C
GOLD = 0xE3B23A
GOLD_LIGHT = 0x8A6412
FLOOR = (0x2E3039, 0x383A45)


def gold(part, points, width=0.016):
    kit.trail(part, points, width, GOLD, 'metal')


def crack(rng, start, end, steps=4, spread=0.07):
    """Ligne brisée entre deux points d'un plan (a, b)."""
    points = [start]
    for i in range(1, steps):
        t = i / steps
        points.append((start[0] + (end[0] - start[0]) * t + rng.uniform(-spread, spread),
                       start[1] + (end[1] - start[1]) * t + rng.uniform(-spread, spread)))
    return points + [end]


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(1.0, 1.0, 0.07), 0x14151A, at=(0, 0, -0.065))
    part.add(kit.box(0.97, 0.97, 0.08, 0.015), FLOOR[variant], at=(0, 0, -0.04))
    rng = random.Random(21 + variant)
    lines = (((-0.47, -0.1), (0.12, 0.47)),) if variant == 0 else (((0.47, -0.3), (-0.2, -0.47)), ((0.47, -0.3), (0.2, 0.12)))
    for start, end in lines:
        gold(part, [(x, y, 0.001) for x, y in crack(rng, start, end)], 0.012)
    return kit.node('floor', part)


def wall():
    part = kit.Part()
    part.add(kit.box(0.96, 0.96, 0.18, 0.025), LACQUER, at=(0, 0, 0.09))
    part.add(kit.box(0.96, 0.96, 0.82, 0.07, 3), PORCELAIN, at=(0, 0, 0.59), smooth=True)
    rng = random.Random(5)
    for quarter in range(4):
        angle = quarter * math.pi / 2

        def side(x, z, out=0.482):
            return (out * math.sin(angle) + x * math.cos(angle), -out * math.cos(angle) + x * math.sin(angle), z)

        main = crack(rng, (rng.uniform(-0.3, 0.0), 0.93), (rng.uniform(-0.05, 0.3), 0.2), 5, 0.08)
        gold(part, [side(x, z) for x, z in main])
        fork = main[2]
        gold(part, [side(x, z) for x, z in crack(rng, fork, (0.4 if quarter % 2 else -0.4, fork[1] - 0.1), 3, 0.05)], 0.012)
        part.add(kit.box(0.94, 0.008, 0.022), GOLD, at=side(0, 0.19, 0.482), rotate=(0, 0, angle), material='metal')
    gold(part, [(x, y, 1.001) for x, y in crack(rng, (-0.38, -0.2), (0.38, 0.3), 5, 0.09)])
    return kit.node('wall', part)


def ring(part, radius, z, width, sides=16):
    points = [(radius * math.cos(2 * math.pi * i / sides), radius * math.sin(2 * math.pi * i / sides), z) for i in range(sides + 1)]
    gold(part, points, width)


def on_surface(profile, angle, z):
    """Point posé sur une pièce tournée, à la hauteur z."""
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        if z0 <= z <= z1 and z1 > z0:
            radius = r0 + (r1 - r0) * (z - z0) / (z1 - z0) + 0.006
            return (radius * math.sin(angle), -radius * math.cos(angle), z)
    raise ValueError(f'Hauteur hors de la pièce : {z}')


def chest():
    """Une coque de porcelaine qui s'ouvre le long de sa soudure d'or."""
    root = kit.node('chest')
    bowl = [(0.2, 0.05), (0.31, 0.1), (0.38, 0.2), (0.39, 0.3)]
    body = kit.Part()
    body.add(kit.lathe([(0.22, 0.0), (0.2, 0.05)], 20), LACQUER, smooth=True)
    body.add(kit.lathe(bowl, 20), PORCELAIN, smooth=True)
    body.add(kit.cylinder(0.33, 0.02, 20), LACQUER, at=(0, 0, 0.305))
    body.add(kit.cylinder(0.23, 0.02, 20), GOLD, at=(0, 0, 0.32), material=kit.glow(GOLD_LIGHT))
    body.add(kit.ball(0.11, 2), PORCELAIN_BLUE, at=(0, 0, 0.39), smooth=True)
    ring(body, 0.385, 0.3, 0.026, 20)
    ring(body, 0.205, 0.05, 0.016, 20)
    for angle, path in ((0.2, ((0.0, 0.29), (0.18, 0.22), (0.1, 0.15), (0.32, 0.09))), (-1.1, ((0.0, 0.29), (-0.12, 0.2), (0.06, 0.12))),
                        (2.4, ((0.0, 0.29), (0.14, 0.18), (-0.02, 0.1)))):
        gold(body, [on_surface(bowl, angle + turn, z) for turn, z in path], 0.014)
    kit.node('body', body, root)

    # Couvercle : dôme dont la charnière est à l'arrière (+Y).
    dome = [(0.39, 0.0), (0.37, 0.09), (0.29, 0.17), (0.16, 0.22), (0.0, 0.235)]
    cap = kit.Part()
    shift = (0, -0.39, 0)
    cap.add(kit.lathe(dome, 20), PORCELAIN, at=shift, smooth=True)

    def moved(point):
        return (point[0] + shift[0], point[1] + shift[1], point[2] + shift[2])

    rim = [moved((0.392 * math.sin(2 * math.pi * i / 24), -0.392 * math.cos(2 * math.pi * i / 24), 0.012 + 0.028 * (i % 2))) for i in range(25)]
    gold(cap, rim, 0.02)
    for angle, path in ((-0.3, ((0.0, 0.03), (0.2, 0.1), (0.05, 0.16), (0.4, 0.21))), (1.7, ((0.0, 0.03), (-0.2, 0.11), (0.1, 0.19)))):
        gold(cap, [moved(on_surface(dome, angle + turn, z)) for turn, z in path], 0.015)
    cap.add(kit.lathe([(0.05, 0.225), (0.065, 0.26), (0.0, 0.3)], 12), GOLD, at=shift, material='metal', smooth=True)
    lid = kit.node('lid', cap, root, at=(0, 0.39, 0.315))
    opened = -math.radians(104)
    kit.animate(lid, 'open', [(0, {'rotation_euler': (0, 0, 0)}), (8, {'rotation_euler': (0.04, 0, 0)}),
                              (30, {'rotation_euler': (opened, 0, 0)}), (64, {'rotation_euler': (opened, 0, 0)}),
                              (80, {'rotation_euler': (0, 0, 0)})])
    return root


def vase(part, x, y, profile, color, angle):
    part.add(kit.lathe(profile, 16), color, at=(x, y, 0), smooth=True)
    top = profile[-1]
    low, high = profile[0][1], top[1]
    span = high - low
    path = [(0.0, low + span * 0.95), (0.35, low + span * 0.68), (0.1, low + span * 0.45), (0.45, low + span * 0.12)]
    points = [on_surface(profile, angle + turn, z) for turn, z in path]
    gold(part, [(px + x, py + y, pz) for px, py, pz in points], 0.013)
    part.add(kit.cylinder(top[0] + 0.008, 0.022, 16), GOLD, at=(x, y, high), material='metal')


def barricade():
    part = kit.Part()
    part.add(kit.box(0.94, 0.44, 0.08, 0.015), LACQUER, at=(0, 0, 0.04))
    part.add(kit.box(0.95, 0.45, 0.018), GOLD, at=(0, 0, 0.05), material='metal')
    tall = [(0.09, 0.08), (0.16, 0.24), (0.17, 0.4), (0.09, 0.6), (0.07, 0.68), (0.1, 0.74)]
    round_pot = [(0.08, 0.08), (0.17, 0.2), (0.18, 0.32), (0.11, 0.46), (0.09, 0.5)]
    vase(part, -0.29, 0.0, round_pot, PORCELAIN, -0.1)
    vase(part, 0.02, 0.04, tall, LACQUER, 0.0)
    vase(part, 0.31, -0.01, round_pot, PORCELAIN_BLUE, -0.4)
    return kit.node('barricade', part)
