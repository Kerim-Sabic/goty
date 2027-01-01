"""Eight wind-swept banks. Render with Blender from the repository root."""
import sys
from pathlib import Path
from random import Random
from math import sin, cos, pi

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from sculpt import HEX, ROOT, bpy, finish, solid, material, reset, rgb, scene_setup

STAGE = ROOT / '.cache/quality/mesa/mist'
STAGE.mkdir(parents=True, exist_ok=True)
FOG = 'B5D6F3'

# One prevailing wind. Stagger the tall billows across the sheet so that
# serial plot ids don't describe a regular chain of matching peaks.
# Local x, y, crest height, shoulder width and shear, in hex radii.
CRESTS = (
    (-.31, .18, .42, .33, .14),
    ( .21, .28, .32, .41, .05),
    ( .07, .06, .49, .32, .13),
    (-.20, .37, .31, .36, .11),
    ( .34, .09, .40, .31, .08),
    (-.07, .22, .35, .46, .06),
    (-.38, .04, .34, .28, .13),
    ( .19, .19, .44, .31, .11),
)


def silver_lining():
    # Tint the hollows independently of shadow. A little light from within
    # keeps the skirt visible on the night sky without a hot specular spot.
    tree = material(FOG).node_tree
    bs = tree.nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value = .98
    bs.inputs['Specular IOR Level'].default_value = .04
    bs.inputs['Emission Strength'].default_value = .48
    coord = tree.nodes.new('ShaderNodeTexCoord')
    xyz = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(coord.outputs['Generated'], xyz.inputs[0])
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    colors = ramp.color_ramp
    colors.interpolation = 'EASE'
    colors.elements[0].color = rgb('637FAB')
    colors.elements[1].color = rgb('FFFDF4')
    for z, color in ((.25, '8DB3D7'), (.55, 'B9D8EF'), (.78, 'EBFAFF')):
        colors.elements.new(z).color = rgb(color)
    tree.links.new(xyz.outputs['Z'], ramp.inputs[0])
    for key in ('Base Color', 'Emission Color'):
        tree.links.new(ramp.outputs[0], bs.inputs[key])


def bank(i):
    rng = Random(3882+i)
    u = rng.uniform
    # A single unbroken height field. Each lobe leans downwind, rises
    # more steeply on its shaded side and trails out along a shallow arc.
    x,y,h,r,wind = CRESTS[i]
    h += .065
    swell = [(x,y,h,r,r*.95)]
    for sign in (-1,1):
        swell.append((x+sign*r*.88, y+u(-.14,.11), h*u(.58,.89), r*.83, r*.76))
    # Flatter crossing banks, with a different break in each foreground.
    for j in range(4):
        swell.append((-.72+j*.47,u(-.25,.50),u(.18,.31),u(.29,.48),u(.25,.43)))
    for j in range(3):
        swell.append((-.64+j*.59+u(-.18,.16),u(-.63,-.20),u(.14,.26),u(.31,.51),u(.18,.31)))
    # One small wave curls back along the foot of the higher cloud.
    swell.append((x-.18, y-.52, .72*h, .29, .22))
    phase = u(-pi,pi)

    def surface(a,b,d):
        # Shear the coordinate field instead of pushing the shared vertices.
        v = b + .045*sin(5*a+phase+2*b) + .019*sin(11*a-3*b)
        u = a + wind*sin(3*v+phase) + .022*cos(8*v+5*a)
        z = .026
        for cx,cy,peak,sx,sy in swell:
            dx,dy = (u-cx)/sx,(v-cy)/sy
            t = 1-(dx*(1-.20*dx/(1+abs(dx))))**2-dy*dy
            cap = peak*max(0.,t)**.46
            # Rounded joins in place of intersecting outlines.
            z = max(z,cap) + max(0.,.063-abs(z-cap))**2/.252
        z += .012*sin(15*v+phase+1.3*sin(4*u)) + .006*sin(22*v-3*u)
        # Lower the centre of the skirt into the footprint. Leave the
        # axial waist and all six corners on the original projection.
        fade = min(1.,(1.-d)*6.0)
        return -.018+(z+.018)*fade*fade*(3.-2.*fade)

    steps = 28
    edge = []
    for j,(x0,y0) in enumerate(HEX):
        x1,y1 = HEX[(j+1)%6]
        for k in range(steps):
            t = k/steps
            edge.append((x0+(x1-x0)*t,y0+(y1-y0)*t))
    n = len(edge)
    vertices = [(0,0,surface(0,0,0))]
    faces = [(0,j+1,(j+1)%n+1) for j in range(n)]

    def band(radius,z=None):
        start = len(vertices)
        for j,(a,b) in enumerate(edge):
            x,y = radius*a,radius*b
            vertices.append((x,y,surface(x,y,radius) if z is None else z))
            if start>1:
                p,q = start+j,start+(j+1)%n
                faces.append((p-n,p,q,q-n))
    for k in range(1,81):
        band(k/80)
    for radius,z in ((1.,-.045),(1.,-.094),(.996,-.127),(.956,-.157),(.83,-.184)):
        band(radius,z)
    faces.append(tuple(reversed(range(len(vertices)-n,len(vertices)))))
    solid(FOG,vertices,faces,smooth=True)
    finish()
    obj = next(o for o in bpy.context.scene.objects if o.type=='MESH')
    smooth = obj.modifiers.new('Drift','SMOOTH')
    smooth.factor = .86
    smooth.iterations = 6


sc = scene_setup(20)
sc.render.threads_mode = 'FIXED'
sc.render.threads = 4
sc.render.image_settings.file_format = 'PNG'
sc.view_settings.exposure = -1.22
bpy.data.lights['Sun'].energy = 410
bpy.data.lights['Horizon'].energy = 200
bpy.data.lights['Lake'].energy = 53
silver_lining()
for slot in range(8):
    reset()
    bank(slot)
    print('MIST', slot, sc.cycles.device, flush=True)
    sc.render.filepath = str(STAGE / f'{slot}.png')
    bpy.ops.render.render(write_still=True)

