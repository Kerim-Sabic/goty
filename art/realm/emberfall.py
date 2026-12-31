"""Eight landmarks from bronze, glass and volcanic rock."""
from season import *

def hearth(x,y,r):
    for i,(col,z,s) in enumerate(((IRON,.001,1.07),(COPPER,.071,1.018),(HOT,.115,.914))):
        disc(col,x,y,z,r*s,.045 if i else .083,n=12,edge=.009)
    ring(BRASS,x,y,.149,r*.94,.018)
    ring(CORE,x,y,.156,r*.756,.012)

def cinders(x,y,s):
    with place(x,y,0,s):
        for j in range(3):
            gem(pick(('632F3A','AB4935','EF5231')),j*.189-.206,0,.002,rand(.433,.931),-.46+j*.408)
        for _ in range(4):
            ball(CORE,rand(-.217,.237),0,rand(.079,.807),.037)

def dragon(k):
    hearth(0,.072,.408)
    for sign in (-1,1):
        with place(0,.189,.357):
            pts = [(sign*x,z) for x,z in ((.115,0),(.306,.317),(.477,.471),(.709,.476),(.574,.319),
                                           (.631,.158),(.466,.191),(.396,.036),(.282,.118),(.183,.001))]
            faceplate(rim(k),pts,0,.04,.006)
            for u,v in ((.709,.476),(.631,.158),(.396,.036)):
                rod(BRASS,(.38*sign,-.033,.346),(u*sign,-.033,v),.016,.008)
            tube(BRASS,[(sign*x,-.027,z) for x,z in ((.126,0),(.31,.309),(.469,.47),(.706,.478))],(.043,.033,.028,.011))
        cinders(.58*sign,.08,.295)
    ball(COPPER,0,.041,.404,.243,.258,.293)
    for j in range(4):
        ball(BRASS,0,-.168,.281+j*.055,.164-j*.009,.089,.052)
    for sign in (-1,1):
        ball(coat(k),sign*.202,-.121,.267,.124,.147,.111)
        for j in range(3):
            ball('FFE0AE',sign*.197+.049*(j-1),-.242,.243,.021,.047,.037)
    ball(coat(k),0,-.023,.697,.315,.249,.254,3)
    for sign in (-1,1):
        sweep(BRASS,[(sign*.167,.028,.801),(sign*.198,.067,.996),(sign*.357,.11,.881),(sign*.354,.137,1.131)],
              [.079,.09,.039,.003])
        ball(CREAM,sign*.153,-.231,.709,.097,.061,.101)
        eye(sign*.142,-.278,.716,.063,sign)
        candy(rim(k),(sign*.039,-.262,.783),(sign*.257,-.214,.887),.042)
        rod(COPPER,(sign*.236,0,.671),(sign*.385,.05,.731),.087,.017)
    ball('9E382B',0,-.275,.581,.217,.138,.092)
    ball('F57943',0,-.284,.617,.223,.146,.096)
    for s in (-1,1):
        ball(ONYX,s*.081,-.398,.656,.026,.026,.018)
        rod(CREAM,(s*.13,-.36,.554),(s*.132,-.368,.48),.026,.003)
    for j in range(3):
        rod(BRASS,(0,.009+j*.109,.905-j*.046),(0,.032+j*.105,1.041-.084*j),.05,.006)

def vault(k):
    hearth(0,.132,.38)
    for s in (-1,1):
        with place(.473*s,.148,0,ry=.125*s):
            disc(IRON,0,0,.028,.123,.486,.096,6)
            disc(COPPER,0,0,.454,.137,.088,.11,6)
            gem(light(k),0,0,.513,.268)
        cinders(.592*s,.07,.253)
    with place(0,.031,.545,rx=1.254,rz=.088):
        disc(IRON,0,0,-.167,.424,.226,n=16,edge=.016)
        disc(coat(k),0,0,.046,.418,.041,n=24)
        for r,t,col in ((.428,.027,BRASS),(.362,.031,rim(k)),(.284,.02,GOLD)):
            ring(col,0,0,.087,r,t)
        for i in range(12):
            with place(rz=i*tau/12):
                box(BRASS,0,.378,.074,.044,.093,.064,.008)
                ball(GOLD,0,.314,.093,.017)
        disc(rim(k),0,0,.081,.261,.064,n=24)
        disc(light(k),0,0,.124,.239,.042,n=24)
        disc(GOLD,0,0,.154,.176,.037,n=24)
        disc(INK,0,.047,.185,.059,.012,n=24)
        box(INK,0,-.046,.181,.078,.117,.017,.008,.72)
    for x in (-.263,.263):
        box(COPPER,x,-.074,.034,.156,.233,.187,.013)

