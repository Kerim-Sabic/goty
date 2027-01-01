"""B01 18. Lantern landing. All distances in metres, absolute frame numbers."""
import argparse, ast, sys, time, json, os
from pathlib import Path
from math import radians, pi, tau, sin, cos, sqrt
sys.dont_write_bytecode=True
for k in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'):
    os.environ[k]='2'
ROOT=Path(__file__).resolve().parents[2]
cli=argparse.ArgumentParser()
cli.add_argument('take')
cli.add_argument('--frames',default='1248,1276,1304,1318,1323,1334,1344,1368,1439')
cli.add_argument('--gate',choices=['both','W','V'],default='both')
cli.add_argument('--unit',type=int,default=24)
cli.add_argument('--samples',type=int,default=5)
cli.add_argument('--configured-gpu',action='store_true')
cli.add_argument('--pilot',action='store_true',help='Evaluate the entire range and render selected poses')
cli.add_argument('--check',action='store_true')
args=cli.parse_args(sys.argv[sys.argv.index('--')+1:])
base=(ROOT/'.cache/quality/mesa/film/title').resolve()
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

# Share the original camera, actor and metre conventions. Skip the hinge CLI and shots.
src=Path(__file__).with_name('hinge.py')
tree=ast.parse(src.read_text('utf8'))
tree.body=tree.body[next(i for i,n in enumerate(tree.body) if getattr(n,'name','')=='ease'):
                    next(i for i,n in enumerate(tree.body) if getattr(n,'name','')=='set_build')]
exec(compile(tree,str(src),'exec'))
s=rig()
s.frame_start,s.frame_end=1248,1439
s.cycles.device='GPU' if args.configured_gpu else 'CPU'
s.cycles.denoising_quality='FAST'
s.cycles.diffuse_bounces=1
s.cycles.glossy_bounces=2
s.view_settings.exposure=-.53
s.world.color=(.33,.54,.84)
bpy.data.objects['Sun'].data.energy=4.2
# Use coarser sampling only on review-sized frames. Restore the constructor immediately.
build_cat=cat.build
if args.unit<60:
    cat.build=lambda yaw,voxel: build_cat(yaw=yaw,voxel=.012)
try:
    actor=Actor()
finally:
    cat.build=build_cat
V=Vector
gold='*FFB12D'
edge='*FFE085'
dark='341B3B'
teal='=006769'
ivory='FFF5D0'
satin='*BB5B15'
red='=D82942'
wood='~8E3826'
display=bpy.data.fonts.load(str(ROOT/'assets/fonts/Black.ttf'))

def node(name,data=None,parent=None):
    o=bpy.data.objects.new(name,data)
    s.collection.objects.link(o)
    o.parent=parent
    return o

def cast(parent):
    old=set(s.objects)
    S.finish()
    for o in set(s.objects)-old:
        o.parent=parent
        o.name=parent.name+' casting'

def panel(col,width,height,depth,y,z,cut=.04,bevel=.006):
    a,b=width/2,height/2
    points=[(-a+cut,-b),(a-cut,-b),(a,-b+cut),(a,b-cut),
            (a-cut,b),(-a+cut,b),(-a,b-cut),(-a,-b+cut)]
    S.layers(col,[[(x,y-d,z+h) for x,h in points] for d in (0,depth)],bevel)

def typeface(parent,text,width,y,z,face,relief,bevel):
    curve=bpy.data.curves.new(text,'FONT')
    curve.font=display
    curve.body=text
    curve.resolution_u=10
    curve.align_x='CENTER'
    curve.align_y='CENTER'
    curve.space_character=1.035
    o=node(text,curve,parent)
    bpy.context.view_layer.update()
    u=width/o.dimensions.x
    corners=list(o.bound_box)
    centre=[(min(p[i] for p in corners)+max(p[i] for p in corners))*.5*u for i in (0,1)]
    curve.extrude=relief*.5/u
    curve.bevel_depth=bevel/u
    curve.bevel_resolution=3
    curve.materials.append(S.material(face))
    o.rotation_euler.x=pi/2
    o.scale=(u,)*3
    o.location=(-centre[0],y-relief*.5,z-centre[1])
    return o

