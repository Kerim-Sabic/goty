"""Render a 390:844 world behind the board. Sky radiance + three-dimensional scenery."""
import sys
from pathlib import Path
from math import exp
sys.path.insert(0,str(Path(__file__).resolve().parent))
from season import *

H = 844/390
SKY = {
    3:[(0,'3D2259'),(.10,'A23B64'),(.211,'FF8240'),(.302,'FFB662'),(.41,'D98B8A'),
       (.69,'9F6594'),(.869,'643F7C'),(1,'3D2661')],
    4:[(0,'050E32'),(.13,'0C1D59'),(.267,'14518D'),(.387,'1D76A6'),(.498,'225D9A'),
       (.714,'243F88'),(.893,'171E56'),(1,'110F37')],
    5:[(0,'165A96'),(.09,'219AC5'),(.182,'81D5D5'),(.273,'FFD088'),(.327,'FFE4AE'),
       (.42,'72C3C7'),(.628,'39A6B6'),(.827,'0D839B'),(1,'184575')]
}
SUN = {3:(.746,.193,.077),4:(.737,.162,.069),5:(.28,.187,.082)}
def mix(a,b,w):
    w=max(0,min(1,w))
    return tuple(x+(y-x)*w for x,y in zip(a,b))

def background(sc,page):
    # A continuous emissive sky sampled onto a curved distant mesh.
    # Colors interpolate in linear light. The aurora and solar scattering
    # use the same coordinates as the near mesh silhouettes.
    stops=[(t,rgb(c)[:3]) for t,c in SKY[page]]
    x0,y0,r = SUN[page]
    halo = rgb(('FF8838','5598EE','FFCD60')[page-3])[:3]
    points,faces,colors=[],[],[]
    width,height=194,367
    if page==4:
        width=394
    for j in range(height+1):
        v = j/height
        for index,(s0,c0) in enumerate(stops[:-1]):
            s1,c1 = stops[index+1]
            if s0<=v<=s1:
                t=(v-s0)/(s1-s0)
                base=mix(c0,c1,t*t*(3-2*t))
                break
        for i in range(width+1):
            u=i/width
            radius = sqrt((u-x0)**2+((v-y0)*H)**2)
            amount = .85*exp(-radius*5.7)+1.35*exp(-radius*16)
            if page==4:
                amount *= .42
            b = [val+amount*value for val,value in zip(base,halo)]
            # A pair of folded curtains with longitudinal filaments and a sharp lower edge.
            if page==4 and v<.42:
                for n in range(2):
                    x=u+v*.13
                    path = .146+.068*n+.049*sin(x*6.21+n*.62)+.015*sin(x*18+n*.58)+.003*sin(x*43)
                    path -= .056*x
                    d=(path-v)*H
                    intensity = exp(-abs(d)*(17 if d>0 else 121))
                    intensity += .48*exp(-abs(d-.068)*(11 if d>.068 else 18))
                    intensity *= (.73+.15*sin(73*x+12*sin(5*x))+.09*sin(337*x)+.03*sin(516*x))*(.81-.4*n)
                    c=mix((.006,.89,.448),(.181,.068,.722),d*5.6+n*.25)
                    b=[a+value*intensity for a,value in zip(b,c)]
            elif page in (3,5) and v<.376:
                a=atan2((v-y0)*H,u-x0)
                shaft=(.54+.28*cos(22*a+.8*sin(11*a))+.19*cos(34*a))**3
                glow=shaft*.109*exp(-radius*3.73)
                b=[val+glow*c for val,c in zip(b,halo)]
            vignette = 1-.36*((u-.5)*2)**4*(.53+.47*sin(pi*v))
            points.append(((u-.5)*1.007,2.38-(u-.5)**2,(.5-v)*H*1.007))
            colors.extend([value*vignette for value in b]+[1])
            if j and i:
                a=len(points)-1
                faces.append((a-width-2,a-1,a,a-width-1))
    mesh=bpy.data.meshes.new('Scattered sky')
    mesh.from_pydata(points,[],faces)
    color=mesh.color_attributes.new(name='radiance',domain='POINT',type='FLOAT_COLOR')
    color.data.foreach_set('color',colors)
    obj=bpy.data.objects.new('Distant sky',mesh)
    sc.collection.objects.link(obj)
    obj.visible_diffuse=obj.visible_glossy=obj.visible_shadow=False
    mat=bpy.data.materials.new('Sky radiance')
    # Blender 5.2 creates a node tree with the material.
    nt=mat.node_tree
    attr=nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='radiance'
    bright=nt.nodes.new('ShaderNodeEmission')
    nt.links.new(attr.outputs[0],bright.inputs[0])
    nt.links.new(bright.outputs[0],nt.nodes['Material Output'].inputs[0])
    obj.data.materials.append(mat)

