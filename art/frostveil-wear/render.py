"""Fixed-lens Frostveil performances using the shared Meridian camera and rig."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent/'meridian-wear')]
from shoot import loom,lens,prepare,bpy,wardrobe,photo
from stage import Workshop,props,pi,sin,cos,rise,T,X,Y,Z,K,hinge
from mathutils import Matrix,Vector
from north import outfit,hero_motion
from wildlife import mascot

loom.WORK=here.parents[1]/'.cache/quality/mesa/frost/work'

def snow_tug(shop,pose,j):
    """Slot zero only, after fitting the camera to the original action."""
    rig=shop.rig
    update=bpy.context.view_layer.update
    seal,left,right,towel=[items for _,items in shop.tracks]

    def bone(name):
        return rig.matrix_world@rig.pose.bones[name].head
    def swivel(name,turn):
        b=rig.pose.bones[name]
        p=rig.matrix_world@b.matrix
        b.matrix=rig.matrix_world.inverted()@hinge(p.translation,turn)@p
        update()
    def setparts(group,m):
        for o in group:o.matrix_basis=m

    # Sample the original arm action. Freeze before rotating the head and forearm.
    pose([-1,.55,1,.79,.73,.58,.61,.61,.95,9.82,10,-1][j])
    poses=[(b,b.matrix_basis.copy()) for b in rig.pose.bones]
    rig.animation_data.action=None
    for b,m in poses:b.matrix_basis=m
    update()
    glance=[-.008,.105,.265,.42,.56,.64,.66,.63,.45,.24,.11,.018][j]
    tilt=[0,.015,.02,.1,.17,.24,.25,.23,-.14,.02,-.04,.005][j]
    swivel('head',Z(glance)@Y(tilt)@X(glance*.36))
    # Seal jumps over the lip, absorbs the impact and pushes away on the return.
    x=[1.31,1.29,1.2,1.12,1.03,1.044,1.08,1.10,1.06,1.14,1.24,1.31][j]
    yaw=[-.51,-.58,-.69,-.69,-.42,-.62,-.55,-.736,-.3,-.1,-.37,-.51][j]
    roll=[0,.08,-.06,-.17,-.14,-.23,.08,.136,-.14,.09,.065,0][j]
    pitch=[0,.12,-.25,-.13,.16,-.18,-.27,-.316,-.22,.04,.07,0][j]
    mat=Z(yaw)@Y(roll)@X(pitch)@K(.692)
    floor=[.063,.074,.238,.372,.155,.155,.155,.155,.155,.264,.149,.063][j]
    z=floor-min((mat@v.co).z for o in seal for v in o.data.vertices)
    if j in (0,11):z=.063
    m=T(x,-.351,z)@mat
    setparts(seal,m)
    for side,items in [(-1,left),(1,right)]:
        flap=[0,.24,1.25,.89,.14,.34,.75,1.25,.47,1.08,.24,0][j]
        setparts(items,m@hinge((side*.24,0,.247),Y(side*flap)))

    # Hold through the reduced pose, release at the frame 8 towel cue.
    if 5<=j<=7:
        # Solve a rigid triangle around the elbow to keep the last tassel at the mouth.
        target=m@Vector((-.066,-.505,.334))
        offset=Vector((.072,-.182,.011))
        elbow=bone('lowerarm.l')
        a=bone('handslot.l')-elbow
        b=Vector((.131,0,-.55))
        d=target-offset-elbow
        u=d.normalized()
        proj=(d.length**2+a.length**2-b.length**2)/(2*d.length)
        assert abs(proj)<a.length
        normal=(a-u*a.dot(u)).normalized()
        reach=u*proj+normal*(a.length**2-proj**2)**.5
        swivel('lowerarm.l',a.rotation_difference(reach).to_matrix().to_4x4())
        grip=bone('handslot.l')+offset
        cloth=Matrix.Translation(grip)@b.rotation_difference(target-grip).to_matrix().to_4x4()
        print('FIT',j,(cloth@b-target).length)
        assert (cloth@b-target).length<.001
    else:
        spin=[0,.23,.08,-.13,.035,0,0,0,.38,.16,-.085,0][j]
        cloth=Matrix.Translation(bone('handslot.l'))@T(.072,-.182,.011)@Y(spin)
    setparts(towel,cloth)
    update()

def record(i,mode):
    if mode not in ('cheer','stage-ranger'):
        wardrobe.materials.clear()
        sc=wardrobe.scene_setup(36)
        sc.render.threads_mode='FIXED'
        sc.render.threads=4
        sc.render.image_settings.file_format='PNG'
        sc.view_settings.exposure=-.35
        wardrobe._setup_lighting(sc)
        sc.camera.rotation_euler=(pi/2-.22,0,0)
        sc.camera.location=(0,-6.2*cos(.22),6.2*sin(.22))
        pet=Workshop(sc)
        mascot(pet,i,True)
        pet.set_pose(0)
        bpy.context.view_layer.update()
        lens(sc,pet.parts,lambda _:None)
        photo(sc,f'{i}-pet',0,256,36)
    role,sc,rig=prepare(i%4,40)
    if i==0:sc.render.threads=3
    assert sc.cycles.device=='GPU'
    wardrobe._swap_texture(loom.WORK/f'swatch-{i}.png',1)
    body=props._show_meshes(role,set(),sc)
    for o in body:
        if o.name=='Barbarian_Round_Shield':o.hide_render=True
    shop=Workshop(sc,rig)
    outfit(shop,i)
    mascot(shop,i)
    sc.render.use_persistent_data=True
    def pose(j):
        # Ease back to the bind pose before handing off to the idle portrait.
        f={9:9.28,10:10.71,11:11.94}.get(j,max(0,j))
        wardrobe._pose(sc,rig,'Idle' if j<0 else 'Cheer',f)
        hero_motion(rig,i,f)
        bpy.context.view_layer.update()
        shop.set_pose(f)
        bpy.context.view_layer.update()
    lens(sc,body+shop.parts,pose,body)
    if mode not in ('cheer','stage-ranger'):
        pose(-1)
        photo(sc,str(i),0,512,42)
    if mode=='stage-ranger':
        loom.WORK=here.parents[1]/'.cache/quality/mesa/fjord-ranger'
        loom.WORK.mkdir(parents=True,exist_ok=True)
    for f in ([6] if mode=='proof' else range(12)):
        if i==0:snow_tug(shop,pose,f)
        else:pose(f)
        photo(sc,f'{i}-cheer',f,256,26)

mode,*ids=sys.argv[sys.argv.index('--')+1:]
if mode=='stage-ranger':
    if ids:raise ValueError('stage-ranger takes no slot arguments')
    ids=['0']
for slot in map(int,ids or range(8)):record(slot,mode)
