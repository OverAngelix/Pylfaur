"""Décor des menus : citadelle de béton, de nuit, rendue en image (paysage et portrait).

Lancé par backdrop.ts : blender -b --python backdrop.py -- <dossier des images> <fichier des repères> [échantillons]
Écrit citadel-wide.webp, citadel-tall.webp et les repères (balises, projecteurs, porte) que le client anime par-dessus.
Repère de Blender : Z vers le haut, la citadelle regarde vers -Y.
"""

import json
import math
import random
import re
import sys

import bmesh
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

FRAMINGS = {
    # Paysage : la citadelle à droite, l'interface à gauche.
    'wide': dict(size=(2048, 1152), location=(-14, -46, 4), target=(-10, 0, 12), lens=25),
    # Portrait : la citadelle en haut, l'interface en bas.
    'tall': dict(size=(1152, 2048), location=(4, -58, 2), target=(0, 0, -4), lens=26),
}

STONE = 0x9a9189
STONE_DARK = 0x7a716a
METAL = 0x2a2628
ROCK = 0x2a2526
FAR = 0x171415
INK = 0x0b0a0d
GLOW = 0xff2a1a
GLOW_WARM = 0xff6a20
BANNER = 0x5a1010
SKY = [(0.0, 0x05070f), (0.45, 0x121632), (0.61, 0x34182a), (0.70, 0x82281a)]
OUTLINE = 2.6

rng = random.Random(7)
anchors = {'beacons': [], 'searchlights': [], 'gate': None}


def linear(color):
    def channel(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return (channel((color >> 16) & 255), channel((color >> 8) & 255), channel(color & 255), 1)


_materials = {}


def material(color, emit=0.0, rough=0.85, metal=0.0, alpha=1.0):
    key = (color, emit, rough, metal, alpha)
    if key in _materials:
        return _materials[key]
    m = bpy.data.materials.new(f'm{len(_materials)}')
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = linear(color)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = linear(color)
        bsdf.inputs['Emission Strength'].default_value = emit
    if alpha < 1:
        bsdf.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    _materials[key] = m
    return m


def setup_materials():
    global M_INK, M_STONE, M_STONE_DARK, M_METAL, M_GLOW, M_WARM, M_BANNER, M_ROCK
    M_INK = material(INK)
    M_INK.use_backface_culling = True
    M_STONE = material(STONE)
    M_STONE_DARK = material(STONE_DARK)
    M_METAL = material(METAL, rough=0.45, metal=0.2)
    M_GLOW = material(GLOW, emit=10)
    M_WARM = material(GLOW_WARM, emit=8)
    M_BANNER = material(BANNER, rough=0.9)
    M_ROCK = material(ROCK)


def mesh_object(bm, mat, location=(0, 0, 0), rotation=(0, 0, 0), outline=0.04):
    me = bpy.data.meshes.new('mesh')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('object', me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = location
    ob.rotation_euler = rotation
    ob.data.materials.append(mat)
    if outline > 0:
        # Contour encré : copie gonflée, retournée, qui ne montre que sa face arrière.
        ob.data.materials.append(M_INK)
        shell = ob.modifiers.new('ink', 'SOLIDIFY')
        shell.thickness = outline * OUTLINE
        shell.offset = 1
        shell.use_flip_normals = True
        shell.material_offset = 1
    return ob


def box(sx, sy, sz, location, mat, rotation=(0, 0, 0), bevel=0.0, outline=0.05):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, sz / 2), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, offset_type='OFFSET', segments=1, affect='EDGES', clamp_overlap=True)
    return mesh_object(bm, mat, location, rotation, outline)


def cone(r1, r2, height, sides, location, mat, outline=0.05, rotation=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r1, radius2=r2, depth=height)
    bmesh.ops.translate(bm, vec=(0, 0, height / 2), verts=bm.verts)
    return mesh_object(bm, mat, location, rotation, outline)


def sphere(radius, location, mat):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=radius)
    return mesh_object(bm, mat, location, outline=0)