def luminous(col,strength=1):
    name=f'Radiant{strength}'+col
    if name not in materials:
        m=material(name)
        nt=m.node_tree
        eb=nt.nodes.new('ShaderNodeEmission')
        eb.inputs[0].default_value=rgb(col)
        eb.inputs[1].default_value=strength
        nt.links.new(eb.outputs[0],nt.nodes['Material Output'].inputs[0])
    return name

def position(x,v,depth):
    return (x-.5,depth,(.5-v)*H)

def orbs(p):
    x,v,r=SUN[p]
    tint=('FFF9CE','AAE9FF','FFFCDE')[p-3]
    with place(*position(x,v,1.78),rx=pi/2):
        disc(luminous(tint,1.8),0,0,0,r,.002,n=100,edge=0)
        if p==4:
            for _ in range(18):
                a=rand(0,tau)
                t=rand(.018,.055)
                disc(luminous('C5EDFF',1.075),t*cos(a),t*sin(a),.0022,rand(.003,.012),.001,n=18,edge=0)
            with place(rx=.891,ry=.81):
                ring(luminous('BDEBFF'),0,0,0,r*1.55,.0017,84)
        if p==3:
            ring(luminous('FFDC7A',1.17),0,0,0,r*1.29,.0014,96)
    for j in range(188 if p==4 else 51):
        u,t=rand(.001,.997),rand(.005,.271)
        if ((u-x)**2+((t-v)*H)**2)**.5<r+.009:
            continue
        col=pick(('4DA8F1','FFE7AD','E5FFFF')) if p==4 else pick(('FFFCDE','FFDD97'))
        with place(*position(u,t,1.631)):
            if j%16==0:
                star(luminous(col,1.37),0,0,0,rand(.004,.009))
            else:
                ball(luminous(col,1.17),0,0,0,rand(.0005,.00195),detail=1)

def haze(col,amount):
    name=f'Veil{amount}'+col
    if name not in materials:
        bs=material(name).node_tree.nodes['Principled BSDF']
        bs.inputs['Emission Color'].default_value=rgb(col)
        bs.inputs['Emission Strength'].default_value=amount
        bs.inputs['Roughness'].default_value=.96
        bs.inputs['Specular IOR Level'].default_value=.06
    return name

def cloud(x,v,depth,s,color):
    with place(*position(x,v,depth),s):
        ball(color,0,0,-.056,.526,.188,.094,3)
        for j in range(7):
            a=j/6
            px=-.389+a*.773
            r=.108+.131*sin(pi*a)*rand(.561,1.14)
            ball(color,px,rand(-.092,.028),.009+rand(-.042,.051),r*1.05,r,r*rand(.64,1.02),3)
        for j in range(5):
            ball(color,rand(-.388,.388),-.145,rand(-.112,-.016),rand(.048,.113),.086,.071)

def clouds(p):
    far,near,under = (('FFA273','EB7D7B','6A3970'),('346497','29689E','1F3573'),('FFDBA1','FFEEE1','28769E'))[p-3]
    offsets = [(0,.149,.273),(.201,.249,.149),(.382,.286,.098),
               (.88,.265,.333),(.994,.176,.276)]
    for index,(x,v,s) in enumerate(offsets):
        d=1.54-index*.087
        if p==5:
            x,v=1-x,v-.023
        if p==4:
            v+=.029
        cloud(x,v,d,s,haze(far,.42))
    for x,v,d,s in [(-.029,.305,.471,.409),(.141,.341,.399,.216),(.892,.32,.381,.295),
                    (1.03,.278,.379,.315)]:
        cloud(x,v,d,s,haze(near,.24))
    for x,v,d,s in [(-.072,.469,.362,.298),(1.052,.627,.417,.281),(.043,.779,.55,.297),
                    (.964,.839,.422,.443),(.171,.943,-.317,.464),(-.106,.896,-.611,.491),
                    (.913,.97,-.736,.464)]:
        cloud(x,v,d,s,haze(under,.32))

