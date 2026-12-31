"""The Sunken Crown. Reef wildlife, ancient treasure and maritime monuments."""
from season import *

IVORY = 'FFF1CD'
PEARL = '=FFF5F7'
PATINA = '007D87'
SALMON = 'FE535E'

def jewel(x,y,z,r):
    ball(PEARL,x,y,z,r,detail=3)
    ball('!FFFFFF',x-r*.405,y-r*.714,z+r*.564,r*.133)

def crown(x,y,z,r):
    with place(x,y,z,r):
        disc(GOLD,0,0,0,.99,.416,1.07,18,.052)
        ring(BRASS,0,0,.066,1,.057)
        for i in range(7):
            with place(rz=i*tau/7):
                rod(GOLD,(0,-.908,.324),(0,-1.134,.996),.373,.031,5)
                ball(GOLD,0,-1.134,.997,.098)
                ball('=16D7C5',0,-1.065,.331,.129)

def shell(k):
    # Each flute is a solid rib between the scalloped lips.
    with place(0,.158,.139):
        for inclination,width in ((.01,.703),(-1.794,.855)):
            with place(rx=inclination):
                for i in range(11):
                    a = (i-5)*.214
                    x = .705*width*sin(a)
                    y = -width*cos(a)*(.911+.089*cos(a*2))
                    candy(rim(k) if i%2 else coat(k),(.037*sin(a),0,0),(x,y,.093),.102,.107)
                    rod('FFCEB0',(0,0,.015),(x*.878,y*.878,.177),.018,.008)
    # The hinge is behind the pearl, with the back fan rising away from it.
    jewel(0,-.091,.477,.216)
    crown(0,-.091,.648,.109)
    for s in (-1,1):
        coral(s*.428,.173,.319,SALMON)
        ball(PEARL,.281*s,-.176,.284,.063)

def treasure(k):
    with place(-.043,.084,.079,rz=-.221):
        box(WOOD,0,0,.009,.725,.472,.352,.023)
        for j in range(4):
            box('AA5933',0,-.242,.041+.075*j,.695,.024,.063)
        box(rim(k),0,0,.013,.754,.489,.073,.01)
        box(GOLD,0,0,.323,.75,.476,.049)
        for s in (-1,1):
            box(BRASS,.286*s,-.267,.044,.071,.043,.29,.008)
        with place(0,.19,.345,rx=-1.156):
            box(coat(k),0,-.24,.028,.753,.484,.136,.023)
            box(BRASS,0,-.24,-.016,.76,.49,.055)
            box('522355',0,-.24,-.033,.667,.408,.047)
            for x in (-.287,.284):
                box(GOLD,x,-.249,.125,.078,.482,.056)
            ball(rim(k),0,-.261,.164,.36,.201,.087)
        box(GOLD,0,-.288,.142,.164,.051,.204,.02)
        ball(INK,0,-.319,.273,.034,.01,.034)
        box(INK,0,-.317,.193,.04,.011,.068)
        for j in range(31):
            x,y = rand(-.29,.284),rand(-.183,.111)
            disc(GOLD,x,y,.357,.057,rand(.03,.123),n=12)
        for j in range(4):
            with place(-.216+j*.155,-.098,.423,.246,ry=.25*j-.46):
                disc(light(k) if j%2 else coat(k),0,0,0,.04,.308,.276,6)
                disc(light(k),0,0,.294,.269,.143,.154,6)
        for j in range(9):
            t=j/8
            ball(PEARL,.129+.077*sin(pi*t),-.183-.136*sin(pi*t*.553),.474-.349*t,.033)
    for i in range(6):
        disc(GOLD,.219+i*.042,-.337+.06*sin(i),.064,.074,.023,n=16)

