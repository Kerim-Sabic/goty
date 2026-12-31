"""Frostveil. Geometry is authored in metres in the wardrobe's neutral pose."""
from stage import *
from math import atan2
from sculpt import material

WOOL='~FFE7BD'
SNOW='=EFFBFF'
SEAM='78432D'
NAVY='10214A'
TEAL='=006372'
ORANGE='=FF5416'
OX='AB112D'
BLUE='~2E5BAF'
PINE='=12654F'
PINK='=FA194C'
BIRCH='~DA873E'
BEAM='~7B3122'
SKY='=5ACAF6'
ICE='=A9F9FF'
GLOW='!6BFEE9'
LILAC='=7357CC'
BRUSH='*95B9E8'

def jump(f):
    return beat(f,5.5,3.1)

def hero_motion(rig,i,f):
    lift=rise(f)
    rig.rotation_euler.z=(.186,-.137,-.189,.161,.175,-.136,.123,.16)[i]*(1-lift)
    if i==2:
        rig.location.x=-.063*lift
        rig.rotation_euler.y=-.061*lift
    if i==6:
        rig.location.x=-.216*lift
        rig.location.z=.177*jump(f)
        rig.rotation_euler.y=-.093*jump(f)

def needle(x,y,z,r,c=SNOW):
    # Northern four-point navigational star.
    enamel(c,x,y,z,[(0,r),(.235*r,.219*r),(.812*r,0),(.235*r,-.219*r),
                     (0,-r),(-.235*r,-.219*r),(-.812*r,0),(-.235*r,.219*r)],.028,.004)

def thread(x,y,z,dx,dz,n,c=SNOW):
    for k in range(n):
        rod(c,(x+k*dx,y,z+k*dz),(x+k*dx+.019,y-.004,z+k*dz+.037),.008)

def fur(x,y,z,r,n,fluff,c=WOOL):
    for k in range(n):
        a=k*tau/n
        ball(c,x+r*sin(a),y-r*cos(a),z+.013*cos(a*6),
             fluff,fluff*.978,fluff*(1+.112*cos(4*a)))

def chevron(x,y,z,r,c):
    for s in S:
        rod(c,(x,y,z-r*.314),(x+r*s*.83,y+.032,z+r*.322),r*.155)

def mitt(sh,s,tint,border):
    with sh.group('handslot.r' if s<0 else 'handslot.l'):
        x=s*.537
        ball(tint,x,-.067,.689,.212,.316,.227,3)
        ball(tint,x,.082,.697,.177,.186,.196,3)
        ball(tint,x-s*.153,-.312,.709,.072,.089,.119)
        ring(border,x,-.044,.822,.192,.039)
        for j in (-1,0,1):
            ball(ICE,x+j*.042,-.388,.669-.025*abs(j),.014)

def hood():
    # Canvas dome, five stitched gores, ear warmers and a folded weather brim.
    ball(WOOL,0,.022,1.951,.63,.603,.461,3)
    for a in (-.89,0,.89):
        with place(0,.022,1.951,rz=a):
            for k in range(6):
                v=.232+k*.197
                rod('BC7D52',(0,-.61*cos(v),.467*sin(v)),(0,-.61*cos(v+.103),.467*sin(v+.103)),.009)
    disc(TEAL,0,0,1.894,.642,.132,.631,36,ratio=.964)
    ring(ORANGE,0,0,1.969,.638,.033)
    for s in S:
        with place(.522*s,-.015,1.716,ry=.28*s):
            ball(WOOL,0,0,0,.166,.362,.374)
            ball(TEAL,0,-.296,0,.112,.101,.168)
            ball(G,0,-.388,0,.05)
    ball(WOOL,0,-.428,1.903,.552,.295,.075,3)
    bezel(G,0,-.637,2.084,.142,.033)
    ball(NAVY,0,-.639,2.084,.141,.052,.138)
    needle(0,-.695,2.084,.125,ICE)
    disc(ORANGE,0,0,2.387,.079,.052,.065)

