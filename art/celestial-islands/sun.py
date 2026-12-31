"""Sun Throne. The solar disk travels with the floating shrine."""
from capital import *

def corona(t):
    # Pitch compensation gives the solar disk a round face above the pediment.
    with place(0,.091,.661,rx=-PITCH):
        glow=.193+.01*cos(t)
        halo(FLARE,0,0,0,.278,.486)
        boss(BRONZE,0,0,0,.194,.044,56)
        boss(AUREATE,0,-.012,0,.185,.029,56)
        wheel(SOLAR,0,-.022,0,.164,.012)
        boss(FLARE,0,-.031,0,.15,.033,56)
        ball(SOLAR,0,-.031,0,glow*.668,.081,glow*.668,3)
        ball('!FFFADC',0,-.073,0,glow*.529,.053,glow*.529,3)
        for i in range(16):
            with place(ry=(i+.139*sin(t))*tau/16):
                h=.084+.019*cos(i*pi)+.012*sin(i*1.571+t)
                faceplate(HONEY if i%2 else AUREATE,
                          [(-.033,.179),(0,.18+h),(.033,.179),(0,.157)],.008,.033,.005)
                if i%2==0:
                    faceplate(SOLAR,[(-.011,.184),(0,.162+h),(.011,.184)],-.014,.015,.002)
        wheel(AUREATE,0,.009,0,.236,.006)

def span(d,t):
    # Arm and hand flex at different phases. The primary feathers fan and
    # twist out of the frontal plane as the shrine approaches the high point.
    with place(.312*d,.046,.197,.899,ry=-d*(.087*sin(t-.44)),rz=d*.071*cos(t)):
        for j in range(6):
            u=j/5
            phase=sin(t-.15-.119*j)
            tip=((.522+.107*u+.012*phase)*d,.188+.099*(1-u)*cos(t)-.116*u,
                 .628-.555*u+.034*phase)
            p=(.015*d,.014-.009*j,.216-.03*j)
            bow=(.042*d,.012,-.162+.102*u)
            feather(p,tip,.101-.005*j,bow,AUREATE if j%2==0 else HONEY,HONEY,BRONZE)
        for j in range(5):
            u=j/4
            tip=((.414+.086*u)*d,.003-.113*u,.427-.373*u+.037*sin(t-.11*j))
            feather((-.012*d,-.046,.149-.025*j),tip,.085,
                    (.041*d,-.027,-.092+.048*u),MARBLE,HONEY)
        for j in range(3):
            u=j/2
            tip=((.255+.062*u)*d,-.106,.292-.237*u+.036*sin(t-.13*j))
            feather((-.016*d,-.124,.107-.021*j),tip,.063,
                    (.023*d,-.009,-.078),AUREATE,HONEY)
        boss(BRONZE,.127*d,-.181,.142,.105,.069)
        wheel(HONEY,.127*d,-.195,.142,.096,.016)
        ball(SKY,.127*d,-.201,.142,.075,.046,.075,3)
        ball(FROST,.111*d,-.241,.175,.012)

