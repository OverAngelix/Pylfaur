"""Corps nu de base : squelette, peau d'un seul tenant, tête modelée et mains à cinq doigts.

Le tronc et les membres sont d'abord des volumes à sections qui se chevauchent, portant leurs poids ; un remaillage
les soude en une surface continue, puis les poids lui sont reportés et adoucis aux articulations.
"""

import math
from dataclasses import dataclass

import bmesh
import bpy
from mathutils import Vector, kdtree

import kit
from rig import Character, D, E

CLAY = 0xC9AE99
CLAY_SHADE = 0xB1937F
LIP = 0xA86A60
WHITE = 0xF2EEE8
DARK = 0x2A2022


@dataclass
class Body:
    """Carrure : ce qui distingue un corps d'homme d'un corps de femme."""

    shoulder: float
    hip: float
    chest_w: float
    waist_w: float
    hips_w: float
    arm: float
    leg: float
    jaw: float
    brow: float
    bust: float = 0.0
    pecs: float = 0.0
    nose: float = 1.0
    lips: float = 1.0
    lip_color: int = LIP
    lashes: float = 1.0


MAN = Body(shoulder=0.152, hip=0.064, chest_w=0.14, waist_w=0.083, hips_w=0.098, arm=1.16, leg=1.05, jaw=1.22, brow=1.35, pecs=0.01,
           nose=1.32, lips=0.68, lip_color=0xB08877, lashes=0.6)
WOMAN = Body(shoulder=0.128, hip=0.069, chest_w=0.117, waist_w=0.072, hips_w=0.11, arm=1.0, leg=1.0, jaw=0.86, brow=0.6, bust=0.022)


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


# --- Volumes à sections --------------------------------------------------------

