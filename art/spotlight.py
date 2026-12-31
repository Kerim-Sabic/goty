"""After dark, audience seen from the answerer's lectern. Frame is 2:3."""
from pathlib import Path
import json
defs=Path('art/grandstand.py').read_text(encoding='utf8').split('# Sweeping outer')[0]
exec(compile(defs,'art/grandstand.py','exec'))
s.camera.location=(0,-31,12)
aim(s.camera)
a=m.atan2(12,31)
def level(y,h): return (h-y*m.sin(a))/m.cos(a)
def section(c,x,y,h,wx,wy,wz,r=.12):
    o=cube(c,(x,y,level(y,h)),(wx,wy,wz),r)
    o.rotation_euler[0]=-a
    return o
def dot(c,x,y,h,r):
    return copyball(c,(x,y,level(y,h)),(r,r,r))
def beam(c,p,q,r):
    v=Vector(q)-Vector(p)
    o=copyball(c,Vector(p)+v*.5,(r,r,v.length*.5+r*.3))
    o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
def stripe(c,y,z,r,h,d,steps=40):
    # Bent around the axis of the field, no flat projected layers.
    verts=[];faces=[]
    for i in range(steps+1):
        x=-12+i*24/steps
        dy=-.057*x*x
        for yy,zz in [(0,-h),(0,0),(-d,0),(-d,-h)]:verts.append((x,y+dy+yy,z+zz))
        if i: 
            for j in range(4):
                k=i*4+j;l=i*4+(j+1)%4
                faces.append([k-4,l-4,l,k])
    data=b.data.meshes.new('bank')
    data.from_pydata(verts,[],faces)
    o=b.data.objects.new('bank',data)
    s.collection.objects.link(o)
    return finish(o,c,r)
s.world.color=(.026,.052,.22)
s.cycles.samples=15
s.view_settings.exposure=.13
for i,o in enumerate(lights):
    o.data.energy*=[.76,.54,.98][i]
    if i==1:o.data.color=(.42,.68,1)
    if i==2:o.data.color=(1,.39,.10)
for x in (-8,8):
    b.ops.object.light_add(type='AREA',location=(x,-3,10))
    l=b.context.object;l.data.color=(.26,.53,1);l.data.energy=1900;l.data.size=5;aim(l)
for i in range(12):
    section(['04132E','061D47','093B7C','0A5298','125AAF','146ACC','0878C4','0551AA','1651A1','1D396B','152F58','0F2340'][i],0,20,13.5-i*2.55,38,.3,2.65,.01)
for i in range(90):dot('CAEEFF',random.uniform(-9.2,9.2),17,random.uniform(4.5,14),random.uniform(.012,.052))
glow('CAEEFF',3.2)
# Twin banks of hot lamps and uprights receding behind the proscenium.
for j in (-1,1):
    for i in range(6):
        xx=j*(5+i*.76)
        section('123968',xx,11,1,.18,.22,14,.04)
        dot('1CF2FF',xx,10,6.8+i*.45,.108)
    for side in [-1,1]:
        x=j*8.14+side*.67
        section(edge,x,8,3.42,.20,.35,9.9,.06)
    for i in range(3):
        for k in range(4):
            x=j*(6.82+i*1.01);h=7.6+.96*k-.2*i
            section(ink,x,7.6,h,1.07,.55,1.04,.11)
            dot('FFF2AE',x,7.13,h,.37)
glow('FFF2AE',6);glow('1CF2FF',2)
# Real painted, deeply stepped marquee with warm bulbs.
for c,W,H,y in [(ink,13.7,5.22,6),('B92B25',13.42,4.97,5.7),(gold,13.1,4.71,5.45),('78270C',12.92,4.52,5.31),('341518',12.28,3.98,5.14),('091C36',12.0,3.77,4.94)]:
    section(c,0,y,9.35,W,.43,H,.23)
for j in [-1,1]:
    for i in range(-11,12):dot('FFECA0',i*.535,4.96,9.35+2.12*j,.105)
    for i in range(-3,4):dot('FFECA0',6.27*j,4.96,9.35+.51*i,.105)
glow('FFECA0',3)
for k in range(2):
    for j in (-1,1):
        x=j*(7.95+k*.91)
        section('202842',x,6.8,3.2,.072,.072,6,.018)
        dot(gold,x,6.8,6.48,.123)
        cut('FD4126' if k==0 else gold,[(x,level(6.8,6.4)),(x-j*1.08,level(6.8,6.02)),(x,level(6.8,5.55))],6.8,.06,.015)
