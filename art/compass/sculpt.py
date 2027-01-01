"""Witlands navigation miniatures. XY faces the viewer, +Z is relief."""
from pathlib import Path
from math import atan2, pi, sin, cos, radians, hypot
import sys
import bpy
from mathutils import Vector, Matrix

mode = sys.argv[-1] if '--' in sys.argv else 'study'
assert mode in ('study', 'proof', 'final')
stage = Path(__file__).resolve().parents[2] / '.cache/quality/mesa/compass'
stage.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.render.threads_mode = 'FIXED'
scene.render.threads = 3
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    if any(d.use for d in prefs.devices):
        scene.cycles.device = 'GPU'
except (TypeError, RuntimeError):
    scene.cycles.device = 'CPU'
scene.cycles.samples = 24 if mode == 'final' else 8
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 2
scene.cycles.diffuse_bounces = 1
scene.cycles.seed = 51
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Studio')
scene.world.color = (.42, .49, .64) if mode == 'study' else (.82, .94, 1.18)
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.file_format = 'PNG'
scene.render.resolution_percentage = 100
columns = 4 if mode == 'study' else 10
pitch = 192 if mode == 'final' else 144
scene.render.resolution_x = columns*pitch
scene.render.resolution_y = 4*pitch
bpy.ops.object.camera_add(location=(0, 0, 500))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 100*columns
scene.camera.data.clip_end = 1000
bpy.ops.object.light_add(type='SUN', location=(-200, 250, 350))
key = bpy.context.object
key.rotation_euler = Vector((-.53, .67, .86)).to_track_quat('Z', 'Y').to_euler()
key.data.energy = 2.06 if mode == 'study' else 3.25
key.data.angle = .55
key.data.color = (1, .98, .88)


def glaze(hexcode):
    mat = bpy.data.materials.new(hexcode)
    if bpy.app.version < (5, 0):
        mat.use_nodes = True
    bs = mat.node_tree.nodes.get('Principled BSDF')
    color = tuple((int(hexcode[i:i+2], 16)/255)**2.2 for i in (0, 2, 4)) + (1,)
    bs.inputs['Base Color'].default_value = color
    bs.inputs['Roughness'].default_value = .56
    bs.inputs['Specular IOR Level'].default_value = .21
    return mat


ink = glaze('12213C')
# Inactive porcelain carries a blue shadow. The same geometry wakes up in mint.
cold = list(map(glaze, ('D6E5F8', 'B3CFEA', '6686AC', 'EEF7FF', 'E6F1FC')))
warm = list(map(glaze, ('FFEAC2', '56E9D0', '139A96', 'FFF9EB', 'FFBD39')))


if mode == 'study':
    cold = list(map(glaze, ('BED8F0', '92B5D4', '54799F', 'DDE9F7', 'AECCE7')))
    warm = list(map(glaze, ('FFF1D3', '55E6CD', '14978F', 'FFF9EB', 'FFBB35')))


def place(obj, x, y, z, material, turn=0, yaw=0):
    obj.data.materials.append(material)
    obj.matrix_world = root @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(
        radians(turn), 4, 'Z') @ Matrix.Rotation(radians(yaw), 4, 'Y')
    return obj


def pebble(x, y, z, rx, ry, depth, mat, turn=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12)
    ob = place(bpy.context.object, x, y, z, mat, turn)
    ob.scale = (rx, ry, depth)
    for face in ob.data.polygons:
        face.use_smooth = True


def rounded(points, radius):
    path = []
    for i, p in enumerate(points):
        a, b = points[i-1], points[(i+1) % len(points)]
        def offset(q):
            v = Vector(q)-Vector(p)
            return v * min(.485, radius/v.length)
        left, right = offset(a), offset(b)
        for j in range(6):
            t = j/5
            path.append(Vector(p) + left*(1-t)**2 + right*t*t)
    return path


def cut(x, y, z, pts, mat, depth=6, bevel=2, radius=0, turn=0, yaw=0):
    # Counterclockwise winding keeps the matte face looking towards the lens.
    if sum(p[0]*q[1]-q[0]*p[1] for p, q in zip(pts, pts[1:]+pts[:1])) < 0:
        pts = pts[::-1]
    if radius:
        pts = rounded(pts, radius)
    n = len(pts)
    mesh = bpy.data.meshes.new('Enamel')
    verts = [(u, v, h) for h in (-depth/2, depth/2) for u, v in pts]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    faces += [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)]
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    ob = bpy.data.objects.new('Facet', mesh)
    scene.collection.objects.link(ob)
    place(ob, x, y, z, mat, turn, yaw)
    edge = ob.modifiers.new('Edge roll', 'BEVEL')
    edge.width = bevel
    edge.segments = 4
    edge.use_clamp_overlap = False
    edge.harden_normals = True
    ob.modifiers.new('Broad face', 'WEIGHTED_NORMAL')


