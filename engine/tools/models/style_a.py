"""A · Rétro-futur 1979 : plastique beige et orange, écrans verts, bandes magnétiques."""

import math

import kit

BEIGE = 0xD9CBAA
BEIGE_DARK = 0xB7A789
CREAM = 0xF1E9D2
ORANGE = 0xE5702A
BROWN = 0x5A3E2E
SCREEN = 0x101A14
METAL = 0x9CA0A6
RED = 0xD8402F
PHOSPHOR = 0x35C96A
AMBER = 0xE39A28
FLOOR = (0x6E5443, 0x634B3C)
INK = 0.008
FLAT = (math.pi / 2, 0, 0)


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(0.98, 0.98, 0.1, 0.02), FLOOR[variant], at=(0, 0, -0.05))
    if variant:
        for y in (-0.12, 0.0, 0.12):
            part.add(kit.box(0.5, 0.045, 0.008), 0x3F2E24, at=(0, y, 0.001))
    else:
        part.add(kit.box(0.72, 0.035, 0.008), ORANGE, at=(0, -0.3, 0.001))
        part.add(kit.box(0.72, 0.035, 0.008), AMBER, at=(0, -0.24, 0.001))
    return kit.node('floor', part)


def wall():
    part = kit.Part(ink=INK)
    part.add(kit.box(0.96, 0.96, 0.86, 0.045, 2), BEIGE, at=(0, 0, 0.43))
    for quarter in range(4):
        angle = quarter * math.pi / 2
        turn = (0, 0, angle)

        def side(x, z, out=0.485):
            return (out * math.sin(angle) + x * math.cos(angle), -out * math.cos(angle) + x * math.sin(angle), z)

        part.add(kit.box(0.62, 0.02, 0.3, 0.006), SCREEN, at=side(-0.08, 0.55), rotate=turn)
        for x, z, width in ((-0.2, 0.63, 0.28), (-0.13, 0.56, 0.42), (-0.25, 0.49, 0.18)):
            part.add(kit.box(width, 0.012, 0.022), PHOSPHOR, at=side(x, z, 0.496), rotate=turn, material=kit.glow(PHOSPHOR), ink=0)
        for z, color in ((0.62, RED), (0.52, AMBER)):
            part.add(kit.box(0.09, 0.03, 0.06, 0.008), color, at=side(0.34, z), rotate=turn)
        part.add(kit.box(0.86, 0.018, 0.07), ORANGE, at=side(0, 0.3), rotate=turn, ink=0)
        for z in (0.2, 0.15, 0.1):
            part.add(kit.box(0.5, 0.016, 0.022), BROWN, at=side(0.1, z, 0.482), rotate=turn, ink=0)
    part.add(kit.box(1.0, 1.0, 0.14, 0.035, 2), BROWN, at=(0, 0, 0.93))
    for y in (-0.22, -0.07, 0.08, 0.23):
        part.add(kit.box(0.6, 0.06, 0.02, 0.006), BEIGE_DARK, at=(0, y, 1.0), ink=0)
    return kit.node('wall', part)


def reel(parent, name, x):
    part = kit.Part(ink=INK * 0.6)
    part.add(kit.cylinder(0.15, 0.035, 16), METAL, material='metal')
    part.add(kit.cylinder(0.11, 0.008, 16), BROWN, at=(0, 0, 0.022), ink=0)
    for i in range(3):
        part.add(kit.box(0.27, 0.036, 0.012), CREAM, at=(0, 0, 0.03), rotate=(0, 0, i * math.pi / 3), ink=0)
    part.add(kit.cylinder(0.04, 0.03, 12), ORANGE, at=(0, 0, 0.042), ink=0)
    wheel = kit.node(name, part, parent, at=(x, 0.03, 0.52))
    kit.animate(wheel, 'open', [(frame, {'rotation_euler': (0, 0, math.pi * turns)})
                                for frame, turns in ((0, 0), (20, 0.8), (34, 2), (48, 3.2), (62, 4), (80, 4))])


