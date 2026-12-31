"""Survey brass slider on a cedar rail. Render, audition and verify separately."""
import argparse
import json
from pathlib import Path
import subprocess
import wave

import numpy as np
from scipy.signal import butter, correlate, sosfilt
from contact import BANK, RATE, ROOT, db, k50, measure, pulse, true_peak

DESK = ROOT / ".cache/quality/amrudin/rail"
STAGE = DESK / "renders"
MANIFEST = ROOT / "audio/rail.json"
LENGTH = (74, 81, 77)
SINGLE, SWEEP, GAP = .20, .14, 110


def tick(i):
    rng = np.random.default_rng(507301+i)
    t = np.arange(LENGTH[i]*48)/48 - .85  # ms, protect the attack from MP3 pre-echo
    def grain(lo, hi):
        sos = butter(2, (lo, hi), btype='bandpass', fs=RATE, output='sos')
        noise = sosfilt(sos, rng.normal(size=len(t)))
        return noise / np.std(noise)

    # One damped contact. The soft scrape leads, the cedar flexes and the
    # brass collar vibrates a little longer, with no second strike.
    x = .43*grain(490, 2150)*pulse(t, 1.35, 8.2)
    x += .21*grain(245, 823)*pulse(t-.5, 1.81, 9.4)
    wood = (472, 442, 491)[i]
    brass = (1421, 1488, 1396)[i]
    modes = [(wood, .72, 8.2), (wood*1.62, .42, 7.2), (wood*2.41, .18, 6.4),
             (brass, .28, 19.8), (brass*1.68, .12, 13), (brass*2.21, .031, 7)]
    for j, (hz, gain, decay) in enumerate(modes):
        s = np.maximum(t-(.39 if j<3 else 1.1), 0)
        phase = 2*np.pi*(s+.16*(1-np.exp(-s/2.2)))*hz/1000
        x += gain*pulse(s, 1.18+.17*i, decay)*np.sin(phase+rng.uniform(-.8,.8))
    x = sosfilt(butter(2, 150, btype='highpass', fs=RATE, output='sos'), x)
    x *= np.sin(np.clip((LENGTH[i]-.85-t)/12, 0, 1)*np.pi/2)**2
    # Short leading guards chosen on the decoded MP3 to protect the first sample.
    x = np.pad(x, ((64,28,40)[i],0))[:len(t)]
    return x*10**((-19.2-k50(x))/20)


def path(folder,i):
    return folder/f"rail-tick-{i}.mp3"


def render():
    STAGE.mkdir(parents=True,exist_ok=True)
    for i in range(3):
        subprocess.run(["ffmpeg","-v","error","-nostdin","-y","-f","f32le","-ar",str(RATE),
            "-ac","1","-i","-","-map_metadata","-1","-c:a","libmp3lame","-compression_level","0","-b:a","96k",
            "-write_xing","1",path(STAGE,i)], input=tick(i).astype("<f4").tobytes(),check=True)


def audit(folder):
    sounds, rows = zip(*(measure(path(folder,i)) for i in range(3)))
    assert len({r['sha256'] for r in rows})==3
    for i,r in enumerate(rows):
        assert r['ms']==LENGTH[i] and r['onsetMs']<2 and abs(r['dc'])<.0001, r
        assert r['truePeakDb']<-4 and r['edgeDb']<-60 and abs(r['k50Db']+19.65)<.55, r
        print(r['file'], r['ms'], r['truePeakDb'], r['k50Db'])
    report = dict(name="rail-tick", rate=RATE, channels=1, kbps=96, level=SINGLE,
                  sweepLevel=SWEEP, cooldownMs=GAP, bytes=sum(r['bytes'] for r in rows),takes=rows)
    return sounds, json.dumps(report,indent=2)+"\n"


def decode(file):
    raw = subprocess.check_output(['ffmpeg','-v','error','-nostdin','-i',file,'-vn',
                                   '-ac','2','-ar',str(RATE),'-f','f32le','-'])
    return np.frombuffer(raw,'<f4').astype(float).reshape(-1,2)


