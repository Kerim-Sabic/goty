"""Physical survey instrument. Output for shot B01 03, in front of the canal.
Orthographic, front normal +Z. One world unit per 100 nominal delivery px.
Place the full portrait capture into [690,1230) x [60,1020) unmodified.
Blender -b --factory-startup -P creative/animatics/cycles_device.py
  -P creative/animatics/survey_case.py -- shell01
"""
import sys
from math import radians, pi, sin, cos
from pathlib import Path
import argparse

import bpy
from mathutils import Vector

args = argparse.ArgumentParser()
args.add_argument('take')
args.add_argument('--double', action='store_true')
args.add_argument('--samples', type=int, default=32)
args.add_argument('--plain', action='store_true')
opts = args.parse_args(sys.argv[sys.argv.index('--')+1:])
base = Path(__file__).resolve().parents[2]/'.cache/quality/amrudin/film'
out = (base / opts.take).resolve()
if out.parent != base.resolve():
    raise ValueError('Give a single new take name')
out.mkdir(parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.cycles.samples = opts.samples
s.cycles.max_bounces = 5
s.cycles.sample_clamp_indirect = 2
s.cycles.use_denoising = True
s.render.film_transparent = True
s.render.resolution_x, s.render.resolution_y = (3840,2160) if opts.double else (1920,1080)
s.render.resolution_percentage = 100
s.render.image_settings.file_format = 'PNG'
s.render.image_settings.color_mode = 'RGBA'
s.render.image_settings.color_depth = '16'
s.view_settings.view_transform = 'Khronos PBR Neutral'
s.view_settings.exposure = -.5
s.world = bpy.data.worlds.new('Opal')
s.world.color = (.42,.55,.71)

def pigment(name, colour, metal=0, rough=.44):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = tuple((v/255)**2.2 for v in bytes.fromhex(colour)) + (1,)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    return m

case = pigment('Verdigris','146266',.35,.28)
ink = pigment('Lacquer','092A37',.17,.34)
black = pigment('Gasket','091922',.14)
gold = pigment('Gilded','FFCC6B',.76,.28)
brass = pigment('Milled brass','DB953B',.67,.37)
cedar = pigment('Red cedar','973E24',.05,.46)
lip = pigment('Amber','FFC550',.53,.32)
mint = pigment('Glass','5BF0CD',.29,.25)
enamel = pigment('Coral enamel','C4432D',.1,.31)

def xyz(x,y,z):
    return (x/100, y/100, z/100)

def finish(o,name,mat,r):
    o.name = name
    o.data.materials.append(mat)
    if r:
        bevel = o.modifiers.new('Eased edges','BEVEL')
        bevel.width = r/100
        bevel.segments = 4
        bevel.limit_method = 'ANGLE'
        bevel.angle_limit = .48
        bevel.harden_normals = True
        o.modifiers.new('Plane normals','WEIGHTED_NORMAL')
    return o

def block(name,mat,x,y,z,w,h,d,r=1,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz(x,y,z))
    o = bpy.context.object
    o.scale = xyz(w,h,d)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.z = angle
    return finish(o,name,mat,r)

def plug(name,mat,x,y,z,rad,high,r=1,n=40):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=rad/100,depth=high/100,location=xyz(x,y,z))
    return finish(bpy.context.object,name,mat,r)

def panel(mat,z,w,h,d,r,edge):
    # Continuous bent skirt. Rounding in plan is independent of its thickness.
    verts, faces = [], []
    for zz in [z-d,z]:
        for i in range(4):
            a = (i+.5)*pi/2
            cx,cy = (1 if cos(a)>0 else -1)*(w/2-r), (1 if sin(a)>0 else -1)*(h/2-r)
            for j in range(13):
                b = (i+j/12)*pi/2
                verts.append(xyz(cx+r*cos(b),cy+r*sin(b),zz))
    n = len(verts)//2
    faces.extend([tuple(reversed(range(n))),tuple(range(n,2*n))])
    for i in range(n):
        j = (i+1)%n
        faces.append((i,j,j+n,i+n))
    mesh = bpy.data.meshes.new('Bent lamination')
    mesh.from_pydata(verts,[],faces)
    o = bpy.data.objects.new('Inlay',mesh)
    s.collection.objects.link(o)
    finish(o,'Inlay',mat,edge)

panel(ink,0,633,1051,30,46,7)
panel(cedar,5,631,1047,19,44,5)
panel(brass,13,622,1040,16,38,5)
panel(gold,16,610,1028,8,32,3)
panel(case,18,602,1020,7,29,2)
panel(ink,21,566,986,8,12,3)
panel(lip,24,557,978,8,10,2)
panel(black,26,548,968,7,6,2)
for sx in [-1,1]:
    for sy in [-1,1]:
        x,y = sx*287,sy*497
        plug('Eyelet',ink,x,y,18,9,3)
        plug('Pin',gold,x,y,20,7,5,1.7)
        block('Slot',brass,x,y,22.45,8,1.7,.48,.2,angle=.61*sx*sy)
        if not opts.plain:
            # Brass straps bend over the case, never over the game.
            x,y = sx*305,sy*379
            block('Shoulder',ink,x,y,1,33,104,33,5)
            block('Binding',brass,x,y,7,32,91,35,6)
            block('Facing',lip,x,y,22,29,77,8,3)
            for offset in [-27,27]:
                plug('Stud',gold,x,y+offset,26,5,4,1.3,10)
            for offset in [-12,-4,4,12]:
                block('Grip',brass,x,y+offset,26,22,2.25,1,.45)
    for j in range(-7,8):
        w = 8 if j%5==0 else 4
        block('Tick',gold if j%5==0 else mint,sx*(285+w/2),24*j,18.32,w,1.75,1,.45)

# A stamped blossom follows the island's five petal crest.
for sy in [-1,1]:
    y = sy*502
    for sx in [-1,1]:
        block('Fillet',brass,136*sx,y,18.6,220,2.2,1,.4)
        block('Facet',lip,253*sx,y,19,6,6,2,.7,pi/4)
    plug('Socket',ink,0,y,18,15,5,2)
    plug('Rim',gold,0,y,21,13.5,5,1)
    plug('Face',case,0,y,23.2,11,2,.8)
    for k in range(5):
        a = (k/5+.25)*2*pi
        plug('Petal',enamel,5.1*cos(a),y+5.1*sin(a),24.5,3.55,2,.7,18)
    plug('Pollen',gold,0,y,26,3.4,3,1.4)

bpy.ops.object.camera_add(location=(0,0,17))
s.camera = bpy.context.object
s.camera.data.type = 'ORTHO'
s.camera.data.ortho_scale = 19.2
for pos, span, watts, col in [
    ((-5,5,8),5,1080,(1,.8,.56)),((4,-3,3),8,300,(.56,.83,1)),
    ((1,8,2),3,610,(1,.73,.44)),((-8,-5,2),2,260,(1,.55,.24))]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    lamp=bpy.context.object
    lamp.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    lamp.data.shape='DISK'
    lamp.data.size=span
    lamp.data.energy=watts
    lamp.data.color=col
s.render.filepath=str(out/'instrument.png')
bpy.ops.render.render(write_still=True)
