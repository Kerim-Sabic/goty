"""B01 01, 24 fps. Use the actual discovery set without invoking its render loop."""
import os, sys, ast, json, argparse, time
from pathlib import Path
from math import sin, cos, sqrt, pi, tau, exp, radians
sys.dont_write_bytecode=True
for key in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):
    os.environ[key]='2'
ROOT=Path(__file__).resolve().parents[2]
cli=argparse.ArgumentParser()
cli.add_argument('take')
cli.add_argument('--frames',default='0:48')
cli.add_argument('--gate',choices=('both','W','V'),default='both')
cli.add_argument('--unit',type=int,default=20)
cli.add_argument('--samples',type=int,default=4)
cli.add_argument('--configured-gpu',action='store_true')
cli.add_argument('--check',action='store_true')
cli.add_argument('--pilot',action='store_true')
args=cli.parse_args(sys.argv[sys.argv.index('--')+1:])
base=(ROOT/'.cache/quality/mesa/film/sunrise').resolve()
out=(base/args.take).resolve()
if out.parent!=base: raise ValueError('Fresh take name required')
out.mkdir(parents=True)
import bpy
import numpy as np
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view
sys.path[:0]=[str(ROOT/'art'/x) for x in ('scale','crossing')]
import cat
import bridge as B
import sculpt as S
import petalreach as P

# Import only the shared definitions and the actual set constructor statements.
# No CLI or output path from either source runs. Keep the CPU cap from rig().
def shared(filename,start,stop):
    path=Path(__file__).with_name(filename)
    tree=ast.parse(path.read_text('utf8'))
    def name(n):
        if isinstance(n,ast.Assign):
            return getattr(n.targets[0],'id',None)
        return getattr(n,'name',None)
    keys=list(map(name,tree.body))
    tree.body=tree.body[keys.index(start):keys.index(stop)]
    exec(compile(tree,str(path),'exec'),globals())
shared('hinge.py','ease','set_pose')
args.reverse_insert=False
clean=False
s=rig()
if args.configured_gpu: s.cycles.device='GPU'
s.frame_start,s.frame_end=0,47
s.render.threads=2
s.cycles.denoising_quality='FAST'
s.cycles.diffuse_bounces=1
s.cycles.glossy_bounces=2
s.cycles.volume_bounces=1
s.cycles.use_animated_seed=False
build_cat=cat.build
if args.unit<60:
    cat.build=lambda yaw,voxel: build_cat(yaw=yaw,voxel=.012)
try:
    shared('discovery.py','pier','frames')
finally:
    cat.build=build_cat
s.frame_start,s.frame_end=0,47
for o in sum(leaves,[])+pier+petal+sum(rings,[]):
    o.hide_render=True

# Retain the near water normals and the exact two landing ends. Narrow the
# outermost water vertices to the lip of a suspended, timber-lined reservoir.
for o in list(s.objects):
    if o.type=='MESH' and any(m and m.name=='=14AFB3' for m in o.data.materials):
        for v in o.data.vertices:
            if abs(v.co.y)>9:
                v.co.x=2.5+(.5 if v.co.x>2 else -.5)*10.9
                v.co.y=.25+(4.13 if v.co.y>0 else -4.13)
        o.data.update()
for col,lo,hi in [(0,-2.96,7.96),(1,-3.89,4.39)]:
    data=verts[:,col]
    for low,edge in ((True,lo),(False,hi)):
        border=edge+(.42 if low else -.42)
        mask=data<border if low else data>border
        far=data.min() if low else data.max()
        data[mask]=border+(edge-border)*(data[mask]-border)/(far-border)
poolmesh.vertices.foreach_set('co',verts.ravel())
poolmesh.update()
S.box('423049',2.5,.25,-1.36,11.04,8.35,.55,.11,.99)
S.box('*ED9743',2.5,.25,-.93,11.13,8.41,.123,.029)
for j in range(18):
    x=-2.75+j*.617
    depth=.86+.63*(1-abs(j-8.5)/9)+.37*sin(j*2.14)
    S.disc(('59405A','563450','744453')[j%3],x,-3.6,-1.25-depth,.17,depth+.45,.53,7,.027)
    if abs(x-2.5)>.92:
        S.ball('08755D',x,-3.74,-.72,.6,.41,.172)
        S.ball('5EBF61',x,-3.72,-.645,.54,.38,.099)
