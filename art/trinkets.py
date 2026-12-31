"""Blender 5.2, run from repo root. Orthographic toy props for 32 to 96 point targets."""
import bpy as b, math as m, random, pathlib, sys
from mathutils import Vector
root = pathlib.Path('assets/icons').resolve()
root.mkdir(parents=True,exist_ok=True)
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
pref=b.context.preferences.addons['cycles'].preferences
devices=pref.get_devices_for_type('OPTIX')
if any(d.type=='OPTIX' for d in devices):
    pref.compute_device_type='OPTIX'
    for d in devices: d.use=d.type=='OPTIX'
    s.cycles.device='GPU'
s.cycles.samples=12
s.cycles.use_denoising=True
s.cycles.max_bounces=4
s.render.film_transparent=True
s.render.image_settings.file_format='WEBP'
s.render.image_settings.color_mode='RGBA'
s.render.image_settings.quality=96
s.render.resolution_percentage=100
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.world=b.data.worlds.new('Sky')
s.world.color=(.34,.52,.84)
b.ops.object.camera_add(location=(.28,-12,2.2))
s.camera=b.context.object
s.camera.data.type='ORTHO'
def aim(o): o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
aim(s.camera)
for p,c,w,r in [((-3,-4,6),(1,.82,.54),820,4),((3,-5,2),(.7,.87,1),250,3),((1,2,2),(1,.84,.48),410,2)]:
    b.ops.object.light_add(type='AREA',location=p)
    o=b.context.object
    o.data.energy=w
    o.data.color=c
    o.data.shape='DISK'
    o.data.size=r
    aim(o)
gold='FFA409'; brass='AE4A05'; butter='FFE17B'; ink='0B2247'; red='EE2132'; teal='0DAC91'; ice='98E7FF'; blue='1368D4'; milk='FFF3DC'; wood='89341D'
mats={}
def finish(o,col,bevel=0):
    if col not in mats:
        mat=b.data.materials.new(col)
        mat.use_nodes=True
        bs=mat.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Base Color'].default_value=tuple((int(col[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
        bs.inputs['Roughness'].default_value=.34
        if col in (gold,brass,butter,ice): bs.inputs['Metallic'].default_value=.56
        mats[col]=mat
    o.data.materials.append(mats[col])
    if bevel:
        mod=o.modifiers.new('Soft edges','BEVEL')
        mod.width=bevel
        mod.segments=4
        mod.harden_normals=True
        o.modifiers.new('Highlights','WEIGHTED_NORMAL')
    return o
def cube(c,p,d,r=0,a=0):
    b.ops.mesh.primitive_cube_add(size=1,location=p)
    o=b.context.object;o.dimensions=d
    b.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler[1]=a
    return finish(o,c,r)
def ball(c,p,d):
    b.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=20,location=p)
    o=b.context.object;o.scale=d
    for f in o.data.polygons:f.use_smooth=True
    return finish(o,c)
def disk(c,x,y,z,r,h=.18,n=32,a=0):
    b.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=h,location=(x,y,z),rotation=(m.pi/2,a,0))
    return finish(b.context.object,c,min(r*.18,h*.32))
def cut(c,points,y=0,h=.15,r=.036):
    data=b.data.meshes.new(c)
    n=len(points)
    data.from_pydata([(x,v,z) for v in (y-h/2,y+h/2) for x,z in points],[],[list(reversed(range(n))),list(range(n,n*2))]+[[i,(i+1)%n,(i+1)%n+n,i+n] for i in range(n)])
    o=b.data.objects.new(c,data)
    s.collection.objects.link(o)
    b.context.view_layer.objects.active=o
    o.select_set(True)
    b.ops.object.mode_set(mode='EDIT')
    b.ops.mesh.select_all(action='SELECT')
    b.ops.mesh.normals_make_consistent(inside=False)
    b.ops.object.mode_set(mode='OBJECT')
    return finish(o,c,r)
def star(x,y,z,r,c=butter,n=4):
    return cut(c,[(x+m.sin(i*m.pi/n)*r*(.51 if i%2 else 1),z+m.cos(i*m.pi/n)*r*(.51 if i%2 else 1)) for i in range(n*2)],y,.14,.028)