def loft(rings, sides):
    """rings : [(centre, axe_x, axe_y, poids, relief)] de bas en haut ; `relief(angle)` ajoute un muscle.

    L'angle 0 regarde vers l'avant (-Y). axe_x est la demi-largeur, axe_y = (avant, arrière).
    """
    bm = bmesh.new()
    weights = []
    loops = []
    for centre, width, depth, weight, relief in rings:
        loop = []
        for i in range(sides):
            angle = 2 * math.pi * i / sides
            sine, cosine = math.sin(angle), math.cos(angle)
            extra = relief(angle) if relief else 0.0
            x = (width + extra) * math.copysign(abs(sine) ** 0.86, sine)
            y = -((depth[0] if cosine > 0 else depth[1]) + extra) * math.copysign(abs(cosine) ** 0.86, cosine)
            loop.append(bm.verts.new(Vector(centre) + Vector((x, y, 0))))
            weights.append(weight)
        loops.append(loop)
    for low, high in zip(loops, loops[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((low[i], low[j], high[j], high[i]))
    bm.faces.new(list(reversed(loops[0])))
    bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm, weights


def tube(points, sides=12):
    """Volume le long d'une ligne brisée. points : [(position, rayon_latéral, rayon_avant_arrière, poids, relief)]."""
    bm = bmesh.new()
    weights = []
    loops = []
    for index, (centre, side, front, weight, relief) in enumerate(points):
        before = Vector(points[max(0, index - 1)][0])
        after = Vector(points[min(len(points) - 1, index + 1)][0])
        axis = (after - before).normalized()
        if axis.z > 0:
            axis = -axis
        across = Vector((1, 0, 0)) - axis * axis.x
        across.normalize()
        forward = axis.cross(across).normalized()
        if forward.y > 0:
            forward = -forward
        loop = []
        for i in range(sides):
            angle = 2 * math.pi * i / sides
            extra = relief(angle) if relief else 0.0
            offset = across * ((side + extra) * math.sin(angle)) + forward * ((front + extra) * math.cos(angle))
            loop.append(bm.verts.new(Vector(centre) + offset))
            weights.append(weight)
        loops.append(loop)
    for first, second in zip(loops, loops[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((first[i], first[j], second[j], second[i]))
    bm.faces.new(loops[0])
    bm.faces.new(list(reversed(loops[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm, weights


def bump(at, spread, height):
    """Relief centré sur l'angle `at` (degrés) : height > 0 gonfle, < 0 creuse."""
    centre = math.radians(at)

    def relief(angle):
        delta = math.atan2(math.sin(angle - centre), math.cos(angle - centre))
        return height * math.exp(-((delta / math.radians(spread)) ** 2))

    return relief


def total(*reliefs):
    return lambda angle: sum(relief(angle) for relief in reliefs)


def pair(at, spread, height):
    return total(bump(at, spread, height), bump(-at, spread, height))


# --- Tronc et membres ---------------------------------------------------------

def torso(body):
    hips, spine, chest, neck = {'hips': 1}, {'spine': 1}, {'chest': 1}, {'neck': 1}
    low = {'hips': 0.5, 'spine': 0.5}
    high = {'spine': 0.5, 'chest': 0.5}
    w, c, h = body.waist_w, body.chest_w, body.hips_w
    groove = lambda depth: bump(180, 14, -depth)
    rings = [
        ((0, 0.004, 0.598), h * 0.62, (0.048, 0.056), hips, None),
        ((0, 0.006, 0.628), h * 0.95, (0.062, 0.076), hips, total(pair(148, 30, 0.013), groove(0.014))),
        ((0, 0.004, 0.665), h, (0.066, 0.076), hips, total(pair(150, 30, 0.009), groove(0.01))),
        ((0, 0, 0.705), h * 0.91, (0.062, 0.062), low, groove(0.004)),
        ((0, 0, 0.745), w, (0.055, 0.05), spine, total(bump(0, 10, -0.004), groove(0.005), pair(38, 16, 0.003))),
        ((0, -0.002, 0.785), w * 1.03, (0.058, 0.052), spine, total(bump(0, 10, -0.005), groove(0.006), pair(24, 14, 0.004))),
        ((0, -0.002, 0.83), (w + c) / 2, (0.064, 0.058), high, total(bump(0, 10, -0.005), groove(0.006), pair(24, 14, 0.004))),
        ((0, -0.002, 0.868), c * 0.94, (0.068, 0.064), chest, total(pair(34, 26, body.pecs * 0.5 + body.bust), groove(0.006))),
        ((0, -0.002, 0.9), c, (0.072, 0.068), chest, total(pair(34, 24, body.pecs + body.bust * 0.8), bump(0, 8, -0.006), groove(0.007), pair(140, 22, 0.008))),
        ((0, 0, 0.94), c * 1.02, (0.062, 0.068), chest, total(pair(34, 26, body.pecs * 0.6), groove(0.007), pair(142, 24, 0.009))),
        ((0, 0.003, 0.97), body.shoulder * 0.86, (0.05, 0.058), chest, groove(0.004)),
        ((0, 0.006, 0.995), body.shoulder * 0.66, (0.042, 0.051), chest, None),
        ((0, 0.006, 1.02), body.shoulder * 0.42, (0.039, 0.044), {'chest': 0.7, 'neck': 0.3}, None),
        ((0, 0.006, 1.04), 0.042, (0.038, 0.042), {'chest': 0.3, 'neck': 0.7}, None),
        ((0, 0.004, 1.072), 0.037, (0.036, 0.039), neck, None),
        ((0, 0.0, 1.11), 0.035, (0.033, 0.037), {'neck': 0.4, 'head': 0.6}, None),
    ]
    return loft(rings, 28)


def leg(body, side, s):
    bones = {name: (Vector(head), Vector(tail)) for name, _, head, tail in joints(body)}
    hip, knee = bones[f'thigh{side}']
    ankle = bones[f'shin{side}'][1]
    thigh, shin = {f'thigh{side}': 1}, {f'shin{side}': 1}
    k = body.leg
    between = lambda a, b, t: tuple(a.lerp(b, t))
    return tube([
        ((s * body.hip * 0.9, 0.006, 0.665), 0.036 * k, 0.046 * k, {'hips': 1}, None),
        (tuple(hip), 0.049 * k, 0.056 * k, {'hips': 0.45, f'thigh{side}': 0.55}, None),
        (between(hip, knee, 0.22), 0.05 * k, 0.054 * k, thigh, total(bump(10, 50, 0.004), bump(180, 40, 0.004))),
        (between(hip, knee, 0.5), 0.042 * k, 0.046 * k, thigh, total(bump(20, 45, 0.006), bump(180, 40, 0.003))),
        (between(hip, knee, 0.8), 0.032 * k, 0.034 * k, thigh, total(bump(34 * -s, 30, 0.006), bump(0, 30, 0.002))),
        (between(hip, knee, 0.93), 0.029 * k, 0.031 * k, {f'thigh{side}': 0.7, f'shin{side}': 0.3}, None),
        (tuple(knee), 0.029 * k, 0.032 * k, {f'thigh{side}': 0.5, f'shin{side}': 0.5}, bump(0, 26, 0.006)),
        (between(knee, ankle, 0.1), 0.028 * k, 0.029 * k, {f'thigh{side}': 0.2, f'shin{side}': 0.8}, bump(180, 30, 0.003)),
        (between(knee, ankle, 0.3), 0.032 * k, 0.033 * k, shin, total(bump(180, 42, 0.014), bump(0, 14, 0.002))),
        (between(knee, ankle, 0.55), 0.024 * k, 0.026 * k, shin, bump(180, 36, 0.006)),
        (between(knee, ankle, 0.84), 0.017 * k, 0.019 * k, shin, None),
        (tuple(ankle), 0.019 * k, 0.022 * k, {f'shin{side}': 0.5, f'foot{side}': 0.5}, pair(90, 20, 0.004)),
    ], 16)


def foot(body, side, s):
    x = s * (body.hip + 0.018)
    weight = {f'foot{side}': 1}
    k = body.leg
    return tube([
        ((x, 0.042, 0.03), 0.017 * k, 0.022 * k, weight, None),
        ((x, 0.016, 0.042), 0.024 * k, 0.036 * k, weight, None),
        ((x, -0.022, 0.033), 0.027 * k, 0.028 * k, weight, None),
        ((x + s * 0.002, -0.062, 0.022), 0.031 * k, 0.018 * k, weight, None),
        ((x + s * 0.003, -0.095, 0.015), 0.029 * k, 0.012 * k, weight, None),
        ((x + s * 0.002, -0.113, 0.012), 0.02 * k, 0.008 * k, weight, None),
    ], 14)


def toes(c, body, side, s):
    """Cinq orteils posés au bout du pied, du gros (côté intérieur) au petit."""
    x = s * (body.hip + 0.018)
    k = body.leg
    for offset, length, radius in ((-0.017, 0.03, 0.0102), (-0.002, 0.026, 0.0068), (0.0095, 0.023, 0.0062), (0.0195, 0.02, 0.0058),
                                   (0.028, 0.017, 0.0054)):
        base = (x + s * offset * k, -0.1 + abs(offset) * 0.25, 0.011)
        tip = (base[0] + s * 0.001, base[1] - length, 0.0085)
        c.limb(f'foot{side}', base, tip, radius * k, radius * k * 0.86, CLAY, sides=8, ink=0.0018)


def arm(body, side, s):
    bones = {name: (Vector(head), Vector(tail)) for name, _, head, tail in joints(body)}
    shoulder, elbow = bones[f'arm{side}']
    wrist = bones[f'forearm{side}'][1]
    upper, lower = {f'arm{side}': 1}, {f'forearm{side}': 1}
    k = body.arm
    between = lambda a, b, t: tuple(a.lerp(b, t))
    outer = -90 * -s
    return tube([
        ((s * body.shoulder * 0.62, 0.006, 0.972), 0.028 * k, 0.032 * k, {'chest': 0.5, f'clavicle{side}': 0.5}, None),
        (tuple(shoulder + Vector((-s * 0.002, 0, -0.002))), 0.036 * k, 0.039 * k, {f'clavicle{side}': 0.45, f'arm{side}': 0.55}, None),
        (between(shoulder, elbow, 0.2), 0.036 * k, 0.036 * k, upper, bump(outer, 60, 0.005)),
        (between(shoulder, elbow, 0.45), 0.027 * k, 0.029 * k, upper, total(bump(0, 45, 0.007), bump(180, 45, 0.004))),
        (between(shoulder, elbow, 0.68), 0.025 * k, 0.028 * k, upper, total(bump(0, 45, 0.005), bump(180, 40, 0.005))),
        (between(shoulder, elbow, 0.92), 0.021 * k, 0.022 * k, {f'arm{side}': 0.7, f'forearm{side}': 0.3}, None),
        (tuple(elbow), 0.022 * k, 0.022 * k, {f'arm{side}': 0.5, f'forearm{side}': 0.5}, bump(180, 24, 0.005)),
        (between(elbow, wrist, 0.22), 0.028 * k, 0.026 * k, {f'arm{side}': 0.15, f'forearm{side}': 0.85}, bump(outer, 60, 0.004)),
        (between(elbow, wrist, 0.55), 0.021 * k, 0.019 * k, lower, None),
        (between(elbow, wrist, 0.86), 0.017 * k, 0.012 * k, lower, None),
        (tuple(wrist), 0.017 * k, 0.012 * k, {f'forearm{side}': 0.5, f'hand{side}': 0.5}, None),
    ], 14)


def _object(name, bm):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _apply_modifier(obj, kind, **settings):
    modifier = obj.modifiers.new(kind, kind)
    for key, value in settings.items():
        setattr(modifier, key, value)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def weld(pieces, voxel, triangles):
    """Soude des volumes qui se chevauchent en une seule surface, et lui reporte leurs poids."""
    merged = bmesh.new()
    sources = []
    for bm, weights in pieces:
        offset = len(merged.verts)
        copies = [merged.verts.new(v.co) for v in bm.verts]
        bm.verts.index_update()
        for face in bm.faces:
            merged.faces.new([copies[v.index] for v in face.verts])
        sources += [(copies[i].co.copy(), weights[i]) for i in range(len(copies))]
        assert len(sources) == offset + len(copies)
        bm.free()

    tree = kdtree.KDTree(len(sources))
    for i, (co, _) in enumerate(sources):
        tree.insert(co, i)
    tree.balance()

    obj = _object('skin', merged)
    _apply_modifier(obj, 'REMESH', mode='VOXEL', voxel_size=voxel, adaptivity=0.0)
    _apply_modifier(obj, 'SMOOTH', factor=0.6, iterations=3)
    obj.data.calc_loop_triangles()
    ratio = min(1.0, triangles / max(1, len(obj.data.loop_triangles)))
    _apply_modifier(obj, 'DECIMATE', ratio=ratio, use_symmetry=True, symmetry_axis='X')

    result = bmesh.new()
    result.from_mesh(obj.data)
    result.verts.ensure_lookup_table()
    result.verts.index_update()
    bpy.data.objects.remove(obj)

    # Chaque sommet prend les poids des points d'origine les plus proches, puis on adoucit entre voisins.
    weights = []
    for vertex in result.verts:
        mixed = {}
        for _, index, distance in tree.find_n(vertex.co, 6):
            share = 1.0 / (distance * distance + 1e-6)
            for bone, weight in sources[index][1].items():
                mixed[bone] = mixed.get(bone, 0.0) + weight * share
        scale = sum(mixed.values())
        weights.append({bone: weight / scale for bone, weight in mixed.items()})
    neighbours = [[edge.other_vert(vertex).index for edge in vertex.link_edges] for vertex in result.verts]
    for _ in range(3):
        smoothed = []
        for i, own in enumerate(weights):
            mixed = dict(own)
            for j in neighbours[i]:
                for bone, weight in weights[j].items():
                    mixed[bone] = mixed.get(bone, 0.0) + weight / len(neighbours[i])
            scale = sum(mixed.values())
            smoothed.append({bone: weight / scale for bone, weight in mixed.items()})
        weights = smoothed
    # Trois os au plus par sommet : assez pour une articulation, léger à animer.
    trimmed = []
    for own in weights:
        best = sorted(own.items(), key=lambda item: -item[1])[:3]
        scale = sum(weight for _, weight in best)
        trimmed.append({bone: weight / scale for bone, weight in best})
    return result, trimmed


# --- Tête ---------------------------------------------------------------------

def head(c, body):
    jaw, brow = body.jaw, body.brow
    sockets = pair(24, 13, -0.011)
    rings = [
        ((0, -0.028, 1.074), 0.016 * jaw, (0.03, 0.02), None),
        ((0, -0.016, 1.082), 0.034 * jaw, (0.048, 0.036), bump(0, 20, 0.004 * jaw)),
        ((0, -0.006, 1.096), 0.046 * jaw, (0.059, 0.05), bump(0, 18, 0.004)),
        ((0, 0.0, 1.11), 0.053 * jaw, (0.062, 0.062), pair(70, 20, 0.002 * jaw)),
        ((0, 0.003, 1.126), 0.06, (0.063, 0.072), pair(48, 22, 0.004)),
        ((0, 0.004, 1.14), 0.063, (0.062, 0.079), total(pair(48, 20, 0.003), pair(24, 12, -0.005))),
        ((0, 0.005, 1.152), 0.064, (0.063, 0.082), sockets),
        ((0, 0.005, 1.165), 0.065, (0.066, 0.083), total(pair(24, 16, 0.004 * brow), bump(0, 10, 0.002))),
        ((0, 0.006, 1.182), 0.066, (0.067, 0.084), None),
        ((0, 0.008, 1.205), 0.062, (0.06, 0.08), None),
        ((0, 0.01, 1.224), 0.05, (0.047, 0.066), None),
        ((0, 0.012, 1.237), 0.03, (0.028, 0.042), None),
        ((0, 0.012, 1.243), 0.012, (0.012, 0.018), None),
    ]
    bm, _ = loft([(centre, width, depth, None, relief) for centre, width, depth, relief in rings], 32)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 0.004], cuts=1,
                              use_grid_fill=True, smooth=0.6)
    c.add('head', bm, CLAY, smooth=True)
    face(c, body)


def face(c, body):
    flat = (math.pi / 2, 0, 0)
    lash = 0.0016 * body.lashes
    for s in (-1, 1):
        x = s * 0.025
        # Globe, iris et pupille au fond de l'orbite.
        c.add('head', kit.ball(0.0112, 3), WHITE, at=(x, -0.0462, 1.1515), ink=0, smooth=True)
        c.add('head', kit.disc(0.0052, 14), 0x6B4A36, at=(x - s * 0.0008, -0.0578, 1.1512), rotate=flat, ink=0)
        c.add('head', kit.disc(0.0026, 10), DARK, at=(x - s * 0.0008, -0.0581, 1.1512), rotate=flat, ink=0)
        c.add('head', kit.disc(0.0011, 8), WHITE, at=(x + 0.0012, -0.0584, 1.1531), rotate=flat, ink=0)
        # Paupières : deux bourrelets qui enveloppent le globe.
        for points, width in (
            ([(-0.0135, -0.052, 1.152), (-0.006, -0.0595, 1.158), (0.002, -0.0605, 1.1592), (0.01, -0.058, 1.157), (0.0145, -0.051, 1.1525)], 0.0036),
            ([(-0.0135, -0.052, 1.151), (-0.005, -0.0575, 1.1452), (0.004, -0.058, 1.1448), (0.0145, -0.051, 1.1515)], 0.0026),
        ):
            for a, b in zip(points, points[1:]):
                c.limb('head', (x + s * a[0], a[1], a[2]), (x + s * b[0], b[1], b[2]), width / 2, width / 2, CLAY_SHADE, sides=6, ink=0)
        c.limb('head', (x - s * 0.012, -0.061, 1.1608), (x + s * 0.001, -0.0625, 1.1632), lash, lash, DARK, sides=5, ink=0)
        c.limb('head', (x + s * 0.001, -0.0625, 1.1632), (x + s * 0.015, -0.0545, 1.1585), lash, lash * 0.55, DARK, sides=5, ink=0)
        # Sourcil.
        heavy = 0.0026 * (0.6 + 0.4 * body.brow)
        c.limb('head', (s * 0.008, -0.068, 1.1695), (s * 0.027, -0.0695, 1.1742), heavy, heavy, 0x6E5446, sides=5, ink=0)
        c.limb('head', (s * 0.027, -0.0695, 1.1742), (s * 0.046, -0.0575, 1.1715), heavy, heavy * 0.5, 0x6E5446, sides=5, ink=0)
        oreille(c, s)

    # Nez : arête, bout et ailes.
    k = body.nose
    c.limb('head', (0, -0.0615, 1.1575), (0, -0.0702 - 0.004 * (k - 1), 1.129), 0.0036 * k, 0.0056 * k, CLAY, sides=12, ink=0)
    c.add('head', kit.ball(0.0068 * k, 3), CLAY, at=(0, -0.0695 - 0.004 * (k - 1), 1.1272), ink=0, smooth=True)
    for s in (-1, 1):
        c.add('head', kit.ball(0.0044 * k, 2), CLAY, at=(s * 0.0068 * k, -0.0658, 1.1255), ink=0, smooth=True)
        c.add('head', kit.disc(0.0018, 8), 0x8A6152, at=(s * 0.0038, -0.0682, 1.1212), rotate=(2.9, 0, 0), ink=0)
    # Bouche : lèvre supérieure en arc, lèvre inférieure plus pleine.
    upper = [(-0.021, -0.0585, 1.1045), (-0.009, -0.065, 1.1082), (0, -0.0655, 1.1068), (0.009, -0.065, 1.1082), (0.021, -0.0585, 1.1045)]
    lower = [(-0.02, -0.0585, 1.1038), (-0.008, -0.0635, 1.0992), (0.008, -0.0635, 1.0992), (0.02, -0.0585, 1.1038)]
    for points, radius in ((upper, 0.0029), (lower, 0.0037)):
        for i, (a, b) in enumerate(zip(points, points[1:])):
            thin = 0.45 if i in (0, len(points) - 2) else 1.0
            full = radius * body.lips
            c.limb('head', a, b, full * (thin if i == 0 else 1), full * (thin if i else 1), body.lip_color, sides=8, ink=0)
    for a, b in zip(upper, upper[1:]):
        c.limb('head', (a[0], a[1] - 0.001, a[2] - 0.0032), (b[0], b[1] - 0.001, b[2] - 0.0032), 0.0009, 0.0009, 0x5E302C, sides=4, ink=0)


def oreille(c, s):
    """Pavillon, repli intérieur et lobe."""
    outline = [(-0.006, 1.162), (0.008, 1.168), (0.018, 1.16), (0.02, 1.146), (0.014, 1.133), (0.006, 1.12), (-0.004, 1.121)]
    x = s * 0.0665
    for i, (a, b) in enumerate(zip(outline, outline[1:])):
        c.limb('head', (x + s * (0.002 + a[0] * 0.3), 0.004 + a[0], a[1]), (x + s * (0.002 + b[0] * 0.3), 0.004 + b[0], b[1]),
               0.0036, 0.0036, CLAY, sides=8, ink=0.0016)
    c.add('head', kit.ball(0.014, 2), CLAY_SHADE, at=(s * 0.064, 0.009, 1.144), scale=(0.35, 0.85, 1.35), ink=0, smooth=True)
    c.add('head', kit.ball(0.0055, 2), CLAY, at=(s * 0.068, -0.002, 1.138), ink=0, smooth=True)


# --- Mains --------------------------------------------------------------------

def hand(c, body, side, s):
    """Paume, quatre doigts à trois phalanges et un pouce, chacun sur son os."""
    bones = {name: (Vector(head), Vector(tail)) for name, _, head, tail in c.joints}
    wrist, knuckle = bones[f'hand{side}']
    down = (knuckle - wrist).normalized()
    front = Vector((0, -1, 0))
    front = (front - down * front.dot(down)).normalized()
    palm = down.cross(front).normalized()
    if palm.x * -s < 0:
        palm = -palm
    k = body.arm * 0.5 + 0.5
    own = {f'hand{side}': 1}

    shape = []
    for t, width, thick in ((-0.12, 0.017, 0.011), (0.3, 0.022, 0.012), (0.7, 0.026, 0.011), (1.02, 0.026, 0.009)):
        centre = wrist + down * (0.052 * t)
        shape.append((tuple(centre), thick * k, width * k, own, None))
    bm, weights = tube(shape, 12)
    c.add(weights, bm, CLAY, smooth=True, ink=0.0022)
    c.add(f'hand{side}', kit.ball(0.012 * k, 2), CLAY, at=tuple(wrist + down * 0.02 + front * 0.012 + palm * 0.005), ink=0, smooth=True)

    # Du côté du pouce (index) vers l'arrière (auriculaire).
    for offset, length, radius in ((0.0185, 0.86, 0.0072), (0.0062, 0.95, 0.0074), (-0.0062, 0.89, 0.0072), (-0.0182, 0.71, 0.0064)):
        base = knuckle + front * (offset * k) - down * abs(offset) * 0.2
        middle = base + down * (0.029 * length)
        nail = middle + down * (0.027 * length)
        r = radius * k
        c.limb(f'fingers{side}', base, middle, r, r * 0.9, CLAY, sides=8, ink=0.0018)
        c.limb(f'fingersTip{side}', middle, nail, r * 0.9, r * 0.72, CLAY, sides=8, ink=0.0018)

    start, tip = bones[f'thumb{side}']
    joint = start.lerp(tip, 0.55)
    c.limb(f'thumb{side}', start, joint, 0.0095 * k, 0.0078 * k, CLAY, sides=8, ink=0.0018)
    c.limb(f'thumb{side}', joint, tip, 0.0078 * k, 0.0062 * k, CLAY, sides=8, ink=0.0018)
    c.grips[side] = wrist + down * 0.047 + palm * 0.02


def character(body):
    """Corps complet prêt à recevoir une arme puis des animations."""
    c = Character(joints(body))
    pieces = [torso(body)]
    for side, s in (('R', -1), ('L', 1)):
        pieces += [leg(body, side, s), foot(body, side, s), arm(body, side, s)]
    bm, weights = weld(pieces, voxel=0.0062, triangles=6400)
    c.add(weights, bm, CLAY, smooth=True)
    head(c, body)
    for side, s in (('R', -1), ('L', 1)):
        hand(c, body, side, s)
        toes(c, body, side, s)
    return c


def curl(side, amount=1.0):
    """Doigts refermés : 0 ouvert, 1 poing serré sur une poignée."""
    s = -1 if side == 'R' else 1
    return {f'fingers{side}': E(0, s * 82 * amount), f'fingersTip{side}': E(0, s * 92 * amount), f'thumb{side}': D(s * -0.3, -0.45, -0.85)
            if amount > 0.6 else E(0, s * 12 * amount)}
