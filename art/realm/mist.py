"""Carved cloud banks on the same axials as the explored map."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from realm import *
sc=scene_setup(36)
scratch=CACHE/'mist'
scratch.mkdir(parents=True,exist_ok=True)
for i in range(8):
    reset()
    rng.seed(3882+i)
    for color,z,r,h in [('436BA1',-.23,.95,.17),('91BADA',-.107,.99,.078),('CADFF1',-.054,1,.091)]:
        disc(color,0,0,z,r,h,n=6,edge=.04,a=pi/2)
    for j in range(6):
        a=pi/2+j*pi/3
        for dist,sz,z,col in [(.78,.21,-.10,'87B3DF'),(.51,.31,-.02,'D8E9F9')]:
            ball(col,cos(a)*dist,sin(a)*dist,z,sz*.98,sz,sz*.5)
    ball('E1F1FF',0,0,.006,.578,.56,.13)
    for j in range(8):
        x=rand(-.45,.45)
        y=rand(-.37,.34)
        size=rand(.17,.31)
        ball('F1FAFF',x,y,.046,size,size*.91,rand(.45,.72)*size)
    finish()
    sc.render.filepath=str(scratch/f'{i}.webp')
    bpy.ops.render.render(write_still=True)

