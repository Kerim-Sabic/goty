"""Petalreach. Lacquer, living water and the spring lantern festival."""
from horizons import *

LEFT=(2,4,6)
FLOWER='FF618E'
MILK='FFF3D2'

def cherry(x,y,z,s,full=False):
    with place(x,y,z,s,rz=rand(-.46,.461)):
        sweep(WOODRED,[(0,0,0),(.256,-.04,.378),(-.285,0,.472),(.027,0,.862)],[.125,.117,.064,.044])
        for j in range(5):
            a=j*tau/5
            x,y,z=.265*cos(a),.227*sin(a),.683+.113*sin(2*a)
            rod(WOODRED,(0,0,.334),(x,y,z),.068,.033)
            ball(pick(('FF82AD','FF6C96','FF5990')),x,y,z,.279,.236,.236,2)
            ball(BLUSH,x*.928,y*.924,z+.087,.24,.21,.191)
        ball(BLUSH,0,0,.896,.346,.369,.298)
        if full:
            for i in range(11):
                a=i*tau/11
                blossom(.405*cos(a),-.256,.803+.244*sin(a),.081,MILK if i%3==0 else FLOWER,.67)

def floor(k):
    for c,r,z,h in ((PLUM,.954,-.197,.117),(WOODRED,.983,-.133,.061),
                    (GOLD,.995,-.082,.029),(LACQUER,1,-.057,.036),('~65CD92',.992,-.037,.04)):
        disc(c,0,0,z,r,h,n=6,a=pi/2,edge=.008)
    for j in range(1,5):
        a,b=HEX[j:j+2]
        for i in range(8):
            t=(i+.5)/8
            x,y=(q*(1-t)+u*t for q,u in zip(a,b))
            drop=rand(.107,.179)+.056*(1-abs(y))
            disc(pick((PLUM,'57355D','75476E')),x*.908,y*.908,-.09-drop,.057,drop,.098,7)
            if i%2==1:
                ball(GILT,x*.985,y*.985,-.104,.022)
        if j in (2,3):
            with place(rz=(j-2.5)*pi/3):
                for dx,w,c,drop in ((0,.073,'10BFD4',.233),(.06,.027,'45F4F8',.189),
                                    (-.039,.014,'9DFDF0',.256)):
                    sweep(c,[(dx,-.641,.004),(dx,-1.021,.043),(dx,-.861,-.108),(dx,-.911,-drop)],
                          [w*.38,w*1.08,w*.82,w*.28])
                    ball(HALO,dx,-.913,-drop-.026,w*.27,w*.25,w*.34)
    disc('=47DDDA',0,.011,-.004,.722,.026,.713,32,.009,ratio=1.032)
    for j in range(12):
        a=rand(-pi,.07)
        ball('B9FFF8',.676*cos(a),.683*sin(a),.021,rand(.021,.056),.008,.004)
    for side in (-1,1):
        if k!=6:
            cherry(.638*side,.174,0,rand(.228,.307))
        for i in range(5):
            x,y=side*rand(.69,.77),rand(-.236,.329)
            ball(pick(('2CB075','63C458','ACE45A')),x,y,.012,.073,.071,rand(.04,.081))
        for j in range(4):
            a=rand(.59,1.177)
            r=rand(.604,.777)
            blossom(side*r*sin(a),-r*cos(a),.03,rand(.028,.054),pick((BLUSH,FLOWER,MILK)),angle=a)
    if k not in (2,7):
        disc(WOODRED,0,.076,.015,.526,.078,n=16,ratio=.861)
        disc(GOLD,0,.076,.072,.531,.025,n=16,ratio=.861)
        disc('EE9C5C',0,.076,.09,.515,.025,n=16,ratio=.861)

