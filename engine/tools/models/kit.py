"""Boîte à outils des modèles : formes, couleurs par sommet, animations et export GLB.

Repère de Blender : 1 unité = 1 case, Z vers le haut, la face avant des objets regarde vers -Y
(vers la caméra une fois dans le jeu).
"""

import json
import math
import random
import struct

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

FPS = 30
INK = 'ink'

_materials = {}


def reset():
    """Scène vide avant chaque modèle, pour qu'aucun ne dépende du précédent."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    _materials.clear()


def linear(color):
    def channel(value):
        c = value / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (channel((color >> 16) & 255), channel((color >> 8) & 255), channel(color & 255))


def shade(color, factor):
    """Éclaircit (factor > 1) ou assombrit une couleur 0xRRGGBB."""
    r, g, b = ((color >> 16) & 255, (color >> 8) & 255, color & 255)
    return (min(255, int(r * factor)) << 16) | (min(255, int(g * factor)) << 8) | min(255, int(b * factor))


# --- Formes -----------------------------------------------------------------

def box(sx, sy, sz, bevel=0.0, segments=1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=bevel, offset_type='OFFSET',
                        segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True)
    return bm


def cylinder(radius, depth, sides=16, top=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=radius,
                          radius2=radius if top is None else top, depth=depth)
    return bm


def ball(radius, detail=2, squash=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=radius)
    bmesh.ops.scale(bm, vec=(1, 1, squash), verts=bm.verts)
    return bm


def prism(points, depth, axis='y'):
    """Polygone extrudé. axis='y' : points (x, z) ; axis='x' : points (y, z)."""
    bm = bmesh.new()

    def at(point, offset):
        a, b = point
        return (a, offset, b) if axis == 'y' else (offset, a, b)

    front = [bm.verts.new(at(p, -depth / 2)) for p in points]
    back = [bm.verts.new(at(p, depth / 2)) for p in points]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(len(points)):
        j = (i + 1) % len(points)
        bm.faces.new((front[j], front[i], back[i], back[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def disc(radius, sides=6):
    """Pastille d'une seule face, tournée vers +Z : un trou de coffrage pour quelques triangles."""
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, radius=radius, segments=sides)
    return bm


