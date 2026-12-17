"""Sentinelle : le petit allié de l'Éveil des sentinelles (épéiste), dans le style E.

Une stèle de béton qui marche sur deux piliers, sans visage (un seul trait doré pour regard), et frappe d'une lame d'acier. Le doré est la couleur du divin ; le halo, un anneau d'acier tenu par deux potences, ne flotte pas. Environ 0,7 case de haut.
Clips : idle, move (cycle de marche) et attack (un coup de lame).
"""

import math

import kit
from style_e import CONCRETE, CONCRETE_DARK, GROOVE, INK, METAL, STEEL

GOLD = 0xFFD86A
HIP = 0.25
SHOULDER = 0.45
HALO_AT = (0, 0.17, 0.5)
HALO_RADIUS = 0.2


def leg(root, name, side):
    part = kit.Part(ink=INK * 0.7)
    part.add(kit.box(0.12, 0.13, 0.17, 0.008), CONCRETE_DARK, at=(0, 0, -0.095))
    part.add(kit.box(0.15, 0.21, 0.05, 0.008), STEEL, at=(0, -0.025, -0.225), material='metal')
    part.add(kit.box(0.113, 0.012, 0.02), GOLD, at=(0, -0.062, -0.05), material=kit.glow(GOLD), ink=0)
    return kit.node(name, part, root, at=(side * 0.09, 0, HIP))


def arm(parent, name, side, blade):
    part = kit.Part(ink=INK * 0.7)
    part.add(kit.box(0.085, 0.1, 0.19, 0.008), METAL, at=(0, 0, -0.11), material='metal')
    part.add(kit.box(0.115, 0.115, 0.1, 0.008), CONCRETE, at=(0, 0, -0.235))
    if blade:
        part.add(kit.box(0.032, 0.36, 0.05, 0.004), STEEL, at=(0, -0.23, -0.235), material='metal')
        part.add(kit.box(0.012, 0.34, 0.012), GOLD, at=(0, -0.24, -0.21), material=kit.glow(GOLD), ink=0)
    return kit.node(name, part, parent, at=(side * 0.2, 0, SHOULDER))


