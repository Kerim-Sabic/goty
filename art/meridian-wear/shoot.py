"""Bounded Cycles shoot with one fitted camera for each thirteen-pose pair."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent/'petalreach')]
import loom
from loom import bpy,wardrobe,prepare,photo
from stage import Workshop,pi,cos,sin,rise
from toys import toy
import numpy as np

ROOT=HERE.parents[1]
loom.WORK=ROOT/'.cache/quality/amrudin/meridian/work'

def bounds(sc,parts):
    graph=bpy.context.evaluated_depsgraph_get()
    inverse=sc.camera.matrix_world.inverted()
    points=[]
    for o in parts:
        if o.hide_render or o.type!='MESH':
            continue
        obj=o.evaluated_get(graph)
        verts=obj.data.vertices
        xyz=np.empty(len(verts)*3,dtype=np.float32)
        verts.foreach_get('co',xyz)
        m=np.array(inverse@obj.matrix_world)
        points.append(xyz.reshape(-1,3)@m[:2,:3].T+m[:2,3])
    p=np.concatenate(points)
    return [*p.min(0),*p.max(0)]

def lens(sc,parts,pose,body=None):
    pose(-1)
    if body:
        foot=bounds(sc,body)[1]
    bb=np.array([bounds(sc,parts)])
    if body:
        rows=[]
        for j in range(12):
            pose(j)
            rows.append(bounds(sc,parts))
        bb=np.vstack((bb,rows))
    x,y=bb[:,:2].min(0)
    r,t=bb[:,2:].max(0)
    cam=sc.camera.data
    span=max((r-x)/.918,(t-y)/.892)
    if body:
        foot=min(foot,bb[0,1])
        span=max(span,(t-foot)/.897,(foot-y)/.026)
    cam.ortho_scale=span
    cam.shift_x=(x+r)/(2*span)
    cam.shift_y=foot/span+.4375 if body else (y+t)/(2*span)
    print('LENS',x,y,r,t,span,flush=True)

def shoot(i,mode):
    if mode in ('pet','all','proof'):
        wardrobe.materials.clear()
        sc=wardrobe.scene_setup(36)
        sc.render.threads_mode='FIXED'
        sc.render.threads=4
        sc.render.image_settings.file_format='PNG'
        sc.view_settings.exposure=-.35
        wardrobe._setup_lighting(sc)
        sc.camera.rotation_euler=(pi/2-.22,0,0)
        sc.camera.location=(0,-6.2*cos(.22),6.2*sin(.22))
        assert sc.cycles.device=='GPU'
        shop=Workshop(sc)
        toy(shop,i,True)
        def still(j):
            shop.set_pose(0)
            bpy.context.view_layer.update()
        lens(sc,shop.parts,still)
        photo(sc,str(i)+'-pet',0,256,36)
    if mode=='pet':
        return
    from stage import props
    from costumes import dress
    role,sc,rig=prepare(i%4,40)
    if i==3:
        sc.render.threads=3
    assert sc.cycles.device=='GPU'
    wardrobe._swap_texture(loom.WORK/f'swatch-{i}.png',1)
    body=props._show_meshes(role,set(),sc)
    for obj in body:
        if obj.name=='Barbarian_Round_Shield':
            obj.hide_render=True
    shop=Workshop(sc,rig)
    dress(shop,i)
    costume_tracks=len(shop.tracks)
    toy(shop,i)
    sc.render.use_persistent_data=True
    def pose(j, sample=None):
        f=max(j,0)
        wardrobe._pose(sc,rig,'Idle' if j<0 else 'Cheer',f if sample is None else sample)
        rig.rotation_euler.z=(.18,-.14,-.19,.167,.135,-.16,-.14,.173)[i]*(1-rise(f))
        rig.location.z=.163*rise(f)+.094 if i==3 else 0
        bpy.context.view_layer.update()
        shop.set_pose(f)
        bpy.context.view_layer.update()
    lens(sc,body+shop.parts,pose,body)
    if mode in ('proof','all'):
        pose(-1)
        photo(sc,str(i),0,512,42)
    # Fit and expose the original portrait before adding the retractable jack.
    if i==3:
        from lift import express
        pose=express(shop,body,pose,costume_tracks)
    dest=ROOT/'.cache/quality/mesa/lift-keeper' if mode=='stage-lift' else loom.WORK
    if mode=='stage-lift':
        dest.mkdir(parents=True,exist_ok=True)
    previous=loom.WORK
    try:
        loom.WORK=dest
        for j in range(12) if mode in ('all','cheer','stage-lift') else [6]:
            pose(j)
            photo(sc,str(i)+'-cheer',j,256,24)
    finally:
        loom.WORK=previous

if __name__=='__main__':
    mode,*ids=sys.argv[sys.argv.index('--')+1:]
    if mode=='stage-lift':
        assert not ids
        ids=['3']
    assert mode in ('all','proof','cheer','pet','stage-lift')
    for i in map(int,ids or range(8)):
        shoot(i,mode)
