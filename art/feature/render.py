"""Two lens studies on Petalreach. Run from a fresh Blender process for each view."""
import json
from math import radians, sin, cos
from pathlib import Path
import sys

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / '.cache/quality/amrudin/feature'
sys.path[:0] = [str(ROOT/'art/crossing'), str(ROOT/'art/scale')]
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
import garden as g
import cat

# Bridge coordinate system, degrees from the outward normal of the deck.
VIEWS = {
    'day': dict(aim=(1.50,0,.66), angle=11.5, pitch=19.5, lens=47, width=4.44,
                x=.54, yaw=-16, finish='jade', aperture=.36),
    'festival': dict(aim=(1.23,0,.64), angle=-29, pitch=13, lens=49, width=5.27,
                     x=1.73, yaw=-56, finish='lantern', aperture=.34)
}


def optics(sc, cfg):
    aim = Vector(cfg['aim'])
    a,b = radians(cfg['angle']),radians(cfg['pitch'])
    normal = Vector((sin(a)*cos(b),-cos(a)*cos(b),sin(b)))
    lens = sc.camera.data
    lens.type='PERSP'
    lens.lens=cfg['lens']
    lens.sensor_width=36
    distance=cfg['width']*lens.lens/lens.sensor_width
    sc.camera.location=aim+normal*distance
    sc.camera.rotation_euler=(-normal).to_track_quat('-Z','Y').to_euler()
    lens.dof.use_dof=True
    lens.dof.aperture_fstop=cfg['aperture']
    lens.dof.aperture_blades=9
    lens.dof.focus_distance=distance
    return aim,normal


def lamp(sc, xyz, strength, color, size):
    bulb=bpy.data.lights.new('Lantern','POINT')
    bulb.energy,bulb.color,bulb.shadow_soft_size=strength,color,size
    obj=bpy.data.objects.new('Lantern',bulb)
    sc.collection.objects.link(obj)
    obj.location=xyz


def dress(sc, cfg, dusk):
    # Scale and turn only the distant cyclorama to cover the perspective lens.
    with g.place(*cfg['aim'],rz=radians(cfg['angle']),rx=g.P-radians(cfg['pitch']),s=2.2):
        g.sky(dusk)
    g.cast()
    # Extend the painted sky plane sideways, leaving its vertical gradient intact.
    right=Vector((cos(radians(cfg['angle'])),sin(radians(cfg['angle'])),0))
    for ob in sc.objects:
        if ob.type=='MESH' and any(m.name=='!FFFFF4' for m in ob.data.materials):
            for v in ob.data.vertices:
                v.co+=right*(v.co-Vector(cfg['aim'])).dot(right)
    g.garden()
    for x in (-3,3):
        g.pennon(x,g.POST_Y,0)
    for x in (-3,-1,1):
        with g.place(x):
            g.deck(cfg['finish'])
    if not dusk:
        with g.place(1.932,-.21,1.109,rz=-.36):
            g.blossom(0,0,0,.18,'FF3170',1.19,.44)
        for i,(x,y,z,scale) in enumerate([(2.30,-.32,1.328,.088),(2.57,.07,1.167,.059),
                                           (1.53,-.12,1.12,.063),
                                           (-.94,-.52,.016,.074),(1.34,-.51,.016,.094),
                                           (2.14,-.33,.016,.057)]):
            with g.place(x,y,z,ry=.48*cos(i*3.16) if z>.1 else 0,rz=-i*.34):
                g.ball('FF5790',0,0,0,scale,.054,.019,detail=3)
    else:
        lamp(sc,(2.06,-1.47,1.92),51,(1,.73,.49),.92)
    g.cast()
    if not dusk:
        # Neutral bounce card for the jade floor. Leave primary camera rays
        # untouched while limiting saturated indirect light on the white bib.
        for col in ('31DAB1','57EABA','8FFFF0'):
            tree=g.material(col).node_tree
            path=tree.nodes.new('ShaderNodeLightPath')
            paint=tree.nodes.new('ShaderNodeMixRGB')
            paint.inputs[1].default_value=g.rgb(col)
            paint.inputs[2].default_value=g.rgb('BBC9C8')
            tree.links.new(path.outputs['Is Diffuse Ray'],paint.inputs[0])
            tree.links.new(paint.outputs[0],tree.nodes['Principled BSDF'].inputs['Base Color'])
    if dusk:
        sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.229,.227,.71,1)
        sc.view_settings.exposure=-.74
        for name,power,c in [('Sun',2700,(1,.53,.48)),('Horizon',4200,(.54,.34,1)),('Lake',1100,(.34,.61,1))]:
            light=bpy.data.lights[name]
            light.energy,light.color=power,c
        for x in (-4.411,4.411):
            for y,z in ((-1.98,.258),(1.38,1.152)):
                lamp(sc,(x,y,z),54,(1,.32,.03),.42)
        for x in (-2,0,2):
            lamp(sc,(x,.41,.697),12,(1,.34,.04),.22)
        for name in ('!FFF4AA','!FFE093','!FFD367','!FFE88D'):
            g.lum(name,5)
        bulb=g.material('=FE2552').node_tree.nodes['Principled BSDF']
        bulb.inputs['Emission Color'].default_value=g.rgb('FF410B')
        bulb.inputs['Emission Strength'].default_value=1.77


