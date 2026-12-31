"""Eight wind-up miniatures. Each mechanism is independent of the hero skeleton."""
from stage import *


def carrier(i,f):
    u=tau*f/12
    a=rise(f)
    if i==0:
        return T(1.04-.245*a,-.44,.13+.36*a+.038*sin(3*u))@Z(-.76)@K(.75)
    if i==1:
        return T(1.242,-.311,.047)@Z(-.43)@K(.694)
    if i==2:
        return T(.811+.268*a,-.321,.162+.833*a)@Z(-.44)@Y(.27)@K(.665)
    if i==3:
        return T(1.123,-.31,.018+.103*beat(f,4,2))@Z(-.4)@K(.72)
    if i==4:
        return T(1.118,-.29,.079+.274*beat(f,3,2.6))@Z(-.22)@K(.746)
    if i==5:
        # A closed orbit in the plane in front of the right-hand ring.
        v=tau*ramp(f,1,11)
        return T(1.212-.13*sin(v),-.531,.398+.724*(1-cos(v)))@Z(-.45+.34*a)@Y(.43*cos(v))@K(.564)
    if i==6:
        slide=ramp(f,1,4)+ramp(f,5,8)
        press=sum(beat(f,4*k,1.43) for k in range(3))
        return T(.822+.29*slide,-.38,.207-.032*press+.275*(beat(f,2.5,1.5)+beat(f,6.5,1.5)))@Z(-.46+.69*a)@K(.68)
    return T(1.05,-.31,.043)@Z(-.41)@K(.77)


