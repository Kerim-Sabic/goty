"""Original specimens. Model each measured span as one Blender unit."""
from math import pi, tau, cos, sin, sqrt, radians, exp
from workshop import (at, color, box, panel, disk, ring, turn, mesh, pin, ball,
                      bezel, button, INK, WARM, STEEL, RED, GOLD, DEEP)


def grain(code, frequency, amount, stretch=None, colors=None):
    tree = color(code).node_tree
    add, link = tree.nodes.new, tree.links.new
    surface = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    coord = add('ShaderNodeTexCoord').outputs['Generated']
    if stretch:
        vec = add('ShaderNodeVectorMath')
        vec.operation = 'MULTIPLY'
        vec.inputs[1].default_value = stretch
        link(coord, vec.inputs[0])
        coord = vec.outputs[0]
    noise = add('ShaderNodeTexNoise')
    link(coord, noise.inputs['Vector'])
    noise.inputs['Scale'].default_value = frequency
    noise.inputs['Detail'].default_value = 2
    bump = add('ShaderNodeBump')
    bump.inputs['Strength'].default_value = amount
    bump.inputs['Distance'].default_value = .002
    link(noise.outputs[0], bump.inputs['Height'])
    link(bump.outputs[0], surface.inputs['Normal'])
    if colors:
        ramp = add('ShaderNodeValToRGB')
        for stop, tone in zip(ramp.color_ramp.elements, colors):
            stop.color = (*tone, 1)
        link(noise.outputs[0], ramp.inputs[0])
        link(ramp.outputs[0], surface.inputs['Base Color'])


def pingpong():
    orange = '!FF9120'
    grain(orange, 235, .23)
    # The welded equator just interrupts the matte skin.
    with at(z=.5, rx=.24, ry=-.37):
        profile = [(.5*cos(a*pi/200), .5*sin(a*pi/200)) for a in range(-99, 100)]
        profile[99:100] = [(.49999, -.0024), (.49945, 0), (.49999, .0024)]
        turn(orange, profile, n=160)


def puck():
    rubber = '!514F54'
    grain(rubber, 147, .47)
    with at(rx=pi/2):
        turn(rubber, [(.46,-1/6),(.49,-.165),(.499,-.155),(.50,-.14),
                      (.50,-.132),(.49,-.128),(.49,.128),(.50,.132),(.50,.14),
                      (.499,.155),(.49,.165),(.46,1/6),(.431,1/6),(.428,.163),
                      (.425,1/6),(.399,1/6),(.393,.164),(.387,1/6),(.36,1/6)],n=168)
        # Molded diamond tread around the rim. One mesh, no decal.
        verts, faces = [], []
        n = 94
        for j in range(9):
            for i in range(n):
                a = tau*(i+(j%2)*.5)/n
                m = len(verts)
                for angle,z,r in [(a,-.032,.489),(a+pi/n,0,.489),
                                  (a,.032,.489),(a-pi/n,0,.489),(a,0,.5)]:
                    verts.append((r*cos(angle), r*sin(angle), z+(j-4)*.032))
                faces.extend((m+k,m+(k+1)%4,m+4) for k in range(4))
        mesh('!615E65',verts,faces)


def tenpin():
    # Height, outside diameter in inches. USBC gauges plus transition points.
    gauges = [(0,2.031),(.05,2.265),(.16,2.37),(.75,2.828),(2.25,3.906),
              (3.375,4.510),(4.5,4.766),(5.875,4.563),(7.25,3.703),
              (8.625,2.472),(9.375,1.965),(10,1.797),(10.875,1.870),
              (11.75,2.094),(12.625,2.406),(13.5,2.547),(13.9,2.48),
              (14.25,2.238),(14.59,1.808),(14.83,1.214),(14.96,.60),(15,.096)]
    def slope(i):
        if i<=0 or i>=len(gauges)-1:
            return 0
        a,b,c = gauges[i-1:i+2]
        return (c[1]-a[1])/(c[0]-a[0]) if (c[1]-b[1])*(b[1]-a[1])>0 else 0
    profile = []
    for i, ((x,d),(y,e)) in enumerate(zip(gauges,gauges[1:])):
        for j in range(12):
            t = j/12
            width = d+(e-d)*t*t*(3-2*t)+(y-x)*t*(1-t)*((1-t)*slope(i)-t*slope(i+1))
            profile.append((width/30, (x+t*(y-x))/15))
    profile.append((.0032,1))
    ob = turn('=FFFBEB',profile,n=80)
    ob.data.materials.append(color('=D71A3A'))
    ob.data.materials.append(color('!293653'))
    for i, (r,z) in enumerate(profile[:-1]):
        if 9.25<=z*15<9.77 or 10.2<=z*15<10.72 or z<.008:
            for p in range(i*80,(i+1)*80):
                ob.data.polygons[p].material_index = 2 if z<.008 else 1


