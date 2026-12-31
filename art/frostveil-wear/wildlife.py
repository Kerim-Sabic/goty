"""Frostveil miniature actors. Local hinges are composed after the root paths."""
from north import *

FUR='~FFFBEB'
BLACK='170F30'
PEACH='=FF8874'
EYE='=171732'
SABLE='~AA532B'
COCOA='~673324'

def gaze(x,y,z,r,tilt=0):
    for s in S:
        with place(x*s,y,z,ry=s*tilt):
            ball(EYE,0,0,0,r,.626*r,1.194*r,3)
            ball(SNOW,-r*.237,-r*.565,.492*r,r*.295)
            ball(SKY,r*.3,-r*.48,-.594*r,r*.113)

def snout(y,z,tint,width,nose=BLACK):
    for s in S:
        ball(tint,s*width*.39,y,z,width*.595,width*.511,width*.519)
    ball(nose,0,y-width*.498,z+width*.334,width*.305,width*.214,width*.228,3)

def ear(s,x,y,z,r,c,inner):
    ball(c,x*s,y,z,r,.637*r,r,3)
    ball(inner,x*s,y-r*.467,z,r*.644,r*.212,r*.659)

def seal(part):
    # The seal banks and sweeps its front flippers down on landing.
    with part():
        ball('~8CA1B8',0,.122,.243,.322,.467,.24,3)
        ball('EEF8FE',0,-.082,.204,.271,.286,.193)
        ball('~A0BBD3',0,-.151,.461,.393,.342,.311,3)
        for s in S:
            with place(.097*s,.559,.334,ry=.738*s):
                ball('536A91',0,0,.073,.089,.103,.18)
            for j in range(3):
                ball('566888',s*.304,.079+.091*j,.306,.033)
            ball(PEACH,.252*s,-.403,.439,.058,.032,.026)
        snout(-.46,.394,SNOW,.158)
        gaze(.166,-.457,.518,.064)
        for s in S:
            for k in range(2):
                rod(NAVY,(s*.085,-.529,.407-.03*k),(s*.263,-.478,.418-.071*k),.008,.005)
        ball('=FD7A89',0,-.476,.328,.042,.035,.051)
        # Warm knitted bobble cap.
        with place(.054,-.105,.714,ry=.153):
            ball('~FF5723',0,0,.06,.228,.203,.165)
            ring('~D92A1E',0,0,.029,.209,.049)
            ball(WOOL,0,0,.23,.088)
    for s in S:
        with part(lambda f,s=s:hinge((s*.24,0,.247),Y(s*(.615*beat(f,4,2.8)+.34*beat(f,8,2))))):
            with place(s*.254,0,.239,ry=-s*.915):
                ball('=627995',0,0,-.154,.095,.149,.209)

def vole(part):
    with part():
        ball(FUR,0,0,.35,.284,.243,.272,3)
        for s in S:
            ear(s,.246,.026,.753,.147,FUR,PEACH)
            ball(PEACH,.131*s,-.092,.107,.09,.159,.075)
        ball(FUR,0,-.059,.581,.371,.288,.294,3)
        ring(BLUE,0,0,.356,.239,.043)
        snout(-.332,.531,WOOL,.117,PEACH)
        gaze(.153,-.315,.631,.053)
        for s in S:
            for j in range(2):rod(SEAM,(.144*s,-.32,.514-j*.028),(.341*s,-.301,.544-j*.062),.006)
        arc(PEACH,.255,.068,.218,.189,.024,-pi*.81,pi*.206)
    for s in S:
        with part(lambda f,s=s:T(0,-.141*beat(f,5,2),-.19*beat(f,5,2) if s==-1 else .087*rise(f))):
            ball(WOOL,s*.172,-.219,.311,.077,.091,.11)

