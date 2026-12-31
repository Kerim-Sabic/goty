"""Render Witlands landmarks with Blender. Run from the root or see README.md."""
import argparse
from random import Random
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from sculpt import *

phase = 0.
in_motion = False
rng = Random()
rand = rng.uniform
pick = rng.choice
turf = ['9ADB39','AA80ED','47C578','22CED4','FFC75A','BAE834','F797C1','B3F4FA']
cliffs = [('774039','AF6651','DB8352'),('37265A','58407E','8466AD'),('264954','346763','598978'),
          ('193457','2C5D93','4384AC'),('873732','BA4B30','EF783E'),('644436','9D6342','C9894A'),
          ('59345F','955378','C76D89'),('134490','2776B8','56ABDD')]
LEAVES = [('115950','238353','6ABB27'),('3F2773','6843C0','B261DE'),('005646','019366','27CE76'),
          ('025567','008875','56B647'),('336450','31904C','96C02A'),('237133','6BA933','96D834'),
          ('AE2762','F75488','FF95AF'),('056580','0D9BA7','D9FFFF')]

def base(k):
    deep,mid,bright = cliffs[k]
    # Interrupted edges in the cliff and a continuous polished lip along the top.
    for color,r,z,h,b in [(deep,.965,-.175,.12,.015),(bright,.982,-.125,.053,.01),
                           (shade[k],.992,-.094,.044,.008),(chroma[k],1,-.076,.05,.008),
                           (('=' if k==3 else '~')+turf[k],.998,-.05,.05,.013)]:
        disc(color,0,0,z,r,h,n=6,edge=b,a=pi/2)
    for edge in (1,2,3,4):
        p,q = HEX[edge:edge+2]
        for j in range(8):
            t = (j+.5)/8
            x,y = ((p[a]*(1-t)+q[a]*t) for a in (0,1))
            h = rand(.115,.196)+.125*(1-abs(y))
            with place(x*.88,y*.88,-.10-h,rz=rand(-.18,.18)):
                disc(pick((mid,bright,mid)),0,0,0,.045,h,.11,n=5,edge=.007,a=rand(0,1))
                disc(pick((deep,mid)),0,0,h*.44,.103,h*.55,.083,n=6,edge=.008)
            if j%3==0:
                ball(bright,x*.976,y*.976,-.1,.061,.061,.055,detail=1,smooth=False)
            if j in (2,6):
                ball(deep,x*.76,y*.72,-.14-h,.042,.038,.046,detail=1,smooth=False)

def garden(k,density=68):
    # Groups of petals, stones and grass form a frame around the principal silhouette.
    for _ in range(density):
        a = rand(0,tau)
        r = rand(.52,.817)
        x,y = r*cos(a),r*sin(a)
        if abs(x)<.18 and y<0:
            continue
        size = rand(.012,.037)
        if k == 3:
            ball('90FFFF',x,y,.0005,.04,.009,.002)
        elif k in (4,7):
            ball(pick((CREAM,turf[k],cliffs[k][2])),x,y,0,size*1.6,size,size*.71,detail=1,smooth=False)
        elif rng.random()<.36:
            for j in range(3):
                rod(pick(LEAVES[k][1:]),(x,y,0),(x+.017*(j-1),y+.01,size*rand(1,2)),.009,.003,5)
        else:
            col = pick((CREAM,'FFF9D3','FFD434',shine[k]))
            ball(col,x,y,.018,size*.7,size*.7,size*.75)
            ball(col,x+.024,y+.024,.012,size*.5)

def pine(x,y,s,k=0):
    with place(x,y,0,s,rand(0,1)):
        disc(WOOD,0,0,0,.065,.47,.038,8)
        for i,(z,r,h) in enumerate(((.12,.275,.42),(.34,.233,.405),(.55,.185,.45))):
            disc(LEAVES[k][min(2,i)],0,0,z,r,h,.014,9,.012,i*.2)
            if k==7:
                disc('F4FFFF',0,0,z+.075,r*.865,h-.065,.018,9,.012,i*.2)

