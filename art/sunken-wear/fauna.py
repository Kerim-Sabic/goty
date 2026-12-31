"""Eight independently posed animals. Carrier transforms are shared with the props."""
from tide import *


def move(g, i, f):
    a = rise(f)
    if i == 0:
        return buoy(g, f) @ T(0, 0, .246) @ Z(-.50) @ Y(-.11*sin(f*1.623)*(1-a)) @ K(.69)
    if i == 1:
        return T(1.016+.141*a, -.317, .187+.648*a) @ Z(-.537) @ Y(.176*sin(f*.497)) @ K(.766)
    if i == 2:
        return T(1.17-.243*beat(f, 3, 2), -.53, .154+.33*a) @ Z(-.166) @ K(.747)
    if i == 3:
        return bird(g, f)
    if i == 4:
        t = tau*ramp(f, 0, 12)
        return T(.965-.617*(1-cos(t)), -.793, .526+.105*sin(t)) @ Z(-.32*cos(t)) @ Y(-.21*sin(t)) @ K(.795)
    if i == 5:
        return T(1.019-.251*a, -.684, .311+.657*a) @ Z(-.735) @ X(.35*a) @ K(.726)
    if i == 6:
        lift = ramp(f, 1.89, 3.66)-ramp(f, 9.2, 11.84)
        return T(1.037-.159*beat(f, 2, 1.31)+.391*lift, -.417,
                 .165+.41*beat(f, 2, 1.73)+1.496*lift) @ Z(-.42) @ Y(-.18*sin(f*pi/2)) @ K(.716)
    return T(1.102-.061*a, -.581, .187+.887*a) @ Z(-.45) @ X(.416*beat(f, 7, 2.6)-.241*beat(f, 4, 2)) @ K(.813)


def face(y, z, spacing, r, cheeks=True):
    for s in S:
        eye(s*spacing, y, z, r)
        if cheeks:
            ball(PINK, s*(spacing+r*.474), y+.021, z-r*1.213, .801*r, .027, r*.436)
    arc(INK, 0, y-.023, z-.007, r*.813, .014, 3.77, 5.66)


def sandpiper(part):
    with part():
        for s in S:
            rod(O, (.083*s, 0, .042), (.087*s, 0, .34), .027)
            ball(O, .084*s, -.036, .042, .076, .129, .042)
            rod(BARK, (.031*s, .13, .312), (.074*s, .476, .439), .084, .047)
        ball(BARK, 0, .023, .397, .232, .281, .191)
        ball(IVORY, 0, -.081, .382, .211, .217, .18)
        ring(SEA, 0, -.041, .517, .183, .046)
    with part(lambda f:hinge((0, 0, .502), Y(.19*sin(f*1.43)) @ X(.366*beat(f, 9, 2)))):
        ball(IVORY, 0, -.054, .676, .263, .255, .246, 3)
        ball('~BD7142', 0, -.033, .777, .275, .244, .188, 3)
        for s in S:
            eye(s*.158, -.249, .695, .053)
            ball(IVORY, s*.147, -.223, .77, .102, .037, .032)
        rod(NAVY, (0, -.263, .66), (0, -.622, .597), .071, .009)
        rod(O, (0, -.26, .656), (0, -.383, .637), .071, .043)
    for s in S:
        def spread(f, s=s):
            return hinge((.19*s, 0, .472), Y(s*(-1.24*rise(f)-.341*sin(1.48*f))))
        with part(spread):
            for j, col in enumerate((IVORY, 'BF5F2D', BARK)):
                ball(col, (.202+j*.029)*s, .134-j*.096, .333+j*.05, .055, .138, .203)


def seahorse(part):
    with part():
        ball(O, 0, .008, .513, .199, .206, .329)
        ball('FFDA6F', 0, -.089, .493, .158, .17, .261)
        for j in range(3):
            ring('F49834', 0, -.048, .394+.074*j, .177+j*.014, .014)
        bend(O, [(.16-.18*cos(t), .065, .192-.139*sin(t)) for t in [j*.26 for j in range(20)]], .068)
        ball(O, 0, -.048, .844, .298, .263, .243, 3)
        for j in (-1, 0, 1):
            with place(0, 0, 1, ry=.65*j):
                rod(CORAL, (0, 0, 0), (0, 0, .224), .072, .032)
                ball(H, 0, 0, .215, .051)
        for s in S:
            eye(s*.166, -.251, .899, .079)
            ball(PINK, .18*s, -.233, .786, .083, .032, .046)
        rod(O, (0, -.24, .81), (0, -.483, .759), .111, .072)
        ball('FFCC61', 0, -.482, .762, .104, .062, .092)
        ball(BARK, 0, -.54, .765, .049, .019, .042)
    for s in S:
        with part(lambda f,s=s:hinge((s*.148, .104, .57), Z(s*.68*cos(f*pi*.843)))):
            with place(.148*s, .104, .57, ry=.798*s):
                ball(A, 0, 0, .114, .102, .061, .151)


