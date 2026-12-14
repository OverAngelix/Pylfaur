"""Pièges, barricade abîmée et entrée du style E. Chaque piège tient sur une case, sol à z = 0.

Les pièges à cycle partagent 90 images (3 s) : alerte de 0 à 30, déclenchement de 30 à 75. Joués ensemble,
les clips « warning » et « active » montrent le cycle complet ; le jeu pourra les piloter séparément.
"""

import math
import random

import kit
from style_e import CONCRETE, CONCRETE_DARK, CYAN, GROOVE, INK, LIME, METAL, ORANGE, RED, STEEL

CYCLE = 90
FLAME = 0xFF6A14
FLAME_CORE = 0xFFD256
GOO = 0x8FCB2E


def plate(part):
    """Platine encastrée : cadre de béton et fond de métal sombre."""
    part.add(kit.box(0.88, 0.88, 0.05, 0.008), METAL, at=(0, 0, 0.025), material='metal')
    for sign in (-1, 1):
        part.add(kit.box(0.92, 0.08, 0.075, 0.01), CONCRETE, at=(0, sign * 0.42, 0.037))
        part.add(kit.box(0.08, 0.76, 0.075, 0.01), CONCRETE, at=(sign * 0.42, 0, 0.037))


def warning_lamps(root):
    """Quatre voyants qui sortent des coins et clignotent avant le déclenchement."""
    lamps = kit.Part()
    for x in (-0.41, 0.41):
        for y in (-0.41, 0.41):
            lamps.add(kit.box(0.07, 0.07, 0.04), ORANGE, at=(x, y, 0.09), material=kit.glow(ORANGE))
    node = kit.node('lamps', lamps, root)
    low, high = (1, 1, 0.3), (1, 1, 1)
    node.scale = low
    kit.animate(node, 'warning', [(frame, {'scale': scale}) for frame, scale in
                                  ((0, high), (5, low), (10, high), (15, low), (20, high), (25, low), (30, high),
                                   (72, high), (76, low), (CYCLE, low))])


def spikes():
    root = kit.node('spikes')
    part = kit.Part(ink=INK * 0.7)
    plate(part)
    points = kit.Part(ink=INK * 0.6)
    for x in (-0.24, 0.0, 0.24):
        for y in (-0.24, 0.0, 0.24):
            part.add(kit.cylinder(0.075, 0.008, 8), GROOVE, at=(x, y, 0.052), ink=0)
            points.add(kit.cylinder(0.055, 0.34, 6, top=0.0), STEEL, at=(x, y, 0.17), material='metal')
    kit.node('plate', part, root)
    blades = kit.node('points', points, root)
    hidden, up = (1, 1, 0.12), (1, 1, 1)
    blades.scale = hidden
    kit.animate(blades, 'active', [(frame, {'scale': scale}) for frame, scale in
                                   ((0, hidden), (30, hidden), (33, (1, 1, 1.15)), (37, up), (68, up), (75, hidden), (CYCLE, hidden))])
    warning_lamps(root)
    return root


def tongue(part, x, y, width, height):
    """Langue de feu dressée : enveloppe orange et cœur jaune, qui dépasse vers l'avant."""
    part.add(kit.lathe([(0, 0.0), (width, height * 0.22), (width * 0.6, height * 0.56), (0, height)], 6), FLAME, at=(x, y, 0.04),
             material=kit.glow(FLAME))
    core = [(0, 0.0), (width * 0.55, height * 0.16), (width * 0.3, height * 0.38), (0, height * 0.64)]
    part.add(kit.lathe(core, 6), FLAME_CORE, at=(x, y - width * 0.6, 0.05), material=kit.glow(FLAME_CORE))


