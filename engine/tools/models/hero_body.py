"""Ce que les trois héros partagent : anatomie, visage, coiffure de base et mouvements du corps."""

from dataclasses import dataclass

import bmesh

import kit
from rig import D, E, L, R

WHITE = 0xF4F1EC
BLACK = 0x17141A
LASH = 0x2A2026


@dataclass
class Look:
    skin: int
    hair: int
    eyes: int
    top: int
    pants: int
    boots: int
    gloves: int
    # Carrure et ampleur du pantalon.
    chest: float = 0.128
    waist: float = 0.072
    hips: float = 0.102
    thigh: float = 0.062
    shin: float = 0.044


def body(c, look):
    c.add('chest', kit.lathe([(look.waist, 0.73), (look.chest * 0.82, 0.79), (look.chest, 0.85), (look.chest * 0.82, 0.89), (0.04, 0.915)], 14),
          look.top, scale=(1, 0.68, 1), smooth=True)
    c.add('spine', kit.lathe([(look.hips * 0.83, 0.62), (look.waist, 0.68), (look.waist * 1.14, 0.75)], 14), look.top, scale=(1, 0.7, 1), smooth=True)
    c.add('hips', kit.lathe([(look.hips * 0.66, 0.52), (look.hips, 0.56), (look.hips * 0.96, 0.6), (look.hips * 0.83, 0.635)], 14),
          look.pants, scale=(1, 0.74, 1), smooth=True)
    c.limb('chest', (0, 0, 0.89), (0, 0, 0.945), 0.036, 0.033, look.skin)

    for side, s in (('R', R), ('L', L)):
        c.add('chest', kit.ball(0.048, 2), look.top, at=(s * 0.135, 0, 0.858), smooth=True)
        c.limb(f'arm{side}', (s * 0.145, 0, 0.855), (s * 0.19, 0, 0.69), 0.041, 0.031, look.skin)
        c.limb(f'forearm{side}', (s * 0.19, 0, 0.69), (s * 0.215, 0, 0.535), 0.034, 0.025, look.skin)
        # Main : paume, doigts repliés et pouce.
        c.add(f'hand{side}', kit.box(0.046, 0.05, 0.062, 0.014), look.gloves, at=(s * 0.219, 0, 0.497), smooth=True)
        c.add(f'hand{side}', kit.box(0.044, 0.03, 0.036, 0.01), look.skin, at=(s * 0.22, -0.026, 0.472), smooth=True)
        c.add(f'hand{side}', kit.box(0.018, 0.022, 0.038, 0.007), look.skin, at=(s * 0.192, -0.028, 0.5), smooth=True)

        c.limb(f'thigh{side}', (s * 0.072, 0, 0.56), (s * 0.08, 0, 0.31), look.thigh, look.thigh * 0.74, look.pants)
        c.limb(f'shin{side}', (s * 0.08, 0, 0.31), (s * 0.086, 0, 0.11), look.shin, look.shin * 0.82, look.pants)
        c.add(f'shin{side}', kit.lathe([(0.042, 0.07), (0.052, 0.1), (0.047, 0.2), (0.055, 0.215)], 12), look.boots, at=(s * 0.085, 0, 0))
        c.add(f'foot{side}', kit.box(0.082, 0.155, 0.062, 0.024, 2), look.boots, at=(s * 0.086, -0.032, 0.041), smooth=True)
        c.add(f'foot{side}', kit.box(0.086, 0.162, 0.018), BLACK, at=(s * 0.086, -0.032, 0.01), ink=0)


def face(c, look):
    """Traits à la bande dessinée : grands yeux, cils marqués, nez et bouche discrets."""
    c.add('head', kit.ball(0.105, 3), look.skin, at=(0, 0, 1.022), scale=(0.94, 0.95, 1.05), smooth=True)
    c.add('head', kit.lathe([(0, 0.915), (0.038, 0.928), (0.074, 0.962), (0.088, 1.0)], 12), look.skin, at=(0, -0.012, 0),
          scale=(1, 0.86, 1), smooth=True)
    flat = (1.5708, 0, 0)
    for s in (R, L):
        x = s * 0.038
        c.add('head', kit.disc(0.024, 12), WHITE, at=(x, -0.1025, 1.012), rotate=flat, ink=0)
        c.add('head', kit.disc(0.0155, 10), look.eyes, at=(x - s * 0.002, -0.104, 1.01), rotate=flat, ink=0)
        c.add('head', kit.disc(0.0075, 8), BLACK, at=(x - s * 0.002, -0.105, 1.01), rotate=flat, ink=0)
        c.add('head', kit.disc(0.0038, 6), WHITE, at=(x + 0.005, -0.106, 1.017), rotate=flat, ink=0)
        c.add('head', kit.box(0.054, 0.008, 0.011), LASH, at=(x, -0.106, 1.028), rotate=(0, -s * 0.16, 0), ink=0)
        c.add('head', kit.box(0.05, 0.008, 0.009), kit.shade(look.hair, 0.6), at=(x, -0.1, 1.055), rotate=(0, -s * 0.24, 0), ink=0)
        c.add('head', kit.ball(0.022, 1), look.skin, at=(s * 0.1, 0.008, 1.005), scale=(0.55, 0.7, 1))
    c.spike('head', (0, -0.098, 0.995), (0, -0.118, 0.975), 0.01, kit.shade(look.skin, 0.93), ink=0)
    c.add('head', kit.box(0.032, 0.006, 0.006), 0x9A4A46, at=(0.004, -0.0975, 0.956), rotate=(0, -0.14, 0), ink=0)


