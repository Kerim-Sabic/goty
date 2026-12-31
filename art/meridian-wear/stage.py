"""Meridian mechanisms. Local pivots live inside the matching bone's bind space."""
from contextlib import contextmanager
from math import cos,sin,pi,tau
from mathutils import Matrix,Vector
from sculpt import ball,box,rod,disc,ring,place,finish,layers
from insignia import enamel,bezel,jewel
from robes import cap,knot,arc
from companions import eye
import props

G,H,C,SIL = '*FFAB21','*FFE481','*D3642E','*C2EDFF'
D,W,J,A,R,B,P = '171632','=FFF3CC','=00968C','=22DEF2','=F12A3B','=23377A','=ED3781'
S=(-1,1)
T=lambda x,y,z:Matrix.Translation((x,y,z))
Y=lambda a:Matrix.Rotation(a,4,'Y')
Z=lambda a:Matrix.Rotation(a,4,'Z')
X=lambda a:Matrix.Rotation(a,4,'X')
K=lambda s:Matrix.Scale(s,4)
def hinge(pos,rot):
    base=Matrix.Translation(pos)
    return base@rot@base.inverted()

def ramp(f,a,b):
    return .5-.5*cos(pi*max(0,min(1,(f-a)/(b-a))))

def beat(f,c,w):
    return max(0,1-((f-c)/w)**2)

def rise(f):
    return ramp(f,1,5)-ramp(f,8,12)

def star(x,y,z,r,c=H):
    enamel(c,x,y,z,[(sin(a*pi/5)*r*(.5 if a%2 else 1),cos(a*pi/5)*r*(.5 if a%2 else 1))
                    for a in range(10)],.038,.004)

def cog(x,y,z,r,c=G,teeth=8):
    with place(x,y,z,s=r):
        bezel(c,0,0,0,.73,.17)
        for k in range(teeth):
            with place(ry=tau*k/teeth):
                box(c,0,0,.77,.35,.28,.29,.046)
                if k%2==0:
                    rod(c,(0,0,0),(0,0,.69),.089)
        ball(H,0,-.08,0,.223)

class Workshop:
    def __init__(self,sc,rig=None):
        self.sc,self.rig=sc,rig
        self.parts=[]
        self.tracks=[]

    @contextmanager
    def group(self,bone=None,motion=None):
        before=set(self.sc.objects)
        yield
        finish()
        items=[o for o in self.sc.objects if o not in before]
        if bone:
            props._attach_to_bone(items,self.rig,bone)
        self.parts.extend(items)
        if motion:
            self.tracks.append((motion,items))

    def set_pose(self,f):
        for fn,items in self.tracks:
            m=fn(f)
            for obj in items:
                obj.matrix_basis=m
