"""Secondary landmarks. Keep the front apron clear for score labels."""
from math import atan2
from sculpt import *
from realm import (pine,flag,oak,trail,cabin,peak,mineral,mushroom,palm,field,fence,rotunda,pick,rand)

PROPS = ROOT/'.cache/models/KayKit-Medieval-Hexagon-Pack-1.0-main/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/props'

def prop(name,x,y,s,a=0,z=.005):
    path = PROPS/(name+'.gltf')
    print('PROP',name,flush=True)
    bpy.ops.import_scene.gltf(filepath=str(path),import_pack_images=False)
    objects = list(bpy.context.selected_objects)
    assert len(objects)==1,(path,objects)
    obj = objects[0]
    obj.matrix_world = Matrix.Translation((x,y,z)) @ Matrix.Rotation(a,4,'Z') @ Matrix.Scale(s,4) @ obj.matrix_world

def town(k):
    cabin(-.294,.095,.007,.82,k,.14)
    cabin(.274,.164,.007,.721,k,-.157)
    with place(.004,.177,0,rz=-.066):
        box('D69A69',0,0,0,.295,.32,.523,.012)
        box('FFF2DB',0,0,.294,.314,.33,.267,.013)
        arch(WOOD,0,-.177,.018,.112,.213)
        with place(0,-.172,.439,rx=pi/2):
            disc(CREAM,0,0,0,.099,.032,n=24)
            ring(GOLD,0,0,.035,.098,.014)
            rod(INK,(0,0,.04),(.049,.036,.04),.009)
            rod(INK,(0,0,.04),(0,.073,.04),.009)
        box('#'+shade[k],0,0,.551,.39,.389,.032)
        box('#'+chroma[k],0,0,.577,.368,.366,.202,.008,.16)
        ball(GOLD,0,0,.792,.031)
    pine(-.57,.317,.36)
    pine(.591,.247,.42)
    prop('barrel',.543,-.093,.71)
    prop('wheelbarrow',-.37,-.286,.581,.9)
    flag(.293,-.295,.005,k,1.21)

def prism(color,x,y,z,s,a):
    with place(x,y,z,s,ry=a):
        disc(color,0,0,0,.149,.486,.194,6,.008)
        disc(color,0,0,.48,.195,.219,.017,6,.007)
        disc(GOLD,0,0,0,.189,.077,.17,6)
        ring(GOLD,0,0,.106,.159,.012,12)

def shrine(k):
    for i in range(3):
        disc(('55428E','928CD9','F4DEFF')[i],0,.132,.053*i,.55-i*.079,.061,n=8,edge=.014,a=pi/8)
    for sign in (-1,1):
        prism('#'+shine[k],sign*.196,.16,.159,.617,.426*sign)
        mineral(.54*sign,.264,.002,.272,k)
    prism('#'+chroma[k],0,.038,.146,1.015,0)
    with place(0,.173,.473,rx=1.196):
        ring(GOLD,0,0,0,.387,.026)
        for j in range(8):
            a = j*pi/4
            ball('!FFF4B0',.382*cos(a),.382*sin(a),0,.038)
    flag(-.572,-.367,.003,k,1.13)

def toadstool(x,y,s,k,a):
    with place(x,y,0,s,rz=a):
        disc('FFE5AF',0,0,.018,.245,.327,.179,14,.018)
        arch(WOOD,0,-.207,.012,.158,.237,.083,.011)
        arch('01966C',0,-.253,.022,.124,.194)
        ball(GOLD,.036,-.271,.10,.015)
        ball('FFE1C7',0,0,.328,.353,.346,.094)
        ball('#'+chroma[k],0,0,.436,.392,.384,.275,3)
        for j in range(8):
            t = tau*j/8
            ball(CREAM,.314*cos(t),.309*sin(t),.569,.057)
        ball(CREAM,.012,0,.684,.088,.089,.044)
        for side in (-1,1):
            with place(rz=side*.981):
                arch(INK,0,-.207,.114,.081,.098,.035)
                arch('!FFC55C',0,-.232,.129,.043,.062)

