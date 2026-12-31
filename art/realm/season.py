"""Blender entry point and carving tools for the three outer realms."""
import argparse
import sys
from pathlib import Path
from random import Random
from math import atan2
sys.path.insert(0, str(Path(__file__).resolve().parent))
from sculpt import *
from realm import flag, pine, palm, rng

WORLDS = ('emberfall', 'frostveil', 'sunken-crown')
rng2 = Random()
rand = rng2.uniform
pick = rng2.choice
BRASS = '*F59A35'
COPPER = '*BE6237'
HOT = '!FF4B0C'
CORE = '!FFBC21'
FIRE = '!FF7A0A'
ONYX = '29233D'
IRON = '*43374C'
SNOW = 'EEFBFF'
SEA = '=09CCD3'
HALO = '!73FFF6'
ABYSS = '052357'

def coat(k):
    return '#='+chroma[k]

def rim(k):
    return '#'+shade[k]

def light(k):
    return '#'+shine[k]

def illuminate(sc,p):
    # Each world uses the same key angle, with a different reflected sky and rim.
    key,back,bounce,ambient = (
        (((1,.72,.52),610),((1,.30,.081),710),((.49,.52,1),137),(.38,.35,.55)),
        (((.82,.92,1),472),((.2,1,.85),598),((.55,.44,1),171),(.39,.55,.96)),
        (((1,.886,.69),550),((1,.71,.39),430),((.49,.88,1),117),(.58,.86,1))
    )[p-3]
    for name,(col,power) in zip(('Sun','Horizon','Lake'),(key,back,bounce)):
        lamp = bpy.data.lights[name]
        lamp.energy,lamp.color = power,col
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (*ambient,1)
    if p==3:
        for color,power in ((HOT,3.2),(CORE,3.7),(FIRE,2.6)):
            material(color).node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = power

def tube(color,points,widths,n=12):
    """Round a spine with parallel transported cross sections."""
    pts = [Vector(v) for v in points]
    vs,faces = [],[]
    perp = Vector((0,1,0))
    for j,p in enumerate(pts):
        d = (pts[min(j+1,len(pts)-1)]-pts[max(j-1,0)]).normalized()
        if abs(perp.dot(d))>.994:
            perp = Vector((0,0,1)) if abs(d.z)<.9 else Vector((1,0,0))
        perp = (perp-d*perp.dot(d)).normalized()
        cross = d.cross(perp)
        r = widths[j] if isinstance(widths,(list,tuple)) else widths
        for i in range(n):
            t = tau*i/n
            vs.append(p+r*(perp*cos(t)+cross*sin(t)))
            if j:
                a,b = (j-1)*n+i,(j-1)*n+(i+1)%n
                faces.append((a,b,b+n,a+n))
    faces.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    solid(color,vs,faces,smooth=True)

def sweep(color,corners,widths):
    # Cubic Bezier centerline and radius profile.
    points,radii = [],[]
    for i in range(19):
        t = i/18
        w = ((1-t)**3,3*(1-t)**2*t,3*t*t*(1-t),t**3)
        points.append([sum(v[j]*a for v,a in zip(corners,w)) for j in range(3)])
        radii.append(sum(r*a for r,a in zip(widths,w)))
    tube(color,points,radii)

def candy(color,p,q,r,depth=None):
    v = Vector(q)-Vector(p)
    with place(*((Vector(q)+Vector(p))*.5),rz=atan2(v.y,v.x),ry=atan2(sqrt(v.x*v.x+v.y*v.y),v.z)):
        ball(color,0,0,0,r,depth or r,v.length*.5,detail=3)

def faceplate(color,profile,y,depth=.04,edge=.005):
    cross = sum(x*z1-x1*z for (x,z),(x1,z1) in zip(profile,profile[1:]+profile[:1]))
    if cross<0:
        profile = profile[::-1]
    layers(color,[[(x,d,z) for x,z in profile] for d in (y+depth/2,y-depth/2)],edge)

def wheel(color,x,y,z,r,t):
    with place(x,y,z,rx=pi/2):
        ring(color,0,0,0,r,t)

