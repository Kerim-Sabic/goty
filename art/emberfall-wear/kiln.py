"""Fired enamel, smoke, volcanic glass and articulated workshop animals."""
from stage import *
from sculpt import material
CL='=CF4927'
INK='22203B'
CO='=143CAA'
SUN='!FF9D13'
ICE='=28E6F9'
RUB='=DF0C39'
VL='=8435C9'
IV='=FFF7DE'

def facet(c,x,y,z,r):
    disc(c,x,y,z-r,.012,r*.88,r*.59,6)
    disc(c,x,y,z-r*.12,r*.59,r*1.12,.012,6)

def pot(x,y,z,r,c):
    with place(x,y,z,s=r):
        disc(c,0,0,0,.55,.62,1,28)
        disc(c,0,0,.62,1,.39,.69,28)
        ring(H,0,0,1.02,.7,.09)
        disc(D,0,0,1,.62,.02)
        ring(J,0,0,.48,.91,.074)

def outfit(sh,i):
    group=sh.group
    with group('head'):
        if i==0:
            # Turned porcelain kettle helmet with a pierced handle.
            cap(IV,CO)
            ring(CO,0,0,2.14,.56,.021)
            disc(CO,0,0,2.32,.42,.087,.31,32)
            arc(G,0,0,2.39,.156,.04,0,pi)
            for j in range(-3,4):
                a=j*.39
                with place(.591*sin(a),-.59*cos(a),2.047,rz=a,ry=.59):
                    ball(CO,0,0,0,.051,.028,.101)
            jewel(0,-.61,1.927,.102,ICE)
        elif i==1:
            disc(D,0,0,1.91,.78,.075,.72,40)
            disc(INK,0,0,1.98,.592,.36,.288,28)
            ring(J,0,0,2.046,.562,.042)
            ring(G,0,0,1.927,.773,.017)
            for j in range(3):
                ball(('37315F','655391','998AC7')[j],-.121*j,0,2.38+.15*j,.18-j*.033)
            for s in S:
                ball(G,s*.708,0,1.865,.058)
                rod(J,(s*.71,0,1.82),(s*.71,0,1.53),.028,.076)
            jewel(0,-.603,2.091,.119,IV)
        elif i==2:
            cap(INK,C)
            for s in S:
                with place(.414*s,-.263,2.187,ry=s*.57):
                    for j in range(3):
                        ball(C if j==1 else D,s*j*.083,0,.03-j*.077,.096,.16,.314)
                bezel(C,.227*s,-.529,2.062,.168,.042)
                ball('=166076',.227*s,-.523,2.062,.145,.075,.146)
                ball(IV,.227*s-.048,-.599,2.123,.027)
            enamel(YELLOW,0,-.618,1.937,[(-.131,0),(0,-.114),(.131,0)],.109)
        elif i==3:
            ball(CL,0,0,2.049,.604,.573,.372,3)
            for j in range(3):ring('=FF8543',0,0,1.93+j*.13,.583-j*.023,.047)
            ball(J,0,0,2.428,.14,.14,.105)
            for s in S:bezel(J,.534*s,-.182,2.076,.192,.064)
            jewel(0,-.613,2.036,.126,J)
        else:glass_hat(i)
    if i==0:
        with group('chest'):
            box('905039',0,-.28,.296,.513,.168,.756,.04,.73)
            for s in S:
                rod('713929',(.134*s,-.333,.91),(.277*s,-.133,1.23),.043)
                for j in range(3):
                    ball(CO,.392*s,-.095,.94+j*.094,.231,.29,.109)
                    ball(IV,.392*s,-.097,.966+j*.094,.211,.3,.106)
            box('C27539',0,-.382,.457,.338,.045,.236,.023)
            jewel(0,-.412,.69,.091,ICE)
    elif i==1:
        with group('chest'):
            knot(J,IV)
            for s in S:
                for j in range(4):
                    with place(s*(.382+.068*j),.12+.057*j,1.053,ry=s*.38):
                        disc(D,0,0,0,.123,.27+.102*j,.092)
                        ring(C,0,0,.267+.102*j,.092,.018)
        # Keep the brush gripped through wrist rotation using the live hand slot.
        bone=sh.rig.pose.bones['handslot.r']
        rest=sh.rig.matrix_world@bone.head
        def brush(f):
            point=sh.rig.matrix_world@bone.head
            return Matrix.Translation(point)@Y(-.43*rise(f))@Matrix.Translation(-rest)
        with group(motion=brush):
            rod(G,(-.586,-.275,.308),(-.586,-.275,1.43),.045)
            rod(D,(-.586,-.275,1.23),(-.586,-.275,1.422),.076)
            rod(IV,(-.586,-.275,1.42),(-.586,-.275,1.682),.103,.012)
    elif i==2:
        with group('chest'):knot(C,ICE)
        for s in S:
            with group('chest',lambda f,s=s:hinge((0,.282,1.12),Y(-s*.326*rise(f)))):
                for j in range(3):
                    with place(0,.28+.055*j,1.12,ry=-s*(.48+j*.286)):
                        box(C,0,0,-1,.18,.073,1,.03)
                        for k in range(4):box(INK,0,-.046,-.91+.12*k,.115,.022,.058)
    elif i==3:
        for s in S:
            with group('handslot.r' if s<0 else 'handslot.l'):
                ball(CL,.466*s,-.125,.666,.229,.238,.254)
                ball('=FF813D',.375*s,-.293,.733,.093)
                ring(J,.466*s,-.125,.812,.19,.04)
        with group('chest',lambda f:hinge((0,-.401,.687),Y(tau*ramp(f,1,11)))):
            bezel(G,0,-.401,.687,.224,.043)
            for j in range(6):
                a=tau*j/6
                rod(H,(0,-.41,.687),(.22*cos(a),-.41,.687+.22*sin(a)),.027)
            jewel(0,-.46,.687,.087,J)
    else:glass_body(sh,i)

