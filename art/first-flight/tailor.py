"""First Flight uniforms and instruments, modeled around KayKit's neutral Idle pose."""
import props
from math import sin, cos, pi
from insignia import (G, EDGE, W, BLUE, SKY, NAVY, RED, RUBY, BRONZE, SIDES, ICE, GLOW,
                      ball, disc, rod, ring, box, place, enamel, jewel, bezel, seal, compass, wing, feather)


def helmet():
    # The brass kestrel sweeps back from the crown. The KayKit visor remains visible.
    for s in SIDES:
        wing(s, .454*s, -.14, 2.035, .677, .62)
        jewel(s*.509, -.327, 2.024, .104)
    with place(0, -.064, 2.348, rz=pi/2):
        enamel(RUBY, 0, 0, 0, [(-.32,.002),(-.22,.234),(-.03,.345),(.47,.248),(.84,.026),
                               (.47,.069),(.27,.018),(-.16,-.06)], .15, .027)
        enamel(RED, 0, 0, 0, [(-.26,.156),(-.12,.371),(.122,.42),(.48,.318),(.74,.152),
                              (.88,.047),(.31,.184),(.036,.18)], .19, .026)
        enamel(G, 0, 0, 0, [(-.237,-.008),(-.19,.17),(.24,.133),(.314,-.035)], .205, .02)
    compass(0, -.634, 2.122, .188)


def sky_hat():
    with place(0, 0, 1.966, ry=.046):
        disc(NAVY, 0, 0, 0, .885, .09, .79, 40, .022)
        ring(G, 0, 0, .024, .87, .031)
        ring(RED, 0, 0, .083, .707, .032)
        # Crooked swept tip and tethered guiding star.
        knots = [(0,0,.61),(.01,.215,.481),(.133,.454,.324),(.316,.628,.177),
                 (.546,.666,.088),(.728,.604,.021)]
        from sculpt import layers
        layers(BLUE, [[(x+r*cos(i*pi/14),r*sin(i*pi/14),z+.046)
                       for i in range(28)] for x,z,r in knots],.009)
        disc(RED, 0, 0, .065, .615, .177, .532, 32, .015)
        ring(G, 0, 0, .233, .533, .023)
        seal(.025, -.608, .183, .335)
        rod(G, (.72,0,.641),(.763,0,.39),.015)
        compass(.765,0,.335,.153,EDGE,False)
        for x,z in ((.299,.409),(.196,.556),(.414,.515)):
            compass(x,-.27,z,.052,GLOW,False)


def ace_cap():
    leather = '9A4132'
    ball(leather, 0, 0, 2.011, .599, .558, .384, 3)
    with place(z=1.939):
        disc(BRONZE, 0, 0, 0, .602, .135, .598, 36, .025, ratio=.934)
        ring(G, 0, 0, .068, .576, .021)
    for s in SIDES:
        with place(s*.242, -.487, 2.072, rz=.445*s, rx=-.16):
            bezel(NAVY, 0, -.008, 0, .197, .065)
            jewel(0, -.066, 0, .199, '=00A9C7')
            rod(ICE, (-.117,-.15,-.005), (-.013,-.157,.122), .014)
        ball(leather, .495*s, -.024, 1.816, .143, .213, .264)
        with place(s*.545, -.041, 1.811, rz=1.15*s):
            jewel(0, -.073, 0, .124, BLUE)
        wing(s,.5*s,.014,2.099,.48,.38,(W, W, SKY))
    rod(G,(-.08,-.582,2.063),(.08,-.582,2.063),.05)
    compass(0, -.236, 2.352, .12)


def ram_cap():
    ball(NAVY,0,.018,1.956,.587,.529,.34,3)
    disc(BLUE,0,0,1.895,.599,.16,.558,32,.019,ratio=.954)
    ring(G,0,0,1.917,.572,.035)
    for s in SIDES:
        with place(.418*s,.022,2.056):
            chain=[(0,0,.17),(.216,-.006,.192),(.44,.09,.15),(.56,.274,.119),
                   (.56,.487,.073),(.442,.67,.006)]
            for i in range(len(chain)-1):
                x,z,r = chain[i]
                u,v,t = chain[i+1]
                rod((G,W,W,EDGE,G)[i],(s*x,0,z),(s*u,.006,v),r,t,16)
                ball((G,W,W,EDGE,G)[i],s*x,0,z,r)
            jewel(.167*s,-.175,.024,.122, RED)
        feather(s,.287*s,-.07,2.205,.384,.142,.76,RED)
    seal(0,-.566,2.06,.317)


