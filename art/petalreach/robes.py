"""Petalreach embroidery, festival instruments and articulated wardrobe pieces."""
from math import sin,cos,pi,tau
import props
from insignia import enamel, jewel, bezel
from sculpt import ball, box, rod, place, disc, ring, layers

S = (-1,1)
G, H, B = '*FFAC22', '*FFE286', '*A94918'
JADE, SEA, BLUE, DEEP = '=009D71', '=1CDEBC', '=126AD9', '102654'
RED, PLUM, ROSE, PINK = '=F12431', '671748', '=EE2B75', 'FF96AE'
W, INK, YOLK, LIGHT = '=FFF5D8', '19122C', '=FF7F00', '!FFDE57'


def sprig(c,x,y,z,size):
    with place(x,y,z,s=size):
        for j in range(5):
            with place(ry=j*tau/5):
                ball(c,0,0,.53,.386,.243,.51)
        ball(G,0,-.21,0,.341)


def petal(c,x,y,z,w,h,angle,lean=0):
    with place(x,y,z,ry=angle,rx=lean):
        # Ribbed leaf, thick with a curled translucent-looking rim.
        layers(c,[[(w*r*cos(j*pi/6),w*r*.45*sin(j*pi/6)-b*h,a*h)
                   for j in range(12)] for r,b,a in
                  ((.25,0,0),(.89,.02,.27),(1,.08,.54),(.65,.12,.79),(.052,.207,1))],.004)


def arc(c,x,y,z,r,t,start,end):
    layers(c,[[(x+(r+t*cos(j*pi/6))*cos(a),y-t*sin(j*pi/6),z+(r+t*cos(j*pi/6))*sin(a))
              for j in range(12)] for a in (start+(end-start)*k/32 for k in range(33))],.004)


def knot(tint,gem):
    ball(tint,0,-.128,1.131,.404,.339,.126,3)
    for s in S:
        with place(s*.129,-.355,1.086,ry=.87*s):
            ball(tint,0,0,0,.061,.08,.228)
    jewel(0,-.448,1.083,.12,gem)


def cap(c,edge):
    ball(c,0,0,1.981,.604,.572,.426,3)
    disc(edge,0,0,1.892,.615,.13,.588,44,.016,ratio=.967)
    ring(G,0,0,1.938,.593,.025)


def cape():
    # The overlapping reeds carry alternating woof across the flared hem.
    for j in range(-7,8):
        d = j/7
        with place(.276*d-.015,.241,1.123,ry=.515-.387*d,rx=.355):
            length = .96+.104*cos(d*pi)
            box(('~188166','~206153','~0CA273')[j%3],0,0,-length,.148,.057,length,.012,.51)
            for k in range(4):
                box(H if k==0 else 'C4AB51',0,-.039,-length+.057+.045*k,.139,.04,.018)
            rod(G,(0,0,-length),(-.025,.012,-length-.093),.022,.009)


def reeds():
    # Green tiers of lacquer sweep upward into brass-tipped reed plumes.
    for s in S:
        for j in range(3):
            points=[(0,-.067),(.185,-.105),(.401,-.038),(.547,.129),(.274,.058),(.064,.091)]
            enamel([B,JADE,SEA][j],.395*s,-.231,1.922+.097*j,
                   [(s*u,v) for u,v in points],.257,.026)
            rod(G,(.615*s,-.36,1.862+.098*j),(.88*s,-.356,1.97+.098*j),.026,.021)
        jewel(.53*s,-.364,2.059,.118,RED)
        with place(s*.05,-.477,2.225,ry=.58*s):
            petal(JADE,0,0,0,.112,.708,0)
            rod(G,(0,-.054,0),(0,-.151,.587),.021,.011)
            for k in range(4):
                with place(s*.063,-.087-.021*k,.144+.119*k,ry=s*.72):
                    ball(H,0,0,0,.053,.044,.112)
    jewel(0,-.613,2.165,.138,RED)


def paddle():
    with place(-.555,-.146,.65,ry=-.26):
        rod('703227',(0,0,-.49),(0,0,.42),.04)
        ball(G,0,0,-.492,.064)
        enamel(G,0,0,.236,[(-.052,0),(-.153,.159),(-.139,.473),(0,.65),
                           (.139,.473),(.153,.159),(.052,0)],.094,.019)
        petal(JADE,0,-.069,.31,.108,.505,0)
        ball(H,0,-.12,.455,.038)
        disc(G,0,0,.129,.065,.145)


