"""Eight little canal residents. Origin at the foot of each model, front toward −Y."""
from math import pi, sin, cos
from insignia import enamel, bezel
from sculpt import ball, place, rod, disc, ring

S = (-1, 1)
G, H, W = '*FFAE28', '*FFDB78', '=FFF5D6'
FIRE, RUBY, MINT = '=FF6816', '=E32341', '=0BC9A3'
INK, EYE, GLEAM = '21213D', '=1B112B', '!FFFBED'


def eye(x,y,z,r):
    ball(EYE,x,y,z,r,r*.58,r*1.21,3)
    ball(GLEAM,x-r*.22,y-r*.5,z+r*.44,r*.305)


def bird(crane):
    crown, wing, breast = (RUBY,INK,W) if crane else ('=007A63','=0BBABE','=9FF69E')
    for s in S:
        rod('ED8213',(s*.096,0,.045),(s*.096,.01,.3),.026)
        ball(FIRE,s*.096,-.061,.044,.075,.112,.036)
    ball(breast,0,0,.33,.248,.26,.202,3)
    with place(0,.21,.38,rx=-.44):
        for s in S:
            ball(wing,s*.069,.088,0,.091,.246,.061)
    for s in S:
        with place(s*.21,-.006,.35,rx=.38):
            ball(wing,0,0,0,.09,.216,.14,3)
            ball(W if not crane else '8886AC',s*.074,-.035,.025,.026,.117,.061)
    ball(breast,0,-.085,.49,.145,.148,.24)
    ring(G,0,-.071,.47,.15,.025)
    ball(W,0,-.1,.737,.314,.284,.269,3)
    if crane:
        for s in S:
            ball(INK,s*.246,.002,.751,.084,.209,.144)
        ball(crown,0,-.091,.941,.222,.204,.092,3)
    else:
        ball(crown,0,-.081,.852,.328,.293,.18,3)
        for s in S:
            with place(s*.189,.105,.93,rx=-.9):
                ball(wing,0,0,0,.078,.068,.209)
        with place(0,-.36,.882,ry=.2):
            ball(MINT,0,0,0,.12,.041,.076)
    for s in S:
        eye(s*.133,-.346,.752,.048)
        ball('FFAB8C',s*.188,-.301,.669,.056,.023,.03)
    rod(G,(0,-.318,.705),(0,-.637,.674),.094,.009,12)
    rod(FIRE,(0,-.335,.662),(0,-.588,.664),.073,.007)


def swimmers(koi):
    # Little folded caudal fins, on opposite sides of the jewel.
    scale, edge = (W,FIRE) if koi else ('=29CDD9','=0A8BCD')
    with place(-.07,0,.38,rz=-.58,ry=.14):
        with place(.16,.11,0,ry=-.55):
            ball(scale,.105,0,0,.28,.162,.159,3)
            for s in S:
                with place(.277,0,0,ry=-s*.49):
                    ball(edge,.102,0,0,.207,.066,.108,3)
                    ball(W if koi else '!A2FFEF',.195,-.018,0,.128,.036,.055)
        ball(scale,0,0,0,.355,.337,.318,3)
        ball(W if koi else '=C1FFED',0,-.052,-.103,.323,.299,.202,3)
        for s in S:
            eye(.164*s,-.298,.016,.061)
            ball('FF8F83',s*.226,-.24,-.055,.049,.025,.029)
        ball('911343',0,-.346,-.069,.055,.022,.033)
        if koi:
            ball(RUBY,-.02,-.13,.239,.178,.203,.096,3)
            ball(FIRE,.23,.021,.089,.146,.162,.158)
            for s in S:
                with place(.293*s,.004,-.089,ry=-s*.34):
                    ball(FIRE,.054*s,0,0,.155,.063,.083)
                rod(G,(s*.06,-.333,-.06),(s*.145,-.39,-.137),.016,.009)
            ball(FIRE,.016,.128,.281,.049,.182,.118)
        else:
            # A prismatic translucent-looking lens and a trail of tiny bubbles.
            ball('!ACFFF9',-.102,-.24,.21,.084,.031,.043)
            ball(GLEAM,.052,-.272,.168,.023)
            for x,y,z,r in [(-.32,0,.263,.057),(-.252,.018,.425,.077),(-.352,.026,.563,.029)]:
                ball('=41F8FF',x,y,z,r)
                ball(GLEAM,x-r*.3,y-r*.76,z+r*.43,r*.237)


