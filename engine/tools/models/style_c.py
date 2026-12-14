"""C · Vitrail : verres de couleur lumineux sertis de plomb noir."""

import math

import kit

LEAD = 0x17141D
LEAD_LIGHT = 0x3A3644
RUBY = 0xA8233A
SAPPHIRE = 0x2456C4
EMERALD = 0x17855F
AMBER = 0xD08A1C
VIOLET = 0x62349E
TURQUOISE = 0x1C9A9A
# Le sol reste sombre pour que les personnages ressortent.
FLOOR = ((0x141F4A, 0x1B2A5E), (0x2A1648, 0x351C58))


def pane(part, points, color, at=(0, 0, 0), rotate=(0, 0, 0), depth=0.02):
    part.add(kit.prism(points, depth), color, at=at, rotate=rotate, material=kit.glow(color))


def shrink(points, gap):
    """Rapproche chaque sommet du centre : le vide laissé montre le plomb."""
    cx = sum(p[0] for p in points) / len(points)
    cz = sum(p[1] for p in points) / len(points)
    out = []
    for x, z in points:
        length = math.hypot(x - cx, z - cz)
        keep = max(0.0, 1 - gap / length)
        out.append((cx + (x - cx) * keep, cz + (z - cz) * keep))
    return out


def floor(variant=0):
    part = kit.Part()
    part.add(kit.box(1.0, 1.0, 0.08), LEAD, at=(0, 0, -0.05))
    corners = ((-0.48, -0.48), (0.48, -0.48), (0.48, 0.48), (-0.48, 0.48))
    for i in range(4):
        triangle = [corners[i], corners[(i + 1) % 4], (0, 0)]
        # Polygone décrit dans le plan du sol : on le couche (la profondeur devient la hauteur).
        pane(part, shrink(triangle, 0.045), FLOOR[variant][i % 2], rotate=(math.pi / 2, 0, 0), depth=0.016, at=(0, 0, -0.006))
    return kit.node('floor', part)


def wall():
    part = kit.Part()
    part.add(kit.box(0.94, 0.94, 0.92, 0.012), LEAD, at=(0, 0, 0.46))
    lancet = [(-0.13, 0.07), (0.13, 0.07), (0.13, 0.6), (0.0, 0.8), (-0.13, 0.6)]
    for quarter in range(4):
        angle = quarter * math.pi / 2
        turn = (0, 0, angle)

        def side(x, out=0.475):
            return (out * math.sin(angle) + x * math.cos(angle), -out * math.cos(angle) + x * math.sin(angle), 0)

        pane(part, shrink(lancet, 0.02), RUBY if quarter % 2 == 0 else SAPPHIRE, at=side(0), rotate=turn)
        for x, low, high in ((-0.31, AMBER, EMERALD), (0.31, EMERALD, AMBER)):
            pane(part, [(-0.11, 0.07), (0.11, 0.07), (0.11, 0.34), (-0.11, 0.34)], low, at=side(x), rotate=turn)
            pane(part, [(-0.11, 0.39), (0.11, 0.39), (0.11, 0.66), (-0.11, 0.66)], high, at=side(x), rotate=turn)
        # Losange au cœur de la lancette.
        part.add(kit.prism([(0, 0.27), (0.075, 0.4), (0, 0.53), (-0.075, 0.4)], 0.034), LEAD, at=side(0), rotate=turn)
        pane(part, [(0, 0.3), (0.055, 0.4), (0, 0.5), (-0.055, 0.4)], AMBER, at=side(0, 0.49), rotate=turn)
    part.add(kit.box(1.0, 1.0, 0.08, 0.02), LEAD_LIGHT, at=(0, 0, 0.96))
    flat = (math.pi / 2, 0, 0)
    square = ((-0.36, -0.36), (0.36, -0.36), (0.36, 0.36), (-0.36, 0.36))
    for i in range(4):
        pane(part, shrink([square[i], square[(i + 1) % 4], (0, 0)], 0.04), VIOLET if i % 2 else TURQUOISE, at=(0, 0, 1.0), rotate=flat, depth=0.014)
    return kit.node('wall', part)


def chest():
    """Un écrin à six pétales qui s'ouvrent sur la pierre."""
    root = kit.node('chest')
    apothem, length, hinge = 0.3, 0.52, 0.16
    base = kit.Part()
    base.add(kit.lathe([(0.3, 0.0), (0.4, 0.05), (0.32, 0.1)], 6), LEAD_LIGHT, material='metal')
    base.add(kit.lathe([(0.32, 0.1), (0.35, hinge)], 6), LEAD)
    base.add(kit.lathe([(0.12, hinge), (0.07, hinge + 0.07)], 6), LEAD_LIGHT, material='metal')
    stone = hinge + 0.07
    base.add(kit.lathe([(0, stone), (0.1, stone + 0.08), (0, stone + 0.2)], 4), AMBER, material=kit.glow(0xF0A828))
    kit.node('base', base, root)

    half = apothem * math.tan(math.pi / 6)
    closed = -math.asin(apothem / length)
    colors = (RUBY, SAPPHIRE, EMERALD)
    for i in range(6):
        # Les côtés de l'hexagone tourné sont à 30° + 60° × i ; -Y local pointe vers l'extérieur.
        outward = math.pi / 6 + i * math.pi / 3
        angle = outward + math.pi / 2
        shape = [(-half, 0), (half, 0), (0, length)]
        part = kit.Part()
        part.add(kit.prism(shape, 0.02), LEAD)
        pane(part, shrink(shape, 0.04), colors[i % 3], depth=0.032)
        kit.strut(part, (0, -0.017, 0.04), (0, -0.017, length - 0.09), 0.012, LEAD)
        at = (apothem * math.cos(outward), apothem * math.sin(outward), hinge)
        petal = kit.node(f'petal{i}', part, root, at=at, rotate=(closed, 0, angle))
        opened = math.radians(72)
        start = 6 + 2 * i
        kit.animate(petal, 'open', [(0, {'rotation_euler': (closed, 0, angle)}), (start, {'rotation_euler': (closed, 0, angle)}),
                                    (start + 20, {'rotation_euler': (opened, 0, angle)}), (64, {'rotation_euler': (opened, 0, angle)}),
                                    (80, {'rotation_euler': (closed, 0, angle)})])
    return root


def barricade():
    part = kit.Part()
    for x, top, color in ((-0.3, 0.6, SAPPHIRE), (0.0, 0.74, RUBY), (0.3, 0.6, EMERALD)):
        shape = [(-0.15, 0.06), (0.15, 0.06), (0.15, top - 0.16), (0.0, top + 0.04), (-0.15, top - 0.16)]
        part.add(kit.prism(shape, 0.07), LEAD, at=(x, 0, 0))
        glass = shrink(shape, 0.045)
        pane(part, glass, color, at=(x, 0, 0), depth=0.086)
        for z in (0.28, top - 0.2):
            part.add(kit.box(0.26, 0.098, 0.018), LEAD, at=(x, 0, z))
    part.add(kit.box(0.94, 0.14, 0.07, 0.012), LEAD_LIGHT, at=(0, 0, 0.035), material='metal')
    for x in (-0.44, 0.44):
        part.add(kit.box(0.07, 0.4, 0.05, 0.012), LEAD_LIGHT, at=(x, 0, 0.025), material='metal')
        kit.strut(part, (x, -0.18, 0.04), (x, 0, 0.34), 0.03, LEAD_LIGHT, 'metal')
        kit.strut(part, (x, 0.18, 0.04), (x, 0, 0.34), 0.03, LEAD_LIGHT, 'metal')
    return kit.node('barricade', part)
