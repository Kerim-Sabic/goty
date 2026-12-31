"""Hand-built Siege miniatures. Invoked by build.py inside Blender."""
from pathlib import Path
from collections import defaultdict
from math import cos, sin, tau, pi, radians, atan2, sqrt
from random import Random
import sys

import bpy
from mathutils import Vector, Euler

CACHE = Path(__file__).parent / '.cache'
CACHE.mkdir(exist_ok=True)
mode = sys.argv[sys.argv.index('--') + 1]
rng = Random(359)
R, pick = rng.uniform, rng.choice
V = Vector
tilt = radians(16)
C, S = cos(tilt), sin(tilt)
TOP = 7.3  # top of a 12 x 10.8 orthographic film gate, 100 px per metre
# A private scene, independent of the user's startup scene.
scene = bpy.data.scenes.new('Gannet Pass')
bpy.context.window.scene = scene
scene.world = bpy.data.worlds.new('Sea air')
ambient = scene.world.node_tree.nodes['Background']
ambient.inputs[0].default_value = (.53, .72, 1, 1)
ambient.inputs[1].default_value = .77
buckets = defaultdict(lambda: [[], [], []])
materials = {}


def rgb(hexcode):
    return tuple((n / 255) ** 2.2 for n in bytes.fromhex(hexcode))


def material(code):
    if code in materials:
        return materials[code]
    name, *style = code.split('/')
    mat = bpy.data.materials.new(code)
    graph = mat.node_tree
    bs = graph.nodes['Principled BSDF']
    col = rgb(name)
    bs.inputs['Base Color'].default_value = (*col, 1)
    bs.inputs['Roughness'].default_value = .69
    if 'metal' in style:
        bs.inputs['Metallic'].default_value = .6
        bs.inputs['Roughness'].default_value = .32
    if 'fire' in style:
        bs.inputs['Emission Color'].default_value = (*col, 1)
        bs.inputs['Emission Strength'].default_value = 3.1
    if 'coal' in style:
        bs.inputs['Emission Color'].default_value = (*col, 1)
        bs.inputs['Emission Strength'].default_value = .9
    if 'mist' in style:
        bs.inputs['Emission Color'].default_value = (*col, 1)
        bs.inputs['Emission Strength'].default_value = .43
    if 'clay' in style:
        tex = graph.nodes.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = 22
        tex.inputs['Detail'].default_value = 2
        coord = graph.nodes.new('ShaderNodeTexCoord')
        graph.links.new(coord.outputs['Object'], tex.inputs['Vector'])
        bump = graph.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .2
        bump.inputs['Distance'].default_value = .009
        graph.links.new(tex.outputs['Fac'], bump.inputs['Height'])
        graph.links.new(bump.outputs[0], bs.inputs['Normal'])
    materials[code] = mat
    return mat


def mesh(pts, faces, mat, bevel=0, smooth=False):
    verts, polys, colors = buckets[bevel, smooth]
    n = len(verts)
    verts.extend(pts)
    polys.extend(tuple(n + i for i in f) for f in faces)
    colors.extend([mat] * len(faces))


def finish(shadow_only=False):
    for (bevel, smooth), (verts, faces, colors) in buckets.items():
        data = bpy.data.meshes.new('Glazed clay' if smooth else 'Carved')
        data.from_pydata(verts, [], faces, shade_flat=not smooth)
        mids = {col: i for i, col in enumerate(dict.fromkeys(colors))}
        for col in mids:
            data.materials.append(material(col))
        data.polygons.foreach_set('material_index', [mids[c] for c in colors])
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        if shadow_only:
            obj.visible_camera = False
            obj.visible_glossy = False
        if bevel:
            mod = obj.modifiers.new('Worn arrises', 'BEVEL')
            mod.width = bevel
            mod.limit_method = 'ANGLE'
            mod.angle_limit = radians(26)
            mod.segments = 3
            mod.use_clamp_overlap = False
            mod.harden_normals = True


def quat(angles):
    if isinstance(angles, (float, int)):
        angles = (0, 0, angles)
    return Euler(angles).to_quaternion() if isinstance(angles, tuple) else angles


