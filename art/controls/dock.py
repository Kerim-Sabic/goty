"""Five working navigation studies. Uses the same brass, lens and light as the keys."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from forge import *
from math import radians

def lacquer(label,base,glow):
    return enamel(label,base,.21,.4,[(0,'05162F'),(.18,base),(.62,base),(.93,glow),(1,'B1EAFB')],True)
jade=lacquer('Glazed jade','09576A','23C3BF')
ocean=lacquer('Indigo terrace','102944','265685')
night=lacquer('Blue steel','091529','1D4562')
cherry=lacquer('Cherry silk','982349','F45255')
copper=enamel('Cast umber','955225',.5,.32)
bone=enamel('Carved ivory','FFF6B2',.19,.33)
aqua=enamel('Lagoon glass','12DBD2',.38,.22)
verm=enamel('Sealing wax','E83425',.06,.35)
sun=enamel('Solar yellow','FFBC0E',.13,.32)
lapis=enamel('Ultramarine','156CCE',.19,.31)
leaf=enamel('Celadon','24C58F',.18,.37)
white=enamel('Sky light','EAFBFF',.15,.32)

def begin(w=64,h=64):
    for obj in list(s.objects):
        if obj.type=='MESH':b.data.objects.remove(obj,do_unlink=True)
    s.render.resolution_x=int(w*args.scale)
    s.render.resolution_y=int(h*args.scale)
    s.camera.data.ortho_scale=max(w,h)*.04
def render(name):
    s.render.filepath=str((out/('dock-'+name+'.webp')).resolve())
    b.ops.render.render(write_still=True)
def plate(label,w,h,y,z,surface,trim=brass,kind='pebble',r=14,x=0):
    profile=[(0,z,0),(.18,z+1,0),(.83,z+2.55,1),(1.65,z+2.9,1),
             (2.13,z+2.72,2),(2.66,z+2.77,0),(3.6,z+4.1,3),
             (5,z+4.53,3),(8.1,z+4.64,3)]
    casting(label,w,h,r,y,profile,kind,[ink,trim,copper if trim==brass else sapphire,surface],x)
def chip(points,z,t,mt,edge=.95):
    n=len(points)
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    mesh=b.data.meshes.new('Inlay')
    mesh.from_pydata([(x*.04,y*.04,h*.04) for h in (z,z+t) for x,y in points],[],faces)
    mesh.materials.append(mt)
    item=b.data.objects.new('Inlay',mesh)
    s.collection.objects.link(item)
    bevel=item.modifiers.new('Round the edge','BEVEL')
    bevel.width=edge*.04
    bevel.segments=4
    item.modifiers.new('Polish','WEIGHTED_NORMAL')
def bead(x,y,z,r,mat):
    b.ops.mesh.primitive_uv_sphere_add(segments=36,ring_count=24,radius=r*.04,location=(x*.04,y*.04,z*.04))
    b.context.object.data.materials.append(mat)
    b.ops.object.shade_smooth()
def disc(x,y,z,r,mat):
    casting('Stud',r*2,r*2,r,y,[(0,z,0),(.03*r,z+.45*r,0),(.2*r,z+.61*r,0),(.42*r,z+.65*r,0)],'coin',[mat],x)
def sparkle(x,y,z,r,mt,count=4,angle=pi/2):
    chip([(x+cos(angle+i*pi/count)*r*(.53 if i%2 else 1),y+sin(angle+i*pi/count)*r*(.53 if i%2 else 1))
        for i in range(2*count)],z,2.9,mt,.65)

# Keep the oblique edge key outside the frame, also on full-width metal.
for lamp in s.objects:
    if lamp.type=='LIGHT' and lamp.location.x < -6:
        lamp.location.x=-10.5
        lamp.location.z=3
        lamp.rotation_euler=(-lamp.location).to_track_quat('-Z','Y').to_euler()

# 1. A fluted pier spans all four seats. The active seat is a lantern.
begin(392,80)
plate('Harbour rail',420,92,-7,0,ocean,brass,r=7)
for x in [-98,0,98]:
    casting('Channel',2.8,48,1,0,[(0,5,0),(.7,5.8,1)],'pebble',[ink,sapphire],x)
    for y in [-27,27]:disc(x,y,5,1.72,brass)
render('pier')
begin(98,80)
plate('Glow',92,76,0,0,jade,brass,'shield',18)
for x in [-36,36]:sparkle(x,9,6,4.1,goldlight)
render('lantern')
# 2. Freestanding ceramic pontoons.
for active in [False,True]:
    begin(96,80)
    plate('Pontoon',93,74,0,0,jade if active else night,brass if active else steel,'pebble',22)
    if active:
        for x in [-32,32]:disc(x,4,5,2.6,goldlight)
    render('float' if not active else 'afloat')
# 3. Navigator's graduated bezels.
for active in [False,True]:
    begin()
    plate('Medallion',60,60,0,0,jade if active else night,brass if active else steel,'coin',30)
    if active:
        for i in range(12):
            a=pi*i/6
            disc(25*cos(a),25*sin(a),4.5,1.68 if i%3==0 else .8,bone if i%3==0 else brass)
    render('seal' if not active else 'compass')
# 4. Cloth and turned brass on a guild banner.
begin(98,84)
for x,y,z,clr in [(44,39,0,ink),(43,38,1.6,brass),(40,36,3.2,cherry)]:
    chip([(-x,4-y),(0,11-y),(x,4-y),(x,y),(-x,y)],z,1.9,clr,.74)
for x in [-31,31]:disc(x,29,6,2.7,goldlight)
render('banner')
# 5. One curved indigo case, inlaid selection with an open sapphire setting.
begin(392,80)
plate('Hull',390,78,0,0,night,steel,r=29)
for x in [-98,0,98]:
    for y in [-11,11]:disc(x,y,4.6,1.1,steel)
    sparkle(x,0,4.6,3,sapphire)
render('case')
begin(94,78)
plate('Shell',90,74,.25,0,jade,brass,r=26)
for dx in [-1,1]:
    chip([(dx*40,3),(dx*35,11),(dx*40,19)],5,1.5,goldlight,.18)
render('shell')

# New sculpted icons, without type or baked labels. Read at 32 logical points.
begin()
for x,slope,mt in [(-17,5,leaf),(0,-5,aqua),(17,5,leaf)]:
    for r,h,z,mat in [(9,21,0,brass),(7.4,19,2.2,bone),(6,16,4,mt)]:
        chip([(x-r,-h-slope*.5),(x+r,-h+slope*.5),(x+r,h+slope*.5),(x-r,h-slope*.5)],z,2.6,mat,.7)
disc(0,1,6.3,16.3,brass)
disc(0,1,9,13.6,night)
chip([(-7,21),(-5,-1),(6,3)],19,2.7,verm,.6)
chip([(-5,-1),(6,3),(7,-18)],19,2.5,white,.65)
bead(0,1,21.5,3.4,sun)
render('map')
begin()
for d,z,t,mt in [(1,0,5,copper),(.99,4.1,4,brass),(.85,7.2,4,sun),(.61,10.9,3,bone)]:
    chip([(-5+d*x,d*y) for x,y in [(-17,-27),(32,0),(-17,27)]],z,t,mt,1.95)
render('play')
begin()
for x,y,z,n,mt in [(-15,5,0,.59,verm),(15,5,0,.59,leaf),(0,-1,6,.97,lapis)]:
    for m,d,c in [(1.05,0,copper),(1,2,goldlight),(.84,4,mt)]:
        chip([(x+u*m*n,y+v*m*n) for u,v in [(0,-28),(17,-15),(20,17),(0,25),(-20,17),(-17,-15)]],z+d,3.3,c,1.15)
    if not x:sparkle(x,1,z+8,14,bone,5)
render('crew')
begin()
chip([(-9,5),(23,5),(26,15),(23,23),(16,28),(6,29),(-3,23)],0,7,verm,2)
for x,y,r in [(0,20,8),(9,22,7),(17,21,7),(21,16,6),(22,11,5)]:bead(x,y,6,r,verm)
for mt,r,z in [(brass,20,6),(steel,19,8)]:
    bead(-2,0,z,r,mt)
chip([(-24,1),(20,1),(20,6),(-24,6)],28,3.1,goldlight,1)
chip([(-20,-25),(16,-25),(17,1),(-21,1)],20,7.9,ink,2)
chip([(-21,-20),(-2,-27),(17,-20),(19,-5),(-2,-10),(-23,-5)],26.5,4.6,steel,1.2)
for x in [-13,-5,3,11]:
    y=-3+abs(x+2)*.27
    chip([(x-1.9,y-18),(x+1.9,y-18),(x+1.9,y-7),(x-1.9,y-7)],30.98,1.8,night,1)
chip([(-5,5),(1,5),(0,20),(-4,20)],28,3,goldlight,1)
render('hero')