def oak(x,y,s,k=0):
    with place(x,y,0,s,rand(0,tau)):
        disc(WOOD,0,0,0,.11,.62,.077,8)
        for j in range(5):
            a = j*tau/5
            px,py = .23*cos(a),.23*sin(a)
            rod(WOOD,(0,0,.24),(px,py,.59),.061,.035)
            ball(LEAVES[k][1 if j%2 else 2],px,py,.57+rand(-.1,.08),.26,.25,.28)
        ball(LEAVES[k][2],0,0,.81,.32,.326,.32)
        for i in range(8):
            a = i*tau/8
            ball(pick(LEAVES[k][1:]),.28*cos(a),.28*sin(a),rand(.54,.89),.125)

def flag(x,y,z,k,s=1):
    with place(x,y,z,s):
        disc(GOLD,0,0,0,.011,.269,.008,8,.002)
        ball(GOLD,0,0,.27,.021)
        pairs = []
        for j in range(13):
            t = j/12
            u,v = (.208-.018*(1-cos(phase)))*t,.06*sin(t*tau-phase)*t
            w = .25+.023*sin(t*tau-phase)*t-.034*t
            pairs.extend(((u,v,w),(u,v,w-.108+.057*t)))
        solid('@'+chroma[k],pairs,[(2*j,2*j+1,2*j+3,2*j+2) for j in range(12)])
        rod(GOLD,(0,0,.242),(0,0,.14),.009)

def trail(positions,width=.17):
    for i,(x,y) in enumerate(positions):
        with place(x,y,.001,rz=rand(-.15,.15)):
            box(pick(('FFE4AC','EFC076','FFE7B6')),0,0,0,width*rand(.86,1.1),.078,.019,.008)

def turret(x,y,z,r,h,k,tip=.29):
    with place(x,y,z):
        disc('B49383',0,0,0,r*1.09,.07,n=12,edge=.011)
        disc('FFF3D8',0,0,.044,r,h-.044,n=12,edge=.009)
        for a in (-1.05,0,1.05):
            with place(rz=a):
                arch(INK,0,-r+.002,h-.18,.047,.109,.015)
                arch('!FFB138',0,-r-.005,h-.166,.022,.065,.009,.003)
        disc('D89F70',0,0,h-.06,r*1.12,.039,n=12)
        disc(GOLD,0,0,h-.03,r*1.18,.032,n=12)
        for i in range(3):
            disc('#'+[shade[k],chroma[k],chroma[k]][i],0,0,h+tip*i/3,
                 r*(1.38-.41*i),tip*.425,max(.012,r*(.82-.40*i)),12,.009)
        ball(GOLD,0,0,h+tip*1.08,.028)

def castle(k):
    for x,y,s in [(-.57,.31,.47),(-.69,-.05,.34),(.68,.29,.43),(.56,.07,.4),(-.53,-.42,.245),(.53,-.43,.235)]:
        pine(x,y,s)
    trail([(0,-.84),(-.026,-.74),(-.035,-.64),(0,-.54)],.20)
    with place(0,.012,0,rz=-.11):
        box('D8B59D',0,.005,.01,.79,.65,.095,.026)
        box(CREAM,0,.025,.074,.685,.55,.29,.017)
        turret(-.26,.21,.05,.135,.42,k,.23)
        turret(.28,.21,.05,.133,.49,k,.24)
        turret(-.038,.08,.277,.203,.327,k,.295)
        flag(-.038,.08,.895,k,.88)
        box('FFF7DC',0,-.283,.035,.47,.16,.34,.014)
        box('D8A984',0,-.283,.32,.48,.181,.04,.006)
        for i in range(-2,3):
            box(CREAM,i*.09,-.31,.35,.054,.10,.078,.006)
        arch(GOLD,0,-.37,.006,.244,.282,.051,.009)
        arch(INK,0,-.397,.006,.189,.254,.022)
        arch(WOOD,0,-.413,.008,.149,.22,.02)
        for x in (-.049,-.016,.016,.049):
            box('AC5132',x,-.426,.018,.027,.009,.17,.002)
        for z in (.061,.151):
            box(GOLD,0,-.434,z,.152,.012,.016,.003)
        for x in (-.308,.308):
            turret(x,-.232,.017,.136,.347,k,.215)
    for sign in (-1,1):
        for i in range(5):
            ball(pick(('479425','71B22F','A1DD39')),sign*(.29+.078*i),-.44+i*.026,.045,.092,.102,rand(.06,.13))
        oak(sign*.66,-.225,.26)