def loft(loops, mat, bevel=0, smooth=False):
    n = len(loops[0])
    vs = [tuple(p) for ring in loops for p in ring]
    faces = [tuple(reversed(range(n)))]
    for start in range(0, len(vs) - n, n):
        for i in range(n):
            a, b = start + i, start + (i + 1) % n
            faces.append((a, b, b+n, a+n))
    faces.append(tuple(range(len(vs)-n, len(vs))))
    mesh(vs, faces, mat, bevel, smooth)


def solid(pos, outline, depth, mat, bevel, rot=0):
    p, q = V(pos), quat(rot)
    loft([[p + q @ V((a, b, z)) for a, b in outline]
          for z in (-depth/2, depth/2)], mat, bevel)


def block(pos, size, mat, b=.03, rot=0):
    x, y, z = size
    solid(pos, [(i*x/2, j*y/2) for i, j in [(-1,-1),(1,-1),(1,1),(-1,1)]], z, mat, b, rot)


def beam(a, b, w, col, bevel=.025, depth=None):
    a, b = V(a), V(b)
    block((a+b)/2, (w, depth or w, (b-a).length), col, bevel, (b-a).to_track_quat('Z','Y'))


def spin(p, zr, mat, n=24, b=0, rot=0, smooth=False, stretch=(1,1), wobble=0):
    p, q = V(p), quat(rot)
    angles = [i*tau/n for i in range(n)]
    lengths = [R(1-wobble,1+wobble) for _ in angles]
    loft([[p + q @ V((stretch[0]*r*k*cos(a), stretch[1]*r*k*sin(a), z))
           for a,k in zip(angles,lengths)] for z,r in zr], mat, b, smooth)


def drum(p, r, h, mat, b=.02, n=24, rot=0):
    spin(p, [(-h/2,r),(h/2,r)], mat, n, b, rot)


def rod(a, b, r, mat, bev=.008, n=12):
    a, b = V(a), V(b)
    drum((a+b)/2, r, (b-a).length, mat, bev, n, (b-a).to_track_quat('Z','Y'))


def plum(p, radii, mat, n=12, rot=0, smooth=True, noise=0):
    x, y, z = radii if isinstance(radii, tuple) else (radii,)*3
    steps = n//2
    angles = [(k/steps-.5)*pi*.96 for k in range(steps+1)]
    spin(p, [(sin(a)*z,cos(a)) for a in angles], mat, n, 0, rot, smooth, (x,y), noise)


def light(name, p, watts, color, size, sun=False):
    if mode in ('guns','banners','plumes') and not sun:
        # Constant light over all rows, including the bottom of the sheet.
        p = V(p)*24
        size *= 24
        watts *= 24**2
    data = bpy.data.lights.new(name, type='SUN' if sun else 'AREA')
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = p
    obj.rotation_euler = (-V(p)).to_track_quat('-Z','Y').to_euler()
    data.energy = watts
    data.color = color
    if sun:
        data.angle = size
    else:
        data.shape = 'DISK'
        data.size = size


def render(width=1200, height=1080, top=TOP, samples=16, scale=100):
    finish()
    data = bpy.data.cameras.new('Parade')
    data.type = 'ORTHO'
    data.ortho_scale = max(width,height)/scale
    eye = bpy.data.objects.new('Parade', data)
    scene.collection.objects.link(eye)
    eye.location = (0,-30*C,30*S + (top-height/(2*scale))/C)
    eye.rotation_euler = (pi/2-tilt,0,0)
    scene.camera = eye
    light('Daybreak', (-5,-4,8), 4.7, (1,.82,.56), .135, True)
    light('Blue sky', (4,-6,7), 375, (.58,.8,1), 7)
    light('Sun edge', (-1,4,6), 700, (1,.85,.55), 5)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.sample_clamp_indirect = 4
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.refresh_devices()
    for dev in prefs.devices:
        dev.use = dev.type == 'OPTIX'
    if any(d.use for d in prefs.devices):
        scene.cycles.device = 'GPU'
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    scene.view_settings.exposure = -.5
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 100
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.filepath = str(CACHE / (mode+'.png'))
    bpy.ops.render.render(write_still=True)


GOLD, HONEY, IRON, STEEL = 'ffb320/metal','ffdc69/metal','29354e/metal','7285a4/metal'
OAK, WOOD, NUT = 'bf5e28/clay','f39743/clay','69351e/clay'
RED = ('cf1231/clay','ff3443/clay','880e2b','670b23')
BLUE = ('008ce0/clay','11c9f9/clay','1254bb','18347c')
STONE = ['ffdcaa/clay','f3ca99/clay','ffebcf/clay','f8d7b3/clay']
LEAF = ['388e35','66ba20','8ed320','408833','9ad11e','298144']
FACE = (pi/2,0,0)


