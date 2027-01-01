"""Witlands game props. Run build.py with the Blender executable on PATH.

Camera looks down local Z, +Y points up. One unit projects to 100 art pixels
unless a prop specifies another density. All geometry and surfaces are original.
"""
import sys
from math import pi, tau, sin, cos, exp, sqrt, atan2, radians
from pathlib import Path

import bpy
from mathutils import Vector as V, Euler

HERE = Path(__file__).resolve().parent
CACHE = HERE / '.cache'
CACHE.mkdir(exist_ok=True)
job = sys.argv[sys.argv.index('--')+1]
scene = bpy.data.scenes.new('Watchmaker')
bpy.context.window.scene = scene
scene.world = bpy.data.worlds.new('Window')
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.37,.42,.64,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.66


def linear(s):
    return tuple((n/255)**2.2 for n in bytes.fromhex(s)) + (1,)


def paint(name, color, metal=0, rough=.56, grain=None, gloss=0, velvet=False):
    mat=bpy.data.materials.new(name)
    graph=mat.node_tree
    bs=graph.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value=linear(color)
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Coat Weight'].default_value=gloss
    bs.inputs['Coat Roughness'].default_value=.22
    if velvet:
        bs.inputs['Sheen Weight'].default_value=.55
        bs.inputs['Sheen Tint'].default_value=linear('cc81ff')
        bs.inputs['Sheen Roughness'].default_value=.62
    if grain:
        pitch,depth,tint,axis=grain
        uv=graph.nodes.new('ShaderNodeTexCoord')
        scale=graph.nodes.new('ShaderNodeVectorMath')
        scale.operation='MULTIPLY'
        scale.inputs[1].default_value=axis
        graph.links.new(uv.outputs['Object'],scale.inputs[0])
        noise=graph.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=pitch
        noise.inputs['Detail'].default_value=3.5
        noise.inputs['Roughness'].default_value=.62
        graph.links.new(scale.outputs[0],noise.inputs['Vector'])
        bump=graph.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.35
        bump.inputs['Distance'].default_value=depth
        graph.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        graph.links.new(bump.outputs[0],bs.inputs['Normal'])
        ramp=graph.nodes.new('ShaderNodeValToRGB')
        for stop,val,col in zip(ramp.color_ramp.elements,(.24,.76),(color,tint)):
            stop.position=val
            stop.color=linear(col)
        graph.links.new(noise.outputs['Fac'],ramp.inputs[0])
        graph.links.new(ramp.outputs[0],bs.inputs['Base Color'])
    return mat


ALL=(1,1,1)
gold=paint('Rolled gold','ffc039',.76,.257,(71,.001,'ffe480',ALL),.19)
brass=paint('Polished brass','dd7917',.72,.296,(47,.002,'ffd151',ALL),.2)
edge=paint('Pale rim','ffe9a2',.7,.232,gloss=.34)
copper=paint('Antique copper','994719',.63,.38,(18,.003,'d57821',ALL))
patina=paint('Brass oxide','502121',.54,.41)
lacquer=paint('Night lacquer','20122d',.32,.225,gloss=.61)
black=paint('Undercut','12091c',.03,.69)
ivory=paint('Dressed ivory','fff2d1',.025,.36,(72,.002,'fff9e9',ALL),.13)
lilac=paint('Lilac porcelain','dbc9ff',.035,.39,gloss=.15)
violet=paint('Amethyst','6116c8',.31,.252,(21,.002,'ac4dfa',ALL),.32)
garnet=paint('Garnet','d6194d',.36,.214,gloss=.46)
silk=paint('Tufted mulberry velvet','32115d',0,.85,(65,.014,'7219b3',ALL),velvet=True)
walnut=paint('Walnut','501825',0,.47,(4.2,.005,'a64922',(.21,4,1)),.33)
rose=paint('Rosewood','751c1a',.1,.38,(3.9,.003,'ce5927',(.22,6,1)),.34)
steel=paint('Cool steel','93a6ce',.82,.205,gloss=.33)
ink=paint('Blued steel','213356',.59,.33)

# Coalesce solids that share edge treatment and visibility.
batches={}


def mesh(verts,faces,mat,b=0,smooth=False,shadow=False):
    v,f,c=batches.setdefault((b,smooth,shadow),([],[],[]))
    k=len(v)
    v.extend(verts)
    for face in faces:
        f.append(tuple(k+i for i in face))
        c.append(mat)


def mount():
    for (b,smooth,shadow),(v,f,c) in batches.items():
        data=bpy.data.meshes.new('Forged')
        data.from_pydata(v,[],f,shade_flat=not smooth)
        ids={m:i for i,m in enumerate(dict.fromkeys(c))}
        for mat in ids:
            data.materials.append(mat)
        data.polygons.foreach_set('material_index',[ids[m] for m in c])
        obj=bpy.data.objects.new('Casting',data)
        scene.collection.objects.link(obj)
        if shadow:
            obj.visible_camera=False
            obj.visible_glossy=False
        if b:
            mod=obj.modifiers.new('Polished edges','BEVEL')
            mod.limit_method='ANGLE'
            mod.angle_limit=radians(25)
            mod.width=b
            mod.segments=4
            mod.use_clamp_overlap=False
            mod.harden_normals=True


