"""Orthographic cumulus sculpts for the board, sky and moving foreground.
blender -b -t 6 --factory-startup -P art/realm/clouds.py -- path/to/output 32
"""
import sys
from pathlib import Path
import bpy as b

args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0])
out.mkdir(parents=True,exist_ok=True)
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
pref=b.context.preferences.addons['cycles'].preferences
devices=pref.get_devices_for_type('OPTIX')
if any(d.type=='OPTIX' for d in devices):
    pref.compute_device_type='OPTIX'
    for d in devices:d.use=d.type=='OPTIX'
    s.cycles.device='GPU'
s.cycles.samples=int(args[1]) if len(args)>1 else 32
s.cycles.use_denoising=True
s.cycles.max_bounces=4
s.render.film_transparent=True
s.render.resolution_percentage=100
s.render.resolution_x=864
s.render.resolution_y=518
s.render.image_settings.file_format='WEBP'
s.render.image_settings.color_mode='RGBA'
s.render.image_settings.quality=98
s.view_settings.view_transform='Standard'
s.world=b.data.worlds.new('Cloudbreak')
b.ops.object.camera_add(location=(0,0,14))
s.camera=b.context.object
s.camera.data.type='ORTHO'
s.camera.data.ortho_scale=8
lights=[]
for loc,size in [((-4,5,6),6),((4,5,-2),3.2),((1,-6,3),6)]:
    b.ops.object.light_add(type='AREA',location=loc)
    o=b.context.object
    o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    o.data.shape='DISK'
    o.data.size=size
    lights.append(o.data)
# Closed cells with compressed undersides. The long pale edge points downwind.
shapes=[
 [(-.25,-.47,0,2.79,.65),(-2.48,-.32,.19,.84,.61),(-2,.04,.1,.8,.74),
  (-.88,.43,0,1.42,1.34),(.62,.23,.01,.93,.83),(1.45,.04,0,.71,.64),
  (2,-.37,.28,.74,.53),(2.88,-.73,0,.64,.27),(-.02,-.2,.89,.87,.71),
  (-1.24,-.5,.92,.76,.56),(1.13,-.54,.72,.84,.43),(-2.17,-.81,.71,.52,.32),
  (-2.64,-1.31,.1,.68,.1),(1.53,-1.37,.3,1.27,.12),(2.7,-1.1,.1,.44,.055)],
 [(0,-.47,0,2.68,.65),(2.41,-.29,0,.83,.68),(.85,.52,0,1.43,1.37),
  (-.71,.26,.23,.85,.79),(-1.85,-.12,.19,.94,.66),(-2.75,-.57,.39,.61,.41),
  (.72,-.15,.93,.94,.77),(1.91,-.52,.84,.71,.48),(-.58,-.46,1,.75,.65),
  (-1.69,-.51,.75,.59,.4),(-3.21,-.74,0,.45,.22),(-2.4,-1.23,0,.99,.086),
  (-.7,-1.52,.12,1.63,.115),(2.64,-1.24,.2,.57,.096)],
 [(-.1,-.26,0,2.51,.66),(-2.67,-.4,.07,.72,.36),(-1.78,.13,.04,.87,.65),
  (-.24,.3,.12,1.26,.92),(1.45,.13,.04,1,.64),(2.49,-.22,0,.64,.46),
  (2.87,-.44,.31,.69,.26),(-.25,-.28,.89,.94,.55),(-1.31,-.43,.74,.67,.42),
  (1.04,-.14,.76,.73,.47),(-2.94,-.99,.09,.73,.084),(.77,-1.29,0,1.61,.117),
  (2.78,-1.01,0,.61,.079)]]
# vertical modelling is in camera coordinates, with a common bounce value across surfaces
mat=b.data.materials.new('Scattered pearl')
mat.use_nodes=True
tree=mat.node_tree
bs=tree.nodes.get('Principled BSDF')
bs.inputs['Roughness'].default_value=.93
bs.inputs['Subsurface Weight'].default_value=.16
bs.inputs['Subsurface Scale'].default_value=.32
bs.inputs['Emission Strength'].default_value=.12
tc=tree.nodes.new('ShaderNodeTexCoord')
xyz=tree.nodes.new('ShaderNodeSeparateXYZ')
ramp=tree.nodes.new('ShaderNodeValToRGB')
tree.links.new(tc.outputs['Generated'],xyz.inputs[0])
tree.links.new(xyz.outputs['Y'],ramp.inputs[0])
tree.links.new(ramp.outputs[0],bs.inputs['Base Color'])
tree.links.new(ramp.outputs[0],bs.inputs['Emission Color'])
ramp.color_ramp.elements[0].position=.05
ramp.color_ramp.elements[1].position=.85
ramp.color_ramp.elements.new(.5)
palettes={
 'noon':((.44,.51,.72),[(390,(1,.9,.73)),(980,(1,.93,.66)),(135,(.48,.66,1))],[(.28,.56,.87),(.86,.94,1),(1,.96,.81)]),
 'dawn':((.57,.41,.69),[(285,(1,.78,.66)),(1110,(1,.69,.47)),(102,(.45,.58,.94))],[(.57,.41,.74),(1,.74,.76),(1,.95,.9)]),
 'golden':((.42,.24,.39),[(280,(1,.58,.32)),(1500,(1,.78,.45)),(70,(.66,.47,1))],[(.46,.32,.67),(1,.57,.48),(1,.89,.67)]),
 'night':((.1,.12,.25),[(115,(.52,.64,1)),(1200,(.4,.66,1)),(55,(.62,.37,.8))],[(.07,.11,.31),(.19,.27,.6),(.54,.79,1)])}
for i,shape in enumerate(shapes):
    objects=[]
    for x,y,z,w,h in shape:
        b.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,location=(x,y,z))
        o=b.context.object
        o.scale=(w,h,h*.93)
        objects.append(o)
    for o in objects:o.select_set(True)
    b.context.view_layer.objects.active=objects[0]
    b.ops.object.join()
    cloud=b.context.object
    b.ops.object.transform_apply(location=False,rotation=False,scale=True)
    cloud.data.remesh_voxel_size=.032
    b.ops.object.voxel_remesh()
    smooth=cloud.modifiers.new('Soften cell edges','SMOOTH')
    smooth.iterations=11
    smooth.factor=1
    b.ops.object.shade_smooth()
    cloud.data.materials.append(mat)
    for phase,(sky,rays,tints) in palettes.items():
        for key,c in zip(ramp.color_ramp.elements,tints):key.color=(*c,1)
        s.world.color=sky
        for lamp,(power,rgb) in zip(lights,rays):
            lamp.energy=power
            lamp.color=rgb
        s.render.filepath=str(out/('cloud-'+phase+'-'+str(i)+'.webp'))
        b.ops.render.render(write_still=True)
    cloud.hide_render=True
    cloud.select_set(False)
