"""Geometry shared by two cosmetic capitals. Reuse the realm's camera and mesh tools."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'realm'))
from horizons import *

WORK=ROOT/'.cache/models/celestial-islands'
ART=ROOT/'assets/celestial'
COUNT=16
FPS=10
AUREATE='*FFB017'
HONEY='*FFDA6D'
VERMILION='=E43B25'
OXBLOOD='9B2134'
SOLAR='!FFF38A'
FLARE='!FF9118'
MARBLE='=FFF1DF'
GARNET='=AF1837'
BRONZE='*AA4F1A'
LAPIS='=1842AD'
SKY='=08D4FF'
MOONSTONE='*C3DCFF'
FROST='!ABFCFF'
PEACOCK='=04688B'
NIGHT='191F54'
COSMOS='=3D269B'
ORCHID='=9738DD'
GLACIER='=86DAFF'
MILK='F3F3FF'
COLD='!32D4FF'
PLASMA='!B65DFF'

def lights(sc,sun,t):
    if sun:
        lamps=(((1,.86,.68),501),((1,.586,.212),716),((.337,.62,1),152))
        sky=(.75,.67,.98)
    else:
        lamps=(((.794,.909,1),423),((.471,.287,1),839),((.23,.913,1),188))
        sky=(.472,.385,.733)
    for name,(col,power) in zip(('Sun','Horizon','Lake'),lamps):
        lamp=bpy.data.lights[name]
        lamp.energy,lamp.color=power,col
    sc.world.node_tree.nodes['Background'].inputs[0].default_value=(*sky,1)
    for key,value in ((SOLAR,3.74+.41*cos(t)),(FLARE,2.589),(COLD,2.205),
                      (FROST,2.51-.498*sin(t)),(PLASMA,1.82)):
        material(key).node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=value

def halo(col,x,y,z,r,amount=.62):
    """Light scattered through a thin spherical veil with a feathered edge."""
    key=f'Halo{amount}'+col[-6:]
    if key not in materials:
        nt=material(key).node_tree
        light=nt.nodes.new('ShaderNodeEmission')
        light.inputs[0].default_value=rgb(col)
        light.inputs[1].default_value=2.7
        clear=nt.nodes.new('ShaderNodeBsdfTransparent')
        facing=nt.nodes.new('ShaderNodeLayerWeight')
        facing.inputs['Blend'].default_value=.5
        weight=nt.nodes.new('ShaderNodeMath')
        weight.operation='SUBTRACT'
        weight.inputs[0].default_value=1
        nt.links.new(facing.outputs['Facing'],weight.inputs[1])
        fall=nt.nodes.new('ShaderNodeMath')
        fall.operation='POWER'
        fall.inputs[1].default_value=4.42
        nt.links.new(weight.outputs[0],fall.inputs[0])
        strength=nt.nodes.new('ShaderNodeMath')
        strength.operation='MULTIPLY'
        strength.inputs[1].default_value=amount
        nt.links.new(fall.outputs[0],strength.inputs[0])
        mix=nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(strength.outputs[0],mix.inputs[0])
        nt.links.new(clear.outputs[0],mix.inputs[1])
        nt.links.new(light.outputs[0],mix.inputs[2])
        nt.links.new(mix.outputs[0],nt.nodes['Material Output'].inputs[0])
    ball(key,x,y,z,r,detail=3)

def cut_gem(col,x,y,z,r):
    with place(x,y,z,r):
        disc(col,0,0,-.93,.05,.873,1,8,.03,pi/8)
        disc(col,0,0,-.071,1,.641,.612,8,.03,pi/8)
        disc(col,0,0,.56,.616,.236,.092,8,.029,pi/8)

def compass_star(col,p,r,angle=0,core=None,points=4):
    # Faceted, double-pointed star. Its long axis follows the viewer's vertical.
    with place(*p,s=r,rx=-PITCH,rz=0):
        outline=[]
        for i in range(points*2):
            a=angle+i*pi/points
            radius=1 if i%2==0 else .34
            outline.append((radius*sin(a),0,radius*cos(a)))
        vertices=outline+[(0,-.473,0),(0,.44,0)]
        n=2*points
        solid(col,vertices,[(i,(i+1)%n,n+1) for i in range(n)]+
              [(n,(i+1)%n,i) for i in range(n)],.023)
        if core:
            ball(core,0,-.45,0,.164)

def base(sun,t):
    """Same circumradius, rim plane and pointed front as the playable islands."""
    dark,middle,metal,sill,vein,top=(
       ('5A2034',OXBLOOD,AUREATE,HONEY,FLARE,MARBLE) if sun else
       ('110F42',COSMOS,MOONSTONE,GLACIER,COLD,NIGHT))
    for r,z,h,c in ((.934,-.213,.132,dark),(.971,-.153,.058,middle),(.987,-.116,.034,metal),
                    (.991,-.087,.027,vein),(1,-.067,.047,metal),(.994,-.03,.033,top)):
        disc(c,0,0,z,r,h,n=6,a=pi/2,edge=.007)
    for j in range(6):
        with place(rz=(j-.5)*pi/3):
            box(metal,0,-.819,.004,.943,.02,.008,.002)
            with place(0,-.793,.008,rz=pi/4):
                box(sill,0,0,0,.073,.073,.017,.003)
                box(middle,0,0,.017,.045,.045,.013,.003)
            if j not in (0,1,2,5):
                continue
            for i in range(7):
                x=(i-3)*.138
                h=.119+.038*(1+sin(i*2.413+.5))+.072*(.5-abs(x))
                if j in (0,1) and x*(1 if j==1 else -1)<-.14:
                    h*=.618
                disc(middle if i%2 else dark,x,-.777,-.09-h,.028,h,.105,6,.006)
                disc(metal,x,-.813,-.184,.047,.102,.065,6,.005)
                disc(sill,x,-.818,-.186,.041,.022,.057,6,.003)
                if i%2==0:
                    cut_gem(vein,x,-.856,-.129,.031)
    for i in range(6):
        with place(rz=tau*i/6):
            with place(0,-.94,-.108,ry=pi/4):
                box(metal,0,0,-.051,.102,.061,.102,.007)
                box(middle,0,-.044,-.034,.069,.048,.069,.005)
    disc(middle,0,.043,.003,.743,.023,n=48)
    ring(metal,0,.043,.028,.733,.014)
    disc('=FFCD6A' if sun else '=2738A0',0,.043,.024,.704,.011,n=48)
    ring(vein,0,.043,.037,.669,.006)
    for j in range(24):
        with place(0,.043,.037,rz=tau*j/24):
            box(metal,0,.64,0,.018,.071 if j%3==0 else .038,.01,.002)

def feather(p,q,w,curve,col,edge,spine=None):
    """Carve a convex, tapering feather along a curved three-dimensional shaft."""
    p,q=Vector(p),Vector(q)
    v=q-p
    side=Vector((-v.z,0,v.x)).normalized()
    bend=Vector(curve)
    rings=[]
    ribs=[]
    for j in range(17):
        u=j/16
        m=p+v*u+bend*(4*u*(1-u))
        breadth=w*(.056+sin(pi*u)**.84*(1.127-.346*u))*(1-.744*u**6)
        rings.append([m+side*(cos(a)*breadth)+Vector((0,sin(a)*breadth*.488,0))
                      for a in (tau*i/10 for i in range(10))])
        ribs.append(m-Vector((0,breadth*.472,0)))
    layers(col,rings)
    tube(edge,[ring[0] for ring in rings],[w*(.115-.061*i/16) for i in range(17)],7)
    if spine:
        tube(spine,ribs,[w*(.082-.057*i/16) for i in range(17)],6)

def falling(t,sun):
    # A handful of independent glints rise in an alternating rhythm. They
    # contract to a pinprick before returning to the start of their paths.
    for i in range(18):
        d=1 if i%2 else -1
        u=(t/tau+i*.381966)%1
        x=d*(.517+.221*(.5+.5*sin(i*7.17))+.057*sin(u*3.74+i))
        y=-.072+.363*cos(i*3.61)
        z=.09+u*(.572+.21*cos(i*5.1))
        r=(.025+.014*sin(i*2.39))*sin(pi*u)**1.4
        if r>.001:
            compass_star(SOLAR if sun else FROST,(x,y,z),r,.23*sin(i+t))

def comet(path,t,color,core,r,extent=1.19):
    points=[path(t-extent*(1-i/30)) for i in range(31)]
    tube(color,points,[r*(.011+.161*(i/30)**1.434) for i in range(31)],8)
    for i in range(5):
        ball(core,*path(t-extent*(.384+i*.217)),r*(.16-.021*i))
    p=points[-1]
    halo(color,*p,r*1.341,.361)
    compass_star(core,p,r,.248*sin(t),color)
