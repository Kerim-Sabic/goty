"""Railway guild and concert hall. Hardware is modeled in the hero's local units."""
from stage import *
from toys import carrier

def hat(i):
    if i==0:
        box(J,0,0,1.913,1.106,1.07,.384,.12,1.074)
        box(G,0,0,2.238,1.196,1.188,.125,.058)
        disc(D,0,0,1.867,.631,.176,.621,36)
        ring(G,0,0,1.978,.637,.031)
        ball(D,0,-.503,1.906,.507,.346,.069,3)
        for s in S:
            for n in range(3):
                rod(H,(0,-.639,2.082),(.363*s-.052*s*n,-.581,2.204-.074*n),.026)
        jewel(0,-.642,2.116,.136,R)
    elif i==1:
        disc('30284D',0,0,1.94,.626,.411,.45,40)
        disc(D,0,0,2.318,.464,.185,.164,36)
        ring(G,0,0,2.332,.443,.029)
        disc(J,0,0,1.903,.785,.066,.632,40)
        ring(G,0,0,1.927,.755,.032)
        arc(G,0,-.611,1.99,.335,.032,0,pi)
        for k in range(-2,3):
            with place(0,-.617,1.998,ry=k*.551):
                box(H,0,0,.268,.033,.057,.072)
        jewel(0,-.632,2.027,.111,A)
        rod(R,(0,-.643,2.103),(0,-.646,2.411),.043,.009)
    elif i==2:
        cap('~232556',C)
        for s in S:
            with place(.25*s,-.507,2.046,ry=-s*.315,rz=s*.27):
                box(C,0,0,-.151,.493,.237,.34,.075)
                box(D,0,-.096,-.13,.414,.145,.294,.066)
                box(A,0,-.14,-.102,.342,.14,.24,.061)
                rod(W,(-.064,-.22,-.032),(.046,-.22,.08),.018)
            ball(G,.558*s,-.198,2.025,.081)
        rod(G,(-.098,-.598,2.052),(.098,-.598,2.052),.04)
        with place(.142,.002,2.277,ry=.84):
            ball('~F65120',0,0,.123,.147,.168,.352)
    elif i==3:
        cap('~F17B19',D)
        disc(C,0,0,1.881,.697,.097,.637,36)
        arc(G,0,0,1.982,.468,.057,0,pi)
        bezel(G,0,-.602,2.084,.199,.05)
        ball('!FFF4BE',0,-.583,2.084,.167,.137,.167,3)
    elif i==4:
        cap('~BC1031',G)
        for s in S:
            with place(.28*s,-.34,2.129,ry=.678*s):
                for k,c in enumerate((R,G,W)):
                    ball(c,.075*k*s,-.046*k,.194,.101,.059,.342-.067*k)
        star(0,-.613,2.074,.211)
    elif i==5:
        cap(W,B)
        disc(B,0,0,1.882,.642,.139,.611,40)
        ring(G,0,0,2.022,.617,.026)
        disc(W,0,0,2.212,.399,.452,.141,32)
        star(0,-.639,2.014,.154)
        ball(A,0,0,2.67,.119)
    elif i==6:
        cap('=271454',SIL)
        for k,col in enumerate((B,P,SIL)):
            with place(.31,0,2.096,ry=.485+.36*k):
                ball(col,0,0,.228,.123,.086,.427-.083*k)
        # Raised eye opening and a swept crest on only one side of the face.
        arc(H,.194,-.534,1.638,.2,.049,0,tau)
        enamel(W,.203,-.536,1.638,[(-.208,.128),(.207,.052),(.45,.673),(.079,.429)],.115)
        rod(G,(.186,-.61,1.857),(.631,-.61,2.275),.036,.006)
        jewel(.361,-.601,1.995,.082,P)
    else:
        disc(J,0,0,1.916,.621,.207,.586,40)
        ring(G,0,0,1.924,.608,.058)
        ring(G,0,0,2.103,.591,.034)
        jewel(0,-.618,2.011,.138,R)

