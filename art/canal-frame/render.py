"""Extend Petalreach's original orthographic set above and below the survey."""
import sys
from pathlib import Path
from random import Random
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'art/crossing'))
import garden
import billows
import numpy as np
from stage import (studio, frame, cast, shot, place, point, sweep, ball, disc, tube,
                   rod, candy, blossom, lantern, material, lum, rgb, pennon, POST_Y,
                   WORK, BARK, BLOSSOMS, BRASS, pi, tau, cos, sin, bpy)

rng = Random(7120)
u, pick = rng.uniform, rng.choice
POOL = -4.16


def twilight(sc):
    # Same festival key, rim, lake fill and lantern positions as garden.render.
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.229, .227, .71, 1)
    sc.view_settings.exposure = -.945
    for name, power, color in [('Sun', 2941, (1, .51, .42)), ('Horizon', 3096, (.54, .34, 1)),
                                ('Lake', 764, (.34, .61, 1))]:
        light = bpy.data.lights[name]
        light.energy, light.color = power, color
    for x in (-4.411, 4.411):
        for y, z in ((-1.98, .258), (1.38, 1.152)):
            light = bpy.data.lights.new('Candle', 'POINT')
            light.color, light.energy, light.shadow_soft_size = (1, .32, .03), 48, .42
            ob = bpy.data.objects.new('Candle', light)
            ob.location = x, y, z
            sc.collection.objects.link(ob)
    for name in ('!FFF4AA', '!FFE093', '!FFD367'):
        lum(name, 5)
    lum('=FE2552', 1.77).inputs['Emission Color'].default_value = rgb('FF410B')


def backdrop(sc, dusk):
    # Carry the sky's exact colors past the old cyclorama, deepening at the zenith.
    x, v = np.meshgrid(np.linspace(-5.2, 5.2, 137), np.linspace(-7, 6.3, 174))
    i = np.arange(x.size).reshape(x.shape)[:-1, :-1].ravel()
    faces = np.stack([i, i+1, i+x.shape[1]+1, i+x.shape[1]], axis=1)
    x, v = x.ravel(), v.ravel()
    tint = billows.tint(x, v, dusk)
    tint = billows.mix(tint, billows.col('101537' if dusk else '15396E'), billows.smooth(3.2, 6, v))
    tint = billows.mix(tint, billows.col('48336B' if dusk else 'A46A8B'), billows.smooth(-3.9, -5, v))
    billows.paint(sc, 'Horizon', billows.world(x, v, 11.23), faces, tint*(1.72 if dusk else 1.21))
    shelf = billows.model(billows.BREEZE)
    for side in (-1, 1):
        billows.bank(sc, shelf, 3.89*side, 3.99+.27*side, 1.6, side, .66, dusk, 9)
    for i, x in enumerate((-4.24, -1.33, .37, 2.96, 5.13)):
        billows.bank(sc, shelf, x, -4.83+u(-.08, .05), u(1.22, 1.86), 1, .35, dusk, 7-i*.31, True)
    # A low shelf partially obscures the far edge, well behind the jets.
    for x, v, k in ((-4.2, -4.53, 1.62), (-1.9, -4.39, .948),
                    (.74, -4.34, 1.16), (3.79, -4.52, 1.48)):
        billows.bank(sc, shelf, x, v-.074, k, -1, .64, dusk, -.16, True)


def crown(sign):
    # A single overhead twig above each cherry, keeping the centre clear.
    with place(*point(5*sign, 5.58+.24*sign, 1)):
        s = -sign
        sweep(BARK, [(-.42*s, 0, -.7), (.39*s, 0, .07), (1.17*s, .03, -.04),
                     (2.51*s, .04, .38)], [.174, .099, .047, .009])
        for j in range(6):
            t = .24+j*.408
            z = -.15+.188*t
            r = .58-.151*t
            for k in range(4):
                dx, h = u(-.248, .248), u(.074, .46)
                ball(pick(BLOSSOMS[:3]), (t+dx)*s, u(-.09, .09), z+h, r, r*.82, r*.72)
            for k in range(3):
                blossom((t+u(-.21, .21))*s, -.31, z+u(.06, .42), u(.08, .146), pick(BLOSSOMS), 1, t)
        xx = (1.21 if sign < 0 else .73)*s
        length = .77 if sign < 0 else 1.16
        rod(BRASS, (xx, 0, .26), (xx, 0, -length), .017)
        lantern(xx, 0, -length, .217, '=FE2552')
    for i in range(10):
        with place(*point(sign*u(2.3, 4.97), u(3.5, 5.31), -.4), rz=u(-1.2, 1.2), ry=u(-.86, .86)):
            ball(pick(BLOSSOMS), 0, 0, 0, .089, .042, .022)