def eye(x,y,z,r,sign=1):
    ball(INK,x,y,z,r,r*.65,r*1.22,3)
    ball('FFFFFF',x-r*.23,y-r*.57,z+r*.38,r*.337)
    ball('7287D1',x+sign*r*.29,y-r*.546,z-r*.42,r*.125)

def gem(color,x,y,z,s,angle=0):
    with place(x,y,z,s,ry=angle):
        disc(color,0,0,0,.21,.66,.235,5,.009)
        disc(color,0,0,.65,.236,.35,.015,5,.006)

def star(color,x,y,z,r,points=4):
    profile = []
    for i in range(points*2):
        t = i*pi/points
        d = r if i%2==0 else r*.368
        profile.append((x+d*sin(t),z+d*cos(t)))
    faceplate(color,profile,y,r*.264,r*.04)

def side_detail(p):
    deep,medium,high,vein,lip = (
        ('342946','523B54','87515A',HOT,'3E3045'),
        ('0B4183','238ACE','88EFFF',HALO,'BEFBFF'),
        ('0D5B82','008FA8','36DEDA','8FF5E8','19CCCA')
    )[p-3]
    for col,r,z,h in ((deep,.951,-.169,.104),(medium,.986,-.113,.052),
                      (vein,.993,-.089,.036),(lip,1,-.062,.059)):
        disc(col,0,0,z,r,h,n=6,a=pi/2,edge=.008)
    for j in (1,2,3,4):
        a,b = HEX[j],HEX[j+1]
        for i in range(9):
            t = (i+.5)/9
            x,y = [a[m]*(1-t)+b[m]*t for m in range(2)]
            low = rand(.101,.191)+.089*(1-abs(y))
            with place(x*.895,y*.895,-.091-low,rz=rand(-.203,.203)):
                disc(pick((deep,medium,medium,high)),0,0,0,.009 if p==4 else .058,
                     low+.016,.096,n=6,edge=.006)
                if p==3:
                    disc(vein if i%4==2 else medium,0,0,low*.54,.091,.017,.097,6,.003)
                    disc(deep,0,0,low*.54+.015,.098,low*.45,.092,6)
                if p==5:
                    ball(pick((medium,high,'91F6D6')),0,0,low*.72,.099,.079,.069)
            if p==4 and i%2:
                disc('A9FBFF',x*.965,y*.965,-.099-low*.708,.005,low*.73,.04,5,.002)

def ember_floor():
    disc('~403044',0,0,-.044,.994,.044,n=6,a=pi/2,edge=.011)
    for edge in range(6):
        with place(rz=edge*tau/6):
            y = rand(-.301,.281)
            pts = [(.402,y*.986,.002),(.536,y+.096,.002),(.683,y+.031,.002),
                   (.754,y+.054,.002),(.865,y,.002)]
            for i in range(4):
                rod(HOT,pts[i],pts[i+1],.016,.022,8)
                rod(CORE,*(tuple(q[:2])+(.017,) for q in pts[i:i+2]),.005,n=6)
            rod(FIRE,pts[2],(.732,y-.126,.001),.012,.003,6)
            rod(HOT,pts[-1],(.864,y,-.096),.017,.009,7)
            for i in range(4):
                disc(pick(('~5D4957','~4F3948','~594259')),rand(.575,.766),rand(-.358,.352),
                     .001,rand(.044,.091),rand(.014,.044),n=6,edge=.008,a=.35)
    for _ in range(19):
        a = rand(0,tau)
        ball(pick((HOT,FIRE,CORE)),.751*cos(a),.751*sin(a),rand(.043,.234),rand(.006,.014),detail=1)

