"""Small-scale wood, ceramic and stone shapes for the Witlands dioramas."""
from contextlib import contextmanager
from math import sin, cos, tau, asin, sqrt, pi
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache/models/realm'
CACHE.mkdir(parents=True, exist_ok=True)
OUT = ROOT / 'assets/realm'
OUT.mkdir(parents=True, exist_ok=True)

# One unit is the circumradius. These six shared vertices set the tile footprint.
R = sqrt(3)/2
SPAN = 2*R/.90
PITCH = asin(.28*SPAN)
HEX = [(cos(pi/2+i*tau/6), sin(pi/2+i*tau/6)) for i in range(6)]
GOLD = '*FFB619'
CREAM = 'FFF0CE'
INK = '252343'
WOOD = '813E2C'
LIGHTWOOD = 'D87F40'
chroma = ['FF4939','753CFF','08BD8B','1478F4','FF8519','AFEA0A','FF4188','00C3E8']
shade = ['BA1C27','5122AB','008366','1343B5','D94B08','5B9F02','C00D56','0075AA']
shine = ['FF7756','975FFF','43DE99','3396FF','FFB535','DBFA45','FF7FAB','45F0FA']
data = {}
materials = {}
matrix = Matrix.Identity(4)

def rgb(color):
    def linear(k):
        s = int(k,16)/255
        return s/12.92 if s<.04045 else ((s+.055)/1.055)**2.4
    return tuple(linear(color[i:i+2]) for i in (-6,-4))+(linear(color[-2:]),1.)

def material(color):
    if color in materials:
        return materials[color]
    m = bpy.data.materials.new(color)
    m.use_nodes = True
    tree = m.node_tree
    bs = tree.nodes.get("Principled BSDF")
    col = rgb(color)
    bs.inputs['Base Color'].default_value = col
    bs.inputs['Roughness'].default_value = .46
    bs.inputs['Specular IOR Level'].default_value = .28
    if '*' in color:
        bs.inputs['Metallic'].default_value = .54
        bs.inputs['Roughness'].default_value = .23
    if '!' in color:
        bs.inputs['Emission Color'].default_value = col
        bs.inputs['Emission Strength'].default_value = 1.3
    if '~' in color:
        coord = tree.nodes.new('ShaderNodeTexCoord')
        noise = tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 11.
        noise.inputs['Detail'].default_value = 3.5
        noise.inputs['Roughness'].default_value = .65
        tree.links.new(coord.outputs['Object'],noise.inputs['Vector'])
        ramp = tree.nodes.new('ShaderNodeValToRGB')
        for el,mult,pos in zip(ramp.color_ramp.elements,(.65,1.24),(.24,.76)):
            el.position = pos
            el.color = tuple(c*mult for c in col[:3])+(1,)
        tree.links.new(noise.outputs['Fac'],ramp.inputs[0])
        tree.links.new(ramp.outputs[0],bs.inputs['Base Color'])
        bump = tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .24
        bump.inputs['Distance'].default_value = .024
        tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        tree.links.new(bump.outputs[0],bs.inputs['Normal'])
    if '=' in color:
        bs.inputs['Roughness'].default_value = .16
        bs.inputs['Coat Weight'].default_value = .55
    materials[color] = m
    return m

@contextmanager
def place(x=0,y=0,z=0,s=1,rz=0,rx=0,ry=0):
    global matrix
    previous = matrix
    matrix = matrix @ Matrix.Translation((x,y,z)) @ Euler((rx,ry,rz)).to_matrix().to_4x4() @ Matrix.Scale(s,4)
    try:
        yield
    finally:
        matrix = previous

def solid(color,vertices,faces,edge=0,smooth=False):
    # Batch solids by edge radius so the renderer evaluates very few modifiers.
    batch = data.setdefault((round(edge*matrix.to_scale().x,4),smooth),([],[],[],{}))
    verts,polys,indices,slots = batch
    index = slots.setdefault(color,len(slots))
    start = len(verts)
    verts.extend(matrix @ Vector(p) for p in vertices)
    polys.extend(tuple(start+i for i in face) for face in faces)
    indices.extend([index]*len(faces))

def finish():
    for (edge,smooth),(verts,faces,ids,colors) in data.items():
        mesh = bpy.data.meshes.new("Carving")
        mesh.from_pydata(verts,[],faces,shade_flat=not smooth)
        for col in colors:
            mesh.materials.append(material(col))
        mesh.polygons.foreach_set('material_index',ids)
        mesh.update()
        obj = bpy.data.objects.new('Enamel',mesh)
        bpy.context.scene.collection.objects.link(obj)
        if edge:
            bevel = obj.modifiers.new('Polished edges','BEVEL')
            bevel.width = edge
            bevel.segments = 3
            bevel.limit_method = 'ANGLE'
            bevel.angle_limit = .38
            bevel.harden_normals = True
            bevel.use_clamp_overlap = False
    data.clear()

def layers(color,rings,edge=0):
    n = len(rings[0])
    f = [tuple(reversed(range(n)))]
    for j in range(len(rings)-1):
        for i in range(n):
            a = i+j*n
            b = (i+1)%n+j*n
            f.append((a,b,b+n,a+n))
    f.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    solid(color,[v for ring in rings for v in ring],f,edge)

def disc(color,x,y,z,r,h,top=None,n=16,edge=.005,a=0,ratio=1):
    if top is None:
        top = r
    edge = min(edge, min(top,r)*.14, h*.42)
    layers(color,[[(x+t*cos(a+i*tau/n),y+ratio*t*sin(a+i*tau/n),u) for i in range(n)]
                  for u,t in ((z,r),(z+h,top))],edge)