def render(k,variant,args,frame=None):
    global phase,in_motion
    in_motion = frame is not None
    phase = 0 if frame is None else tau*frame/12
    rng.seed(7118+170*k+variant)
    reset()
    base(k)
    garden(k,68 if not variant else 36)
    if variant:
        from landmarks import additional
        additional(k,variant)
    else:
        scenes[k](k)
    finish()
    stem = str(k+8*variant)
    print('SCENE',stem,'device',sc.cycles.device,'vertices',sum(len(m.vertices) for m in bpy.data.meshes if m.users),flush=True)
    if args.masks or args.masks_only:
        write_matte(sc,CACHE/('mask-'+stem+'.png'))
    if args.masks_only:
        return
    target = CACHE if args.test else OUT
    if frame is not None:
        target = CACHE/'motion'
        target.mkdir(exist_ok=True)
        stem = f'{stem}-{frame}'
        sc.render.resolution_x = sc.render.resolution_y = 256
        sc.render.image_settings.file_format = 'PNG'
    sc.render.filepath = str(target/(stem+('.png' if in_motion else '.webp')))
    bpy.ops.render.render(write_still=True)

def mineral(x,y,z,s,k):
    with place(x,y,z,s,rz=rand(0,tau),ry=rand(-.35,.35)):
        disc(chroma[k],0,0,0,.22,.64,.22,5,.014)
        disc(shine[k],0,0,.64,.224,.355,.012,5,.014)
        disc(shade[k],0,0,0,.30,.32,.22,5,.014)

def rotunda(x,y,z,r,h,k):
    with place(x,y,z):
        disc('C9AFA6',0,0,0,1.08*r,h*.23,1.02*r,16,.014)
        disc(CREAM,0,0,h*.15,r,h*.85,n=24,edge=.013)
        for i in range(12):
            with place(rz=i*tau/12):
                arch(INK,0,-r,h*.31,.27*r,h*.50)
                arch('!FFAA27',0,-r-.012,h*.34,.142*r,h*.36,.009,.003)
        disc('#'+shade[k],0,0,h*.84,r*1.049,h*.19,r*1.14,24,.009)
        ring(GOLD,0,0,h*1.02,1.12*r,.02)
        ball('#'+chroma[k],0,0,h,r*1.08,r*1.08,r*1.13,3)

def observatory(k):
    for i in range(3):
        disc(('7266B5','9E8DDB','E5C5FC')[i],0,.03,.05*i,.60-.055*i,.069,n=10,edge=.014)
    rotunda(-.08,.14,.15,.353,.392,k)
    with place(-.08,.14,.574,rx=.47,ry=.46):
        ring(GOLD,0,0,0,.492,.027)
        ball(GOLD,.49*cos(phase),.49*sin(phase),0,.069)
        ball('!FFEE95',.49*sin(phase),-.49*cos(phase),0,.048)
    disc(GOLD,-.08,.14,.884,.092,.084,.04,12)
    with place(-.08,.14,1.016,rx=pi/2,ry=.15):
        ring(GOLD,0,0,0,.102,.022)
        ball('!FFD241',0,0,0,.059)
    with place(.254,-.026,.739,ry=1.14,rz=-.4):
        disc(GOLD,0,0,0,.113,.336,.146,n=20,edge=.018)
        disc('#'+shade[k],0,0,.092,.118,.144,.145,20)
        disc(GOLD,0,0,.31,.158,.058,n=20)
        disc(INK,0,0,.363,.127,.009,n=20)
        ball('=56D5FF',0,0,.36,.102,.102,.026)
    arch('6A408B',-.08,-.244,.146,.237,.301,.10)
    arch(GOLD,-.08,-.31,.15,.173,.232,.04)
    arch(INK,-.08,-.334,.15,.139,.203)
    for i in range(5):
        box('F3DFFF',-.08,-.367-.093*i,.119-.028*i,.223,.09,.04)
    for sign in (-1,1):
        for i in range(5):
            mineral(sign*(.49+.10*sin(i*.83)),-.52+.2*i,0,rand(.172,.408),k)
        pine(sign*.445,.405,.44,k)
    flag(-.638,-.395,.075,k,1.48)

