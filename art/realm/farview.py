"""Portrait views beyond the board. Width is one Blender unit, v is screen height."""
import sys
from pathlib import Path
from math import exp
sys.path.insert(0,str(Path(__file__).resolve().parent))
from horizons import *
from sky import H,mix,luminous,haze,cloud,position
from petalreach import cherry

STOPS={
    6: [(0,'342056'),(.093,'984885'),(.168,'E77992'),(.241,'FFAB80'),(.317,'FFDCAB'),
        (.414,'D890AA'),(.586,'9A6AAB'),(.72,'775398'),(.84,'6C4193'),(1,'301B52')],
    7: [(0,'041C30'),(.105,'064652'),(.183,'038578'),(.263,'47CDB4'),(.339,'A6E4BC'),
        (.434,'4AACA0'),(.589,'138581'),(.736,'06646B'),(.91,'053747'),(1,'03152D')]
}
SUN={6:(.709,.187,.111),7:(.303,.184,.079)}

def radiance(sc,page):
    # Soft rolls of backlit mist and long light shafts about the two suns.
    stops=[(t,rgb(c)[:3]) for t,c in STOPS[page]]
    hue=rgb('FFB54F' if page==6 else 'FFF493')[:3]
    x0,v0,r=SUN[page]
    pts,colors,faces=[],[],[]
    w,h=256,524
    for j in range(h+1):
        v=j/h
        for (lo,low),(hi,high) in zip(stops,stops[1:]):
            if lo<=v<=hi:
                t=(v-lo)/(hi-lo)
                base=mix(low,high,t*t*(3-2*t))
                break
        for i in range(w+1):
            x=i/w
            a=atan2((v-v0)*H,x-x0)
            d=sqrt((x-x0)**2+((v-v0)*H)**2)
            beam=(.6+.3*cos(21*a+.73*sin(a*9))+.14*cos(43*a))**3
            haze_light=exp(-d*6.7)*(.921+.39*beam)+exp(-d*19)*2.71
            if page==6:
                wisps=sin(67*v-2.5*x+sin(5*x)+sin(113*v+12*x)*.5)
                haze_light+=.073*wisps**4*exp(-abs(v-.231)*13)
            else:
                haze_light+=.058*(.5+.42*sin(39*x+v*14)+.1*sin(74*x+26*v))**3*exp(-abs(v-.128)*6)
            vignette=1-((x-.5)*2)**4*.364*(.74+.26*sin(v*pi))
            colors.extend([(base[k]+hue[k]*haze_light)*vignette for k in range(3)]+[1])
            pts.append(((x-.5)*1.003,2.83-(x-.5)**2,(.5-v)*H*1.003))
            if i and j:
                p=len(pts)-1
                faces.append((p-w-2,p-1,p,p-w-1))
    mesh=bpy.data.meshes.new('Upper atmosphere')
    mesh.from_pydata(pts,[],faces)
    color=mesh.color_attributes.new(name='radiance',domain='POINT',type='FLOAT_COLOR')
    color.data.foreach_set('color',colors)
    obj=bpy.data.objects.new('Light through the clouds',mesh)
    sc.collection.objects.link(obj)
    obj.visible_diffuse=obj.visible_glossy=obj.visible_shadow=False
    mat=bpy.data.materials.new('Light shafts')
    nt=mat.node_tree
    attr=nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='radiance'
    light=nt.nodes.new('ShaderNodeEmission')
    nt.links.new(attr.outputs[0],light.inputs[0])
    nt.links.new(light.outputs[0],nt.nodes['Material Output'].inputs[0])
    obj.data.materials.append(mat)

def solar(page):
    x0,v0,r=SUN[page]
    glow=luminous('FFF5C3',1.37)
    with place(*position(x0,v0,2.13),rx=pi/2):
        disc(glow,0,0,0,r,.002,n=128,edge=0)
        if page==7:
            gold=luminous('FFD077',1.09)
            ring(gold,0,0,.003,r*1.19,.003,96)
            ring(gold,0,0,.004,r*1.704,.0014,128)
            ring(gold,0,0,.004,r*2.233,.0011,128)
            for i in range(36):
                with place(rz=tau*i/36):
                    dist=1.292*r
                    h=.062 if i%9==0 else .033 if i%3==0 else .014
                    box(gold,0,dist+h/2,.004,.005 if i%3==0 else .002,.92*h,.001,.0003)
                    if i%9==0:
                        ball(glow,0,r*2.237,.002,.006)
            with place(rz=-.382):
                cog(haze('EDAF60',.346),r*1.531,24,.005,.934,0)
        else:
            ring(luminous('FFE5A1'),0,0,.003,r*1.106,.0012,128)
    for j in range(161):
        x=rand(.002,.994)
        v=rand(.003,.322)
        if (x-x0)**2+((v-v0)*H)**2<(r+.03)**2:
            continue
        col=luminous(pick(('FFE7AE','FFFCDF','DBFBFF')),1.26)
        if j%16==0:
            star(col,*position(x,v,1.91),rand(.004,.009))
        else:
            ball(col,*position(x,v,1.94),rand(.0004,.00163),detail=1)

