"""Encode native 24p selects and validate frame order. Run from the project root."""
from pathlib import Path
import argparse
import math
import statistics
import json
from subprocess import check_output, Popen, PIPE, run
from PIL import Image, ImageFont, ImageDraw, ImageChops, ImageStat

base=Path('.cache/quality/mesa/film').resolve()
def take(name):
    d=(base/name).resolve()
    assert d.parent==base
    return d

parser=argparse.ArgumentParser()
parser.add_argument('primary')
parser.add_argument('results')
parser.add_argument('--other')
parser.add_argument('--arms',nargs=2,metavar=('A','B'))
parser.add_argument('--master',nargs='*',default=[])
args=parser.parse_args()
principal=take(args.primary)
other=take(args.other) if args.other else None
pickup=other if other and (other/'W450.png').is_file() else None
arms=dict(zip([principal,other],map(take,args.arms))) if args.arms else {}
out=take(args.results)
out.mkdir()
report={}
font=ImageFont.truetype('assets/fonts/Onest.ttf',15)
bold=ImageFont.truetype('assets/fonts/Black.ttf',22)
a=range(48,120)
b=range(382,528)
def read(folder,g):
    data=[json.loads(line) for line in (folder/'poses.jsonl').read_text().splitlines()]
    data=[r for r in data if r['g']==g]
    poses={r['f']:r for r in data}
    if pickup and folder==principal:
        retakes=read(pickup,g)
        poses.update({f:retakes[f] for f in range(450,455)})
    if folder in arms:
        replacement=read(arms[folder],g)
        poses.update({f:replacement[f] for f in range(70,94)})
    return poses

def tracking():
    wide=read(principal,'W')
    tall=read(principal,'V')
    assert list(wide)==list(a)+list(b)==list(tall)
    fixed=[]
    for f,p in wide.items():
        assert p['feet']==tall[f]['feet']
        assert p['low']>-.0003
        feet=p['feet']
        start=wide[48 if f<120 else 382]['feet']
        for i,foot in enumerate(feet):
            if i==0 and f<120: continue
            fixed.append(math.dist(foot,start[i])*1000)
        if f<120:
            assert p['tip']<=0
    lift=[f for f in a if wide[f]['feet'][0][2]>.00001]
    assert max(fixed)<.01 and max(lift)<100
    # Interpolate the lower edge at half a frame using the exact ballistic arc.
    hit=[(x+y)*.5 for x,y in zip(wide[453]['drop'],wide[454]['drop'])]
    hit[2]+=4.905*(.5/24)**2-.024
    assert math.dist(hit,[2.95,-2.78,-.72])<.00001
    assert math.dist(hit[:2],[2.69,-2.73])>.229+.022
    stats=dict(openingSupportMm=max(fixed),
               reachMm=1000*(wide[81]['feet'][0][0]-wide[48]['feet'][0][0]),
               maxHeightMm=max(wide[f]['feet'][0][2] for f in a)*1000,
               reachGapMm=-max(wide[f]['tip'] for f in a)*1000,
               unload=min(lift),replant=max(lift)+1,
               beadHit=hit, padMarginMm=(math.dist(hit[:2],[2.69,-2.73])-.229-.022)*1000,
               droplet={f:wide[f]['drop'] for f in range(448,455)})
    report['tracking']=stats
    print(stats)

def frame(folder,g,i):
    if folder==principal and pickup and 450<=i<=454:
        folder=pickup
    if folder==other and 100<=i<120:
        folder=principal
    if folder in arms and 70<=i<94:
        folder=arms[folder]
    return folder/f'{g}{i:03}.png'