def crab(part):
    with part():
        ball(CORAL, 0, 0, .32, .377, .312, .226, 3)
        ball(O, 0, -.123, .285, .331, .252, .196)
        arc(INK, 0, -.383, .345, .081, .015, 3.594, 5.826)
        for s in S:
            for j in range(3):
                rod(O, (s*.262, .153-j*.132, .282), (s*.441, .187-j*.132, .068), .068, .022)
            ball(IVORY, .144*s, -.203, .489, .149, .155, .151)
            eye(.145*s, -.346, .503, .092)
    for s in S:
        def wave(f, s=s):
            return hinge((.29*s, -.11, .274), Y(s*(.623*cos(f*2.36)-.678)*rise(f) if s>0 else .27*rise(f)))
        with part(wave):
            rod(CORAL, (.287*s, -.11, .274), (.526*s, -.206, .43), .08)
            ball(O, .515*s, -.207, .46, .138)
            for j in S:
                rod(O, (.525*s, -.209, .476), (.525*s+.092*j, -.273, .653), .082, .028)


def pelican(part):
    with part():
        ball(IVORY, 0, 0, .264, .338, .277, .262, 3)
        for s in S:
            ball(O, .143*s, -.08, .065, .134, .209, .065)
        ring(SEA, 0, 0, .42, .239, .043)
        ball(IVORY, 0, -.049, .701, .374, .342, .337, 3)
        for s in S:
            eye(s*.167, -.357, .761, .069)
            ball(PINK, s*.245, -.301, .687, .054, .038, .034)
        for j in range(3):
            with place(0, -.025, .968, rx=-.443, ry=(j-1)*.59):
                ball(IVORY, 0, 0, .097, .068, .063, .151)
        ball(O, 0, -.454, .646, .267, .384, .081, 3)
        ball('FFCC33', 0, -.496, .68, .257, .359, .079, 3)
    with part(lambda f:hinge((0, -.223, .594), X(.421*beat(f, 4, 2)))):
        ball(O, 0, -.475, .552, .251, .351, .153, 3)
        ball('FD9050', 0, -.53, .529, .222, .256, .135)
    for s in S:
        with part(lambda f,s=s:hinge((.24*s, 0, .414), Y(-s*rise(f)*(1.56+.7*cos(pi*f*.76))))):
            for j in range(3):
                ball(SEA if not j else IVORY, (.317+.039*j)*s, .14-j*.117, .217+.043*j, .102, .104, .222)



def ray(part):
    with part():
        ball(PEARL, 0, 0, .107, .352, .402, .176, 3)
        ball(VIOLET, 0, -.102, .153, .299, .329, .171)
        face(-.411, .199, .132, .071)
        jewel(0, -.278, .266, .072, A)
    with part(lambda f:hinge((0, .235, .146), Z(.529*sin(pi*f/3)))):
        bend(VIOLET, [(0, .255, .146), (.146, .482, .162), (.209, .655, .321), (.179, .749, .397)], .037)
        ball(FOAM, .179, .749, .397, .073)
    for s in S:
        with part(lambda f,s=s:hinge((.237*s, 0, .117), Y(-s*(.313+.414*cos(f*pi/3))))):
            with place(.235*s, 0, .111, rx=pi/2):
                enamel(PEARL, 0, 0, 0, [(s*x, y) for x, y in
                       [(-.117, -.259), (.25, -.218), (.559, .181), (.297, .16), (-.131, .287)]], .109, .028)
                rod(SEA, (-.024*s, .063, -.249), (.261*s, .063, -.209), .041, .032)
                rod(SEA, (.261*s, .063, -.209), (.559*s, .063, .181), .033, .019)
                for j in range(3):
                    ball(SEA, s*(.096+.11*j), .058, .068, .041)


