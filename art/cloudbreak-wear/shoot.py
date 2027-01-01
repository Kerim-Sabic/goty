"""Cloudbreak ensemble. Reuse the wardrobe's light rig, camera solver and renderer."""
import sys
from pathlib import Path
from math import sin,cos,pi,tau
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent/'petalreach')]
import loom
from loom import bpy, Matrix, wardrobe, prepare, finish, frame, photo
import kit, flock

loom.WORK=HERE.parents[1]/'.cache/quality/mesa/cloud/work'
T=Matrix.Translation
R=lambda a,axis='Y': Matrix.Rotation(a,4,axis)
scale=lambda a:Matrix.Scale(a,4)
wings={}


def sculpt(i):
    wings.clear()
    flock.animal(i)
    finish()
    if i in (2,4):
        for s in (-1,1):
            before=set(bpy.context.scene.objects)
            flock.wing(s,flock.D if i==4 else '=224091')
            finish()
            for item in set(bpy.context.scene.objects)-before:
                wings[item]=s


loom.sculpt_pet=sculpt


def rain_hat(sc,rig,pets,pose):
    """Keep the original camera fit. Only the paired cheer gets a second hat."""
    before=set(sc.objects)
    kit.disc(kit.B,0,0,.003,.34,.25,.05,32)
    kit.ring(kit.G,0,0,.015,.332,.023)
    kit.cloud(.042,0,.259,.21)
    kit.ball(kit.Y,0,-.324,.072,.065)
    finish()
    hat=set(sc.objects)-before

    # flock.animal batches disconnected solids. Bind by their original
    # materials once, retaining the rest coordinates for absolute poses.
    groups={kit.material('=6BBE1E'):'body',kit.material('FFF494'):'belly',
            kit.material('8F3654'):'mouth',kit.material('=4BAD32'):'leg',
            kit.material(flock.Y):'leg'}
    rest={part:[] for part in ('head','body','belly','mouth','leg')}
    for obj in pets:
        mesh=obj.data
        seen=set()
        for face in mesh.polygons:
            part=groups.get(mesh.materials[face.material_index],'head')
            for index in face.vertices:
                if index not in seen:
                    seen.add(index)
                    v=mesh.vertices[index]
                    rest[part].append((v,v.co.copy()))
    assert all(rest.values())

    def pivot(at,m):
        return T(at)@m@T(at).inverted()

    def exchange(j):
        pose((-1,.45,1.5,3,4,5,6,7,8,9,10.6,-1)[j])
        cue=(0,.13,.26,.34,.35,.35,.34,.33,.27,.18,.09,0)[j]
        if cue:
            # Freeze this sample before adding the gaze in world space.
            poses=[(b,b.matrix_basis.copy()) for b in rig.pose.bones]
            rig.animation_data.action=None
            for bone,basis in poses:
                bone.matrix_basis=basis
            bpy.context.view_layer.update()
            h=rig.pose.bones['head']
            world=rig.matrix_world
            gaze=pivot(world@h.head,R(cue*1.49,'Z')@R(cue*.87,'X'))
            h.matrix=world.inverted()@gaze@world@h.matrix

        dip=(0,.04,.09,-.015,-.05,-.02,.08,.02,-.03,.067,.01,0)[j]
        yaw=(0,-.15,-.26,-.3,-.22,-.08,.12,.28,.22,.03,-.14,0)[j]
        tilt=(0,-.15,-.32,-.43,-.33,-.22,-.08,-.09,-.19,-.19,-.08,0)[j]
        swell=(0,.1,.22,.1,0,.1,.25,.1,.06,.1,.05,0)[j]
        base=T((.958,-.385,0))@R(-.37,'Z')@scale(.723)
        head=T((0,0,-dip))@pivot((0,-.048,.438),R(yaw,'Z')@R(tilt,'X'))
        for part,verts in rest.items():
            if part=='leg':
                continue
            local=head
            if part in ('body','belly'):
                f=swell if part=='belly' else 0
                local=pivot((0,0,.075),Matrix.Diagonal((1+f*.68,1+f,1-dip*1.95+f*.42,1)))
            if part=='mouth':
                local=head@pivot((0,-.328,.429),Matrix.Diagonal((1+swell,1,1+3*swell,1)))
            for v,p in verts:
                v.co=local@p
        for obj in pets:
            obj.matrix_basis=base
            obj.data.update()

        # Cast, settle on the head through the held sixth index, recall.
        transform=None
        if 5<=j<=8:
            brim=base@head@T((0,-.047,.743))@R(-.103,'X')@scale(1/.723)
            transform=brim@R((-.076,.054,-.025,-.03)[j-5])
        elif j in (2,3,4,9,10):
            x,z,angle,size={2:(.63,1.23,-.4,.28),3:(.86,1.37,-.24,.73),
                            4:(.98,.99,.12,1),9:(.96,.89,-.11,.64),10:(.72,1.04,-.45,.29)}[j]
            transform=T((x,-.56,z))@R(angle)@scale(size)
        for obj in hat:
            obj.hide_render=transform is None
            if transform is not None:
                obj.matrix_basis=transform
        bpy.context.view_layer.update()
    return exchange