def frost_floor():
    disc('=2FBEE1',0,0,-.045,.995,.044,n=6,a=pi/2,edge=.011)
    # Six fractured shelves with irregular polygonal snow caps.
    for edge in range(6):
        with place(rz=edge*tau/6):
            profile = [(.247,-.124),(.827,-.461),(.846,.004),(.83,.456),(.232,.121),
                       (.156,.024)]
            layers('=ACEBFC',[[(x,y,z) for x,y in profile] for z in (-.006,.018)],.005)
            for _ in range(6):
                x,y = rand(.569,.783),rand(-.29,.29)
                ball(SNOW,x,y,.017,rand(.016,.08),rand(.016,.05),.009)
        with place(rz=(edge+.5)*tau/6):
            rod(HALO,(.44,0,.011),(.92,0,.012),.006,.012,7)
    for i in range(18):
        a = rand(0,tau)
        ball('!F6FDFF',.781*cos(a),.764*sin(a),rand(.013,.203),rand(.005,.011))

def coral(x,y,s,clr):
    with place(x,y,0,s,rz=rand(-.43,.43)):
        for sign in (-1,1):
            sweep(clr,[(0,0,.09),(.103*sign,0,.52),(.459*sign,.06,.163),(.449*sign,.04,.799)],
                  [.099,.08,.089,.059])
            ball(clr,.449*sign,.04,.799,.059)
            rod(clr,(.28*sign,.002,.39),(.268*sign,.03,.659),.077,.059)
            ball(clr,.268*sign,.03,.659,.06)
        rod(clr,(0,0,.038),(0,0,.897),.096,.063)
        ball(clr,0,0,.897,.063)

def crown_floor(k):
    disc('=13D5D2',0,0,-.046,.991,.046,n=6,a=pi/2,edge=.01)
    if k not in (2,3,5):
        disc('~F7B559',0,.078,-.006,.574,.057,.555,16,.011,ratio=.87)
        disc('~FFE2A0',0,.078,.04,.547,.029,.509,16,.01,ratio=.852)
    for i in range(32):
        a = rand(0,tau)
        r = rand(.61,.799)
        x,y = r*cos(a),r*sin(a)
        ball(pick(('AFFFEF','4DE8DE','E2FFF1')),x,y,.001,rand(.029,.077),.011,.003)
    for j in range(4):
        a = rand(-2.3,-.93)
        ball('=FFECD4',.764*cos(a),.746*sin(a),.006,.027)
    for x in (-.651,.65):
        coral(x,.057,.191,'FA5075')
        coral(x*.943,.222,.26,'FE895C')
        for i in range(3):
            ball('=FFF0D0',x+.059*i-.061,-.086,.022,rand(.018,.044))

def build(page,k,sc,test):
    reset()
    rng2.seed(7777*page+k)
    rng.seed(991*page+k)
    side_detail(page)
    if page==3:
        import emberfall
        ember_floor()
        emberfall.tiles[k](k)
    elif page==4:
        import frostveil
        frost_floor()
        frostveil.tiles[k](k)
    else:
        import crown
        crown_floor(k)
        crown.tiles[k](k)
    # Fixed side standard leaves the middle of the silhouette legible.
    x = -.603 if k in (1,4,6) or (page==4 and k in (2,3)) else .437
    disc(COPPER if page==3 else GOLD,x,-.378,.002,.036,.047,.025,8)
    flag(x,-.378,.029,k,1.358)
    finish()
    index = page*8+k
    print('LAND',index,'GPU',sc.cycles.device,'verts',sum(len(o.data.vertices) for o in sc.objects if o.type=='MESH'),flush=True)
    if not test:
        write_matte(sc,CACHE/f'mask-{index}.png')
    sc.render.filepath = str((CACHE if test else OUT)/f'{index}.webp')
    bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    sys.modules['season'] = sys.modules[__name__]
    parser = argparse.ArgumentParser()
    parser.add_argument('--test',action='store_true')
    parser.add_argument('--samples',type=int,default=44)
    parser.add_argument('page',type=int,choices=(3,4,5))
    parser.add_argument('indices',nargs='*',type=int)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    sc = scene_setup(args.samples)
    illuminate(sc,args.page)
    for k in args.indices or range(8):
        if k not in range(8):
            parser.error('Land indices must be in 0..7')
        build(args.page,k,sc,args.test)
