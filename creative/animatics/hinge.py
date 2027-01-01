"""B01. Evaluate absolute film frames in any order. All distances in metres."""
from pathlib import Path
import os, sys, json, argparse
from math import radians, pi, tau, sin, cos, sqrt
sys.dont_write_bytecode = True
for k in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'):
    os.environ[k]='2'
ROOT=Path(__file__).resolve().parents[2]
base=(ROOT/'.cache/quality/mesa/film').resolve()
cli=argparse.ArgumentParser()
cli.add_argument('take')
cli.add_argument('--frames',default='288:383',help='Comma separated single frames or start:stop')
cli.add_argument('--gate',default='both',choices=['W','V','both'])
cli.add_argument('--samples',type=int,default=4)
cli.add_argument('--unit',type=int,default=20,help='16 by 9 multiples')
cli.add_argument('--reverse-insert',action='store_true',help='First trial with the sight over the seam')
cli.add_argument('--check',action='store_true')
args=cli.parse_args(sys.argv[sys.argv.index('--')+1:])
out=(base/args.take).resolve()
if out.parent!=base: raise ValueError('Choose one new take name')
out.mkdir(parents=True)
import bpy
import numpy as np
from mathutils import Matrix,Vector

sys.path[:0]=[str(ROOT/'art'/x) for x in ('scale','crossing')]
import cat
import bridge as B
import sculpt as S

def ease(x):
    x=np.clip(x,0.,1.)
    return x*x*(3-2*x)
def ramp(f,a,b):
    return float(ease((f-a)/(b-a)))

M=.274696507
Y=-.14
yaw=radians(-18)
axis=np.array([cos(yaw),-sin(yaw),0])
angles=(66,63,57,49,39,27,14,4,0,3.25,.91,0)
step=.76/1.28*M
# Root catches the supporting diagonal. The post edit hides the omitted distance.
def clock(t):
    # C1 stop. Keep the supporting diagonal planted through the final transfer.
    return t + max(0,t-54)**2*(60-t)/36

def path(f):
    t=max(0,min(60,f-302))
    return -.141+step*clock(t)/6 + (5.235+.141-step*10 if f>=345 else 0)