def ribbon(x,y,z,w,height):
    # One stream rolls over a slab before breaking into narrowing turquoise ribbons.
    with place(x,y,z,w):
        for j,(offset,rad,tint) in enumerate([(-.558,.29,'52DADF'),(.04,.486,'33B4E9'),
                                         (.528,.199,'7CF9FB'),(-.176,.099,'CDFFFF')]):
            points=[]
            radii=[]
            for i in range(17):
                t=i/16
                px=offset+.267*sin(7*t+j*.36)*t
                py=-.698-.752*(1-exp(-12*t))-.076*j
                pz=.489-t*height/w
                points.append((px,py,pz))
                radii.append(rad*(1-.866*t**1.692))
            tube(haze(tint,.63),points,radii,8)
            for i in range(3):
                ball(luminous(tint),points[-1][0]+rand(-.519,.491),-1.94,
                     points[-1][2]-rand(.193,2.309),rad*.257,rad*.22,rad*.611)

def garden(x,v,d,s,kind):
    with place(*position(x,v,d),s):
        cliff=haze('643354',.306)
        clifftop=haze('325062',.411)
        if kind==0:
            cliff=haze('BE6783',.496)
            clifftop=haze('A94972',.641)
        disc(cliff,0,0,-.477,.134,.493,.603,n=9,edge=.023)
        for j in range(13):
            a=j*tau/13
            fall=rand(.163,.549)
            disc(pick((cliff,cliff,clifftop)),.404*cos(a),.368*sin(a),-fall,
                 .032,fall,.184,6,edge=.004)
        disc(clifftop,0,0,-.048,.578,.11,.554,n=12,edge=.02)
        for j in range(7):
            a=j*tau/7
            ball(haze('54A595' if kind else 'C97B9A',.392),.497*cos(a),.461*sin(a),
                 .019,.122,.096,.104)
        for px,sz in ((-.364,.483),(.358,.392),(.241,.268)):
            cherry(px,-.159,.048,sz)
        if kind:
            left=-.301 if kind==1 else .206
            ribbon(left,-.514,.028,.117,1.38)
            ribbon(left+.172,-.504,.019,.049,.993)
        if kind==1:
            with place(0,0,.06,rz=-.187):
                red=haze('9E2946',.226)
                for j in range(3):
                    z=j*.239
                    w=.293-j*.045
                    box(red,0,0,z,w*1.189,w*1.189,.219)
                    for side in (-1,0,1):
                        box(luminous('FFD485'),w*side*.344,-w*.6,z+.041,w*.164,.026,.14)
                    eaves(haze('4E2548',.327),0,0,z+.209,w,.212,haze('F27943',.38))
                disc(GOLD,0,0,.866,.034,.172,.008)
                ball(luminous('FFF2C7'),0,0,1.044,.025)
        elif kind==2:
            with place(0,-.011,.033,rz=.244):
                for side in (-1,1):
                    rod(LACQUER,(.247*side,0,0),(.206*side,0,.671),.046,.037)
                    disc(INK,.247*side,0,0,.061,.153)
                    lantern(.287*side,-.023,.412,.052)
                box(LACQUER,0,0,.51,.717,.084,.051)
                box(LACQUER,0,0,.608,.784,.111,.073)
                box(GILT,0,-.051,.535,.083,.051,.113)
                tube(PLUM,[((j-10)*.043,0,.691+.059*((j-10)/10)**4) for j in range(21)],.045)
        else:
            cherry(0,0,.061,.527)
        if kind:
            for i in range(7):
                x,y,z=rand(-.37,.37),rand(-.17,.16),rand(-.749,-.413)
                ball(cliff,x,y,z,rand(.012,.034),detail=1,smooth=False)