def halo(parent):
    """Octogone d'acier à liseré doré, tenu par une potence au dos."""
    ring = kit.Part()
    points = [(HALO_RADIUS * math.cos(math.pi / 8 + i * math.pi / 4), 0, HALO_RADIUS * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    for i, start in enumerate(points):
        end = points[(i + 1) % 8]
        kit.strut(ring, start, end, 0.032, STEEL, 'metal')
        kit.strut(ring, (start[0], start[1] - 0.012, start[2]), (end[0], end[1] - 0.012, end[2]), 0.014, GOLD, kit.glow(GOLD))
    return kit.node('halo', ring, parent, at=HALO_AT)


def build():
    root = kit.node('sentinel')
    leg_left = leg(root, 'legL', -1)
    leg_right = leg(root, 'legR', 1)

    body_part = kit.Part(ink=INK)
    # Une stèle chanfreinée : le corps est le visage, un seul trait doré en guise de regard.
    stele = [(-0.145, 0.2), (0.145, 0.2), (0.125, 0.55), (0.075, 0.67), (-0.075, 0.67), (-0.125, 0.55)]
    body_part.add(kit.prism(stele, 0.25), CONCRETE)
    body_part.add(kit.box(0.31, 0.27, 0.05, 0.008), CONCRETE_DARK, at=(0, 0, 0.215))
    body_part.add(kit.box(0.17, 0.03, 0.075, 0.006), METAL, at=(0, -0.13, 0.55), material='metal')
    body_part.add(kit.box(0.125, 0.014, 0.024), GOLD, at=(0, -0.146, 0.55), material=kit.glow(GOLD), ink=0)
    body_part.add(kit.box(0.2, 0.028, 0.14, 0.006), METAL, at=(0, -0.13, 0.36), material='metal')
    body_part.add(kit.box(0.075, 0.02, 0.075), GOLD, at=(0, -0.146, 0.36), rotate=(0, math.pi / 4, 0), material=kit.glow(GOLD), ink=0)
    for x in (-0.07, 0.07):
        body_part.add(kit.disc(0.014), GROOVE, at=(x, -0.146, 0.285), rotate=(math.pi / 2, 0, 0), ink=0)
    for z in (0.28, 0.46):
        body_part.add(kit.box(0.3, 0.255, 0.012), GROOVE, at=(0, 0, z), ink=0)
    for x in (-0.06, 0.06):
        kit.strut(body_part, (x, 0.12, 0.4), (x * 1.3, 0.16, 0.5), 0.03, STEEL, 'metal')
    body = kit.node('body', body_part, root)
    halo(body)
    arm_left = arm(body, 'armL', -1, False)
    arm_right = arm(body, 'armR', 1, True)

    rest_leg = {'rotation_euler': (0, 0, 0)}
    rest_body = {'location': (0, 0, 0), 'rotation_euler': (0, 0, 0)}

    # Immobile : il respire à peine.
    kit.animate(body, 'idle', [(0, rest_body), (30, {'location': (0, 0, 0.012), 'rotation_euler': (0, 0, 0)}), (60, rest_body)])
    for obj in (leg_left, leg_right):
        kit.animate(obj, 'idle', [(0, rest_leg), (60, rest_leg)])
    kit.animate(arm_left, 'idle', [(0, {'rotation_euler': (0, 0, 0)}), (30, {'rotation_euler': (0.04, 0, 0)}), (60, {'rotation_euler': (0, 0, 0)})])
    kit.animate(arm_right, 'idle', [(0, {'rotation_euler': (-0.15, 0, 0)}), (30, {'rotation_euler': (-0.2, 0, 0)}), (60, {'rotation_euler': (-0.15, 0, 0)})])

    # Marche lourde : jambes en opposition, le buste tangue.
    swing = 0.55
    kit.animate(leg_left, 'move', [(0, {'rotation_euler': (swing, 0, 0)}), (12, {'rotation_euler': (-swing, 0, 0)}), (24, {'rotation_euler': (swing, 0, 0)})])
    kit.animate(leg_right, 'move', [(0, {'rotation_euler': (-swing, 0, 0)}), (12, {'rotation_euler': (swing, 0, 0)}), (24, {'rotation_euler': (-swing, 0, 0)})])
    kit.animate(body, 'move', [(0, {'location': (0, 0, 0), 'rotation_euler': (-0.06, 0, 0.07)}), (6, {'location': (0, 0, 0.025), 'rotation_euler': (-0.06, 0, 0)}),
                               (12, {'location': (0, 0, 0), 'rotation_euler': (-0.06, 0, -0.07)}), (18, {'location': (0, 0, 0.025), 'rotation_euler': (-0.06, 0, 0)}),
                               (24, {'location': (0, 0, 0), 'rotation_euler': (-0.06, 0, 0.07)})])
    kit.animate(arm_left, 'move', [(0, {'rotation_euler': (-0.4, 0, 0)}), (12, {'rotation_euler': (0.4, 0, 0)}), (24, {'rotation_euler': (-0.4, 0, 0)})])
    kit.animate(arm_right, 'move', [(0, {'rotation_euler': (-0.7, 0, 0)}), (12, {'rotation_euler': (-0.3, 0, 0)}), (24, {'rotation_euler': (-0.7, 0, 0)})])

    # Coup de lame : recul du bras, balayage, retour.
    for obj in (leg_left, leg_right):
        kit.animate(obj, 'attack', [(0, rest_leg), (14, rest_leg)])
    kit.animate(body, 'attack', [(0, rest_body), (4, {'location': (0, 0, 0), 'rotation_euler': (0.05, 0, 0.35)}),
                                 (7, {'location': (0, -0.03, 0), 'rotation_euler': (-0.08, 0, -0.4)}), (14, rest_body)])
    kit.animate(arm_left, 'attack', [(0, {'rotation_euler': (0, 0, 0)}), (7, {'rotation_euler': (0.3, 0, 0)}), (14, {'rotation_euler': (0, 0, 0)})])
    kit.animate(arm_right, 'attack', [(0, {'rotation_euler': (-0.15, 0, 0)}), (4, {'rotation_euler': (1.3, 0, 0)}),
                                      (7, {'rotation_euler': (-1.9, 0, 0)}), (14, {'rotation_euler': (-0.15, 0, 0)})])
    return root