def jewel(x,y,z,r):
    with S.place(x,y,z,ry=pi/4):
        S.box(gold,0,0,-r,r*2,.028,r*2,.006)
        S.box(red,0,-.016,-r*.62,r*1.24,.018,r*1.24,.005)

# Two physical sign arrangements share the landing, paw key and camera origin.
def sign(vertical):
    root=node('Tall' if vertical else 'Wide')
    namez=1.18 if vertical else .931
    linez=.605 if vertical else .529
    blade=.43 if vertical else .216
    clearance=namez-.527/2-linez-sqrt((blade/2)**2+.055**2)
    assert clearance>.015
    for i in (-1,1):
        x=i*1.094
        S.box(wood,x,0,0,.144,.15,namez+.31,.018)
        for z in (.012,.176,namez+.224):
            S.box(gold,x,0,z,.179,.183,.044,.008)
        S.box(teal,x,0,.05,.163,.164,.128,.009)
        S.ball(gold,x,0,namez+.305,.067)
    panel(wood,2.4,.527,.169,.073,namez,.074,.016)
    panel(gold,2.356,.476,.024,-.092,namez,.073)
    panel(teal,2.318,.438,.018,-.115,namez,.064)
    panel(edge,2.245,.391,.012,-.131,namez,.061,.003)
    panel(dark,2.226,.373,.014,-.142,namez,.061,.003)
    word=typeface(root,'WITLANDS',1.945,-.155,namez,edge,.012,.002)
    for i in (-1,1):
        jewel(i*1.039,-.163,namez,.033)
        # Axle cheeks and round receipt-match boss.
        x=i*1.093
        S.box(wood,x,-.095,linez-.087,.141,.118,.172,.019)
        S.rod(gold,(i*1.006,-.112,linez),(i*1.14,-.112,linez),.034,n=28)
        S.ball(satin,x,-.155,linez,.069,.017,.069,3)
        S.ball('*F3AC39',x,-.181,linez,.049,detail=3)
    # Crown with the Fair's central seal and gold sunrise teeth.
    with S.place(0,-.05,namez+.235,rx=pi/2):
        S.disc(wood,0,0,0,.142,.076,n=10)
        S.disc(gold,0,0,.067,.124,.023,n=10)
        S.disc(teal,0,0,.087,.11,.014,n=10)
    jewel(0,-.172,namez+.26,.051)
    for i in (-1,1):
        for j in range(3):
            S.rod(gold,(i*(.11+.061*j),-.108,namez+.243),
                  (i*(.305+.054*j),-.108,namez+.345-.041*j),.022,.006)
    cast(root)
    # Each line is pinned through the centre, with a brass shaft at each end.
    hinge=node('Inscription trunnion',parent=root)
    hinge.location=(0,-.112,linez)
    panel(satin,2.037,blade,.044,.022,0,.038)
    panel(gold,2.024,blade-.018,.012,-.02,0,.035,.003)
    panel('053849',1.992,blade-.047,.013,-.031,0,.028,.003)
    panel(teal,2.01,blade-.029,.012,.033,0,.03,.003)
    for i in (-1,1):
        S.rod(gold,(i*.13,.037,0),(i*.89,.037,0),.012,.003)
    # The winged centre repeats the clock escutcheon from the airship.
    for hand in (-1,1):
        for j in (-1,1):
            S.rod(edge,(hand*.052,.04,j*.014),(hand*.173,.04,j*.045),.009,.002)
    with S.place(0,.034,0,rx=-pi/2):
        S.disc(satin,0,0,0,.067,.014,n=24)
        S.ring(edge,0,0,.014,.056,.007)
        S.disc(dark,0,0,.009,.05,.008,n=24)
        for hand in (-1,1):
            S.rod(gold,(0,0,.018),(hand*.031,-.024,.018),.005)
        S.ball(edge,0,0,.019,.01)
    cast(hinge)
    lines=[]
    for text,width,z in ([('YOUR MIND',1.26,.088),('BUILDS WORLDS.',1.824,-.088)]
                         if vertical else [('YOUR MIND BUILDS WORLDS.',1.857,0)]):
        lines.append(typeface(hinge,text,width,-.043,z,ivory,.008,.00135))
    return root,hinge,[word]+lines,V((-1.093,-.181,linez))
