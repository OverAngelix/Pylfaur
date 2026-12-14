"""Corps de base : un mannequin articulé, lisse et sans visage, et son squelette.

Chaque segment est une pièce rigide aux bouts arrondis ; une rotule grise comble le jeu à chaque articulation.
Seul le torse est souple, pour que le dos puisse plier.
"""

import math
from dataclasses import dataclass

import bmesh
from mathutils import Vector

import kit
from rig import Character, D, E

WHITE = 0xEDEAE6
JOINT = 0xA6A3A0
SIDES = 24


@dataclass
class Body:
    """Carrure : ce qui distingue le mannequin homme du mannequin femme."""

    shoulder: float
    hip: float
    chest_w: float
    waist_w: float
    hips_w: float
    arm: float
    leg: float
    bust: float = 0.0


MAN = Body(shoulder=0.152, hip=0.064, chest_w=0.134, waist_w=0.08, hips_w=0.096, arm=1.12, leg=1.04)
WOMAN = Body(shoulder=0.132, hip=0.069, chest_w=0.113, waist_w=0.068, hips_w=0.099, arm=0.94, leg=1.0, bust=0.017)


def joints(body):
    """Squelette : noms proches des rigs habituels (clavicules, doigts, pieds)."""
    bones = [
        ('root', None, (0, 0, 0), (0, 0, 0.12)),
        ('hips', 'root', (0, 0, 0.645), (0, 0, 0.715)),
        ('spine', 'hips', (0, 0, 0.715), (0, 0, 0.84)),
        ('chest', 'spine', (0, 0, 0.84), (0, 0, 0.99)),
        ('neck', 'chest', (0, 0.004, 1.0), (0, 0, 1.075)),
        ('head', 'neck', (0, 0, 1.075), (0, 0, 1.24)),
    ]
    for side, s in (('R', -1), ('L', 1)):
        shoulder = Vector((s * body.shoulder, 0.004, 0.968))
        elbow = shoulder + Vector((s * 0.40, 0.012, -0.916)) * 0.205
        wrist = elbow + Vector((s * 0.37, -0.075, -0.926)) * 0.185
        down = Vector((s * 0.33, -0.08, -0.94)).normalized()
        knuckle = wrist + down * 0.052
        middle = knuckle + down * 0.03
        tip = middle + down * 0.028
        thumb = wrist + down * 0.016 + Vector((0, -0.028, 0))
        hip = Vector((s * body.hip, 0, 0.625))
        knee = Vector((s * (body.hip + 0.008), -0.004, 0.34))
        ankle = Vector((s * (body.hip + 0.016), 0.012, 0.065))
        bones += [
            (f'clavicle{side}', 'chest', (s * 0.02, 0.004, 0.965), tuple(shoulder)),
            (f'arm{side}', f'clavicle{side}', tuple(shoulder), tuple(elbow)),
            (f'forearm{side}', f'arm{side}', tuple(elbow), tuple(wrist)),
            (f'hand{side}', f'forearm{side}', tuple(wrist), tuple(knuckle)),
            (f'fingers{side}', f'hand{side}', tuple(knuckle), tuple(middle)),
            (f'fingersTip{side}', f'fingers{side}', tuple(middle), tuple(tip)),
            (f'thumb{side}', f'hand{side}', tuple(thumb), tuple(thumb + down * 0.032 + Vector((0, -0.022, 0)))),
            (f'thigh{side}', 'hips', tuple(hip), tuple(knee)),
            (f'shin{side}', f'thigh{side}', tuple(knee), tuple(ankle)),
            (f'foot{side}', f'shin{side}', tuple(ankle), (ankle.x + s * 0.004, -0.1, 0.018)),
        ]
    return bones


# --- Formes lisses -------------------------------------------------------------

def smooth(rows, steps=3):
    """Intercale des sections entre les sections données (courbe de Catmull-Rom)."""
    result = []
    for i in range(len(rows) - 1):
        a, b, c, d = rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(len(rows) - 1, i + 2)]
        for step in range(steps):
            t = step / steps
            result.append(tuple(
                0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
                for p0, p1, p2, p3 in zip(a, b, c, d)))
    return result + [rows[-1]]


