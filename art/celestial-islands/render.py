"""Blender entry point. Render stills, 16 loop poses and a cached continuity pose."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from capital import *

def sculpt(sc,name,index,edge,samples,tag):
    reset()
    t=index*tau/COUNT
    lights(sc,name=='sun',t)
    if name=='sun':
        from sun import build
    else:
        from moon import build
    build(t)
    finish()
    sc.cycles.samples=samples
    sc.render.resolution_x=sc.render.resolution_y=edge
    sc.cycles.seed=37
    sc.render.filepath=str(WORK/f'{name}-{tag}.png')
    print(name,tag,edge,'px',sc.cycles.device,flush=True)
    bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--test',action='store_true')
    p.add_argument('--poses',nargs='+',type=int)
    p.add_argument('--only',choices=['sun','moon'])
    p.add_argument('--part',choices=['all','still','loop'],default='all')
    a=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    WORK.mkdir(parents=True,exist_ok=True)
    sc=scene_setup(24)
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGBA'
    sc.render.image_settings.color_depth='8'
    sc.cycles.max_bounces=4
    sc.cycles.transparent_max_bounces=8
    sc.view_settings.exposure=-.521
    for name in ([a.only] if a.only else ['sun','moon']):
        if a.test:
            for i in a.poses or (0,4,12):
                sculpt(sc,name,i,456,12,f'test-{i}')
        else:
            if a.part!='loop':
                sculpt(sc,name,0,768,64,'still')
            if a.part!='still':
                for i in a.poses or range(COUNT+1):
                    sculpt(sc,name,i,384,36,f'pose-{i:02}')
