"""Pip discovers a football on the Play deck. Render in Blender 5.2.

blender -b --factory-startup -t 3 --python-exit-code 1 -P art/games/paw.py -- .cache/paw-frames
"""
from pathlib import Path
import math
import os
import sys

ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(args) != 1 or ROOT / '.cache' not in Path(args[0]).resolve().parents:
    raise ValueError('Use -- <new staging directory under .cache>')
folder = Path(args[0]).resolve()
folder.mkdir(parents=True, exist_ok=False)

sys.dont_write_bytecode = True
for key in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[key] = '3'
sys.path.insert(0, str(ROOT / 'art' / 'scale'))

import bpy
import numpy as np
from mathutils import Matrix, Vector
import ball, cat, sdf, studio

# Match the fitted deck camera. One stage square spans 1 / unit model units.
sc = studio.new_scene()
studio.setup_render(sc, 512, 512, samples=40, threads=3)
sc.render.use_persistent_data = True
sc.render.use_file_extension = True
sc.cycles.transparent_max_bounces = 16
pitch = math.asin(.28 * math.sqrt(3) / .90)
cam = studio.OrthoCam(sc, elev=math.degrees(pitch))
unit = .34
span = 1 / unit
cam.ob.data.ortho_scale = span
cam.ob.location = Vector(.054 * span * cam.up - 40 * cam.fwd)
studio.sprite_rig(sc)
catdata = cat.build(yaw=-23, voxel=.0065, view_dir=-cam.fwd)
football = ball.build(voxel=.006)

# Mirror the whole model hierarchy to face the ball. Local +X is forward.
pip = catdata['root']
pivot = studio.empty('Pip on deck')
pivot.scale.x = -1
pivot.location.x = .145 * span
pip.parent = pivot
b = football['root']
radius = .117 * span
b.scale = (radius * 2,) * 3
for part in football['objects']:
    part.location.z = -.5
bpy.context.view_layer.update()

body = catdata['objects'][0]
rigid = [(ob, ob.matrix_local.copy()) for ob in catdata['objects'][1:]]
verts = body.data.vertices
orig = np.empty(len(verts) * 3, dtype=np.float32)
verts.foreach_get('co', orig)
orig = orig.reshape(-1, 3)
x, y, z = orig.T


def ramp(lo, hi, t):
    u = np.clip((t-lo)/(hi-lo), 0, 1)
    return u*u*(3-2*u)


def joint(mask, center, **turn):
    q = sdf.rot(**turn)
    return ((orig-center) @ q.T + center - orig) * mask[:, None]


head = ramp(.39, .62, z) * ramp(.015, .18, x)
tail = ramp(.45, .64, z) * ramp(-.255, -.395, x)
paw = ramp(.075, .13, x) * ramp(.005, -.045, y) * ramp(.39, .21, z)
shoulder = np.array([.215, -.1, .365])
neck = np.array([.34, -.012, .675])


def shade(name, rx, ry, density, layer):
    """Ground contact fades to full transparency before the plane ends."""
    bpy.ops.mesh.primitive_plane_add(size=2)
    ob = bpy.context.object
    ob.name = name
    ob.scale = (rx, ry, 1)
    ob.location.z = .0001 * layer
    ob.visible_shadow = ob.visible_glossy = ob.visible_diffuse = False
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()

    def node(kind):
        return tree.nodes.new('ShaderNode' + kind)

    co = node('TexCoord')
    distance = node('VectorMath')
    distance.operation = 'LENGTH'
    tree.links.new(co.outputs['Object'], distance.inputs[0])
    curve = node('ValToRGB')
    curve.color_ramp.interpolation = 'EASE'
    center, edge = curve.color_ramp.elements
    center.color = (density,) * 3 + (1,)
    edge.color = (0, 0, 0, 1)
    edge.position = .96
    tree.links.new(distance.outputs['Value'], curve.inputs[0])
    mix = node('MixShader')
    ink = node('Emission')
    ink.inputs[0].default_value = (.018, .009, .037, 1)
    for i, source in enumerate([curve, node('BsdfTransparent'), ink]):
        tree.links.new(source.outputs[0], mix.inputs[i])
    tree.links.new(mix.outputs[0], node('OutputMaterial').inputs[0])
    ob.data.materials.append(mat)
    return ob, center