def chest():
    root = kit.node('chest')
    case = kit.Part(ink=INK)
    case.add(kit.box(0.76, 0.54, 0.05, 0.015), BROWN, at=(0, 0, 0.025))
    # Caisson ouvert devant : le tiroir y coulisse.
    case.add(kit.box(0.74, 0.05, 0.44, 0.012), BEIGE, at=(0, 0.235, 0.27))
    for x in (-0.345, 0.345):
        case.add(kit.box(0.05, 0.52, 0.44, 0.012), BEIGE, at=(x, 0, 0.27))
        case.add(kit.box(0.052, 0.522, 0.045), ORANGE, at=(x, 0, 0.19), ink=0)
    case.add(kit.box(0.74, 0.52, 0.07, 0.02), BEIGE_DARK, at=(0, 0, 0.465))
    case.add(kit.box(0.64, 0.03, 0.13, 0.01), BEIGE, at=(0, -0.245, 0.375))
    case.add(kit.box(0.3, 0.012, 0.07), SCREEN, at=(-0.12, -0.262, 0.375), ink=0)
    case.add(kit.box(0.2, 0.008, 0.018), AMBER, at=(-0.14, -0.27, 0.375), material=kit.glow(AMBER), ink=0)
    for i, color in enumerate((RED, AMBER, CREAM)):
        case.add(kit.cylinder(0.024, 0.02, 10), color, at=(0.12 + 0.07 * i, -0.265, 0.375), rotate=FLAT, ink=0)
    kit.node('case', case, root)

    tray = kit.Part(ink=INK * 0.7)
    tray.add(kit.box(0.63, 0.05, 0.24, 0.012), CREAM, at=(0, -0.245, 0.17))
    tray.add(kit.box(0.26, 0.04, 0.04, 0.012), METAL, at=(0, -0.29, 0.19), material='metal')
    tray.add(kit.box(0.6, 0.42, 0.025), BEIGE_DARK, at=(0, -0.02, 0.075))
    for x in (-0.29, 0.29):
        tray.add(kit.box(0.025, 0.42, 0.11), BEIGE_DARK, at=(x, -0.02, 0.13))
    for i, color in enumerate((ORANGE, AMBER, RED, ORANGE, AMBER)):
        tray.add(kit.box(0.07, 0.3, 0.13, 0.008), color, at=(-0.2 + 0.1 * i, -0.03, 0.15))
        tray.add(kit.box(0.045, 0.22, 0.006), CREAM, at=(-0.2 + 0.1 * i, -0.03, 0.218), ink=0)
    drawer = kit.node('drawer', tray, root)
    out = (0, -0.34, 0)
    kit.animate(drawer, 'open', [(0, {'location': (0, 0, 0)}), (8, {'location': (0, 0.012, 0)}), (26, {'location': out}),
                                 (62, {'location': out}), (80, {'location': (0, 0, 0)})])
    reel(root, 'reelLeft', -0.18)
    reel(root, 'reelRight', 0.18)
    return root


def monitor(part, at, turn):
    x, y, z = at

    def place(dx, dy, dz):
        return (x + dx * math.cos(turn) - dy * math.sin(turn), y + dx * math.sin(turn) + dy * math.cos(turn), z + dz)

    rotate = (0, 0, turn)
    part.add(kit.box(0.4, 0.32, 0.32, 0.04, 2), BEIGE, at=place(0, 0, 0.16), rotate=rotate)
    part.add(kit.box(0.3, 0.02, 0.22, 0.008), SCREEN, at=place(-0.02, -0.165, 0.17), rotate=rotate)
    for dz, width in ((0.22, 0.18), (0.17, 0.24), (0.12, 0.12)):
        part.add(kit.box(width, 0.008, 0.016), PHOSPHOR, at=place(-0.02, -0.179, dz), rotate=rotate, material=kit.glow(PHOSPHOR), ink=0)
    part.add(kit.cylinder(0.018, 0.02, 8), RED, at=place(0.165, -0.165, 0.06), rotate=(math.pi / 2, 0, turn), ink=0)


def barricade():
    part = kit.Part(ink=INK)
    part.add(kit.box(0.9, 0.42, 0.2, 0.025), ORANGE, at=(0, 0, 0.1))
    for x in (-0.25, -0.15, -0.05, 0.05, 0.15, 0.25):
        part.add(kit.box(0.045, 0.012, 0.1), BROWN, at=(x, -0.215, 0.1), ink=0)
    monitor(part, (-0.22, 0.0, 0.2), 0.14)
    monitor(part, (0.22, 0.02, 0.2), -0.18)
    part.add(kit.box(0.34, 0.26, 0.1, 0.02), BEIGE_DARK, at=(0.0, 0.01, 0.57), rotate=(0, 0, 0.08))
    for x, color in ((-0.09, RED), (0.0, AMBER), (0.09, CREAM)):
        part.add(kit.cylinder(0.025, 0.02, 10), color, at=(x, -0.13, 0.57), rotate=FLAT, ink=0)
    kit.trail(part, [(-0.43, 0.1, 0.2), (-0.47, -0.05, 0.08), (-0.4, -0.3, 0.02), (-0.15, -0.34, 0.02)], 0.025, 0x23232A)
    return kit.node('barricade', part)
