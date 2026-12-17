"""E · Béton futuriste : brutalisme, métal, lueurs rouges et contour encré."""

import math

import kit

CONCRETE = 0x9A978F
CONCRETE_DARK = 0x716E69
GROOVE = 0x45433F
METAL = 0x2F333C
STEEL = 0x8C93A0
LIME = 0xC5DF5C
ORANGE = 0xF07A2C
RED = 0xFF2F22
CYAN = 0x3FE0CE
FLOOR = (0x6E6B67, 0x65625F)
INK = 0.011


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(0.985, 0.985, 0.1, 0.008), FLOOR[variant], at=(0, 0, -0.05))
    for x in (-0.36, 0.36):
        for y in (-0.36, 0.36):
            part.add(kit.disc(0.035), GROOVE, at=(x, y, 0.001))
    if variant:
        part.add(kit.box(0.5, 0.022, 0.008), 0x5A1410, at=(0, 0.19, 0.001), material=kit.glow(0x5E120C))
    return kit.node('floor', part)


def wall():
    """Répété des centaines de fois dans un grand château : arêtes vives et peu de triangles."""
    part = kit.Part(ink=INK)
    part.add(kit.box(0.94, 0.94, 0.86), CONCRETE_DARK, at=(0, 0, 0.43))
    for quarter in range(4):
        angle = quarter * math.pi / 2
        forward = (math.sin(angle), -math.cos(angle))
        side = (math.cos(angle), math.sin(angle))
        for x, z, w, h in ((-0.215, 0.3, 0.45, 0.56), (0.24, 0.43, 0.38, 0.82)):
            at = (0.47 * forward[0] + x * side[0], 0.47 * forward[1] + x * side[1], z)
            part.add(kit.box(w, 0.055, h), CONCRETE if x < 0 else kit.shade(CONCRETE, 0.93), at=at, rotate=(0, 0, angle))
            for dz in (-h * 0.3, h * 0.3):
                hole = (0.499 * forward[0] + x * side[0], 0.499 * forward[1] + x * side[1], z + dz)
                part.add(kit.disc(0.028), GROOVE, at=hole, rotate=(math.pi / 2, 0, angle), ink=0)
        strip = (0.478 * forward[0] - 0.215 * side[0], 0.478 * forward[1] - 0.215 * side[1], 0.66)
        part.add(kit.box(0.38, 0.015, 0.035), RED, at=strip, rotate=(0, 0, angle), material=kit.glow(RED), ink=0)
    part.add(kit.box(1.0, 1.0, 0.13, 0.012), CONCRETE, at=(0, 0, 0.93))
    part.add(kit.box(0.46, 0.46, 0.09), kit.shade(CONCRETE, 1.08), at=(-0.18, 0.15, 1.04))
    return kit.node('wall', part)