def librarian():
    # Wool tam, plume, bronze spectacles, topstitch.
    disc(NAVY,0,0,1.923,.618,.181,.615,42)
    ring(G,0,0,1.947,.618,.02)
    with place(-.066,0,2.163,ry=.153):
        ball(BLUE,0,0,0,.713,.623,.234,3)
        ball(WOOL,-.09,0,.27,.145)
    for a in range(-6,7):
        with place(0,0,2.036,rz=a*.184):
            box(SNOW,0,-.624,0,.059,.023,.031,.007)
    with place(-.432,-.258,2.035,ry=-.58):
        ball('=39C5D7',0,0,.267,.124,.051,.363)
        rod(H,(0,-.05,0),(0,-.05,.529),.016)
        for j in range(4):rod(SNOW,(0,-.054,.152+j*.085),(.076,-.049,.224+j*.085),.009)
    for s in S:
        bezel(G,.18*s,-.504,1.67,.165,.019)
        rod(G,(.34*s,-.504,1.68),(.499*s,-.076,1.715),.016)
    rod(G,(-.045,-.519,1.712),(.045,-.519,1.712),.023)

def book(sh):
    # Rounded folio with the cloth cover on the outside of the shoulders.
    for s in S:
        with sh.group('chest',lambda f,s=s:hinge((s*.231,.268,1.071),Y(s*.161*rise(f)))):
            with place(s*.119,.293,1.267,ry=-.321*s):
                x=.353*s
                box('=611D49',x,0,-.852,.814,.22,1.036,.035)
                box('FCE5AA',x,-.148,-.781,.732,.121,.93,.021)
                for j in range(3):
                    box(BIRCH,x+s*.373,-.092-.04*j,-.735,.019,.016,.843)
                for j in range(3):box('AE5F34',x,-.221,-.039*j,.575,.019,.015)
                needle(.599*s,-.234,-.237,.082,OX)
    with sh.group('chest'):
        knot('=9E2145',ICE)
        box(BEAM,0,-.28,.394,.409,.139,.568,.024)
        thread(-.165,-.353,.425,.052,0,7)
        for k in range(3):ball(H,0,-.386,.584+k*.139,.038)
    for s in S:mitt(sh,s,BLUE,ICE)

def speed():
    cap(TEAL,NAVY)
    ball('=068791',0,.176,2.031,.578,.721,.324,3)
    for s in S:
        with place(.52*s,-.117,1.992,ry=s*.822):
            for j in range(3):
                ball((ICE,SKY,NAVY)[j],.065*s*j,0,.131-j*.073,.067,.201,.229-j*.03)
    # Snow goggles rest above the eyes, leaving both brows visible.
    pts=[(-.479,.089),(-.357,.183),(0,.126),(.357,.183),(.479,.089),(.355,-.099),
         (.174,-.124),(0,-.046),(-.174,-.124),(-.355,-.099)]
    enamel(SNOW,0,-.576,2.024,pts,.114,.028)
    enamel('=15429E',0,-.646,2.024,[(x*.903,z*.821) for x,z in pts],.037,.014)
    for j in range(2):
        x=-.322+j*.106
        rod(ICE,(x,-.678,1.993),(x+.093,-.678,2.119),.018)

def scarf(sh):
    with sh.group('chest'):
        knot(PINK,SNOW)
        ring(PINK,0,-.028,1.163,.356,.077)
        chevron(0,-.341,.81,.286,ICE)
        chevron(0,-.342,.711,.286,SKY)
    for j in range(2):
        def trail(f,j=j):
            return hinge((-.26,.221,1.118),Y(.275*rise(f)+.085*sin(tau*f/6+j)*rise(f)))
        with sh.group('chest',trail):
            with place(-.209,.231+j*.084,1.12,s=.84,ry=.806+j*.451):
                box(PINK,0,0,-1.018,.238,.078,1.08,.019,.789)
                box(ICE,0,-.009,-1.033,.241,.082,.106,.014)
                for k in range(3):
                    box(SNOW if k==1 else SKY,(k-1)*.078,0,-1.164+.025*k,.058,.063,.145,.011)
                for z in (-.814,-.746):box(W,0,-.05,z,.236,.018,.029)

def builder():
    ball('~AB202A',0,0,2.049,.591,.606,.352,3)
    for s in S:
        ball(BEAM,.516*s,0,1.78,.153,.301,.315)
        ball(PINE,.546*s,-.208,1.799,.137,.136,.207)
    fur(0,0,1.993,.51,17,.145)
    for k in range(-2,3):
        with place(0,0,2.011,rz=k*.58):
            for j in range(3):
                a=.299+.226*j
                ball('~C73B37',0,-.596*cos(a),.394*sin(a),.039,.031,.059)
    box(PINE,0,-.65,1.918,.279,.088,.181,.026)
    chevron(0,-.709,2.008,.109,W)
    ball(PINE,0,0,2.417,.125)

