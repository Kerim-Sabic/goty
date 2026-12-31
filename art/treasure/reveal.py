"""The Crown Workshop. Original rigid-body chest rig for Blender Cycles.

Run build.py for a complete bake or a 325px pose study. Uses the same
materials and geometry primitives as the Witlands workshop props.
"""
import json
import sys
from math import cos, sin, pi, tau, radians, exp
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector as V, Matrix as M

HERE = Path(__file__).resolve().parent
CACHE = HERE / '.cache'
CACHE.mkdir(exist_ok=True)
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent/'games'))
from bench import (scene, batches, mount, mesh, paint, linear, turn, rings, cut, block,
                   mint, disk, shaft, lathe, orb, rim, wire, star, lamp, gold,
                   edge, brass, copper, patina, rose, walnut, black, ALL)

scene.name = 'The Crown Workshop'
FACE = turn((pi/2,0,0))
SIDE = turn((pi/2,0,pi/2))
AXLE = turn((0,pi/2,0))
HINGE = V((0,1.348,2.033))
PIN = V((0,-1.584,1.563))
T = M.Translation
blue = paint('Royal enamel','1b20b3',.19,.29,(11,.002,'5146fa',ALL),.44)
night = paint('Midnight blue','112053',.41,.302,gloss=.34)
azure = paint('Palace blue','006aca',.21,.285,gloss=.25)
red = paint('Pomegranate','df0827',.25,.237,gloss=.48)
cherry = paint('Ruby flash','ff3d69',.21,.202,gloss=.48)
aqua = paint('Turquoise','0ed1cd',.23,.246,gloss=.48)
aqua_light = paint('Cyan flash','6df3f6',.23,.201,gloss=.48)
oak = paint('Honey wood','862211',.03,.37,(4.2,.006,'dd5c1f',(.182,5,6)),.23)
lining = paint('Sunset lining','690928',.02,.8,(63,.009,'bc1338',ALL),velvet=True)
cloth = paint('Parade carpet','1c2058',.041,.79,(45,.007,'4751ac',ALL),velvet=True)


def emission(name,color,power):
    mat=paint(name,color,0,.37)
    bs=mat.node_tree.nodes['Principled BSDF']
    bs.inputs['Emission Color'].default_value=linear(color)
    bs.inputs['Emission Strength'].default_value=power
    return mat,bs.inputs['Emission Strength']


lampglass,light_level=emission('Liquid honey','ffbb0e',0)
spark,_=emission('Pollen','ffae18',4.1)
glint,_=emission('Window glint','fff397',2.36)


def group(name):
    # Each mounted batch is one rigid part in the hierarchy.
    before=set(scene.objects)
    mount()
    batches.clear()
    members=[ob for ob in scene.objects if ob not in before]
    for ob in members:
        ob.name=name
    return members


def pose(members,matrix):
    for ob in members:
        ob.matrix_world=matrix


def jewel(p,rad,frame=FACE,hot=False,stretch=1):
    # Table, crown facets and gold bezel. Alternate facets catch the light.
    p=V(p)
    stone,flash=(red,cherry) if hot else (aqua,aqua_light)
    def loop(r,z):
        return [p+frame@V((r*cos(a*pi/4)*rad,stretch*r*sin(a*pi/4)*rad,z*rad))
                for a in range(8)]
    rings([loop(1.18,-.132),loop(1.18,.132)],brass,.016)
    rings([loop(1.115,.07),loop(1.098,.269)],edge,.01)
    low,top=loop(.911,.269),loop(.49,.664)
    for j in range(8):
        cut_color=flash if j in (1,2,3) else stone
        mesh([low[j-1],low[j],top[j],top[j-1]],[(0,1,2,3)],cut_color)
    mesh(top,[tuple(range(8))],stone)


def stud(p,r=.052):
    orb(p,r,edge,n=12)


