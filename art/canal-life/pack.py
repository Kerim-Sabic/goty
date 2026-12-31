"""Pack the new transparent plates without changing the deck registration."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'art/crossing'))
from pack import feather,sheet

OUT=ROOT/'assets/canal-life'
WORK=ROOT/'.cache/quality/amrudin/life'
OUT.mkdir(exist_ok=True,parents=True)
total=memory=0
for key,count,cols in [('fish',48,8),('land',16,4)]:
    cells=[]
    for i in range(count):
        frame=Image.open(WORK/f'{key}-{i:02d}.png').convert('RGBA')
        if key=='land':
            frame=feather(frame,33,True).resize((184,152),Image.Resampling.LANCZOS)
        l,t,r,b=frame.getchannel('A').point(lambda a:255 if a>=10 else 0).getbbox()
        assert min(l,t,frame.width-r,frame.height-b)>=2,(key,i,l,t,r,b)
        cells.append(frame)
    atlas=sheet(cells,cols)
    target=OUT/(key+'.webp')
    atlas.save(target,quality=90,method=6)
    decoded=Image.open(target).convert('RGBA')
    decoded.save(WORK/(key+'.png'))
    assert decoded.size==atlas.size
    assert decoded.getchannel('A').tobytes()==atlas.getchannel('A').tobytes()
    total+=target.stat().st_size
    memory+=atlas.width*atlas.height*4
    print(key,atlas.size,target.stat().st_size)
print(total,'encoded bytes',memory,'decoded RGBA bytes')