def mushroom(x,y,s):
    with place(x,y,0,s):
        disc(CREAM,0,0,0,.139,.464,.095,12)
        ball('FD3831',0,0,.435,.413,.413,.316)
        for a in range(5):
            ball('FFFFFF',.266*cos(a*tau/5),.266*sin(a*tau/5),.636,.061)
        ball(CREAM,0,0,.74,.073)

def grove(k):
    trail([(-.04,-.81),(-.10,-.68),(-.10,-.554),(-.06,-.45),(0,-.34)])
    # A living tree with a tiny lamp-lit doorway.
    disc('77341E',0,.075,0,.29,.60,.136,11,.024)
    for j in range(8):
        with place(0,.07,0,rz=j*pi/4):
            if j != 4:
                rod('9B492B',(0,.16,.24),(0,.424,.02),.093,.038,7)
            rod('86381C',(0,.068,.375),(0,.334,.64),.073,.039,7)
            ball(pick(('008864','00B371','11B069')),0,.318,.691,.269,.291,.245)
            ball(pick(('13C87E','3DE287','A4DD44')),0,.408,.768,.158,.157,.147)
            ball('FF7946',0,.57,.68,.046)
    for j in range(5):
        a = j*tau/5
        ball('#'+pick((chroma[k],shine[k],'31CF78')),cos(a)*.158,sin(a)*.158,.867+.023*sin(phase),.255,.254,.233)
    ball('#'+shine[k],0,.055,1.007+.017*sin(phase),.258,.258,.153)
    for j in range(9):
        a = j*tau/9
        ball(GOLD,.296*cos(a),.296*sin(a),1.015+.024*sin(phase+a),.042)
    arch(LIGHTWOOD,0,-.162,.004,.284,.35,.092,.009)
    arch(INK,0,-.218,.01,.211,.278,.043)
    arch('036549',0,-.245,.021,.145,.218,.023)
    ball(GOLD,.047,-.267,.104,.02)
    for sign in (-1,1):
        for i in range(3):
            pine(sign*(.66+.04*i),.21-.213*i,.54-i*.097,k)
        for i in range(3):
            mushroom(sign*(.223+.126*i),-.55+rand(-.032,.032),(.186,.321,.193)[i])
    flag(.411,-.39,.041,k,1.53)

def sail(x,y,s,k):
    with place(x+.039*sin(phase),y,.019+.017*sin(phase*2),s,rz=-.36,ry=.087*sin(phase)):
        box(WOOD,0,0,.005,.62,.22,.142,.03,1.32)
        box(GOLD,0,0,.134,.84,.32,.052,.019)
        disc(WOOD,.034,0,.18,.021,.675,n=8)
        solid(CREAM,[(-.394,0,.238),(.007,-.11,.234),(.002,0,.793)],[(0,1,2)])
        solid('#'+chroma[k],[(.064,0,.228),(.34,-.072,.24),(.068,0,.658)],[(0,1,2)])