def foil(p,r,mat=gold,q=FACE):
    cut(p,[(cos(i*pi/4)*j*r,sin(i*pi/4)*j*r) for i,j in enumerate([1,.52]*4)],.041,mat,.009,q)


def plinth():
    # The stand stays fixed through the latch kick, lid swing and landing.
    for z,r,h,m in [(.076,2.938,.141,night),(.134,3.032,.101,brass),
                    (.212,3.024,.136,blue),(.295,3.061,.099,gold),
                    (.323,2.95,.081,cloth)]:
        disk((0,0,z),r,h,m,.031,n=144)
    rim((0,0,.347),2.87,.026,edge,n=144)
    rim((0,0,.35),2.71,.012,brass,n=144)
    for i in range(64):
        a=i*tau/64
        if i%4==0:
            star((2.798*cos(a),2.798*sin(a),.371),.084,gold,.026)
        else:
            orb((2.798*cos(a),2.798*sin(a),.36),.019,brass,n=8)
    return group('Enamel stand')


def frame(z,w,h,thick,border,mat,b=.029):
    # Chamfered rails leave a physically empty centre.
    for i in range(4):
        u,v=(w/2,h/2) if i%2==0 else (h/2,w/2)
        cut((0,0,z),[(-u+border,v-border),(u-border,v-border),(u,v),(-u,v)],
            thick,mat,b,i*pi/2)


def box():
    for x in (-1.857,1.857):
        for y in (-.951,.951):
            mint((x,y,.496),.565,.498,.258,.136,brass,.05)
            mint((x,y,.563),.574,.501,.131,.135,gold,.033)
    mint((0,0,.728),4.656,2.58,.354,.125,patina,.059)
    mint((0,0,.685),4.792,2.689,.162,.16,brass,.044)
    mint((0,0,.774),4.789,2.681,.083,.161,edge,.023)
    mint((0,0,.858),4.684,2.62,.128,.148,night,.032)
    # Walnut staves with a visibly deep, velvet-lined inner well.
    for side in (-1,1):
        for j in range(3):
            block((0,side*1.188,1.055+j*.317),(4.52,.174,.324),
                  oak if j%2==0 else rose,.029)
            block((side*2.204,0,1.055+j*.317),(.155,2.465,.324),rose,.031)
        block((0,side*1.081,1.32),(4.282,.082,1.056),lining,.021)
        block((side*2.114,0,1.32),(.084,2.14,1.056),lining,.021)
        # The straps line up across the two castings.
        for x,w in [(side*2.216,.239),(side*1.603,.413)]:
            mint((x,0,1.362),w,2.677,1.063,.085,brass,.034)
            if w>.3:
                block((x,-1.354,1.36),(.256,.087,1.032),blue,.024)
                for z in (1.013,1.727):
                    stud((x,-1.406,z),.048)
                jewel((x,-1.412,1.37),.116,hot=False,stretch=1.34)
            for z in (1.042,1.696):
                stud((side*2.347,-1.14,z),.061)
        # Face fillets, winged enamel insets and diamond bosses.
        for z in (.929,1.779):
            block((side*.884,-1.283,z),(.975,.075,.059),gold,.018)
        for sign in (-1,1):
            pts=[(side*(.348+.97*t),-1.337,1.338+sign*(.057+.253*t*t))
                 for t in (k/12 for k in range(13))]
            wire(pts,.028,brass)
        foil((side*1.085,-1.328,1.343),.147,edge)
        # Deep blue end cheeks and hanging gilt carry handles.
        mint((side*2.306,0,1.337),2.099,.852,.113,.134,night,.035,SIDE)
        mint((side*2.368,0,1.337),1.976,.76,.072,.121,blue,.022,SIDE)
        for sign in (-1,1):
            disk((side*2.43,sign*.536,1.489),.162,.136,brass,.035,AXLE,n=32)
            stud((side*2.528,sign*.536,1.489),.089)
        handle=[(side*(2.481+.046*sin(t)),.529*cos(t),1.453-.379*sin(t))
                for t in (pi*i/32 for i in range(33))]
        wire(handle,.074,gold)
        jewel((side*2.411,0,1.536),.149,SIDE if side>0 else turn((pi/2,0,-pi/2)),True)
    frame(1.841,4.729,2.642,.149,.311,blue)
    frame(1.943,4.804,2.688,.122,.32,gold)
    frame(1.997,4.522,2.409,.059,.183,edge,.012)
    frame(1.813,4.22,2.164,.235,.087,brass,.019)
    mint((0,0,1.69),4.038,1.985,.087,.093,lampglass,.026)
    # Hinge leaves and the pivot bearing stay on the body.
    for x in (-1.603,1.603):
        for sign in (-1,1):
            disk((x+sign*.202,1.348,2.033),.121,.156,gold,.023,AXLE)
    mint((0,-1.358,1.39),1.099,.927,.207,.234,brass,.047,FACE)
    mint((0,-1.46,1.39),.976,.802,.112,.193,night,.032,FACE)
    disk((0,-1.499,1.567),.439,.163,gold,.031,FACE)
    for sign in (-1,1):
        stud((sign*.39,-1.528,1.122))
    return group('Carcass')


