"""Bake the earned crown chest. No gameplay or prize selection.

    py -3.12 art/treasure/build.py study
    py -3.12 art/treasure/build.py all
    py -3.12 art/treasure/build.py pack    # reuse the full Cycles passes
    py -3.12 art/treasure/build.py verify  # decode shipped sheets only

Uses Blender 5.2 Cycles, the geometry primitives in ../games/bench.py,
and Python with NumPy and Pillow. Set BLENDER to override the executable.
Cache contains the lossless frames and local-only phone review files.

All frame ids are zero-based. Show closed.webp at rest, then play 0..26
once at 24 fps. In reveal-{f//9}.webp, crop a 650px square at
(650*(f%3), 650*((f%9)//3)). Hold open.webp. Output size is 325 square
at 2x. In Calm, go directly from closed to open with the known award.
Bolt release at f6 / 250ms. Spring comes to rest on its stop at f10 / 417ms.
Start the separate item at (318,361), 36px wide on f12 / 500ms. Lid catches
at f16 / 667ms. Settle the item at (340,202) on f21 / 875ms. A 234 square
clears the top rim and leaves the lip in view. Last frame begins at 1083ms. Hold pose by 1125ms.
"""
from pathlib import Path
import json
import os
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE=Path(__file__).resolve().parent
CACHE=HERE/'.cache'
OUT=HERE.parents[1]/'assets'/'treasure'
BLENDER=os.environ.get('BLENDER') or shutil.which('blender') or r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
FPS=24
SIZE=650
COUNT=27
KEYS=[0,5,8,10,12,16,19,26]


def render(stage):
    subprocess.run([BLENDER,'-b','--factory-startup','-t','4','--python-exit-code','1',
                    '-P',str(HERE/'reveal.py'),'--',stage],check=True)


def blur(values,radius):
    mask=Image.fromarray(np.clip(values*255,0,255).astype('uint8'))
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(radius)),dtype='float32')/255


def scatter(image,meta):
    # Analytic Gaussian scattering along warm light shafts. Positions are
    # projected through the orthographic camera from inside the illuminated well.
    power=meta['light']
    if not power:
        return image
    size=image.width
    camera=np.asarray(meta['camera'])
    density=size/meta['scale']
    def project(p):
        x,y=(camera @ np.array([*p,1.]))[:2]
        return size*.5+density*x,size*.5-density*y
    v,u=np.mgrid[0:size,0:size].astype('float32')
    cx,cy=project((0,-.02,1.945))
    dx=(u-cx)/density
    dy=(cy-v)/density
    rise=dy-.045*dx
    span=min(1,meta['angle']/65)
    # Soft source at the rim. Reflective details outside this volume retain
    # their own highlights. The blue velvet stand never glows.
    core=np.exp(-.5*((dx/1.19)**2+(rise/(.156+.188*span))**2))
    cloud=np.exp(-.5*((dx/1.36)**2+((rise-.47*span)/(.39+.624*span))**2))
    beams=np.zeros_like(dx)
    if span>.12:
        for x,d,h,w,p in [(-1.37,-.72,2.21,.119,.44),(-.948,-.71,1.843,.201,.34),
                          (-.59,-.328,2.932,.09,.42),(-.09,-.154,2.37,.297,.49),
                          (.493,.447,3.32,.117,.56),(.783,.547,2.513,.058,.52),
                          (1.204,.867,2.263,.201,.42)]:
            sx,sy=project((x,0,1.919))
            ex,ey=project((x+d,.185,1.919+h*span))
            t=np.clip((sy-v)/max(1,sy-ey),0,1)
            sigma=density*w*(.418+1.07*t)
            perp=(u-sx-(ex-sx)*t)/sigma
            beams+=p*np.exp(-.5*perp**2)*np.sin(t**.567*np.pi)**1.4*(1-t)
    rgba=np.asarray(image,dtype='float32')/255
    rgb=rgba[:,:,:3]
    a=rgba[:,:,3]
    hot=np.clip((rgb[:,:,0]*.61+rgb[:,:,1]*.39-.823)*6.5,0,1)*a
    forward=hot*np.exp(-.5*((dx/2.3)**2+((rise-.738)/1.197)**2))
    bounce=blur(forward,density*.053)*.214+blur(forward,density*.196)*.36
    # Screen the flare in premultiplied light and recover straight alpha for WebP.
    strength=power*(.68*core+.382*cloud+beams*1.7+bounce)
    # Transparent gutter on every tile. Taper just the diffuse light, leaving
    # opaque silhouettes and the mechanical motion untouched.
    margin=np.minimum(np.minimum(u,v),np.minimum(size-1-u,size-1-v))
    stop=np.clip((margin-12*size/SIZE)/(.847*density),0,1)
    strength*=stop*stop*(3-2*stop)
    strength*=np.clip((rise+1.284)*1.39,0,1)
    flare=1-np.exp(-strength[:,:,None]*np.array([2.51,1.31,.271],dtype='float32'))
    premul=rgb*a[:,:,None]
    out_a=a+(1-a)*flare[:,:,0]
    out_rgb=(premul+(1-premul)*flare)/np.maximum(out_a[:,:,None],.0001)
    result=np.dstack((out_rgb,out_a))
    packed=np.clip(result*255+.5,0,255).astype('uint8')
    packed[packed[:,:,3]==0,:3]=0
    return Image.fromarray(packed)