# Hull and curved luminous terraces. Rows get larger towards the lens.
stripe(ink,5.3,level(5.3,6.65),.18,20,1.22)
stripe('E0222A',4.67,level(4.67,6.44),.13,18,1.18)
stripe('FFC14E',4.54,level(4.54,6.22),.042,.11,1.3)
glow('FFC14E',1.3)
info=[]
for r,n in enumerate([16,16,15,14,12,11,9,7]):
    size=.79+.098*r
    y0=3.29-r*1.43
    H=4.20-sum(1.46*(.79+.098*i) for i in range(1,r+1))
    z0=level(y0,H)
    stripe('061C3D',y0+.74,z0,.097,2.3,1.56)
    stripe('CF1927',y0-.41,z0-.15,.058,.59,.57)
    stripe('FF8E24',y0-.82,z0-.23,.025,.07,.20)
    stripe('780D27',y0-.64,z0-.85,.025,.45,.28)
    for ix in range(-14,15):copyball('FFB12F',(ix*.72,y0-.999-.057*(ix*.72)**2,z0-.51),(.049,)*3)
    width=min(17.37/n,.98*size+.29)
    for i in range(n):
        x=(i-(n-1)/2)*width
        y=y0-.057*x*x
        z=z0+size*random.uniform(-.022,.054)
        yaw=-x*.054+random.uniform(-.15,.15)
        sh=random.choice(['F12E24','BA1232','FE8A15','1682CE','17A48D','F4ECDA','F54326','FFB402','2454A9'])
        skin=random.choice(flesh);ha=random.choice(hair)
        team=random.choice([gold,'1C7EDE','F81B32','0DBA9B'])
        def coord(u,v,w):
            return (x+size*(u*m.cos(yaw)-v*m.sin(yaw)),y+size*(v*m.cos(yaw)+u*m.sin(yaw)),z+size*w)
        def B(c,u,v,w,r1,r2=None,r3=None):
            ob=copyball(c,coord(u,v,w),(size*r1,size*(r2 or r1),size*(r3 or r1)))
            ob.rotation_euler[2]=yaw
            return ob
        B(sh,0,0,.371,.365,.305,.406)
        B('FEE6A2',0,-.013,.554,.359,.313,.111)
        B(sh,0,-.02,.603,.333,.32,.071)
        B(skin,0,0,.93,.41,.375,.405)
        for t in [-1,1]:
            B(skin,t*.399,-.004,.92,.08,.08,.101)
            B(sh,t*.36,-.031,.355,.114,.13,.19)
            B(skin,t*.382,-.154,.27,.099,.112,.109)
            B('201725',t*.141,-.354,.987,.049,.041,.071)
            B('FFFFFF',t*.14-.012,-.392,1.022,.015)
            B('F47554',t*.251,-.307,.916,.06,.024,.032)
        B('621826',0,-.372,.853,.079,.025,random.choice([.032,.077,.063]))
        B(ha,0,.06,1.128,.433,.384,.257)
        variety=random.randrange(8)
        if variety<2: # pennant cap
            B(team,0,.02,1.24,.436,.385,.23)
            B(team,0,-.267,1.243,.451,.321,.066)
            B(butter,0,.03,1.464,.068)
        elif variety==2:
            for t in [-1,1]:
                B(ha,t*.36,.11,1.29,.182,.153,.19)
                B(team,t*.318,.068,1.383,.105)
            B(ha,0,-.254,1.20,.374,.157,.089)
        elif variety==3:
            B(team,0,0,1.214,.453,.403,.128)
            B('FFF2D9',0,0,1.241,.458,.41,.047)
        elif variety==4:
            B(ha,-.255,-.25,1.185,.18,.143,.178)
            for t in [-1,1]:
                B(ink,.167*t,-.364,1.007,.143,.049,.127)
                B('3779AB',.167*t,-.402,1.02,.101,.031,.093)
                B('9EDAFF',.167*t-.026,-.431,1.041,.043,.017,.029)
            B(ink,0,-.41,1.026,.051,.03,.03)
        elif variety==5:
            for ix in range(5):B(ha,-.323+.157*ix,-.234,1.29-abs(ix-2)*.053,.152,.127,.14)
        elif variety==6:
            B(team,0,0,1.27,.452,.391,.159)
            B(milk,0,0,1.394,.208,.206,.128)
            B(team,0,0,1.516,.098)
        else:
            for t in [-1,1]:B(ha,t*.31,-.12,1.16,.144,.221,.159)
            B(ha,-.133,-.251,1.23,.242,.151,.12)
        # Right shoulder projection in portrait texture coordinates
        px,py,pz=coord(.379,-.067,.434)
        info.append([round(.5+px/18.4,5),round(.5-(py*m.sin(a)+pz*m.cos(a))/27.6,5),round(size/18.4,5)])
glow('FFB12F',1.8)
assert len(info)==100
# brass rails and a circular green baize field at the player's feet
for c,z,r in [(ink,-8.9,13),('C76D0D',-8.48,12.8),('FFCF57',-8.34,12.59),('008268',-8.22,12.37),('117F6B',-8.19,9.7),('076D5E',-8.16,7.0),('0A655A',-8.135,4.9)]:
    b.ops.mesh.primitive_cylinder_add(vertices=80,radius=r,depth=.35,location=(0,-16.1,z))
    finish(b.context.object,c,.025)
for j in [-1,1]:
    for i in range(25):
        x=j*random.uniform(3,10);h=random.uniform(-11,7)
        if abs(x)<6 and h>0:continue
        o=section(random.choice([butter,'FF4741','50F6DF','F9970E']),x,-16,h,.107,.05,.26,.012)
        o.rotation_euler[1]=random.uniform(-1.3,1.3)
random.shuffle(info)
(root/'seats.json').write_text(json.dumps(info))
render('arena',27.6,1200,1800)