def fire():
    """Un brûleur central ; les flammes jaillissent sur les neuf cases de la zone."""
    root = kit.node('fire')
    part = kit.Part(ink=INK * 0.7)
    plate(part)
    part.add(kit.cylinder(0.3, 0.05, 12), CONCRETE_DARK, at=(0, 0, 0.075))
    part.add(kit.cylinder(0.2, 0.05, 12), METAL, at=(0, 0, 0.1), material='metal')
    part.add(kit.cylinder(0.11, 0.08, 10, top=0.07), STEEL, at=(0, 0, 0.14), material='metal')
    for i in range(8):
        angle = i * math.pi / 4
        part.add(kit.box(0.11, 0.06, 0.06), STEEL, at=(0.26 * math.cos(angle), 0.26 * math.sin(angle), 0.11),
                 rotate=(0, 0, angle), material='metal')
    kit.node('burner', part, root)

    # Deux groupes qui vacillent à contretemps : les côtés d'un côté, les coins et le centre de l'autre.
    sides, corners = kit.Part(), kit.Part()
    for x, y in ((1, 0), (0, 1), (-1, 0), (0, -1)):
        tongue(sides, x * 0.92, y * 0.92, 0.2, 0.78)
        tongue(sides, x * 0.62 + y * 0.24, y * 0.62 + x * 0.24, 0.11, 0.44)
        tongue(sides, x * 1.18 - y * 0.26, y * 1.18 - x * 0.26, 0.1, 0.38)
    for x, y in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
        tongue(corners, x * 0.95, y * 0.95, 0.17, 0.62)
        tongue(corners, x * 0.56, y * 0.56, 0.11, 0.4)
    tongue(corners, 0, 0, 0.27, 1.15)

    off = (0.02, 0.02, 0.02)
    for name, group, sizes in (('flamesSides', sides, (0.7, 1.12, 0.86, 1.08, 0.82, 1.14, 0.9, 1.0)),
                               ('flamesCorners', corners, (1.05, 0.8, 1.15, 0.85, 1.1, 0.8, 1.08, 0.95))):
        node = kit.node(name, group, root)
        node.scale = off
        keys = [(0, {'scale': off}), (30, {'scale': off})]
        keys += [(34 + i * 5, {'scale': (1, 1, size)}) for i, size in enumerate(sizes)]
        keys += [(75, {'scale': off}), (CYCLE, {'scale': off})]
        kit.animate(node, 'active', keys)
    warning_lamps(root)
    return root


def glue():
    """Toile : quatre projecteurs tendent des filets de gel collant."""
    root = kit.node('glue')
    part = kit.Part(ink=INK * 0.7)
    corners = ((-0.37, -0.37), (0.37, -0.37), (0.37, 0.37), (-0.37, 0.37))
    part.add(kit.cylinder(0.4, 0.016, 14), 0x4E6B1C, at=(0.02, -0.01, 0.008), ink=0)
    for x, y in ((0.17, 0.13), (-0.2, -0.1), (0.05, -0.22)):
        part.add(kit.cylinder(0.17, 0.014, 10), GOO, at=(x, y, 0.016), material=kit.glow(0x4F7A12), ink=0)
    for x, y in corners:
        part.add(kit.box(0.14, 0.14, 0.1, 0.015), CONCRETE, at=(x, y, 0.05))
        part.add(kit.cylinder(0.04, 0.07, 8), METAL, at=(x, y, 0.13), material='metal')
        part.add(kit.box(0.05, 0.05, 0.025), LIME, at=(x, y, 0.175), material=kit.glow(LIME), ink=0)
    web = [(corners[i], corners[(i + 1) % 4]) for i in range(4)] + [(corners[0], corners[2]), (corners[1], corners[3])]
    for (x0, y0), (x1, y1) in web:
        sag = ((x0 + x1) / 2 * 0.8, (y0 + y1) / 2 * 0.8, 0.05)
        kit.trail(part, [(x0, y0, 0.14), sag, (x1, y1, 0.14)], 0.018, GOO, kit.glow(GOO))
    for size in (0.62, 0.36):
        ring = [(x * size, y * size, 0.055) for x, y in (*corners, corners[0])]
        kit.trail(part, ring, 0.013, GOO, kit.glow(GOO))
    kit.node('web', part, root)

    for i, (x, y, radius) in enumerate(((0.16, 0.02, 0.07), (-0.14, 0.16, 0.05), (-0.04, -0.18, 0.06))):
        bubble = kit.Part()
        bubble.add(kit.ball(radius, 1, 0.7), GOO, material=kit.glow(0x79AE20))
        node = kit.node(f'bubble{i}', bubble, root, at=(x, y, 0.025))
        kit.animate(node, 'idle', [(step * 8, {'scale': (s, s, s)}) for step, s in
                                   enumerate([0.55 + 0.45 * (1 + math.sin(2 * math.pi * (k / 8 + i / 3))) / 2 for k in range(9)])])
    return root


