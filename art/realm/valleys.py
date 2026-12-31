"""Quiet terrain lets the eight main landmarks read as one connected realm.
blender -b --factory-startup --python art/realm/valleys.py -- <index 0-5>
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from realm import *
import season,horizons,petalreach,meridian
index = int(sys.argv[-1])
page = [0,6,7,3,4,5][index]
sc = scene_setup(28)
if 3<=page<=5: season.illuminate(sc,page)
if page>=6: horizons.lighting(sc,page)
scratch=CACHE/'valleys'
scratch.mkdir(parents=True,exist_ok=True)
for i in range(4):
    reset()
    rng.seed(page*100+i)
    season.rng2.seed(page*100+i)
    if page==0:
        base(2)
        garden(2,48)
    elif page>=6:
        (petalreach if page==6 else meridian).floor(i)
    else:
        season.side_detail(page)
        if page==3:season.ember_floor()
        elif page==4:season.frost_floor()
        else:season.crown_floor(2)
    sign=1 if i%2==0 else -1
    if page in [0,4,6]:
        k={0:0,4:7,6:6}[page]
        for x,y,h in [(-.5,.22,.38),(-.3,.36,.45),(.55,.04,.33),(.43,-.2,.18),(.47,.39,.37)]:
            if page==6 or x>0 and page==0:oak(x*sign,y,h*.8,k)
            else:pine(x*sign,y,h*(.72 if i==0 else 1),k)
        for j in range(8):
            ball(('FFF4CA','FFD263','FFFCEF')[j%3],rand(-.65,.65),rand(-.33,.27),.025,.028)
    if page==3:
        for j in range(6):
            x,y=(-.48,.52)[j%2]*sign,rand(-.23,.28)
            disc('914450',x,y,.001,rand(.072,.19),rand(.07,.24),.05,6)
            disc('!FF873C',x+.089,y-.046,.009,.047,.12,.006,5)
    if page==7:
        for j in range(2):
            x=(-.52,.52)[j]
            for h,r in [(.0,.12),(.05,.09),(.25,.111)]:disc(GOLD,x,.195,h,r,.052,n=14)
            disc('105056',x,.195,.05,.086,.22,n=14)
            ball('!FFDE84',x,.195,.344,.089)
    if page==5:
        for j in range(3):
            ball('47D1C3',-.42*sign+.13*j,.245,.011,.084,.061,.026)
            ball('FFFFFF',-.42*sign+.13*j,.245,.032,.058,.029,.019)
    if i in (1,2) or page in (5,7):
        for j in range(12):
            x=(j-5.5)*.149
            with place(x,.08+.18*sin(x*5)*sign,.012,rz=.3*cos(x*5)*sign):
                box('D89B57' if page==5 else ('FFDAA3' if page!=3 else 'E89054'),0,0,0,.117,.104,.024,.01)
    if i==3:flag(-.32,-.1,0,(index+1)%8,1.06)
    finish()
    sc.render.filepath=str(scratch/f'{index}-{i}.webp')
    bpy.ops.render.render(write_still=True)
