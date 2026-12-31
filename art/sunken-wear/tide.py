"""Common nacre, curved ribs and contact transforms. -Y faces the viewer."""
from stage import *
from sculpt import material, rgb

O = '=FF6024'
SEA = '=0C76B3'
FOAM = '!83FFFA'
PINK = '=FF788D'
NAVY = '=102753'
IVORY = '=FFF7D7'
PEARL = '*F9EDFF'
VIOLET = '=8B59C3'
LIME = '=9EDE28'
KELP = '=04B978'
BARK = '~964330'
CORAL = '=EC2B53'
INK = '140E30'


def optics():
    shell = material(PEARL).node_tree
    bsdf = shell.nodes['Principled BSDF']
    bsdf.inputs['Metallic'].default_value = .24
    bsdf.inputs['Coat Weight'].default_value = .57
    layer = shell.nodes.new('ShaderNodeLayerWeight')
    color = shell.nodes.new('ShaderNodeValToRGB')
    stops = color.color_ramp.elements
    stops[0].color, stops[1].color = rgb('FFFAEA'), rgb('B892FF')
    stops.new(.41).color = rgb('F9C6EA')
    stops.new(.69).color = rgb('70F6F2')
    shell.links.new(layer.outputs['Facing'], color.inputs[0])
    shell.links.new(color.outputs[0], bsdf.inputs['Base Color'])
    for key, alpha in (('=70F5FF', .15), ('=4F49BC', .62)):
        tree = material(key).node_tree
        mix = tree.nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value = alpha
        tree.links.new(tree.nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
        tree.links.new(tree.nodes['Principled BSDF'].outputs[0], mix.inputs[2])
        tree.links.new(mix.outputs[0], tree.nodes['Material Output'].inputs[0])


def bend(color, points, width):
    for p, q in zip(points, points[1:]):
        rod(color, p, q, width)
        ball(color, *p, width, detail=1)


def spiral(x, y, z, r, shell, trim):
    ball(shell, x, y, z, r, .698*r, r, 3)
    path = []
    for j in range(46):
        a = j*.236
        d = .92-.018*j
        path.append((x+r*d*cos(a), y-r*.7*(1-d*d)**.5, z+r*d*sin(a)))
    bend(trim, path, .091*r)
    ball(IVORY, x-.21*r, y-.615*r, z+.39*r, .11*r)


def leaf(c, x, y, z, angle, size):
    with place(x, y, z, s=size, ry=angle):
        enamel(c, 0, 0, 0, [(0, 0), (-.144, .41), (-.125, .72), (.07, 1.04),
                             (.21, .66), (.126, .27)], .106, .033)
        rod('83E462', (0, -.057, 0), (.031, -.057, .77), .031, .011)


def flukes(color, scale):
    for side in S:
        with place(s=scale):
            enamel(color, 0, 0, 0, [(side*x, z) for x, z in (
                (0, -.04), (.26, .07), (.5, .09), (.73, .223), (.86, .56),
                (.639, .46), (.343, .443), (.153, .366), (0, .21))], .145, .039)
            rod(A, (.13*side, -.076, .17), (.65*side, -.076, .364), .032, .01)


def hand(shop, left=True):
    key = 'handslot.l' if left else 'handslot.r'
    return shop.rig.matrix_world @ shop.rig.pose.bones[key].head


def buoy(shop, f):
    wobble = sin(f*pi/1.81)*(.21-.19*ramp(f, 2, 8))
    return T(*hand(shop)) @ T(.485, -.064, .011) @ Y(wobble)


def net(shop, f):
    return T(*hand(shop)) @ T(.55, -.45, -.01-.139*beat(f, 7, 1.4))


def delivery(shop, f):
    bill = bird(shop, f) @ Vector((0, -.633, .444))
    basket = net(shop, f) @ Vector((0, 0, -.071))
    t = min(1, max(0, (f-4)/3))
    # The pelican retrieves the parcel as the net folds for the return.
    pos = bill.lerp(basket, t*t*(1-ramp(f, 9, 11)))
    return T(*pos) @ Z(.37*sin(t*pi)) @ Y(-.51*sin(t*pi))


def bird(shop, f):
    height = hand(shop).z+.181+.247*rise(f)+.126*beat(f, 4, 2)
    return T(1.14-.062*rise(f), -.337, height) @ Z(-.302) @ K(.69)


def bubble(r, x=0, y=0, z=0):
    ball('=70F5FF', x, y, z, r, detail=3)
    arc('=54E8FF', x, y, z, r, r*.084, 0, tau)
    ball(IVORY, x-.42*r, y-.68*r, z+.524*r, .189*r)
