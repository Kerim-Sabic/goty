"""Package native B01 blocking, compare test gates and check frame contacts."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageChops
from math import dist, sin, cos, radians
from subprocess import Popen, PIPE, check_output
import json, sys

base=Path('.cache/quality/mesa/film').resolve()
def take(name):
    p=(base/name).resolve()
    assert p.parent==base and p.is_dir()
    return p
folder=take(sys.argv[1])
insert=take(sys.argv[sys.argv.index('--insert')+1]) if '--insert' in sys.argv else folder
vertical=take(sys.argv[sys.argv.index('--portrait')+1]) if '--portrait' in sys.argv else None
destdir=vertical or folder
def source_path(source,g,f):
    if vertical and source==folder and g=='V' and f<300:
        return vertical/f'{g}{f}.png'
    if source==folder and (f<300 or 357<=f<362):
        source=insert
    return source/f'{g}{f}.png'
fps=24
F=range(288,382)
keys=[288,292,296,297,299,301,303,305,310,318,323,325,332,341,345,350,358,362,369,381]
angles=[66,63,57,49,39,27,14,4,0,3.25,.91,0]
def verify():
    data=json.loads((folder/'motion.json').read_text())
    if insert!=folder:
        other=json.loads((insert/'motion.json').read_text())
        for f in [*range(288,300),*range(357,362)]:
            data[str(f)]=other[str(f)]
    assert all(data[str(f)]['angle']==a for f,a in enumerate(angles,288))
    slip=[]
    height=[]
    edge=[]
    strikes=[]
    for f in range(288,383):
        for i,foot in enumerate(data[str(f)]['feet']):
            x,y,z,toe,down=foot
            if f<302: edge.append(-toe)
            if not down: continue
            height.append(abs(z))
            if f==288:continue
            old=data[str(f-1)]['feet'][i]
            if old[-1]:
                if f!=345: slip.append(dist([x,y],old[:2]))
            elif f<324 or f>=345:
                strikes.append((f,['FR','FL','HR','HL'][i]))
    report={'samples':len(slip),'maxStanceTravelMm':max(slip)*1000,
            'maxGroundErrorMm':max(height)*1000,'minSoleSetbackMm':min(edge)*1000,
            'onCameraShotLandings':strikes,
            'tipHeightMm':[round(5000/3*sin(radians(a)),3) for a in angles]}
    if (insert/'joint.json').exists():
        joint=json.loads((insert/'joint.json').read_text())
        second=json.loads((insert/'motion.json').read_text())
        for f,pose in data.items():
            for a,b in zip(pose['feet'],second[f]['feet']):
                assert dist(a[:4],b[:4])<.0001
        report.update(joint)
        report['toeSetbackMm']=min(-second[str(f)]['toe']*1000 for f in range(288,302))
        report['minLowMm']=min(pose['low']*1000 for pose in second.values())
        assert report['toeSetbackMm']>0 and report['minLowMm']>-.5
        assert joint['maxNoseRadiusM']<=5/3+.00001 and joint['railGapToFixedEndM']>0
    support=[sum(int(p[-1]) for p in frame['feet']) for frame in data.values()]
    report['minSupport']=min(support)
    report['unsupportedFrames']=[int(f) for f,frame in data.items() if not any(p[-1] for p in frame['feet'])]
    print(report)
    (destdir/'check.json').write_text(json.dumps(report,indent=2))
    assert max(slip)<.001 and max(height)<.001 and min(edge)>0 and min(support)>0

font=ImageFont.truetype('assets/fonts/Onest.ttf',16)
def sheet(g,frames,name,takes,cols):
    w,h=Image.open(takes[0]/f'{g}{frames[0]}.png').size
    rows=(len(frames)+cols-1)//cols
    out=Image.new('RGB',((w+8)*cols+8,8+rows*len(takes)*(h+34)),'#0A182B')
    d=ImageDraw.Draw(out)
    for n,source in enumerate(takes):
        for i,f in enumerate(frames):
            path=source/f'{g}{f}.png' if name in ('receiver','plant') else source_path(source,g,f)
            a=Image.open(path).convert('RGB')
            assert a.size==(w,h)
            x=8+(i%cols)*(w+8)
            y=8+((i//cols)*len(takes)+n)*(h+34)
            out.paste(a,(x,y))
            d.text((x+5,y+h+4),f'{path.parent.name}   {g}   /   f{f}',font=font,fill='#FFDA83')
    out.save(destdir/f'{g}-{name}.jpg',quality=94,subsampling=0)

def encode(g):
    size=Image.open(folder/f'{g}288.png').size
    dest=destdir/f'{g}.mp4'
    for f in F:
        a=Image.open(source_path(folder,g,f))
        assert a.size==size
        a.verify()
    with Popen(['ffmpeg','-v','error','-n','-threads','2','-framerate','24','-f','image2pipe',
         '-c:v','png','-i','pipe:0','-frames:v',str(len(F)),'-an','-filter_threads','1',
         '-vf','scale=out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-threads','2',
         '-crf','15','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
         '-movflags','+faststart',str(dest)],stdin=PIPE) as proc:
        for f in F:
            proc.stdin.write(source_path(folder,g,f).read_bytes())
        proc.stdin.close()
        if proc.wait(): raise RuntimeError(dest)
    streams=json.loads(check_output(['ffprobe','-v','error','-threads','2','-count_frames',
        '-show_streams','-of','json',str(dest)]))['streams']
    assert len(streams)==1
    s=streams[0]
    assert s['codec_name']=='h264' and s['r_frame_rate']=='24/1' and int(s['nb_read_frames'])==len(F)
    assert (s['width'],s['height'])==size and abs(float(s['duration'])-len(F)/fps)<.001
    print(g,size,s['duration'],s['nb_read_frames'],dest.stat().st_size)
    # Check every decoded frame against its own native source.
    raw=check_output(['ffmpeg','-v','error','-threads','2','-i',str(dest),'-filter_threads','1',
                      '-pix_fmt','rgb24','-threads','1','-f','rawvideo','-'])
    n=size[0]*size[1]*3
    assert len(raw)==n*len(F)
    diffs=[]
    for i,f in enumerate(F):
        a=Image.frombytes('RGB',size,raw[n*i:n*(i+1)])
        original=Image.open(source_path(folder,g,f)).convert('RGB')
        hist=ImageChops.difference(a,original).histogram()
        diffs.append(sum((j%256)*v for j,v in enumerate(hist))/n)
    print('Worst mean channel error',g,max(diffs))
    assert max(diffs)<10
    (destdir/f'{g}-stream.json').write_text(json.dumps(dict(stream=s,error=diffs),indent=1))

if __name__=='__main__':
    verify()
    if '--check' not in sys.argv:
        for g in 'WV':
            encode(g)
            sheet(g,keys,'poses',[folder],4 if g=='W' else 5)
            if insert!=folder:
                angles=[folder,insert]
                if vertical and g=='V': angles.append(vertical)
                sheet(g,[288,292,294,296,297,299],'receiver',angles,3)
                sheet(g,[357,358,359,360,361],'plant',[folder,insert],5)
            if len(sys.argv)>2 and not sys.argv[2].startswith('--'):
                sheet(g,[288,305,316,323,339,382],'compare',[take(sys.argv[2]),folder],3)