def shot(g,tag,indices,folder):
    path=out/f'{tag}-{g}.mp4'
    originals=[frame(other if tag=='02C' and i<66 else folder,g,i) for i in indices]
    size=Image.open(originals[0]).size
    with Popen(['ffmpeg','-v','error','-n','-threads','2','-framerate','24','-f','image2pipe',
          '-c:v','png','-i','pipe:0','-an','-filter_threads','1','-vf','scale=out_color_matrix=bt709,format=yuv420p',
          '-c:v','libx264','-threads','2','-crf','14','-colorspace','bt709','-color_primaries','bt709',
          '-color_trc','bt709','-movflags','+faststart',str(path)],stdin=PIPE) as child:
        for png in originals:
            child.stdin.write(png.read_bytes())
        child.stdin.close()
        if child.wait(): raise RuntimeError(path)
    streams=json.loads(check_output(['ffprobe','-v','error','-threads','2','-count_frames',
        '-show_streams','-of','json',str(path)]))['streams']
    assert len(streams)==1
    st=streams[0]
    assert st['codec_name']=='h264' and st['avg_frame_rate']=='24/1'
    assert int(st['nb_read_frames'])==len(originals)
    assert (st['width'],st['height'])==size and abs(float(st['duration'])-len(indices)/24)<.001
    err=[]
    change={}
    last=None
    with Popen(['ffmpeg','-v','error','-threads','2','-i',str(path),'-filter_threads','1',
                '-pix_fmt','rgb24','-threads','1','-f','rawvideo','-'],stdout=PIPE) as decoder:
        for f,png in zip(indices,originals):
            pix=decoder.stdout.read(size[0]*size[1]*3)
            decoded=Image.frombytes('RGB',size,pix)
            with Image.open(png) as src:
                assert src.size==size
                err.append(statistics.mean(ImageStat.Stat(ImageChops.difference(src.convert('RGB'),decoded)).mean))
            if last is not None:
                change[f]=statistics.mean(ImageStat.Stat(ImageChops.difference(last,decoded)).mean)
            last=decoded
        assert decoder.stdout.read(1)==b'' and decoder.wait()==0
    assert max(err)<8
    report[path.name]=dict(size=size,count=len(err),seconds=st['duration'],maxError=max(err),
        largestChanges=sorted(change.items(),key=lambda x:-x[1])[:6], identical=[f for f,c in change.items() if not c])
    print(path.name,report[path.name])

def sheet(g,name,title,panels,cols,cell=None):
    # A row is always a single camera at native aspect. Labels live in the gutter.
    w,h=cell or Image.open(frame(panels[0][0],g,panels[0][1])).size
    rows=math.ceil(len(panels)/cols)
    result=Image.new('RGB',(12+cols*(w+10),66+rows*(h+36)),'#09182D')
    d=ImageDraw.Draw(result)
    d.text((15,13),title,font=bold,fill='#FCECD5')
    for j,(folder,f,note) in enumerate(panels):
        x,y=12+j%cols*(w+10),56+j//cols*(h+36)
        with Image.open(frame(folder,g,f)) as im:
            assert im.width*h==im.height*w
            if im.size!=(w,h):
                assert im.width>=w
                im=im.resize((w,h),Image.Resampling.LANCZOS)
            result.paste(im,(x,y))
        d.text((x+1,y+h+4),f'{f:03d}    {note}',font=font,fill='#FFCE78')
    result.save(out/f'{name}-{g}.jpg',quality=94,subsampling=0)