def mountain(x,v,depth,h,p,near):
    color,top = (('703051','AD4352'),('1D3E84','9CECF8'),('317598','65B89B'))[p-3]
    if not near:
        color,top = (('CA6069','F48250'),('3477B1','87CEEE'),('6797AA','8CC3C2'))[p-3]
    with place(*position(x,v,depth),h):
        a=rand(0,1)
        radii=[(.013,.084),(-.261,.281),(-.718,.573),(-.93,.315),(-1.261,.061)]
        if p==3:
            radii[0]=(.012,.154)
        layers(haze(color,.236),[[(r*cos(tau*i/9+a),r*sin(tau*i/9+a),z) for i in range(9)]
                                  for z,r in reversed(radii)],.004)
        for i in range(8):
            u=a+i*pi/4
            z=rand(-1.163,-.971)
            disc(haze(color,.249),.399*cos(u),.399*sin(u),z,.025,-.664-z,.147,6)
        if p==5 and near and h<.3:
            for i in (-1,1):
                tube(haze('65F2F7',.375),[(i*.33,-.357,-.677),(i*.348,-.536,-.738),
                     (i*.352,-.556,-.978),(i*.375,-.607,-1.583)],(.061,.044,.034,.011))
        if p==4:
            disc(haze(top,.21),0,0,-.376,.341,.408,.017,7,.006,a)
            for i in range(5):
                t=i*tau/7+a
                rod(haze(top,.22),(.297*cos(t),.297*sin(t),-.344),(.397*cos(t),.397*sin(t),-.506),.049,.004)
        elif p==3:
            disc(luminous('FF8C46',1.248),0,0,-.018,.149,.033,.132,7,.004,a)
            for i in range(4):
                t=pi+i*pi/4
                rod(luminous('FF6E39'),(.131*cos(t),.131*sin(t),.005),(.438*cos(t),.438*sin(t),-.426),.023,.005)
            if near and h<.30:
                for j in range(8):
                    t=j/8
                    px=-.414*t*t+.034*sin(j*1.21)
                    ball(haze('A14652',.327),px,rand(-.03,.018),.071+t*.491,.066+t*.107,.078,.079+t*.041)
                    if j>2:
                        ball(haze('BA5460',.339),px-.127,.008,.091+t*.513,.054+t*.085,.082,.098)
                for j in range(27):
                    ball(luminous('FFA544',1.375),rand(-.35,.33),-.227,rand(.019,.562),rand(.004,.014))
            if near and h>.3:
                for j in range(11):
                    ball(luminous('FF9A42',1.63),rand(-.311,.311),-.297,rand(.014,.481),rand(.003,.012))
        else:
            ball(haze(top,.23),0,0,-.179,.268,.206,.217)
            for j in range(5):
                t=j*pi/2.5
                ball(haze(top,.24),.203*cos(t),.202*sin(t),-.349,.193,.183,.167)

def terrain(p):
    for sign in (0,1):
        for j in range(3):
            u=(1-j*.093) if sign else j*.099
            mountain(u,.256+.016*j+rand(-.028,.004),1.132-j*.071,.146-j*.024,p,False)
        for j in range(2):
            u=(1-j*.097) if sign else j*.091
            v=.201+.057*j+.035*sign
            if p==4:
                v+=.027*cos((1+sign+j)*pi)
            if p==5:
                v-=.016*sign
            mountain(u,v,.863-.156*j,.229-.092*j,p,True)
        for j in range(3):
            u=1.03-j*.087 if sign else -.018+j*.083
            mountain(u,.797+.066*j+.046*sign,-.123-j*.127,.562-.089*j,p,True)
    if p==5:
        # Eroded tide arches and columns at the far edge of the lagoon.
        with place(*position(.899,.265,.426),.192):
            for j in range(4):
                x=-.623+.373*j
                disc(haze('ECB783',.402),x,0,-.448,.074,.739,n=9)
                disc(haze('FFE6A4',.424),x,0,.229,.099,.054,n=8)
                disc(haze('DB986C',.394),x,0,-.347,.116,.066,n=8)
            box(haze('D38566',.377),-.051,0,.273,1.34,.19,.141,.017)
            box(haze('FFE7AD',.382),-.051,0,.383,1.411,.203,.064,.013)
            ball(haze('138D7E',.36),-.176,0,.441,.406,.162,.091)
            palm(-.271,0,.728)
            palm(.109,0,.506)
        for j in range(8):
            x=.359+j*.038
            v=.222+.016*sin(j*.654)-j*.003
            with place(*position(x,v,.56),rand(.008,.016),rz=rand(-.62,.62)):
                for sign in (-1,1):
                    sweep('524456',[(0,0,0),(sign*.333,0,.637),(sign*.743,0,.481),(sign,0,.323)],
                          [.08,.109,.057,.004])
    if p==3:
        # A descending chain glints between the two nearest outcrops.
        for j in range(27):
            t=j/26
            with place(*position(.004+.172*t,.84+.103*t+.025*sin(t*pi),-.781),
                       .011,rx=pi/2,ry=.943*(j%2)):
                ring(COPPER,0,0,0,.941,.214,12)
    if p==4:
        for side in (-1,1):
            for j in range(4):
                x=.5+side*(.488-.063*j)
                with place(*position(x,.888+j*.05,-.684),s=rand(.156,.344),ry=-side*.51):
                    gem(haze('365EB3',.231),0,0,0,.851)
                    gem(haze('35A8BA',.21),.317,-.136,.008,.517,.305)

