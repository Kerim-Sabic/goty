"""Ridge Post trail kit and articulated weather instruments."""
from math import sin,cos,pi,tau
from sculpt import finish, ball, box, place, rod, disc, ring, material
from insignia import enamel, jewel
from robes import cap, knot
import props

S=(-1,1)
G,H,C,W,D = '*FFB524','*FFE47A','*CF592B','=FFF7DF','181847'
A,B,M,Y,R = '=12CBEE','=1356DF','=0A9079','=FF9514','=FA2543'
GLASS='=37DFED'


def cloud(x,y,z,r,c=W):
    with place(x,y,z,s=r):
        for j in S:
            ball(c,j*.576,0,0,.49,.463,.432)
        ball(c,0,0,.17,.594)
        ball(c,0,0,-.09,.742,.45,.376)


def stripe(c,x,y,z,size):
    with place(x,y,z,s=size):
        for s in S:
            rod(c,(0,0,.46),(s*.44,0,-.15),.083)
        rod(c,(-.31,0,0),(.31,0,0),.06)


def pack():
    box('~677C29',-.204,.431,.5,1.12,.55,1.48,.095)
    for s in S:
        x=-.204+.36*s
        box('84422B',x,.423,.496,.128,.59,1.51,.04)
        with place(x,.4,2.078,rx=pi/2):
            ring('A45229',0,0,0,.206,.038)
    rod('~FF7B17',(-.895,.397,2.068),(.489,.397,2.068),.203)
    for x in (-.758,.346):
        rod('613029',(x,.397,2.068),(x+.084,.397,2.068),.214)
    box('996035',-.721,.22,.692,.27,.43,.595,.056)
    box(G,-.721,-.004,1.011,.082,.062,.105)
    for s in S:
        rod('82432C',(.211*s,-.215,1.156),(.19*s,-.266,.747),.052)
    knot(Y,M)


def sign():
    rod('74362A',(.54,-.16,.34),(.54,-.16,.984),.044)
    for h,sg,c in ((.776,1,R),(.932,-1,'~FFC141')):
        enamel(c,.54,-.231,h,[(a*sg,b) for a,b in ((-.22,.071),(.206,.071),(.319,0),(.206,-.071),(-.22,-.071))],.081)
        ball(H,.54,-.299,h,.035)


def barometer():
    with place(-.566,-.205,.703,ry=-.22):
        rod(G,(0,0,-.37),(0,0,.31),.045)
        with place(0,0,.48,rx=pi/2):
            ring(G,0,0,0,.236,.039)
            ball(B,0,0,0,.204,.204,.092,3)
            for j in range(9):
                ball(H,.173*cos(j*pi/8),.173*sin(j*pi/8),.15,.018)
            rod(Y,(0,0,.177),(.119,.091,.177),.027,.009)
            ball(W,0,0,.184,.04)
            ball(GLASS,0,0,.091,.215,.215,.082,3)


def canopy(s):
    with place(.121*s,.379,1.012,ry=.425*s):
        for j,c in enumerate((R,Y,A)):
            shape=[(s*x,z) for x,z in ((.014+j*.127,1.18),(.139+j*.127,1.18),(.014,.08))]
            enamel(c,0,-j*.016,0,shape,.094)
        rod(G,(.408*s,0,1.179),(0,0,.055),.032)
        rod(D,(.413*s,0,1.174),(0,0,1.174),.034)
        ball(G,.412*s,0,1.18,.062)


def bell():
    with place(-.581,-.235,.751,ry=-.215):
        ring(G,0,0,-.375,.246,.035)
        disc('*C55F24',0,0,-.37,.252,.184,.179,32)
        disc(G,0,0,-.209,.188,.173,.138,32)
        ball(C,0,0,-.044,.14,.14,.076)
        ball(D,0,0,-.386,.095)
        jewel(0,-.218,-.237,.071,M)


def dome(s):
    with place(0,0,1.993):
        # Two quarter spheres meeting on the meridian.
        from sculpt import layers
        layers(B, [[(s*(.602*cos(t)*cos(a)+.005),.58*cos(t)*sin(a),.55*sin(t))
              for a in [-pi/2+j*pi/24 for j in range(25)]]
              for t in [k*1.551/14 for k in range(15)]],.009)
        for j in range(12):
            a,b=j*pi/24,(j+1)*pi/24
            rod(G,(.029*s,-.58*cos(a),.55*sin(a)),(.029*s,-.58*cos(b),.55*sin(b)),.024)