def ogive(width, height, depth, location, mat):
    """Ouverture en arc brisé, épaisse selon Y."""
    spring = height - width * 0.8
    right = [(width / 2, 0), (width / 2, spring)]
    for i in range(1, 8):
        a = i / 8 * math.pi / 2
        right.append((width / 2 - width / 2 * (1 - math.cos(a)), spring + width * 0.8 * math.sin(a)))
    outline = right + [(0, height)] + [(-x, z) for x, z in reversed(right)]
    bm = bmesh.new()
    front = [bm.verts.new((x, -depth / 2, z)) for x, z in outline]
    back = [bm.verts.new((x, depth / 2, z)) for x, z in outline]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        bm.faces.new([front[i], front[j], back[j], back[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_object(bm, mat, location, outline=0)


def antenna(x, y, z, height):
    """Mât fin et sa balise, que le client fait clignoter."""
    box(0.12, 0.12, height, (x, y, z), M_METAL, outline=0.02)
    box(0.7, 0.08, 0.08, (x, y, z + height * 0.6), M_METAL, outline=0.015)
    tip = (x, y, z + height + 0.15)
    sphere(0.2, tip, M_GLOW)
    anchors['beacons'].append(tip)


def tower(x, y, radius, height, sides=8, searchlight=False):
    cone(radius * 1.08, radius, height, sides, (x, y, 0), M_STONE)
    cone(radius * 1.25, radius * 1.25, 0.5, sides, (x, y, height), M_METAL)
    for i in range(sides):
        a = (i + 0.5) / sides * 2 * math.pi
        box(0.5, 0.5, 0.7, (x + math.cos(a) * radius * 1.12, y + math.sin(a) * radius * 1.12, height + 0.5), M_STONE_DARK,
            rotation=(0, 0, a), outline=0.035)
    spire = radius * 3.2
    cone(radius * 0.95, 0.02, spire, sides, (x, y, height + 0.5), M_METAL)
    antenna(x, y, height + 0.5 + spire - 0.2, 1.6)
    for k in range(3):
        ogive(0.34, 0.9, 0.2, (x, y - radius * 0.99, height * (0.35 + k * 0.2)), M_GLOW)
    box(0.08, 0.08, height * 0.8, (x + radius * 0.7, y - radius * 0.72, height * 0.08), M_GLOW, outline=0)
    if searchlight:
        # Projecteur sur le chemin de ronde de la tour.
        head = (x, y - radius * 0.9, height + 0.9)
        box(0.6, 0.6, 0.4, (head[0], head[1], head[2] - 0.2), M_METAL, outline=0.02)
        sphere(0.22, head, material(0xfff0d0, emit=20))
        anchors['searchlights'].append(head)


def wall(x1, y1, x2, y2, height=4.0, thickness=1.2):
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    length = math.hypot(x2 - x1, y2 - y1)
    along_x = abs(x2 - x1) > abs(y2 - y1)
    sx, sy = (length, thickness) if along_x else (thickness, length)
    box(sx, sy, height, (cx, cy, 0), M_STONE, bevel=0.05)
    box(sx + (0 if along_x else 0.3), sy + (0.3 if along_x else 0), 0.25, (cx, cy, height), M_METAL, outline=0.035)
    count = int(length / 1.1)
    for i in range(count):
        t = -length / 2 + 0.55 + i * 1.1
        x, y = (cx + t, cy - 0.35) if along_x else (cx, cy + t)
        box(0.55, 0.55, 0.5, (x, y, height + 0.25), M_STONE_DARK, outline=0.035)
    if along_x:
        box(length * 0.96, 0.05, 0.12, (cx, cy - thickness / 2 - 0.03, height - 0.6), M_GLOW, outline=0)


def banner(x, y, z, width, height):
    box(width + 0.3, 0.12, 0.12, (x, y, z), M_METAL, outline=0.03)
    bm = bmesh.new()
    points = [(-width / 2, 0), (width / 2, 0), (width / 2, -height), (0, -height - width * 0.45), (-width / 2, -height)]
    bm.faces.new([bm.verts.new((px, 0, pz)) for px, pz in points])
    mesh_object(bm, M_BANNER, (x, y - 0.1, z), outline=0)
    box(0.08, 0.04, height * 0.7, (x, y - 0.14, z - height * 0.85), M_WARM, outline=0)
    d = width * 0.32
    box(d, 0.04, d, (x, y - 0.15, z - height * 0.55 - d / 2), M_WARM, rotation=(0, math.pi / 4, 0), outline=0)


def sigil(x, y, z, size):
    """Emblème projeté au-dessus de la porte : losange et chevrons de lumière."""
    holo = material(0xff5030, emit=6, alpha=0.75)
    s = size
    for (sx, sz, cx, cz, rot) in [
        (s, 0.12, -s * 0.35, s * 0.35, -math.pi / 4), (s, 0.12, s * 0.35, s * 0.35, math.pi / 4),
        (s, 0.12, -s * 0.35, -s * 0.35, math.pi / 4), (s, 0.12, s * 0.35, -s * 0.35, -math.pi / 4),
    ]:
        box(sx, 0.04, sz, (x + cx, y, z + cz), holo, rotation=(0, rot, 0), outline=0)
    for k in range(2):
        box(s * 0.5, 0.04, 0.1, (x - s * 0.14, y, z - 0.25 + k * 0.4), holo, rotation=(0, -math.pi / 5, 0), outline=0)
        box(s * 0.5, 0.04, 0.1, (x + s * 0.14, y, z - 0.25 + k * 0.4), holo, rotation=(0, math.pi / 5, 0), outline=0)
    # Faisceau du projecteur qui dessine l'emblème.
    beam = material(0xff5030, emit=1.0, alpha=0.05)
    cone(0.15, s * 0.9, z - 6.4, 12, (x, y + 0.3, 6.4), beam, outline=0)


def spur():
    """Éperon rocheux : la citadelle est posée sur la roche, rien ne flotte."""
    for i in range(14):
        a = i / 14 * 2 * math.pi
        r = 15 + rng.uniform(-2, 2)
        h = rng.uniform(40, 55)
        box(rng.uniform(6, 10), rng.uniform(6, 10), h, (math.cos(a) * r * 0.72 * (1 + 0.15 * (h - 40) / 15), math.sin(a) * r * 0.6, -h - rng.uniform(0, 3)),
            M_ROCK, rotation=(0, 0, rng.uniform(0, 3)), outline=0.08)
    box(30, 24, 2, (0, 0, -2), M_ROCK, bevel=0.3, outline=0.08)
    # Conduits d'énergie qui descendent la falaise.
    for x in (-6.5, -2.2, 3.5, 7.8):
        depth = rng.uniform(14, 26)
        box(0.12, 0.12, depth, (x, -12.2, -depth - 1.5), M_GLOW, outline=0)
        for k in range(3):
            box(0.4, 0.2, 0.4, (x, -12.25, -2.5 - k * depth / 3), M_WARM, outline=0)


def far_citadels():
    """Chaîne de montagnes, et au loin d'autres citadelles éclairées : les châteaux à piller."""
    far = material(FAR)
    peaks = []
    for i in range(12):
        x = -150 + i * 27 + rng.uniform(-8, 8)
        y = rng.uniform(110, 150)
        h = rng.uniform(22, 42)
        cone(rng.uniform(18, 34), 0.5, h, 5, (x, y, -60), far, outline=0, rotation=(0, 0, rng.uniform(0, 3)))
        peaks.append((x, y, -60 + h))
    light = material(GLOW, emit=14)
    for x, y, top in peaks[1::3]:
        box(2.2, 2.2, 9, (x, y - 4, top - 6), far, outline=0)
        cone(1.4, 0.05, 6, 4, (x, y - 4, top + 3), far, outline=0)
        for k in range(3):
            box(0.35, 0.2, 0.9, (x - 0.6 + k * 0.6, y - 5.2, top - 2 + (k % 2)), light, outline=0)
        sphere(0.35, (x, y - 4, top + 9.3), light)


def citadel():
    spur()
    s = 8.5
    wall(-s, -s, s, -s)
    wall(-s, s, s, s)
    wall(-s, -s, -s, s)
    wall(s, -s, s, s)
    for i, (x, y) in enumerate([(-s, -s), (s, -s), (-s, s), (s, s)]):
        tower(x, y, 1.7, 7.5, searchlight=i < 2)
    # Porte en ogive et son emblème projeté.
    box(4.4, 1.8, 6.2, (0, -s, 0), M_STONE_DARK, bevel=0.06)
    ogive(2.4, 3.8, 2.0, (0, -s - 0.05, 0), M_GLOW)
    anchors['gate'] = (0, -s - 1.2, 1.6)
    sigil(0, -s - 1.6, 8.6, 2.0)
    banner(-2.9, -s - 0.95, 5.6, 1.3, 3.2)
    banner(2.9, -s - 0.95, 5.6, 1.3, 3.2)
    # Donjon : blocs bruts en gradins, bandeaux lumineux, flèche gothique.
    box(8, 7, 10, (0, 2.5, 0), M_STONE, bevel=0.08)
    box(6.4, 5.6, 6, (0, 2.5, 10), M_STONE_DARK, bevel=0.08)
    box(4.6, 4, 5, (0, 2.5, 16), M_STONE, bevel=0.06)
    cone(3.3, 0.03, 9, 4, (0, 2.5, 21), M_METAL, rotation=(0, 0, math.pi / 4))
    antenna(0, 2.5, 29.6, 3.2)
    for z, w, d in [(10, 8, 7), (16, 6.4, 5.6), (21, 4.6, 4)]:
        box(w + 0.4, 0.2, 0.3, (0, 2.5 - d / 2 - 0.15, z - 0.15), M_METAL, outline=0.03)
        box(w * 0.9, 0.06, 0.08, (0, 2.5 - d / 2 - 0.05, z - 1.1), M_GLOW, outline=0)
    for i, z in enumerate([2.5, 11.5, 17.2]):
        n = [3, 2, 1][i]
        for k in range(n):
            ogive(0.7, 2.6 if i else 3.6, 0.3, (-(n - 1) * 1.1 + k * 2.2, 2.5 - [3.5, 2.8, 2.0][i] - 0.02, z), M_GLOW)
    # Panneaux à évents sur les flancs du donjon.
    for side in (-1, 1):
        for k in range(4):
            box(0.1, 1.2, 0.18, (side * 4.03, 1.2 + k * 0.0, 3 + k * 1.6), M_GLOW, outline=0)
    banner(-3.0, -1.1, 9.4, 1.6, 5.0)
    banner(3.0, -1.1, 9.4, 1.6, 5.0)
    tower(-5, 6, 1.4, 13)
    tower(5.5, 5.5, 1.2, 11)
    # Passerelle balisée.
    box(3.2, 7, 0.4, (0, -s - 4.5, -0.6), M_METAL, outline=0.04)
    for k in range(5):
        for x in (-1.5, 1.5):
            box(0.15, 0.15, 0.15, (x, -s - 1.5 - k * 1.5, -0.2), M_WARM, outline=0)


def dust():
    """Quelques poussières figées ; les braises animées sont dessinées par le client."""
    m = material(GLOW_WARM, emit=20)
    for _ in range(40):
        sphere(rng.uniform(0.03, 0.08), (rng.uniform(-20, 20), rng.uniform(-22, 10), rng.uniform(0, 26)), m)


def sky_and_moon():
    world = bpy.data.worlds.new('sky')
    bpy.context.scene.world = world
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    coords = nodes.new('ShaderNodeTexCoord')
    split = nodes.new('ShaderNodeSeparateXYZ')
    remap = nodes.new('ShaderNodeMapRange')
    remap.inputs['From Min'].default_value = 1.0
    remap.inputs['From Max'].default_value = -0.25
    ramp = nodes.new('ShaderNodeValToRGB')
    links.new(coords.outputs['Generated'], split.inputs[0])
    links.new(split.outputs['Z'], remap.inputs['Value'])
    links.new(remap.outputs['Result'], ramp.inputs['Fac'])
    elements = ramp.color_ramp.elements
    elements[0].position, elements[0].color = SKY[0][0], linear(SKY[0][1])
    elements[1].position, elements[1].color = SKY[-1][0], linear(SKY[-1][1])
    for position, color in SKY[1:-1]:
        elements.new(position).color = linear(color)
    links.new(ramp.outputs['Color'], nodes['Background'].inputs['Color'])
    # Lune pâle, sans anneau, entre le titre et la citadelle.
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=9)
    mesh_object(bm, material(0xd8c8c0, emit=0.5), (-4, 110, 52), outline=0)


def lights():
    scene = bpy.context.scene
    for name, color, energy, rotation in [
        ('key', 0xffb090, 0.6, (55, 0, 150)),
        ('rim', 0x6f86d8, 1.6, (60, 0, 200)),
    ]:
        data = bpy.data.lights.new(name, 'SUN')
        data.energy = energy
        data.color = linear(color)[:3]
        ob = bpy.data.objects.new(name, data)
        scene.collection.objects.link(ob)
        ob.rotation_euler = tuple(math.radians(a) for a in rotation)
    gate = bpy.data.lights.new('gate', 'POINT')
    gate.energy = 700
    gate.color = linear(0xff3a20)[:3]
    ob = bpy.data.objects.new('gate', gate)
    scene.collection.objects.link(ob)
    ob.location = (0, -12, 3)


def mist():
    m = bpy.data.materials.new('mist')
    tree = m.node_tree
    tree.nodes.remove(tree.nodes['Principled BSDF'])
    volume = tree.nodes.new('ShaderNodeVolumePrincipled')
    volume.inputs['Color'].default_value = linear(0x3a3048)
    volume.inputs['Density'].default_value = 0.0035
    tree.links.new(volume.outputs[0], tree.nodes['Material Output'].inputs['Volume'])
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(160, 160, 14), verts=bm.verts)
    mesh_object(bm, m, (0, 0, -9), outline=0)


def bloom(scene):
    tree = bpy.data.node_groups.new('compositing', 'CompositorNodeTree')
    scene.compositing_node_group = tree
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    layers = tree.nodes.new('CompositorNodeRLayers')
    glare = tree.nodes.new('CompositorNodeGlare')
    glare.inputs['Type'].default_value = 'Bloom'
    glare.inputs['Quality'].default_value = 'High'
    glare.inputs['Threshold'].default_value = 0.9
    glare.inputs['Strength'].default_value = 0.9
    glare.inputs['Size'].default_value = 0.7
    out = tree.nodes.new('NodeGroupOutput')
    tree.links.new(layers.outputs['Image'], glare.inputs['Image'])
    tree.links.new(glare.outputs['Image'], out.inputs[0])


def render(directory, name, framing, samples):
    scene = bpy.context.scene
    camera = scene.camera
    camera.location = framing['location']
    camera.data.lens = framing['lens']
    camera.rotation_euler = (Vector(framing['target']) - Vector(framing['location'])).to_track_quat('-Z', 'Y').to_euler()
    scene.render.resolution_x, scene.render.resolution_y = framing['size']
    scene.render.resolution_percentage = 100
    scene.eevee.taa_render_samples = samples
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = 82
    scene.render.filepath = f'{directory}/citadel-{name}.webp'
    bpy.context.view_layer.update()
    bpy.ops.render.render(write_still=True)

    def project(point):
        p = world_to_camera_view(scene, camera, Vector(point))
        return [round(p.x, 4), round(1 - p.y, 4)]

    return {
        'width': framing['size'][0],
        'height': framing['size'][1],
        'beacons': [project(p) for p in anchors['beacons']],
        'searchlights': [project(p) for p in anchors['searchlights']],
        'gate': project(anchors['gate']),
    }


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    directory, anchors_file = args[0], args[1]
    samples = int(args[2]) if len(args) > 2 else 32
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.view_settings.view_transform = 'AgX'
    setup_materials()
    citadel()
    far_citadels()
    dust()
    sky_and_moon()
    lights()
    mist()
    bloom(scene)
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    result = {name: render(directory, name, framing, samples) for name, framing in FRAMINGS.items()}
    text = re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]', r'[\1, \2]', json.dumps(result, indent=2))
    with open(anchors_file, 'w', encoding='utf-8') as f:
        f.write(text + '\n')
    print('décor écrit', directory)


main()