def shoot(i,task):
    role,sc,rig=prepare(i%4,40)
    wardrobe._swap_texture(loom.WORK/f'swatch-{i}.png',1)
    if i==1:
        sc.render.threads=3
    if task=='stage-scribe':
        loom.WORK=HERE.parents[1]/'.cache/quality/mesa/weather-scribe'
        loom.WORK.mkdir(parents=True,exist_ok=True)
    parts,joints=kit.dress(i,role,sc,rig)
    pets=loom.companion(i,sc)
    parts.extend(pets)
    sc.render.use_persistent_data=True
    grips=[]
    for s,slot in ((-1,'handslot.r'),(1,'handslot.l')):
        bone=rig.pose.bones[slot]
        grips.append((s,bone,rig.matrix_world@bone.head,[o for o in parts if o.parent_bone==slot]))

    def pose(j):
        u=max(0,j)/12
        lift=sin(pi*u)**2
        hop=max(0,1-((j-6)/4)**2)
        chime=max(0,1-((j-3)/2)**2)+.6*max(0,1-((j-8)/2)**2)
        wardrobe._pose(sc,rig,'Idle' if j<0 else 'Cheer',max(0,j))
        turn=(.22,-.2,-.22,.19,.19,-.18,.24,.196)[i]*(1-lift)
        rig.rotation_euler.z=turn
        rig.rotation_euler.y=-.16*hop if i==6 else 0
        rig.location.z=.183*hop if i==2 else .26*hop if i==6 else 0
        bpy.context.view_layer.update()
        for s,bone,palm,items in grips:
            point=rig.matrix_world@bone.head
            parent=rig.matrix_world@T(bone.tail-bone.head)@bone.matrix
            tilt=s*.296*max(0,min(1,(point.z-palm.z)/.64))
            if i==3:
                tilt+=.83*chime
            aim=T(point)@R(turn,'Z')@R(tilt)@T(-palm)
            for obj in items:
                obj.matrix_basis=(parent@obj.matrix_parent_inverse).inverted()@aim
        for motion,items in joints:
            if motion=='sun':
                m=T((0,0,.434*lift))
            elif motion=='knot':
                origin=T((.839,-.302,.822))
                m=origin@scale(.001+max(0,1-((j-9)/3)**2))@origin.inverted()
            elif motion=='drop':
                m=T((0,0,-.301*min(1,max(0,(j-2)/5))))
            elif motion in ('burst','loaf'):
                burst=motion=='burst'
                factor=max(.001,1-((j-8)/3)**2) if burst else 1+.39*lift
                base=T((0,-.44,.857))
                m=base@T((0,0,.097*lift))@scale(factor)@base.inverted()
            else:
                axis,amplitude,pos=motion
                m=T(pos)@R(amplitude*lift,axis)@T(pos).inverted()
            for obj in items:
                obj.matrix_basis=m
        x,y,z=.958,-.385,0
        yaw=-.37+.31*lift
        roll=.166*sin(tau*u)
        k=.723
        if i==0:
            x=1.275-.578*hop
            y=-.702
            z=1.024*hop
        if i==1: z=.641*hop
        if i==2:
            x=1.112
            z=.333+.362*lift
        if i==3: z=.232*chime
        if i==5:
            x-=.278*hop
            y+=.35*hop
            z=.641*hop
            roll=-.704*lift
        if i==6:
            z=.241+.568*hop
            yaw+=tau*lift if j<=6 else tau
        if i==7:
            x+=.135*lift
            k+=.224*lift
            z=.327*hop
        for obj in pets:
            mat=T((x,y,z))@R(yaw,'Z')@R(roll)@scale(k)
            if obj in wings:
                s=wings[obj]
                pivot=T((s*.22,0,.39))
                angle=.6*cos(tau*u*3) if i==2 else .95-lift*1.413 if s<0 else .95
                mat=mat@pivot@R(s*angle)@pivot.inverted()
            obj.matrix_basis=mat
        bpy.context.view_layer.update()

    frame(sc,parts,range(-1,12),pose,.906)
    if task in ('still','all'):
        pose(-1)
        photo(sc,str(i),0,512,42)
    if task in ('cheer','all','stage-scribe'):
        cheer=rain_hat(sc,rig,pets,pose) if i==1 else pose
        for j in range(12):
            cheer(j)
            photo(sc,f'{i}-cheer',j,256,22)


task,*ids=sys.argv[sys.argv.index('--')+1:]
if task=='stage-scribe':
    ids=['1']
for i in map(int,ids or range(8)):
    if task in ('still','all'):
        wardrobe.materials.clear()
        loom.shoot_pet(i)
    shoot(i,task)