def lotus():
    # The shallow pad has two tiers of petals rather than the usual wizard cone.
    with place(0,0,1.961,ry=-.091):
        disc(JADE,0,0,0,.869,.083,.784,40,.017)
        ring(H,0,0,.019,.847,.024)
        disc(SEA,0,0,.074,.73,.089,.588,36)
        for n,base,r,h,c in [(9,.121,.41,.613,ROSE),(8,.077,.595,.412,PINK)]:
            for j in range(n):
                with place(rz=tau*j/n+(.343 if n==9 else 0)):
                    petal(c,0,-r,base,.216,h,0,.25 if n==9 else .471)
        ball('F5578E',0,0,.283,.448,.448,.173)
        disc(G,0,0,.366,.194,.13,.241,24,.012)
        ring(H,0,0,.503,.21,.024)
        ball(LIGHT,0,0,.565,.153)
        jewel(0,-.838,.14,.098,SEA)


def river():
    knot('=016787', PINK)
    for s in S:
        for j in range(3):
            petal([PINK,W,ROSE][j],s*(.191+.068*j),-.255+.079*j,1.063,.087,.304+.048*j,1.12*s)
        for j in range(2):
            pts=[(.07*s,-.273,.974),(.159*s,-.296,.83),(.104*s,-.33,.694),(.246*s,-.37,.535)]
            for a,b in zip(pts,pts[1:]):
                rod(G if not j else SEA,(a[0]+.06*s*j,*a[1:]),(b[0]+.06*s*j,*b[1:]),.019)
        ball(H,.244*s,-.368,.544,.044)


def chart():
    with place(-.481,-.123,0,ry=-.232):
        rod(DEEP,(0,0,.117),(0,0,1.062),.044)
        ball(G,0,0,.134,.078)
        disc(G,0,0,.937,.05,.174,.117)
        bezel(G,0,0,1.319,.242,.034)
        with place(0,0,1.319,rx=.29,ry=.46):
            ring(H,0,0,0,.276,.021)
            ball(ROSE,-.276,0,0,.043)
        ball('=26E9F3',0,0,1.312,.158,detail=3)
        ball('!CAFFFF',-.057,-.136,1.386,.034)
        sprig(PINK,0,-.085,1.08,.092)


def koi_hood():
    cap(YOLK,RED)
    ball('=FF6212',0,.024,1.973,.638,.61,.516,3)
    for s in S:
        with place(s*.477,-.221,1.892,rz=s*.477):
            ball(YOLK,0,0,-.184,.151,.21,.336,3)
            for j in range(3):
                petal(RED if j==0 else YOLK,.055*s,-.013,.016,.114,.429+.098*j,s*(1.336-.34*j))
                rod(H,(0,-.098,0),(s*(.392+.044*j)*sin(1.336-.34*j),-.116,
                                       (.392+.044*j)*cos(1.336-.34*j)),.017,.012)
            ball(G,0,-.173,.085,.124)
            ball(INK,0,-.229,.086,.093)
            ball(W,-.02,-.305,.125,.032)
            for j in range(3):
                ball(W,-.083*s,-.191,-.091*j-.038,.067,.032,.047)
        ball(W,s*.302,-.384,2.208,.18,.105,.113)
    ball(W,0,-.413,2.034,.457,.244,.124,3)
    ball(RED,0,-.522,2.194,.207,.109,.176,3)
    petal(RED,0,.183,2.303,.116,.371,0,-.758)
    for s in S:
        arc(G,s*.357,-.51,1.861,.157,.018,-.31 if s>0 else 1.079,1.936 if s>0 else 3.451)


def dry_case():
    with place(-.615,-.227,.69,ry=-.425,rz=-.1):
        disc(DEEP,0,0,-.365,.147,.732,n=32)
        for s in S:
            disc(G,0,0,s*.31-.048,.171,.093,n=32,edge=.017)
            disc(SEA,0,0,s*.219-.03,.161,.06,n=32)
        ring(G,0,0,0,.147,.023)
        jewel(0,-.162,0,.09,RED)
        ball(RED,0,0,.38,.097,.092,.047)


def wheel(radius, planks=DEEP):
    with place(s=radius):
        bezel(planks,0,0,0,.825,.16)
        bezel(G,0,-.104,0,.832,.065)
        for j in range(8):
            with place(ry=j*pi/4):
                rod(G,(0,0,.04),(0,0,1.067),.058,.096)
                ball(H,0,0,1.046,.11)
        jewel(0,-.091,0,.31,SEA)


