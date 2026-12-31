"""A planted walk cycle using the original Pip mesh and all its painted attributes."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from stage import *
import numpy as np
sys.path.insert(0,str(HOME/'art/scale'))
import cat

sc=studio(22)
frame(sc,2.30,1.90,120,v=.51)
YAW=-18
SCALE=1.28
STRIDE=.76/SCALE
pip=cat.build(yaw=YAW,voxel=.0075,view_dir=(0,-C,S))
body=pip['objects'][0]
root=pip['root']
root.scale=(SCALE,)*3
mesh=body.data
rest=np.empty(3*len(mesh.vertices),np.float32)
mesh.vertices.foreach_get('co',rest)
rest=rest.reshape(-1,3)
x,y,z=rest.T

# Ground and stance move relative to the camera, not the cat's 3/4 presentation.
def smooth(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)
plant=smooth((.327-z)/.21)
legs=[(.300,-.100,2),(.196,.100,8),(-.288,-.128,5),(-.152,.128,11)]
weights=[]
for a,b,_ in legs:
    weights.append(smooth((x*np.sign(a)+.02)/.12)*smooth((y*np.sign(b)+.005)/.04)*plant)
tail=smooth((-x-.33)/.18)*smooth((z-.47)/.28)
direction=np.array([cos(radians(YAW)),-sin(radians(YAW)),0])
# A flat catcher clips only shadows from legs and chest. The head, beads and
# whiskers remain the original rigid assembly, including the glints.
box('EEDDBB',0,0,-.04,4,3,.04,0)
for plane in cast():
    plane.is_shadow_catcher=True
for ob in pip['objects'][1:]:
    ob.visible_shadow=False

def pose(k):
    cycle=k/12
    bob=.018*(1-cos(2*tau*cycle))
    root.location.z=bob*SCALE
    v=rest.copy()
    v[:,1]+=.09*tail*sin(tau*cycle)
    v[:,2]+=.036*tail*cos(tau*cycle)
    for (px,py,offset),weight in zip(legs,weights):
        t=(cycle+offset/12)%1
        # Fixed world-space stance, swing with matched velocity through lift-off.
        u=max(0,2*t-1)
        travel=STRIDE*(.25-t+smooth(u))
        home=(.244 if px>0 else -.219)-px
        v[:,0]+=home*weight
        v+=weight[:,None]*travel*direction
        v[:,2]+=weight*(.098*sin(pi*u)**2-bob)
    mesh.vertices.foreach_set('co',v.ravel())
    mesh.update()
    return v

start=pose(0)
for i in range(12):
    pose(i)
    shot(sc,'pip-%02d'%i)
assert np.max(np.abs(pose(12)-start))<1e-5
print('# cycle closed',len(mesh.vertices),'vertices',flush=True)