def listen(name,x):
    assert abs(x).max()<1
    with wave.open(str(DESK/name),'wb') as f:
        f.setparams((2,2,RATE,0,"NONE",""))
        f.writeframes(np.rint(x*32767).astype('<i2').tobytes())


def preview(sounds):
    # Match this specific local playthrough only. No capture is an input to tick().
    capture = ROOT/'.cache/quality/takes/8376/petalreach.mp4'
    actual = decode(capture)[:RATE*6]
    loop = decode(ROOT/'assets/audio/land-scale-2.mp3')
    clean = actual[:int(RATE*.82),0]
    off = int(correlate(loop[:,0],clean,'valid').argmax())
    ref = loop[off:off+len(clean),0]
    assert np.corrcoef(ref,clean)[0,1]>.98
    bed = loop[off:off+len(actual)]*((clean@ref)/(ref@ref))
    print("Background offset",off,"gain",round((clean@ref)/(ref@ref),4))
    section = slice(48*1000,48*1900)
    def stats(label,data):
        v = data[section,0]
        print(label,"max K50, true peak, RMS", *(round(n,2) for n in
              (k50(v),true_peak(v),db(np.mean(v*v)**.5))))
    def place(dest,ms,i,level):
        s = sounds[i]
        dest[48*ms:48*ms+len(s)] += s[:,None]*level
    stats("original",actual)
    stats("bed",bed)
    short = []
    # Obtain the capture's effective FX multiplier from the first known paw.
    paw = decode(BANK/'pip-paw-0.mp3')[:,0]
    live = (actual-bed)[2800*48:3050*48,0]
    pos = correlate(live,paw,'valid').argmax()
    part = live[pos:pos+len(paw)]
    assert np.corrcoef(part,paw)[0,1]>.97
    gain = float((part@paw)/(paw@paw)/.34)
    print("Effective FX gain",round(gain,4))
    for mode,events in [('single',[1120]),('all eight',[1120,1186,1247,1314,1384,1465,1547,1615]),
                        ('throttled',[1120,1247,1384,1547])]:
        test = bed.copy()
        for n,ms in enumerate(events):
            place(test,ms,n%3,(SINGLE if n==0 else SWEEP)*gain)
        stats(mode,test)
        short.append(test[:2*RATE])
    dry = np.zeros((RATE*3,2))
    for n in range(3):
        place(dry,170+n*400,n,1)
    for n in range(12):
        place(dry,1450+n*GAP,n%3,SINGLE if n==0 else SWEEP)
    listen('takes.wav',dry)
    listen('compare.wav',np.vstack([actual[:2*RATE],*short]))
    # Leave the button, bridge and inquiry untouched. Replace only the rail
    # window, smoothing the boundary against the original compressed bed.
    mix = actual.copy()
    win = np.interp(np.arange(len(mix))/48,[1000,1040,1870,1900],[0,1,1,0])
    mix[:2*RATE] += (short[-1]-mix[:2*RATE])*win[:2*RATE,None]
    listen('sweep.wav',mix)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument('--render',action='store_true')
    action.add_argument('--write',action='store_true')
    parser.add_argument('--preview',action='store_true')
    args = parser.parse_args()
    if args.render:
        render()
    sounds,text = audit(STAGE if args.render or args.write else BANK)
    if args.preview:
        DESK.mkdir(parents=True,exist_ok=True)
        preview(sounds)
    draft = DESK/'review.json'
    if args.render:
        draft.write_text(text,encoding='utf8')
    elif args.write:
        if text!=draft.read_text(encoding='utf8'):
            raise ValueError("Listen again after rendering")
        for i in range(3):
            path(BANK,i).write_bytes(path(STAGE,i).read_bytes())
        MANIFEST.write_text(text,encoding='utf8')
    elif MANIFEST.read_text(encoding='utf8')!=text:
        raise ValueError("Rail measurements differ")
    print('PASS three distinct rail contacts')


if __name__=='__main__':
    main()