def turn(r):
    if isinstance(r,(float,int)):
        r=(0,0,r)
    return Euler(r).to_quaternion() if isinstance(r,tuple) else r


def rings(rows,mat,b=0,smooth=False,closed=False,cap=True,shadow=False):
    m,n=len(rows),len(rows[0])
    pts=[v for row in rows for v in row]
    quads=[]
    for j in range(m if closed else m-1):
        for i in range(n):
            k=(i+1)%n
            j2=(j+1)%m
            quads.append((j*n+i,j*n+k,j2*n+k,j2*n+i))
    if not closed and cap:
        quads.extend([tuple(reversed(range(n))),tuple(range((m-1)*n,m*n))])
    mesh(pts,quads,mat,b,smooth,shadow)


def cut(p,outline,h,mat,b=.02,r=0):
    q,p=turn(r),V(p)
    rings([[p+q@V((x,y,z)) for x,y in outline] for z in (-h/2,h/2)],mat,b)


def block(p,d,mat,b=.025,r=0):
    x,y,h=d
    cut(p,[(a*x/2,c*y/2) for a,c in [(-1,-1),(1,-1),(1,1),(-1,1)]],h,mat,b,r)


def mint(p,w,h,d,rad,mat,b=.02,r=0,n=9):
    outline=[]
    for j,(a,c) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for k in range(n+1):
            t=(j+k/n)*pi/2
            outline.append((a*(w/2-rad)+rad*cos(t),c*(h/2-rad)+rad*sin(t)))
    cut(p,outline,d,mat,b,r)


def lathe(p,zr,mat,b=0,r=0,n=96,smooth=False,closed=False,shadow=False):
    p,q=V(p),turn(r)
    circle=[(cos(tau*i/n),sin(tau*i/n)) for i in range(n)]
    rings([[p+q@V((x*rad,y*rad,z)) for x,y in circle] for z,rad in zr],mat,b,smooth,closed,shadow=shadow)


def disk(p,rad,h,mat,b=.02,r=0,n=88,shadow=False):
    lathe(p,[(-h/2,rad),(h/2,rad)],mat,b,r,n,shadow=shadow)


def rim(p,rad,wire,mat,r=0,n=96,flat=1):
    zr=[(wire*flat*sin(i*tau/14),rad+wire*cos(i*tau/14)) for i in range(14)]
    lathe(p,zr,mat,0,r,n,True,True)


