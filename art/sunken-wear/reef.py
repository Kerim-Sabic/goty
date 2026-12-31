"""Two harbor teams. All rigid accessories begin in the wardrobe bind pose."""
from tide import *


def headdress(i):
    if i == 0:
        disc(NAVY, 0, 0, 1.878, .59, .225, .636, 40)
        ball(IVORY, 0, .02, 2.113, .698, .647, .262, 3)
        ring(SEA, 0, .02, 2.166, .685, .032)
        ring(NAVY, 0, .02, 2.186, .671, .026)
        ring(G, 0, 0, 2.099, .648, .032)
        ball(O, 0, -.481, 1.933, .534, .383, .076, 3)
        # Rope and anchor on a duckbill canvas cap.
        bezel(G, 0, -.665, 2.281, .056, .019)
        rod(G, (0, -.665, 2.241), (0, -.665, 2.008), .027)
        rod(G, (-.10, -.665, 2.171), (.10, -.665, 2.171), .023)
        arc(G, 0, -.665, 2.185, .179, .024, 3.4, 6.)
    elif i == 1:
        disc(J, 0, 0, 1.867, .728, .166, .61, 40)
        ring(G, 0, 0, 1.912, .687, .05)
        jewel(0, -.69, 1.945, .108, O)
        for j in range(8):
            a = j*.885
            with place(.242*cos(a), .241*sin(a), 2, rz=a):
                leaf([LIME, J, KELP][j%3], 0, 0, 0, .69, .462-.03*(j%3))
        for j in (-1, 0, 1):
            ball(O, .136*j, -.225, 2.224-.074*abs(j), .09)
        ball('=70F5FF', 0, 0, 2.012, .599, .599, .573, 3)
        arc(H, 0, 0, 2.008, .589, .026, 0, pi)
        ball(W, -.301, -.47, 2.25, .064, .036, .083)
        disc(G, 0, 0, 2.537, .117, .056)
    elif i == 2:
        cap('~AE2555', O)
        # Fan shell with alternating ribs and a cream lip.
        for j in range(-3, 4):
            with place(0, -.411, 1.882, ry=j*.341):
                r = .35-.016*abs(j)
                ball(IVORY, 0, .018, r, .184, .172, r+.034, 3)
                ball(PINK if j%2 else CORAL, 0, -.028, r, .169, .193, r, 3)
                rod(H, (0, -.204, .1), (0, -.201, 1.47*r), .027, .008)
        for s in S:
            ball(CORAL, s*.536, .08, 1.734, .156, .432, .343)
            spiral(.543*s, -.312, 1.723, .154, O, H)
        jewel(0, -.652, 1.94, .127, PEARL)
    elif i == 3:
        cap('~0F3F6A', G)
        disc(O, 0, 0, 1.882, .759, .24, .561, 36, .027)
        ring(H, 0, 0, 1.896, .747, .042)
        for s in S:
            with place(.246*s, -.514, 2.158, ry=.09*s, rz=s*.29):
                jewel(0, 0, 0, .189, A)
        rod(BARK, (-.09, -.55, 2.17), (.09, -.55, 2.17), .043)
        ball(O, 0, 0, 2.411, .113)
    elif i == 4:
        cap(PEARL, VIOLET)
        ball(PEARL, 0, -.357, 2.042, .653, .461, .255, 3)
        with place(0, -.382, 1.96, rx=.095):
            ring(G, 0, 0, 0, .604, .033)
        for j in range(-2, 3):
            with place(0, -.466, 2.106, ry=.465*j):
                rod(G, (0, 0, 0), (0, 0, .445-abs(j)*.059), .113, .034)
                ball(PEARL, 0, 0, .445-abs(j)*.059, .088)
        jewel(0, -.813, 2.142, .135, J)
    elif i == 5:
        cap(NAVY, VIOLET)
        # Double bell with a dark translucent skirt and luminous rim.
        layers('=4F49BC', [[(.755*cos(t)*cos(a), .726*cos(t)*sin(a), 1.976+.64*sin(t))
                            for a in (tau*k/40 for k in range(40))]
                           for t in (j*1.54/14 for j in range(15))])
        disc('=4F49BC', 0, 0, 1.897, .832, .258, .718, 48, .029)
        ring(FOAM, 0, 0, 1.915, .809, .036)
        for j in range(9):
            a = j*pi/8
            ball(PINK if j%2 else A, .662*cos(a), -.662*sin(a), 2.163, .056)
        star(0, -.832, 2.031, .157)
    elif i == 6:
        cap('=F35719', NAVY)
        for s in S:
            with place(.249*s, -.496, 2.038, rz=.225*s):
                jewel(0, 0, 0, .202, SEA)
                rod(FOAM, (-.108, -.134, -.047), (.045, -.14, .112), .017)
            spiral(.559*s, -.166, 1.815, .217, PEARL, G)
        # Swept crest pointing away from the spiral pack.
        for j, color in enumerate((W, O, A)):
            with place(.009, .035, 2.284, ry=.796+.302*j):
                ball(color, 0, 0, .229, .117, .091, .314)
    else:
        cap('=1551B7', FOAM)
        for s in S:
            with place(.428*s, -.147, 2.044, ry=.523*s):
                for j, color in enumerate((G, SEA, A)):
                    ball(color, s*j*.132, 0, .159-.042*j, .126, .241, .341-.027*j)
        with place(0, -.566, 1.968, s=.557):
            flukes(SEA, 1)
        jewel(0, -.70, 2.013, .132, PEARL)