def half(s):
    arc(G,0,0,0,.403,.047,-s*pi/2,s*pi/2 if s>0 else 1.5*pi)
    points=[(.407*s*cos(k*pi/24),.407*sin(k*pi/24)) for k in range(-12,13)]
    enamel('=132B62',0,.042,0,points,.077)
    for k in range(-2,3):
        with place(ry=s*(k*pi/6+pi/2)):
            box(W,0,-.011,.275,.049,.04,.107)
    rod(C,(0,0,-.414),(0,0,.414),.013)

def brush():
    rod(C,(0,0,0),(0,0,.937),.045)
    disc(G,0,0,.868,.124,.139)
    for n in range(8):
        a=n*tau/8
        rod(D,(0,0,.949),(.227*cos(a),.227*sin(a),1.336+.046*(n%2)),.035,.063)
    ring(C,0,0,1.098,.15,.033)

def curtain(s):
    for j in range(5):
        x=s*(.108+.192*j)
        ball('~D71630' if j%2==0 else '~9C0630',x,.384,1.28,.166,.137,1.139)
        ball(G,x,.32,.231,.137,.121,.066)
    box(G,s*.588,.255,.933,.947,.093,.105,.035)
    jewel(.721*s,.189,.986,.088,R)

def dress(g,i):
    with g.group('head'):
        hat(i)
    if i==0:
        with g.group('chest'):
            for j in range(-3,4):
                box('~08727A',j*.104,-.169,.278,.091,.214,.568,.019)
            box(G,0,-.313,.613,.594,.13,.49,.043)
            box(D,0,-.387,.669,.511,.053,.382,.018)
            for j in range(3):
                box(W,.052,-.419,.736+j*.114,.294,.028,.039)
                ball(R if j else A,-.162,-.429,.751+j*.114,.033)
            for s in S:
                props._pauldron(s,J,G)
        # The ticket travels in the beak. Punch closes over its left edge.
        def ticket(f):
            return carrier(0,f)@T(0,-.488,.477)@Z(.76)@K(1/.75)
        with g.group(motion=ticket):
            box(W,-.085,0,-.104,.433,.037,.226,.013)
            for x in (-.275,.103):
                box(R,x,-.019,-.104,.032,.02,.228)
        with g.group(motion=lambda f:ticket(f)@T(-.111,-.034,0)@K(.001+.999*(ramp(f,5,6)-ramp(f,10,12)))):
            star(0,0,0,.106,R)
        def hinge_pin(f):
            return T(.285-.108*beat(f,7,2),-.816,.858+.044*(1-rise(f)))@Y(-.475*(1-rise(f)))
        with g.group(motion=hinge_pin):
            ball(D,0,0,0,.077)
            ball(H,0,-.064,0,.044)
            rod(C,(0,.055,0),(-.024,.502,.013),.053)
        for s in S:
            def clip(f,s=s):
                return hinge_pin(f)@Y(s*(.115+.582*(1-beat(f,5,2))))
            with g.group(motion=clip):
                rod(G,(-.082,0,0),(.177,0,0),.032)
                ball(C,-.082,0,0,.043)
    elif i==1:
        with g.group('chest'):
            disc('~201C39',0,0,.14,.424,.862,.299,28)
            ring(G,0,0,.184,.413,.029)
            knot(J,A)
        for s in S:
            def dial(f,s=s):
                return T(s*(.503-.496*rise(f)),-.428-.095*rise(f),.717+.078*rise(f))
            with g.group(motion=dial):
                half(s)
            with g.group(motion=lambda f,s=s,dial=dial:dial(f)@Y(s*1.414*(1-rise(f)))):
                rod(H if s>0 else '=FF571F',(0,-.073,0),(0,-.073,.314 if s>0 else .257),.055,.016)
                ball(G,0,-.087,0,.071)
    elif i==2:
        with g.group('chest'):
            knot(R,G)
            box('693D29',0,.38,.566,.83,.316,.94,.083)
        for s in S:
            with g.group('chest',lambda f,s=s:hinge((s*.396,.379,.838),Y(s*(.094 if s<0 else -.163)*rise(f)))):
                with place(s*.396,.379,.838,ry=s*.328):
                    brush()
        base=T(.811,-.045,.062)@Y(.302)
        with g.group(motion=lambda f:base):
            box(C,0,0,0,.293,.12,1.404,.031)
            box(D,0,-.034,.054,.237,.128,1.293,.017)
            for k in range(5):
                box(G,0,-.113,.154+.257*k,.235,.054,.033)
            rod(G,(-.117,0,1.379),(-.117,0,1.809),.023)
        with g.group(motion=lambda f:base@T(-.117,0,1.577)@K(.002+.998*(ramp(f,4,6)-ramp(f,9,12)))):
            enamel(R,0,0,0,[(0,0),(.321,.112),(0,.245)],.033)
            star(.127,-.027,.123,.072)
    elif i==3:
        with g.group('chest'):
            disc('~E6B07A',0,0,.536,.463,.282,.407,28,.021,ratio=.84)
            box(G,0,-.388,.558,.336,.079,.223,.026)
            box(D,0,-.428,.605,.202,.044,.125)
        for s in S:
            x=.629*s
            with g.group('chest'):
                rod(C,(x,0,1.063),(0,0,.938),.12)
                bezel(D,x,-.043,1.058,.266,.065)
                bezel(G,x,-.093,1.058,.25,.034)
            with g.group('chest',lambda f,x=x:hinge((x,0,1.058),Y(-tau*rise(f)))):
                cog(x,-.153,1.058,.231,C)
        with g.group(motion=lambda f:T(0,0,.163*rise(f))):
            disc(C,0,0,-.021,.798,.118,n=36,ratio=.591)
            for j in range(-3,4):
                box(H,j*.179,-.393+.025*j*j,.017,.115,.069,.045)
        for s in S:
            with g.group(motion=lambda f:T(0,0,.163*rise(f))):
                rod(D,(s*.726,0,.033),(s*.863,0,1.045),.023)
        with g.group(motion=lambda f:T(.91,-.553,.268)@Y(-tau*rise(f))):
            cog(0,0,0,.15)
    else:
        concert(g,i)