YELLOW='=FF9D12'

def mascot(sh,i,solo=False):
    def carry(f):
        h=rise(f)
        if solo:return Z(-.34)
        if i==0:return T(1.03-.16*h,-.32,.059+.079*h)@Z(-.49)@K(.716)
        if i==1:return T(1.16-.04*h,-.21,.36+.81*h)@Z(-.38)@K(.64)
        if i==2:return T(1.056,-.31,.024+.245*beat(f,7,3))@Z(-.553)@X(-.98*beat(f,3,2))@K(.761)
        if i==3:return T(1.08,-.19,.283)@Z(-.42)@Y(.196*sin(tau*f/6))@K(.68)
        return drift(i,f)
    def part(anim=lambda f:K(1)):
        return sh.group(motion=lambda f:carry(f)@anim(0 if solo else f))
    with part():
        if i==0:
            ball(CL,0,.109,.286,.387,.349,.274)
            ring(J,0,.109,.25,.364,.031)
            for s in S:
                for y in (-.104,.287):ball('=FE9A50',s*.23,y,.125,.133)
            ball('=FC9644',0,-.201,.44,.316,.279,.273)
            if solo:pot(0,.105,.526,.196,IV)
        elif i==1:
            ball(D,0,0,.318,.174,.16,.262)
            ball('46345B',0,-.095,.522,.306,.266,.256)
            for s in S:
                rod(D,(.121*s,0,.663),(.228*s,0,.864),.019)
                ball(SUN,.228*s,0,.864,.05)
        elif i==2:
            ball('=DF4921',0,0,.36,.29,.272,.276)
            ball(IV,0,-.133,.329,.193,.159,.218)
            ball(INK,0,-.065,.618,.318,.29,.288)
            rod(YELLOW,(0,-.316,.581),(0,-.487,.546),.081,.008)
            for s in S:
                ball(C,.256*s,0,.407,.087,.17,.17)
                ball(YELLOW,.123*s,-.049,.099,.063,.135,.071)
            ball(R,0,.018,.892,.055,.067,.109)
        elif i==3:
            ball('=F97017',0,0,.334,.214,.191,.293)
            ball('=FF8228',0,-.054,.599,.378,.256,.248)
            for s in S:
                for z in (.151,.413):ball(CL,.207*s,-.049,z,.113,.099,.072)
                ball(J,.236*s,-.217,.572,.066)
            arc(CL,.191,.069,.391,.294,.065,-pi*.83,pi*.11)
            for j in range(3):ball(H,(j-1)*.108,-.171,.801-.029*abs(j-1),.039)
        else:glass_pet(i)
        z,y=[(.45,-.444),(.541,-.338),(.64,-.326),(.625,-.294),(.53,-.31),(.52,-.279),(.53,-.343),(.505,-.323)][i]
        for s in S:
            eye(.129*s,y,z,.054)
            ball('FF7361',.19*s,y+.041,z-.058,.043,.027,.021)
    if i==1:
        for s in S:
            with part(lambda f,s=s:hinge((.095*s,0,.34),Z(s*.62*sin(tau*f/4)))):
                for j in range(2):
                    with place(.305*s,.045,.41,ry=s*(.596+j*1.63)):
                        ball(VL,0,0,.143,.196,.062,.359)
                        ball(J,0,-.055,.188,.121,.036,.19)
                        ball(H,0,-.09,.231,.044)
    if i==5:
        for j in range(-2,3):
            with part(lambda f,j=j:hinge((.12*j,0,.342),Y(.33*sin(f*tau/6+j)))):
                rod(VL,(j*.118,0,.344),(j*.143,-.03,.09),.046)
                ball(P,j*.143,-.03,.09,.061)
    if i==6:
        with part(lambda f:hinge((.173,.142,.22),Y(.382*sin(tau*f/6)))):
            with place(.199,.124,.204,ry=.65):
                ball(INK,0,0,.257,.154,.123,.281)
                ball(RUB,0,0,.486,.112,.098,.111)
    if not solo:effects(sh,i,part)