def beacon(k):
    for j in range(14):
        a = j*tau/14
        x,y = -.11+.415*cos(a),.121+.396*sin(a)
        ball(pick(('7499B0','617591','9FAEB4')),x,y,.043,.153,.168,rand(.113,.226),detail=1,smooth=False)
    disc('EDCE81',-.091,.136,.013,.498,.134,.46,12,.028)
    disc('9BDC3B',-.092,.141,.115,.462,.066,.436,12,.017)
    with place(-.108,.14,.18):
        for i in range(4):
            disc(CREAM if i%2==0 else '#'+chroma[k],0,0,.008+i*.141,.239-.022*i,.15,.216-.022*i,16,.006)
        arch(WOOD,0,-.216,.003,.119,.164,.043)
        for j in range(2):
            arch(INK,.039,-.20+.039*j,.195+.248*j,.066,.091,.032)
        disc(INK,0,0,.552,.23,.072,.263,20,.009)
        disc('!FFB414',0,0,.625,.145,.185,n=20)
        for j in range(8):
            a = tau*j/8
            disc(INK,.143*cos(a),.143*sin(a),.626,.013,.189,n=8)
            disc(GOLD,.237*cos(a),.237*sin(a),.612,.009,.089,n=8)
        ring(GOLD,0,0,.701,.239,.011)
        disc('#'+shade[k],0,0,.799,.195,.035,n=16)
        disc('#'+chroma[k],0,0,.825,.195,.142,.033,16)
        ball(GOLD,0,0,.986,.027)
    for j in range(8):
        box(LIGHTWOOD,-.27,-.217-j*.065,.043,.205,.059,.036,.004)
    for x in (-.372,-.174):
        for i in range(3):
            disc(WOOD,x,-.325-.195*i,0,.018,.12,n=7)
    flag(-.355,-.52,.096,k,1.13)
    pine(-.408,.277,.404,3)
    pine(.158,.315,.405,3)
    sail(.454,-.316,.603,k)
    for i in range(12):
        a = i*tau/12
        ball('DBFFFF',-.081+.56*cos(a),.094+.527*sin(a),.016,.062,.031,.018)

def palm(x,y,s,k=4):
    with place(x,y,0,s,rz=rand(0,tau)):
        for j in range(6):
            disc('9B5633',.033*j,0,.117*j,.065,.154,.087,8)
        for i in range(9):
            with place(.18,0,.71,rz=i*tau/9,ry=rand(-.42,.24)):
                # Folded fronds catch a warm highlight along their ridge.
                solid(pick(('168444','55B611','98D627')),[(0,0,0),(.256,-.119,.057),
                    (.279,0,.137),(.256,.119,.057),(.508,0,-.117)],
                    [(0,1,2),(0,2,3),(1,4,2),(2,4,3)])
        for i in range(3):
            a = tau*i/3
            ball(WOOD,.178+.096*cos(a),.09*sin(a),.671,.061)

def desert(k):
    for i in range(5):
        w = .998-.145*i
        box('#'+shade[k],0,.133,.142*i,w,w*.852,.123,.015,.911)
        box('#'+('FCAC48' if i%2 else chroma[k]),0,.133,.142*i+.098,w,w*.85,.051,.013)
        box('FFD574',0,.133,.142*i+.128,w,w*.854,.025,.008)
    for i in range(11):
        box('FFE299',0,-.701+.055*i,.049*i,.236,.068,.066,.006)
    for sign in (-1,1):
        rod('CF642C',(.135*sign,-.723,.028),(.135*sign,-.122,.568),.028,n=4)
        for j in range(2):
            x,y = sign*(.535+.11*j),-.208+.414*j
            palm(x,y,.50+.109*j)
        disc('F38422',sign*.283,-.46,.009,.077,.289,.063,4,.008,pi/4)
        disc(GOLD,sign*.283,-.46,.298,.085,.105,.008,4,.008,pi/4)
    arch(INK,0,-.076,.55,.148,.141,.06)
    with place(0,.12,.936,rx=pi/2,ry=phase/8):
        ring(GOLD,0,0,0,.148,.034)
        ball('!FFAA11',0,0,0,.091)
        for i in range(8):
            with place(rz=tau*i/8):
                rod(GOLD,(0,.155,0),(0,.249,0),.041,.007,4)
    flag(.534,-.491,.034,k,1.31)

def field(x,y,length=.49):
    with place(x,y,0,rz=-.19):
        box('DCAF3B',0,0,.002,.403,length,.055,.015)
        for i in range(5):
            for j in range(7):
                px,py = -.15+i*.076,-length*.428+j*length/7
                h = rand(.116,.157)
                disc(pick(('FFE138','FFB624','FFF375')),px,py,.025,.037,h,.031,7,.005)
                ball('FFF192',px,py,h+.024,.025,.03,.035)

