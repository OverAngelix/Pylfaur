"""Mouvements que les trois héros partagent : posture, respiration, course, coup reçu, chute.

Les pieds sont placés au sol (cinématique inverse) : ils ne glissent pas et les genoux plient d'eux-mêmes.
"""

import math

from mathutils import Vector

from anatomy import curl
from rig import D, E, IK

ANKLE = 0.065


def feet(right=(-0.092, 0.02), left=(0.09, -0.028), yaw_right=-14, yaw_left=10):
    """Cibles des chevilles et ouverture des pieds."""
    return {
        'ik:footR': IK(right[0], right[1], ANKLE), 'footR': E(0, 0, yaw_right),
        'ik:footL': IK(left[0], left[1], ANKLE), 'footL': E(0, 0, yaw_left),
    }


def stance(extra):
    """Posture d'attente : poids sur une jambe, bras détendus, doigts relâchés."""
    pose = {
        'hips': E(0, 3, -4), 'hips@': (0.01, 0, -0.012), 'spine': E(1, -2, 2), 'chest': E(-2, -2, 3), 'neck': E(2),
        'head': E(1, 1, -2), 'armR': E(0, -10), 'armL': E(0, 10), 'forearmR': E(-14), 'forearmL': E(-14),
        **feet(), **curl('R', 0.3), **curl('L', 0.3),
    }
    pose.update(extra)
    return pose


def idle(base, variation=None):
    """Respiration et léger transfert de poids, 90 images."""
    breathe = {
        'spine': E(2.5, -2, 2), 'chest': E(-4.5, -2, 3), 'neck': E(3), 'head': E(-1, 1, 3), 'hips@': (0.014, 0, -0.018),
        'clavicleR': E(0, 3), 'clavicleL': E(0, -3),
    }
    settle = {'hips': E(0, 2, -3), 'head': E(2, 0, -5), 'hips@': (0.006, 0, -0.01)}
    breathe.update(variation or {})
    return [(0, {}), (34, breathe), (62, settle), (90, {})]


def _foot(phase, side):
    """Trajet d'une cheville sur une foulée : appui qui recule, puis retour en l'air, talon relevé."""
    x = 0.07 * (-1 if side == 'R' else 1)
    path = [(0.0, -0.17, 0.0, -10), (0.14, -0.04, 0.0, 0), (0.3, 0.09, 0.0, 14), (0.42, 0.17, 0.03, 45), (0.56, 0.2, 0.17, 80),
            (0.7, 0.04, 0.21, 45), (0.84, -0.15, 0.13, 0), (1.0, -0.17, 0.0, -10)]
    for (p0, y0, z0, r0), (p1, y1, z1, r1) in zip(path, path[1:]):
        if p0 <= phase <= p1:
            t = (phase - p0) / (p1 - p0)
            return IK(x, y0 + (y1 - y0) * t, ANKLE + z0 + (z1 - z0) * t), E(r0 + (r1 - r0) * t)
    raise ValueError(phase)


def run(lean=12, arms=True, extra=None):
    """Foulée complète en 22 images. `extra(phase)` ajoute ce qui est propre au héros."""
    keys = []
    steps = 11
    for i in range(steps + 1):
        phase = (i % steps) / steps
        swing = math.cos(2 * math.pi * phase)
        right, right_turn = _foot(phase, 'R')
        left, left_turn = _foot((phase + 0.5) % 1.0, 'L')
        lift = math.sin(4 * math.pi * (phase - 0.08))
        pose = {
            'ik:footR': right, 'footR': right_turn, 'ik:footL': left, 'footL': left_turn,
            'hips@': (0, -0.01, -0.035 + 0.028 * lift), 'hips': E(lean * 0.4, 0, 9 * swing), 'spine': E(lean * 0.6, 0, -6 * swing),
            'chest': E(lean * 0.3, 0, -11 * swing), 'neck': E(-lean * 0.4, 0, 3 * swing), 'head': E(-lean * 0.55, 0, 5 * swing),
        }
        if arms:
            # Le bras part en arrière quand la jambe du même côté est devant.
            pose.update({
                'armR': E(8 + 44 * swing, -6), 'forearmR': E(-70 + 26 * swing), 'armL': E(8 - 44 * swing, 6),
                'forearmL': E(-70 - 26 * swing), **curl('R', 0.55), **curl('L', 0.55),
            })
        if extra:
            pose.update(extra(phase))
        keys.append((i * 2, pose))
    return keys