def step(mesh):
    # Near foreleg, weight falloff as in the crossing walk. Swing from the
    # shoulder with a slight flex through the wrist. Three paws stay planted.
    pos=np.empty((len(mesh.vertices),3),np.float32)
    mesh.vertices.foreach_get('co',pos.ravel())
    x,y,z=pos.T
    def soft(t):
        t=np.clip(t,0,1)
        return t*t*(3-2*t)
    fore=soft((x+.02)/.12)*soft((.33-z)/.225)
    w=fore*soft((.005-y)/.04)
    x+=w*(.144-.018*soft((.105-z)/.057))-.113*fore*soft((.005+y)/.04)
    z+=w*(.151-.017*soft((x-.391)/.056))
    mesh.vertices.foreach_set('co',pos.ravel())
    mesh.update()


def coverage(sc, actor):
    # Project evaluated geometry including the subdivision surface and whiskers.
    deps=bpy.context.evaluated_depsgraph_get()
    cam=sc.camera
    clip=cam.calc_matrix_camera(deps,x=1024,y=500)@cam.matrix_world.inverted()
    points=[]
    for ob in actor['objects']:
        obj=ob.evaluated_get(deps)
        xyz=np.empty((len(obj.data.vertices),3),np.float32)
        obj.data.vertices.foreach_get('co',xyz.ravel())
        m=np.asarray(clip@obj.matrix_world)
        projected=xyz@m[:,:3].T+m[:,3]
        points.append(projected[:,:2]/projected[:,3:4])
        if ob==actor['objects'][0]:
            floor=np.asarray(obj.matrix_world)[2]
            heights=xyz@floor[:3]+floor[3]
            paws=[round(float(heights[(xyz[:,0]*front>.02)&(xyz[:,1]*near>.02)].min()),4)
                  for front,near in [(1,-1),(1,1),(-1,-1),(-1,1)]]
    uv=(np.concatenate(points)*[512,-250])+[512,250]
    return dict(bounds=np.round([*uv.min(0),*uv.max(0)],2).tolist(),pawHeights=paws)


def render(key, quick):
    cfg=VIEWS[key]
    sc=g.studio(6 if quick else 48)
    sc.render.image_settings.color_mode='RGB'
    sc.render.image_settings.color_depth='8'
    sc.render.film_transparent=False
    sc.render.resolution_x,sc.render.resolution_y=(1024,500) if quick else (2048,1000)
    aim,normal=optics(sc,cfg)
    dress(sc,cfg,key=='festival')
    origin=Vector((cfg['x'],-.069,0))
    viewing=(sc.camera.location-origin-Vector((.35,-.18,.87))).normalized()
    actor=cat.build(yaw=cfg['yaw'],voxel=.0075 if quick else .0045,view_dir=viewing)
    if key=='day':
        step(actor['objects'][0].data)
    root=actor['root']
    root.scale=(1.28,)*3
    root.location=origin
    bpy.context.view_layer.update()
    base=min((actor['objects'][0].matrix_world@v.co).z for v in actor['objects'][0].data.vertices)
    root.location.z-=base
    for mesh in actor['objects'][1:]:
        mesh.visible_shadow=False
    bpy.context.view_layer.update()
    refs={k:root.location+1.28*Vector(p) for k,p in actor['refs'].items()}
    eyes=(refs['eyeL']+refs['eyeR'])/2
    sc.camera.data.dof.focus_distance=(sc.camera.location-eyes).dot(normal)+.07
    def project(v):
        p=world_to_camera_view(sc,sc.camera,v)
        return [round(p.x*1024,2),round((1-p.y)*500,2)]
    marks={k:project(p) for k,p in refs.items()}
    marks.update(coverage(sc,actor))
    print(key,marks,flush=True)
    tag=key+('-draft' if quick else '')
    OUT.mkdir(parents=True,exist_ok=True)
    sc.render.filepath=str(OUT/(tag+'.png'))
    bpy.ops.render.render(write_still=True)
    (OUT/(tag+'.json')).write_text(json.dumps(marks,indent=2)+'\n',encoding='utf8')


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    render(args[0],'--draft' in args)
