"""B · Carte mère : le château est un circuit, pistes de cuivre, puces et condensateurs."""

import math

import kit

BOARD = (0x15503A, 0x124633)
COPPER = 0xC98A45
SILVER = 0xC4CBD3
CHIP = 0x1D1F26
CHIP_TOP = 0x2C303A
GOLD = 0xE6B84A
BLUE = 0x2F6FD0
RED = 0xC23B3B
PRINT = 0xD8E4DC
CYAN = 0x2ECBE0
LED = 0xFF4A38


def pad(part, x, y, z=0.0, radius=0.035):
    part.add(kit.cylinder(radius, 0.012, 8), SILVER, at=(x, y, z + 0.002), material='metal')


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(0.985, 0.985, 0.1), BOARD[variant], at=(0, 0, -0.05))
    if variant:
        routes = [[(-0.49, -0.2), (-0.1, -0.2), (0.14, 0.04), (0.14, 0.49)], [(-0.49, -0.3), (-0.06, -0.3), (0.24, 0.0), (0.24, 0.3)]]
        ends = ((0.24, 0.3), (-0.28, 0.24), (0.33, -0.3))
    else:
        routes = [[(-0.2, -0.49), (-0.2, 0.0), (0.05, 0.25), (0.49, 0.25)], [(0.2, -0.49), (0.2, -0.22), (0.49, -0.22)]]
        ends = ((-0.33, 0.28), (0.3, 0.02))
    for route in routes:
        kit.trail(part, [(x, y, 0.0) for x, y in route], 0.022, COPPER)
    for x, y in ends:
        pad(part, x, y)
    return kit.node('floor', part)


def wall():
    part = kit.Part()
    part.add(kit.box(0.88, 0.88, 0.7, 0.02), CHIP, at=(0, 0, 0.42))
    for quarter in range(4):
        angle = quarter * math.pi / 2
        turn = (0, 0, angle)

        def side(x, z, out):
            return (out * math.sin(angle) + x * math.cos(angle), -out * math.cos(angle) + x * math.sin(angle), z)

        for x in (-0.32, -0.16, 0.0, 0.16, 0.32):
            part.add(kit.box(0.07, 0.07, 0.035), SILVER, at=side(x, 0.2, 0.465), rotate=turn, material='metal')
            part.add(kit.box(0.07, 0.03, 0.2), SILVER, at=side(x, 0.1, 0.485), rotate=turn, material='metal')
        part.add(kit.box(0.34, 0.012, 0.035), PRINT, at=side(-0.18, 0.62, 0.446), rotate=turn)
        part.add(kit.box(0.2, 0.012, 0.035), PRINT, at=side(-0.25, 0.54, 0.446), rotate=turn)
        part.add(kit.cylinder(0.035, 0.014, 8), CYAN, at=side(0.3, 0.6, 0.446), rotate=(math.pi / 2, 0, angle), material=kit.glow(CYAN))
    # Dissipateur à ailettes.
    part.add(kit.box(0.96, 0.96, 0.08, 0.012), CHIP_TOP, at=(0, 0, 0.8))
    for x in (-0.36, -0.18, 0.0, 0.18, 0.36):
        part.add(kit.box(0.08, 0.86, 0.18, 0.012), SILVER, at=(x, 0, 0.91), material='metal')
    return kit.node('wall', part)


