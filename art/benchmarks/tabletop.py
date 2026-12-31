"""Tabletop pieces and safety cone."""
from workshop import *

def duck():
    yellow='FFD018'
    # The body rises into a single bent tail. The bottom ring is a flat mould seam.
    sections=[(.013,.241,.202,-.024,0),(.023,.311,.243,-.021,.008),(.078,.39,.287,-.006,.018),
              (.143,.426,.311,-.012,.047),(.215,.438,.314,-.023,.141),
              (.284,.398,.297,-.038,.216),(.355,.29,.246,-.018,.065),(.41,.218,.179,.037,.018),
              (.438,.04,.037,.04,0)]
    v,f=[],[]
    n=72
    for j,(z,x,y,dx,lift) in enumerate(sections):
        for i in range(n):
            a=i*tau/n
            v.append((dx+x*cos(a),y*sin(a),z+lift*max(0,-cos(a))**11))
            if j:
                m,k=(j-1)*n+i,(j-1)*n+(i+1)%n
                f.append((m,k,k+n,m+n))
    f.extend((tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))))
    ob=mesh(yellow,v,f,smooth=True,name='Squeaky duck')
    sub=ob.modifiers.new('Rubber mould','SUBSURF')
    sub.levels=sub.render_levels=2
    ball(yellow,.187,0,.481,.274,.277,.269)
    with at(.173,.002,.693,ry=-.48):
        ball('FFC80B',0,0,.048,.056,.059,.069)
    for s in (-1,1):
        with at(-.102,s*.245,.235,ry=.26,rz=-s*.134):
            ball('FFBC0F',0,0,0,.234,.093,.141)
            for j in range(2):
                ball(yellow,-.119,.063*s,.051-j*.06,.104,.026,.037)
        with at(.317,.213*s,.535,rz=-s*.528):
            ball('=241C29',0,0,0,.053,.036,.061)
            ball(WHITE,.017,.03*s,.024,.014)
        ball('FF9661',.286,.251*s,.434,.047,.015,.022)
    ball('EF580E',.461,0,.411,.127,.14,.045)
    ball('9E392A',.468,0,.435,.129,.155,.022)
    ball('FF7610',.454,0,.467,.165,.166,.049)
    for s in (-1,1):
        ball('BF4516',.503,.061*s,.511,.015,.01,.006)

def cone():
    orange='FF5811'
    box(RUBBER,0,0,0,.704,.704,.081,.032)
    box('!474253',0,0,.065,.676,.676,.044,.019)
    disk(orange,0,0,.092,.321,.062,.295,r=.016)
    ring('FF7C20',0,0,.134,.289,.019)
    def radius(z):
        return .268-.235*(z-.141)
    for a,b,c in ((.141,.358,orange),(.358,.492,WHITE),(.492,.62,orange),(.62,.778,WHITE),(.778,.972,orange)):
        disk(c,0,0,a,radius(a),b-a,radius(b),n=80,r=.0017)
    disk('5A2118',0,0,.947,.062,.031)
    turn(orange,[(.073,.967),(.072,.986),(.068,.998),(.061,1),(.048,.999),(.044,.987),(.044,.972)],n=80,cap=False)
    for i in range(4):
        with at(rz=pi*.5*i):
            for j in range(3):
                box('!201E31',.115+j*.062,-.332,.078,.032,.024,.011,.004)

def mug():
    # Rolled contrasting lip, glazed interior and solid formed loop handle.
    c='=087CB6'
    turn(c,[(.01,0),(.42,0),(.464,.006),(.496,.026),(.509,.072),(.51,.915),
            (.521,.955),(.499,.962),(.474,.956),(.461,.087),(.422,.072),(.01,.072)],n=96)
    turn('FFF2D6',[(.487,.956),(.468,.954),(.46,.92),(.457,.102),(.428,.08),(.01,.08)],n=96,cap=False)
    ring(INK,0,0,.959,.505,.031)
    ring('=D1F9FF',0,0,.084,.505,.009)
    path=[(.457,0,.813),(.542,0,.813)]
    path.extend([(.55+.293*sin(i*pi/32),0,.511+.302*cos(i*pi/32)) for i in range(33)])
    path.append((.453,0,.209))
    tube(c,path,.063,24)
    for z in (.214,.808):
        ball(c,.501,0,z,.049,.096,.085)
    # Miniature mountain enamel badge.
    with at(-.031,-.505,.508,rz=-.053):
        button('143357',0,-.031,0,.25,.084)
        bezel('FEC451',0,-.038,0,.235,.014)
        button('FF8D26',.043,-.046,.088,.068,.021)
        panel('67CDA9',[(-.19,-.126),(-.091,.101),(.059,-.126)],-.049,.014)
        panel('FFF2C4',[(-.09,-.127),(.058,.067),(.185,-.127)],-.058,.017)
        panel('147782',[(-.034,-.127),(.053,-.021),(.077,-.045),(.095,-.019),(.154,-.127)],-.069,.008)

