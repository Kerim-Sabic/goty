"""Offline QA of the shipped RGBA files. Writes proof images only in the owner's scratch."""
from pathlib import Path
from PIL import Image, ImageChops
import statistics

ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/'assets/first-flight'
CACHE=ROOT/'.cache/amrudin-commerce'
CACHE.mkdir(exist_ok=True,parents=True)
ROLES=('knight','mage','rogue','barbarian')
BACKS=('#EEF3FA','#101A2B')
raw_matches=0
files=[]


def decode(name,n,count=12):
    global raw_matches
    path=ASSETS/(name+'.webp')
    files.append(path)
    sheet=Image.open(path)
    assert sheet.format=='WEBP' and sheet.mode=='RGBA' and not sheet.is_animated
    assert sheet.size==((4*n,3*n) if count==12 else (n,n))
    cells=[]
    edges=[]
    for i in range(count):
        x=n*(i%4)
        y=n*(i//4)
        frame=sheet.crop((x,y,x+n,y+n))
        alpha=frame.getchannel('A')
        assert alpha.getextrema()==(0,255)
        x,y,right,bottom=alpha.getbbox()
        edges.append(min(x,y,n-right,n-bottom))
        if name=='flag':
            assert alpha.getpixel((round(.19*n),round(.93*n)))>200
        if name=='frame':
            assert not alpha.crop((130,130,382,382)).getbbox()
        if name.endswith('-cheer') or name in ROLES:
            assert (bottom-y)>=n*.65 and alpha.histogram()[255]>.1*n*n
        raw=CACHE/'work'/f'{name}-{i}.png'
        if raw.exists():
            assert not ImageChops.difference(alpha,Image.open(raw).getchannel('A')).getbbox()
            raw_matches+=1
        cells.append(frame)
    assert len({im.getchannel('A').tobytes() for im in cells})==count
    assert min(edges)>=2,(name,edges)
    if name=='flag':
        diffs=[sum(ImageChops.difference(im,prev).getchannel('A').tobytes())
               for im,prev in zip(cells,cells[-1:]+cells[:-1])]
        assert diffs[0]<1.6*statistics.median(diffs)
    print(name,'frames',count,'min clearance',min(edges))
    return cells


def place(page,image,box,x,y):
    sprite=image.resize((box,box),Image.Resampling.LANCZOS)
    page.paste(sprite,(x,y),sprite)


idle=[decode(r,512,1)[0] for r in ROLES]
cheers=[decode(r+'-cheer',256) for r in ROLES]
flag=decode('flag',160)
burst=decode('burst',256)
frame=decode('frame',512,1)[0]
assert len({im.getchannel('A').tobytes() for im in idle})==4
phone=Image.new('RGB',(800,660))
tile=Image.open(ROOT/'assets/realm/49.webp')
for j,c in enumerate(BACKS):
    top=j*330
    phone.paste(c,(0,top,800,top+330))
    for i,hero in enumerate(idle):
        place(phone,hero,190,5+i*200,top+3)
        place(phone,hero,90,5+100*i,top+215)
        place(phone,hero,69,416+100*i,top+224)
        place(phone,frame,92,404+100*i,top+213)
phone.save(CACHE/'phone.png')
motions=Image.new('RGB',(1152,576))
for t in range(12):
    for j,frames in enumerate(cheers+[flag,burst]):
        cell=frames[t]
        x,y=96*t,96*j
        motions.paste(BACKS[j%2],(x,y,x+96,y+96))
        place(motions,cell,96,x,y)
motions.save(CACHE/'motion.png')
# Reconstruct one capture, a full 1670 ms Lodge cheer and two flag periods.
replay=[]
for t in range(0,2400,40):
    shot=Image.new('RGB',(800,360),BACKS[1])
    for j,frames in enumerate(cheers):
        place(shot,frames[t*12//1670] if t<1670 else idle[j],184,8+j*200,0)
    place(shot,tile,128,336,210)
    place(shot,flag[(t//100)%12],58,425,212)
    if t<800:
        fx=burst[t*12//800].copy()
        fx.putalpha(fx.getchannel('A').point(lambda a:a*min(1,(1-t/800)*3)))
        place(shot,fx,162,319,184)
    replay.append(shot)
replay[0].save(CACHE/'flight.webp',save_all=True,append_images=replay[1:],loop=0,
               duration=40,quality=92,method=4)
print('PASS',len(files),'files',sum(p.stat().st_size for p in files),'bytes',raw_matches,'exact raw alpha matches')
for path in files:
    print(path)