def lanternfish(part):
    with part():
        ball(SEA, 0, 0, .411, .361, .343, .342, 3)
        ball(A, 0, -.062, .316, .305, .306, .212)
        face(-.313, .456, .17, .088)
        arc(G, -.181, -.322, .47, .147, .018, 0, tau)
        for s in S:
            ball(PINK, s*.316, .02, .402, .112, .125, .193)
        for j in range(3):
            ball(VIOLET, 0, .19-j*.105, .688, .079, .093, .131)
    with part(lambda f:hinge((0, 0, .691), X(.295*rise(f)) @ Y(.471*sin(f*pi/3)))):
        bend(H, [(0, -.107, .675), (0, -.106, .95), (.095, -.224, 1.056),
                 (.161, -.409, 1.03), (.213, -.504, .951)], .029)
        ball('!FFE341', .213, -.504, .931, .129, detail=3)
        ball(W, .19, -.617, .984, .038)
    with part(lambda f:hinge((0, .21, .388), Z(.75*cos(f*pi/2)))):
        for s in S:
            ball(A, .074, .389, .389+.093*s, .096, .214, .156)


def shrimp(part):
    with part():
        ball(SIL, 0, -.041, .638, .308, .27, .238, 3)
        face(-.286, .67, .157, .069)
        rod(O, (0, -.267, .615), (0, -.467, .649), .065, .014)
        for j in range(5):
            a = j*.493
            ball(PEARL if j%2 else SIL, .22*(1-cos(a)), .056+.143*sin(a), .464-.366*sin(a*.713), .191-.017*j)
        for s in S:
            bend(PINK, [(s*.109, -.076, .82), (.181*s, -.136, 1.014), (.38*s, -.187, 1.103),
                        (.47*s, -.234, .954)], .017)
            ball(O, .47*s, -.234, .954, .041)
            ball(O, .323+.073*s, .123, .082, .085, .034, .099)
    for s in S:
        with part(lambda f,s=s:hinge((s*.127, 0, .434), Y(-.85*s*beat(f, 2, 2)))):
            rod(O, (s*.127, 0, .434), (s*.33, -.182, .377), .041)
            ball(SIL, .366*s, -.233, .39, .119)
            for k in S:
                rod(O, (s*.393, -.227, .428), (.46*s+.09*k, -.27, .563), .064, .02)


def whale(part):
    with part():
        ball(SEA, 0, 0, .305, .451, .474, .325, 3)
        ball(IVORY, 0, -.104, .208, .377, .393, .218, 3)
        face(-.413, .333, .196, .072)
        for j in range(3):
            ball(A, (j-1)*.104, -.084, .625, .043)
    with part(lambda f:hinge((0, .26, .338), X(.447*cos(f*pi/3)))):
        rod(SEA, (0, .277, .313), (.137, .584, .569), .204, .079)
        with place(.137, .575, .477, rz=.52):
            flukes(SEA, .444)
    for s in S:
        with part(lambda f,s=s:hinge((.32*s, 0, .244), Y(s*.541*cos(f*pi/2)))):
            with place(.399*s, -.05, .26, ry=.851*s):
                ball(SEA, 0, 0, .094, .103, .111, .244)


def pair(g, i, solo=False):
    def part(gesture=lambda f:K(1)):
        if solo:
            return g.group(motion=lambda f:Z(-.41) @ gesture(0))
        return g.group(motion=lambda f:move(g, i, f) @ gesture(f))
    creatures = (sandpiper, seahorse, crab, pelican, ray, lanternfish, shrimp, whale)
    creatures[i](part)
    if i == 2:
        def select(f):
            t = ramp(f, 2, 5)-ramp(f, 9, 12)
            start = Vector((.396, -.49, .728))
            end = move(g, 2, f) @ Vector((0, .147, .609))
            v = start.lerp(end, t)
            return T(*v) @ T(0, -.093, .283*sin(pi*t)) @ Y(.652*sin(pi*t)) @ K(.368+.407*t)
        pose = (lambda f:Z(-.41) @ T(0, .146, .605)) if solo else select
        with g.group(motion=pose):
            spiral(0, 0, 0, .367, VIOLET, PEARL)
            arc(H, 0, -.122, -.215, .392, .038, -.065, pi+.065)
    if solo:
        return
    if i == 1:
        for j in range(-2, 3):
            def unfurl(f, j=j):
                t = ramp(f, 1+abs(j), 6+abs(j))-ramp(f, 8.5, 12)
                return move(g, i, f) @ T(0, 0, 1.159) @ Y(.698*t*j) @ K(.074+.831*t)
            with g.group(motion=unfurl):
                leaf(KELP if j%2 else LIME, 0, 0, 0, 0, .837-.098*abs(j))
    if i == 7:
        for j in range(12):
            def blow(f, j=j):
                a = tau*j/12
                t = ramp(f, 1, 8+j%3)
                r = .212+.308*t
                return T(1.012+r*cos(a), -.525+r*sin(a), .208+t*(.493+j%3*.26)) @ K(.002+sin(t*pi))
            with g.group(motion=blow):
                bubble(.052+.027*(j%3))