def arch(x, y, z, w, h, color, thickness=.05):
    r = w/2
    outline = [(-r,0),(r,0)] + [(cos(t*pi/12)*r,h-r+sin(t*pi/12)*r) for t in range(13)]
    solid((x,y,z),outline,thickness,color,.008,FACE)


def crest(p, size, team, rot=0):
    q, p = quat(rot), V(p)
    shield = [(0,-.62),(.37,-.31),(.48,.02),(.48,.42),(0,.52),(-.48,.42),(-.48,.02),(-.37,-.31)]
    for d, k, col in [(0,1,GOLD),(.06,.81,team[0])]:
        solid(p+q@V((0,-d*size,0)),[(x*k*size,z*k*size) for x,z in shield],size*.1,col,.018,q@quat(FACE))
    solid(p+q@V((0,-.135*size,0)),[(0,-.29*size),(.195*size,0),(0,.31*size),(-.195*size,0)],.07*size,HONEY,.012,q@quat(FACE))


def turret(x,y,r,z,team,spire=False,standard=False):
    # Tapered limestone drum, projecting machicolations, split ashlar and lancets.
    drum((x,y,z/2),r,z,STONE[0],.03,24)
    for level,k,h,c in [(.16,1.1,.3,STONE[1]),(.35,1.07,.11,STONE[2]),
                          (z-.31,1.055,.12,STONE[1]),(z-.15,1.12,.22,STONE[2]),
                          (z+.008,1.17,.12,STONE[0])]:
        drum((x,y,level),r*k,h,c,.021,24)
    for _ in range(int(z*6)):
        a = R(-pi,0)
        block((x+r*.992*cos(a),y+r*.992*sin(a),R(.51,z-.5)),(.064,r*R(.2,.42),.12),pick(STONE[1:]),.014,a)
    for a in [-pi/2,-pi*.19,-pi*.81]:
        xp,yp = x+cos(a)*r,y+sin(a)*r
        for o,w,h,c in [(0,.35,.48,STONE[1]),(.04,.23,.39,'35243a')]:
            u = r*w/2
            points = [(-u,0),(u,0)]+[(u*cos(i*pi/9),h-u+u*sin(i*pi/9)) for i in range(10)]
            solid((xp+o*cos(a),yp+o*sin(a),z-.99+.035*(o>0)),points,.065,c,.009,(pi/2,0,a+pi/2))
        block((xp,yp,z-1),(.165,.42*r,.082),STONE[2],.014,a)
    if spire:
        drum((x,y,z+.11),r*1.21,.11,team[3],.02,24)
        drum((x,y,z+.175),r*1.2,.044,GOLD,.01,24)
        h = 1.93*r
        for i in range(3):
            a,b = i/3, (i+1)/3
            radius = (1-a)**1.2*1.19*r
            radius2 = (1-b)**1.2*1.08*r
            spin((x,y,z+.15), [(a*h,radius),(a*h+.086,radius*.985),(b*h+.08,radius2+.035)],
                 team[0 if i!=2 else 1],20,.018)
        cap=z+h+.24
        drum((x,y,cap),.092,.165,GOLD,.015)
        plum((x,y,cap+.12),.097,HONEY)
        if standard:
            rod((x,y,cap),(x,y,cap+1.13),.037,NUT)
            plum((x,y,cap+1.16),.085,GOLD)
            return (x,y,cap+1.04)
    else:
        drum((x,y,z+.075),r*1.01,.065,team[2],.01)
        for i in range(9):
            a = i*tau/9
            block((x+r*.933*cos(a),y+r*.933*sin(a),z+.245),(.43*r,.445*r,.39),STONE[2],.04,a)
        crest((x,y-r-.08,z-1.33),r*1.22,team)


