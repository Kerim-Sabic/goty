"""Pack direct Cycles passes into flat and adaptive PNGs, with unscaled launcher proofs."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps
from PIL.PngImagePlugin import PngInfo

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / '.cache/quality/amrudin/launcher'
PROD = ROOT / 'assets/identity'
KEYS = ('pip','keep','compass')
SIZE = 1024
FILTER = Image.Resampling.LANCZOS


def envelope(alpha, fixed=None):
    # Fit the smallest enclosing circle, using the two extreme pixels of each row.
    rows = np.asarray(alpha)>0
    y = np.flatnonzero(rows.any(axis=1))
    x = np.r_[rows[y].argmax(1),alpha.width-1-rows[y,::-1].argmax(1)]+.5
    z = np.r_[y,y]+.5
    if fixed:
        u,v=fixed
        return np.max((x-u)**2+(z-v)**2)**.5,u,v
    cx,cy = (x.min()+x.max())/2,(z.min()+z.max())/2
    step = alpha.width/8
    for _ in range(15):
        radius,cx,cy = min((np.max((x-u)**2+(z-v)**2)**.5,u,v)
                           for u in (cx-step,cx,cx+step) for v in (cy-step,cy,cy+step))
        step /= 2
    return radius,cx,cy


def fit(im, scale, center):
    w = round(im.width*scale)
    layer = im.resize((w,w),FILTER)
    plane = Image.new(im.mode,(SIZE,SIZE))
    plane.paste(layer,tuple(round(SIZE/2-c*w/im.width) for c in center))
    return plane


def pack(key):
    base = OUT / key
    figure = Image.open(base/'subject.png').convert('RGBA')
    stencil = Image.open(base/'matte.png')
    mask = ImageChops.multiply(stencil.getchannel('A'),ImageOps.invert(stencil.getchannel('G')))
    sky = Image.open(base/'sky.png').convert('RGB').resize((SIZE,SIZE),FILTER)
    alpha = figure.getchannel('A')
    l,t,r,b = alpha.getbbox()
    if min(l,t,figure.width-r,figure.height-b)<4:
        raise ValueError(f'{key} hits frame')
    focus = {'compass':(.5,.483),'pip':(.503,.454)}
    fixed = tuple(t*figure.width for t in focus[key]) if key in focus else None
    radius,cx,cy = envelope(ImageChops.lighter(alpha,mask),fixed)
    scale = (SIZE*33/108-4)/radius
    fg = fit(figure,scale,(cx,cy))
    mono = Image.new('RGBA',sky.size,'white')
    mono.putalpha(fit(mask,scale,(cx,cy)))
    # The flat icon has its own optical fit. Guard the ears against the corner mask.
    size = dict(pip=.896,keep=.920,compass=.921)[key]
    hero = fit(figure,SIZE*size/max(r-l,b-t),((r+l)/2,(b+t)/2))
    ios = Image.alpha_composite(sky.convert('RGBA'),hero).convert('RGB')
    for name,im in [('ios',ios),('foreground',fg),('background',sky),('monochrome',mono)]:
        im.save(base/(name+'.png'))
    if key=='pip':
        splash=fit(figure,SIZE*.51/max(r-l,b-t),((r+l)/2,(b+t)/2))
        splash.save(base/'splash.png')
        ios.resize((64,64),FILTER).save(base/'favicon.png')
        info=PngInfo()
        info.add(b'sRGB',bytes([0]))
        play=ios.resize((512,512),FILTER).convert('RGBA')
        play.save(base/'play.png',pnginfo=info)
        proof=Image.new('RGB',(640,224),'#101A2B')
        logo=splash.resize((196,196),FILTER)
        proof.paste(logo,(14,14),logo)
        proof.paste(thumb(play,180,'soft',False),(244,22),thumb(play,180,'soft',False))
        for x,n in [(462,64),(544,32),(600,16)]:
            proof.paste(ios.resize((n,n),FILTER),(x,112-n//2))
        proof.save(OUT/'selected.png')
    print(key,fg.getchannel('A').getbbox())


def actual_icons(key):
    if key=='current':
        flat = Image.open(PROD/'app-icon.png')
        fg = Image.open(PROD/'adaptive.png').convert('RGBA')
        bg = Image.new('RGBA',fg.size,'#1369C4')
        mono = None
    else:
        flat,fg,bg,mono = [Image.open(OUT/key/(f+'.png')) for f in
                           ('ios','foreground','background','monochrome')]
    return flat,Image.alpha_composite(bg.convert('RGBA'),fg),mono


def thumb(im, size, shape, adaptive):
    if adaptive:
        # Crop the 72 dp viewport. The 18 dp on each side is for launcher effects.
        delta = im.width/6
        im = im.resize((size,size),FILTER,box=(delta,delta,5*delta,5*delta))
    else:
        im=im.resize((size,size),FILTER)
    if shape=='square':
        return im
    k=8*size
    x,y = np.ogrid[-1+1/k:1:2/k,-1+1/k:1:2/k]
    p = {'circle':2,'soft':5,'squircle':4}[shape]
    mask = Image.fromarray(((x**p+y**p)<=1).astype('uint8')*255)
    im.putalpha(mask.resize((size,size),FILTER))
    return im


def sheet():
    canvas=Image.new('RGB',(1056,920),'#0E1930')
    draw=ImageDraw.Draw(canvas)
    def title(x,y,text,sz,col):
        draw.text((x,y),text,fill=col,font=ImageFont.truetype('arialbd.ttf',sz),anchor='mm')
    title(528,28,'WITLANDS    /    Launcher studies',22,'white')
    for row,theme in enumerate([('#E9EFF9','#132340','#FFE1CE','#693F22'),
                                ('#101932','#F8FBFF','#223D49','#B4EAFB')]):
        face,ink,base,tint=theme
        y=55+row*432
        draw.rectangle((0,y,1056,y+431),fill=face)
        for x,label in [(220,'Master'),(383,'60'),(468,'40'),(536,'29'),(590,'16'),
                        (690,'Round'),(793,'Squircle'),(887,'24'),(984,'Tint')]:
            title(x,y+19,label,14,ink)
        for index,(key,label) in enumerate(zip(('current',*KEYS),('Current','Pip','Skykeep','Compass'))):
            mid=y+82+index*97
            title(72,mid,label,17,ink)
            flat,adaptive,mono=actual_icons(key)
            def place(im,x,n,shape='soft',masked=False):
                crop=thumb(im,n,shape,masked)
                canvas.paste(crop,(x-n//2,mid-n//2),crop if 'A' in crop.getbands() else None)
            place(flat,220,88,'square')
            for x,n in [(383,60),(468,40),(536,29),(590,16)]:
                place(flat,x,n)
            place(adaptive,690,48,'circle',True)
            place(adaptive,793,48,'squircle',True)
            place(adaptive,887,24,'circle',True)
            if mono is None:
                title(984,mid,'None',13,ink)
            else:
                plate=Image.new('RGB',mono.size,base)
                plate.paste(tint,(0,0,*mono.size),mono.getchannel('A'))
                place(plate,984,48,'circle',True)
    canvas.save(OUT/'comparison.png')
    strip=Image.new('RGB',(1280,320))
    for i,key in enumerate(('current',*KEYS)):
        strip.paste(actual_icons(key)[0].resize((320,320),FILTER),(i*320,0))
    strip.save(OUT/'masters.png')


if __name__=='__main__':
    for key in KEYS:
        pack(key)
    sheet()
