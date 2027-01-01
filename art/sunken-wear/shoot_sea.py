"""Fixed camera across all 13 paired poses. Uses the Meridian body and lens."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
sys.path[:0] = [str(here), str(here.parent/'meridian-wear')]
from shoot import prepare, loom, photo, bpy, wardrobe, lens
from tide import Workshop, props, optics, pi, cos, sin, rise, tau, ramp
from tide import T, X, Y, Z, K, hinge, hand, Vector
from reef import dress
from fauna import pair

mode, *slots = sys.argv[sys.argv.index('--')+1:]
assert mode in ('study', 'full', 'cheer', 'stage-warden')
CACHE = here.parents[1]/'.cache/quality/amrudin/sunken'
if mode == 'stage-warden':
    if slots:
        raise ValueError('stage-warden takes no slots')
    slots = ['0']
    mode = 'cheer'
    loom.WORK = here.parents[1]/'.cache/quality/mesa/warden-salute'
else:
    loom.WORK = CACHE/('study' if mode == 'study' else 'work')
loom.WORK.mkdir(parents=True, exist_ok=True)


def light(sc):
    assert sc.cycles.device == 'GPU'
    bpy.data.lights['Lake'].color = (.32, .86, 1.)
    bpy.data.lights['Rim'].color = (.64, .99, 1.)
    optics()


def salute(shop, pose, j):
    """Aye aye. Sample the Warden's rig after fitting the original camera."""
    rig = shop.rig
    # warden() adds the float, then sandpiper() adds body, head and wings.
    floaters,perch,head,left,right=[items for _,items in shop.tracks]
    update=bpy.context.view_layer.update
    def swivel(name,rot):
        b=rig.pose.bones[name]
        w=rig.matrix_world
        b.matrix=w.inverted()@hinge(w@b.head,rot)@w@b.matrix
        update()
    def put(items,m):
        for o in items:o.matrix_basis=m

    pose([-1,.75,2,3,4,5,6,7,8,9.64,10.45,-1][j])
    bases=[(b,b.matrix_basis.copy()) for b in rig.pose.bones]
    rig.animation_data.action=None
    for bone,basis in bases:bone.matrix_basis=basis
    update()
    turn=[-.01,.06,.34,.49,.39,.28,.17,.21,.36,.48,.18,.021][j]
    lean=[0,.014,.1,.12,.04,.055,.078,.05,.03,.15,.04,.005][j]
    swivel('head',Z(turn)@Y(lean)@X([0,.07,.03,0,-.04,-.04,-.03,.046,-.012,.15,.07,0][j]))
    lift=[0,.03,.23,.63,.87,1,1,.92,.66,.18,.07,0][j]
    def aim(parent,child,axis):
        v=rig.pose.bones[child].head-rig.pose.bones[parent].head
        v=rig.matrix_world.to_3x3()@v
        target=v.normalized().lerp(Vector(axis).normalized(),lift)
        swivel(parent,v.rotation_difference(target).to_matrix().to_4x4())
    aim('upperarm.r','lowerarm.r',(-.62,-.45,.84))
    aim('lowerarm.r','handslot.r',(-.197,-.28,1))

    # Buoy rolls about the grip, leaving the passenger planted on its brass plate.
    wobble=[0,.28,-.09,.22,-.14,.17,.19,.14,-.07,.21,-.135,0][j]
    swivel('upperarm.l',X([0,.01,.1,.04,.26,.32,.18,.06,.08,.18,.11,0][j]))
    grip=hand(shop)
    carrier=Y(wobble)@T(.485,-.064,.011)
    yaw=[-.50,-.65,-.92,-.86,-.51,-.20,.066,.078,-.45,-.76,-.66,-.50][j]
    foot=T(0,0,.248)@Z(yaw)@K(.69)
    nod=[0,-.08,.15,-.12,.07,.07,-.071,.03,-.09,.57,.31,0][j]
    neck=Vector((0,0,.502))
    bob=hinge(neck,Y(-.62*lean-wobble*.5)@X(nod))
    buoy_pose=T(*grip)@carrier
    put(floaters,buoy_pose)
    put(perch,buoy_pose@foot)
    put(head,buoy_pose@foot@bob)
    # One wing answers the Warden at the frame 6 cue. Both dip at 9.
    for side,items in [(-1,left),(1,right)]:
        flap=[0,.96,.35,.64,1.56,1.73,2.28,2.18,1.56,.33,.21,0][j]
        if side==1 and 4<=j<=8:flap=.21
        put(items,buoy_pose@foot@hinge((side*.19,0,.472),Y(-side*flap)))
    update()


def shoot(i):
    if mode != 'cheer':
        wardrobe.materials.clear()
        sc = wardrobe.scene_setup(38)
        sc.render.threads_mode = 'FIXED'
        sc.render.threads = 4
        sc.render.image_settings.file_format = 'PNG'
        sc.view_settings.exposure = -.35
        wardrobe._setup_lighting(sc)
        light(sc)
        sc.camera.rotation_euler = (pi/2-.22, 0, 0)
        sc.camera.location = (0, -6.2*cos(.22), 6.2*sin(.22))
        solo = Workshop(sc)
        pair(solo, i, True)
        solo.set_pose(0)
        bpy.context.view_layer.update()
        lens(sc, solo.parts, lambda _:None)
        photo(sc, f'{i}-pet', 0, 256, 12 if mode == 'study' else 38)
    role, sc, rig = prepare(i%4, 40)
    if i == 0:
        sc.render.threads = 3
    wardrobe._swap_texture(CACHE/'work'/f'swatch-{i}.png', 1)
    body = props._show_meshes(role, set(), sc)
    for item in body:
        if item.name == 'Barbarian_Round_Shield':
            item.hide_render = True
    light(sc)
    shop = Workshop(sc, rig)
    dress(shop, i)
    pair(shop, i)
    sc.render.use_persistent_data = True
    def pose(frame):
        f = {10:10.4, 11:11.99}.get(frame, max(0, frame))
        wardrobe._pose(sc, rig, 'Idle' if frame < 0 else 'Cheer', f)
        angle = (.17, -.165, -.168, .164, .154, -.133, .181, .165)[i]
        rig.rotation_euler.z = angle*(1-rise(f))
        if i == 6:
            v = tau*ramp(f, 2, 11)
            rig.location.x = -.176*sin(v)
            rig.location.z = .113*(1-cos(v))
            rig.rotation_euler.z += .409*sin(v)
        bpy.context.view_layer.update()
        shop.set_pose(f)
        bpy.context.view_layer.update()
    lens(sc, body+shop.parts, pose, body)
    if mode != 'cheer':
        pose(-1)
        photo(sc, str(i), 0, 512, 12 if mode == 'study' else 42)
    for f in ((3, 6, 8) if mode == 'study' else range(12)):
        if i == 0:
            salute(shop, pose, f)
        else:
            pose(f)
        photo(sc, f'{i}-cheer', f, 256, 12 if mode == 'study' else 24)


for index in map(int, slots or range(8)):
    shoot(index)