def bough(u,v,d,s,sign):
    with place(*position(u,v,d),s):
        sweep(PLUM,[(0,0,0),(sign*.29,0,.244),(sign*.69,.021,-.042),(sign,0,.321)],
              [.091,.041,.024,.006])
        for j in range(6):
            x=sign*(.102+j*.143)
            z=.081+.113*abs(x)
            lift=.152 if j%2==0 else .297
            sweep(WOODRED,[(x,0,z),(x+.101*sign,0,z-.031),(x+.097*sign,.04,z+lift*.834),
                   (x+.181*sign,0,z+lift)],[.031,.024,.018,.006])
            for i in range(6):
                a=i*tau/6
                col=pick(('EA3971','FF6492','FF95B6','F97592'))
                ball(col,x+sign*.132+.112*cos(a),rand(-.113,.028),z+lift+.102*sin(a),
                     rand(.081,.148),.09,rand(.063,.105))
                if j%2==0 or i%2==1:
                    blossom(x+sign*.132+.148*cos(a),-.179,z+lift+.106*sin(a),
                            .069,pick(('F98BB4','FFDAE3','FF4F8D')),1.312,a)
        for dx in (.389,.788):
            l=rand(.122,.348)
            rod(GOLD,(sign*dx,0,.132),(sign*dx,0,.11-l),.009)
            lantern(sign*dx,0,.039-l,.064,haze('EF2644',.512),haze('FFBA53',.63))

def spring():
    for x,v,d,s in ((.087,.202,1.41,.284),(.329,.274,1.325,.168),(.862,.229,1.544,.311),
                    (.109,.316,1.329,.32),(.725,.321,1.088,.242),(.423,.33,1.133,.393)):
        cloud(x,v,d,s,haze('FFC996',.526))
    for x,v,d,s in ((.212,.283,1.131,.099),(.823,.221,1.09,.089),
                    (.529,.299,1.086,.079),(.621,.272,1.154,.059)):
        garden(x,v,d,s,0)
    # The two distant gardens share a gently arched vermilion crossing.
    for start,stop,first,last,lift in ((.212,.529,.283,.299,.026),(.529,.621,.299,.272,.009)):
        for offset,col,thickness in ((.0,'A93D4D',.004),(-.009,'E4494B',.0017)):
            points=[position(start+t*(stop-start),first+t*(last-first)-lift*sin(pi*t)+offset,1.25)
                    for t in (i/28 for i in range(29))]
            tube(haze(col,.492),points,thickness,6)
            if offset:
                for i in range(0,29,3):
                    x,y,z=points[i]
                    rod(haze('972E53',.417),(x,y,z-.021),(x,y,z+.003),.0019,n=6)
    garden(.079,.302,.721,.219,2)
    garden(.897,.273,.599,.241,1)
    for x,v,d,s in ((.007,.407,.398,.169),(1.009,.382,.438,.281),(.024,.421,.243,.193),
                    (.27,.354,.777,.157),(.716,.336,.782,.137)):
        cloud(x,v,d,s,haze('F798B5',.478))
    for x,v,d,s,kind in ((.063,.471,.004,.123,1),(.971,.576,.043,.141,2),
                         (.044,.704,-.238,.153,2),(.951,.789,-.159,.205,1)):
        garden(x,v,d,s,kind)
    for x,v,d,s in ((.01,.613,-.173,.158),(.988,.667,-.311,.262),(.124,.954,-.431,.421),
                    (.918,.944,-.419,.396),(.531,1.012,-.28,.437)):
        cloud(x,v,d,s,haze('713782',.358))
    bough(-.147,.086,-.694,.424,1)
    bough(1.089,.096,-.819,.297,-1)
    bough(-.064,.878,-.554,.386,1)
    bough(1.147,.967,-.596,.464,-1)
    # Wind carries petals away from the foreground blossoms, skirting the board.
    for j in range(213):
        a=rand(0,1)
        x=rand(.006,.993)
        v=.048+.071*sin(4.4*x)+.184*a
        if j%2:
            x=rand(0,.169)
            if j%4==1:
                x=1-x
            v=rand(.226,.98)
        col=pick(('FFBFC8','FFE0D7','FA386D','FF628C','FFE29B'))
        with place(*position(x,v,rand(-.984,-.851)),s=rand(.001,.0058),ry=rand(-1.41,1.49)):
            ball(haze(col,.624),0,0,0,1,.451,.513)

