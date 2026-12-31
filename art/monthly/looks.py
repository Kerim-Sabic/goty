"""Carved, enameled monthly costumes, authored in the rig's idle space."""
from math import cos, sin, pi, tau
import props
from sculpt import place, ball, disc, rod, ring, box, layers
from paint import RAMPS

G = "*FFBE2C"
S = "*E4F6FF"
W = "FFFAE9"
K = "=100F29"
A = "=06CCEE"
B = "133784"
R = "=F51C47"
P = "=FF76AB"
F = "13964B"
Y = "FFCA16"
O = "FF6614"
D = "53253A"
sides = (-1,1)

def rim(c,x,y,z,r,t):
    with place(x,y,z,rx=pi/2):
        ring(c,0,0,0,r,t,32)

def cab(c,x,y,z,r,trim=G):
    rim(trim,x,y,z,r,.17*r)
    ball(c,x,y-.015,z,r*.89,r*.6,r*.89)
    ball("!FFFFFF",x-.25*r,y-.56*r-.015,z+.37*r,r*.14)

def feather(c,x,y,z,w,h,angle):
    with place(x,y,z,ry=angle):
        ball(c,0,0,0,w,w*.44,h,detail=2)

def cut(c,x,y,z,w,h,d=.048,angle=0):
    with place(x,y,z,ry=angle):
        disc(c,0,0,-h,.006,h,w,5,.002,ratio=d/w)
        disc(c,0,0,0,w,h,.006,5,.002,ratio=d/w)

def star(c,x,y,z,r,n=5):
    edge = [(sin(i*pi/n)*r*(.46 if i%2 else 1),cos(i*pi/n)*r*(.46 if i%2 else 1)) for i in range(n*2)]
    layers(c, [[(x+u,y+depth,z+v) for u,v in edge] for depth in (-.03,.03)],.006)

def eyes(x,y,z,gap=.085,r=.036):
    for s in sides:
        ball(K,x+s*gap,y,z,r,r*.66,r*1.24)
        ball("!FFFFFF",x+s*gap-.008,y-r*.58,z+r*.42,r*.32)

def wand(x,y,z,c=G):
    rod(c,(x,y,.28),(x,y,z),.04,.049,16)
    ball(G,x,y,.28,.064)
    disc(G,x,y,z-.115,.07,.088,.12,16,.009)
    ring(G,x,y,z-.11,.061,.014)

def snow(x,y,z):
    for i in range(6):
        with place(x,y,z,ry=i*pi/3):
            rod(S,(0,0,.02),(0,0,.32),.035,.026,8)
            for s in sides:
                rod("!7CEFFF",(0,0,.15),(s*.082,0,.243),.024,.017)
            ball(A,0,0,.31,.041)
    cab(B,x,y-.03,z,.114)

def polar(part):
    if part == 'head':
        ring(G,0,-.01,2.23,.436,.034)
        for i in range(-3,4):
            a = i*.52
            with place(.449*sin(a),-.449*cos(a),2.29,rz=a):
                cut(("=37BAF7","=62EDF6")[i%2],0,0,.065,.141,.22 if i else .32,.09)
                cut(G,0,-.067,.041,.053,.133,.035)
        for s in sides:
            cab(A,s*.48,-.269,1.99,.102)
            for j in range(3):
                feather([S,"ACEDFF","50C3FF"][j],s*(.54+.04*j),-.11-j*.035,2.2-j*.106,
                        .102,.38-.045*j,s*(.68+.18*j))
        cab("=1F65E6",0,-.514,2.24,.123)
    elif part == 'hand':
        wand(-.58,-.25,1.19,B)
        snow(-.58,-.25,1.46)
    elif part == 'pet':
        ball("192458",0,0,0,.223,.193,.266)
        ball(W,0,-.108,-.052,.185,.12,.193)
        for s in sides:
            ball(W,s*.071,-.129,.046,.113,.078,.116)
            feather(B,s*.211,0,-.039,.065,.15,s*.55)
            ball(O,s*.084,-.047,-.226,.079,.114,.045)
        eyes(0,-.2,.052)
        ball(O,0,-.225,-.008,.061,.054,.036)
        ring(R,0,0,.125,.205,.037)
        ball("CE0947",0,0,.164,.205,.186,.139)
        ball(W,0,0,.307,.066)

