"""Review a B01 18 pilot in place. Uses Pillow and the camera log, no renderer."""
import sys,json,math,statistics
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root=Path(__file__).resolve().parents[2]
base=(root/'.cache/quality/mesa/film/title').resolve()
take=(base/sys.argv[1]).resolve()
assert take.parent==base and take.is_dir()
log=[json.loads(line) for line in (take/'log.jsonl').read_text().splitlines()]
font=ImageFont.truetype(str(root/'assets/fonts/Black.ttf'),16)
ink='#112137'
def label(im,x,y,title):
    ImageDraw.Draw(im).text((x,y),title,font=font,fill='#FFE3A5')

def load(path,size):
    with Image.open(path) as im:
        assert abs(im.width/im.height-size[0]/size[1])<.01
        return im.convert('RGB').resize(size,Image.Resampling.LANCZOS)

def check(g):
    data=[r for r in log if r['g']==g]
    assert [r['f'] for r in data]==list(range(1248,1440))
    assert max(r['support_error'] for r in data)<.0003
    contact=[r for r in data if 1318<=r['f']<=1336]
    assert max(math.dist(r['key'],r['toe']) for r in contact)<.0003
    assert max(abs(r['gap']) for r in contact)<.0003
    assert all(r['gap'] is None or r['gap']>.0003 for r in data if not 1318<=r['f']<=1336)
    assert max(abs(r['toe'][2]) for r in data if r['f']>=1354)<.0003
    # Smooth sphere silhouette centre. Account for the off-axis perspective.
    width,height=(1920,1080) if g=='W' else (1080,1920)
    ratio=32/55
    r2=.01*ratio**2/(.99+.01*ratio**2)
    centre=[px*(.5+(v-.5)/(1-r2)) for px,v in zip((width,height),data[0]['boss'])]
    assert math.dist(centre,(460,721) if g=='W' else (264,1141))<1
    print(g,'HD boss centre',centre)
    assert abs(contact[0]['key'][2]-contact[5]['key'][2]-.014)<1e-5
    assert all(r['angle']==math.pi for r in data if r['f']<=1323)
    hold=[r for r in data if r['f']>=1348]
    assert all(abs(r['angle'])<1e-6 and r['type']==hold[0]['type'] for r in hold)
    boxes=hold[0]['type']
    assert len(boxes)==(2 if g=='W' else 3)
    assert all(.05<x<X<.95 and .04<y<Y<.95 for x,y,X,Y in boxes)
    assert all(left[3]<right[1] for left,right in zip(boxes,boxes[1:]))
    height=202.5 if g=='W' else 640
    print(g,'pixel heights at width 360',[round((b[3]-b[1])*height,2) for b in boxes],
          'minimum paw / key gap mm',round(min(r['gap'] for r in data if r['gap'] is not None)*1000,3))
    renders=[r for r in data if (take/f"{g}{r['f']}.png").is_file()]
    print(g,len(renders),'rendered. Median seconds',round(statistics.median(r['seconds'] for r in renders),3))
    return renders

phone=Image.new('RGB',(736,672),ink)
cuts=Image.new('RGB',(1160,718),ink)
for g in 'WV':
    frames=check(g)
    w,h=(360,203) if g=='W' else (360,640)
    x=0 if g=='W' else 376
    label(phone,x,4,'18    /    '+g+'   360 px    •    f1439')
    phone.paste(load(take/f'{g}1439.png',(w,h)),(x,30))
    if g=='W':
        for j,f in enumerate((1318,1323)):
            label(phone,0,236+218*j,'Press    /    '+str(f))
            phone.paste(load(take/f'W{f}.png',(360,203)),(0,259+217*j))
    w,h=(384,216) if g=='W' else (216,384)
    cols=3 if g=='W' else 5
    sheet=Image.new('RGB',(cols*(w+6),math.ceil(len(frames)/cols)*(h+32)),ink)
    for i,row in enumerate(frames):
        x,y=i%cols*(w+6),i//cols*(h+32)
        f=row['f']
        label(sheet,x,y+2,str(f))
        sheet.paste(load(take/f'{g}{f}.png',(w,h)),(x,y+26))
    sheet.save(take/f'{g}-proof.png')
    for i,f in enumerate((1247,1248,1439)):
        path=(base.parent/'fair/lock01' if f==1247 else take)/f'{g}{f}.png'
        if not path.exists():
            continue
        x,y=388*i+(384-w)//2,0 if g=='W' else 264
        label(cuts,x,y+4,g+'   /   '+str(f))
        cuts.paste(load(path,(w,h)),(x,y+32))
phone.save(take/'phone.png')
cuts.save(take/'cuts.png')
