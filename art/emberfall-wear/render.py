"""Fixed-lens Emberfall performances using the shared Meridian camera and rig."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent/'meridian-wear')]
from shoot import loom,lens,prepare,bpy,wardrobe,photo
from stage import Workshop,props,pi,sin,cos,rise
from kiln import outfit,mascot

loom.WORK=here.parents[1]/'.cache/quality/mesa/ember/work'
def record(i,mode):
    if mode!='cheer':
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
    if mode!='cheer':
        pose(-1)
        photo(sc,str(i),0,512,42)
    for f in ([6] if mode=='proof' else range(12)):
        pose(f)
        photo(sc,f'{i}-cheer',f,256,23)

mode,*ids=sys.argv[sys.argv.index('--')+1:]
for slot in map(int,ids or range(8)):record(slot,mode)
