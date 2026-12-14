"""Personnages : un squelette, une peau pondérée et des animations décrites par poses.

Repère : Z vers le haut, le personnage regarde vers -Y ; sa droite est donc vers -X.

Une pose associe :
  à un os          E(x, y, z) rotation en degrés ; D(x, y, z) direction vers laquelle pointer ;
                   W(vers, haut) orientation d'une main qui tient une arme ;
  à « ik:main/pied » IK(x, y, z) point que le poignet ou la cheville doit atteindre ; GRIP seconde main sur l'arme ;
  à « os@ »        un déplacement ; « scale:os » une taille ; « follow:os » FOLLOW_HAND pour suivre la main droite.

Les directions et les cibles sont données dans le repère du personnage : elles tournent avec lui (tourbillon, roulade).
"""

import math

import bpy
import numpy
from mathutils import Euler, Matrix, Quaternion, Vector

import kit

GRIP = 'grip'
FOLLOW_HAND = 'follow-hand'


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


class IK:
    """pole : de quel côté plie l'articulation (coude ou genou)."""

    def __init__(self, x, y, z, pole=None, weight=1.0):
        self.target = Vector((x, y, z))
        self.pole = Vector(pole) if pole else None
        self.weight = weight


LIMBS = {
    'thighR': ('shinR', 'footR', (0, -1, 0)),
    'thighL': ('shinL', 'footL', (0, -1, 0)),
    'armR': ('forearmR', 'handR', (-0.7, 0.8, -0.3)),
    'armL': ('forearmL', 'handL', (0.7, 0.8, -0.3)),
}


class Character:
    def __init__(self, joints):
        self.joints = list(joints)
        self.part = kit.Part()
        self.weights = []
        # Point de la paume par où passe une poignée, pour chaque main.
        self.grips = {}

    def joint(self, name, parent, head, tail):
        self.joints.append((name, parent, tuple(head), tuple(tail)))

    def add(self, weights, bm, color, **options):
        """weights : un nom d'os (pièce rigide) ou une liste de {os: poids}, un par sommet de la forme."""
        count = len(bm.verts)
        each = [{weights: 1.0}] * count if isinstance(weights, str) else list(weights)
        self.part.add(bm, color, **options)
        self.weights += each

    def limb(self, bone, start, end, r0, r1, color, sides=8, **options):
        a, b = Vector(start), Vector(end)
        length = (b - a).length
        profile = [(0, -r0 * 0.85), (r0 * 0.62, -r0 * 0.62), (r0 * 0.94, -r0 * 0.18), (r0, length * 0.18), (r1, length * 0.82),
                   (r1 * 0.94, length + r1 * 0.18), (r1 * 0.62, length + r1 * 0.62), (0, length + r1 * 0.85)]
        turn = Vector((0, 0, 1)).rotation_difference((b - a).normalized()).to_euler()
        options.setdefault('smooth', True)
        self.add(bone, kit.lathe(profile, sides), color, at=tuple(a), rotate=tuple(turn), **options)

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
        for index, weights in enumerate(self.weights):
            for bone_name, weight in weights.items():
                groups[bone_name].add([index], weight, 'REPLACE')
        body.parent = rig
        body.modifiers.new('rig', 'ARMATURE').object = rig
        return rig


def _ease(t):
    return t * t * (3 - 2 * t)


def _mix(a, b, t):
    """Valeur entre deux poses. Deux natures différentes sont mélangées après résolution."""
    if a is None and b is None:
        return None
    if isinstance(a, IK) or isinstance(b, IK):
        if isinstance(a, IK) and isinstance(b, IK):
            pole = a.pole.lerp(b.pole, t) if a.pole and b.pole else a.pole or b.pole
            mixed = IK(0, 0, 0, weight=a.weight + (b.weight - a.weight) * t)
            mixed.target, mixed.pole = a.target.lerp(b.target, t), pole
            return mixed
        if a is None or b is None:
            solid, weight = (b, t) if a is None else (a, 1 - t)
            mixed = IK(0, 0, 0, weight=solid.weight * weight)
            mixed.target, mixed.pole = solid.target, solid.pole
            return mixed
    if isinstance(a, E) and isinstance(b, E):
        return E(*(x + (y - x) * t for x, y in zip(a, b)))
    if isinstance(a, D) and isinstance(b, D):
        step = Quaternion().slerp(a.direction.rotation_difference(b.direction), t)
        return D(*(step @ a.direction))
    if isinstance(a, W) and isinstance(b, W):
        return W(a.toward.slerp(b.toward, t, b.toward), a.up.slerp(b.up, t, b.up))
    if t <= 0:
        return a
    if t >= 1:
        return b
    return ('mix', a, b, t)


