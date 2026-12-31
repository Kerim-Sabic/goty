"""Check shipped WebPs, uniform framing, distinct poses and transparency. No network."""
from pathlib import Path
from PIL import Image, ImageChops
import hashlib, sys
first='--first' in sys.argv

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT/'assets/cloudbreak-wear'
CACHE = ROOT/'.cache/quality/mesa/cloud'
CACHE.mkdir(parents=True,exist_ok=True)
contact = Image.new('RGB',(12*116,8*116),'#10243B')
avatar = Image.new('RGB',(4*298,2*314),'#10243B')
clearance = []
feet = []
shifts = []
poses = set()
planes = 0


def paste(target, im, pos, size):
    tile = im.resize((size,size),Image.Resampling.LANCZOS)
    target.paste(tile,pos,tile)


def load(tag,size,count=1):
    global planes
    if first:
        with Image.open(CACHE/'work'/f'{tag}-0.png') as image:
            yield image.copy()
        return
    with Image.open(ASSETS/(tag+'.webp')) as sheet:
        assert sheet.mode=='RGBA' and sheet.format=='WEBP' and sheet.n_frames==1
        assert sheet.size==((size*4,size*3) if count==12 else (size,size))
        for j in range(count):
            x,y=(j%4)*size,(j//4)*size
            cell=sheet.crop((x,y,x+size,y+size))
            l,t,r,b=cell.getbbox()
            margin=min(l,t,size-r,size-b)
            assert margin>=size//32, (tag,j,margin)
            assert max(r-l,b-t)>size*.62
            clearance.append(margin)
            raw=CACHE/'work'/f'{tag}-{j}.png'
            if raw.exists():
                with Image.open(raw) as source:
                    assert not ImageChops.difference(source.getchannel('A'),cell.getchannel('A')).getbbox()
                    planes+=1
            yield cell


for i in range(8):
    still=next(load(str(i),512))
    pet=next(load(f'{i}-pet',256))
    ax,ay=i%4*298,i//4*314
    paste(avatar,still,(ax,ay),235)
    paste(avatar,pet,(ax+202,ay+206),90)
    for j,sz in enumerate((44,72)):
        paste(avatar,still,(ax+12+j*64,ay+232),sz)
    if first: continue
    base=still.getbbox()[3]*.5
    for j,cell in enumerate(load(f'{i}-cheer',256,12)):
        paste(contact,cell,(j*116,i*116),116)
        poses.add(hashlib.sha256(cell.getchannel('A').tobytes()).digest())
        delta=abs(base-cell.getbbox()[3])
        feet.append(delta)
        if i not in (2,6) or j in (0,1,11):
            shifts.append(delta)
            assert delta<=7,(i,j,delta)
if first:
    avatar.save(CACHE/'before.png')
    sys.exit(0)
assert len(poses)==96 and max(feet)<=32, (len(poses),max(feet))
files=list(ASSETS.glob('*.webp'))
assert len(files)==24
assert sum(f.stat().st_size for f in files)<=2500000
avatar.save(CACHE/'wardrobe.png')
contact.save(CACHE/'cheers.png')
print('8 looks, 8 pets,',len(poses),'unique cheer silhouettes. Min padding',min(clearance),
      'px. Peak lift',max(feet),'px at 256. Max grounded change',max(shifts),'px. Matched',planes,'raw alpha planes.',
      sum(f.stat().st_size for f in files),'bytes.')
