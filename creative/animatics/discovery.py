"""B01 close work. Blender -b -t 3 --python-exit-code 1 -P creative/animatics/discovery.py -- take"""
import sys, time, json, ast
from pathlib import Path
from math import exp
from mathutils import Matrix, Vector
import bpy

# The locked hinge recipe is a CLI. Load its setup and definitions only, stopping
# before the first shot, so no original render or different stage is run.
src=Path(__file__).with_name('hinge.py')
tree=ast.parse(src.read_text('utf8'))
cut=next(i for i,node in enumerate(tree.body) if isinstance(node,ast.Assign)
         and getattr(node.targets[0],'id',None)=='s')
tree.body=tree.body[:cut]
# Device selection is process-local. Verify the backend independently.
clean='--clean-bank' in sys.argv
if clean: sys.argv.remove('--clean-bank')
use_gpu='--configured-gpu' in sys.argv
if use_gpu: sys.argv.remove('--configured-gpu')
sys.argv=sys.argv[:]+([] if '--frames' in sys.argv else ['--frames','48:120,382:528'])
exec(compile(tree,str(src),'exec'))
from bpy_extras.object_utils import world_to_camera_view
from math import degrees

s=rig()
s.render.threads=3
if use_gpu: s.cycles.device='GPU'
print('Requested',s.cycles.device,'threads',s.render.threads,flush=True)
s.cycles.max_bounces=3
s.cycles.denoising_quality='FAST'
s.cycles.diffuse_bounces=1
s.cycles.glossy_bounces=2
s.cycles.use_animated_seed=False
s.render.image_settings.color_depth='8'
s.render.image_settings.compression=8
# Leave H06 unchanged. Use its actual camera, paint, meshes and units.
# Isolate both centre supports before the span is earned.
pier=[]
old_disc,old_boss=B.disc,B.boss
def split_disc(col,x,y,z,*dims,**kw):
    if 1<x<4 and z==-.89 and y==-.53: B.cast()
    old_disc(col,x,y,z,*dims,**kw)
def split_boss(col,x,y,z,*dims,**kw):
    old_boss(col,x,y,z,*dims,**kw)
    if 1<x<4 and (y>.37 and z==-.306 or y==-.775): pier.extend(B.cast())
B.disc,B.boss=split_disc,split_boss
try:
    if clean:
        # Side art for a single native gameplay gate. Omit the duplicated sights.
        B.pennon=lambda *args: None
    leaves,petal,rings=set_build()
finally:
    B.disc,B.boss=old_disc,old_boss
for o in petal+sum(rings,[]): o.hide_render=True
actor=Actor()
if clean:
    for child in actor.root.children_recursive: child.hide_render=True
s.frame_start=0
s.frame_end=527
def group(name):
    pivot=bpy.data.objects.new(name,None)
    s.collection.objects.link(pivot)
    for obj in B.cast(): obj.parent=pivot
    return pivot

# Physical brass comparator from the game's measure() design, 3 units to 2 metres.
with B.place(1,-2.34,-.55,s=2/3,rx=pi/3):
    B.box('052A40',0,-.02,-.12,3,.328,.186,.014)
    B.box(B.BRASS,0,0,-.01,3,.295,.115,.01)
    B.box('205562',0,0,.064,2.847,.221,.064,.01)
    B.box('!FFF9D4',0,0,.109,2.78,.119,.047,.021)
    for sign in (-1,1):
        x=sign*1.403
        B.box('042732',x,-.016,-.071,.194,.47,.143,.011)
        B.box(B.GOLD,x,0,.071,.194,.433,.122,.015)
        B.box(B.BONE,x+sign*.052,0,.184,.052,.389,.021,.005)
for x in (.0647,1.9353):
    B.disc(B.BARK,x,-2.34,-.93,.062,.38)
    B.disc(B.BRASS,x,-2.34,-.74,.069,.042)
rail=group('Two metres')
for obj in rail.children: obj.hide_render=clean