signs={g:sign(g=='V') for g in 'WV'}
# Landing and the exposed linkage to the spring plunger.
deck=node('Cedar landing')
for j in range(9):
    S.box(('~D27333','~F1A451','~D98C47')[j%3],0,.33-.142*j,-.106,2.76,.14,.106,.009)
S.box(wood,0,-.866,-.217,2.83,.109,.129,.011)
S.box(gold,0,-.926,-.156,2.794,.022,.021,.004)
for i in (-1,1):
    S.disc(wood,i*1.132,-.49,-1,.097,.904,n=12)
    S.disc(gold,i*1.132,-.49,-.35,.109,.052,n=12)
    S.box(wood,i*1.132,-.178,-.269,.178,1.42,.13,.013)
cast(deck)
origin=V((-.14,-.601,0))
R=Matrix.Rotation(yaw,3,'Z')
near=actor.feet[0][1]
sole=V(actor.rest[near].mean(0))
reach=.211
keypos=origin+R@sole*M+V((reach*M,0,0))
keypos.z=0
x,y,_=keypos
S.disc(satin,x,y,.001,.035,.007,n=32)
S.disc(dark,x,y,.007,.029,.003,n=32)
# Swaged sleeve straddles the key housing. Seat the wire into both ends.
cable_z=.006
S.rod(satin,(x+.027,y,cable_z),(x+.061,y,cable_z),.009,n=20)
for dx in (.035,.057):
    S.rod(edge,(x+dx-.002,y,cable_z),(x+dx+.002,y,cable_z),.011,n=20)
S.rod(gold,(x+.048,y,cable_z),(.947,y,cable_z),.005,n=18)
for px,py in ((.947,y),(.947,-.104),(1.087,-.104)):
    S.ball(gold,px,py,.006,.009)
S.rod(gold,(.947,y,cable_z),(.947,-.104,.004),.005)
S.rod(gold,(.947,-.104,.004),(1.087,-.104,.004),.005)
S.rod(gold,(1.087,-.104,.004),(1.087,-.104,.53),.007)
cast(deck)
button=node('Press')
S.disc(gold,0,0,-.028,.021,.017,n=32)
S.disc(red,0,0,-.013,.026,.013,n=32,edge=.003)
cast(button)

# Physical Petalreach skyline and water below the landing.
world=node('Petalreach canal')
S.box('=0C939F',0,2,-.78,65,65,.084,0)
P.rng.seed(737)
P.rng2.seed(110)
for side in (-1,1):
    for j in range(4):
        with S.place(side*(1.97+j*.76),1.55+j*1.02,-.69,1.1):
            S.disc('47304B',0,0,0,.69,.89,.75,9,.04)
            S.disc('308754',0,0,.87,.76,.104,n=9)
            P.cherry(0,0,.949,1.3+.35*j)
    with S.place(side*1.44,4.1,-.26,1.58):
        P.floor(4)
        P.palace(4)
    for j in range(7):
        S.ball('8CBFCF',side*(.9+j*.7),8+j,.14+j*.21,1.45,1.28,1.11)
for side in (-1,1):
    for j in range(10):
        S.ball('FFF5F1',side*(2.55+j*.72),11+j*.58,2.49+.42*cos(j*1.7)+j*.16,1.34,1.26,.64)
# The reflected morning disc from 07, now clear of the mist.
S.ball('!FFE896',0,13,3.97,.91,detail=3)
S.material('!FFE896').node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=3.4
for j in range(13):
    x=.87*sin(5*j)
    y=-2.48+.42*j
    S.disc('1A8261',x,y,-.7,.156,.019,n=18,ratio=.81)
    P.blossom(x,y,-.665,.088)
