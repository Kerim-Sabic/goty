"""Build the sealed hand-off letter in a fresh cache directory. See docs/secret-letter.md."""
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
cache = Path(__file__).resolve().parents[2] / '.cache'
if len(args) != 1 or cache not in Path(args[0]).resolve().parents:
    raise ValueError('Pass -- <new directory under .cache>')
dest = Path(args[0]).resolve()
dest.mkdir(parents=True, exist_ok=False)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 18
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = True
scene.render.threads_mode = 'FIXED'
scene.render.threads = 2
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.world = bpy.data.worlds.new('Cool fill')
scene.world.color = (0.36, 0.43, 0.58)


def light(position, energy, size, color):
    bpy.ops.object.light_add(type='AREA', location=position)
    lamp = bpy.context.object
    lamp.rotation_euler = (-Vector(position)).to_track_quat('-Z', 'Y').to_euler()
    lamp.data.shape = 'DISK'
    lamp.data.size = size
    lamp.data.energy = energy
    lamp.data.color = color


light((-3, 4, 5), 485, 3.4, (1, 0.90, 0.77))
light((3, -1, 3), 135, 3, (0.64, 0.81, 1))
light((2, 3, -2), 520, 2, (1, 0.71, 0.43))
bpy.ops.object.camera_add(location=(0, 0, 8))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 4.25


def mat(name, color, roughness=0.45, metallic=0):
    material = bpy.data.materials.new(name)
    inputs = material.node_tree.nodes['Principled BSDF'].inputs
    rgb = tuple((int(color[i:i+2], 16) / 255) ** 2.2 for i in (0, 2, 4))
    inputs['Base Color'].default_value = (*rgb, 1)
    inputs['Roughness'].default_value = roughness
    inputs['Metallic'].default_value = metallic
    return material


paper = mat('Cotton', 'fff1d1')
fold = mat('Ivory', 'ffdc9f')
edge = mat('Honey', 'cf8138')
gold = mat('Brass', 'ffb126', 0.29, 0.52)
shine = mat('Gold leaf', 'ffda65', 0.28, 0.39)
wax = mat('Vermilion', 'eb353c', 0.29)
pool = mat('Stamp', 'be2038', 0.37)
teal = mat('Peacock', '009692', 0.34)
sea = mat('Sea glass', '16d0bb', 0.36)

root = bpy.data.objects.new('Under seal', None)
scene.collection.objects.link(root)
root.rotation_euler = tuple(map(radians, (12, -11, 11)))


def attach(obj, material):
    obj.parent = root
    obj.data.materials.append(material)


def outline(points, rounding):
    path = [Vector((x, y, 0)) for x, y in points]
    if sum(a.x*b.y - b.x*a.y for a, b in zip(path, path[1:] + path[:1])) < 0:
        path.reverse()
    if not rounding:
        return path
    # Quadratic corners. Stop short of the midpoint on each short edge.
    rounded = []
    for i, b in enumerate(path):
        a, c = path[i-1], path[(i+1) % len(path)]
        a = b + (a-b) * min(0.49, rounding / (a-b).length)
        c = b + (c-b) * min(0.49, rounding / (c-b).length)
        for j in range(9):
            u = j / 8
            rounded.append(a*(1-u)**2 + b*(2*u*(1-u)) + c*u*u)
    return rounded


def slab(name, points, z, thickness, bevel, material, rounding=0):
    """Extrude down from face height z and soften the perimeter."""
    path = outline(points, rounding)
    n = len(path)
    vertices = [(p.x, p.y, dz+z) for dz in (-thickness, 0) for p in path]
    faces = [list(reversed(range(n))), list(range(n, 2*n))]
    for i in range(n):
        j = (i+1) % n
        faces.append((i, j, n+j, n+i))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    rim = obj.modifiers.new('Eased edges', 'BEVEL')
    rim.width = bevel
    rim.segments = 4
    rim.use_clamp_overlap = True
    rim.angle_limit = 0.45
    obj.modifiers.new('Norms', 'WEIGHTED_NORMAL')
    attach(obj, material)