def estimate():
    # Warm native stills, grouped by number of physical pixels. Use one sample
    # per tested gate/pose for the range. Do not assume 4x scaling or final SPP.
    tiers={}
    entries={}
    for master in args.master:
        folder=take(master)
        for g in 'WV':
            for f,row in read(folder,g).items():
                with Image.open(frame(folder,g,f)) as im:
                    assert max(im.size)==row['unit']*16 and min(im.size)==row['unit']*9
                    tiers.setdefault(max(im.size),[]).append(row['seconds'])
                    entries[(max(im.size),g,f)]=folder
                    report.setdefault('masters',[]).append(dict(take=master,frame=f,gate=g,
                        size=im.size,seconds=row['seconds'],samples=row['samples']))
                    im.verify()
    print(report.get('masters',[]))
    for g in 'WV':
        if all((1920,g,f) in entries for f in (81,405,461)):
            panels=[(entries[1920,g,f],f,n) for f,n in [(81,'Edge'),(405,'Look'),(461,'Ripple')]]
            size=(640,360) if g=='W' else (360,640)
            sheet(g,'stills','Dawn    /    Native master trials     •     '+g,panels,3,size)
    for pixels,measurements in tiers.items():
        stats=[min(measurements),statistics.mean(measurements),max(measurements)]
        report['cost-'+str(pixels)]={'secondsLowMeanHigh':stats,
            'hoursOneGate':[x*218/3600 for x in stats],
            'hoursBothSerial':[x*436/3600 for x in stats]}
        print(pixels,report['cost-'+str(pixels)])

def endmark(g):
    im=Image.open(frame(principal,g,527)).convert('RGB')
    pixels=[(x,y) for y in range(im.height) for x in range(im.width)
            if im.getpixel((x,y))[0]>226 and im.getpixel((x,y))[1]>176]
    centre=[statistics.mean(p[i] for p in pixels)/im.size[i] for i in range(2)]
    diameter=2*math.sqrt(len(pixels)/math.pi)/im.width
    report[g+'-clock']=dict(centre=centre,equivalentDiameterByWidth=diameter)

def contact_compare(g):
    if not pickup: return
    w,h=Image.open(frame(principal,g,454)).size
    canvas=Image.new('RGB',(5*(w+8)+8,2*(h+35)+8),'#09182D')
    for i,t in enumerate((principal,pickup)):
        for j in range(5):
            f=450+j
            xy=(8+j*(w+8),8+i*(h+35))
            with Image.open(t/f'{g}{f}.png') as im:
                canvas.paste(im,xy)
            ImageDraw.Draw(canvas).text((xy[0]+2,xy[1]+h+3),f'{t.name}   /   {f}',font=font,fill='#FFCE78')
    canvas.save(out/f'drop-{g}.jpg',quality=95,subsampling=0)

tracking()
for gate in 'WV':
    contact_compare(gate)
    endmark(gate)
    shot(gate,'02',a,principal)
    shot(gate,'07',b,principal)
    pairs=[(48,'Open'),(58,'Find'),(67,'Lean'),(74,'Lift'),(81,'Reach'),(90,'Return'),
           (94,'Contact'),(119,'Measure'),(382,'Match'),(400,'Pride'),(413,'Glance'),(430,'Follow'),
           (431,'Dew'),(449,'Release'),(454,'Contact'),(461,'Ripple'),(478,'Open'),(496,'Drift'),
           (510,'Round'),(527,'Match')]
    sheet(gate,'keys','B01    /    The missing step     •     02 + 07     /     '+gate,
          [(principal,i,n) for i,n in pairs],4 if gate=='W' else 5)
    if other:
        if arms:
            sheet(gate,'reach','Arm study    /    Shoulder and level paw',
                  [(arms[t],f,n) for t,n in [(principal,'Profile'),(other,'Front')]
                   for f in [71,76,81,86,91]],5)
        shot(gate,'02B',a,other)
        shot(gate,'02C',a,principal)
        sheet(gate,'eyeline','C    /    Turn on the eyes',
              [(other if f<66 else principal,f,'') for f in range(62,70)],4)
        panels=[(folder,i,label) for folder,label in [(principal,'Profile'),(other,'Front')] for i in [48,60,74,81,94]]
        sheet(gate,'opening','Opening    /    Camera A and B     •     '+gate,panels,5)
    sheet(gate,'contact','Paw    /    Droplet    /    Two contacts',
          [(principal,i,'') for i in [78,81,86,90,92,93,94,95,448,449,450,451,452,453,454,455]],4)
estimate()
(out/'report.json').write_text(json.dumps(report,indent=2))