def mammal(civet, seal=lambda part: None):
    fur, shade = ('B1A2C1','3B2947') if civet else ('B95222','6C291C')
    # Striped, upturned tail, little clasping paws.
    for j in range(19):
        t=j/18
        x = .17+.284*sin(t*2.12) if civet else .129+.411*t
        z = .141+.45*t*t if civet else .1+.182*t**3
        ball(shade if civet and (j//4)%2==0 else fur,x,.139,z,
             .097-.037*t if civet else .106-.065*t*t)
    seal('tail')
    ball(fur,0,0,.302,.253,.201,.303,3)
    ball(W,0,-.103,.273,.197,.153,.214,3)
    seal('body')
    for s in S:
        ball(shade,s*.152,-.08,.076,.105,.138,.073)
        seal('left' if s < 0 else 'right')
        ball(fur,s*.21,-.13,.35,.088,.113,.099)
        seal('paws')
        if civet:
            with place(s*.211,.018,.774,ry=s*.41):
                disc(shade,0,0,0,.142,.272,.026,12,.014)
                ball('FF965E',0,-.071,.087,.071,.029,.098)
        else:
            ball(shade,s*.26,-.016,.783,.108)
            ball('FFA178',s*.26,-.094,.782,.061,.037,.065)
        seal('head')
    ball(fur,0,0,.646,.369,.299,.279,3)
    for s in S:
        if civet:
            with place(.16*s,-.204,.685,ry=-s*.36):
                ball(shade,0,0,0,.187,.089,.12,3)
        ball(W,.074*s,-.263,.568,.152,.089,.095)
        eye(.159*s,-.277,.682,.055)
    ball(EYE,0,-.346,.627,.062,.042,.037)
    seal('head')
    ball(MINT if civet else G,0,-.235,.362,.129,.057,.126,3)
    bezel(G,0,-.253,.362,.121,.018)
    seal('paws')
    if not civet:
        for s in S:
            for j in range(2):
                rod(W,(s*.151,-.32,.561+.035*j),(s*.34,-.29,.535+.081*j),.011,.005)
        seal('head')


def worm():
    for j in range(4):
        ball(['!FFE837','!FFC429',RUBY,'=791559'][j],.25-.081*j,.065,.16+.113*j,.151-j*.008)
    for s in S:
        with place(.122*s,.084,.435,ry=.96*s):
            ball('=94E5FB',0,0,.161,.121,.042,.25,3)
            ball(GLEAM,0,-.039,.23,.044,.014,.091)
        rod(INK,(.091*s,0,.831),(.166*s,0,1.01),.02)
        ball('!FFDF39',.167*s,0,1.01,.059)
    ball('=61165E',0,0,.704,.288,.245,.239,3)
    ball(W,0,-.113,.675,.25,.181,.176,3)
    for s in S:
        eye(.104*s,-.282,.697,.048)
        ball('FF6E60',s*.154,-.253,.626,.046,.015,.027)
    ball(RUBY,0,-.298,.638,.028)


def paper():
    # Flat folded facets contrast with the lacquered lion head.
    for s in S:
        disc(FIRE,s*.111,-.056,.014,.105,.22,.086,6)
        disc(W,s*.112,-.074,0,.111,.067,.109,6)
    disc(RUBY,0,0,.169,.222,.254,.166,8)
    for j in range(10):
        with place(0,0,.644,ry=j*pi/5):
            enamel(FIRE if j%2 else RUBY,0,0,0,[(-.143,.15),(-.13,.366),(0,.455),(.113,.38),(.124,.151)],.17,.014)
    ball('FFAD24',0,-.104,.644,.327,.246,.306,2,False)
    for s in S:
        ball(W,.134*s,-.286,.689,.116,.065,.122,2,False)
        eye(s*.131,-.346,.701,.058)
        ball(W,.078*s,-.299,.557,.139,.087,.099,2,False)
        ball(G,s*.257,-.061,.928,.103,.057,.094,2,False)
    ball(RUBY,0,-.385,.611,.069,.042,.041)
    enamel(MINT,0,-.288,.855,[(0,.092),(.051,0),(0,-.073),(-.051,0)],.07)


def sculpt_pet(i):
    (lambda:bird(False), lambda:swimmers(False), lambda:swimmers(True), lambda:mammal(False),
     lambda:bird(True), worm, lambda:mammal(True), paper)[i]()