for side in (-1,1):
    x=2.5+side*5.17
    for j in range(11):
        y=-3.4+j*.743
        S.disc('64415A',x,y,-2.25+.36*sin(j),.32,1.77-.36*sin(j),.725,8,.056)
        S.ball('1C9466',x,y,-.47,.8,.69,.24)
    # Keep the physical ends of the cedar gangways connected to land.
    S.box('754053',x-side*.15,.014,-.87,1.05,1.71,.79,.076)
    S.box('61BE59',x-side*.15,.014,-.16,1.06,1.75,.15,.057)
    P.rng.seed(115+side)
    P.rng2.seed(781+side)
    for j in range(3):
        P.cherry(x-side*.32,1.2+j*.99,-.33,1.21+.38*j)
    with S.place(x-side*.41,2.69,.55,2.24):
        P.floor(4)
        P.palace(4)
    for j in range(3):
        P.cherry(x-side*(.06+j*.44),-1.48-j*.51,-.56,1.17-.19*j)
    for j in range(6):
        x2=2.5+side*(1.5+j*.51)
        S.ball('553554',x2,-3.48,-1.74,.56,.53,.62)
group('Hanging orchard')

# Water spills from the lower basin into the cloud sea.
spray=[]
for j in range(9):
    x=1.77+j*.18
    S.rod(('=2696B8','=67DBE4','=22BFC8')[j%3],(x,-3.81,-.812),(x,-4.14,-.887),.121)
    S.rod('=41BCD4',(x,-4.14,-.887),(x,-4.23,-3.4-.19*sin(j)),.124,.041)
    S.ball('=67DBE4',x,-4.113,-.872,.124,.143,.118)
group('Below the fall')
for j in range(16):
    S.ball('AFEEFF',0,0,0,.022,.023,.14)
    spray.append(group('Thread of water'))

# Warm horizon for the camera only. Preserve discovery's lighting on the bank.
s.world.use_nodes=True
nodes=s.world.node_tree.nodes
links=s.world.node_tree.links
bg=nodes['Background']
bg.inputs[0].default_value=(.34,.49,.68,1)
camera_bg=nodes.new('ShaderNodeBackground')
ramp_node=nodes.new('ShaderNodeValToRGB')
cr=ramp_node.color_ramp
cr.elements[0].color=(.18,.27,.54,1)
cr.elements[1].color=(.046,.225,.52,1)
for k,color in [(.22,(.59,.57,.88,1)),(.37,(1.29,.52,.42,1)),
                (.47,(1.65,.87,.46,1)),(.54,(.61,.62,.95,1)),(.73,(.13,.54,.99,1))]:
    cr.elements.new(k).color=color
n=nodes.new('ShaderNodeSeparateXYZ')
links.new(nodes.new('ShaderNodeTexCoord').outputs['Normal'],n.inputs[0])
offset=nodes.new('ShaderNodeMath')
offset.operation='SUBTRACT'
offset.inputs[0].default_value=.455
links.new(n.outputs[2],offset.inputs[1])
links.new(offset.outputs[0],ramp_node.inputs[0])
links.new(ramp_node.outputs[0],camera_bg.inputs[0])
mix=nodes.new('ShaderNodeMixShader')
links.new(nodes.new('ShaderNodeLightPath').outputs['Is Camera Ray'],mix.inputs[0])
links.new(bg.outputs[0],mix.inputs[1])
links.new(camera_bg.outputs[0],mix.inputs[2])
links.new(mix.outputs[0],nodes['World Output'].inputs['Surface'])
dawn=Vector((4.1,20,5.5))
S.ball('!FFE7AB',*dawn,1.39,detail=3)
S.material('!FFE7AB').node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=5
disc=group('Sun through the notch')
for o in disc.children:
    o.visible_shadow=False
    o.visible_diffuse=False
    o.visible_glossy=False

# Near lobes cross the two camera paths by parallax. A common eastward wind
# carries all banks. Volume envelopes soften the near edges in three dimensions.
fog=bpy.data.materials.new('Apricot mist')
fog.use_nodes=True
fog.node_tree.links.clear()
fn=fog.node_tree.nodes
scatter=fn.new('ShaderNodeVolumeScatter')
scatter.inputs['Color'].default_value=(1,.84,.78,1)
scatter.inputs['Density'].default_value=.19
fog.node_tree.links.new(scatter.outputs[0],fn['Material Output'].inputs['Volume'])
clouds=[]
def cloud(x,y,z,r,veil=False):
    for j in range(7):
        size=r*(.83+.24*sin(j*4.81))
        S.ball('FFE5ED',(j-3)*.79*r,.5*r*cos(j),.21*r*sin(2.6*j),
               1.35*size,size,size*.68,detail=2)
    bank=group('Dawn cumulus')
    for o in bank.children:
        o.visible_shadow=False
        o.visible_glossy=False
    if veil:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=1)
        o=bpy.context.object
        o.parent=bank
        o.scale=(3.97*r,1.79*r,1.27*r)
        o.data.materials.append(fog)
        o.visible_shadow=False
    clouds.append((bank,Vector((x,y,z)),r))

