"""Small manufactured forms for the shared 15-degree comparison studio."""
from contextlib import contextmanager
from math import sin, cos, pi, tau, radians, atan2, sqrt
import bpy
from mathutils import Vector,Matrix,Euler
import studio

INK='!1D2035'
RUBBER='!303047'
WARM='FFF3D5'
WHITE='FBFDFF'
STEEL='*C7DCE5'
GOLD='*FFBE34'
HONEY='FFB61C'
CORAL='FF474A'
RED='D41D38'
TEAL='15C5BC'
DEEP='1A4B66'
PLUM='603493'
OCEAN='1467DB'
TAN='C9753E'
WALNUT='743825'
JADE='1AA474'
PALE='90E3D7'
MINT='43D787'

parts=[]
tints={}
transform=Matrix.Identity(4)

def color(code):
    if code in tints:
        return tints[code]
    hue='#'+code[-6:]
    if code.startswith('!'):
        mat=studio.matte('Rubber '+hue,hue,.69)
    else:
        glossy=code.startswith('=')
        metallic=code.startswith('*')
        mat=studio.enamel('Glaze '+hue,hue,.179 if glossy or metallic else .334,
                          .614 if glossy else .237,.74 if code.startswith('+') else 0)
        if metallic:
            node=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            node.inputs['Metallic'].default_value=.71
    tints[code]=mat
    return mat

@contextmanager
def at(x=0,y=0,z=0,rx=0,ry=0,rz=0,scale=1):
    global transform
    old=transform
    transform=old@Matrix.Translation((x,y,z))@Euler((rx,ry,rz)).to_matrix().to_4x4()@Matrix.Scale(scale,4)
    try:
        yield
    finally:
        transform=old

def part(ob,c):
    ob.data.materials.append(color(c))
    ob.matrix_world=transform@ob.matrix_world
    parts.append(ob)
    return ob

def mesh(c,v,f,r=0,smooth=False,name='Moulding'):
    ob=studio.mesh_object(name,v,f,subsurf=0,smooth=(smooth or r>0))
    if r:
        bevel=ob.modifiers.new('Rounded edges','BEVEL')
        bevel.width=r
        bevel.segments=6
        bevel.limit_method='ANGLE'
        bevel.angle_limit=.38
        bevel.harden_normals=True
        normal=ob.modifiers.new('Planar normals','WEIGHTED_NORMAL')
        normal.keep_sharp=True
    return part(ob,c)

def box(c,x,y,z,w,d,h,r=.009,taper=1):
    v=[(x+w*i*k/2,y+d*j*k/2,t) for k,t in ((1,z),(taper,z+h))
       for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    f=[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    return mesh(c,v,f,min(r,min(w,d,h)*.492),name='Rounded block')

def ball(c,x,y,z,w,d=None,h=None):
    with at(x,y,z):
        ob=part(studio.uv_sphere('Soft profile',segments=48,rings=32),c)
        ob.scale.x*=w
        ob.scale.y*=d or w
        ob.scale.z*=h or w
        return ob

def turn(c,profile,n=64,r=0,smooth=True,cap=True):
    # Meridional profile from the underside up the outside and back down the inside.
    v=[(rad*cos(tau*i/n),rad*sin(tau*i/n),z) for rad,z in profile for i in range(n)]
    f=[(i+j*n,(i+1)%n+j*n,(i+1)%n+(j+1)*n,i+(j+1)*n)
       for j in range(len(profile)-1) for i in range(n)]
    if cap:
        f.extend([tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))])
    return mesh(c,v,f,r,smooth,'Turned shell')

def disk(c,x,y,z,w,h,top=None,n=48,r=.004):
    with at(x,y,z):
        return turn(c,[(w,0),(w if top is None else top,h)],n,min(r,w*.19,h*.435),n>=18)

def pin(c,p,q,w,end=None,n=24,r=.002):
    global transform
    v=Vector(q)-Vector(p)
    prev=transform
    transform=prev@Matrix.Translation(p)@v.to_track_quat('Z','Y').to_matrix().to_4x4()
    disk(c,0,0,0,w,v.length,end,n,r)
    transform=prev

