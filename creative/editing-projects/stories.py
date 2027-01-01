"""Five short Witlands stories. Source and destination run at exactly 24 fps."""
from pathlib import Path
import argparse
import csv
import json
import hashlib
import subprocess as sp

from assemble import FF, CAM, GATES, TAKES, Q, digest, probe, storage
from mix import SR, FRAME, gain, curve, read, fade, canvas, finish, peak_db
from deliver import verify
import numpy as np

CAMPAIGN = Path('../../outputs/brand/your-mind-builds-worlds-01')
MUSIC = json.loads((Path(__file__).resolve().parents[1]/'music/stories.json').read_text())
SOUND = CAMPAIGN/'sound/60'
HOME = CAMPAIGN/'masters'
H = Q/'claude/landing/hanoi01'
P = TAKES/'inserts/scale-take01'
L = TAKES/'inserts/line-take01'
S = TAKES/'bridge-film/take01'
TAKE = {'H':(H,552),'P':(P,600),'L':(L,648),'S':(S,0)}
LENGTH = 360

# Source key, absolute in, absolute out, framing. A still has an explicit
# duration instead of an end. Leave the actual timer outside the Line hold.
CUTS = {
 'B02':[('B',480,576,''),('H',552,598,'case'),('H',598,625,'globe'),
        ('H',625,672,'case'),('H',671,48,'distance-still'),('B',1344,1440,'')],
 'B03':[('L',648,48,'grid-still'),('L',648,796,'grid'),('L',796,840,'case'),('B',1320,1440,'')],
 'B04':[('B',120,288,''),('S',288,302,'case'),('S',302,406,'canal'),('B',1366,1440,'')],
 'B05':[('B',60,96,''),('P',600,632,'case'),('P',632,680,'measure'),('P',680,724,'case'),
        ('B',0,72,''),('B',1312,1440,'')],
 'B06':[('B',768,1008,''),('B',1120,1168,''),('B',1368,1440,'')],
}


def track(out,story,sources):
    out.mkdir(parents=True,exist_ok=False)
    target=MUSIC[story]['sha256']
    file,=[f for f in sources.glob('*.wav') if f.stat().st_size==44+SR*4*15 and digest(f)==target]
    buses={n:canvas(LENGTH*FRAME) for n in ('game','character','foley','effects','location','music')}
    log=[]
    assets={}
    def put(bus,label,where,x,level,head=0,tail=0):
        a=where*FRAME
        b=a+len(x)
        if a<0 or b>len(buses[bus]):
            raise ValueError((label,a,b))
        if peak_db(x)<-90:
            return
        y=x*gain(level)
        fade(y,round(head*SR),round(tail*SR))
        buses[bus][a:b]+=y
        active=np.where((y!=0).any(axis=1))[0]
        start=int(active[0])+a
        log.append((bus,label,start,int(active[-1])+a+1,start/FRAME,peak_db(y)))
    def opening(path):
        y=read(path)
        assets[path.parent.name+'/'+path.name]=digest(path)
        return y
    def part(bus,start,end,where,db=0):
        y=opening(SOUND/(bus+'.wav'))[start*FRAME:end*FRAME]
        if len(y)!=(end-start)*FRAME:
            raise IOError(bus)
        put(bus,bus+' '+str(start),where,y,db,.006,.014)
    # Air carries through the editorial pauses. No additional interaction cue.
    start={'B02':505,'B03':255,'B04':120,'B05':0,'B06':768}[story]
    put('location','canal air',0,opening(SOUND/'location.wav')[start*FRAME:(start+LENGTH)*FRAME],-4,.14,.64)
    if story=='B02':
        part('effects',480,576,0,-3)
        raw=opening(H/'contacts.wav')
        acc=np.zeros_like(raw)
        for fam in ('key-primary','parachute','pin-lands','distance-line'):
            y=opening(H/'stems'/(fam+'.wav'))
            acc+=y
            put('game',fam,96,y,-3 if fam=='parachute' else -1)
        if np.abs(raw-acc).max()>1e-6:
            raise ValueError('City stems')
    elif story=='B03':
        # The slow native picture pass outruns the browser sound clock.
        # The paced take has the same touches and the genuine pencil release.
        put('game','pencil and beads',48,opening(TAKES/'inserts/line-paced/contacts.wav'),-1)
    elif story=='B04':
        raw=opening(S/'contacts.wav')[120*FRAME:406*FRAME]
        acc=np.zeros_like(raw)
        for name in ('ruler','lock','seat','paws','look'):
            y=opening(S/'stems'/(name+'.wav'))[120*FRAME:406*FRAME]
            acc+=y
            put('character' if name in ('paws','look') else 'game',name,0,y,0)
        if np.abs(raw-acc).max()>1e-6:
            raise ValueError('Bridge stems')
    elif story=='B05':
        put('game','size and Grove',36,opening(P/'contacts.wav'),-2)
        part('character',60,96,0,-2)
    elif story=='B06':
        put('game','team confirmation',0,opening(TAKES/'guests/cut01/13/contacts.wav'),-2)
        part('foley',936,1008,168)
    # Keep the instrument only if it appears in this particular cut.
    last=CUTS[story][-1][1]
    if last<=1348:
        for bus in ('character','foley'):
            part(bus,last,1440,LENGTH-(1440-last),-3 if story=='B03' else -1)
    score=opening(file).copy()
    if len(score)!=SR*15:
        raise ValueError('Score duration')
    music_peak=peak_db(score)
    curve(score,{
        'B02':[(0,0),(87,-1),(99,-4),(180,-4),(242,-1),(265,0)],
        'B03':[(0,0),(49,-2),(100,-3),(200,-4),(243,0)],
        'B04':[(0,0),(86,-2),(160,-4),(230,-2),(295,0)],
        'B05':[(0,0),(39,-2),(100,-4),(137,-3),(180,0),(235,-2),(278,0)],
        'B06':[(0,0),(33,-3),(99,-3),(155,-1),(200,0)]
    }[story])
    put('music',MUSIC[story]['cue'],0,score,-9-music_peak,.017,.58 if story=='B04' else .22)
    finish(buses,log,out,assets)