def source(f,study=False):
    folder=CACHE/('study' if study else 'final')
    img=Image.open(folder/f'{f:02d}.png').convert('RGBA')
    meta=json.loads((folder/f'{f:02d}.json').read_text())
    assert meta['frame']==f and meta['fps']==FPS
    expected=SIZE//2 if study else SIZE
    assert img.size==(expected,expected)
    return scatter(img,meta)


def save(img,name):
    img.save(OUT/(name+'.webp'),quality=94,method=5,exact=True)


def pack():
    OUT.mkdir(exist_ok=True,parents=True)
    for i in range(COUNT//9):
        sheet=Image.new('RGBA',(SIZE*3,SIZE*3))
        for j in range(9):
            f=i*9+j
            img=source(f)
            sheet.paste(img,(j%3*SIZE,j//3*SIZE))
            if f in (0,COUNT-1):
                save(img,'closed' if f==0 else 'open')
        save(sheet,f'reveal-{i}')


def load(name):
    with Image.open(OUT/(name+'.webp')) as img:
        assert img.format=='WEBP' and img.mode=='RGBA'
        return img.copy()


def frames():
    result=[]
    for i in range(3):
        atlas=load(f'reveal-{i}')
        assert atlas.size==(1950,1950) and max(atlas.size)<=2048
        for j in range(9):
            x,y=(j%3)*SIZE,(j//3)*SIZE
            result.append(atlas.crop((x,y,x+SIZE,y+SIZE)))
    return result


def contact(images,name,thumb,cols):
    rows=(len(images)+cols-1)//cols
    page=Image.new('RGB',(thumb*cols,thumb*rows),'#172039')
    for i,image in enumerate(images):
        frame=Image.new('RGBA',image.size,'#eef3fa' if i%2 else '#14213c')
        frame.alpha_composite(image)
        page.paste(frame.resize((thumb,thumb),Image.Resampling.LANCZOS),
                   (i%cols*thumb,i//cols*thumb))
    page.save(CACHE/(name+'.png'))


def verify():
    decoded=frames()
    assert len(decoded)==COUNT
    clearance=SIZE
    masks=set()
    for f,tile in enumerate(decoded):
        alpha=tile.getchannel('A')
        assert alpha.getextrema()==(0,255)
        x,y,r,b=alpha.getbbox()
        clearance=min(clearance,x,y,SIZE-r,SIZE-b)
        assert clearance>=8,(f,'clipped tile')
        masks.add(alpha.tobytes())
    assert len(masks)==COUNT,'A pose was held or repeated'
    for label,i in [('closed',0),('open',-1)]:
        still=load(label)
        assert still.size==(SIZE,SIZE)
        assert np.array_equal(np.array(decoded[i])[:,:,3],np.array(still)[:,:,3])
        delta=np.abs(np.asarray(still,dtype='float32')-np.asarray(decoded[i],dtype='float32'))
        assert delta.mean()<3,(label,'mismatch with corresponding atlas cell')
    # Check the footprint, the bright cavity and the actual opening cadence.
    base=[np.array(x.getchannel('A').crop((0,539,SIZE,SIZE)))>127 for x in decoded]
    assert max(np.mean(a!=base[0]) for a in base)<.002,'Plinth slipped'
    def top(tile):
        return tile.getchannel('A').point(lambda a:255 if a>180 else 0).getbbox()[1]
    assert top(decoded[0])-top(decoded[16])>137
    for f in (14,26):
        cavity=np.asarray(decoded[f].crop((255,328,378,390)).convert('L'))
        assert cavity.mean()>194,('Dim interior',f)
    total=sum((OUT/(name+'.webp')).stat().st_size
              for name in ('closed','open','reveal-0','reveal-1','reveal-2'))
    print(f'{COUNT} unique alpha silhouettes, {clearance}px minimum clear margin, fixed stand')
    print(f'3 x 1950 square sheets, 2 matching 650 square stills, {total:,} bytes')
    print('24 fps, 1125ms. Bolt 250ms, latch 417ms, item 500ms, stop 667ms, settle 875ms.')
    return decoded


def review(decoded):
    CACHE.mkdir(exist_ok=True)
    for i in range(3):
        contact(decoded[i*9:i*9+9],f'poses-{i}',325,3)
    contact([decoded[i] for i in (0,5,8,10,12,14,16,20,26)],'review',325,3)
    # A local, silent playback proof is generated only from decoded atlas cells.
    phone=[im.resize((325,325),Image.Resampling.LANCZOS) for im in decoded]
    times=[round(1000*i/FPS) for i in range(COUNT+1)]
    lengths=[b-a for a,b in zip(times,times[1:])]
    path=CACHE/'reveal.webp'
    phone[0].save(path,save_all=True,append_images=phone[1:],method=4,quality=95,
                  duration=lengths,loop=1,background=(0,0,0,0))
    with Image.open(path) as clip:
        assert clip.n_frames==COUNT
        for i in range(COUNT):
            clip.seek(i)
            clip.load()
            assert clip.info['duration']==lengths[i]
    print(f'Playback proof decoded {COUNT} frames, {sum(lengths)} ms.')


def main():
    mode=sys.argv[1] if len(sys.argv)>1 else 'verify'
    if mode=='study':
        render('study')
        contact([source(f,True) for f in KEYS],'study-review',325,4)
        return
    if mode=='all':
        render('final')
    if mode in ('all','pack'):
        pack()
    if mode not in ('all','pack','verify','review'):
        raise SystemExit(__doc__)
    decoded=verify()
    if mode!='verify':
        review(decoded)


if __name__=='__main__':
    main()

