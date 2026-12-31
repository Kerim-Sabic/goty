"""Original Witlands hardware. Run from the repository root with Blender 5.2."""
import bpy as b, math, pathlib, sys
from mathutils import Vector
from math import pi, sin, cos
import argparse
cli=argparse.ArgumentParser()
cli.add_argument('--out',default='.cache/buttons')
cli.add_argument('--shapes',default='pebble,shield,wing,casket')
cli.add_argument('--colors',default='gold')
cli.add_argument('--samples',type=int,default=18)
cli.add_argument('--scale',type=int,default=4)
args=cli.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
out=pathlib.Path(args.out).resolve()
out.mkdir(parents=True,exist_ok=True)
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
pref=b.context.preferences.addons['cycles'].preferences
ds=pref.get_devices_for_type('OPTIX')
if any(d.type=='OPTIX' for d in ds):
    pref.compute_device_type='OPTIX'
    for d in ds:d.use=d.type=='OPTIX'
    s.cycles.device='GPU'
s.cycles.samples=args.samples
s.cycles.use_denoising=True
s.cycles.max_bounces=4
s.render.film_transparent=True
s.render.resolution_percentage=100
s.render.image_settings.file_format='WEBP'
s.render.image_settings.color_mode='RGBA'
s.render.image_settings.quality=99
s.view_settings.view_transform='Standard'
s.world=b.data.worlds.new('Sky fill')
s.world.color=(.34,.415,.55)
b.ops.object.camera_add(location=(0,0,22))
s.camera=b.context.object
s.camera.data.type='ORTHO'
for point,size,depth,energy,color in [
    ((-5,6,8),6,2,700,(1,.91,.71)),((5,2,6),4,7,340,(.64,.81,1)),
    ((1,8,1.8),14,1,420,(1,1,1)),((-2,-7,1),8,1,155,(1,.64,.46)),
    ((-7,0,1.5),1,6,112,(.90,.94,1))]:
    b.ops.object.light_add(type='AREA',location=point)
    light=b.context.object
    light.rotation_euler=(-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.energy=energy
    light.data.shape='RECTANGLE'
    light.data.size=size
    light.data.size_y=depth
    light.data.color=color

def rgb(code):
    return tuple(((int(code[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)

def enamel(name,base,metal=.24,rough=.35,colors=None,freckle=False):
    m=b.data.materials.new(name)
    m.use_nodes=True
    ns=m.node_tree.nodes
    link=m.node_tree.links.new
    bs=ns.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=rgb(base)
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    if colors:
        coord=ns.new('ShaderNodeTexCoord')
        axis=ns.new('ShaderNodeSeparateXYZ')
        ramp=ns.new('ShaderNodeValToRGB')
        e=ramp.color_ramp.elements
        e[0].color=rgb(colors[0][1])
        e[1].color=rgb(colors[-1][1])
        for x,c in colors[1:-1]:e.new(x).color=rgb(c)
        link(coord.outputs['Generated'],axis.inputs[0])
        link(axis.outputs['Y'],ramp.inputs[0])
        link(ramp.outputs[0],bs.inputs['Base Color'])
        if freckle:
            if name=='Fired enamel' and base=='FFCA08':
                bs.inputs['Emission Strength'].default_value=.21
                link(ramp.outputs[0],bs.inputs['Emission Color'])
            noise=ns.new('ShaderNodeTexNoise')
            noise.inputs['Scale'].default_value=28
            noise.inputs['Detail'].default_value=2
            bump=ns.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value=.12
            bump.inputs['Distance'].default_value=.006
            link(coord.outputs['Object'],noise.inputs[0])
            link(noise.outputs['Fac'],bump.inputs['Height'])
            link(bump.outputs['Normal'],bs.inputs['Normal'])
    return m

# Units are painted points. The camera sees a set of turned profiles head-on.
def outline(w,h,r,shape):
    if shape=='coin':
        return [(w*.5*cos(i*pi/48),h*.5*sin(i*pi/48)) for i in range(96)]
    r=min(h*.5-.02,w*.5-.02,max(.5,r))
    if shape=='wing':
        a=w*.5
        b=h*.5
        return [(x,y) for sign in (1,-1) for x,y in
            [(a*sign,0),((a-6)*sign,(b-7)*sign),((a-11)*sign,(b-2)*sign),
             ((a-20)*sign,b*sign),((20-a)*sign,b*sign),((11-a)*sign,(b-2)*sign),
             ((6-a)*sign,(b-7)*sign)]]
    pts=[]
    for x,y,d in [(1,1,0),(-1,1,pi/2),(-1,-1,pi),(1,-1,1.5*pi)]:
        for i in range(13):
            t=i*pi/24+d
            co,si=cos(t),sin(t)
            if shape=='shield':
                co=math.copysign(abs(co)**1.56,co)
                si=math.copysign(abs(si)**1.56,si)
            pts.append(((w*.5-r)*x+r*co,(h*.5-r)*y+r*si))
    return pts

def casting(name,w,h,r,cy,profile,shape,materials,cx=0):
    verts=[]; faces=[]; slots=[]
    for j,(step,z,idx) in enumerate(profile):
        points=outline(w-2*step,h-2*step,r-step,shape)
        n=len(points)
        for x,y in points:verts.append(((cx+x)*.04,(cy+y)*.04,z*.04))
        if j:
            for i in range(n):
                a=n*(j-1)+i
                c=n*(j-1)+(i+1)%n
                faces.append((a,c,c+n,a+n)); slots.append(idx)
    faces.append(tuple(range(len(verts)-n,len(verts)))); slots.append(idx)
    mesh=b.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    for mat in materials:mesh.materials.append(mat)
    for face,slot in zip(mesh.polygons,slots):face.material_index=slot
    obj=b.data.objects.new(name,mesh)
    s.collection.objects.link(obj)
    return obj

def jewel(x,y,size,z,rim,gem,shape='shield'):
    casting('Inset',size,size,size/2,y,[(0,z,0),(.8,z+.9,0),(1.65,z+1,1),(2.5,z+2,1)],shape,[rim,gem],x)
    pts=[(x-size*.32,y,z+1.8),(x,y-size*.32,z+1.8),(x+size*.32,y,z+1.8),(x,y+size*.32,z+1.8),(x-.3,y+.1,z+3)]
    m=b.data.meshes.new('Cut stone')
    m.from_pydata([(a*.04,b*.04,c*.04) for a,b,c in pts],[],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)])
    m.materials.append(gem)
    s.collection.objects.link(b.data.objects.new('Gem',m))

colors={
 'gold':('461B0B','C26002','FF9800','FFCA08','FFE184'),
 'blue':('071531','142E5B','0D2951','144378','3674B7'),
 'slate':('081325','10233A','112A46','193758','2E557D'),
 'danger':('440D12','841522','AF1524','C82F32','ED604D'),
 'bone':('452112','A75C16','E6B060','FFDB91','FFEEC1'),
 'ivory':('3F1C0C','BC7022','E9C176','FFE8BA','FFF9E7'),
 'amethyst':('1F0B57','361A81','4929C2','5E39D9','785BF2'),
 'ruby':('330A1B','7C1029','770626','C0193D','E94A53'),
 'ocean':('06152A','093375','0A2470','1153AC','318DBF'),
 'disabled':('122738','334B63','62819C','829DB1','A1C0D6'),
}
brass=enamel('Turned brass','FFB421',.76,.26,[(0,'B75A02'),(.28,'FFB91B'),(.5,'CB6804'),(.77,'FFCF46'),(1,'FFF091')])
goldlight=enamel('Gold bevel','FFE283',.54,.26)
steel=enamel('Blue steel','A4CBED',.6,.32)
ink=enamel('Enamel line','071124',.18,.45)
amber=enamel('Honey jewel','E37002',.6,.29)
sapphire=enamel('Sapphire','155C92',.55,.21)
for color in args.colors.split(',') if __name__=="__main__" else ():
    edge,bottom,lo,mid,hi=colors[color]
    flank=enamel('Outer lip',edge,.32,.36)
    body=enamel('Body',bottom,.26,.34,[(0,bottom),(.14,lo),(.8,mid),(1,hi)])
    face=enamel('Fired enamel',mid,.10,.51,[(0,lo),(.42,mid),(.67,mid),(1,hi)],True)
    trim=brass if color=='gold' else steel
    light=goldlight if color=='gold' else steel
    for shape in args.shapes.split(','):
        for o in list(s.objects):
            if o.type=='MESH':b.data.objects.remove(o,do_unlink=True)
        w,h,r={'stone':(104,144,17),'answer':(168,116,21),'key':(46,64,10),
               'tile':(94,68,13)}.get(shape,(64 if shape=='coin' else 252,64,0))
        s.render.resolution_x=w*args.scale
        s.render.resolution_y=h*args.scale
        s.camera.data.ortho_scale=max(w,h)*.04
        r=r or {'pebble':28,'shield':16,'wing':14,'casket':18,'bar':15,'coin':32}[shape]
        shoe=brass if color=='gold' else body
        parchment=shape in ('key','tile','stone')
        if parchment:shoe=enamel('Carved edge','C58031',.17,.44,[(0,'84410C'),(.35,'C48535'),(.75,'EBB65E'),(1,'FECE73')])
        casting('Foot',w-2,h-2,r,-.25,[(.6,0,0),(0,1,0),(.45,2,0),(1.8,3,1),(3,3.5,2),(5.5,5,1)],shape,[flank,shoe,body])
        casing=[flank,body,trim,light,face]
        if shape in ('shield','wing','coin'):
            casing[2]=brass if color!='disabled' else steel
            casing[3]=goldlight if color!='disabled' else steel
        shape_params=[(0,4,0),(.5,5,1),(1.4,6,2),(2.65,6.5,3),(3.5,6.48,2),(4.5,6.1,0),
                     (5,6.6,1),(6.65,8.3,4),(8.2,8.9,4),(11.5,9.24,4),(15,9.32,4)]
        if shape in ('stone','answer'):
            casing=[flank,body,brass,goldlight,face]
            shape_params=[(0,4,0),(.8,5,1),(1.9,6.8,2),(3,7.1,3),(4.5,7.1,2),(5,6.95,0),
                          (6,7.5,4),(8.1,8.75,4),(11,9.25,4),(15,9.5,4)]
        if shape in ('key','tile'):
            casing=[flank,shoe,brass,goldlight,face]
            shape_params=[(0,3.4,0),(.5,4.4,1),(1.3,5,2),(2,6.7,3),(2.9,7.9,4),(4.7,8.8,4),(8.3,9.12,4)]
        if shape=='pebble':
            shape_params=[(0,4,0),(.6,5,1),(2.2,6.7,2),(3,7.4,3),(5.1,8.6,4),(7,9.1,4),(12,9.23,4)]
        casting('Crown',w-3,h-8,r-1,2.6,shape_params,shape,casing)
        if shape in ('shield','casket','wing'):
            for sign in (-1,1):
                jewel((w/2-(15 if shape=='wing' else 14))*sign,2.6,12 if shape=='wing' else 9.8,9.4,brass if color!='disabled' else steel,
                      sapphire if color=='gold' and shape=='wing' else amber if color=='gold' else ink,'coin' if shape=='casket' else 'shield')
        if shape in ('stone','answer'):
            for x in (-1,1):
                for y in (-1,1):
                    casting('Brass tack',5.25,5.25,2.625,2.6+(h*.5-15)*y,
                            [(0,9.7,0),(.5,10,1),(1,10.6,1),(1.9,11.1,2)],
                            'coin',[flank,brass,goldlight],(w*.5-11)*x)
        s.render.filepath=str(out/(shape+'-'+color+'.webp'))
        b.ops.render.render(write_still=True)
