"""An original mechanical balance for the Top That preview.
From the project root run Blender with -b --factory-startup -t 3 --python-exit-code 1
-P art/games/balance.py -- balance <output directory> [frame numbers].
"""
import sys
from pathlib import Path
from math import sin, cos, exp, pi

import bpy
from mathutils import Matrix, Vector

art = Path.cwd() / 'art'
for folder in ('games', 'benchmarks', 'scale'):
    sys.path.insert(0, str(art / folder))
import bench
import workshop
import tabletop

args = sys.argv[sys.argv.index('--')+1:]
if len(args) < 2 or args[0] != 'balance':
    raise ValueError('Use -- balance <staging folder> [frames]')
out = Path(args[1])
out.mkdir(exist_ok=True, parents=True)
frames = [int(n) for n in args[2:]] or range(16)
scene = bench.scene
groups = {}
move = Matrix.Translation
spin = lambda a: Matrix.Rotation(a, 4, 'Z')
pivot = Vector((0, 1.384, 0))
hinge = {s: Vector((s * 1.602, 1.272, -.021)) for s in (-1,1)}


def group(name):
    before = set(scene.objects)
    bench.mount()
    bench.batches.clear()
    groups[name] = [(obj, Matrix.Identity(4)) for obj in set(scene.objects)-before]


def place(name, transform):
    for obj, rest in groups[name]:
        obj.matrix_world = transform @ rest


def load(name, shape, side, yaw, scale):
    # The same moulds as To Scale. Align their bases with the bowl seats.
    workshop.parts.clear()
    normal = Matrix.Rotation(-1.321, 4, 'X')
    pan = move((side * 1.602, -.794, .054))
    with workshop.at(rz=yaw, scale=scale):
        shape()
    scene.view_layers[0].update()
    rest = pan @ normal @ move((-.055 if side<0 else -.056,0,-.093))
    groups[name] = [(obj,rest @ obj.matrix_world.copy()) for obj in workshop.parts]


def pose(i):
    # A descending cup loads the right pan. Under-damped rotation around the
    # bearing, with the endpoints driving two freely suspended pans.
    t = i / 12
    hit = 2 / 12
    fall = min(1, t / hit)
    dt = max(0, t-hit)
    beam = -.14 + exp(-4.45*dt) * (.295*cos(10.2*dt) + .093*sin(10.2*dt))
    bounce = .38*(1-fall*fall) + .07*max(0,1-((dt-.074)/.074)**2)
    rotation = move(pivot) @ spin(beam) @ move(-pivot)
    for key in ('beam','pointer'):
        place(key,rotation)
    for s, key, load_key in [(-1,'left','duck'),(1,'right','cup')]:
        p = hinge[s]
        swing = (.062 if s>0 else -.036)*exp(-3.24*dt)*sin(16*dt)
        pan = move(rotation @ p) @ spin(swing) @ move(-p)
        place(key, pan)
        place(load_key, pan @ move((0,bounce if s>0 else 0,0)))
    scene.view_layers[0].update()


bench.scales(group)
load('duck',tabletop.duck,-1,-.63,1.20)
load('cup',tabletop.mug,1,-.30,.982)
bench.render(384,384,density=70,samples=24,still=False)
for i in frames:
    path = out / f'balance-{i:02d}.png'
    if not 0 <= i < 16 or path.exists():
        raise ValueError(f'Invalid frame or existing output: {path}')
    pose(i)
    scene.render.filepath = str(path.resolve())
    bpy.ops.render.render(write_still=True)