def fort(s):
    team = RED if s<0 else BLUE
    x = s*4.89
    block((x,1.3,1.005),(2.45,1.6,2.05),STONE[0],.07)
    block((x,1.3,2.05),(2.51,1.73,.25),STONE[1],.044)
    for j in range(6):
        block((x-1+j*.42,.57,2.29),(.285,.28,.32),STONE[2],.03)
    arch(x,.451,.02,1.17,1.83,STONE[1],.135)
    arch(x,.36,.02,.905,1.63,'311b27',.07)
    arch(x,.33,.04,.80,1.53,NUT,.065)
    for j in range(-2,3):
        block((x+j*.146,.28,.61),(.018,.04,1.17),'442320',.006)
    for z in [.33,.99]:
        block((x,.257,z),(.78,.07,.086),IRON,.013)
        for dx in (-.31,.31):
            plum((x+dx,.214,z),.035,GOLD)
    for i in range(9):
        a=(i+.5)*pi/9
        block((x+.526*cos(a),.351,1.18+.526*sin(a)),(.179,.22,.156),pick(STONE),.02,(0,-a,0))
    turret(s*5.89,.3,.675,2.45,team)
    turret(s*3.92,.87,.6,2.15,team)
    turret(s*5.9,1.87,.566,3.32,team,True)
    flag = turret(s*4.715,1.62,.859,3.29,team,True,True)
    turret(s*3.55,2.35,.501,2.64,team,True)
    # Cut velvet drops with gold hem.
    for side in (-1,1):
        bx = x+side*.74
        for z, size, col in [(1.82,.48,GOLD),(1.86,.452,team[0])]:
            solid((bx,.334-.034*(col!=GOLD),z),[(-size*.43,-.13),(0,-.33),(size*.43,-.13),(size*.43,.24),(-size*.43,.24)],.045,col,.012,FACE)
        rod((bx-.26,.27,2.10),(bx+.26,.27,2.10),.04,GOLD)
    return flag


def pine(x,y,z,h):
    rod((x,y,z),(x,y,z+.7*h),h*.044,NUT)
    for i in range(3):
        spin((x,y,z+h*(.16+.22*i)),[(0,h*(.262-.036*i)),(.05*h,h*(.26-.036*i)),(.45*h,h*.019)],
             ['136745','209143','57a637'][i],10,.023,wobble=.07)


def dais(s):
    rocks=['665567/clay','927462/clay','87605b/clay','be8660/clay','74515b/clay','634e5d/clay']
    x = s*4.6
    block((x,.7,-2.85),(5.65,4,5.45),rocks[0],.4)
    edge = [(1.99,2.35),(1.82,1.54),(1.84,.68),(1.76,-.18),(1.86,-.88),
            (2.32,-1.32),(3.05,-1.46),(3.84,-1.43),(4.73,-1.54),(5.62,-1.45),(6.46,-1.53)]
    block((x,.62,-.225),(5.59,4,.465),'80bc25/clay',.195)
    for j,(dx,y) in enumerate(edge):
        x = dx*s
        r = R(.54,.73)
        z = -.36
        for layer in range(3):
            h=R(.95,2.12)
            spin((x,y,z),[(-h-.21,r*.91),(-h*.6,r*R(.92,1.12)),(0,r)],pick(rocks[1:4] if layer==0 else rocks),7,.07,R(-.22,.22),wobble=.16)
            x+=s*R(-.16,.16)
            y+=R(-.21,.11)
            z-=h
        x,y = dx*s,edge[j][1]
        spin((x,y,-.025),[(-.51,r*.92),(-.37,r*1.04),(-.11,r*1.04),(.027,r*.90)],pick(['8ac725','7cb823','96cd23']),10,.058,wobble=.09)
        for k in range(10):
            a = R(-pi,0) if j>=5 else R(0,tau)
            xx, yy = x+r*cos(a)*.88, y+r*sin(a)*.88
            rr=R(.1,.267)
            plum((xx,yy,-.203), (rr,rr,rr*R(.81,1.67)),pick(LEAF),10,noise=.095)
            if k%4==1:
                for m in range(rng.randint(4,15)):
                    vine=.11*(1-m*.035)
                    plum((xx+.066*sin(m*2),yy-.146,-.39-m*.085),(vine,vine*.8,vine*1.36),pick(LEAF[1:]),8)
        for k in range(6):
            xx=x+R(-.42,.42)
            yy=y+R(-.29,.13)
            if j in (3,4,5,6,7) and yy> -1.35:
                continue
            for i in range(3):
                plum((xx+i*.053,yy, .067),(.051,.044,R(.06,.173)),pick(LEAF),8,(0,R(-.65,.65),0))
            if k%2==0:
                plum((xx+.065,yy-.027,.176),R(.036,.068),pick(['ffd129','fffbd1','ff9050']),8)
    for xx,yy,h in [(2.31,1.93,1.94),(2.91,1.31,1.28),(5.97,-.85,1.64),(5.38,-1.08,1.04),(2.13,2.37,1.44),(6.03,2.6,3.55)]:
        pine(xx*s,yy,0,h*R(.91,1.18))
    for xx,yy in [(3.86,-.15),(5.75,-.78),(2.07,1.21),(2.79,1.09),(5.5,-1.26)]:
        for i in range(12):
            r=R(.135,.35)
            plum((xx*s+R(-.4,.4),yy+R(-.34,.34),r*.8),(r,r,R(.22,.51)),pick(LEAF),10,noise=.17)
    for i in range(6):
        drum((s*(4.88-.045*i*i),.092-i*.259,.026),.252,.069,pick(STONE),.019,8)
    # The wooden firing platform stays under the moving carriage.
    for j in range(8):
        block((s*(1.76+.278*j),-.56,.074),(.26,1.38,.13),pick([OAK,WOOD]),.03)
    for y in (-1.107,-.03):
        block((s*2.73,y,.138),(1.83,.114,.035),NUT,.012)