def chest():
    root = kit.node('chest')
    base = kit.Part(ink=INK)
    base.add(kit.box(0.82, 0.62, 0.08, 0.012), CONCRETE, at=(0, 0, 0.04))
    body = [(-0.33, 0.1), (0.33, 0.1), (0.38, 0.17), (0.38, 0.36), (-0.38, 0.36), (-0.38, 0.17)]
    base.add(kit.prism(body, 0.44), METAL, material='metal')
    for x in (-0.3, 0.3):
        base.add(kit.box(0.07, 0.47, 0.22, 0.008), STEEL, at=(x, 0, 0.23), material='metal')
    base.add(kit.box(0.26, 0.02, 0.09, 0.006), LIME, at=(0, -0.23, 0.22))
    for x in (-0.19, 0.19):
        base.add(kit.box(0.04, 0.016, 0.04), RED, at=(x, -0.228, 0.23), material=kit.glow(RED), ink=0)
    for z, color in ((0.13, ORANGE), (0.165, STEEL)):
        base.add(kit.box(0.5, 0.012, 0.018), color, at=(0, -0.228, z), ink=0)
    base.add(kit.box(0.66, 0.36, 0.015), CYAN, at=(0, 0, 0.362), material=kit.glow(0x14897F), ink=0)
    kit.node('base', base, root)

    core = kit.Part(ink=INK * 0.6)
    core.add(kit.box(0.17, 0.17, 0.17, 0.02), CYAN, material=kit.glow(CYAN))
    for x in (-0.1, 0.1):
        core.add(kit.box(0.025, 0.2, 0.2, 0.005), STEEL, at=(x, 0, 0), material='metal')
    heart = kit.node('core', core, root, at=(0, 0, 0.27), rotate=(0, 0, 0))
    kit.animate(heart, 'open', [(0, {'location': (0, 0, 0.27), 'rotation_euler': (0, 0, 0)}),
                                (16, {'location': (0, 0, 0.27), 'rotation_euler': (0, 0, 0)}),
                                (38, {'location': (0, 0, 0.72), 'rotation_euler': (0.6, 0.6, 1.6)}),
                                (64, {'location': (0, 0, 0.66), 'rotation_euler': (0.6, 0.6, 3.6)}),
                                (80, {'location': (0, 0, 0.27), 'rotation_euler': (0, 0, math.pi * 2)})])

    for sign, name in ((-1, 'lidLeft'), (1, 'lidRight')):
        half = kit.Part(ink=INK)
        shape = [(0, 0), (0.39, 0), (0.39, 0.07), (0.31, 0.14), (0, 0.14)]
        half.add(kit.prism([(sign * x, z) for x, z in shape], 0.48), METAL, material='metal')
        half.add(kit.box(0.14, 0.5, 0.022, 0.005), CONCRETE, at=(sign * 0.18, 0, 0.145))
        half.add(kit.box(0.045, 0.502, 0.026), LIME, at=(sign * 0.3, 0, 0.14), ink=0)
        half.add(kit.box(0.016, 0.44, 0.012), RED, at=(sign * 0.014, 0, 0.143), material=kit.glow(RED), ink=0)
        panel = kit.node(name, half, root, at=(0, 0, 0.37))
        apart = (sign * 0.25, 0, 0.42)
        kit.animate(panel, 'open', [(0, {'location': (0, 0, 0.37)}), (8, {'location': (0, 0, 0.385)}),
                                    (22, {'location': apart}), (66, {'location': apart}), (80, {'location': (0, 0, 0.37)})])

    return root


def barricade():
    root = kit.node('barricade')
    part = kit.Part(ink=INK)
    for x, z, w, h, turn in ((-0.06, 0.12, 0.88, 0.24, 0.04), (0.07, 0.34, 0.72, 0.2, -0.07), (-0.03, 0.54, 0.56, 0.2, 0.05)):
        part.add(kit.box(w, 0.36, h - 0.012, 0.012), CONCRETE if z != 0.34 else CONCRETE_DARK, at=(x, 0, z), rotate=(0, 0, turn))
    for x, lean, height in ((-0.34, -0.2, 0.62), (0.3, 0.24, 0.7), (0.38, 0.05, 0.5)):
        part.add(kit.cylinder(0.02, height, 6), 0x7A4A36, at=(x, 0.02, height / 2), rotate=(0, lean, 0), material='metal')
    part.add(kit.box(0.5, 0.01, 0.07), LIME, at=(0.0, -0.183, 0.14), rotate=(0, 0, 0.04), ink=0)
    for i in range(3):
        part.add(kit.box(0.05, 0.012, 0.09), METAL, at=(-0.16 + 0.16 * i, -0.19, 0.14), rotate=(0, 0.6, 0.04), ink=0)
    part.add(kit.box(0.3, 0.012, 0.03), RED, at=(-0.03, -0.186, 0.55), rotate=(0, 0, 0.05), material=kit.glow(RED), ink=0)
    kit.node('slabs', part, root)
    return root


# Placés après les couleurs : ce module les reprend.
from style_e_traps import barricade_broken, blade_h, blade_v, entrance, fire, gate, glue, mine, spikes  # noqa: E402,F401
from hero_archer import build as hero_archer  # noqa: E402,F401
from hero_mage import build as hero_mage  # noqa: E402,F401
from hero_sword import build as hero_sword  # noqa: E402,F401
from guardians import bowman as guardian_bowman, chief as guardian_chief, darkmage as guardian_darkmage  # noqa: E402,F401
from guardians import priest as guardian_priest, shield as guardian_shield, soldier as guardian_soldier  # noqa: E402,F401
from ally import build as ally_sentinel  # noqa: E402,F401