def lodge(sh):
    with sh.group('chest'):
        box('~A72938',0,-.052,.428,.805,.48,.704,.048,.91)
        for s in S:
            box(NAVY,s*.212,-.305,.467,.105,.032,.647,.01)
            box(BIRCH,s*.214,-.329,.481,.023,.018,.612)
            rod('5F3121',(s*.262,-.344,.863),(s*.418,-.043,1.29),.056)
        for j in range(3):
            z=.517+.212*j
            box('462631',0,-.331,z,.756,.028,.075)
            box('B4673D',0,-.35,z+.021,.761,.014,.015)
            ball(G,0,-.37,z+.056,.038)
        knot(PINE,G)
    def wall():
        for j in range(6):
            z=j*.104
            rod(BEAM,(-.34,0,z),(.34,0,z),.064)
            for s in S:ball(BIRCH,.302*s,-.041,z,.041)
        box(G,0,-.079,.182,.273,.035,.278,.012)
        box('!FFB625',0,-.098,.207,.215,.032,.231)
        box(BEAM,0,-.124,.201,.024,.027,.236)
        box(BEAM,0,-.124,.301,.223,.024,.032)
        enamel(BIRCH,0,0,.551,[(-.332,0),(.332,0),(0,.297)],.115)
        for s in S:
            with place(0,0,.817,ry=s*.879):
                box(PINE,0,0,-.521,.105,.426,.547,.019)
                if s>0:box(SNOW,.073*s,0,-.521,.093,.43,.547,.023)
        box(OX,.235,.026,.686,.135,.127,.36,.015)
        box(SNOW,.235,.026,1.012,.19,.179,.061)
    with sh.group('chest'):
        with place(.766,.277,.988,rz=-.26):wall()
        for j in range(2):
            box(BEAM,.496,.23,.76+j*.117,.831,.182,.11,.015)
    for k in range(3):
        def puff(f,k=k):
            v=(f-4-k)/5
            return T(1+.18*v,.198,2.053+.39*v)@K(.001+beat(f,6.5+k,2.5)*(.117+.038*k))
        with sh.group(motion=puff):
            ball(SNOW,0,0,0,1)
            ball(SNOW,-.617,0,-.206,.648)

def outfit(sh,i):
    with sh.group('head'):
        if i<4:(hood,librarian,speed,builder)[i]()
        else:theatre_hat(i)
    if i==0:
        with sh.group('chest'):
            # Three layers of the buoyant rescue collar and waterproof jacket.
            for j,c in enumerate((ORANGE,SNOW,ORANGE)):
                ring(c,0,-.034,1.013+j*.087,.385,.101)
            for j in range(3):
                ball(G,0,-.332,.536+j*.141,.036)
            box(TEAL,0,-.31,.419,.585,.188,.145)
            jewel(0,-.375,.486,.069,SKY)
    elif i==1:book(sh)
    elif i==2:scarf(sh)
    elif i==3:lodge(sh)
    else:theatre(sh,i)

# NORTHERN THEATRE
# A continuous mint highlight and a warm brass pin recur across the evening looks.
AQUA='=00BBB6'
CERISE='=E82A77'
VELVET='~35257C'
DUSK='=333679'
PEARL='=D5FFFF'
LUME='!83FFF0'
FIR='~145551'
SILK='=8743C6'

def spear(c,x,y,z,r,height):
    disc(c,x,y,z,.012,height*.411,r,5)
    disc(c,x,y,z+height*.411,r,height*.589,.004,5)

def patron_helm():
    cap('*8BB5DB',NAVY)
    disc(DUSK,0,0,1.911,.632,.164,.579,40)
    for s in S:
        for j in range(3):
            with place((.453+.073*j)*s,-.244,1.933,ry=s*(.236+.381*j)):
                spear((SIL,AQUA,ICE)[j],0,0,0,.118,.675-.109*j)
                rod(LUME,(0,-.096,.122),(0,-.068,.381-j*.072),.014)
        ball(DUSK,.536*s,-.009,1.702,.103,.297,.365)
        for j in range(3):
            with place(0,0,2.052,rz=s*(j*.202+.227),ry=s*.58):
                box(AQUA,0,-.609,-.052,.087,.041,.149,.014)
    # A pierced marquise brow frames one cold fire.
    with place(0,-.568,2.186,ry=pi/4):
        for s in S:
            box(H,s*.184,0,-.199,.041,.074,.398)
            box(H,0,0,s*.184-.02,.402,.074,.04)
    needle(0,-.64,2.161,.163,LUME)
    ball(SIL,0,-.663,2.161,.052)

