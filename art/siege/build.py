"""Rebuild the Siege field, artwork and sprites from original geometry.

Run with Python 3.12, Pillow, NumPy and Blender 5.2 installed.
Lossless render passes stay in the ignored art/siege/.cache.

    py -3.12 art/siege/build.py all           # rebuild, then verify
    py -3.12 art/siege/build.py verify        # check packed assets only
    py -3.12 art/siege/build.py all --cached  # reuse existing Blender passes

battle.webp is the full still. For motion, start with field.webp. Both use a
1200 x 1080 gate. SHEETS below gives each frame size and its top-left positions.
Draw n at (n % 4, n // 4) in each sheet. For blue, add 12 on flags and
catapults. Loop flags at 12 fps and smoke at 8 fps, offsetting the second
plume by 6. Hold the loaded gun at frame 0 and play through 11 once at 24 fps.
Spawn projectile.webp at frame 5 (208 ms) centred on (326,524) or (874,524).
Draw it at 74 x 74 initially to match the stone in the cup. All 256 px icons
have transparent margins. Scale every coordinate by the displayed width / 1200.

"""
from pathlib import Path
import sys
import subprocess
import shutil
import os
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

HERE = Path(__file__).resolve().parent
CACHE = HERE/'.cache'
OUT = HERE.parents[1]/'assets'/'siege'
OUT.mkdir(exist_ok=True,parents=True)
BLENDER = os.environ.get('BLENDER') or shutil.which('blender') or r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'


def render(*layers):
    for layer in layers:
        subprocess.run([BLENDER,'-b','--factory-startup','-t','4','--python-exit-code','1',
                        '-P',str(HERE/'forge.py'),'--',layer],check=True)


def load(name):
    return Image.open(CACHE/(name+'.png')).convert('RGBA')


def save(img,name,quality=94):
    img.save(OUT/(name+'.webp'),quality=quality,method=6,exact=True)


def plate(pixels):
    return Image.fromarray(np.clip(pixels,0,255).astype('uint8')).convert('RGBA')


def sky():
    y,x=np.mgrid[0:1080,0:1200].astype('float32')
    horizon=np.array([np.interp(y,[0,175,450,666,885,1080],c) for c in
                       ([12,38,121,255,243,129],[112,164,214,238,231,184],[209,238,252,187,173,219])]).transpose(1,2,0)
    u,v=x-354,y+103
    a=np.arctan2(u,v)
    d=np.hypot(u,v)
    beams=(np.maximum(0,np.sin(a*26)+.43*np.sin(a*17+.41))**4*.35+np.maximum(0,np.sin(a*19))**3*.67)
    radiance=np.exp(-d/267)*.87+beams*np.exp(-d/473)*.091
    layer=plate(horizon+radiance[:,:,None]*[234,134,54])
    peaks=load('bank').convert('RGBa').filter(ImageFilter.GaussianBlur(3.3)).convert('RGBA')
    base=np.array(peaks.convert('RGB'),dtype='float32')
    haze=np.interp(y,[0,330,538,726,978,1080],[.14,.17,.27,.11,.15,.37])[:,:,None]
    cool=plate(base*(1-haze)+haze*[199,227,251])
    cool.putalpha(peaks.getchannel('A'))
    layer.alpha_composite(cool)
    return layer


def composite(base, shot=True):
    x,y=618,271
    stage=sky()
    stage.alpha_composite(load(base))
    if shot:
        actors(stage,'smoke',(3,9))
        glow=Image.new('L',stage.size)
        spark=load('flame')
        loc=(x-280,y-123)
        glow.paste(spark.getchannel('A'),loc)
        luminous=np.array(stage.convert('RGB'),dtype='float32')
        for radius,gain in [(61,.42),(19,.56),(6,.33)]:
            irradiance=np.array(glow.filter(ImageFilter.GaussianBlur(radius)),dtype='float32')*gain
            luminous+=irradiance[:,:,None]*[1,.44,.08]
        stage=plate(luminous)
        stage.alpha_composite(spark,loc)
    img=stage.convert('RGB')
    img=ImageEnhance.Contrast(img).enhance(1.045)
    img=img.filter(ImageFilter.UnsharpMask(1.7,55,2))
    save(img,'battle' if shot else 'field',95)


def cell(source, index, columns, width, height):
    x,y = index%columns*width,index//columns*height
    return source.crop((x,y,x+width,y+height))


def icons():
    page=load('icons')
    for i,name in enumerate(['light','heavy','shield','projectile']):
        tile=cell(page,i,2,512,512)
        tile=tile.resize((256,256),Image.Resampling.LANCZOS)
        seal=tile.getchannel('A')
        assert all(0 < p < 256 for p in seal.getbbox())
        save(tile,name,96)