def lock_hat():
    cap('13376D',BLUE)
    disc(DEEP,0,0,1.925,.598,.383,.734,32,.048)
    disc(BLUE,0,0,2.283,.746,.092,.688,32,.037)
    ring(G,0,0,2.234,.717,.029)
    ring(W,0,0,2.178,.696,.021)
    for s in S:
        with place(s*.434,-.377,2.094,ry=-s*.39):
            box(G,0,-.042,0,.083,.103,.118)
            ball(H,0,-.102,.078,.031)
    with place(0,-.75,2.127):
        wheel(.169)
    for k in range(2):
        with place(-.327+.21*k,-.074,2.329,ry=-.236,rz=-.12):
            disc(B,0,0,0,.093,.234-.058*k,n=20)
            ring(G,0,0,.217-.058*k,.099,.028)


def rope():
    for s in S:
        with place(0,-.265,.85,ry=.546):
            for j in range(23):
                t=j*pi/5
                x=j*.039-.429
                ball(BLUE if s==1 else SEA,x,-.103+s*.043*cos(t)+x*x*.744,
                     s*.048*sin(t),.057,.045,.052)
    jewel(.19,-.39,.744,.106,G)
    for j in range(2):
        ball(W,.22+j*.09,-.363,.619,.054,.047,.092)


def key():
    with place(-.591,-.183,.702,ry=-.285):
        rod(B,(0,0,-.431),(0,0,.374),.054)
        for z in (-.371,.258):
            disc(H,0,0,z,.094,.107,n=20)
        box(G,0,0,.337,.193,.191,.323,.03)
        for j in range(2):
            box(G,-.155,0,.369+j*.183,.215,.17,.101,.021)
        jewel(0,-.109,.455,.078,BLUE)
        bezel(G,0,0,-.429,.127,.035)


def moon():
    # Raised jade arch with two ivory stage curtains, tied back at the temples.
    arc(JADE,0,.101,1.944,.817,.112,-.373,pi+.373)
    for r in (.751,.883):
        arc(H,0,-.005,1.944,r,.021,-.373,pi+.373)
    for s in S:
        for j in range(4):
            x = (.523+.096*j)*s
            a = -.069+.026*j
            layers(W, [[(s*px+.084*cos(k*pi/6),a+py+.073*sin(k*pi/6),z) for k in range(12)]
                        for px,py,z in ((.57+.104*j,0,1.052+.064*j),(.674+.032*j,-.116,1.47),
                                        (.592+.058*j,-.11,1.966),(.486+.09*j,.041,2.314-.075*j))],.01)
            ball(G,s*(.57+.104*j),a,1.071+.064*j,.091,.079,.034)
        ball(RED,.726*s,-.21,1.478,.163,.077,.058)
        sprig(PINK,.708*s,-.288,1.46,.136)
        sprig(W,.639*s,-.131,2.356,.172)
        sprig(ROSE,.782*s,-.16,2.212,.116)
        petal(JADE,.08*s,-.472,2.105,.101,.513,1.017*s)
        petal(SEA,.142*s,-.482,2.101,.074,.362,1.304*s)
    arc(G,0,-.558,2.364,.234,.066,pi*.97,pi*2.03)
    ball(LIGHT,0,-.524,2.384,.159,detail=3)
    jewel(0,-.609,2.126,.102,RED)


def bell():
    with place(-.625,-.207,.717,ry=-.582):
        rod(RED,(0,0,-.347),(0,0,.258),.048)
        disc(G,0,0,.173,.091,.127,.065)
        bezel(G,0,0,.461,.186,.034)
        ball(LIGHT,0,0,.461,.093)
        disc(JADE,0,0,-.566,.187,.199,.094,n=24,edge=.028)
        ring(G,0,0,-.566,.172,.025)
        ball(G,0,0,-.602,.067)


def lantern(x,y,z,r):
    with place(x,y,z,s=r):
        ball(RED,0,0,0,.993,.993,1.058,3)
        for j in range(8):
            with place(rz=j*pi/4):
                ball('=FF5925',0,-.546,0,.379,.49,.989)
        for s in S:
            disc(G,0,0,s*.948-.095,.576,.19,n=24,edge=.043)
        ring(LIGHT,0,0,0,1.023,.092)
        disc(ROSE,0,0,-1.85,.207,.88,.125,n=12)
        ball(H,0,0,-1.128,.245)


