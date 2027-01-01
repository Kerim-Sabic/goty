"""B01 editor. Frame-accurate RGB assembly from native gameplay and rendered cameras.

Run at the project root. No cross-fades through a puzzle, time stretching or
embedded sound. All ranges are half open and all positions use the 24 Hz clock.
"""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import time

os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np

Q=Path('.cache/quality')
CAM=Q/'mesa/film'
TAKES=Q/'nabke'
SURVEY=TAKES/'survey-cut/cut01'
GUESTS=TAKES/'guests/cut01'
INSERTS=TAKES/'inserts'
GATES={'W':(1920,1080),'V':(1080,1920),'S':(1080,1080),'F':(1080,1350)}
RATE=24
FF=['ffmpeg','-nostdin','-v','error','-xerror','-n','-filter_threads','1','-threads','1']
SHOTS={
    'first':(0,120),
    'survey':(120,288),
    'cross':(288,528),
    'flight':(528,576),
    'games':(576,768),
    'fair':(768,936),
    'rise':(936,1248),
    'title':(1248,1440),
}
# Independent editorial structures. Source frames always play at normal speed.
EDITS={
    60:[(0,1440)],
    45:[(48,624),(679,720),(768,960),(1169,1440)],
    30:[(768,800),(120,408),(800,960),(1200,1440)],
    15:[(60,100),(160,384),(1344,1440)],
    6:[(68,96),(256,324),(1392,1440)],
}
for seconds,spans in EDITS.items():
    assert sum(b-a for a,b in spans)==seconds*RATE
    assert all(0<=a<b<=1440 for a,b in spans)


def digest(path):
    with path.open('rb') as file:
        return hashlib.file_digest(file,'sha256').hexdigest()


def probe(file):
    return json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(file)]))['streams']


def stream(args,count,gate,filters='null'):
    w,h=GATES[gate]
    command=[*FF,*args,'-an','-vf',filters,'-frames:v',str(count),'-pix_fmt','rgb24','-f','rawvideo','-']
    with sp.Popen(command,stdout=sp.PIPE) as p:
        for i in range(count):
            block=p.stdout.read(w*h*3)
            if len(block)!=w*h*3:
                raise IOError(f'Short {i}/{count}: {args}')
            yield block
        if p.stdout.read(1) or p.wait()!=0: raise IOError(args)


def movie(file,gate,start,count,native=False):
    video=probe(file)[0]
    assert video['r_frame_rate']=='24/1' and int(video['nb_frames'])>=start+count
    w,h=GATES[gate]
    if native:
        assert (video['width'],video['height'])==((2160,1215) if gate=='W' else (2160,3840))
    else:
        assert (video['width'],video['height'])==(w,h)
    cut=f'trim=start_frame={start}:end_frame={start+count},setpts=PTS-STARTPTS'
    if native: cut+=f',scale={w}:{h}:flags=lanczos+accurate_rnd'
    yield from stream(['-i',str(file)],count,gate,cut)


def frames(folder,gate,start,end,filters='null'):
    directory=CAM/folder
    for i in range(start,end):
        path=directory/f'{gate}{i:03}.png'
        if not path.is_file(): raise FileNotFoundError(path)
        with path.open('rb') as file: header=file.read(24)
        if tuple(int.from_bytes(header[a:a+4],'big') for a in (16,20))!=GATES[gate]:
            raise ValueError(path)
    yield from stream(['-framerate','24','-start_number',str(start),'-i',str(directory/(gate+'%03d.png'))],
                      end-start,gate,filters)


def matte(folder,name):
    base=folder/'layers'
    def layer(suffix,fmt):
        path=base/(name+'-'+suffix+'.png')
        data=sp.check_output([*FF,'-i',str(path),'-frames:v','1','-f','rawvideo','-pix_fmt',fmt,'-'])
        return np.frombuffer(data,np.uint8).reshape(1080,1920,-1)
    mask=layer('matte','gray')
    bg=layer('base','rgb24')
    box=json.loads((base/'layout.json').read_text())[name]['aperture_xywh']
    x,y,w,h=box
    assert not mask[y:y+h,x:x+w].any() and mask.max()==255
    return bg,mask,box


def inlay(front,water,layers):
    # Remove the old underlay in display RGB, keeping the premultiplied
    # contribution of fine metalwork on its antialiased boundary.
    bg,mask,(x,y,w,h)=layers
    fg=np.frombuffer(front,np.uint8).reshape(1080,1920,3)
    plate=np.frombuffer(water,np.uint8).reshape(1080,1920,3)
    out=fg.copy()
    # Integer magnitude up to 255*255, with rounding only at the end.
    for a in range(0,1080,96):
        r=slice(a,a+96)
        delta=plate[r].astype('i4')-bg[r]
        change=(delta*mask[r]+127)//255
        out[r]=np.clip(fg[r]+change,0,255)
    assert np.array_equal(out[y:y+h,x:x+w],fg[y:y+h,x:x+w])
    return out.tobytes()