def ermine(part):
    with part():
        ball(FUR,0,.012,.336,.177,.17,.291,3)
        ball(FUR,0,-.091,.651,.296,.253,.238,3)
        for s in S:
            ear(s,.225,-.044,.808,.086,COCOA,PEACH)
            ball(COCOA,s*.117,-.056,.11,.077,.118,.072)
            ball('=FB6387',s*.19,-.296,.599,.049,.024,.028)
        gaze(.118,-.323,.674,.056)
        snout(-.309,.58,SNOW,.124)
        ring(PINK,0,0,.448,.177,.049)
        with place(.149,.04,.448,ry=-.823):
            box(PINK,0,0,-.248,.099,.064,.281,.017)
    with part(lambda f:hinge((.089,.124,.19),Y(.383*sin(tau*f/6)))):
        arc(FUR,.249,.195,.367,.23,.066,-pi*.709,.78)
        ball(BLACK,.401,.195,.552,.091,.074,.12)
    for s in S:
        with part(lambda f,s=s:hinge((s*.127,0,.369),Y(.541*sin(tau*f/6)))):
            with place(s*.127,0,.369,ry=s*1.096):
                ball(FUR,0,0,.117,.068,.082,.144)

def beaver(part):
    with part():
        with place(.234,.142,.15,ry=.956):
            ball(COCOA,0,0,.234,.13,.071,.303,3)
            for j in range(4):
                box(SABLE,0,-.073,.097+.089*j,.188,.018,.021)
        ball(SABLE,0,0,.335,.278,.245,.275,3)
        ball(SABLE,0,-.082,.571,.36,.295,.284,3)
        for s in S:
            ear(s,.262,0,.735,.102,COCOA,SEAM)
            ball(COCOA,.155*s,-.067,.113,.096,.154,.073)
            ball(COCOA,.201*s,-.18,.296,.082,.095,.11)
            box(SNOW,.044*s,-.402,.346,.081,.061,.127,.012)
        snout(-.341,.491,'E99645',.189)
        gaze(.159,-.35,.623,.052)
        ball(PINE,0,-.041,.824,.248,.252,.125)
        ball('=148472',0,-.206,.797,.291,.217,.046)
        ball(H,0,-.019,.957,.037)

def route(i,f):
    h=rise(f)
    if i==0:
        return T(1.31-.302*h,-.351,.063+.087*h+.117*beat(f,3,1.98))@Z(-.51+.304*h)@Y(-.192*beat(f,4,2.11))@K(.692)
    if i==1:
        return T(.945,-.25,.083+.202*beat(f,3,2.01))@Z(-.471)@X(-.238*beat(f,5,2))@K(.747)
    if i==2:
        t=tau*ramp(f,0,11)
        return T(.824+.332*sin(t),-.279+.31*sin(2*t),.046+.076*abs(sin(t)))@Z(-.3+.848*cos(t)*h)@Y(.304*sin(t))@K(.696)
    if i==3:
        return T(1.127+.064*h,-.275,.024+.927*h)@Z(-.452)@Y(-.173*h)@K(.717)
    return northern_path(i,f)

def lesson(sh,i):
    if i==0:
        with sh.group():
            disc('=328ACB',.886,-.29,.027,.426,.078,.492,9,ratio=.72)
            disc('=D5F8FF',.886,-.29,.101,.493,.053,.444,9,ratio=.72)
        # Towel follows the moving palm, with a lower fringe and a woven stripe.
        hand=sh.rig.pose.bones['handslot.l']
        def offer(f):
            grip=sh.rig.matrix_world@hand.head
            return Matrix.Translation(grip)@T(.072,-.182,.011)@Y(-.174*rise(f))
        with sh.group(motion=offer):
            box(FUR,0,0,-.501,.314,.071,.567,.026)
            for j in range(2):box(TEAL,0,-.044,-.468+.063*j,.316,.014,.035)
            for j in range(6):rod(WOOL,(-.124+j*.051,0,-.484),(-.124+j*.051,0,-.567),.019)
    if i==1:
        with sh.group():
            box(NAVY,.848,-.313,.034,.764,.511,.052,.016)
            box('=409ADF',.848,-.313,.081,.724,.5,.061,.024)
            box(ICE,.848,-.313,.113,.664,.443,.014,.006)
        with sh.group(motion=lambda f:hinge((.711,-.491,.143),K(.001+ramp(f,4,5)-ramp(f,9,12)))):
            ball(BLUE,.711,-.491,.143,.075,.041,.009)
            for j in range(3):ball(BLUE,.646+.061*j,-.428,.143,.021,.025,.009)
    if i==2:
        for j in range(12):
            a=j*tau/12
            with sh.group(motion=lambda f,j=j:hinge((.824+.332*sin(a),-.279+.31*sin(2*a),.091),K(.001+beat(f,j,2.48)*rise(f)))):
                ball(GLOW,.824+.332*sin(a),-.279+.31*sin(2*a),.091,.04)
    if i==3:
        def tile(f):
            h=rise(f)
            return T(1.112-.128*h,-.28+.492*h,.703+1.01*h)@Y(-pi*.5+.623*h)
        with sh.group(motion=tile):
            box(SNOW,0,0,-.243,.101,.422,.488,.019)
            box(PINE,.061,0,-.243,.031,.433,.479)

