"""Inspect the decoded runtime assets, optionally comparing Cycles alpha."""
from pathlib import Path
import sys
from PIL import Image, ImageChops, ImageStat

root=Path(__file__).resolve().parents[1]
cache=root/'.cache/quality/mesa/ember'
cache.mkdir(exist_ok=True,parents=True)
bank=root/'assets/emberfall-wear'
def board(w,h):
    return Image.new('RGB',(w,h),'#102239')
def paste(page,img,x,y,n):
    tile=img.resize((n,n),Image.Resampling.LANCZOS)
    page.paste(tile,(x,y),tile)

plate=board(4*304,2*270)
strip=board(12*112,8*112)
thumb=board(8*100,238)
alphas=set()
margins=[]
matches=0
def check(img,tag,j):
    global matches
    a=img.getchannel('A')
    source=cache/'work'/f'{tag}-{j}.png'
    if source.exists() or '--require-source' in sys.argv:
        with Image.open(source) as raw:
            assert ImageChops.difference(a,raw.getchannel('A')).getbbox() is None,(tag,j)
        matches+=1
    l,t,r,b=a.getbbox()
    n=img.width
    m=min(l,t,n-r,n-b)
    assert m>=n//32 and max(b-t,r-l)>.63*n,(tag,j,m)
    margins.append(m/n)
    return b-1

def read(tag,dims):
    with Image.open(bank/(tag+'.webp')) as img:
        assert img.format=='WEBP' and img.mode=='RGBA' and img.size==dims and img.n_frames==1
        return img.copy()

for i in range(8):
    tag=str(i)
    still=read(tag,(512,512))
    pet=read(tag+'-pet',(256,256))
    assert abs(check(still,tag,0)-480)<=1
    check(pet,tag+'-pet',0)
    x,y=i%4*304,i//4*270
    paste(plate,still,x,y,256)
    paste(plate,pet,x+220,y+2,82)
    paste(thumb,still,i*100+28,0,44)
    paste(thumb,still,i*100+2,47,96)
    paste(thumb,pet,i*100+8,150,84)
    sheet=read(tag+'-cheer',(1024,768))
    frames=[]
    for j in range(12):
        x,y=256*(j%4),256*(j//4)
        cell=sheet.crop((x,y,x+256,y+256))
        bottom=check(cell,tag+'-cheer',j)
        assert 226<=bottom<=242 and (j not in (0,11) or abs(bottom-240)<=2)
        paste(strip,cell,112*j,112*i,112)
        alpha=cell.getchannel('A')
        alphas.add(alpha.tobytes())
        frames.append(alpha)
    delta=lambda a,b:ImageStat.Stat(ImageChops.difference(a,b)).mean[0]/255
    wrap=delta(frames[-1],frames[0])
    print(tag,'bottom',still.getbbox()[3]-1,'wrap',round(wrap,4),'peak',round(max(delta(frames[0],f) for f in frames),4))
    assert wrap<.01 and max(delta(frames[0],f) for f in frames)>.075
for title,im in [('half',plate),('cheers',strip),('small',thumb)]:
    im.save(cache/(title+'.png'))
files=list(bank.glob('*.webp'))
size=sum(f.stat().st_size for f in files)
print(len(files),'WebPs',size,'bytes',len(alphas),'distinct poses',matches,'source matches',min(margins)*100,'% clearance')
assert len(alphas)==96 and len(files)==24 and size<=2500000
