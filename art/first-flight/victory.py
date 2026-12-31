"""Winding up, sweeping down, lifting, gliding and alighting on a single fixed camera."""
from math import cos, sin, pi
import bpy
from mathutils import Matrix
from studio import wardrobe
from insignia import compass, GLOW, ICE, EDGE, SIDES
from sculpt import finish

LIFT = [0, -.039, .009, .132, .232, .294, .311, .27, .157, .023, -.033, 0]
SPREAD = [0, .72, .97, .22, -.271, .12, .8, .991, .53, -.244, .22, 0]


def fly(scene, rig, turn, wings, objects, role, save):
    scene.render.resolution_x=scene.render.resolution_y=256
    scene.cycles.samples=22
    scene.camera.data.shift_x=scene.camera.data.shift_y=0
    rig.rotation_euler.z=0
    wardrobe._pose(scene,rig,'Idle',0)
    grips=[]
    for s,slot in ((-1,'handslot.r'),(1,'handslot.l')):
        bone=rig.pose.bones[slot]
        parts=[obj for obj in objects if obj.parent_bone==slot]
        grips.append((s,bone,rig.matrix_world@bone.head,parts))
    sparks=[]
    for s in SIDES:
        for j,c in enumerate((GLOW, ICE, EDGE)):
            prev=set(scene.objects)
            compass(0,0,0,.125-j*.018,c,False)
            finish()
            parts=[obj for obj in scene.objects if obj not in prev]
            sparks.append((s,j,parts))
            objects.extend(parts)

    def pose(i):
        wardrobe._pose(scene,rig,'Cheer',i)
        rig.rotation_euler.z=turn*(1-.855*sin(i*pi/11)**2)
        rig.location.z=LIFT[i]
        bpy.context.view_layer.update()
        # Keep the compass, blade and tools facing the crowd when the
        # underlying empty-handed action would overturn them into the face.
        for s,bone,anchor,parts in grips:
            grip=rig.matrix_world@bone.head
            held=rig.matrix_world@Matrix.Translation(bone.tail-bone.head)@bone.matrix
            raised=min(1,max(0,(grip.z-LIFT[i]-anchor.z)/.52))
            tilt=raised*(-.29 if s<0 else .16)
            rotation=Matrix.Rotation(rig.rotation_euler.z,4,'Z')@Matrix.Rotation(tilt,4,'Y')
            target=Matrix.Translation(grip)@rotation@Matrix.Translation(-anchor)
            for obj in parts:
                obj.matrix_basis=(held@obj.matrix_parent_inverse).inverted()@target
        for side,pivot,parts in wings:
            hinge=Matrix.Translation(pivot)
            sweep=Matrix.Rotation(-side*SPREAD[i],4,'Y')
            for obj in parts:
                obj.matrix_basis=hinge@sweep@hinge.inverted()
        for side,j,parts in sparks:
            u=(i-1.8-j*.754-(side+1)*.27)/7.15
            for obj in parts:
                obj.hide_render=not 0<u<1
                obj.location=(side*(.568+.642*sin(pi*u*.8)), -.308+.45*cos(u*pi), .15+2.68*u)
                obj.rotation_euler.y=side*(.91*u-.45)
                obj.scale=(max(.003,sin(pi*u))**.72,)*3
        bpy.context.view_layer.update()

    # Include moving wingtips and sparks in the one union fit. The framing is
    # constant for all 12 samples, including the point of highest flight.
    bounds=[9.,9.,-9.,-9.]
    for i in range(12):
        pose(i)
        deps=bpy.context.evaluated_depsgraph_get()
        cam=scene.camera.matrix_world.inverted()
        for obj in objects:
            if obj.hide_render or obj.type!='MESH':
                continue
            ev=obj.evaluated_get(deps)
            mat=cam@ev.matrix_world
            for pt in ev.data.vertices:
                v=mat@pt.co
                if v.x<bounds[0]: bounds[0]=v.x
                if v.y<bounds[1]: bounds[1]=v.y
                if v.x>bounds[2]: bounds[2]=v.x
                if v.y>bounds[3]: bounds[3]=v.y
    x,y,r,b=bounds
    camera=scene.camera.data
    camera.ortho_scale=span=max(r-x,b-y)/.903
    camera.shift_x=(r+x)/2/span
    camera.shift_y=(b+y)/2/span
    print('Framing',role,bounds,span,flush=True)
    for i in range(12):
        pose(i)
        save(scene,role+'-cheer',i)
