"""Ridge Post. Nonmusical one-shots for manual wardrobe gestures only."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt
from contact import ROOT, RATE, db, pulse, k50, true_peak, measure, reel

DESK = ROOT/'.cache/quality/amrudin/ridge'
STAGE = DESK/'renders'
BANK = ROOT/'assets/ridge'
MANIFEST = ROOT/'audio/ridge.json'
GAIN = .33
MS = 1670
NAMES = ('Trail Steward', 'Weather Scribe', 'Kite Messenger', 'Bell Shepherd')
# Zero-based poses. Give the first painted sprite and 30 Hz pose clock
# their measured head start before the material contacts.
LEAD_MS = 44
MARKS = (
    ((1,166,'sign'), (3,441,'spring'), (6,858,'marmot'), (9,1285,'landing')),
    ((1,165,'gauge'), (5,724,'frog'), (7,1006,'drop'), (9,1299,'splash')),
    ((1,170,'wing'), (4,591,'unfurl'), (5,733,'snap'), (9,1282,'fold')),
    ((3,438,'strike'), (5,748,'hooves'), (8,1134,'return'), (10,1432,'settle')),
)
KEYS = [(i,j) for i in range(4) for j in range(2)]


def file(folder,i,j):
    return folder/f'ridge-{i}-{j}.mp3'


def synth(i,j):
    rng = np.random.default_rng(721931+31*i+j)
    t = np.arange(MS*48)/48 - LEAD_MS
    tau = 2*np.pi
    bend = (1.,.947)[j]

    def grain(lo,hi):
        y = sosfilt(butter(2,[lo,hi],btype='bandpass',fs=RATE,output='sos'),rng.normal(size=len(t)))
        return y/np.std(y)

    def motion(at,width,base,top):
        return np.exp(-((t-at)/width)**2)*grain(base,top)

    def impact(at,hz,life,weights,rise=1.7):
        age = np.maximum(t-at,0)
        return sum(weight*pulse(age,rise,life*tail)*np.sin(
            tau*hz*ratio*age/1000+rng.uniform(-.6,.6)) for ratio,weight,tail in weights)

    def pad(at,hz):
        return .52*impact(at,hz,21,[(1,1,1),(1.75,.59,.63),(3.1,.36,.42)],2.6) + \
            .36*grain(210,1160)*pulse(t-at,1.8,11)

    def drop(at,hz,life):
        s = np.maximum(t-at,0)
        # Rapid compression of a trapped air bubble.
        angle = tau*hz*(s-.36*life*(1-np.exp(-s/life)))/1000
        return pulse(s,1.6,life)*(np.sin(angle)+.17*np.sin(2.26*angle))

    def chirrup(at,ms,contour):
        u = np.clip((t-at)/ms,0,1)
        f = np.interp(u,*zip(*contour))*bend
        phase = tau*np.cumsum(f)/RATE
        return np.sin(np.pi*u)**1.5*(np.sin(phase)+.18*np.sin(phase*2.03))

    if i==0:
        # Pack strap, hollow trail marker, little paws, then a breathy squeak.
        wood = [(1,1,1),(1.55,.7,.69),(2.64,.51,.53),(4.1,.19,.41)]
        x = .051*motion(91,49,460,1900)
        x += impact(166,325*bend,31,wood)
        x += .23*impact(187+5*j,670,19,wood)
        x += .77*pad(441,303*bend)+.45*pad(467+7*j,396)
        x += .052*motion(541,86,180,1040)
        x += .26*chirrup(817,111+j*12,[(0,920),(.38,1530),(.75,1440),(1,1100)])
        x += .065*motion(864,51,680,2480)
        x += .73*impact(1285,335*bend,29,wood)+.58*pad(1310+8*j,260)+.33*pad(1432,213)
    elif i==1:
        # Gauge spindle catches. A frog's vibrating throat and water in the cup.
        brass = [(1,.77,1),(1.72,.42,.75),(2.81,.15,.37)]
        x = .037*motion(114,53,340,1860)+.71*pad(165,534*bend)
        x += .48*impact(170,1315*bend,37,brass)
        x += .22*impact(205+8*j,1050,28,brass)
        rain = grain(1320,3760)
        x += .019*rain*np.exp(-((t-442)/150)**2)
        for at in rng.uniform(281,655,24):
            x += .024*rain*pulse(t-at,3,rng.uniform(8,19))
            x += .055*drop(at,rng.uniform(1650,2400),8)
        x += .32*drop(439+7*j,1183*bend,19)
        s = t-707
        angle = tau*np.cumsum(np.interp(s,[0,46,130,194],[360,470,321,250])*bend)/RATE
        throat = np.sin(angle)+.59*np.sin(2*angle)+.43*np.sin(3*angle)
        x += .32*(throat+.27*grain(380,1780))*pulse(s,12,83)*(.75-.6*np.cos(tau*s/(32+4*j)))
        x += .55*drop(1006,784*bend,24)+.21*drop(1033,1320,15)
        x += .31*pad(1299,346)+.48*drop(1307,591*bend,20)
        x += .065*motion(1338,36,720,2270)+.19*drop(1373+11*j,1450,12)
    elif i==2:
        # Flutter, wind pressure building in the panels, one tautening seam.
        x = np.zeros_like(t)
        for at,strength in [(170,.69),(727,.83),(1282,.67)]:
            x += strength*(.16*motion(at,50,225,1120)+.074*motion(at+22,35,1220,3040))
        rattle = grain(660,2530)
        flex = .69+.18*np.sin(.068*t)+.13*np.sin(.107*t)
        x += .13*motion(587,167,155,724)+.10*rattle*flex*np.exp(-((t-591)/121)**2)
        for a in (549,609+j*10,676):
            x += .17*grain(840,2820)*pulse(t-a,2.2,18)
        x += .53*pad(733,514*bend)+.32*impact(734,834*bend,18,[(1,1,1),(1.82,.41,.72)])
        x += .072*chirrup(833,117-12*j,[(0,2100),(.19,2450),(1,1370)])
        x += .11*motion(1301,121,261,1440)+.081*motion(1371,55,680,2410)+.28*pad(1423,404)
    else:
        # Same small handbell twice. Detuned shell modes beat as the wool damps it.
        shell = [(1,1,1),(1.008,.32,.93),(1.61,.48,.87),(2.337,.32,.56),
                 (3.138,.23,.34),(4.72,.085,.25)]
        x = .055*motion(170,73,249,1470)+.067*motion(390,64,375,1340)
        for at,force in [(438,1.),(1134,.63)]:
            x += force*impact(at,806*bend,119+8*j,shell,2.25)
            x += force*(.48*pad(at,408)+.11*grain(800,2900)*pulse(t-at,1,7))
        x += .54*pad(748,278*bend)+.37*pad(777+4*j,306)+.082*motion(770,46,210,1230)
        x += .055*motion(1086,62,340,1210)+.43*pad(1432,274*bend)+.24*pad(1462,299)

    x = sosfilt(butter(2,[138,5200],btype='bandpass',fs=RATE,output='sos'),x)
    x *= np.sin(np.clip(np.minimum(t,MS-t-LEAD_MS)/48,0,1)*np.pi/2)**2
    # Limit crest factor before matching loudest 50 ms across materials.
    x = np.tanh(x/np.max(abs(x))*1.36)
    return x*10**(((-17.65,-17.9,-18.45,-18.65)[i]-k50(x))/20)


def render(key):
    x = synth(*key)
    subprocess.run(['ffmpeg','-v','error','-nostdin','-y','-f','f32le','-ar',str(RATE),
                    '-ac','1','-i','-','-map_metadata','-1','-c:a','libmp3lame','-b:a','96k',
                    '-write_xing','1',file(STAGE,*key)],input=x.astype('<f4').tobytes(),check=True)

def audit(folder,preview=False):
    rows=[]
    sounds=[]
    for i,j in KEYS:
        x,row=measure(file(folder,i,j))
        assert row['ms']==MS and row['edgeDb']<-68 and abs(row['dc'])<.0002,row
        assert row['truePeakDb']<-3 and -20<row['k50Db']<-17,row
        row['look']=i
        row['take']=j
        row['atDefaultK50Db']=round(k50(x*GAIN*.78),2)
        row['accents']=[]
        for frame,at,action in MARKS[i]:
            at += LEAD_MS
            assert int(at*12/MS)==frame
            a,b=round(frame*MS*4),round((frame+1)*MS*4)
            part=x[a:b]
            peak=round((a+int(np.argmax(abs(part))))/48,2)
            row['accents'].append(dict(frame=frame,action=action,atMs=at,peakMs=peak,k50Db=round(k50(part),2)))
            assert k50(part)>-37,(row['file'],action,k50(part))
            if action in ('strike','return'):
                assert at<=peak<=at+36
        print(row['file'],row['truePeakDb'],row['k50Db'],row['atDefaultK50Db'],
              [a['peakMs'] for a in row['accents']])
        sounds.append(x)
        rows.append(row)
    assert len({r['sha256'] for r in rows})==8
    for a,b in zip(sounds[::2],sounds[1::2]):
        assert abs(np.corrcoef(a,b)[0,1])<.65 and abs(k50(a)-k50(b))<.65
    report=dict(rate=RATE,kbps=96,channels=1,timelineMs=MS,level=GAIN,names=NAMES,
                bytes=sum(r['bytes'] for r in rows),takes=rows)
    if preview:
        DESK.mkdir(parents=True,exist_ok=True)
        reel(DESK/'dry.wav',sounds,180)
        # Private listening only. Both layers are existing game assets. No
        # part of this mix is an input to synth() or the deployed effects.
        repeats=np.concatenate([np.pad(x*GAIN*.78,(0,55*48)) for x in sounds])
        def background(asset):
            raw=subprocess.check_output(['ffmpeg','-v','error','-i',ROOT/'assets'/asset,
                '-ar',str(RATE),'-ac','1','-f','f32le','-'])
            return np.frombuffer(raw,'<f4')[:len(repeats)]
        mixed=repeats+.39*background('music/cloudbreak.mp3')+.56*.68*background('audio/sky-0.mp3')
        print('Preview mono 4x peak',round(true_peak(mixed),2),'dBFS')
        reel(DESK/'manual.wav',[mixed],0)
    return json.dumps(report,indent=2)+'\n'


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--render',action='store_true')
    mode.add_argument('--write',action='store_true')
    parser.add_argument('--preview',action='store_true')
    args=parser.parse_args()
    if args.render:
        STAGE.mkdir(parents=True,exist_ok=True)
        with ThreadPoolExecutor(2) as pool:
            list(pool.map(render,KEYS))
    text=audit(STAGE if args.render or args.write else BANK,args.preview)
    draft=DESK/'review.json'
    if args.render:
        draft.write_text(text,encoding='utf8')
    elif args.write:
        if text!=draft.read_text(encoding='utf8'):
            raise ValueError('Check the staged takes again')
        BANK.mkdir(parents=True,exist_ok=True)
        for key in KEYS:
            file(BANK,*key).write_bytes(file(STAGE,*key).read_bytes())
        MANIFEST.write_text(text,encoding='utf8')
    elif text!=MANIFEST.read_text(encoding='utf8'):
        raise ValueError('Deployed audio differs from the audited manifest')
    print('PASS eight distinct Ridge Post reactions')


if __name__=='__main__':
    main()
