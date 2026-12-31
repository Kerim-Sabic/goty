"""Benchmark-only driver. The shared studio and its anchor ledger are read-only."""
import sys
sys.dont_write_bytecode=True
import argparse
import importlib
import json
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path[:0]=[str(HERE),str(HERE.parent/'scale')]
import studio
import workshop

CACHE=ROOT/'.cache/benchmarks'
ART=ROOT/'assets/scale'
# Local X for length, local Z for height. Angle controls presentation only.
SPECS={
    'duck':('Rubber duck','length',.10,-26,'tabletop'),
    'cone':('Traffic cone','height',.50,-19,'tabletop'),
    'mug':('Camp mug','height',.09,9,'tabletop'),
    'backpack':('Trail backpack','height',.46,-21,'travel'),
    'chair':('Dining chair','height',.82,27,'furniture'),
    'scooter':('Kick scooter','length',.86,-17,'travel'),
    'camera':('Compact camera','height',.08,-19,'tabletop'),
    'cactus':('Potted cactus','height',.28,-13,'tabletop'),
    'suitcase':('Cabin suitcase','height',.55,23,'travel'),
    'bicycle':('City bicycle','length',1.80,-11,'travel'),
    'arcade':('Arcade cabinet','height',1.72,-23,'furniture'),
    'piano':('Upright piano','height',1.21,15,'furniture'),
    'teapot':('Teapot','height',.18,-10,'tabletop'),
    'postbox':('Pillar postbox','height',1.50,-16,'travel'),
}

def render(key,preview):
    name,axis,meters,yaw,module=SPECS[key]
    directory=CACHE/('proof' if preview else 'final')
    directory.mkdir(parents=True,exist_ok=True)
    path=(directory if preview else ART)/(key+'.webp')
    ss,samples,shadow=(1,12,8) if preview else (2,100,36)
    scene=studio.new_scene()
    studio.setup_render(scene,768*ss,768*ss,samples,preview=preview,threads=4)
    rig=studio.sprite_rig(scene)
    asset=workshop.finish(getattr(importlib.import_module(module),key),axis,meters,yaw)
    units=asset['real']['metersPerUnit']
    assert abs(asset['sizeMM'][0 if axis=='length' else 2]-1000*meters)<.01
    stamp=studio.shoot_sprite(scene,key,asset['objects'],str(path),str(directory),
                              res=768,ss=ss,samples=samples,shadow_samples=shadow,rig=rig,quality=95)
    entry={'id':key,'name':name,'axis':axis,'meters':meters,'pxPerMeter':round(stamp['pxPerUnitX']/units,2),
           'width':stamp['pxWidth'],'height':stamp['pxHeight']}
    print('SPECIMEN',key,'local mm',asset['sizeMM'],'bbox',stamp['bbox'],'density',entry['pxPerMeter'],flush=True)
    (directory/f'{key}.json').write_text(json.dumps({'item':entry,'anchor':stamp,
           'millimeters':asset['sizeMM'],'mPerUnit':units,'ss':ss},indent=2)+'\n',encoding='utf8')
    assert stamp['feetY']==722,(key,stamp['bbox'])
    return entry

def ledger():
    rows=[]
    for key,spec in SPECS.items():
        entry=json.loads((CACHE/'final'/f'{key}.json').read_text(encoding='utf8'))
        row=entry['item']
        assert (row['id'],row['name'],row['axis'],row['meters'])==(key,*spec[:3])
        assert entry['anchor']['feetY']==722
        assert (ART/f'{key}.webp').is_file()
        rows.append(row)
    (HERE/'sizes.json').write_text(json.dumps(rows,indent=2)+'\n',encoding='utf8')
    print('Wrote',len(rows),'benchmarks')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--preview',action='store_true')
    parser.add_argument('--ledger',action='store_true')
    parser.add_argument('keys',nargs='*')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    for key in args.keys or (() if args.ledger else SPECS):
        render(key,args.preview)
    if not args.preview and (args.ledger or not args.keys):
        ledger()
