"""Twelve genuine hinge poses per finish. Each has a two-unit load-bearing span."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from stage import *
from math import sqrt

def deck(kind):
    lamp=kind=='lantern'
    jade=kind=='jade'
    beam,edge,planks=[
       (BARK,'=A33A2B',('E79043','EC9D51','FFD080')),
       ('033D56','=06776F',('31DAB1','57EABA','8FFFF0')),
       ('581947','=C61A42',('CF4460','DB4858','FD6963'))
    ][['cedar','jade','lantern'].index(kind)]
    # Planks bevel only at their top edges. Longitudinal beams transfer the load.
    for y in (-.612,.605):
        box(beam,1,y,-.314,2.013,.213,.194,.024)
        box(edge,1,y,-.257,2.015,.25,.124,.022)
        box(GILT,1,y,-.191,2.009,.267,.044,.008)
    for j in range(7):
        x=(j+.5)*2/7
        box(planks[(0,1,0,2,1,0,1)[j]],x,0,-.156,.2859,1.55,.156,.02)
        for y in (-.608,.618):
            disc(GILT,x,y,-.018,.037,.024,n=9)
    # Clear walking lane in the foreground, handrail on the far side.
    for x in (.204,1.,1.796):
        disc(beam,x,.675,-.117,.084,.54,n=10)
        disc(GILT,x,.675,.419,.105,.065,n=10)
        disc(BRASS,x,.675,.036,.099,.089,n=10)
        if lamp and x==1:
            ball('!FFE88D',x,.677,.65,.201,.167,.214)
            disc('811842',x,.677,.827,.177,.089,.067,n=8)
            ball(BRASS,x,.677,.937,.044)
            disc('!FF8133',x,.677,.627,.205,.069,n=12,edge=.009)
        elif not lamp or x!=1:
            ball('=0CB59A' if jade else GILT,x,.675,.52,.085)
    box(edge,1,.674,.271,2.004,.124,.114,.02)
    box(GILT,1,.674,.358,2.005,.139,.039,.015)
    for j in range(6):
        x=(j+.5)/3
        box(beam,x,.679,.008,.046,.07,.27,.008)
    if jade:
        for x in (.575,1.425):
            wheel(GOLD,x,.624,.229,.19,.021)
            boss('=60FFDA',x,.598,.228,.085)
    # Forged flanges. The leading edge meets the next piece's fixed hinge.
    for x in (.091,1.91):
        box(BRASS,x,-.711,-.312,.137,.106,.256,.02)
        boss(GILT,x,-.788,-.191,.043,.033,n=12)
    for x in (.47,1.53):
        with place(x,-.756,-.214,ry=pi/4):
            box('!FFBD44' if lamp else GILT,0,0,-.047,.094,.041,.094,.009)
    boss(GOLD,1,-.765,-.244,.142,.073)
    boss(edge,1,-.799,-.244,.111,.041)
    blossom(1,-.807,-.236,.094,'FFF6E8' if not lamp else '!FFAD21',pi/2)

def panels(sc):
    # Screen x interval [-.7,2.3], v from +2.6 to -.9. Anchor x=0 v=0.
    frame(sc,3.,3.5,100,.8,.85)
    angles=(66,63,57,49,39,27,14,4,0,3.25,.91,0)
    for kind in ('cedar','jade','lantern'):
        deck(kind)
        solids=cast()
        for i,a in enumerate(angles):
            for obj in solids: obj.rotation_euler.y=-radians(a)
            shot(sc,kind+'-%02d'%i)
        for obj in solids: obj.hide_render=True

def measure(sc):
    # All four accents face the lens. End flanges have a square, unambiguous
    # outer cut. No perspective correction, counted notches or labels.
    with place(rx=pi/2-P):
        box('052A40',0,-.02,-.12,3.0,.328,.186,.014)
        box(BRASS,0,0,-.01,3.0,.295,.115,.01)
        box('205562',0,0,.064,2.847,.221,.064,.01)
        box('!FFF9D4',0,0,.109,2.78,.119,.047,.021)
        for s in (-1,1):
            x=s*1.403
            box('042732',x,-.016,-.071,.194,.47,.143,.011)
            box(GOLD,x,0,.071,.194,.433,.122,.015)
            box(BONE,x+s*.052,0,.184,.052,.389,.021,.005)
    objs=cast()
    frame(sc,3.0,.56,180)
    shot(sc,'rail')
    for ob in objs: ob.hide_render=True
    with place(rx=pi/2-P):
        box('632A16',0,-.01,-.068,.30,.129,.046,.022)
        box('!FFAB14',0,.009,-.022,.287,.091,.043,.016)
        box('!FFF7A2',0,.027,.016,.283,.026,.025,.009)
    objs=cast()
    frame(sc,.3,.16,400)
    shot(sc,'dash')
    for ob in objs: ob.hide_render=True
    with place(rx=pi/2-P):
        disc('482034',0,0,0,.189,.08,n=20)
        disc(GILT,0,0,.076,.156,.062,n=18)
        disc('!FFE777',0,0,.131,.101,.027,n=16)
    objs=cast()
    frame(sc,.4,.4,240)
    shot(sc,'tip')
    for ob in objs: ob.hide_render=True
    with place(rx=-P):
        for z,c,size in ((.048,BARK,1),(-.022,GOLD,.88),(-.082,'!FFE381',.686)):
            with place(y=z,s=size):
                faceplate(c,[(-.223,.213),(-.223,-.213),(.22,0)],0,.08,.016)
    arrow=cast()
    frame(sc,.48,.48,230)
    shot(sc,'more')
    for ob in arrow: ob.hide_render=True

if __name__=='__main__':
    sc=studio(20)
    measure(sc)
    panels(sc)