def pagoda():
    # Silken fluting and a turned roof edge on an orchard of warm lanterns.
    cap(PLUM,ROSE)
    with place(0,0,2.034,ry=.053):
        disc(PLUM,0,0,0,.954,.167,.716,n=36,edge=.022)
        disc(ROSE,0,0,.141,.744,.264,.283,n=36,edge=.029)
        for j in range(16):
            with place(rz=tau*j/16):
                enamel(PLUM if j%2 else '=AE1962',0,0,0,
                       [(.073,.468),(.464,.151),(.886,.035),(1.024,.125),(.944,-.046),
                        (.574,.02),(.082,.198)],.133,.016)
                rod(G,(.399,0,.293),(.844,0,.102),.019,.026)
                ball(H,.981,0,.086,.036)
        ring(G,0,0,.021,.938,.034)
        disc(G,0,0,.39,.283,.065,.168,n=28)
        ball('!FFAD23',0,0,.557,.136,detail=3)
        sprig(PINK,0,-.762,.196,.167)
        sprig(W,.246,-.705,.195,.097)
        sprig(ROSE,-.232,-.69,.191,.104)
    for s in S:
        x = s*.813
        rod(G,(x,.135,1.723),(x,.135,2.143),.023)
        lantern(x,.135,1.711,.16)
        sprig(PINK,x,-.03,1.88,.087)


def orchard_rod():
    with place(-.563,-.17,.69,ry=-.248):
        rod('773147',(0,0,-.582),(0,0,.623),.039)
        ball(G,0,0,-.561,.078)
        rod(G,(0,0,.223),(-.198,0,.499),.04,.022)
        for x,z,r in ((-.174,.513,.11),(.032,.62,.159),(.121,.449,.084)):
            sprig([ROSE,PINK,W][int(z*10)%3],x,-.047,z,r)
        lantern(-.19,.006,.276,.106)


def fan(r,n):
    # Two planes per vane catch alternating highlights along each fold.
    with place(s=r):
        for j in range(n):
            with place(ry=1.805*(j/(n-1)-.5)):
                for s in S:
                    with place(ry=s*.061,rz=s*.18):
                        box(ROSE if s>0 else '=B91857',0,0,.225,.129,.043,.745,.008,1.62)
                        box(G,0,-.022,.941,.206,.064,.042,.009)
                        box(W,0,-.021,.796,.195,.049,.074,.008)
                rod(G,(0,-.063,.057),(0,-.063,.957),.02,.012)
                if j%2==0:
                    sprig(PINK,0,-.071,.697,.062)
        jewel(0,-.108,.122,.148,SEA)


def acrobat():
    cap('20203E',JADE)
    for s in S:
        ball(INK,s*.489,.034,2.303,.204,.197,.203,3)
        with place(s*.509,-.093,2.246,ry=s*.498):
            ring(G,0,0,0,.191,.023)
            sprig(PINK,0,-.146,.025,.146)
            rod(G,(0,0,.01),(0,0,-.457),.017)
            ball(SEA,0,0,-.377,.062)
        with place(s*.446,-.421,1.999,rz=s*.234):
            petal(RED,0,0,0,.088,.478,s*.955)
            sprig(ROSE,0,-.064,0,.16)
    jewel(0,-.576,1.992,.108,PINK)
    for s in S:
        rod(H,(0,-.567,1.982),(.381*s,-.468,2.025),.019)


def ribbon(s):
    with place(s*.196,.005,.176):
        disc(ROSE,0,0,-.052,.138,.088,n=24)
        ring(H,0,0,-.011,.142,.014)
        for j in range(2):
            with place(0,.061,.037,ry=s*(.516+j*.557)):
                ball(ROSE,.188*s,0,.028,.141,.046,.056)
        ball(G,s*.121,-.027,.019,.052)
        enamel(ROSE,0,.076,-.049,[(.075*s,0),(.326*s,.032),(.593*s,.207),(.498*s,.225),
                                   (.55*s,.311),(.29*s,.123),(.081*s,.08)],.036,.008)


def baton():
    with place(-.583,-.165,.681,ry=-.396):
        rod(JADE,(0,0,-.343),(0,0,.456),.043)
        for end in (-.343,.456):
            ball(G,0,0,end,.079)
        enamel(ROSE,0,.133,.45,[(0,-.062),(-.226,-.068),(-.261,-.33),(-.483,-.436),
                                  (-.467,-.159),(-.38,-.247),(-.346,.03),(0,.052)],.05,.016)
        sprig(PINK,0,-.069,.441,.085)