def pill(name, x, y, w, h, z, thickness, bevel, material, corner):
    rect = [(x+dx*w/2, y+dy*h/2) for dx, dy in [(-1,-1), (1,-1), (1,1), (-1,1)]]
    slab(name, rect, z, thickness, bevel, material, corner)


def line(name, points, radius, material, loop=False):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = 4
    curve.use_fill_caps = True
    spline = curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for knot, co in zip(spline.points, points):
        knot.co = (*co, 1)
    spline.use_cyclic_u = loop
    obj = bpy.data.objects.new(name, curve)
    scene.collection.objects.link(obj)
    attach(obj, material)


def disc(name, x, y, z, radius, depth, material):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=radius, depth=depth,
                                       location=(x, y, z-depth/2))
    obj = bpy.context.object
    attach(obj, material)
    rim = obj.modifiers.new('Round', 'BEVEL')
    rim.width = 0.012
    rim.segments = 3
    obj.modifiers.new('Norms', 'WEIGHTED_NORMAL')


def glint(x, y, z, radius, material):
    points = []
    for i in range(8):
        scale = 0.42 if i % 2 else 1
        points.append((x+cos(i*pi/4)*radius*scale, y+sin(i*pi/4)*radius*scale))
    slab('Palm glint', points, z, 0.023, 0.006, material, 0.01)


def waxring(angle):
    r = 0.673 + 0.026*sin(7*angle) + 0.012*cos(11*angle) + 0.015*cos(4*angle)
    return r*cos(angle), r*sin(angle)-0.115


pill('Envelope', 0, 0, 3.38, 2.40, 0.035, 0.26, 0.093, fold, 0.23)
pill('Paper', 0, 0, 3.34, 2.36, 0.076, 0.12, 0.045, paper, 0.18)
slab('Lower fold', [(-1.66, -1.18), (-1.66, -1.02), (0, 0.21), (1.66, -1.02), (1.66, -1.18)],
         0.145, 0.076, 0.03, fold, 0.14)
slab('Gilt flap', [(-1.66, 1.18), (1.66, 1.18), (1.66, 0.93), (0, -0.41), (-1.66, 0.93)],
         0.226, 0.093, 0.035, edge, 0.16)
slab('Flap', [(-1.66, 1.19), (1.66, 1.19), (1.66, 0.96), (0, -0.33), (-1.66, 0.96)],
         0.278, 0.086, 0.039, paper, 0.16)

# Two fishtails tucked beneath the flap.
for d in [-1, 1]:
    slab('Ribbon', [(d*x, y) for x, y in [(0.05, -0.31), (0.38, -0.16), (0.86, -0.98), (0.53, -0.76), (0.4, -1.105)]],
         0.24, 0.079, 0.017, teal, 0.04)
    line('Selvedge', [(0.39*d, -0.31, 0.244), (0.73*d, -0.84, 0.244)],
         0.014, sea)

# Raised rim around a recessed impression.
slab('Wax edge', [waxring(i*2*pi/128) for i in range(128)],
         0.435, 0.175, 0.071, wax)
disc('Impression', 0, -0.115, 0.448, 0.553, 0.055, pool)
line('Wax rim', [(0.538*cos(i*pi/48), -0.115+0.538*sin(i*pi/48), 0.454) for i in range(96)],
         0.036, wax, True)

# Nobody's raised hand with a glint in the palm.
pill('Palm', 0.024, -0.211, 0.531, 0.426, 0.514, 0.078, 0.034, shine, 0.13)
for i, h in enumerate([0.27, 0.355, 0.308, 0.222]):
    pill('Finger', -0.176+i*0.136, -0.025+h/2, 0.129, h+0.065, 0.512, 0.076, 0.032, shine, 0.064)
slab('Thumb', [(-0.169, -0.082), (-0.33, 0.044), (-0.403, -0.014), (-0.365, -0.137), (-0.174, -0.35)],
         0.512, 0.075, 0.026, shine, 0.076)
pill('Cuff', 0.023, -0.467, 0.411, 0.079, 0.512, 0.067, 0.024, gold, 0.04)
glint(0.016, -0.196, 0.533, 0.145, paper)

scene.render.filepath = str(dest / 'seal.png')
bpy.ops.render.render(write_still=True)
