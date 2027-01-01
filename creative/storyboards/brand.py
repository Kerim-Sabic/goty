"""Build review sheets from project artwork, calibrated turn views and guest captures.
Run at the project root. All units below are pixels in the review layout.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
import json
import sys

scratch = Path('.cache/quality/mesa/film')
ref = scratch / (sys.argv[1] if len(sys.argv)>1 else 'ref01')
fair = Path(sys.argv[2] if len(sys.argv)>2 else '.cache/quality/amrudin/fair-8700-1798806044412')
model = json.loads((ref/'model.json').read_text())
ink, pale, mint, gold = '#0a182b','#fff1dc','#7de5d5','#ffcb60'

def text(canvas, xy, msg, size, color=pale, face='Onest', anchor='lt'):
    font = ImageFont.truetype('assets/fonts/'+face+'.ttf',size)
    ImageDraw.Draw(canvas).text(xy,msg,font=font,fill=color,anchor=anchor)

def art(name):
    return Image.open('assets/'+name+'.webp').convert('RGBA')

def cell(name,x,y,i):
    a=art(name)
    w,h=a.width//x,a.height//y
    u,v=i%x*w,i//x*h
    return a.crop((u,v,u+w,v+h))

def place(dst,src,box):
    x,y,w,h=box
    a=ImageOps.contain(src,(w,h),Image.Resampling.LANCZOS)
    dst.paste(a,(x+(w-a.width)//2,y+(h-a.height)//2),a)

def sheet(size, name, tag):
    a=Image.new('RGB',size,ink)
    text(a,(30,24),name,36,pale,'Black')
    text(a,(size[0]-30,39),tag,16,mint,anchor='rt')
    return a

def save(a,name):
    target=Path('creative/'+name+'.webp')
    target.parent.mkdir(exist_ok=True)
    a.save(target,quality=85 if 'brand.' in name else 91,method=5)

def plates():
    a=sheet((1080,1212),'Pip   /   The painted original','01    •    300 mm  /  ear datum')
    for i,e in enumerate([None]+model['angles']):
        x,y=24+i%3*348,85+i//3*370
        bg='#334255' if not i else '#203450'
        ImageDraw.Draw(a).rounded_rectangle((x,y,x+336,y+356),14,fill=bg)
        p=Image.open(ref/(e['name']+'.png')).convert('RGBA') if e else art('scale/cat')
        place(a,p,(x+6,y,324,317))
        tag=('Studio fit' if i==1 else 'Fixed gate')+'   /   '+str(e['yaw'])+'°' if i else 'Shipped   /   −30°'
        text(a,(x+18,y+320),tag,19,gold if i<2 else pale)
        text(a,(x+314,y+322),str(i).zfill(2),15,mint,anchor='rt')
    save(a,'characters/pip')
    a=sheet((1320,1114),'Field guide   /   Objects in use','02    •    Original game art    /    relative sizes vary')
    entries=[
        ('Walk   /   02',cell('crossing/pip',4,3,2)),('Land   /   10',cell('canal-life/land',4,4,10)),
        ('Paw   /   07',cell('games/paw-tap',4,4,7)),('Knight',art('first-flight/knight')),
        ('Petalreach   /   03',art('petalreach/3')),('Duet   /   06',cell('petalreach/3-cheer',4,3,6)),
        ('Meridian',art('realm/flight/meridian')),('Petalreach',art('realm/flight/petalreach')),
        ('Survey   /   05',cell('crossing/cedar',4,3,5)),('Vault',art('games/display-vault')),
        ('Drop marker',art('touchdown/pin')),('Chest',art('treasure/closed')),
        ('Castle   /   00',art('realm/0')),('Observatory   /   01',art('realm/1')),
        ('Landing',art('lantern-fair/0')),('Flying koi',art('lantern-fair/5'))]
    for i,(label,obj) in enumerate(entries):
        x,y=24+i%4*320,86+i//4*255
        ImageDraw.Draw(a).rounded_rectangle((x,y,x+308,y+242),12,fill='#203450')
        place(a,obj.crop(obj.getbbox()),(x+10,y+10,288,186))
        text(a,(x+16,y+207),label,18)
    save(a,'art-bible/field-guide')
# The contact boards are offline framing studies. Captures keep their original aspect.
cuts=[(0,'Air over water'),(48,'The missing step'),(120,'Two metres'),
      (200,'Lock at five'),(288,'Third hinge'),(302,'First foot'),
      (382,'Look back'),(528,'Borrow the clock'),(576,'Touchdown'),
      (624,'To Scale'),(672,'One Line'),(720,'Lockpick'),
      (768,'Review the cost'),(867,'A shared light'),(960,'The koi'),
      (1008,'Through the roofs'),(1128,'Beyond the canal'),(1248,'A sign at the landing')]

def canal(which):
    a=art('crossing/canal')
    def at(obj,x,y,w):
        a.alpha_composite(obj.resize((w,round(w*obj.height/obj.width)),Image.Resampling.LANCZOS),(x,y))
    if which>=4:
        for i in range(3):
            at(cell('crossing/cedar',4,3,3 if which==4 and i==2 else 11),195+i*300,68,450)
    at(cell('canal-life/land',4,4,10) if which==6 else cell('crossing/pip',4,3,3),
       1148 if which==6 else 202 if which==5 else 8,239,345)
    at(art('crossing/posts'),255,346,990)
    at(art('crossing/rail'),300,672,360)
    return a

def crop(a,wh,center,span):
    w,h=wh
    k=min(span*a.width/w,a.height/h,a.width/w)
    x=min(max(0,int(a.width*center[0]-w*k/2)),a.width-round(w*k))
    y=min(max(0,int(a.height*center[1]-h*k/2)),a.height-round(h*k))
    return a.crop((x,y,x+round(w*k),y+round(h*k))).resize(wh,Image.Resampling.LANCZOS)

def panel(i,tall):
    w,h=(288,512) if tall else (512,288)
    sky=art('realm/sky/meridian' if 7<=i<=8 else 'realm/sky/petalreach')
    a=crop(sky,(w,h),(.5,.35),1)
    if i in [0,1,4,5,6]:
        center,span={0:((.48,.41),1),1:((.14,.38),.32),4:((.69,.33),.48),
                     5:((.245,.39),.36),6:((.84,.39),.35)}[i]
        if tall and i==0:
            a.alpha_composite(crop(canal(i),(w,h),(.19,.46),.38))
        else:
            q=crop(canal(i),(w,h),center,span*(.67 if tall and i else 1))
            a.alpha_composite(q)
    elif i in [2,3,8,9,10,11,12,13]:
        frames={2:scratch/'gap',3:scratch/'ready',8:'touchdown/aim',9:'launch/tall-07-pip',
                10:'line/390-en-mid',11:'lockpick/en-1-start',12:fair/'060',13:fair/'099'}
        f=frames[i]
        p=Image.open(str(f if isinstance(f,Path) else Path('design-log')/f)+'.png').convert('RGBA')
        if tall:
            place(a,p,(0,0,w,h))
        else:
            # A magnified detail beside the complete input plate for editorial inspection.
            b={2:(.02,.30,.98,.51),3:(.00,.76,1,.977),8:(.06,.204,.94,.56),
               9:(0,.41,1,.73),10:(0,.26,1,.69),11:(0,.106,1,.58),
               12:(.05,.524,.95,.75),13:(.05,.28,.95,.65)}[i]
            a=Image.new('RGBA',(w,h),ink)
            q=p.crop(tuple(round(j*v) for j,v in zip(b,[p.width,p.height]*2)))
            place(a,q,(0,0,366,h))
            place(a,p,(372,0,140,h))
    elif i==7:
        place(a,art('realm/flight/meridian'),(10,4,w-20,h-8))
    elif i in [14,15]:
        obj=art('lantern-fair/5')
        if i==15:
            obj=crop(obj,(w,h),(.54,.26),.58 if not tall else .31)
            a.alpha_composite(obj)
        else:
            place(a,obj,(0,0,w,h))
    else:
        for row in range(3):
            unit=round(w*(.46 if tall else .33)*(1+.17*row))
            for j in range(3):
                place(a,art('realm/'+str([1,8,16,9,0,3,6,4,2][row*3+j])),
                      (int(w*.5+unit*((j-1)*.9-.5+(.35 if row==1 else 0))),
                       int(h*(.13 if tall else -.07)+unit*row*.39),unit,unit))
        if i==17:
            # Typography proportions and joinery proposal, pending physical type test.
            top=int(h*.31)
            bot=int(h*(.66 if tall else .8))
            d=ImageDraw.Draw(a)
            for x in (w*.11,w*.89):
                d.rectangle((x-6,top,x+6,h),fill='#68302b')
            d.rounded_rectangle((9,top,w-9,bot),12,fill='#421e22',outline='#f2ae44',width=4)
            for x in (23,w-23):
                for y in (top+14,bot-14):
                    d.ellipse((x-4,y-4,x+4,y+4),fill=gold)
            size=39 if tall else 74
            for offset,col in [(4,'#a64b14'),(0,gold)]:
                text(a,(w//2,top+43+offset if tall else top+52+offset),'WITLANDS',size,col,'Black','mm')
            lines=['YOUR MIND','BUILDS WORLDS'] if tall else ['YOUR MIND BUILDS WORLDS']
            for n,msg in enumerate(lines):
                text(a,(w//2,top+(96+n*28 if tall else 105)),msg,21,pale,'Black','mm')
    return a.convert('RGB')

def boards(tall):
    w,h,n=(288,512,6) if tall else (512,288,3)
    a=sheet((48+n*(w+12),100+len(cuts)//n*(h+60)),'The missing step   /   B01',
            ('9 × 16' if tall else '16 × 9')+'     •     Layout study     /     24 fps')
    for i,(f,label) in enumerate(cuts):
        x,y=30+i%n*(w+12),84+i//n*(h+60)
        a.paste(panel(i,tall),(x,y))
        text(a,(x,y+h+12),str(i+1).zfill(2),16,gold,'Black')
        text(a,(x+33,y+h+12),label,16,pale)
        text(a,(x+w-1,y+h+12),'f'+str(f),15,mint,anchor='rt')
    save(a,'storyboards/brand.'+('tall' if tall else 'wide'))

if __name__=='__main__':
    plates()
    boards(False)
    boards(True)