class Actor:
    def __init__(self):
        model=cat.build(yaw=-18,voxel=.008)
        self.root=model['root']
        self.root.scale=(M,)*3
        self.mesh=model['objects'][0].data
        bpy.context.view_layer.update()
        self.parts=[(o,o.matrix_local.copy()) for o in model['objects'][1:]]
        v=np.empty(len(self.mesh.vertices)*3,np.float32)
        self.mesh.vertices.foreach_get('co',v)
        self.rest=v.reshape(-1,3)
        x,y,z=self.rest.T
        self.tail=ease((-x-.33)/.18)*ease((z-.47)/.28)
        self.neck=ease((z-.44)/.18)*ease((x-.06)/.16)
        self.feet=[]
        for a,b,delay in [(.300,-.100,0),(.196,.100,3),(-.288,-.128,2),(-.152,.128,0)]:
            mask=ease((x*np.sign(a)+.02)/.12)*ease((y*np.sign(b)+.005)/.04)*ease((.327-z)/.21)
            sole=((x-a)**2+(y-b)**2 < .048**2)&(z<.028)
            assert sole.any()
            self.feet.append((mask,sole,delay,float(z[sole].min())))

    def pose(self,f):
        t=max(0,min(60,f-302))
        phase=t/6*tau
        # Paw compression before release, and a damped chest dip on arrival.
        preload=ramp(f,299,302)*(1-ramp(f,302,305))
        settle=ramp(f,359,362)*(1-ramp(f,362,369))
        z=.018*(1-cos(2*phase))-.032*preload-.044*settle
        sway=.018*sin(phase)+.024*preload
        shift=-.033*preload+.034*settle
        offset=z*np.array([0,0,1])+sway*np.array([sin(yaw),cos(yaw),0])+shift*axis
        pos=Vector((path(f),Y,0))
        self.root.location=pos+Matrix.Rotation(yaw,3,'Z')@Vector(offset)*M
        v=self.rest.copy()
        tail=self.tail
        v[:,1]+=tail*(.084*sin(phase-.3)*ramp(t,0,4)*(1-ramp(t,55,60))+.15*sin(pi*ramp(f,363,381)))
        v[:,2]+=tail*(.031*cos(phase)-.095*ramp(f,362,366)*(1-ramp(f,366,378)))
        # All face components travel with the skull around the original neck.
        pivot=Vector((.242,0,.476))
        nod=.09*preload+.15*settle-.085*ramp(f,365,375)
        turn=radians(-29*ramp(f,364,379)+6*ramp(f,378,383))
        rot=Matrix.Rotation(turn,3,'Z')@Matrix.Rotation(nod,3,'Y')
        trans=Matrix.Translation(pivot)@rot.to_4x4()@Matrix.Translation(-pivot)
        for o,mat in self.parts: o.matrix_local=trans@mat
        v+=self.neck[:,None]*((v-np.array(pivot))@(np.array(rot).T-np.eye(3)))
        contacts=[]
        for mask,sole,delay,zmin in self.feet:
            # Keep each toe fixed until its own swing. Short last swing plants into rest.
            start=delay+6*((t-delay)//6)
            u=max(0,min(1,(t-start)/3))
            last=max(0,start+4.5)
            if start<0: last=0
            if start>=54:
                last=60
                if start==60: u=1
            prev=0 if start<=delay else start-1.5
            travel=(prev+(last-prev)*float(ease(u))-clock(t))*step/(6*M)
            lift=.098*sin(pi*u)**2 if start>=0 else 0
            delta=travel*axis-offset+np.array([0,0,lift-zmin])
            v+=mask[:,None]*delta
            world=(v[sole]+offset)@np.asarray(Matrix.Rotation(yaw,3,'Z')).T*M+np.array(pos)
            contacts.append([*world.mean(0)[:2],float(world[:,2].min()),float(world[:,0].max()),lift==0 or u==1])
        # Include the whole near-ground mesh in the bank-clearance check.
        toe=(v[v[:,2]+offset[2]<.10]+offset)@np.asarray(Matrix.Rotation(yaw,3,'Z')).T*M
        self.front=float(toe[:,0].max()+pos.x)
        self.low=float((v[:,2].min()+offset[2])*M)
        self.mesh.vertices.foreach_set('co',v.ravel())
        self.mesh.update()
        return contacts

def rig():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.render.engine='CYCLES'
    s.render.threads_mode='FIXED'
    s.render.threads=2
    s.render.use_persistent_data=True
    s.cycles.device='CPU'
    s.cycles.samples=args.samples
    s.cycles.use_denoising=True
    s.cycles.denoising_use_gpu=False
    s.cycles.max_bounces=3
    s.cycles.sample_clamp_indirect=3
    s.render.resolution_percentage=100
    s.render.fps=24
    s.render.image_settings.file_format='PNG'
    s.render.image_settings.color_mode='RGB'
    s.view_settings.view_transform='Khronos PBR Neutral'
    s.world=bpy.data.worlds.new('Cool skylight')
    s.world.color=(.44,.63,.81)
    def link(name,data):
        obj=bpy.data.objects.new(name,data)
        s.collection.objects.link(obj)
        return obj
    for name,typ,xyz,color,power in [
        ('Sun','SUN',(-.42,-.36,.83),(1,.83,.65),5.3),
        ('North','AREA',(2.5,3,3),(.76,.89,1),250)]:
        ob=link(name,bpy.data.lights.new(name,typ))
        ob.location=xyz
        ob.rotation_euler=(-ob.location).to_track_quat('-Z','Y').to_euler()
        ob.data.energy=power
        ob.data.color=color
        if typ=='SUN': ob.data.angle=.14
        else: ob.data.size=5
    for name in ['W','V','Establish']:
        cam=link(name,bpy.data.cameras.new(name))
        cam.data.sensor_width=cam.data.sensor_height=36
        cam.data.sensor_fit='VERTICAL' if name=='V' else 'HORIZONTAL'
        cam.data.clip_start=.015
    est=bpy.data.objects['Establish']
    est.data.lens=40
    est.location=(2.5,-8,4.7)
    est.rotation_euler=(Vector((2.5,0,.18))-est.location).to_track_quat('-Z','Y').to_euler()
    return s

def set_build():
    # Keep original local pivots, plank spacing, colour and fittings.
    leaves=[]
    for i in range(3):
        if i==1:
            # Retract the last handrail bay for the moving rail's swept volume.
            # Work on whole primitives, preserving post diameters and plank lengths.
            originals={k:getattr(B,k) for k in ('box','ball','disc')}
            def modify(kind):
                def carve(color,x,y,z,*dims,**kw):
                    if y>.64:
                        if kind=='box' and dims[0]>1:
                            x-=.29
                            dims=(dims[0]-.58,*dims[1:])
                        elif x>1.5:
                            if kind=='box': return
                            x-=.51
                        elif kind=='box' and x>1.3: return
                    return originals[kind](color,x,y,z,*dims,**kw)
                return carve
            try:
                for k in originals: setattr(B,k,modify(k))
                B.deck('cedar')
            finally:
                for k,fn in originals.items(): setattr(B,k,fn)
        else: B.deck('cedar')
        parts=B.cast()
        for ob in parts:
            ob.name='Cedar %d'%(i+1)
            ob.scale=(5/6,)*3
            ob.location.x=5*i/3
            if i==2 and not args.reverse_insert:
                # Under-cut the nose to a 2-unit sweep radius at the seat.
                # Only the low leading edge passes the bank during this rotation.
                for v in ob.data.vertices:
                    x,y,z=v.co
                    if x>1.90 and z<=0:
                        v.co.x=min(x,sqrt(4-z*z))
                ob.data.update()
        leaves.append(parts)
    for x in [0,5]:
        sign=1 if x else -1
        B.pennon(x,-.82,0)
        for j in range(9):
            # Ease the receiver under the lip. The beam nose traces a circular sweep.
            if x and not j and not args.reverse_insert:
                B.layers('D57D45', [[(x+left,-.68,z),(x+.2505,-.68,z),
                                    (x+.2505,.68,z),(x+left,.68,z)]
                                    for z,left in [(-.12,.03),(0,.001)]],.006)
            else:
                B.box(('D57D45','F09D55','E79043')[j%3],x+sign*(.126+j*.25),0,-.12,.249,1.36,.12,.009)
            for y in [-.58,.58]: B.disc(B.GILT,x+sign*(.126+j*.25),y,-.009,.019,.014,n=12)
        B.box(B.BARK,x+sign*1.09,0,-.56,2.1,1.39,.44,.023)
        B.box(B.PEACOCK,x,-.764,-.48,.26,.44,.47,.04)
        B.box(B.GILT,x,-.78,-.19,.272,.45,.025,.007)
        for j in range(5):
            B.ball('503952',x+sign*(.41*j+.05),1.5,-.31,.49,.67,.63)
            B.ball('009674',x+sign*(.41*j+.05),1.5,.25,.48,.66,.19)
            for k in range(3):
                B.blossom(x+sign*(.41*j+.04+k*.12),1.09+.06*sin(k*3+j),.41+.03*k,.105,B.BLOSSOMS[(k+j)%4],.8)
    for x in (0,5/3,10/3,5):
        for y in (-.53,.53):
            B.disc(B.BARK,x,y,-.89,.068,.59,n=12)
            B.disc(B.BRASS,x,y,-.45,.079,.05)
            # Beam soffit is at -.314 * 5/6. Set the bearing exactly there.
            B.box(B.BARK,x,y,-.36,.245,.24,.098 if args.reverse_insert else .36-.314*5/6,.01)
            B.boss(B.GILT,x,y-.139,-.306,.045)
    # A fixed cap at the pivot and a receiving ledge below the moving beam.
    B.boss(B.BRASS,10/3,-.71,-.059,.089,.066)
    B.boss(B.PEACOCK,10/3,-.75,-.059,.053,.035)
    B.boss(B.GILT,10/3,-.775,-.059,.028,.02)
    B.box('=14AFB3',2,0,-.84,24,24,.12,.006)
    for j in range(14):
        B.ball('714A62',-3+j*.86,4,-.35,.71,.86,1.09+.45*sin(j))
        B.ball('128F73',-3+j*.86,4,.65+.45*sin(j),.79,.88,.31)
        for k in range(4):
            B.ball(('FF689B','FF9EAE','FFD5B6')[k%3],-3+j*.86+.13*k,4+.25*k,1.54+.16*k+.35*sin(j),.76,.66,.48)
    for x,y,r in [(2.04,-1.43,.19),(2.75,-1.98,.16),(2.14,-1.90,.082),(2.82,-1.48,.073)]:
        B.disc('00886D',x,y,-.725,r,.02,n=14)
        B.blossom(x,y,-.70,r*.54,'FF8EA4',.35)
    B.cast()
    B.blossom(0,0,0,.069,'FF6385',.08)
    petal=B.cast()
    rings=[]
    for i in range(2):
        B.ring('=BFFFEF',0,0,0,1,.022)
        rings.append(B.cast())
    return leaves,petal,rings

def set_pose(f):
    for ob in leaves[2]:
        ob.rotation_euler.y=-radians(angles[min(11,f-288)])
    u=min(1,max(0,(332-f)/10))
    for ob in petal:
        ob.location=(2.4-.11*u+.002*(f-332),-1.68,-.708+.19*min(1,u/.8)*(2-min(1,u/.8)) if f<332 else -.708+.009*sin((f-332)*.63))
        ob.rotation_euler=(.32*cos(f*.38),.55*sin(f*.37),.32+.135*(f-332))
    for i,group in enumerate(rings):
        r=.051+.023*(f-332-i*4)
        for ob in group:
            ob.hide_render=f<332+i*4
            ob.location=(2.4,-1.68,-.718)
            ob.scale=(max(.001,r),)*3
    return actor.pose(f)

def compose(f,g):
    v=g=='V'
    s.camera=cam=bpy.data.objects[g]
    s.render.resolution_x,s.render.resolution_y=([9*args.unit,16*args.unit] if v else [16*args.unit,9*args.unit])
    t=path(f)
    if f<300:
        a=ramp(f,288,298)
        lens=65
        aim=(4.24+.12*a,0,.77-.67*a)
        if args.reverse_insert:
            eye=(6.52,-6.14,3.25-.22*a) if v else (5.33,-7.42,2.53-.17*a)
        else:
            # From the west the near sight separates from the meeting edges.
            aim=(4.15+.18*a+(.14 if v else 0),.03,.79-.69*a)
            eye=(.81,-7.56,3.42-.28*a) if v else (1.14,-6.51,2.49-.17*a)
    elif f<324:
        lens=90
        enter=ramp(f,317,325)
        aim=(t+.041,-.14,.143)
        eye=(-1.195+.30*enter,-2.19,.59) if v else (-1.04+.455*enter,-1.73,.55)
    elif f<345:
        lens=90
        aim=(2.4,-1.68,-.626-.07*ramp(f,324,340))
        eye=(2.65,-3.05,1.20) if v else (2.16,-2.88,.91)
    else:
        lens=90
        stop=ramp(f,355,375)
        aim=(t+.008,-.14,.143)
        eye=(t+1.11-.62*stop,-2.28,.58) if v else (t+.99-.47*stop,-1.93,.47)
    cam.data.lens=lens
    cam.location=eye
    cam.rotation_euler=(Vector(aim)-cam.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.view_layer.update()

def survey_joint(leaf):
    # Pre-bevel local geometry, including the low nose and rotating handrail.
    verts=np.array([tuple(v.co) for ob in leaf for v in ob.data.vertices])
    x,y,z=verts.T
    radius=np.hypot(x,z)
    radial=float(radius[(x>1.90)&(z<=0)].max())
    high=(z>.01)&(y>.54)
    # x=1.42 is the truncated top rail of leaf 2 in its own coordinates.
    rail=float(min((x[high]*cos(radians(a))-z[high]*sin(radians(a))).min()
                   for a in range(67)))
    return dict(maxNoseRadiusM=radial*5/6,nominalRadiusM=5/3,
                railGapToFixedEndM=(rail+2-1.423)*5/6)

s=rig()
leaves,petal,rings=set_build()
(out/'joint.json').write_text(json.dumps(survey_joint(leaves[2]),indent=2))
actor=Actor()
frames=[]
for item in args.frames.split(','):
    frames.extend(range(*map(int,item.split(':'))) if ':' in item else [int(item)])
assert all(288<=f<=382 for f in frames)
record={}
for f in range(288,383):
    s.frame_set(f)
    feet=set_pose(f)
    record[f]=dict(root=path(f),feet=feet,toe=actor.front,low=actor.low,angle=angles[min(11,f-288)])
    if args.check or f not in frames: continue
    for g in ('WV' if args.gate=='both' else args.gate):
        compose(f,g)
        s.render.filepath=str(out/f'{g}{f}.png')
        bpy.ops.render.render(write_still=True)
(out/'motion.json').write_text(json.dumps(record,indent=1))
print('complete',out,len(record),'poses',0 if args.check else len(frames),'frames per selected gate')