def guest(shot,gate):
    folder=GUESTS/shot
    city=shot=='09'
    n=48 if city else 168
    close='W-close' if gate=='W' and not city else gate
    plate=movie(folder/(close+'.mov'),gate,0,n)
    if gate=='V':
        yield from plate
        return
    under=(frames('canal16a','W',120,142,'gblur=sigma=9,eq=brightness=-0.09:saturation=0.73') if city else
           frames('fair/fairAir03','W',768,936))
    layouts={'W':matte(folder,'W')}
    if not city: layouts[close]=matte(folder,close)
    for i,front in enumerate(plate):
        if city and i>=22:
            yield front
        else:
            layer=layouts[close if i<98 else 'W']
            yield inlay(front,next(under),layer)
    assert next(under,None) is None


def picture(label,g):
    if label=='first':
        yield from frames('sunrise/banksOpen02',g,0,48)
        yield from frames('banksReach02',g,48,120)
    elif label=='survey':
        yield from movie(SURVEY/f'B01_{g}.mov',g,0,168)
    elif label=='cross':
        yield from frames('act0307a',g,288,528)
    elif label=='flight':
        yield from frames('meridian/banksFlight02',g,528,576)
    elif label=='games':
        yield from guest('09',g)
        # Keep nine genuine score frames. The first incoming frame of Line
        # is now its pointer-down, still before any ink or badge changes.
        with (INSERTS/'handles02/scale-W.csv').open(encoding='utf-8-sig') as table:
            rows=list(csv.DictReader(table))
        assert rows[69]['tally']!='100 / 100'
        assert all(row['cm']=='30 cm' and row['tally']=='100 / 100' for row in rows[70:79])
        source='handles02/scale-W.mov' if g=='W' else 'scale-take01/source.mov'
        yield from movie(INSERTS/source,g,24,55,True)
        yield from movie(INSERTS/f'edit01/{g}.mov',g,55,89)
    elif label=='fair':
        yield from guest('13',g)
    elif label=='rise':
        yield from frames('fair/fairFull03',g,936,1248)
    elif label=='title':
        yield from frames('title/titleFull03',g,1248,1440)
    else: raise KeyError(label)


def feed(folder,label,gate):
    """Social cameras. Protect the UI, particularly Confirm and Cancel."""
    h=GATES[gate][1]
    square=gate=='S'
    center=(1920-h)//2
    box='crop=1080:1080:420:0' if square else 'crop=864:1080:528:0,scale=1080:1350:flags=lanczos'
    lo,hi=SHOTS[label]
    reels={}
    def source(g):
        if g not in reels: reels[g]=verified(folder,label,g)[0]
        return reels[g]
    def region(a,b,y=None):
        assert lo<=a<b<=hi
        wide=y=='case'
        clip=source('W' if wide else 'V')
        crop=box if wide else f'crop=1080:{h}:0:{center if y is None else y}'
        if label=='survey' and a==160 and not square:
            # Stop in the gap between the instruction and the reading.
            crop='crop=1064:1330:8:0,scale=1080:1350:flags=lanczos'
        trim=f'trim=start_frame={a-lo}:end_frame={b-lo},setpts=PTS-STARTPTS'
        yield from stream(['-i',str(clip)],b-a,gate,trim+','+crop)

    def mount(a,b,bank):
        # Scale and keyboard use the same brass instrument as Survey.
        # This aperture is always the unmodified 9:16 picture. The brass
        # is composited first, so no overlay can cover a control.
        layers=GUESTS/'09/layers'
        cmd=[*FF,'-framerate','24','-start_number',str(bank),'-i',str(CAM/'canal16a/W%03d.png'),
             '-threads','1','-i',str(layers/'W-brass.png'),'-threads','1','-i',str(source('V'))]
        graph=(f'[0:v]gblur=sigma=11,eq=brightness=-0.10:saturation=0.70,format=rgb24[canal];'
               f'[canal][1:v]overlay=0:0:format=rgb[housing];'
               f'[2:v]trim=start_frame={a-lo}:end_frame={b-lo},setpts=PTS-STARTPTS,'
               'scale=540:960:flags=lanczos,format=rgb24[app];'
               '[housing][app]overlay=690:60:format=rgb:shortest=1,'+box+'[out]')
        cmd.extend(['-filter_complex_threads','1','-filter_complex',graph,'-map','[out]','-an',
                    '-frames:v',str(b-a),'-pix_fmt','rgb24','-f','rawvideo','-'])
        size=1080*h*3
        with sp.Popen(cmd,stdout=sp.PIPE) as p:
            for _ in range(b-a):
                frame=p.stdout.read(size)
                if len(frame)!=size: raise IOError('Incomplete social aperture')
                yield frame
            if p.stdout.read(1) or p.wait(): raise IOError('Aperture failed')

    if label=='survey':
        yield from region(120,160,'case')
        yield from region(160,200,118 if square else 0)
        yield from region(200,288,1920-h)
    elif label=='games':
        yield from region(576,598,'case')
        yield from region(598,624,center-70 if square else 121)
        yield from mount(624,679,120)
        yield from region(679,720,408 if square else 265)
        yield from mount(720,768,132)
    elif label=='fair':
        yield from region(768,866,'case' if square else center)
        yield from region(866,936)
    else:
        yield from region(lo,hi)