def concert(g,i):
    if i==4:
        with g.group('chest'):
            knot(R,H)
            arc(G,0,.511,1.512,1.024,.085,0,pi)
            arc(H,0,.506,1.512,1.16,.033,0,pi)
            for k in range(-5,6):
                with place(0,.491,1.512,ry=k*.276):
                    ball(R,0,0,1.139,.063)
            star(0,.277,2.593,.16)
            for s in S:
                rod(G,(1.024*s,.491,.266),(1.024*s,.491,1.547),.073)
                disc(C,1.024*s,.491,.222,.122,.127)
                disc(G,1.024*s,.491,1.457,.126,.117)
                props._pauldron(s,R,G)
        for s in S:
            with g.group('chest',lambda f,s=s:T(s*.429*rise(f),0,0)@Matrix.Diagonal((1-.302*rise(f),1,1,1))):
                curtain(s)
        # The fly line drops with the beetle. The little stage unfolds at the belt.
        with g.group(motion=lambda f:T(0,0,-.269*rise(f))):
            rod(H,(.88,-.411,.674),(.88,-.411,2.001),.018)
            disc(G,.88,-.411,.582,.088,.159,.049)
            ball(R,.88,-.411,.742,.069)
        with g.group('chest',lambda f:T(0,-.435,.557)@K(.001+.999*ramp(f,3,6)*(1-ramp(f,9,12)))):
            box(C,0,0,0,.936,.296,.099,.034)
            box(B,0,.062,.072,.819,.093,.51,.021)
            for s in S:
                ball(R,s*.396,-.057,.32,.104,.069,.292)
                ball(G,s*.396,-.091,.317,.062)
            arc(G,0,0,.349,.398,.039,0,pi)
            star(0,-.079,.362,.203)
    elif i==5:
        with g.group('chest'):
            knot(B,H)
            for s in S:
                with place(s*.274,.089,.184,ry=-s*.227):
                    enamel(W,0,0,0,[(-.209,.821),(.194,.841),(.158,.153),(0,-.067),(-.157,.064)],.194)
                    rod(G,(.133,-.101,.12),(0,-.101,-.049),.023)
        for n,(r,c) in enumerate(((1.119,G),(1.003,SIL))):
            def orbit(f,n=n):
                return T(-.082,.293,1.36)@Y((1 if n else -1)*(.411+.233*rise(f)))@X(.353+.19*n)
            with g.group(motion=orbit):
                ring(c,0,0,0,r,.032,68)
            def planet(f,n=n,orbit=orbit):
                phase=3.54+tau*ramp(f,1,11) if n else 1.311+tau*ramp(f,0,10)
                return orbit(f)@Z(phase)
            with g.group(motion=planet):
                ball(A if n else P,r,0,0,.174)
                with place(r,0,0,rx=-.35):
                    ring(G,0,0,0,.229,.027)
        # Keep the wand tip in front of the orbit, with its heel locked to the palm.
        slot=g.rig.pose.bones['handslot.r']
        def wand(f):
            grip=g.rig.matrix_world@slot.head
            return Matrix.Translation(grip)@Y(-.713-.406*beat(f,4,2)-1.39*beat(f,8,2))
        with g.group(motion=wand):
            rod(G,(0,0,-.125),(0,-.394,.571),.039,.017)
            star(0,-.394,.577,.134)
    elif i==6:
        for s in S:
            with g.group('chest',lambda f,s=s:hinge((s*.298,0,1.063),Y(s*.396*ramp(f,6,8)*(1-ramp(f,10,12))))):
                with place(s*.302,-.31,1.14,ry=-s*.159):
                    ball(B,0,.131,-.398,.209,.141,.551)
                    for k in range(6):
                        box(W,-s*.052,-.03,-.131*k-.112,.242,.091,.117,.012)
                        if k in (1,2,4):
                            box(D,.005,-.095,-.131*k-.033,.156,.052,.061)
        with g.group('chest'):
            knot(P,SIL)
        for j in range(3):
            with g.group(motion=lambda f,j=j:T(.822+.29*j,-.332,.027-.032*beat(f,4*j,1.43))):
                box(D,0,0,.036,.287,.38,.081,.014)
                box(W,0,0,.113,.276,.389,.067,.014)
                if j:
                    box(D,-.137,.064,.17,.092,.218,.072)
    else:
        with g.group('chest'):
            layers(C,[[(r*cos(q*pi/24),r*.717*sin(q*pi/24),z) for q in range(48)]
                      for r,z in ((.672,.239),(.625,.317),(.494,.448),(.409,.782),(.313,1.02))],.027)
            for z,r in ((.239,.672),(.365,.56),(.77,.417)):
                for n in range(36):
                    def p(j):
                        return (r*cos(tau*j/36),r*.717*sin(tau*j/36),z)
                    rod(G,p(n),p(n+1),.034)
            knot(J,H)
            for k in range(-2,3):
                with place(rz=k*.521):
                    star(0,-.383,.525,.094)
        for j in range(9):
            x=.152*(j-4)
            h=.348+.047*abs(j-4)
            with g.group('head',lambda f,j=j:T(0,0,.225*beat(f,2+j*.89,1.63))):
                y=-.058+.129*(x/.614)**2
                disc(C,x,y,1.872,.069,h+.022)
                disc(G,x,y,1.894+h,.069,.102,.113)
                ring(H,x,y,1.993+h,.107,.019)
                disc(D,x,y,1.989+h,.084,.009)
                ball(G,x,y-.059,2.207,.029)