def fox(k):
    c=coat(k)
    with place(0,.032,.107,rz=.092):
        for d in (-1,1):
            for j in range(2):
                x=d*(.617-j*.154)
                sweep(rim(k) if not j else c,[(0,.103,.147),(.549*d,.326,.142),
                      (x*1.072,.359,.334),(x,.228,.479+j*.209)],[.111,.232,.184,.093])
                sweep(MILK,[(x,.228,.472+j*.209),(x,.173,.531+j*.209),
                     (x*.904,.161,.592+j*.192),(x*.969,.142,.697+j*.187)],[.098,.105,.044,.003])
        ball(c,0,.008,.245,.267,.226,.285,3)
        ball(MILK,0,-.124,.217,.201,.167,.198)
        for d in (-1,1):
            ball(c,d*.131,-.205,.218,.066,.073,.186)
            ball(MILK,d*.132,-.242,.061,.086,.113,.065)
            with place(d*.227,0,.749,ry=d*.28):
                disc(c,0,0,0,.161,.328,.016,7,.021,ratio=.682)
                faceplate('972A4A',[(-.105,.053),(.107,.053),(0,.29)],-.078,.038,.013)
        ball(c,0,-.049,.623,.38,.287,.314,3)
        for d in (-1,1):
            candy(MILK,(0,-.277,.439),(d*.416,-.134,.532),.087,.092)
            eye(.151*d,-.318,.619,.049,d)
            with place(.158*d,-.304,.73,ry=d*.26):
                ball(MILK,0,0,0,.068,.025,.023)
        ball(MILK,0,-.308,.503,.159,.093,.099,3)
        ball(INK,0,-.401,.54,.061,.035,.041)
        star(GOLD,0,-.341,.772,.073)
        ball(GOLD,0,-.291,.316,.074)
        blossom(-.252,-.224,.828,.091,BLUSH,1.16)

def bell(k):
    with place(0,.081,.116,.93,rz=-.081):
        for d in (-1,1):
            disc(WOODRED,d*.353,0,0,.043,.749,n=10)
            disc(GILT,d*.353,0,0,.075,.074,n=10)
            lantern(d*.47,-.156,.467,.079)
            rod(BRASS,(d*.47,-.156,.494),(d*.47,-.156,.757),.012)
        box(LACQUER,0,0,.664,.857,.136,.101)
        eaves(coat(k),0,0,.747,.464,.29)
        disc(GOLD,0,0,1.022,.041,.104,.009,8)
        wheel(GOLD,0,0,.617,.078,.024)
        disc(BRASS,0,0,.129,.245,.351,.179,40)
        ball(GILT,0,0,.448,.181,.174,.132,3)
        disc(GOLD,0,0,.099,.282,.095,.226,36)
        for z,r in ((.119,.273),(.233,.224),(.43,.191)):
            ring(GILT,0,0,z,r,.017)
        blossom(0,-.221,.321,.09,rim(k),1.324)
        ball(GOLD,0,0,.073,.061)

def bamboo(k):
    for x,y,r,h in ((-.311,.099,.179,.669),(-.102,.223,.137,.95),(.114,.316,.117,.556)):
        disc(rim(k),x,y,.016,r,h,r*.914)
        disc(CREAM,x,y,h+.016,r*.862,.009)
        disc('154A47',x,y,h+.025,r*.582,.007)
        for j in range(3):
            ring(coat(k),x,y,h-.052-j*h*.286,r,.017)
    for side in (-1,1):
        for j in range(3):
            candy('9ADB44',(-.128,.218,.624),(-.129+side*(.232+j*.085),
                  .209-j*.08,.988-.107*j),.052,.037)
    rod(GOLD,(-.33,.032,.383),(.294,-.207,.655),.086)
    rod(coat(k),(-.331,.032,.395),(.281,-.207,.662),.074)
    sweep(HALO,[(.274,-.209,.683),(.413,-.249,.69),(.4,-.265,.284),(.388,-.286,.038)],
          [.062,.057,.026,.048])
    for j in range(3):
        ring('C5FFFE',.388,-.286,.027,.069+.044*j,.009)
    for j in range(5):
        a=tau*j/5
        ball('61F7FF',.388+.073*cos(a),-.286+.073*sin(a),rand(.068,.14),.019)
    for j in range(8):
        a=.067+j*.417
        ball(pick(('3E6273','759199','8CA7A3')),.452*cos(a),.45*sin(a),.039,.151,.13,rand(.094,.163))
    for j in range(4):
        x,y=rand(-.412,.045),rand(-.387,-.129)
        disc('407C42',x,y,.023,.124,.019,n=10)
        blossom(x,y,.064,.084,FLOWER,.33)