def pool(dusk):
    # An irregular waterline under the cloud shelf. Ripples flatten with the lens.
    tree = material('=037B85').node_tree
    shader = tree.nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = .31
    shader.inputs['Coat Weight'].default_value = .23
    # Reflected peach haze at the far rim, indigo at night. Keep the near
    # surface specular so that the foam and reeds still cast real reflections.
    point_y = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(tree.nodes.new('ShaderNodeNewGeometry').outputs['Position'], point_y.inputs[0])
    depth = tree.nodes.new('ShaderNodeMapRange')
    depth.inputs['From Min'].default_value = -3.56
    depth.inputs['From Max'].default_value = -1.21
    tree.links.new(point_y.outputs['Y'], depth.inputs[0])
    sky = tree.nodes.new('ShaderNodeValToRGB')
    colors = sky.color_ramp.elements
    colors[0].color = rgb('000000')
    colors[1].color = rgb('AB528C' if dusk else 'FFBD92')
    colors.new(.48).color = rgb('393774' if dusk else '428DA3')
    sky.color_ramp.interpolation = 'EASE'
    tree.links.new(depth.outputs[0], sky.inputs[0])
    tree.links.new(sky.outputs[0], shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = 1 if dusk else .72
    disc('=037B85', 0, -6.86, POOL-.37, 8.33, .37, n=80, edge=.16, ratio=.675)
    for j in range(32):
        x, y = u(-3.9, 3.9), u(-3.36, -2.12)
        ball(pick(('85598F', '354977') if dusk else ('A5DEE5', '6FB4CF')), x, y,
             POOL+.006, u(.10, .44), u(.017, .051), .007)
    for j in range(73):
        x, y = u(-5, 5), u(-7.25, -1.86)
        if y < -3.15 and (x/7.98)**2+((y+6.86)/5.3)**2 < .96:
            ball(pick(('16A29D', '488F9E', '347398')), x, y, POOL+.002, u(.058, .276), .029, .008)


def spill(x, y, a, b, k):
    # Preserve the source splash random draws and every original outlet
    # section through the seam. Move the terminal foam down to the new pool.
    with place(x, y, a, s=k):
        for dx, r, c in [(0, .24, '=00C4EE'), (-.165, .089, '=3DF6EE'),
                         (.119, .095, '=81F4FC'), (-.096, .044, '!AEFFFF')]:
            end = (dx, -.23, (b-a)/k)
            # A single continuous mesh avoids a specular cap at the old cutoff.
            first = [(dx, .19, 0), (dx, -.29, .06), (dx, -.17, -.27), end]
            tail = [end, (dx, -.258, -2.31), (dx*.92, -.29, -3), (dx*1.15, -.45, (POOL-a)/k)]
            spine, radii = [], []
            for curve, profile in ((first, [.76, 1.3, .844, .68]), (tail, [.68, .596, .42, .745])):
                for t in np.linspace(0, 1, 19)[int(bool(spine)):]:
                    w = np.array([(1-t)**3, 3*(1-t)**2*t, 3*t*t*(1-t), t**3])
                    spine.append(w @ curve)
                    radii.append(float(r*(w @ profile)))
            tube(c, spine, radii)
        for _ in range(9):
            ball('CCFDFF', garden.u(-.276, .276), garden.u(-.47, 0),
                 (POOL-a)/k+garden.u(-.01, .11), garden.u(.044, .153))


def outlet(x):
    with place(x, -3.89, POOL):
        for r, angle in ((.58, 2.3), (.81, 3.62), (1.08, 4.3)):
            a = np.linspace(angle+u(-.67, .67), 6.62+u(-.5, .5), 32)
            tube('5ADBCD', [(r*cos(t), r*sin(t), .009) for t in a], [.019*sin(pi*i/31)+.002 for i in range(32)])
        for j in range(37):
            a = j*2.4
            r = u(.03, .526)
            b = u(.053, .168)
            ball(pick(('6BD4D7', '88F5E6', 'C2F7FF')), r*cos(a), r*sin(a), .25-.46*r, b, b, b*.83)
        for i in range(21):
            a = i*2.32
            r = u(.18, .77)
            h = u(.12, .85)
            ball('9EFEFB', r*cos(a), r*sin(a), h, .031, .031, u(.034, .078))
        for _ in range(7):
            a = u(0, tau)
            h = u(.41, 1.46)
            ball('7BD9DD', .247*cos(a), .258*sin(a), h, .024, .023, u(.03, .108))


def bamboo(x, y, k, lean):
    with place(x, y, POOL, k, ry=lean):
        for i in range(3):
            z = i*.564
            rod('187364', (0, 0, z), (0, 0, z+.57), .078, .068)
            disc('65AF67', 0, 0, z+.539, .086, .04)
        for j in range(3):
            s = (-1)**j
            z = 1.08+j*.28
            rod('316B57', (0, 0, z), (.325*s, -.068, z+.23), .028, .012)
            for k in range(4):
                p = (.23*s, -.066, z+.171)
                q = ((.38+.15*k)*s, -.24+u(-.15, .15), z+.62-.203*k)
                candy(pick(('247D61', '99CF51', '3DA657')), p, q, .076, .027)


def bank(hand):
    for i in range(15):
        y = -7.46+i*.368
        x = (4.4+.62*sin(.43*i+.87*hand))*hand
        r = u(.34, .78)
        ball(pick(('2B3156', '384D61', '46395A')), x, y, POOL, r*1.31, r, r*.89, 2, False)
        if i%2:
            ball('117B61', x, y, POOL+r*.495, r*1.176, r*.92, r*.48)
            garden.cluster(x-.15*hand, y, POOL+r*.896, .94)
    if hand<0:
        for x, y, k in ((4.77, -5.1, 1.34), (4.31, -5.26, 1.06), (4.10, -6.22, .85)):
            bamboo(x*hand, y, k, -hand*u(.15, .434))
        pads = ((2.91, -6.28, .27), (3.41, -5.12, .185))
    else:
        bamboo(4.86, -6.28, .792, -.55)
        pads = ((3.34, -5.74, .435), (2.92, -6.24, .32), (3.78, -4.58, .214))
    for x, y, k in pads:
        disc('268359', x*hand, y, POOL, k, .039, n=16)
        if k>.4:
            blossom(x*hand, y, POOL+.048, .3, 'FF7A9B', .43, hand)


def render():
    quick = 'draft' in sys.argv
    dusk = 'dusk' in sys.argv
    sc = studio(8 if quick else 36)
    if 'cpu' in sys.argv:
        sc.cycles.device = 'CPU'
        sc.cycles.denoising_use_gpu = False
    garden.sky(dusk, 'sunwash')
    cast()
    original = garden.fall
    try:
        garden.fall = spill
        garden.garden()
    finally:
        garden.fall = original
    for x in (-3, 3):
        pennon(x, POST_Y, 0)
    for obj in cast():
        obj.visible_camera = False
    if dusk:
        twilight(sc)
    backdrop(sc, dusk)
    pool(dusk)
    for side in (-1, 1):
        crown(side)
        outlet(side*2.13)
        bank(side)
    cast()
    frame(sc, 10, 13, 50 if quick else 100, v=-.35)
    (WORK/'canal-frame').mkdir(parents=True, exist_ok=True)
    shot(sc, 'canal-frame/'+('draft-' if quick else 'reach-')+('dusk' if dusk else 'day'))


if __name__ == '__main__':
    render()