def turtle(k):
    with place(0,.135,.091,rz=-.388):
        for sign in (-1,1):
            candy('00A380',(sign*.217,-.066,.1),(sign*.599,-.333,.048),.088,.127)
            candy('24897B',(sign*.146,.211,.09),(sign*.442,.379,.052),.071,.114)
        ball('FFF1A5',0,0,.168,.413,.452,.157,3)
        ball(rim(k),0,.036,.234,.428,.47,.242,3)
        for i in range(8):
            a = tau*i/8
            with place(.28*cos(a),.036+.313*sin(a),.367,rz=a,ry=.6):
                disc(coat(k),0,0,-.047,.127,.097,.104,6,.013)
        ball('73DCA2',0,-.439,.227,.221,.197,.173,3)
        for s in (-1,1):
            eye(.124*s,-.577,.263,.046,s)
            ball('1C816F',.041*s,-.619,.233,.012)
    disc('F4C970',.014,.16,.492,.27,.093,.221,9,.012)
    with place(0,0,.574):
        palm(-.049,.192,.51)
        palm(.105,.1,.329)
        coral(-.084,.03,.128,SALMON)
    for j in range(6):
        ball('E7FFFE',.452+j*.036,.17+j*.023,.012,.056,.017,.014)

def wave(k):
    profile = [(-.51,.024),(.28,.024),(.43,.148),(.547,.364),(.523,.556),(.456,.69),
               (.283,.776),(.129,.724),(.037,.614),(.16,.635),(.284,.559),(.298,.426),
               (.181,.247),(-.15,.102)]
    faceplate(coat(k),profile,.086,.348,.021)
    for j in range(3):
        y = -.122-.003*j
        sweep((rim(k),light(k),'49CDFF')[j],[(-.39+j*.174,y,.06),(.358+j*.082,y,.18),(.559,y,.589),(.276,y,.711)],
              [.014,.016,.026,.012])
    for m in range(21):
        a = rand(-.126,.282)
        t = rand(0,1)
        ball('E8FFFD',.079+.348*t,a,.656+.094*sin(t*pi),rand(.051,.098))
    for m in range(8):
        ball('A8FFFF',rand(-.107,.263),rand(-.064,.16),rand(.698,.878),rand(.012,.038))
    with place(-.089,-.28,.126,ry=-.244):
        rod(BRASS,(0,0,.028),(0,0,.926),.038)
        for s in (-1,1):
            tube(GOLD,[(0,0,.641),(.143*s,0,.668),(.188*s,0,.735),(.188*s,0,.916)],.029)
        for i in (-1,0,1):
            h = .889 if i else .949
            disc(GOLD,.188*i,0,h,.062,.17,.005,6)
            ball(HALO,.188*i,-.031,h,.024)
        ball(GOLD,0,0,.632,.083)
        ball('=19CBF0',0,-.059,.64,.052)
    for j in range(11):
        ball('EAFFFF',rand(-.496,.517),rand(-.28,-.218),rand(.047,.101),rand(.038,.079))

def crab(k):
    with place(0,.089,.075):
        for s in (-1,1):
            for j in range(3):
                y = -.197+.141*j
                tube(rim(k),[(s*.217,y*.621,.136),(s*(.34+.051*j),y,.182),
                             (s*(.359+.056*j),y-.051,.021)],[.043,.037,.017])
            rod(rim(k),(s*.234,-.055,.224),(s*.466,-.072,.407),.042,.069)
            with place(s*.469,-.102,.457,rz=-s*.113,ry=s*.232):
                ball(coat(k),0,0,0,.134,.123,.119)
                for t in (-1,1):
                    sweep(coat(k),[(0,0,0),(.113*t,.005,.074),(.089*t,0,.161),(.026*t,0,.221)],
                          [.089,.086,.034,.005])
            rod('FF9932',(s*.134,0,.333),(s*.149,-.125,.493),.061)
            ball('FFFAEA',s*.144,-.129,.497,.099)
            eye(s*.144,-.202,.506,.057,s)
        ball(coat(k),0,.017,.267,.342,.241,.169,3)
        ball(shine[k],0,-.114,.216,.229,.137,.099)
        wheel(WOOD,0,-.248,.246,.043,.014)
        crown(0,.132,.407,.143)
        jewel(0,.038,.596,.044)