def streamers(k):
    with place(.313,.054,.113):
        disc(BRASS,0,0,0,.067,.169,.044)
        disc(GOLD,0,0,.149,.023,.909,.016)
        wheel(GOLD,0,0,1.054,.074,.019)
        star(GILT,0,-.012,1.054,.077)
        for j,col in enumerate((coat(k),LACQUER,'00B88E')):
            with place(-.079,-.034,.835-j*.294,s=1-j*.161,ry=-.115+j*.162):
                for d in (-1,1):
                    rod(GOLD,(.074,0,.06),(-.057,0,.112*d),.009)
                rod(col,(-.747,0,0),(-.074,0,0),.067,.155,24)
                rod(MILK,(-.111,0,0),(-.077,0,0),.152,.16,24)
                rod(INK,(-.076,0,0),(-.07,0,0),.127,.127,24)
                faceplate(col,[(-.662,.046),(-.89,.154),(-.839,.002),(-.89,-.14),(-.662,-.051)],0,.063)
                ball(MILK,-.227,-.103,.048,.093,.057,.095)
                eye(-.217,-.164,.052,.043)
                for i in range(3):
                    with place(-.362-.116*i,-.111+i*.014,.027,.061,ry=.078):
                        tube(GILT,[(-sin(a),0,cos(a)) for a in [j*pi/9 for j in range(10)]],.148)
        for j in range(5):
            ball('FFF2D4',rand(-.36,.038),rand(-.127,.19),.054,.095,.087,.072)

def palace(k):
    with place(0,.061,.111,rz=-.211):
        for j in range(3):
            w=.345-.07*j
            h=.249-j*.031
            z=j*.294
            box(MILK,0,0,z,w*1.42,w*1.38,h)
            for d in (-1,1):
                for e in (-1,1):
                    disc(LACQUER,w*.686*d,w*.686*e,z,.026,h+.01, n=9)
            box(LACQUER,0,0,z,w*1.628,w*1.628,.042)
            box(WOODRED,0,-w*.698,z+.038,.533*w,.031,h-.048)
            for i in (-1,1):
                box(GLOW,i*.128*w,-w*.756,z+.059,.185*w,.019,h-.084)
            box(WOODRED,0,0,z+h-.048,w*1.785,w*1.785,.041)
            eaves(coat(k),0,0,z+h,.437-.076*j,.154-j*.01)
            if j<2:
                box(rim(k),0,0,z+h+.075,w*1.454,w*1.454,.04)
        disc(GOLD,0,0,.887,.043,.19,.008)
        for j in range(3):
            ring(GILT,0,0,.95+.044*j,.047-.011*j,.009)
        for d in (-1,1):
            lantern(.382*d,-.359,.121,.065)

