"""Cut the registered B01 reels to H.264/AAC. Inspect every decoded frame."""
import argparse
import csv
import json
from pathlib import Path
import subprocess as sp
import time
import numpy as np

from assemble import FF,EDITS,GATES,RATE,SHOTS,digest,probe,storage,verified
from mix import FRAME,SR,read,level


def marks(length):
    return [i for a,b in EDITS[length] for i in range(a,b)]


def encode(work,dest,length,gate,audio):
    start=time.monotonic()
    storage(dest.parent)
    w,h=GATES[gate]
    if dest.exists(): raise FileExistsError(dest)
    order=marks(length)
    assert len(order)==length*RATE
    assert len(read(audio))==length*SR
    cmd=FF.copy()
    filters=[]
    times=[]
    inventory={}
    for a,b in EDITS[length]:
        for label,(lo,hi) in SHOTS.items():
            if a>=hi or b<=lo: continue
            if label not in inventory: inventory[label]=verified(work,label,gate)
            file,hashes=inventory[label]
            i=max(lo,a)-lo
            j=min(hi,b)-lo
            # Whole-second seek followed by frame counting makes the cut
            # independent of timebase rounding, GOP spacing and handles.
            n=len(filters)
            seek=i//RATE
            cmd.extend(['-threads','1','-ss',str(seek),'-i',str(file)])
            filters.append(f'[{n}:v]trim=start_frame={i-seek*RATE}:end_frame={j-seek*RATE},setpts=PTS-STARTPTS[v{n}]')
            times.extend((src+lo,label,hashes[src]) for src in range(i,j))
    assert [row[0] for row in times]==order
    n=len(filters)
    cmd.extend(['-i',str(audio)])
    cat=''.join(f'[v{i}]' for i in range(n))+f'concat=n={n}:v=1:a=0'
    filters.append(cat+',scale=iw:ih:flags=lanczos+accurate_rnd:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p[v]')
    cmd.extend(['-filter_complex_threads','1','-filter_complex',';'.join(filters),
                '-map','[v]','-map',f'{n}:a','-c:v','libx264','-threads','2','-preset','veryfast',
                '-profile:v','high','-crf','14','-g','48','-r','24','-pix_fmt','yuv420p',
                '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
                '-video_track_timescale','24000','-c:a','aac','-b:a','256k','-ar','48000','-ac','2',
                '-movflags','+faststart',str(dest)])
    sp.run(cmd,check=True)
    with dest.with_suffix('.csv').open('x',newline='') as out:
        writer=csv.writer(out)
        writer.writerow(['frame','source_frame','reel','source_rgb_sha256'])
        for i,row in enumerate(times): writer.writerow((i,*row))
    verify(dest,order,audio)
    print(dest.name,len(order),'frames checked in',round(time.monotonic()-start,1),'s',flush=True)


def verify(dest,order,audio):
    video,sound=probe(dest)
    gate=dest.stem.split('-')[-1]
    w,h=GATES[gate]
    count=len(order)
    assert (video['codec_name'],video['width'],video['height'],video['pix_fmt'])==('h264',w,h,'yuv420p')
    assert video['r_frame_rate']==video['avg_frame_rate']=='24/1'
    assert video['start_time']==sound['start_time']=='0.000000'
    assert int(video['nb_frames'])==count and int(video['duration_ts'])==count*1000
    assert sound['codec_name']=='aac' and int(sound['channels'])==2 and int(sound['sample_rate'])==SR
    assert abs(int(sound['duration_ts'])-count*FRAME)<=1
    times=sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-of','csv=p=0','-show_entries',
        'frame=best_effort_timestamp','-threads','1',str(dest)]).decode()
    assert [int(t.split(',')[0]) for t in times.splitlines() if t.strip()]==list(range(0,1000*count,1000))
    # Preserve exact intentional held frames in the capture. A still image
    # can legitimately encode to slightly different predictions across GOPs.
    tw,th=w//12,h//12
    raw=sp.check_output([*FF,'-i',str(dest),'-an','-vf',f'scale={tw}:{th}:flags=area,format=gray',
        '-fps_mode','passthrough','-f','rawvideo','-'])
    thumb=np.frombuffer(raw,dtype=np.uint8).reshape(count,th,tw)
    assert min(np.ptp(thumb,axis=(1,2)))>40
    diffs=[float(np.abs(t.astype('i2')-prev).mean()) for prev,t in zip(thumb,thumb[1:])]
    still=[order[i+1] for i,v in enumerate(diffs) if v==0]
    y=read(dest)
    x=read(audio)
    assert 0<=len(y)-len(x)<1024
    y=y[:len(x)]
    stats=level(y)
    if stats['dBTP']> -1.0: raise ValueError(stats)
    # Quantify the audio displacement against the uncompressed master.
    # A normalized 2 ms lag scan at the loudest transient avoids judging
    # alignment against a silent first frame.
    index=int(np.argmax(np.abs(x[:,0])))
    lo,hi=max(index-SR//4,96),min(index+SR//4,len(x)-96)
    cross=np.correlate(y[lo-96:hi+96,0],x[lo:hi,0],mode='valid')
    lag=int(cross.argmax())-96
    if abs(lag)>1: raise ValueError(lag)
    report=dict(width=w,height=h,frames=count,hz=SR,samples=len(x),start_seconds=0,lag_samples=lag,
        audio=stats,exact_thumbnail_holds=still,
        largest_changes=sorted([(round(v,2),order[i+1]) for i,v in enumerate(diffs)],reverse=True)[:25],
        sha256=digest(dest),master=digest(audio))
    dest.with_suffix('.json').write_text(json.dumps(report,indent=1)+'\n',encoding='utf8')


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('work',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('full_sound',type=Path)
    ap.add_argument('short_sound',type=Path)
    ap.add_argument('--gates',default='WV',choices=['W','V','WV','S','F','SF'])
    ap.add_argument('--seconds',type=int,nargs='+',choices=list(EDITS),default=list(EDITS))
    ap.add_argument('--check',action='store_true')
    args=ap.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    for length in args.seconds:
        folder=args.full_sound if length==60 else args.short_sound/str(length)
        for g in args.gates:
            path=args.out/f'B01-{length}-{g}.mp4'
            if args.check: verify(path,marks(length),folder/'master.wav')
            else: encode(args.work,path,length,g,folder/'master.wav')