def warden(g):
    with g.group('chest'):
        for j in range(-3, 4):
            box(IVORY if j%2 else O, j*.096, -.255, .61, .098, .191, .465, .026)
        ring('~CC7734', 0, -.025, 1.04, .47, .171)
        for a in range(8):
            with place(rz=a*pi/4):
                ball(O if a%2 else IVORY, 0, -.487, 1.051, .146, .206, .185)
        jewel(0, -.703, 1.048, .111, SEA)
    with g.group(motion=lambda f:buoy(g, f)):
        rod(BARK, (-.514, .064, -.011), (0, 0, 0), .041)
        ball(CORAL, 0, 0, 0, .295, .289, .242, 3)
        ring(IVORY, 0, 0, 0, .265, .059)
        disc(G, 0, 0, .202, .152, .046, n=24)
        disc(SEA, 0, 0, -.286, .075, .094, .123)


def botanist(g):
    with g.group('chest'):
        disc('~03414D', 0, 0, .189, .451, .756, .283, 28, .024)
        ring(G, 0, 0, .237, .438, .034)
        knot(KELP, O)
        for j in range(-2, 3):
            leaf(LIME if j%2 else J, j*.087, -.403, .28, j*.24, .42)
    for s in S:
        def cuff(f, s=s):
            return T(*hand(g, s>0)) @ Y(s*(.29+.67*rise(f)))
        with g.group(motion=cuff):
            for j in range(3):
                leaf((J, KELP, LIME)[j], 0, .028, -.085, s*(.21+.57*j), .499-.062*j)
            ring(G, 0, 0, .047, .143, .033)


def scout(g):
    with g.group('chest'):
        knot(PINK, A)
        rod(BARK, (-.31, -.304, 1.116), (.471, -.316, .524), .081)
        box('~A94D28', .397, -.287, .362, .513, .376, .377, .076)
        box(G, .397, -.31, .654, .53, .412, .053, .015)
        for j in S:
            spiral(.39+.148*j, -.359, .709, .108, PEARL, H)
        star(.403, -.516, .498, .112)


def dock(g):
    with g.group('chest'):
        for s in S:
            for k in range(3):
                bezel('~E89C3E', s*.491, -.215, 1.016, .077+.074*k, .044)
            spiral(s*.491, -.297, 1.016, .168, BARK, H)
            ball(NAVY, .493*s, -.022, 1.02, .229)
        for k in range(5):
            box('~BC6831', -.466, -.382+.139*k, .534, .781, .138, .093, .024)
        for x in (-.782, -.286):
            disc(BARK, x, -.385, .324, .076, .449)
            ring(H, x, -.385, .656, .077, .021)
    def unfold(f):
        return net(g, f) @ T(-.382, 0, 0) @ Y(.42*(1-rise(f))) @ T(.382, 0, 0)
    with g.group(motion=lambda f:net(g, f)):
        rod(BARK, (-.55, .45, .01), (-.381, 0, 0), .046)
        ball(H, -.382, 0, 0, .073)
    with g.group(motion=unfold):
        ring(G, 0, 0, 0, .374, .034)
        for j in range(10):
            a = j*tau/10
            for s in S:
                rod('FFC569', (.371*cos(a), .371*sin(a), 0),
                    (.135*cos(a+s*.97), .135*sin(a+s*.97), -.303), .012)
        ring(O, 0, 0, -.296, .153, .028)
    with g.group(motion=lambda f:delivery(g, f)):
        box('~FF8126', 0, 0, -.116, .289, .246, .233, .029)
        box(CORAL, 0, -.009, -.121, .061, .264, .244)
        box(W, 0, 0, -.035, .302, .257, .045)