def gun(p,s,frame):
    team = RED if s<0 else BLUE
    def pos(x,y,z):
        return V(p)+V((-s*x,y,z))
    for y in (-.333,.333):
        block(pos(0,y,.311),(1.822,.198,.208),OAK,.03)
        block(pos(0,y,.422),(1.849,.223,.071),WOOD,.02)
        for a in (-1,1):
            beam(pos(a*.617,y,.411),pos(.118,y,.991),.153,WOOD,.022)
            block(pos(a*.822,y,.341),(.168,.236,.247),IRON,.026)
            block(pos(.123,y,.733),(.212,.226,.947),OAK,.025)
            x=a*.613
            drum(pos(x,y*1.45,.329),.339,.218,IRON,.021,16,FACE)
            drum(pos(x,y*1.53,.329),.282,.239,WOOD,.016,16,FACE)
            drum(pos(x,y*1.62,.329),.223,.195,NUT,.018,16,FACE)
            drum(pos(x,y*1.72,.329),.146,.211,team[0],.02,10,FACE)
            drum(pos(x,y*1.88,.329),.091,.168,GOLD,.012,8,FACE)
        block(pos(.123,y,1.143),(.27,.278,.139),team[0],.02)
        for i in range(3):
            block(pos(.123,y,.699+i*.05),(.25,.25,.048),'ffcb72',.014)
    rod(pos(.12,-.548,1.003),pos(.12,.548,1.003),.135,IRON)
    drum(pos(.12,-.565,1.003),.107,.099,GOLD,.012,8,FACE)
    for i in range(4):
        rod(pos(-.43+i*.037,-.307,.47),pos(-.43+i*.037,.307,.47),.087,HONEY)
    if frame is None:
        return
    a = radians([30,25,20,28,46,68,86,78,74,77,79,78][frame])
    d = V((s*cos(a),0,sin(a)))
    up = V((s*sin(a),0,-cos(a)))
    pivot=pos(.12,0,1.003)
    beam(pivot-.412*d,pivot+1.057*d,.204,WOOD,.025)
    for k, r, col in [(-.344,.202,IRON),(-.232,.151,GOLD),(.328,.141,IRON),(.399,.145,GOLD),(.903,.152,IRON)]:
        rod(pivot+d*(k-.044),pivot+d*(k+.044),r,col,.012,8)
    bowl = pivot+d*1.109
    q=(-up).to_track_quat('Z','Y')
    spin(bowl,[(-.146,.173),(-.066,.323),(.068,.379),(.103,.378),(.103,.306),(.001,.226)],IRON,16,.013,q)
    drum(bowl-up*.061,.393,.076,GOLD,.012,16,q)
    if frame<5:
        stone(bowl-up*.312,.301)
    return bowl-up*.312


def stone(p,r):
    spin(p,[(-r*.967,.29*r),(-r*.44,.916*r),(.13*r,r),(.65*r,.85*r),(.949*r,.45*r)],
         '404257/clay',9,r*.1,(.46,.28,.314),wobble=.155)


