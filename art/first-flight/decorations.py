"""Front-on orthographic brass frame, woven pennant and winged capture celebration."""
from math import pi, tau, cos, sin
import bpy
from studio import wardrobe
from sculpt import solid, finish, materials, data
from insignia import (G, EDGE, BRONZE, W, BLUE, SKY, NAVY, RED, GLOW, ICE, SIDES,
                      ball, rod, place, compass, bezel, seal)


def frame():
    # Open centre. The raised top rosette should never cross the eyes.
    for c,r,t,y in ((BRONZE,.84,.078,.024),(G,.856,.071,0),(NAVY,.846,.044,-.047),
                    (BLUE,.84,.036,-.055),(EDGE,.78,.019,-.019),(G,.914,.017,-.012)):
        bezel(c,0,y,0,r,t)
    for i in range(24):
        a=i*tau/24
        with place(ry=a):
            if i%6==0:
                compass(0,-.1,.843,.104)
            elif i%3==0:
                compass(0,-.095,.844,.069,EDGE,False)
            else:
                ball(EDGE,0,-.091,.848,.022)
    for s in SIDES:
        for i in range(4):
            with place(ry=s*(2.26+.154*i)):
                ball(RED,0,-.076,.847,.103,.043,.046)
        with place(ry=s*.41):
            ball(RED,0,-.068,.845,.117,.044,.048)
    seal(0,-.18,.818,.219)
    seal(0,-.128,-.818,.219)


def flag(t):
    # Pole foot (-.62,-.88) maps to (.19,.94) in the 2-unit shot.
    rod(BRONZE,(-.62,.03,-.88),(-.62,.03,.68),.052,.045,20)
    rod(G,(-.625,.003,-.878),(-.625,.003,.68),.04,.038,18)
    for h in (-.793,-.31,.599):
        rod(EDGE,(-.62,.02,h),(-.62,.02,h+.071),.069,.067,20)
    ball(G,-.62,.016,.725,.085)
    compass(-.62,-.036,.792,.16)

    def point(u,v,front=0):
        # Travelling folds with a fixed hoist and a forked fly.
        a=t*tau-u*6.8
        bend=sin(a+.22*v)
        x=-.578+1.418*u-.255*max(0,1-abs(v*2-1))*u**4
        y=.122*u*bend-.017*front
        z=.615-.891*v+u*(.091*cos(a)-.052+.019*sin(a*2+v))
        return (x,y,z)

    for u0,u1,v0,v1,col in ((0,1,0,1,G),(.038,.944,.064,.936,BLUE),
                            (.039,.146,.067,.932,RED)):
        nu,nv=32,10
        vertices=[point(u0+(u1-u0)*i/nu,v0+(v1-v0)*j/nv,(G,BLUE,RED).index(col))
                  for j in range(nv+1) for i in range(nu+1)]
        faces=[(k,k+nu+1,k+nu+2,k+1) for j in range(nv) for i in range(nu)
               for k in [j*(nu+1)+i]]
        solid(col,vertices,faces,smooth=True)
    # The stitched insignia moves and rolls with the middle fold.
    x,y,z=point(.46,.5,5)
    with place(x,y,z,ry=.16*sin(t*tau),rz=-.21*cos(t*tau-3.1)):
        seal(0,0,0,.316)
        compass(0,-.175,0,.267,GLOW)


def burst(t):
    # Eased shockwave with an open middle for the claimed hex. The badge
    # lifts above the tile while shards of enamel arc away from the ring.
    fast=1-(1-t)**3
    wave=.18+.75*fast
    bezel(GLOW,0,0,0,wave,.037*(1-t)+.003)
    bezel(SKY,0,.013,0,wave-.071,.021*(1-t)+.004)
    for i in range(16):
        a=tau*(i+.32)/16+.28*t
        dist=.13+(.66+.044*cos(i*9))*fast
        radius=(.082+.043*sin(i*13)**2)*(.36+.79*sin(pi*t))*(1-t**3)
        with place(dist*sin(a),-.066-.08*sin(i),dist*cos(a)-.115*t*t,ry=a+.9*t):
            if i%2:
                compass(0,0,0,radius,EDGE if i%4==1 else ICE,center=False)
            else:
                rod((SKY,RED,W,G)[i//2%4],(0,0,-radius),(0,0,radius),radius*.198,radius*.4,6)
    lift=.45*sin(pi*min(t*1.7,1)/2)+.18+.075*t
    seal(0,-.215,lift,(.098+.299*sin(pi*min(t*1.78,1)/2))*(1-.65*t**6))


def render(save,ids):
    materials.clear()
    data.clear()
    scene=wardrobe.scene_setup(24)
    scene.render.threads_mode='FIXED'
    scene.render.threads=4
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.camera.location=(0,-6,0)
    scene.camera.rotation_euler=(pi/2,0,0)
    scene.camera.data.ortho_scale=2
    scene.camera.data.shift_y=0
    scene.view_settings.exposure=-.48
    wardrobe._setup_lighting(scene)
    # Hide prior frames inside the temporary Blender scene. No on-disk data is removed.
    for name,count,dim in [('frame',1,512),('flag',12,160),('burst',12,256)]:
        if ids and name not in ids:
            continue
        scene.render.resolution_x=scene.render.resolution_y=dim
        for i in range(count):
            for obj in scene.objects:
                if obj.type=='MESH':
                    obj.hide_render=True
            if name=='frame':
                frame()
            else:
                (flag if name=='flag' else burst)(i/count)
            finish()
            bpy.context.view_layer.update()
            save(scene,name,i)