def spire(x,v,d,w,h,layer):
    """A full-depth tower, in four atmospheric strata. Height in frame units."""
    body,metal,glass=(
       ('6DAFA0','8CC9AC','D6D393'),('247C77','59BBA4','FFE287'),
       ('115460','E09339','FFDD73'),('0C293C','C57D32','FFD05A'))[layer]
    wall=haze(body,(.691,.483,.377,.263)[layer])
    trim=haze(metal,(.477,.371,.342,.251)[layer])
    window=luminous(glass,(.697,.947,1.129,1.237)[layer])
    with place(*position(x,v,d),rz=rand(-.441,.477)):
        if v<.651:
            # A suspended tower narrows into a golden needle below the inhabited floors.
            floor=-h*H
            box(trim,0,0,floor-w*.088,w*1.03,w*1.03,w*.088,w*.013)
            box(wall,0,0,floor-w*.427,w*.553,w*.553,w*.346,w*.017,1.66)
            box(trim,0,0,floor-w*.487,w*.609,w*.609,w*.069,w*.015)
            disc(wall,0,0,floor-w*.992,w*.079,w*.511,w*.365,6)
            disc(trim,0,0,floor-w*1.226,w*.009,w*.572,w*.105,8)
            ball(window,0,0,floor-w*1.227,w*.029)
        for j in range(4):
            width=w*(1-.184*j)
            bottom=-h*H if j==0 else w*(j-1)*.258
            height=w*.258-bottom if j==0 else w*.268
            box(wall,0,0,bottom,width,width,height,w*.017)
            box(trim,0,0,bottom+height-.058*w,width*1.02,width*1.02,.059*w,w*.009)
            for side in (-1,0,1):
                with place(rz=side*pi/2):
                    if layer>0 and j==0:
                        for sign in (-1,1):
                            box(trim,width*.419*sign,-width*.506,bottom,width*.034,.029*w,height,w*.005)
                    if j>0 or layer==0:
                        continue
                    cols=5 if layer>1 else 3
                    rows=min(49,1+int((h*H+.032*w)/(w*.169)))
                    for column in range(cols):
                        for row in range(rows):
                            if rand(0,1)<(.461 if layer<2 else .22):
                                continue
                            px=((column+.5)/cols-.5)*w*.79
                            box(window,px,-w*.508,.077*w-row*w*.169,
                                w*.305/cols,w*.025,w*.096,0)
        box(trim,0,0,w*.773,w*.226,w*.226,w*.254,w*.009,.382)
        disc(trim,0,0,w*1.014,w*.029,w*.356,w*.011,7)
        ball(window,0,0,w*1.368,w*.041)
        if layer==3:
            clock(0,-.557*w,-.325*w,w*.304,wall)

def viaduct(x,v,d,length,bend,cars,start=.268):
    with place(*position(x,v,d),length):
        col=haze('153C4D',.318)
        rail=haze('E99939',.483)
        def track(t):
            return (-.5+t,.021*sin(pi*t),bend*(1-4*(t-.5)**2))
        for y,z,r,c in ((0,-.027,.024,col),(-.014,-.004,.006,rail),(-.009,-.046,.006,rail)):
            tube(c,[(a,b+y,h+z) for a,b,h in [track(i/40) for i in range(41)]],r,8)
        if d>0:
            # A shallow tied arch. The upper bridge travels between two
            # buildings, so its lower chord must clear the cloud bank.
            tube(col,[(-.446+.892*t,.017,.052-.119*(2*t-1)**2)
                      for t in (i/48 for i in range(49))],.012)
            for j in range(13):
                t=j/12
                x=-.438+.876*t
                y=track(.5+x)[1]
                rod(rail,(x,y,track(.5+x)[2]-.038),(x,.017,.052-.119*(2*t-1)**2),.0042)
        else:
            for t in (.081,.315,.685,.919):
                a,b,h=track(t)
                box(col,a,b,h-.28,.034,.053,.25,.003,1.762)
                for sign in (-1,1):
                    rod(rail,(a,b-.022,h-.14),(a+.071*sign,b-.022,h-.041),.007)
        for j in range(cars):
            t=start+j*.115
            with place(*track(t),ry=-atan2(bend*4*(1-2*t),1)):
                box(haze('BA3634' if d<0 else '1F596B',.421),0,0,.002,.11,.048,.047,.009)
                box(rail,0,0,.046,.104,.051,.01,.003)
                for m in range(4):
                    box(luminous('FFEB9A',1.31),m*.024-.036,-.024,.018,.015,.006,.019,.001)
                if j==cars-1:
                    ball(rail,.044,0,.026,.047,.024,.026)
                    ball(luminous('FFFFC6',1.68),.085,-.012,.023,.011)