def effects(sh,i,part):
    if i==0:
        def offer(f):
            h=rise(f)
            return T(-.193*h,-.189*h,.875*h)
        with part(offer):
            pot(0,.105,.526,.247,IV)
            bezel(CO,.24,.08,.699,.083,.024)
        with part(lambda f:offer(f)@hinge((0,-.174,.692),K(.001+rise(f)))):
            star(0,-.174,.692,.126,CO)
    if i==1:
        for j in range(7):
            x,z=-1.022+.318*j,1.075+.176*sin(j*.792)
            with sh.group(motion=lambda f,x=x,z=z,j=j:hinge((x,-.71,z),K(.001+.999*beat(f,3+j*.56,2.15)))):
                ball('464475',x,-.71,z,.084)
        with sh.group(motion=lambda f:hinge((.713,-.57,1.673),K(.001+.999*beat(f,8,3)))):
            with place(.713,-.57,1.673,ry=.715):
                ball(J,0,0,0,.121,.037,.226)
                rod(H,(0,-.038,-.237),(0,-.038,.191),.012)
    if i==2:
        with sh.group():ball(D,.696,-.45,.157,.145,.143,.128,1)
        with sh.group(motion=lambda f:hinge((.696,-.45,.184),K(.001+rise(f)))):
            facet(ICE,.696,-.45,.351,.207)
    if i==3:
        with sh.group(motion=lambda f:T(1.08,-.19,.036)@Y(.17*sin(tau*f/6))@Z(tau*ramp(f,1,11))):
            pot(0,0,0,.238,CL)
            ball(IV,0,-.228,.124,.034)
    if i>=4:glass_fx(sh,i,part)
def glass_hat(i):
    if i==4:
        cap('=271942',RUB)
        for j in range(-3,4):
            with place(ry=j*.26,z=1.46):
                box('*563656',0,-.485,.555,.16,.156,.175 if j else .343,.02,.63)
        jewel(0,-.631,2.083,.148,RUB)
    if i==5:
        cap('=036584',ICE)
        for s in S:
            with place(.53*s,-.12,1.731,ry=s*.269):
                ball('=175074',0,0,0,.15,.32,.352)
                bezel(G,0,-.265,0,.122,.03)
                ball(ICE,0,-.283,0,.104)
        for a in (-.87,0,.87):
            with place(0,0,1.855,ry=a):
                disc(ICE,0,0,.496,.08,.115,.036)
        jewel(0,-.601,1.989,.126,IV)
    if i==6:
        cap(RUB,'=6C1938')
        for s in S:
            with place(s*.414,0,2.266,ry=s*.29):
                rod('=591333',(0,0,-.201),(0,0,.354),.211,.025,4)
                rod('=FF6521',(0,-.088,-.063),(0,-.032,.288),.124,.009,4)
            for j in range(3):
                with place(s*(.312+.108*j),-.531+.081*j,2.069,ry=.56*s):
                    ball(H,0,0,0,.074,.066,.185-j*.021)
        jewel(0,-.604,2.03,.151,SUN)
    if i==7:
        disc('332E46',0,0,1.92,.588,.396,.486,10)
        ring(SUN,0,0,2.225,.506,.023)
        for s in S:
            rod(G,(.414*s,-.082,1.992),(.637*s,-.082,1.906),.091)
            arc(C,.597*s,-.082,2.145,.26,.099,(-.53*pi if s>0 else pi*.5),(.438*pi if s>0 else 1.51*pi))
            for j in range(3):
                with place(.211*s*j,-.461,2.119,ry=s*.314*j):
                    box('*633644',0,0,-.186,.193,.192,.329,.029,.81)
        facet(SUN,0,-.644,2.128,.206)
        for j in range(-2,3):facet(YELLOW,j*.142,0,2.344,.261-.055*abs(j))