def chest():
    """Un processeur dans son support : le levier se relève, puis le capot bascule."""
    root = kit.node('chest')
    socket = kit.Part()
    socket.add(kit.box(0.8, 0.66, 0.06, 0.01), BOARD[1], at=(0, 0, 0.03))
    socket.add(kit.box(0.66, 0.54, 0.12, 0.015), CHIP, at=(0, 0, 0.12))
    for x in (-0.27, -0.18, -0.09, 0.0, 0.09, 0.18, 0.27):
        for y in (-0.29, 0.29):
            socket.add(kit.box(0.04, 0.06, 0.035), GOLD, at=(x, y, 0.08), material='metal')
    for y in (-0.19, 0.19):
        socket.add(kit.box(0.52, 0.05, 0.08, 0.008), CHIP_TOP, at=(0, y, 0.22))
    for x in (-0.235, 0.235):
        socket.add(kit.box(0.05, 0.34, 0.08, 0.008), CHIP_TOP, at=(x, 0, 0.22))
    socket.add(kit.box(0.4, 0.32, 0.02), GOLD, at=(0, 0, 0.19), material='metal')
    socket.add(kit.box(0.2, 0.18, 0.06, 0.012), CYAN, at=(0, 0, 0.22), material=kit.glow(CYAN))
    for x in (-0.15, 0.15):
        for y in (-0.1, -0.035, 0.035, 0.1):
            socket.add(kit.box(0.05, 0.03, 0.035), SILVER, at=(x, y, 0.215), material='metal')
    for x, color in ((-0.33, LED), (-0.27, CYAN)):
        socket.add(kit.box(0.035, 0.035, 0.02), color, at=(x, -0.23, 0.19), material=kit.glow(color))
    kit.node('socket', socket, root)

    cover = kit.Part()
    for x in (-0.23, 0.23):
        cover.add(kit.box(0.07, 0.46, 0.05, 0.01), SILVER, at=(x, -0.23, 0), material='metal')
    for y in (-0.43, -0.04):
        cover.add(kit.box(0.5, 0.07, 0.05, 0.01), SILVER, at=(0, y, 0), material='metal')
    cover.add(kit.box(0.4, 0.34, 0.07, 0.025), SILVER, at=(0, -0.235, 0.025), material='metal')
    cover.add(kit.box(0.22, 0.03, 0.008), CHIP, at=(0, -0.3, 0.063))
    cover.add(kit.box(0.14, 0.03, 0.008), CHIP, at=(-0.04, -0.23, 0.063))
    cover.add(kit.cylinder(0.022, 0.008, 8), GOLD, at=(0.13, -0.16, 0.063))
    lid = kit.node('lid', cover, root, at=(0, 0.23, 0.285))
    opened = -math.radians(108)
    kit.animate(lid, 'open', [(0, {'rotation_euler': (0, 0, 0)}), (16, {'rotation_euler': (0, 0, 0)}),
                              (34, {'rotation_euler': (opened, 0, 0)}), (64, {'rotation_euler': (opened, 0, 0)}),
                              (80, {'rotation_euler': (0, 0, 0)})])

    arm = kit.Part()
    kit.strut(arm, (0, 0, 0), (0, -0.46, 0), 0.028, SILVER, 'metal')
    arm.add(kit.box(0.08, 0.07, 0.045, 0.012), RED, at=(0.015, -0.47, 0))
    lever = kit.node('lever', arm, root, at=(0.37, 0.22, 0.2))
    kit.animate(lever, 'open', [(0, {'rotation_euler': (0, 0, 0)}), (14, {'rotation_euler': (-1.9, 0, 0)}),
                                (66, {'rotation_euler': (-1.9, 0, 0)}), (80, {'rotation_euler': (0, 0, 0)})])
    return root


def capacitor(part, x, y, height, color):
    part.add(kit.cylinder(0.13, 0.04, 16), CHIP, at=(x, y, 0.08))
    part.add(kit.cylinder(0.12, height, 16), color, at=(x, y, 0.1 + height / 2))
    part.add(kit.cylinder(0.105, 0.025, 16), SILVER, at=(x, y, 0.11 + height), material='metal')
    for turn in (0.3, 0.3 + math.pi / 2):
        part.add(kit.box(0.15, 0.014, 0.008), CHIP_TOP, at=(x, y, 0.127 + height), rotate=(0, 0, turn))
    part.add(kit.box(0.045, 0.01, height * 0.85), PRINT, at=(x, y - 0.121, 0.1 + height / 2))


def barricade():
    part = kit.Part()
    part.add(kit.box(0.94, 0.52, 0.07, 0.008), BOARD[0], at=(0, 0, 0.035))
    capacitor(part, -0.3, 0.05, 0.56, BLUE)
    capacitor(part, 0.0, 0.07, 0.68, CHIP_TOP)
    capacitor(part, 0.3, 0.05, 0.5, BLUE)
    # Résistance couchée devant.
    across = (0, math.pi / 2, 0)
    part.add(kit.cylinder(0.07, 0.46, 12), 0xD9B98A, at=(0, -0.16, 0.16), rotate=across)
    for x, color in ((-0.13, RED), (-0.05, 0x6A3AB2), (0.03, COPPER), (0.14, GOLD)):
        part.add(kit.cylinder(0.073, 0.035, 12), color, at=(x, -0.16, 0.16), rotate=across)
    for x in (-0.36, 0.36):
        kit.trail(part, [(x * 0.64, -0.16, 0.16), (x, -0.16, 0.16), (x, -0.16, 0.07)], 0.025, SILVER, 'metal')
        pad(part, x, -0.16, 0.072, 0.045)
    return kit.node('barricade', part)
