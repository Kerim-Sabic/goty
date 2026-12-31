"""Pack only approved Cycles frames. Proofs use the decoded runtime files."""
from pathlib import Path
import sys
from PIL import Image, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache/quality/mesa/fair'
OUT = ROOT / 'assets/lantern-fair'
NAVY = '#10213A'

def bloom(im):
    """Two radii of optical spill from the bright envelope. Keep a clear safety band."""
    arr=np.asarray(im,dtype=np.float32)
    r,g,b,a=arr.transpose(2,0,1)
    y,x=np.ogrid[:a.shape[0],:a.shape[1]]
    limit=np.clip(np.minimum(np.minimum(y-24,551-y),np.minimum(x-42,981-x))/14,0,1)
    for signal,color in [(np.minimum(r-225,g-148),(255,114,20)),
                         (np.minimum(g-214,b-194),(79,246,255))]:
        source=Image.fromarray(np.uint8(np.clip(signal/26,0,1)*a))
        aura=np.zeros_like(a)
        for radius,weight in ((9,.43),(22,.64)):
            aura+=weight*np.asarray(source.filter(ImageFilter.GaussianBlur(radius)))
        glow=Image.new('RGBA',im.size,color)
        glow.putalpha(Image.fromarray(np.uint8(np.minimum(aura,150)*limit)))
        im=Image.alpha_composite(glow,im)
    return im

def proof(images, folder):
    for w,h,cols in [(280,154,3),(162,90,3),(1024,576,1)]:
        sheet=Image.new('RGB',(cols*w,6//cols*h),NAVY)
        for i,im in enumerate(images):
            tile=Image.new('RGB',(w,h),NAVY)
            stamp=im.copy()
            stamp.thumbnail((w,h),Image.Resampling.LANCZOS)
            tile.paste(stamp,((w-stamp.width)//2,(h-stamp.height)//2),stamp)
            sheet.paste(tile,((i%cols)*w,(i//cols)*h))
            if w==1024:
                tile.save(folder/f'{i}-navy.png')
        if w<1024:
            sheet.save(folder/f'{w}.png')

def pack(mode):
    folder=CACHE/mode
    frames=[]
    for i in range(6):
        im=Image.open(folder/f'{i}.png').convert('RGBA')
        if mode=='final':
            if i:
                im=bloom(im)
            OUT.mkdir(parents=True,exist_ok=True)
            path=OUT/f'{i}.webp'
            im.save(path,quality=94,method=6,alpha_quality=100)
            im=Image.open(path).convert('RGBA')
        print(i,im.getbbox())
        frames.append(im)
    proof(frames,folder)

def compare():
    """Initial above revised at CSS size. Full-size pairs read left to right."""
    for name in ['280','162']+[f'{i}-navy' for i in range(6)]:
        a,b = [Image.open(CACHE / folder / f'{name}.png') for folder in ('a','final')]
        w,h = a.size
        dx,dy = (w,0) if w==1024 else (0,h)
        pair = Image.new('RGB',(w+dx,h+dy))
        pair.paste(a,(0,0))
        pair.paste(b,(dx,dy))
        pair.save(CACHE / f'compare-{name}.png')


if __name__=='__main__':
    mode=sys.argv[1] if len(sys.argv)>1 else 'final'
    if mode=='compare':
        compare()
    else:
        pack(mode)