def camera():
    # A pocket camera in seafoam polymer with a metal top and a concentric lens.
    box('!243041',0,0,.009,1.35,.418,.766,.079)
    box('=13BCAC',0,-.074,.069,1.369,.366,.661,.074)
    box(STEEL,0,-.007,.627,1.381,.472,.203,.062)
    box(STEEL,0,0,0,1.366,.469,.105,.043)
    box(INK,-.529,-.24,.086,.253,.173,.573,.071)
    for j in range(6):
        box('!3B4255',-.534,-.322,.157+j*.073,.181,.027,.019,.008)
    box('1E3452',.13,-.009,.77,.364,.385,.196,.052)
    box(STEEL,.135,-.036,.834,.341,.369,.144,.047)
    box(INK,.137,-.208,.849,.229,.048,.107,.017)
    box('=245F83',.14,-.239,.866,.174,.028,.073,.012)
    box(WARM,-.452,-.248,.697,.209,.021,.086,.015)
    box(INK,.478,-.253,.691,.195,.024,.092,.029)
    button('+FF8F44',.518,-.271,.737,.028,.012)
    for x in (-.435,.469):
        disk(INK,x,-.042,.823,.115,.051)
        disk(CORAL if x<0 else STEEL,x,-.042,.868,.091,.044)
    for c,y,w,depth in ((STEEL,-.304,.349,.095),(INK,-.363,.314,.082),
                         ('*596580',-.456,.301,.105),(INK,-.514,.275,.071),
                         ('=151538',-.534,.224,.041)):
        button(c,.104,y,.404,w,depth)
    bezel(STEEL,.104,-.504,.404,.266,.01)
    bezel('=24407E',.104,-.539,.404,.182,.021)
    ball('=193369',.104,-.535,.404,.169,.052,.169)
    ball('=0F1838',.104,-.568,.404,.114,.035,.115)
    ball('67DFFF',.049,-.596,.466,.036,.009,.03)
    ball(WHITE,.143,-.598,.383,.014)
    for d in (-1,1):
        bezel(STEEL,d*.691,0,.648,.047,.013)

def cactus():
    pot='F76842'
    disk('AC4935',0,0,0,.207,.038,.224)
    disk(pot,0,0,.029,.215,.267,.275,r=.012)
    disk('FF8760',0,0,.26,.296,.078,r=.017)
    disk('63353A',0,0,.327,.259,.022)
    ring('FFE4AE',0,0,.215,.258,.011)
    ring('FFD694',0,0,.186,.253,.005)
    for j in range(12):
        with at(rz=tau*j/12):
            with at(0,-.239,.132,ry=pi/4):
                box(WARM,0,0,-.027,.054,.019,.054,.004)
    for j in range(16):
        a=j*tau/16
        ball(('C88152','DFA366','A86742')[j%3],.202*cos(a),.196*sin(a),.349,.031,.028,.022)
    # Deep and shallow ribs alternate around the plant. A pair of off-axis arms
    # and the small flowering crown break the rotational symmetry.
    for d in (-1,1):
        height=.746+d*.089
        path=[(0,0,.499),(.139*d,0,.499)]
        for i in range(15):
            a=pi*i/28
            path.append((d*(.154+.116*sin(a)),0,.615-.116*cos(a)))
        path.append((.27*d,0,height))
        tube('0C9967',path,.068,28)
        ball(JADE,.27*d,0,height,.069,.068,.073)
        for i in (-1,1):
            for j in range(3):
                z=.606+(height-.595)*j/3
                ball('CCE595',.27*d+i*.021,-.061,z,.006)
            ball(WARM,.27*d+i*.023,-.067,height-.039,.007)
    disk('137E5B',0,0,.337,.103,.587,.103,n=32)
    ball('137E5B',0,0,.926,.103)
    for j in range(9):
        with at(rz=tau*j/9):
            x=.085
            col='21BE75' if j%2 else '3DC66F'
            ball(col,x,0,.655,.048,.043,.346)
            for i in range(5):
                z=.442+.109*i+.019*(j%2)
                dx=x+.047*sqrt(1-((z-.655)/.352)**2)
                ball('FFE2A1',dx,0,z,.009)
                pin(WARM,(dx,0,z),(dx+.018,0,z+.013),.004,.001,n=6)
    with at(-.058,-.032,1.004,rx=.423,ry=-.306):
        for i in range(8):
            with at(rz=i*pi/4,ry=-.491):
                ball('FF4086',.057,0,.013,.067,.039,.031)
        ball(HONEY,0,0,.053,.046)

def teapot():
    jade='=32B5A1'
    disk('095F62',0,0,0,.281,.048,.305)
    turn(jade,[(.013,.039),(.278,.036),(.345,.062),(.4,.11),(.457,.21),(.481,.335),
               (.477,.405),(.45,.501),(.384,.613),(.317,.687),(.3,.712),(.016,.712)],n=96)
    ring('F8E8BA',0,0,.431,.478,.015)
    ring(GOLD,0,0,.394,.481,.008)
    for j in range(12):
        with at(rz=j*tau/12):
            ball(WARM,0,-.474,.326,.036,.012,.036)
    ring('084C59',0,0,.71,.299,.018)
    turn('=FFEECC',[(.014,.718),(.328,.712),(.334,.739),(.312,.772),(.219,.818),
                   (.103,.842),(.009,.842)],n=72)
    ring(GOLD,0,0,.745,.322,.011)
    disk(GOLD,0,0,.827,.062,.054,.045)
    ball('=EA5740',0,0,.907,.084,.079,.06)
    # Bent polished walnut grip and a hollow, flared, ceramic spout.
    sweep('8D4625',(-.336,0,.588),(-.838,0,.896),(-.912,0,.191),(-.354,0,.182),.061)
    for x,z in ((-.358,.603),(-.378,.181)):
        ball(GOLD,x,0,z,.084,.081,.077)
    sweep(jade,(.349,0,.297),(.721,0,.313),(.596,0,.691),(.821,0,.736),.151,.063,32)
    with at(.819,0,.727,ry=.804):
        turn(jade,[(.06,-.047),(.063,.019),(.103,.083),(.109,.1),(.094,.113),(.074,.109),
                   (.056,.074),(.051,.031)],cap=False)
        disk('!103C45',0,0,.079,.063,.006)
        ring(GOLD,0,0,.098,.105,.008)