def dress(i,role,scene,rig):
    look = LOOKS[i]
    visible = props._show_meshes(role, {"Knight_Helmet"} if role == "knight" else set(), scene)
    for obj in visible:
        if obj.name == "Barbarian_Round_Shield":
            obj.hide_render = True
    def bind(bone,fn):
        props._build_group(scene,rig,bone,visible,fn)
    bind("head",lambda:look("head"))
    bind("handslot.r",lambda:look("hand"))
    bind("handslot.l",lambda:look("offhand"))
    base,deep,accent,trim,light = RAMPS[i].split()
    for s in sides:
        bind("upperarm.l" if s>0 else "upperarm.r",lambda:props._pauldron(s,"*"+base,G))
    def pet():
        x,z = {3:(.88,1.55),4:(1.045,1.62),5:(1.002,1.434),6:(1.018,1.523),7:(1.06,1.438),8:(1.026,1.47),9:(1.04,1.431),10:(.938,1.418),11:(.948,1.32)}.get(i,(.9,1.46))
        with place(x,-.19,z,rz=-.32 if i%4 in (0,3) else .3):
            look("pet")
    bind("chest",pet)
    return visible


def heart(c,x,y,z,r):
    with place(x,y,z,s=r):
        for side in sides:
            feather(c,.36*side,0,.08,.555,.88,.63*side)
        ball("!FFF4E4",-.54,-.243,.57,.108,.032,.08)

def wings(x,y,z,r):
    for side in sides:
        for i in range(3):
            feather(("FFF6DA","FFFFFF","D6C6FD")[i],x+side*r*(1.1+.16*i),y,z+r*(.55-i*.38),
                    r*.29,r*(.86-.115*i),side*(.79+.28*i))

def heartspell(part):
    if part == "head":
        with place(z=1.985,ry=-.16):
            disc("B21450",0,0,-.06,.62,.123,.66,32,.028)
            ball("F62B68",0,0,.14,.687,.593,.293,detail=3)
            ring(G,0,0,0,.652,.023)
            for s in sides:
                feather(R,s*.18,0,.486,.14,.266,s*.94)
            cab(P,0,-.049,.443,.104)
            wings(0,-.592,.095,.162)
            heart(W,0,-.683,.108,.17)
            heart(R,0,-.731,.109,.116)
    elif part == "hand":
        wand(-.59,-.245,1.175,P)
        with place(-.59,-.245,1.37,rz=.32):
            rim(G,0,0,0,.233,.024)
            heart(R,0,-.014,0,.205)
            wings(0,.02,0,.163)
    elif part == "pet":
        for s in sides:
            feather(W,s*.096,0,.194,.085,.199,s*.27)
            feather(P,s*.096,-.044,.216,.049,.143,s*.27)
        wings(0,0,-.088,.149)
        ball(W,0,0,.003,.225,.196,.195)
        eyes(0,-.179,.016)
        ball(P,0,-.199,-.021,.028,.019,.022)
        heart(R,0,-.13,-.154,.126)
        for s in sides:
            ball(W,s*.126,-.15,-.148,.05)

def clover(x,y,z,r):
    for i in range(4):
        with place(x,y,z,ry=i*pi/2):
            heart("=34DD50",0,0,r*.59,r*.51)
    ball(G,x,y-.028,z,r*.196)

def coin(x,y,z,r):
    with place(x,y,z,rx=pi/2):
        disc(G,0,0,-.03,r,.06,n=24,edge=.008)
        ring("!FFF069",0,0,.035,r*.81,r*.075)
    star("DD780A",x,y-.045,z,r*.59)