def mascot(sh,i,solo=False):
    def part(motion=lambda f:K(1)):
        return sh.group(motion=lambda f:(Z(-.33) if solo else route(i,f))@motion(0 if solo else f))
    if i<4:
        (seal,vole,ermine,beaver)[i](part)
        if not solo:lesson(sh,i)
    else:
        northern(sh,i,part,solo)

def northern_path(i,f):
    h=rise(f)
    if i==4:
        # The paw catches the loose end, then settles below it.
        return T(.994+.126*h,-.151,.047+.686*jump(f))@Z(-.419)@Y(-.216*h)@K(.716)
    if i==5:
        return T(1.211-.103*h,-.432,.126+.311*rise(f))@Z(-.421)@K(.675)
    if i==6:
        return T(.826+.247*h,-.274,.042+.29*jump(f))@Z(-.533)@Y(.193*jump(f))@K(.751)
    return T(1.094,-.372,.076+.091*beat(f,6,2.5))@Z(-.411)@K(.757)

def hare(part):
    with part():
        ball(BRUSH,0,0,.311,.235,.181,.266,3)
        ball(FUR,0,-.129,.271,.192,.114,.193)
        ball('=C9DEF4',0,-.053,.567,.334,.293,.287,3)
        ball(SNOW,.213,.111,.223,.116)
        for s in S:
            ball(FUR,s*.153,-.116,.109,.112,.154,.076)
            ball(PEACH,s*.198,-.289,.519,.061,.038,.035)
        snout(-.326,.497,SNOW,.127,PINK)
        gaze(.143,-.318,.602,.066)
        knot_y=-.247
        ring(AQUA,0,0,.371,.202,.043)
        needle(0,knot_y,.34,.081,H)
    for s in S:
        with part(lambda f,s=s:hinge((.121*s,-.023,.721),Y(s*.25*rise(f)))):
            with place(.121*s,-.023,.721,ry=s*.312):
                ball(BRUSH,0,0,.231,.115,.086,.339,3)
                ball(CERISE,0,-.065,.243,.061,.038,.241)
                ball(SNOW,0,-.079,.39,.036,.013,.076)
        with part(lambda f,s=s:hinge((s*.169,-.019,.319),Y(s*(.547+1.693*beat(f,5.22,2.85))))):
            ball(BRUSH,s*.169,-.097,.194,.083,.072,.178)

def owl(part):
    with part():
        ball('=557FDF',0,0,.312,.263,.218,.296,3)
        ball(ICE,0,-.101,.316,.19,.168,.198)
        for s in S:
            ball(G,s*.113,-.09,.086,.084,.118,.052)
        for k in range(2):
            chevron(0,-.265,.26+.078*k,.099,LILAC)
    with part(lambda f:hinge((0,-.04,.531),Z(.932*beat(f,4,3.77)-.436*beat(f,8,3.41)))):
        ball('=4462CD',0,-.052,.621,.36,.286,.262,3)
        for s in S:
            ball(SNOW,.139*s,-.248,.619,.189,.101,.182)
            bezel('=80F6FF',.147*s,-.341,.633,.128,.026)
            with place(.219*s,-.067,.77,ry=.591*s):
                spear(ICE,0,0,-.06,.128,.311)
        gaze(.149,-.338,.64,.091)
        rod(ORANGE,(0,-.36,.61),(0,-.403,.502),.069,.009,5)
        needle(0,-.279,.842,.104,G)
    for s in S:
        with part(lambda f,s=s:hinge((s*.206,0,.384),Y(-s*(.437+1.241*beat(f,6,3.02))))):
            for j in range(3):
                with place(.219*s,.049*j,.429,ry=-s*.232*j):
                    ball((SKY,LILAC,ICE)[j],0,0,-.153,.087,.081,.187-.024*j)