def pennant(p,s,phase):
    team = RED if s<0 else BLUE
    # A split swallow-tail, stitched edges and a gold lozenge share one cloth surface.
    def point(u,v):
        a= u*tau*1.24 - phase
        notch=max(0, u-.71)*.98*(1-abs(v*2-1))
        return V(p)+V((-s*(1.52*u-notch),.246*sin(a)*(.08+u)+.048*sin(7*v+phase)*u,
                      -.05*u+.133*sin(a+.24)*u - .77*v*(1+.105*sin(a))))
    verts, faces, cols = [],[],[]
    for i in range(38):
        u=i/38
        for j in range(18):
            v=j/18
            k=len(verts)
            verts.extend([point(u,v),point(u+1/38,v),point(u+1/38,v+1/18),point(u,v+1/18)])
            faces.append((k,k+1,k+2,k+3))
            cols.append(HONEY if j in (0,17) or i in (0,37) else ('0763d2/clay' if s>0 else team[0]))
    for color in dict.fromkeys(cols):
        mesh(verts,[f for f,c in zip(faces,cols) if c==color],color,smooth=True)
    # Sample both fabric axes so the embroidery never cuts into a fold.
    stitch = 16
    grid = [point(.305+.14*(i-j)/stitch,.16+.316*(i+j)/stitch)+V((0,-.011,0))
            for i in range(stitch+1) for j in range(stitch+1)]
    diamonds = []
    for i in range(stitch):
        for j in range(stitch):
            k=i*(stitch+1)+j
            diamonds.append((k,k+stitch+1,k+stitch+2,k+1))
    mesh(grid,diamonds,HONEY,smooth=True)


def smoke(p,phase=0):
    # Each puff travels independently. A full 12-frame loop replaces two puffs.
    for i in range(12):
        t=((i+2*phase)/12)%1
        sign=(-1)**i
        drift=.119*sin(11*t)-.088*t + sign*.045
        r=.064+.1*sin(pi*t)
        pos=V(p)+V((drift,.086*sin(10*t),1.878*t))
        plum(pos,(r*1.071,r,r),'c7c1c4/clay' if i%2 else 'beafab/clay',14)
        plum(pos+V((.071*sign,-.043,.061)),r*.715,'e9dad2/clay',12)


def skybank():
    # Sky islands, blue mountains and clouds, behind both outcrops.
    for level in range(3):
        for i in range(15):
            x=(i-7)*.91+R(-.27,.27)
            y=10-level*3+R(-.6,.5)
            h=R(.5,2.2)+.33*abs(x)-level*1.24
            z=(h-S*y)/C
            r=R(1.32,2.6)
            col=['a9ceea/mist','679ecb/mist','467eab/mist'][level]
            spin((x,y,z),[(-8,r*1.81),(-4,r),(-1,r*.417),(-.19,.223),(.05,.107)],col,8,.055,wobble=.184)
            if level==0:
                spin((x,y,z+.046),[(-.75,r*.36),(-.21,.284),(.06,.11)],'fffaed/mist',8,.05,wobble=.176)
    for i in range(7):
        x=[-5.7,-3.68,-2.34,3.91,5.9,2.52,1.1][i]
        h=[4.91,3.1,2.26,4.32,5.43,2.66,-1.53][i]
        r=[1.43,1.17,.61,1.08,1.29,.84,1.23][i]
        for j in range(15):
            dx=R(-1.65,1.65)
            rad=r*R(.45,1.1)*(1-.39*abs(dx))
            y=3.27+R(-.31,.45)
            z=(h-S*y)/C
            plum((x+dx*r,y,z+rad*.38),(rad*1.24,rad,rad),'fff6ea/mist',18,noise=.06)
            if j%3==0:
                plum((x+dx*r*1.45,y-.42,z-.15),(rad*.94,rad*.54,rad*.44),'fffbef/mist',16,noise=.05)
    render(samples=8)


