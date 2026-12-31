"""Sample original CC0 KayKit skeletons, preserving one anchor through each loop."""
import argparse
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from sculpt import *

ACTIONS = {'idle':'Idle','walk':'Walking_A','cheer':'Cheer'}
SOURCE = ROOT/'.cache/models/KayKit-Character-Pack-Adventures-1.0-main/addons/kaykit_character_pack_adventures/Characters/gltf'
DEST = CACHE/'heroes'
DEST.mkdir(exist_ok=True)

def pose(sc,rig,key,i):
    action = bpy.data.actions[ACTIONS[key]]
    anim = rig.animation_data
    anim.use_nla = False
    anim.action = action
    anim.action_slot = action.slots[0]
    # Half-open intervals avoid a duplicate pose on the loop boundary.
    start,stop = action.frame_range
    t = start+i*(stop-start)/12
    sc.frame_set(int(t),subframe=t%1)

def fit(sc,rig,visible):
    # Include moving limbs and props over the whole set, then freeze the camera.
    x_min,y_min,x_max,y_max = 9.,9.,-9.,-9.
    for key in ACTIONS:
        for i in range(12):
            pose(sc,rig,key,i)
            deps = bpy.context.evaluated_depsgraph_get()
            for obj in visible:
                evaluated = obj.evaluated_get(deps)
                transform = sc.camera.matrix_world.inverted() @ evaluated.matrix_world
                for v in evaluated.data.vertices:
                    x,y,_ = transform @ v.co
                    x_min,x_max = min(x_min,x),max(x_max,x)
                    y_min,y_max = min(y_min,y),max(y_max,y)
    span = max(x_max-x_min,y_max-y_min)/.926
    sc.camera.data.ortho_scale = span
    sc.camera.data.shift_y = (y_max+y_min)/2/span
    sc.camera.data.shift_x = (x_max+x_min)/2/span
    print('HERO bounds',x_min,y_min,x_max,y_max,'span',span,flush=True)

def crest(name,rig,sc,visible):
    # Author the ornaments at Idle[0], then lock them to the animated hat or helmet.
    pose(sc,rig,'idle',0)
    anchor = bpy.data.objects['Knight_Helmet' if name=='Knight' else 'Mage_Hat']
    initial = set(sc.objects)
    if name=='Knight':
        disc(GOLD,0,.008,2.372,.113,.117,.084,12,.012)
        ring(GOLD,0,.008,2.475,.079,.018)
        for i in range(7):
            a = i/6
            ball(('ED1A34','F7393E','DC1B35')[i%3],0,.015+.47*a,2.489+.185*sin(a*pi*.98),
                 .081+.043*sin(pi*a),.155,.141-.072*a)
        for sign in (-1,1):
            ball(GOLD,.497*sign,-.259,1.872,.061,.064,.064)
    else:
        with place(.011,-.424,2.175,rx=1.303):
            disc(GOLD,0,0,-.034,.177,.066,.174,8,.01,pi/8)
            disc('=21D4FF',0,0,.028,.125,.059,.047,8,.009,pi/8)
        ball(GOLD,-.009,.339,2.715,.067)
        rod(GOLD,(-.009,.34,2.69),(.198,.34,2.557),.014)
        ball('=22C7FC',.203,.34,2.532,.078,detail=2,smooth=False)
    finish()
    for obj in set(sc.objects)-initial:
        obj.parent = anchor
        obj.matrix_parent_inverse = anchor.matrix_world.inverted()
        visible.append(obj)

def render(name,check):
    materials.clear()
    sc = scene_setup(28)
    lamp = bpy.data.lights.new("Bounce",'AREA')
    lamp.energy,lamp.shape,lamp.size,lamp.color = 93,'DISK',3.1,(.86,.91,1.)
    fill = bpy.data.objects.new("Bounce",lamp)
    fill.location = (0,-3.,1.2)
    fill.rotation_euler = (pi/2,0,0)
    sc.collection.objects.link(fill)
    sc.camera.rotation_euler = (pi/2-.235,0,0)
    sc.camera.location = (0,-6*cos(.235),6*sin(.235))
    sc.render.image_settings.file_format = 'PNG'
    bpy.ops.import_scene.gltf(filepath=str(SOURCE/(name+'.glb')))
    rig = next(o for o in sc.objects if o.type=='ARMATURE')
    rig.rotation_mode = 'XYZ'
    rig.rotation_euler.z = 0.
    visible = []
    for obj in sc.objects:
        if obj.type == 'MESH':
            obj.hide_render = not obj.name.startswith(name+'_')
            if not obj.hide_render:
                visible.append(obj)
    for m in bpy.data.materials:
        if m.use_nodes and (p:=m.node_tree.nodes.get('Principled BSDF')):
            p.inputs['Roughness'].default_value = .44
            p.inputs['Specular IOR Level'].default_value = .31
    crest(name,rig,sc,visible)
    rig.rotation_euler.z = .36 if name=='Knight' else -.36
    fit(sc,rig,visible)
    pose(sc,rig,'idle',0)
    sc.render.filepath = str(DEST/(name.lower()+'.png'))
    bpy.ops.render.render(write_still=True)
    if check:
        return
    sc.render.resolution_x = sc.render.resolution_y = 256
    sc.cycles.samples = 15
    sc.render.use_persistent_data = True
    for key in ACTIONS:
        for i in range(12):
            pose(sc,rig,key,i)
            sc.render.filepath = str(DEST/f'{name.lower()}-{key}-{i}.png')
            bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true')
    parser.add_argument('names',nargs='*')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    for name in args.names or ['Knight','Mage']:
        render(name,args.check)