def lathe(profile, sides=16):
    """Pièce tournée autour de Z. profile : [(rayon, z)] de bas en haut ; un rayon nul ferme la forme en pointe."""
    bm = bmesh.new()
    rings = []
    for radius, z in profile:
        if radius <= 0:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((radius * math.cos(2 * math.pi * i / sides), radius * math.sin(2 * math.pi * i / sides), z))
                          for i in range(sides)])
    for low, high in zip(rings, rings[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            corners = [low[i % len(low)], low[j % len(low)], high[j % len(high)], high[i % len(high)]]
            bm.faces.new(list(dict.fromkeys(corners)))
    for ring in (rings[0], rings[-1]):
        if len(ring) > 1:
            bm.faces.new(ring)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def jitter(bm, amount, seed):
    rng = random.Random(seed)
    for v in bm.verts:
        v.co += Vector((rng.uniform(-amount, amount), rng.uniform(-amount, amount), rng.uniform(-amount, amount)))
    return bm


# --- Assemblage --------------------------------------------------------------

class Part:
    """Géométrie fusionnée d'un nœud : un seul maillage, donc très peu d'appels de dessin."""

    def __init__(self, ink=0.0):
        self.ink = ink
        self.verts = []
        self.faces = []
        self.colors = []
        self.materials = []
        self.smooth = []

    def add(self, bm, color, at=(0, 0, 0), rotate=(0, 0, 0), material='paint', smooth=False, edge=None, ink=None, scale=None):
        """`edge` colore les tranches d'un prisme (carton) ; `ink` force ou retire le contour encré."""
        transform = Matrix.Translation(at) @ Euler(rotate).to_matrix().to_4x4()
        if scale:
            # Mise à l'échelle autour de l'axe vertical de la pièce, avant de la placer (les tours gardent leur hauteur).
            bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
        bm.transform(transform)
        bm.normal_update()
        bm.verts.index_update()
        outline = self.ink if ink is None else ink
        base = len(self.verts)
        self.verts.extend(tuple(v.co) for v in bm.verts)
        axis = (transform.to_3x3() @ Vector((0, 1, 0))).normalized()
        for face in bm.faces:
            self.faces.append([base + v.index for v in face.verts])
            side = edge is not None and abs(face.normal.dot(axis)) < 0.5
            self.colors.append(linear(edge if side else color))
            self.materials.append(material)
            self.smooth.append(smooth)
        if outline > 0:
            # Coque retournée : une copie un peu gonflée, vue seulement de l'intérieur, dessine le trait.
            base = len(self.verts)
            self.verts.extend(tuple(v.co + v.normal * outline) for v in bm.verts)
            for face in bm.faces:
                self.faces.append([base + v.index for v in reversed(face.verts)])
                self.colors.append((0.0, 0.0, 0.0))
                self.materials.append(INK)
                self.smooth.append(False)
        bm.free()
        return self


def strut(part, start, end, width, color, material='paint'):
    """Barre carrée d'un point à un autre : fissure, piste, câble."""
    a, b = Vector(start), Vector(end)
    direction = b - a
    turn = Vector((1, 0, 0)).rotation_difference(direction.normalized()).to_euler()
    part.add(box(direction.length + width * 0.6, width, width), color, at=tuple((a + b) / 2), rotate=tuple(turn),
             material=material, ink=0)


def trail(part, points, width, color, material='paint'):
    for start, end in zip(points, points[1:]):
        strut(part, start, end, width, color, material)


def _material(key):
    if key in _materials:
        return _materials[key]
    mat = bpy.data.materials.new(key)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nodes = mat.node_tree.nodes
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = 0.85
    if key == 'paint' or key == 'metal':
        vertex = nodes.new('ShaderNodeVertexColor')
        vertex.layer_name = 'Col'
        mat.node_tree.links.new(vertex.outputs['Color'], shader.inputs['Base Color'])
        if key == 'metal':
            shader.inputs['Roughness'].default_value = 0.4
            shader.inputs['Metallic'].default_value = 0.35
    elif key == INK:
        shader.inputs['Base Color'].default_value = (0.004, 0.003, 0.005, 1)
        shader.inputs['Roughness'].default_value = 1
        shader.inputs['Specular IOR Level'].default_value = 0
    else:  # 'glow:ff8a2a' : lumière propre
        color = linear(int(key.split(':')[1], 16))
        shader.inputs['Base Color'].default_value = (color[0] * 0.2, color[1] * 0.2, color[2] * 0.2, 1)
        shader.inputs['Emission Color'].default_value = (*color, 1)
        shader.inputs['Emission Strength'].default_value = 1
    _materials[key] = mat
    return mat


def glow(color):
    return f'glow:{color:06x}'


def node(name, part=None, parent=None, at=(0, 0, 0), rotate=(0, 0, 0)):
    mesh = None
    if part is not None:
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(part.verts, [], part.faces)
        keys = sorted(set(part.materials))
        for key in keys:
            mesh.materials.append(_material(key))
        for polygon, key, smooth in zip(mesh.polygons, part.materials, part.smooth):
            polygon.material_index = keys.index(key)
            polygon.use_smooth = smooth
        colors = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        for polygon, color in zip(mesh.polygons, part.colors):
            for loop in polygon.loop_indices:
                colors.data[loop].color = (*color, 1)
        if any(part.smooth):
            mesh.set_sharp_from_angle(angle=math.radians(40))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = at
    obj.rotation_euler = rotate
    return obj


def instance(source, parent=None, at=(0, 0, 0), rotate=(0, 0, 0)):
    """Copie qui partage le maillage (les nœuds enfants suivent) : le fichier ne grossit pas."""
    copy = source.copy()
    bpy.context.scene.collection.objects.link(copy)
    copy.parent = parent
    copy.location = at
    copy.rotation_euler = rotate
    for child in source.children:
        instance(child, copy, child.location.copy(), child.rotation_euler.copy())
    return copy


def animate(obj, clip, keys, linear=False):
    """keys : [(image, {'location' | 'rotation_euler' | 'scale': valeur})]. Les pistes de même nom forment un seul clip."""
    rest = {attr: getattr(obj, attr).copy() for attr in ('location', 'rotation_euler', 'scale')}
    obj.animation_data_create()
    action = bpy.data.actions.new(f'{clip}.{obj.name}')
    obj.animation_data.action = action
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR' if linear else 'BEZIER'
    for frame, values in keys:
        for attr, value in values.items():
            setattr(obj, attr, value)
            obj.keyframe_insert(attr, frame=frame)
    slot = obj.animation_data.action_slot
    obj.animation_data.action = None
    track = obj.animation_data.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, int(keys[0][0]), action)
    strip.action_slot = slot
    for attr, value in rest.items():
        setattr(obj, attr, value)


def export(path):
    textured = any(node.type == 'TEX_IMAGE' for mat in bpy.data.materials if mat.users and mat.node_tree for node in mat.node_tree.nodes)
    # `keep_anim_armature` : sans lui, un os immobile mais hors de sa pose de repos (des doigts fermés sur un arc)
    # perdrait sa piste et reviendrait ouvert.
    images = {'export_image_format': 'JPEG', 'export_jpeg_quality': 82, 'export_optimize_animation_size': True,
              'export_optimize_animation_keep_anim_armature': True} if textured else {}
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_apply=True,
        export_animation_mode='NLA_TRACKS', export_texcoords=textured, export_normals=True,
        export_cameras=False, export_lights=False, **images,
    )
    hidden = bpy.context.scene.get('hidden_bones', '')
    if hidden:
        _shrink_nodes(path, hidden.split(','))


def _shrink_nodes(path, names):
    """Réduit des os à rien par défaut : une animation qui ne les cite pas les laisse invisibles."""
    with open(path, 'rb') as file:
        data = file.read()
    length = struct.unpack_from('<I', data, 12)[0]
    document = json.loads(data[20:20 + length])
    for node_ in document['nodes']:
        if node_.get('name') in names:
            node_['scale'] = [0.001, 0.001, 0.001]
    text = json.dumps(document, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    rest = data[20 + length:]
    header = struct.pack('<4sIIII', b'glTF', 2, 20 + len(text) + len(rest), len(text), 0x4E4F534A)
    with open(path, 'wb') as file:
        file.write(header + text + rest)