def fence(x,y,amount):
    with place(x,y,.003,rz=-.087):
        for i in range(amount):
            box('AB5720',i*.145,0,0,.037,.045,.144,.005)
        for z in (.036,.089):
            box('EA8B3E',(amount-1)*.0725,-.022,z,(amount-1)*.145+.06,.024,.028,.004)

def sails(angle):
    with place(0,-.334,.668,ry=angle):
        for i in range(4):
            with place(ry=pi/2*i):
                box(WOOD,0,0,0,.04,.037,.547,.006)
                box(CREAM,.082,0,.157,.143,.023,.395,.007)
                for j in range(4):
                    box(LIGHTWOOD,.075,-.015,.159+.127*j,.164,.009,.015,.003)
                box('F05B31',.082,-.015,.467,.135,.015,.063,.003)
        rod(GOLD,(0,-.066,0),(0,.186,0),.076,n=16)
        ball(WOOD,0,-.066,0,.036)

def windmill(k):
    field(-.483,-.127)
    field(.484,-.079,.649)
    fence(-.638,-.418,4)
    fence(.191,-.449,4)
    trail([(0,-.811),(.028,-.695),(.017,-.578),(-.01,-.456),(-.044,-.344),(-.02,-.22)])
    for i in range(5):
        pine(-.595+.299*i,.403,.39+.177*(i%2),5)
    with place(0,.098,0,rz=.20):
        disc('C87937',0,0,0,.297,.117,.27,14)
        disc(CREAM,0,0,.092,.281,.586,.168,14,.015)
        arch(WOOD,0,-.254,.04,.135,.189,.064)
        for a in (-.89,.64):
            with place(rz=a):
                arch(INK,0,-.221,.282,.084,.148,.055)
                arch('FFBA44',0,-.251,.302,.04,.095,.01)
        disc('#'+shade[k],0,0,.603,.254,.082,.28,14)
        disc('#'+chroma[k],0,0,.67,.307,.255,.054,14,.014)
        ring(GOLD,0,0,.671,.299,.014)
        ball(GOLD,0,0,.936,.047)
        sails(.614+phase/4)
    flag(-.615,-.471,0,k,1.27)

def pagoda(k):
    trail([(0,-.807),(0,-.698),(0,-.593),(0,-.486)])
    for sign in (-1,1):
        oak(sign*.528,.211,.629,k)
        oak(sign*.606,-.17,.338,k)
        for j in range(3):
            ball(pick(LEAVES[k][1:]),sign*(.39+.072*j),-.436+.059*j,.064,.106,.117,.137)
    box('6D627D',0,.05,.003,.715,.721,.081,.029)
    for j in range(3):
        box(CREAM,0,-.426+.084*j,.006+j*.027,.327,.094,.031)
    for j in range(3):
        s = 1-j*.191
        z = .071+.275*j
        with place(0,.054,z,s,rz=-.128):
            box('FFF0C8',0,0,0,.532,.476,.258/s)
            for side in range(4):
                with place(rz=side*pi/2):
                    for x in (-.253,0,.253):
                        box('AC2036',x,-.241,0,.034,.046,.249/s)
                    for x in (-.132,.132):
                        box(INK,x,-.246,.033,.145,.031,.165/s)
                        box('!FFB64D',x,-.265,.069,.095,.019,.101/s)
            # A kicked-up eave at each corner of the flared hip roof.
            h = .221/s
            for dz,r,c in ((0,.445,shade[k]),(.041,.405,chroma[k])):
                rings = []
                for u,t in ((0,1),(.048,.824),(.151,.499)):
                    row = []
                    for i in range(16):
                        a = tau*i/16
                        norm = max(abs(cos(a)),abs(sin(a)))
                        row.append((cos(a)/norm*r*t,sin(a)/norm*r*t,h+u+dz+(.075 if i%4==2 else 0)*t))
                    rings.append(row)
                layers('#'+c,rings,.005)
    disc(GOLD,0,.05,.926,.044,.174,.014,12)
    ball(GOLD,0,.05,1.076,.038)
    for x in (-.224,.224):
        ball('F83555',x,-.354,.207,.058,.058,.08)
        disc(GOLD,x,-.354,.123,.029,.034,n=8)
    flag(.51,-.445,.053,k,1.37)
    if in_motion:
        for j in range(9):
            t = (phase/tau+j*.383)%1
            size = .032*sin(t*pi)
            ball('FFE1F2',(.41 if j%2 else -.41)+.176*sin(tau*t+j),-.462,.92-.869*t,size*1.32,size,size*.68)

