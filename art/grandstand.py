"""Alternative B / daytime, tapering eight-row supporters' terrace. Run blender -b -P art/grandstand.py."""
from pathlib import Path
# Shared materials, lenses and physical bevels, without the prop renders.
code = Path('art/trinkets.py').read_text(encoding='utf8').split('\ndisk(brass,0,0,0')[0]
exec(compile(code,'art/trinkets.py','exec'))
root=pathlib.Path('assets/grandstand').resolve()
root.mkdir(exist_ok=True,parents=True)
random.seed(63)
s.camera.location=(0,-31,6.5)
aim(s.camera)
s.render.film_transparent=False
s.cycles.samples=10
s.cycles.max_bounces=3
s.view_settings.exposure=.25
s.world.color=(.32,.57,1.)
lights=[o for o in s.objects if o.type=='LIGHT']
for o in lights:
    o.location*=4
    o.data.energy*=18
    o.data.size*=2.6
def glow(c,f):
    if c in mats:
        bs=mats[c].node_tree.nodes.get('Principled BSDF')
        bs.inputs['Emission Color'].default_value=bs.inputs['Base Color'].default_value
        bs.inputs['Emission Strength'].default_value=f
def copyball(c,p,d):
    # Linked geometry for the hundred miniatures.
    if c not in balls:
        balls[c]=ball(c,p,d)
        return balls[c]
    o=balls[c].copy();o.location=p;o.scale=d
    s.collection.objects.link(o)
    return o
balls={}
edge='113C65'
flesh=['905035','ED9758','FABD83','FDB875','FFE4B0','783C24','DC743F']
hair=['451F15','201B27','552F1A','FF992B','BA4814','311716','673C24']
shirt=['E1222B','EF3434','FF8217','133970','F8F5EA','F83713','FBBD08','157492','0AAA87']
# Sweeping outer rim, faceted clear blue sky and warm clouds.
cube('238BDA',(0,12,4),(42,.5,39))
glow('238BDA',.7)
for i in range(22):
    x=random.uniform(-12,12)
    copyball('FBF9DA',(x,10,random.uniform(2,5)),(random.uniform(1,3),.66,random.uniform(.7,1.4)))
glow('FBF9DA',.7)
for x in [-8,-5.8,-3.6,3.6,5.8,8]:
    cube(ink,(x,7,3.92),(.075,.13,3.7),.025)
    ball(gold,(x,7,5.81),(.135,)*3)
    cut('ED1633' if abs(x)!=5.8 else gold,[(x,5.7),(x+1.4,5.42),(x+.96,5.1),(x+1.37,4.91),(x,4.94)],7,.07,.024)
def lightsbank(cx):
    cube(edge,(cx,6.25,3.15),(.38,.45,4.7),.052)
    cube(ink,(cx,6.04,5.18),(3.87,.56,1.61),.18)
    cube('466599',(cx,5.85,5.18),(3.74,.48,1.54),.12)
    for x in range(5):
        for z in range(2):
            xx=cx+(x-2)*.722
            zz=5.18+(z-.5)*.72
            disk(ink,xx,5.6,zz,.343,.21,12)
            disk('FFF7B1',xx,5.45,zz,.27,.17,12)
    glow('FFF7B1',9)
lightsbank(-5.8);lightsbank(5.8)
cube('DA203B',(0,6.48,2),(27,1,4.81),.21)
cube('FF8817',(0,5.87,4.25),(27,.24,.19),.083)
cube('A30C19',(0,5.74,3.93),(27,.14,.40),.062)
for i in range(17):
    cube('FFEAAF',((i-8)*1.3,5.57,3.93),(.68,.28,.41),.039,-.12)
# center podium crest
for c,y,r in [(brass,4.9,1.61),(butter,4.65,1.47),(ink,4.41,1.32)]:
    disk(c,0,y,4.79,r,.4,8)
star(0,4.03,4.79,1.12,gold,5)
for x in (-2.1,2.1):star(x,5.4,4.5,.47,butter,5)
for sign in [-1,1]:
    for i in range(9):
        x=sign*(10.86-.247*i)
        cube('C31918',(x,3.8-i*1.22,2.28-i*1.02),(3.58,1.63,1.74),.25)
        cube('FFE2A0',(x,3.75-i*1.22,2.70-i*1.02),(3.65,1.6,.20),.063)
patrons=[]
for r,count in enumerate([15,14,14,13,12,11,11,10]):
    # Back row to front row. Seat footprints never intersect.
    y=3.5-r*1.24
    z=2.1-r*1.095
    width=1.115+(.016*r)
    l=width*count
    cube(edge,(0,y,z-.28),(l+.86,1.63,.82),.12)
    cube('54202A',(0,y-.61,z-.07),(l+.62,.20,.47),.08)
    cube('ED462D',(0,y-.77,z-.08),(l+.62,.17,.24),.047)
    for i in range(count):
        x=(i-(count-1)/2)*width
        sh=random.choice(shirt);sk=random.choice(flesh);ha=random.choice(hair)
        zz=z+random.uniform(.0,.117)
        o=copyball
        o(sh,(x,y,zz+.25),(.392,.293,.456))
        o('FFEAC4',(x,y-.17,zz+.49),(.271,.17,.115))
        o(sk,(x,y-.06,zz+.849),(.39,.355,.391))
        for k in (-1,1):
            o(sk,(x+k*.374,y-.067,zz+.844),(.085,.088,.113))
            o('1D1621',(x+k*.14,y-.407,zz+.855),(.041,.041,.071))
            o('FC7450',(x+k*.233,y-.316,zz+.772),(.068,.029,.031))
        o('6D2D22',(x,y-.413,zz+.715),(.066,.024,.033))
        o(ha,(x,y-.036,zz+1.081),(.408,.367,.211))
        v=random.randrange(5)
        if v==0:
            o(ha,(x+.18,y+.06,zz+1.305),(.19,.17,.17))
            o(ha,(x-.136,y-.322,zz+1.057),(.234,.115,.116))
        elif v==1:
            o(sh,(x,y-.074,zz+1.205),(.407,.359,.202))
            o(sh,(x,y-.309,zz+1.154),(.447,.285,.07))
        elif v==2:
            for j in range(4):
                o(ha,(x+(j-1.5)*.18,y-.271,zz+1.158+random.uniform(-.07,.08)),(.17,.17,.17))
        else:
            o(ha,(x-.201,y-.302,zz+1.074),(.183,.125,.154))
        for sign in (-1,1):
            o(sh,(x+sign*.365,y-.083,zz+.312),(.118,.15,.231))
            o(sk,(x+sign*.399,y-.156,zz+.128),(.101,.121,.128))
        patrons.append((x,y,zz))
assert len(patrons)==100
# Broad lower ledge and diagonal striped fascia.
cube('9A101A',(0,-6.98,-6.86),(24,.68,2.05),.13)
cube('E73726',(0,-7.24,-6.12),(24,.7,.58),.18)
cube(gold,(0,-7.38,-5.92),(24,.23,.14),.046)
for i in range(-12,13):
    cube('FFB736',(i*1.6,-7.39,-6.87),(.48,.18,.65),.06,.27)
render('day',18.2,1200,1080)
