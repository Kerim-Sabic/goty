"""Verify and stage the shipped WebPs on identical 390 by 844 test boards."""
from pathlib import Path
import argparse,runpy
from PIL import Image,ImageChops
from pack import OUT,CACHE,page,rgba,grid,LANCZOS

NAMES={6:'petalreach',7:'meridian'}
legacy=runpy.run_path(str(Path(__file__).with_name('season-proof.py')))
legacy['NAMES'].extend(NAMES.values())

def background(n,with_layer=True,shift=0):
    im=Image.open(OUT/'sky'/f'{NAMES[n]}.webp')
    assert im.size==(1170,2532) and im.mode=='RGB'
    im=im.convert('RGBA')
    if n==7 and with_layer:
        front=rgba(OUT/'parallax/meridian.webp',edge=False)
        assert front.size==im.size
        assert front.getchannel('A').crop((291,1115,879,1860)).getbbox() is None
        if shift:
            # A 2.1% overscan keeps the skyline's bottom edge outside the frame.
            assert abs(shift)<=25
            crop=(12,26-shift,1158,2506-shift)
            im=im.resize((390,844),LANCZOS)
            im.alpha_composite(front.crop(crop).resize(im.size,LANCZOS))
            return im
        im.alpha_composite(front)
    return im.resize((390,844),LANCZOS)

def composite(n,layer=True,shift=0,tiles=True):
    im=background(n,layer,shift)
    flyer=rgba(OUT/'flight'/f'{NAMES[n]}.webp')
    assert flyer.size==(768,512)
    im.alpha_composite(flyer.resize((162,108),LANCZOS),(52,108) if n==6 else (196,113))
    if tiles:
        atlas=rgba(OUT/'atlas'/f'256-{n}.webp')
        for i in range(8):
            x,y=i%4*256,i//4*256
            sprite=atlas.crop((x,y,x+256,y+256)).resize((95,95),LANCZOS)
            pos=(52+i*96,296) if i<3 else (100+(i-3)*96,387) if i<5 else (52+(i-5)*96,478)
            im.alpha_composite(sprite,pos)
    return im

def spread(images,name):
    result=Image.new('RGB',(sum(im.width for im in images),max(im.height for im in images)))
    x=0
    for im in images:
        result.paste(im,(x,0))
        x+=im.width
    result.save(CACHE/name)

def verify(n):
    legacy['inspect'](n)
    for i in range(n*8,n*8+8):
        im=rgba(OUT/f'{i}.webp')
        left,top,right,bottom=im.getbbox()
        assert im.size==(512,512) and min(left,top,512-right,512-bottom)>=8
        assert left in range(20,27) and right in range(485,494)
        for folder in ('flag','roof'):
            mask=rgba(OUT/folder/f'{i}.webp')
            assert mask.size==im.size
            assert sum(v*q for v,q in enumerate(mask.getchannel('A').histogram()))>150*255
    print('PASS',n,'512 px stills, tint coverage, >= 8 px padding')
    files=[OUT/'atlas'/f'{size}-{n}.webp' for size in (128,256,512,'mask-256')]
    files.extend(OUT/d/f'{NAMES[n]}.webp' for d in ('sky','flight'))
    if n==7:
        files.append(OUT/'parallax/meridian.webp')
    for f in files:
        print(f.relative_to(OUT),f.stat().st_size,'B')
    files.extend(OUT/d/f'{n*8+j}.webp' for d in ('','roof','flag') for j in range(8))
    return files

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--pack',nargs='+',type=int,choices=NAMES)
    args=parser.parse_args()
    for n in args.pack or []:
        page(n)
    files=[path for n in NAMES for path in verify(n)]
    spread([composite(n) for n in NAMES],'horizons.png')
    spread([composite(7,layer=False,tiles=False),
            composite(7,shift=-21,tiles=False),composite(7,shift=21,tiles=False)],'meridian-depth.png')
    print('PASS 2 RGB skies, 1 RGBA foreground at 1170x2532 and 2 RGBA flyers at 768x512')
    for edge,sz in ((67,128),(95,256),(177,512)):
        spread([legacy['stagger'](n,edge,sz) for n in NAMES],f'horizon-stack-{edge}.png')
        print('PASS tinted stack at',edge,'px from',sz,'atlas')
    assert len(set(files))==61
    print('PASS',len(files),'WebPs',sum(f.stat().st_size for f in files),'bytes')