def scout(part):
    if part == "head":
        with place(z=2.035,ry=.13):
            disc("048357",0,0,-.123,.718,.091,.756,32,.016)
            ring(G,0,0,-.073,.746,.021)
            disc("057C43",0,0,-.073,.473,.581,.563,24,.022)
            disc("1B2336",0,0,-.064,.491,.186,.52,24,.01)
            ring(G,0,0,.491,.553,.026)
            clover(0,-.562,.113,.281)
            for j in range(3):
                feather(["FCA30B","59EAE9","9DEC29"][j],.552+.081*j,-.031,.3-j*.12,.083,.328-.045*j,.533+.27*j)
    elif part == "hand":
        with place(-.585,-.22,.63,rz=.31,ry=-.38):
            disc("084A39",0,0,-.235,.052,.45,n=10)
            ball(G,0,0,-.231,.074)
            box(G,0,0,.138,.44,.11,.072,.022)
            cut("=69F199",0,0,.355,.121,.306,.04)
            cut("D9FFE5",0,-.035,.355,.013,.249,.01)
            coin(0,-.054,.149,.135)
    elif part == "offhand":
        ball("201C32",.544,-.182,.625,.22,.22,.182)
        ring(G,.544,-.182,.761,.168,.025)
        for i in range(6):
            ball(Y,.544+.109*cos(i),-.182+.105*sin(i),.783,.072,.072,.044)
    elif part == "pet":
        ball(K,0,0,0,.163,.14,.196)
        for s in sides:
            with place(s*.119,0,-.042,ry=-.436*s):
                ball(R,0,0,0,.145,.127,.21)
                for x,z in [(-.046,-.079),(.058,.012)]:
                    ball(K,x,-.12,z,.036,.021,.036)
            rod(K,(s*.06,0,.13),(s*.114,0,.273),.014)
            ball(Y,s*.114,0,.273,.028)
        ball("201839",0,-.032,.114,.164,.16,.14)
        eyes(0,-.179,.122,.067,.041)
        for s in sides:
            ball(P,s*.093,-.162,.062,.025)

def rain(part):
    if part == "head":
        ball("12B98C",0,0,1.993,.613,.586,.488,detail=3)
        disc("FFB012",0,0,1.9,.774,.158,.601,32,.022)
        ring("FFDC22",0,0,1.911,.76,.032)
        for s in sides:
            x = s*.284
            ball("72D92E",x,-.295,2.312,.192)
            ball(W,x,-.421,2.329,.13,.088,.142)
            ball(K,x,-.49,2.336,.081,.044,.099)
            ball("!FFFFFF",x-.027,-.53,2.371,.023)
            ball("=FF6568",s*.322,-.494,2.115,.071,.034,.043)
            rod("0A5141",(0,-.586,2.104),(s*.095,-.583,2.147),.018,.013)
    elif part == "hand":
        wand(-.634,-.253,1.158,"=134888")
        with place(-.634,-.253,1.278,rz=-.33):
            for x,h in [(-.195,.033),(0,.124),(.191,0)]:
                ball("E1FAFF",x,0,h,.169 if x else .215,.158,.173 if x else .229)
            cut(Y,.014,-.212,.051,.086,.154,.039,.42)
            cut(Y,-.037,-.225,-.095,.074,.147,.037,.42)
    elif part == "pet":
        ball(Y,0,0,-.049,.226,.177,.158)
        ball("FFDA16",0,-.056,.115,.174)
        eyes(0,-.204,.128,.079,.035)
        ball(O,0,-.235,.063,.102,.085,.041)
        for s in sides:
            feather("FE9C14",s*.21,0,-.062,.073,.121,-s*.61)
        ring(R,0,0,-.129,.24,.053)
        for i in range(4):
            ball(W,.236*sin(i*pi/2),.236*cos(i*pi/2),-.128,.058)



def flower(x,y,z,r,c,pollen,n=7):
    for i in range(n):
        a=i*tau/n
        feather(c,x+r*.63*sin(a),y,z+r*.63*cos(a),r*.316,r*.48,a)
    ball(pollen,x,y-.08*r,z,.44*r,.24*r,.44*r)
    for i in range(5):
        a = i*tau/5
        ball("FFEF73",x+r*.28*sin(a),y-r*.29,z+r*.28*cos(a),r*.067)