cast(world)
# Keep the reflection of the sky and the landing on the same moving water.
# Long, low waves break up the edge where the deck shades the reflected sun.
canal=S.material('=0C939F').node_tree
water=canal.nodes['Principled BSDF']
canalWave=canal.nodes.new('ShaderNodeTexNoise')
canalWave.noise_dimensions='4D'
canalWave.inputs['Scale'].default_value=1
canalWave.inputs['Detail'].default_value=1.6
across=canal.nodes.new('ShaderNodeVectorMath')
across.operation='MULTIPLY'
across.inputs[1].default_value=(1.6,8.4,1)
canal.links.new(canal.nodes.new('ShaderNodeNewGeometry').outputs['Position'],across.inputs[0])
canal.links.new(across.outputs[0],canalWave.inputs[0])
wake=canal.nodes.new('ShaderNodeBump')
wake.inputs['Strength'].default_value=.28
wake.inputs['Distance'].default_value=.023
canal.links.new(canalWave.outputs['Fac'],wake.inputs['Height'])
canal.links.new(wake.outputs[0],water.inputs['Normal'])
canal.links.new(wake.outputs[0],water.inputs['Coat Normal'])
# Light entering the front of the engraving as the reflector turns.
bounce=node('Enamel return',bpy.data.lights.new('Enamel return','AREA'))
bounce.location=(.32,-1.44,.53)
bounce.rotation_euler=(V((0,0,.76))-bounce.location).to_track_quat('-Z','Y').to_euler()
bounce.data.size=1.9
bounce.data.color=(1,.84,.66)
s.world.use_nodes=True
n=s.world.node_tree.nodes
links=s.world.node_tree.links
sky=n.new('ShaderNodeValToRGB')
sky.color_ramp.elements[0].color=(1,.69,.44,1)
sky.color_ramp.elements[1].position=.25
sky.color_ramp.elements[1].color=(.038,.24,.62,1)
sky.color_ramp.elements.new(.102).color=(.25,.76,1.25,1)
sep=n.new('ShaderNodeSeparateXYZ')
links.new(n.new('ShaderNodeTexCoord').outputs['Normal'],sep.inputs[0])
height=n.new('ShaderNodeMath')
height.operation='MULTIPLY'
height.inputs[1].default_value=-1
links.new(sep.outputs[2],height.inputs[0])
links.new(height.outputs[0],sky.inputs[0])
links.new(sky.outputs[0],n['Background'].inputs[0])
n['Background'].inputs[1].default_value=.56

def act(f):
    canalWave.inputs['W'].default_value=(f-1248)*.012
    lift=ramp(f,1297,1308)
    advance=ramp(f,1302,1316)
    drop=ramp(f,1311,1318)
    push=ramp(f,1318,1323)
    free=ramp(f,1331,1336)
    back=ramp(f,1337,1350)
    land=ramp(f,1345,1354)
    high=.048*lift-.021*drop-.014*push+.014*free+.017*ramp(f,1336,1341)-.044*land
    button.location=keypos+V((0,0,.027-.014*(push-free)))
    pressure=push-free
    load=ramp(f,1296,1305)-land
    turn=radians(15*load-37*ramp(f,1341,1366))
    nod=radians(4+32*load+4*pressure-9*ramp(f,1348,1365)+5*ramp(f,1367,1378))
    az=Matrix.Rotation(radians(-37),3,'Z')
    rot=Matrix.Rotation(turn,3,'Z')@az@Matrix.Rotation(nod,3,'Y')@az.transposed()
    pivot=V((.242,0,.476))
    adjust=Matrix.Translation(pivot)@rot.to_4x4()@Matrix.Translation(-pivot)
    v=actor.rest.copy()
    v+=actor.neck[:,None]*((v-np.array(pivot))@(np.array(rot).T-np.eye(3)))
    for o,local in actor.parts:
        mat=adjust@local
        if 'eye' in o.name:
            mat=mat@Matrix.Rotation(radians(6*load-5*ramp(f,1341,1352)),4,'X')
        o.matrix_local=mat
    wave=sin(pi*ramp(f,1293,1327))-.81*sin(pi*ramp(f,1327,1378))
    v[:,1]+=actor.tail*(.16*wave+.032*sin((f-1248)*.12))
    v[:,2]-=actor.tail*.034*wave
    offset=V((.033*load,.024*load,.008*sin(f*.14)-.038*pressure))
    actor.root.location=origin+R@offset*M
    feet=[]
    for i,(mask,foot,delay,zmin) in enumerate(actor.feet):
        delta=-offset+V((0,0,-zmin))
        if i==0:
            delta+=V(axis)*reach*(advance-back)+V((0,0,high/M))
            paw=V((.3,-.1,.047))
            arm=paw-V((.215,-.1,.268))
            swing=arm.rotation_difference(arm+delta).to_matrix()
            wrist=ease((actor.rest[:,2]-.083)/.093)
            bend=(v-np.array(paw))@(np.array(swing).T-np.eye(3))
            v+=mask[:,None]*(np.array(delta)+wrist[:,None]*bend)
        else:
            v+=mask[:,None]*np.array(delta)
        points=v[foot]@np.array(R).T*M+np.array(actor.root.location)
        feet.append([*points[:,:2].mean(0),points[:,2].min()])
    actor.mesh.vertices.foreach_set('co',v.ravel())
    actor.mesh.update()
    assert max(abs(row[2]) for row in feet[1:])<.0003
    if 1318<=f<=1336:
        assert (V(feet[0])-button.location).length<.0003
    flip=ramp(f,1323,1343)
    angle=pi*(1-flip)-.039*sin(pi*ramp(f,1343,1348))
    for _,hinge,_letters,_ in signs.values():
        hinge.rotation_euler.x=angle
    bounce.data.energy=5+13*flip
    under=v[actor.feet[0][0]>.9]@np.asarray(R).T*M+np.array(actor.root.location)-np.array(button.location)
    above=under[(under[:,:2]**2).sum(1)<.026**2]
    gap=float(above[:,2].min()) if len(above) else None
    return dict(toe=feet[0],key=list(button.location),angle=angle,gap=gap,
                support_error=max(abs(row[2]) for row in feet[1:]))