def glass_body(sh,i):
    if i==4:
        with sh.group('chest'):
            arc('=302040',0,.109,1.682,.853,.121,0,pi)
            arc('!FF3157',0,.012,1.682,.928,.019,0,pi)
            for s in S:
                rod('!FF3157',(.928*s,-.022,1.159),(.928*s,-.022,1.682),.018)
            for s in S:
                box('=33294D',.854*s,.109,1.102,.217,.249,.598,.035)
                rod('*863953',(.854*s,.109,1.14),(.535*s,.05,1.015),.121)
                disc(RUB,.854*s,.109,1.127,.14,.059)
                for j in range(2):disc('*9B4266',.854*s,.109,1.259+j*.28,.119,.029)
                ball('=412451',s*.471,-.1,1.058,.274,.338,.269,1,False)
                facet(RUB,s*.472,-.389,1.109,.165)
            knot('=310D2B',RUB)
        for j in range(13):
            a=j*pi/12
            with sh.group('chest',lambda f,j=j,a=a:hinge((.867*cos(a),-.014,1.682+.867*sin(a)),K(.015+beat(f,2+j*.58,2.5)))):
                ball('!FF1948',.867*cos(a),-.014,1.682+.867*sin(a),.099,.041,.082)
    if i==5:
        with sh.group('chest'):knot('=005670',ICE)
        for j in (-1,0,1):
            def orbit(f,j=j):
                a=j*1.745+.228*sin(f*tau/12)
                return T(1.013*sin(a),-.21,1.679+.927*cos(a))@Y(.39*j+sin(tau*f/12)*.292)
            with sh.group(motion=orbit):
                facet((P,ICE,VL)[j+1],0,0,0,.314)
                ring(H,0,0,-.038,.19,.019,6)
                facet(W,0,-.172,-.014,.101)
    if i==6:
        with sh.group('chest'):knot('=61123D',SUN)
        for j in range(-5,6):
            c=('=F12120','=A20C41','=FF5F21')[j%3]
            with sh.group('chest',lambda f,j=j:hinge((0,.261,1.14),Y(-j*.078*rise(f)))):
                with place(.051*j,.261+.034*abs(j),1.14,ry=-j*.187):
                    length=1.062-.104*max(0,j-2)
                    box(c,0,0,-length,.243,.081,length+.015,.023,.37)
                    box(H,0,-.051,.044-length,.205,.028,.034)
                    ball('!FFA111',.063,-.051,.153-length,.019,.019,.071)
            mat=material(c).node_tree.nodes.get('Principled BSDF')
            mat.inputs['Transmission Weight'].default_value=.34
    if i==7:
        with sh.group('chest'):
            ball('=48142A',0,-.273,.777,.455,.225,.445)
            bezel(RUB,0,-.469,.777,.337,.064)
            ball('!FF4E0D',0,-.503,.777,.268,.105,.268)
            ball('!FFE04C',0,-.611,.777,.143,.039,.143)
            for s in S:
                ball('=543549',.425*s,0,1.096,.277,.33,.264,1,False)
        with sh.group('chest',lambda f:hinge((0,-.465,.777),Y(tau*ramp(f,1,11)))):
            for j in range(10):
                with place(0,-.488,.777,ry=tau*j/10):
                    box('=383147',0,0,.286,.186,.144,.148,.02,1.34)
                    ball(G,0,-.074,.361,.034)

