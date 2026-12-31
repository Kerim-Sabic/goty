"""Pack Cycles passes without shifting their orthographic origins."""
from pathlib import Path
from PIL import Image, ImageChops

root=Path(__file__).resolve().parents[2]
work=root/'.cache/quality/amrudin'
out=root/'assets/crossing'
out.mkdir(parents=True,exist_ok=True)
styles=('cedar','jade','lantern')
def read(name):
    return Image.open(work/(name+'.png')).convert('RGBA')
def save(name,im,q=92):
    im.save(out/(name+'.webp'),quality=q,method=5)
def sheet(images,cols):
    w,h=images[0].size
    assert len(images)%cols==0 and all(i.size==(w,h) for i in images)
    result=Image.new('RGBA',(cols*w,len(images)//cols*h))
    for i,im in enumerate(images):
        result.paste(im,(i%cols*w,i//cols*h))
    return result

def feather(im,radius,shadow=False):
    w,h=im.size
    def edge(d):
        t=max(0,min(1,(d-1)/radius))
        return round(255*t*t*(3-2*t))
    mask=Image.new('L',(w,h))
    mask.putdata([edge(min(x,w-1-x,y,h-1-y)) for y in range(h) for x in range(w)])
    a=im.getchannel('A')
    if shadow:
        # Keep the contact, feather only the long low-opacity catcher penumbra.
        a=a.point(lambda v:max(0,round((v-9)*255/246)))
        mask=ImageChops.lighter(mask,a.point(lambda v:255 if v>=100 else 0))
    im.putalpha(ImageChops.multiply(a,mask))
    return im

def main():
    parts=('rail','dash','more','tip','posts')
    for name in parts: save(name,read(name),96)
    sprites={}
    for name in ('pip',*styles):
        poses=[read(name+'-%02d'%i) for i in range(12)]
        if name=='pip': poses=[feather(im,33,True) for im in poses]
        assert all(0<x<r<im.width and 0<y<b<im.height for im in poses for x,y,r,b in [im.getbbox()])
        save(name,sheet(poses,4))
        sprites[name]=poses
    backgrounds={}
    for env in ('canal','dusk'):
        base=read(env)
        assert base.size==(1500,1020)
        save(env,base)
        water=[feather(read(env+'-water'+str(i)),25) for i in (1,2,3)]
        save(env+'-water',sheet(water,1),88)
        backgrounds[env]=(base,water)
    def scene(kind,p,rail=False,miniature=False):
        base,water=backgrounds['dusk' if kind=='lantern' else 'canal']
        if miniature:
            im=read('mini-'+('dusk' if kind=='lantern' else 'canal')+str(p))
        else:
            im=base.copy()
        scale=im.width/10
        def layer(asset,x,y,w,h):
            item=asset if isinstance(asset,Image.Image) else read(asset)
            im.alpha_composite(item.resize((round(w*scale),round(h*scale)),Image.Resampling.LANCZOS),(round(x*scale),round((y+(.08 if miniature else 0))*scale)))
        if p and not miniature: layer(water[p-1],1.5,2.18,7,2.8)
        for k in range(p): layer(sprites[kind][11],1.30+2*k,.45,3,3.5)
        layer(sprites['pip'][0],7.65 if p==3 else .05,1.59,2.30,1.90)
        layer('posts',1.70,2.304,6.6,1.4)
        if rail: layer('rail',2,4.48,2.4,.56)
        return im
    mini=[scene(kind,p,miniature=True).resize((300,204),Image.Resampling.LANCZOS) for kind in styles for p in range(4)]
    for image in mini:
        l,t,r,b=image.getchannel('A').point(lambda v:255 if v>=64 else 0).getbbox()
        assert 0<l<r<300 and 0<t<b<204,(l,t,r,b)
    save('mini',sheet(mini,4),95)
    sheet(mini,4).save(work/'map.png')
    sheet([scene(kind,p,True).resize((390,265),Image.Resampling.LANCZOS) for kind in styles for p in (0,3)],2).save(work/'gate.png')
    scene('cedar',0,True).save(work/'opening.png')
    paths=[out/(name+'.webp') for name in (*parts,*sprites,'canal','canal-water','dusk','dusk-water','mini')]
    print('PASS',len(paths),'WebP',sum(p.stat().st_size for p in paths),'bytes')
def sky_plates():
    images={name:read('sky/sunwash-'+name) for name in ('canal','dusk')}
    for im in images.values():
        assert im.size==(1500,1020) and im.getchannel('A').getextrema()==(255,255)
    for name,im in images.items():
        save(name,im)
        print(name,(out/(name+'.webp')).stat().st_size,'bytes')

if __name__=='__main__':
    import sys
    if sys.argv[1:]==['sky']: sky_plates()
    elif len(sys.argv)==1: main()
    else: raise SystemExit('usage: pack.py [sky]')