def blossom(part):
    if part == 'head':
        for s in sides:
            for j in range(3):
                feather(["13995C","8FD334","FF468F"][j],s*(.47+j*.073),-.04-j*.05,2.349-j*.143,
                        .128,.379-j*.026,s*(.51+j*.33))
            with place(s*.418,-.335,2.295,rz=s*.77):
                flower(0,0,0,.18,"FFF3ED",O,5)
            ball("=E62E5B",s*.517,-.254,1.92,.079)
        flower(0,-.369,2.465,.327,"FF4384",Y,6)
        cab("=FD1951",0,-.475,2.469,.09)
    elif part == "hand":
        with place(-.57,-.274,.649,ry=-.22,rz=-.36):
            rod(G,(0,0,-.2),(0,0,.16),.06)
            ball("=00494B",0,0,-.21,.082)
            cut("=EC2567",0,0,.43,.108,.46,.055)
            cut("FF8AA1",0,-.038,.414,.047,.393,.025)
            for s in sides:
                feather("3CBE66",s*.111,0,.175,.077,.199,s*1.13)
            flower(0,-.088,.16,.115,W,Y,5)
    elif part == "offhand":
        with place(.655,-.167,.683,rz=.09):
            rod(G,(0,-.1,0),(0,.17,0),.319)
            rim("06874B",0,-.114,0,.317,.053)
            flower(0,-.168,0,.333,"FFD1DC",O,6)
            cab(P,0,-.25,0,.089)
    elif part == "pet":
        for s in sides:
            for c,w in [("412970",1),("4BEDFE",.791)]:
                y = -.135+w*.145
                feather(c,s*.158,y,.111,w*.136,w*.214,s*.625)
                feather(c,s*.151,y,-.087,w*.092,w*.148,-s*.861)
            rod(K,(s*.04,-.066,.064),(s*.092,-.065,.196),.01)
            ball(G,s*.092,-.065,.194,.029)
            ball(W,s*.208,-.05,.165,.039)
        ball("2F1562",0,-.068,-.083,.071,.081,.16)
        ball("FF80C6",0,-.089,.025,.119)
        eyes(0,-.19,.03,.054,.025)

def honey(part):
    if part == "head":
        disc("682833",0,0,1.859,.942,.103,.589,36,.017)
        ring(G,0,0,1.871,.932,.022)
        for j in range(5):
            ball(["C95F0D","F38309","FF9F0F","FFB01A","FFD429"][j],0,0,1.98+j*.16,
                 .593-.016*j**2,.58-.016*j**2,.175,detail=3)
        for j in range(12):
            a = tau*j/12
            ball("=FFAE09",.853*sin(a),.853*cos(a),1.889,.075,.076,.086 if j%3 else .145)
        rim("E07000",0,-.576,2.278,.145,.037)
        ball("3C152A",0,-.586,2.278,.15,.043,.145)
        flower(.311,-.556,2.118,.195,W,O,6)
        flower(.141,-.579,1.977,.12,"FFB450",D,5)
        for s in sides:
            feather("DFFFFB",s*.145,.081,2.773,.087,.244,s*.89)
    elif part == "hand":
        with place(-.56,-.244,.639,ry=-.385):
            rod("8F4419",(0,0,-.363),(0,0,.373),.049)
            for j in range(4):
                disc("F39422",0,0,.247+j*.094,.178,.073,.169,n=24,edge=.02)
            for s in sides:
                ball("=FFB90D",s*.098,-.116,.365+s*.052,.067,.055,.118)
            ball("=F7990B",.103,-.122,.173,.05,.052,.076)
    elif part == "pet":
        for s in sides:
            feather("B7FCFF",s*.159,.01,.19,.085,.157,s*.73)
            rod(D,(s*.058,-.085,.125),(s*.094,-.145,.267),.014)
            ball(K,s*.094,-.145,.267,.03)
        ball("31182B",0,0,0,.226,.211,.216)
        ball(Y,0,0,-.098,.202,.193,.149)
        ball(D,0,0,-.189,.149,.14,.083)
        ball("FFCB29",0,-.047,.049,.225,.203,.164)
        eyes(0,-.239,.047,.083,.043)
        for s in sides:
            ball(R,s*.141,-.216,-.005,.032,.02,.021)