def hurt():
    hit = {
        'hips@': (0, 0.05, -0.04), 'hips': E(-6, 0, 8), 'spine': E(-13, 0, 10), 'chest': E(-12, 4, 8), 'neck': E(-10),
        'head': E(-18, -8, -14), 'armR': E(24, -38), 'armL': E(30, 46), 'forearmR': E(-50), 'forearmL': E(-70),
        'clavicleL': E(0, -12), **feet(right=(-0.1, 0.1), left=(0.09, -0.03)), **curl('L', 0),
    }
    recover = {'hips@': (0, 0.02, -0.03), 'spine': E(7, 0, 3), 'head': E(9, 0, -3), **feet(right=(-0.1, 0.1), left=(0.09, -0.03))}
    return [(0, {}), (3, hit), (7, {**hit, 'head': E(-10, -4, -8)}), (13, recover), (22, {})]


def death(extra_lying=None):
    """Touché, il vacille, tombe à genoux, puis bascule sur le dos."""
    stagger = {
        'hips@': (0, 0.05, -0.05), 'spine': E(-12, 0, 10), 'chest': E(-10, 0, 6), 'head': E(-22, 0, 14), 'armR': E(-10, -40),
        'armL': E(-34, 48), 'forearmL': E(-40), **feet(right=(-0.11, 0.12), left=(0.09, -0.05)), **curl('L', 0),
    }
    knees = {
        'hips@': (0, 0.01, -0.375), 'hips': E(6), 'spine': E(16), 'chest': E(10), 'neck': E(12), 'head': E(24, 6),
        'armR': E(8, -18), 'armL': E(6, 20), 'forearmR': E(-22), 'forearmL': E(-18),
        'ik:footR': IK(-0.1, 0.2, ANKLE, pole=(0, -1, -0.4)), 'ik:footL': IK(0.09, 0.14, ANKLE, pole=(0, -1, -0.4)),
        'footR': E(70), 'footL': E(70), **curl('L', 0.1),
    }
    lying = {
        'ik:footR': None, 'ik:footL': None, 'hips': E(-92), 'hips@': (0, 0.14, -0.55), 'spine': E(1), 'chest': E(-2),
        'neck': E(2), 'head': E(-4, 0, 24), 'clavicleL': E(0, -6),
        'armR': D(-0.92, 0.38, -0.03), 'forearmR': D(-0.75, -0.66, 0), 'armL': D(0.96, 0.27, -0.03), 'forearmL': D(0.55, 0.83, 0),
        'thighR': D(-0.16, -0.99, 0.01), 'shinR': D(-0.1, -0.99, -0.03), 'thighL': D(0.22, -0.82, 0.52), 'shinL': D(0.06, -0.66, -0.75),
        'footR': E(-10, 0, -30), 'footL': E(60), **curl('L', 0.15),
    }
    lying.update(extra_lying or {})
    slump = {**lying, 'hips@': (0, 0.14, -0.575), 'head': E(2, 0, 30)}
    bounce = {**lying, 'hips@': (0, 0.15, -0.53), 'head': E(-10, 0, 20)}
    return [(0, {}), (9, stagger), (16, {**stagger, 'spine': E(-4), 'head': E(6)}), (30, knees), (36, {**knees, 'spine': E(8), 'head': E(30, 10)}),
            (50, slump), (56, bounce), (64, lying), (100, lying)]