def lynx(part):
    coat='~CCDBED'
    with part():
        ball(coat,0,.064,.316,.242,.274,.191,3)
        ball(coat,0,-.047,.564,.351,.275,.306,3)
        for s in S:
            with place(.228*s,-.044,.704,ry=.329*s):
                rod(coat,(0,0,-.063),(0,0,.257),.163,.033,5)
                rod(PEACH,(0,-.129,.031),(0,-.033,.207),.086,.009,4)
                rod(NAVY,(0,0,.213),(s*.061,0,.356),.051,.006)
            for j in range(2):
                with place(s*.251,-.101,.422+j*.072,ry=-s*.82):
                    ball(SNOW,0,0,-.049,.083,.092,.157)
                ball(NAVY,s*(.186+.065*j),-.26,.51,.021)
        snout(-.319,.467,SNOW,.151,NAVY)
        gaze(.134,-.296,.578,.061,.213)
        ring(CERISE,0,.009,.319,.227,.034)
        for j in range(-1,2):
            ball('47609E',j*.083,-.247,.786-.035*abs(j),.027,.034,.063)
        with place(.231,.213,.31,ry=.813):
            ball(coat,0,0,.074,.064,.083,.149)
            ball(NAVY,0,0,.214,.067)
    for s in S:
        with part(lambda f,s=s:hinge((s*.118,0,.281),Y(-s*.971*jump(f)))):
            for j in S:
                ball(coat,.129*s,.151*j,.166,.081,.087,.122)
                ball('48609C',.129*s,.151*j-.063,.082,.087,.113,.064)

def ox(part):
    with part():
        ball(COCOA,0,.063,.328,.333,.303,.278,3)
        for s in S:
            for j in S:ball(NAVY,.146*s,.139*j,.112,.091,.104,.091)
        ring(PINE,0,.026,.283,.329,.04)
        jewel(0,-.326,.264,.061,G)
    with part(lambda f:hinge((0,-.092,.534),Y(.15*sin(f*tau/4)*rise(f)))):
        ball('~70332C',0,-.096,.561,.364,.311,.323,3)
        for s in S:
            ball(SABLE,.309*s,-.104,.572,.112,.132,.066)
            with place(s*.304,-.123,.758,ry=.365*s):
                arc(WOOL,0,0,.005,.163,.062,pi,2*pi)
                rod(H,(.163*s,0,.002),(.164*s,0,.111),.064,.004)
        for j in range(-2,3):
            ball(BIRCH,j*.093,-.219,.808-.036*abs(j),.101,.173,.129)
        gaze(.153,-.367,.605,.063)
        ball('=FFB084',0,-.359,.477,.225,.136,.116,3)
        for s in S:ball(COCOA,.087*s,-.479,.498,.032)
    with part(lambda f:hinge((0,-.464,.417),K(.008+.976*beat(f,6,2.71)))):
        ball('=5D1036',0,-.464,.417,.057,.03,.058)

def northern(sh,i,part,solo):
    (hare,owl,lynx,ox)[i-4](part)
    if solo:return
    if i==7:
        for j in range(2):
            def sound(f,j=j):
                v=ramp(f,4+j,8+j)
                return T(.822-.207*v,-.687,.395+.267*v)@Z(-.513)@K(.001+beat(f,6+j,2.009))
            with sh.group(motion=sound):bezel(ICE,0,0,0,.145,.021)