def hasp():
    # The plate and top hook spring clear of the lid on a real pin.
    shape=[(-.261,-.098),(.261,-.098),(.259,.497),(.348,.638),(.231,.824),
           (-.231,.824),(-.348,.638),(-.259,.497)]
    cut(PIN,shape,.168,gold,.039,FACE)
    mint(PIN+V((0,-.091,.524)),.395,.431,.088,.077,blue,.026,FACE)
    jewel(PIN+V((0,-.157,.577)),.142,stretch=1.08)
    block(PIN+V((0,.084,.811)),(.465,.332,.107),edge,.024)
    back=turn((-pi/2,0,0))
    mint(PIN+V((0,.088,.537)),.377,.396,.039,.073,night,.014,back)
    foil(PIN+V((0,.126,.542)),.142,gold,back)
    return group('Spring latch')


def key():
    disk(PIN+V((0,-.096,0)),.392,.221,brass,.055,FACE)
    disk(PIN+V((0,-.205,0)),.348,.092,edge,.026,FACE)
    disk(PIN+V((0,-.243,0)),.291,.069,gold,.019,FACE)
    # A single turned keyhole, readable even at game thumbnail scale.
    points=[(.115,-.194),(.065,-.021)]+[(.139*cos(t),.076+.139*sin(t))
            for t in [-1.052+i*(pi+2.104)/32 for i in range(33)]]+[(-.065,-.021),(-.115,-.194)]
    cut(PIN+V((0,-.288,0)),points,.054,black,.012,FACE)
    return group('Barrel')


def crown():
    # Raised three-point crest, echoing the crown in Witlands' inventory.
    q=turn((1.018,0,0))
    root=V((0,-1.533,2.416))
    def at(x,y,h):
        return root+q@V((x,y,h))
    shape=[(-.841,.087),(.841,.087),(1.026,.966),(.465,.573),(0,1.284),
           (-.465,.573),(-1.026,.966)]
    cut(at(0,0,-.053),shape,.274,brass,.063,q)
    cut(at(0,.033,.089),[(.929*x,.923*y) for x,y in shape],.153,gold,.042,q)
    for x,y in ((-.991,.923),(0,1.263),(.991,.923)):
        orb(at(x,y,.033),.104,edge)
    mint(at(0,.099,.129),1.877,.253,.141,.08,patina,.033,q)
    mint(at(0,.11,.196),1.829,.193,.127,.064,gold,.031,q)
    for sign in (-1,1):
        for j in range(3):
            stud(at(sign*(.33+.198*j),.11,.264),.041)
        foil(at(.641*sign,.465,.182),.139,edge,q)
    cut(at(0,.545,.152),[(0,-.477),(.425,0),(0,.46),(-.425,0)],.119,night,.028,q)
    jewel(at(0,.54,.236),.287,q,True,1.125)


