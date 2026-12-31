"""Posed Cycles plates on the Petalreach orthographic camera, one pass at a time."""
import sys
from pathlib import Path
from math import cos, sin, tau, pi, atan2
import runpy
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'.cache/quality/amrudin/life'
OUT.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(ROOT/'art/crossing'))
import bpy
import numpy as np
from mathutils import Vector,Matrix,Euler
import stage as s

def shot(sc,key):
    sc.render.filepath=str(OUT/(key+'.png'))
    bpy.ops.render.render(write_still=True)


def smooth(u):
    u=np.clip(u,0,1)
    return u*u*(3-2*u)


def land():
    # The shipped walk source runs its renderer on import. Borrow its exact
    # pose generator and studio while suppressing writes of the original takes.
    write=s.shot
    try:
        s.shot=lambda *args:None
        rig=runpy.run_path(str(ROOT/'art/crossing/pip.py'))
    finally:
        s.shot=write
    sc,mesh=rig['sc'],rig['mesh']
    sc.cycles.samples=16
    start=rig['pose'](0)
    x,y,z=start.T
    weight=smooth((x-.026)/.205)*smooth((z-.31)/.19)
    tail=smooth((-x-.33)/.163)*smooth((z-.341)/.42)
    anchor=Vector((.242,0,.476))
    bpy.context.view_layer.update()
    pieces=[(o,o.matrix_local.copy()) for o in rig['pip']['objects'][1:]]
    planted=z<.18
    for i in range(16):
        t=i/15
        # Compression on contact, chin and ears turn toward the player, release.
        dip=sin(pi*min(t/.25,1))**2
        look=smooth((t-.09)/.31)*(1-smooth((t-.64)/.36))
        lift=.033*look-.046*dip
        tilt=Euler((-.129*look,.082*dip-.115*look,-.343*look),'XYZ').to_matrix()
        m=Matrix.Translation(anchor+Vector((.019*dip,0,lift)))@tilt.to_4x4()@Matrix.Translation(-anchor)
        pts=start.copy()
        pts+=weight[:,None]*(start@np.asarray(tilt).T+np.asarray(m.translation)-start)
        pts[:,2]-=.029*dip*smooth((z-.19)/.19)*(1-weight)*(1-tail)
        swing=sin(t*pi)*sin(t*tau+.43)
        pts[:,1]+=tail*.198*swing
        pts[:,0]+=tail*(.093*look-.043*dip)
        pts[:,2]-=tail*.061*sin(t*pi)**2
        assert np.max(abs(pts[planted]-start[planted]))<1e-6
        for obj,base in pieces:
            obj.matrix_local=m@base
        mesh.vertices.foreach_set('co',pts.ravel())
        mesh.update()
        shot(sc,'land-%02d'%i)


def swim(t):
    # A tight turn below the rail, speed easing as the head breaks the surface.
    a=pi*t
    wave=tau*3*t
    x=.87-.681*cos(a)
    y=1.593-1.945*sin(a)
    heading=atan2(-1.945*cos(a),.681*sin(a))
    z=-.916+.066*sin(a)**4
    # The trailing joints follow the turn with phase lag and increasing travel.
    def spine(u):
        turn=max(0,a-u*.378)
        return atan2(-1.945*cos(turn),.681*sin(turn))+(.077+.675*u**1.44)*sin(wave-5.9*u)
    def joint(u):
        b=spine(.5*u)
        c=spine(u)
        return x-u*cos(b),y-u*sin(b),c
    with s.place(x,y,z,rz=heading+.061*sin(wave)):
        s.ball('FFF4D4',.008,0,0,.31,.168,.116,3)
        s.ball('=FF5821',.115,0,.04,.151,.157,.098,3)
        for k in (-1,1):
            s.ball('192244',.20,k*.114,.066,.034)
            s.ball('!FFF4D4',.21,k*.123,.09,.012)
            with s.place(-.055,k*.115,0,rz=k*(.62+.28*sin(wave-.36)),rx=k*.24*sin(wave)):
                s.ball('FFA329',-.013,.115*k,0,.078,.148,.024,3)
    for j,(u,r,d,col) in enumerate(((.166,.169,.216,'FFF2C7'),(.269,.147,.162,'=F54F1E'),
            (.392,.115,.161,'FFF4CC'),(.487,.087,.142,'=FF8A23'))):
        px,py,b=joint(u)
        with s.place(px,py,z-.005*j,rz=b):
            s.ball(col,0,0,0,d,r,r*.793,3)
    px,py,b=joint(.547)
    with s.place(px,py,z-.016,rz=b+.36*sin(wave-4.4)):
        for k in (-1,1):
            with s.place(rz=k*.406):
                s.ball('=FD661E',-.115,0,0,.161,.067,.043,3)
                s.ball('FFF1B9',-.216,0,0,.084,.053,.032,3)
    # Project actual water-plane wavelets, broken arcs toward the key light.
    for start in (.42,.508):
        u=(t-start)/.31
        if not 0<u<1:
            continue
        radius=.113+.446*(1-(1-u)**2)
        for ang,arc,col in [(.1,1.77,'!C6FFFF'),(2.04,1.17,'87EAE9'),(3.45,2.14,'!9EFFFF')]:
            s.tube(col,[(.89+radius*cos(ang+arc*j/19),-.35+radius*sin(ang+arc*j/19),-.88)
                        for j in range(20)],.023*sin(pi*u)**.6,8)


def koi():
    sc=s.studio(10)
    s.frame(sc,2.4,2.4,50,x=.86,v=-.15)
    for i in range(48):
        swim(i/47)
        meshes=s.cast()
        shot(sc,'fish-%02d'%i)
        for m in meshes:
            m.hide_render=True


if __name__=='__main__':
    if sys.argv[-1]=='land':
        land()
    elif sys.argv[-1]=='koi':
        koi()
    else:
        raise ValueError('Specify land or koi')
