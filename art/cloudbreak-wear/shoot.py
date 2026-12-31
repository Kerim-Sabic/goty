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


def shoot(i,task):
    role,sc,rig=prepare(i%4,40)
    wardrobe._swap_texture(loom.WORK/f'swatch-{i}.png',1)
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
    if task in ('cheer','all'):
        for j in range(12):
            pose(j)
            photo(sc,f'{i}-cheer',j,256,22)


task,*ids=sys.argv[sys.argv.index('--')+1:]
for i in map(int,ids or range(8)):
    if task in ('still','all'):
        wardrobe.materials.clear()
        loom.shoot_pet(i)
    shoot(i,task)
