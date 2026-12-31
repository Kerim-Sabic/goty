"""Two modeled globe markers. Run Blender in background with --factory-startup -t 2 -P art/touchdown/pins.py."""
import bpy
import math
from mathutils import Vector
from pathlib import Path

OUT = Path(__file__).resolve().parents[2]/'assets'/'touchdown'
OUT.mkdir(exist_ok=True,parents=True)
s = bpy.data.scenes.new('Airmail')
bpy.context.window.scene = s
s.world = bpy.data.worlds.new('Diffuse sky')
s.world.node_tree.nodes['Background'].inputs[0].default_value = (.62,.77,1.,1.)
s.world.node_tree.nodes['Background'].inputs[1].default_value = .85
s.render.engine = 'CYCLES'
s.cycles.device = 'CPU'
s.cycles.samples = 18
s.cycles.use_denoising = True
s.view_settings.view_transform='Standard'
s.render.film_transparent = True
s.render.resolution_percentage = 100
s.render.resolution_x = s.render.resolution_y = 400
s.render.image_settings.file_format='WEBP'
s.render.image_settings.color_mode='RGBA'
s.render.image_settings.quality=99

def material(name,color,metal=.0):
    m = bpy.data.materials.new(name)
    shader = m.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*[(v/255)**2.2 for v in bytes.fromhex(color)],1)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = .22
    return m

gold = material('Sun gold','ffac17',.54)
red = material('Cherry lacquer','f61f3e',.16)
cream = material('Porcelain','ffefc6')
metal = material('Gunmetal','163260',.6)
turquoise = material('Sea glass','07a982',.12)
white = material('Ice','e0fcff',.18)
for pos,strength,size in [((-5,-4,6),780,4),((3,0,4),370,2),((1,4,1),610,3)]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    lamp=bpy.context.object
    lamp.data.energy=strength
    lamp.data.shape='DISK'
    lamp.data.size=size
    lamp.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(0,-9,0),rotation=(math.pi/2,0,0))
s.camera=bpy.context.object
s.camera.data.type='ORTHO'
s.camera.data.ortho_scale=4.1

def finish(m):
    obj=bpy.context.object
    obj.data.materials.append(m)
    for polygon in obj.data.polygons:
        polygon.use_smooth=True

def rod(bottom,top,rb,rt,m):
    bpy.ops.mesh.primitive_cone_add(vertices=48,radius1=rb,radius2=rt,depth=top-bottom,location=(0,0,(bottom+top)/2))
    finish(m)
def ball(x,y,z,r,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=56,ring_count=32,radius=r,location=(x,y,z))
    finish(m)
def ring(z,r,d,m,y=0):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=d,major_segments=56,minor_segments=16,
        rotation=(math.pi/2,0,0),location=(0,y,z))
    finish(m)
def render(name):
    s.render.filepath=str(OUT/(name+'.webp'))
    bpy.ops.render.render(write_still=True)
    for obj in s.objects:
        if obj.type=='MESH':
            obj.hide_render=True

# Film-space tip (0.50,0.976) and eye (0.50,0.098).
rod(-1.95,-.23,.009,.155,metal)
rod(-.77,-.22,.14,.258,gold)
ball(0,0,.38,.98,red)
ring(.38,1,.11,gold)
ring(1.65,.225,.103,gold)
ball(-.35,-.885,.72,.126,white)
render('pin')

# The flag's pole is centered on x=0, with the pennant to the right.
rod(-1.95,1.67,.07,.065,metal)
rod(-1.54,1.64,.082,.08,gold)
ball(0,0,1.68,.16,gold)
ball(0,0,-1.65,.18,turquoise)
for lo,hi,mat in [(0,.12,cream),(.12,.88,turquoise),(.88,1,cream)]:
    verts=[]
    for i in range(33):
        t=i/32
        for v in [lo,hi]:
            x = .02 + 1.86*t
            wave = math.sin(t*6.3)
            z = 1.49 + wave*.13 - .32*t - (1.56-.24*t)*v
            verts.append((x,.32*wave,z))
    data=bpy.data.meshes.new('Wind')
    data.from_pydata(verts,[],[(j,j+1,j+3,j+2) for j in range(0,64,2)])
    data.materials.append(mat)
    obj=bpy.data.objects.new('Silk',data)
    s.collection.objects.link(obj)
    obj.modifiers.new('Hem','SOLIDIFY').thickness=.045
render('flag')
