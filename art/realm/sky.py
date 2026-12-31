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
SUN = {3:(.746,.193,.077),4:(.781,.159,.073),5:(.713,.228,.087)}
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
            points.append((u-.5,2.38-(u-.5)**2,(.5-v)*H))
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
    mat.use_nodes=True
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
    for x,v,d,s in [(.023,.157,1.45,.293),(.197,.217,1.327,.176),(.44,.278,1.258,.166),
                    (.84,.252,1.344,.265),(.978,.19,1.02,.212)]:
        cloud(x,v,d,s,haze(far,.42))
    for x,v,d,s in [(-.03,.275,.721,.324),(.064,.301,.635,.304),(.937,.301,.676,.251),
                    (1.017,.283,.529,.273)]:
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
        disc(haze(color,.29),0,0,-1,.784,1,.129 if p==3 else .039,7,.005,a)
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
            if near:
                for j in range(7):
                    ball(haze('9A4860',.49),-j*.066,-.023,.075+j*.089,.061+j*.011,.081,.09)
        else:
            ball(haze(top,.23),0,0,-.179,.268,.206,.217)
            for j in range(5):
                t=j*pi/2.5
                ball(haze(top,.24),.203*cos(t),.202*sin(t),-.349,.193,.183,.167)

def terrain(p):
    for sign in (0,1):
        for j in range(4):
            u=(1-j*.084) if sign else j*.079
            mountain(u,.241+.019*j+rand(-.017,.011),1.111-j*.065,.178-j*.014,p,False)
        for j in range(3):
            u=(1-j*.069) if sign else j*.073
            mountain(u,.195+.043*j+.032*sign,.829-.036*j,.24-.053*j,p,True)
        for j in range(4):
            u=1.018-j*.084 if sign else -.019+j*.091
            mountain(u,.789+.061*j+.05*sign,-.123-j*.127,.529-.068*j,p,True)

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
    for x,v,s in ((.053,.39,.169),(.929,.473,.137),(.117,.68,.079),(.89,.723,.113)):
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
