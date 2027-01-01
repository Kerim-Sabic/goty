"""Independently reconcile four B01 gates, five cuts, camera records and screenings."""
from pathlib import Path
import argparse
import csv
import json
import sys

# Leave the standard library's inspect module available to NumPy.
here = Path(__file__).resolve().parent
sys.path[:] = [str(here.parent/'editing-projects')] + [p for p in sys.path if Path(p).resolve()!=here]
from assemble import CAM, GATES, EDITS, SHOTS, digest, verified
from deliver import marks


def require(value, detail):
    if not value:
        raise ValueError(detail)


def projection():
    logs = (
        ('sunrise/banksOpen02/opening',0,48,'WV'), ('banksReach02/poses',48,120,'WV'),
        ('canal16a/poses',120,200,'W'), ('act0307a/poses',288,528,'WV'),
        ('meridian/banksFlight02/flight',528,576,'WV'), ('fair/fairAir03/proof',768,936,'W'),
        ('fair/fairFull03/proof',936,1248,'WV'), ('title/titleFull03/log',1248,1440,'WV'),
    )
    cameras = {}
    for name,start,end,gates in logs:
        rows = [json.loads(line) for line in (CAM/(name+'.jsonl')).read_text().splitlines()]
        take = {(r.get('g',r.get('gate')),r.get('f',r.get('frame'))):r for r in rows}
        require(len(take)==len(rows) and set(take)=={(g,f) for g in gates for f in range(start,end)},name)
        cameras.update(take)
    for g in 'WV':
        hold = [cameras[g,f]['type'] for f in range(1354,1440)]
        require(all(t==hold[0] for t in hold),'Title shift')
        for x1,y1,x2,y2 in hold[0]:
            require(0<x1<x2<1 and 0<y1<y2<1,'Outside gate')
    supports = min(sum(int(foot[4]) for foot in cameras[g,f]['feet'])
                   for g in 'WV' for f in range(288,382))
    contact = max(abs(cameras[g,f]['gap']) for g in 'WV' for f in range(1318,1337))
    require(supports>=2 and contact<.00001,'Contact')
    return dict(logged_poses=len(cameras),minimum_supports=supports,press_gap_metres=contact)


def run(args):
    output = {}
    signs = json.loads((args.ocr/'ocr.json').read_text(encoding='utf-8-sig'))
    signs = {s['file']:s for s in signs}
    for gate,dimensions in GATES.items():
        source = []
        for label,(a,b) in SHOTS.items():
            hashes = verified(args.reels,label,gate)[1]
            require(len(hashes)==b-a and len(source)==a,label)
            source.extend((label,h) for h in hashes)
        for seconds in EDITS:
            movie = args.export/f'B01-{seconds}-{gate}.mp4'
            report = json.loads(movie.with_suffix('.json').read_text())
            require(report['sha256']==digest(movie),movie)
            require((report['width'],report['height'])==dimensions,gate)
            require(report['master']==digest(args.sound/str(seconds)/'master.wav'),'Mix')
            require(report['lag_samples']==0 and report['audio']['dBTP']<=-1,'Sound')
            require(signs[movie.name]['letters_match'] and signs[movie.name]['frame']==seconds*24-20,'Sign')
            order = marks(seconds)
            with movie.with_suffix('.csv').open(newline='') as table:
                rows = list(csv.DictReader(table))
            require(len(rows)==len(order)==seconds*24==report['frames'],movie)
            for i,(row,f) in enumerate(zip(rows,order)):
                require((int(row['frame']),int(row['source_frame']))==(i,f),movie)
                require((row['reel'],row['source_rgb_sha256'])==source[f],movie)
            screens = []
            for rate in (1,0.5,0.25):
                logs = [path/(movie.name+'-'+str(rate)+'.json') for path in args.playback]
                for log in logs:
                    if not log.is_file():
                        continue
                    result=json.loads(log.read_text())
                    require(result['sha256']==report['sha256'] and result['rate']==rate,log)
                    screens.append(dict(speed=rate,ok=result['ok'],dropped=result['dropped'],
                                        callbacks=result['callbacks'],frames=result['total'],
                                        stalls=sum(t>0 for t in result['stalls'])))
            if args.strict:
                passed = {s['speed'] for s in screens if s['ok'] and not s['dropped']
                          and not s['stalls'] and s['frames']==seconds*24}
                require(passed=={1,.5,.25},movie)
            output[movie.name] = dict(frames=len(rows),sha256=report['sha256'],audio=report['audio'],
                                      text=signs[movie.name]['text'],screenings=screens)
    summary = dict(deliveries=len(output),frames=sum(r['frames'] for r in output.values()),
                   screened=sum(len(r['screenings']) for r in output.values()))
    if args.poses:
        summary.update(projection())
    print(summary)
    with args.report.open('x',encoding='utf8') as file:
        json.dump(dict(summary=summary,films=output),file,indent=2,ensure_ascii=False)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('reels','export','sound','ocr','report'):
        p.add_argument(name,type=Path)
    p.add_argument('--playback',nargs='+',type=Path,default=[])
    p.add_argument('--strict',action='store_true')
    p.add_argument('--poses',action='store_true')
    run(p.parse_args())