def lid():
    def arch(x,w,r,h,mat,b=.031,band=0):
        def arc(offset):
            return [((r-offset)*cos(t),2.34+(h-offset)*sin(t))
                    for t in (pi*i/48 for i in range(49))]
        outline=arc(0)
        if band:
            outline+=arc(band)[::-1]
        cut((x,0,0),outline,w,mat,b,SIDE)
    # Panelled barrel lid. Seven carved staves follow the elliptical vault.
    frame(2.198,4.695,2.597,.337,.199,patina,.042)
    arch(0,4.627,1.292,1.022,walnut,.044)
    def arcpt(t,lift=0):
        return ((1.294+lift)*cos(t),2.331+(1.042+lift)*sin(t))
    for j in range(7):
        ts=[(j+.009+.982*k/10)*pi/7 for k in range(11)]
        shape=[arcpt(t,.04) for t in ts]+[arcpt(t,-.064) for t in ts[::-1]]
        cut((0,0,0),shape,4.573,oak if j%2==0 else rose,.023,SIDE)
    for z,h,col in [(2.114,.121,brass),(2.238,.164,blue),(2.354,.088,edge)]:
        frame(z,4.777,2.687,h,.172,col,.026)
    for sign in (-1,1):
        # Fitted royal blue and gold straps with raised settings.
        x=sign*1.603
        arch(x,.423,1.409,1.144,gold,.028,.153)
        arch(x,.261,1.442,1.181,blue,.018,.092)
        arch(sign*2.235,.281,1.391,1.141,brass,.032,.157)
        arch(sign*2.343,.097,1.401,1.158,edge,.024,.154)
        for j in range(9):
            t=pi*(j+.462)/9
            stud((x,1.436*cos(t),2.342+1.173*sin(t)),.053)
        for j in range(7):
            t=pi*(j+.481)/7
            stud((sign*2.216,1.39*cos(t),2.339+1.141*sin(t)),.045)
        for pos in (x,sign*2.232):
            block((pos,-1.356,2.224),(.242,.062,.212),gold,.015)
            stud((pos,-1.415,2.218),.047)
        # Side enamel rosette surrounds a turquoise gemstone.
        arch(2.336*sign,.087,1.2,.932,blue,.032)
        arch(2.39*sign,.068,1.086,.832,gold,.017,.058)
        q=SIDE if sign>0 else turn((pi/2,0,-pi/2))
        jewel((2.403*sign,0,2.782),.193,q,False,1.125)
        for side in (-1,1):
            foil((2.404*sign,.523*side,2.656),.115,edge,q)
        disk((sign*1.603,1.348,2.033),.121,.231,copper,.015,AXLE)
    # Interior of the raised lid, set back behind the closure lip.
    frame(2.081,4.611,2.614,.111,.133,edge,.017)
    mint((0,0,2.276),4.376,2.377,.098,.118,night,.032)
    frame(2.089,4.366,2.362,.109,.166,night,.021)
    frame(2.082,4.182,2.194,.098,.06,gold,.014)
    # A single sheet of softly indented velvet. The actual geometry follows
    # both seams through each button instead of floating above a flat insert.
    pts,faces=[],[]
    nx,ny=180,96
    for j in range(ny+1):
        y=2.144*(j/ny-.5)
        for i in range(nx+1):
            x=4.12*(i/nx-.5)
            u=abs(sin(pi*(x/1.136+y/.967)))
            v=abs(sin(pi*(x/1.136-y/.967)))
            z=2.125-.117*(u*v)**.39+.05*exp(-6*(u*u+v*v))
            pts.append((x,y,z))
            if i*j:
                k=j*(nx+1)+i
                faces.append((k,k-1,k-nx-2,k-nx-1))
    mesh(pts,faces,lining,smooth=True)
    for i in range(-3,4):
        for j in range(-2,3):
            if (i+j)%2==0:
                x,y=.568*i,.4835*j
                disk((x,y,2.125),.061,.089,brass,.014,n=20)
                orb((x,y,2.07),(.057,.057,.044),edge,n=16)
    for side in (-1,1):
        for top in (-1,1):
            x,y=side*2.064,top*1.034
            outline=[(0,0),(-.372*side,0),(-.264*side,-.098*top),
                     (-.123*side,-.126*top),(-.091*side,-.257*top),(0,-.35*top)]
            cut((x,y,2.003),outline,.067,gold,.012)
            foil((x-.072*side,y-.066*top,1.966),.069,night,turn((pi,0,0)))
    crown()
    return group('Vaulted lid')