# The sun's reflection stays registered to the world as the camera moves.
s.world.color=(.34,.49,.68)
s.view_settings.exposure=-.38
bpy.data.objects['Sun'].data.color=(1,.78,.56)
bpy.data.objects['Sun'].data.angle=.105
def light(name,loc,aim,w,size,color):
    ob=bpy.data.objects.new(name,bpy.data.lights.new(name,'AREA'))
    s.collection.objects.link(ob)
    ob.data.energy=w
    ob.data.shape='DISK'
    ob.data.size=size
    ob.data.color=color
    ob.location=loc
    ob.rotation_euler=(Vector(aim)-ob.location).to_track_quat('-Z','Y').to_euler()
for x in (0,5.25):
    light('Peach edge',(x+.4,1.3,1.6),(x,-.1,.15),52,1.08,(1,.59,.31))
    light('Canal bounce',(x+.36,-1.2,.35),(x,0,.2),3,1.22,(.61,.88,1))
for l in s.objects:
    if l.type=='LIGHT' and l.data.type=='AREA': l.visible_glossy=False
# Painted foliage, the lip of the canal and the distant stepped fall.
for x,sign in [(0,-1),(5,1)]:
    for i in range(9):
        xx=x+sign*(.23+i*.25)
        for j in range(3):
            B.ball(['07594E','088A62','42BE70'][j],xx,1.07+.045*j,.07+.069*j,.19,.19,.13)
        for k in range(3):
            B.blossom(xx+.083*k,.89,.183+.073*sin(i*1.8+k),.053+.008*k,
                      B.BLOSSOMS[(i+k)%4],1.1,i*.3)
        B.ball('403051',xx,2,.4,.12,.15,.62)
        B.ball('FF7790',xx,2,1.03,.38,.41,.32)
    for j in range(4):
        B.ball('47335A',x+sign*(.8+.14*j),-1.09,-.66,.42,.48,.48)
        B.ball('198860',x+sign*(.8+.14*j),-1.09,-.24,.46,.49,.15)
        B.blossom(x+sign*(.83+.12*j),-1.32,-.055+j*.02,.17,B.BLOSSOMS[j],.75)
for j in range(13):
    x=1.89+j*.102
    B.box(['=39C5D5','=5BDFE7','=86ECE8'][j%3],x,3.31,-.71,.109,.31,1.68+.065*cos(j),.03)
    B.ball('C2F7E5',x,3.13,-.68,.14,.16,.08)
for j in range(17):
    x=1+.19*j
    if 1.75<x<3.28: continue
    B.ball('149762',x,3.14,.51,.36,.44,.44)
    B.ball('6FCC60',x,3.08,.7,.23,.32,.31)
group('Shore')
# Move the opaque H06 water bed down slightly and give its replacement real normals.
for ob in list(s.objects):
    if ob.type=='MESH' and any(m and m.name=='=14AFB3' for m in ob.data.materials):
        for v in ob.data.vertices:
            if abs(v.co.y)>9: v.co.z-=.052
        ob.data.update()
def pool():
    n=145
    a=np.linspace(-1.2,1.2,n)
    a+=np.sign(a)*np.maximum(np.abs(a)-.7,0)**3*78
    x,y=np.meshgrid(a+2.95,a-2.78)
    verts=np.stack([x.ravel(),y.ravel(),x.ravel()*0],axis=1).astype('f')
    ids=np.arange(n*n).reshape(n,n)[:-1,:-1].ravel()
    faces=np.stack([ids,ids+1,ids+n+1,ids+n],axis=1)
    mesh=bpy.data.meshes.new('Wave field')
    mesh.from_pydata(verts.tolist(),[],faces.tolist(),shade_flat=False)
    ob=bpy.data.objects.new('Moving canal',mesh)
    s.collection.objects.link(ob)
    mat=B.material('=09A4AB')
    p=mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Roughness'].default_value=.075
    p.inputs['Coat Roughness'].default_value=.041
    p.inputs['Coat Weight'].default_value=.68
    mesh.materials.append(mat)
    return mesh,verts,ob
poolmesh,verts,water=pool()
B.ball('!FFF4BD',3.13,4.7,5.5,.66,.66,.66,detail=3)
sun=group('Reflected dawn')
for child in sun.children:
    child.visible_camera=False
    child.visible_diffuse=False
    child.visible_shadow=False