def orb(p,rad,mat,r=0,n=20):
    x,y,z=rad if isinstance(rad,tuple) else (rad,rad,rad)
    q,p=turn(r),V(p)
    angles=[(k/(n//2)-.5)*pi*.985 for k in range(n//2+1)]
    rings([[p+q@V((x*cos(a)*cos(i*tau/n),y*cos(a)*sin(i*tau/n),z*sin(a))) for i in range(n)] for a in angles],mat,0,True)


def shaft(a,b,rad,mat,bevel=.012,n=32):
    a,b=V(a),V(b)
    disk((a+b)/2,rad,(b-a).length,mat,bevel,(b-a).to_track_quat('Z','Y'),n)


def wire(points,rad,mat,n=12,closed=False):
    path=[V(v) for v in points]
    basis=V((0,0,1))
    rows=[]
    for i,v in enumerate(path):
        left=path[i-1] if i or closed else v
        right=path[(i+1)%len(path)] if i<len(path)-1 or closed else v
        d=(right-left).normalized()
        cross=d.cross(basis).normalized()
        if cross.length<.01:
            cross=d.cross(V((1,0,0))).normalized()
        basis=cross.cross(d).normalized()
        rows.append([v+rad*(basis*cos(i*tau/n)+cross*sin(i*tau/n)) for i in range(n)])
    rings(rows,mat,smooth=True,closed=closed)


def star(p,size,mat,thickness=.075):
    outline=[(cos(i*pi/4)*size*j,sin(i*pi/4)*size*j) for i,j in enumerate([1,.57]*4)]
    cut(p,outline,thickness,mat,min(.015,size*.1,thickness*.22))


def lamp(name,p,power,size,height,color):
    data=bpy.data.lights.new(name,'AREA')
    ob=bpy.data.objects.new(name,data)
    scene.collection.objects.link(ob)
    ob.location=p
    ob.rotation_euler=(-V(p)).to_track_quat('-Z','Y').to_euler()
    data.energy=power
    data.shape='RECTANGLE'
    data.color=color
    data.size=size
    data.size_y=height


def render(width,height,density=100,samples=24,*,still=True):
    mount()
    data=bpy.data.cameras.new('Front elevation')
    data.type='ORTHO'
    scale=max(width,height)/density
    data.ortho_scale=scale
    cam=bpy.data.objects.new('Lens',data)
    scene.collection.objects.link(cam)
    cam.location=(0,0,32)
    scene.camera=cam
    s=max(.8,scale/8)
    lamp('Window',V((-4.6,5.1,7.6))*s,1310*s*s,6*s,3.9*s,(1,.856,.664))
    lamp('Cool bounce',V((4.3,-1.6,6.3))*s,436*s*s,2.4*s,6*s,(.69,.777,1))
    lamp('Backlight',V((1.4,6.65,2))*s,810*s*s,6.2*s,.9*s,(1,.76,.429))
    lamp('Low gold',V((-1.89,-5.5,2.13))*s,184*s*s,4*s,.55*s,(1,.51,.23))
    scene.render.engine='CYCLES'
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='OPTIX'
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use=device.type=='OPTIX'
    if any(device.use for device in prefs.devices):
        scene.cycles.device='GPU'
    scene.cycles.samples=samples
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=5
    scene.cycles.diffuse_bounces=2
    scene.cycles.sample_clamp_indirect=5
    scene.view_settings.view_transform='Khronos PBR Neutral'
    scene.view_settings.exposure=-.74
    scene.render.film_transparent=True
    scene.render.resolution_percentage=100
    scene.render.resolution_x=width
    scene.render.resolution_y=height
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.filepath=str(CACHE / (job+'.png'))
    if still:
        bpy.ops.render.render(write_still=True)


ACROSS=(0,pi/2,0)


def boss(x,y,z,r,slot=False):
    disk((x,y,z),r*1.14,r*.39,patina,r*.09,n=32)
    disk((x,y,z+r*.16),r,r*.42,brass,r*.12,n=36)
    if slot:
        block((x,y,z+r*.389),(1.53*r,.257*r,.052),patina,.009,.41 if x*y>0 else -.51)
    else:
        orb((x,y,z+r*.27),(.86*r,.86*r,.56*r),gold)


def shoulder(x,t,radius,width,length,h,mat,bevel):
    block((x,radius*sin(t),radius*cos(t)),(width,length,h),mat,bevel,(-t,0,0))


def plate(x,w,h,r,rad,mat,depth=.085):
    # Convex ceramic pads, rounded edges and a slight crown over the letter.
    def vertex(a,c,z):
        angle=c/2.92
        return (x+a,2.92*sin(angle),rad+2.92*(cos(angle)-1)+z)
    loops=[]
    for dz in (-depth/2,depth/2):
        row=[]
        for sx,sy,j in [(1,1,0),(-1,1,1),(-1,-1,2),(1,-1,3)]:
            for i in range(9):
                t=(j+i/8)*pi/2
                row.append(vertex(sx*(w/2-r)+r*cos(t),sy*(h/2-r)+r*sin(t),dz))
            if j in (1,3):
                for k in range(1,19):
                    row.append(vertex(sx*w/2,sy*(h/2-r)*(1-2*k/19),dz))
        loops.append(row)
    # Bridge the side strips, close both faces with a gently arched surface.
    n=len(loops[0])
    verts=loops[0]+loops[1]
    faces=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    for offset in (0,n):
        # top straight edge is 8..9, bottom 44..45
        a=list(range(9,45))
        for k in range(len(a)-1):
            i,j=a[k],a[k+1]
            quad=[offset+i,offset+j,offset+(17-j)%n,offset+(17-i)%n]
            faces.append(tuple(reversed(quad)) if not offset else quad)
    mesh(verts,faces,mat,.024)


def roller(x,state):
    active=state==1
    near=state==2
    barrel=violet if near else gold if active else brass
    trim=violet if near else brass if active else copper
    border=gold if active else edge
    disk((x,0,0),1.798,2.314,patina,.075,ACROSS,128)
    disk((x,0,0),1.838,1.94,barrel,.075,ACROSS,128)
    # Twin stepped rims and individually bevelled detents.
    for sign in (-1,1):
        disk((x+sign*1.157,0,0),1.834,.145,copper,.034,ACROSS,128)
        disk((x+sign*1.092,0,0),1.911,.166,trim,.033,ACROSS,128)
        disk((x+sign*.977,0,0),1.884,.092,lacquer,.017,ACROSS,128)
        disk((x+sign*.934,0,0),1.892,.059,border,.015,ACROSS,128)
        for j in range(-16,17):
            shoulder(x+sign*1.096,pi*j/31,1.917,.179,.118,.086,barrel,.023)
        for j,t in enumerate((.572,.876,1.12,1.327)):
            shoulder(x,sign*t,1.846,1.826,.052,.087,patina,.013)
            shoulder(x,sign*(t+.047),1.846,1.811,.046,.063,edge if j<2 else brass,.012)
        if not (active and sign==1):
            shoulder(x,.718*sign,1.841,1.536,.337,.059,trim,.024)
            shoulder(x,.718*sign,1.879,.67,.104,.055,edge if near or active else brass,.02)
            for side in (-1,1):
                shoulder(x+side*.617,.717*sign,1.871,.078,.077,.076,gold,.018)
        else:
            # The gold security pin sits above the glyph rather than across it.
            mint((x,1.387,1.677),.984,.759,.202,.203,edge,.037)
            mint((x,1.387,1.789),.859,.675,.118,.169,lacquer,.039)
            u=[(x+ .18*cos(pi*i/20),1.444+.185*sin(pi*i/20),1.924) for i in range(21)]
            wire([(x+.18,1.337,1.924)]+u+[(x-.18,1.337,1.924)],.063,edge)
            mint((x,1.284,1.931),.587,.354,.176,.063,gold,.033)
            disk((x,1.321,2.025),.069,.033,black,.009,n=24)
            block((x,1.258,2.021),(.079,.146,.037),black,.008)
    plate(x,1.824,2.019,.155,1.865,patina,.129)
    plate(x,1.756,1.934,.143,1.939,border)
    plate(x,1.644,1.815,.133,1.998,lilac if near else ivory)
    if active:
        for sign in (-1,1):
            cut((x+sign*.836,0,2.052),[(0,-.184),(.133,0),(0,.184),(-.133,0)],.049,gold,.013)


def rollers():
    for i in range(3):
        roller((i-1)*3.30,i)
    render(1980,880,200,32)


if job=="rollers":
    rollers()


def quilt():
    width,height=260,284
    v,f=[],[]
    for j in range(height+1):
        y=(j/height-.5)*12.05
        for i in range(width+1):
            x=(i/width-.5)*11.18
            u=pi*(x/2.38+(y+.11)/2.04)
            w=pi*(x/2.38-(y+.11)/2.04)
            a,c=abs(sin(u)),abs(sin(w))
            # Padded diamonds with narrow button tucks and a soft central belly.
            z=.241*(a*c)**.38-.146*exp(-6*(a*a+c*c))+.002*sin(u*12+c)
            v.append((x,y,z))
            if i*j:
                k=j*(width+1)+i
                f.append((k-width-2,k-width-1,k,k-1))
    mesh(v,f,silk,smooth=True)
    for j in range(-5,6):
        y=j*1.02-.11
        for i in range(-4,5):
            x=i*1.19
            if (i+j)%2 or abs(y+.38)<1.99:
                continue
            disk((x,y,.025),.121,.205,patina,.018,n=32)
            orb((x,y,.131),(.109,.109,.078),gold)
            rim((x,y,.126),.109,.012,edge,n=28)


def fittings():
    # Corner guards have clipped mitres, inlaid points and flush fasteners.
    profile=[(-.04,-.04),(2.47,-.04),(2.47,.224),(2.13,.535),
             (1.117,.535),(.555,1.097),(.555,2.144),(.246,2.47),(-.04,2.47)]
    for a in (-1,1):
        for c in (-1,1):
            ox,oy=5.85*a,6.30*c
            for scale,z,col,b in [(1,.311,patina,.052),(.973,.412,brass,.047),(.922,.472,gold,.036)]:
                pts=[(-a*x*scale,-c*y*scale) for x,y in profile]
                cut((ox,oy,z),pts if a*c>0 else pts[::-1],.16,col,b)
            for u,v in [(1.851,.237),(.248,1.847)]:
                boss(ox-a*u,oy-c*v,.583,.107,True)
            x,y=ox-.438*a,oy-.438*c
            disk((x,y,.58),.319,.131,patina,.039,n=8)
            disk((x,y,.638),.279,.11,brass,.027,n=8)
            star((x,y,.721),.225,edge)
            # A pierced trefoil at the end of the inside brace.
            for phi in (pi/4-.392,pi/4,pi/4+.392):
                d=1.234 if phi==pi/4 else 1.13
                u,v=ox-d*a*cos(phi),oy-d*c*sin(phi)
                orb((u,v,.34),(.263,.083,.069),brass,(0,0,a*c*phi))
            orb((ox-.951*a,oy-.951*c,.413),.072,edge)


def seal():
    y=3.859
    for side in (-1,1):
        for rad,z,col in [(.146,.367,copper),(.086,.493,brass)]:
            shaft((.457*side,y,z),(1.93*side,y,z),rad,col)
        for i in range(3):
            u=(1.228+.282*i)*side
            star((u,y,.596),.137-i*.017,edge)
        orb((1.962*side,y,.431),.139,gold)
    for rad,z,d,col in [(1.229,.312,.375,patina),(1.176,.465,.296,brass),
                        (1.063,.612,.149,gold),(1,.702,.11,lacquer),(.81,.77,.133,copper),
                        (.742,.832,.165,gold)]:
        disk((0,y,z),rad,d,col,.044,n=96)
    rim((0,y,.747),1.033,.025,edge)
    rim((0,y,.841),.794,.024,edge)
    for i in range(24):
        t=i*tau/24
        x,v=.914*cos(t),y+.914*sin(t)
        if i%6==0:
            star((x,v,.766),.097,gold,.061)
        else:
            orb((x,v,.764),.026,brass,n=10)
    for col,scale,z in [(edge,1.14,.92),(copper,1.066,.955),(black,1,.989)]:
        pts=[(.241,-.466),(.136,-.058)]+[(cos(t)*.287,.165+sin(t)*.287)
             for t in [-.98+i*(pi+1.96)/38 for i in range(39)]]+[(-.136,-.058),(-.241,-.466)]
        cut((0,y,z),[(x*scale,v*scale) for x,v in pts],.071,col,.017)


def latch():
    y=-4.166
    mint((0,y,.241),4.591,.915,.215,.313,patina,.057)
    mint((0,y,.355),4.418,.767,.151,.267,walnut,.048)
    shaft((-2.661,y,.609),(2.661,y,.609),.161,brass)
    for sign in (-1,1):
        x=sign*1.877
        mint((x,y,.523),.722,1.191,.343,.163,copper,.056)
        mint((x,y,.671),.63,1.094,.234,.143,gold,.039)
        for k in (-1,1):
            boss(x,y+.379*k,.798,.089,True)
        disk((x,y,.698),.254,.805,brass,.04,ACROSS)
        for j in (-1,1):
            disk((x+.329*j,y,.698),.263,.076,edge,.022,ACROSS)
        orb((sign*2.632,y,.611),(.194,.223,.223),gold)
    disk((0,y,.628),.291,2.217,lacquer,.044,ACROSS)
    for i in range(15):
        disk(((i-7)*.12,y,.628),.309,.069,rose,.015,ACROSS)
    for i in (-1,1):
        disk((i*1.036,y,.628),.351,.213,gold,.04,ACROSS)
        rim((i*.96,y,.628),.342,.023,edge,ACROSS)


def housing():
    y=-.38
    for w,h,z,d,rad,col in [(11.277,4.11,.232,.325,.544,patina),
                            (11.201,3.975,.38,.257,.463,brass),
                            (11.064,3.831,.489,.192,.38,edge),
                            (10.949,3.705,.538,.136,.336,copper),
                            (10.685,3.581,.616,.122,.283,patina),
                            (10.326,3.367,.677,.089,.153,black)]:
        mint((0,y,z),w,h,d,rad,col,.035)
    for side in (-1,1):
        for top in (-1,1):
            boss(5.275*side,y+1.469*top,.702,.129,True)
        x=5.316*side
        mint((x,y,.712),.463,1.163,.165,.179,lacquer,.055)
        mint((x,y,.801),.371,1.028,.104,.154,brass,.034)
        cut((x,y,.894),[(-.183,0),(.113,-.227),(.113,.227)],.093,edge,.021,pi if side<0 else 0)
        for offset in (-1,1):
            disk((x,y+.372*offset,.865),.042,.042,patina,.008,n=24)
    for i in range(-2,3):
        x=2*i
        disk((x,y,.027),1.345,1.798,black,.05,ACROSS,64,shadow=True)
        for side in (-1,1):
            star((x,y+side*1.808,.692),.111,gold,.056)
        if i<2:
            block((x+1,y,.736),(.047,3.133,.072),copper,.013)


def vault():
    block((0,0,-.494),(12.2,13.1,.637),walnut,.13)
    quilt()
    for j in range(4):
        t=j*pi/2
        w,d=(11.94,5.984) if j%2==0 else (12.71,5.523)
        def timber(offset,z,depth,height,mat,bevel):
            a=d+offset
            block((-sin(t)*a,cos(t)*a,z),(w,depth,height),mat,bevel,t)
        timber(0,.051,.853,.55,walnut,.097)
        timber(.142,.265,.404,.248,rose,.055)
        timber(-.313,.289,.103,.171,brass,.031)
        timber(-.414,.248,.058,.104,edge,.016)
        timber(-.151,.285,.089,.109,patina,.022)
    fittings()
    seal()
    latch()
    housing()
    render(1170,1260,samples=24)


if job=='vault':
    vault()



pink=paint('Raspberry enamel','fa216a',.228,.22,(29,.001,'ff459a',ALL),.49)
plum=paint('Berry metal','9d104b',.618,.344,gloss=.32)
blush=paint('Pink pearl','ff89b4',.31,.22,gloss=.27)
ruby=paint('Cherry frosting','f51f45',.15,.239,gloss=.384)
marine=paint('Azure ceramic','0782ed',.275,.243,gloss=.42)
sky=paint('Sky silk','3bd7fc',.102,.44)
leather=paint('Saddlehide','7b2a16',.078,.438,(22,.005,'b7481d',ALL),.183)


def stopwatch():
    origin=V((0,-.515,0))
    def at(x,y,z):
        return origin+V((x,y,z))
    def wheel(z,rad,depth,col,b):
        disk(at(0,0,z),rad,depth,col,b,n=192)
    # Cast case, lacquered bezel, burnished inner lips and sunk dial.
    wheel(.019,3.216,.525,plum,.168)
    wheel(.168,3.218,.194,brass,.072)
    wheel(.312,3.195,.215,gold,.076)
    wheel(.413,3.141,.242,pink,.092)
    rim(at(0,0,.463),2.952,.217,pink,n=192,flat=.929)
    wheel(.539,2.844,.213,plum,.052)
    rim(at(0,0,.586),2.807,.083,gold,n=192)
    wheel(.598,2.734,.12,ink,.052)
    rim(at(0,0,.65),2.691,.042,edge,n=192)
    wheel(.635,2.629,.093,ivory,.034)
    rim(at(0,0,.678),2.584,.012,brass,n=192)
    for i in range(60):
        t=i*tau/60
        major=i%5==0
        cardinal=i%15==0
        length=.343 if major else .174
        w=.102 if major else .047
        dist=2.487-length/2
        mint(at(-dist*sin(t),dist*cos(t),.697),w,length,.047,w*.486,
             garnet if cardinal else ink,.009,t,n=4)
        if major:
            p=at(-2.98*sin(t),2.98*cos(t),.677)
            if cardinal:
                star(p,.117,edge,.037)
            else:
                disk(p,.056,.044,plum,.01,n=24)
                orb(p+V((0,0,.031)),.044,gold,n=12)
    # Bow sits behind a knurled central winding crown and two independent pushers.
    rim(at(0,3.568,-.125),.609,.106,brass)
    rim(at(0,3.568,-.054),.616,.054,edge)
    for t,accent in [(0,pink),(.692,pink),(-.692,marine)]:
        q=turn(t)
        central=t==0
        def loc(y):
            return origin+q@V((0,y,0))
        axis=q@turn((pi/2,0,0))
        disk(loc(3.144),.367,.328,plum,.06,axis)
        disk(loc(3.277),.336,.177,gold,.024,axis)
        disk(loc(3.438),.206,.231,patina,.031,axis)
        disk(loc(3.419),.225,.123,edge,.026,axis)
        if central:
            disk(loc(3.61),.358,.369,brass,.05,axis)
            for j in range(24):
                a=j*tau/24
                block(loc(3.61)+V((.351*cos(a),0,.351*sin(a))),(.081,.277,.071),gold,.021,(0,-a,0))
            disk(loc(3.81),.325,.079,edge,.014,axis)
            disk(loc(3.858),.273,.091,accent,.029,axis)
        else:
            disk(loc(3.603),.403,.241,gold,.067,axis)
            disk(loc(3.703),.39,.187,accent,.069,axis)
            disk(loc(3.52),.419,.076,edge,.023,axis)
    render(768,768,samples=32)


if job=='stopwatch':
    stopwatch()



def slate():
    stone=paint('Welsh slate','172c39',.016,.91,(.84,.004,'2e434e',(.63,1.87,1)))
    # Cross-grain on the rubbed surface and a second, finer layer of chalk dust.
    graph=stone.node_tree
    nodes=graph.nodes
    shader=nodes['Principled BSDF']
    noise=nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=61
    noise.inputs['Detail'].default_value=4
    graph.links.new(nodes['Texture Coordinate'].outputs['Object'],noise.inputs['Vector'])
    bump=nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.31
    bump.inputs['Distance'].default_value=.008
    graph.links.new(noise.outputs['Fac'],bump.inputs['Height'])
    graph.links.new(nodes['Bump'].outputs['Normal'],bump.inputs['Normal'])
    graph.links.new(bump.outputs['Normal'],shader.inputs['Normal'])
    gray=paint('Underside','122534',.04,.83)
    block((0,0,-.24),(11,11,.29),gray,.072)
    block((0,0,-.112),(9.688,9.688,.249),stone,.063)
    # Mitred walnut, bevelled lip and a restrained line of aged brass.
    for i in range(4):
        t=i*pi/2
        def rail(outer,inner,z,h,col,b):
            pts=[(-inner,inner),(inner,inner),(outer,outer),(-outer,outer)]
            cut((0,0,z),pts,h,col,b,t)
        rail(5.195,4.683,.053,.251,walnut,.036)
        rail(5.09,4.813,.179,.177,rose,.049)
        rail(4.807,4.748,.175,.13,copper,.016)
        rail(5.184,5.052,.173,.132,patina,.02)
        q=turn(t)
        # Brass corner keepers and one recessed screw on each corner.
        poly=[(4.346,5.149),(4.346,4.858),(4.758,4.858),(4.858,4.758),(4.858,4.346),(5.149,4.346),(5.149,5.149)]
        cut((0,0,.281),poly,.09,brass,.026,t)
        x,y,_=q@V((4.936,4.936,0))
        boss(x,y,.346,.094,True)
    render(1024,1024,samples=20)


def chalk():
    from random import Random
    rng=Random(737)
    powder=paint('Chalk','cfdce8',0,.96,(43,.019,'fffdfa',ALL))
    face=paint('Fresh fracture','e7f4ff',0,.96,(26,.032,'fffdfa',ALL))
    band=paint('Turquoise paper','0095a6',0,.63,(67,.007,'32caae',ALL))
    q=V((.717,.697,-.332)).to_track_quat('Z','Y')
    def loc(z):
        return q@V((0,0,z))
    # Irregular end with a sloping chip and a break in the blunt tip.
    samples=58
    rows=[]
    for h,r in [(-2.627,.494),(-2.44,.578),(-1.795,.588),(2.26,.601),(2.369,.563)]:
        ring=[]
        for j in range(samples):
            a=j*tau/samples
            dz=rng.uniform(-.043,.047) if h<-2.42 else .001
            if h<-2.51:
                dz+=.165*cos(a-.41)+.091*sin(2*a)
            x=r*rng.uniform(.988,1.011)
            ring.append(q@V((x*cos(a),x*sin(a),h+dz)))
        rows.append(ring)
    rings(rows,powder,.026,cap=False)
    mesh(rows[-1],[tuple(range(samples))],powder)
    inner=[]
    for r in (.04,.166,.29,.408):
        row=[]
        for k in range(samples):
            t=k*tau/samples
            x,y=r*cos(t),r*sin(t)
            z=-2.629+.304*x+.118*y+.018*sin(x*14+y*4)+.013*cos(y*22)
            row.append(q@V((x,y,z)))
        inner.append(row)
    rings(inner+[rows[0]],face,smooth=True,cap=False)
    mesh(inner[0],[tuple(reversed(range(samples)))],face)
    disk(loc(1.181),.626,.875,band,.023,q)
    for z in (.825,1.525):
        disk(loc(z),.638,.074,gold,.013,q)
    for j in range(14):
        x,y=-1.711+rng.uniform(-.52,1.344),-1.774+rng.uniform(-.36,.126)
        if x < -1.55 and y > -1.79:
            y-=.325
        r=rng.uniform(.022,.113)
        orb((x,y,.095),(r,1.412*r,r),powder,(j,j*.497,j*.173),n=8)
    render(512,512,samples=24)


if job=='slate':
    slate()
if job=='chalk':
    chalk()



def curve(a,b,c,d,steps):
    a,b,c,d=map(V,(a,b,c,d))
    return [(1-t)**3*a+3*t*(1-t)**2*b+3*t*t*(1-t)*c+t**3*d
            for t in (i/steps for i in range(steps+1))]


def lasso():
    fibers=[paint(name,c,0,.62,(54,.007,tint,ALL))
            for name,c,tint in [('Hemp','d28427','ffc761'),('Sisal','e1963a','ffd37c'),
                                ('Honey flax','b36522','f8b751')]]
    def braid(path):
        # Three twisted strands follow the centreline, even through the loose tail.
        spans=[[],[],[]]
        t=0
        for i,p in enumerate(path):
            d=(path[min(len(path)-1,i+1)]-path[max(0,i-1)]).normalized()
            radial=d.cross(V((0,0,1))).normalized()
            up=radial.cross(d).normalized()
            if i:
                t+=(p-path[i-1]).length*8.64
            for j in range(3):
                u=t+j*tau/3
                spans[j].append(p+.079*(cos(u)*radial+sin(u)*up))
        wire(path,.107,copper,10)
        for path,col in zip(spans,fibers):
            wire(path,.102,col)
    # Nested loops converge beneath a leather keeper. The bitter end hangs free.
    path=[]
    for i in range(1281):
        t=i/1280
        a=.263+tau*3.4*t
        r=2.015-1.119*t
        x=-.176+r*cos(a)*1.027+.083*sin(3*a+.8)
        y=.267+r*sin(a)*.976+.045*sin(2*a+.316)
        z=.037*sin(3*a)+.165*t
        path.append(V((x,y,z)))
    start=path[0]
    tail=curve(start,(2.147,-.22,.1),(.96,-.383,.557),(.953,-1.368,.606),101)
    tail+=curve(tail[-1],(.949,-2.225,.654),(1.609,-2.373,.687),(2.014,-1.926,.681),83)[1:]
    braid(tail[:0:-1]+path)
    p=tail[-1]
    direction=(p-tail[-4]).normalized()
    shaft(p-.237*direction,p+.103*direction,.192,leather,.031)
    for j in (-.184,.037):
        shaft(p+j*direction,p+(j+.04)*direction,.203,gold,.011)
    for j,c in enumerate(fibers):
        delta=V((.103*(j-1),-.079*(j-1),.039*(j-1)))
        shaft(p+.06*direction+delta*.53,p+.329*direction+delta,.079,c,.022)
    # Straps cross all three laid turns at the same angle.
    q=turn(-.804)
    anchor=V((-1.215,1.163,.205))
    def local(x,y,z):
        return anchor+q@V((x,y,z))
    mint(local(0,0,0),1.253,.65,.563,.174,leather,.115,q)
    mint(local(0,0,.194),1.249,.539,.217,.134,rose,.061,q)
    for i in (-1,1):
        mint(local(0,.238*i,.279),1.179,.043,.038,.017,gold,.009,q)
        orb(local(i*.487,0,.323),.061,gold)
    disk(local(0,0,.304),.258,.126,brass,.023,n=10)
    star(local(0,0,.402),.186,edge)
    for j in (61,67,73):
        d=(tail[j+1]-tail[j-1]).normalized()
        rim(tail[j],.186,.059,leather,d.to_track_quat('Z','Y'),n=48)
    render(512,512,samples=20)


if job=='rope':
    lasso()



def scales(group=None):
    # The axis of the pedestal leans away from the lens so the top of each
    # bowl reads as an ellipse while the two suspension points remain level.
    up=turn((-1.321,0,0))
    def foot(y,r,d,col,b=.026):
        disk((0,y,-.18-.191*y),r,d,col,b,up)
    for y,r,d,col in [(-2.06,1.015,.217,patina),(-1.961,1.109,.164,gold),
                      (-1.833,1.035,.174,walnut),(-1.709,.923,.143,brass),
                      (-1.643,.825,.096,edge),(-1.577,.647,.188,ink)]:
        foot(y,r,d,col)
    shaft((0,-1.51,.124),(0,1.937,-.517),.155,brass,.027)
    foot(-1.012,.212,.957,marine)
    for y,r in [(-1.413,.404),(-1.28,.304),(-.648,.273),(-.503,.221),(.796,.208),(1.046,.27)]:
        foot(y,r,.119,gold)
    orb((0,-.314,-.072),(.244,.311,.244),brass)
    foot(1.883,.204,.205,patina)
    orb((0,2.145,-.597),.228,gold)
    # The shelf display mounts these same castings in articulated groups.
    if group:group('stand')
    # Bowed beam with scroll ends, a central star and a tapered pointer.
    upper=[(-1.741,1.279),(-1.617,1.472),(-.997,1.564),(-.357,1.668),
           (0,1.813),(.357,1.668),(.997,1.564),(1.617,1.472),(1.741,1.279)]
    lower=[(1.494,1.241),(.915,1.244),(.328,1.224),(0,1.101),
           (-.328,1.224),(-.915,1.244),(-1.494,1.241)]
    cut((0,0,-.144),(upper+lower)[::-1],.276,brass,.043)
    wire([(x,y,-.003) for x,y in upper],.033,edge)
    if group:group('beam')
    for s in (-1,1):
        sphere=V((s*1.602,1.272,-.021))
        orb(sphere,.18,gold)
        rim(sphere+V((0,-.145,-.02)),.158,.067,copper)
        rim(sphere+V((0,-.239,.05)),.135,.044,gold)
        # Three brass suspension wires and a stepped, open pan.
        pan=V((s*1.602,-.794,.054))
        lathe(pan,[(-.31,.21),(-.24,.429),(-.14,.651),(.038,.788),(.076,.8),
                   (.076,.688),(-.053,.56),(-.126,.33),(-.126,.206)],
              brass,.018,up,n=72)
        rim(pan+up@V((0,0,.076)),.752,.062,edge,up,n=80)
        disk(pan+up@V((0,0,-.307)),.279,.112,gold,.021,up)
        for a in (pi/2,pi,0):
            location=pan+up@V((.719*cos(a),.719*sin(a),.131))
            anchor=sphere+V((0,-.284,.014))
            if group:
                # Bow the display arms around the enamel cup and duck.
                path=[]
                for i in range(33):
                    t=i/32
                    pt=anchor.lerp(location,t)
                    offset=V((.719*cos(a),0,-.696*sin(a)))
                    u=max(0,1-t/.40)
                    sweep=1-u*u
                    path.append(pt+offset*(sweep*(1+(1-t)*.065)-t))
                wire(path,.039,gold,n=16)
            else:
                shaft(anchor,location,.039,gold,.01,16)
            orb(location,.074,copper)
            orb(location+V((0,.033,.019)),.056,edge)
        if group:group('left' if s<0 else 'right')
    cut((0,1.086,.084),[(0,-.685),(.131,.136),(-.131,.136)],.117,gold,.021)
    if group:group('pointer')
    for r,z,col in [(.436,.081,copper),(.398,.166,gold),(.30,.237,marine)]:
        disk((0,1.384,z),r,.146,col,.036,n=48)
    star((0,1.384,.352),.254,edge,.102)
    if group:
        group('hub')
        return
    render(512,512,samples=24)


if job=='scales':
    scales()



def parachute():
    # Inflated radial gores with a vent cap, scalloped skirt and sewn tapes.
    coral=paint('Vermilion silk','e51232',0,.47,(71,.004,'ff5731',ALL),.14)
    cream=paint('Sailcloth','fff6df',0,.62,(58,.006,'fffdfa',ALL))
    skirt=paint('Underside','9e1b2f',.012,.66)
    twine=paint('Woven cords','874629',.117,.445,(48,.003,'ffda8c',ALL))
    def canopy_point(k,x,v):
        a=-pi/2+(k+x)*pi/5
        th=.045+v*1.584
        puff=max(0,sin(pi*x))**.69
        radius=sin(th)*(2.193+.168*puff)
        h=.203+2.071*cos(th)+.142*puff*sin(th)
        h+=.19*cos(a)*v+.139*puff*v**6
        return V((radius*sin(a),h,radius*cos(a)))
    n,m=16,24
    for k in range(10):
        verts=[canopy_point(k,i/n,j/m) for i in range(n+1) for j in range(m+1)]
        faces=[]
        for i in range(n):
            for j in range(m):
                a=i*(m+1)+j
                faces.append((a,a+1,a+m+2,a+m+1))
        mesh(verts,faces,coral if k%2==0 else cream,smooth=True)
        wire([canopy_point(k,0,j/m) for j in range(m+1)],.016,skirt)
        wire([canopy_point(k,i/n,1) for i in range(n+1)],.039,brass)
        wire([canopy_point(k,i/n,.957) for i in range(n+1)],.014,edge)
    orb((0,2.301,0),(.292,.098,.293),gold)
    # Suspension lines terminate at an empty eye for the live landing pin.
    for k in range(6):
        p=canopy_point(k,0,1)
        side=1 if p.x>0 else -1
        anchor=V((side*.118,-1.947,.122))
        shaft(p,anchor,.045,twine,.014,16)
        shaft(p,p.lerp(anchor,.068),.066,brass,.018)
        orb(p,.074,edge)
    rim((0,-2.191,.142),.172,.069,gold)
    mint((0,-1.947,.175),.461,.327,.278,.102,ink,.048)
    mint((0,-1.951,.302),.371,.229,.086,.059,brass,.023)
    for i in (-1,1):
        orb((i*.109,-1.951,.361),.045,edge)
    render(512,512,samples=24)


if job=='parachute':
    parachute()