def diver(k):
    with place(0,.073,.089,rz=.219):
        disc(COPPER,0,0,.013,.391,.105,.377,n=18,edge=.021)
        disc(coat(k),0,0,.116,.376,.052,.347,n=18)
        ball(BRASS,0,0,.442,.357,.344,.359,3)
        for sign in (-1,1):
            with place(sign*.308,0,.444,ry=pi/2*sign):
                disc(rim(k),0,0,0,.144,.123,.154,n=16)
                ring(GOLD,0,0,.11,.14,.021)
                ball('=176177',0,0,.132,.111,.111,.03)
        with place(0,-.294,.449,rx=1.326):
            disc(rim(k),0,0,.013,.253,.074,n=24)
            ring(coat(k),0,0,.079,.244,.029)
            ring(GOLD,0,0,.083,.182,.017)
            ball('=084361',0,0,.086,.177,.177,.056,3)
            for j in range(10):
                ball(GOLD,.214*sin(j*pi/5),.214*cos(j*pi/5),.096,.017)
            for i in (-1,1):
                with place(.069*i,0,.141,rx=-pi/2):
                    ball('FFEBC6',0,0,0,.061,.029,.074)
                    eye(0,-.029,.003,.036,i)
                rod(BRASS,(.127*i,-.13,.129),(.127*i,.13,.129),.008)
        disc(coat(k),0,0,.754,.132,.082,.123,n=12)
        disc(GOLD,0,0,.824,.143,.032,n=16)
        ball(HALO,0,0,.841,.093,.092,.067)
    for i in range(4):
        jewel(-.416-.08*sin(i),.042,.433+i*.121,.034+i*.006)

def compass(k):
    box('AD6637',0,.132,.041,.417,.337,.287,.033)
    with place(0,.032,.531,rx=.879,rz=.159):
        disc(rim(k),0,0,-.127,.443,.147,n=32,edge=.022)
        disc(GOLD,0,0,.002,.441,.067,n=40)
        disc('FFECC3',0,0,.062,.384,.023,n=40)
        ring(coat(k),0,0,.067,.408,.031)
        for i in range(24):
            with place(rz=i*pi/12):
                box(ABYSS,0,.335,.084,.01,.065 if i%3==0 else .031,.012,.003)
        for j in range(8):
            with place(rz=j*pi/4):
                r=.283 if j%2==0 else .196
                for side in (-1,1):
                    solid('007B91' if side==1 else '58CBC6',[(0,0,.111),(side*.059,.048,.091),(0,r,.098)],[(0,1,2)])
        with place(rz=-.493):
            for i in (0,1):
                with place(rz=i*pi):
                    layers(coat(k) if i==0 else ABYSS,[[(x,y,z) for (x,y) in [(-.07,0),(.07,0),(0,.362)]] for z in (.121,.159)],.006)
        ball(GOLD,0,0,.176,.067)
        ring(GOLD,0,.492,-.042,.106,.026)
    palm(.495,.241,.428)

def ruins(k):
    with place(0,.158,.066,rz=-.157):
        disc('D9A364',0,0,0,.487,.075,.462,10,.014)
        disc(IVORY,0,0,.062,.451,.059,n=10)
        for i in range(8):
            a = i*pi/4
            x,y=.319*cos(a),.319*sin(a)
            h=.493 if i!=6 else .129
            disc(GOLD,x,y,.104,.092,.042,n=12)
            disc('F7DDB6',x,y,.143,.074,h,.066,10)
            disc('FFEEC5',x,y,.134+h,.096,.047,n=12)
            disc(coat(k),x,y,.162+h,.086,.032,n=10)
        disc(IVORY,0,0,.649,.466,.072,n=12)
        disc(GOLD,0,0,.702,.433,.046,n=16)
        ball(coat(k),0,0,.735,.409,.409,.237,3)
        for j in range(8):
            a=j*pi/4
            tube(GOLD,[(.408*cos(a)*cos(u),.408*sin(a)*cos(u),.735+.24*sin(u)) for u in [i*pi/16 for i in range(9)]],.011)
        crown(0,.006,.923,.087)
        jewel(0,-.119,.381,.109)
    coral(-.428,-.182,.32,SALMON)
    for j in range(3):
        box(IVORY,.066,-.312-j*.079,.139-.047*j,.226,.093,.048)

tiles=[shell,treasure,turtle,wave,crab,diver,compass,ruins]
