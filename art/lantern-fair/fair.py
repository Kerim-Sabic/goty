"""A floating dock, its lamp makers, and the paper carp they fly at dusk."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'realm'))
from sculpt import (ROOT, bpy, pi, tau, sin, cos, place, layers, solid, disc, ring,
                    box, ball, rod, scene_setup, reset, finish, material)

GOLD = '*FFB322'
EDGE = '*FFE178'
IRON = '*573048'
DARK = '10304B'
TEAL = '=029B9A'
ICE = '=3CEAD6'
PETROL = '=055177'
RED = '=EF3042'
BERRY = '9D1942'
ROSE = 'FF5788'
PLUM = '492349'
BARK = '~853432'
WOOD = '~CC6037'
HONEY = '~EF984B'
MILK = 'FFF1B8'
FIRE = '!FFAC18'
WICK = '!FFE580'
PINK = '!FF3748'
AQUA = '!37FFE1'
EYE = '=15112F'
PITCH = .325
STUDY = 'a' in sys.argv
CACHE = ROOT / '.cache/quality/mesa/fair'


def translucent(col, colors):
    # The paper envelope deepens to vermilion where we see through its folds.
    tree = material(col).node_tree
    shape = tree.nodes.new('ShaderNodeNewGeometry')
    dot = tree.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = (0,-cos(PITCH),sin(PITCH))
    tree.links.new(shape.outputs['Normal'],dot.inputs[0])
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    steps = ramp.color_ramp.elements
    steps.new(.61)
    for p,c in zip(steps, colors):
        p.color=(*c,1)
    tree.links.new(dot.outputs['Value'],ramp.inputs[0])
    bs=tree.nodes.get('Principled BSDF')
    tree.links.new(ramp.outputs[0],bs.inputs['Emission Color'])
    tree.links.new(ramp.outputs[0],bs.inputs['Base Color'])


def chain(col, pts, r):
    for p, q in zip(pts, pts[1:]):
        rod(col, p, q, r)
    for p in pts[1:-1]:
        ball(col, *p, r, detail=2)


def flare(x, y, z, watts, radius, color=(1, .33, .055)):
    lamp = bpy.data.lights.new('Paper light', 'POINT')
    lamp.energy, lamp.shadow_soft_size, lamp.color = watts, radius, color
    obj = bpy.data.objects.new('Pool', lamp)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = (x, y, z)


def slab(col, z, w, d, h, cut, taper=1):
    # Octagonal landing with a broad, straight fascia.
    rim = [(w, d-cut), (w-cut, d), (-w+cut, d), (-w, d-cut),
           (-w, -d+cut), (-w+cut, -d), (w-cut, -d), (w, -d+cut)]
    layers(col, [[(x*k, y*k, t) for x, y in rim] for k, t in [(taper,z), (1,z+h)]], .008)


def timber(x, y, z, r, height):
    disc(BARK, x, y, z, r, height, n=12)
    for off in [0, height-.023]:
        disc(GOLD, x, y, z+off, r*1.16, .024, n=12)
    disc(HONEY, x, y, z+height, r, .007, n=12)


def bank(x, y, z, s):
    with place(x, y, z, s):
        for i, col in enumerate(['009976', '0FB76C', '65DF55']):
            ball(col, (i-1)*.053, .02-i*.038, .044, .064, .068, .067-i*.008)
        for i in range(3):
            ball([MILK,'FF8190',MILK][i], (i-1)*.04, -.053, .086+.013*(i%2), .014)


def landing(stage):
    slab('184462', -.137, .676, .355, .075, .16, .87)
    for i in range(21):
        x = .061*(i-10)
        y = -.323+max(abs(x)-.48, 0)
        h = .048+.047*(.5+.5*sin(2.13*i))+.021*(1-abs(x))
        disc(['384175','52569B','265888','167A92'][i%4], x, y, -.089-h,
             .037, h, .067, 6, .006)
    slab(PETROL, -.1, .704, .356, .052, .14, .933)
    slab(GOLD, -.055, .71, .36, .025, .14)
    slab('089F95', -.033, .721, .369, .038, .14)
    slab('~49D98A', -.003, .719, .369, .019, .14)
    # Mortised boards, nails and the projecting bow.
    box(BARK, 0, -.03, .014, 1.09, .687, .032, .009)
    for i in range(-9,10):
        length = .697-max(0,abs(i)-6)*.035
        box([HONEY,'~E97C41','~FBA456'][i%3], i*.058, -.025, .044, .0565, length, .024, .004)
        for e in (-1,1):
            disc(IRON, i*.058, -.025+e*(length/2-.021), .067, .0046, .003, n=8)
    for i in range(3):
        box(BARK, 0, -.423+i*.061, -.047+i*.032, .304, .087, .03, .005)
        box('~FFBD61', 0, -.423+i*.061, -.021+i*.032, .323, .078, .019, .006)
    for e in (-1,1):
        bank(e*.597,.191,.015,1)
        bank(e*.554,-.219,.015,.83)
        bank(e*.65,-.066,.015,.63)
        for j in range(4):
            x = e*(.195+j*.089)
            timber(x, -.351, -.078, .019, .149)
        box(RED, e*.328, -.354, .009, .325, .025, .032)
        box(GOLD, e*.328, -.357, .04, .331, .032, .012, .005)
        for j in range(3):
            x=e*(.235+.074*j)
            ball(ICE, x, -.371, -.065, .015)
        if not STUDY:
            for q in range(2):
                with place(e*(.465+.059*q),-.314,.049,ry=-.3*e):
                    ball('B0F456',0,0,0,.017,.022,.054)
                    ball(ROSE,0,0,.064,.025)
                    ball(EDGE,0,-.021,.066,.012)
            # The fair keepers hang a new bell under the dock at each lighting.
            for j in range(3):
                x=e*(.235+.074*j)
                rod(GOLD,(x,-.36,-.047),(x,-.36,-.129),.006)
                with place(x,-.37,-.119,ry=pi/4):
                    box(GOLD,0,0,-.019,.039,.02,.039,.004)
                ball([WICK,AQUA,WICK][j] if stage>=j+1 else TEAL,x,-.388,-.119,.017,.01,.017)
            for j in range(3):
                x=e*(.47+j*.04)
                for k in range(4-j):
                    ball(['039678','51CD66','AFE44F'][j],x-.016*e*(k%2),-.361,-.018-k*.038,.027,.021,.037)
            for j in range(5):
                ball('92E952',e*(.642+.012*sin(2*j)),.065+j*.021,.073,.026,.034,.029)
        # Rear guard rail.
        for j in range(3):
            timber(e*(.20+j*.14), .263, .062, .021, .105)
        box(RED,e*.342,.263,.134,.316,.029,.025)
        box(EDGE,e*.342,.263,.159,.321,.033,.009)
    disc(BARK,0,.014,.066,.275,.034,n=24,ratio=.79)
    disc(GOLD,0,.014,.097,.278,.012,n=24,ratio=.79)
    disc('~FFBC61',0,.014,.109,.266,.012,n=24,ratio=.79)
    disc(TEAL,0,.014,.121,.144,.004,n=24,ratio=.79)
    for j in range(8):
        with place(0,.014,.126,rz=j*tau/8):
            ball(GOLD,0,.059,0,.017,.047,.006)


def tender(x, y, scale, turn, lit):
    with place(x,y,.069,scale,rz=turn):
        for e in (-1,1):
            ball(DARK,e*.023,0,.013,.022,.027,.014)
        disc('075685',0,0,.021,.045,.058,.033,12)
        ring(GOLD,0,0,.044,.041,.005)
        ball('FFBA80',0,-.007,.101,.05,.047,.048,3)
        for e in (-1,1):
            ball(EYE,e*.018,-.051,.101,.005,.005,.01)
            rod(TEAL,(e*.026,0,.063),(e*.051,-.03,.079),.017)
            ball('FFBA80',e*.053,-.031,.078,.014)
        ring(RED,0,0,.073,.039,.011)
        if not STUDY:
            ball(DARK,0,.008,.115,.056,.05,.043)
            for e in (-1,1):
                ball('FFF6D4',e*.018+.002,-.056,.105,.0028)
                ball('FF6659',e*.032,-.043,.089,.009,.007,.005)
                ball(BARK,e*.042,-.016,.111,.011,.017,.02)
            chain(BARK,[(-.009,-.052,.091),(0,-.053,.087),(.009,-.052,.091)],.002)
        disc(GOLD,0,0,.125,.075,.014,n=20)
        disc(TEAL if STUDY or turn<0 else RED,0,0,.139,.073,.042,.009,16)
        ball(GOLD,0,0,.18,.012)
        if lit:
            if not STUDY:
                disc(BERRY,0,-.068,.036,.017,.011)
                ring(GOLD,0,-.068,.054,.025,.003)
            ball(WICK,0,-.068,.064,.026)
            disc(IRON,0,-.068,.088,.013,.009)


def paper(x, y, z, s, col=FIRE):
    # Silk envelope gathered by two hubs and vertical ribs.
    with place(x,y,z,s):
        ball(col,0,0,0,.068,.066,.08,3)
        for e in (-1,1):
            disc(BERRY,0,0,e*.074-.009,.036,.018,n=16)
            ring(GOLD,0,0,e*.067,.037,.005)
        for i in range(8):
            with place(rz=i*tau/8):
                chain('D95514',[(.068*cos(t),0,.08*sin(t)) for t in [j*.27 for j in range(-4,5)]],.002)
        disc(RED,0,0,-.137,.018,.056,.007,10)
        ball(GOLD,0,0,-.094,.012)


def posts(stage):
    for e in (-1,1):
        x=e*.442
        timber(x,.012,.067,.026,.307)
        disc(PETROL,x,.012,.065,.049,.048,.038,8)
        ring(GOLD,x,.012,.111,.038,.007)
        for j in range(3):
            disc(RED,x,.012,.199+j*.016,.028,.012,n=12)
        ball(GOLD,x,.012,.375,.033)
        rod(BARK,(x,0,.317),(e*.564,0,.38),.016)
        rod(RED,(e*.335,0,.371),(e*.601,0,.371),.019)
        for k in (.335,.601):
            ball(GOLD,e*k,0,.371,.024)
        rod(GOLD,(e*.559,0,.366),(e*.559,0,.283),.007)
        paper(e*.559,0,.256,1.07)
        flare(e*.559,-.048,.177,.49 if STUDY else 1.85,.09)
        if not STUDY:
            with place(e*.602,0,.371,ry=e*-.36):
                ball(TEAL,0,0,.017,.026,.027,.049)
                ball(EDGE,0,0,.064,.012)
            flare(.318*e,-.307,.208,.24,.084,(1,.64,.33))
        if stage==1 and STUDY:
            rod(GOLD,(e*.369,0,.365),(e*.369,0,.284),.005)
            paper(e*.369,0,.265,.61,PINK)


def roof():
    # Lift the tips of each fluted eave. The slats flare out from a small ridge.
    def point(a,t):
        c,s=cos(a),sin(a)
        x=(1 if c>=0 else -1)*abs(c)**.68
        y=(1 if s>=0 else -1)*abs(s)**.68
        return (x*(.077+.312*t),y*(.056+.198*t),
                .535-.177*t+.043*t*t+(.047 if STUDY else .086)*t**3*(sin(2*a)**4))
    n=32
    for col,dz,h in [(RED,-.041,.027),(GOLD,-.019,.02),(TEAL,-.003,.014)]:
        loops=[]
        for u,v in [(1,dz),(1,dz+h)]+[(i/8,dz+h) for i in range(7,-1,-1)]:
            loops.append([(x,y,z+v) for x,y,z in (point(j*tau/n,u) for j in range(n))])
        layers(col,loops)
    for j in range(n):
        a=j*tau/n
        col=GOLD if j%8==4 else ICE if j%2==0 else TEAL
        pts=[point(a,i/8) for i in range(9)]
        chain(col,[(x,y,z+.014) for x,y,z in pts],.011 if j%2==0 else .007)
        ball(col,*pts[-1],.014)
        if j%8==4 and not STUDY:
            x,y,z=pts[-1]
            ball(GOLD,x,y,z+.022,.023)
    disc(GOLD,0,0,.536,.095,.025,.077,16)
    if STUDY:
        ball(RED,0,0,.562,.041)
        ball(GOLD,0,0,.598,.021)
    else:
        disc(RED,0,0,.56,.067,.011,.054,16)
        disc(EDGE,0,0,.571,.049,.009,.037,16)


def escutcheon(y,z,r):
    with place(0,y,z,r,ry=pi/4):
        box(GOLD,0,0,-.5,1,.24,1,.06)
        box(BERRY,0,-.096,-.387,.774,.19,.774,.04)
        for i in range(4):
            with place(ry=i*pi/2):
                ball(EDGE,0,-.196,.173,.064,.038,.15)
        ball(WICK,0,-.218,0,.081)


def house():
    for e in (-1,1):
        for f in (-1,1):
            x,y=e*.211,f*.123
            timber(x,y,.099,.026,.285)
            disc(RED,x,y,.135,.028,.167,n=12)
            disc(GOLD,x,y,.297,.034,.021,n=12)
            box(BARK,x,y,.32,.075,.075,.052,.006,1.32)
            ball(EDGE,x,y-.041,.344,.014)
    box(BERRY,0,0,.346,.55,.35,.041)
    box(GOLD,0,0,.373,.565,.365,.019)
    paper(0,-.033,.256,1.42,WICK) if STUDY else paper(0,-.043,.252,1.25,FIRE)
    flare(0,-.131,.209,1 if STUDY else 2.4,.115)
    roof()
    if not STUDY:
        escutcheon(-.127,.274,.064)


def pontoon(e):
    x=e*.827
    for z,r,h,col in [(-.096,.099,.073,PETROL),(-.031,.137,.033,GOLD),(-.003,.143,.022,RED),(.018,.144,.02,HONEY)]:
        disc(col,x,0,z,r,h,n=12,ratio=1.16)
    for i in range(3):
        box(WOOD,e*(.651+i*.042),0,.025,.04,.155,.026,.005)
    if not STUDY:
        for j in range(3):
            ball(GOLD,x+e*.05*(j-1),-.14,-.017,.009)
        rod(WOOD,(x,0,-.073),(.646*e,0,.022),.034)
        for j in range(2):
            ball(TEAL,x+(j-.5)*.103,.015,.056,.052,.04,.038)
        rod(GOLD,(e*.922,0,.391),(e*.922,0,.363),.005)
    timber(x,0,.034,.026,.425)
    for j in range(3):
        ring(GOLD,x,0,.117+j*.072,.03,.007)
    ball(EDGE,x,0,.463,.033)
    rod(RED,(e*.765,0,.406),(e*.966,0,.406),.015)
    ball(GOLD,e*.967,0,.406,.017)
    paper(e*.922,0,.305,.92,PINK)
    flare(e*.907,-.026,.234,.6,.095,(1,.1,.03))


def bunting(a,b,sag,n):
    def curve(t):
        return tuple((1-t)*p+t*q-(sag*4*t*(1-t) if i==2 else 0) for i,(p,q) in enumerate(zip(a,b)))
    chain(GOLD,[curve(i/(2*n)) for i in range(2*n+1)],.005)
    for i in range(n):
        p=curve((i+.06)/n)
        q=curve((i+.94)/n)
        x,y,z=curve((i+.5)/n)
        col=[ROSE,EDGE,ICE,RED][i%4]
        length=.075 if STUDY else (.055 if n==6 else .064)
        pts=[p,q,(x+.013 if STUDY else x,y-.024,z-length)]
        solid(col,pts+[(u,v+.006,w) for u,v,w in pts],[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)])


def moon():
    # Upright festival gate stretches from one back piling to the other.
    for r,t,col in [(.553,.041,RED),(.585,.011,GOLD),(.523,.012,EDGE)]:
        chain(col,[(r*cos(i*pi/48),.208,.121+r*sin(i*pi/48)) for i in range(49)],t)
    for j in range(1,18):
        a=j*pi/18
        ball(WICK,.551*cos(a),.164,.121+.551*sin(a),.017)
    for e in (-1,1):
        timber(.555*e,.208,.017,.045,.136)
        x=e*.717
        rod(BARK,(x,0,.02),(x,.033,.564),.012)
        ball(GOLD,x,.033,.557,.022)
        paper(x,.018,.579,1.2,WICK)
        flare(x,-.061,.492,1.1,.105)
        if STUDY:
            bunting((x,.025,.555),(e*.46,.2,.477),.039,3)
        else:
            rod(GOLD,(x,.033,.48),(e*.827,0,.331),.012)
            disc(GOLD,x,.022,.032,.038,.041,.026,8)
            disc(TEAL,x,.022,.066,.027,.209,.019,10)
            ring(GOLD,x,.022,.261,.023,.006)


def fin(points,col,y):
    # Folded paper with a raised gilt edge and a central rib.
    pts=[(x,y,z) for x,z in points]
    mid=(sum(p[0] for p in pts)/len(pts),y-.036,sum(p[2] for p in pts)/len(pts))
    n=len(pts)
    solid(col,pts+[mid,(mid[0],y+.02,mid[2])],
          [(i,(i+1)%n,n) for i in range(n)]+[((i+1)%n,i,n+1) for i in range(n)])
    chain(GOLD,pts+[pts[0]],.006)


def study_carp():
    with place(0,.086,.715,ry=-.073,rx=-.28):
        ball(FIRE,.031,0,0,.239,.119,.134,3)
        for e in (-1,1):
            fin([(-.14,0),(-.23,.086*e),(-.376,.123*e),(-.322,.03*e),(-.237,0)],RED,.006)
            chain(EDGE,[(-.185,-.01,.012*e),(-.259,-.04,.045*e),(-.347,-.012,.103*e)],.005)
        fin([(-.111,.071),(-.145,.154),(.015,.151),(.093,.09)],RED,.008)
        ball('=FF5731',.158,-.003,.008,.128,.12,.12,3)
        for y in (-.108,.108):
            ball(MILK,.19,y,.029,.055,.027,.056,3)
            ball(EYE,.199,y*1.15,.033,.036,.021,.038,3)
            ball('!FFFFFF',.209,y*1.31,.049,.011)
        for j in range(4):
            with place(.065-.061*j,0,0,ry=pi/2):
                ring(GOLD,0,0,0,.122-.005*j*j,.006)
        fin([(.089,.001),(-.063,-.022),(-.11,-.116),(.018,-.094)],TEAL,-.127)
        ball(GOLD,.28,-.035,-.024,.02,.044,.032)
        chain(BERRY,[(.262,-.068,-.025),(.236,-.094,-.042),(.215,-.1,-.037)],.006)
    for e in (-1,1):
        rod(GOLD,(e*.14,.121,.553),(e*.14,.071,.688),.009)
        bunting((e*.12,.154,.678),(e*.715,.04,.604),.097,6)
        for i in range(3):
            x=e*(.842+.106*i)
            z=.647-.069*i+.07*(i%2)
            paper(x,.017,z,.63 if i==1 else .43,[FIRE,AQUA,FIRE][i])
    flare(0,-.075,.661,1.6,.218)


def carp():
    # Koi windsock: two swept lobes, separate embroidered scales, silk side fin.
    with place(.034,-.026,.759,ry=-.171,rx=-.27):
        ball(FIRE,.024,0,0,.282,.122,.132,3)
        for e in [-1,1]:
            outline=[(-.143,0),(-.244,.083*e),(-.341,.129*e),(-.46,.139*e),
                     (-.407,.069*e),(-.336,.02*e),(-.238,0)]
            fin(outline,RED,.012)
            chain(EDGE,[(-.192,-.018,.008*e),(-.297,-.043,.063*e),(-.42,-.006,.118*e)],.006)
        fin([(-.116,.084),(-.174,.161),(-.057,.153),(.039,.131),(.083,.09)],ROSE,.018)
        for j in range(3):
            with place(-.181+.033*j,0,0,ry=pi/2):
                ring(GOLD,0,0,0,.088+j*.012,.007)
        for i in range(3):
            for k in range(2+i%2):
                x=-.094+.068*i
                z=(k-.5-.5*(i%2))*.068
                y=-.122*(1-((x-.024)/.282)**2-(z/.132)**2)**.5
                chain('D45519',[(x+.024*cos(t),y-.004,z+.026*sin(t))
                      for t in [-pi/2+j*pi/8 for j in range(9)]],.004)
        ball(RED,.192,0,.006,.138,.131,.135,3)
        ball(MILK,.195,-.111,.032,.066,.041,.063,3)
        ball(EYE,.209,-.137,.036,.046,.031,.046,3)
        ball('!FFFFFF',.224,-.166,.061,.014)
        ball('5FAAE1',.197,-.168,.026,.007)
        ball(ROSE,.18,-.124,-.036,.034,.014,.016)
        # Grinning mouth and curled barbels.
        chain(EYE,[(.249,-.117,-.029),(.258,-.105,-.041),(.278,-.096,-.044),(.31,-.06,-.022)],.006)
        with place(.317,-.041,-.016,ry=pi/2,rz=-.46):
            disc(BERRY,0,0,-.004,.028,.018)
            ring(GOLD,0,0,.012,.031,.009)
        chain(GOLD,[(.309,-.059,-.03),(.365,-.058,-.046),(.402,-.058,-.026),(.405,-.058,-.009)],.006)
        ball(EDGE,.405,-.058,-.009,.011)
        fin([(.126,-.018),(.052,-.025),(-.011,-.091),(-.031,-.109),
             (.053,-.097),(.105,-.074)],TEAL,-.118)
        chain(ICE,[(.097,-.145,-.047),(.071,-.159,-.063),(.011,-.131,-.092)],.006)
    for e in (-1,1):
        rod(GOLD,(e*.103,.062,.539),(e*.136,0,.722),.009)
        bunting((e*.27,.199,.681),(e*.695,.05,.578),.083,4)
        for i in range(3):
            x=e*(.857+.094*i)
            z=.649-.085*i+.139*(i%2)
            paper(x,.017,z,.664 if i==1 else .437,[FIRE,AQUA,FIRE][i])
        for x,z,s in [(.58,.703,.027),(.789,.773,.019),(.995,.595,.014),(.47,.57,.014),(.691,.797,.012)]:
            ball(WICK,e*x,0,z,s*.365,s*.36,s)
            ball(WICK,e*x,0,z,s*.8,s*.36,s*.33)
    flare(0,-.115,.669,1.4,.211)


def build(stage):
    reset()
    for obj in list(bpy.context.scene.objects):
        if obj.type=='LIGHT' and obj.data.type=='POINT':
            bpy.data.objects.remove(obj,do_unlink=True)
    landing(stage)
    tender(-.295,-.193,.885,-.34,stage>0) if STUDY else tender(-.326,-.203,1.14,-.27,stage>0)
    if not STUDY and stage==0:
        flare(-.318,-.307,.208,.24,.084,(1,.64,.33))
    if stage>=1:
        posts(stage)
        tender(.301,-.211,.875,.47,True) if STUDY else tender(.326,-.203,1.14,.32,True)
    if stage>=2:
        house()
    if stage>=3:
        for e in (-1,1):
            pontoon(e)
            if STUDY:
                bunting((e*.267,-.134,.436),(e*.834,0,.461),.097,6)
            else:
                bunting((e*.263,-.182,.491),(e*.83,-.025,.47),.036,6)
    if stage>=4:
        moon()
    if stage>=5:
        study_carp() if STUDY else carp()
    finish()


def render():
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    mode=args[0] if args else 'final'
    out=CACHE/mode
    out.mkdir(parents=True,exist_ok=True)
    sc=scene_setup(10 if mode!='final' else 32)
    sc.camera.data.ortho_scale=2.47
    sc.camera.data.shift_y=.09 if STUDY else .109
    sc.camera.location=(0,-6*cos(PITCH),6*sin(PITCH))
    sc.camera.rotation_euler=(pi/2-PITCH,0,0)
    sc.render.resolution_x,sc.render.resolution_y=1024,576
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGBA'
    sc.render.image_settings.compression=15
    sc.view_settings.exposure=-.6
    for lamp in bpy.data.lights:
        lamp.energy*=.63
    for col,strength in [(FIRE,3.3),(WICK,4.5),(PINK,2.2),(AQUA,3)]:
        material(col).node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=strength
    if not STUDY:
        translucent(FIRE,[(.65,.012,.003),(1,.105,.003),(1,.72,.12)])
        translucent(WICK,[(1,.114,.003),(1,.29,.003),(1,.88,.29)])
        translucent(PINK,[(.45,.002,.04),(1,.01,.02),(1,.28,.04)])
        translucent(AQUA,[(0,.33,.38),(.015,.65,.62),(.22,1,.75)])
        sc.world.node_tree.nodes.get('Background').inputs[1].default_value=.32
        bpy.data.lights['Horizon'].energy=510
        bpy.data.lights['Horizon'].color=(1,.71,.34)
        bpy.data.lights['Lake'].energy=109
    for i in (map(int,args[1:]) if len(args)>1 else range(6)):
        build(i)
        sc.render.filepath=str(out/(str(i)+'.png'))
        bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    render()