def stumps():
    ash = 'F4B970'
    grain(ash, 6, .19, (4,4,.7), ((.48,.207,.055), (1,.78,.395)))
    r = .0185/.7112
    for side in (-1,0,1):
        with at(x=side*(.1143/.7112-r)):
            # Two painted mint collars in a field of deep green. Flush with ash.
            profile = [(r*.95,0),(r,.002),(r,.081),(r,.087),(r,.231),
                       (r,.238),(r,.782),(r,.79),(r,.945),(r,.95),(r,1-r)]
            profile.extend((r*cos(j*pi/48),1-r+r*sin(j*pi/48)) for j in range(1,24))
            ob=turn(ash, profile)
            ob.data.materials.append(color('087575'))
            ob.data.materials.append(color('65E6CB'))
            for i in (2,3,4,6,7,8):
                for p in range(i*64,(i+1)*64):
                    ob.data.polygons[p].material_index = 1 if i in (3,7) else 2
            for v in ob.data.vertices:
                x,y,z=v.co
                if z>1-r and (side==0 or x*side<0):
                    v.co.z-=.009*exp(-(y/.009)**4)*((z-1+r)/r)
            ob.data.update()

def shuttle():
    # Upright, with the orbiter's dorsal side towards the viewer. Feet.
    foam, seam = '!E6752E', 'C55D27'
    hull, tile, glass = 'FCFBF5', '!273047', '=102A42'
    grain(foam, 22, .24, (1,1,6))
    with at(scale=1/184):
        turn(foam, [(1,30),(7,31),(11,33),(13,36),(13.8,41),(13.8,142),
                    (13.7,148),(13,156),(11,164),(7,173),(2,182),(.45,184)],n=80)
        for z in (47,65,83,97,117,134,148):
            ring(seam,0,0,z,13.75,.22)
        for j in range(44):
            with at(rz=j*tau/44):
                box(foam,0,-13.85,112,.94,.55,18,.19)
        for z in (111,130):
            ring(seam,0,0,z,13.85,.48)
        for sign in (-1,1):
            with at(x=sign*21):
                turn(hull, [(7.8,0),(7.8,4),(6.085,10),(6.085,124),
                            (5.94,131),(4.95,137),(2.25,147),(.55,149.16)])
                for z in (2,11,35,62,89,116,126):
                    disk(tile,0,0,z,6.17 if z>5 else 7.9,1.05,r=.12)
                for z in (15,28,43,55,70,82,96,108,121):
                    disk('DED9CE',0,0,z,6.15,.56,r=.12)
                box('E2E7EE',0,-6.07,10,1.12,.67,112,.21)
                for z in (31,107):
                    pin(STEEL,(-6*sign,0,z),(-12*sign,0,z),1.15)
            for z in (45,118):
                pin('E7E4DB',(sign*10,-8,z),(sign*6,-21,z-4),.93)
        # A loft through fuselage cross-sections, narrowing towards the nose.
        with at(y=-24,z=10):
            turn(hull,[(7,4),(9,8),(9.4,18),(9.4,28),(8.5,35),(8.5,92),
                       (9.6,98),(9.7,103),(8.6,108),(6.5,112),(4.4,116),(3.8,118)])
            turn(tile,[(4.25,116),(4,118),(3,120.4),(1.15,122)])
            disk(tile,0,0,108,8.72,1.6,7.98,r=.26)
            with at(y=-6.4,z=105):
                ball(glass,0,0,0,8,4.1,5.2)
                box(hull,0,-4.06,-3,.62,.52,7,.18)
            # Swept leading edges and recessed elevons.
            for sign in (-1,1):
                def foil(mat, points, y, thickness):
                    panel(mat, [(x*sign,z) for x,z in points], y, thickness,.41)
                foil(tile,[(5,12),(39,15),(39,23),(21,50),(13,80),(6,88)],0,3)
                foil(hull,[(6,14),(38.6,17),(38.6,22),(19,49),(11.5,79),(6,85)],-1,2.1)
                foil('D5DBDB',[(9,16),(37,18),(35,23),(9,21)],-2.15,.52)
                with at(x=sign*9.2,y=-5.2):
                    turn(hull,[(4,7),(4.1,22),(2,30),(.36,34)])
                    disk(tile,0,0,5,2.7,4,1.7,r=.35)
                box('CACDC6',sign*5.4,-6.43,36,.43,.58,54,.16)
            for z in (34,92):
                ring('ADBAC8',0,0,z,8.48,.26)
            box('BAC4D1',0,-8.55,34,.43,.35,58,.08)
            for x,y in ((0,-4),(-4,3),(4,3)):
                disk(INK,x,y,0,3.8,7,2.1,r=.32)
                disk(STEEL,x,y,.62,3.8,.46,3.66,r=.11)
            with at(rz=-pi/2):
                panel(tile,[(6,9),(28,4),(28,12),(6,48)],0,2.4,.5)
                panel(hull,[(6,10),(27,5),(27,11),(6,44)],0,2.55,.44)