def crucible(k):
    hearth(0,.156,.334)
    disc(COPPER,0,.126,.15,.13,.529,.063,10)
    disc(coat(k),0,.126,.184,.136,.18,.097,10)
    for z in (.21,.356,.609):
        ring(GOLD,0,.126,z,.133 if z<.35 else .104,.013)
    box(BRASS,0,.102,.707,1.027,.098,.073,.017)
    with place(0,.093,.761,rx=pi/2):
        disc(GOLD,0,0,0,.141,.079,n=12)
        gemcolor = light(k)
        ball(gemcolor,0,0,.09,.091,.09,.052,smooth=False)
    gem(coat(k),0,.099,.826,.196)
    for s in (-1,1):
        x = s*.403
        z = .165 if s==1 else .246
        for j in range(3):
            a = tau*j/3+.62
            rod(GOLD,(x,.105,.759),(x+.187*cos(a),.094+.187*sin(a),z+.116),.01)
        disc(rim(k),x,.091,z,.087,.126,.207,16)
        ring(BRASS,x,.091,z+.129,.194,.021)
        disc(FIRE if s==1 else coat(k),x,.091,z+.122,.187,.013,n=16)
        if s==1:
            for j in range(3):
                gem(CORE,x+j*.075-.092,.087,z+.135,.101+j*.032,.26)
        else:
            gem(light(k),x,.091,z+.129,.224,-.35)
        cinders(s*.59,.233,.224)

def hammer(k):
    hearth(0,.04,.427)
    disc(IRON,0,.055,.152,.351,.154,.26,8,.012)
    disc(CORE,0,.055,.292,.221,.014,n=12)
    for s in (-1,1):
        gem(light(k),.492*s,.133,.018,.49,.27*s)
        gem(coat(k),.612*s,.112,.018,.279,.328*s)
    with place(-.11,.046,.256,ry=.27):
        disc('593041',0,0,0,.072,.498,.08,12)
        for j in range(5):
            disc(BRASS,0,0,.061+.077*j,.09,.028,n=12)
        box(coat(k),0,0,.434,.654,.273,.241,.037)
        box(IRON,0,0,.461,.23,.31,.226,.023)
        for side in (-1,1):
            box(BRASS,.286*side,0,.405,.083,.306,.297,.016)
            box(rim(k),.379*side,0,.379,.14,.334,.348,.024)
            box(light(k),.464*side,0,.406,.06,.298,.292,.014)
        faceplate('!FFDA64',[(-.019,.684),(-.094,.547),(-.018,.539),(-.067,.414),(.105,.574),(.02,.574),(.08,.684)],-.17,.023)
        disc(GOLD,0,0,.66,.091,.087,.113,12)
        ball(light(k),0,0,.751,.074,.071,.045)

def caldera(k):
    disc(IRON,0,.114,.006,.578,.094,.536,11,.018)
    for i in range(3):
        disc(('543045','6D3540','59273C')[i],0,.115,.092+i*.174,.544-i*.102,.201,.418-i*.105,9,.021)
    for i in range(9):
        a = tau*i/9
        def p(r,z,angle=a):
            return (r*cos(angle),.115+r*sin(angle),z)
        points = [p(.197,.619),p(.262,.555),p(.343,.371,a+.068),p(.441,.227,a-.012),p(.546,.077,a+.049)]
        tube(coat(k),points,[.056,.041,.071,.031,.051])
        if i%2:
            tube(CORE,[(x,y-.011,z+.033) for x,y,z in points],.019)
    ring(BRASS,0,.115,.605,.221,.026)
    disc(HOT,0,.115,.594,.208,.03,n=12)
    for i in range(5):
        a = tau*i/5
        radius = .398 if i%2 else .324
        sweep(HOT,[(0,.09,.591),(.061*cos(a),.083,.946),(radius*cos(a),.117+radius*sin(a),1.005),
                   (.433*cos(a),.117+.428*sin(a),.719)],[.049,.032,.019,.006])
        ball(FIRE,.448*cos(a),.117+.428*sin(a),.69,.018,.018,.033)
    sweep(FIRE,[(0,.091,.614),(.199,.042,.899),(-.191,.031,.884),(.037,.025,1.174)],[.157,.151,.07,.003])
    sweep(CORE,[(0,-.02,.618),(-.146,-.093,.813),(.127,-.115,.881),(-.046,-.105,.946)],[.057,.079,.034,.003])
    for s in (-1,1):
        cinders(.56*s,.193,.333)
        for j in range(6):
            ball(pick((HOT,CORE,IRON)),s*rand(.155,.44),rand(.053,.168),rand(.621,1.093),rand(.016,.052),detail=1)