def box(color,x,y,z,w,d,h,edge=.008,taper=1):
    layers(color,[[(x+u*w*t/2,y+v*d*t/2,k) for (u,v) in ((-1,-1),(1,-1),(1,1),(-1,1))]
                  for k,t in ((z,1),(z+h,taper))],edge)

def rod(color,p,q,r,t=None,n=10):
    global matrix
    v = Vector(q)-Vector(p)
    saved = matrix
    matrix = saved @ Matrix.Translation(p) @ v.to_track_quat('Z','Y').to_matrix().to_4x4()
    disc(color,0,0,0,r,v.length,t,n,min(.002,r*.2))
    matrix = saved

def ring(color,x,y,z,r,t,n=40):
    verts,faces = [],[]
    for i in range(n):
        a = i*tau/n
        for j in range(8):
            b = j*tau/8
            verts.append((x+(r+t*cos(b))*cos(a),y+(r+t*cos(b))*sin(a),z+t*sin(b)))
            k = i*8+j
            u = i*8+(j+1)%8
            faces.append((k,(k+8)%(n*8),(u+8)%(n*8),u))
    solid(color,verts,faces,smooth=True)

def ico(sub):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1)
    bm.verts.index_update()
    spec = [tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return spec

SPHERES = {step: ico(step) for step in (1,2,3)}
def ball(color,x,y,z,r,d=None,h=None,detail=2,smooth=True):
    vs,fs = SPHERES[detail]
    solid(color,[(x+a*r,y+b*(d or r),z+c*(h or r)) for a,b,c in vs],fs,smooth=smooth)

def arch(color,x,y,z,w,h,depth=.018,edge=.004):
    poly = [(-w/2,0),(w/2,0)]+[(w/2*cos(i*pi/12),h-w/2+w/2*sin(i*pi/12)) for i in range(13)]
    layers(color,[[(x+p,v,z+q) for p,q in poly] for v in (y+depth/2,y-depth/2)],edge)

def scene_setup(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'OPTIX'
        prefs.get_devices()
        for device in prefs.devices:
            device.use = device.type == 'OPTIX'
        if any(d.use for d in prefs.devices):
            sc.cycles.device = 'GPU'
    except TypeError:
        sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.max_bounces = 4
    sc.cycles.diffuse_bounces = 2
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = 512
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'WEBP'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.quality = 96
    sc.view_settings.view_transform = 'Khronos PBR Neutral'
    sc.view_settings.exposure = -.45
    world = bpy.data.worlds.new("Sky")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (.63,.78,1,1)
    bg.inputs[1].default_value = .52
    sc.world = world
    cam = bpy.data.cameras.new("Survey")
    cam.type = 'ORTHO'
    cam.ortho_scale = SPAN
    cam.shift_y = .10
    sc.camera = bpy.data.objects.new("Survey",cam)
    sc.collection.objects.link(sc.camera)
    sc.camera.location = (0,-6*cos(PITCH),6*sin(PITCH))
    sc.camera.rotation_euler = (pi/2-PITCH,0,0)
    for name,p,energy,size,color in [('Sun',(-3,-3.5,5),600,2.65,(1,.84,.68)),
                                     ('Horizon',(2,3,3.4),390,2.4,(1,.94,.8)),
                                     ('Lake',(3,-2,1.5),105,3.5,(.53,.74,1))]:
        lamp = bpy.data.lights.new(name,'AREA')
        lamp.energy,lamp.shape,lamp.size,lamp.color = energy,'DISK',size,color
        obj = bpy.data.objects.new(name,lamp)
        obj.location = p
        obj.rotation_euler = (-Vector(p)).to_track_quat('-Z','Y').to_euler()
        sc.collection.objects.link(obj)
    return sc

def reset():
    for obj in list(bpy.context.scene.objects):
        if obj.type == 'MESH':
            mesh = obj.data
            bpy.data.objects.remove(obj,do_unlink=True)
            if not mesh.users:
                bpy.data.meshes.remove(mesh)

def write_matte(sc,path):
    """Render exact visible coverage. Red is roof, green is cloth, black occludes."""
    before = (sc.cycles.samples,sc.cycles.use_denoising,sc.view_settings.view_transform,
              sc.view_settings.exposure,sc.render.image_settings.file_format,sc.render.filepath)
    restore = []
    mat = {}
    for key,col in (('#',(1,0,0,1)),('@',(0,1,0,1)),('',(0,0,0,1))):
        m = bpy.data.materials.get('mask'+key) or bpy.data.materials.new('mask'+key)
        if not m.use_nodes or not m.node_tree.nodes.get('Emission'):
            m.use_nodes = True
            emission = m.node_tree.nodes.new('ShaderNodeEmission')
            emission.inputs[0].default_value = col
            m.node_tree.links.new(emission.outputs[0],m.node_tree.nodes.get('Material Output').inputs[0])
        mat[key] = m
    for obj in sc.objects:
        if obj.type != 'MESH':
            continue
        for slot in obj.material_slots:
            orig = slot.material
            restore.append((slot,orig))
            slot.material = mat[orig.name[0] if orig and orig.name[0] in '#@' else '']
    sc.cycles.samples = 8
    sc.cycles.use_denoising = False
    sc.view_settings.view_transform = 'Raw'
    sc.view_settings.exposure = 0
    sc.render.image_settings.file_format = 'PNG'
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for slot,original in restore:
        slot.material = original
    (sc.cycles.samples,sc.cycles.use_denoising,sc.view_settings.view_transform,
     sc.view_settings.exposure,sc.render.image_settings.file_format,sc.render.filepath) = before