def village(k):
    for j in range(4):
        pine(-.578+.383*j,.38,.333+.117*(j%2),2)
    toadstool(-.153,.152,1.067,k,-.263)
    toadstool(.321,-.029,.679,k,.35)
    mushroom(-.397,-.262,.286)
    mushroom(-.521,-.195,.191)
    flag(.474,-.397,.006,k,1.16)

def ship(k):
    with place(0,.05,.036,rz=-.36):
        for col,z,r,h,t in [(WOOD,0,.315,.153,.51),('B34D27',.142,.514,.067,.55),(GOLD,.209,.562,.028,.571)]:
            disc(col,0,0,z,r,h,t,12,.007,ratio=.431)
        disc('CF7739',0,0,.231,.512,.016,n=12,ratio=.401)
        for i in range(4):
            ball(INK,-.272+.178*i,-.207+.02*abs(i-1.5),.158,.036,.038,.036)
        rod(WOOD,(.43,0,.172),(.696,0,.366),.022)
        for x,s in [(-.164,1.0),(.214,.70)]:
            with place(x,0,.25,s):
                disc(WOOD,0,0,0,.023,.635,.016,8)
                for z,w,h in ((.063,.428,.26),(.34,.328,.18)):
                    rod(GOLD,(-w/2,0,z+h),(w/2,0,z+h),.015)
                    for j in range(5):
                        points = []
                        for u in range(7):
                            t = u/6
                            for v in (j,j+1):
                                points.append(((v/5-.5)*w*(1.07-.15*t),-.051-.105*sin(t*pi),z+h*t))
                        solid('#'+chroma[k] if j%2==0 else 'FFF7DC',points,
                              [(2*i,2*i+1,2*i+3,2*i+2) for i in range(6)])
                if x<0:
                    flag(0,0,.577,k,.857)
        for side in (-1,1):
            for j in range(8):
                x = -.513+.118*j
                ball('D2FFFC',x,side*(.192+.031*sin(j*.73)),-.032,rand(.087,.138),rand(.051,.074),rand(.024,.047))
                if j%3==0:
                    ball('AAFFFF',x-.058,.289*side,-.026,.086,.016,.012)

def oasis(k):
    disc('FFD376',0,.062,.003,.658,.033,n=22,ratio=.75)
    disc('=16DBD0',0,.065,.026,.612,.025,n=22,ratio=.756)
    disc('FFE8CD',0,.149,.039,.385,.067,n=8,edge=.016)
    rotunda(0,.16,.099,.265,.29,k)
    disc(GOLD,0,.16,.642,.071,.114,.008,12)
    ball(GOLD,0,.16,.752,.022)
    for sign in (-1,1):
        palm(sign*.552,.216,.531)
        disc(CREAM,.286*sign,.067,.09,.069,.392,.061,12)
        ball('#'+chroma[k],sign*.286,.067,.479,.085,.086,.107)
        ball(GOLD,sign*.286,.067,.59,.016)
    arch(GOLD,0,-.109,.083,.142,.206,.047)
    arch(INK,0,-.137,.088,.108,.169)
    for j in range(5):
        box('FFEEC7',0,-.141-.082*j,.026,.15,.072,.063)
    flag(.444,-.316,0,k,1.29)

def pumpkin(x,y,s,main=False):
    with place(x,y,.007,s):
        for i in range(9):
            a = tau*i/9
            ball(('FF7613','FF8B12')[i%2],.196*cos(a),.196*sin(a),.244,.151,.151,.258)
        rod('6C6426',(0,0,.432),(.054,0,.643),.058,.036)
        ball('#AADC15',.114,-.038,.526,.137,.095,.044)
        if main:
            arch(WOOD,0,-.324,.017,.177,.269,.067,.013)
            arch('65342A',0,-.37,.037,.127,.207)
            ball(GOLD,.038,-.385,.137,.017)
            for sign in (-1,1):
                x = sign*.167
                ball(WOOD,x,-.284,.256,.066,.049,.064)
                ball('!FFD520',x,-.324,.256,.044,.031,.046)
                box(WOOD,x,-.355,.213,.012,.007,.091,.002)
                box(WOOD,x,-.355,.257,.087,.007,.012,.002)