def block(x, y, z, w, h, mat, turn=0, r=4, depth=6):
    cut(x, y, z, [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)],
        mat, depth, min(2, r*.42, depth*.42), r, turn)


def island(f, alt):
    spread = [0, -.1, .16, .55, .91, 1.08, 1, .96, .99, 1][f]
    rise = [0, 0, .1, .4, .75, 1.24, 1.15, .92, .98, 1][f]
    if mode != 'study':
        # Pop-up landscape. Keep the mast planted on the centre fold.
        a = 42-37*spread
        for side in (-1, 1):
            x = side*(14+14*cos(radians(a)))
            cut(x, -11, 0, [(-15, -32), (15, -19), (15, 25), (-15, 12)],
                cream if side < 0 else mint, 7, 1.7, 5, yaw=-side*a)
        cut(0, -11, 1, [(-14, -19), (14, -32), (14, 12), (-14, 25)], shade, 7, 2, 4)
        cut(-4, -11, 6, [(-25, -12), (-11, 14), (6, -3), (14, 6), (27, -13)],
            mint if f else cream, 7, 2, 5)
        p = 28+rise*5
        block(0, (p-10)/2, 11, 7, p+12, milk, r=3)
        cut(0, p, 12, [(-2, 11), (36, 0), (-2, -12)], gold, 6, 1.8, 4, 4*sin(f*1.45))
        return
    if alt:
        # A floating chunk of land with a steep, shadowed underside.
        cut(0, -9, 0, [(-46, 7), (0, 23), (46, 7), (29, -15), (4, -34),
                       (-28, -21)], shade, 10, 3, 8)
        cut(0, -1, 6, [(-48, 0), (0, 21), (48, 0), (0, -22)], mint, 8, 3, 9)
        block(7, 13, 12, 6, 41, milk, r=3)
        cut(8, 26+rise*7, 16, [(0, 11), (30, 2), (0, -11)], gold, radius=4)
        pebble(-15, 10, 12, 11, 16, 9, cream)
        return
    # Raised folds hinge out of the central map leaf.
    a = 40-36*spread
    for side in (-1, 1):
        x = side*(13+14*cos(radians(a)))
        cut(x, -5, 0, [(-15, -36), (15, -24), (15, 36), (-15, 24)],
            cream if side < 0 else mint, 7, 1.7, 4, yaw=-side*a)
    cut(0, -5, 1, [(-14, -24), (14, -36), (14, 24), (-14, 36)], shade, 7, 1.6, 3)
    p = 11+rise*10
    cut(2, p, 10, [(0, -29), (-17, -6), (-18, 6), (-12, 16), (0, 20),
                   (12, 16), (18, 6), (17, -6)], gold, 8, 2.5, 9)
    pebble(2, p+3, 14, 7, 7, 2, ink)


def play(f, alt):
    drive = [0, -3, -6, -4, 3, 9, 7, 4, 3, 4][f]
    if alt:
        for x, material in [(-36, cream), (-4+drive, mint)]:
            cut(x, 0, x/3, [(0, 37), (48, 0), (0, -37)], material, 10, 3, 12)
        return
    # Staggered push rods extend behind a travelling wedge.
    flex = [0, .4, 1, .65, -.15, -.45, -.2, .12, 0, 0][f]
    for i in (-1, 1):
        block(-29+drive*.35, i*(13-3*flex), -3, 25+drive*.7, 11, gold if i>0 else cream, r=6)
    # Both enamel layers compress on the carriage. The ivory key travels
    # furthest when the spring lets go, before seating back in the wedge.
    s = 1-max(0, flex)*.19
    x = -3+drive*.78
    if mode == 'study':
        x = 0
    wedge = [(-24*s, 45*s), (46*s, 0), (-24*s, -45*s)]
    cut(x, -4, 2, wedge, shade, 10, 3, 15)
    cut(x, 2, 10, wedge, mint, 10, 4, 15)
    cut(x+drive*.45, 2, 17, [(-8*s, 21*s), (23*s, 0), (-8*s, -21*s)], milk, 6, 1.5, 6)