def render(name,span=2.18,w=224,h=224):
    if '--' not in sys.argv or name in sys.argv[sys.argv.index('--')+1:]:
        s.camera.data.ortho_scale=span
        s.render.resolution_x=w;s.render.resolution_y=h
        s.render.filepath=str(root/(name+'.webp'))
        b.ops.render.render(write_still=True)
    for o in list(s.objects):
        if o.type=='MESH':b.data.objects.remove(o,do_unlink=True)
disk(brass,0,0,0,.94,.37,12)
disk(gold,0,-.18,0,.91,.25,12)
disk('DB6700',0,-.32,0,.67,.11)
star(0,-.44,0,.56)
render('gold')
cube(wood,(-.53,0,.0),(.15,.16,1.98),.06)
ball(gold,(-.53,0,.9),(.16,)*3)
cut(red,[(-.49,.74),(.16,.87),(.94,.62),(.62,.22),(.91,-.12),(.29,.04),(-.49,-.12)])
star(.07,-.17,.36,.32)
render('banner')
for num in range(3):
    x=(num-1)*.6
    a=.18 if num!=1 else -.18
    cube('D19339',(x,0,0),(.63,.22,1.51),.065,a)
    cube(milk,(x,-.11,.03),(.62,.17,1.41),.043,a)
    cube(teal,(x,-.215,.01),(.52,.06,1.1),.04,a)
disk(wood,.15,-.29,.22,.43,.2)
cut(red,[(-.21,.2),(.15,-.55),(.50,.2)],-.43)
disk(red,.15,-.42,.22,.41)
disk(milk,.15,-.57,.23,.19)
render('map',2.42)
cut(gold,[(-.63,.87),(.93,0),(-.63,-.87)],0,.44,.13)
cut('FFFAAC',[(-.42,.54),(.54,.0),(-.42,-.54)],-.23,.12,.076)
render('play')
for color,y,size in [(gold,0,1),(blue,-.15,.81)]:
    cut(color,[(x*size,z*size) for x,z in [(0,.9),(.86,.62),(.73,-.4),(0,-1),(-.73,-.4),(-.86,.62)]],y,.24,.09)
star(0,-.37,.03,.59,butter,5)
render('crew')
ball(red,(.3,.12,.62),(.45,.22,.37))
ball(red,(.66,.08,.36),(.19,.15,.36))
ball(ice,(-.06,.02,.06),(.72,.66,.73))
cube(ink,(-.06,-.36,-.24),(1.4,.8,.95),.25)
cube(ice,(-.06,-.74,-.54),(1.42,.26,.68),.14)
for i in range(-2,3):cube(ink,(i*.215-.06,-.88,-.5),(.093,.048,.4),.03)
cube(gold,(-.06,-.74,.17),(1.59,.35,.19),.065)
cube(gold,(-.06,-.53,.49),(.17,.33,.70),.048)
render('hero',2.35)
for i in range(8):
    a=m.pi/4*i
    cube(ice,(.71*m.sin(a),0,.71*m.cos(a)),(.35,.35,.49),.07,a)
disk(ice,0,0,0,.75,.45)
disk(gold,0,-.21,0,.48)
disk(ink,0,-.32,0,.29)
render('gear')
for c,x,y,r in [(wood,-.12,0,.45),(gold,-.25,-.25,.5),(blue,-.25,-.35,.37),(ice,-.25,-.45,.28)]:
    disk(c,x,y,0,r)
cube(brass,(.22,.1,0),(1.51,.5,.55),.12,-.55)
cube(gold,(.69,.11,.26),(.24,.72,.85),.12,-.55)
render('scout')
cut(gold,[(-.86,.62),(-.36,.16),(0,.88),(.36,.16),(.86,.62),(.62,-.65),(-.62,-.65)],0,.35,.09)
cube(brass,(0,0,-.59),(1.47,.47,.3),.11)
star(0,-.29,-.09,.33,red)
render('crown')
for sign in (-1,1):
    cut(milk,[(0,0),(sign*.35,.35),(sign*1,.43),(sign*.40,.2),(0,-.18)],0,.10,.03)
