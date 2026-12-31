"""Split the original games/scales geometry into four hinged pieces for Top That.

blender --background --factory-startup --threads 4 --python-exit-code 1 --python art/top/forge.py -- top
Run without --gpu for CPU renders while the shared OptiX device is occupied.
"""
from pathlib import Path
import sys
from math import cos, sin, pi, tau

sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
OUT=HERE.parents[1]/'assets'/'top'
OUT.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(HERE.parent/'games'))
import bpy
import bench as b
from bench import V, orb, shaft, wire, disk, lathe, rim, cut, star, turn
from bench import gold, brass, copper, edge, marine, walnut, patina, ink, lamp

UP=turn((-1.321,0,0))
scene=b.scene


def base():
    def foot(y,r,d,col):
        disk((0,y,-.18-.191*y),r,d,col,.026,UP)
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


def arm():
    # Pivot (0,1.384), hanger pins (±1.602,1.272).
    upper=[(-1.741,1.279),(-1.617,1.472),(-.997,1.564),(-.357,1.668),
           (0,1.813),(.357,1.668),(.997,1.564),(1.617,1.472),(1.741,1.279)]
    lower=[(1.494,1.241),(.915,1.244),(.328,1.224),(0,1.101),
           (-.328,1.224),(-.915,1.244),(-1.494,1.241)]
    cut((0,0,-.144),(upper+lower)[::-1],.276,brass,.043)
    wire([(x,y,-.003) for x,y in upper],.033,edge)
    for s in (-1,1):
        pin=V((s*1.602,1.272,-.021))
        orb(pin,.18,gold)
        rim(pin+V((0,-.145,-.02)),.158,.067,copper)
        for i in range(6):
            disk((s*(.52+.146*i),1.36,.008),.025,.03,edge,.005,n=16)
    cut((0,1.086,.084),[(0,-.685),(.131,.136),(-.131,.136)],.117,gold,.021)
    for radius,z,col in [(.436,.081,copper),(.398,.166,gold),(.30,.237,marine)]:
        disk((0,1.384,z),radius,.146,col,.036,n=48)
    star((0,1.384,.352),.254,edge,.102)


def pan(s):
    pin=V((s*1.602,1.272,-.021))
    rim(pin+V((0,-.239,.05)),.135,.044,gold)
    bowl=V((s*1.602,-.794,.054))
    lathe(bowl,[(-.31,.21),(-.24,.429),(-.14,.651),(.038,.788),(.076,.8),
                (.076,.688),(-.053,.56),(-.126,.33),(-.126,.206)],brass,.018,UP,n=72)
    rim(bowl+UP@V((0,0,.076)),.752,.062,edge,UP,n=80)
    disk(bowl+UP@V((0,0,-.307)),.279,.112,gold,.021,UP)
    for a in (pi/2,pi,0):
        loc=bowl+UP@V((.719*cos(a),.719*sin(a),.131))
        shaft(pin+V((0,-.284,.014)),loc,.039,gold,.01,16)
        orb(loc,.074,copper)
        orb(loc+V((0,.033,.019)),.056,edge)
    # An enamel token stands inside the lip. Its central face receives a
    # live symbol or monogram at (±1.602, -.155), radius .44 world units.
    enamel=b.paint('Vermilion' if s<0 else 'Ocean','cc2341' if s<0 else '095bdd',.19,.32,gloss=.38)
    at=V((s*1.602,-.155,.37))
    disk(at,.698,.134,patina,.032)
    disk(at+V((0,0,.088)),.674,.128,gold,.035)
    rim(at+V((0,0,.157)),.596,.044,edge)
    disk(at+V((0,0,.149)),.562,.052,enamel,.025)
    for j in range(12):
        a=j*tau/12
        star(at+V((.503*cos(a),.503*sin(a),.185)),.049 if j%3==0 else .023,edge,.021)


def setup():
    data=bpy.data.cameras.new('Balance')
    data.type='ORTHO'
    data.ortho_scale=5.12
    cam=bpy.data.objects.new('Camera',data)
    scene.collection.objects.link(cam)
    cam.location=(0,0,32)
    scene.camera=cam
    lamp('Window',V((-4.6,5.1,7.6))*.8,838,4.8,3.12,(1,.856,.664))
    lamp('Cool bounce',V((4.3,-1.6,6.3))*.8,279,1.92,4.8,(.69,.777,1))
    lamp('Backlight',V((1.4,6.65,2))*.8,518,4.96,.72,(1,.76,.429))
    lamp('Low gold',V((-1.89,-5.5,2.13))*.8,118,3.2,.44,(1,.51,.23))
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    if '--gpu' in sys.argv:
        prefs=bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type='OPTIX'
        prefs.refresh_devices()
        for dev in prefs.devices:
            dev.use=dev.type=='OPTIX'
        scene.cycles.device='GPU'
    scene.cycles.samples=24
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=5
    scene.cycles.diffuse_bounces=2
    scene.cycles.sample_clamp_indirect=5
    scene.view_settings.view_transform='Khronos PBR Neutral'
    scene.view_settings.exposure=-.74
    scene.render.film_transparent=True
    scene.render.resolution_percentage=100
    scene.render.resolution_x=scene.render.resolution_y=768
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.image_settings.quality=97


setup()
for name,make in [('base',base),('arm',arm),('left',lambda:pan(-1)),('right',lambda:pan(1))]:
    for ob in scene.objects:
        if ob.type=='MESH':
            ob.hide_render=True
    b.batches.clear()
    make()
    b.mount()
    scene.render.filepath=str(OUT/(name+'.webp'))
    bpy.ops.render.render(write_still=True)
