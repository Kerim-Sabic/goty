"""Day and festival cloud shelves for the Petalreach orthographic camera."""
from pathlib import Path
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scale'))
import bpy
import numpy as np
import sdf
import stage as st

# Each cell uses x, height, distance toward camera, horizontal and vertical radii.
# The facing plumes pile up to windward, trailing out into long sheared shelves.
TOWER=[
    (0,.00,0,1.12,.124),(-.68,.12,.04,.38,.245),
    (-.425,.25,-.03,.271,.325),(-.076,.358,0,.31,.395),
    (.287,.232,-.036,.234,.276),(.541,.112,.022,.243,.194),
    (.864,.046,.01,.237,.12),(-.52,.045,.225,.32,.174),
    (-.192,.137,.283,.218,.24),(.168,.087,.292,.236,.179),
    (.415,.018,.193,.26,.133),(-.874,.032,.16,.224,.134),
    (1.074,-.012,.034,.339,.052),(-.845,-.089,0,.419,.05),
]
BREEZE=[
    (-.26,0,0,1.04,.091),(-.957,.05,0,.323,.15),(-.612,.083,.04,.23,.222),
    (-.238,.19,.012,.35,.317),(.06,.118,0,.222,.185),(.359,.073,0,.281,.143),
    (.72,.017,0,.373,.064),(-.391,.064,.206,.232,.133),
    (-.13,.052,.18,.253,.15),(.152,.013,.121,.25,.108),
    (-.94,-.058,.071,.357,.051),(.551,-.043,.038,.328,.044),
]
# x, projected height, size, mirror, fog, shape
VIEWS={
    'sunwash':[
        (-1.54,2.399,.642,-1,.59,BREEZE),(.57,1.817,.793,1,.54,BREEZE),
        (-.895,2.043,1.014,1,0,TOWER),(2.35,2.115,.843,-1,.075,TOWER),
        (-.307,1.816,.526,1,.3,BREEZE),(1.703,1.908,.415,-1,.25,BREEZE)],
    'sail':[
        (-1.53,2.39,.69,-1,.55,BREEZE),(.64,1.935,.79,1,.53,BREEZE),
        (-.81,2.056,.989,1,0,TOWER),(2.247,2.14,.674,-1,.12,TOWER),
        (-.332,1.821,.606,1,.24,BREEZE)],
    'drift':[
        (-.325,2.395,.625,1,.57,BREEZE),(.533,1.83,.85,1,.58,BREEZE),
        (-1.644,2.065,1.102,1,0,TOWER),(-.428,2.012,.72,1,.08,BREEZE),
        (2.321,2.082,.929,-1,.05,TOWER),(1.614,1.904,.424,-1,.25,BREEZE)]
}


def mix(a,b,f):
    return a+(b-a)*np.asarray(f)[...,None]


def col(hexcode):
    return np.array(st.rgb(hexcode)[:3])


def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def paint(scene,name,coords,faces,values):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(coords.tolist(),[],faces.tolist(),shade_flat=False)
    mesh.update()
    attr=mesh.color_attributes.new(name='Pearl',domain='POINT',type='FLOAT_COLOR')
    rgba=np.ones((len(coords),4),dtype=np.float32)
    rgba[:,:3]=values
    attr.data.foreach_set('color',rgba.ravel())
    material=bpy.data.materials.new(name)
    tree=material.node_tree
    swatch=tree.nodes.new('ShaderNodeVertexColor')
    swatch.layer_name='Pearl'
    glow=tree.nodes.new('ShaderNodeEmission')
    tree.links.new(swatch.outputs[0],glow.inputs[0])
    tree.links.new(glow.outputs[0],tree.nodes['Material Output'].inputs[0])
    mesh.materials.append(material)
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    # Independent of gameplay lighting. Do not brighten or reflect in the pool.
    obj.visible_diffuse=obj.visible_glossy=obj.visible_shadow=False
    obj.visible_transmission=False


def world(x,v,d):
    return np.stack([x,d*st.C+v*st.S,-d*st.S+v*st.C],axis=1)