def coil(s):
    from sculpt import layers
    with place(s*.759,.072,1.02,ry=.164*s):
        def vertex(t,r,z):
            return (s*(.354+r)*cos(t),(.384+r)*sin(t),.095*t+z)
        layers(A if s>0 else '=A578FF',[[vertex(j/6,r,z) for r,z in
              ((-.02,-.065),(.02,-.065),(.02,.065),(-.02,.065))] for j in range(-31,67)],.008)
        for j in range(-31,66):
            rod(H,vertex(j/6,0,.062),vertex((j+1)/6,0,.062),.011)
        cloud(*vertex(11,0,0),.143)


def sail():
    from sculpt import layers
    def point(t,q,y=0):
        return (-.281-.54*t-(1.1*q+.23)*sin(pi*t),.38+.27*sin(pi*q)+y,.262+t*2.199)
    layers(GLASS,[[point(j/22,k/8) for k in range(9)]+[point(j/22,k/8,.036) for k in range(8,-1,-1)] for j in range(23)],.008)
    for q,c in ((0,D),(.78,Y),(1,R)):
        for j in range(22):
            rod(c,point(j/22,q,-.04),point((j+1)/22,q,-.04),.042)
    for j in (6,11,16):
        rod(W,point(j/22,0),point(j/22,1),.023)


def bowl():
    disc(C,0,-.424,.483,.233,.363,.538,40,.033)
    ring(G,0,-.424,.846,.529,.043)
    disc('793521',0,-.424,.829,.502,.012)
    for s in S:
        with place(.53*s,-.41,.746,rx=pi/2):
            ring(G,0,0,0,.112,.032)
        ball(W,.541*s,-.14,.676,.141,.145,.135)
    cloud(0,-.893,.728,.112)


def loaf():
    ball('~EF8928',0,-.441,.857,.411,.355,.186,3)
    for j in range(-1,2):
        with place(.156*j,-.546,1.016-.022*j*j,rz=-.267):
            ball('FFF1BB',0,0,0,.037,.147,.029)


def goggles(i):
    for s in S:
        r=.174 if i==2 or s<0 else .111
        with place(s*.211,-.55,2.027,rx=pi/2):
            ring(D,0,0,0,r,.054)
            ring(G,0,0,.029,r,.024)
            ball(A if i==2 else '=FF2188',0,0,.028,r,r,.098,3)
            ball(W,-.049,.06,.11,.041,.033,.023)
    rod(G,(-.15,-.528,2.051),(.133,-.528,2.051),.041)


