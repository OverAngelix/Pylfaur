"""D · Vivant et mécanique : os, câbles, membranes et lueurs vertes."""

import math
import random

import kit

BONE = 0xD6C8AB
BONE_DARK = 0xA59478
FLESH = 0x5C2A38
SINEW = 0x8C3A49
METAL = 0x454A54
CABLE = 0x1B1D22
BIO = 0x55E68C
BIO_DIM = 0x1F7A48
FLOOR = (0x33222A, 0x3B2731)


def limb(part, points, start, end, color, material='paint'):
    """Os ou tendon qui s'affine d'un bout à l'autre."""
    count = len(points) - 1
    for i, (a, b) in enumerate(zip(points, points[1:])):
        kit.strut(part, a, b, start + (end - start) * i / max(1, count - 1), color, material)


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(1.0, 1.0, 0.07), 0x1C1218, at=(0, 0, -0.065))
    part.add(kit.box(0.95, 0.95, 0.08, 0.035), FLOOR[variant], at=(0, 0, -0.04))
    rng = random.Random(31 + variant)
    for start, end in (((-0.47, -0.2), (0.1, 0.47)), ((-0.1, -0.47), (0.47, 0.05))):
        points = [(start[0], start[1], 0.001)]
        for i in range(1, 4):
            t = i / 4
            points.append((start[0] + (end[0] - start[0]) * t + rng.uniform(-0.08, 0.08),
                           start[1] + (end[1] - start[1]) * t + rng.uniform(-0.08, 0.08), 0.001))
        points.append((end[0], end[1], 0.001))
        limb(part, points, 0.03, 0.012, BIO_DIM if variant else SINEW)
    return kit.node('floor', part)


def wall():
    part = kit.Part()
    part.add(kit.box(0.86, 0.86, 0.92, 0.06, 2), FLESH, at=(0, 0, 0.46), smooth=True)
    for quarter in range(4):
        angle = quarter * math.pi / 2

        def side(x, z, out):
            return (out * math.sin(angle) + x * math.cos(angle), -out * math.cos(angle) + x * math.sin(angle), z)

        # Deux côtes arquées encadrent un organe lumineux.
        for sign in (-1, 1):
            rib = [side(sign * x, z, out) for x, z, out in
                   ((0.34, 0.02, 0.44), (0.4, 0.3, 0.485), (0.34, 0.62, 0.49), (0.2, 0.82, 0.47), (0.04, 0.88, 0.45))]
            limb(part, rib, 0.1, 0.045, BONE)
        part.add(kit.ball(0.11, 1, 1.25), BIO, at=side(0, 0.46, 0.42), material=kit.glow(BIO_DIM))
        limb(part, [side(-0.3, 0.3, 0.45), side(-0.1, 0.45, 0.47), side(0.1, 0.45, 0.47), side(0.3, 0.3, 0.45)], 0.035, 0.035, SINEW)
    # Colonne vertébrale sur le dessus.
    part.add(kit.box(0.92, 0.92, 0.1, 0.04), 0x2B1A22, at=(0, 0, 0.93))
    for i, x in enumerate((-0.34, -0.11, 0.12, 0.35)):
        part.add(kit.ball(0.13, 1, 0.55), BONE if i % 2 == 0 else BONE_DARK, at=(x, 0, 1.0))
        for sign in (-1, 1):
            kit.strut(part, (x, sign * 0.08, 1.0), (x + 0.04, sign * 0.3, 0.98), 0.05, BONE_DARK)
    return kit.node('wall', part)


def teeth(part, radius, z, down, count=13, shift=(0, 0, 0)):
    for i in range(count):
        angle = -math.pi * 0.8 + math.pi * 1.6 * i / (count - 1)
        height = 0.11 if i % 3 == 1 else 0.075
        x, y = radius * math.sin(angle), -radius * math.cos(angle)
        at = (x + shift[0], y + shift[1], z + shift[2] + (-height / 2 if down else height / 2))
        part.add(kit.cylinder(0.028, height, 5, top=0.0), BONE, at=at, rotate=(math.pi if down else 0, 0, 0))