def tea(k):
    with place(.01,.023,.111,rz=.14):
        disc(rim(k),0,0,0,.245,.093,.273,32)
        disc(coat(k),0,0,.061,.24,.346,.404,36,.015)
        ring(GOLD,0,0,.411,.399,.024)
        disc('416F1C',0,0,.397,.389,.017,n=36)
        wheel(coat(k),.397,0,.259,.126,.041)
        blossom(0,-.321,.234,.101,MILK,1.062)
        # Bunny-shaped rice cake, warm cheeks and a three-color skewer.
        for d in (-1,1):
            with place(-.08+d*.099,.002,.727,ry=.31*d):
                ball(MILK,0,0,.11,.073,.068,.224,3)
                ball(BLUSH,0,-.058,.117,.039,.018,.154)
        ball(MILK,-.082,-.035,.581,.244,.231,.227,3)
        for d in (-1,1):
            eye(-.082+d*.093,-.242,.625,.029,d)
            ball(FLOWER,-.082+d*.144,-.221,.56,.045,.013,.019)
            ball(MILK,-.082+d*.174,-.305,.434,.072,.078,.061)
        ball(WOODRED,-.082,-.268,.594,.027,.021,.021)
        rod(BRASS,(.03,.095,.279),(.551,.15,.979),.016)
        for j,col in enumerate((coat(k),PEARL,FLOWER)):
            ball(col,.247+.09*j,.122,.569+j*.128,.092,detail=3)

def tree(k):
    with place(0,.027,.117,.901):
        wheel(GOLD,0,.197,.543,.471,.028)
        sweep(WOODRED,[(-.106,0,0),(.494,-.033,.238),(-.58,0,.39),(.014,0,.904)],[.148,.117,.065,.034])
        for j in range(6):
            t=j*tau/6
            sweep(WOODRED,[(.032,0,.235),(.095*cos(t),.09*sin(t),.045),
                 (.165*cos(t),.181*sin(t),.059),(.405*cos(t),.383*sin(t),.004)],[.076,.084,.041,.011])
        for j,(x,y,z,r) in enumerate(((-.402,.041,.516,.206),(.446,.056,.538,.196),
                                  (.262,.139,.767,.184),(-.22,.134,.85,.23),(.032,-.109,.849,.253))):
            sweep(WOODRED,[(-.041,0,.266),(-.032,.04,.591),(x,.051,z*.556),(x,y,z)],
                  [.068,.048,.04,.022])
            ball(coat(k),x,y,z,r*1.51,r,r*.811)
            for u in range(6):
                a=tau*u/6
                px,py=x+r*.858*cos(a),y+r*.689*sin(a)
                ball(light(k) if u%2 else coat(k),px,py,z+.064,r*.661,r*.674,r*.602)
                if u>=3:
                    blossom(px,py-r*.606,z+.158,.071,BLUSH if u%2 else MILK,1.02,angle=a)
            ball(BLUSH,x,y,z+.136,r*1.041,r*.769,r*.568)
            if j<2:
                rod(BRASS,(x,-.042,z),(x,-.042,z-.188),.008)
                lantern(x,-.042,z-.254,.061)
        blossom(.086,-.116,.251,.108,FLOWER,1.183)

def crane(k):
    with place(-.026,.046,.046,rz=.18):
        for j in range(10):
            a=tau*j/10
            candy(coat(k),(0,0,.019),(.555*cos(a),.534*sin(a),.181),.151,.081)
        ball(PEARL,0,-.043,.311,.303,.238,.208,3)
        for d in (-1,1):
            for j in range(6):
                start=(.134*d,.047,.285+j*.017)
                end=((.677-j*.056)*d,.102+j*.016,.437+.089*j)
                candy(DEEP,start,end,.093,.067)
                candy(light(k) if j%2 else coat(k),start,
                      (end[0]*.923,end[1]-.056,end[2]*.941),.098,.061)
                candy(MILK,start,(end[0]*.813,end[1]-.088,end[2]*.87),.086,.065)
        sweep(PEARL,[(.067,-.168,.37),(.382,-.264,.742),(-.247,-.148,.499),
                      (.057,-.164,.93)],[.122,.094,.051,.069])
        ball(MILK,.126,-.164,.903,.169,.117,.129,3)
        ball(LACQUER,.119,-.164,1.009,.087,.093,.053)
        eye(.165,-.279,.937,.029)
        rod(GOLD,(.259,-.166,.909),(.499,-.201,.819),.057,.004)

tiles=(fox,bell,bamboo,streamers,palace,tea,tree,crane)
