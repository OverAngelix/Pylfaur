"""Mage : corps de base féminin ; l'énergie se forme dans sa main droite."""

import math

import kit
from anatomy import WOMAN, character, curl
from mathutils import Vector
from moves import death, feet, hurt, idle, run, stance
from rig import D, E, IK, clip

ENERGY = 0xC08BFF
CORE = 0xF0DCFF


def orb(c):
    """Sphère d'énergie au creux de la main : elle grandit pendant une incantation."""
    grip = c.grips['R']
    centre = grip + Vector((0.026, 0, -0.006))
    c.joint('orb', 'handR', centre, centre + Vector((0, 0, 0.08)))
    c.add('orb', kit.ball(0.03, 3), ENERGY, at=tuple(centre), material=kit.glow(ENERGY), smooth=True)
    c.add('orb', kit.ball(0.018, 2), CORE, at=tuple(centre + Vector((0.016, -0.012, 0.012))), material=kit.glow(CORE))
    for turn in (0.0, 1.05, 2.1):
        c.add('orb', kit.lathe([(0.043, -0.0012), (0.046, 0.0), (0.043, 0.0012)], 24), CORE, at=tuple(centre), rotate=(turn, turn * 0.8, 0),
              material=kit.glow(CORE))


def animations(c, rig):
    base = stance({
        'armR': D(-0.3, 0.02, -0.95), 'forearmR': D(-0.18, -0.62, -0.76), **curl('R', 0.25), 'scale:orb': 0.001,
    })
    play = lambda name, keys, **options: clip(c, rig, name, keys, base, **options)

    play('idle', idle(base, {'forearmR': D(-0.18, -0.68, -0.71), **curl('R', 0.1), 'scale:orb': 0.42}))

    def flowing(phase):
        swing = math.cos(2 * math.pi * phase)
        return {'armR': E(20 + 30 * swing, -16), 'forearmR': E(-56 + 20 * swing), 'armL': E(20 - 30 * swing, 16),
                'forearmL': E(-56 - 20 * swing), **curl('R', 0.3), **curl('L', 0.3)}

    play('run', run(lean=13, extra=flowing), linear=True)

    stepped = feet(right=(-0.1, 0.13), left=(0.085, -0.15), yaw_right=-40, yaw_left=0)
    # Trait d'énergie : la main s'arme près de la hanche, puis la paume part.
    ready = {**stepped, 'hips@': (0, 0.04, -0.06), 'hips': E(0, 0, -18), 'spine': E(-2, 0, -14), 'chest': E(-6, 0, -16),
             'head': E(2, 0, 36), 'armR': D(-0.55, 0.75, -0.36), 'forearmR': D(-0.1, -0.7, 0.7), 'scale:orb': 1.0, **curl('R', 0.2),
             'armL': D(0.25, -0.85, -0.45), 'forearmL': D(-0.35, -0.9, 0.1), **curl('L', 0.1)}
    cast = {**stepped, 'hips@': (0, -0.055, -0.08), 'hips': E(6, 0, 14), 'spine': E(10, 0, 12), 'chest': E(4, 0, 14), 'head': E(-8, 0, -30),
            'clavicleR': E(0, 10), 'armR': D(-0.1, -0.99, -0.05), 'forearmR': D(0.06, -0.99, 0.08), 'handR': E(-40), 'scale:orb': 1.25,
            **curl('R', 0.0), 'armL': D(0.62, 0.6, -0.5), 'forearmL': D(0.55, 0.8, -0.22)}
    released = {**cast, 'scale:orb': 0.001, 'forearmR': D(0.02, -0.9, 0.43), 'spine': E(2, 0, 10)}
    play('attack', [(0, {}), (10, ready), (13, ready), (17, cast), (19, released), (27, released), (40, {})])

    # Boule de feu : les deux mains la façonnent sur le côté, elle enfle, puis part.
    low = feet(right=(-0.12, 0.13), left=(0.1, -0.12), yaw_right=-46, yaw_left=6)
    gather = {**low, 'hips@': (0, 0.045, -0.11), 'hips': E(0, 0, -22), 'spine': E(4, 0, -20), 'chest': E(-2, 0, -20), 'head': E(2, 0, 50),
              'ik:handR': IK(-0.2, 0.09, 0.84, pole=(-1, 0.7, -0.2)), 'ik:handL': IK(-0.13, -0.09, 0.9, pole=(1, -0.2, -0.7)),
              'scale:orb': 1.1, **curl('R', 0.15), **curl('L', 0.15)}
    swell = {**gather, 'scale:orb': 2.7, 'hips@': (0, 0.06, -0.13), 'chest': E(-4, 0, -25)}
    hurl = {**feet(right=(-0.12, 0.17), left=(0.1, -0.22), yaw_right=-50, yaw_left=0), 'hips@': (0, -0.085, -0.11), 'hips': E(10, 0, 8),
            'spine': E(16, 0, 8), 'chest': E(8, 0, 10), 'head': E(-20, 0, -20), 'ik:handR': IK(-0.05, -0.43, 0.9, pole=(-1, 0.3, -0.4)),
            'ik:handL': IK(0.05, -0.41, 0.88, pole=(1, 0.3, -0.4)), 'handR': E(-50), 'handL': E(-50), 'scale:orb': 2.7,
            **curl('R', 0.0), **curl('L', 0.0)}
    gone = {**hurl, 'scale:orb': 0.001, 'spine': E(8, 0, 6), 'hips@': (0, -0.06, -0.09)}
    play('skill1', [(0, {}), (12, gather), (24, swell), (28, {**swell, 'chest': E(-7, 0, -27)}), (33, hurl), (35, gone), (44, gone), (60, {})])

    # Éclair : elle se ramasse, disparaît en vrillant, resurgit bras ouverts.
    fold = {**feet(right=(-0.08, 0.03), left=(0.08, -0.03), yaw_right=-6, yaw_left=6), 'hips@': (0, 0.02, -0.25), 'spine': E(28),
            'chest': E(16), 'neck': E(10), 'head': E(12), 'armR': D(0.42, -0.85, -0.32), 'forearmR': D(0.78, -0.2, 0.6),
            'armL': D(-0.42, -0.85, -0.32), 'forearmL': D(-0.78, -0.2, 0.6), 'scale:orb': 1.0, **curl('R', 0.5), **curl('L', 0.5)}
    arrive = {**feet(right=(-0.13, 0.05), left=(0.12, -0.05), yaw_right=-30, yaw_left=25), 'hips@': (0, 0, -0.07), 'chest': E(-12),
              'head': E(-10), 'armR': D(-0.86, -0.22, 0.45), 'forearmR': D(-0.8, -0.3, 0.52), 'armL': D(0.86, -0.22, 0.45),
              'forearmL': D(0.8, -0.3, 0.52), 'scale:orb': 1.3, **curl('R', 0.0), **curl('L', 0.0)}
    play('skill2', [(0, {}), (9, fold), (12, {**fold, 'hips@': (0, 0.02, -0.28)}), (17, {**fold, 'root*': 0.03, 'root': E(0, 0, 220)}),
                    (22, {**fold, 'root*': 0.03, 'root': E(0, 0, 320)}), (28, {**arrive, 'root*': 1.1, 'root': E(0, 0, 360)}),
                    (32, {**arrive, 'root': E(0, 0, 360)}), (42, {**arrive, 'root': E(0, 0, 360)}), (58, {'root': E(0, 0, 360)})])

    # Barrière : les avant-bras se croisent, puis s'ouvrent en repoussant.
    cross = {**low, 'hips@': (0, 0.02, -0.11), 'spine': E(14), 'chest': E(8), 'head': E(14), 'armR': D(0.22, -0.86, -0.46),
             'forearmR': D(0.78, -0.2, 0.6), 'armL': D(-0.22, -0.86, -0.46), 'forearmL': D(-0.78, -0.24, 0.58), 'scale:orb': 1.0,
             **curl('R', 0.9), **curl('L', 0.9)}
    ward = {**low, 'hips@': (0, -0.01, -0.06), 'spine': E(-4), 'chest': E(-12), 'head': E(-10), 'clavicleR': E(0, 8), 'clavicleL': E(0, -8),
            'armR': D(-0.82, -0.45, 0.02), 'forearmR': D(-0.5, -0.62, 0.6), 'armL': D(0.82, -0.45, 0.02), 'forearmL': D(0.5, -0.62, 0.6),
            'handR': E(-30), 'handL': E(-30), 'scale:orb': 1.6, **curl('R', 0.0), **curl('L', 0.0)}
    play('skill3', [(0, {}), (10, cross), (17, {**cross, 'hips@': (0, 0.03, -0.14)}), (22, ward), (40, {**ward, 'chest': E(-16), 'scale:orb': 1.9}),
                    (46, ward), (62, {})])

    play('hurt', hurt())
    play('death', death(), floor=True, rolling=range(28, 50))

    triumph = {'armR': D(-0.36, -0.42, 0.83), 'forearmR': D(0.1, -0.16, 0.98), 'handR': E(-10), **curl('R', 0.1), 'clavicleR': E(0, 14),
               'ik:handL': IK(0.115, -0.015, 0.71, pole=(1, 0.3, 0)), **curl('L', 0.9), 'chest': E(-6, 0, -10), 'head': E(-8, 4, 14),
               'scale:orb': 1.7, **feet(right=(-0.085, 0.04), left=(0.11, -0.09), yaw_right=-10, yaw_left=32)}
    dip = {'hips@': (0, 0, -0.08), 'head': E(12), 'forearmR': D(-0.2, -0.8, -0.55), 'scale:orb': 0.7}
    play('victory', [(0, {}), (12, dip), (22, triumph), (44, {**triumph, 'head': E(-4, -4, 4), 'scale:orb': 2.2}), (68, triumph), (90, {})])


def build():
    c = character(WOMAN)
    orb(c)
    animations(c, c.build('mage'))