def dart(big):
    with place(-.617,-.205,.762,ry=-.26 if big else -.51):
        rod(NAVY,(0,0,-.41),(0,0,.132),.047)
        ball(G,0,0,-.387,.084)
        blade=[(-.114,.006),(-.102,.424),(0,.746),(.102,.424),(.114,.006)]
        with place(s=1 if big else .825):
            enamel(W,0,0,.115,blade,.089,.009)
            enamel(SKY,0,-.047,.116,[(0,.009),(-.086,.062),(0,.69),(.03,.156)],.027,.006)
        seal(0,-.046,.096,.215)


def buckler():
    with place(.602,-.245,.656,rz=.35):
        edges=[(0,.436),(.337,.323),(.318,-.079),(.218,-.27),(0,-.448),
               (-.218,-.27),(-.318,-.079),(-.337,.323)]
        for i,(color,factor) in enumerate(((BRONZE,1.02),(EDGE,1),(BLUE,.862),(NAVY,.7))):
            enamel(color,0,-.048*i,0,[(u*factor,v*factor) for u,v in edges],.082,.025)
        seal(0,-.187,.047,.207)
        for z in [-.176,.277]:
            ball(G,0,-.197,z,.031)


def orrery():
    with place(-.412,-.176,0,ry=-.225):
        rod(NAVY,(0,0,.137),(0,0,1.158),.044,.052)
        ball(G,0,0,.144,.076)
        disc(G,0,0,.95,.054,.137,.128,16,.014)
        bezel(G,0,0,1.341,.264,.032)
        with place(0,0,1.341,ry=-.45,rx=.14):
            ring(EDGE,0,0,0,.326,.022)
            ball(RED,.313,0,0,.057)
        ball(SKY,0,0,1.341,.154,detail=3)
        compass(0,-.141,1.341,.1,GLOW,False)


def book():
    with place(.535,-.163,.617,rz=.19,ry=.185):
        box(W,0,0,-.23,.363,.164,.46,.025)
        for s in SIDES:
            box(BLUE,0,s*.093,-.247,.394,.044,.494,.013)
        box(G,.176,0,-.25,.064,.225,.501,.019)
        compass(-.025,-.127,0,.145)


def wheel():
    with place(.51,-.22,.59):
        bezel(G,0,0,0,.206,.039)
        for j in range(6):
            with place(ry=pi*j/3):
                rod(BRONZE,(0,0,0),(0,0,.303),.019,.032)
                ball(G,0,0,.302,.043)
        jewel(0,-.053,0,.082,BLUE)


def turbine():
    with place(-.577,-.184,.735,ry=-.196):
        rod(RUBY,(0,0,-.446),(0,0,.436),.057)
        ball(G,0,0,-.436,.097)
        box(NAVY,0,0,.197,.665,.371,.369,.063)
        for s in SIDES:
            box(G,s*.306,0,.161,.113,.419,.44,.027)
            box(SKY,s*.364,0,.201,.052,.351,.361,.014)
        bezel(BRONZE,0,-.199,.38,.182,.033)
        for j in range(3):
            with place(0,-.226,.38,ry=j*2*pi/3):
                ball(EDGE,.018,0,.099,.052,.033,.091)
        jewel(0,-.269,.38,.061,RED)


def scarf():
    # Wind-blown twin tips anchored to the chest.
    for x,z,a in ((.216,1.11,.19),(.19,1.074,-.188)):
        with place(x,.256,z,ry=-a):
            enamel(RED,0,0,0,[(0,-.089),(.337,-.143),(.91,-.099),(.781,-.033),(.945,.12),
                              (.376,.054),(.222,.12),(0,.11)],.081,.019)
    ball(RED,0,-.189,1.177,.412,.271,.134,3)
    seal(0,-.446,1.106,.191)


def dress(role, scene, rig):
    visible = props._show_meshes(role, {'Knight_Helmet'} if role=='knight' else set(), scene)
    for obj in visible:
        if obj.name=='Barbarian_Round_Shield':
            obj.hide_render=True

    def bind(bone, fn):
        before=len(visible)
        props._build_group(scene, rig, bone, visible, fn)
        return visible[before:]

    head, tool, second = {
        'knight':(helmet,lambda:dart(True),buckler),
        'mage':(sky_hat,orrery,book),
        'rogue':(ace_cap,lambda:dart(False),wheel),
        'barbarian':(ram_cap,turbine,None),
    }[role]
    bind('head', head)
    bind('handslot.r', tool)
    if second:
        bind('handslot.l', second)
    bind('chest', scarf)
    wings = []
    for s in SIDES:
        bind('upperarm.l' if s>0 else 'upperarm.r', lambda:props._pauldron(s,BLUE,G))
        hinge=(s*.25,.288,1.033)
        objects=bind('chest', lambda:wing(s,*hinge,.986,-.14,(G,W,SKY)))
        wings.append((s,hinge,objects))
    return visible, wings