def patch(k):
    pumpkin(-.118,.189,1.11,True)
    pumpkin(.319,-.019,.561)
    pumpkin(-.456,-.186,.426)
    fence(.046,.436,5)
    fence(-.628,.339,4)
    pine(-.556,.208,.415,5)
    prop('sack',.516,-.198,.883)
    flag(.432,-.347,.008,k,1.17)

def bridge(k):
    disc('=32D2CB',0,.01,.002,.591,.018,n=27,ratio=.792)
    for i in range(13):
        x = (i-6)*.081
        box(LIGHTWOOD,x,-.063,.043+.114*cos(pi*x),.078,.31,.046)
    for sign in (-1,1):
        for i in range(7):
            x = (i-3)*.162
            z = .082+.114*cos(pi*x)
            disc('AF1645',x,.148*sign-.063,z,.022,.125,n=10)
            ball(GOLD,x,.148*sign-.063,z+.136,.028)
            if i<6:
                rod('#'+chroma[k],(x,.148*sign-.063,z+.111),
                    (x+.162,.148*sign-.063,.193+.114*cos(pi*(x+.162))),.019)
        x = .244*sign
        disc('AF1645',x,.219,.017,.036,.539,n=10)
        disc(INK,x,.219,.009,.061,.082,n=10)
        oak(sign*.511,.198,.492,k)
    box('C5234D',0,.223,.437,.676,.091,.039)
    box('#'+chroma[k],0,.222,.533,.771,.109,.073)
    box(INK,0,.221,.599,.828,.147,.036)
    box(GOLD,0,.16,.491,.069,.028,.132)
    flag(.562,-.213,.033,k,1.17)

def camp(k):
    ball('93D6E8',-.049,.145,.012,.377,.377,.422,detail=3)
    for i in range(4):
        n = 17-2*i
        r = (.343,.319,.271,.191)[i]
        for j in range(n):
            with place(-.049,.145,0,rz=(j+.5*(i%2))*tau/n):
                box('F6FFFF',0,r,i*.093,tau*r/n*.96,.114,.091,.011)
    disc('F5FFFF',-.049,.145,.353,.22,.087,.099,16,.016)
    disc('#'+shine[k],-.049,.145,.428,.109,.039,.084,16,.008)
    disc(LIGHTWOOD,-.049,.145,.463,.056,.053,n=14)
    disc('#'+shade[k],-.049,.145,.503,.073,.031,n=14)
    arch('#'+chroma[k],-.049,-.272,.003,.242,.218,.326,.016)
    arch(INK,-.049,-.444,.003,.157,.161,.036)
    for sign in (-1,1):
        pine(.53*sign,.218,.473,k)
        pine(.614*sign,-.021,.274,k)
    prop('bucket_empty',-.374,-.265,.916)
    flag(.364,-.21,0,k,1.46)

