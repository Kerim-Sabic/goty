"""Low timber ferry deck with an enamel rim and lotus garlands for the two wardrobe stages."""
import sys
from math import sin,cos,tau,pi,sqrt
from pathlib import Path
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'realm'),str(HERE.parent/'first-flight'),str(HERE.parent/'wardrobe')]
import bpy
from sculpt import ball, place, disc, ring, box, layers, finish, scene_setup
from robes import G,H,SEA,JADE,W,ROSE,PINK,petal


def pier():
    for radius,z,h,c in ((.97,-.14,.047,G),(.99,-.107,.103,'=046069'),(1.,-.034,.052,G),(.962,0,.023,'903A18')):
        disc(c,0,0,z,radius,h,n=96,edge=.011)
    for i in range(-9,10):
        a,b = i*.1-.048,i*.1+.048
        ax = sqrt(.936-a*a)
        bx = sqrt(.936-b*b)
        layers(('E69D52','FFBC73','FBA962')[i%3],
               [[(-ax,a,k),(ax,a,k),(bx,b,k),(-bx,b,k)] for k in (.012,.036)],.005)
    ring(H,0,0,.034,.968,.012,96)
    ring(G,0,0,.031,.806,.011,96)
    for j in range(32):
        with place(rz=tau*j/32):
            ball(H,0,-.992,-.071,.018)
            if j%2==0:
                with place(0,-.892,.037,rz=pi/4):
                    box(G,0,0,0,.065,.065,.013,.009)
    for s in (-1,1):
        with place(.887*s,-.229,.032):
            for j in range(8):
                with place(rz=j*pi/4):
                    petal(JADE if j%2 else SEA,0,0,0,.064,.185,0,1.024)
                    petal(ROSE if j%2 else PINK,0,0,.043,.054,.121,0,.618)
            ball(H,0,0,.158,.043)
    finish()


if __name__=='__main__':
    sc=scene_setup(56)
    sc.render.threads_mode='FIXED'
    sc.render.threads=4
    sc.render.resolution_x=768
    sc.render.resolution_y=288
    sc.camera.rotation_euler=(pi/2-.223,0,0)
    sc.camera.location=(0,-6.2*cos(.223),6.2*sin(.223))
    sc.camera.data.ortho_scale=2.212
    sc.camera.data.shift_y=-.016
    sc.render.filepath=str(HERE.parents[1]/'assets/petalreach/plinth.webp')
    pier()
    # A broad area shadow for the planted boots at the deck centre. No fixed
    # silhouettes on the right, since each companion hops up on the sixth beat.
    before=set(sc.objects)
    ball('321536',-.071,-.056,.156,.273,.158,.088,3)
    ball('321536',-.068,-.066,.504,.337,.229,.232,3)
    finish()
    for blocker in set(sc.objects)-before:
        blocker.visible_camera=False
        blocker.visible_glossy=False
    bpy.ops.render.render(write_still=True)