def length(segment):
    source,a,b,mode=segment
    return b if mode.endswith('-still') else b-a


def clip_args(part,gate,one=False):
    name,a,b,mode=part
    if name=='B':
        path=HOME/f'B01-60-{gate}.mov'
    else:
        folder,origin=TAKE[name]
        path=folder/'source.mov'
        a-=origin
    if a<0 or not path.is_file():
        raise ValueError(part)
    args=['-ss',str(a//24),'-i',str(path)]
    start=a%24
    count=1 if mode.endswith('-still') or one else length(part)
    trim=f'trim=start_frame={start}:end_frame={start+count},setpts=PTS-STARTPTS'
    return args,trim,count


def layout(gate,source,mode):
    if source=='B':
        return 'null'
    detail=mode.removesuffix('-still')
    if gate=='V' and mode!='grid-still':
        return 'scale=1080:1920:flags=lanczos+accurate_rnd'
    if detail in ('distance','grid'):
        # Keep both ends of the distance line inside the result insert.
        # The introductory pause crops out the live timer. The grid then
        # resumes at the same coordinates, including on a portrait screen.
        if detail=='distance':
            crop='crop=2160:2010:0:1340,scale=1160:1080:flags=lanczos'
        else:
            crop='crop=2160:2160:0:840,scale=1080:1080:flags=lanczos'
        w,h=GATES[gate]
        return ('split=2[original][light];'
                f'[light]crop=1800:1800:180:1020,scale=80:80:flags=area,gblur=sigma=13,'
                f'eq=brightness=-0.14:saturation=0.55,scale={w}:{h},format=rgb24[air];'
                f'[original]{crop},format=rgb24[card];'
                '[air][card]overlay=(W-w)/2:(H-h)/2:format=rgb')
    if detail=='case':
        return 'case'
    y={'globe':893,'measure':2382}[detail] if detail!='canal' else 832
    if detail=='canal':
        region=f'crop=2048:1152:56:{y}'
    else:
        region=f'crop=2160:1215:0:{y}'
    return region+',scale=1920:1080:flags=lanczos+accurate_rnd'


def pictures(part,gate):
    args,trim,count=clip_args(part,gate)
    crop=layout(gate,part[0],part[3])
    cmd=[*FF,*args]
    if crop=='case':
        metal=TAKES/'guests/cut01/09/layers/W-brass.png'
        bg=CAM/'canal16a/W120.png'
        cmd+=['-threads','1','-framerate','24','-i',str(bg),'-threads','1','-framerate','24','-i',str(metal)]
        graph=('[1:v]gblur=sigma=12,eq=brightness=-0.12:saturation=0.68,format=rgb24[canal];'
               '[canal][2:v]overlay=0:0:format=rgb,loop=loop=-1:size=1:start=0,setpts=N/(24*TB)[stage];'
               f'[0:v]{trim},scale=540:960:flags=lanczos+accurate_rnd,format=rgb24[player];'
               '[stage][player]overlay=690:60:format=rgb:shortest=1[out]')
        cmd+=['-filter_complex_threads','1','-filter_complex',graph,'-map','[out]']
    else:
        cmd+=['-vf',trim+','+crop]
    cmd+=['-an','-frames:v',str(count),'-fps_mode','passthrough','-threads','1',
          '-pix_fmt','rgb24','-f','rawvideo','-']
    w,h=GATES[gate]
    with sp.Popen(cmd,stdout=sp.PIPE) as p:
        for i in range(count):
            rgb=p.stdout.read(w*h*3)
            if len(rgb)!=w*h*3:
                raise IOError((part,i,'incomplete picture'))
            for _ in range(length(part) if part[3].endswith('-still') else 1):
                yield rgb
        if p.stdout.read(1) or p.wait():
            raise IOError(part)


def film(story,g,output,sound):
    if sum(map(length,CUTS[story]))!=LENGTH:
        raise ValueError(story)
    output.mkdir(parents=True,exist_ok=True)
    storage(output)
    wav=sound/story/'master.wav'
    dest=output/(story+'-15-'+g+'.mp4')
    if any(dest.with_suffix(ext).exists() for ext in ('.mp4','.csv','.json')):
        raise FileExistsError(dest)
    w,h=GATES[g]
    cmd=[*FF,'-f','rawvideo','-framerate','24','-video_size',f'{w}x{h}',
         '-pix_fmt','rgb24','-i','-','-i',str(wav),'-map','0:v','-map','1:a',
         '-vf','scale=iw:ih:flags=lanczos+accurate_rnd:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
         '-c:v','libx264','-threads','2','-preset','veryfast','-profile:v','high','-crf','14',
         '-g','48','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709',
         '-color_trc','bt709','-color_range','tv','-video_track_timescale','24000',
         '-c:a','aac','-b:a','256k','-ar','48000','-ac','2','-movflags','+faststart',str(dest)]
    rows=[]
    with sp.Popen(cmd,stdin=sp.PIPE) as encoder:
        for part in CUTS[story]:
            source,a,b,framing=part
            before=len(rows)
            for i,rgb in enumerate(pictures(part,g)):
                index=a if framing.endswith('-still') else a+i
                rows.append((len(rows),source,index,framing,hashlib.sha256(rgb).hexdigest()))
                encoder.stdin.write(rgb)
            if len(rows)-before!=length(part):
                raise IOError(part)
        encoder.stdin.close()
        if encoder.wait():
            raise IOError(dest)
    with dest.with_suffix('.csv').open('x',newline='') as f:
        t=csv.writer(f)
        t.writerow(['frame','take','absolute_source_frame','framing','rgb_sha256'])
        t.writerows(rows)
    verify(dest,list(range(LENGTH)),wav)
    print(dest.name,'verified',len(rows),'frames',flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('work',type=Path)
    p.add_argument('--music',type=Path,default=Path('../../outputs/score'))
    p.add_argument('--audio',action='store_true')
    p.add_argument('--pictures',type=Path)
    p.add_argument('--gates',choices=['W','V','WV'],default='WV')
    p.add_argument('--stories',choices=list(CUTS),nargs='+',default=list(CUTS))
    args=p.parse_args()
    if not (args.audio or args.pictures):
        p.error('Choose audio, pictures, or both')
    sound=args.work/'sound'
    for story in args.stories:
        if args.audio:
            track(sound/story,story,args.music)
        if args.pictures:
            for gate in args.gates:
                film(story,gate,args.pictures,sound)