def storage(folder):
    if shutil.disk_usage(folder).free<8*(1024**3): raise OSError('Less than 8 GiB scratch space free')


def reel(folder,label,g):
    storage(folder)
    lo,hi=SHOTS[label]
    w,h=GATES[g]
    out=folder/f'{g}-{label}.mov'
    log=out.with_suffix('.json')
    if log.exists() or out.exists(): raise FileExistsError(out)
    command=[*FF,'-f','rawvideo','-video_size',f'{w}x{h}','-pix_fmt','rgb24','-framerate','24','-i','-',
        '-an','-c:v','libx264rgb','-crf','0','-preset','veryfast','-tune','zerolatency','-g','24',
        '-sc_threshold','0','-threads','1','-pix_fmt','rgb24','-colorspace','0','-color_range','pc',
        '-color_primaries','bt709','-color_trc','iec61966-2-1','-video_track_timescale','24000',str(out)]
    hashes=[]
    start=time.monotonic()
    with sp.Popen(command,stdin=sp.PIPE) as encoder:
        footage=feed(folder,label,g) if g in ('F','S') else picture(label,g)
        for i,frame in enumerate(footage):
            if i%64==0: storage(folder)
            hashes.append(hashlib.sha256(frame).hexdigest())
            encoder.stdin.write(frame)
        encoder.stdin.close()
        if encoder.wait()!=0: raise IOError(out)
    assert len(hashes)==hi-lo
    assert hashes==[hashlib.sha256(x).hexdigest() for x in movie(out,g,0,hi-lo)]
    log.write_text(json.dumps(dict(gate=g,shot=label,start=lo,end=hi,sha256=digest(out),rgb=hashes),indent=1)+'\n')
    print(out.name,len(hashes),'frames verified in',round(time.monotonic()-start,2),'s',flush=True)


def verified(folder,label,gate):
    clip=folder/f'{gate}-{label}.mov'
    data=json.loads(clip.with_suffix('.json').read_text())
    assert (data['start'],data['end'])==SHOTS[label]
    assert data['gate']==gate and data['shot']==label
    assert data['sha256']==digest(clip)
    return clip,data['rgb']


def cut(folder,out,gate,duration):
    count=duration*RATE
    assert duration==60
    files={}
    for label,(lo,hi) in SHOTS.items():
        if any(a<hi and b>lo for a,b in EDITS[duration]):
            files[label]=verified(folder,label,gate)
    listing=out/f'B01-{duration}-{gate}.ffconcat'
    target=listing.with_suffix('.mov')
    if target.exists(): raise FileExistsError(target)
    frames_log=[]
    with listing.open('x',encoding='utf8') as manifest:
        manifest.write('ffconcat version 1.0\n')
        for a,b in EDITS[duration]:
            for label,(lo,hi) in SHOTS.items():
                if a>=hi or b<=lo: continue
                src,hashes=files[label]
                first,last=max(0,a-lo),min(hi,b)-lo
                for i in range(first,last): frames_log.append((len(frames_log),lo+i,label,hashes[i]))
                path=os.path.relpath(src,out).replace(os.sep,'/')
                if "'" in path: raise ValueError('Use a simple scratch folder')
                manifest.write(f"file '{path}'\n")
                assert not first and last==hi-lo
    assert len(frames_log)==count
    sp.run([*FF,'-f','concat','-safe','0','-i',str(listing),'-map','0:v','-c:v','copy',
            '-video_track_timescale','24000',str(target)],check=True)
    stream_info,=probe(target)
    assert int(stream_info['nb_frames'])==count and stream_info['duration']=='60.000000'
    assert [row[-1] for row in frames_log]==[hashlib.sha256(x).hexdigest() for x in movie(target,gate,0,count)]
    with listing.with_suffix('.csv').open('x',newline='') as sheet:
        writer=csv.writer(sheet)
        writer.writerow(['index','source_frame','reel','rgb_sha256'])
        writer.writerows(frames_log)
    print(target.name,count,'frames verified',flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('--gates',choices=['W','V','WV','S','F','SF'],default='WV')
    parser.add_argument('--reels',nargs='+',choices=list(SHOTS))
    parser.add_argument('--cut',type=Path)
    args=parser.parse_args()
    args.folder.mkdir(parents=True,exist_ok=True)
    if args.reels:
        for label in args.reels:
            for g in args.gates: reel(args.folder,label,g)
    if args.cut:
        args.cut.mkdir(parents=True,exist_ok=False)
        for g in args.gates: cut(args.folder,args.cut,g,60)
    if not args.reels and not args.cut: parser.error('Select reels or an output directory')