floor = []
for j, (xx, yy) in enumerate([(.30, -.10), (.196, .1), (-.288, -.128), (-.152, .128)]):
    ob, a = shade('paw', .132, .091, .62, j+1)
    ob.location.xy = (pip.matrix_world @ Vector((xx, yy, 0))).xy
    floor.append((ob, a))
broad, _ = shade('underbelly', .60, .288, .32, 5)
broad.location.xy = (.45, .036)
core, _ = shade('contact', .255, .208, .90, 6)
cast, _ = shade('penumbra', .48, .334, .52, 7)

# Head roll, nod, yaw, foreleg lift, tail fan (degrees), ball X (stage fraction).
KEYS = [
 (-4,-17,-11,0,-4,.3607), (-5,-18,-11,0,-1,.3607),
 (3,4,7,0,7,.3607), (10,15,19,0,17,.3607), (14,14,21,0,8,.3607),
 (8,15,20,13,-5,.3607), (3,10,18,35,-12,.3607), (0,7,21,52,-9,.3607),
 (-3,7,25,67,2,.3531), (-4,12,28,62,12,.331),
 (-1,18,29,42,15,.315), (4,19,28,16,9,.303),
 (9,14,24,0,2,.295), (13,2,16,0,-5,.291),
 (7,-12,0,0,-4,.29), (4,-17,-10,0,0,.29)]

SUPPORT = [0, 0, .08, .25, .52, .85, 1, 1, 1, .95, .8, .67, .35, .12, 0, 0]


def pose(i):
    roll, nod, yaw, lift, swish, bx = KEYS[i]
    angles = dict(rx=roll, ry=nod, rz=yaw)
    # Transfer weight to the far foreleg before the near paw leaves the deck.
    transfer = np.array([0, .043, -.017]) * SUPPORT[i]
    coords = (orig + transfer * ramp(.08, .39, z)[:, None] * ramp(-.39, .08, x)[:, None]
              + joint(head, neck, **angles)
              + joint(tail, [-.395, 0, .50], ry=swish, rx=swish*.67)
              + joint(paw, shoulder, ry=-lift))
    verts.foreach_set('co', np.asarray(coords, dtype=np.float32).ravel())
    body.data.update()
    # The glass eyes, nose and whiskers stay rigid relative to the head.
    hm = Matrix.Translation(Vector(neck))
    hm = Matrix.Translation(Vector(transfer)) @ hm @ Matrix(sdf.rot(**angles).tolist()).to_4x4() @ hm.inverted()
    for ob, m in rigid:
        ob.matrix_local = hm @ m

    by = -.054 / math.sin(pitch) * span
    b.location = ((bx-.5)*span, by, radius)
    b.rotation_euler.y = (bx-.29) / .117  # traveled distance / radius
    foot = pip.matrix_world @ Vector((np.array([.30, -.10, .047])-shoulder) @ sdf.rot(ry=-lift).T + shoulder)
    floor[0][0].location.xy = foot.xy
    opacity = .62 * max(0, 1-(foot.z-.047)*4)
    floor[0][1].color = (opacity,) * 3 + (1,)
    core.location.xy = (b.location.x+.026, b.location.y-.052)
    cast.location.xy = (b.location.x+.15, b.location.y+.047)

    # Measure the control mesh against the ideal sphere before subdivision.
    m = np.array(pip.matrix_world)
    world = coords @ m[:3, :3].T + m[:3, 3]
    delta = np.linalg.norm(world - np.array(b.location), axis=1) - radius
    fixed = (z < .03) & (paw < .01)
    if np.abs(orig[fixed] - coords[fixed]).max() >= 1e-6:
        raise ValueError(f'Sliding paw at pose {i}')
    gap = delta[paw > .9].min() * 512 * unit
    if (i in (7, 8) and abs(gap) > .25) or delta.min() * 512 * unit < -.25:
        raise ValueError(f'Check contact at pose {i}')
    print(f'Pose {i:02} paw clearance {gap:.3f} px', flush=True)


for i in range(16):
    pose(i)
    sc.render.filepath = str(folder / f'{i:02}.png')
    if 'FINISHED' not in bpy.ops.render.render(write_still=True):
        raise RuntimeError(f'Could not render pose {i}')
