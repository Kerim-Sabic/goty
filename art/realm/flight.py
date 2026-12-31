"""Three independent sky guardians. Render each facing screen right."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from season import *

def skin(color,sections):
    # Cubic interpolation between hand-shaped body cross sections.
    seq = [sections[0],*sections,sections[-1]]
    path = []
    for j in range(1,len(seq)-2):
        for k in range(6):
            u = k/6
            weights = (-.5*u**3+u*u-.5*u,1.5*u**3-2.5*u*u+1,
                       -1.5*u**3+2*u*u+.5*u,.5*u**3-.5*u*u)
            path.append([sum(row[i]*w for row,w in zip(seq[j-1:j+3],weights)) for i in range(5)])
    path.append(sections[-1])
    count = 32
    verts,faces = [],[]
    for j,(x,y,z,w,h) in enumerate(path):
        for i in range(count):
            t = tau*i/count
            verts.append((x,y+w*cos(t),z+h*sin(t)))
            if j:
                a,b = (j-1)*count+i,(j-1)*count+(i+1)%count
                faces.append((a,b,b+count,a+count))
    solid(color,verts,faces,smooth=True)

def batwing(side):
    with place(-.013,.132*side,-.137,rx=.13*side,ry=.12*side,rz=.118*side):
        hinge = (.162,0,.059)
        wrist = (-.136,.294*side,.627)
        ribs=[(-.793,.328*side,.814),(-.86,.462*side,.448),(-.753,.385*side,.132),(-.58,.166*side,-.049),hinge]
        faceplate_color = 'D23730' if side==-1 else 'BB293B'
        for j in range(4):
            vertices,faces = [],[]
            for i in range(13):
                u=i/12
                target = Vector(ribs[j]).lerp(Vector(ribs[j+1]),u)
                target.z += sin(pi*u)*.097
                target.x += sin(pi*u)*.064
                for k in range(7):
                    v=k/6
                    point = Vector(wrist).lerp(target,v)
                    point.y += side*.071*sin(u*pi)*sin(v*pi)
                    vertices.append(point)
                    m=len(vertices)-1
                    if i*k:
                        faces.append((m-8,m-7,m,m-1))
            solid(faceplate_color,vertices,faces,smooth=True)
            rod(BRASS,wrist,ribs[j],.029,.009)
            ball(GOLD,*ribs[j],.018)
        rod(BRASS,hinge,wrist,.049,.042)
        rod('FDE3B2',wrist,(-.142,.277*side,.73),.039,.002)

def wyrm():
    batwing(1)
    tail = [(-1.217,.143,-.06,.009,.01),(-1.048,.107,-.192,.049,.059),
            (-.808,.081,-.34,.077,.086),(-.58,0,-.343,.126,.125),
            (-.294,0,-.18,.224,.218),(.03,0,-.161,.271,.264),
            (.312,0,-.12,.221,.242),(.44,0,.081,.168,.174),
            (.547,0,.175,.101,.103)]
    skin('BB3820',tail)
    ball('F9AF51',.122,-.046,-.222,.282,.238,.179,3)
    ball('*DC6630',.096,-.025,-.109,.308,.248,.216,3)
    for i in range(5):
        x,y,z,w,h=tail[i+1]
        rod(BRASS,(x,y,z+h*.75),(x-.056,y,z+h+.066),.038,.004)
    for s in (-1,1):
        for x,z in ((-.252,-.298),(.278,-.226)):
            sweep('D54822',[(x,s*.112,z+.047),(x,s*.279,z-.047),(x-.088,s*.275,z-.128),(x-.139,s*.192,z-.179)],
                  [.101,.097,.071,.056])
            ball(BRASS,x-.121,s*.216,z-.182,.099,.074,.066)
            for j in (-1,0,1):
                rod(CREAM,(x-.046,s*.223+.044*j,z-.204),(x+.018,s*.223+.044*j,z-.241),.021,.005)
    batwing(-1)
    for side in (-1,1):
        candy(COPPER,(-1.06,.102,-.204),(-1.279,.092,-.167+side*.137),.063,.049)
    with place(.708,0,.117,rz=.923,ry=-.037):
        ball('*E36D32',0,0,0,.334,.345,.317,3)
        for s in (-1,1):
            sweep(BRASS,[(s*.177,0,.171),(.195*s,.178,.436),(.272*s,.345,.179),(.29*s,.523,.409)],
                  [.097,.113,.058,.006])
            candy('C43E23',(s*.153,.037,.084),(s*.442,.183,.164),.084)
            ball('FFF1C7',.174*s,-.246,.054,.119,.094,.125,3)
            eye(.174*s,-.329,.058,.078,s)
            candy('9A2F23',(.052*s,-.338,.159),(.262*s,-.216,.254),.044)
        ball('823038',0,-.294,-.109,.224,.233,.115,3)
        ball('F48C39',0,-.334,-.069,.237,.237,.115,3)
        for s in (-1,1):
            ball(INK,.105*s,-.515,-.01,.026,.035,.023)
            rod(CREAM,(.179*s,-.402,-.13),(.171*s,-.392,-.235),.028,.004)
        for j in range(3):
            rod(GOLD,(0,.055+.118*j,.277-j*.056),(0,.161+.153*j,.419-j*.068),.053,.004)

def whale():
    with place(.068,0,-.003,rz=-.105):
        skin('2845A5',[(-1.009,0,.186,.008,.012),(-.837,0,.129,.068,.061),
             (-.576,0,-.026,.174,.157),(-.279,0,-.08,.303,.249),(.131,0,-.068,.393,.361),
             (.531,0,-.031,.381,.343),(.841,0,-.029,.312,.265),(.967,0,-.052,.189,.156),
             (1.014,0,-.054,.006,.008)])
        skin('A6F7FF',[(-.857,0,.114,.003,.005),(-.577,0,-.111,.112,.084),(-.269,0,-.212,.272,.157),
             (.123,0,-.214,.374,.241),(.586,0,-.184,.378,.217),(.853,0,-.146,.266,.141),
             (1.002,0,-.093,.018,.018)])
        sweep(INK,[(.427,-.387,-.144),(.529,-.406,-.245),(.869,-.345,-.207),(.989,-.11,-.087)],
              [.008,.013,.013,.006])
        for sign in (-1,1):
            with place(-.829,0,.116,rz=sign*.479,ry=sign*.243):
                sweep('147BC6',[(.009,0,0),(-.249,0,.077),(-.303,.05*sign,.106),(-.472,.226*sign,.114*sign+.082)],
                      [.036,.146,.126,.003])
            candy('287ACE',(.047,sign*.312,-.133),(-.342,sign*.672,-.369),.108,.082)
        ball('132F69',.647,-.362,.012,.087,.058,.094,3)
        eye(.649,-.389,.018,.062)
        for j in range(8):
            x = -.59+j*.117
            y = -.156-.243*sin(pi*j/12)
            ball(HALO,x,y,-.048+.036*cos(j),.023,.032,.023)
        # A polar lighthouse and ice garden travel on the whale's back.
        ball('B1FFFF',.207,0,.287,.338,.181,.049,3)
        for x,z in [(-.034,.246),(.09,.271),(.332,.274),(.48,.247)]:
            gem('=54C8F5',x,0,z,rand(.131,.273),rand(-.51,.37))
        disc(CREAM,.217,0,.27,.083,.213,.052,12)
        disc('1F5EA5',.217,0,.343,.074,.064,.061,12)
        disc(GOLD,.217,0,.472,.086,.024,n=12)
        disc('!FFDB55',.217,0,.49,.054,.073,n=12)
        disc('1264B5',.217,0,.561,.087,.069,.014,12)
        ball(GOLD,.217,0,.634,.014)

def ray():
    with place(.208,0,0,ry=-.051,rz=-.432):
        for s in (-1,1):
            vertices,faces = [],[]
            def wing(u,v):
                x = .393-.794*v-.684*u+.47*u*v
                y = s*(.075+.914*u-.17*v*(1-u))
                z = .13*sin(u*pi)+.084*(1-v)+.112*u**3+.032*sin(v*tau)
                return (x,y,z)
            for i in range(29):
                for j in range(17):
                    u,v = i/28,j/16
                    a = len(vertices)
                    vertices.append(wing(u,v*(1-u**3)))
                    if i and j:
                        faces.append((a-18,a-17,a,a-1))
            solid('0A899F',vertices,faces,smooth=True)
            tube(GOLD,[wing(i/28,0) for i in range(29)],.018)
            tube('40FCDF',[wing(i/28,.86*(1-(i/28)**3)) for i in range(29)],.012)
            for i in range(9):
                x,y,z = wing(.231+.075*i,.139)
                ball('FFFFCA',x,y,z+.008,.017+.009*(i%2))
            for i in range(7):
                x,y,z = wing(.261+.076*i,.366+.106*sin(i))
                ball('70FDD5',x,y,z+.006,.019)
            sweep('11B8B7',[(.317,s*.114,.022),(.734,s*.276,.04),(.81,.175*s,.068),(.737,.167*s,.163)],
                  [.067,.057,.032,.005])
            sweep('00BBBC',[(-.139,s*.089,-.048),(-.563,s*.185,.041),(-.749,-.061*s,.148),(-1.174,s*.288,.161)],
                  [.074,.031,.014,.002])
        ball('00809C',.114,0,.058,.492,.297,.141,3)
        ball('EFE4BB',.214,0,-.01,.421,.284,.105,3)
        for s in (-1,1):
            ball('152447',.514,s*.152,.115,.058,.051,.064)
            ball(CREAM,.534,s*.169,.166,.016)
        for i in range(5):
            ball('3CEFC9',.276-i*.105,0,.19-.009*(i-2)**2,.024)
        ring(GOLD,.087,0,.177,.174,.019)
        ball('FF6B75',.087,0,.196,.137,.137,.066)
        ball('=FFFCDE',.087,0,.301,.093,detail=3)
        for j in range(8):
            a = j*pi/4
            candy(GOLD,(.083,0,.175),(.087+.155*cos(a),.155*sin(a),.305),.029)

def render(sc,page,preview):
    reset()
    illuminate(sc,page)
    rng2.seed(229+page)
    (wyrm,whale,ray)[page-3]()
    finish()
    pitch=(.286,.255,.796)[page-3]
    sc.camera.location=(0,-6*cos(pitch),6*sin(pitch))
    sc.camera.rotation_euler=(pi/2-pitch,0,0)
    sc.camera.data.shift_y=(.045,.012,.033)[page-3]
    sc.camera.data.ortho_scale=(2.87,2.795,2.824)[page-3]
    sc.render.resolution_x,sc.render.resolution_y=768,512
    destination = (CACHE if preview else OUT)/'flight'
    destination.mkdir(exist_ok=True)
    sc.render.filepath=str(destination/(WORLDS[page-3]+'.webp'))
    bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--test', action='store_true')
    p.add_argument('pages',nargs='*',type=int,choices=(3,4,5))
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    sc=scene_setup(16 if args.test else 48)
    for number in args.pages or [3,4,5]:
        render(sc,number,args.test)
