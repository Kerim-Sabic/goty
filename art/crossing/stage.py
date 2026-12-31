"""One projection for every layer. Coordinates are miniature units, not metres."""
import sys
from pathlib import Path
from math import radians, degrees
sys.dont_write_bytecode = True
HOME = Path(__file__).resolve().parents[2]
WORK = HOME / '.cache/quality/amrudin'
WORK.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(HOME / 'art/realm'))
from horizons import *

P = pi/6
C, S = cos(P), sin(P)
BRASS = '*F5A625'
LIP = '*9E4520'
BARK = '6C2D37'
SILK = '=FF3459'
BONE = 'FFF6CD'
PEACOCK = '004960'
BLOSSOMS = ('FF719C','FF4C85','FFA4B0','FFD2C7')
STONES = ('50314D','573F66','3B3952','343553','704360')
POST_Y = -.82
POST_Z = (.305-.28-POST_Y*.05)/(.1*C)

def studio(samples=18):
    sc = scene_setup(samples)
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.compression = 9
    sc.render.threads_mode='FIXED'
    sc.render.threads=4
    sc.cycles.denoising_use_gpu = True
    sc.cycles.sample_clamp_indirect = 4
    sc.cycles.max_bounces=5
    sc.render.use_persistent_data=True
    sc.camera.rotation_euler = (pi/2-P,0,0)
    sc.camera.data.shift_y = 0
    sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.67,.82,1,1)
    sc.world.node_tree.nodes['Background'].inputs[1].default_value=.69
    for name,pos,energy,size,col in [
        ('Sun',(-9,-10,16),6700,6,(1,.83,.64)),
        ('Horizon',(3,9,8),3090,5,(1,.66,.5)),
        ('Lake',(7,-5,4),870,7,(.56,.75,1))]:
        ob=bpy.data.objects[name]
        ob.location=pos
        ob.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
        ob.data.energy,ob.data.size,ob.data.color=energy,size,col
    sc.view_settings.exposure=-.42
    print('# optics',sc.cycles.device,flush=True)
    return sc

def frame(sc,w,h,res,x=0,v=0):
    # x,v are the world coordinates at image centre along screen right and up.
    sc.render.resolution_x,sc.render.resolution_y=round(w*res),round(h*res)
    sc.camera.data.ortho_scale=max(w,h)
    sc.camera.location=(x,-25*C+v*S,25*S+v*C)

def shot(sc,name):
    sc.render.filepath=str(WORK/(name+'.png'))
    bpy.ops.render.render(write_still=True)
    print('#',name,sc.render.resolution_x,sc.render.resolution_y,flush=True)

def cast():
    start=set(bpy.context.scene.objects)
    finish()
    return list(set(bpy.context.scene.objects)-start)

def lum(col,power=1):
    bs=material(col).node_tree.nodes['Principled BSDF']
    bs.inputs['Emission Strength'].default_value=power
    return bs

def point(x,v,depth=8):
    return (x,depth*C+v*S,-depth*S+v*C)

def pennon(x,y,z):
    # Crest and shaft are on the front fascia, away from Pip's walking line.
    disc(LIP,x,y,z-.27,.195,.32,.154,8,.019,pi/8)
    disc(GILT,x,y,z+.015,.19,.087,n=12,edge=.012)
    disc(BRASS,x,y,z+.092,.113,.60,n=14,edge=.013)
    for level in (.115,.52,.645):
        disc(GILT,x,y,z+level,.145,.048,n=12,edge=.008)
    disc('98272D',x,y,z+.23,.119,.21,n=14,edge=.012)
    # The aim face is perpendicular to the optical axis so its centre is exact.
    with place(x,y,POST_Z,rx=pi/2-P):
        disc(LIP,0,0,-.125,.19,.21,n=24,edge=.026)
        disc(BRASS,0,0,.062,.199,.052,n=24,edge=.016)
        disc(PEACOCK,0,0,.099,.144,.024,n=24,edge=.008)
        ring(GILT,0,0,.127,.166,.023)
        disc('!FFF2B1',0,0,.123,.067,.02,n=18)
        disc('FF6933',0,0,.141,.032,.007,n=14)
