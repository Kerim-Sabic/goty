"""Check edited story timing, artwork, stereo masters, captions and actual playback reports."""
import argparse
import csv
import json
import re
import subprocess as sp
from pathlib import Path

from mix import read, FRAME, SR
from stories import CUTS, GATES, FF, LENGTH, MUSIC, digest, length
import numpy as np


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def json_in(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def check_sound(home, story):
    folder = home/'sound'/story
    info = json_in(folder/'sound.json')
    take = home/'takes'/(MUSIC[story]['cue']+'.wav')
    require(digest(take) == MUSIC[story]['sha256'], take)
    master = folder/'master.wav'
    require(digest(master) == info['sha256'], master)
    mix = read(master)
    require(mix.shape == (SR*15, 2), master)
    require(np.max(np.abs(mix)) < 1 and np.std(mix) > 0.001, master)
    buses = ['game','character','location','effects','foley','music']
    total = np.zeros_like(mix, dtype=np.float64)
    for name in buses:
        bus = read(folder/(name+'.wav'))
        require(bus.shape == mix.shape, name)
        total += bus
    error = float(np.max(np.abs(total-mix)))
    require(error < 1e-6, (story,error))
    with (folder/'cue-sheet.csv').open(newline='',encoding='utf8') as f:
        cues = list(csv.DictReader(f))
    require(len(cues)>1, story)
    for row in cues:
        a,b = int(row['in_samples']),int(row['out_samples'])
        require(row['stem'] in buses and 0 <= a < b <= len(mix), row)
        require(abs(float(row['in_frames'])*FRAME-a)<1, row)
    return dict(sha256=info['sha256'], max_error=error, cues=len(cues), samples=len(mix))


def check_text(home,story):
    spans = []
    for lang in ('en','bs','hr','sr'):
        path = home/'captions'/f'{story}-15.{lang}.vtt'
        header,*blocks = path.read_text(encoding='utf8').strip().split('\n\n')
        require(header=='WEBVTT' and blocks, path)
        times=[]
        end=0
        for block in blocks:
            time,words=block.split('\n',1)
            require(words.strip(), path)
            m = re.fullmatch(r'00:00:(\d\d\.\d\d\d) --> 00:00:(\d\d\.\d\d\d)',time)
            require(m, time)
            a,b=map(float,m.groups())
            require(end<=a<b<=15, block)
            times.append((a,b))
            end=b
        if spans:
            require(spans == times,path)
        spans = times
    return 4*len(spans)


def check_story(home,story,gate,dirs,sound,ocr,out):
    name=f'{story}-15-{gate}'
    movie=home/(name+'.mp4')
    info=json_in(home/'checks'/(name+'.json'))
    key=digest(movie)
    w,h=GATES[gate]
    require(key==info['sha256'] and info['master']==sound['sha256'], name)
    require((info['width'],info['height']) == (w,h), name)
    require(info['frames']==LENGTH and info['samples']==FRAME*LENGTH and info['hz']==SR,name)
    require(info['start_seconds']==0 and info['lag_samples']==0,name)
    require(-18 <= info['audio']['LUFS'] <= -16 and info['audio']['dBTP'] < -1, name)
    require(any(x['file']==movie.name and x['letters_match'] for x in ocr),name)
    expected=[]
    marks = []
    for part in CUTS[story]:
        take,a,_,mode=part
        marks += [len(expected)+1, len(expected)+length(part)-2]
        for offset in range(length(part)):
            expected.append((take,a if mode.endswith('-still') else a+offset,mode))
    require(len(expected)==LENGTH,name)
    with (home/'checks'/(name+'.csv')).open(newline='',encoding='utf8') as f:
        rows=list(csv.DictReader(f))
    require(len(rows)==LENGTH,name)
    for i,row in enumerate(rows):
        require((row['take'],int(row['absolute_source_frame']),row['framing'])==expected[i],row)
        require(int(row['frame'])==i and re.fullmatch('[a-f0-9]{64}',row['rgb_sha256']),row)
        if i and expected[i]==expected[i-1]:
            require(rows[i-1]['rgb_sha256']==row['rgb_sha256'], (name,i))
    rates=[]
    for rate in (1,0.5,0.25):
        files=[p/(movie.name+'-'+str(rate)+'.json') for p in dirs]
        results=[json_in(p) for p in files if p.is_file()]
        matches=[r for r in results if r['file']==movie.name and r['sha256']==key and r['rate']==rate]
        require(matches,(name,rate))
        r=matches[-1]
        require(r['ok'] and r['total']==LENGTH and r['duration']==15 and r['dropped']==0,(name,rate))
        stamps={round(frame[0]*24) for frame in r['frames']}
        require(stamps == set(range(LENGTH)),(name,rate,len(stamps)))
        rates.append(dict(rate=rate,frames=r['total'],dropped=r['dropped'],
                          callbacks=len(stamps),waits=sum(x>0 for x in r['stalls'])))
    points='+'.join(f'eq(n\\,{n})' for n in marks)
    width=384 if gate=='W' else 180
    layout=f'select={points},scale={width}:-2:flags=area,tile=4x{(len(marks)+3)//4}:padding=4:margin=4'
    sp.run([*FF,'-i',str(movie),'-an','-vf',layout,'-frames:v','1','-q:v','2',
            '-threads','1',str(out/(name+'.jpg'))],check=True)
    return dict(file=movie.name,sha256=key,samples=info['samples'],frames=len(expected),
                audio=info['audio'],rate_checks=rates,sheet_frames=marks)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('home',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('playback',type=Path,nargs='+')
    args=p.parse_args()
    args.out.mkdir(parents=True)
    result={}
    ocr=json_in(args.home/'checks'/'ocr.json')
    for story in CUTS:
        sound=check_sound(args.home,story)
        cues=check_text(args.home,story)
        videos=[check_story(args.home,story,gate,args.playback,sound,ocr,args.out) for gate in 'WV']
        result[story]=dict(sound=sound,caption_cues=cues,videos=videos)
        print(story,cues,'caption cues, stem error',sound['max_error'],'audio',videos[0]['audio'])
    with (args.out/'review.json').open('x',encoding='utf8') as file:
        json.dump(result,file,indent=2)
        file.write('\n')


if __name__=='__main__':
    main()
