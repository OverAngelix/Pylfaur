"""Personnages : un squelette, une peau d'un seul tenant et des animations décrites par poses.

Repère : Z vers le haut, le personnage regarde vers -Y ; sa droite est donc vers -X.
Chaque sommet suit un seul os (pas de pondération) : style figurine articulée, peu coûteux à animer.

Une pose associe à un os :
  E(x, y, z)      une rotation en degrés autour des axes du monde, en plus de celle de ses parents ;
  D(x, y, z)      la direction dans le monde vers laquelle l'os doit pointer ;
  W(vers, haut)   pour une arme : sa direction et le sens de son « dessus ».
Les clés « os@ » déplacent un os et « root* » change la taille du personnage.
"""

import math

import bpy
import numpy
from mathutils import Euler, Matrix, Quaternion, Vector

import kit

INK = 0.0065
# Sens de la droite et de la gauche du personnage.
R, L = -1, 1

JOINTS = [
    ('root', None, (0, 0, 0), (0, 0, 0.1)),
    ('hips', 'root', (0, 0, 0.56), (0, 0, 0.62)),
    ('spine', 'hips', (0, 0, 0.62), (0, 0, 0.74)),
    ('chest', 'spine', (0, 0, 0.74), (0, 0, 0.9)),
    ('head', 'chest', (0, 0, 0.91), (0, 0, 1.1)),
]
for side, s in (('R', R), ('L', L)):
    JOINTS += [
        (f'arm{side}', 'chest', (s * 0.145, 0, 0.855), (s * 0.19, 0, 0.69)),
        (f'forearm{side}', f'arm{side}', (s * 0.19, 0, 0.69), (s * 0.215, 0, 0.535)),
        (f'hand{side}', f'forearm{side}', (s * 0.215, 0, 0.535), (s * 0.222, 0, 0.46)),
        (f'thigh{side}', 'hips', (s * 0.072, 0, 0.555), (s * 0.08, 0, 0.31)),
        (f'shin{side}', f'thigh{side}', (s * 0.08, 0, 0.31), (s * 0.086, 0, 0.075)),
        (f'foot{side}', f'shin{side}', (s * 0.086, 0, 0.075), (s * 0.086, -0.1, 0.02)),
    ]

HAND = {R: Vector((-0.219, 0, 0.49)), L: Vector((0.219, 0, 0.49))}


class E(tuple):
    def __new__(cls, x=0, y=0, z=0):
        return super().__new__(cls, (x, y, z))


class D:
    def __init__(self, x, y, z):
        self.direction = Vector((x, y, z)).normalized()


class W:
    def __init__(self, toward, up=(0, 0, 1)):
        self.toward = Vector(toward).normalized()
        self.up = Vector(up).normalized()


class Character:
    def __init__(self):
        self.part = kit.Part(ink=INK)
        self.ranges = []
        self.joints = list(JOINTS)

    def joint(self, name, parent, head, tail):
        """Os supplémentaire : arme, mèche, pan de manteau."""
        self.joints.append((name, parent, head, tail))

    def add(self, bone, bm, color, **options):
        start = len(self.part.verts)
        self.part.add(bm, color, **options)
        self.ranges.append((start, len(self.part.verts), bone))

    def limb(self, bone, start, end, r0, r1, color, sides=10, **options):
        """Segment de membre fuselé aux bouts arrondis."""
        a, b = Vector(start), Vector(end)
        length = (b - a).length
        profile = [(0, -r0 * 0.6), (r0 * 0.75, -r0 * 0.3), (r0, length * 0.14), (r1, length * 0.88), (r1 * 0.75, length + r1 * 0.3),
                   (0, length + r1 * 0.6)]
        turn = Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_euler()
        options.setdefault('smooth', True)
        self.add(bone, kit.lathe(profile, sides), color, at=tuple(a), rotate=tuple(turn), **options)

    def spike(self, bone, base, tip, radius, color, sides=4, **options):
        """Mèche de cheveux, pointe d'armure."""
        a, b = Vector(base), Vector(tip)
        turn = Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_euler()
        self.add(bone, kit.cylinder(radius, (b - a).length, sides, top=0.0), color, at=tuple((a + b) / 2), rotate=tuple(turn), **options)

    def build(self, name):
        armature = bpy.data.armatures.new(f'{name}Rig')
        rig = bpy.data.objects.new(f'{name}Rig', armature)
        bpy.context.scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='EDIT')
        for bone_name, parent, head, tail in self.joints:
            bone = armature.edit_bones.new(bone_name)
            bone.head, bone.tail = head, tail
            if parent:
                bone.parent = armature.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')

        body = kit.node(name, self.part)
        groups = {bone_name: body.vertex_groups.new(name=bone_name) for bone_name, *_ in self.joints}
        for start, end, bone_name in self.ranges:
            groups[bone_name].add(list(range(start, end)), 1.0, 'REPLACE')
        body.parent = rig
        body.modifiers.new('rig', 'ARMATURE').object = rig
        return rig


