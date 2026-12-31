"""The garden puzzle is built of real ceramic channel sections and roof ornaments.
Run from the game root using blender -b --factory-startup -P art/crossing/market.py
"""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from garden import *
from stage import *
out=HOME/'assets'/'crossing'
sc=studio(40)
sc.render.image_settings.file_format='WEBP'
sc.render.image_settings.quality=98
def snap(name):
    objects=cast()
    sc.render.filepath=str(out/(name+'.webp'))
    bpy.ops.render.render(write_still=True)
    for model in objects:
        model.hide_render=True
# Front-facing study tiles. Lip extends precisely to either edge of the cell.
sc.camera.rotation_euler=(0,0,0)
sc.camera.location=(0,0,18)
sc.camera.data.ortho_scale=2
sc.render.resolution_x=sc.render.resolution_y=192
box('003E52',0,0,-.3,1.94,1.94,.36,edge=.16)
box('*619580',0,0,.049,1.84,1.84,.095,edge=.038)
box('216477',0,0,.094,1.78,1.78,.15,edge=.065)
disc('19465E',0,0,.229,.666,.05,n=40)
ring('2E7B8F',0,0,.265,.63,.027)
for rot in range(4):
    with place(rz=rot*pi/2):
        ball('*95B697',.712,.712,.263,.055)
snap('pool')
box('511C21',0,0,-.2,.27,1.96,.42,edge=.1)
box('*F29B2B',0,0,.19,.2,1.91,.2,edge=.05)
for y in [-.58,0,.58]:
    box('*B8542A',0,y,.02,.306,.144,.42,edge=.045)
snap('dam')
for arms,name in [([0],'head'),([0,1],'bend'),([0,2],'run')]:
    for radius,height,z,col in [(.529,.24,0,'*E9B648'),(.435,.145,.236,'03466A'),(.334,.133,.38,'=03DCCC')]:
        if name!='run':
            disc(col,0,0,z,radius,height,n=36,edge=.028)
        for arm in arms:
            with place(rz=arm*pi/2):
                box(col,0,.49,z,radius*2,1.068,height,edge=.014)
    for arm in arms:
        with place(rz=arm*pi/2):
            for d in [-.214,.214]:
                rod('80FFEE',(d,.45,.524),(d,.84,.524),.024)
    snap('canal-'+name)

# Three ornaments share a plinth at the same world-space height.
frame(sc,4.8,4.8,108,0,1.16)
sc.camera.rotation_euler=(pi/2-P,0,0)
for name in ('lotus','lantern','koi'):
    disc('004975',0,0,-.41,1.59,.44,1.81,n=12,edge=.07)
    disc(BRASS,0,0,-.047,1.82,.135,n=12,edge=.045)
    disc('=13ADA9',0,0,.07,1.75,.156,n=12,edge=.034)
    ring('C4FFF5',0,0,.24,1.305,.039)
    if name=='lotus':
        for i in range(7):
            with place(rz=i*tau/7):
                ball('=47BD51',0,1.01,.35,.516,.658,.145)
        for n,r,dz,col in [(9,.76,.58,'FB4287'),(7,.56,.89,'FF75A1'),(5,.32,1.25,'FFD3E8')]:
            for i in range(n):
                with place(rz=i*tau/n+n*.12):
                    a=radians(31 if n==9 else 62)
                    with place(0,r,dz,rx=a):
                        ball(col,0,0,0,.36,.79,.205)
                        ball(col,0,.487,0,.203,.393,.12)
        ball('!FFB121',0,0,1.57,.47,.47,.32)
        for i in range(11):
            a=i*tau/11
            ball(GILT,.28*cos(a),.28*sin(a),1.796,.081)
    elif name=='lantern':
        for i in [-1,1]:
            rod(LACQUER,(i*1.184,0,.21),(i*1.111,0,2.62),.113)
            disc(GILT,i*1.184,0,.226,.22,.28)
        rod(PLUM,(-1.56,0,2.44),(1.56,0,2.44),.165)
        for i in [-1,1]:
            rod(GILT,(0,0,2.95),(1.71*i,0,2.617),.136)
            rod(PEACOCK,(0,0,2.816),(1.71*i,0,2.49),.153)
        lantern(0,-.15,1.47,.68)
        blossom(0,-.84,1.47,.38,'FFECB3',pi/2)
        with place(0,0,.57):
            rod(GILT,(0,0,0),(0,0,-.463),.086,.165)
    else:
        with place(0,0,1.49,ry=-.51):
            ball('FFF5D9',.071,0,0,1.224,.636,.758)
            ball('FF4916',.4,-.357,.412,.514,.315,.325)
            ball('F7511D',-.538,-.317,.047,.37,.328,.51)
            for y in [-1,1]:
                ball(INK,.91,.411*y,.115,.116)
                ball(BONE,.93,.517*y,.155,.04)
                for d in [-1,1]:
                    with place(-1.21,.12*y,.28*d,ry=d*.57):
                        ball('FF5711',0,0,0,.589,.146,.316)
                with place(-.29,.642*y,-.22,ry=-.42):
                    ball('FFA120',0,0,0,.54,.202,.211)
            ball('FF6832',-.16,0,.664,.491,.127,.32)
        for i in range(15):
            a=i*tau/15
            ball('8BFFF4',1.07*cos(a),.66*sin(a),.42+.28*sin(a*3)**2,.112+i%4*.039)
        for x,z in [(1.306,2.61),(1.55,2.92),(-1.08,1.9)]:
            ball('99EFFE',x,0,z,.152)
    snap('market-'+name)
