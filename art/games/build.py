"""Bake original Blender Cycles props and verify final WebPs.

    py -3.12 art/games/build.py lock
    py -3.12 art/games/build.py all
    py -3.12 art/games/build.py verify

Use --cached to reuse the original, lossless Cycles renders.
vault.webp is 1170 x 1260. Place 192 x 300 drums at centres
(185+200*i, 668) for i from 0 to 4. Glyph centre is (128,200) in a
native 256 x 400 drum, within a clear 144 x 160 letter area.
The stopwatch counter is centred at (384,435.5) in a 768 square. Its
60 tick marks leave 400 x 136 pixels open for the live timer. Slate has a
900 x 900 clear inner area in its 1024 square. Attach the pin to the
parachute at (256,475) in a 512 square. No text is baked into the props.
"""
from pathlib import Path
import os
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image

HERE=Path(__file__).resolve().parent
CACHE=HERE/'.cache'
ASSETS=HERE.parents[1]/'assets'/'games'
BLENDER=os.environ.get('BLENDER') or shutil.which('blender') or r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
DIALS=('dial','locked','rattle')
GROUPS={'lock':['rollers','vault'],'watch':['stopwatch'],'board':['slate','chalk'],'lasso':['rope'],'scale':['scales'],'canopy':['parachute']}


def render(name):
    subprocess.run([BLENDER,'-b','--factory-startup','-t','4','--python-exit-code','1',
                    '-P',str(HERE/'bench.py'),'--',name],check=True)


def pack(name,image):
    if name in ('vault','slate'):
        assert image.getchannel('A').getextrema()==(255,255)
        image=image.convert('RGB')
    else:
        l,t,r,b=image.getbbox()
        assert min(l,t,image.width-r,image.height-b)>0,(name,'clipped',image.getbbox())
    image.save(ASSETS/(name+'.webp'),method=5,quality=96,exact=True)
    print(name,*image.size,flush=True)


def bake(layer):
    page=Image.open(CACHE/(layer+'.png')).convert('RGBA')
    if layer=='rollers':
        for i,name in enumerate(DIALS):
            x=330+i*660
            area=page.crop((x-256,40,x+256,840))
            pack(name,area.resize((256,400),Image.Resampling.LANCZOS))
    else:
        pack(layer,page)


def load(name):
    return Image.open(ASSETS/(name+'.webp')).convert('RGBA')


def verify():
    sizes={**dict.fromkeys(DIALS,(256,400)),
           'vault':(1170,1260),'stopwatch':(768,768),'slate':(1024,1024),
           **dict.fromkeys(('rope','parachute','chalk','scales'),(512,512))}
    total=0
    for name,(w,h) in sizes.items():
        total+=(ASSETS/(name+'.webp')).stat().st_size
        img=load(name)
        assert img.size==(w,h),(name,img.size)
        alpha=img.getchannel('A')
        if name in ('vault','slate'):
            assert alpha.getextrema()==(255,255),name
        else:
            assert alpha.getextrema()==(0,255),name
            l,t,r,b=alpha.getbbox()
            assert min(l,t,w-r,h-b)>0,(name,'touches crop')
        if name in DIALS or name=='stopwatch':
            # Catch a decorative detail or accidental transparency under runtime type.
            zone=(56,120,200,280) if name in DIALS else (184,368,584,504)
            lum=np.asarray(img.crop(zone).convert('L'))
            assert alpha.crop(zone).getextrema()==(255,255),name
            assert lum.min()>139 and lum.std()<14,(name,lum.min(),lum.max())
        if name=='slate':
            board=np.asarray(img.crop((62,62,962,962)).convert('L'))
            assert board.max()<100 and board.std()<13,'Board should be low contrast'
    assert len({load(n).tobytes() for n in DIALS})==3
    # One sample per angle along the minute track, covering the wrap to zero.
    watch=load('stopwatch').convert('L')
    angles=np.arange(3600)*np.pi/1800
    ticks=np.asarray(watch)[np.rint(435.5-240*np.cos(angles)).astype(int),
                            np.rint(384+240*np.sin(angles)).astype(int)]<165
    count=np.count_nonzero(ticks & ~np.roll(ticks,1))
    assert count==60,('minute track',count)
    print('3 dial states, clear letter and timer windows, 60 ticks, clear 900px slate.')
    print(f'Checked {len(sizes)} WebPs, 8 transparent props, 2 opaque boards, {total:,} bytes.')


def main(args):
    actions=set(args)-{'--cached'}
    if 'all' in actions:
        actions=set(GROUPS)|{'verify'}
    if not actions or actions-set(GROUPS)-{'verify'}:
        raise SystemExit(__doc__)
    ASSETS.mkdir(exist_ok=True,parents=True)
    for group,layers in GROUPS.items():
        if group in actions:
            for layer in layers:
                if '--cached' not in args:
                    render(layer)
                bake(layer)
    if 'verify' in actions:
        verify()


if __name__=='__main__':
    main(sys.argv[1:])
