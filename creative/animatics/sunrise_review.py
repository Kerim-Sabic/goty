"""Opening comparisons. Run on one named take after rendering."""
import argparse
import json
import math
import statistics
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont

root=Path(__file__).resolve().parents[2]
base=(root/'.cache/quality/mesa/film/sunrise').resolve()
cli=argparse.ArgumentParser()
cli.add_argument('take')
cli.add_argument('--next',default='d06',help='Discovery f048 reference folder in film scratch')
a=cli.parse_args()
take=(base/a.take).resolve()
ref=(base.parent/a.next).resolve()
assert take.parent==base and ref.parent==base.parent
records=[json.loads(line) for line in (take/'opening.jsonl').read_text().splitlines()]
next_pose={r['g']:r for r in map(json.loads,(ref/'poses.jsonl').read_text().splitlines()) if r['f']==48}
font=ImageFont.truetype(str(root/'assets/fonts/Black.ttf'),15)

def proof(g):
    seq=[r for r in records if r['g']==g]
    if not seq:
        return
    assert [r['f'] for r in seq]==list(range(48))
    for r in seq:
        assert r['tip']<0 and max(abs(p[2]) for p in r['feet'])<.001
        assert r['eye'][1]<0 and r['pip'][2]>0
    last=seq[-1]
    assert math.dist(last['pip'][:2],(.5,.5))<.05
    for k in ('turn','nod','eyes'):
        assert last[k]==next_pose[g][k]
    mismatch=max(math.dist(p,q) for p,q in zip(last['feet'],next_pose[g]['feet']))
    assert mismatch<.0015
    start=seq[0]
    print(g,'sun',start['sun'][:2],'feet delta mm',round(mismatch*1000,4),
          'Pip exit',last['pip'][:2])
    print('Both ends in frame', [r['f'] for r in seq if all(
        .01<q<.99 for mark in ('left','right') for q in r[mark][:2])])
    shots=[r for r in seq if (take/f"{g}{r['f']:03d}.png").is_file()]
    if not shots:
        return
    print(len(shots),'renders, median seconds',round(statistics.median(r['seconds'] for r in shots),3))
    frames=[r['f'] for r in shots if len(shots)<=15 or r['f'] in (0,6,12,18,24,30,36,40,44,47)]
    w,h=(320,180) if g=='W' else (180,320)
    cols=3 if g=='W' else 4
    board=Image.new('RGB',((w+8)*cols,(h+31)*math.ceil((len(frames)+1)/cols)),'#0A1B33')
    draw=ImageDraw.Draw(board)
    for i,f in enumerate(frames+[48]):
        x,y=(i%cols)*(w+8),(i//cols)*(h+31)
        path=(take if f<48 else ref)/f'{g}{f:03d}.png'
        with Image.open(path) as im:
            assert im.width*h==im.height*w
            board.paste(im.resize((w,h),Image.Resampling.LANCZOS),(x,y+24))
        draw.text((x,y+1),f'{g}   {f:03d}'+('    /   '+a.next if f==48 else ''),
                  font=font,fill='#FFE798')
    board.save(take/f'{g}-proof.png')
for g in 'WV':
    proof(g)