def light_source():
    data=bpy.data.lights.new('Warm well','AREA')
    obj=bpy.data.objects.new('Warm well',data)
    scene.collection.objects.link(obj)
    obj.location=(0,-.123,1.848)
    obj.rotation_euler=(pi,0,0)
    data.shape='RECTANGLE'
    data.size=3.37
    data.size_y=1.36
    data.color=(1,.532,.082)
    return data


def pollen():
    rand=Random(6228)
    specs=[]
    for j in range(38):
        side=(-1)**j
        x=side*rand.uniform(.216,1.898)
        y=rand.uniform(-.82,.185)
        t=rand.uniform(9.5,16.4)
        duration=rand.uniform(9.8,17.92)
        r=rand.uniform(.023,.058)
        flare=j%4==1 or j%7==0
        if flare:
            foil((0,0,0),r*2.641,glint,turn((1.17,0,.353)))
        else:
            orb((0,0,0),r,spark,n=10)
        specs.append((group('Drifting fleck'),x,y,t,duration,side*rand.uniform(.34,.758),
                      rand.uniform(1.898,3.373),j*.611))
    return specs



# Per-frame choreography. All frames are decoded at 24 Hz, zero-based.
# Anticipation starts at 1, bolt clears at 6, catch kicks at 7, the lid peaks
# at 16 and settles with a smaller second swing. No loop or random prize.
ROLL=[0,.13,.47,1.09,1.73,2.02,.74,-1.18,-.712,0,.35,.22,.1,0,-.12,-.23,-.162,0,.088,.12,.066,.027,0,0,0,0,0]
PITCH=[0,0,.17,.37,.68,.91,.22,-.89,-.46,-.12,.366,.72,.38,.22,.16,.71,1.174,.556,-.24,-.12,.06,.09,.038,0,0,0,0]
KEY=[0,-2,-6,-9,8,46,94,101,92,89]+[90]*17
HASP=[0,0,0,0,0,0,4,39,104,162,173,153,136,143,155,158,155,151,149,151,152,152,151]+[151]*4
LIFT=[0]*8+[1.56,4.36,12.8,29.7,51.7,74.3,92.6,104.3,108.5,105.9,99.6,94.6,93.2,94.8,97.3,98.7,98.5,97.7,97.3]
LIGHT=[0]*7+[.033,.071,.153,.303,.523,.808,.944,1,.941,.841,.732,.662,.62,.615,.621,.635,.633,.623,.61,.605]
NUM=27
assert all(len(c)==NUM for c in (ROLL,PITCH,KEY,HASP,LIFT,LIGHT))