def forge(k):
    with place(-.066,.141,0,rz=-.169):
        box('544354',0,0,.006,.691,.538,.348,.028)
        box('#'+shade[k],0,0,.312,.778,.581,.122,.022,.721)
        box('#'+chroma[k],0,0,.41,.575,.467,.064,.018)
        for side in (-1,1):
            for j in range(4):
                box(('D34F32','F48446')[j%2],side*.24,-.279,.033+j*.071,.136,.121,.065,.011)
        arch(GOLD,0,-.284,.021,.318,.279,.07)
        arch(INK,0,-.337,.028,.253,.233,.042)
        for j in range(5):
            x = -.08+j*.04
            h = rand(.079,.127)+(.054 if j==2 else 0)
            layers('!FF5B08', [[(x+dx+r*cos(tau*i/9),-.352+r*sin(tau*i/9),.052+z*h)
                                for i in range(9)] for dx,r,z in
                                [(0,.034,0),(-.008,.043,.35),(.018,.019,.73),(.009,.004,1)]])
            ball('!FFF631',x,-.387,.078,.023,.013,.046)
        for z in (.053,.104):
            box('3D3447',0,-.409,z,.292,.014,.016,.003)
        # The smith's sign is a tiny forged anvil.
        profile = [(-.175,0),(.167,0),(.113,.074),(.113,.136),(.236,.181),(.236,.265),
                   (-.243,.265),(-.243,.169),(-.115,.139),(-.115,.083)]
        layers('444A64',[[(x,y,z+.466) for x,z in profile] for y in (.121,-.111)],.013)
        box('*A9B3C5',0,0,.704,.503,.273,.061,.012)
        rod('*99A9C0',(.233,0,.688),(.449,0,.762),.102,.009,9)
        box('A74932',-.332,.103,.357,.135,.159,.379,.012)
        box('63374C',-.332,.103,.712,.186,.187,.071,.011)
    prop('resource_stone',.458,.281,.557,-.5)
    prop('barrel',-.518,-.146,.846)
    flag(.384,-.329,.007,k,1.202)

def star(x,y,z,r):
    pts = []
    for i in range(10):
        t = i*pi/5
        s = r if i%2==0 else r*.48
        pts.append((x+s*sin(t),z+s*cos(t)))
    layers(GOLD,[[(u,v,w) for u,w in reversed(pts)] for v in (y+.012,y-.012)],.004)

def wizard(k):
    with place(-.003,.125,0):
        disc('8163A4',0,0,.002,.329,.092,.301,11,.013)
        disc('F3D6FC',0,0,.081,.285,.312,.236,11,.013)
        arch('482A74',0,-.252,.045,.174,.249,.105)
        arch('#'+chroma[k],0,-.312,.065,.124,.184,.033)
        ball(GOLD,.04,-.343,.14,.019)
        for side in (-1,1):
            with place(rz=1.05*side):
                arch(INK,0,-.26,.138,.094,.124,.047)
                arch('!FFBE36',0,-.293,.151,.058,.086)
        disc('#'+shade[k],0,0,.361,.436,.046,.449,20,.014)
        spec = [(0,.383,.431,0),(0,.436,.313,0),(.026,.56,.232,.034),(.011,.708,.158,.27),
                (-.065,.817,.113,.74),(-.169,.868,.079,1.30),(-.249,.861,.046,1.88),
                (-.308,.802,.021,2.42)]
        layers('#'+chroma[k],[[(x+r*cos(tau*i/18)*cos(a),r*sin(tau*i/18),z+r*cos(tau*i/18)*sin(a))
                               for i in range(18)] for x,z,r,a in spec],.004)
        disc(GOLD,0,0,.446,.321,.061,.292,19)
        star(.039,-.292,.53,.105)
        ball(GOLD,-.298,0,.781,.057)
    for x in (-.478,.505):
        mineral(x,.197,.003,.356,k)
        mineral(x-.075,-.028,.002,.201,k)
    flag(.423,-.291,.007,k,1.111)

def mill(k):
    disc('=2EDCF0',.096,.006,.001,.496,.032,n=22,ratio=.831)
    cabin(-.164,.176,.031,1.039,k,-.106)
    pine(.449,.353,.419,k)
    pine(-.518,.284,.472,k)
    with place(.199,-.107,.33,rx=pi/2):
        for z in (-.091,.089):
            ring('733820',0,0,z,.265,.029,24)
            for i in range(8):
                a = i*pi/4
                rod(LIGHTWOOD,(0,0,z),(.263*cos(a),.263*sin(a),z),.019, n=7)
        for i in range(16):
            with place(rz=i*pi/8):
                box('BA6129',0,.271,-.125,.098,.053,.247)
        disc(GOLD,0,0,-.157,.061,.314,n=12)
        disc(INK,0,0,.149,.037,.033,n=12)
    prop('resource_lumber',-.444,-.201,.573,.06)
    flag(.531,-.204,.004,k,1.18)

