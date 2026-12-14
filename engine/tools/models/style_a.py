"""A · Station orbitale : panneaux blancs, hublots, bandes de danger."""

import math

import kit

WHITE = 0xE4E8EF
GREY = 0x8F98A8
DECK = (0x59616F, 0x515966)
DARK = 0x262B36
YELLOW = 0xF2C230
BLACK = 0x17181D
RED = 0xE2463A
BLUE = 0x3FA9F5
ICE = 0x58D8F0
INK = 0.007
FLAT = (math.pi / 2, 0, 0)


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(0.985, 0.985, 0.1, 0.012), DECK[variant], at=(0, 0, -0.05))
    for x in (-0.4, 0.4):
        for y in (-0.4, 0.4):
            part.add(kit.cylinder(0.028, 0.008, 8), GREY, at=(x, y, 0.001), material='metal')
    if variant:
        for x in (-0.24, -0.08, 0.08, 0.24):
            part.add(kit.box(0.06, 0.16, 0.006), YELLOW, at=(x, -0.36, 0.001), rotate=(0, 0, -0.6))
    else:
        part.add(kit.box(0.5, 0.022, 0.006), DARK, at=(0, 0, 0.001))
    return kit.node('floor', part)


def side_of(angle, out):
    """Placement sur une face d'un mur : x le long de la face, z en hauteur."""
    return lambda x, z, extra=0.0: (
        (out + extra) * math.sin(angle) + x * math.cos(angle), -(out + extra) * math.cos(angle) + x * math.sin(angle), z)


def wall():
    part = kit.Part(ink=INK)
    part.add(kit.box(0.95, 0.95, 0.9, 0.07, 2), WHITE, at=(0, 0, 0.45))
    for quarter in range(4):
        angle = quarter * math.pi / 2
        side = side_of(angle, 0.478)
        face = (math.pi / 2, 0, angle)
        part.add(kit.cylinder(0.16, 0.035, 12), GREY, at=side(0, 0.56), rotate=face, material='metal')
        part.add(kit.cylinder(0.11, 0.012, 12), BLUE, at=side(0, 0.56, 0.022), rotate=face, material=kit.glow(0x2C7FC4), ink=0)
        for x in (-0.3, 0.3):
            part.add(kit.box(0.018, 0.012, 0.5), GREY, at=side(x, 0.54), rotate=(0, 0, angle), ink=0)
        part.add(kit.box(0.86, 0.016, 0.15), YELLOW, at=side(0, 0.16), rotate=(0, 0, angle), ink=0)
        for x in (-0.3, -0.1, 0.1, 0.3):
            part.add(kit.box(0.07, 0.01, 0.17), BLACK, at=side(x, 0.16, 0.008), rotate=(0, 0.6, angle), ink=0)
    part.add(kit.box(0.99, 0.99, 0.1, 0.025), GREY, at=(0, 0, 0.94))
    part.add(kit.cylinder(0.27, 0.035, 16), WHITE, at=(0, 0, 1.0))
    part.add(kit.box(0.26, 0.05, 0.035, 0.01), DARK, at=(0, 0, 1.035), ink=0)
    return kit.node('wall', part)


def chest():
    """Une capsule cryogénique : les deux moitiés de la verrière coulissent dans les culots."""
    root = kit.node('chest')
    base = kit.Part(ink=INK)
    base.add(kit.box(0.84, 0.44, 0.07, 0.015), DARK, at=(0, 0, 0.035))
    tub = [(-0.24, 0.08), (0.24, 0.08), (0.24, 0.26), (-0.24, 0.26)]
    base.add(kit.prism(tub, 0.5, axis='x'), WHITE)
    base.add(kit.box(0.5, 0.012, 0.06), YELLOW, at=(0, -0.247, 0.17), ink=0)
    for x in (-0.16, -0.06, 0.04, 0.14):
        base.add(kit.box(0.04, 0.008, 0.062), BLACK, at=(x, -0.254, 0.17), rotate=(0, 0.6, 0), ink=0)
    base.add(kit.box(0.48, 0.34, 0.02), ICE, at=(0, 0, 0.268), material=kit.glow(0x1F7F99), ink=0)
    base.add(kit.lathe([(0.09, 0.27), (0.07, 0.31)], 12), GREY, material='metal')
    base.add(kit.lathe([(0, 0.31), (0.075, 0.37), (0, 0.45)], 6), ICE, material=kit.glow(ICE))
    for x in (-0.36, 0.36):
        base.add(kit.prism(kit.arch(0.27, 0.27, 10), 0.22, axis='x'), WHITE, at=(x, 0, 0.2))
        base.add(kit.box(0.22, 0.5, 0.13, 0.012), GREY, at=(x, 0, 0.135), material='metal')
        base.add(kit.box(0.03, 0.035, 0.012), RED, at=(x, -0.12, 0.445), material=kit.glow(RED), ink=0)
    kit.node('base', base, root)

    for sign, name in ((-1, 'canopyLeft'), (1, 'canopyRight')):
        half = kit.Part(ink=INK)
        half.add(kit.prism(kit.arch(0.23, 0.23, 10), 0.25, axis='x'), BLUE, at=(sign * 0.125, 0, 0), material='metal')
        half.add(kit.prism(kit.arch(0.245, 0.245, 10), 0.035, axis='x'), GREY, at=(sign * 0.02, 0, 0), material='metal', ink=0)
        canopy = kit.node(name, half, root, at=(0, 0, 0.26))
        away = (sign * 0.22, 0, 0.26)
        kit.animate(canopy, 'open', [(0, {'location': (0, 0, 0.26)}), (8, {'location': (0, 0, 0.26)}), (28, {'location': away}),
                                     (62, {'location': away}), (80, {'location': (0, 0, 0.26)})])
    return root


def container(part, at, size, turn, color):
    x, y, z = at
    width, depth, height = size
    part.add(kit.box(width, depth, height, 0.02), color, at=at, rotate=(0, 0, turn))
    for dx in (-width / 2 + 0.035, width / 2 - 0.035):
        offset = (x + dx * math.cos(turn), y + dx * math.sin(turn), z)
        part.add(kit.box(0.055, depth + 0.025, height + 0.015, 0.01), GREY, at=offset, rotate=(0, 0, turn), material='metal', ink=0)
    front = (x + (depth / 2 + 0.006) * math.sin(turn), y - (depth / 2 + 0.006) * math.cos(turn), z)
    part.add(kit.box(width * 0.45, 0.012, height * 0.3), YELLOW, at=front, rotate=(0, 0, turn), ink=0)


def barricade():
    part = kit.Part(ink=INK)
    container(part, (-0.22, 0.0, 0.18), (0.46, 0.42, 0.36), 0.07, WHITE)
    container(part, (0.24, 0.02, 0.18), (0.42, 0.42, 0.36), -0.1, WHITE)
    container(part, (0.0, 0.0, 0.52), (0.52, 0.36, 0.3), 0.12, RED)
    part.add(kit.cylinder(0.05, 0.06, 10), YELLOW, at=(0.1, 0.03, 0.7), material=kit.glow(0xC89A10))
    return kit.node('barricade', part)
