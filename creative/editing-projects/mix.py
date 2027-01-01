"""Build B01 from original recorded contacts, location takes and the 60 s score."""
import argparse
import csv
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess as sp

os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np

ROOT=Path('.cache/quality/nabke')
SURVEY=ROOT/'bridge-film/take01'
HITS=ROOT/'inserts'
QUESTS=ROOT/'guests/cut01'
SR, FRAME, COUNT=48000,2000,1440
END=COUNT*FRAME
FF=['ffmpeg','-nostdin','-v','error','-xerror','-threads','1','-filter_threads','1','-n']
RAW=['-ar',str(SR),'-ac','2','-f','f32le']
SOURCES={
    'music':'f92a71d7602d411660735f2c490d1a13cf54872478a44b9df25896cf9c61b7b7',
    'canal':'4be9a87a5c87ec916caa696379722660248f0ad4b22b9837d86f984a551efe92',
    'props':'d4fe278540e4ad78e12984748009861179cb45635330aebeb03b84b208eea4fe',
    'rotor':'7867f66bc2c86d482459a06b826450f8e3342a34b226fd4e5fcf7837d56204db',
}


def locate(directory):
    files={}
    for p in directory.glob('*.wav'):
        if p.stat().st_size not in [44+SR*4*n for n in (60,26,14,6)]: continue
        digest=hashlib.sha256(p.read_bytes()).hexdigest()
        for tag,d in SOURCES.items():
            if d==digest: files[tag]=p
    if set(files)!=set(SOURCES): raise ValueError('Missing originals '+str(set(SOURCES)-set(files)))
    return files


def read(path,fx='anull'):
    data=sp.check_output([*FF,'-i',str(path),'-vn','-af',fx,*RAW,'-'])
    return np.frombuffer(data,dtype='<f4').reshape(-1,2)


def write(path,x):
    if not np.isfinite(x).all() or np.abs(x).max()>=1: raise ValueError('Invalid peak '+str(path))
    sp.run([*FF,*RAW,'-i','-','-c:a','pcm_s24le',str(path)],input=x.astype('<f4',copy=False).tobytes(),check=True)


def level(x):
    p=sp.run([*FF,'-v','info',*RAW,'-i','-','-af','ebur128=peak=true','-f','null','-'],
             input=x.astype('<f4',copy=False).tobytes(),stderr=sp.PIPE,check=True)
    tail=p.stderr.decode(errors='replace').split('Summary:')[-1]
    return {k:float(re.search(tag+r':\s+(-?[\d.]+)',tail)[1])
            for k,tag in (('LUFS','I'),('LRA','LRA'),('dBTP','Peak'))}


def gain(db):
    return 10**(db/20)


def curve(x,knots):
    # dB automation. Work in short blocks to keep the render host responsive.
    stamps=[round(f*FRAME) for f,_ in knots]
    values=[v for _,v in knots]
    for i in range(0,len(x),SR):
        samples=np.arange(i,min(len(x),i+SR))
        x[i:i+SR]*=gain(np.interp(samples,stamps,values))[:,None]


def fade(x,head,tail):
    for n,data in ((head,x),(tail,x[::-1])):
        if n:
            if n>len(data): raise ValueError('Fade longer than clip')
            data[:n]*=np.sin(np.linspace(0,math.pi/2,n))[:,None]**2


def peak_db(x):
    return round(20*math.log10(max(.0000001,float(np.max(np.abs(x))))),3)


def canvas(n=END):
    return np.zeros((n,2),dtype=np.float32)


