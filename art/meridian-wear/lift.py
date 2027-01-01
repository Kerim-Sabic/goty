"""Sky Station — Copper Mouse catches the Keeper's glove on the upper stop."""
from math import asin
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from stage import S, C, D, G, H, J, X, Y, Z, T, K, hinge, ball, box, disc, ring, rod, rise

# The nested rails leave the hub before the two scissor stages separate.
HEIGHT = (0, .024, .115, .39, .91, 1.318, 1.25, 1.258, 1.255, .86, .201, 0)
OPEN = (0, .49, .89, 1, 1, 1, 1, 1, 1, 1, .81, 0)
DRIVE = (0, .25, 1.48, 2.9, 4.74, 6.28, 6.39, 6.28, 6.28, 3.88, .88, 0)
FOCUS = (0, .07, .32, .54, .76, 1, 1, 1, .96, .86, .54, 0)
NOD = (0, .06, .18, .20, .14, .035, .02, .095, .02, .16, .18, 0)
BRACE = (0, .05, .31, .24, .04, .20, -.10, .08, -.04, -.16, .28, 0)
WAVE = (0, .15, .62, .72, 1.8, 2.1, 2.77, 1.9, 2.4, 1.6, .45, 0)
X_CAR = 1.258


def drive(items, matrix):
    for obj in items:
        obj.matrix_basis = matrix


def build(shop):
    start = len(shop.parts)

    def deploy(f):
        return hinge((.91, 0, 0), Matrix.Diagonal((OPEN[f], 1, 1, 1)))

    with shop.group(motion=lambda f: deploy(f) @ T(X_CAR, -.291, .025 + HEIGHT[f])):
        disc(D, 0, 0, -.068, .398, .042, n=32, ratio=.65)
        disc(J, 0, 0, -.030, .396, .030, n=32, ratio=.65)
        ring(H, 0, 0, -.026, .381, .021)

    for tier in (0, 1):
        for side in S:
            def link(f, tier=tier, side=side):
                h = HEIGHT[f] / 2
                pivot = T(X_CAR, -.22 - .083*side, .006 + (tier+.5)*h)
                return deploy(f) @ pivot @ Y(-side*asin(h/.724))
            with shop.group(motion=link):
                rod(G if side == 1 else J, (-.362, 0, 0), (.362, 0, 0), .045)
                for s in S:
                    ball(H, s*.362, -.018, 0, .056)
        with shop.group(motion=lambda f,k=tier: deploy(f) @ T(X_CAR, -.36, .006+(k+.5)*HEIGHT[f]/2)):
            ball(D, 0, 0, 0, .075)
            ball(H, 0, -.046, 0, .043)

    with shop.group(motion=deploy):
        box(D, X_CAR, -.22, -.013, .81, .264, .06, .023)
        rod(C, (.927, -.64, .217), (.927, -.22, .217), .055)
        rod(D, (.927, -.22, .217), (.927, -.22, 0), .068)
    jack = shop.parts[start:]
    with shop.group(motion=lambda f: K(1)):
        rod(J, (0, 0, 0), (0, 0, 1), .049)
        rod(H, (0, 0, .31), (0, 0, .76), .054)
    return jack, shop.tracks[-1][1]


def look(rig, f):
    # Freeze the sampled action so rendering cannot overwrite the glance.
    poses = [(b, b.matrix_basis.copy()) for b in rig.pose.bones]
    rig.animation_data.action = None
    for joint, matrix in poses:
        joint.matrix_basis = matrix
    bpy.context.view_layer.update()
    b = rig.pose.bones['head']
    m = rig.matrix_world
    p = m @ b.matrix
    turn = Z(.58*FOCUS[f]) @ X(NOD[f]) @ Y(-.11*FOCUS[f])
    b.matrix = m.inverted() @ hinge(p.translation, turn) @ p
    bpy.context.view_layer.update()


def reach(rig, arm, joint, paw, piston, f):
    obj = arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
    pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    geo = BVHTree.FromPolygons(pts, [tuple(p.vertices) for p in obj.data.polygons])
    palm = rig.matrix_world @ rig.pose.bones['hand.l'].tail
    hit = geo.ray_cast(palm + Vector((.55, 0, 0)), Vector((-1, 0, 0)))[0]
    assert hit is not None
    target = joint.lerp(hit + Vector((.059, 0, 0)), (.35, 1, 1, .66, .38)[f-4])
    delta = target - joint
    # The sleeve extends. The ball and socket stay rigid.
    aim = Vector((-.037, -.084, -.196)).rotation_difference(delta).to_matrix().to_4x4()
    wrist = T(*target) @ aim @ K(.72) @ T(.251, .084, -.164)
    drive(paw, wrist)
    axis = Vector((0, 0, 1)).rotation_difference(delta).to_matrix().to_4x4()
    drive(piston, T(*joint) @ axis @ Matrix.Diagonal((1, 1, delta.length, 1)))
    point = wrist @ Vector((-.251, -.084, .164))
    gap = geo.find_nearest(point)[-1] - .079*.72
    print('LIFT_CONTACT', f, gap)
    assert abs(gap) < .001 if f in (5, 6) else gap > .1


def express(shop, body, original, split):
    # Last costume track is the drive gear. Mouse order follows toys.toy(3).
    assert split == 6 and len(shop.tracks) == split + 4
    gear, feet, torso, near, far = [items for _, items in shop.tracks[split-1:]]
    arm = next(o for o in body if o.name == 'Barbarian_ArmLeft')
    jack, piston = build(shop)

    def pose(f):
        # Return to the actual idle rig, gear and carrier at both cuts.
        closed = f in (0, 11)
        # Sample the arms closer to rest while the wheel takes up the load.
        original(-1 if closed else f, {1: .38, 10: 10.75}.get(f))
        for ob in jack:
            ob.hide_render = closed
        for ob in piston:
            ob.hide_render = not 4 <= f <= 8
        if closed:
            if f == 11:
                # After the forward brace on landing, ease the mouse back
                # for one beat before rest. Keep feet, wheel and rig still.
                settle = hinge((0, 0, .191), X(-.085))
                for parts in (torso, near, far):
                    drive(parts, parts[0].matrix_basis.copy() @ settle)
            bpy.context.view_layer.update()
            return
        look(shop.rig, f)
        amount = OPEN[f]
        base = T(1.123 + .135*amount, -.31 + .019*amount, .025 + HEIGHT[f]) @ Z(-.4-.18*FOCUS[f]) @ K(.72)
        pitch = hinge((0, 0, .134), X(BRACE[f]))
        drive(gear, T(.91+.017*amount, -.553-.077*amount, .268-.051*amount) @ Y(DRIVE[f]) @ K(1+.34*amount))
        drive(feet, base)
        drive(torso, base @ pitch)
        for s, paw, angle in [(-1, near, .62*FOCUS[f]), (1, far, WAVE[f])]:
            drive(paw, base @ pitch @ hinge((s*.214, 0, .36), Y(-s*angle)))
        if 4 <= f <= 8:
            reach(shop.rig, arm, base @ pitch @ Vector((-.214, 0, .36)), near, piston, f)
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        def sole(parts):
            return min((m.matrix_world @ v.co).z for part in parts
                       for m in [part.evaluated_get(deps)] for v in m.data.vertices)
        boot_gap = sole([o for o in body if 'Leg' in o.name]) - .097 - .163*rise(f)
        mouse_gap = sole(feet) - .025 - HEIGHT[f]
        print('LIFT_DECK', f, boot_gap, mouse_gap)
        assert max(abs(boot_gap), abs(mouse_gap)) < .005

    return pose