def dress(i,role,sc,rig):
    parts=props._show_meshes(role,set(),sc)
    for obj in parts:
        if obj.name=='Barbarian_Round_Shield':
            obj.hide_render=True
    joints=[]
    def bind(bone,fn,move=None):
        start=len(parts)
        props._build_group(sc,rig,bone,parts,fn)
        if move:
            joints.append((move,parts[start:]))

    def hat():
        if i==0:
            cap('~537E23','82462C')
            disc('82462C',0,0,1.906,.626,.091,.607,40)
            disc('~829F2B',0,0,1.848,.724,.073,.661,36)
            stripe(W,0,-.619,2.087,.31)
            for k in range(2):
                with place(.427,-.177,2.079,ry=.527+k*.43):
                    ball((R,Y)[k],0,0,.252,.082,.036,.319)
        elif i==1:
            disc(B,0,0,1.953,.647,.437,.082,32)
            ring(G,0,0,1.98,.643,.037)
            cloud(.136,0,2.407,.369)
            for s in S:
                cloud(.365*s,-.314,2.02,.235)
                ball(A,.661*s,-.273,1.821,.057,.057,.105)
            jewel(0,-.651,2.035,.139,Y)
        elif i in (2,6):
            cap(R if i==2 else '=763EE3',D)
            goggles(i)
            for s in S:
                with place(.547*s,-.059,1.927,ry=1.26*s):
                    for j,c in enumerate((Y,W,R) if i==2 else (A,W,'=E422AE')):
                        ball(c,-.09*s*j,0,.143,.074,.096,.272-j*.031)
        elif i==3:
            for j in range(14):
                a=j*tau/14
                ball('~FFF3C9',.492*cos(a),.48*sin(a),1.992,.154)
            ball('~AF321B',0,0,2.127,.552,.516,.351)
            ball(W,.19,0,2.477,.156)
            for s in S:
                with place(.545*s,-.142,2.068,rx=pi/2):
                    ring('*C27E3A',0,0,0,.218,.088)
                    ball(G,0,.012,.018,.09)
        elif i==4:
            disc(W,0,0,1.849,.661,.16,.627,40)
            ring(G,0,0,1.859,.653,.025)
            jewel(0,-.635,1.936,.118,R)
            for s in S:
                with place(s*.539,-.132,1.961,ry=s*.89):
                    for j,c in enumerate((G,W,B)):
                        ball(c,.075*j,0,.149,.066,.105,.237-.041*j)
            ball(D,0,0,1.996,.583,.563,.403,3)
        elif i==5:
            for j in range(4):
                with place(-.052*j,0,1.923+.167*j,ry=-.055*j):
                    disc(D,0,0,0,.643-.116*j,.244,.492-.116*j,40)
                    ring(G,0,0,.022,.649-.116*j,.025)
            cloud(-.351,0,2.573,.245)
            jewel(0,-.63,1.989,.12,A)
        else:
            disc(W,0,0,1.878,.576,.416,.661,40)
            ring(C,0,0,1.937,.575,.043)
            for j in range(7):
                ball('~FFFBEB',.452*cos(tau*j/7),.428*sin(tau*j/7),2.372,.282)
            cloud(0,0,2.504,.461)
            cloud(0,-.641,2.102,.127,C)
    bind('head',hat)
    if i==0:
        bind('chest',pack)
        def trailpost():
            with place(.297,-.302,-.327,s=.962):
                sign()
        # The lowered sign is planted while the arm raises the route pointer.
        before=set(sc.objects)
        trailpost()
        finish()
        parts.extend(obj for obj in sc.objects if obj not in before)
        def pointer():
            rod('~85412C',(-.543,-.153,.402),(-.672,-.153,1.071),.035)
            enamel('=FC6719',-.66,-.18,1.034,[(-.326,.036),(-.076,.177),(-.08,.088),(.108,.053),(.08,-.074),(-.102,-.038),(-.113,-.116)],.095)
        bind('handslot.r',pointer)
        for s in S:
            bind('upperarm.r' if s<0 else 'upperarm.l',lambda:props._pauldron(s,'~83A83F',Y))
    elif i==1:
        bind('handslot.r',barometer)
        bind('chest',lambda:cloud(0,-.242,1.089,.424))
        bind('chest',lambda:disc(G,.478,-.282,.604,.119,.217,.172,24))
        bind('chest',lambda:ball(A,.481,-.282,1.026,.068,.068,.089),'drop')
    elif i==2:
        bind('chest',lambda:knot(Y,A))
        for s in S:
            bind('chest',lambda:canopy(s),('Y',s*.64,(s*.121,.379,1.012)))
    elif i==3:
        for s in S:
            bind('chest',lambda:cloud(.309*s,-.165,1.077,.279,'~FFF2D0'))
        bind('handslot.r',bell)
    elif i==4:
        def deck():
            disc(W,0,0,1.036,.634,.135,.674,40)
            for j in range(16):
                a=tau*j/16
                rod(G,(.63*cos(a),.63*sin(a),1.154),(.63*cos(a),.63*sin(a),1.279),.021)
            ring(G,0,0,1.278,.635,.028)
            jewel(0,-.632,1.129,.117,B)
        def sunrise():
            ball('!FFB127',0,-.106,2.087,.218,.156,.216,3)
            for j in range(-3,4):
                with place(0,-.106,2.087,ry=.49*j):
                    rod(Y,(0,0,.235),(0,0,.314),.038,.008)
            cloud(0,-.203,1.944,.298)
        bind('head',sunrise,'sun')
        bind('chest',deck)
        for s in S:
            bind('upperarm.r' if s<0 else 'upperarm.l',lambda:props._pauldron(s,W,B))
        for s in S:
            bind('head',lambda:dome(s),('Y',s*1.137,(.582*s,0,1.993)))
    elif i==5:
        bind('chest',lambda:knot(B,A))
        def bow():
            for s in S:
                with place(.839+s*.123,-.302,.822,ry=s*-.546,rx=pi/2):
                    ring(W,0,0,0,.104,.042)
            cloud(.839,-.344,.822,.103)
        bind('chest',bow,'knot')
        for s in S:
            bind('chest',lambda:coil(s),('Z',s*.815,(s*.621,.109,1.02)))
    elif i==6:
        bind('chest',lambda:knot(R,A))
        bind('chest',sail,('Y',.354,(-.281,.38,.262)))
    else:
        bind('chest',lambda:box(W,0,-.289,.296,.45,.129,.886,.044,.766))
        bind('chest',bowl)
        bind('chest',loaf,'loaf')
        bind('chest',lambda:cloud(0,-.532,1.044,.421),'burst')
    if i in (1,6):
        shader=material(GLASS).node_tree.nodes.get('Principled BSDF')
        shader.inputs['Transmission Weight'].default_value=.57
        shader.inputs['Roughness'].default_value=.17
    return parts,joints