def engine(k):
    for i in range(6):
        box(WOOD,-.529+.204*i,0,.011,.113,.599,.036)
    for side in (-1,1):
        box(IRON,0,.208*side,.038,1.294,.041,.063)
    with place(-.019,.016,.104,rz=-.074):
        box(IRON,0,0,.087,.889,.394,.115,.021)
        for x in (-.279,.008,.296):
            for side in (-1,1):
                with place(x,.218*side,.127,rx=pi/2):
                    disc(COPPER,0,0,-.04,.127,.08,n=18)
                    ring(GOLD,0,0,.041,.113,.011)
                    ball(IRON,0,0,.051,.056,.056,.025)
        box(rim(k),-.256,0,.2,.339,.389,.393,.017)
        box(coat(k),-.254,0,.572,.44,.461,.077,.026)
        box('!FFE0A0',-.255,-.196,.384,.21,.023,.129)
        box(IRON,-.259,-.209,.384,.015,.02,.129,.003)
        rod(coat(k),(-.091,0,.343),(.408,0,.343),.175,n=18)
        for x in (0,.239,.375):
            with place(x,0,.343,ry=pi/2):
                ring(BRASS,0,0,0,.175,.018)
        disc(IRON,.211,0,.497,.071,.181,.102,12)
        disc(BRASS,.211,0,.655,.129,.044,n=12)
        rod(IRON,(.407,0,.343),(.438,0,.343),.145,n=14)
        ball(CORE,.454,0,.348,.026,.068,.076)
        for j in range(3):
            ball(pick(('E2C9CF','B399B7','E1AE92')),.205-.111*j,0,.767+j*.083,.066+j*.015)
    cinders(-.58,.171,.314)

def phoenix(k):
    hearth(0,.115,.361)
    for i in (-1,0,1):
        sweep(FIRE,[(i*.036,.034,.567),(i*.117,.061,.407),(i*.196,-.294,.183),(i*.269,-.294,.11)],
              [.102,.075,.053,.007])
    for s in (-1,1):
        for i in range(5):
            p = (.084*s,.044,.453+i*.014)
            q = ((.62-.021*i)*s,.087+i*.026,.465+.119*i)
            candy((rim(k),coat(k),light(k),coat(k),BRASS)[i],p,q,.086,.058)
        for j in range(3):
            candy(GOLD,(.118*s,.021,.487),((.279+j*.087)*s,-.033,.749-j*.074),.048)
        cinders(.562*s,.017,.214)
    ball(rim(k),0,-.018,.562,.172,.145,.235)
    ball(BRASS,0,-.119,.534,.117,.097,.17)
    ball(coat(k),0,-.047,.771,.183,.178,.18,3)
    for s in (-1,1):
        eye(.086*s,-.186,.792,.046,s)
        rod(BRASS,(.053*s,0,.876),(.193*s,.054,1.045),.053,.006)
    rod(GOLD,(0,-.169,.757),(0,-.354,.68),.079,.008,7)
    gem(CORE,0,.007,.907,.184)

def hourglass(k):
    for z,r in ((.021,.391),(.809,.374)):
        disc(COPPER,0,.089,z,r,.071,n=16,edge=.017)
        disc(GOLD,0,.089,z+.047,r+.016,.036,n=16)
        disc(rim(k),0,.089,z+.08,r*.873,.046,n=16)
    for s in (-1,1):
        x = .302*s
        disc(BRASS,x,.065,.109,.032,.726,n=9)
        for z in (.113,.746):
            disc(GOLD,x,.065,z,.062,.086,n=8)
        cinders(s*.51,.17,.24)
    for i in range(2):
        with place(0,.082,.467,rx=i*pi):
            disc(coat(k),0,0,.052,.058,.273,.244,16,.008)
            disc('!90F8FF',0,0,0,.032,.061,.066,12)
            ring('CBFFFE',0,0,.292,.219,.009)
            disc(light(k),0,0,.27,.227,.052,.24,18)
    ring(BRASS,0,.083,.467,.075,.021)
    gem(HALO,0,.091,.928,.159)

tiles = [dragon,vault,crucible,hammer,caldera,engine,phoenix,hourglass]