def chest():
    """Un cocon qui s'ouvre comme une mâchoire sur un organe qui bat."""
    root = kit.node('chest')
    body = kit.Part()
    body.add(kit.lathe([(0.24, 0.0), (0.2, 0.05)], 14), METAL, material='metal')
    body.add(kit.lathe([(0.2, 0.05), (0.34, 0.11), (0.38, 0.2), (0.36, 0.27)], 14), FLESH, smooth=True)
    body.add(kit.lathe([(0.36, 0.27), (0.3, 0.3)], 14), SINEW)
    body.add(kit.cylinder(0.29, 0.02, 14), 0x2B1018, at=(0, 0, 0.29))
    teeth(body, 0.33, 0.29, down=False)
    for angle in (-1.3, -0.45, 0.45, 1.3):
        claw = [(r * math.sin(angle), -r * math.cos(angle), z) for r, z in ((0.46, 0.0), (0.43, 0.1), (0.4, 0.2), (0.36, 0.26))]
        limb(body, claw, 0.07, 0.035, BONE_DARK)
    for x in (-0.3, 0.3):
        limb(body, [(x * 0.7, 0.2, 0.18), (x * 1.3, 0.32, 0.1), (x * 1.6, 0.26, 0.02), (x * 2.0, 0.05, 0.02)], 0.055, 0.04, CABLE)
    kit.node('body', body, root)

    organ = kit.Part()
    organ.add(kit.ball(0.12, 2, 1.1), BIO, material=kit.glow(BIO), smooth=True)
    for turn in (0.3, 2.4, 4.3):
        limb(organ, [(0.06 * math.cos(turn), 0.06 * math.sin(turn), -0.05), (0.2 * math.cos(turn), 0.2 * math.sin(turn), -0.1)],
             0.03, 0.02, SINEW)
    heart = kit.node('heart', organ, root, at=(0, 0, 0.4))
    kit.animate(heart, 'open', [(frame, {'scale': (s, s, s)}) for frame, s in
                                ((0, 0.75), (24, 0.85), (32, 1.2), (38, 0.95), (44, 1.18), (50, 0.95), (56, 1.15), (64, 0.95), (80, 0.75))])

    # Mâchoire supérieure : charnière à l'arrière (+Y).
    shift = (0, -0.36, 0)
    dome = [(0.37, 0.0), (0.34, 0.09), (0.25, 0.17), (0.12, 0.22), (0.0, 0.235)]
    jaw = kit.Part()
    jaw.add(kit.lathe(dome, 14), FLESH, at=shift, smooth=True)
    teeth(jaw, 0.34, 0.0, down=True, shift=shift)
    for x in (-0.18, 0.0, 0.18):
        ridge = [(x * 1.4, -0.66 + abs(x), 0.05), (x, -0.55, 0.19), (x * 0.8, -0.36, 0.26), (x * 0.6, -0.12, 0.2)]
        limb(jaw, ridge, 0.065, 0.04, BONE)
    for x in (-0.14, 0.14):
        jaw.add(kit.ball(0.045, 1), BIO, at=(x, -0.67, 0.09), material=kit.glow(BIO_DIM))
    lid = kit.node('lid', jaw, root, at=(0, 0.36, 0.31))
    opened = -math.radians(100)
    kit.animate(lid, 'open', [(0, {'rotation_euler': (0, 0, 0)}), (6, {'rotation_euler': (-0.12, 0, 0)}), (12, {'rotation_euler': (0.02, 0, 0)}),
                              (32, {'rotation_euler': (opened, 0, 0)}), (64, {'rotation_euler': (opened, 0, 0)}),
                              (80, {'rotation_euler': (0, 0, 0)})])
    return root


def barricade():
    """Une cage thoracique plantée en travers du passage."""
    part = kit.Part()
    limb(part, [(-0.46, 0, 0.06), (0.46, 0, 0.06)], 0.09, 0.09, METAL, 'metal')
    for i, x in enumerate((-0.34, -0.12, 0.12, 0.34)):
        height = 0.74 if i in (1, 2) else 0.62
        part.add(kit.ball(0.095, 1, 0.8), BONE_DARK, at=(x, 0, 0.11))
        for sign in (-1, 1):
            rib = [(x, sign * 0.05, 0.12), (x, sign * 0.27, 0.26), (x + 0.02, sign * 0.29, 0.48), (x + 0.03, sign * 0.18, height * 0.9),
                   (x + 0.04, sign * 0.02, height)]
            limb(part, rib, 0.085, 0.035, BONE)
    part.add(kit.ball(0.12, 1, 1.2), BIO, at=(0, 0, 0.34), material=kit.glow(BIO))
    for sign in (-1, 1):
        limb(part, [(-0.44, sign * 0.22, 0.02), (-0.18, sign * 0.3, 0.24), (0.1, sign * 0.3, 0.2), (0.44, sign * 0.22, 0.02)], 0.035, 0.035, CABLE)
    return kit.node('barricade', part)