warm=B.material('!FFF4BD').node_tree.nodes['Principled BSDF']
warm.inputs['Emission Color'].default_value=(1,.58,.154,1)
warm.inputs['Emission Strength'].default_value=18
# White water follows the down-current, with offset phases to avoid a pulse.
foam=[]
for i in range(27):
    B.ball('AFF9EC',0,0,0,.025+.006*(i%3),.013,.11 if i%2 else .052)
    foam.append(group('Runoff'))
# A hinged corolla carried on a flexible stem. No screen-space transforms.
centre=Vector((2.75,-2.78,-.676))
leaves2=[]
for x,y,r in [(2.69,-2.73,.229),(3.59,-2.41,.17),(2.59,-3.11,.11),(3.47,-2.97,.103)]:
    B.disc('=0A8863',0,0,-.012,r,.018,n=32,edge=.004)
    for k in range(8):
        with B.place(rz=k*pi/4):
            B.box('32AB70',0,.48*r,.005,.003,.79*r,.002,.0007)
    o=group('Lily')
    o.location=(x,y,-.712)
    leaves2.append(o)
petals=[]
for k in range(12):
    inner=k>=7
    r=.087 if inner else .13
    B.ball('FF8E9B' if inner else 'F65785',0,r*.5,0,.043,r*.6,.019)
    B.ball('FFD6AB' if inner else 'FF9A9D',0,r*.64,.005,.032,r*.39,.015)
    p=group('Silk')
    p.location=centre
    p.rotation_euler.z=tau*k/(5 if inner else 7)
    petals.append(p)
B.ball('FFC342',*centre,.043,.043,.035)
for k in range(9):
    B.ball('FFE790',centre.x+.028*cos(k*tau/9),centre.y+.028*sin(k*tau/9),-.646,.008)
group('Pollen')
B.ball('=A4F6F9',0,0,0,.022,.022,.024)
B.ball('!FFF5D6',-.008,-.014,.014,.004)
drop=group('Dew')
def current(f):
    t=(f-454)/24
    for i,o in enumerate(foam):
        u=(.073*f+.174*i)%1
        o.location=(1.884+.05*i,3.135,.97-1.68*u**1.4)
        o.scale=(1,1,.35+.75*sin(pi*u))
    x,y=verts[:,:2].T
    d=np.hypot(x-2.95,y+2.78)
    r=d-.69*t
    verts[:,2]=(-.72+(.00155-.00151*ramp(f,478,514))*np.sin(12*y+4*t+np.sin(x*9+t))
                +(.00096-.00091*ramp(f,478,514))*np.sin(x*18+6*y-2*t)
                +0.0014*np.sin(y*38+x*5-3*t)*(1-ramp(f,472,509))+.009*np.cos(58*r)*np.exp(-120*r*r)*exp(-max(0,t)*1.18)*ramp(f,453,455))
    poolmesh.vertices.foreach_set('co',verts.ravel())
    poolmesh.update()
    for i,o in enumerate(leaves2):
        o.rotation_euler.x=.028*sin(3*t+i)
        o.rotation_euler.y=.03*cos(3*t+i)
    for i,p in enumerate(petals):
        a=ramp(f,431+i*.83,469+i*.75)
        p.rotation_euler.x=(1.23-(.61 if i>=7 else 1.08)*a+.07*sin(i*1.7)
                            +.09*sin(11*t+i*.34)*exp(-max(0,t)*2)*ramp(f,454,461))
    # The east-facing petal releases its bead into the canal.
    q=petals[5]
    if f<=449:
        drop.location=centre+q.rotation_euler.to_matrix()@Vector((0,.122,.033))
    else:
        dt=min(5,f-449)/24
        rel=Matrix.Rotation(q.rotation_euler.z,3,'Z')@Matrix.Rotation(
            1.23-1.08*ramp(449,435.15,472.75)+.07*sin(8.5),3,'X')@Vector((0,.122,.033))
        # The bead's lower edge meets the surface halfway between f453 and f454.
        # Solve horizontal release velocity from this petal to the ripple centre.
        p0=centre+rel
        transit=4.5/24
        dx=(2.95-p0.x)/transit
        dy=(-2.78-p0.y)/transit
        dz=(-.72+.024-p0.z+4.905*transit**2)/transit
        drop.location=p0+Vector((dx*dt,dy*dt,dz*dt-4.905*dt**2))
    for ob in drop.children: ob.hide_render=f>454