def gate():
    """Herse : neuf plots rétractables qui barrent toute la case."""
    root = kit.node('gate')
    part = kit.Part(ink=INK * 0.7)
    plate(part)
    pillars = kit.Part(ink=INK * 0.7)
    for x in (-0.25, 0.0, 0.25):
        for y in (-0.25, 0.0, 0.25):
            part.add(kit.box(0.21, 0.21, 0.01), GROOVE, at=(x, y, 0.053), ink=0)
            pillars.add(kit.box(0.17, 0.17, 0.74, 0.02), CONCRETE_DARK, at=(x, y, 0.37))
            pillars.add(kit.box(0.19, 0.19, 0.07), STEEL, at=(x, y, 0.77), material='metal')
            pillars.add(kit.box(0.09, 0.012, 0.03), RED, at=(x, y - 0.09, 0.62), material=kit.glow(RED), ink=0)
    kit.node('plate', part, root)
    block = kit.node('pillars', pillars, root)
    down, up = (1, 1, 0.09), (1, 1, 1)
    block.scale = down
    kit.animate(block, 'active', [(frame, {'scale': scale}) for frame, scale in
                                  ((0, down), (30, down), (36, (1, 1, 1.06)), (40, up), (68, up), (75, down), (CYCLE, down))])
    warning_lamps(root)
    return root


def blade_h():
    """Lame sur rail : trois cases de course, centrée sur celle du piège (4 s l'aller-retour)."""
    root = kit.node('blade')
    rail = kit.Part(ink=INK * 0.6)
    rail.add(kit.box(2.9, 0.22, 0.025), METAL, at=(0, 0, 0.012), material='metal')
    for y in (-0.09, 0.09):
        rail.add(kit.box(2.9, 0.025, 0.012), LIME, at=(0, y, 0.028), ink=0)
    for x in (-1.45, 1.45):
        rail.add(kit.box(0.1, 0.34, 0.1, 0.015), CONCRETE, at=(x, 0, 0.05))
    kit.node('rail', rail, root)

    part = kit.Part(ink=INK * 0.8)
    part.add(kit.box(0.25, 0.62, 0.13, 0.02), CONCRETE, at=(0, 0, 0.095))
    outline = [(-0.45, 0.14), (0.45, 0.14), (0.45, 0.52), (0.3, 0.7), (-0.3, 0.7), (-0.45, 0.52)]
    part.add(kit.prism(outline, 0.055, axis='x'), STEEL, material='metal')
    part.add(kit.box(0.075, 0.6, 0.035), RED, at=(0, 0, 0.71), material=kit.glow(RED), ink=0)
    for y in (-0.22, 0.22):
        part.add(kit.cylinder(0.07, 0.075, 10), METAL, at=(0, y, 0.38), rotate=(0, math.pi / 2, 0), material='metal')
    carriage = kit.node('carriage', part, root, at=(-1, 0, 0))
    kit.animate(carriage, 'active', [(frame, {'location': (x, 0, 0)}) for frame, x in ((0, -1), (60, 1), (120, -1))], linear=True)
    return root


def blade_v():
    root = blade_h()
    root.rotation_euler = (0, 0, math.pi / 2)
    return root