def reef(part):
    if part == "head":
        ball("197DDA",0,-.027,2.039,.568,.55,.359,detail=3)
        # Dorsal fin follows the bonnet seam, with a pale trailing edge.
        layers("0575B8",[[(u,y,z) for u,y in ((-w,d), (0,d-.15), (w,d), (0,d+.15))]
              for w,d,z in [(.155,0,2.27),(.136,.042,2.42),(.067,.17,2.601),(.008,.258,2.696)]],.004)
        for s in sides:
            x = s*.31
            feather("1377DB",s*.544,.019,1.959,.112,.314,s*1.06)
            ball(W,x,-.465,2.084,.109,.056,.105)
            ball(K,x,-.512,2.083,.076,.039,.078)
            ball("!FCFFFF",x-.025,-.544,2.121,.021)
            for i in range(3):
                feather("00479C",s*(.446+.044*i),-.336+.054*i,1.95,.019,.071,s*.27)
        for i in range(-3,4):
            x=i*.112
            z=1.923-.079*(i/3)**2
            y=-.551+.105*(i/3)**2
            rod(W,(x,y,z),(x*.946,y-.021,z-.102),.068,.004,n=7)
    elif part == "hand":
        with place(-.574,-.248,.65,ry=-.148):
            disc(B,0,0,-.21,.057,.426,n=12)
            rod(G,(0,0,-.485),(0,0,.387),.036)
            ball(A,0,0,-.477,.052)
            for i in (-1,0,1):
                rod(G,(.048*i,0,.35),(.153*i,0,.497),.037)
                rod(G,(.153*i,0,.494),(.154*i,0,.674),.035)
                cut("=2DE6EA",i*.154,0,.709,.075,.14 if i else .21)
            cab(A,0,-.023,.413,.078)
    elif part == "offhand":
        star("=FA4245",.56,-.266,.721,.189)
    elif part == "pet":
        for i in range(10):
            with place(ry=tau*i/10):
                disc("FFA214",0,0,.16,.057,.126,.006,n=6)
        ball("FFA514",0,0,0,.223,.173,.203)
        ball("FFF894",0,-.074,-.053,.206,.125,.157)
        for s in sides:
            feather(O,s*.21,-.021,-.061,.067,.108,s*1.471)
            ball(W,s*.082,-.149,.045,.071)
        eyes(0,-.207,.055,.08,.034)
        rim("EE5211",0,-.209,-.063,.038,.017)

def flame(x,y,z,r):
    with place(x,y,z,s=r):
        ball("FF4D0B",0,0,0,.61,.46,.631)
        for i in (-1,0,1):
            rod("FF500E",(i*.333,0,.055),(i*.576+.136,0,1.24 if i==0 else .695),.305,.02)
        ball("!FFC421",0,-.371,-.062,.376,.231,.42)

