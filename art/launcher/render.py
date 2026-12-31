"""Witlands launcher maquettes. Run in a fresh Blender process. See docs/launcher-icons.md."""
from math import cos, sin, pi, exp, atan2, hypot, sqrt, tau
from pathlib import Path
import sys
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / '.cache/quality/amrudin/launcher'
sys.path[:0] = [str(ROOT / 'art/realm'), str(ROOT / 'art/horizon')]
import bpy
import sculpt as s
from render import radiance

# @ materials punch through the Android one-ink plate in sculpt.write_matte.
GOLD = '*FFB718'
CREAM = 'FFF4CE'
INK = '@15132A'
RED = '=E11D34'


def plaque(color, outline, depth, thickness, bevel):
    """Counterclockwise as seen from camera."""
    with s.place(y=depth, rx=pi/2):
        s.layers(color, [[(x,z,d) for x,z in outline] for d in (0,thickness)],bevel)


def bead(color,x,y,z,w,d,h):
    s.ball(color,x,y,z,w,d,h,detail=4)


def pip():
    # Recut the tabby's ginger coat, fan of brow stripes, pink ears and lime eyes
    # from the scale game for a single head-sized ceramic figurine.
    ginger, stripe = 'F58B21', '@AD3D0D'
    with s.place(ry=-.11,rz=.06):
        bead(ginger,0,0,-.09, .975,.707,.75)
        bead('FFEAC1',0,-.46,-.48,.347,.186,.242)
        for k in [-1,1]:
            def ear(color,y,points,t,b):
                outline = [(k*x,z) for x,z in points]
                plaque(color,outline[::k],y,t,b)
            ear(ginger,.21,[(.185,.47),(.896,-.038),(.832,.985)],.46,.108)
            ear('@F66D66',-.22,[(.402,.474),(.792,.16),(.743,.788)],.077,.037)
            # Eye liner, limbal ring, dark pupil, pair of domed highlights.
            with s.place(x=.413*k,y=-.574,z=-.024,rz=k*.258):
                bead('@7A3212',0,0,0,.249,.123,.268)
                bead('@B5E431',0,-.032,-.005,.218,.133,.236)
                bead(INK,-.015*k,-.111,.007,.158,.092,.186)
                bead('@!FFFDFC',-.063,-.194,.082,.053,.021,.053)
                bead('@!CAFBFF',.074,-.191,-.035,.024,.013,.024)
            for i in range(2):
                with s.place(x=k*.817,y=-.344,z=-.098-i*.172,rz=k*.91,ry=-k*.26):
                    bead(stripe,0,0,0,.22,.052,.053)
            bead('FFF6E5',.165*k,-.609,-.343,.254,.157,.198)
            # A small upturned smile laid around the actual muzzle curve.
            def grin(t):
                x,z=.192*t,-.356-.05*sin(t*pi)+.026*t
                y=-.609-.157*sqrt(1-((x-.165)/.254)**2-((z+.343)/.198)**2)
                return (k*x,y,z)
            for i in range(12):
                s.rod(INK,grin(i/12),grin((i+1)/12),.019)
            bead(INK,*grin(1),.019,.019,.019)
        plaque('@EE4461',[(-.131,-.194),(0,-.366),(.131,-.194)],-.70,.12,.046)
        s.rod(INK,(0,-.74,-.30),(0,-.728,-.37),.018)
        for i in [-1,0,1]:
            with s.place(x=i*.202,y=-.384,z=.476,rx=-.87,ry=i*.2):
                bead(stripe,0,0,0,.062,.083,.239 if i else .305)


def keep():
    with s.place(rx=.258,rz=-.18):
        # Tapered floating island and a sunlit turf ledge.
        s.disc('564077',0,0,-.902,.305,.536,.922,n=7,edge=.045,a=.19)
        s.disc('66B514',0,0,-.421,.95,.161,1.045,n=10,edge=.047)
        s.disc('B0E52D',0,0,-.339,1.053,.096,1.02,n=10,edge=.029)
        for k in [-1,1]:
            s.box(CREAM,.374*k,0,-.26,.51,.49,.51,.048)
            with s.place(x=.611*k,y=-.078):
                s.disc('FFEDC4',0,0,-.26,.197,.578,n=24,edge=.02)
                s.disc(GOLD,0,0,.244,.229,.109,n=24,edge=.012)
                s.disc(RED,0,0,.302,.284,.38,.059,n=20,edge=.026)
                bead(GOLD,0,0,.681,.068,.068,.068)
                s.box(INK,0,-.197,.002,.079,.035,.167,.015)
            with s.place(x=.47*k):
                # Broad, curling spillways taper into separate lower drops.
                rings=[(-.723,-.935,.027),(-.466,-.95,.072),(-.286,-.947,.088),
                       (-.225,-.911,.087),(-.185,-.835,.086)]
                s.layers('@17DBFF',[[(x*w,y+d*.064,z) for x,d in
                         ((-1,-1),(1,-1),(1,1),(-1,1))] for z,y,w in rings],.016)
                bead('@A3F9FF',0,-.774,-.23,.086,.178,.058)
                bead('@58E9FF',.069*k,-.94,-.762,.034,.034,.051)
            bead('30A53D',k*.741,-.364,-.141,.155,.17,.213)
        s.box(CREAM,0,0,-.249,.79,.811,.897,.061)
        s.box(GOLD,0,0,.506,.861,.854,.106,.032)
        s.disc(RED,0,0,.566,.727,.625,.057,n=4,edge=.032,a=pi/4)
        bead(GOLD,0,0,1.163,.091,.091,.098)
        # Broad vaulted portal. Negative space survives themed rendering.
        for r,y,col in [(.272,-.384,GOLD),(.193,-.449,INK)]:
            outline=[(-r,-.241),(r,-.241)]+[(r*cos(i*pi/24),.028+r*sin(i*pi/24)) for i in range(25)]
            plaque(col,outline,y,.084,.018)
        s.box('FFC258',0,-.716,-.264,.445,.602,.058,.021)