def kraken(k):
    with place(-.067,.116,.003):
        for i in range(8):
            with place(rz=i*pi/4+.196):
                rings = []
                for j in range(16):
                    t = j/15
                    curl = .151+.039*(i%2)
                    a = atan2(3*curl*t*t-.024*tau*sin(t*tau),.32*1.775*cos(1.775*t))
                    x,y = .236+.32*sin(1.775*t),.065*sin(pi*t)
                    z = .062+curl*t**3+.024*cos(t*tau)
                    r = .103-.065*t
                    rings.append([(x-r*sin(b)*sin(a),y+r*cos(b),z+r*sin(b)*cos(a))
                                  for b in [n*tau/12 for n in range(12)]])
                    if j in (8,11,14):
                        ball('FFA79D',x-r*.903*sin(a),y-.009,z+r*.903*cos(a),.022)
                layers('#'+chroma[k],rings)
                ball('#'+chroma[k],x,y,z,r)
        ball('#'+chroma[k],0,0,.335,.353,.322,.34,3)
        for sign in (-1,1):
            ball('F2F7FF',sign*.134,-.259,.337,.109,.092,.13)
            ball(INK,sign*.134+.017,-.334,.34,.069,.054,.086)
            ball('FFFFFF',sign*.134-.005,-.382,.384,.021)
            ball('FE8CAA',sign*.201,-.242,.239,.041,.02,.021)
        ringcolor = 'FB723B'
        with place(0,-.32,.258,rx=pi/2):
            disc(INK,0,0,0,.035,.037,n=14)
            ring(ringcolor,0,0,.044,.036,.015)
        with place(-.08,.006,.601,ry=-.237):
            disc(INK,0,0,0,.196,.068,.217,20,.007)
            disc(CREAM,0,0,.053,.198,.106,.158,20,.009)
            disc('F13333',0,0,.095,.205,.036,.179,20)
            disc(CREAM,0,0,.154,.158,.028,.146,20,.009)
            ball(GOLD,0,0,.19,.036)
    prop('barrel',.601,.161,.882,.16,z=-.052)
    flag(.438,-.339,.008,k,1.21)

def sphinx(k):
    with place(-.084,.095,0,rz=-.207):
        box('E49645',0,0,.003,.737,.869,.074,.019)
        box('FFE1A1',0,.136,.069,.434,.502,.307,.056)
        for sign in (-1,1):
            x = sign*.166
            box('FFD18C',x,-.222,.077,.154,.418,.133,.036)
            for i in (-1,0,1):
                ball('FFE395',x+.044*i,-.42,.105,.034,.047,.041)
            for i in range(7):
                box('#'+chroma[k] if i%2 else '165376',.236*sign,-.074,.218+i*.069,.145,.266,.075,.009)
            with place(.191*sign,-.066,.673,ry=.267*sign):
                disc(GOLD,0,0,0,.121,.197,.009,4,.008,pi/4)
        box('#'+chroma[k],0,-.067,.442,.617,.347,.276,.055)
        box('FFCA75',0,-.206,.317,.391,.303,.368,.062)
        for s in (-1,1):
            ball(INK,.09*s,-.351,.501,.032,.024,.042)
            ball(CREAM,.056*s,-.352,.41,.061,.034,.054)
        ball('743C35',0,-.386,.438,.034,.022,.024)
        box(GOLD,0,-.355,.582,.448,.042,.064,.011)
        ball('=1BC8DE',0,-.399,.619,.046,.033,.061)
    palm(.489,.111,.536)
    palm(-.53,.194,.438)
    flag(.378,-.302,.014,k,1.28)