class _Solver:
    def __init__(self, character):
        self.joints = character.joints
        self.grips = character.grips
        self.head = {name: Vector(head) for name, _, head, _ in self.joints}
        self.rest = {name: (Vector(tail) - Vector(head)).normalized() for name, _, head, tail in self.joints}
        self.length = {name: (Vector(tail) - Vector(head)).length for name, _, head, tail in self.joints}

    def turn(self, name, value, above, root):
        """Rotation locale (dans les axes du monde au repos) que demande une valeur de pose."""
        if value is None:
            return Quaternion()
        if isinstance(value, tuple) and value and value[0] == 'mix':
            _, a, b, t = value
            return self.turn(name, a, above, root).slerp(self.turn(name, b, above, root), t)
        if isinstance(value, D):
            return self.rest[name].rotation_difference(above.inverted() @ (root @ value.direction))
        if isinstance(value, W):
            forward = value.toward
            up = value.up - forward * value.up.dot(forward)
            if up.length < 1e-4:
                up = Vector((0, 1, 0)) - forward * forward.y
            up.normalize()
            back = -forward
            matrix = Matrix((back.cross(up), back, up)).transposed()
            return above.inverted() @ (root @ matrix.to_quaternion())
        return Euler(tuple(math.radians(a) for a in value), 'XYZ').to_quaternion()

    def bend(self, start, target, upper, lower, pole):
        """Directions des deux segments pour que leur extrémité atteigne la cible."""
        a, b = self.length[upper], self.length[lower]
        reach = target - start
        distance = min(max(reach.length, abs(a - b) + 1e-4), a + b - 1e-4)
        axis = reach.normalized()
        side = pole - axis * pole.dot(axis)
        side = side.normalized() if side.length > 1e-4 else Vector((0, -1, 0))
        cosine = max(-1.0, min(1.0, (a * a + distance * distance - b * b) / (2 * a * distance)))
        first = axis * cosine + side * math.sqrt(1 - cosine * cosine)
        second = (start + axis * distance - (start + first * a)).normalized()
        return first, second

    def solve(self, pose):
        local, total, position, pending = {}, {}, {}, {}
        for name, parent, head, _ in self.joints:
            above = total.get(parent, Quaternion())
            root = total.get('root', Quaternion())
            shift = Vector(pose.get(f'{name}@', (0, 0, 0)))
            origin = position.get(parent, Vector()) + above @ (Vector(head) - self.head.get(parent, Vector()) + shift)

            if f'follow:{name}' in pose and pose[f'follow:{name}']:
                wanted = position['handR'] + total['handR'] @ (self.grips['R'] - self.head['handR'])
                shift += above.inverted() @ (wanted - origin)
                origin = wanted
            position[name] = origin

            value = pose.get(name, E())
            turn = self.turn(name, value, above, root)

            goal = pose.get(f'ik:{LIMBS[name][1]}') if name in LIMBS else None
            if goal is not None:
                lower, end, default_pole = LIMBS[name]
                if goal == GRIP:
                    # La seconde main se referme sur la poignée, derrière la première.
                    weapon = total['handR']
                    point = position['handR'] + weapon @ (self.grips['R'] + Vector((0, 0.07, 0)) - self.head['handR'])
                    target = point - weapon @ (self.grips['L'] - self.head['handL'])
                    pole, weight = root @ Vector(default_pole), 1.0
                elif isinstance(goal, tuple) and goal[0] == 'mix':
                    _, a, b, t = goal
                    solid, weight = (a, 1 - t) if isinstance(a, IK) else (b, t)
                    target = position.get('root', Vector()) + root @ solid.target
                    pole = root @ (solid.pole or Vector(default_pole))
                else:
                    target = position.get('root', Vector()) + root @ goal.target
                    pole, weight = root @ (goal.pole or Vector(default_pole)), goal.weight
                first, second = self.bend(origin, target, name, lower, pole)
                wanted = self.rest[name].rotation_difference(above.inverted() @ first)
                turn = turn.slerp(wanted, weight)
                pending[lower] = (second, weight)
                pending[end] = weight
            if name in pending and isinstance(pending[name], tuple):
                second, weight = pending[name]
                turn = turn.slerp(self.rest[name].rotation_difference(above.inverted() @ second), weight)
            elif name in pending and name.startswith('foot'):
                # Le pied reste à plat, orienté comme le corps.
                flat = above.inverted() @ (root @ self.turn(name, value, Quaternion(), Quaternion()))
                turn = turn.slerp(flat, pending[name])
            elif name == 'handL' and pose.get('ik:handL') == GRIP:
                turn = above.inverted() @ total['handR']

            local[name] = (turn, shift, pose.get(f'scale:{name}', 1.0))
            total[name] = above @ turn
        return local