def mane(part):
    if part == "head":
        # Two offset locks in each fan make a scalloped lion hood.
        for j in range(13):
            a=(j-6)*.328
            feather(("DE390B","F48214")[j%2],.568*sin(a),.05,1.88+.544*cos(a),.184,.342,a+.21)
        ball("FAA42D",0,-.118,2.095,.58,.476,.325,detail=3)
        for s in sides:
            ball("FC9714",s*.423,-.247,2.312,.19)
            ball("A93808",s*.449,-.413,2.311,.111,.052,.111)
            ball(W,s*.08,-.571,2.024,.106,.061,.091)
        eyes(0,-.524,2.165,.239,.054)
        ball(D,0,-.635,2.079,.071,.041,.052)
        star(G,0,-.493,2.292,.127)
    elif part == "hand":
        with place(-.609,-.224,.632,ry=-.203,rz=-.3):
            rod(D,(0,0,-.42),(0,0,.58),.056)
            ball(G,0,0,-.423,.073)
            with place(z=.48,ry=pi/2):
                disc(G,0,0,-.318,.211,.636,n=8,edge=.029)
                disc("AF2810",0,0,-.221,.217,.442,n=8,edge=.036)
                for s in sides:
                    ring(Y,0,0,.26*s,.204,.018)
            star(G,0,-.214,.48,.195,8)
            cab(O,0,-.248,.48,.088)
    elif part == "pet":
        wings(0,0,-.043,.195)
        flame(0,0,.11,.191)
        ball("FF7721",0,-.069,-.025,.212,.181,.174)
        eyes(0,-.243,-.005,.081,.038)
        ball(Y,0,-.254,-.066,.064,.055,.033)
        for s in sides:
            ball(O,s*.082,-.064,-.18,.062,.083,.041)



def ink(part):
    if part == "head":
        ring(G,0,0,2.285,.368,.031)
        for s in sides:
            with place(.482*s,-.295,2.028,rz=s*.633):
                cab(A,0,0,0,.116)
                feather(G,s*.134,.015,.143,.062,.24,s*.65)
        # A pair of sweeping feather quills laid across the crown.
        with place(.06,-.11,2.274,ry=.531):
            for i in range(7):
                col = ["052B7E","1243CE","0271D2","00A8BB","00CBD1","49EFE0","BDFFDE"][i]
                length = .226-.016*i
                for s in sides:
                    feather(col,s*length*.5,0,.13+i*.077,.068,length,s*.874)
            rod(G,(0,-.051,0),(0,-.051,.717),.031,.006)
        cab("=1FB9CC",0,-.405,2.327,.12)
    elif part == "hand":
        with place(-.57,-.262,.647,ry=-.314,rz=-.375):
            disc("113066",0,0,-.277,.068,.495,n=16)
            for z in (-.265,.124,.18):
                ring(G,0,0,z,.07,.02)
            disc(G,0,0,.219,.079,.26,.178,n=6,a=pi/2)
            disc(G,0,0,.479,.178,.31,.006,n=6,a=pi/2)
            ball("181539",0,-.17,.474,.047)
            rod("181539",(0,-.173,.48),(0,-.007,.787),.009)
    elif part == "offhand":
        with place(.599,-.184,.712,rz=-.2,ry=.16):
            box("55354C",0,0,-.29,.478,.196,.58,.025)
            box("F7E0B4",0,-.035,-.266,.398,.158,.532,.012)
            box("034374",0,-.125,-.289,.464,.04,.578,.015)
            for s in sides:
                box(G,0,-.148,.223*s-.012,.395,.02,.024)
                box(G,.184*s,-.148,-.216,.024,.02,.45)
            star(G,0,-.156,0,.154,4)
            cab(A,0,-.188,0,.052)
    elif part == "pet":
        ball("=1E1A74",0,0,-.035,.203,.168,.19)
        rod("=1E1A74",(0,0,.041),(.075,.016,.272),.177,.012,16)
        wings(0,0,0,.174)
        for s in sides:
            ball(W,s*.076,-.156,-.036,.058,.033,.067)
        eyes(0,-.182,-.037,.074,.032)
        ball(A,.106,0,.311,.039)

def pumpkin(x,y,z,r):
    with place(x,y,z,s=r):
        for j in range(9):
            a = j*tau/9
            ball(("FF6306","FF8218")[j%2],.61*sin(a),-.55*cos(a),0,.404,.412,.78)
        for s in sides:
            with place(s*.366,-.863,.086,ry=s*.252):
                cut("33112B",0,0,0,.212,.241,.06)
                cut("!FFDB16",0,-.047,0,.149,.164,.063)
        for j in range(-2,3):
            ball("4B1534",.138*j,-.947+.006*j*j,-.322+.023*j*j,.116,.065,.059)
        rod("527121",(0,0,.62),(.093,.02,.973),.154,.119)
        feather("9DE336",.29,-.018,.795,.118,.295,1.24)