def organ_hat():
    # Two octaves of scallops frame an owl-like hood.
    disc(VELVET,0,0,1.912,.663,.233,.556,32)
    ball(VELVET,0,0,2.092,.546,.51,.285,3)
    ring(BRUSH,0,0,1.917,.67,.028)
    for s in S:
        with place(.247*s,-.562,1.976,ry=-s*.201):
            arc(SIL,0,0,0,.252,.032,.022,pi-.022)
            arc(SKY,0,-.016,0,.179,.026,.035,pi-.035)
        with place(.35*s,.024,2.191,ry=s*.559):
            spear(ICE,0,0,-.142,.128,.496)
    jewel(0,-.675,1.98,.131,LILAC)

def mirror_mask():
    # The eye mask is open below the brow, the two gold clips sit on its cheeks.
    cap(CERISE,'571955')
    for s in S:
        with place(.376*s,0,2.227,ry=s*.366):
            rod(SNOW,(0,0,-.109),(0,0,.362),.194,.016,4)
            rod(CERISE,(0,-.149,-.068),(0,-.043,.235),.092,.009,4)
            rod('40224C',(0,0,.302),(s*.063,0,.487),.04,.002)
        outline=[(.006,1.764),(.309,1.826),(.541,1.979),(.411,1.673),
                 (.297,1.576),(.327,1.713),(.122,1.702),(.016,1.623)]
        enamel(SNOW,0,-.507,0,[(s*x,z) for x,z in outline],.051,.009)
        ball(G,s*.399,-.548,1.758,.033)
        with place(.458*s,-.266,1.928,ry=.965*s):
            for j in range(3):spear((BRUSH,ICE,SILK)[j],.057*s*j,0,0,.073,.395-j*.053)
    needle(0,-.618,1.971,.139,SNOW)
    ball(G,0,-.644,1.966,.043)

def bass_hat():
    ball(FIR,0,.025,2.041,.606,.567,.403,3)
    fur(0,0,1.986,.499,16,.147)
    for s in S:
        # A turned wooden scroll and two tuning pegs.
        with place(s*.584,-.039,2.148,ry=s*.42):
            bezel(BEAM,0,0,0,.229,.084)
            bezel(BIRCH,0,-.069,0,.189,.027)
            disc(G,0,0,-.258,.072,.279,.05)
            ball(BIRCH,0,-.061,.011,.127)
            ball(G,0,-.167,.011,.059)
            for k in (-1,1):
                rod(G,(.19*k,0,.132),(.347*k,0,.174),.022)
                ball(NAVY,.327*k,0,.174,.041,.037,.068)
    for j in range(-2,3):
        with place(.091*j,-.071,2.391,ry=.24*j):
            ball(('=D85823',G)[j%2],0,0,0,.052,.068,.254-abs(j)*.061)
    jewel(0,-.619,2.017,.109,ORANGE)

def theatre_hat(i):
    (patron_helm,organ_hat,mirror_mask,bass_hat)[i-4]()