def _frames(character, rig, keys, stance, linear):
    solver = _Solver(character)
    poses = [(frame, {**stance, **pose}) for frame, pose in keys]
    frames, previous = {}, {}
    for (f0, p0), (f1, p1) in zip(poses, poses[1:]):
        names = set(p0) | set(p1)
        for frame in range(f0, f1 + 1):
            t = (frame - f0) / (f1 - f0)
            t = t if linear else _ease(t)
            pose = {}
            for key in names:
                a, b = p0.get(key), p1.get(key)
                if key.endswith('@'):
                    pose[key] = Vector(a or (0, 0, 0)).lerp(Vector(b or (0, 0, 0)), t)
                elif key.startswith('scale:'):
                    pose[key] = (1.0 if a is None else a) * (1 - t) + (1.0 if b is None else b) * t
                elif key.startswith('follow:'):
                    pose[key] = a if t < 0.5 else b
                elif key.startswith('ik:') and (a == GRIP or b == GRIP):
                    pose[key] = GRIP if (a if t < 0.5 else b) == GRIP else (a if t < 0.5 else b)
                elif key.startswith('ik:'):
                    pose[key] = _mix(a, b, t)
                else:
                    pose[key] = _mix(E() if a is None else a, E() if b is None else b, t)
            values = {}
            for name, (turn, shift, size) in solver.solve(pose).items():
                rest = rig.pose.bones[name].bone.matrix_local.to_quaternion()
                quaternion = rest.inverted() @ turn @ rest
                if name in previous:
                    quaternion.make_compatible(previous[name])
                previous[name] = quaternion.copy()
                values[name] = (quaternion, rest.inverted() @ shift, max(0.001, size))
            frames[frame] = values
    return frames


def _apply(rig, values):
    for bone in rig.pose.bones:
        turn, shift, size = values[bone.name]
        bone.rotation_quaternion = turn
        bone.location = shift
        bone.scale = (size, size, size)


def _keep_above_floor(rig, frames, rolling):
    """Relève le personnage sur les images où un de ses points passerait sous le sol (roulade, chute).

    Pendant les images `rolling`, il est aussi rabattu : il roule au sol au lieu de planer."""
    body = rig.children[0]
    # L'arme ne compte pas : une lame qui effleure le sol ne doit pas soulever tout le personnage.
    loose = {group.index for group in body.vertex_groups if group.name in ('weapon', 'nock', 'arrow', 'orb')}
    solid = numpy.array([not any(g.group in loose and g.weight > 0.5 for g in vertex.groups) for vertex in body.data.vertices])
    for frame, values in frames.items():
        _apply(rig, values)
        bpy.context.view_layer.update()
        evaluated = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = evaluated.to_mesh()
        points = numpy.empty(len(mesh.vertices) * 3, dtype=numpy.float32)
        mesh.vertices.foreach_get('co', points)
        lowest = float(points[2::3][solid].min())
        evaluated.to_mesh_clear()
        if lowest < -0.006 or (frame in rolling and lowest > 0.006):
            rest = rig.pose.bones['root'].bone.matrix_local.to_quaternion()
            turn, shift, size = values['root']
            values['root'] = (turn, shift + rest.inverted() @ Vector((0, 0, -lowest)), size)


def clip(character, rig, name, keys, stance, linear=False, floor=False, rolling=range(0)):
    """keys : [(image, pose)]. Une pose ne cite que ce qui change par rapport à la posture `stance`."""
    # Calculé avant de créer l'action : sinon Blender réimposerait l'animation pendant les mesures.
    frames = _frames(character, rig, keys, stance, linear)
    if floor:
        _keep_above_floor(rig, frames, rolling)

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
