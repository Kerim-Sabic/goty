"""Two outer horizons, pages 6 and 7. Shares Cloudbreak's exact lens and mask passes."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from season import *

NAMES = {6:'petalreach',7:'meridian'}
LACQUER = '=C9233B'
WOODRED = '6D232D'
PLUM = '432041'
BLUSH = 'FFA7CB'
JADE = '=04765E'
DEEP = '0F3046'
GILT = '*FFD062'
GLOW = '!FFD367'
WARM = '!FFF4B6'
BREEZE = '=29DEF3'
PEARL = '=FFFAE2'

def lighting(sc,page):
    if page==6:
        lights = (((1,.78,.62),534),((1,.55,.72),657),((.38,.84,1),158))
        ambient = (.76,.57,.89)
    else:
        lights = (((1,.83,.58),590),((.3,1,.85),622),((.47,.75,1),143))
        ambient = (.49,.64,.78)
    for name,(rgb,power) in zip(('Sun','Horizon','Lake'),lights):
        lamp = bpy.data.lights[name]
        lamp.energy,lamp.color = power,rgb
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (*ambient,1)

def boss(col,x,y,z,r,depth=.032,n=40,edge=.005):
    # Turn a lathed disk on its side, front face at the given y coordinate.
    with place(x,y+depth,z,rx=pi/2):
        disc(col,0,0,0,r,depth,n=n,edge=edge)

def blossom(x,y,z,s,col=BLUSH,tilt=0,angle=0):
    with place(x,y,z,s,rx=tilt):
        for i in range(5):
            with place(rz=i*tau/5+angle):
                ball(col,0,.478,.09,.376,.508,.185)
        ball(GILT,0,0,.206,.247,.247,.157)

def lantern(x,y,z,r,body=LACQUER,band=GOLD):
    with place(x,y,z,r):
        ball(body,0,0,0,1,1,1.22)
        for j in (-1,1):
            disc(band,0,0,j*1.04-.105,.593,.21,n=10)
        disc(GLOW,0,0,-.116,1.008,.232,n=16)
        disc(body,0,0,-1.79,.218,.619,.108,8)

def eaves(col,x,y,z,w,h,trim=GILT):
    # Widen a square hip roof towards the tips. Edge height follows a fourth
    # power curve so the tips rise above each of the four shallow bows.
    with place(x,y,z,w):
        def course(r,b):
            return [(r*a,r*c,(b+.158*(a*c)**4)*h/w) for j in range(4)
                    for i in range(12)
                    for a,c in [((-1+i/6,-1),(1,-1+i/6),(1-i/6,1),(-1,1-i/6))[j]]]
        layers(trim,[course(1,-.075),course(1,0)],.005)
        layers(col,[course(1,.001),course(.98,.139),
                    course(.667,.307),course(.405,.586),course(.19,.978)],.007)
        for j in range(4):
            with place(rz=j*pi/2):
                tube(trim,[(.997,.997,.16*h/w),(.984,.984,.298*h/w),(.664,.664,.464*h/w),
                    (.403,.403,.739*h/w),(.19,.19,1.128*h/w)],.029,8)
                ball(trim,1,1,.255*h/w,.06)

def cog(col,r=.35,teeth=14,depth=.07,hole=.64,arms=6):
    # Working open ring, raised hub and separate curved-edge tooth blocks.
    def wall(inner,outer):
        n=teeth*4
        vs=[(x*cos(tau*j/n),x*sin(tau*j/n),z) for j in range(n)
            for x,z in [(inner,0),(outer,0),(outer,depth),(inner,depth)]]
        fs=[(4*j+k,4*j+(k+1)%4,4*((j+1)%n)+(k+1)%4,4*((j+1)%n)+k)
            for j in range(n) for k in range(4)]
        solid(col,vs,fs,r*.012)
    wall(r*hole,r)
    for i in range(teeth):
        with place(rz=i*tau/teeth):
            box(col,1.052*r,0,0,r*.207,2.85*r/teeth,depth,r*.017,.914)
    if arms:
        disc(col,0,0,-depth*.137,r*.248,depth*1.29,n=20)
        for i in range(arms):
            with place(rz=i*tau/arms):
                box(col,r*.401,0,.071*depth,r*.579,r*.143,.856*depth,r*.013)

def clock(x,y,z,r,c,hh=10,mm=2):
    with place(x,y,z,r):
        boss(c,0,0,0,1.08,.318)
        boss(GILT,0,-.078,0,1.02,.141)
        boss(PEARL,0,-.09,0,.936,.046)
        wheel(GOLD,0,-.098,0,.95,.05)
        for j in range(12):
            with place(0,0,0,ry=j*tau/12):
                box(DEEP,0,-.115,.671 if j%3==0 else .728,.072,.042,.193 if j%3==0 else .13,.009)
        for i,(a,l) in enumerate(((hh+mm/12,.546),(mm,.743))):
            with place(0,0,0,ry=a*tau/12):
                faceplate(DEEP if not i else c,[(-.052,-.157),(-.087,l*.69),(0,l),(.087,l*.69),(.052,-.157)],-.158-i*.046,.048)
        boss(GOLD,0,-.258,0,.143,.14,n=18)

def render(sc,page,k,test):
    reset()
    rng.seed(455*page+k)
    rng2.seed(2099*page+k)
    if page==6:
        import petalreach as design
    else:
        import meridian as design
    design.floor(k)
    design.tiles[k](k)
    x = -.621 if k in design.LEFT else .456
    disc(GOLD,x,-.373,.002,.033,.048,.025,8)
    flag(x,-.373,.029,k,1.358)
    finish()
    index=page*8+k
    if not test:
        write_matte(sc,CACHE/f'mask-{index}.png')
    sc.render.filepath=str((CACHE if test else OUT)/f'{index}.webp')
    print('LAND',index,'GPU',sc.cycles.device,flush=True)
    bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    sys.modules['horizons']=sys.modules[__name__]
    p=argparse.ArgumentParser()
    p.add_argument('--test',action='store_true')
    p.add_argument('--samples',type=int,default=48)
    p.add_argument('page',type=int,choices=NAMES)
    p.add_argument('tiles',type=int,nargs='*')
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
    sc=scene_setup(args.samples)
    lighting(sc,args.page)
    for k in args.tiles or range(8):
        if k not in range(8):
            p.error('Tile index must be 0 through 7')
        render(sc,args.page,k,args.test)
