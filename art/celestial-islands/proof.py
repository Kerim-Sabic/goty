"""Build the four runtime files, then test playback from the saved WebPs."""
import argparse
from pathlib import Path
import sys
from PIL import Image,ImageChops

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'art/realm'))
from pack import grid,rgba,webp,LANCZOS

ART=ROOT/'assets/celestial'
WORK=ROOT/'.cache/models/celestial-islands'
COUNT=16
STEP=100
SIDE=384
LIGHT='#EEF3FA'
DARK='#111835'

def change(a,b):
    """Mean absolute byte difference in premultiplied RGBA, scale 0 to 255."""
    h=ImageChops.difference(a.convert('RGBa'),b.convert('RGBa')).histogram()
    return sum((j%256)*v for j,v in enumerate(h))/(4*a.width*a.height)

def padding(f):
    left,top,right,bottom=f.getbbox()
    return min(left,top,f.width-right,f.height-bottom)

def export(name):
    raw=[rgba(WORK/f'{name}-pose-{i:02}.png') for i in range(COUNT+1)]
    assert all(im.size==(SIDE,SIDE) for im in raw)
    # Pose 16 is a new Blender render at 2pi, solely to test continuity.
    seam=change(raw[0],raw[-1])
    differences=ImageChops.difference(raw[0].convert('RGBa'),raw[-1].convert('RGBa'))
    error=max(hi for _,hi in differences.getextrema())
    print(name,'render at 2pi vs 0',round(seam,6),'max',error)
    assert seam<.005 and error<=2 and not differences.getchannel('a').getbbox()
    still=rgba(WORK/f'{name}-still.png')
    webp(still,ART/f'{name}.webp',quality=95)
    webp(grid(raw[:-1],4,SIDE),ART/f'{name}-loop.webp',quality=93)

def verify(name):
    still=rgba(ART/f'{name}.webp')
    atlas=rgba(ART/f'{name}-loop.webp')
    assert still.size==(768,768) and atlas.size==(1536,1536)
    assert padding(still)>=10
    frames=[]
    for i in range(COUNT):
        x,y=i%4*SIDE,i//4*SIDE
        frame=atlas.crop((x,y,x+SIDE,y+SIDE))
        assert frame.getchannel('A').getextrema()==(0,255)
        assert padding(frame)>=6,(i,padding(frame))
        # Both front corners and the top center belong to the island.
        for u,v in ((.5,.6),(.069,.718),(.931,.718),(.5,.879)):
            assert frame.getpixel((round(SIDE*u),round(SIDE*v)))[3]>=248,(i,u,v)
        frames.append(frame)
    assert len({f.tobytes() for f in frames})==COUNT
    deltas=[change(a,b) for a,b in zip(frames,frames[1:]+frames[:1])]
    assert min(deltas)>0 and deltas[-1]<1.3*max(deltas[:-1])
    reduced=still.resize((SIDE,SIDE),LANCZOS)
    error=change(reduced,frames[0])
    assert error<4
    print('PASS',name,'16 distinct frames, padding',min(map(padding,frames)),
          'px, step range %.3f..%.3f, 15->0 %.3f, still vs 0 %.3f'%
          (min(deltas[:-1]),max(deltas[:-1]),deltas[-1],error))
    grid(frames,4,212,DARK if name=='sun' else LIGHT).convert('RGB').save(WORK/f'{name}-frames.png')
    return still,frames

def board(pairs):
    # Same pitch and draw order as the live map. The skins replace only the
    # center artwork. They have no independent vertical offset or hit region.
    realm=ROOT/'assets/realm/atlas'
    result=Image.new('RGB',(840,540))
    for world,bg in enumerate((LIGHT,DARK)):
        atlas=rgba(realm/f'256-{6+world}.webp')
        for capital,(_,poses) in enumerate(pairs):
            panel=Image.new('RGBA',(420,270),bg)
            for row in range(5):
                for col in range(3+row%2):
                    frame=(row*3+col+world)%8
                    x,y=frame%4*256,frame//4*256
                    cell=atlas.crop((x,y,x+256,y+256))
                    if row==2 and col==1:
                        cell=poses[0]
                    pos=(round(160+(col-1-.5*(row%2))*89),round(85+(row-2)*41.4))
                    panel.alpha_composite(cell.resize((100,100),LANCZOS),pos)
            result.paste(panel,(capital*420,world*270))
    result.save(WORK/'board.png')

def combine(pairs):
    # Compare large stills and all quarter turns at 100 px against both wells.
    result=Image.new('RGB',(1000,700))
    for j,(still,frames) in enumerate(pairs):
        result.paste(grid([still],1,500,DARK if j==0 else LIGHT),(500*j,0))
        for k,color in enumerate((LIGHT,DARK)):
            result.paste(grid([still,*frames[::4]],5,100,color),(500*j,500+100*k))
    result.save(WORK/'capitals.png')
    # Include the seam at normal scale and the actual reduced-motion pose.
    seam=Image.new('RGB',(1100,440))
    for i,(still,frames) in enumerate(pairs):
        seam.paste(grid([frames[j] for j in (14,15,0,1)]+[still],5,220,DARK),(0,i*220))
    seam.save(WORK/'wrap.png')
    # Lossless preview keeps the decoded 100 ms poses at their exact cadence.
    preview=[]
    for i in range(COUNT):
        f=[pair[1][i] for pair in pairs]
        im=Image.new('RGB',(600,400),LIGHT)
        im.paste(grid(f,2,300,DARK))
        im.paste(grid(f,2,100,LIGHT),(200,300))
        preview.append(im)
    path=WORK/'playback.webp'
    preview[0].save(path,save_all=True,append_images=preview[1:],format='WEBP',
                    duration=STEP,loop=0,lossless=True,method=4)
    with Image.open(path) as check:
        assert check.n_frames==COUNT and check.info['loop']==0
        for i,original in enumerate(preview):
            check.seek(i)
            decoded=check.convert('RGB')
            assert check.info['duration']==STEP and check.info['timestamp']==i*STEP
            assert ImageChops.difference(original,decoded).getbbox() is None
    print('PASS playback',COUNT,'frames at',STEP,'ms, wrap at',STEP*COUNT,'ms')

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--pack',action='store_true')
    args=p.parse_args()
    WORK.mkdir(parents=True,exist_ok=True)
    pairs=[]
    for name in ('sun','moon'):
        if args.pack:
            export(name)
        pairs.append(verify(name))
    combine(pairs)
    board(pairs)
    paths=[ART/f'{n}{s}.webp' for n in ('sun','moon') for s in ('','-loop')]
    for file in paths:
        print(file.name,file.stat().st_size,'bytes')
    print('PASS 4 WebPs',sum(f.stat().st_size for f in paths),'bytes')

if __name__=='__main__':
    main()