def compass():
    with s.place(rx=pi/2-.152,ry=-.21):
        for k in (-1,1):
            for j in range(3):
                with s.place(x=k*(.952-.055*j),y=.251-j*.27,z=-.10,rz=k*(.41-j*.142)):
                    bead(CREAM if j!=1 else 'FFE6A4',0,0,0,.429-.064*j,.141,.127)
    with s.place(rx=pi/2-.152,ry=-.21,s=1.253):
        s.disc('*A94303',0,0,-.167,.851,.27,n=80,edge=.065)
        s.ring(GOLD,0,0,.089,.766,.101,96)
        s.disc('@=073384',0,0,.085,.715,.063,n=80,edge=.022)
        s.ring('*FFE790',0,0,.147,.675,.021,80)
        with s.place(rz=-.551):
            for k in [-1,1]:
                with s.place(rz=pi if k<0 else 0):
                    # Twin facets share a single raised spine.
                    s.solid(RED if k>0 else CREAM,
                            [(-.264,-.01,.168),(.264,-.01,.168),(0,.621,.168),(0,-.01,.357)],
                            [(2,1,0),(0,1,3),(1,2,3),(2,0,3)],edge=.014)
        s.disc(GOLD,0,0,.274,.153,.129,n=32,edge=.026)
        bead('=0ABCF6',0,0,.387,.101,.101,.063)


DIRECTIONS = {
    'pip': (pip, '00308C','00DAFA','10215D'),
    'keep': (keep, '063DBB','4BC8FF','05226D'),
    'compass': (compass, '290862','AC60FF','270A65')
}


def render(key, draft):
    folder = OUT / key
    folder.mkdir(parents=True,exist_ok=True)
    s.materials.clear()
    sc = s.scene_setup(5 if draft else 32)
    sc.render.threads_mode, sc.render.threads = 'FIXED',4
    sc.render.image_settings.file_format='PNG'
    sc.render.resolution_x=sc.render.resolution_y=640 if draft else 1600
    sc.camera.data.ortho_scale = 2.91 if key=='compass' else 2.64
    sc.camera.data.shift_y = 0
    sc.camera.location = (0,-6,0)
    sc.camera.rotation_euler = (pi/2,0,0)
    sc.view_settings.exposure = -.205
    rim=bpy.data.lights.new('Warm bounce','AREA')
    rim.energy,rim.size,rim.color=107,3.2,(1,.68,.42)
    lamp=bpy.data.objects.new('Warm bounce',rim)
    lamp.location=(-.6,-2.5,-2.6)
    lamp.rotation_euler=(-lamp.location).to_track_quat('-Z','Y').to_euler()
    sc.collection.objects.link(lamp)
    s.SPHERES[4]=s.ico(4)
    model, top, mid, bottom = DIRECTIONS[key]
    model()
    s.finish()
    sc.render.filepath = str(folder/'subject.png')
    if not draft:
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/(key+'.blend')),copy=True)
    bpy.ops.render.render(write_still=True)
    s.write_matte(sc,folder/'matte.png')
    for obj in sc.objects:
        if obj.type=='MESH':
            obj.hide_render = True
    colors=[s.rgb(c) for c in [bottom,mid,top]]

    def sky(u,v):
        x,z=2*u-1,2*v-1
        a,b=colors[:2] if z<0 else colors[2:0:-1]
        glow = exp(-2.6*(x*x+z*z))
        band = (1-min(1,abs(z)))**1.75*(.5+.5*glow)
        ray = .073*max(0,cos(12*atan2(z,x)+.15))**2 * min(1,hypot(x,z)*3)
        c=[l*(1-band)+r*band+glow*.23+ray*r for l,r in zip(a[:3],b[:3])]
        return (1.53*x,2,1.53*z),c

    radiance(sc,'Daybreak',160,160,sky)
    sc.view_settings.view_transform='Standard'
    sc.view_settings.exposure=0
    sc.cycles.samples=2
    sc.cycles.use_denoising=False
    sc.render.filepath = str(folder/'sky.png')
    bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for key in [a for a in args if a!='--draft'] or DIRECTIONS:
        render(key,'--draft' in args)
