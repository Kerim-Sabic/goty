"""Cycles renders of First Flight costumes and decorations. Four threads, one local GPU."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'monthly'))
sys.path.insert(0,str(HERE))
import bpy
from studio import prepare, wardrobe
from tailor import dress

WORK=HERE.parents[1]/'.cache/amrudin-commerce/work'
WORK.mkdir(exist_ok=True, parents=True)


def save(scene,name,i):
    scene.render.filepath=str(WORK/f'{name}-{i}.png')
    bpy.ops.render.render(write_still=True)
    print('READY',name,i,scene.cycles.device,flush=True)


def outfit(role,phase):
    i=wardrobe.HEROES.index(role)
    _,scene,rig=prepare(i,40)
    wardrobe._swap_texture(WORK/f'swatch-{i}.png',1)
    objects,wings=dress(role,scene,rig)
    turn=.274 if i in (0,3) else -.23
    rig.rotation_euler.z=turn
    scene.render.use_persistent_data=True
    bpy.context.view_layer.update()
    if phase in ('idle','all'):
        scene.render.resolution_x=scene.render.resolution_y=512
        wardrobe._fit_camera(scene,rig,objects,[('Idle',0)],.90)
        save(scene,role,0)
    if phase=='idle':
        return
    from victory import fly
    fly(scene,rig,turn,wings,objects,role,save)


if __name__=='__main__':
    task,*ids=sys.argv[sys.argv.index('--')+1:]
    if task=='effects':
        from decorations import render
        render(save,ids)
    elif task in ('idle','cheer','all'):
        for role in ids or wardrobe.HEROES:
            outfit(role,task)
    else:
        raise ValueError('choose idle, cheer, all or effects')