def tube(c,path,r,n=12):
    pts=[Vector(p) for p in path]
    side=Vector((0,1,0))
    v,f=[],[]
    for j,p in enumerate(pts):
        tangent=(pts[min(j+1,len(pts)-1)]-pts[max(j-1,0)]).normalized()
        if abs(side.dot(tangent))>.995:
            side=Vector((1,0,0)) if abs(tangent.x)<.85 else Vector((0,0,1))
        side=(side-tangent*side.dot(tangent)).normalized()
        axis=tangent.cross(side)
        radius=r if isinstance(r,(float,int)) else r[j]
        for i in range(n):
            a=tau*i/n
            v.append(p+radius*(side*cos(a)+axis*sin(a)))
            if j>0:
                x=(j-1)*n+i
                y=(j-1)*n+(i+1)%n
                f.append((x,y,y+n,x+n))
    f.extend((tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))))
    return mesh(c,v,f,0,True,'Swept profile')

def sweep(c,p,q,u,v,r,end=None,n=16):
    ws=[]
    path=[]
    for i in range(29):
        t=i/28
        path.append(Vector(p)*(1-t)**3+Vector(q)*3*t*(1-t)**2+Vector(u)*3*(1-t)*t**2+Vector(v)*t**3)
        ws.append(r+(r if end is None else end)*t-r*t)
    return tube(c,path,ws,n)

def ring(c,x,y,z,w,r,n=72):
    m=12
    v=[(x+(w+r*cos(b))*cos(a),y+(w+r*cos(b))*sin(a),z+r*sin(b))
       for i in range(n) for j in range(m) for a,b in [(i*tau/n,j*tau/m)]]
    f=[(i*m+j,((i+1)%n)*m+j,((i+1)%n)*m+(j+1)%m,i*m+(j+1)%m)
       for i in range(n) for j in range(m)]
    return mesh(c,v,f,0,True,'Rounded trim')

def bezel(c,x,y,z,w,r):
    with at(x,y,z,rx=pi/2):
        ring(c,0,0,0,w,r)

def button(c,x,y,z,w,h=.017):
    pin(c,(x,y+h,z),(x,y,z),w,n=48,r=min(.004,.339*h))

def panel(c,profile,y,d,r=.004):
    if sum(x*h2-x2*h for (x,h),(x2,h2) in zip(profile,profile[1:]+profile[:1]))<0:
        profile=profile[::-1]
    n=len(profile)
    vs=[(x,b,z) for b in (y+d/2,y-d/2) for x,z in profile]
    fs=[tuple(reversed(range(n))),tuple(range(n,n*2))]
    fs.extend((i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n))
    return mesh(c,vs,fs,r,False,'Pressed side')

def finish(build,axis,meters,yaw):
    parts.clear()
    tints.clear()
    build()
    # Fit on evaluated bevels, not the unrounded control cage.
    graph=bpy.context.evaluated_depsgraph_get()
    cooked=[(ob,bpy.data.meshes.new_from_object(ob.evaluated_get(graph)))
            for ob in parts if ob.modifiers]
    for ob,data in cooked:
        ob.modifiers.clear()
        ob.data=data
    pts=studio.world_points(parts)
    lo,hi=pts.min(axis=0),pts.max(axis=0)
    i={'height':2,'length':0}[axis]
    per=meters/float(hi[i]-lo[i])
    centre=Vector(((lo[0]+hi[0])*.5,(lo[1]+hi[1])*.5,lo[2]))
    rotation=Matrix.Rotation(radians(yaw),4,'Z')
    for ob in parts:
        ob.matrix_world=rotation@Matrix.Translation(-centre)@ob.matrix_world
    return {'objects':list(parts),'real':{'metersPerUnit':per},
            'sizeMM':[round(float(w)*1000*per,2) for w in hi-lo]}