def throne(t):
    # A crimson seat remains visible between the paired pearl columns.
    box(BRONZE,0,0,-.025,.806,.56,.073,.017,.915)
    box(AUREATE,0,0,.044,.837,.567,.048,.012)
    box(MARBLE,0,0,.088,.798,.518,.041,.012)
    box(GARNET,0,.188,.118,.503,.058,.432,.012)
    arch(AUREATE,0,.114,.137,.314,.351,.056)
    arch(VERMILION,0,.083,.154,.254,.306,.041)
    for j in (-1,1):
        box(AUREATE,j*.132,.011,.139,.037,.179,.118,.008)
        ball(HONEY,j*.133,-.064,.257,.031)
        for y in (-.165,.159):
            x=.281*j
            disc(BRONZE,x,y,.117,.081,.034,n=12)
            disc(HONEY,x,y,.148,.069,.049,.056,12)
            disc(MARBLE,x,y,.19,.055,.283,.047,12)
            for i in range(6):
                a=tau*i/6
                rod('FFF8CA',(x+.052*cos(a),y+.052*sin(a),.203),
                    (x+.045*cos(a),y+.045*sin(a),.46),.006)
            disc(AUREATE,x,y,.451,.056,.052,.078,12)
            box(HONEY,x,y,.489,.148,.142,.035)
    box(AUREATE,0,.007,.141,.255,.213,.047)
    box(VERMILION,0,-.001,.177,.214,.184,.047,.015)
    cut_gem(SKY,0,-.052,.319,.066)
    compass_star(SOLAR,(0,-.109,.327),.029)
    # Load-bearing lintel and enamel sunburst above the entrance.
    box(BRONZE,0,0,.519,.822,.539,.047)
    box(HONEY,0,0,.554,.875,.554,.046)
    for j in range(11):
        box(MARBLE,(j-5)*.071,-.278,.511,.041,.036,.044,.005)
    faceplate(VERMILION,[(-.427,.595),(0,.805),(.427,.595)],-.013,.474,.009)
    for j in range(7):
        y=-.241+.076*j
        for d in (-1,1):
            rod(AUREATE if j%3==0 else OXBLOOD,(0,y,.808),(.424*d,y,.599),.011)
    rod(HONEY,(0,-.246,.809),(0,.21,.809),.018)
    faceplate(VERMILION,[(-.326,.622),(0,.768),(.326,.622)],-.255,.024,.006)
    for d in (-1,1):
        rod(HONEY,(0,-.244,.808),(.451*d,-.244,.579),.023)
        ball(HONEY,.441*d,-.248,.603,.026)
    boss(BRONZE,0,-.297,.681,.084,.054,16)
    wheel(HONEY,0,-.308,.681,.074,.017)
    ball(SKY,0,-.311,.681,.057,.042,.057,3)

def terrace(t):
    for r,z,c,h in ((.52,.03,OXBLOOD,.046),(.494,.069,HONEY,.033),
                    (.447,.098,MARBLE,.034),(.412,.13,AUREATE,.014)):
        disc(c,0,.07,z,r,h,n=20)
    ring(SOLAR,0,.07,.145,.351,.011)
    for i in range(6):
        h=.027+.032*i
        y=-.787+.093*i
        w=.447-.015*i
        box(MARBLE,0,y,.019,w,.117,h,.006)
        box(AUREATE,0,y-.055,h+.008,w,.021,.014,.002)
        box(VERMILION,0,y,h+.018,.156,.111,.009,.003)
        for d in (-1,1):
            box(HONEY,.081*d,y,h+.019,.012,.112,.01,.002)
    for d in (-1,1):
        for i in range(3):
            a=.121+i*.699
            x=d*.721*cos(a)
            y=.633*sin(a)
            ball('FFC882',x,y,.076,.139,.142,.086)
            ball(MARBLE,x+.019*d,y,.131,.103,.103,.104)
            for e in (-1,1):
                ball('FFF5DB',x+.057*d,y+.083*e,.099,.069,.064,.067)
        x=.475*d
        y=-.403
        disc(BRONZE,x,y,.035,.096,.067,.077,8)
        disc(MARBLE,x,y,.101,.076,.12,.057,8)
        disc(HONEY,x,y,.211,.106,.054,.082,8)
        ball(FLARE,x,y,.267,.071,.068,.061)
        fin=.047*sin(t*2+d*.967)
        sweep(SOLAR,[(x,y,.269),(x-.047*d,y,.305),(x+.031*d,y,.35),(x+fin,y,.423+fin*.44)],
              [.045,.065,.031,.002])
        halo(FLARE,x,y,.324,.102,.396)

def build(t):
    base(True,t)
    terrace(t)
    with place(0,-.048,.225+.041*sin(t)):
        corona(t)
        for d in (-1,1):
            span(d,t)
        with place(0,0,.012,.909):
            throne(t)
    def path(a):
        return (.822*cos(a),.569*sin(a)-.117,.49+.202*sin(a)+.118*cos(a))
    comet(path,t-.716,COLD,'!FFFFEA',.081,1.628)
    falling(t,True)