def hexmage(part):
    if part == "head":
        with place(z=1.933,ry=-.134):
            disc("351435",0,0,-.062,.931,.103,.616,32,.02)
            ring("8C2DC3",0,0,-.059,.912,.048)
            for j in range(14):
                a = tau*j/14
                ball("FFB423",.901*cos(a),.901*sin(a),-.058,.035)
            disc("501075",0,0,.019,.54,.4,.311,18,.017)
            disc("E23B0B",0,0,.026,.562,.171,.463,22,.013)
            rod("7423AC",(0,0,.365),(.16,.016,.668),.327,.172,16)
            rod("7626A8",(.126,.016,.628),(.535,.016,.737),.205,.026,14)
            star("!FDBC23",.544,0,.63,.095)
            pumpkin(0,-.536,.187,.298)
    elif part == "hand":
        with place(-.586,-.257,.647,ry=-.21):
            disc("6A3CA6",0,0,-.202,.045,.55)
            ball(G,0,0,-.213,.066)
            ball("372039",0,0,.426,.229,.2,.2)
            ring("*944BC6",0,0,.565,.197,.029)
            ball("!81EB17",0,0,.556,.182,.18,.059)
            for j in range(3):
                ball("=88F50D",.1*cos(j*2.2),-.047,.617+j*.106,.057-.009*j)
    elif part == "pet":
        for s in sides:
            for j in range(3):
                feather("65169B",s*(.18+j*.064),.014,j*.05-.016,.056,.119,s*.66)
            rod("311559",(s*.073,0,.055),(s*.12,0,.226),.079,.006)
        ball("362059",0,0,0,.184,.15,.169)
        for s in sides:
            ball("!FFBA24",s*.071,-.142,.014,.036)
            rod(W,(s*.046,-.148,-.04),(s*.046,-.147,-.097),.021,.003)
        ball(P,0,-.163,-.017,.037,.029,.022)



def acorn(part):
    if part == 'head':
        with place(z=2.1,ry=-.152):
            ball("E46C17",0,0,.058,.576,.54,.365,detail=3)
            ball("75351C",0,0,.286,.59,.566,.232,detail=3)
            ring("552526",0,0,.174,.592,.048)
            for i in range(18):
                a=i*tau/18
                with place(.524*sin(a),-.524*cos(a),.263,rz=a):
                    ball("B95110",0,0,0,.104,.112,.121)
                    ball("DB8120",0,.069,.115,.095,.121,.098)
            rod("633115",(0,0,.458),(.031,0,.637),.071,.043)
            feather("96CB29",.195,-.016,.582,.089,.203,1.312)
            for j in range(3):
                feather(("C52917","FF6418","FFBE23")[j],-.362-j*.104,-.427,.445-j*.108,
                        .097,.229,-.318-j*.326)
            for j in range(3):
                ball(R,-.322-.065*j,-.558,.212+.038*(j%2),.063)
    elif part == 'hand':
        # Acorn-handled, broad autumn leaf blade.
        with place(-.584,-.281,.65,ry=-.285,rz=.32):
            rod(D,(0,0,-.216),(0,0,.17),.046)
            ball(G,0,0,-.204,.094)
            for s in sides:
                feather(G,s*.086,0,.166,.046,.122,s*1.327)
                for i,c in enumerate(["E23B0E","FB5F11","FFBA06"]):
                    cut(c,s*(.088-i*.022),0,.309+i*.114,.088,.205,.046,s*(.842-i*.237))
            cut("FF7613",0,0,.58,.088,.237)
            rod(G,(0,-.05,.13),(0,-.05,.653),.017,.008)
    elif part == 'offhand':
        ball("F08C1C",.542,-.24,.723,.156,.151,.204)
        ball("773316",.542,-.24,.826,.167,.172,.086)
        rod("793211",(.542,-.24,.866),(.563,-.239,.971),.026)
        feather(F,.642,-.24,.954,.041,.107,1.2)
    elif part == "pet":
        ball("AC4411",.18,.071,.035,.159,.134,.237)
        ball("E9781E",.193,.075,.216,.148,.13,.152)
        ball("FFAC46",.105,.06,.269,.09)
        ball("F78314",0,0,-.1,.146,.162,.17)
        ball("FFEDBD",0,-.089,-.103,.108,.108,.158)
        for s in sides:
            cut("BC4818",s*.112,-.042,.194,.061,.124,.046,s*.217)
        ball("EE6D19",0,-.073,.071,.183,.156,.161)
        eyes(0,-.212,.082,.076,.031)
        for s in sides:
            ball(W,s*.035,-.225,.022,.052,.034,.041)
            ball("BC4818",s*.079,-.158,-.139,.05)
        ball(K,0,-.26,.047,.032,.018,.022)