def play(f):
    before=f<120
    base=288 if before else 382
    actor.pose(base)
    bpy.context.view_layer.update()
    if before:
        glance=ramp(f,54,62)
        reach=ramp(f,67,81)-ramp(f,83,95)
        height=.135*(ramp(f,69,79)-ramp(f,83,94))
        forward=.168*(ramp(f,71,81)-ramp(f,82,94))
        bow=ramp(f,57,75)-ramp(f,82,103)
        tilt=30*bow
        turn=-16+18*bow-8*ramp(f,90,100)
        eye=5*(glance-ramp(f,79,85))
        nod=3+tilt
        offset=Vector((.019*reach,.031*reach,-.017*reach))
        wave=.11*sin(pi*ramp(f,67,100))
    else:
        pride=ramp(f,384,402)
        notice=ramp(f,406,431)
        reach=height=forward=0
        eye=-3*pride+8*(ramp(f,402,408))
        nod=-8*pride+38*notice
        turn=-4*pride-4*notice
        offset=Vector((.012*pride,.003*pride,.034*pride-.061*notice))
        wave=-.14*sin(pi*ramp(f,387,429))
    v=np.empty_like(actor.rest)
    actor.mesh.vertices.foreach_get('co',v.ravel())
    pivot=Vector((.242,0,.476))
    # Pitch about the head's own transverse axis so a nod cannot become a roll.
    az=radians(-37 if before else -60)
    rot=Matrix.Rotation(radians(turn)+az,3,'Z')@Matrix.Rotation(radians(nod),3,'Y')@Matrix.Rotation(-az,3,'Z')
    adjust=Matrix.Translation(pivot)@rot.to_4x4()@Matrix.Translation(-pivot)
    v+=actor.neck[:,None]*((v-np.array(pivot))@(np.array(rot).T-np.eye(3)))
    for o,_ in actor.parts:
        local=adjust@o.matrix_local.copy()
        if 'eye' in o.name:
            local=local@Matrix.Rotation(radians(eye),4,'X')
        o.matrix_local=local
    v[:,1]+=actor.tail*wave
    v[:,2]-=actor.tail*wave*.29
    actor.root.location+=Matrix.Rotation(yaw,3,'Z')@offset*M
    feet=[]
    for i,(mask,sole,_,_) in enumerate(actor.feet):
        delta=-np.array(offset)
        if i==0 and (forward or height):
            # The rounded toes travel as a single piece. Align the forearm
            # around the wrist centre of the original model. Let the elbow
            # turn inside the chest instead of fading the reach at mid-shin.
            delta+=axis*forward+np.array([0.,0.,height])
            wrist=Vector((.272,-.100,.088))
            elbow=Vector((.222,-.100,.286))
            axis0=wrist-elbow
            axis1=axis0+Vector(delta)
            swing=axis0.rotation_difference(axis1).to_matrix()
            x,y,z=actor.rest.T
            arm=ease((x+.02)/.12)*ease((.005-y)/.04)*ease((.355-z)/.136)
            hinge=ease((z-.058)/.099)
            bend=(v-np.array(wrist))@(np.array(swing).T-np.eye(3))
            v+=arm[:,None]*(delta+hinge[:,None]*bend)
        else:
            v+=mask[:,None]*delta
        pts=(v[sole]@np.asarray(Matrix.Rotation(yaw,3,'Z')).T)*M+np.array(actor.root.location)
        feet.append([*pts.mean(0)[:2],pts[:,2].min()])
    actor.mesh.vertices.foreach_set('co',v.ravel())
    actor.mesh.update()
    toe=v[actor.feet[0][0]>.8]@np.asarray(Matrix.Rotation(yaw,3,'Z')).T*M+np.array(actor.root.location)
    return dict(feet=feet,tip=toe[:,0].max(),turn=turn,nod=nod,eyes=eye,
                low=float(v[:,2].min()*M+actor.root.location.z))

