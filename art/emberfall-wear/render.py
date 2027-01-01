"""Fixed-lens Emberfall performances using the shared Meridian camera and rig."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent/'meridian-wear')]
from shoot import loom,lens,prepare,bpy,wardrobe,photo
from stage import Workshop,props,pi,sin,cos,rise,T,X,Y,Z,K,hinge,tau,ramp
from mathutils.bvhtree import BVHTree
from kiln import outfit,mascot

loom.WORK=here.parents[1]/'.cache/quality/mesa/ember/work'

def update():
    bpy.context.view_layer.update()

def xyz(items):
    return [o.matrix_world@v.co for o in items for v in o.data.vertices]
# Preserve the shot's lens, then pose the existing bones in world space.
def swivel(rig,name,turn):
    b=rig.pose.bones[name]
    p=rig.matrix_world@b.matrix
    b.matrix=rig.matrix_world.inverted()@hinge(p.translation,turn)@p
    update()

def setparts(group,m):
    for o in group:o.matrix_basis=m

def seat(pet,m,parts):
    # Lower the rigid passenger until its lowest supported vertex touches the mesh.
    tree=[]
    for ob in parts:
        verts=[ob.matrix_world@v.co for v in ob.data.vertices]
        tree.append(BVHTree.FromPolygons(verts,[tuple(f.vertices) for f in ob.data.polygons]))
    drops=[]
    for ob in pet:
        for v in ob.data.vertices:
            p=m@v.co
            for t in tree:
                hit=t.ray_cast((p.x,p.y,3),(0,0,-1))[0]
                if hit is not None:drops.append(hit.z-p.z)
    assert drops
    return T(0,0,max(drops))@m

def catch_me(shop,pose,j):
    # Clay Turner alone. The kiln tracks are wheel, passenger, then bowl.
    rig=shop.rig
    _,pet,bowl=[items for _,items in shop.tracks]
    mitt=[o for o in shop.parts if o.parent_bone=='handslot.l']
    pose(-1 if j in (0,11) else j)
    if j in (1,10):
        pose(.56 if j==1 else 11.49)
        shop.set_pose(j)
        update()
    # Freeze the evaluated action before adjusting shoulder and gaze.
    matrices=[(b,b.matrix_basis.copy()) for b in rig.pose.bones]
    rig.animation_data.action=None
    for b,m in matrices:b.matrix_basis=m
    update()
    look=[-.01,.1,.32,.6,.84,1,1,1,.86,.63,.29,.022][j]
    pitch=[0,.07,.15,.18,.045,-.05,-.03,.05,-.02,.14,.17,.008][j]
    lean=[0,.01,.06,.1,-.03,-.14,-.09,.05,.11,.15,.07,.005][j]
    swivel(rig,'head',Z(.67*look)@Y(lean)@X(pitch))
    arm=[0,.04,.16,.46,.73,.87,.94,.68,.49,.27,.25,0][j]
    swivel(rig,'upperarm.l',Y(arm))
    swivel(rig,'lowerarm.l',Y(arm*.43))
    # Tip around the bottom rim on alternate clay knocks.
    tilt=[0,.04,.09,-.11,-.44,-.22,.02,.31,.23,.06,-.12,.019][j]
    pot=T(1.08,-.19,.036+.13*abs(sin(tilt)))@Y(tilt)@Z(tau*ramp(j,1,11))
    setparts(bowl,pot)
    update()
    # Pet space pivots around the belly for flight and around the seat on landing.
    yaw=[-.435,-.44,-.49,-.77,-1,-.84,-.72,-.7,.09,.35,-.14,-.39][j]
    tumble=[0,0,.05,-.25,-.32,-.17,-.03,.09,.48,.23,-.11,.028][j]
    if j in (0,11):
        m=seat(pet,T(1.08,-.19,0)@Z(yaw)@Y(tumble)@K(.68),bowl)
    elif j in (5,6,7):
        verts=xyz(mitt)
        tip=max(verts,key=lambda p:p.z)
        m=seat(pet,T(tip.x+(.1 if j==7 else .044),tip.y-.015,0)@Z(yaw)@X((-.05,-.18,-.06)[j-5])@Y(tumble)@K(.68),mitt)
    elif j in (4,8,9):
        x,z={4:(1.044,1.634),8:(1.052,1.82),9:(1.104,1.47)}[j]
        m=T(x,-.25,z)@Z(yaw)@Y(tumble)@K(.68)@T(0,0,-.42)
    else:
        x=1.08+.244*sin(tilt)
        m=seat(pet,T(x,-.19,0)@Z(yaw)@Y(tumble)@K(.68),bowl)
    setparts(pet,m)
    update()

def record(i,mode):
    if mode not in ('cheer','stage-turner'):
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
    if i==3:sc.render.threads=3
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
        rig.rotation_euler.z=(.21,-.16,-.2,.17,.10,-.15,.16,.17)[i]*(1-rise(f))
        rig.location.z=.077*rise(f) if i in (2,6) else 0
        bpy.context.view_layer.update()
        shop.set_pose(f)
        bpy.context.view_layer.update()
    lens(sc,body+shop.parts,pose,body)
    if mode not in ('cheer','stage-turner'):
        pose(-1)
        photo(sc,str(i),0,512,42)
    if mode=='stage-turner':
        loom.WORK=here.parents[1]/'.cache/quality/mesa/clay-turner'
        loom.WORK.mkdir(parents=True,exist_ok=True)
    for f in ([6] if mode=='proof' else range(12)):
        if i==3:catch_me(shop,pose,f)
        else:pose(f)
        photo(sc,f'{i}-cheer',f,256,23)

mode,*ids=sys.argv[sys.argv.index('--')+1:]
if mode=='stage-turner':
    if ids:raise ValueError('stage-turner takes no slots')
    ids=['3']
for slot in map(int,ids or range(8)):record(slot,mode)