def compose(files,include_scale=True):
    stems={key:canvas() for key in ('game','character','foley','effects','location')}
    edits=[]
    def lay(bus,tag,x,frame,db=0,pan=0):
        a=round(frame*FRAME)
        if a<0 or a+len(x)>END: raise ValueError(tag)
        y=x*gain(db)
        if pan: y*=np.sqrt([1-pan,1+pan])
        edits.append((bus,tag,a,a+len(x),round(frame,4),peak_db(y)))
        stems[bus][a:a+len(x)]+=y

    # Absolute sample positions. Verify the stem sum before moving the faders.
    ref=read(SURVEY/'contacts.wav')
    whole=np.zeros_like(ref)
    for name in ('ruler','lock','seat','paws','look','canal'):
        clip=read(SURVEY/'stems'/(name+'.wav'))
        whole+=clip
        if name=='canal': continue  # the menu tap at f89 predates the plate
        a,b=np.where((clip!=0).any(axis=1))[0][[0,-1]]
        assert a>=120*FRAME and b<406*FRAME
        if name=='paws':
            y=clip.copy()
            curve(y,[(320,0),(324,-2),(344,-2),(350,0)])
            clip=y
        lay('character' if name in ('look','paws') else 'game','survey-'+name,clip[a:b+1],a/FRAME,
            {'ruler':2.0,'lock':0,'seat':.5,'paws':.4,'look':.4}[name])
    assert np.abs(whole-ref).max()<1.e-6
    del ref,whole
    for label,folder,start,count,db in [('city',QUESTS/'09',576,48,-7.6),
            ('three games',HITS/'edit01',624,144,-6.7),('fair',QUESTS/'13',768,168,-6.5)]:
        part=read(folder/'contacts.wav')
        assert len(part)==count*FRAME
        lay('game',label,part,start,db)
    scale=read(HITS/'scale-take01/stems/score-lands.wav')
    assert np.where((scale!=0).any(axis=1))[0][0]==144000
    ring=scale[144000:180608].copy()
    fade(ring,0,5600)
    if include_scale: lay('game','scale-score',ring,672,-7.2)

    def effect(bus,name,path,f,peak,pan=0,fx='anull',a=0,b=None,attack=.002,release=.012):
        x=read(path,fx)[round(a*SR):None if b is None else round(b*SR)].copy()
        fade(x,round(attack*SR),round(release*SR))
        lay(bus,name,x,f,peak-peak_db(x),pan)

    def touch(key,f,peak,pan=0):
        effect('character',key,Path('assets/contact')/(key+'.mp3'),f,peak,pan,attack=.0005)
    touch('pip-paw-0',94,-25,.18)
    touch('pip-paw-1',1354,-20,-.12)
    # A trace of the wooden lever, then the press and the latch. Reuse
    # the same wood that gave the Survey its contact, at a lower pitch.
    effect('foley','paw on cap',files['props'],1317.8,-25,-.03,'highpass=f=110',4.884,5.046)
    touch('key-clasp-2',1323,-20)
    effect('foley','turn',files['props'],1323.6,-24,.04,'highpass=f=95',5.11,6.08,.012,.045)
    effect('foley','latch',Path('assets/contact/bridge-seat-2.mp3'),1348,-16,0,
           'asetrate=42500,aresample=48000',attack=.0005)
    return stems,edits,effect


def elements(files,include_scale=True):
    stems,edits,effect=compose(files,include_scale)
    effect('foley','spring',Path('assets/contact/rail-tick-1.mp3'),1336,-28,-.03)
    # A wake, a passing propeller and a silk tail follow the camera.
    effect('location','garden',files['canal'],0,-22,0,'highpass=f=70',0,24,.22,2.6)
    effect('location','return',files['canal'],855,-25,.12,'highpass=f=72,lowpass=f=6800',
           .73,24.9,2.9,2.0)
    effect('location','dawn',Path('assets/audio/sky-0.mp3'),0,-33,-.24,b=18,attack=.27,release=2.9)
    effect('location','city air',Path('assets/audio/sky-2.mp3'),510,-32,.24,b=15,attack=1,release=2)
    effect('location','city lift',Path('assets/audio/sky-1.mp3'),960,-30,-.24,b=19.75,attack=1.7,release=1.8)
    effect('effects','propeller',files['rotor'],501,-18,0,
           'highpass=f=55,apulsator=mode=sine:hz=0.13:amount=0.5:offset_l=0.5:offset_r=0.0',0,5.6,.25,1.25)
    effect('foley','silk',files['props'],971,-24,.22,'highpass=f=130',10.75,12.01,.12,.25)
    effect('effects','fall',Path('assets/fields/petalreach-1.mp3'),377,-28,.2,attack=.2,release=.38)
    effect('effects','dew',Path('assets/contact/water-step-1.mp3'),454,-20,-.08,
           'asetrate=34700,aresample=48000',attack=.0003)
    effect('effects','pond',files['canal'],454.2,-26,.1,'highpass=f=130',9.182,9.55,.008,.12)
    return stems,edits