def landscape(hero=False):
    if not hero:
        # The field gets contact shadows, even with both carriages drawn separately.
        for s in (-1,1):
            gun((2.73*s,-.56,.164),s,None)
        finish(shadow_only=True)
        buckets.clear()
    for s in (-1,1):
        rng.seed(359 if s<0 else 2748)
        dais(s)
        flag=fort(s)
        # Tall iron-flued bakehouse chimneys behind both gables.
        block((s*5.55,1.56,4.096),(.246,.33,.756),STONE[1],.022)
        block((s*5.55,1.56,4.467),(.323,.38,.108),IRON,.014)
        block((s*5.55,1.56,4.373),(.289,.35,.053),GOLD,.009)
        if hero:
            pennant(flag,s,0 if s<0 else .95)
            gun((2.73*s,-.56,.164),s,10 if s<0 else 0)
    render(samples=24)


if mode=='bank':
    skybank()
elif mode in ('hero','field'):
    landscape(mode=='hero')


def embercore(p,r):
    # Split obsidian over a glowing centre. Face insets expose the heat underneath.
    saved = rng.getstate()
    rng.seed(99)
    q=quat((.42,.34,.513))
    rings=[]
    for j,(h,rr) in enumerate([(-.94,.31),(-.59,.841),(.048,1),(.58,.8),(.942,.38)]):
        rings.append([V(p)+q@V((cos(a)*rr*r*R(.924,1.13),sin(a)*rr*r*R(.89,1.12),r*h))
                     for a in [tau*(i+.446*(j%2))/8 for i in range(8)]])
    for j in range(4):
        for i in range(8):
            a,b=rings[j],rings[j+1]
            verts=[a[i-1],a[i],b[i],b[i-1]]
            middle=sum(verts,V())/4
            gap = R(.854,.983)
            loft([[V(p)+(v-V(p))*.735 for v in verts],[middle+gap*(v-middle) for v in verts]],
                pick(['282636/clay','3c394d/clay','353143/clay','524259/clay']),r*.019)
    loft([[V(p)+(v-V(p))*.925 for v in ring] for ring in rings],'ff7300/coal')
    for ring in (rings[0],rings[-1]):
        loft([[V(p)+(v-V(p))*.91 for v in ring],ring],'454257/clay',r*.017)
    rng.setstate(saved)


def fireball():
    # Flame streamlines following the tangent of the climb.
    for i in range(22):
        a = i*tau/22
        n=17
        length=R(.75,2.49)
        offset=R(.21,.495)
        col=pick(['f43a00/coal','fb8400/coal','e73d06','ff7900/coal','ffb204/coal'])
        if i<3:
            col='ffd449/fire'
            length=2.46-i*.38
            offset=.184
        loops=[]
        for j in range(n):
            t=j/(n-1)
            l=length*t
            z=-.294*l*l+.076*l + sin(a)*offset*(1-t*.69)+.119*sin(t*8+a)*t
            y=.38+cos(a)*offset
            radius=.011+.152*(1-t)**.81
            z*=1-.56*max(0,1-6*t)
            l-=.168*(1-t)**2
            ring=[(-l,y+radius*cos(k*tau/8),z+radius*sin(k*tau/8)) for k in range(8)]
            loops.append(ring[::-1])
        loft(loops,col,0,True)
    for i in range(69):
        l = R(.14,2.481)
        z=-.273*l*l+.09*l+R(-.76,.72)
        r=R(.008,.044)*(1-l*.16)
        plum((-l,R(.2,.9),z),(r*R(1.1,3.7),r,r),pick(['ff3e00/fire','ffa900/fire','ffed52/fire']),8,(0,-atan2(.54*l,1),0))
    for i in range(37):
        l=R(.05,2.51)
        z=-.298*l*l+.085*l+R(-.383,.407)
        r=R(.061,.21)*(1-l*.313)
        plum((-l,R(.17,.75),z),(r*R(1,2.2),r,r),pick(['ffa000/coal','ff4e03/coal','ffe94b/fire']),12,(0,-atan2(.55*l,1),0))
    embercore((0,-.362,.113),.529)
    render(560,338,top=1.23,samples=16)


if mode=='flame':
    fireball()