def _ease(t):
    return t * t * (3 - 2 * t)


def _rotations(joints, pose):
    """Rotation de chaque os dans le repère du monde au repos, parents traités avant leurs enfants."""
    local, total = {}, {}
    for name, parent, head, tail in joints:
        above = total.get(parent, Quaternion())
        value = pose.get(name, E())
        if isinstance(value, D):
            rest = (Vector(tail) - Vector(head)).normalized()
            turn = rest.rotation_difference(above.inverted() @ value.direction)
        elif isinstance(value, W):
            forward = value.toward
            up = value.up - forward * value.up.dot(forward)
            if up.length < 1e-4:
                up = Vector((0, 1, 0)) - forward * forward.y
            up.normalize()
            back = -forward
            matrix = Matrix((back.cross(up), back, up)).transposed()
            turn = above.inverted() @ matrix.to_quaternion()
        else:
            turn = Euler(tuple(math.radians(a) for a in value), 'XYZ').to_quaternion()
        local[name] = turn
        total[name] = above @ turn
    return local


def _frames(rig, solved, linear):
    """Valeurs de chaque os à chaque image, interpolées entre les poses clés."""
    frames, previous = {}, {}
    for (f0, q0, p0), (f1, q1, p1) in zip(solved, solved[1:]):
        for frame in range(f0, f1 + 1):
            t = (frame - f0) / (f1 - f0)
            t = t if linear else _ease(t)
            values = {}
            for bone in rig.pose.bones:
                rest = bone.bone.matrix_local.to_quaternion()
                turn = rest.inverted() @ q0[bone.name].slerp(q1[bone.name], t) @ rest
                if bone.name in previous:
                    turn.make_compatible(previous[bone.name])
                previous[bone.name] = turn.copy()
                key = f'{bone.name}@'
                shift = Vector(p0.get(key, (0, 0, 0))).lerp(Vector(p1.get(key, (0, 0, 0))), t)
                size = 1.0
                if bone.name == 'root':
                    size = p0.get('root*', 1.0) * (1 - t) + p1.get('root*', 1.0) * t
                values[bone.name] = (turn, rest.inverted() @ shift, size)
            frames[frame] = values
    return frames


def _apply(rig, values):
    for bone in rig.pose.bones:
        turn, shift, size = values[bone.name]
        bone.rotation_quaternion = turn
        bone.location = shift
        bone.scale = (size, size, size)


def _keep_above_floor(rig, frames):
    """Relève le personnage sur les images où un de ses points passerait sous le sol (roulade, chute)."""
    body = rig.children[0]
    for values in frames.values():
        _apply(rig, values)
        bpy.context.view_layer.update()
        evaluated = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = evaluated.to_mesh()
        points = numpy.empty(len(mesh.vertices) * 3, dtype=numpy.float32)
        mesh.vertices.foreach_get('co', points)
        lowest = float(points[2::3].min())
        evaluated.to_mesh_clear()
        if lowest < -0.004:
            rest = rig.pose.bones['root'].bone.matrix_local.to_quaternion()
            turn, shift, size = values['root']
            values['root'] = (turn, shift + rest.inverted() @ Vector((0, 0, -lowest)), size)


def clip(rig, joints, name, keys, stance, linear=False):
    """keys : [(image, pose)]. Une pose ne cite que ce qui change par rapport à la posture de repos `stance`."""
    poses = [(frame, {**stance, **pose}) for frame, pose in keys]
    solved = [(frame, _rotations(joints, pose), pose) for frame, pose in poses]
    # Calculé avant de créer l'action : sinon Blender réimposerait l'animation pendant la mesure.
    frames = _frames(rig, solved, linear)
    _keep_above_floor(rig, frames)

    rig.animation_data_create()
    action = bpy.data.actions.new(f'{name}.{rig.name}')
    rig.animation_data.action = action
    for frame, values in frames.items():
        _apply(rig, values)
        for bone in rig.pose.bones:
            for channel in ('rotation_quaternion', 'location', 'scale'):
                bone.keyframe_insert(channel, frame=frame)
    slot = rig.animation_data.action_slot
    rig.animation_data.action = None
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, action)
    strip.action_slot = slot
    for bone in rig.pose.bones:
        bone.rotation_quaternion = (1, 0, 0, 0)
        bone.location = (0, 0, 0)
        bone.scale = (1, 1, 1)
