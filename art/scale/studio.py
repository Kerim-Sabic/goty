"""Studio for the Witlands scale-chain miniatures: scene, light rig, materials,
orthographic sprite camera, two-pass render (beauty + soft ink shadow) and WebP export.

Blender 5.2 API (checked against the 5.0-5.2 Python API release notes):
materials and worlds are created with a node tree, ImageFormatSettings.media_type is
set before file_format, compositor is not used.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

PALETTE = {
    "ink": "#101A2B", "white": "#FFFFFF", "well": "#EEF3FA", "gold": "#FFC21A", "lip": "#D99400",
    "coral": "#FF5B4A", "violet": "#6C4DF6", "mint": "#17B890", "ocean": "#1369C4", "desert": "#F28C28",
    "lime": "#A4DE02", "pink": "#FF4F9A", "cyan": "#00A6C7", "crimson": "#C81E3A",
}

# Shared light direction (towards the light) for every sprite and the stage:
# warm key from the upper left and a little in front of the subject.
KEY_DIR = (-0.42, -0.36, 0.83)
SPRITE_ELEV = 15.0  # camera elevation of the sprites, degrees


def lin(hexstr):
    """sRGB hex -> scene-linear RGB tuple."""
    h = PALETTE.get(hexstr, hexstr).lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def mixc(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


# --------------------------------------------------------------------------- scene
def new_scene():
    for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras,
                 bpy.data.curves, bpy.data.images, bpy.data.worlds):
        for item in list(coll):
            coll.remove(item)
    return bpy.context.scene


def setup_render(scene, res_x, res_y, samples=192, transparent=True, preview=False, threads=8, exposure=0.0):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.refresh_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    c = scene.cycles
    c.device = "GPU"
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.03 if preview else 0.012
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    c.denoising_prefilter = "FAST" if preview else "ACCURATE"
    c.denoising_use_gpu = True
    c.max_bounces = 6
    c.diffuse_bounces = 3
    c.glossy_bounces = 3
    c.transmission_bounces = 4
    c.transparent_max_bounces = 8
    c.sample_clamp_indirect = 6.0
    c.pixel_filter_type = "BLACKMAN_HARRIS"
    c.filter_width = 1.5
    r = scene.render
    r.film_transparent = transparent
    r.resolution_x, r.resolution_y, r.resolution_percentage = res_x, res_y, 100
    r.image_settings.media_type = "IMAGE"
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA" if transparent else "RGB"
    r.image_settings.color_depth = "8"
    r.image_settings.compression = 15
    r.dither_intensity = 0.4
    r.use_compositing = False
    r.use_sequencer = False
    r.threads_mode = "FIXED"
    r.threads = threads
    scene.display_settings.display_device = "sRGB"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = exposure
    scene.view_settings.gamma = 1.0


def link(ob, parent=None):
    bpy.context.scene.collection.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    return ob


def empty(name, parent=None):
    return link(bpy.data.objects.new(name, None), parent)


# --------------------------------------------------------------------------- meshes
def mesh_object(name, co, faces, parent=None, subsurf=1, smooth=True):
    me = bpy.data.meshes.new(name)
    faces = faces.tolist() if isinstance(faces, np.ndarray) else list(faces)  # may mix quads and triangles
    me.from_pydata(np.asarray(co, float).tolist(), [], faces)
    me.validate()
    me.update()
    if smooth:
        me.shade_smooth()
    ob = link(bpy.data.objects.new(name, me), parent)
    if subsurf:
        m = ob.modifiers.new("subsurf", "SUBSURF")
        m.levels = m.render_levels = subsurf
    return ob


def set_float(ob, name, values):
    a = ob.data.attributes.new(name, "FLOAT", "POINT")
    a.data.foreach_set("value", np.ascontiguousarray(values, np.float32))


def set_color(ob, name, rgb):
    n = len(ob.data.vertices)
    rgb = np.broadcast_to(np.asarray(rgb, np.float32), (n, 3))
    rgba = np.concatenate([rgb, np.ones((n, 1), np.float32)], 1)
    a = ob.data.attributes.new(name, "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.ascontiguousarray(rgba).ravel())


def paint(ob, c0, layers=(), gloss=None, curv=None):
    """Write the attributes the painted-wood material reads.

    layers: up to three (colour, signed mask) pairs; mask > 0 means painted, in model units.
    """
    n = len(ob.data.vertices)
    set_color(ob, "c0", c0)
    for i in range(3):
        if i < len(layers):
            col, mask = layers[i]
        else:
            col, mask = (0.0, 0.0, 0.0), np.full(n, -1.0)
        set_color(ob, "c%d" % (i + 1), col)
        set_float(ob, "m%d" % (i + 1), mask)
    set_float(ob, "gloss", np.zeros(n) if gloss is None else gloss)
    set_float(ob, "curv", np.zeros(n) if curv is None else curv)


def uv_sphere(name, radius=1.0, segments=64, rings=32, parent=None):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    return link(bpy.data.objects.new(name, me), parent)


def dome(name, half_angle, rings=28, segments=72, parent=None):
    """Unit spherical cap around local +Z (a bead that only exists inside its socket)."""
    verts = [(0.0, 0.0, 1.0)]
    faces = []
    for i in range(1, rings + 1):
        th = half_angle * i / rings
        for j in range(segments):
            ph = 2.0 * math.pi * j / segments
            verts.append((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)))
    for j in range(segments):
        faces.append((0, 1 + j, 1 + (j + 1) % segments))
    for i in range(1, rings):
        a, b = 1 + (i - 1) * segments, 1 + i * segments
        for j in range(segments):
            k = (j + 1) % segments
            faces.append((a + j, b + j, b + k, a + k))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    me.shade_smooth()
    return link(bpy.data.objects.new(name, me), parent)


def ico(subdivisions=2):
    """Unit icosphere as (vertices, triangles) for batching small beads, petals, stitches."""
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    v = np.array([p.co[:] for p in bm.verts])
    f = [tuple(q.index for q in face.verts) for face in bm.faces]
    bm.free()
    return v, f


class Batch:
    """Many small meshes merged into one object, each with its own vertex colour (c0)."""

    def __init__(self):
        self.v, self.f, self.c, self.n = [], [], [], 0

    def add(self, verts, faces, color):
        verts = np.asarray(verts, float)
        self.v.append(verts)
        col = np.asarray(color, float)
        self.c.append(np.broadcast_to(col, (len(verts), 3)) if col.ndim == 1 else col)
        self.f.extend([tuple(int(i) + self.n for i in face) for face in faces])
        self.n += len(verts)

    def object(self, name, material, parent=None, smooth=True):
        ob = mesh_object(name, np.concatenate(self.v, 0), self.f, parent=parent, subsurf=0, smooth=smooth)
        set_color(ob, "c0", np.concatenate(self.c, 0))
        ob.data.materials.append(material)
        return ob


def world_points(objs):
    bpy.context.view_layer.update()
    out = []
    for ob in objs:
        if ob.type != "MESH":
            continue
        n = len(ob.data.vertices)
        co = np.empty(n * 3, np.float32)
        ob.data.vertices.foreach_get("co", co)
        m = np.array(ob.matrix_world)
        out.append(co.reshape(n, 3) @ m[:3, :3].T + m[:3, 3])
    return np.concatenate(out, 0)


# --------------------------------------------------------------------------- nodes
class Nodes:
    def __init__(self, tree):
        self.t = tree
        tree.nodes.clear()

    def new(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def put(self, sock, v):
        if v is None:
            return
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
            return
        if sock.type == "RGBA" and not isinstance(v, (int, float)) and len(v) == 3:
            v = (*v, 1.0)
        if sock.type in ("RGBA", "VECTOR") and isinstance(v, (int, float)):
            v = (v, v, v, 1.0) if sock.type == "RGBA" else (v, v, v)
        sock.default_value = v

    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.new("ShaderNodeMath", operation=op, use_clamp=clamp)
        self.put(n.inputs[0], a)
        self.put(n.inputs[1], b)
        self.put(n.inputs[2], c)
        return n.outputs[0]

    def vmath(self, op, a, b=None, out=0):
        n = self.new("ShaderNodeVectorMath", operation=op)
        self.put(n.inputs[0], a)
        self.put(n.inputs[1], b)
        return n.outputs[out]

    def mix(self, f, a, b, mode="MIX"):
        n = self.new("ShaderNodeMix", data_type="RGBA", blend_type=mode, clamp_factor=True)
        self.put(n.inputs[0], f)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def mixf(self, f, a, b):
        n = self.new("ShaderNodeMix", data_type="FLOAT", clamp_factor=True)
        self.put(n.inputs[0], f)
        self.put(n.inputs[2], a)
        self.put(n.inputs[3], b)
        return n.outputs[0]

    def sstep(self, lo, hi, x):
        n = self.new("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        self.put(n.inputs[0], x)
        self.put(n.inputs[1], lo)
        self.put(n.inputs[2], hi)
        return n.outputs[0]

    def attr(self, name, out="Factor"):
        return self.new("ShaderNodeAttribute", attribute_name=name).outputs[out]

    def noise(self, vec, scale, detail=2.0, rough=0.5, out="Factor"):
        n = self.new("ShaderNodeTexNoise", noise_dimensions="3D")
        self.put(n.inputs["Vector"], vec)
        self.put(n.inputs["Scale"], scale)
        self.put(n.inputs["Detail"], detail)
        self.put(n.inputs["Roughness"], rough)
        return n.outputs[out]

    def sep(self, v):
        n = self.new("ShaderNodeSeparateXYZ")
        self.put(n.inputs[0], v)
        return n.outputs

    def comb(self, x, y, z):
        n = self.new("ShaderNodeCombineXYZ")
        self.put(n.inputs[0], x)
        self.put(n.inputs[1], y)
        self.put(n.inputs[2], z)
        return n.outputs[0]

    def surface(self, shader):
        out = self.new("ShaderNodeOutputMaterial")
        self.t.links.new(shader, out.inputs["Surface"])
        return out

    def principled(self, **inputs):
        n = self.new("ShaderNodeBsdfPrincipled")
        for k, v in inputs.items():
            self.put(n.inputs[k.replace("_", " ")], v)
        return n


# --------------------------------------------------------------------------- materials
def painted_wood(name="painted-wood", edge=0.0016, wobble=0.005, rough=0.52, coat=0.16, wear=0.45,
                 grain=1.0, detail_scale=1.0, wood="#E9C792", sss=0.0):
    """Hand-painted carved wood: layered paint with wobbly crisp edges, knife-facet
    edge wear showing pale wood, fine grain and brush texture, thin satin varnish."""
    mat = bpy.data.materials.new(name)
    N = Nodes(mat.node_tree)
    obj = N.new("ShaderNodeTexCoord").outputs["Object"]
    s = detail_scale
    c = [N.attr("c%d" % i, "Color") for i in range(4)]
    m = [None] + [N.attr("m%d" % i) for i in (1, 2, 3)]
    wob1 = N.math("MULTIPLY", N.math("SUBTRACT", N.noise(obj, 26 * s, 1.5), 0.5), 2 * wobble)
    wob2 = N.math("MULTIPLY", N.math("SUBTRACT", N.noise(N.vmath("ADD", obj, (7.3, 1.1, 4.2)), 19 * s, 1.5), 0.5), 2 * wobble)
    col = N.mix(N.sstep(-edge, edge, N.math("ADD", m[1], wob1)), c[0], c[1])
    col = N.mix(N.sstep(-edge, edge, N.math("ADD", m[2], wob2)), col, c[2])
    col = N.mix(N.sstep(-edge, edge, m[3]), col, c[3])
    # paint mottling and brushed streaks
    mott = N.noise(obj, 7.5 * s, 3.0, 0.55)
    col = N.mix(N.math("MULTIPLY", N.math("SUBTRACT", mott, 0.5), 0.9), col, (0.0, 0.0, 0.0), "MULTIPLY")
    col = N.mix(N.math("MULTIPLY", N.math("SUBTRACT", 0.5, mott), 0.5, clamp=True), col, (1.0, 1.0, 1.0), "SCREEN")
    # worn knife edges show the pale wood under the paint
    curv = N.attr("curv")
    wn = N.noise(obj, 55 * s, 2.0, 0.6)
    wear_f = N.math("MULTIPLY", N.sstep(0.10, 0.34, N.math("ADD", curv, N.math("MULTIPLY", N.math("SUBTRACT", wn, 0.5), 0.22))), wear)
    col = N.mix(wear_f, col, lin(wood))
    # soft cavity darkening
    cav = N.math("MULTIPLY", N.sstep(0.06, 0.40, N.math("MULTIPLY", curv, -1.0)), 0.28)
    col = N.mix(cav, col, (0.10, 0.05, 0.035), "MULTIPLY")
    # surface relief: wood grain along Z plus fine brush texture
    gv = N.vmath("MULTIPLY", obj, (1.0, 1.0, 0.09))
    height = N.math("ADD", N.math("MULTIPLY", N.noise(gv, 95 * s, 3.0, 0.6), 0.65 * grain),
                    N.math("MULTIPLY", N.noise(obj, 190 * s, 2.0, 0.5), 0.35))
    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.10
    bump.inputs["Distance"].default_value = 0.004
    N.put(bump.inputs["Height"], height)
    gloss = N.attr("gloss")
    r = N.math("ADD", rough, N.math("MULTIPLY", N.math("SUBTRACT", mott, 0.5), 0.14))
    r = N.math("ADD", r, N.math("MULTIPLY", wear_f, 0.15))
    bsdf = N.principled(Base_Color=col, Roughness=N.mixf(gloss, r, 0.07), Coat_Weight=N.mixf(gloss, coat, 1.0),
                        Coat_Roughness=N.mixf(gloss, 0.22, 0.04), Specular_IOR_Level=0.5, Normal=bump.outputs[0])
    if sss > 0:
        bsdf.inputs["Subsurface Weight"].default_value = sss
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.45, 0.25)
        bsdf.inputs["Subsurface Scale"].default_value = 0.02
    N.surface(bsdf.outputs[0])
    return mat


def enamel(name, color, rough=0.12, coat=1.0, emit=0.0):
    mat = bpy.data.materials.new(name)
    N = Nodes(mat.node_tree)
    rgb = lin(color) if isinstance(color, str) else color
    bsdf = N.principled(Base_Color=rgb, Roughness=rough, Coat_Weight=coat, Coat_Roughness=0.03)
    if emit:
        N.put(bsdf.inputs["Emission Color"], rgb)
        bsdf.inputs["Emission Strength"].default_value = emit
    N.surface(bsdf.outputs[0])
    return mat


def metal(name="metal", rough=0.18):
    """Polished metal; its colour comes from the c0 vertex attribute."""
    mat = bpy.data.materials.new(name)
    N = Nodes(mat.node_tree)
    N.surface(N.principled(Base_Color=N.attr("c0", "Color"), Metallic=1.0, Roughness=rough).outputs[0])
    return mat


def color_mat(name="vcol", rough=0.55, coat=0.0):
    """Plain painted surface; its colour comes from the c0 vertex attribute."""
    mat = bpy.data.materials.new(name)
    N = Nodes(mat.node_tree)
    N.surface(N.principled(Base_Color=N.attr("c0", "Color"), Roughness=rough, Coat_Weight=coat,
                           Specular_IOR_Level=0.4).outputs[0])
    return mat


def matte(name, color, rough=0.9):
    mat = bpy.data.materials.new(name)
    N = Nodes(mat.node_tree)
    N.surface(N.principled(Base_Color=lin(color) if isinstance(color, str) else color, Roughness=rough,
                           Specular_IOR_Level=0.2).outputs[0])
    return mat


def glass_eye(name="eye", inner="#F4E36A", mid="#9AD42E", outer="#1E9B62", rim="#0C3B30",
              cap=0.46, pupil=(0.45, 0.61), iris=1.32, glow_strength=0.42):
    """Enamel bead eye. Local +Z is the gaze, +Y up, +X to the viewer's right.
    cap = sine of the half-angle of the visible opening; pupil and iris are in cap units.
    Big soft pupil, lit lower iris, painted catch lights."""
    mat = bpy.data.materials.new(name)
    N = Nodes(mat.node_tree)
    p = N.sep(N.vmath("NORMALIZE", N.new("ShaderNodeTexCoord").outputs["Object"]))
    z = p[2]
    x, y = N.math("DIVIDE", p[0], cap), N.math("DIVIDE", p[1], cap)
    rho = N.math("SQRT", N.math("ADD", N.math("MULTIPLY", x, x), N.math("MULTIPLY", y, y)))
    front = N.sstep(-0.05, 0.05, z)
    # iris: radial gradient, brighter low (light gathers opposite the catch light)
    t = N.math("DIVIDE", rho, iris)
    col = N.mix(N.sstep(0.28, 0.70, t), lin(inner), lin(mid))
    col = N.mix(N.sstep(0.62, 0.97, t), col, lin(outer))
    glow = N.sstep(0.35, -0.55, N.math("DIVIDE", y, iris))
    col = N.mix(N.math("MULTIPLY", glow, 0.55), col, lin("#FFF6B0"), "SOFT_LIGHT")
    shade = N.sstep(0.25, 0.85, N.math("DIVIDE", y, iris))
    col = N.mix(N.math("MULTIPLY", shade, 0.38), col, (0.03, 0.10, 0.08), "MULTIPLY")
    # fine radial fibres
    ang = N.math("ARCTAN2", y, x)
    fib = N.noise(N.comb(N.math("MULTIPLY", ang, 9.0), N.math("MULTIPLY", rho, 1.5), 0.0), 6.0, 2.0, 0.7)
    col = N.mix(N.math("MULTIPLY", N.math("SUBTRACT", fib, 0.5), 0.45), col, (0.0, 0.0, 0.0), "MULTIPLY")
    # soft dark edge just inside the socket rim, then the limbal ring and beyond
    col = N.mix(N.math("MULTIPLY", N.sstep(0.80, 1.04, rho), 0.62), col, lin(rim))
    col = N.mix(N.sstep(0.90, 0.99, t), col, lin(rim))
    col = N.mix(N.sstep(0.99, 1.05, t), col, lin("ink"))
    # pupil
    pe = N.math("SQRT", N.math("ADD", N.math("POWER", N.math("DIVIDE", x, pupil[0]), 2.0),
                                N.math("POWER", N.math("DIVIDE", y, pupil[1]), 2.0)))
    col = N.mix(N.sstep(1.06, 0.94, pe), col, (0.004, 0.006, 0.012))
    # painted catch lights (upper left = key side, small lower right bounce)
    def dot(cx, cy, r):
        d = N.math("SQRT", N.math("ADD", N.math("POWER", N.math("SUBTRACT", x, cx), 2.0),
                                   N.math("POWER", N.math("SUBTRACT", y, cy), 2.0)))
        return N.sstep(r * 1.08, r * 0.90, d)
    hi = N.math("MAXIMUM", dot(-0.30, 0.34, 0.185), N.math("MULTIPLY", dot(0.27, -0.31, 0.080), 0.75))
    hi = N.math("MULTIPLY", hi, front)
    col = N.mix(hi, col, (1.0, 1.0, 1.0))
    col = N.mix(front, lin("ink"), col)
    bsdf = N.principled(Base_Color=col, Roughness=0.035, Coat_Weight=1.0, Coat_Roughness=0.02,
                        Specular_IOR_Level=0.6)
    # the painted iris carries its own light so a shaded socket never deadens the gaze
    N.put(bsdf.inputs["Emission Color"], col)
    N.put(bsdf.inputs["Emission Strength"], N.mixf(hi, glow_strength, 1.25))
    N.surface(bsdf.outputs[0])
    return mat


# --------------------------------------------------------------------------- lights
def world_sky(scene, zenith=(0.26, 0.50, 1.0), horizon=(0.80, 0.90, 1.0), ground=(0.42, 0.56, 0.40), strength=0.8):
    w = bpy.data.worlds.new("sky")
    scene.world = w
    N = Nodes(w.node_tree)
    z = N.sep(N.vmath("NORMALIZE", N.new("ShaderNodeTexCoord").outputs["Generated"]))[2]
    col = N.mix(N.sstep(0.0, 0.85, z), horizon, zenith)
    col = N.mix(N.sstep(0.0, 0.35, N.math("MULTIPLY", z, -1.0)), col, ground)
    bg = N.new("ShaderNodeBackground")
    N.put(bg.inputs["Color"], col)
    bg.inputs["Strength"].default_value = strength
    out = N.new("ShaderNodeOutputWorld")
    N.t.links.new(bg.outputs[0], out.inputs["Surface"])
    return w


def sun(direction=KEY_DIR, energy=3.4, color=(1.0, 0.90, 0.74), angle=9.0, name="key"):
    L = bpy.data.lights.new(name, "SUN")
    L.energy, L.color, L.angle = energy, color, math.radians(angle)
    ob = link(bpy.data.objects.new(name, L))
    ob.rotation_euler = (-Vector(direction).normalized()).to_track_quat("-Z", "Y").to_euler()
    return ob


def area(name, loc, target, energy, color, size, diffuse=True, glossy=True):
    L = bpy.data.lights.new(name, "AREA")
    L.energy, L.color, L.size = energy, color, size
    ob = link(bpy.data.objects.new(name, L))
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).normalized().to_track_quat("-Z", "Y").to_euler()
    ob.visible_diffuse, ob.visible_glossy = diffuse, glossy
    return ob


def ground_plane(color=(0.46, 0.60, 0.44), size=60.0):
    me = bpy.data.meshes.new("ground")
    h = size / 2
    me.from_pydata([(-h, -h, 0), (h, -h, 0), (h, h, 0), (-h, h, 0)], [], [(0, 1, 2, 3)])
    me.update()
    ob = link(bpy.data.objects.new("ground", me))
    ob.data.materials.append(matte("ground", color, 1.0))
    ob.visible_camera = False
    return ob


def sprite_rig(scene, centre=(0.0, 0.0, 0.5), span=1.0):
    """Warm key upper left, cool sky fill, cool back-right rim, soft glossy catch light."""
    world_sky(scene)
    c = Vector(centre)
    rig = {
        "sun": sun(),
        "rim": area("rim", c + Vector((1.7, 2.3, 1.5)) * span, c, 95.0 * span * span, (0.72, 0.85, 1.0), 1.4 * span),
        "catch": area("catch", c + Vector((-1.3, -2.4, 1.6)) * span, c, 55.0 * span * span, (1.0, 0.96, 0.9),
                      1.3 * span, diffuse=False),
        "ground": ground_plane(),
    }
    return rig


# --------------------------------------------------------------------------- camera
class OrthoCam:
    """Orthographic sprite camera looking along +Y, pitched down by elev degrees."""

    def __init__(self, scene, elev=SPRITE_ELEV):
        e = math.radians(elev)
        self.right = np.array([1.0, 0.0, 0.0])
        self.up = np.array([0.0, math.sin(e), math.cos(e)])
        self.fwd = np.array([0.0, math.cos(e), -math.sin(e)])
        cam = bpy.data.cameras.new("cam")
        cam.type = "ORTHO"
        cam.clip_start, cam.clip_end = 0.1, 200.0
        self.ob = link(bpy.data.objects.new("cam", cam))
        self.ob.rotation_euler = Vector(self.fwd).to_track_quat("-Z", "Y").to_euler()
        scene.camera = self.ob
        self.S, self.cx, self.cy = 1.0, 0.0, 0.0

    def fit(self, pts, feet=0.94, top=0.045, width=0.86, centre_x=None):
        sx, sy = pts @ self.right, pts @ self.up
        x0, x1, y0, y1 = sx.min(), sx.max(), sy.min(), sy.max()
        self.S = max((x1 - x0) / width, (y1 - y0) / (feet - top))
        self.cx = 0.5 * (x0 + x1) if centre_x is None else centre_x
        self.cy = y0 + (feet - 0.5) * self.S
        self.ob.data.ortho_scale = self.S
        self.ob.location = Vector(self.cx * self.right + self.cy * self.up - 40.0 * self.fwd)
        return self

    def px(self, p, res):
        p = np.asarray(p, float)
        u = 0.5 + (p @ self.right - self.cx) / self.S
        v = 0.5 - (p @ self.up - self.cy) / self.S
        return float(u * res), float(v * res)


# --------------------------------------------------------------------------- pixels
def load_rgba(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    buf = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img)
    return buf.reshape(h, w, 4)[::-1].copy()


def save_webp(arr, path, quality=92, alpha=True):
    h, w = arr.shape[:2]
    if arr.shape[2] == 3:
        arr = np.concatenate([arr, np.ones((h, w, 1), np.float32)], 2)
    img = bpy.data.images.new("export", w, h, alpha=alpha)
    img.alpha_mode = "STRAIGHT"
    img.pixels.foreach_set(np.ascontiguousarray(arr[::-1], np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "WEBP"
    img.save(quality=quality)
    bpy.data.images.remove(img)


def downsample(a, ss):
    if ss == 1:
        return a
    h, w = a.shape[:2]
    p = a.copy()
    p[..., :3] *= p[..., 3:4]
    p = p.reshape(h // ss, ss, w // ss, ss, 4).mean((1, 3))
    out = p.copy()
    out[..., :3] = np.where(p[..., 3:4] > 1e-5, p[..., :3] / np.maximum(p[..., 3:4], 1e-5), 0.0)
    return np.clip(out, 0.0, 1.0)


def edge_fade(h, w, margin):
    def ramp(n):
        d = np.minimum(np.arange(n), np.arange(n)[::-1]).astype(np.float32)
        t = np.clip(d / margin, 0.0, 1.0)
        return t * t * (3 - 2 * t)
    return ramp(h)[:, None] * ramp(w)[None, :]


def box_blur(a, r):
    """Separable box blur of a 2D array, radius r pixels."""
    if r < 1:
        return a
    k = 2 * r + 1
    for axis in (0, 1):
        pad = [(0, 0), (0, 0)]
        pad[axis] = (r + 1, r)
        c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis)
        a = (np.take(c, np.arange(k, k + a.shape[axis]), axis=axis)
             - np.take(c, np.arange(0, a.shape[axis]), axis=axis)) / k
    return a


def bbox_alpha(a, thr=0.5):
    ys, xs = np.nonzero(a > thr)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def render_png(scene, path, samples):
    scene.cycles.samples = samples
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


# --------------------------------------------------------------------------- sprite
def shoot_sprite(scene, name, objs, out_path, tmp, res=768, ss=2, samples=224, shadow_samples=64,
                 refs=None, feet=0.94, top=0.045, width=0.86, shadow=0.50, sky_in_shadow=0.30, quality=92, rig=None, shadow_margin=0.06):
    """Fit the camera, render beauty and shadow passes, composite, export and measure.

    Returns the anchors dict (pixels from the top-left of the res x res image)."""
    cam = OrthoCam(scene)
    pts = world_points(objs)
    cam.fit(pts, feet=feet, top=top, width=width)
    ground = rig["ground"]
    big = res * ss
    scene.render.resolution_x = scene.render.resolution_y = big
    beauty = os.path.join(tmp, name + "_beauty.png")
    shade = os.path.join(tmp, name + "_shadow.png")
    render_png(scene, beauty, samples)
    # shadow pass: object hidden from the camera, ground catches its shadow as alpha.
    # The sky is dimmed so the catcher records the sun's shape, not a wide ambient smudge.
    ground.is_shadow_catcher, ground.visible_camera = True, True
    for ob in objs:
        ob.visible_camera = False
    bg = next(n for n in scene.world.node_tree.nodes if n.bl_idname == "ShaderNodeBackground")
    keep = bg.inputs["Strength"].default_value
    bg.inputs["Strength"].default_value = keep * sky_in_shadow
    render_png(scene, shade, shadow_samples)
    bg.inputs["Strength"].default_value = keep
    ground.is_shadow_catcher, ground.visible_camera = False, False
    for ob in objs:
        ob.visible_camera = True
    b = downsample(load_rgba(beauty), ss)
    s = downsample(load_rgba(shade), ss)[..., 3]
    s = np.clip(s * shadow, 0.0, 1.0) * edge_fade(res, res, res * 0.06)
    if shadow_margin > .06:
        # A wide round body can throw its shadow beyond the crop. Feather only
        # the sides to preserve contact immediately below the object.
        s *= edge_fade(res, res, res * shadow_margin)[res//2, :][None, :]
    ink = np.array([int(PALETTE["ink"][i:i + 2], 16) / 255.0 for i in (1, 3, 5)], np.float32)
    a = b[..., 3]
    out_a = a + (1.0 - a) * s
    prem = b[..., :3] * a[..., None] + ink[None, None, :] * ((1.0 - a) * s)[..., None]
    out = np.zeros_like(b)
    out[..., 3] = out_a
    out[..., :3] = np.where(out_a[..., None] > 1e-5, prem / np.maximum(out_a[..., None], 1e-5), 0.0)
    save_webp(np.clip(out, 0, 1), out_path, quality)
    x0, y0, x1, y1 = bbox_alpha(a, 0.5)
    sx0, sy0, sx1, sy1 = bbox_alpha(out_a, 0.04)
    anchors = {
        "file": os.path.basename(out_path), "size": [res, res],
        "bbox": [x0, y0, x1, y1], "pxWidth": x1 - x0, "pxHeight": y1 - y0,
        "feetY": y1, "centerX": round(0.5 * (x0 + x1), 1),
        "bboxWithShadow": [sx0, sy0, sx1, sy1],
        "pxPerUnitX": round(res / cam.S, 3), "pxPerUnitZ": round(res / cam.S * math.cos(math.radians(SPRITE_ELEV)), 3),
        "projection": "orthographic, camera elevation %g deg" % SPRITE_ELEV,
    }
    for k, p in (refs or {}).items():
        u, v = cam.px(p, res)
        anchors[k] = [round(u, 1), round(v, 1)]
    return anchors
