"""A sunset koi in gilt brocade and a clockwork express in the upper air."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from horizons import *
from flight import skin

TANGERINE='=FF7910'
SCARLET='=EB3327'
HONEY='=FFB21F'
PEACH='FFE0A0'

def fin(p0,p1,p2,p3,h,sign,col,fringe=GILT):
    # Model a continuous swept and curled silk fin. Delicate rays follow its folds.
    def point(t,u):
        a=Vector(p0)*(1-t)**3+Vector(p1)*3*(1-t)**2*t+Vector(p2)*3*(1-t)*t*t+Vector(p3)*t**3
        w=h*(.074*(1-t)+sin(t*pi)**.94*(.71+.58*t))
        a.z+=u*w
        a.x+=u*w*.59*t
        a.y+=sign*w*(.386*sin(pi*t)+.177*cos(u*3*pi)+.361*u)
        return a
    n,m=30,18
    vertices=[point(i/n,2*j/m-1) for i in range(n+1) for j in range(m+1)]
    faces=[(k,k+m+1,k+m+2,k+1) for i in range(n) for j in range(m) for k in [i*(m+1)+j]]
    solid(col,vertices,faces,smooth=True)
    for j in (-1,-.65,-.32,0,.32,.65,1):
        tube(fringe if abs(j)==1 else PEACH,[point(i/n,j) for i in range(n+1)],.014 if abs(j)==1 else .004,7)

def koi():
    with place(.032,0,-.066,rz=-.129,ry=.031):
        for d in (-1,1):
            root=(-.479,0,.16)
            if d==1:
                fin(root,(-1.043,.291,.151),(-.714,.116,.782),(-1.259,.061,.628),.168,d,TANGERINE)
            else:
                fin(root,(-.872,-.157,.21),(-1.071,-.412,-.512),(-1.242,-.347,-.313),.143,d,SCARLET)
        fin((.547,.022,.153),(.225,.062,.622),(-.179,.099,.484),(-.439,.04,.31),.103,1,SCARLET)
        skin(HONEY,[(-.591,0,.161,.021,.035),(-.515,0,.164,.093,.101),
                   (-.229,0,.111,.179,.18),(.111,0,.046,.271,.312),
                   (.404,0,.013,.33,.383),(.717,0,.027,.303,.317),
                   (.907,0,.037,.211,.206),(1.011,0,.058,.074,.08),(1.022,0,.059,.018,.014)])
        skin(PEACH,[(-.319,0,.071,.053,.037),(-.077,0,-.083,.201,.129),
                    (.191,0,-.149,.266,.173),(.471,0,-.149,.306,.246),
                    (.731,0,-.097,.266,.219),(.882,0,-.071,.202,.122),(1,0,.006,.063,.024)])
        for x,y,z,r in ((.163,.023,.293,.149),(-.268,-.028,.254,.094),(.709,0,.29,.154)):
            ball(SCARLET,x,y,z,r,r*1.239,.071,3)
        for d in (-1,1):
            # Overlapping scallops along the lateral line are individually carved.
            for row in range(3):
                for j in range(6):
                    x=.389-.144*j+.033*row
                    radius=.09-.007*j
                    y=(.324-.036*j-.036*row**1.67)*d
                    z=.037+.012*j+.126*row*(1-j*.079)
                    color=pick((GILT,'=FFAC21',TANGERINE,PEACH,GOLD,TANGERINE))
                    with place(x,y,z,rx=d*row*.295,ry=.146):
                        ball(color,0,0,0,radius*1.4,.036,radius*1.075,3)
                        tube(GILT,[(-radius*1.258*sin(a),.021*d,radius*.911*cos(a))
                                   for a in (j*pi/12 for j in range(13))],.008,7)
            # Long ventral streamers give a strong silhouette even at 100 px.
            fin((.436,.192*d,-.048),(.398,.509*d,-.207),(.034,.539*d,-.494),
                (-.337,.438*d,-.464),.147,d,'=FF9311')
            fin((-.029,.127*d,-.079),(-.339,.198*d,-.19),(-.47,.313*d,-.331),
                (-.752,.29*d,-.371),.081,d,GILT)
            sweep(GOLD,[(.503,.142*d,.292),(.718,.392*d,.151),(.709,.365*d,-.094),
                  (.52,.231*d,-.176)],[.026,.017,.01,.004])
            ball(PEARL,.789,.251*d,.13,.117,.086,.119,3)
            ball(INK,.816,.303*d,.14,.081,.061,.087,3)
            ball('548BD9',.805,.358*d,.103,.03,.009,.018)
            ball('FFFFFF',.85,.345*d,.181,.028)
            ball('FF6855',.744,.304*d,-.006,.072,.018,.035)
            sweep(GOLD,[(.947,.101*d,.023),(1.161,.207*d,.06),(1.15,.403*d,-.42),(.876,.531*d,-.389)],
                       [.033,.029,.014,.006])
            ball(GLOW,.876,.531*d,-.389,.023)
        ball(TANGERINE,.985,0,.032,.068,.124,.052)
        ball('9A3925',1.028,0,.034,.037,.077,.018)
        ball(PEACH,.985,0,.002,.067,.118,.033)
        blossom(.706,0,.373,.099,PEARL,.646)

def dirigible():
    with place(.093,0,0,rz=-.231):
        profile=[(-.949,0,.122,.012,.012),(-.818,0,.122,.206,.21),
                 (-.505,0,.122,.326,.329),(.033,0,.122,.41,.424),
                 (.568,0,.122,.382,.39),(.846,0,.122,.278,.283),
                 (.982,0,.122,.044,.05),(.989,0,.122,.01,.01)]
        skin('=087D72',profile)
        # Separate longitudinal panels, edged in brass.
        for j in range(10):
            with place(0,0,.122,rx=j*tau/10):
                # Reuse the gas envelope sections, keeping every longitudinal rib
                # just above its patch even at the abrupt change in tail radius.
                rib=[(x,0,h+.005,.014,.014) for x,_,_,_,h in profile]
                skin(GILT,rib)
        for x,r in ((-.71,.253),(-.4,.353),(.465,.403),(.786,.314)):
            with place(x,0,.122,ry=pi/2):
                ring(GOLD,0,0,0,r,.031)
        for s in (-1,1):
            fincolor='=0DB19D'
            for j in range(3):
                with place(-.593,-.044,.129,ry=-.209*s):
                    length=.579-.019*j
                    z=s*(.054+.091*j)
                    faceplate(GOLD if j==2 else fincolor,[(-.104,z),(-length,z+.056*s),
                        (-length+.054,z+.156*s),(-.072,z+.137*s)],-.068,.113,.013)
                    rod(GILT,(-.102,-.132,z),(-length,-.132,z+.065*s),.014)
        rod(GOLD,(.937,0,.122),(1.112,0,.122),.158,.043,28)
        ball(GLOW,1.096,0,.122,.057)
        for s in (-1,1):
            for x in (-.298,.398):
                rod(BRASS,(x,.145*s,-.393),(x*1.28,.266*s,-.098),.021)
        with place(.064,0,-.516):
            box(DEEP,0,0,-.075,.926,.354,.19,.044,1.13)
            box(GOLD,0,0,-.121,.831,.308,.063,.021,1.13)
            box(GILT,0,0,.093,1.118,.407,.044,.019)
            for i in range(7):
                arch(WARM,-.369+.122*i,-.194,-.024,.078,.103,.026)
            for d in (-1,1):
                ball(GOLD,d*.539,0,.004,.106,.166,.122)
            ball(GLOW,0,0,-.133,.061)
        clock(.144,-.424,.13,.234,DEEP,10,2)
        for side in (-1,1):
            for j in range(3):
                x=.144+.224*side
                with place(x,-.382,.158-j*.057,ry=-side*.154):
                    faceplate(GILT,[(0,.049),(side*(.383-.061*j),.054),
                                    (side*(.299-.054*j),0),(0,-.013)],0,.05)
        disc(GOLD,.086,0,.53,.016,.251,.011)
        faceplate(LACQUER,[(.079,.778),(-.254,.765),(-.181,.705),(-.254,.644),(.079,.656)],0,.02)
        ball(GILT,.086,0,.778,.026)
        rod(BRASS,(-.838,0,.131),(-1.285,0,.131),.066,.042)
        for i in range(4):
            with place(-1.299,0,.131,rx=tau*i/4+.399):
                candy('854338',(0,0,0),(0,0,.489),.047,.084)
                candy(GILT,(0,0,.372),(0,0,.506),.042,.062)
        ball(GOLD,-1.353,0,.131,.074)

def render(sc,p,test):
    reset()
    lighting(sc,p)
    rng2.seed(6641*p)
    (koi if p==6 else dirigible)()
    finish()
    pitch=.306 if p==6 else .201
    sc.camera.location=(0,-6*cos(pitch),6*sin(pitch))
    sc.camera.rotation_euler=(pi/2-pitch,0,0)
    sc.camera.data.shift_y=.008 if p==6 else .017
    sc.camera.data.ortho_scale=2.781 if p==6 else 2.86
    sc.render.resolution_x,sc.render.resolution_y=768,512
    dest=(CACHE if test else OUT)/'flight'
    dest.mkdir(exist_ok=True)
    sc.render.filepath=str(dest/(NAMES[p]+'.webp'))
    bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--test',action='store_true')
    parser.add_argument('pages',nargs='*',type=int)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    sc=scene_setup(16 if args.test else 56)
    for idx in args.pages or NAMES:
        render(sc,idx,args.test)
