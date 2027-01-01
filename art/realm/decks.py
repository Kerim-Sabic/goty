"""Render the six Play and Results decks to a new staging directory.

blender -b --factory-startup -t 3 --python-exit-code 1 -P art/realm/decks.py -- --out .cache/deck-review
"""
import argparse
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))


def staging():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    out = args.out.resolve()
    cache = HERE.parents[1] / '.cache'
    if cache not in out.parents:
        parser.error('Choose a new directory under the project .cache')
    # Require exclusive creation even when the previous render was interrupted.
    out.mkdir(parents=True, exist_ok=False)
    return out


out = staging()
from realm import (GOLD, ball, base, box, bpy, disc, finish, garden, layers,
                   materials, pi, pine, place, reset, rng, scene_setup)
import petalreach, season, meridian, horizons


def platform(world):
    wood=['~A77651','~B46042','~218783','~793C42','=80CBE2','~D49357'][world]
    band=['265C51','911D36','085051','442638','1E5380','125063'][world]
    brass=['*FFC267','*FFC053','*FBC154','*FF8838','*F6F4DC','*F3B850'][world]
    # Long octagonal landing with an inset apron and a turned edge.
    def pad(color,s,z,h,bevel):
        path=[(-.49,-.501),(.49,-.501),(.666,-.308),(.666,.041),(.386,.349),(-.386,.349),(-.666,.041),(-.666,-.308)]
        layers(color,[[(x*s,y*s-.005,t) for x,y in path] for t in [z,z+h]],bevel)
    pad(band,.97,-.035,.122,.012)
    pad(brass,1,.041,.025,.005)
    pad(band,1,.066,.045,.006)
    pad(brass,1.014,.108,.027,.006)
    pad(wood,.989,.132,.023,.006)
    for x in [-.347,-.225,.225,.347]:
        ball(brass,x,-.508,.086,.012,.01,.012)
    with place(0,-.516,.087,rx=pi/2):
        disc(brass,0,0,0,.072,.018,n=4,a=0,edge=.004,ratio=.7)
        disc(band,0,0,.017,.046,.009,n=4,a=0,edge=.002,ratio=.7)
        ball('!FFF4CB',0,0,.026,.014)
    for side in [-1,1]:
        for x,y in [(.594,-.266),(.385,-.438)]:
            disc(brass,x*side,y,.155,.023,.007,n=12)


def render(world):
    # Lighting page numbers predate the current realm order.
    page=[0,6,7,3,4,5][world]
    materials.clear()
    sc=scene_setup(32)
    sc.render.threads_mode='FIXED'
    sc.render.threads=3
    if 3<=page<=5: season.illuminate(sc,page)
    if page>=6: horizons.lighting(sc,page)
    reset()
    rng.seed(page*100)
    season.rng2.seed(page*100)
    if world==1:
        petalreach.floor(2)
        petalreach.cherry(-.667,.34,.02,.334)
        petalreach.cherry(.686,.305,.02,.244)
        for x,y in [(.475,-.389),(-.557,-.273)]:petalreach.blossom(x,y,.157,.04,petalreach.MILK,angle=x*7)
    elif world==0:
        base(2);garden(2,48)
        for d in [-1,1]:pine(.649*d,.23,.4,0)
    elif world==2:
        # Shift the flanking tower clusters clear of the presentation surface.
        def edgebox(c,x,y,*args,**kwargs):
            box(c,x,y+.27 if abs(x)>.54 and 0<=y<.31 else y,*args,**kwargs)
        original = meridian.box
        try:
            meridian.box = edgebox
            meridian.floor(0)
        finally:
            meridian.box = original
        for x in [-.683,.683]:
            disc(GOLD,x,.295,0,.09,.27,n=12)
            ball('!FFD56A',x,.295,.27,.087)
    else:
        season.side_detail(page)
        if world==3:season.ember_floor()
        if world==4:
            season.frost_floor()
            for d in [-1,1]:pine(.663*d,.25,.36,7)
        if world==5:
            original=season.coral
            try:
                season.coral = lambda x,y,*args: original(x*1.09,y+.166,*args)
                season.crown_floor(2)
            finally:
                season.coral = original
    platform(world)
    finish()
    sc.render.filepath=str(out/f'deck-{world}.webp')
    if 'FINISHED' not in bpy.ops.render.render(write_still=True):
        raise RuntimeError(f'Could not render deck {world}')


# Keep the original review order across runs.
for world in (1, 2, 4, 0, 3, 5):
    render(world)