def drift(i,f):
    h=rise(f)
    if i==4:
        a=pi*ramp(f,2,8)
        # Traverse the arch, then scoot along the ground back to the right.
        x=1.008*cos(a)+2.016*ramp(f,9,12)
        z=.06+1.57*(ramp(f,0,2)-ramp(f,7,9))+.957*sin(a)
        return T(x,-.394,z)@Y(-a+pi*ramp(f,8,9))@Z(-.28)@K(.577)
    if i==5:return T(1.035,-.39,.284+.271*h)@Z(-.341)@K(.696)
    if i==6:return T(1.121-.965*h,-.595,.114+.782*h)@Z(-.424+.49*h)@Y(.34*sin(tau*f/12))@K(.745)
    return T(1.102-.368*beat(f,4,3),-.45,.092+.236*beat(f,4,3))@Z(-.643)@Y(-.248*beat(f,4,3))@K(.782)

def glass_pet(i):
    if i==4:
        ball(YELLOW,0,.019,.189,.327,.371,.173)
        ball('=F9632E',0,-.086,.462,.305,.256,.271)
        ball('=582740',0,.176,.521,.354,.305,.349)
        with place(.286,.15,.555,ry=pi/2):
            ring(SUN,0,0,0,.191,.036)
            ball(RUB,0,0,.068,.099)
        for s in S:
            rod(CL,(.111*s,-.106,.572),(.219*s,-.119,.835),.024)
            ball(SUN,.219*s,-.119,.835,.066)
    if i==5:
        ball('=37C9ED',0,0,.484,.363,.314,.334)
        ring(VL,0,0,.363,.332,.04)
        for j in range(-2,3):ball(IV,j*.094,-.19,.725-.035*abs(j),.028)
        facet(P,0,0,.833,.113)
    if i==6:
        ball('=493859',0,0,.284,.219,.20,.242)
        ball('=493859',0,-.068,.547,.351,.304,.292)
        ball(IV,0,-.296,.432,.177,.115,.086)
        ball(D,0,-.411,.481,.055)
        for s in S:
            rod(INK,(.175*s,-.044,.707),(.289*s,-.066,1.021),.144,.012,4)
            ball(RUB,.222*s,-.128,.785,.061,.042,.122)
            ball(RUB,s*.131,-.097,.112,.079,.096,.081)
    if i==7:
        ball('=BE3E22',0,0,.282,.249,.248,.227)
        ball('=633349',0,-.075,.53,.357,.283,.288)
        ball('=FFAC70',0,-.32,.396,.224,.103,.119)
        for s in S:
            ball(D,.084*s,-.421,.41,.026)
            ball(INK,.13*s,-.121,.117,.092,.105,.103)
            ball(CL,.329*s,-.049,.568,.112,.075,.081)
            rod(H,(.206*s,0,.691),(.312*s,0,.926),.112,.011)
        facet(SUN,0,-.324,.682,.092)

def glass_fx(sh,i,part):
    if i==5:
        for j,c in enumerate((R,YELLOW,H,J,ICE,VL)):
            with part(lambda f:hinge((0,.185,.499),K(.001+.998*rise(f)))):
                with place(0,.185,.499,ry=(j-1)*.277-.93):
                    rod(c,(0,0,.247),(0,0,1.003),.022,.076)
    if i==6:
        with sh.group(motion=lambda f:T(1.02,-.331,.104+.761*rise(f))@Z(.541)@K(.001+.673*beat(f,6,4))):
            glass_pet(6)
            with place(-.199,.124,.204,ry=-.84):
                ball(INK,0,0,.257,.154,.123,.281)
                ball(RUB,0,0,.486,.112,.098,.111)
            for s in S:eye(.129*s,-.343,.53,.054)
    if i==7:
        for j in range(7):
            with sh.group(motion=lambda f,j=j:T(0,-.794,.824)@Y(j*tau/7)@K(.001+beat(f,7.5,3.5))):
                ball('=FF9A0B',0,0,.249,.122,.068,.207)
                ball(H,0,-.064,.208,.062,.026,.145)
        with sh.group(motion=lambda f:T(0,-.886,.824)@K(.001+beat(f,7.5,3.5))):
            ball(SUN,0,0,0,.141)
