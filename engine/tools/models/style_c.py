"""C · Néon arcade : noir profond, arêtes magenta et cyan."""

import math

import kit

BLACK = 0x121022
PANEL = 0x1D1836
FLOOR = (0x0E0C1C, 0x141128)
MAGENTA = 0xFF2BD6
CYAN = 0x19E6FF
YELLOW = 0xFFE14A
# Les lignes du sol restent discrètes pour ne pas concurrencer les pièges.
GRID = (0x12607A, 0x6E1763)


def neon(part, size, color, at, rotate=(0, 0, 0)):
    part.add(kit.box(*size), color, at=at, rotate=rotate, material=kit.glow(color))


def frame(part, half, z, width, color):
    """Carré de lumière à plat."""
    for sign in (-1, 1):
        neon(part, (half * 2 + width, width, width), color, (0, sign * half, z))
        neon(part, (width, half * 2 - width, width), color, (sign * half, 0, z))


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(1.0, 1.0, 0.1), FLOOR[variant], at=(0, 0, -0.05))
    frame(part, 0.485, -0.002, 0.016, GRID[variant])
    return kit.node('floor', part)


def wall():
    part = kit.Part()
    part.add(kit.box(0.94, 0.94, 0.94, 0.015), BLACK, at=(0, 0, 0.47))
    for x in (-0.47, 0.47):
        for y in (-0.47, 0.47):
            neon(part, (0.035, 0.035, 0.9), CYAN, (x, y, 0.47))
    frame(part, 0.47, 0.94, 0.04, MAGENTA)
    frame(part, 0.27, 0.945, 0.022, CYAN)
    # Soleil couchant à bandes sur chaque face.
    for quarter in range(4):
        angle = quarter * math.pi / 2
        for z, width, color in ((0.6, 0.18, YELLOW), (0.51, 0.34, YELLOW), (0.42, 0.44, MAGENTA), (0.33, 0.5, MAGENTA), (0.14, 0.72, CYAN)):
            at = (0.474 * math.sin(angle), -0.474 * math.cos(angle), z)
            neon(part, (width, 0.012, 0.045 if z > 0.2 else 0.02), color, at, (0, 0, angle))
    return kit.node('wall', part)


def face(part, width, height, color):
    """Panneau debout dont le bas est à l'origine, cerné de néon."""
    part.add(kit.box(width, 0.028, height), PANEL, at=(0, 0, height / 2))
    for z in (0.012, height - 0.012):
        neon(part, (width, 0.036, 0.022), color, (0, 0, z))
    for x in (-width / 2 + 0.012, width / 2 - 0.012):
        neon(part, (0.022, 0.036, height - 0.04), color, (x, 0, height / 2))
    part.add(kit.prism([(0, height * 0.28), (height * 0.22, height * 0.5), (0, height * 0.72), (-height * 0.22, height * 0.5)], 0.04),
             color, material=kit.glow(color))


def chest():
    """Un cube dont les faces se déplient autour du prisme."""
    root = kit.node('chest')
    half, height, bottom = 0.21, 0.38, 0.06
    base = kit.Part()
    base.add(kit.box(0.5, 0.5, bottom, 0.01), BLACK, at=(0, 0, bottom / 2))
    frame(base, half - 0.04, bottom + 0.004, 0.018, YELLOW)
    base.add(kit.lathe([(0.1, bottom), (0.06, bottom + 0.07)], 4), PANEL, material='metal')
    kit.node('base', base, root)

    gem = kit.Part()
    gem.add(kit.lathe([(0, -0.1), (0.1, 0.0), (0, 0.13)], 4), YELLOW, material=kit.glow(YELLOW))
    core = kit.node('core', gem, root, at=(0, 0, bottom + 0.17))
    kit.animate(core, 'open', [(frame_, {'rotation_euler': (0, 0, math.pi * turns)})
                               for frame_, turns in ((0, 0), (20, 0.25), (36, 1), (52, 1.75), (66, 2), (80, 2))])

    opened = math.pi / 2
    for i, (name, color) in enumerate((('front', CYAN), ('right', MAGENTA), ('back', CYAN), ('left', MAGENTA))):
        angle = i * math.pi / 2
        part = kit.Part()
        face(part, half * 2, height, color)
        at = (half * math.sin(angle), -half * math.cos(angle), bottom)
        side = kit.node(name, part, root, at=at, rotate=(0, 0, angle))
        sideways = name in ('left', 'right')
        start = 24 if sideways else 8
        kit.animate(side, 'open', [(0, {'rotation_euler': (0, 0, angle)}), (start, {'rotation_euler': (0, 0, angle)}),
                                   (start + 18, {'rotation_euler': (opened, 0, angle)}), (60, {'rotation_euler': (opened, 0, angle)}),
                                   (78, {'rotation_euler': (0, 0, angle)})])
        if sideways:
            # Demi-couvercle accroché en haut de la face : il se déplie dans son prolongement.
            top = kit.Part()
            top.add(kit.box(half * 2, half, 0.026), PANEL, at=(0, half / 2, 0))
            for y in (0.012, half - 0.012):
                neon(top, (half * 2, 0.022, 0.034), color, (0, y, 0))
            flap = kit.node(f'{name}Top', top, side, at=(0, 0, height))
            kit.animate(flap, 'open', [(0, {'rotation_euler': (0, 0, 0)}), (8, {'rotation_euler': (0, 0, 0)}),
                                       (24, {'rotation_euler': (opened, 0, 0)}), (62, {'rotation_euler': (opened, 0, 0)}),
                                       (78, {'rotation_euler': (0, 0, 0)})])
    return root


def barricade():
    part = kit.Part()
    part.add(kit.box(0.94, 0.3, 0.07, 0.012), BLACK, at=(0, 0, 0.035))
    frame_y = 0.135
    for y in (-frame_y, frame_y):
        neon(part, (0.9, 0.018, 0.018), CYAN, (0, y, 0.072))
    for x in (-0.38, 0.38):
        part.add(kit.box(0.14, 0.18, 0.72, 0.02), PANEL, at=(x, 0, 0.43))
        for z in (0.2, 0.42, 0.64):
            neon(part, (0.045, 0.2, 0.06), MAGENTA, (x, 0, z))
        part.add(kit.lathe([(0.09, 0.79), (0.0, 0.9)], 4), CYAN, at=(x, 0, 0), material=kit.glow(CYAN))
    for z in (0.2, 0.42, 0.64):
        neon(part, (0.62, 0.03, 0.03), MAGENTA, (0, 0, z))
    return kit.node('barricade', part)
