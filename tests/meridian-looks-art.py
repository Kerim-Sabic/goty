"""Decode the actual WebP cells and, on a render host, require lossless alpha parity."""
from pathlib import Path
from PIL import Image, ImageChops
from hashlib import sha256
import sys

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'.cache/quality/amrudin/meridian'
CACHE.mkdir(parents=True,exist_ok=True)
BANK=ROOT/'assets/meridian-wear'
planes=[]
margins=[]
portraits=[]
poses=set()
bottoms=[]
raw='--raw' in sys.argv
prefix='raw-' if raw else ''
tabs=Image.new('RGB',(8*122,310),'#12253F')
frames=Image.new('RGB',(12*117,8*117),'#132844')
sheet=Image.new('RGB',(4*316,2*282),'#142743')
reels=[Image.new('RGB',(4*182,2*182),'#12253F') for j in range(12)]

def paste(canvas,cell,x,y,w):
    thumb=cell.resize((w,w),Image.Resampling.LANCZOS)
    canvas.paste(thumb,(x,y),thumb)

def read(tag,size,count=1):
    if not raw:
        atlas=Image.open(BANK/(tag+'.webp'))
        assert atlas.format=='WEBP' and atlas.mode=='RGBA' and atlas.n_frames==1
        assert atlas.size==((4*size,3*size) if count==12 else (size,size))
    for j in range(count):
        source=CACHE/'work'/f'{tag}-{j}.png'
        if raw:
            cell=Image.open(source)
        else:
            x,y=j%4*size,j//4*size
            cell=atlas.crop((x,y,x+size,y+size))
        assert cell.mode=='RGBA' and cell.size==(size,size)
        alpha=cell.getchannel('A')
        if not raw and source.exists():
            with Image.open(source) as src:
                assert not ImageChops.difference(alpha,src.getchannel('A')).getbbox(),(tag,j)
                planes.append((tag,j))
        l,t,r,b=alpha.getbbox()
        margin=min(l,t,size-r,size-b)
        margins.append(margin/size)
        assert margin>=size//32 and max(r-l,b-t)>.64*size,(tag,j,margin)
        if count==12:
            poses.add(sha256(alpha.tobytes()).digest())
            bottoms.append(b)
        yield cell

for i in range(8):
    still=next(read(str(i),512))
    buddy=next(read(str(i)+'-pet',256))
    portraits.append(still.getbbox()[3]-1)
    x,y=i%4*316,i//4*282
    paste(sheet,still,x,y,272)
    paste(sheet,buddy,x+236,y+2,76)
    for offset,size in [(0,44),(49,72),(127,116)]:
        paste(tabs,still,i*122+(122-size)//2,offset,size)
    paste(tabs,buddy,i*122+30,246,62)
    for j,im in enumerate(read(str(i)+'-cheer',256,12)):
        paste(frames,im,j*117,i*117,117)
        paste(reels[j],im,i%4*182,i//4*182,182)
print('Last painted portrait rows',portraits,'cheer bounds',min(bottoms),max(bottoms),
      'min margin %',round(100*min(margins),2),'unique poses',len(poses),'raw alphas matched',len(planes))
assert len(poses)==96
assert all(abs(y-480)<=1 for y in portraits)
assert max(abs(b-240) for b in bottoms)<=8
for name,canvas in [('wardrobe',sheet),('tabs',tabs),('cheers',frames)]:
    canvas.save(CACHE/(prefix+name+'.png'))
# Distribute fractional milliseconds across frames, exactly 1670 ms in total.
durations=[round((j+1)*1670/12)-round(j*1670/12) for j in range(12)]
reels[0].save(CACHE/(prefix+'motion.webp'),save_all=True,append_images=reels[1:],duration=durations,loop=0,quality=91)
if not raw:
    assert len(planes)==112 or (not planes and '--require-source' not in sys.argv)
    files=list(BANK.glob('*.webp'))
    total=sum(f.stat().st_size for f in files)
    print(len(files),'WebPs',total,'bytes')
    assert len(files)==24 and total<=2500000