def mix(files,out):
    stems,edits=elements(files)
    # Calibrate the orchestra across the quiet rests and full ensemble.
    music=read(files['music']).copy()
    assert len(music)==END
    curve(music,[(0,5),(85,5),(92,2),(99,2),(139,4),(189,4),
        (205,2),(250,2),(277,2),(286,-1),(321,-1),(347,0),(362,-1),
        (374,-2),(397,.8),(440,1),(451,-1),(462,-1),(505,.8),
        (548,0),(580,-.2),(593,-3),(609,-3),(635,-1),(654,-3),
        (683,-3),(724,-2),(764,-2),(784,1.6),(798,0),(811,0),
        (837,1.6),(858,-1),(876,-1),(935,1),(1006,-1.7),(1130,-2.4),(1192,-1.1),(1256,.2),
        (1280,1),(1310,-1),(1347,-1),(1357,0),(1371,2.4),(1440,2.4)])
    fade(music,480,4800)
    stems['music']=music
    finish(stems,edits,out,SOURCES)


def finish(stems,edits,out,sources):
    end=len(stems['music'])
    assert end%FRAME==0
    summed=canvas(end)
    for data in stems.values(): summed+=data
    raw=level(summed)
    # Stereo-linked, short look-ahead only on large transients. The same
    # gain is applied to each stem, so their sum remains the original mix.
    step=240
    ceiling=gain(-2.2)
    up=gain(min(15.0,-17.2-raw['LUFS']))
    envelope=np.abs(summed.reshape(-1,2*step)).max(axis=1)
    for stage in range(2):
        cap=np.minimum(up,ceiling/np.maximum(.000001,envelope))
        for i in range(len(cap)-2,-1,-1): cap[i]=min(cap[i],cap[i+1]*1.048)
        for i in range(1,len(cap)): cap[i]=min(cap[i],cap[i-1]*1.012)
        marks=np.minimum(cap,np.roll(cap,1))
        marks[0]=cap[0]
        factor=np.interp(np.arange(end),np.arange(len(marks))*step,marks).astype('f')[:,None]
        mastered=summed*factor
        stats=level(mastered)
        if stats['dBTP']> -1.6:
            ceiling*=gain(-1.8-stats['dBTP'])
        up*=gain(min(.9,-17.2-stats['LUFS']))
    if stats['dBTP']> -1.3 or abs(stats['LUFS']+17.2)>1: raise ValueError(stats)
    recovered=canvas(end)
    for name,data in stems.items():
        file=out/(name+'.wav')
        data*=factor
        write(file,data)
        recovered+=read(file)
    master=out/'master.wav'
    write(master,mastered)
    error=float(np.abs(recovered-read(master)).max())
    assert error<1.e-6
    stats.update(raw=raw,max_stem_error=error,samples=end,sha256=hashlib.sha256(master.read_bytes()).hexdigest(),
                 stem_peaks={k:peak_db(a) for k,a in stems.items()},sources=sources)
    print(json.dumps(stats,indent=2))
    with (out/'cue-sheet.csv').open('x',newline='') as log:
        writer=csv.writer(log)
        writer.writerow(['stem','source','in_samples','out_samples','in_frames','pre_master_peak'])
        writer.writerows(sorted(edits,key=lambda row:row[2]))
    (out/'sound.json').write_text(json.dumps(stats,indent=2)+'\n',encoding='utf8')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--sources',type=Path,default=Path('../../outputs/score'))
    args=parser.parse_args()
    files=locate(args.sources)
    args.out.mkdir(parents=True,exist_ok=False)
    mix(files,args.out)