def lens(f,g):
    v=g=='V'
    s.camera=cam=bpy.data.objects[g]
    s.render.resolution_x,s.render.resolution_y=([9*args.unit,16*args.unit] if v else [16*args.unit,9*args.unit])
    cam.data.type='PERSP'
    cam.data.lens=90
    cam.data.dof.use_dof=True
    cam.data.dof.aperture_fstop=8.5
    if f<100:
        approach=ramp(f,48,90)
        aim=(-.086+.012*approach,-.16,.148-.014*approach)
        eye=(.82-.09*approach,-1.86,.551) if v else (.872-.063*approach,-1.62,.435)
        if not args.reverse_insert:
            eye=(-1.01+.144*approach,-1.96,.595) if v else (-.901+.183*approach,-1.68,.493)
            aim=(-.101,-.15,.148)
    elif f<200:
        cam.data.type='ORTHO'
        cam.data.ortho_scale=(11.17 if v else 7.92)+.41*ramp(f,100,120)
        cam.data.dof.use_dof=False
        aim=(2.5,-.94,.035)
        if v: aim=(2.37,-.94,-.19)
        eye=(aim[0]-4.55,aim[1]-9.36,6+aim[2])
        if clean:
            aim=(2.5,-.9,.06)
            eye=(2.5,-11.2923,6.06)
            cam.data.ortho_scale=8.32
    elif f<431:
        a=ramp(f,382,430)
        aim=(5.243+.058*a,-.14,.143-.012*a)
        eye=(5.725+.204*a,-2.28+.48*a,.58+.14*a) if v else (5.555+.326*a,-1.93+.297*a,.47+.038*a)
    else:
        a=ramp(f,462,519)
        aim=(2.837+.293*a,-2.771,-.59-.13*a)
        eye=(2.98+.15*a,-4.28,.82-.167*a) if v else (2.91+.22*a,-4.07,.62-.245*a)
        cam.data.dof.aperture_fstop=24
    cam.location=eye
    cam.rotation_euler=(Vector(aim)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.dof.focus_distance=(Vector(aim)-cam.location).length-.043
    bpy.context.view_layer.update()

frames=[]
for item in args.frames.split(','):
    frames.extend(range(*map(int,item.split(':'))) if ':' in item else [int(item)])
with (out/'poses.jsonl').open('x') as log:
    for f in frames:
        assert 48<=f<120 or (clean and 120<=f<200) or 288<=f<528
        s.frame_set(f)
        for obj in sum(leaves,[])+pier:obj.hide_render=f<200
        if clean: assert 100<=f<200
        crossing=288<=f<382
        current(f)
        for ob in petal+sum(rings,[]): ob.hide_render=not crossing
        if crossing:
            data=dict(feet=set_pose(f),root=path(f))
        else:
            data=play(f)
        for g in ('WV' if args.gate=='both' else args.gate):
            if crossing:
                compose(f,g)
                cam=s.camera
                cam.data.type='PERSP'
                cam.data.dof.use_dof=f>=300
                cam.data.dof.aperture_fstop=8.5
                focus=(2.4,-1.68,-.68) if 324<=f<345 else (path(f)+.008,Y,.143)
                cam.data.dof.focus_distance=(Vector(focus)-cam.location).length-.043
            else:
                lens(f,g)
            if not args.check and args.unit>=120 and not log.tell():
                # Isolate first-use Cycles kernel work from native frame timing.
                s.render.resolution_percentage=5
                bpy.ops.render.render(write_still=False)
                s.render.resolution_percentage=100
            start=time.perf_counter()
            if not args.check:
                s.render.filepath=str(out/f'{g}{f:03d}.png')
                bpy.ops.render.render(write_still=True)
            print(json.dumps(dict(data,f=f,g=g,unit=args.unit,samples=args.samples,drop=list(drop.location),seconds=time.perf_counter()-start),default=float),file=log,flush=True)