def animate(f):
    rx,ry=radians(PITCH[f]),radians(ROLL[f])
    r=turn((rx,ry,0)).to_matrix().to_4x4()
    # Lift only the high feet, never slide the contact edge through the stand.
    lowest=min((r@V((x,y,.367))).z for x in (-2.072,2.072) for y in (-1.142,1.142))
    body=T((0,0,.367-lowest))@r
    pose(case,body)
    pose(latch,body@T(PIN)@M.Rotation(radians(HASP[f]),4,'X')@T(-PIN))
    pose(tumbler,body@T(PIN)@M.Rotation(radians(KEY[f]),4,'Y')@T(-PIN))
    pose(cap,body@T(HINGE)@M.Rotation(-radians(LIFT[f]),4,'X')@T(-HINGE))
    light_level.default_value=7.38*LIGHT[f]
    glow.energy=224*LIGHT[f]
    for members,x,y,start,duration,dx,dz,phase in flecks:
        u=(f-start)/duration
        for ob in members:
            ob.hide_render=not (0<u<1)
        if 0<u<1:
            p=(x+dx*u+.132*sin(6*u+phase),y-.368*u,1.863+dz*u*(1.29-.29*u))
            size=sin(pi*u)**.7*(.849+.153*sin(u*12+phase))
            pose(members,T(p)@M.Scale(size,4)@M.Rotation(.21*sin(phase+u*6),4,'Y'))


def setup():
    lens=bpy.data.cameras.new('Award portrait')
    lens.type='ORTHO'
    lens.ortho_scale=7.267
    camera=bpy.data.objects.new('Award portrait',lens)
    scene.collection.objects.link(camera)
    az,el=radians(21),radians(21)
    d=V((cos(el)*sin(az),-cos(el)*cos(az),sin(el)))
    camera.location=V((.076,.029,2.393))+d*23.59
    camera.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
    scene.camera=camera
    lamp('Sunlit window',(-4.87,-4.731,8.3),1424,5.135,3.915,(1,.86,.65))
    lamp('Blue air',(5.17,-2.413,5.8),648,2.811,5,(.561,.733,1))
    lamp('Gilded rim',(-.47,4.98,6.37),1240,5.134,1.79,(1,.671,.337))
    lamp('Frontal reflection',(1.96,-6.47,2.82),166,2.9,.89,(1,.74,.441))
    scene.render.engine='CYCLES'
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='OPTIX'
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use=device.type=='OPTIX'
    if any(device.use for device in prefs.devices):
        scene.cycles.device='GPU'
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=5
    scene.cycles.diffuse_bounces=2
    scene.cycles.sample_clamp_indirect=5
    scene.view_settings.view_transform='Khronos PBR Neutral'
    scene.view_settings.exposure=-.65
    scene.render.film_transparent=True
    scene.render.resolution_percentage=100
    scene.render.fps=24
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.use_persistent_data=True


def run():
    args=sys.argv[sys.argv.index('--')+1:]
    study=args[0]=='study'
    frames=([0,5,8,10,12,16,19,26] if study else range(NUM))
    if len(args)>1:
        frames=[int(v) for v in args[1:]]
    scene.cycles.samples=9 if study else 24
    scene.render.resolution_x=scene.render.resolution_y=325 if study else 650
    folder=CACHE/('study' if study else 'final')
    folder.mkdir(exist_ok=True)
    for f in frames:
        animate(f)
        print(f'Frame {f:02d}  {1000*f/24:.1f} ms  lift {LIFT[f]} deg   spring {HASP[f]} deg',flush=True)
        scene.render.filepath=str(folder/f'{f:02d}.png')
        bpy.ops.render.render(write_still=True)
        # The light pass uses the same camera, not an estimated screen position.
        basis=scene.camera.matrix_world.inverted()
        meta={'frame':f,'fps':24,'angle':LIFT[f],'light':LIGHT[f],
              'camera':[list(row) for row in basis], 'scale':scene.camera.data.ortho_scale}
        (folder/f'{f:02d}.json').write_text(json.dumps(meta),encoding='utf-8')


if __name__=='__main__':
    setup()
    plinth()
    case=box()
    cap=lid()
    latch=hasp()
    tumbler=key()
    glow=light_source()
    flecks=pollen()
    run()