def metropolis():
    for i in range(18):
        x=-.016+i*.062
        v=.318+.019*sin(i*2.191)+rand(-.012,.007)
        spire(x,v,1.572-.004*i,rand(.028,.056),.356-v,0)
    for side in (-1,1):
        for i in range(5):
            u=.5+side*(.485-.056*i)
            v=.254+rand(-.019,.025)+.017*i
            spire(u,v,1.314-.083*i,rand(.048,.081),.374-v,1)
    viaduct(.551,.333,.857,.855,.087,5,.34)
    for u,v,d,w in ((.049,.243,.627,.089),(.124,.301,.524,.049),(.954,.31,.384,.072),
                    (.875,.33,.286,.043),(.913,.847,.063,.09),(.14,.911,-.05,.109)):
        spire(u,v,d,w,.414-v if v<.4 else .182,2)
    for j in range(13):
        x=j*.083
        s=rand(.111,.16)
        cloud(x,.366+.012*sin(j),.173+(j%3)*.048,s,haze('81C8AC',.584))
    for x,v,d,s,c in ((.052,.415,.057,.213,'347E82'),(1.025,.43,.034,.239,'397E81'),
                        (.12,.857,.078,.239,'116173'),
                        (.92,.941,-.239,.379,'10445B'),(.52,.989,-.356,.741,'18495E')):
        cloud(x,v,d,s,haze(c,.641))
    for side in (-1,1):
        for j in range(6):
            x=.5+side*(.482-.06*j)
            spire(x,rand(.862,.966),.23+j*.021,rand(.041,.079),.204,1)
    for i in range(149):
        u=rand(.006,.177)
        if i%2:
            u=1-u
        v=rand(.35,.981)
        tint=pick(('FFE59C','87ECCC','D7FDE0'))
        if i%19:
            ball(luminous(tint),*position(u,v,-.337),rand(.0007,.0026),detail=1)
        else:
            star(luminous(tint),*position(u,v,-.337),rand(.004,.008))

def foreground():
    for u,v,d,w,h in ((.007,.318,-.167,.099,.136),(.991,.268,-.174,.097,.168),
                       (.966,.419,-.21,.063,.109),(.041,.474,-.251,.041,.072),
                       (.012,.673,-.301,.092,.346),(.102,.836,-.398,.089,.28),
                       (.942,.756,-.375,.097,.275),(.998,.854,-.531,.157,.259)):
        spire(u,v,d,w,h,3)
    viaduct(.497,.944,-.678,1.123,.143,5)
    for u,v,d,r in ((.028,.942,-.866,.171),(.957,1.002,-.743,.208),(.137,1.012,-.938,.09)):
        with place(*position(u,v,d),r,rx=pi/2,ry=.183):
            cog(haze('A55C29',.343),1,16,.081,.821)
            ring(haze('FFC35C',.401),0,0,.089,.9,.028)
            disc(haze('124458',.381),0,0,.065,.211,.09,n=12)
            disc(luminous('FCB349'),0,0,.147,.129,.048,n=12)

def render(sc,page,test,front=False):
    reset()
    lighting(sc,page)
    rng2.seed(1879*page+front)
    rng.seed(219*page+front)
    sc.camera.data.ortho_scale=H
    sc.camera.data.shift_y=0
    sc.camera.location=(0,-5,0)
    sc.camera.rotation_euler=(pi/2,0,0)
    sc.render.film_transparent=front
    sc.render.image_settings.color_mode='RGBA' if front else 'RGB'
    sc.render.image_settings.quality=95
    sc.view_settings.view_transform='Standard'
    sc.view_settings.exposure=0
    sc.cycles.max_bounces=2
    sc.cycles.diffuse_bounces=1
    sc.cycles.use_adaptive_sampling=True
    for name,power in [('Sun',.427),('Horizon',.511),('Lake',.243)]:
        bpy.data.lights[name].energy*=power
    if front:
        foreground()
    else:
        radiance(sc,page)
        solar(page)
        (spring if page==6 else metropolis)()
    finish()
    sc.render.resolution_x,sc.render.resolution_y=(390,844) if test else (1170,2532)
    dest=(CACHE if test else OUT)/('parallax' if front else 'sky')
    dest.mkdir(exist_ok=True)
    sc.render.filepath=str(dest/(NAMES[page]+'.webp'))
    bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--test',action='store_true')
    target=p.add_mutually_exclusive_group()
    target.add_argument('--front',action='store_true')
    target.add_argument('--sky',action='store_true')
    p.add_argument('pages',nargs='*',type=int)
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    sc=scene_setup(7 if args.test else 20)
    for idx in args.pages or NAMES:
        if not args.front:
            render(sc,idx,args.test)
        if idx==7 and not args.sky:
            render(sc,idx,args.test,True)
