"""Petalreach. The garden is a real floating reservoir cut through crystal basalt."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from stage import *
from bridge import deck
from random import Random

r=Random(81373)
u=r.uniform
choose=r.choice
rng.seed(24)
rng2.seed(501)
mini='mini' in sys.argv
water=-.92
petal=('FF4981','FF81A0','FF9AB4','FFD0CE')
moss=('47BE74','69CA67','91DA5B','008776')

def sky(dusk,bank=None):
    # Camera-facing physical cyclorama, shelves of clouds and distant garden islands.
    mat=material('!FFFFF4')
    tree=mat.node_tree
    bs=tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value=(0,0,0,1)
    co=tree.nodes.new('ShaderNodeTexCoord')
    xyz=tree.nodes.new('ShaderNodeSeparateXYZ')
    ramp=tree.nodes.new('ShaderNodeValToRGB')
    tree.links.new(co.outputs['Generated'],xyz.inputs[0])
    tree.links.new(xyz.outputs['Z'],ramp.inputs[0])
    stops=ramp.color_ramp.elements
    stops[0].color=rgb('FF967E')
    stops[1].color=rgb('31194F' if dusk else '4E8BDF')
    for pos,c in ((.17,'FFB59C'),(.36,'A77ACE'),(.67,'FFCEA1'),(.79,'FFE298'),(.91,'85DEFC')):
        stops.new(pos).color=rgb(({'FFB59C':'40397C','A77ACE':'415293','FFCEA1':'FA5287','FFE298':'FF954D','85DEFC':'6F306F'}.get(c,c)) if dusk else c)
    tree.links.new(ramp.outputs[0],bs.inputs['Emission Color'])
    a=point(0,-.35,13)
    with place(*a,rx=pi/2-P):
        box('!FFFFF4',0,0,0,10.2,6.9,.02,0)
    # Keep its light out of the scene, including the water.
    for obj in cast():
        obj.visible_diffuse=obj.visible_glossy=obj.visible_shadow=False
    discpos=point(1.21,2.32,10)
    with place(*discpos,rx=pi/2-P):
        disc('!FFF4AF',0,0,0,.52,.04,n=80)
        ring('!FFF6C6',0,0,.038,.594,.014,72)
    if bank: cast()
    for i in range(42):
        x=u(-5.2,5.2)
        v=choose((u(1.43,2.48),u(-3.84,-2.56)))
        for j in range(5):
            p=point(x+u(-.48,.48),v-u(0,.13),u(8,9.1))
            a=u(.093,.223)
            ball('FFE8C8' if v>0 else 'FFBED6',*p,a*2,a,a)
    if bank:
        # Retain the original bounce, reflections and seeded sequence for garden().
        for obj in cast(): obj.visible_camera=False
        import billows
        billows.install(dusk,bank)
    for x,v,k in ((-2.05,1.89,.52),(-.04,1.4,.32),(2.58,1.92,.44)):
        with place(*point(x,v,7.75),s=k):
            disc('6C69AE',0,0,-.879,.39,.85,1.09,7)
            disc('7DBDAC',0,0,-.06,1.095,.16,n=7)
            for i in range(3):
                fir(-.54+i*.54,0,.08,.41 if i!=1 else .69,'5B9AAB')
            for i in range(6):
                ball('EB80AD',u(-1,1),.03,.23,u(.17,.29))
            for xx in (-.31,-.19):
                rod('!7FFFFB',(xx,-.88,.07),(xx,-.93,-1.54),.057,.015)

def fir(x,y,z,k,col):
    with place(x,y,z,s=k):
        disc(BARK,0,0,0,.064,.5,n=7)
        for j in range(3):
            disc(col,0,0,.23+.27*j,.42-.065*j,.586,.021,7,.029)

def pagoda(x,y,z,k):
    with place(x,y,z,s=k,rz=-.21):
        for j,w in enumerate((.94,.75,.61)):
            z=j*.699
            box(LACQUER,0,0,z,1.36*w,1.34*w,.589,.048)
            for xx in (-.424,0,.424):
                box('!FFE093',xx*w,-.688*w,z+.122,.265*w,.087,.294,.012)
                box(WOODRED,xx*w,-.746*w,z+.129,.033,.043,.272)
            eaves('=653866',0,0,z+.51,w,.48)
        disc(GILT,0,0,2.373,.107,.47,.012,n=10)
        ball(BRASS,0,0,2.665,.073)

def sakura(x,y,z,k,hand):
    with place(x,y,z,s=k,rz=u(-.17,.16)):
        sweep(BARK,[(0,0,0),(-hand*.49,.06,.73),(.18*hand,.04,1.03),(-.24*hand,.02,1.59)],[.23,.214,.11,.05])
        for j,(dx,dz,radius) in enumerate([(.32,1.38,.51),(-.34,1.53,.616),(-.92,1.28,.428),(-.16,1.93,.635),(-.72,1.81,.46),(-1.22,1.57,.42)]):
            dx*=hand
            y=u(-.16,.17)
            sweep(BARK,[(-.16*hand,0,.56),(.07*hand,y,.81),(dx,y,dz-.51),(dx,y,dz)],[.107,.119,.086,.047])
            for m in range(7):
                a=m*tau/7
                rr=radius*(.66 if m else .854)
                xx=dx+.62*radius*cos(a)
                zz=dz+.389*radius*sin(a)
                ball(petal[0] if m>3 else petal[1],xx,y,zz,rr,rr*.85,rr*.82)
                ball(petal[1] if m>3 else petal[2],xx,y-.036,zz+rr*.233,rr*.977,rr*.78,rr*.699)
            for m in range(10):
                a=m*tau/10
                blossom(dx+.83*radius*cos(a),y-radius*.69,dz+.638*radius*sin(a)+.17,u(.081,.139),choose((BONE,*petal)),.99,a)
        for px,py,pz in ((-.922,-.06,.602),(-1.42,.01,.924),(.306,-.26,.652)):
            rod(BRASS,(px*hand,py,pz),(px*hand,py,1.513),.013)
            lantern(px*hand,py,pz,.147,'=FE2552')

def cluster(x,y,z,a):
    with place(x,y,z,s=a):
        for i in range(9):
            angle=i*tau/9+.4
            candy(choose(moss),(0,0,.008),(.36*cos(angle),.36*sin(angle),u(.076,.29)),.094,.043)
        for i,col in enumerate([BLUSH,BONE,'FF447D']):
            blossom(.171*cos(i*2.3),.17*sin(i*2.3),u(.178,.316),.149,col,.484,i*1.11)

def fall(x,y,a,b,k):
    d=a-b
    with place(x,y,a,s=k):
        for dx,radius,col in [(0,.24,'=00C4EE'),(-.165,.089,'=3DF6EE'),(.119,.095,'=81F4FC'),(-.096,.044,'!AEFFFF')]:
            sweep(col,[(dx,.19,0),(dx,-.29,.06),(dx,-.17,-.27),(dx,-.23,-d/k)],
                  [radius*.76,radius*1.3,radius*.844,radius*.68])
        for i in range(9):
            ball('CCFDFF',u(-.276,.276),u(-.47,0),-d/k+u(-.01,.11),u(.044,.153))
        if b> -2:
            for j in range(2):
                ring('82FDF3',0,-.182,-d/k+.026,.438+.167*j,.022)

def koi(x,y,k,angle):
    with place(x,y,water+.018,s=k,rz=angle):
        ball('FFEFCE',0,0,0,.42,.165,.047)
        ball('FF6338',.238,0,.013,.146,.15,.047)
        ball('FF7A38',-.086,0,.016,.108,.163,.048)
        for sign in (-1,1):
            candy('FFD166',(-.295,0,0),(-.659,.166*sign,.01),.069,.035)
            candy('FFAB54',(0,0,0),(-.137,.274*sign,.024),.076,.029)
            ball(INK,.31,sign*.103,.039,.022)

def garden():
    mat=material('=02BFB2')
    shader=mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value=.204
    shader.inputs['Coat Weight'].default_value=.33
    # Front cutaway lip. The inset channels pour past the suspended basalt teeth.
    shape=[(-4.9,-2.36),(-4.05,-3.12),(-2.48,-3.54),(2.48,-3.54),(4.05,-3.12),(4.9,-2.36),(4.9,2),(3.75,3.84),(1.84,4.32),(-1.84,4.32),(-3.75,3.84),(-4.9,2)]
    for c,z,h,scale in [(PLUM,-1.64,.47,.946),(WOODRED,-1.415,.234,.986),(LIP,-1.237,.09,.997),(GILT,-1.151,.047,1),('039B9F',-1.117,.136,1),('=02BFB2',-1.008,.088,.996)]:
        layers(c,[[(x*scale,y*scale,t) for x,y in shape] for t in (z,z+h)],.025)
    for a,b in zip(shape[:5],shape[1:6]):
        count=round((Vector(a)-Vector(b)).length/.37)
        for j in range(count):
            t=(j+.5)/count
            x,y=[(.962*(c+(d-c)*t)) for c,d in zip(a,b)]
            h=u(.42,.989)*(.8 if mini else 1)
            disc(choose(STONES),x,y,-1.33-h,.095,h,.248,6,.025,.23)
            if j%3==0:
                disc(BRASS,x,y,-1.38-h,.063,.081,.121,6)
                ball(GILT,x*1.039,y*1.049,-1.263,.07)
    for s in (-1,1):
        if mini:
            for dx,th,c,end in ((-.091,.107,'=23DDF4',-1.678),(.08,.088,'=30FCF3',-1.494)):
                xx=s*2.13+dx
                sweep(c,[(xx,-3.24,-.94),(xx,-3.95,-.88),(xx,-3.67,-1.353),(xx,-3.673,end)],[th,th*1.37,th,.042])
                ball(HALO,xx,-3.673,end-.141,.059,.059,.093)
        else:
            fall(s*2.13,-3.53,-.932,-2.422,.841)
        for j in range(34):
            x=s*u(.18,3.89)
            y=u(-3.,3.3)
            if -2.54<y<-.7 and -3.04<x<1.26: continue
            ball(choose(('34E8D2','92FFF2','6AF4EF')),x,y,water+.011,u(.052,.235),u(.012,.034),.008)
        # Dressed stone quay, vertical cedar piling, abutment and landing boards.
        for j in range(10):
            y=j*.5-2.108
            x=3.78-.343*cos(y)
            disc(choose(STONES),x*s,y,-.96,.492,.856,.458,7,.042,ratio=.84)
        box('~588E66',s*(4.15 if mini else 4.276),.16,-.935,1.39 if mini else 1.426,4.8,.821,.121)
        for j in range(2):
            for xx in (3.24,4.35):
                disc('6F2A35',s*xx,(-1)**j*.597,-1.01,.129,.884,n=9,edge=.013)
                disc(GOLD,s*xx,(-1)**j*.597,-.54,.141,.058,n=9)
        for y in (-.6,.57):
            box(BARK,3.951*s,y,-.317,1.926,.212,.182,.028)
        box(GILT,3.948*s,-.706,-.224,1.924,.044,.075,.014)
        for j in range(7):
            x=s*(3.14+j*.273)
            box(choose(('DA773A','EB9644','F3AA55')),x,0,-.171,.273,1.55,.171,.024)
            for y in (-.612,.619):
                disc(BRASS,x,y,-.012,.032,.019,n=8)
        for k in range(6):
            x=s*u(3.71,4.345 if mini else 4.648)
            y=choose((-1,1))*u(1.34,2.13)
            ball(choose(moss),x,y,-.127,.413,.343,.187)
            cluster(x,y,.032,u(.642,1.218))
        for j in range(5):
            x=s*u(3.49,4.15)
            y=u(-2.888,-1.137)
            ball(choose(STONES),x,y,-.689,.45,.414,.387,2,False)
            ball(choose(moss),x,y,-.407,.335,.32,.224)
            cluster(x,y,-.212,u(.76,1.08))
        sakura(s*(3.903 if mini else 4.538),1.761,-.057,.84 if mini else 1.266 if s<0 else 1.063,s)
        # A lantern tower and flowering brush just beyond either bridgehead.
        with place(s*4.411,-1.951,-.362,.934):
            disc('4E455C',0,0,-.21,.346,.491,.194,6,.013)
            disc(GILT,0,0,.242,.293,.097,n=6)
            disc(LACQUER,0,0,.333,.21,.424,n=6)
            disc('!FFF4AA',0,0,.371,.237,.326,n=6)
            for k in range(6):
                disc(BARK,.236*sin(k*tau/6),.236*cos(k*tau/6),.331,.026,.435,n=6)
            disc(PLUM,0,0,.728,.383,.29,.084,6,.022)
            ball(BRASS,0,0,1.055,.088)
    for j in range(19):
        x=-4.23+j*.473
        d=.136+abs(x)*.175+u(0,.25)
        disc(choose(STONES),x,3.648,-1.039,.452,d+.19,.431,7,.046)
        ball(choose(moss),x,3.648,d-.827,.465,.451,.223)
        if j%2 and abs(x)>1.17:
            fir(x,3.578,d-.756,u(.65,1.08),'20816F')
    for x in (-2.884,2.868):
        disc('5B405B',x,3.041,-.938,.972,1.02,.76,7,.044)
        disc('41D793',x,3.041,.056,.78,.121,n=7,edge=.039)
    pagoda(2.827,3.046,.154,.532 if mini else .621)
    sakura(-2.798,3.29,.13,.562 if mini else .759,-1)
    # A shallow lip feeds a broad ribbon, with finer currents peeling off.
    for x in (-.79,.77):
        disc('336168',x,3.446,-.952,.516,.772,.401,7,.039)
        ball('45BC83',x,3.386,-.182,.412,.435,.13)
        cluster(x,3.371,-.08,.675)
        ball('45617C',1.22*x,2.914,-.759,.355,.34,.362,2,False)
    box('=039FBC',0,3.382,-.429,1.335,1.436,.238,.092)
    for j in range(25):
        x=-.599+j*.05
        a=.037+.022*sin(j*.854)
        col=choose(('2BE3EB','=00D3EB','=43E6F8','83FFFF','07BCD9'))
        sweep(col,[(x,3.346,-.159),(x,2.413,-.115),(x*.75,3.047,-.546),(x*1.15,2.545,water)],
              [.086,.058,a+.017,.059])
    for i in range(21):
        ball('ADFBFF',u(-.73,.73),u(2.28,2.59),water+u(.027,.125),u(.043,.145))
    for j in range(2):
        with place(0,2.55,water+.016):
            tube('86F6FB',[(.9*(1+j*.157)*cos(a*pi/28),-(.418+.192*j)*sin(a*pi/28),0) for a in range(29)],.018)
    for x,y,sc in [(-2.632,2.046,.311),(2.65,1.914,.242),(-1.974,1.53,.193),(2.65,-2.626,.252),(-3,-2.785,.233),(1.45,2.525,.229)]:
        disc('248C54',x,y,water+.004,sc,.035,n=12)
        if sc>.21:
            blossom(x,y,water+.038,sc*.74,choose(BLOSSOMS),.308)
    koi(-1.664,2.42,.899,-.303)
    koi(1.868,-1.949,1.168,2.859)
    koi(1.287,-2.956,.73,2.866)
    for i in range(24):
        x=u(-3.34,3.34)
        y=choose((u(1.43,3.44),u(-3.26,-2.71)))
        with place(x,y,water+.024,rz=u(-2,2)):
            ball(choose(petal),0,0,0,.065,.027,.012)
    return cast()

def render():
    preview='quick' in sys.argv
    sc=studio(9 if preview else 36)
    dusk='dusk' in sys.argv
    choice=next((name for name in ('drift','sail') if name in sys.argv),'sunwash')
    if not mini:
        sky(dusk,choice)
        cast()
    garden()
    for x in (-3.,3.): pennon(x,POST_Y,0)
    posts=cast()
    for ob in posts: ob.visible_camera=False
    tag='dusk' if dusk else 'canal'
    if dusk:
        sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.229,.227,.71,1)
        sc.view_settings.exposure=-.945
        for name,power,c in [('Sun',2941,(1,.51,.42)),('Horizon',3096,(.54,.34,1)),('Lake',764,(.34,.61,1))]:
            light=bpy.data.lights[name]
            light.energy,light.color=power,c
        for x in (-4.411,4.411):
            for y,z in ((-1.98,.258),(1.38,1.152)):
                light=bpy.data.lights.new('Candle','POINT')
                light.color=(1,.32,.03)
                light.energy=48
                light.shadow_soft_size=.42
                ob=bpy.data.objects.new('Candle',light)
                ob.location=(x,y,z)
                sc.collection.objects.link(ob)
        for name in ('!FFF4AA','!FFE093','!FFD367'):
            lum(name,5)
        m=material('=FE2552').node_tree.nodes['Principled BSDF']
        m.inputs['Emission Color'].default_value=rgb('FF410B')
        m.inputs['Emission Strength'].default_value=1.77
    if 'plate' in sys.argv:
        assert not mini
        (WORK/'sky').mkdir(parents=True,exist_ok=True)
        frame(sc,10,6.8,78 if preview else 150,v=-.35)
        shot(sc,'sky/'+choice+'-'+tag+('-draft' if preview else ''))
        return
    if mini:
        if 'cpu' in sys.argv:
            sc.cycles.device='CPU'
            sc.cycles.denoising_use_gpu=False
        sc.cycles.samples=14
        frame(sc,10,6.8,60,v=-.27)
        for i in range(4):
            if i:
                with place(-3+2*(i-1)):
                    deck('lantern' if dusk else 'cedar')
                for obj in cast(): obj.visible_camera=False
            shot(sc,'mini-'+tag+str(i))
        return
    frame(sc,10,6.8,100 if preview else 150,v=-.35)
    shot(sc,tag+'-test' if preview else tag)
    if not preview:
        # These passes keep real shadows, ripples and specular reflections under
        # installed sections without a separately animated 3D world at runtime.
        frame(sc,7.,2.8,100,v=-.53)
        for i in range(3):
            with place(-3+2*i):
                deck('lantern' if dusk else 'cedar')
            for obj in cast(): obj.visible_camera=False
            shot(sc,tag+'-water'+str(i+1))
    for ob in sc.objects:
        if ob.type=='MESH':
            ob.visible_camera=ob in posts
    frame(sc,6.6,1.4,150,v=.046)
    if not dusk: shot(sc,'posts')
if __name__=='__main__': render()