def mine():
    root = kit.node('mine')
    part = kit.Part(ink=INK * 0.7)
    part.add(kit.cylinder(0.27, 0.06, 14, top=0.22), CONCRETE_DARK, at=(0, 0, 0.03))
    part.add(kit.cylinder(0.19, 0.06, 14), METAL, at=(0, 0, 0.085), material='metal')
    for i in range(3):
        angle = i * 2 * math.pi / 3 + 0.5
        part.add(kit.box(0.14, 0.07, 0.05, 0.01), STEEL, at=(0.27 * math.cos(angle), 0.27 * math.sin(angle), 0.03),
                 rotate=(0, 0, angle), material='metal')
    kit.node('body', part, root)

    top = kit.Part(ink=INK * 0.7)
    top.add(kit.lathe([(0.15, 0.0), (0.13, 0.04), (0.07, 0.07)], 12), STEEL, material='metal')
    cap = kit.node('cap', top, root, at=(0, 0, 0.115))
    kit.animate(cap, 'active', [(frame, {'location': (0, 0, z)}) for frame, z in
                                ((0, 0.115), (30, 0.115), (36, 0.3), (58, 0.3), (72, 0.115), (CYCLE, 0.115))])
    lamp = kit.Part()
    lamp.add(kit.ball(0.05, 1), RED, material=kit.glow(RED))
    light = kit.node('lamp', lamp, cap, at=(0, 0, 0.08))
    kit.animate(light, 'idle', [(frame, {'scale': (s, s, s)}) for frame, s in
                                ((0, 1), (10, 0.45), (20, 1), (25, 1.25), (30, 1))])

    flash = kit.Part()
    flash.add(kit.ball(0.55, 2), ORANGE, material=kit.glow(ORANGE))
    flash.add(kit.ball(0.34, 1), FLAME_CORE, at=(0, -0.3, 0.14), material=kit.glow(FLAME_CORE))
    blast = kit.node('blast', flash, root, at=(0, 0, 0.09))
    none = (0.02, 0.02, 0.02)
    blast.scale = none
    kit.animate(blast, 'active', [(frame, {'scale': scale}) for frame, scale in
                                  ((0, none), (35, none), (39, (1, 1, 0.7)), (43, (1.4, 1.4, 0.9)), (50, none), (CYCLE, none))])
    return root


def barricade_broken():
    root = kit.node('barricadeBroken')
    part = kit.Part(ink=INK)
    part.add(kit.box(0.46, 0.36, 0.22, 0.012), CONCRETE, at=(-0.24, 0, 0.11), rotate=(0, 0, 0.06))
    part.add(kit.box(0.36, 0.36, 0.2, 0.012), CONCRETE, at=(0.22, 0.01, 0.12), rotate=(0.05, 0.22, -0.1))
    part.add(kit.box(0.3, 0.34, 0.16, 0.012), CONCRETE_DARK, at=(-0.2, -0.01, 0.3), rotate=(0, -0.16, -0.08))
    rng = random.Random(12)
    for i in range(7):
        size = rng.uniform(0.06, 0.13)
        chunk = kit.jitter(kit.box(size, size, size * 0.8), size * 0.18, i)
        part.add(chunk, CONCRETE if i % 2 else CONCRETE_DARK, at=(rng.uniform(-0.42, 0.42), rng.uniform(-0.36, -0.2), size * 0.35),
                 rotate=(0, 0, rng.uniform(0, 3)))
    for x, lean, height in ((-0.34, -0.5, 0.45), (0.02, 0.9, 0.4), (0.34, 0.45, 0.5)):
        part.add(kit.cylinder(0.02, height, 6), 0x7A4A36, at=(x, 0.04, height / 2 * math.cos(lean)), rotate=(0, lean, 0), material='metal')
    part.add(kit.box(0.18, 0.012, 0.05), LIME, at=(-0.26, -0.186, 0.12), rotate=(0, 0, 0.06), ink=0)
    kit.node('rubble', part, root)
    return root


def entrance():
    part = kit.Part()
    part.add(kit.box(0.985, 0.985, 0.1, 0.008), CONCRETE_DARK, at=(0, 0, -0.05))
    for sign in (-1, 1):
        part.add(kit.box(0.76, 0.035, 0.008), LIME, at=(0, sign * 0.37, 0.001), material=kit.glow(0x8FA82E))
        part.add(kit.box(0.035, 0.76, 0.008), LIME, at=(sign * 0.37, 0, 0.001), material=kit.glow(0x8FA82E))
    for y in (-0.2, 0.0, 0.2):
        for sign in (-1, 1):
            part.add(kit.box(0.2, 0.05, 0.008), CYAN, at=(sign * 0.08, y, 0.001), rotate=(0, 0, -sign * 0.65), material=kit.glow(0x1F8F84))
    return kit.node('entrance', part)