def camera(f,g):
    tall=g=='V'
    for name,(root,*_) in signs.items():
        for child in root.children_recursive:
            child.hide_render=name!=g
    root,hinge,letters,boss=signs[g]
    s.camera=cam=bpy.data.objects[g]
    c=cam.data
    w,h=(9,16) if tall else (16,9)
    s.render.resolution_x=w*args.unit
    s.render.resolution_y=h*args.unit
    c.lens=55
    c.dof.use_dof=True
    # Same perspective silhouette centre and projected diameter as the lookout.
    dx=.16 if tall else .29
    ratio=32/55
    radius=ratio*.1/sqrt(.99+(.1*ratio)**2)
    depth=.049/radius
    lateral=depth*ratio*(1-radius**2)/.99
    start=boss+V((dx*lateral,-depth,.105*lateral))
    target=V((0,-.11,.861 if tall else .57))
    end=V((0,-7.94 if tall else -4.68,1.88 if tall else 1.13))
    t=ramp(f,1248,1296)
    track=ramp(f,1320,1347)
    mid=V((-.104,-2.82 if tall else -2.32,.61))
    detail=V((-.104,-.60,.154 if tall else .125))
    cam.location=start.lerp(mid,t).lerp(end,track)
    forward=V((0,1,0)).lerp((detail-mid).normalized(),t).lerp((target-end).normalized(),track).normalized()
    cam.rotation_euler=forward.to_track_quat('-Z','Y').to_euler()
    c.dof.aperture_fstop=4+4*t
    focus=boss.lerp(detail,t).lerp(target,track)
    c.dof.focus_distance=(focus-cam.location).dot(forward)-.041*(1-t)
    bpy.context.view_layer.update()
    def uv(p):
        n=world_to_camera_view(s,cam,p)
        return [float(n.x),float(1-n.y)]
    def bounds(o):
        pts=np.array([uv(o.matrix_world@V(p)) for p in o.bound_box])
        return [*pts.min(0),*pts.max(0)]
    return dict(boss=uv(boss),paw=uv(button.location),type=[bounds(o) for o in letters])

frames=[]
for token in args.frames.split(','):
    frames.extend(range(*map(int,token.split(':'))) if ':' in token else [int(token)])
with (out/'log.jsonl').open('x') as log:
    for f in frames:
        assert 1248<=f<1440
        s.frame_set(f)
        info=act(f)
        for g in ('WV' if args.gate=='both' else args.gate):
            entry=camera(f,g)
            start=time.perf_counter()
            if not args.check and (not args.pilot or f in (1248,1264,1283,1296,1309,1318,1323,1333,1343,1348,1354,1368,1439)):
                s.render.filepath=str(out/f'{g}{f}.png')
                bpy.ops.render.render(write_still=True)
            print(json.dumps(dict(entry,**info,f=f,g=g,seconds=time.perf_counter()-start),default=float),file=log,flush=True)