render('bird',2.2,128,64)
random.seed(3)
for j in range(3):
    for i in range(32):
        x=random.uniform(-1.5,1.5)
        z=.1+random.uniform(-.42,.37)*(1-abs(x)*.56)+m.cos(x*2+j)*.17
        a=random.uniform(.38,.79)*(1-abs(x)*.28)
        ball('E8F6FF',(x,random.uniform(-.5,.5),z),(a,a*.8,a*.93))
    render('cloud'+str(j),4.46,768,460)
# The enamel volley clock. Fitted around live text.
for size,c,y in [(.99,wood,.07),(.946,gold,-.035),(.87,brass,-.14),(.818,'A20828',-.225)]:
    disk(c,0,y,0,size,.16,64)
for i in range(12):
    a=m.pi*i/6
    cube(butter,(.861*m.sin(a),-.22,.861*m.cos(a)),(.04,.04,.115 if i%3==0 else .064),.016,a)
render('clock',2.1,320,320)
for size,c,y in [(.985,wood,.12),(.946,gold,0),(.885,brass,-.11),(.852,ink,-.18)]:
    disk(c,0,y,0,size,.20,6)
render('seal',2.1,256,256)
for c,p,d in [(wood,(0,0,0),(4.2,.42,.86)),(brass,(0,-.24,0),(4.06,.19,.79)),(gold,(0,-.345,0),(3.93,.12,.73)),(ink,(0,-.43,0),(3.84,.11,.63))]:
    cube(c,p,d,.068)
for x in (-1.82,1.82):star(x,-.526,0,.119)
render('plate',4.28,1024,240)
cut(gold,[(-.9,0),(.05,.9),(.34,.66),(-.16,.16),(.79,.16),(.79,-.16),(-.16,-.16),(.34,-.66),(.05,-.9)],0,.32,.078)
render('back')
for side in (-1,1):
    for i in range(3):
        x=side*(.47+i*.16)
        cube(butter,(x,0,.045+i*.15),(.12,.15,.69),.04,side*.57)
disk(gold,0,-.03,.0,.59,.25,8)
disk(red,0,-.21,0,.46)
star(0,-.36,.0,.36)
render('medal',2.3)
# Inflatable festival glove, seam and striped cuff.
for x,z,l in [(-.42,.46,.59),(-.12,.57,.8),(.18,.51,.69),(.46,.37,.49)]:
    cube('FFB50C',(x,.0,z),(.29,.39,l),.136)
cube('FFB50C',(.02,.0,.0),(1.16,.48,.9),.21)
o=ball('FFA106',(-.558,-.01,.018),(.223,.23,.45))
o.rotation_euler[1]=-.66
cube('EC2526',(.05,.03,-.579),(.899,.45,.37),.11)
cube(milk,(.05,.03,-.578),(.928,.48,.126),.054)
star(.07,-.293,-.009,.32,'FFFBBD')
cube('FFAC00',(.059,0,-.864),(.46,.34,.348),.12)
render('hand',2.21,192,224)
s.camera.location=(0,-13,4.2)
aim(s.camera)
for c,r,z,d in [(wood,1.76,-.41,.29),(brass,1.9,-.34,.22),(gold,1.96,-.2,.15),('026951',1.94,-.04,.22),(gold,1.95,.09,.079),('1CA981',1.90,.168,.14),('43D69C',1.68,.227,.086),('35C693',1.57,.242,.086)]:
    b.ops.mesh.primitive_cylinder_add(vertices=80,radius=r,depth=d,location=(0,0,z))
    finish(b.context.object,c,.042)
for i in range(72):
    a=m.pi*i/36
    ball(butter,(1.94*m.sin(a),-1.94*m.cos(a),-.052),(.023,.023,.066 if i%4==0 else .033))
for i in range(36):
    a=m.pi*i/18
    cube('F3FFD2',(1.766*m.sin(a),-1.766*m.cos(a),.25),(.019,.193 if i%3==0 else .09,.021),.01).rotation_euler[2]=a
render('dais',4.06,1024,592)