def elizabeth():
    # Tower in metres. All four dials use the same time.
    stone, trim, shade = 'E1A761','FFE19A','9E5B37'
    recess, roof, blue = '!523D38','1E515B','0E3550'
    with at(scale=1/96):
        box(stone,0,0,0,12,12,62,.08)
        def course(z,w,h,c):
            box(c,0,0,z,w,w,h,.045)
        for z,w,h,c in [(0,12.7,1.6,shade),(1.3,12.6,.5,trim),
                        (6.7,12.6,.7,trim),(7.5,12.2,.35,shade),
                        (48,12.3,.5,shade),(48.5,13.1,.9,trim),
                        (49.4,12.8,1,blue),(50.3,13,.35,GOLD),
                        (60,12.6,.5,shade),(60.5,13,.6,trim),
                        (61.1,13.4,.36,GOLD),(61.46,12.4,6.4,roof),
                        (67.7,13.1,.45,GOLD),(68.16,13.4,.35,roof)]:
            course(z,w,h,c)
        for j in range(4):
            with at(rz=j*pi/2):
                for i in range(-3,4):
                    x=i*1.29
                    box(recess,x,-6,8,.92,.22,39,.06)
                    for z in (13,20,27,34,41):
                        box(blue,x,-6.13,z,.76,.08,3.4,.02)
                        box(stone,x,-6.19,z-.76,1.27,.22,.65,.045)
                    for z in (8,47):
                        box(trim,x,-6.14,z,.97,.25,.35,.05)
                    box(blue,x,-6.24,62,.91,.25,5.1,.08)
                    box(GOLD,x-.57,-6.36,62,.14,.24,5.2,.03)
                for i in range(-4,4):
                    box(trim,(i+.5)*1.29,-6.12,7.83,.3,.38,40,.06)
                for sign in (-1,1):
                    box(stone,5.18*sign,-6,1.8,.84,.65,46,.08)
                    box(trim,5.53*sign,-6.28,2,.24,.38,46,.05)
                    box(trim,5.1*sign,-6.16,50.7,.65,.6,9,.09)
                    for z in (51.5,59.1):
                        blockx=sign*3.95
                        with at(x=blockx,y=-6.22,z=z,ry=pi/4):
                            box(blue,0,0,-.61,1.22,.34,1.22,.07)
                for i in range(11):
                    box(GOLD,i-5,-6.41,49.52,.51,.14,.64,.03)
                with at(y=-6.08,z=55.3):
                    button(blue,0,-.36,0,4.48,.54)
                    button('+FFF9DA',0,-.52,0,3.5,.19)
                    for radius,thick,c in ((4.25,.22,GOLD),(3.6,.14,GOLD),(2.57,.08,blue)):
                        bezel(c,0,-.56,0,radius,thick)
                    for i in range(12):
                        with at(ry=tau*i/12):
                            box(blue,0,-.66,2.59,.24,.24,.83,.04)
                    for angle,length,width in [(61,3.27,.27),(-55,2.36,.38)]:
                        with at(ry=radians(angle)):
                            box(blue,0,-.86,-.5,width,.3,length+.5,.08)
                    button(GOLD,0,-1.15,0,.41,.28)
                with at(x=-5.72,y=-5.72):
                    box(trim,0,0,61.5,1.25,1.25,7,.1)
                    disk(GOLD,0,0,68.5,.87,4,.03,n=8)
        box(roof,0,0,68.5,12.9,12.9,10,.04,taper=.42)
        for i in range(4):
            with at(rz=i*pi/2):
                pin('3D8181',(-6.36,-6.36,68.54),(-2.68,-2.68,78.5),.19)
                box(trim,0,-2.52,79,.38,.48,4,.05)
                box(GOLD,2.35,-2.35,78.7,.36,.36,5,.05)
        course(78.46,5.85,.43,GOLD)
        course(78.9,5,4.16,blue)
        course(83,5.6,.44,GOLD)
        box(roof,0,0,83.44,5.44,5.44,8,.05,taper=.1)
        disk(GOLD,0,0,91.4,.29,4.6,.1)
        ball(GOLD,0,0,92,.66)
        ball(GOLD,0,0,94.67,.34)