def hair_cap(c, color, radius=0.114):
    """Calotte qui dégage le visage : le reste de la coiffure s'y accroche."""
    bm = kit.ball(radius, 3)
    # Devant, elle s'arrête au front ; sur les côtés au-dessus des oreilles ; derrière, elle descend jusqu'à la nuque.
    hidden = [v for v in bm.verts if (v.co.y < -0.03 and v.co.z < 0.045) or (v.co.y < 0.035 and v.co.z < -0.02) or v.co.z < -0.09]
    bmesh.ops.delete(bm, geom=hidden, context='VERTS')
    c.add('head', bm, color, at=(0, 0.01, 1.036), scale=(0.98, 1, 1.0), smooth=True)


def locks(c, bone, color, strands, radius=0.03):
    for base, tip in strands:
        c.spike(bone, base, tip, radius, color)


# --- Mouvements communs -------------------------------------------------------

def run_keys(arms=True, lean=13):
    """Foulée de 20 images. `arms` : les bras balancent (sinon la posture les garde en place)."""
    def step(front, back, sign):
        return {
            f'thigh{front}': E(-42), f'shin{front}': E(18), f'thigh{back}': E(32), f'shin{back}': E(66),
            f'foot{front}': E(-8), f'foot{back}': E(24),
        }

    def passing(stand, swing):
        return {f'thigh{stand}': E(-2), f'shin{stand}': E(12), f'thigh{swing}': E(-14), f'shin{swing}': E(92), f'foot{swing}': E(20)}

    poses = [step('R', 'L', 1), passing('R', 'L'), step('L', 'R', -1), passing('L', 'R'), step('R', 'L', 1)]
    swings = (1, 0, -1, 0, 1)
    keys = []
    for i, (pose, swing) in enumerate(zip(poses, swings)):
        pose = dict(pose)
        pose.update({'spine': E(lean, 0, 5 * swing), 'chest': E(2, 0, 6 * swing), 'head': E(-lean * 0.6, 0, -8 * swing)})
        pose['hips@'] = (0, 0, -0.022 if swing else 0.02)
        if arms:
            pose.update({'armR': E(36 * swing, 8), 'armL': E(-36 * swing, -8),
                         'forearmR': E(-62), 'forearmL': E(-62)})
        keys.append((i * 5, pose))
    return keys


def idle_keys(extra=None):
    """Respiration de 60 images."""
    breathe = {'spine': E(2.5), 'chest': E(-1.5), 'head': E(-2), 'hips@': (0, 0, -0.008)}
    breathe.update(extra or {})
    return [(0, {}), (30, breathe), (60, {})]


def hurt_keys():
    hit = {
        'spine': E(-16, 0, 8), 'chest': E(-10), 'head': E(-20, 0, -12), 'hips@': (0, 0.045, -0.02),
        'armR': E(30, 42), 'armL': E(24, -46), 'thighL': E(-20), 'shinL': E(34),
    }
    return [(0, {}), (4, hit), (8, {**hit, 'spine': E(-10, 0, 5), 'head': E(-10)}), (16, {})]


def death_keys():
    """Il vacille, les genoux lâchent, puis il tombe sur le dos et y reste."""
    stagger = {'spine': E(-14), 'head': E(-22), 'hips@': (0, 0.02, -0.04), 'thighL': E(-24), 'shinL': E(46),
               'armR': E(-20, 40), 'armL': E(-30, -46)}
    knees = {'spine': E(14), 'head': E(18), 'hips@': (0, 0, -0.24), 'thighR': E(-20), 'shinR': E(108), 'thighL': E(-58), 'shinL': E(104),
             'armR': E(10, 26), 'armL': E(14, -28)}
    lying = {'hips': E(-90), 'hips@': (0, 0.12, -0.47), 'spine': E(0), 'chest': E(0), 'head': E(-6, 0, 18),
             'armR': D(-1, 0.25, -0.02), 'forearmR': D(-0.9, -0.35, 0), 'armL': D(1, 0.1, -0.02), 'forearmL': D(0.8, 0.5, 0),
             'thighR': D(-0.14, -1, 0.02), 'shinR': D(-0.1, -1, -0.04), 'thighL': D(0.2, -0.8, 0.5), 'shinL': D(0.05, -0.6, -0.55)}
    bounce = {**lying, 'hips@': (0, 0.14, -0.43)}
    return [(0, {}), (10, stagger), (22, knees), (32, {**lying, 'hips@': (0, 0.12, -0.49)}), (38, bounce), (44, lying), (80, lying)]
