"""Compare actual fair receipt to the independent 3D camera gates."""
from pathlib import Path
import argparse
import json
import math
from PIL import Image, ImageDraw, ImageFont

root=Path(__file__).resolve().parents[2]
base=(root/'.cache/quality/mesa/film/fair').resolve()
receipt=root/'.cache/quality/amrudin/fair-8700-1798806523416/167.png'
cli=argparse.ArgumentParser()
cli.add_argument('take')
cli.add_argument('--wide',nargs=4,type=int,default=(738,60,444,960))
cli.add_argument('--tall',nargs=4,type=int,default=(96,0,888,1920))
args=cli.parse_args()
take=(base/args.take).resolve()
assert take.parent==base and take.is_dir()
source=Image.open(receipt).convert('RGB')
assert source.size==(1170,2532)
navy='#101D34'
font=ImageFont.truetype(str(root/'assets/fonts/Black.ttf'),16)

def before(g):
    w,h=(1920,1080) if g=='W' else (1080,1920)
    x,y,bw,bh=args.wide if g=='W' else args.tall
    frame=Image.new('RGB',(w,h),navy)
    frame.paste(source.resize((bw,bh),Image.Resampling.LANCZOS),(x,y))
    return frame

def measure(g,row,path):
    x,y,w,h=args.wide if g=='W' else args.tall
    size=(1920,1080) if g=='W' else (1080,1920)
    target=((x+w/2)/size[0],(y+h*1123.5/2532)/size[1])
    error=math.dist([v*px for v,px in zip(target,size)],
                    [v*px for v,px in zip(row['badge'],size)])
    assert error<.1, error
    if not path.exists():
        return
    # Same crop in each gate, using integer source pixels and nearest enlargement
    # so the review cannot accidentally conceal a bad edge with interpolation.
    with Image.open(path) as pic:
        ref=before(g).resize(pic.size,Image.Resampling.LANCZOS)
        cx,cy=[round(v*px) for v,px in zip(target,pic.size)]
        r=round(w/size[0]*pic.width*.445)
        rect=(cx-r,cy-r*2//3,cx+r,cy+r//3)
        side=Image.new('RGB',(820,232),navy)
        for i,im in enumerate([ref,pic]):
            side.paste(im.crop(rect).resize((400,200),Image.Resampling.NEAREST),(410*i,30))
            ImageDraw.Draw(side).text((410*i,4),('935   /   receipt','936   /   camera')[i],
                                      font=font,fill='#FFE0A0')
        side.save(take/(g+'-fit.png'))
    print(g,'badge projection error in HD pixels',round(error,4))

def sheet(g,items):
    w,h=(384,216) if g=='W' else (216,384)
    cols=3 if g=='W' else 5
    im=Image.new('RGB',((w+8)*cols,(h+36)*math.ceil(len(items)/cols)),navy)
    draw=ImageDraw.Draw(im)
    for i,(f,pic) in enumerate(items):
        x=(i%cols)*(w+8)
        y=(i//cols)*(h+36)
        draw.text((x+5,y+3),str(f),font=font,fill='#FFE0A0')
        if isinstance(pic,Path):
            pic=Image.open(pic)
        im.paste(pic.resize((w,h),Image.Resampling.LANCZOS),(x,y+28))
    im.save(take/(g+'-proof.jpg'),quality=95,subsampling=0)

if args.take=='reference':
    for g in 'WV':
        before(g).resize((960,540) if g=='W' else (540,960)).save(take/(g+'.png'))
else:
    log=[json.loads(s) for s in (take/'proof.jsonl').read_text().splitlines()]
    for g in 'WV':
        data=sorted((r for r in log if r['gate']==g),key=lambda r:r['frame'])
        if not data:
            continue
        if len(data)==312:
            assert [r['frame'] for r in data]==list(range(936,1248))
            assert all(r['focus']>0 for r in data)
            steps=[math.dist(r['eye'],p['eye']) for r,p in zip(data,data[1:]) if r['frame']>=1008]
            assert max(steps)<.07
            print(g,'312 poses. Max crane step, metres',round(max(steps)*10,4))
        at={r['frame']:r for r in data}
        if 1007 in at and 1008 in at:
            assert math.dist(at[1007]['eye'],at[1008]['eye'])<1e-5
            assert at[1007]['koi']==at[1008]['koi']
        if 960 in at:
            assert math.dist(at[960]['mirror'][:2],(.5,.5))<.0001
        items=[('935   /   receipt fit',before(g))]
        for row in data:
            f=row['frame']
            path=take/f'{g}{f}.png'
            if f==936:
                measure(g,row,path)
            if path.exists():
                with Image.open(path) as pic:
                    assert pic.width* (9 if g=='W' else 16)==pic.height*(16 if g=='W' else 9)
                items.append((f,path))
            if f in (936,960,1007,1008,1247):
                key='badge' if f==936 else 'mirror' if f==960 else 'boss' if f==1247 else 'koi'
                print(g,f,key,row[key])
        if 1<len(items)<=31:
            sheet(g,items)