def tint(x,v,dusk):
    stops=[(-3.9,'F58271','45235F'),(-2.46,'FFD197','935484'),
           (.8,'FEB378','F66A59'),(1.8,'FFF0A5','FF9662'),
           (2.25,'8FE4FF','8C3D78'),(2.78,'3F9CF2','421667'),(3.2,'2B69C7','251150')]
    keys=[s[0] for s in stops]
    rgb=np.array([col(s[2 if dusk else 1]) for s in stops])
    sky=np.column_stack([np.interp(v,keys,c) for c in rgb.T])
    radius=(x-1.21)**2+(v-2.32)**2
    # Broad aureole, then the much narrower bloom just at the solar limb.
    scatter=np.exp(-radius/1.15)*.75+np.exp(-np.maximum(0,radius-.29)*6)*.49
    return sky+scatter[:,None]*col('FF8239' if dusk else 'FFC67A')*(1 if dusk else .67)


def cyclorama(scene,dusk):
    x,v=np.meshgrid(np.linspace(-5.2,5.2,211),np.linspace(-3.93,3.2,169))
    i=np.arange(x.size).reshape(x.shape)[:-1,:-1].ravel()
    faces=np.stack([i,i+1,i+x.shape[1]+1,i+x.shape[1]],axis=1)
    x,v=x.ravel(),v.ravel()
    paint(scene,'Sunwash',world(x,v,11.1),faces,tint(x,v,dusk)*(1.72 if dusk else 1.21))


def model(cells):
    field=sdf.Sculpt((-1.6,-.71,-.3),(1.66,.71,1.01),.018)
    for x,z,y,a,b in cells:
        field.add(sdf.ellipsoid((x,-y,z),(a,b*.84,b)),k=min(.067,b*.43))
    pts,faces=field.mesh()
    pts=sdf.smooth(pts,sdf.quad_edges(faces,len(pts)),iters=3,lam=.36)
    x,y,z=pts.T
    # A flatter condensing base, with a gentle lift at the downwind edge.
    z[z<0]*=.69
    z+=.017*np.sin(x*6+y*4)+.007*np.sin(x*14+y*12)
    x+=.117*z+.014*np.sin(12*z+4*y)
    return pts,faces,sdf.normals(pts,faces)


def bank(scene,shape,x0,v0,scale,hand,haze,dusk,depth,low=False):
    pts,faces,n=shape
    x,y,z=pts.T
    X=x0+hand*scale*x
    V=v0+scale*z
    if hand<0:
        faces=faces[:,::-1]
    # Wrap the warm sunlight around the edges but preserve a cool underbelly.
    dx=(1.21-X)/np.maximum(.83,np.abs(1.21-X))
    facing=n[:,0]*hand*dx
    up=n[:,2]
    wrap=.55*up+.395*facing+.41*z-.18*y
    edge=(1-np.clip(-n[:,1],0,1))**1.33
    rim=smooth(-.4,.55,.55*up+.68*facing)*edge
    if dusk:
        shade,belly,light,lip='65418D','D56696','FFAB6B','FFDB83'
    elif low:
        shade,belly,light,lip='A176AC','FEAF9D','FFDFB3','FFECBF'
    else:
        shade,belly,light,lip='77ACED','FFE0DA','FFF6D7','FFF5CA'
    colors=mix(col(shade),col(belly),smooth(-.48,.365,wrap))
    colors=mix(colors,col(light),smooth(.04,.81,wrap))
    colors+=rim[:,None]*col(lip)*(1.85 if dusk else 1.21)
    colors=mix(colors,tint(X,V,dusk),haze+.08)
    paint(scene,'Cloud shelf',world(X,V,depth+scale*y),faces,colors*(1.84 if dusk else 1.33))


def install(dusk,choice):
    sc=bpy.context.scene
    cyclorama(sc,dusk)
    shapes={id(c):model(c) for c in (TOWER,BREEZE)}
    for i,(x,z,k,mirror,fog,cells) in enumerate(VIEWS[choice]):
        bank(sc,shapes[id(cells)],x,z,k,mirror,fog,dusk,9.52-.259*i)
    for i,(x,z,k) in enumerate([(-4.42,-3.526,1.54),(-2.57,-3.87,1.12),
                                 (.2,-3.98,1.185),(2.902,-3.726,1.09),(4.73,-3.571,1.819)]):
        bank(sc,shapes[id(TOWER if i%2==0 else BREEZE)],x,z,k,-1 if i%2 else 1,.31,dusk,9-i*.3,True)