def floating(x,v,d,s,p):
    # Hanging cliff silhouettes carry distant villages at the page margins.
    with place(*position(x,v,d),s,rz=.147):
        color,top,hue = (('56244B','A34151','EC6B3A'),
                         ('192E6C','4F98D3','9AC9FA'),
                         ('11587A','479F89','BEE7A2'))[p-3]
        disc(haze(color,.22),0,0,-.553,.168,.567,.598,7,.023)
        disc(haze(top,.19),0,0,-.023,.609,.068,.574,7,.009)
        for i in range(7):
            t=i*tau/7
            z=rand(.16,.509)
            disc(haze(color,.22),.404*cos(t),.426*sin(t),-z,.03,z,.208,5)
        for j in range(5):
            px=rand(-.4,.393)
            h=rand(.061,.312)
            disc(haze(top,.29),px,0,.033,.053,h,n=6)
            disc(haze(hue,.33),px,0,h+.033,.086,.121,.012,n=7)
            ball(luminous('FFCB67'),px,-.052,h*.78,.016)
        if p==5:
            for x in (-.325,.29):
                palm(x,.04,.471)
        for i in range(4):
            ball(haze(color,.22),rand(-.256,.251),0,rand(-.868,-.61),rand(.026,.051),detail=1,smooth=False)

def atmosphere(sc,p):
    reset()
    illuminate(sc,p)
    rng2.seed(p*3991)
    rng.seed(p*721)
    sc.camera.data.ortho_scale=H
    sc.camera.data.shift_y=0
    sc.camera.location=(0,-5,0)
    sc.camera.rotation_euler=(pi/2,0,0)
    sc.render.film_transparent=False
    sc.render.image_settings.color_mode='RGB'
    sc.render.image_settings.quality=95
    sc.view_settings.view_transform='Standard'
    sc.view_settings.exposure=0
    sc.cycles.max_bounces=2
    sc.cycles.diffuse_bounces=1
    sc.cycles.use_denoising=True
    sc.cycles.use_adaptive_sampling=True
    for name,power in [('Sun',.37),('Horizon',.48),('Lake',.2)]:
        bpy.data.lights[name].energy *= power
    background(sc,p)
    orbs(p)
    clouds(p)
    terrain(p)
    for x,v,s in ((.058,.414,.158),(.929,.493,.123),(.096,.695,.101),(.91,.728,.132)):
        floating(x,v,-.48,s,p)
    spark=('FFD986','C4F5FF','F4FFE0')[p-3]
    for j in range(84):
        x = rand(.012,.113)
        if j%2:
            x=1-x
        z=rand(.329,.963)
        ball(luminous(spark,rand(.75,1.01)),*position(x,z,-.911),rand(.0007,.0028),detail=1)
    finish()

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--test',action='store_true')
    p.add_argument('pages',nargs='*',type=int)
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    sc=scene_setup(6 if args.test else 18)
    for n in args.pages or [3,4,5]:
        atmosphere(sc,n)
        sc.render.resolution_x,sc.render.resolution_y=(390,844) if args.test else (1170,2532)
        dest=(CACHE if args.test else OUT)/'sky'
        dest.mkdir(exist_ok=True)
        sc.render.filepath=str(dest/(WORLDS[n-3]+'.webp'))
        bpy.ops.render.render(write_still=True)
