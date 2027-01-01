"""B01 08. Run in Blender from the game root. All transforms are in metres."""
import sys, os, argparse, time, json, random
from pathlib import Path
from math import sin,cos,pi,tau,radians,exp
sys.dont_write_bytecode=True
for name in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'):
    os.environ[name]='2'
import bpy
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'art/realm'))
import airways as A
import meridian as city
import sculpt as S

cli=argparse.ArgumentParser()
cli.add_argument('take')
cli.add_argument('--frames',default='528:576')
cli.add_argument('--unit',type=int,default=20)
cli.add_argument('--samples',type=int,default=5)
cli.add_argument('--gate',choices=['both','W','V'],default='both')
cli.add_argument('--configured-gpu',action='store_true')
cli.add_argument('--check',action='store_true')
args=cli.parse_args(sys.argv[sys.argv.index('--')+1:])
base=(ROOT/'.cache/quality/mesa/film/meridian').resolve()
out=(base/args.take).resolve()
if out.parent!=base: raise ValueError('Use a fresh take under the Meridian scratch folder')
out.mkdir(parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.render.threads_mode='FIXED'
s.render.threads=2
s.render.fps=24
s.render.use_persistent_data=True
s.cycles.device='GPU' if args.configured_gpu else 'CPU'
s.cycles.samples=args.samples
s.cycles.use_denoising=True
s.cycles.denoising_use_gpu=False
s.cycles.denoising_quality='FAST'
s.cycles.max_bounces=3
s.cycles.diffuse_bounces=1
s.cycles.glossy_bounces=2
s.cycles.sample_clamp_indirect=4
s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGB'
s.view_settings.view_transform='Khronos PBR Neutral'
s.view_settings.exposure=-.40
s.frame_start=528
s.frame_end=575
rnd=random.Random(2718)

def obj(name,data=None,parent=None):
    o=bpy.data.objects.new(name,data)
    s.collection.objects.link(o)
    o.parent=parent
    return o

def flush(parent,label,shift=(0,0,0)):
    old=set(s.objects)
    S.finish()
    batch=list(set(s.objects)-old)
    for o in batch:
        o.name=label
        o.parent=parent
        o.location=-Vector(shift)
    return batch

def ease(t):
    a=min(1,max(0,t))
    return a*a*(3-2*a)

# Isolate the authored moving parts at the source's own primitive boundaries.
# Remove only its sprite-presentation transform. Restore yaw on the rig below.
scale=5.2
rig=obj('Meridian express')
rig.scale=(scale,)*3
hub=Vector((-1.299,0,.131))
prop=obj('Axle',parent=rig)
prop.location=hub
gimbal=obj('Cabin suspension',parent=rig)
pivot=(.064,0,-.393)
gimbal.location=pivot
parts={k:getattr(A,k) for k in ('place','box','clock','faceplate','ball','candy')}
def local(*p,**kw):
    if p==(.093,0,0) and kw.get('rz')==-.231: return S.place()
    return parts['place'](*p,**kw)
def box(c,*p,**kw):
    if c==A.DEEP and p[:3]==(0,0,-.075): flush(rig,'Envelope')
    parts['box'](c,*p,**kw)
def clock(*p):
    # Brass sockets take up the small suspension pitch at the four rod ends.
    for x in (-.298,.398):
        for side in (-1,1):
            S.ball(A.BRASS,x,.145*side,-.402,.032)
    flush(gimbal,'Cabin',pivot)
    parts['clock'](*p)
def plate(col,*p,**kw):
    global banner
    if col==A.LACQUER:
        flush(rig,'Watch and fins')
        parts['faceplate'](col,*p,**kw)
        banner=flush(rig,'Signal pennant')[0]
    else: parts['faceplate'](col,*p,**kw)
def candy(*p):
    if not getattr(candy,'begun',False):
        flush(rig,'Drive')
        candy.begun=True
    parts['candy'](*p)
try:
    A.place,A.box,A.clock,A.faceplate,A.candy=local,box,clock,plate,candy
    A.dirigible()
    flush(prop,'Impeller',hub)
finally:
    for k,fn in parts.items(): setattr(A,k,fn)
rest=[v.co.copy() for v in banner.data.vertices]
assert gimbal.children and prop.children and rest
# Add intermediate fabric sections for a travelling fold while retaining the fork.
import bmesh
bm=bmesh.new()
bm.from_mesh(banner.data)
bmesh.ops.triangulate(bm,faces=list(bm.faces))
bmesh.ops.subdivide_edges(bm,edges=list(bm.edges),cuts=6,use_grid_fill=True)
bm.to_mesh(banner.data)
bm.free()
banner.modifiers.clear()
rest=[v.co.copy() for v in banner.data.vertices]

def bs(col):
    return S.material(col).node_tree.nodes['Principled BSDF']
silk=bs('=087D72')
silk.inputs['Roughness'].default_value=.38
silk.inputs['Coat Weight'].default_value=.28
tree=S.material('=087D72').node_tree
tex=tree.nodes.new('ShaderNodeTexNoise')
tex.inputs['Scale'].default_value=185
tex.inputs['Detail'].default_value=2
bump=tree.nodes.new('ShaderNodeBump')
bump.inputs['Distance'].default_value=.0009
bump.inputs['Strength'].default_value=.24
tree.links.new(tex.outputs['Fac'],bump.inputs['Height'])
tree.links.new(bump.outputs['Normal'],silk.inputs['Normal'])
face=bs(A.PEARL)
face.inputs['Emission Color'].default_value=(1,.74,.27,1)
face.inputs['Emission Strength'].default_value=.76
# Cool zenith, pale peach horizon and reflected blue below the island line.
s.world=bpy.data.worlds.new('First light')
s.world.use_nodes=True
nodes=s.world.node_tree.nodes
links=s.world.node_tree.links
sep=nodes.new('ShaderNodeSeparateXYZ')
links.new(nodes.new('ShaderNodeTexCoord').outputs['Normal'],sep.inputs[0])
bias=nodes.new('ShaderNodeMath')
bias.operation='ADD'
bias.inputs[1].default_value=.51
links.new(sep.outputs[2],bias.inputs[0])
ramp=nodes.new('ShaderNodeValToRGB')
c=ramp.color_ramp
c.elements[0].color=(.045,.14,.40,1)
c.elements[1].color=(.12,.31,.53,1)
for x,color in [(.28,(.14,.5,.74,1)),(.45,(1.15,.61,.36,1)),(.52,(1,.77,.45,1)),(.64,(.49,.67,.89,1))]:
    c.elements.new(x).color=color
links.new(bias.outputs[0],ramp.inputs[0])
sky=nodes.get('Background')
sky.inputs[1].default_value=.87
links.new(ramp.outputs[0],sky.inputs[0])

for name,kind,xyz,power,col in [
    ('Morning','SUN',(-.42,-.36,.83),4.4,(1,.83,.61)),
    ('Horizon','AREA',(1,7,14),2400,(1,.62,.26)),
    ('Sky','AREA',(6,-9,11),630,(.66,.82,1))]:
    o=obj(name,bpy.data.lights.new(name,kind))
    o.location=xyz
    o.rotation_euler=(Vector((0,0,0 if kind=='SUN' else 9))-o.location).to_track_quat('-Z','Y').to_euler()
    o.data.energy=power
    o.data.color=col
    if kind=='SUN': o.data.angle=.11
    else: o.data.size=8

# The city's original fluted towers on floating enamel foundations.
for x,y,z,h in [(-26,24,-4,15),(-15,14,-5,10),(-6,26,-6,10),(6,23,-6,9),
                 (16,17,-6,16),(25,32,-9,23),(33,40,-5,22),(-38,39,-8,26)]:
    with S.place(x,y,z,rz=.25):
        city.tower(0,0,0,h,'=11736F',A.WARM)
        for d in (-1,1):
            city.tower(d*h*.27,.24,0,h*(.56+.08*d),'=245576')
        S.disc(A.DEEP,0,0,-1.9,h*.43,1.88,h*.49,8,.15)
        S.disc(A.GILT,0,0,-.34,h*.49,.36,n=8,edge=.055)
flush(None,'Meridian skyline')
banks=[]
for j,(x,y,z,r) in enumerate([(-28,8,1,2.2),(14,9,2,2.1),(0,14,-3,3),(-9,32,23,1.8),
                               (13,38,20,3),(-40,32,2,4),(31,35,7,4),(1,30,0,5),(-14,9,-6,4)]):
    layer=obj('Cloud bank')
    banks.append((layer,Vector((x,y,z))))
    for k in range(10):
        q=r*rnd.uniform(.65,1.25)
        S.ball('F6E6EE',r*(k-4.5)*.69,rnd.uniform(-r,r),rnd.uniform(-.4,.4)*r,q*1.66,q*1.2,q*.77,detail=2)
    flush(layer,'Cloud')

for g in 'WV':
    cam=obj(g,bpy.data.cameras.new(g))
    cam.data.lens=50
    cam.data.clip_end=230
    cam.data.sensor_width=cam.data.sensor_height=36
    cam.data.sensor_fit='HORIZONTAL' if g=='W' else 'VERTICAL'
    cam.data.dof.use_dof=True
    cam.data.dof.aperture_fstop=1.6

dial=Vector((.144,-.424-.09*.234,.13))
radius=.234*.936
targets={'W':(.499375,.466975,.266172),'V':(.499980,.403366,.460478)}
def flight(f,g):
    t=(f-528)/24
    m=(f-528)/47
    # Physical forward travel. Prop pitch remains positive during the climb.
    rig.location=(-4.9+5.18*t,-1.15*t,9+.45*t+.08*sin(3*t))
    rig.rotation_euler=(.038*sin(2.3*t),-.048*sin(2*t),-.231+.058*sin(t*1.9))
    prop.rotation_euler.x=tau*(1.38*t+.11*t*t)
    gimbal.rotation_euler.y=.044*sin(t*2-.28)+.009
    for x in (-.298,.398):
        contact=Vector((x-pivot[0],0,-.009))
        assert (gimbal.rotation_euler.to_matrix()@contact-Vector((contact.x,0,0))).length < .032
    for v,p in zip(banner.data.vertices,rest):
        a=max(0,(.079-p.x)/.333)
        v.co=p+Vector((.012*a*a,.051*a*sin(6*a-10*t),.019*a*sin(6*a-10*t-.9)))
    banner.data.update()
    for j,(cloud,p) in enumerate(banks): cloud.location=p+Vector((.41*t,0,.041*sin(j+t)))
    bpy.context.view_layer.update()
    vertical=g=='V'
    s.camera=cam=bpy.data.objects[g]
    w,h=(9,16) if vertical else (16,9)
    s.render.resolution_x=w*args.unit
    s.render.resolution_y=h*args.unit
    x,y,dia=targets[g]
    reveal=ease((m-(.026 if vertical else 0))/.79)
    size=16/w
    d=2*radius*scale*50/(36*dia/size)
    d+=(scale*(8.38 if vertical else 4.87)-d)*reveal
    angle=(.73 if vertical else .64)*ease(m)
    pitch=(.175 if vertical else .114)*sin(pi*m)+.045*m
    direction=Vector((sin(angle)*cos(pitch),-cos(angle)*cos(pitch),sin(pitch)))
    mark=rig.matrix_world@dial
    cam.location=mark+rig.matrix_world.to_3x3().normalized()@direction*d
    cam.rotation_euler=(mark-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.dof.focus_distance=d
    cam.data.shift_x=(.5-x-(.068 if vertical else .057)*ease(m))/size
    cam.data.shift_y=(y-.5+(.082 if vertical else .019)*reveal)*h/16
    bpy.context.view_layer.update()
    def project(p):
        n=world_to_camera_view(s,cam,rig.matrix_world@p)
        return (n.x,1-n.y)
    sides=[project(dial+Vector((sign*radius,0,0))) for sign in (-1,1)]
    centre=project(dial)
    diameter=sides[1][0]-sides[0][0]
    if f==528: assert max(abs(a-b) for a,b in zip((*centre,diameter),targets[g]))<.0001
    return dict(f=f,g=g,centre=centre,diameter=diameter,nose=project(Vector((1.15,0,.122))),
                tail=project(Vector((-1.427,0,.131))),flag=project(Vector((.086,0,.804))))
frames=[]
for token in args.frames.split(','):
    frames.extend(range(*map(int,token.split(':'))) if ':' in token else [int(token)])
with (out/'flight.jsonl').open('x') as log:
    for f in frames:
        assert 528<=f<576
        s.frame_set(f)
        for g in ('WV' if args.gate=='both' else args.gate):
            entry=flight(f,g)
            start=time.perf_counter()
            if not args.check:
                s.render.filepath=str(out/f'{g}{f}.png')
                bpy.ops.render.render(write_still=True)
            print(json.dumps(dict(entry,seconds=time.perf_counter()-start)),file=log,flush=True)
