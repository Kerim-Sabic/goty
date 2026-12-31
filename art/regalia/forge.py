"""Render original hard-enamel pins on our existing miniature rig, one per season tier."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'realm'))
from sculpt import *

SC=scene_setup(32)
cam=SC.camera
cam.location=(.85,-7,1.25)
cam.rotation_euler=(-Vector(cam.location)).to_track_quat('-Z','Y').to_euler()
cam.data.shift_y=0
cam.data.ortho_scale=2.15
SC.render.resolution_x=SC.render.resolution_y=384
SC.view_settings.exposure=-.23
PAL=[
 ('FF4C52','851340','FFDE69'),('DE3615','38253F','FF883D'),
 ('48D9FF','1340AA','DAFFFF'),('00BEB5','094369','90FBDE'),
 ('FF78AD','AC2155','FFEDD1'),('EF8537','14455A','8BEACB'),
 ('5487E6','10274A','FFF2A3'),('FFB00F','AB341D','FFF8D5')]
G='*FFBC39'
B='*B86E21'
W='FFF8E6'
D='172038'
def plate(c,pts,t=.05,y=0,bevel=.018):
    layers(c,[[(x,d,z) for x,z in pts] for d in (y+t*.5,y-t*.5)],bevel)
def poly(n,r,odd=1,angle=pi/2,x=0,z=0):
    return [(x+cos(angle+i*tau/n)*r*(odd if i%2 else 1),z+sin(angle+i*tau/n)*r*(odd if i%2 else 1)) for i in range(n)]
def frame(pts,c,y=0):
    plate(B,pts,.18,y+.03)
    plate(G,pts,.125,y-.025)
    plate(c,[(x*.89,z*.89) for x,z in pts],.08,y-.086)
def hook(z=.777):
    with place(0,0,z,rx=pi/2):
        ring(G,0,0,0,.118,.047)
    rod(B,(0,0,z-.12),(0,0,z-.29),.077)
    ball(G,0,0,z-.2,.115)
def jewel(x,y,z,r,c):
    with place(x,y,z,rx=pi/2):
        disc(G,0,0,0,r,.065,r*.9,n=8,edge=.012)
        disc('='+c,0,0,.054,r*.75,.063,r*.44,n=8,edge=.005,a=pi/8)
def pennant(i,c,d,h):
    hook()
    rod(G,(-.65,0,.5),(.65,0,.5),.05)
    cut=[0,.23,.06,.28,-.048,.13,.32,.04][i]
    frame([(0,-.84+2*cut),(.52,-.51-cut),(.52,.49),(-.52,.49),(-.52,-.51-cut)],c)
    for s in (-1,1):
        ball(G,s*.662,0,.5,.102)
        box(G,s*.428,-.13,-.475,.039,.05,.94)
        box(d,s*.33,-.09,.36,.115,.22,.213,.028)
    n=[8,6,12,10,10,16,8,14][i]
    plate(G,poly(n,.389,.57,pi/2,0,-.043),.055,-.142)
    jewel(0,-.178,-.043,.177,d)
    ball(h,0,-.298,-.025,.055)
def keep(i,c,d,h):
    hook(.835)
    with place(0,0,0,rz=-.225):
        disc(B,0,0,-.734,.646,.144,.588,n=12,edge=.032)
        disc(G,0,0,-.637,.627,.075,n=12,edge=.025)
        disc(h,0,0,-.585,.48,.689,.381,n=12,edge=.026)
        for z in (-.514,-.082,.04):
            disc(G,0,0,z,.502 if z<-.1 else .442,.065,n=12,edge=.02)
        disc(c,0,0,.075,.631,.522,.126,n=[6,8,10,16][i%4],edge=.024)
        ring(G,0,0,.091,.598,.045)
        for x in [-.22,.22]:
            box(d,x,-.388,-.353,.104,.113,.184,.035)
            ball(G,x,-.45,-.123,.044)
        box(d,0,-.445,-.575,.22,.1,.245,.025)
        ball(d,0,-.448,-.332,.11,.055,.11)
        ball(G,.05,-.51,-.486,.028)
        if i%2:
            for j in range(6):
                with place(rz=j*pi/3):
                    box(c,0,-.413,.003,.135,.182,.254,.022)
        if i in [2,3,6,7]:
            for j in [-1,1]:
                disc(d,j*.523,0,-.57,.156,.55,n=8)
                disc(c,j*.523,0,-.04,.217,.337,.036,n=8,edge=.022)
                ball(G,j*.523,0,.303,.055)
def comet(i,c,d,h):
    hook(.766)
    with place(.151,0,.04,ry=-.18):
        for j,v in enumerate([G,d,c,h,G]):
            pts=[]
            for k in range(12):
                t=k/11
                pts.append((-.09-.85*t+.066*j,.13,-.12-.23*t-.333*t*t-.074*j))
            for k in range(11):
                rod('='+v if v!=G else v,pts[k],pts[k+1],.064-k*.0033,.061-k*.0033)
            ball(v,*pts[-1],.034)
        frame(poly([10,8,12,10,14,8,10,12][i],.691,.556 if i!=1 else .49),c,-.046)
        hookColor=h
        plate(G,poly(8,.303,.58),.04,-.219)
        jewel(0,-.226,0,.137,d)
        for x,z in [(-.795,.135),(.523,-.57),(-.691,.474)]:ball(hookColor,x,0,z,.069)
def friend(i,c,d,h):
    hook()
    for s in [-1,1]:
        if i==5:
            with place(s*.531,.06,.317,rx=pi/2):
                disc(B,0,0,0,.189,.17,n=10,edge=.027)
                ring(G,0,0,.17,.16,.041)
                ball(h,0,0,.17,.102,.102,.04)
                for k in range(8):
                    with place(rz=k*pi/4):box(G,0,.19,.015,.075,.109,.11,.01)
        elif i in [1,6]:
            rod(G,(s*.318,.125,.279),(s*.704,0,.739),.243,.023)
        elif i in [0,4]:
            with place(s*.39,.106,.396,ry=s*.386):
                ball(c,0,0,0,.181,.156,.431)
                ball(h,0,-.124,0,.111,.056,.322)
        elif i in [2,7]:
            ball(d,s*.456,.08,.369,.265,.169,.264)
            ball(h,s*.456,-.06,.369,.166,.068,.154)
        else:
            for j in range(3):
                with place(s*.502,.05,.246-.18*j,ry=s*(.75+.32*j)):
                    ball(c,0,0,0,.128,.123,.369)
    ball(d,0,0,-.31,.501,.391,.452)
    ball(h,0,-.218,-.313,.384,.251,.361)
    ball('='+c,0,-.03,.032,.633,.472,.518,detail=3)
    for s in (-1,1):
        ball(W,s*.14,-.381,-.103,.315,.161,.24)
        ball(D,s*.226,-.532,.024,.079,.06,.102)
        ball('!FFFFFF',s*.225-.019,-.585,.055,.021)
        ball('FF9979',s*.344,-.484,-.119,.063,.028,.041)
        ball(G,s*.234,-.133,-.671,.157,.178,.107)
        ball(c,s*.454,-.22,-.345,.12,.148,.206)
    ball(D,0,-.56,-.098,.068,.041,.049)
    jewel(0,-.483,-.421,.13,c)
    plate(G,poly(8,.146,.48,z=.345),.055,-.456)
def sigil(i,c,d,h):
    hook()
    style=[6,8,12,6,10,16,8,12][i]
    frame(poly(style,.72,[.94,.8,.73,.96,.86,.911,.91,.82][i]),d)
    with place(0,-.14,0,rx=pi/2):
        ring(G,0,0,0,.44,.056)
        disc(c,0,0,0,.409,.057,n=24,edge=.015)
    for j in range(style//2):
        ang=pi/2+j*4*pi/style
        ball(h,cos(ang)*.542,-.139,sin(ang)*.542,.052)
    for s in (-1,1):
        for k in range(3):
            with place(s*(.617-.037*k),-.087,.202-.182*k,ry=s*(.75+.15*k)):
                ball(G,0,0,0,.093,.072,.312-.02*k)
    plate(W,poly(8,.388,.38),.055,-.202)
    jewel(0,-.23,0,.163,c)
dest=ROOT/'assets/regalia'
dest.mkdir(exist_ok=True,parents=True)
ids=list(map(int,sys.argv[sys.argv.index('--')+1:])) if '--' in sys.argv and sys.argv[-1]!='--' else range(1,41)
for key in ids:
    reset()
    i,j=divmod(key-1,5)
    [pennant,keep,comet,friend,sigil][j](i,*PAL[i])
    finish()
    SC.render.filepath=str(dest/f'{key}.webp')
    bpy.ops.render.render(write_still=True)
