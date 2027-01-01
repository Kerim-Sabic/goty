"""Conform B01 [120,528) with the game clock unbroken. Render both gates from the same marks."""
import argparse
import csv
import hashlib
import json
import math
import subprocess as sp
from pathlib import Path

FPS, HZ = 24, 48000
START, JOIN, ARRIVAL, END = 120, 288, 382, 528
SAMPLES = HZ // FPS
COUNT = END - START
ROOT = Path('.cache/quality')


def run(*args, capture=False):
    return sp.run([str(x) for x in args], stdout=sp.PIPE if capture else None, check=True).stdout


def ff(*args, capture=False):
    return run('ffmpeg','-nostdin','-hide_banner','-loglevel','error','-xerror','-n',
               '-filter_threads','1','-filter_complex_threads','1','-threads','2',*args,capture=capture)


def info(video):
    return json.loads(run('ffprobe','-loglevel','error','-show_streams','-of','json',video,capture=True))['streams']


def compare_poses(folder):
    data = [json.loads(t) for t in (folder/'poses.jsonl').read_text().splitlines()]
    rows = {(p['g'],p['f']):p for p in data}
    assert len(rows)==len(data)==2*(END-JOIN)
    drift, clearance, planted, strikes = [], [], [], []
    for f in range(JOIN,END):
        left,right = (rows[g,f] for g in 'WV')
        assert all(r['unit']==120 and r['samples']>=16 for r in (left,right))
        feet=left['feet']
        for j,foot in enumerate(feet):
            assert math.dist(foot[:3],right['feet'][j][:3])<1e-5
        if f>=ARRIVAL:
            assert min(abs(p[2]) for p in feet)<1e-5
            continue
        planted.append(sum(p[4] for p in feet))
        for j,(x,y,z,toe,down) in enumerate(feet):
            if f<302:
                clearance.append(-toe)
            if not down:
                continue
            assert abs(z)<.00001
            if f==JOIN:
                continue
            old=rows['W',f-1]['feet'][j]
            # The two sections meet on an editorial ellipse behind the post.
            if old[-1] and f!=345:
                drift.append(math.dist(old[:2],(x,y)))
            if not old[-1]:
                strikes.append(f)
    assert min(planted)>=2 and min(clearance)>.04 and max(drift)<.000001
    return dict(min_support=min(planted),min_clearance_mm=min(clearance)*1000,
                max_plant_drift_mm=max(drift)*1000,landings=sorted(set(strikes)))


def conform(args):
    out=args.out
    out.mkdir(parents=True,exist_ok=False)
    summary=compare_poses(args.bridge)
    cues=list(csv.DictReader((args.sound/'contacts.csv').open(encoding='utf8')))
    audible=[c for c in cues if START*SAMPLES<=int(c['first_sample'])<END*SAMPLES]
    assert len(audible)==34 and [c['stem'] for c in audible].count('lock')==1
    summary['contact_frames']={n:[float(c['frame_24']) for c in audible if c['stem']==n]
                               for n in ('ruler','lock','seat','paws','look')}
    assert all(abs(t-u)<.01 for t,u in zip([summary['contact_frames'][n][0] for n in ('lock','seat','look')],
                                         [287.472,298.608,361.968]))
    delta=[min(abs(t-f) for f in summary['landings']) for t in summary['contact_frames']['paws']]
    summary['max_paw_onset_vs_nearest_landing_frames']=max(delta)
    original=ff('-i',args.sound/'contacts.wav','-f','s24le','-',capture=True)
    expected=original[START*SAMPLES*6:END*SAMPLES*6].ljust(COUNT*SAMPLES*6,b'\0')
    summary['pcm_sha256']=hashlib.sha256(expected).hexdigest()
    for g in 'WV':
        wh=(1920,1080) if g=='W' else (1080,1920)
        game=args.game/f'B01_{g}.mov'
        sv,=info(game)
        assert (sv['width'],sv['height'])==wh and int(sv['nb_frames'])==JOIN-START and sv['r_frame_rate']=='24/1'
        assert all((args.bridge/f'{g}{f:03d}.png').is_file() for f in range(JOIN,END))
        movie=out/f'Bridge-{g}.mov'
        # Keep the original contact track through the edit, including the
        # leading 22 ms of Lock. The separate Survey reference is never mixed.
        convert='scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1,setpts=PTS-STARTPTS'
        graph=(f'[0:v]{convert}[a];[1:v]trim=end_frame={END-JOIN},{convert}[b];'
               '[a][b]concat=n=2:v=1:a=0[v];'
               f'[2:a]atrim=start_sample={START*SAMPLES}:end_sample={END*SAMPLES},asetpts=PTS-STARTPTS,'
               f'apad=whole_len={COUNT*SAMPLES}[s]')
        ff('-i',game,'-threads','1','-framerate',FPS,'-start_number',JOIN,'-i',args.bridge/(g+'%03d.png'),
           '-i',args.sound/'contacts.wav','-filter_complex',graph,'-map','[v]','-map','[s]',
           '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
           '-c:v','libx264','-threads','2','-preset','veryfast','-crf','14','-r',FPS,
           '-c:a','pcm_s24le','-movflags','+faststart',movie)
        v,a=info(movie)
        assert (v['width'],v['height'])==wh and int(v['nb_frames'])==COUNT and v['r_frame_rate']=='24/1'
        assert int(a['sample_rate'])==HZ and int(a['channels'])==2 and int(a['duration_ts'])==COUNT*SAMPLES
        assert ff('-i',movie,'-map','0:a:0','-f','s24le','-',capture=True)==expected
        # Decode every frame and report intentional holds separately from blank frames.
        thumb=(160,90) if g=='W' else (90,160)
        grey=ff('-i',movie,'-an','-vf','scale=%d:%d,format=gray'%thumb,'-f','rawvideo','-',capture=True)
        size=math.prod(thumb)
        assert len(grey)==size*COUNT
        frames=[grey[n:n+size] for n in range(0,len(grey),size)]
        assert min(max(p)-min(p) for p in frames)>40
        summary[g]={'count':len(frames),'equal_thumbnails':[START+i for i in range(1,COUNT) if frames[i]==frames[i-1]],
                    'sha256':hashlib.sha256(movie.read_bytes()).hexdigest()}
        ff('-i',movie,'-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart',out/f'Bridge-{g}.mp4')
        marks=[120,160,224,244,287,288,296,303,316,323,333,345,362,381,382,405,430,454,477,527]
        select='+'.join(f'eq(n\\,{n-START})' for n in marks)
        size,grid=('320:180','4x5') if g=='W' else ('180:320','5x4')
        ff('-i',movie,'-an','-vf',f'select={select},scale={size},tile={grid}','-frames:v',1,'-q:v',2,out/(g+'.jpg'))
        print(g,COUNT,'decoded frames',len(expected)//6,'matching stereo samples',flush=True)
    (out/'timing.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--bridge',type=Path,default=ROOT/'mesa/film/act0307a')
    parser.add_argument('--game',type=Path,default=ROOT/'nabke/survey-cut/cut01')
    parser.add_argument('--sound',type=Path,default=ROOT/'nabke/bridge-film/take01')
    conform(parser.parse_args())