def crew(f, alt):
    lean = [0, -1, 0, 3, 6, 7, 3, 1, 2, 2][f]
    wave = [0, -2, 6, 16, 22, 18, 23, 16, 11, 9][f]
    for i in (-1, 1):
        front = i == -1
        x = (-15 if front else 18)-i*lean*.55
        y = (4 if front else 12)+lean*(1 if front else .4)
        z = 8 if front else -7
        color = mint if front else cream
        if mode != 'study':
            x += 5 if front else 0
            y += 4
            pebble(x, y+5, z, 16 if front else 15, 17, 14, color)
            cut(x, y-32, z, [(-26, -13), (-23, 5), (-10, 16), (10, 16),
                (23, 5), (26, -13)], color, 15, 5, 10)
        elif alt:
            block(x, y-12, z, 43, 55, color, 8*i, 21, 12)
            for j in (-1, 1):
                pebble(x+7*j, y-6, z+7, 3.7, 7, 2, ink)
        else:
            pebble(x, y+5, z, 17, 18, 13, color)
            cut(x, y-29, z, [(-27, -12), (-24, 6), (-11, 15), (11, 15),
                (24, 6), (27, -12)], color, 12, 4, 10)
    if wave and mode != 'study':
        # Lift the forearm from the near shoulder then rock at the wrist.
        wrist = [0, 9, 17, 11, -4, -17, 8, 16, 3, 0][f]
        ax, ay = -28, -26+lean
        bx = [-30, -29, -32, -36, -32, -35, -31, -36, -34, -33][f]
        by = -10+wave*1.17
        angle = 180/pi*atan2(ax-bx, by-ay)
        block((ax+bx)/2, (ay+by)/2, 15, 13, hypot(ax-bx, ay-by)+10, mint, angle, 6, 10)
        pebble(bx, by, 22, 8, 10, 7, cream, wrist)
        pebble(bx+6, by-1, 22, 3.2, 5.5, 4, cream, -24)
    elif wave or alt:
        pebble(-35, 9+wave, 20, 7, 10, 6, gold, 27*sin(f*2))


def hero(f, alt):
    nod = [0, -3, -6, -3, 3, 7, 6, 3, 1, 2][f]
    tilt = [0, -3, -7, -6, 2, 8, 7, 3, 0, 0][f]
    blink = [1, 1, .7, .22, .3, .8, 1.15, 1.08, 1, 1][f]
    global root
    save = root
    root = root @ Matrix.Translation((0, nod*.65, 0)) @ Matrix.Rotation(radians(tilt), 4, 'Z')
    if alt:
        for i in (-1, 1):
            cut(i*22, 17, -6, [(-13, -7), (i*9, 24), (13, -7)], gold, 8, 2, 5)
    else:
        pebble(-6+tilt*.6, 28, -4, 11, 20, 7, gold, 60+tilt)
    if mode != 'study':
        cut(0, -5, -2, [(-36, 11), (-36, -24), (-12, -35), (12, -35), (36, -24), (36, 11)], mint, 14, 4, 8)
    pebble(0, -5, 0, 37, 36, 20, mint)
    block(0, -12+nod*.3, 17, 58, 37, ink, r=18, depth=11)
    for i in (-1, 1):
        pebble(i*12, -11+nod*.5, 23, 4.7, 9*blink, 3, milk)
    if not alt:
        block(0, 6+nod*.3, 22, 79, 10, cream, r=5)
        block(0, 18, 19, 10, 24, shade, r=5)
        if mode != 'study':
            cut(0, -29, 20, [(-29, 5), (0, 0), (29, 5), (29, -4), (0, -10), (-29, -4)],
                shade, 6, 1.7, 4)
            for i in (-1, 1):
                block(i*30, -16, 19, 10, 34, mint, -i*8, 5, 8)
    root = save


for j, fn in enumerate((island, play, crew, hero)):
    for i in range(columns):
        root = Matrix.Translation(((i-(columns-1)/2)*100, (1.5-j)*100, 0))
        frame = [0, 9, 0, 9][i] if mode == 'study' else i
        cream, mint, shade, milk, gold = cold if frame == 0 else warm
        fn(frame, mode == 'study' and i >= 2)

scene.render.filepath = str(stage / (mode+'.png'))
print('Rendering', mode, scene.cycles.device, flush=True)
bpy.ops.render.render(write_still=True)