def _skin(bm, loops):
    for first, second in zip(loops, loops[1:]):
        for i in range(len(first)):
            j = (i + 1) % len(first)
            bm.faces.new((first[i], first[j], second[j], second[i]))
    bm.faces.new(loops[0])
    bm.faces.new(list(reversed(loops[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def column(rows, relief=None, sides=SIDES):
    """Volume à sections horizontales. rows : [(z, demi-largeur, avant, arrière, décalage en y)]."""
    bm = bmesh.new()
    loops = []
    heights = []
    for z, width, front, back, cy in rows:
        loop = []
        for i in range(sides):
            angle = 2 * math.pi * i / sides
            sine, cosine = math.sin(angle), math.cos(angle)
            extra = relief(z, angle) if relief else 0.0
            y = cy - ((front if cosine > 0 else back) + extra) * cosine
            loop.append(bm.verts.new(((width + extra * 0.4) * sine, y, z)))
            heights.append(z)
        loops.append(loop)
    return _skin(bm, loops), heights


def segment(start, end, rows, sides=SIDES):
    """Pièce de membre entre deux points. rows : [(position de 0 à 1, rayon latéral, rayon avant-arrière, recul)]."""
    a, b = Vector(start), Vector(end)
    axis = (b - a).normalized()
    across = Vector((1, 0, 0)) - axis * axis.x
    across.normalize()
    forward = axis.cross(across).normalized()
    if forward.y > 0:
        forward = -forward

    # Bouts arrondis : deux sections de plus en plus petites de chaque côté.
    length = (b - a).length
    first, last = rows[0], rows[-1]
    head = [(first[0] - first[1] * k / length, first[1] * s, first[2] * s, first[3]) for k, s in ((0.62, 0.3), (0.45, 0.72))]
    tail = [(last[0] + last[1] * k / length, last[1] * s, last[2] * s, last[3]) for k, s in ((0.45, 0.72), (0.62, 0.3))]

    bm = bmesh.new()
    loops = []
    for t, side, front, back in head + smooth(rows) + tail:
        centre = a + (b - a) * t - forward * back
        loop = []
        for i in range(sides):
            angle = 2 * math.pi * i / sides
            loop.append(bm.verts.new(centre + across * (side * math.sin(angle)) + forward * (front * math.cos(angle))))
        loops.append(loop)
    return _skin(bm, loops)


def ball(c, bone, centre, radius, scale=None):
    c.add(bone, kit.ball(radius, 2), JOINT, at=tuple(centre), scale=scale, smooth=True)


# --- Pièces --------------------------------------------------------------------

def _near(z, centre, spread):
    return math.exp(-(((z - centre) / spread) ** 2))


def torso(c, body):
    w, chest, k = body.waist_w, body.chest_w, body.arm
    rows = smooth([
        (0.75, w * 0.55, 0.034, 0.03, 0.0), (0.762, w * 0.97, 0.052, 0.048, 0.0), (0.8, w * 1.02, 0.058, 0.052, 0.0),
        (0.85, (w + chest) * 0.52, 0.067, 0.061, -0.001), (0.9, chest * 0.95, 0.073, 0.067, -0.002),
        (0.94, chest, 0.069, 0.067, 0.0), (0.975, chest * 0.97, 0.056, 0.062, 0.003), (1.0, chest * 0.72, 0.045, 0.053, 0.006),
        (1.022, 0.05 * k, 0.038, 0.044, 0.006), (1.042, 0.033 * k, 0.032, 0.035, 0.005), (1.075, 0.029 * k, 0.029, 0.031, 0.004),
        (1.105, 0.028 * k, 0.028, 0.03, 0.0),
    ])

    def bust(z, angle):
        both = sum(math.exp(-((math.atan2(math.sin(angle - a), math.cos(angle - a)) / 0.36) ** 2)) for a in (-0.55, 0.55))
        return body.bust * both * _near(z, 0.9, 0.028)

    bm, heights = column(rows, bust if body.bust else None)

    def weights(z):
        if z >= 1.03:
            t = min(1.0, (z - 1.03) / 0.03)
            return {'neck': t, 'chest': 1 - t} if t < 1 else {'neck': 1.0}
        t = max(0.0, min(1.0, (z - 0.79) / 0.09))
        return {'spine': 1 - t, 'chest': t} if 0 < t < 1 else {('chest' if t else 'spine'): 1.0}

    c.add([weights(z) for z in heights], bm, WHITE, smooth=True)


def pelvis(c, body):
    h, w = body.hips_w, body.waist_w
    rows = smooth([
        (0.592, 0.012, 0.012, 0.012, 0.004), (0.606, h * 0.4, 0.032, 0.036, 0.004), (0.632, h * 0.82, 0.056, 0.068, 0.006),
        (0.662, h, 0.065, 0.076, 0.004), (0.695, h * 0.95, 0.062, 0.064, 0.0), (0.722, w * 1.04, 0.056, 0.052, 0.0),
        (0.736, w * 0.72, 0.04, 0.036, 0.0),
    ])

    def seat(z, angle):
        back = sum(math.exp(-((math.atan2(math.sin(angle - a), math.cos(angle - a)) / 0.5) ** 2)) for a in (2.6, -2.6))
        return 0.007 * back * _near(z, 0.64, 0.03)

    bm, _ = column(rows, seat)
    c.add('hips', bm, WHITE, smooth=True)
    ball(c, 'spine', (0, 0.002, 0.745), 0.052, scale=(body.waist_w / 0.052 * 0.86, 0.86, 0.5))


def head(c, body):
    """Un œuf : menton avancé, crâne rond, aucun trait."""
    jaw = 0.9 if body.bust else 1.0
    rows = smooth([
        (1.072, 0.016 * jaw, 0.017, 0.012, -0.035), (1.082, 0.031 * jaw, 0.03, 0.023, -0.027), (1.102, 0.043 * jaw, 0.047, 0.04, -0.012),
        (1.128, 0.057 * jaw, 0.059, 0.062, -0.002), (1.16, 0.066, 0.064, 0.077, 0.003), (1.192, 0.067, 0.063, 0.08, 0.004),
        (1.222, 0.058, 0.054, 0.069, 0.005), (1.244, 0.04, 0.037, 0.047, 0.006), (1.256, 0.018, 0.017, 0.021, 0.006),
        (1.259, 0.004, 0.004, 0.005, 0.006),
    ], 5)
    bm, _ = column(rows, sides=36)
    c.add('head', bm, WHITE, smooth=True)


def arm(c, body, side, s, bones):
    shoulder, elbow = bones[f'arm{side}']
    wrist = bones[f'forearm{side}'][1]
    k = body.arm
    upper = segment(shoulder, elbow, [(0.0, 0.035 * k, 0.037 * k, 0), (0.18, 0.034 * k, 0.035 * k, 0), (0.45, 0.028 * k, 0.029 * k, 0),
                                      (0.72, 0.024 * k, 0.026 * k, 0), (0.93, 0.021 * k, 0.022 * k, 0)])
    c.add(f'arm{side}', upper, WHITE, smooth=True)
    lower = segment(elbow, wrist, [(0.08, 0.022 * k, 0.023 * k, 0), (0.28, 0.027 * k, 0.026 * k, 0), (0.6, 0.021 * k, 0.019 * k, 0),
                                   (0.94, 0.0155 * k, 0.012 * k, 0)])
    c.add(f'forearm{side}', lower, WHITE, smooth=True)
    ball(c, f'clavicle{side}', shoulder, 0.028 * k)
    ball(c, f'arm{side}', elbow, 0.018 * k)
    ball(c, f'forearm{side}', wrist, 0.0115 * k)


def leg(c, body, side, s, bones):
    hip, knee = bones[f'thigh{side}']
    ankle = bones[f'shin{side}'][1]
    k = body.leg
    thigh = segment(hip, knee, [(0.02, 0.041 * k, 0.049 * k, 0.004), (0.2, 0.047 * k, 0.051 * k, 0.001), (0.5, 0.039 * k, 0.042 * k, 0),
                                (0.78, 0.029 * k, 0.031 * k, 0), (0.93, 0.026 * k, 0.028 * k, 0)])
    c.add(f'thigh{side}', thigh, WHITE, smooth=True)
    shin = segment(knee, ankle, [(0.08, 0.025 * k, 0.027 * k, 0), (0.3, 0.03 * k, 0.033 * k, 0.006), (0.56, 0.023 * k, 0.025 * k, 0.004),
                                 (0.82, 0.016 * k, 0.018 * k, 0), (0.92, 0.016 * k, 0.018 * k, 0)])
    c.add(f'shin{side}', shin, WHITE, smooth=True)
    ball(c, f'thigh{side}', hip + Vector((0, 0.004, -0.004)), 0.037 * k)
    ball(c, f'shin{side}', knee, 0.022 * k)
    ball(c, f'foot{side}', ankle, 0.0145 * k)


def foot(c, body, side, s):
    """Forme de chausson, sans orteils, à la semelle plate."""
    x = s * (body.hip + 0.017)
    k = body.leg
    rows = smooth([
        (0.042, 0.012, 0.014, 0.022), (0.03, 0.022, 0.028, 0.029), (0.008, 0.025, 0.039, 0.034), (-0.03, 0.027, 0.029, 0.027),
        (-0.068, 0.03, 0.02, 0.019), (-0.096, 0.029, 0.014, 0.014), (-0.112, 0.021, 0.01, 0.011), (-0.12, 0.009, 0.005, 0.009),
    ])
    bm = bmesh.new()
    loops = []
    for y, width, height, middle in rows:
        loop = []
        for i in range(SIDES):
            angle = 2 * math.pi * i / SIDES
            z = max(0.003, middle + height * math.cos(angle))
            loop.append(bm.verts.new((x + width * k * math.sin(angle), y, z)))
        loops.append(loop)
    c.add(f'foot{side}', _skin(bm, loops), WHITE, smooth=True)


def hand(c, body, side, s):
    """Paume, quatre doigts à deux segments et un pouce, chacun sur son os."""
    bones = {name: (Vector(head), Vector(tail)) for name, _, head, tail in c.joints}
    wrist, knuckle = bones[f'hand{side}']
    down = (knuckle - wrist).normalized()
    front = Vector((0, -1, 0))
    front = (front - down * front.dot(down)).normalized()
    palm = down.cross(front).normalized()
    if palm.x * -s < 0:
        palm = -palm
    k = body.arm * 0.4 + 0.6

    base_of_palm = wrist + down * 0.006
    shell = segment(base_of_palm, knuckle, [(0.0, 0.012 * k, 0.017 * k, 0), (0.45, 0.014 * k, 0.026 * k, 0), (0.92, 0.011 * k, 0.027 * k, 0)],
                    sides=20)
    c.add(f'hand{side}', shell, WHITE, smooth=True)

    # Du côté du pouce (index) vers l'arrière (auriculaire).
    for offset, length, radius in ((0.0182, 0.92, 0.0078), (0.006, 1.0, 0.008), (-0.0062, 0.95, 0.0077), (-0.0178, 0.78, 0.0069)):
        base = knuckle + front * (offset * k) - down * abs(offset) * 0.2
        middle = base + down * (0.029 * length)
        nail = middle + down * (0.025 * length)
        r = radius * k
        c.limb(f'fingers{side}', base, middle, r, r * 0.9, WHITE, sides=12)
        c.limb(f'fingersTip{side}', middle, nail, r * 0.9, r * 0.74, WHITE, sides=12)

    start, tip = bones[f'thumb{side}']
    joint = start.lerp(tip, 0.55)
    c.limb(f'thumb{side}', start, joint, 0.0115 * k, 0.009 * k, WHITE, sides=12)
    c.limb(f'thumb{side}', joint, tip, 0.009 * k, 0.0072 * k, WHITE, sides=12)
    c.grips[side] = wrist + down * 0.047 + palm * 0.02


def character(body):
    """Mannequin complet, prêt à recevoir une arme puis des animations."""
    c = Character(joints(body))
    bones = {name: (Vector(head), Vector(tail)) for name, _, head, tail in c.joints}
    torso(c, body)
    pelvis(c, body)
    head(c, body)
    for side, s in (('R', -1), ('L', 1)):
        arm(c, body, side, s, bones)
        hand(c, body, side, s)
        leg(c, body, side, s, bones)
        foot(c, body, side, s)
    return c


def curl(side, amount=1.0):
    """Doigts refermés : 0 ouvert, 1 poing serré sur une poignée."""
    s = -1 if side == 'R' else 1
    return {f'fingers{side}': E(0, s * 82 * amount), f'fingersTip{side}': E(0, s * 92 * amount), f'thumb{side}': D(s * -0.3, -0.45, -0.85)
            if amount > 0.6 else E(0, s * 12 * amount)}
