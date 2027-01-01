"""B01 14–17. Run in Blender from the game root. One dock unit = 10 metres."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
from math import cos, sin, pi, exp, sqrt
import sys
import time

sys.dont_write_bytecode = True
for var in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):
    os.environ[var] = '2'
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('stage_five', ROOT/'art/lantern-fair/fair.py')
F = importlib.util.module_from_spec(spec)
spec.loader.exec_module(F)
import sculpt as S
import petalreach as P

cli = argparse.ArgumentParser()
cli.add_argument('take')
cli.add_argument('--frames',default='936,959,960,979,1007,1008,1068,1128,1190,1247')
cli.add_argument('--gate',choices=['W','V','both'],default='both')
cli.add_argument('--unit',type=int,default=20)
cli.add_argument('--samples',type=int,default=4)
cli.add_argument('--configured-gpu',action='store_true')
cli.add_argument('--check',action='store_true')
cli.add_argument('--wide',nargs=4,type=float,default=(738,60,444,960))
cli.add_argument('--tall',nargs=4,type=float,default=(96,0,888,1920))
a = cli.parse_args(sys.argv[sys.argv.index('--')+1:])
base = (ROOT/'.cache/quality/mesa/film/fair').resolve()
out = (base/a.take).resolve()
if out.parent != base or F.STUDY:
    raise ValueError('Use a fresh take name other than a')
out.mkdir(parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.render.fps = 24
s.frame_start,s.frame_end = 936,1247
s.render.threads_mode = 'FIXED'
s.render.threads = 2
s.render.use_persistent_data = True
s.render.image_settings.file_format = 'PNG'
s.render.image_settings.color_mode = 'RGB'
s.render.resolution_percentage = 100
s.cycles.device = 'GPU' if a.configured_gpu else 'CPU'
s.cycles.samples = a.samples
s.cycles.use_denoising = True
s.cycles.denoising_use_gpu = False
s.cycles.max_bounces = 3
s.cycles.diffuse_bounces = 1
s.cycles.glossy_bounces = 2
s.cycles.sample_clamp_indirect = 3
s.view_settings.view_transform = 'Khronos PBR Neutral'
s.view_settings.exposure = -.56
U = 10
V = Vector
sea = -.085
lamp = V((0,-.043,.252))
mirror = V((0,-.043,2*sea-.252))
koi = V((.034,-.026,.759))
boss = V((-2.18,-2.84,3.78))

def obj(name,data=None):
    o = bpy.data.objects.new(name,data)
    s.collection.objects.link(o)
    return o

def group(name,scale=U):
    before = set(s.objects)
    S.finish()
    anchor = obj(name)
    anchor.scale = (scale,)*3
    for o in set(s.objects)-before-{anchor}:
        o.parent = anchor
        o.name = name+' detail'
    return anchor

# Reuse the final five-stage construction without its atlas camera/device setup.
# Partition the hanging paper so the pivot stays on the top hub.
original = F.paper
swing = []
def paper(x,y,z,r,col=F.FIRE):
    S.finish()
    pivot = V((x,y,z+.082*r))
    with S.place(*(-pivot)):
        original(x,y,z,r,col)
    node = group('Silk ribs',1)
    node.location = pivot
    swing.append((node,x,z))

F.paper = paper
F.build(5)
F.paper = original
dock = obj('Pavilion')
dock.scale = (U,)*3
for o in list(s.objects):
    if o!=dock and o.parent is None:
        o.parent = dock
        if o.type=='LIGHT':
            o.data.energy *= U*U*.58
            o.data.shadow_soft_size *= U
for col,level,colors in [
    (F.FIRE,3.3,[(.65,.012,.003),(1,.105,.003),(1,.72,.12)]),
    (F.WICK,4.5,[(1,.114,.003),(1,.29,.003),(1,.88,.29)]),
    (F.PINK,2.2,[(.45,.002,.04),(1,.01,.02),(1,.28,.04)]),
    (F.AQUA,3,[(0,.33,.38),(.015,.65,.62),(.22,1,.75)])]:
    S.material(col).node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=level
    F.translucent(col,colors)

# Two staggered banks. The authored floor includes its own waterfall and trees.
for k,x,y,r in [(1,-1.68,1.13,.81),(6,1.75,1.42,.92),(4,-1.28,3.21,1.16),
                (7,1.33,3.74,1.04),(3,-.24,5.71,1),(0,2.98,5.32,.86),
                (2,-3.21,4.32,.83),(5,-3.43,2.11,.79)]:
    P.rng.seed(455*6+k)
    P.rng2.seed(2099*6+k)
    with S.place(x,y,.023,r):
        P.floor(k)
        P.tiles[k](k)
town=group('Petalreach')
# Distant ridge, stepped away from the line of the koi.
for j in range(19):
    x = j*1.19-10
    h = .8+.71*cos(j*1.34)+.39*sin(j*.6)
    S.disc('415779',x,9+.53*sin(j),-.22,1.13,h+.35,.63,8,.09)
    S.ball('3A797F',x,9+.53*sin(j),h+.07,.74,.78,.33)
ridge=group('Ridge')
# The upper landing is a set piece, outside the playable tiles.
with S.place(*boss):
    S.disc(F.BARK,0,0,-3.89,.089,3.88,n=12)
    for z in (-.36,-.26,-.094):
        S.disc(F.GOLD,0,0,z,.106,.039,n=16)
    S.ball('*F3AC39',0,0,0,.127,detail=3)
    S.ring(F.EDGE,0,0,-.06,.115,.009)
    S.rod(F.WOOD,(-3,0,-.22),(0,0,-.22),.049)
    S.rod(F.GOLD,(-3,0,-.169),(0,0,-.169),.009)
lookout=group('Lookout newel')

# Spring petals carry the breeze along the banks. No new interactive props.
buds=[]
for j,(x,y,r) in enumerate([(-1.43,-.52,.138),(1.5,-.66,.136),(-.81,-1.3,.077),
        (.72,-1.47,.057),(-1.1,-2.6,.19),(1.8,-2.3,.145),(-3.08,-1,.24),
        (3.31,.04,.2),(-.46,1.45,.087),(.55,2.09,.071),(.06,3.85,.09)]):
    S.disc('=187957',0,0,-.01,r,.021,n=16,ratio=.8)
    P.blossom(0,0,.019,r*.76,P.FLOWER,angle=j)
    for k in range(3):
        S.ball(P.BLUSH,r*(1.3+k*.6),r*.71*cos(k+j),.003,.02,.012,.004)
    buds.append((group('Floating spring'),x,y))

# Moving capillary normals on a true reflective surface.
S.box('=0D8092',0,0,sea-.1,250,250,.1,0)
group('Canal')
tree = S.material('=0D8092').node_tree
n,L = tree.nodes,tree.links
bs = n['Principled BSDF']
bs.inputs['Roughness'].default_value=.085
bs.inputs['Metallic'].default_value=.36
bs.inputs['Coat Weight'].default_value=.55
waves = n.new('ShaderNodeTexNoise')
waves.noise_dimensions = '4D'
waves.inputs['Scale'].default_value=1
waves.inputs['Detail'].default_value=2
stretch = n.new('ShaderNodeVectorMath')
stretch.operation='MULTIPLY'
stretch.inputs[1].default_value=(.68,2.8,1)
L.new(n.new('ShaderNodeNewGeometry').outputs['Position'],stretch.inputs[0])
L.new(stretch.outputs[0],waves.inputs[0])
bump = n.new('ShaderNodeBump')
bump.inputs['Strength'].default_value=.32
bump.inputs['Distance'].default_value=.047
L.new(waves.outputs['Fac'],bump.inputs['Height'])
L.new(bump.outputs[0],bs.inputs['Normal'])

s.world=bpy.data.worlds.new('Blue hour')
s.world.use_nodes=True
n,L=s.world.node_tree.nodes,s.world.node_tree.links
bg=n['Background']
bg.inputs[0].default_value=(.29,.58,.99,1)
bg.inputs[1].default_value=.48
alt=n.new('ShaderNodeSeparateXYZ')
L.new(n.new('ShaderNodeTexCoord').outputs['Normal'],alt.inputs[0])
sky=n.new('ShaderNodeValToRGB')
sky.color_ramp.elements[0].color=(.42,.69,1.22,1)
sky.color_ramp.elements[1].position=.36
sky.color_ramp.elements[1].color=(.11,.27,.66,1)
sky.color_ramp.elements.new(.13).color=(.24,.48,1.02,1)
# Grazing peach stripe on the horizon, with cooler opposite wall in the water.
offset=n.new('ShaderNodeMath')
offset.operation='ADD'
offset.inputs[1].default_value=.21
sky.color_ramp.elements.new(.205).color=(1.23,.86,.69,1)
sky.color_ramp.elements.new(.29).color=(.37,.62,1,1)
L.new(alt.outputs[2],offset.inputs[0])
L.new(offset.outputs[0],sky.inputs[0])
L.new(sky.outputs[0],bg.inputs[0])
# Finite haze behind the dock to keep the receipt and brass punchy.
fogmat=bpy.data.materials.new('Blue distance')
fogmat.use_nodes=True
fn=fogmat.node_tree.nodes
fogmat.node_tree.links.clear()
fog=fn.new('ShaderNodeVolumeScatter')
fog.inputs['Density'].default_value=.0045
fog.inputs['Color'].default_value=(.57,.68,.94,1)
fogmat.node_tree.links.new(fog.outputs[0],fn['Material Output'].inputs['Volume'])
bpy.ops.mesh.primitive_cube_add(size=2,location=(0,80,16))
haze=bpy.context.object
haze.scale=(155,69,46)
haze.data.materials.append(fogmat)
s.cycles.volume_bounces=1
for name,kind,xyz,power,color,size in [
    ('Rim','SUN',(-.42,-.36,.83),3.15,(1,.68,.39),.12),
    ('Lantern key','AREA',(-2,-3,4),10900,(1,.78,.59),27),
    ('Lake','AREA',(3,-2,2.5),3000,(.45,.71,1),35)]:
    o=obj(name,bpy.data.lights.new(name,kind))
    o.location=V(xyz)*U
    o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    o.data.energy=power
    o.data.color=color
    if kind=='SUN': o.data.angle=size
    else:
        o.data.shape='DISK'
        o.data.size=size
        o.visible_glossy=False
    if name in ('Lantern key','Rim'):
        # Keep the town's key off the foreground post. A separate, softer
        # rim gives the brass a consistent glint against the next shot.
        stage=bpy.data.collections.new(name+' receivers')
        post=bpy.data.collections.new(name+' post') if kind=='SUN' else None
        for surface in s.objects:
            if surface.type!='MESH': continue
            if surface.parent!=lookout:
                stage.objects.link(surface)
            elif post:
                post.objects.link(surface)
        o.light_linking.receiver_collection=stage
        if post:
            local=obj('Screened rim',o.data.copy())
            local.matrix_world=o.matrix_basis
            local.data.energy=power*.57
            local.light_linking.receiver_collection=post

if a.unit<=36:
    for o in s.objects:
        for modifier in o.modifiers:
            if modifier.type=='BEVEL': modifier.segments=1

cam=obj('Fair',bpy.data.cameras.new('Fair'))
s.camera=cam
cam.data.clip_end=600
cam.data.sensor_width=cam.data.sensor_height=36
cam.data.dof.use_dof=True
cam.data.dof.aperture_fstop=1.6

def ease(x):
    x=max(0,min(1,x))
    return x*x*(3-2*x)

def move(t):
    for j,(bud,x,y) in enumerate(buds):
        bud.location=U*V((x+.019*t,y-.023*t,sea+.004*sin(2.9*t+j)))
        bud.rotation_euler=(.025*cos(2.9*t+j),.02*sin(2*t+j),j*.32+.06*t)
    waves.inputs['W'].default_value=.47*t
    for node,x,z in swing:
        # A light breeze comes across the water. Leave the centre seal behind its badge.
        node.rotation_euler.y=(.01 if abs(x)<.01 else .072)*sin(3.2*t-2*x+z)*ease(t*2)

def shot(f,g):
    # The match insert is a separate water unit. Clear its reverse angle.
    for parent in (town,ridge,lookout):
        for o in parent.children:
            o.hide_render=f<960
    haze.hide_render=f<960
    tall=g=='V'
    w,h=(9,16) if tall else (16,9)
    s.render.resolution_x,s.render.resolution_y=w*a.unit,h*a.unit
    c=cam.data
    c.sensor_fit='VERTICAL' if tall else 'HORIZONTAL'
    c.shift_x=c.shift_y=0
    c.lens=50
    if f<960:
        # Match the lamp badge in the actual receipt. Rack forward out of the inlay.
        x,y,boxw,boxh=a.tall if tall else a.wide
        u=(x+.5*boxw)/(w*120)
        v=(y+boxh*1123.5/2532)/(h*120)
        d=1920*50/(36*(boxw*356/390/2.47))
        p=ease((f-936)/23)
        d=1/((1-p)/d+p/(5.46 if tall else 3.76))
        c.shift_x=(.5-u)*w/16*(1-p)
        c.shift_y=(v-.5)*h/16*(1-p)
        angle=.325-.066*p
        aim=V((0,-.127-.218*.064,.274)).lerp(lamp+V((0,0,.115)),p)
        eye=aim+V((0,-cos(angle),sin(angle)))*d
        focus=aim
    elif f<1008:
        # Stay on the same bank. Virtual depth of the reflection sets focus.
        t=(f-960)/47
        up=ease((t-.09)/.83)
        eye=V((-.11+.15*up,-(3.06 if tall else 1.88)+.13*up,.163+.42*up))
        aim=mirror.lerp(koi,up)
        focus=aim
    else:
        # The first crane leg clears the roof, then the second banks west to the lookout.
        t=(f-1008)/239
        p=ease((f-1008)/120)
        q=ease((f-1128)/119)
        c.lens=50-15*ease((f-1008)/46)-3*q
        yaw=.42 if tall else .36
        down=.68 if tall else .62
        forward=V((sin(yaw)*cos(down),cos(yaw)*cos(down),-sin(down)))
        right=V((cos(yaw),-sin(yaw),0))
        above=right.cross(forward)
        stop=boss-1.27*(forward-right*(.16 if tall else .29)-above*.105)
        start=V((.04,-2.93 if tall else -1.75,.583))
        mid=V((.33,-3.36 if tall else -2.41,2.72 if tall else 2.25))
        eye=start.lerp(mid,p).lerp(stop,q)
        eye.z+=.48*sin(pi*t)**2*(2*t-1)
        aim=koi.lerp(V((0,1.47,.27)),p).lerp(stop+forward*6,q)
        focus=aim.lerp(boss,ease((f-1225)/22))
    cam.location=eye*U
    cam.rotation_euler=(aim-eye).to_track_quat('-Z','Y').to_euler()
    c.dof.focus_distance=U*(focus-eye).dot((aim-eye).normalized())
    bpy.context.view_layer.update()
    def uv(point):
        n=world_to_camera_view(s,cam,point*U)
        return [round(n.x,6),round(1-n.y,6),round(n.z,4)]
    if f==936:
        assert max(abs(b-d) for b,d in zip(uv(V((0,-.127-.218*.064,.274))),(u,v)))<.0001
    if f==1247:
        assert .19<uv(boss)[0]<.27 and .57<uv(boss)[1]<.69
    return dict(frame=f,gate=g,badge=uv(V((0,-.127-.218*.064,.274))),lamp=uv(lamp),mirror=uv(mirror),koi=uv(koi),boss=uv(boss),
                focus=c.dof.focus_distance,eye=list(eye))

frames=[]
for token in a.frames.split(','):
    frames.extend(range(*map(int,token.split(':'))) if ':' in token else [int(token)])
with (out/'proof.jsonl').open('x') as log:
    for f in frames:
        # Hold the receipt camera before the reveal. Water and buds still
        # advance normally under the replaceable wide brass framing.
        assert 936<=f<1248 or (768<=f<936 and a.gate=='W')
        s.frame_set(f)
        move((f-936)/24)
        for g in ('WV' if a.gate=='both' else a.gate):
            info=shot(f,g)
            start=time.perf_counter()
            if not a.check:
                s.render.filepath=str(out/f'{g}{f}.png')
                bpy.ops.render.render(write_still=True)
            print(json.dumps(dict(info,seconds=time.perf_counter()-start)),file=log,flush=True)