def toy(shop,i,solo=False):
    def part(motion=lambda f:K(1)):
        if solo:
            return shop.group(motion=lambda f:Z(-.31)@motion(0))
        return shop.group(motion=lambda f:carrier(i,f)@motion(f))
    def flap(s,h,angle):
        return part(lambda f:hinge((s*.214,0,h),Y(s*angle(f))))
    def wind(f):
        return bow(f)@hinge((.277,.042,.592),Y(.64*rise(f)))
    def bow(f):
        return hinge((0,0,.191),X(.584*rise(f)))
    if i in (0,6):
        body=B if i==0 else D
        with part():
            ball(body,0,0,.325,.256,.245,.241,3)
            ball(W,0,-.117,.3,.199,.17,.182)
            ball(body,0,-.05,.574,.296,.272,.276,3)
            ring(G,0,-.035,.434,.221,.037)
            rod('=FF8619',(0,-.237,.519),(0,-.5,.471),.095,.014)
            for s in S:
                ball(G,.106*s,-.06,.06,.076,.132,.06)
                eye(.136*s,-.301,.609,.06)
                rod(body,(.075*s,.093,.237),(.093*s,.49,.44),.084,.024)
                if i==6:
                    with place(.062*s,-.017,.772,ry=.37*s):
                        ball(P,0,0,.071,.065,.056,.142)
            if i==0:
                disc(J,0,-.058,.732,.309,.131,.25,28)
                star(0,-.366,.8,.046)
                ring(G,0,-.058,.76,.295,.024)
                bezel(G,.136,-.322,.609,.096,.017)
            else:
                star(0,-.305,.315,.089)
        for s in S:
            with flap(s,.398,lambda f:.556*cos(pi*f/2)-.22 if not solo else .25):
                with place(.228*s,0,.398,ry=1.21*s):
                    for j,col in enumerate((J if i==0 else B,SIL if i==0 else P,G)):
                        ball(col,.057*j*s,.076*j,.148-.03*j,.065,.102,.245-.028*j)
                    ball(G,0,-.092,.024,.067)
    elif i==1:
        with part():
            ball(J,0,0,.317,.21,.237,.272)
            ball(G,0,-.048,.551,.276,.246,.225,3)
            for s in S:
                ball(J,s*.159,-.192,.582,.137,.122,.139)
                eye(s*.16,-.304,.599,.071)
                rod(C,(s*.095,0,.681),(s*.232,.02,.969),.026,.014)
                ball(A,s*.232,.02,.969,.042)
                rod(G,(.131*s,-.146,.34),(.265*s,-.16,.055),.031)
                ball(D,.258*s,-.179,.047,.087,.104,.045)
                ball(H,s*.202,.034,.328,.068,.175,.152)
        for s in S:
            with flap(s,.35,lambda f:-.83*beat(f,4,2.3)):
                rod(G,(s*.146,0,.204),(s*.42,0,.434),.092,.049)
                ball(C,s*.42,0,.434,.059)
                rod(G,(s*.42,0,.434),(s*.38,-.006,.039),.03)
                ball(J,s*.38,-.052,.049,.09,.128,.046)
    elif i==2:
        with part():
            ball(J,0,0,.384,.185,.145,.323)
            ball(A,0,-.045,.649,.332,.215,.192,3)
            ball(W,0,-.087,.574,.22,.174,.111)
            for s in S:
                ball(C,s*.212,-.134,.717,.117)
                eye(s*.212,-.237,.722,.068)
            for k in range(3):
                ball(G,0,-.14,.292+k*.086,.032)
        for s in S:
            for row in (0,1):
                with part(lambda f:hinge((.104*s,0,.23+row*.253),Y((1-2*row)*.56*sin(tau*f/4)))):
                    h=.222+row*.253
                    rod(C,(s*.107,0,h),(s*.31,0,h+.091),.046)
                    ball(G,s*.315,-.021,h+.092,.073)
                    for d in (-1,0,1):
                        rod(H,(s*.315,-.042,h+.092),(s*(.396-.014*abs(d)),-.067,h+.092+d*.07),.022)
        with part(lambda f:hinge((0,0,.172),Y(.59*sin(pi*f/3)))):
            for k in range(7):
                ball(J if k%2 else G,.046*k,.026,.17-.048*k+.005*k*k,.088-.007*k)
    elif i in (3,7):
        mouse=i==3
        c=C if mouse else '~803828'
        with part():
            for s in S:
                ball(D,s*.121,-.062,.079,.109,.127,.076)
            if mouse:
                arc(C,.282,.069,.289,.222,.034,-pi*.7,pi*.78)
        with part(bow if i==7 else lambda f:K(1)):
            ball(c,0,0,.298,.246,.189,.241)
            ball(W,0,-.112,.294,.169,.115,.179)
            ball(c,0,-.035,.597,.326,.269,.269,3)
            ball(W,0,-.263,.543,.147,.152 if mouse else .088,.102)
            ball(D,0,-.412 if mouse else -.349,.581,.059,.043,.039)
            for s in S:
                r=.184 if mouse else .123
                ball(c,s*.253,0,.776,r,.091,r)
                ball(P if mouse else G,s*.253,-.054,.776,r*.763,.057,r*.763)
                eye(s*.147,-.274,.65,.044)
                if not mouse:
                    ball(c,s*.211,-.046,.308,.091,.106,.151)
            jewel(0,-.239,.34,.082,J)
        if mouse:
            for s in S:
                with flap(s,.36,lambda f:-1.68*rise(f)):
                    ball(C,s*.237,-.075,.273,.079,.085,.155)
                    ball(G,s*.251,-.084,.164,.079)
        else:
            with part(wind):
                rod(G,(.25,.042,.592),(.446,.042,.905),.034)
                for s in S:
                    bezel(G,.452+s*.084,.04,.934,.077,.025)
    else:
        moth=i==5
        with part():
            ball(SIL if moth else D,0,0,.342,.199,.186,.298)
            ball(W,0,-.113,.341,.13,.121,.215)
            ball(B if moth else D,0,-.065,.631,.253,.214,.234,3)
            for s in S:
                if not moth:
                    bezel(G,s*.123,-.276,.65,.078,.017)
                eye(s*.123,-.281,.65,.058)
                rod(G,(.081*s,0,.765),(.202*s,0,.98),.018)
                ball(A if moth else G,.202*s,0,.98,.044)
                if not moth:
                    ball(R,.072*s,-.246,.44,.09,.049,.065)
                    ball(D,s*.149,-.047,.059,.113,.108,.058)
                    rod(G,(s*.131,0,.316),(s*.316,-.073,.479),.03)
            if not moth:
                for j in range(2):
                    ball(G,0,-.231,.197+.101*j,.029)
        for s in S:
            with part(lambda f:hinge((s*.158,0,.403),Z(s*.661*sin(pi*f/2)) if moth else Y(-s*.87*rise(f)))):
                if moth:
                    for z,a,r in ((.616,.783,.354),(.224,2.26,.253)):
                        with place(.354*s,.032,z,ry=a*s):
                            ball(SIL,0,0,0,.164,.051,r)
                            ball(A,0,-.051,0,.113,.024,.75*r)
                            ball(B,0,-.076,.065,.068,.022,.068)
                else:
                    ball('=301654',s*.191,.02,.324,.152,.163,.253)
                    rod(H,(.206*s,-.106,.191),(.188*s,-.117,.443),.022)
