"""Check raw/packed alpha and build local inspection plates at actual view sizes."""
from pathlib import Path
from PIL import Image,ImageOps,ImageChops,ImageStat
import sys
import math

root=Path(__file__).resolve().parents[1]
cache=root/'.cache/quality/mesa/frost'
cache.mkdir(parents=True,exist_ok=True)
out=root/'assets/frostveil-wear'
proof='--proof' in sys.argv
subset='--survey' in sys.argv
slots=range(4 if subset else 8)
prefix='survey-a-' if subset else 'a-' if proof else ''
def board(w,h):
    return Image.new('RGB',(w,h),'#10213D')
def paste(canvas,actor,x,y,w,h=None):
    part=actor.resize((w,h or w),Image.Resampling.LANCZOS)
    canvas.paste(part,(x,y),part)
def sky(i,w,h):
    src=root/'assets'/('horizon/glacier.webp' if i<4 else 'realm/sky/frostveil.webp')
    bg=ImageOps.fit(Image.open(src).convert('RGBA'),(w,h),Image.Resampling.LANCZOS)
    colors=[(13,32,59,154),(166,243,255,73) if i<4 else (64,54,101,87),(0,32,72,17),(13,32,59,255)]
    line=Image.new('RGBA',(1,h))
    marks=[0,.30,.72,1]
    for y in range(h):
        a=y/h
        j=next(k for k in range(3) if marks[k+1]>=a)
        t=(a-marks[j])/(marks[j+1]-marks[j])
        line.putpixel((0,y),tuple(round(x+t*(z-x)) for x,z in zip(colors[j],colors[j+1])))
    return Image.alpha_composite(bg,line.resize((w,h))).convert('RGB')
plinth=Image.open(root/'assets/petalreach/plinth.webp').convert('RGBA')
def stage(i,img,w,h):
    bg=sky(i,w,h)
    n=int(min(w*.98,h*.89))
    x,y=(w-n)//2,round((h-n*1.101)/2)
    paste(bg,plinth,x,round(y+n*.776),round(n*1.01),round(n*.379))
    paste(bg,img,x,y,n)
    return bg

margins=[]
seams=[]
matched=0
unique=set()
def cells(tag,size,steps):
    global matched
    if not proof:
        source=Image.open(out/(tag+'.webp'))
        assert source.format=='WEBP' and source.n_frames==1 and source.mode=='RGBA'
        assert source.size==((1024,768) if steps==12 else (size,size))
    for f in ([6] if steps==12 and proof else range(steps)):
        raw=cache/'work'/f'{tag}-{f}.png'
        x,y=f%4*size,f//4*size
        cell=Image.open(raw) if proof else source.crop((x,y,x+size,y+size))
        assert cell.size==(size,size) and cell.mode=='RGBA'
        a=cell.getchannel('A')
        if not proof and (raw.exists() or '--require-source' in sys.argv):
            with Image.open(raw) as im:
                assert ImageChops.difference(a,im.getchannel('A')).getbbox() is None,(tag,f)
            matched+=1
        l,t,r,b=a.getbbox()
        margin=min(l,t,size-r,size-b)
        margins.append(margin/size)
        assert margin>=size//32,(tag,f,margin)
        if size==512:assert abs(b-1-480)<=1
        if steps==12:
            unique.add(a.tobytes())
            if f in (0,11):assert abs(b-1-240)<=2,(tag,f,b)
        yield cell

h=1 if subset else 2
lineup=board(4*310,h*278)
mini=board(118*len(slots),250)
view=board(4*308,h*342)
peak=board(4*196,h*196)
frames=board(12*112,8*112)
for i in slots:
    still=next(cells(str(i),512,1))
    pet=next(cells(f'{i}-pet',256,1))
    sequence=list(cells(f'{i}-cheer',256,12))
    x,y=i%4,i//4
    paste(lineup,still,310*x,278*y,256)
    paste(lineup,pet,310*x+217,278*y+4,88)
    view.paste(stage(i,still,308,342),(308*x,342*y))
    peak.paste(stage(i,sequence[0 if proof else 6],196,196),(196*x,196*y))
    for n,top,img in [(44,0,still),(94,48,still),(96,151,pet)]:
        paste(mini,img,118*i+(118-n)//2,top,n)
    if not proof:
        for j,pose in enumerate(sequence):paste(frames,pose,112*j,i*112,112)
        alphas=[cell.getchannel('A') for cell in sequence]
        delta=lambda a,b:ImageStat.Stat(ImageChops.difference(a,b)).mean[0]/255
        seam=delta(alphas[0],alphas[-1])
        excursion=max(delta(alphas[0],a) for a in alphas)
        seams.append(seam)
        print(i,'foot',still.getbbox()[3]-1,'wrap',round(seam,4),'peak',round(excursion,4))
        assert seam<.01 and excursion>.065
for name,img in [('half',lineup),('small',mini),('horizons',view),('peak',peak)]:
    img.save(cache/(prefix+name+'.png'))
if not proof:
    frames.save(cache/'cheers.png')
    files=list(out.glob('*.webp'))
    size=sum(f.stat().st_size for f in files)
    print(len(files),'files',size,'bytes',matched,'alpha matches',len(unique),'distinct poses',
          100*min(margins),'% clearance')
    assert len(files)==24 and size<=2500000 and len(unique)==96