def holly(x,y,z):
    for s in sides:
        feather("0F9D46",x+.104*s,y,z+.078,.073,.164,s*.944)
    for j in range(3):
        ball(R,x+.088*cos(j*tau/3),y-.04,z+.073*sin(j*tau/3),.068)

def stag(part):
    if part == 'head':
        # Tilt each successive cross-section into a continuous folded cap.
        profile = [(0,1.972,.538,0), (0,2.144,.519,0), (.019,2.332,.459,.117),
                   (.066,2.469,.383,.324), (.148,2.562,.296,.66), (.245,2.618,.208,1.01),
                   (.348,2.642,.146,1.415), (.456,2.633,.107,1.794), (.565,2.596,.064,2.19)]
        layers("D3102B",[[(x+r*cos(a)*cos(t),.94*r*sin(a),z-r*cos(a)*sin(t))
                            for a in (j*tau/32 for j in range(32))] for x,z,r,t in profile],.011)
        ball(W,.628,.014,2.527,.154)
        for j in range(23):
            a=tau*j/23
            ball(W,.506*sin(a),-.498*cos(a),2.003,.131,.126,.138)
        for s in sides:
            with place(.482*s,-.173,2.059):
                rod(G,(0,0,0),(.297*s,0,.188),.08,.062)
                rod(G,(.297*s,0,.188),(.391*s,0,.485),.062,.029)
                rod(G,(.194*s,0,.125),(.175*s,0,.344),.049,.021)
                rod(G,(.342*s,0,.31),(.52*s,0,.383),.047,.025)
                for x,z in ((.391,.485),(.175,.344),(.52,.383)):
                    ball(G,x*s,0,z,.032)
                feather("AA511F",s*.113,0,-.045,.093,.182,s*1.401)
                ball(R,.363*s,-.034,.203,.069)
        holly(-.154,-.603,2.139)
    elif part == 'hand':
        with place(-.588,-.288,.618,ry=-.22,rz=-.354):
            for i in range(11):
                disc(R if i%2 else W,0,0,i*.082-.41,.077,.084,n=16)
            for j in range(8):
                a,b=j*pi/8,(j+1)*pi/8
                layers(R if not j%2 else W,[[((.154+.077*cos(v))*cos(t)-.154,
                         .077*sin(v),.49+(.154+.077*cos(v))*sin(t)) for v in (q*tau/20 for q in range(20))]
                         for t in (a,(a+b)/2,b)])
            ball(W,-.308,0,.49,.078)
            holly(0,-.107,.266)
            ball(G,0,-.102,.133,.083)
    elif part == 'pet':
        ball("E1F6FF",0,0,-.111,.196)
        ball("F0FCFF",0,0,.118,.162)
        eyes(0,-.149,.136,.058,.027)
        ring(R,0,0,.017,.151,.036)
        for i in range(2):
            ball(K,0,-.195,-.072-i*.086,.024)
        rod(O,(0,-.137,.094),(-.072,-.305,.098),.038,.005)
        disc("0E2538",0,0,.246,.19,.031,n=24)
        disc("103346",0,0,.265,.124,.138,.138,n=20)
        ring(R,0,0,.304,.128,.018)


LOOKS = [polar, heartspell, scout, rain, blossom, honey, reef, mane, ink, hexmage, acorn, stag]
