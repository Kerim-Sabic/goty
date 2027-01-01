"""Four independent edits. All gameplay remains on the picture clock."""
import argparse
from pathlib import Path
import numpy as np

from assemble import EDITS,digest
from mix import SR,FRAME,SOURCES,canvas,curve,elements,fade,finish,locate,read

TAKES={
    45:'59b57422af0057069be2b16debdd02092d3b7b00ce7686b56c537ac8d30aa950',
    30:'2dee175a68d1d89313613302d2750f4256350b2b264c62dff844de74b8a1f041',
}


def score(files,length):
    if length in TAKES:
        music=read(files[length]).copy()
        assert len(music)==length*SR
        if length==45:
            curve(music,[(0,3),(100,6),(236,5),(349,5),(510,4),(590,4),(612,1),
                         (665,6),(728,6),(765,4),(795,1.5),(865,1),(890,6),(976,6),(1079,5)])
        else:
            curve(music,[(0,-1),(120,-1),(192,-2),(246,1),(290,-1),(337,-2),
                         (384,-2),(440,-2),(510,-1),(530,1),(624,1),(648,-2),(720,-2)])
    else:
        original=read(files['music'])
        if length==6:
            music=canvas(6*SR)
            call=read(files[30])[:int(1.58*SR)].copy()
            fade(call,650,16000)
            music[:len(call)]=call
            reply=original[round(55.37*SR):].copy()
            fade(reply,2900,1300)
            music[-len(reply):]+=reply
            curve(music,[(0,-2),(36,-1),(71,2),(144,2)])
        else:
            # The last suspended high note hands off to the original cello
            # answer, followed by the complete closing harp phrase.
            music=canvas(15*SR)
            for src,dst,dur,attack,release in [(0,0,7.12,.03,.55),(11.9,6.7,4.67,.05,.59),
                                               (55.45,10.45,4.55,.29,.15)]:
                i,j,n=(round(t*SR) for t in (src,dst,dur))
                part=original[i:i+n].copy()
                assert len(part)==n
                fade(part,round(attack*SR),round(release*SR))
                music[j:j+n]+=part
            curve(music,[(0,4),(73,4),(135,2),(180,2),(236,2),(263,-1),(288,2),(360,2)])
    fade(music,690,4000)
    return music


def adapt(files,out,length):
    dest=out/str(length)
    dest.mkdir()
    stems,edits=elements(files,include_scale=False)
    result={key:canvas(length*SR) for key in stems}
    log=[]
    offset=0
    for a,b in EDITS[length]:
        start,stop=a*FRAME,b*FRAME
        for name,source in stems.items():
            piece=source[start:stop].copy()
            if name=='location':
                # Pre-lap only the outdoor air. A half-second equal power
                # transition cannot create another game attack or UI sound.
                if offset:
                    count=min(12*FRAME,start,offset)
                    theta=np.linspace(0,np.pi/2,count)[:,None]
                    trailing=result[name][offset-count:offset]
                    trailing*=np.cos(theta)
                    trailing+=np.sin(theta)*source[start-count:start]
                else:
                    fade(piece,3600,0)
                if offset+len(piece)==length*SR: fade(piece,0,5000)
            else:
                fade(piece,120,850)
            result[name][offset:offset+len(piece)]=piece
        for name,tag,i,j,_,_ in edits:
            if i>=stop or j<=start: continue
            head,tail=offset+max(i,start)-start,offset+min(j,stop)-start
            if name=='game' and tag=='three games':
                # The 45 s version contains only the unsolved Line excerpt.
                assert length==45 and a==679 and b==720
                tag='line only'
            log.append((name,tag,head,tail,round(head/FRAME,4),''))
        offset+=stop-start
    assert offset==length*SR
    result['music']=score(files,length)
    refs={**SOURCES}
    if length in TAKES: refs['music']=TAKES[length]
    if length==6: refs['call']=TAKES[30]
    finish(result,log,dest,refs)


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    ap.add_argument('--sources',type=Path,default=Path('../../outputs/score'))
    args=ap.parse_args()
    paths=locate(args.sources)
    for p in args.sources.glob('*.wav'):
        for n,key in TAKES.items():
            if p.stat().st_size==44+n*SR*4 and digest(p)==key: paths[n]=p
    assert set(paths)==set(SOURCES)|set(TAKES)
    args.out.mkdir(parents=True,exist_ok=False)
    for seconds in (45,30,15,6):
        adapt(paths,args.out,seconds)