def buckler(pos):
    # The same diamond and split enamel as the larger gate escutcheons.
    q=quat((-tilt,0,0)) @ quat((.055,.135,-.37))
    face=q@quat(FACE)
    def local(x,y,z):
        return V(pos)+q@V((x,y,z))
    shield=[(0,-1.12),(.49,-.791),(.78,-.327),(.92,.295),(.89,.78),(.37,.89),(0,1.049),
            (-.37,.89),(-.89,.78),(-.92,.295),(-.78,-.327),(-.49,-.791)]
    for z,depth,scale,col,b in [(.118,.255,1,'794323/metal',.066),(-.028,.2,1.015,GOLD,.049),
                                (-.129,.08,.928,HONEY,.021),(-.168,.078,.821,'122b61/metal',.023),
                                (-.207,.06,.758,'0070d7/metal',.018)]:
        solid(local(0,z,0),[(x*scale,y*scale) for x,y in shield],depth,col,b,face)
    for sign in (1,-1):
        part = [(0,-.826),(.362,-.579),(.58,-.233),(.61,-.063),(.02,-.063)] if sign==1 else [(0,.044),(.62,.044),(.667,.292),(.654,.565),(.266,.657),(0,.765)]
        solid(local(0,-.246,0),[(sign*x,z) for x,z in (part if sign==1 else part[::-1])],.057,'1ac4fb/metal',.014,face)
    block(local(0,-.27,0),(.125,.094,1.612),GOLD,.026,q)
    block(local(0,-.279,.005),(1.29,.089,.119),GOLD,.022,q)
    for x,z in [(-.776,.626),(.776,.626),(-.594,-.375),(.594,-.375),(0,.885),(0,-.953)]:
        plum(local(x,-.194,z),.063,HONEY)
    solid(local(0,-.35,0),[(0,-.511),(.406,0),(0,.511),(-.406,0)],.131,HONEY,.042,face)
    solid(local(0,-.423,0),[(0,-.366),(.265,0),(0,.366),(-.265,0)],.083,'eb3e22/metal',.041,face)
    plum(local(-.065,-.476,.123),(.054,.029,.061),'ffce7a',12,q)


def tokens():
    p=V((-1.28,0,1.28/C))
    # A small, quick grey flint with golden motion streaks.
    for i in range(3):
        start=V((-1.126+.11*abs(i-1),0,-.91+.396*i))
        rod(p+start,p+start+V((1.332-.258*abs(i-1),0,.604-.111*abs(i-1))),.107-.022*abs(i-1),GOLD,.037)
    spin(p+V((.289,-.02,.106)),[(-.698,.37),(-.441,.633),(.189,.752),(.572,.59),(.768,.286)],
         '8394ad/clay',8,.096,(.47,.31,.371),wobble=.158)
    # A heavy, hot stone sunk into a corona of gold.
    p=V((1.28,0,1.28/C))
    for j in range(16):
        a=j*tau/16+.36
        r=R(.783,1.124)
        flare=p+V((cos(a)*r,.412,sin(a)*r))
        plum(flare,.031+j%3*.019,'ff8800/coal')
    drum(p+V((0,.176,-.049)),1.097,.23,'ff7800/coal',.052,14,FACE)
    embercore(p+V((0,-.192,.056)),.97)
    buckler((-1.28,0,-1.28/C))
    embercore((1.28,0,-1.28/C),1.04)
    render(1024,1024,top=2.56,samples=32,scale=200)


if mode=='icons':
    tokens()



def sheet(name):
    # Align world anchors to the native film gate. Extra die-cut space between
    # cells keeps neighbouring meshes from shading each other. build.py trims it.
    w,h,count = {'guns':(264,288,24),'banners':(176,128,24),'plumes':(80,208,12)}[name]
    pad=32
    width=(w+pad*2)*4
    height=(h+pad*2)*(count//4)
    for i in range(count):
        s=-1 if i<12 else 1
        f=i%12
        phase=f/12
        dx=[132,132] if name=='guns' else [12.5,163.5]
        dy=256 if name=='guns' else 26.68546
        if name=='plumes':
            dx,dy=[40,40],194
        x=(i%4*(w+2*pad)+pad+dx[s>0]-width/2)/100
        z=(height/2-(i//4*(h+2*pad)+pad+dy))/(C*100)
        p=V((x,0,z))
        if name=='guns':
            rng.seed(246)
            cup=gun(p,s,f)-p
            if f==5:
                print('Release',s,round(600+273*s+cup.x*100,3),round(730-(cup.z*C+cup.y*S)*100,3))
        elif name=='banners':
            pennant(p,s,phase*tau)
        elif name=='plumes':
            smoke(p,phase)
    render(width,height,top=height/200,samples=16)


if mode in ('guns','banners','plumes'):
    sheet(mode)