def envoy(g):
    with g.group('chest'):
        for j in range(-4, 5):
            with place(0, .405, .78, ry=.287*j):
                h = .819-.044*abs(j)
                ball(VIOLET, 0, .047, h, .315, .162, h+.099, 3)
                ball(PEARL, 0, 0, h, .292, .165, h+.056, 3)
                rod(H, (0, -.175, .134), (0, -.097, 1.92*h), .034, .019)
        knot(VIOLET, PEARL)
        for j in range(-2, 3):
            ball(PEARL, j*.133, -.268, .772+.05*abs(j), .079)
    def shell(f):
        return T(*hand(g, False)) @ T(-.413, -.211, -.012) @ Z(.25)
    with g.group(motion=shell):
        ball(PEARL, 0, 0, 0, .465, .381, .167, 3)
        ball(J, 0, 0, .072, .419, .353, .143)
        rod(H, (0, 0, 0), (.421, .16, .05), .035)
    with g.group(motion=lambda f:shell(f) @ hinge((0, .293, .091), X(-1.58*rise(f)))):
        ball(PINK, 0, 0, .182, .454, .361, .173, 3)
        for j in range(-3, 4):
            with place(0, .287, .208, rz=.272*j):
                ball(PEARL, 0, -.303, 0, .101, .372, .149)
    with g.group(motion=lambda f:shell(f) @ T(0, -.02, .124) @ K(.002+.998*(ramp(f, 3, 6)-ramp(f, 8, 11)))):
        for j in (-1, 0, 1):
            h = .564-.203*abs(j)
            disc(SEA, .225*j, 0, 0, .099, h, n=8)
            disc(H, .225*j, 0, h, .142, .218, .013, 8)
            box('!FFF185', .225*j, -.097, .179, .067, .05, h-.21)
            ball(FOAM, .225*j, 0, h+.181, .049)


def librarian(g):
    with g.group('chest'):
        disc(VIOLET, 0, 0, .125, .477, .904, .272, 28, .024)
        ring(FOAM, 0, 0, .176, .471, .019)
        knot(NAVY, A)
    for s in S:
        for k in range(2):
            def wave(f, s=s, k=k):
                return hinge((s*.657, 0, 1.913), Y(s*(.096+.228*rise(f)+.186*sin(f*.969+k))))
            with g.group('head', wave):
                length = 1.586-k*.474
                tip = 1.945-length
                x = s*(.597+.176*k)
                ball(PINK if k else VIOLET, x, .134, 1.945-length/2, .091, .052, length/2+.048)
                ball(FOAM, x, .134, tip, .068)
    for s in S:
        with g.group(motion=lambda f,s=s:T(0, -.475, .561+.316*rise(f)) @ Y(-s*(.472-.342*rise(f)))):
            box(G, s*.219, 0, 0, .438, .117, .542, .022)
            box(NAVY, s*.219, -.03, .029, .384, .087, .488, .01)
            star(s*.224, -.092, .259, .09, FOAM)
    for j in range(4):
        def page(f, j=j):
            t = ramp(f, 2+j*.94, 7+j*.94)
            return T(-.303-.865*sin(1.76*t), -.872, 1.221+.966*t) @ Y(1.07*t) @ K(.002+1.25*sin(pi*t))
        with g.group(motion=page):
            if j%2:
                star(0, 0, 0, .11)
            else:
                spiral(0, 0, 0, .102, A, FOAM)


def pilot(g):
    with g.group('chest'):
        knot(O, G)
        spiral(-.599, .319, .987, .585, PEARL, O)
        rod(G, (-.628, .339, .949), (.616, .351, .949), .144)
    for s in S:
        for j in range(3):
            def spread(f, s=s, j=j):
                t = ramp(f, 2+.389*j, 4+.39*j)-ramp(f, 8+.34*j, 11.5)
                return T(.494*s, .194-.556*(s<0), 1.018) @ Y(s*(.211+(1.826-.424*j)*t))
            with g.group('chest', spread):
                r = (.823 if s<0 else .706)-.097*j
                enamel((SEA, A, O)[j], 0, 0, 0, [(-.08, 0), (-.117, .309), (.027, r),
                                                 (.151, .348), (.098, 0)], .066, .016)
                rod(H, (0, -.036, 0), (.027, -.036, r), .027, .006)
                ball(G, 0, -.033, 0, .082)


def cantor(g):
    with g.group('chest'):
        for j in range(3):
            with place(0, .291, .818-.13*j):
                flukes((G, SEA, NAVY)[j], 1.35-.071*j)
        for j in range(3):
            for k in range(-2, 3):
                with place(k*.142, -.33+.035*abs(k), .407+.189*j, ry=.125*k):
                    ball(H, 0, .031, 0, .13, .076, .197)
                    ball((SEA, NAVY, A)[(k+j)%3], 0, -.011, .024, .11, .065, .184)
        knot(SEA, G)


def dress(g, i):
    with g.group('head'):
        headdress(i)
    (warden, botanist, scout, dock, envoy, librarian, pilot, cantor)[i](g)