def aurora(sh):
    with sh.group('chest'):
        for k in range(4):
            with place(0,-.289-.026*k,.533+.153*k):
                enamel(BRUSH,0,0,0,[(-.327,.13),(.327,.13),(.272,0),(0,-.061),(-.272,0)],.091,.018)
                chevron(0,-.058,.021,.302,SIL)
        jewel(0,-.463,.957,.103,AQUA)
    for s in S:
        for k in range(4):
            # Fan pleats pivot individually at the throat.
            anchor=(.108*s,-.222+.087*k,1.026)
            with sh.group('chest',lambda f,k=k,s=s,p=anchor:hinge(p,Y(s*.23*rise(f)))):
                with place(*anchor,ry=s*(1.417-.178*k)):
                    l=.49+.073*k
                    enamel((DUSK,AQUA,SKY,LILAC)[k],0,0,0,[(-.076,0),(.051,0),(.126,l-.118),(0,l),(-.112,l-.116)],.123,.018)
                    rod(GLOW,(0,-.071,l),(.126,-.071,l-.118),.017)
    # Keep every joint shared as the arc rises and folds back.
    def curtain(f):
        v=ramp(f,1,4)-ramp(f,8,11.94)
        return T(0,.354,1.05+.461*v)@K(.001+v)
    with sh.group(motion=curtain):
        def point(u):
            return (-.91+1.94*u,0,1.227*sin(pi*u)-.367*u)
        for k in range(32):
            a,b=point(k/32),point((k+1)/32)
            dx,dz=b[0]-a[0],b[2]-a[2]
            rod(LUME,a,b,.027)
            with place(a[0]+dx/2,0,a[2]+dz/2,ry=-atan2(dz,dx)):
                box((AQUA,SKY,LILAC)[k//11],0,0,-.096,(dx*dx+dz*dz)**.5+.032,.052,.184,.007)
                box(ICE,0,-.032,-.161,(dx*dx+dz*dz)**.5+.035,.011,.027)

def pipes(sh):
    with sh.group('chest'):
        knot(VELVET,ICE)
        for k in range(-2,3):
            with place(0,-.043,.63,rz=.253*k):
                box(SIL,0,-.287,-.162,.081,.048,.404,.014)
                if k<2:box(D,.047,-.331,.093,.044,.036,.172)
    for s in S:
        for j in range(3):
            x=s*(.556+.193*j)
            z=.618+.077*j
            length=1.614-j*.29
            def note(f,s=s,j=j):
                idx=2-j if s>0 else j+3
                return T(0,0,.283*beat(f,2+idx*1.083,1.545))
            with sh.group('chest',note):
                disc('=4F80D3',x,.259,z,.095,length,.092,8)
                for h in (.063,.245,length-.163):
                    ring(SIL,x,.259,z+h,.096,.017,12)
                disc(ICE,x,.259,z+length-.136,.091,.143,.117,8)
                disc(NAVY,x,.259,z+length,.093,.012,n=8)
                box(NAVY,x,.163,z+length-.293,.092,.021,.109)
                rod(LUME,(x+.039,.17,z+.346),(x+.039,.17,z+length-.395),.012)
        with sh.group('chest'):
            for j in range(2):rod(G,(s*.324,.279,.838+j*.187),(s*1.022,.279,.838+j*.187),.049)

def mirror(sh):
    with sh.group('chest'):
        knot('=432878',CERISE)
        for s in S:
            rod(SNOW,(-.21*s,-.28,.981),(.168*s,-.311,.565),.044)
        needle(0,-.391,.755,.117,LUME)
    for j in range(-4,5):
        anchor=(j*.062,.281+.036*abs(j),1.112)
        with sh.group('chest',lambda f,j=j,p=anchor:hinge(p,Y(-.092*j*jump(f)))):
            with place(*anchor,ry=-.241*j):
                length=.889-j*.066
                vertices=[(-.049,.026),(.048,.042),(.151,-length+.266),(-.07,-length),(-.157,-length+.311)]
                enamel((SKY,LILAC,BRUSH)[j%3],0,0,0,vertices,.112,.016)
                enamel(ICE,0,-.067,0,[(-.036,-.19),(-.103,-length+.297),(-.061,-length+.107),(.091,-length+.271)],.025)
                rod(SNOW,(-.145,-.071,-length+.311),(-.07,-.071,-length),.017)
                rod(SIL,(-.07,-.071,-length),(.151,-.071,-length+.266),.018)

def bass(sh):
    with sh.group('chest'):
        # Maple soundboard, layered walnut sides and a circular sound hole.
        for s in S:
            for j in range(4):
                ball(WOOL,s*(.169+.118*j),-.177+.062*j,1.07+.024*j,.151)
        for y,c in [(-.261,BEAM),(-.305,BIRCH)]:
            ball(c,0,y,.615,.422,.164,.277,3)
            ball(c,0,y,.941,.33,.151,.255,3)
        bezel(G,0,-.465,.818,.146,.034)
        ball('24152F',0,-.482,.818,.128,.031,.128)
        box(BEAM,0,-.471,.526,.354,.066,.063,.016)
        for j in (-1,0,1):
            rod(H,(j*.064,-.519,.557),(j*.043,-.519,1.109),.009)
        for s in S:needle(s*.268,-.445,.671,.072,SNOW)
    for j in range(16):
        a=tau*j/16
        def snow(f,a=a):
            u=ramp(f,3,10)
            r=.361+.813*u
            return T(r*cos(a),.64*r*sin(a),.112+.078*sin(pi*u))@K(.001+beat(f,6.5,3.5))
        with sh.group(motion=snow):
            ball(ICE,0,0,0,.066)
            ball(SNOW,.056,-.019,.044,.039)

def theatre(sh,i):
    (aurora,pipes,mirror,bass)[i-4](sh)