def balloon(k):
    with place(-.041,.108,.026):
        box(WOOD,0,0,.013,.172,.162,.108,.013,1.19)
        box(LIGHTWOOD,0,0,.115,.224,.217,.031)
        for i in range(4):
            with place(rz=i*pi/2):
                rod(WOOD,(.089,.087,.124),(.099,.10,.427),.012)
        profile = [(.362,.107),(.448,.173),(.555,.267),(.671,.317),(.759,.329),
                   (.836,.307),(.913,.241),(.947,.181),(.971,.117)]
        for i in range(12):
            vertices,faces = [],[]
            for j,(z,r) in enumerate(profile):
                for u in range(5):
                    a = tau*(i+u/4)/12
                    d = r*(1+.058*sin(pi*u/4))
                    vertices.append((d*cos(a),d*sin(a),z))
                    n = len(vertices)-1
                    if j and u:
                        faces.append((n-6,n-5,n,n-1))
            solid('#'+chroma[k] if i%2 else CREAM,vertices,faces,smooth=True)
        disc(GOLD,0,0,.956,.147,.033,.093,16)
        disc('C66B20',0,0,.327,.083,.085,.147,12)
        disc(GOLD,0,0,.32,.105,.034,n=12)
    prop('crate_A_big',.406,.098,.703,-.221)
    prop('crate_A_small',.559,-.129,.742,.132)
    fence(-.638,.263,4)
    pine(-.551,.04,.404,5)
    flag(-.463,-.221,.002,k,1.34)

def fountain(k):
    x,y = .011,.079
    disc('B75683',x,y,.002,.515,.068,.582,16,.012)
    disc(CREAM,x,y,.065,.593,.053,.575,16,.011)
    disc('=17BDDB',x,y,.113,.531,.018,n=32)
    ring(GOLD,x,y,.124,.557,.017)
    disc('FFEACA',x,y,.128,.159,.224,.066,12)
    for i in range(8):
        a = i*pi/4
        points = [(.104+.316*j/8,.407+.054*sin(j*pi/8)-.279*(j/8)**2) for j in range(9)]
        for (r,z),(s,h) in zip(points,points[1:]):
            rod('=5DE5F6',(x+r*cos(a),y+r*sin(a),z),(x+s*cos(a),y+s*sin(a),h),.014)
        ball('F4FFFF',x+.426*cos(a),y+.426*sin(a),.139,.043,.043,.024)
        with place(x,y,.371,rz=a):
            with place(0,.155,0,rx=-.436):
                ball('#'+chroma[k],0,0,0,.083,.199,.062)
            with place(0,.087,.065,rx=-.928):
                ball('#'+shine[k],0,0,0,.082,.164,.057)
    ball(GOLD,x,y,.564,.076)
    for sign in (-1,1):
        oak(sign*.477,.405,.387,k)
    flag(.517,-.246,.015,k,1.11)

def lift(k):
    peak(-.316,.298,.718)
    peak(.311,.368,.496)
    for x in [-.614,.585]:
        z = .569+.203*x
        disc(INK,x,.064,0,.046,z,.026,8)
        disc(CREAM,x,.064,0,.075,.119,.064,8)
        box(WOOD,x,.064,z,.086,.281,.048)
        pine(x+.046,-.171,.26,k)
    for y in (-.037,.172):
        rod('29324D',(-.652,y,.476),(.652,y,.741),.013)
    with place(.024,-.101,.108,rz=.132):
        rod(GOLD,(0,.04,.33),(0,.043,.522),.018)
        box(GOLD,0,.043,.494,.13,.06,.045)
        box('#'+chroma[k],0,0,0,.421,.321,.33,.043)
        box('205489',0,0,.107,.434,.332,.187,.029)
        for side in (-1,1):
            box('6DDEFF',.096*side,-.169,.141,.141,.013,.127,.006)
            for j in (-1,1):
                box(GOLD,.183*side,.125*j,.088,.033,.044,.211)
        box('#'+shade[k],0,0,.277,.466,.356,.066,.017)
        box('EEFFFF',0,0,.327,.445,.318,.034,.014)
    flag(.311,-.249,.006,k,1.161)

SECOND = [town,shrine,village,ship,oasis,patch,bridge,camp]
THIRD = [forge,wizard,mill,kraken,sphinx,balloon,fountain,lift]

def additional(k,variant):
    (SECOND if variant==1 else THIRD)[k](k)