def lion():
    # The face rides over the eyebrows. Its lower jaw has a real pivot at the ears.
    cap(RED,PLUM)
    ball(RED,0,.026,2.159,.679,.596,.518,3)
    for j in range(-5,6):
        with place(0,.043,2.088,ry=.368*j):
            ball(W,0,0,.648,.205,.201,.182,3)
            ball(YOLK,0,-.105,.586,.174,.143,.17,3)
    for s in S:
        with place(.529*s,-.063,2.508,ry=.706*s):
            ball(RED,0,0,0,.176,.114,.228,3)
            ball(H,0,-.094,.018,.107,.039,.142)
        with place(s*.303,-.467,2.278,rz=s*.356,ry=s*.143):
            ball(INK,0,0,0,.247,.126,.242,3)
            bezel(G,0,-.093,0,.211,.032)
            ball(W,0,-.091,0,.196,.111,.198,3)
            ball(JADE,0,-.163,0,.146,.064,.144,3)
            ball(INK,-.012*s,-.196,0,.111,.045,.115,3)
            ball('!FFFBD8',-.051,-.233,.056,.04)
            for j in range(4):
                ball(W,(j-1.3)*s*.105,-.075,.214+.024*sin(j),.098,.057,.066)
        ball(YOLK,.109*s,-.636,2.079,.158,.079,.089)
        ball(RED,.092*s,-.659,2.123,.12,.071,.072)
        ball(INK,.093*s,-.72,2.12,.052,.017,.029)
        jewel(.578*s,-.333,1.962,.122,JADE)
        for j in range(3):
            ball(W,.578*s,-.313,1.843-j*.126,.114,.106,.118)
        rod(G,(s*.55,-.323,1.573),(.59*s,-.323,1.351),.031,.045)
    jewel(0,-.501,2.536,.131,SEA)
    ball(H,0,0,2.783,.09)


def jaw():
    ball(INK,0,-.352,1.985,.551,.288,.101,3)
    for j in range(-2,3):
        ball(W,j*.139,-.635+.016*j*j,2.013,.074,.054,.065)
    ball(RED,0,-.343,1.921,.568,.296,.071,3)
    ball(H,0,-.397,1.898,.554,.237,.038,3)


def drum():
    with place(-.639,-.176,.736,ry=.237,rx=.446):
        disc(RED,0,0,-.178,.298,.356,n=28)
        for j in range(10):
            with place(rz=tau*j/10):
                rod(G,(0,-.292,-.134),(.14,-.263,.124),.017)
                ball(H,0,-.296,-.13,.026)
        for s in S:
            disc(W,0,0,.173*s-.018,.308,.036,n=28)
            ring(G,0,0,s*.151,.288,.03)
        with place(0,0,.209,rx=-pi/2):
            sprig(RED,0,0,0,.156)


def dress(i,role,sc,rig):
    visible = props._show_meshes(role,{'Knight_Helmet'} if i%4==0 else set(),sc)
    for obj in visible:
        if obj.name=='Barbarian_Round_Shield':
            obj.hide_render=True
    hinges=[]

    def bind(bone,fn,hinge=None):
        start=len(visible)
        props._build_group(sc,rig,bone,visible,fn)
        if hinge:
            hinges.append((*hinge,visible[start:]))

    if i==0:
        bind('head',reeds)
        bind('chest',lambda:knot(RED,JADE))
        bind('chest',cape,((0,.24,1.12),'X',.5))
        bind('handslot.r',paddle)
    if i==1:
        bind('head',lotus)
        bind('chest',river)
        bind('handslot.r',chart)
    if i==2:
        bind('head',koi_hood)
        bind('chest',lambda:knot(JADE,RED))
        bind('handslot.r',dry_case)
    if i==3:
        bind('head',lock_hat)
        bind('chest',rope)
        bind('handslot.r',key)
    if i==4:
        bind('head',moon)
        bind('chest',lambda:knot(JADE,RED))
        bind('handslot.r',bell)
    if i==5:
        bind('head',pagoda)
        bind('chest',lambda:knot(RED,LIGHT))
        bind('handslot.r',orchard_rod)
    if i==6:
        bind('head',acrobat)
        bind('chest',lambda:knot(SEA,ROSE))
        bind('handslot.r',baton)
        for s in S:
            def collar():
                with place(s*.096,.321,.986,ry=1.199*s):
                    fan(.972,10)
            bind('chest',collar,((s*.096,.321,.986),'Y',-.396*s))
            bind('foot.l' if s>0 else 'foot.r',lambda:ribbon(s))
    if i==7:
        bind('head',lion)
        bind('head',jaw,((0,-.216,1.983),'X',.209))
        bind('chest',lambda:knot(RED,SEA))
        bind('handslot.r',drum)
    for s in S:
        if i in (0,3,4):
            def shoulder():
                props._pauldron(s, (JADE if i==0 else BLUE if i==3 else W), G)
                if i==3:
                    with place(.46*s,-.132,1.108,rz=s*.416):
                        wheel(.227)
            bind('upperarm.r' if s<0 else 'upperarm.l',shoulder)
    return visible,hinges
