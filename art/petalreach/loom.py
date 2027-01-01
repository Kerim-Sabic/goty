"""Build the character, shoot the solo companion and sample the paired victory performance."""
from pathlib import Path
from math import cos, sin, pi
import sys
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'first-flight'), str(HERE.parent/'monthly')]
import bpy
from mathutils import Matrix
from studio import wardrobe, prepare
from sculpt import finish
from companions import sculpt_pet

WORK = HERE.parents[1]/'.cache/quality/mesa/petal/work'
FLY = (1, 2, 5)
TURNS = (.25, -.22, -.22, .225, .23, -.195, -.18, .21)


def photo(sc, name, frame, size, samples):
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.cycles.samples = samples
    sc.render.filepath = str(WORK/f'{name}-{frame}.png')
    bpy.ops.render.render(write_still=True)
    print('SHOT', name, frame, sc.cycles.device, flush=True)


def companion(i, sc):
    before = set(sc.objects)
    sculpt_pet(i)
    finish()
    pets = [obj for obj in sc.objects if obj not in before]
    for obj in pets:
        obj.rotation_euler.z = -.41
    return pets


def shoot_pet(i):
    sc = wardrobe.scene_setup(38)
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = 4
    sc.render.image_settings.file_format = 'PNG'
    sc.view_settings.exposure = -.35
    wardrobe._setup_lighting(sc)
    sc.camera.rotation_euler = (pi/2-.22,0,0)
    sc.camera.location = (0,-6.2*cos(.22),6.2*sin(.22))
    pets = companion(i,sc)
    bpy.context.view_layer.update()
    frame(sc,pets,[0],lambda _: None,.86)
    photo(sc, str(i)+'-pet', 0, 256, 40)


def frame(sc, objects, samples, pose, fill):
    # One camera across the whole take and its still, including the deltas of the hinged pieces.
    inv = sc.camera.matrix_world.inverted()
    x,y,r,t = 9.,9.,-9.,-9.
    for j in samples:
        pose(j)
        deps = bpy.context.evaluated_depsgraph_get()
        for obj in objects:
            if obj.hide_render or obj.type != 'MESH':
                continue
            mesh = obj.evaluated_get(deps)
            to_cam = inv @ mesh.matrix_world
            for v in mesh.data.vertices:
                u = to_cam @ v.co
                if u.x<x: x=u.x
                if u.x>r: r=u.x
                if u.y<y: y=u.y
                if u.y>t: t=u.y
    cam = sc.camera.data
    cam.ortho_scale = span = max(r-x,t-y)/fill
    cam.shift_x = (r+x)/(2*span)
    cam.shift_y = (t+y)/(2*span)
    print('Frame',x,r,y,t,span, flush=True)


def shoot(i, task):
    from robes import dress
    role,sc,rig = prepare(i%4, 40)
    wardrobe._swap_texture(WORK/f'swatch-{i}.png', 1)
    parts, joints = dress(i,role,sc,rig)
    pets = companion(i,sc)
    parts.extend(pets)
    sc.render.use_persistent_data = True
    grips = []
    for s,slot in ((-1,'handslot.r'),(1,'handslot.l')):
        bone=rig.pose.bones[slot]
        grips.append((s,bone,rig.matrix_world@bone.head,[o for o in parts if o.parent_bone==slot]))

    def pose(j):
        idle = j<0
        u = 0 if idle else j/12
        wardrobe._pose(sc,rig,'Idle' if idle else 'Cheer',max(0,j))
        salute = sin(pi*u)**2
        turn = TURNS[i]*(1-.92*salute)
        rig.rotation_euler.z = turn
        bpy.context.view_layer.update()
        # Preserve each grip, pivoting the wrists outward to keep the face visible.
        for side,bone,palm,items in grips:
            point = rig.matrix_world@bone.head
            parent = rig.matrix_world@Matrix.Translation(bone.tail-bone.head)@bone.matrix
            ease = max(0,min(1,(point.z-palm.z)/.64))
            rot = Matrix.Rotation(turn,4,'Z')@Matrix.Rotation(side*ease*.37,4,'Y')
            aim = Matrix.Translation(point)@rot@Matrix.Translation(-palm)
            for obj in items:
                obj.matrix_basis = (parent@obj.matrix_parent_inverse).inverted()@aim
        for anchor, axis, amount, items in joints:
            pivot = Matrix.Translation(anchor)
            wave = salute*(.72+.28*cos(u*4*pi))
            for item in items:
                item.matrix_basis = pivot@Matrix.Rotation(wave*amount,4,axis)@pivot.inverted()
        # A late hop for land pets, a continuous rising arc for the swimmers.
        beat = max(0,min(1,(j-2)/8))
        rise = sin(pi*beat)**2 if i in FLY else 4*beat*(1-beat)
        for p in pets:
            p.scale = (.686 if i in FLY else .737,)*3
            p.location = ((1.013 if i in FLY else .894)+.055*rise,-.36, (.337 if i in FLY else .0)+rise*(.419 if i in FLY else .284))
            p.rotation_euler = (0, .198*sin(beat*2*pi), -.41+.36*rise)
        bpy.context.view_layer.update()

    frame(sc,parts,range(-1,12),pose,.906)
    if task in ('idle','all'):
        pose(-1)
        photo(sc,str(i),0,512,48)
    if task in ('cheer','all'):
        if i == 3:
            from lockmaster import otter, exchange
            # Keep the neutral fit and all stills identical. Only the cheer uses
            # articulated groups in place of the batched companion.
            sc.render.threads = 3
            for obj in pets:
                obj.hide_render = True
            groups = otter(sc)
        for j in range(12):
            if i == 3:
                exchange(rig, groups, pose, j)
            else:
                pose(j)
            photo(sc,str(i)+'-cheer',j,256,24)


if __name__ == '__main__':
    task, *ids = sys.argv[sys.argv.index('--')+1:]
    if task == 'stage-echo':
        WORK = HERE.parents[1]/'.cache/quality/mesa/character-life/release/work'
        task, ids = 'cheer', ['3']
    assert task in ('pet','idle','cheer','all')
    for index in map(int,ids or range(8)):
        if task in ('pet','all'):
            wardrobe.materials.clear()
            shoot_pet(index)
        if task != 'pet':
            shoot(index,task)