def cabin(x,y,z,s,k,a):
    with place(x,y,z,s,rz=a):
        box('854433',0,0,0,.496,.506,.325,.019)
        for i in range(5):
            box(('C7824D','DA9857')[i%2],0,-.007,.057*i+.041,.516,.52,.055,.009)
        box('#'+shade[k],0,0,.291,.576,.60,.041,.008)
        layers('F8D09C', [[(-.261,y,.312),(.261,y,.312),(0,y,.553)] for y in (.256,-.256)],.005)
        for sign in (-1,1):
            with place(sign*.154,0,.446,ry=sign*.679):
                box('#'+chroma[k],0,0,-.039,.432,.666,.072,.012)
                if k==7:
                    box('F5FFFF',0,0,.027,.341,.628,.051,.019)
            arch(INK,sign*.147,-.279,.121,.093,.119,.032)
            arch('!FFBD30',sign*.147,-.297,.144,.067,.077)
        arch(WOOD,0,-.279,.01,.142,.213,.044)
        arch(INK,0,-.268,.356,.085,.086,.02)
        box('9E4F31',-.134,.106,.456,.09,.103,.195,.01)
        box(CREAM,-.134,.106,.631,.117,.125,.043)
        ball(GOLD,.042,-.313,.101,.014)

def peak(x,y,s):
    with place(x,y,0,s):
        disc('337DB6',0,0,.02,.414,.868,.067,6,.015)
        disc('6BA9DC',0,0,.204,.362,.566,.119,6,.017)
        disc('F3FFFF',0,0,.568,.239,.417,.018,6,.023)
        for j in range(6):
            a = j*tau/6
            rod('F3FFFF',(.211*cos(a),.211*sin(a),.613),(.265*cos(a),.265*sin(a),.485),.044,.008,5)

def alpine(k):
    peak(-.133,.314,.997)
    peak(.263,.331,.711)
    for x,y,s in [(-.534,.31,.453),(-.644,.073,.486),(.577,.215,.472),(.646,-.119,.388),(-.483,-.428,.353),(.171,-.553,.349)]:
        pine(x,y,s,k)
    cabin(-.228,-.131,.017,1.056,k,-.225)
    cabin(.312,-.19,.004,.824,k,.331)
    trail([(-.07,-.82),(-.147,-.706),(-.204,-.586),(-.289,-.487)],.129)
    flag(-.033,-.664,.003,k,1.24)
    if in_motion:
        for j in range(3):
            t = (phase/tau+j/3)%1
            r = .069*sin(pi*t)
            ball('ECFCFF',-.344+.159*t,.012,.7+.361*t,r)
    for j in range(5):
        mineral(.413+j*.046,-.477+.049*j,-.083,.135,k)

scenes = [castle,observatory,grove,beacon,desert,windmill,pagoda,alpine]
if __name__ == '__main__':
    sys.modules['realm'] = sys.modules[__name__]
    parser = argparse.ArgumentParser()
    parser.add_argument('--test',action='store_true')
    parser.add_argument('--samples',type=int,default=36)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--masks',action='store_true')
    mode.add_argument('--masks-only',action='store_true')
    mode.add_argument('--motion',action='store_true')
    parser.add_argument('--variant',type=int,choices=[0,1,2],default=0)
    parser.add_argument('lands',nargs='*',type=int)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    sc = scene_setup(args.samples)
    for k in args.lands or range(len(scenes)):
        if args.motion:
            for frame in range(12):
                render(k,0,args,frame)
        else:
            render(k,args.variant,args)