for side in (-1,1):
    cloud(2.5+side*10,8,-.6,2.5)
    cloud(2.5+side*13,16,2.8,2.15)
    cloud(2.5+side*7,-2.7,-2.41,1.45)
    cloud(2.5+side*6.8,-11.6,2.17,1.23,True)
cloud(2,2,-4.41,3)
cloud(-9,-15,5,1.51,True)
cloud(1,-16,3.09,1.19,True)
cloud(7.2,-15.4,5.17,.84,True)

# A single falling blossom, passing through the missing walk plane.
S.ball('FF6399',0,0,0,.077,.04,.009)
S.ball('FFD3BA',.037,0,.005,.037,.029,.006)
drifter=group('Petal in the gap')

def air(f):
    t=f/24
    for j,(o,p,r) in enumerate(clouds):
        o.location=p+Vector((.57*t,.06*t,.046*r*sin(1.1*t+j)))
    for j,o in enumerate(spray):
        u=(.41*j+1.13*t)%1
        o.location=(1.76+.096*j,-4.252-.047*u,-.874-2.08*u*u)
        o.scale.z=.31+u
    drifter.location=(.211+.71*t+.09*sin(6*t),-.12-.17*t+.08*cos(4*t),
                      .99-.824*t+.088*sin(5*t))
    drifter.rotation_euler=(.9*sin(8*t),.47*sin(5*t),2.6*t)

def framing(f,g):
    tall=g=='V'
    w,h=(9,16) if tall else (16,9)
    s.render.resolution_x,s.render.resolution_y=w*args.unit,h*args.unit
    s.camera=cam=bpy.data.objects[g]
    cam.data.lens=40
    cam.data.clip_end=200
    cam.data.dof.use_dof=True
    cam.data.dof.aperture_fstop=5.6
    # The arc straightens toward the same side of the left bank as shot 02.
    t=f/48
    travel=1-(1-t)**1.52
    narrow=ramp(f,14,47)
    if tall:
        eye=Vector((-7.5,-23.6,10.4)).lerp(Vector((-1.53,-3.04,1.13)),travel)
        eye.x+=1.1*sin(pi*t)
        eye.z+=1.43*sin(pi*t)
        aim=Vector((2.29,0,.24)).lerp(Vector((-.085,-.15,.148)),narrow)
    else:
        eye=Vector((2.5,-22,5.4)).lerp(Vector((-1.29,-2.53,.92)),travel)
        eye.x+=1.82*sin(pi*t)
        eye.z+=2.61*sin(pi*t)
        aim=Vector((2.5,0,1.33)).lerp(Vector((2.5,0,.18)),ramp(f,0,22))
        aim=aim.lerp(Vector((-.077,-.15,.148)),narrow)
    cam.location=eye
    cam.rotation_euler=(aim-eye).to_track_quat('-Z','Y').to_euler()
    cam.data.dof.focus_distance=(aim-eye).length-.043
    bpy.context.view_layer.update()
    def uv(p):
        n=world_to_camera_view(s,cam,Vector(p))
        return [n.x,1-n.y,n.z]
    return dict(eye=list(eye),aim=list(aim),left=uv((0,0,0)),right=uv((5,0,0)),
                pip=uv((-.101,-.15,.148)),sun=uv(dawn),petal=uv(drifter.location))

frames=[]
for token in args.frames.split(','):
    frames.extend(range(*map(int,token.split(':'))) if ':' in token else [int(token)])
with (out/'opening.jsonl').open('x') as log:
    for f in frames:
        assert 0<=f<48
        s.frame_set(f)
        current(f)
        air(f)
        pose=play(f)
        assert all(o.hide_render for o in sum(leaves,[])+pier)
        for g in ('WV' if args.gate=='both' else args.gate):
            record=framing(f,g)
            start=time.perf_counter()
            if not args.check and (not args.pilot or f in (0,6,12,18,24,30,36,40,44,47)):
                s.render.filepath=str(out/f'{g}{f:03d}.png')
                bpy.ops.render.render(write_still=True)
            print(json.dumps(dict(record,**pose,f=f,g=g,seconds=time.perf_counter()-start),
                             default=float),file=log,flush=True)
