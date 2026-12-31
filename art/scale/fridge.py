"""Poppy's enamel icebox. Run via the shared scale build.py, asset fridge."""
from math import sin, cos, pi, radians
import bpy
import numpy as np
import studio

def build(**kwargs):
    group = studio.empty("Poppy")
    group.rotation_euler[2]=radians(-19)
    objects=[]
    paint=studio.enamel("Poppy red","#EF3848",.26,.52)
    casing=studio.enamel("Chili","#CB2339",.33,.38)
    rubber=studio.matte("Gasket","#432337")
    chrome=studio.enamel("Pewter","#CBE5E9",.19,.63)
    bs=next(n for n in chrome.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
    bs.inputs["Metallic"].default_value=.58
    ivory=studio.enamel("Ivory","#FFF1C1",.26,.55)
    honey=studio.enamel("Honey","#FFBB24",.29,.57)
    green=studio.enamel("Turquoise","#2EDAC9",.22,.55)
    ink=studio.matte("Graphite","#39395D")
    blush=studio.enamel("Tangerine","#FF7D19",.33,.2)
    def box(name,mat,xyz,size,r=.002,tilt=0,sphere=False):
        if sphere:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=24)
        else:
            bpy.ops.mesh.primitive_cube_add()
        ob=bpy.context.object
        ob.name=name
        ob.scale=tuple(v/2 for v in size)
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        if not sphere:
            bevel=ob.modifiers.new("Rolled edge","BEVEL")
            bevel.width=r
            bevel.segments=8
            bpy.ops.object.modifier_apply(modifier=bevel.name)
        for p in ob.data.polygons:p.use_smooth=True
        if not sphere:
            normals=ob.modifiers.new("Planar normals","WEIGHTED_NORMAL")
            normals.keep_sharp=True
            bpy.ops.object.modifier_apply(modifier=normals.name)
        ob.parent=group
        ob.location=xyz
        ob.rotation_euler.y=radians(tilt)
        ob.data.materials.append(mat)
        objects.append(ob)
    for x in (-.26,.26):
        for y in (-.24,.24):
            box("Foot",rubber,(x,y,.047),(.1,.12,.094),.024)
            box("Boot",chrome,(x,y,.066),(.11,.13,.036),.015)
    box("Skirt",rubber,(0,.014,.108),(.66,.59,.1),.046)
    box("Wrapped metal",casing,(0,.033,.95),(.757,.642,1.7),.087)
    box("Door gasket",rubber,(0,-.295,.97),(.734,.044,1.594),.021)
    for h,z in [(1.042,.662),(.564,1.483)]:
        box("Gasket",rubber,(0,-.34,z),(.739,.098,h),.048)
        box("Door",paint,(0,-.379,z),(.759,.178,h),.083)
        box("Recess",casing,(-.209,-.465,z+(.337 if h>1 else -.084)),(.241,.027,.062),.011)
        handle=z+(.345 if h>1 else -.076)
        for x in (-.294,-.118):
            box("Socket",chrome,(x,-.486,handle),(.042,.067,.061),.015)
        box("Pewter edge",chrome,(-.206,-.515,handle),(.276,.048,.053),.022)
        box("Grip",ivory,(-.206,-.535,handle+.002),(.21,.018,.032),.008)
    for z in [.18,1.183,1.211]:
        box("Trim",chrome,(0,-.419,z),(.689,.016,.012),.005)
    box("Badge",chrome,(.071,-.469,1.551),(.294,.029,.018),.008)
    box("Badge",honey,(.071,-.485,1.551),(.097,.033,.097),sphere=True)
    box("Badge",ivory,(.071,-.501,1.551),(.049,.012,.049),sphere=True)
    # The child's drawing is built in relief, with a single turquoise pin.
    box("Card",ivory,(.127,-.474,.862),(.232,.014,.294),.006,-10)
    box("Pin",green,(.142,-.497,.987),(.057,.044,.057),sphere=True)
    for x,t in ((.063,30),(.165,-30)):
        box("Ear",blush,(x,-.482,.883),(.058,.014,.059),.004,t)
    box("Pip",blush,(.116,-.49,.848),(.15,.015,.116),sphere=True)
    for x in (.086,.144):
        box("Eye",ink,(x,-.501,.857),(.014,.006,.022),sphere=True)
    box("Nose",ink,(.116,-.501,.839),(.017,.006,.012),sphere=True)
    return {"objects":objects,"refs":{"groundCenter":np.array([0.,0.,0.]),"topCenter":np.array([0.,0.,1.8])},
            "real":{"metersPerUnit":1,"reference":"Height of this appliance from floor to casing is 1.80 m."}}