SHEETS = [
    # pass, filename, raw tile, trim, number of frames, red then blue top-lefts
    ('guns','catapults',(328,352),(264,288),24,[(195,474),(741,474)]),
    ('banners','flags',(240,192),(176,128),24,[(116,60),(908,60)]),
    ('plumes','smoke',(144,272),(88,208),12,[(1,58),(1111,58)]),
]


def pack(only=None):
    for layer,name,raw,(w,h),count,_ in SHEETS:
        if only and name not in only:
            continue
        page=load(layer)
        assert page.size==(raw[0]*4,raw[1]*(count//4))
        atlas=Image.new('RGBA',(w*4,h*(count//4)))
        left,top=(raw[0]-w)//2,(raw[1]-h)//2
        for i in range(count):
            area=cell(page,i,4,*raw)
            x1,y1,x2,y2=area.getbbox()
            assert x1>left and x2<left+w and y1>top and y2<top+h,(name,i,'clipped')
            tile=area.crop((left,top,left+w,top+h))
            if name=='smoke':
                alpha=np.asarray(tile.getchannel('A'))
                opacity=np.interp(np.arange(h),[0,15,72,144,177,191,199,208],[0,0,.28,.62,.79,.55,0,0])
                tile.putalpha(Image.fromarray((opacity[:,None]*alpha).astype('uint8')))
            else:
                tile=ImageEnhance.Contrast(tile).enhance(1.042)
            atlas.paste(tile,(i%4*w,i//4*h))
        save(atlas,name,94)


def asset(name):
    return Image.open(OUT/(name+'.webp')).convert('RGBA')


def actors(stage,name,frames):
    _,_,_,size,count,origins=next(row for row in SHEETS if row[1]==name)
    atlas=asset(name)
    for side,f in enumerate(frames):
        index=f+12*side if count==24 else f
        stage.alpha_composite(cell(atlas,index,4,*size),origins[side])


def verify():
    total=0
    for name,size in [('field',(1200,1080)),('battle',(1200,1080)),
                      *((n,(256,256)) for n in ['projectile','light','heavy','shield'])]:
        obj=asset(name)
        assert obj.size==size and obj.getbbox()
        if name in ('field','battle'):
            assert obj.getchannel('A').getextrema()==(255,255)
        else:
            assert obj.getchannel('A').getextrema()==(0,255)
    for _,name,_,(w,h),n,origins in SHEETS:
        atlas=asset(name)
        assert atlas.size==(w*4,h*(n//4))
        assert all(0<=x and x+w<=1200 and 0<=y and y+h<=1080 for x,y in origins)
        tiles=[cell(atlas,i,4,w,h) for i in range(n)]
        for frame in tiles:
            l,t,r,b=frame.getbbox()
            assert l>0 and t>0 and r<w and b<h
            assert frame.getchannel('A').getextrema()[0]==0
        for offset in range(0,n,12):
            sequence=tiles[offset:offset+12]
            assert len({img.tobytes() for img in sequence})==12
            if name=='flags':
                # Check the gold embroidery during folds, including its centre.
                for tile in sequence:
                    zone=tile if offset==0 else tile.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                    rgb=np.asarray(zone)[38:90,40:78,:3].astype('int16')
                    gold=(rgb[:,:,0]-rgb[:,:,2]>40)&(rgb[:,:,1]>93)
                    assert gold.sum()>650, 'Flag embroidery was hidden by fabric'
            if name in ('flags','smoke'):
                loop=[np.asarray(s.getchannel('A'),dtype='float32') for s in sequence]
                change=[np.abs(a-b).mean() for a,b in zip(loop,loop[1:]+loop[:1])]
                assert 0<change[-1]<2.25*np.median(change), 'Visible discontinuity at loop seam'
        total+=n
        print(f'{name}: {n} packed frames {w} x {h}, clear boundaries, origins {origins}')
    print(f'Checked 9 WebPs, {total} frames, size {sum(f.stat().st_size for f in OUT.glob("*.webp")):,} bytes.')


def main(args):
    selected=set(args)-{'--cached'}
    if not selected:
        selected={'verify'}
    if 'all' in selected:
        selected={'actors','poster','icons','verify'}
    if selected-{'actors','poster','icons','verify'}:
        raise SystemExit('Choose all, actors, poster, icons or verify. Add --cached to reuse render passes.')
    if '--cached' not in args:
        if selected & {'actors','poster'}:
            render('bank','plumes')
        if 'actors' in selected:
            render('field','guns','banners')
        if 'poster' in selected:
            render('hero','flame')
        if 'icons' in selected:
            render('icons')
    if 'actors' in selected:
        pack()
        composite('field',False)
    elif 'poster' in selected:
        pack({'smoke'})
    if 'poster' in selected:
        composite('hero')
    if 'icons' in selected:
        icons()
    if 'verify' in selected:
        verify()


if __name__=='__main__':
    main(sys.argv[1:])

