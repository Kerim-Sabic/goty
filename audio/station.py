"""Meridian Station. Nonmusical one-shots for manual wardrobe gestures only."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt
from contact import ROOT, RATE, pulse, k50, true_peak, measure, reel

DESK = ROOT/'.cache/quality/amrudin/station'
STAGE = DESK/'renders'
BANK = ROOT/'assets/station'
MANIFEST = ROOT/'audio/station.json'
GAIN = .33
MS = 1670
NAMES = ('Stationmaster','Minute Reader','Rooftop Runner','Lift Keeper')
# Absolute milliseconds from manual trigger. Each contact sits well inside its
# sampled pose, including the display allowance measured on the Ridge sheets.
MARKS = (
    ((1,209,'wing'), (3,486,'ticket'), (5,763,'punch'), (10,1456,'depart')),
    ((2,347,'sleeves'), (4,625,'cricket'), (5,765,'noon'), (10,1457,'unlatch')),
    ((2,342,'rung'), (4,625,'grip'), (6,902,'flag'), (10,1456,'brush')),
    ((2,345,'pulley'), (4,623,'mouse'), (5,766,'lift'), (10,1459,'lower')),
)
KEYS = [(i,j) for i in range(4) for j in range(2)]


def file(folder,i,j):
    return folder/f'station-{i}-{j}.mp3'


def synth(i,j):
    rng = np.random.default_rng(48623+17*i+j)
    t = np.arange(RATE*MS//1000)*1000/RATE
    tau = 2*np.pi
    bend = (1,.934)[j]
    brass = [(1,1,1),(1.57,.57,.62),(2.61,.34,.44),(3.95,.19,.35)]
    wood = [(1,1,1),(1.41,.66,.87),(2.16,.37,.68),(3.73,.29,.51)]
    steel = [(1,1,1),(1.024,.41,.77),(2.34,.38,.49),(3.36,.27,.31)]

    def noise(lo,hi):
        y = sosfilt(butter(2,[lo,hi],btype='bandpass',fs=RATE,output='sos'),
                    rng.normal(size=len(t)))
        return y/np.std(y)

    def swish(at,width,lo,hi):
        return np.exp(-((t-at)/width)**2)*noise(lo,hi)

    def strike(at,hz,tail,shape=brass,rise=1.25):
        age = np.maximum(t-at,0)
        return sum(gain*pulse(age,rise,life*tail)*np.sin(
            tau*hz*bend*ratio*age/1000+rng.uniform(-.64,.64)) for ratio,gain,life in shape)

    def felt(at,hz):
        return .68*strike(at,hz,24,wood,2.3)+.45*noise(226,1103)*pulse(t-at,2,12)

    def rub(at,length,teeth,lo,hi):
        # Contact speed follows the eased sleeve or pulley rather than a steady ratchet.
        u = np.clip((t-at)/length,0,1)
        turn = .5-.5*np.cos(np.pi*u)
        tooth = np.maximum(0,np.sin(tau*teeth*turn))**3
        return noise(lo,hi)*np.sin(np.pi*u)**1.3*(.39+.61*tooth)

    if i==0:
        # Cloth feather edges, paper drag through guides, then a spring-loaded punch.
        x = .107*swish(209,54,260,1260)+.054*swish(253+10*j,37,819,2580)
        x += .062*swish(389,45,220,1129)+.094*swish(483,55,990,3090)
        x += .29*strike(486,745,11)+.062*rub(403,225,6+j,684,3430)
        x += .04*swish(662,35,650,2200)+.184*strike(721-7*j,910,16)
        x += 1.08*felt(763,226)+.39*strike(766,441,12,wood)+.105*strike(766,1176,19)
        x += .59*noise(278,2260)*pulse(t-765,1.6,11)
        x += .176*strike(839+11*j,543,13,steel)+.077*strike(851+11*j,1336,12)
        x += .051*swish(1040,44,706,2370)+.06*swish(1255,52,202,1360)
        x += .105*swish(1456,58,241,1381)+.042*swish(1490-11*j,41,832,2550)
    elif i==1:
        # Closing sleeves, one cricket paw, two sides seating on the same latch.
        x = .054*swish(173,54,432,1426)+.148*rub(177,416,8+j,335,1422)
        x += .34*strike(347,576,18)+.21*strike(383+5*j,768,12)
        x += .089*swish(502,56,574,2163)
        x += .48*strike(625,1158,26,steel)+.32*felt(625,464)
        x += .73*strike(765,501,56)+.53*strike(770+3*j,827,46,steel)
        x += .68*felt(765,278)+.151*strike(802+7*j,1351,31)
        x += .19*strike(1216,914,19)+.12*rub(1218,360,8+j,270,1390)
        x += .38*strike(1457,571,18)+.21*strike(1478+9*j,804,11)
        x += .04*swish(1544,39,369,1331)
    elif i==2:
        # Two brushes fold, alternating grippy gecko pads climb the rungs, canvas opens.
        x = .069*rub(96,427,13+j,347,1890)
        for k,at in enumerate((258,342,489+7*j,625)):
            x += (.31,.72,.38,.81)[k]*felt(at,425 if k%2 else 352)
            x += .22*strike(at+5,939 if k%2 else 773,16)
        x += .108*swish(787,85,213,1450)+.061*swish(854,56,788,2183)
        x += .85*felt(902,278)+.465*noise(481,2670)*pulse(t-902,1.54,12)
        x += .113*swish(948+11*j,23,448,1944)+.084*swish(1024,43,600,2690)
        x += .046*swish(1217,51,511,2113)+.066*rub(1267,341,11+j,371,1890)
        x += .47*felt(1456,384)+.17*strike(1467,823,14)
    else:
        # Loaded axle and rope. Continuous contact noise follows tooth speed,
        # with a little bearing judder, a mouse paw and two cushioned end stops.
        x = np.zeros_like(t)
        for start,duration,force in [(174,574,1),(1180,387,.71)]:
            u = np.clip((t-start)/duration,0,1)
            angle = np.pi*(1-np.cos(np.pi*u))
            v = np.sin(np.pi*u)
            strain = tau*np.cumsum((149+41*v)*bend)/RATE
            x += force*(.155*rub(start,duration,8,232,1311)+.102*rub(start,duration,16,650,2184))
            x += force*v*(.088*np.sin(strain)+.054*np.sin(2.04*strain+.25*np.sin(8*angle)))
        x += .62*strike(345,386,23,wood)+.24*strike(369+12*j,672,16)
        x += .52*felt(623,368)+.226*strike(634,717,23)
        x += 1.12*felt(766,223)+.534*strike(772,383,47,wood)
        x += .46*strike(803+9*j,668,32)+.187*strike(846,584,19)
        x += .17*strike(1186,574,26)+.53*felt(1459,291)+.59*felt(1568,225)
    x = sosfilt(butter(2,[128,4950],btype='bandpass',fs=RATE,output='sos'),x)
    x *= np.sin(np.clip(np.minimum(t,MS-t)/48,0,1)*np.pi/2)**2
    x = np.tanh(x/np.max(abs(x))*1.48)
    return x*10**(((-17.83,-18.18,-17.86,-17.74)[i]-k50(x))/20)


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
            assert int(at*12/MS)==frame
            a,b=round(frame*MS*4),round((frame+1)*MS*4)
            part=x[a:b]
            peak=round((a+int(np.argmax(abs(part))))/48,2)
            row['accents'].append(dict(frame=frame,action=action,atMs=at,peakMs=peak,k50Db=round(k50(part),2)))
            assert k50(part)>-37,(row['file'],action,k50(part))
            if action in ('punch','cricket','noon','flag','lift'):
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
        mixed=repeats+.39*background('music/meridian.mp3')+.56*.68*background('audio/sky-0.mp3')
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
    print('PASS eight distinct Meridian Station reactions')


if __name__=='__main__':
    main()
