"""Witlands · Nobody Said That · the hundred-person stadium.

Procedural Blender 5.2 scene (Cycles/OptiX). Builds a round, steep, six-tier coral
horseshoe with EXACTLY 100 seated spectators and renders matching frames:

  down : everybody seated, hands down          -> stadium base image
  up   : everybody with one arm raised          -> source for the per-person patches
  mix  : only the first N of the raise order up -> proof frame for a partial count

Every part of person N carries object pass index N (1..100), so pack_crowd.py can cut
one exact patch per person out of the "up" frame. Parts that move (arms, mouths) are seen
by the camera only: they cast no shadow and bounce no light, so one raised hand changes
that person's own pixels and nothing else.

Whole pipeline, from the repo root (BL = the Blender 5.2 executable):

  BL -b --factory-startup --python art/crowd/build_stadium.py -- --poses down,up --samples 512 --passes
  BL -b --factory-startup --python art/crowd/pack_crowd.py
  BL -b --factory-startup --python art/crowd/build_stadium.py -- --poses mix --raise-first 37 --samples 512 --passes
  BL -b --factory-startup --python art/crowd/pack_crowd.py -- --mix-count 37
  python art/crowd/encode_webp.py publish .cache/crowd assets/crowd --count 37

The last step encodes stadium.webp and hands.webp, checks base + patches against the real
renders and only then replaces the three files in assets/crowd together.

Scratch output (renders, EXR passes, layout.json, crowd.json) goes to .cache/crowd (git-ignored).
"""
import argparse
import json
import math
import os
import random
import sys
import time
import warnings

import bmesh
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.join(REPO, ".cache", "crowd"))
ap.add_argument("--poses", default="down")
ap.add_argument("--samples", type=int, default=96)
ap.add_argument("--pct", type=int, default=100)
ap.add_argument("--passes", action="store_true", help="also write multilayer EXR with the object index pass")
ap.add_argument("--tag", default="")
ap.add_argument("--blend", action="store_true", help="save the generated .blend into the scratch folder")
ap.add_argument("--threads", type=int, default=6)
ap.add_argument("--seed", type=int, default=7)
ap.add_argument("--norender", action="store_true")
ap.add_argument("--raise-first", type=int, default=0,
                help="pose 'mix': raise only the first N people of 'order' in <out>/crowd.json (proof render)")
ARGS = ap.parse_args(argv)
ARGS.out = os.path.abspath(ARGS.out)      # Blender resolves a relative render path against the drive root, not the cwd
os.makedirs(ARGS.out, exist_ok=True)

W, H = 1200, 1080
T0 = time.time()


def log(*a):
    print("[crowd %6.1fs]" % (time.time() - T0), *a)
    sys.stdout.flush()


# ----------------------------------------------------------------------------- palette
def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hexc(h, a=1.0):
    h = h.lstrip("#")
    return (_lin(int(h[0:2], 16) / 255), _lin(int(h[2:4], 16) / 255), _lin(int(h[4:6], 16) / 255), a)


def mixc(a, b, t):
    return (a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t, 1.0)


def scalec(a, k):
    return (a[0] * k, a[1] * k, a[2] * k, 1.0)


PAL = {k: hexc(v) for k, v in dict(
    ink="#101A2B", white="#FFFFFF", well="#EEF3FA", gold="#FFC21A", lip="#D99400", coral="#FF5B4A",
    violet="#6C4DF6", mint="#17B890", ocean="#1369C4", desert="#F28C28", lime="#A4DE02", pink="#FF4F9A",
    cyan="#00A6C7", crimson="#C81E3A").items()}

SKINS = [hexc(h) for h in ("#F9D9C2", "#F2C5A0", "#E3AC7C", "#C98D60", "#A86E45", "#84522F", "#623A22", "#452A1A")]
HAIRS = dict(black=hexc("#17120F"), dark=hexc("#2E1F17"), brown=hexc("#5A3825"), chestnut=hexc("#8A5A35"),
             honey=hexc("#C88A3F"), blond=hexc("#EBCB73"), red=hexc("#B5482B"), gray=hexc("#C9CAD1"),
             white=hexc("#F3F0E8"), pink=PAL["pink"], cyan=PAL["cyan"], violet=PAL["violet"])

# ----------------------------------------------------------------------------- arena numbers
NR = 6
ROWS_HALF = [6, 7, 8, 9, 10, 10]          # per half-row; 2 * 50 = 100
assert 2 * sum(ROWS_HALF) == 100
R0 = 5.9          # radius of the front edge of the first ledge
D = 0.9           # ledge depth
RISE = 1.85       # ledge rise
Z1 = 1.05         # height of the first ledge above the pitch
SEAT_BACK = 0.30  # torso centre behind the ledge edge
PHI_MAX = math.radians(63.0)   # people zone half angle
PHI_E = math.radians(70.5)     # structure half angle
AISLE_W = 0.95
WALL_H = 1.72
WALL_T = 0.6
R_BACK = R0 + NR * D
Z_LAST = Z1 + (NR - 1) * RISE
Z_TOP = Z_LAST + WALL_H
WING_T = 1.25

CAM_ELEV = math.radians(31.0)
CAM_DIST = 80.0
CAM_TARGET = Vector((0.0, 5.5, 6.0))
FRAME_MARGIN_X = 0.016        # people envelope to frame edge (fraction of width)
RIM_TOP_V = 1.0 - 0.158       # where the top of the back rim sits (0 bottom .. 1 top)

STAGE_Y = 3.35
SPACING_BLEND = 0.5   # 0 = equal spacing along the arc, 1 = equal spacing on screen
SUN_AZ = math.radians(19.0)
SUN_EL = math.radians(47.0)

rng = random.Random(ARGS.seed)

# ----------------------------------------------------------------------------- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
COLL = scene.collection


def setup_render():
    r = scene.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, ARGS.pct
    r.threads_mode = "FIXED"
    r.threads = ARGS.threads
    r.use_persistent_data = False
    r.film_transparent = False
    r.use_compositing = False
    r.use_sequencer = False
    r.dither_intensity = 0.0
    c = scene.cycles
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        c.device = "GPU"
        log("devices:", [(d.name, d.type, d.use) for d in prefs.devices])
    except Exception as e:  # pragma: no cover
        log("GPU setup failed, CPU fallback:", e)
        c.device = "CPU"
    c.samples = ARGS.samples
    c.use_adaptive_sampling = False
    c.seed = 11
    c.max_bounces = 6
    c.diffuse_bounces = 3
    c.glossy_bounces = 3
    c.transmission_bounces = 2
    c.transparent_max_bounces = 4
    c.sample_clamp_indirect = 6.0
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.use_denoising = True
    for den in ("OPENIMAGEDENOISE", "OPTIX"):
        try:
            c.denoiser = den
            break
        except Exception:
            continue
    try:
        c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        c.denoising_prefilter = "ACCURATE"
        c.denoising_use_gpu = True
    except Exception as e:
        log("denoise opts:", e)
    vs = scene.view_settings
    vs.view_transform = "Khronos PBR Neutral"
    vs.look = "None"
    vs.exposure = 0.0
    vs.gamma = 1.0
    vl = bpy.context.view_layer
    vl.use_pass_object_index = True
    vl.use_pass_z = True


# ----------------------------------------------------------------------------- materials
def new_mat(name):
    m = bpy.data.materials.new(name)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            m.use_nodes = True
        except Exception:
            pass
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    return m, nt


def paint_material(name, rough=0.5, coat=0.0, metallic=0.0, bump=0.05, grain=60.0, sheen=0.0, var=0.05,
                   fixed=None, attr=None, emission=0.0, spec=0.5):
    m, nt = new_mat(name)
    N, L = nt.nodes.new, nt.links.new
    out = N("ShaderNodeOutputMaterial")
    bsdf = N("ShaderNodeBsdfPrincipled")
    L(bsdf.outputs["BSDF"], out.inputs["Surface"])
    if attr:
        a = N("ShaderNodeAttribute")
        a.attribute_name = attr
        col = a.outputs["Color"]
    elif fixed is not None:
        rgb = N("ShaderNodeRGB")
        rgb.outputs[0].default_value = fixed
        col = rgb.outputs[0]
    else:
        col = N("ShaderNodeObjectInfo").outputs["Color"]
    geo = N("ShaderNodeNewGeometry")
    n1 = N("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 1.9
    n1.inputs["Detail"].default_value = 3.0
    L(geo.outputs["Position"], n1.inputs["Vector"])
    mr = N("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.3
    mr.inputs["From Max"].default_value = 0.7
    mr.inputs["To Min"].default_value = 1.0 - var
    mr.inputs["To Max"].default_value = 1.0 + var
    L(n1.outputs["Factor"], mr.inputs["Value"])
    mul = N("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    mul.inputs[0].default_value = 1.0
    L(col, mul.inputs[6])
    L(mr.outputs["Result"], mul.inputs[7])
    L(mul.outputs[2], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Coat Weight"].default_value = coat
    bsdf.inputs["Coat Roughness"].default_value = 0.25
    bsdf.inputs["Sheen Weight"].default_value = sheen
    bsdf.inputs["Sheen Roughness"].default_value = 0.5
    bsdf.inputs["Specular IOR Level"].default_value = spec
    if emission > 0:
        L(mul.outputs[2], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission
    if bump > 0:
        n2 = N("ShaderNodeTexNoise")
        n2.inputs["Scale"].default_value = grain
        n2.inputs["Detail"].default_value = 2.5
        n2.inputs["Roughness"].default_value = 0.65
        L(geo.outputs["Position"], n2.inputs["Vector"])
        bp = N("ShaderNodeBump")
        bp.inputs["Strength"].default_value = bump
        bp.inputs["Distance"].default_value = 0.02
        L(n2.outputs["Factor"], bp.inputs["Height"])
        L(bp.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def felt_material(name, c1, c2, band=0.62):
    """Pitch: concentric mown rings in two greens, fuzzy."""
    m, nt = new_mat(name)
    N, L = nt.nodes.new, nt.links.new
    out = N("ShaderNodeOutputMaterial")
    bsdf = N("ShaderNodeBsdfPrincipled")
    L(bsdf.outputs["BSDF"], out.inputs["Surface"])
    geo = N("ShaderNodeNewGeometry")
    sep = N("ShaderNodeSeparateXYZ")
    L(geo.outputs["Position"], sep.inputs[0])
    comb = N("ShaderNodeCombineXYZ")
    L(sep.outputs["X"], comb.inputs["X"])
    L(sep.outputs["Y"], comb.inputs["Y"])
    ln = N("ShaderNodeVectorMath")
    ln.operation = "LENGTH"
    L(comb.outputs[0], ln.inputs[0])
    mu = N("ShaderNodeMath")
    mu.operation = "MULTIPLY"
    mu.inputs[1].default_value = math.pi / band
    L(ln.outputs["Value"], mu.inputs[0])
    si = N("ShaderNodeMath")
    si.operation = "SINE"
    L(mu.outputs[0], si.inputs[0])
    mr = N("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.12
    mr.inputs["From Max"].default_value = 0.12
    L(si.outputs[0], mr.inputs["Value"])
    mix = N("ShaderNodeMix")
    mix.data_type = "RGBA"
    L(mr.outputs["Result"], mix.inputs[0])
    mix.inputs[6].default_value = c1
    mix.inputs[7].default_value = c2
    n1 = N("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 2.2
    n1.inputs["Detail"].default_value = 4.0
    L(geo.outputs["Position"], n1.inputs["Vector"])
    mr2 = N("ShaderNodeMapRange")
    mr2.inputs["From Min"].default_value = 0.3
    mr2.inputs["From Max"].default_value = 0.7
    mr2.inputs["To Min"].default_value = 0.92
    mr2.inputs["To Max"].default_value = 1.08
    L(n1.outputs["Factor"], mr2.inputs["Value"])
    mul = N("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    mul.inputs[0].default_value = 1.0
    L(mix.outputs[2], mul.inputs[6])
    L(mr2.outputs["Result"], mul.inputs[7])
    L(mul.outputs[2], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.95
    bsdf.inputs["Sheen Weight"].default_value = 0.55
    bsdf.inputs["Sheen Roughness"].default_value = 0.45
    bsdf.inputs["Specular IOR Level"].default_value = 0.15
    n2 = N("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = 130.0
    n2.inputs["Detail"].default_value = 2.0
    L(geo.outputs["Position"], n2.inputs["Vector"])
    bp = N("ShaderNodeBump")
    bp.inputs["Strength"].default_value = 0.22
    bp.inputs["Distance"].default_value = 0.02
    L(n2.outputs["Factor"], bp.inputs["Height"])
    L(bp.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def emit_material(name, color, strength):
    m, nt = new_mat(name)
    N, L = nt.nodes.new, nt.links.new
    out = N("ShaderNodeOutputMaterial")
    em = N("ShaderNodeEmission")
    em.inputs["Color"].default_value = color
    em.inputs["Strength"].default_value = strength
    L(em.outputs[0], out.inputs["Surface"])
    return m


MAT = {}


def build_materials():
    MAT["paint"] = paint_material("paint", rough=0.48, coat=0.1, bump=0.11, grain=34, var=0.075)
    MAT["matte"] = paint_material("matte", rough=0.74, coat=0.0, bump=0.12, grain=48, var=0.07)
    MAT["toy"] = paint_material("toy", rough=0.42, coat=0.18, bump=0.025, grain=120, var=0.03)
    MAT["skin"] = paint_material("skin", rough=0.5, coat=0.06, bump=0.015, grain=120, var=0.02)
    MAT["hair"] = paint_material("hair", rough=0.62, coat=0.0, bump=0.12, grain=45, var=0.07)
    MAT["cloth"] = paint_material("cloth", rough=0.85, sheen=0.35, bump=0.1, grain=160, var=0.04, spec=0.25)
    MAT["gold"] = paint_material("gold", rough=0.3, metallic=0.85, coat=0.3, bump=0.02, grain=90, var=0.04)
    MAT["cloud"] = paint_material("cloud", rough=1.0, bump=0.0, var=0.0, emission=0.32, spec=0.0)
    MAT["confetti"] = paint_material("confetti", rough=0.38, coat=0.25, bump=0.0, var=0.0, attr="Col")
    MAT["pitch"] = felt_material("pitch", mixc(PAL["mint"], PAL["lime"], 0.22), mixc(PAL["mint"], PAL["lime"], 0.5))
    MAT["lamp"] = emit_material("lamp", (1.0, 0.93, 0.78, 1.0), 5.0)
    MAT["ink"] = paint_material("inkglow", rough=0.6, bump=0.0, var=0.0, fixed=scalec(PAL["ink"], 0.9))


def build_world():
    w = bpy.data.worlds.new("World")
    scene.world = w
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            w.use_nodes = True
        except Exception:
            pass
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    N, L = nt.nodes.new, nt.links.new
    out = N("ShaderNodeOutputWorld")
    lp = N("ShaderNodeLightPath")
    tc = N("ShaderNodeTexCoord")
    # camera-visible storybook sky: vertical gradient in window space
    sep = N("ShaderNodeSeparateXYZ")
    L(tc.outputs["Window"], sep.inputs[0])
    ramp = N("ShaderNodeValToRGB")
    L(sep.outputs["Y"], ramp.inputs["Factor"])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.42, hexc("#BFE8FB")
    e[1].position, e[1].color = 1.0, hexc("#2F93EC")
    mid = e.new(0.74)
    mid.color = hexc("#6FC4F6")
    bg_cam = N("ShaderNodeBackground")
    L(ramp.outputs["Color"], bg_cam.inputs["Color"])
    # lighting dome: cool fill, brighter toward the zenith
    sepd = N("ShaderNodeSeparateXYZ")
    L(tc.outputs["Generated"], sepd.inputs[0])
    mr = N("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.15
    mr.inputs["From Max"].default_value = 0.85
    L(sepd.outputs["Z"], mr.inputs["Value"])
    mix = N("ShaderNodeMix")
    mix.data_type = "RGBA"
    L(mr.outputs["Result"], mix.inputs[0])
    mix.inputs[6].default_value = (0.95, 0.90, 0.86, 1.0)   # warm bounce from below/horizon
    mix.inputs[7].default_value = (0.50, 0.72, 1.0, 1.0)    # cool zenith
    bg_l = N("ShaderNodeBackground")
    L(mix.outputs[2], bg_l.inputs["Color"])
    bg_l.inputs["Strength"].default_value = 0.96
    ms = N("ShaderNodeMixShader")
    L(lp.outputs["Is Camera Ray"], ms.inputs["Factor"])
    L(bg_l.outputs[0], ms.inputs[1])
    L(bg_cam.outputs[0], ms.inputs[2])
    L(ms.outputs[0], out.inputs["Surface"])
    ld = bpy.data.lights.new("Sun", "SUN")
    ld.energy = 2.35
    ld.color = (1.0, 0.92, 0.79)
    ld.angle = math.radians(5.5)
    sun = bpy.data.objects.new("Sun", ld)
    COLL.objects.link(sun)
    d = Vector((math.sin(SUN_AZ) * math.cos(SUN_EL), math.cos(SUN_AZ) * math.cos(SUN_EL), -math.sin(SUN_EL)))
    sun.rotation_mode = "QUATERNION"
    sun.rotation_quaternion = d.to_track_quat("-Z", "Y")


# ----------------------------------------------------------------------------- math helpers
def Rz(a):
    return Matrix.Rotation(a, 4, "Z")


def Rx(a):
    return Matrix.Rotation(a, 4, "X")


def Ry(a):
    return Matrix.Rotation(a, 4, "Y")


def T(v):
    return Matrix.Translation(Vector(v))


def Sc(v):
    if isinstance(v, (int, float)):
        v = (v, v, v)
    return Matrix.Diagonal(Vector((v[0], v[1], v[2], 1.0)))


def align_z(v):
    return Vector((0, 0, 1)).rotation_difference(Vector(v).normalized()).to_matrix().to_4x4()


# ----------------------------------------------------------------------------- mesh helpers
MESH = {}


def finish_mesh(name, verts, faces, smooth=True, sharp=38.0):
    bm = bmesh.new()
    bv = [bm.verts.new(v) for v in verts]
    for f in faces:
        try:
            bm.faces.new([bv[i] for i in f])
        except ValueError:
            pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
        try:
            me.set_sharp_from_angle(angle=math.radians(sharp))
        except Exception:
            pass
    me.materials.append(MAT["paint"])
    return me


def bm_to_mesh(name, bm, smooth=True, sharp=38.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
        try:
            me.set_sharp_from_angle(angle=math.radians(sharp))
        except Exception:
            pass
    me.materials.append(MAT["paint"])
    return me


def lathe(profile, seg=24, closed=False, a0=0.0, a1=2 * math.pi, caps=False):
    full = abs((a1 - a0) - 2 * math.pi) < 1e-6
    n = len(profile)
    steps = seg if full else seg + 1
    verts = []
    for i in range(steps):
        a = a0 + (a1 - a0) * i / seg
        ca, sa = math.cos(a), math.sin(a)
        for (r, z) in profile:
            verts.append((r * sa, r * ca, z))
    faces = []
    m = n if closed else n - 1
    for i in range(seg):
        i0 = i * n
        i1 = ((i + 1) % steps) * n
        for j in range(m):
            j1 = (j + 1) % n
            faces.append((i0 + j, i0 + j1, i1 + j1, i1 + j))
    if caps and not full and closed:
        faces.append(tuple(range(0, n)))
        faces.append(tuple(reversed(range(seg * n, seg * n + n))))
    return verts, faces


def catmull(pts, sub=4):
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n - 1)]
        for k in range(sub):
            t = k / sub
            t2, t3 = t * t, t * t * t
            v = []
            for c in (0, 1):
                v.append(0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2
                                + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3))
            out.append((max(v[0], 0.0), v[1]))
    out.append(pts[-1])
    return out


def m_lathe(key, profile, seg=24, closed=False, smooth=True, sharp=38.0, a0=0.0, a1=2 * math.pi, caps=False):
    if key not in MESH:
        v, f = lathe(profile, seg, closed, a0, a1, caps)
        MESH[key] = finish_mesh(key, v, f, smooth, sharp)
    return MESH[key]


def m_sphere(seg=24, rings=12):
    key = "sph%d_%d" % (seg, rings)
    if key not in MESH:
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
        MESH[key] = bm_to_mesh(key, bm, True, 180.0)
    return MESH[key]


def m_cyl(r1=1.0, r2=1.0, depth=1.0, seg=24, sharp=38.0):
    key = "cyl_%.3f_%.3f_%.3f_%d" % (r1, r2, depth, seg)
    if key not in MESH:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=depth,
                              matrix=T((0, 0, depth / 2)))
        MESH[key] = bm_to_mesh(key, bm, True, sharp)
    return MESH[key]


def m_box(sx, sy, sz, bevel=0.0, segs=3):
    key = "box_%.3f_%.3f_%.3f_%.3f" % (sx, sy, sz, bevel)
    if key not in MESH:
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0, matrix=Sc((sx, sy, sz)))
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, 0.49 * min(sx, sy, sz)), offset_type="OFFSET",
                            segments=segs, profile=0.5, affect="EDGES", clamp_overlap=True)
        MESH[key] = bm_to_mesh(key, bm, True, 30.0)
    return MESH[key]


def m_capsule(ratio, seg=14, hemi=5):
    """Radius 1 capsule along +Z, sphere centres at z=0 and z=ratio."""
    ratio = round(ratio * 4) / 4.0
    key = "cap_%.2f" % ratio
    if key not in MESH:
        prof = []
        for k in range(hemi + 1):
            t = -math.pi / 2 + (math.pi / 2) * k / hemi
            prof.append((math.cos(t), math.sin(t)))
        for k in range(hemi + 1):
            t = (math.pi / 2) * k / hemi
            prof.append((math.cos(t), ratio + math.sin(t)))
        v, f = lathe(prof, seg)
        MESH[key] = finish_mesh(key, v, f, True, 180.0)
    return MESH[key]


def m_torus(R, r, seg=28, rseg=10, a0=0.0, a1=2 * math.pi):
    key = "tor_%.3f_%.3f_%.2f_%.2f" % (R, r, a0, a1)
    if key not in MESH:
        prof = [(R + r * math.cos(2 * math.pi * k / rseg), r * math.sin(2 * math.pi * k / rseg)) for k in range(rseg)]
        v, f = lathe(prof, seg, True, a0, a1, caps=True)
        MESH[key] = finish_mesh(key, v, f, True, 180.0)
    return MESH[key]


def m_prism(key, poly, y0, y1, smooth=True):
    """Extrude an (x,z) polygon along Y from y0 to y1."""
    if key not in MESH:
        n = len(poly)
        verts = [(x, y0, z) for (x, z) in poly] + [(x, y1, z) for (x, z) in poly]
        faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
        MESH[key] = finish_mesh(key, verts, faces, smooth, 30.0)
    return MESH[key]


def arch_poly(w, h, n=18):
    """Door outline in (x, z): rectangle of height h with a semicircle on top."""
    pts = [(-w / 2, 0.0), (w / 2, 0.0)]
    for k in range(n + 1):
        a = math.pi * k / n
        pts.append((w / 2 * math.cos(a), h + w / 2 * math.sin(a)))
    return pts


OBJ_COUNT = [0]


def add(name, me, M, color, mat="paint", pid=0, bevel=None, wn=False, solid=None):
    ob = bpy.data.objects.new(name, me)
    COLL.objects.link(ob)
    ob.matrix_world = M
    ob.color = color if len(color) == 4 else (color[0], color[1], color[2], 1.0)
    ob.pass_index = pid
    m = MAT[mat] if isinstance(mat, str) else mat
    if m is not MAT["paint"]:
        ob.material_slots[0].link = "OBJECT"
        ob.material_slots[0].material = m
    if solid:
        md = ob.modifiers.new("solid", "SOLIDIFY")
        md.thickness = solid
        md.offset = 0.0
    if bevel:
        md = ob.modifiers.new("bevel", "BEVEL")
        md.width = bevel
        md.segments = 3
        md.limit_method = "ANGLE"
        md.angle_limit = math.radians(35)
        md.use_clamp_overlap = True
    if bevel or wn:
        md = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
        md.keep_sharp = True
        md.weight = 60
    OBJ_COUNT[0] += 1
    return ob


# ----------------------------------------------------------------------------- camera
cam = bpy.data.cameras.new("Cam")
cam_o = bpy.data.objects.new("Cam", cam)
COLL.objects.link(cam_o)
scene.camera = cam_o


def setup_camera():
    cam.sensor_fit = "HORIZONTAL"
    cam.sensor_width = 36.0
    cam.lens = 200.0
    cam.clip_start = 2.0
    cam.clip_end = 600.0
    pos = CAM_TARGET + Vector((0.0, -math.cos(CAM_ELEV) * CAM_DIST, math.sin(CAM_ELEV) * CAM_DIST))
    cam_o.location = pos
    cam_o.rotation_mode = "QUATERNION"
    cam_o.rotation_quaternion = (CAM_TARGET - pos).to_track_quat("-Z", "Y")
    bpy.context.view_layer.update()
    a = W / H
    env = []
    for r in range(NR):
        rp = R0 + r * D + SEAT_BACK
        for sgn in (-1, 1):
            env.append(Vector((sgn * (rp * math.sin(PHI_MAX) + 0.30), rp * math.cos(PHI_MAX), Z1 + r * RISE + 0.5)))
    u = [world_to_camera_view(scene, cam_o, p).x - 0.5 for p in env]
    k = (0.5 - FRAME_MARGIN_X) / max(abs(x) for x in u)
    cam.lens *= k
    bpy.context.view_layer.update()
    v = world_to_camera_view(scene, cam_o, Vector((0.0, R_BACK + WALL_T * 0.5, Z_TOP + 0.2))).y
    cam.shift_y = (v - RIM_TOP_V) / a
    bpy.context.view_layer.update()
    v2 = world_to_camera_view(scene, cam_o, Vector((0.0, R_BACK + WALL_T * 0.5, Z_TOP + 0.2))).y
    if abs(v2 - RIM_TOP_V) > 0.01:      # shift sign safety
        cam.shift_y = -cam.shift_y
        bpy.context.view_layer.update()
    log("camera lens %.1f shift_y %.4f" % (cam.lens, cam.shift_y))


def px(p):
    c = world_to_camera_view(scene, cam_o, Vector(p))
    return (c.x * W, (1.0 - c.y) * H, c.z)


def ray_point(u, v, y_world):
    """World point on the camera ray through window (u, v from bottom) where it crosses plane Y = y_world."""
    tr, br, bl, tl = [cam_o.matrix_world @ c for c in cam.view_frame(scene=scene)]
    p = bl + (br - bl) * u + (tl - bl) * v
    o = cam_o.matrix_world.translation
    d = (p - o).normalized()
    t = (y_world - o.y) / d.y
    return o + d * t


# ----------------------------------------------------------------------------- stadium
# Paint for the bowl. Inside a concave coral bowl the bounced light is red, so brand coral paint renders
# deeper and redder than the swatch. This lighter mix is what makes the sunlit risers land on #FF5B4A.
C_CORAL = mixc(PAL["coral"], PAL["white"], 0.035)
C_CORAL_DEEP = mixc(C_CORAL, PAL["crimson"], 0.28)
C_TREAD = mixc(C_CORAL, PAL["white"], 0.4)
C_WHITE = PAL["well"]
C_STAIR = mixc(PAL["well"], C_CORAL, 0.14)       # the centre stair is the largest white shape: a blush keeps eyes on the people
C_GOLD = PAL["gold"]
PANEL_COLS = ["violet", "gold", "mint", "pink", "ocean", "lime", "cyan", "desert"]


def build_stadium():
    seg = 90
    prof = [(R0, -0.3)]
    for r in range(NR):
        zr = Z1 + r * RISE
        rf = R0 + r * D
        prof.append((rf, zr))
        prof.append((rf + D, zr))
    prof += [(R_BACK, Z_TOP), (R_BACK + WALL_T, Z_TOP), (R_BACK + WALL_T, -0.3)]
    v, f = lathe(prof, seg, True, -PHI_E, PHI_E, caps=True)
    add("tiers", finish_mesh("tiers", v, f, True, 30.0), Matrix.Identity(4), C_CORAL, "paint", bevel=0.075)
    for r in range(NR):
        zr = Z1 + r * RISE
        rf = R0 + r * D
        # warm light carpet on each ledge
        p = [(rf + 0.2, zr - 0.02), (rf + D - 0.05, zr - 0.02), (rf + D - 0.05, zr + 0.022), (rf + 0.2, zr + 0.022)]
        v, f = lathe(p, seg, True, -PHI_E + 0.004, PHI_E - 0.004, caps=True)
        add("tread%d" % r, finish_mesh("tread%d" % r, v, f, True, 30.0), Matrix.Identity(4), C_TREAD, "matte", bevel=0.012)
        # white rounded nosing along the ledge edge
        p = [(rf - 0.045, zr - 0.13), (rf + 0.2, zr - 0.13), (rf + 0.2, zr + 0.035), (rf - 0.045, zr + 0.035)]
        v, f = lathe(p, seg, True, -PHI_E + 0.002, PHI_E - 0.002, caps=True)
        add("nose%d" % r, finish_mesh("nose%d" % r, v, f, True, 30.0), Matrix.Identity(4), C_WHITE, "paint", bevel=0.04)
    # coping on the back wall + thin gold bead
    p = [(R_BACK - 0.1, Z_TOP - 0.02), (R_BACK + WALL_T + 0.1, Z_TOP - 0.02), (R_BACK + WALL_T + 0.1, Z_TOP + 0.2),
         (R_BACK - 0.1, Z_TOP + 0.2)]
    v, f = lathe(p, seg, True, -PHI_E - 0.006, PHI_E + 0.006, caps=True)
    add("coping", finish_mesh("coping", v, f, True, 30.0), Matrix.Identity(4), C_WHITE, "paint", bevel=0.06)
    p = [(R_BACK - 0.07, Z_TOP - 0.2), (R_BACK + 0.0, Z_TOP - 0.2), (R_BACK + 0.0, Z_TOP - 0.08), (R_BACK - 0.07, Z_TOP - 0.08)]
    v, f = lathe(p, seg, True, -PHI_E, PHI_E, caps=True)
    add("bead", finish_mesh("bead", v, f, True, 30.0), Matrix.Identity(4), C_GOLD, "gold", bevel=0.025)
    # pitch wall colour tiles
    n_half = 7
    for sgn in (-1, 1):
        a_start = (AISLE_W * 0.5 + 0.28) / R0
        a_end = PHI_E - 0.05
        for i in range(n_half):
            a = a_start + (a_end - a_start) * (i + 0.5) / n_half
            wdt = (a_end - a_start) / n_half * R0 - 0.14
            col = PAL[PANEL_COLS[(i + (0 if sgn > 0 else 3)) % len(PANEL_COLS)]]
            M = Rz(-sgn * a) @ T((0, R0 - 0.045, 0.36))
            add("tile", m_box(wdt, 0.1, 0.5, 0.03), M, col, "paint", wn=True)
    build_center_stair()
    for sgn in (-1, 1):
        build_wing(sgn)


def build_center_stair():
    w = AISLE_W * 0.86
    steps = 4
    for r in range(NR):
        zr = Z1 + r * RISE
        rf = R0 + r * D
        for k in range(1, steps):
            y0 = rf + k * D / steps
            y1 = rf + D + 0.03
            h = k * RISE / steps
            add("stair", m_box(w, y1 - y0, h, 0.03), T((0, (y0 + y1) / 2, zr + h / 2)), C_STAIR, "paint", wn=True)
            add("stairlip", m_box(w + 0.05, 0.07, 0.07, 0.02), T((0, y0 + 0.01, zr + h - 0.01)), C_GOLD, "gold", wn=True)
        add("stairlip", m_box(w + 0.05, 0.07, 0.07, 0.02), T((0, rf - 0.03, zr + 0.02)), C_GOLD, "gold", wn=True)
        # white runner on the ledge inside the aisle
        add("runner", m_box(w, D * 0.3, 0.05, 0.015), T((0, rf + D * 0.11, zr + 0.012)), C_STAIR, "paint", wn=True)
    for k in range(1, steps):
        run = 0.26
        y0 = R0 - (steps - k) * run
        y1 = R0 + 0.02
        h = k * Z1 / steps
        add("stair0", m_box(w, y1 - y0, h, 0.03), T((0, (y0 + y1) / 2, h / 2)), C_STAIR, "paint", wn=True)
        add("stairlip", m_box(w + 0.05, 0.07, 0.07, 0.02), T((0, y0 + 0.01, h - 0.01)), C_GOLD, "gold", wn=True)
    # arched portal at the top of the stair
    yb = R_BACK - 0.02
    zc = Z_LAST
    add("portal_frame", m_prism("arch_pf", arch_poly(1.0, 1.02), -0.07, 0.07), T((0, yb, zc)), C_WHITE, "paint", bevel=0.025)
    add("portal_dark", m_prism("arch_pd", arch_poly(0.72, 1.0), -0.095, 0.05), T((0, yb, zc)), PAL["ink"], "ink")
    # crest: gold sun disc on the rim above the portal
    add("crest", m_cyl(0.42, 0.42, 0.14, 40), T((0, R_BACK + WALL_T * 0.5 + 0.07, Z_TOP + 0.62)) @ Rx(math.pi / 2), C_GOLD, "gold",
        bevel=0.04)
    add("crest_in", m_cyl(0.27, 0.27, 0.05, 40), T((0, R_BACK + WALL_T * 0.5 - 0.085, Z_TOP + 0.62)) @ Rx(math.pi / 2), C_CORAL,
        "paint", bevel=0.015)
    for k in range(12):
        a = 2 * math.pi * k / 12
        add("ray", m_box(0.09, 0.1, 0.2, 0.025), T((0.58 * math.sin(a), R_BACK + WALL_T * 0.5, Z_TOP + 0.62 + 0.58 * math.cos(a)))
            @ Ry(a), C_GOLD, "gold", wn=True)
    add("crest_post", m_box(0.16, 0.16, 0.35, 0.03), T((0, R_BACK + WALL_T * 0.5, Z_TOP + 0.27)), C_WHITE, "paint", wn=True)


def wing_frame(sgn):
    """Local X = radial outward, local Y = toward decreasing signed azimuth. Outward of the stands is -sgn in Y."""
    return Rz(math.pi / 2 - sgn * PHI_E)


def build_wing(sgn):
    Mw = wing_frame(sgn)
    out = -sgn
    par = 0.42
    poly = [(R0 - 0.3, -0.3)]
    for r in range(NR):
        zr = Z1 + r * RISE + par
        rf = R0 + r * D - 0.3
        poly.append((rf, zr))
        poly.append((rf + D, zr))
    poly += [(R_BACK - 0.3, Z_TOP + 0.26), (R_BACK + WALL_T + 0.32, Z_TOP + 0.26), (R_BACK + WALL_T + 0.32, -0.3)]
    y0, y1 = (-0.06, WING_T) if out > 0 else (-WING_T, 0.06)
    add("wing", m_prism("wing%d" % sgn, poly, y0, y1), Mw, C_CORAL, "paint", bevel=0.085)
    yc = out * WING_T * 0.5
    for r in range(NR):
        zr = Z1 + r * RISE + par
        rf = R0 + r * D - 0.3
        add("wingcap", m_box(D + 0.16, WING_T + 0.2, 0.16, 0.05), Mw @ T((rf + D / 2 - 0.02, yc, zr + 0.07)), C_WHITE, "paint", wn=True)
    add("wingcap", m_box(WALL_T + 0.8, WING_T + 0.2, 0.18, 0.05), Mw @ T((R_BACK + 0.01 + WALL_T / 2, yc, Z_TOP + 0.33)), C_WHITE,
        "paint", wn=True)
    yf = out * (WING_T + 0.012)
    # arched doorway at pitch level
    dx = R0 + 1.25
    add("door_fr", m_prism("arch_df", arch_poly(1.2, 1.3), -0.06, 0.06), Mw @ T((dx, yf, -0.02)), C_WHITE, "paint", bevel=0.03)
    add("door_in", m_prism("arch_dd", arch_poly(0.88, 1.3), -0.03, 0.03), Mw @ T((dx, yf + out * 0.055, -0.02)), PAL["ink"], "ink")
    # portholes climbing with the steps
    for i, (rx, rz, rr) in enumerate([(R0 + 2.75, 2.7, 0.42), (R0 + 3.7, 4.6, 0.42), (R0 + 4.65, 6.5, 0.42), (R0 + 4.95, 2.4, 0.5)]):
        add("port_ring", m_torus(rr, 0.085), Mw @ T((rx, yf, rz)) @ Rx(math.pi / 2), C_WHITE, "paint")
        add("port_glass", m_cyl(rr, rr, 0.06, 36), Mw @ T((rx, yf - 0.03 + out * 0.0, rz)) @ Rx(-math.pi / 2),
            PAL[["ocean", "violet", "cyan", "ocean"][i]], "toy")
    # striped awning over the door
    for k in range(5):
        col = PAL["white"] if k % 2 else PAL["gold"]
        add("awning", m_box(0.27, 0.5, 0.07, 0.02), Mw @ T((dx - 0.56 + k * 0.28, yf + out * 0.2, 2.42)) @ Rx(-out * 0.42), col, "paint",
            wn=True)
    # round bushes at the foot
    for (bx, by, br) in [(R0 + 0.15, 0.55, 0.42), (R0 + 2.5, 0.5, 0.36), (R0 + 3.05, 0.62, 0.5), (R0 + 5.6, 0.55, 0.46)]:
        add("bush", m_sphere(), Mw @ T((bx, out * (WING_T + by), br * 0.72)) @ Sc((br, br, br * 0.86)),
            mixc(PAL["mint"], PAL["lime"], rng.uniform(0.15, 0.7)), "cloth")


def build_flags():
    cols = ["violet", "gold", "mint", "pink", "ocean", "lime", "cyan", "white", "desert"]
    n = 10
    for i in range(n):
        a = -math.radians(58) + math.radians(116) * i / (n - 1)
        if abs(a) < 0.09:
            continue
        base = Vector((math.sin(a) * (R_BACK + WALL_T * 0.5), math.cos(a) * (R_BACK + WALL_T * 0.5), Z_TOP + 0.18))
        hgt = 1.15
        add("pole", m_cyl(0.04, 0.032, hgt, 12), T(base), C_WHITE, "paint")
        add("finial", m_sphere(16, 8), T(base + Vector((0, 0, hgt + 0.05))) @ Sc(0.075), C_GOLD, "gold")
        ln, hh, ns = 0.82, 0.24, 9
        ph = rng.uniform(0, 6.28)
        verts, faces = [], []
        for k in range(ns + 1):
            x = ln * k / ns
            h2 = hh * (1 - k / ns)
            y = 0.075 * math.sin(6.5 * x + ph) * (k / ns) ** 0.7
            verts += [(x, y, -hh + h2), (x, y, -hh - h2)]
        for k in range(ns):
            faces.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
        me = finish_mesh("flag%d" % i, verts, faces, True, 180.0)
        add("flag", me, T(base + Vector((0.03, 0, hgt - 0.03))) @ Rz(rng.uniform(-0.25, 0.1)) @ Ry(rng.uniform(-0.08, 0.16)),
            PAL[cols[i % len(cols)]], "cloth", solid=0.022)


def build_floodlight(a, top_y_px, scale=1.0, back=0.62):
    """Tower behind the rim at azimuth a; its height is solved so the lamp head tops out at top_y_px on screen."""
    rad = R_BACK + WALL_T + back
    base = Vector((math.sin(a) * rad, math.cos(a) * rad, -0.3))
    lo, hi = Z_TOP + 0.5, Z_TOP + 12.0
    for _ in range(40):
        mid = 0.5 * (lo + hi)
        if px((base.x, base.y, mid + 0.78 * scale))[1] > top_y_px:
            lo = mid
        else:
            hi = mid
    top_z = 0.5 * (lo + hi)
    hgt = top_z + 0.3
    add("fl_pole", m_cyl(0.27 * scale, 0.17 * scale, hgt, 20), T(base), C_WHITE, "paint", bevel=0.02)
    for zz in (Z_TOP + 0.5, top_z - 1.0 * scale):
        add("fl_ring", m_torus(0.26 * scale, 0.06 * scale), T(base + Vector((0, 0, zz + 0.3))), C_GOLD, "gold")
    Mh = T(base + Vector((0, 0, hgt))) @ Rz(-a) @ Rx(math.radians(-20))
    pw, ph_, pt = 2.0 * scale, 1.25 * scale, 0.26 * scale
    add("fl_head", m_box(pw, pt, ph_, 0.07 * scale), Mh, PAL["ink"], "paint", wn=True)
    add("fl_rim", m_box(pw + 0.14 * scale, pt * 0.55, ph_ + 0.14 * scale, 0.06 * scale), Mh @ T((0, 0.05 * scale, 0)), C_GOLD, "gold", wn=True)
    add("fl_neck", m_box(0.3 * scale, 0.5 * scale, 0.3 * scale, 0.05 * scale), Mh @ T((0, 0.25 * scale, -0.1 * scale)), C_WHITE, "paint", wn=True)
    cols, rows = 4, 3
    for i in range(cols):
        for j in range(rows):
            lx = (i - (cols - 1) / 2) * pw * 0.225
            lz = (j - (rows - 1) / 2) * ph_ * 0.29
            add("fl_bezel", m_cyl(0.2 * scale, 0.2 * scale, 0.06 * scale, 20), Mh @ T((lx, -pt / 2 - 0.02 * scale, lz)) @ Rx(math.pi / 2),
                C_WHITE, "paint", bevel=0.012 * scale)
            add("fl_lamp", m_sphere(16, 8), Mh @ T((lx, -pt / 2 - 0.05 * scale, lz)) @ Sc((0.155 * scale, 0.06 * scale, 0.155 * scale)),
                PAL["white"], "lamp")


def build_ground():
    add("pitch", m_cyl(R0 - 0.02, R0 - 0.02, 0.3, 96), T((0, 0, -0.3)), PAL["mint"], "pitch")
    add("plaza", m_cyl(20.0, 20.0, 0.3, 96), T((0, 0, -0.34)), mixc(PAL["desert"], PAL["white"], 0.62), "matte")
    # white boundary ring and stage
    p = [(R0 - 0.86, 0.0), (R0 - 0.74, 0.0), (R0 - 0.74, 0.014), (R0 - 0.86, 0.014)]
    v, f = lathe(p, 96, True)
    add("line", finish_mesh("line", v, f, True, 30.0), Matrix.Identity(4), PAL["white"], "matte")
    sy = STAGE_Y
    add("stage", m_cyl(1.45, 1.45, 0.22, 64), T((0, sy, 0.0)), C_WHITE, "paint", bevel=0.05)
    add("stage_lip", m_torus(1.45, 0.06, 64), T((0, sy, 0.2)), C_GOLD, "gold")
    add("stage_top", m_cyl(1.12, 1.12, 0.03, 64), T((0, sy, 0.22)), C_CORAL, "paint", bevel=0.012)
    # five point star inlay
    pts = []
    for k in range(10):
        a = math.pi / 5 * k
        rr = 0.78 if k % 2 == 0 else 0.33
        pts.append((rr * math.sin(a), rr * math.cos(a)))
    verts = [(x, y, 0.0) for x, y in pts] + [(x, y, 0.035) for x, y in pts]
    faces = [tuple(reversed(range(10))), tuple(range(10, 20))]
    for i in range(10):
        j = (i + 1) % 10
        faces.append((i, j, 10 + j, 10 + i))
    add("star", finish_mesh("star", verts, faces, True, 30.0), T((0, sy, 0.25)), C_GOLD, "gold", bevel=0.012)
    # microphone
    add("mic_base", m_cyl(0.2, 0.16, 0.05, 24), T((0, sy, 0.28)), PAL["ink"], "paint")
    add("mic_stand", m_cyl(0.028, 0.028, 0.95, 10), T((0, sy, 0.3)), PAL["ink"], "paint")
    add("mic_head", m_sphere(16, 8), T((0, sy - 0.03, 1.3)) @ Rx(0.35) @ Sc((0.1, 0.1, 0.14)), PAL["well"], "gold")
    add("mic_grip", m_cyl(0.05, 0.045, 0.2, 12), T((0, sy + 0.02, 1.08)) @ Rx(0.35), PAL["ink"], "paint")


def build_clouds():
    specs = [  # u, v (window, v from bottom), depth plane Y, size
        (0.055, 0.80, 26.0, 1.2), (0.335, 0.955, 30.0, 0.85), (0.655, 0.93, 31.0, 1.0), (0.95, 0.775, 24.0, 1.25),
        (0.012, 0.62, 22.0, 0.8), (0.99, 0.585, 21.0, 0.75)]
    for ci, (u, v, yw, size) in enumerate(specs):
        c = ray_point(u, v, yw)
        blobs = [(-1.15, 0.0, 0.62), (-0.45, 0.28, 0.9), (0.35, 0.42, 1.0), (1.05, 0.12, 0.74), (1.65, -0.02, 0.5), (0.0, -0.1, 0.8),
                 (0.75, -0.08, 0.7)]
        for bi, (bx, bz, br) in enumerate(blobs):
            jit = 0.9 + 0.2 * rng.random()
            add("cloud", m_sphere(32, 16), T(c + Vector((bx * size, rng.uniform(-0.3, 0.3) * size, bz * size)))
                @ Sc((br * size * jit, br * size * 0.9, br * size * 0.82 * jit)), (0.97, 0.98, 1.0, 1.0), "cloud")


def build_confetti(n=330):
    cols = ["violet", "gold", "mint", "pink", "ocean", "lime", "cyan", "white", "desert", "crimson", "gold", "white"]
    verts, faces, fcols = [], [], []
    for i in range(n):
        u = rng.random()
        v = 1.0 - (rng.random() ** 1.55) * 0.92          # denser toward the top
        yw = rng.uniform(-6.0, 14.0)
        c = ray_point(u, v, yw)
        if c.z < 0.6:
            continue
        sz = rng.uniform(0.055, 0.105)
        asp = rng.uniform(0.45, 0.8)
        M = T(c) @ Rz(rng.uniform(0, 6.28)) @ Rx(rng.uniform(0, 6.28)) @ Ry(rng.uniform(0, 6.28))
        curl = rng.uniform(-0.6, 0.6)
        k0 = len(verts)
        for sx in (-1.0, 0.0, 1.0):
            for sy in (-1.0, 1.0):
                p = Vector((sx * sz, sy * sz * asp, curl * sz * (sx * sx)))
                verts.append(tuple(M @ p))
        faces.append((k0, k0 + 1, k0 + 3, k0 + 2))
        faces.append((k0 + 2, k0 + 3, k0 + 5, k0 + 4))
        col = PAL[rng.choice(cols)]
        fcols += [col, col]
    me = bpy.data.meshes.new("confetti")
    me.from_pydata(verts, [], faces)
    me.update()
    me.shade_smooth()
    ca = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
    li = 0
    for fi, poly in enumerate(me.polygons):
        for _ in range(poly.loop_total):
            ca.data[li].color = fcols[fi]
            li += 1
    me.materials.append(MAT["confetti"])
    ob = bpy.data.objects.new("confetti", me)
    COLL.objects.link(ob)
    md = ob.modifiers.new("solid", "SOLIDIFY")
    md.thickness = 0.012
    md.offset = 0.0
    return ob


# ----------------------------------------------------------------------------- people
STYLES = [("short", 12), ("buzz", 5), ("bob", 9), ("long", 9), ("bun", 6), ("buns2", 3), ("ponytail", 6), ("afro", 6),
          ("curly", 6), ("mohawk", 2), ("bald", 4), ("pigtails", 3), ("cap", 8), ("beanie", 5), ("sunhat", 4),
          ("hijab", 5), ("turban", 3), ("party", 2), ("headphones", 2), ("bucket", 3), ("bow", 2), ("headband", 2)]
CLOTHES = [("violet", 10), ("mint", 9), ("ocean", 10), ("cyan", 9), ("lime", 8), ("gold", 9), ("white", 9), ("ink", 6),
           ("pink", 7), ("desert", 4), ("crimson", 4)]
PANTS = [hexc(h) for h in ("#101A2B", "#1369C4", "#EEF3FA", "#3E6FB5", "#8A93A6", "#2B3550", "#17B890", "#6C4DF6", "#F28C28",
                           "#C81E3A", "#5B4636", "#D9C7A8")]
SHOES = [hexc(h) for h in ("#FFFFFF", "#101A2B", "#FFC21A", "#FF4F9A", "#EEF3FA", "#00A6C7", "#C81E3A", "#2B3550")]


def wchoice(r, items):
    tot = sum(w for _, w in items)
    x = r.uniform(0, tot)
    for it, w in items:
        x -= w
        if x <= 0:
            return it
    return items[-1][0]


TORSO_PROF = catmull([(0.0, 0.0), (0.2, 0.0), (0.262, 0.035), (0.275, 0.12), (0.266, 0.27), (0.238, 0.4), (0.19, 0.5),
                      (0.11, 0.565), (0.0, 0.578)], 4)
HAT_BUCKET = [(0.0, 0.18), (0.155, 0.18), (0.2, 0.03), (0.31, -0.045), (0.305, -0.075), (0.19, -0.005), (0.0, -0.005)]
HAT_SUN = [(0.0, 0.165), (0.15, 0.165), (0.19, 0.02), (0.345, 0.0), (0.345, -0.032), (0.18, -0.02), (0.0, -0.02)]
HAT_TOP = [(0.0, 0.36), (0.165, 0.36), (0.155, 0.03), (0.29, 0.02), (0.29, -0.012), (0.0, -0.012)]
HAT_CONE = [(0.0, 0.36), (0.02, 0.34), (0.135, 0.0), (0.0, 0.0)]
CROWN = [(0.15, 0.0), (0.185, 0.0), (0.21, 0.13), (0.175, 0.13)]

PEOPLE = []     # dicts with objects + anchors


REST_POSES = [("knee", 58), ("ledge", 22), ("lap", 20)]     # where a hand that is not raised rests
# People whose raised hand would come within a few pixels of a neighbour keep a plainer pose, so every
# patch stays clear of the next person. 1 = no sideways lean, no hand on the ledge, raised arm closer
# to the head. 2 = raised arm straight up as well. pack_crowd.py stops with the ids to add here if two
# people ever get too close.
CALM = {35: 2, 58: 1, 66: 1, 71: 1, 73: 1}


def plan_people(seats):
    """Decide everybody's look up front so variety is controlled and reproducible."""
    r = random.Random(ARGS.seed * 131 + 5)
    n = len(seats)
    specs = []
    special = {}
    picks = r.sample(range(n), 3)
    special[picks[0]] = "crown"
    special[picks[1]] = "tophat"
    special[picks[2]] = "cowboy"
    kids = set(r.sample([i for i in range(n) if i not in special], 11))
    prev_cloth = None
    for i in range(n):
        s = {}
        s["skin"] = r.randrange(len(SKINS))
        s["kid"] = i in kids
        s["g"] = r.uniform(0.74, 0.8) if s["kid"] else r.uniform(0.94, 1.04)
        s["wide"] = r.uniform(0.9, 1.07)
        s["style"] = special.get(i) or wchoice(r, STYLES)
        dark = s["skin"] >= 4
        hair_pool = [("black", 10), ("dark", 8), ("brown", 3 if dark else 8), ("chestnut", 1 if dark else 6),
                     ("honey", 1 if dark else 5), ("blond", 1 if dark else 5), ("red", 1 if dark else 4), ("gray", 4),
                     ("white", 2), ("pink", 1.2), ("cyan", 1.0), ("violet", 1.0)]
        s["hair"] = wchoice(r, hair_pool)
        c = wchoice(r, CLOTHES)
        while c == prev_cloth:
            c = wchoice(r, CLOTHES)
        prev_cloth = c
        s["shirt"] = c
        acc = wchoice(r, CLOTHES)
        while acc == c:
            acc = wchoice(r, CLOTHES)
        s["accent"] = acc
        s["pants"] = r.randrange(len(PANTS))
        s["shoes"] = r.randrange(len(SHOES))
        s["legs"] = wchoice(r, [("long", 55), ("shorts", 28), ("dress", 17)])
        s["sleeve"] = wchoice(r, [("long", 55), ("short", 35), ("none", 10)])
        s["glasses"] = r.random() < 0.11
        s["beard"] = (not s["kid"]) and s["style"] in ("short", "buzz", "bald", "turban", "cap", "beanie", "mohawk", "tophat") \
            and r.random() < 0.3
        s["scarf"] = r.random() < 0.13
        s["yaw"] = r.uniform(-0.14, 0.14)
        s["head_yaw"] = r.uniform(-0.3, 0.3)
        s["head_pitch"] = r.uniform(-0.12, 0.1)
        s["head_roll"] = r.uniform(-0.1, 0.1)
        s["swing"] = (r.uniform(-0.09, 0.07), r.uniform(-0.09, 0.07))
        s["cross"] = r.random() < 0.14
        s["tilt"] = r.uniform(-0.02, 0.02)
        s["fwd"] = r.uniform(0.0, 0.06)
        s["seed"] = r.randrange(1 << 30)
        # Pose and face variety has its own generator, so the cast decided above never reshuffles.
        v = random.Random(s["seed"] * 7 + 11)
        look = wchoice(v, [("front", 40), ("side", 30), ("up", 12), ("down", 10), ("away", 8)])
        if look == "side":            # chatting with a neighbour
            s["head_yaw"] = v.choice((-1, 1)) * v.uniform(0.42, 0.7)
        elif look == "away":
            s["head_yaw"] = v.choice((-1, 1)) * v.uniform(0.72, 0.92)
        elif look == "up":            # watching the confetti
            s["head_pitch"] = -v.uniform(0.2, 0.34)
        elif look == "down":          # watching the stage
            s["head_pitch"] = v.uniform(0.16, 0.28)
        s["head_roll_away"] = v.uniform(-0.05, 0.2)     # head tilt, mostly away from the arm that goes up
        s["lean_roll"] = v.uniform(-0.075, 0.075)
        s["lean_pitch"] = v.uniform(-0.05, 0.11)
        s["rest"] = (wchoice(v, REST_POSES), wchoice(v, REST_POSES))
        s["eyes"] = wchoice(v, [("dot", 58), ("big", 22), ("happy", 20)])
        s["mouth"] = wchoice(v, [("smile", 46), ("grin", 30), ("o", 9), ("smirk", 15)])
        s["cheeks"] = v.random() < 0.4
        s["raise_out"] = v.uniform(0.05, 0.11)          # how far the raised arm angles away from the head
        s["raise_h"] = v.uniform(-0.05, 0.03)
        s["raise_bend"] = v.uniform(-0.015, 0.04)
        specs.append(s)
    return specs


def build_person(pid, seat, s, raise_side):
    """pid 1..100. seat = dict(row, side, phi, edge(Vector)). Person faces local -Y (toward the arena centre)."""
    r = random.Random(s["seed"])
    g = s["g"]
    M = T(seat["edge"]) @ Rz(-seat["sphi"]) @ Rz(s["yaw"]) @ Sc(g)
    skin = SKINS[s["skin"]]
    shirt = PAL[s["shirt"]]
    accent = PAL[s["accent"]]
    pants = PANTS[s["pants"]] if s["legs"] != "dress" else shirt
    shoe = SHOES[s["shoes"]]
    hair = HAIRS[s["hair"]]
    wd = s["wide"]
    info = dict(pid=pid, static=[], down=[], up=[])

    def part(me, Ml, col, mat="toy", group="static"):
        ob = add("P%03d" % pid, me, M @ Ml, col, mat, pid=pid)
        info[group].append(ob)
        if group != "static":
            # Parts that move are seen by the camera only. They cast no shadow, bounce no light and show in
            # no reflection, so raising one hand changes that person's own pixels and nothing else.
            ob.visible_shadow = False
            ob.visible_diffuse = False
            ob.visible_glossy = False
        return ob

    def limb(a, b, rad, col, mat="toy", group="static"):
        a, b = Vector(a), Vector(b)
        d = b - a
        return part(m_capsule(d.length / rad), T(a) @ align_z(d) @ Sc(rad), col, mat, group)

    ball = m_sphere()
    by = SEAT_BACK
    st = s["style"]
    # everything above the hips leans a little, each person differently
    calm = CALM.get(pid, 0)
    lean_roll, rests = s["lean_roll"], list(s["rest"])
    out, rh, bend = s["raise_out"], s["raise_h"], s["raise_bend"]
    if calm >= 1:
        out *= 0.35
        rests = ["knee" if q == "ledge" else q for q in rests]
        lean_roll = 0.0
    if calm >= 2:
        out, bend, lean_roll = 0.0, 0.0, -raise_side * 0.03
    pivot = Vector((0, by, 0.12))
    L = T(pivot) @ Ry(lean_roll) @ Rx(s["lean_pitch"]) @ T(-pivot)
    # torso
    part(m_lathe("torso", TORSO_PROF, 22), L @ T((0, by, 0.015)) @ Sc((wd, 0.84, 1.0)), shirt, "toy")
    # legs
    sw = s["swing"]
    for sg, swv in ((-1, sw[0]), (1, sw[1])):
        hip = Vector((sg * 0.118 * wd, by - 0.04, 0.118))
        knee = Vector((sg * 0.135 * wd, -0.045, 0.118))
        cx = -sg * 0.075 if s["cross"] else 0.0
        ank = Vector((sg * 0.135 * wd + cx, -0.085 + swv, -0.295))
        limb(hip, knee, 0.102, pants)
        limb(knee, ank, 0.083, skin if s["legs"] in ("shorts", "dress") else pants, "skin" if s["legs"] in ("shorts", "dress") else "toy")
        part(ball, T(ank + Vector((0, -0.055, -0.058))) @ Sc((0.09, 0.148, 0.072)), shoe)
    if s["legs"] == "dress":
        part(ball, T((0, by - 0.13, 0.115)) @ Sc((0.29 * wd, 0.27, 0.125)), shirt)
    # arms
    sleeve_u = shirt if s["sleeve"] != "none" else skin
    sleeve_f = shirt if s["sleeve"] == "long" else skin
    for sg in (-1, 1):
        sh = L @ Vector((sg * 0.232 * wd, by, 0.43))
        part(ball, T(sh) @ Sc(0.088), sleeve_u)
        dynamic = (sg == raise_side)
        grp = "down" if dynamic else "static"
        rest = rests[0 if sg < 0 else 1]
        if rest == "ledge":       # hand planted on the ledge beside the hip
            el = L @ Vector((sg * (0.315 * wd + 0.01), by + 0.03, 0.25))
            ha = Vector((sg * 0.325 * wd, by - 0.03, 0.04))
        elif rest == "lap":       # hand resting in the lap
            el = L @ Vector((sg * (0.275 * wd + 0.015), by - 0.1, 0.21))
            ha = Vector((sg * 0.055, 0.0, 0.215))
        else:                     # hand on the knee
            el = L @ Vector((sg * (0.285 * wd + 0.015), by - 0.085, 0.215))
            ha = Vector((sg * 0.165 * wd, 0.03, 0.2))
        limb(sh, el, 0.07, sleeve_u, "toy" if s["sleeve"] != "none" else "skin", grp)
        limb(el, ha, 0.064, sleeve_f, "toy" if s["sleeve"] == "long" else "skin", grp)
        part(ball, T(ha + Vector((0, -0.03, 0.012))) @ Sc(0.083), skin, "skin", grp)
        if dynamic:
            ox = sg * s["tilt"]
            brim = 0.03 if st in ("sunhat", "cowboy", "bucket") else 0.0
            # The raised arm angles away from the head so the hand never merges with hair or a hat,
            # and each person reaches a slightly different height.
            el_u = Vector((sg * (0.305 * wd + brim + 0.45 * out + bend) + ox * 0.5, by - 0.03 - s["fwd"] * 0.5, 0.8 + 0.4 * rh))
            wr_u = Vector((sg * (0.325 * wd + brim + out) + ox, by - 0.05 - s["fwd"], 1.13 + rh))
            hand_u = wr_u + Vector((sg * (0.008 + 0.25 * out), -0.012, 0.1))
            tip_u = L @ (hand_u + Vector((0, 0, 0.142)))
            thumb_u = L @ (hand_u + Vector((-sg * 0.092, -0.03, -0.045)))
            el_u, wr_u, hand_u = L @ el_u, L @ wr_u, L @ hand_u
            part(ball, T(thumb_u) @ Sc(0.052), skin, "skin", "up")      # thumb
            limb(sh, el_u, 0.082, sleeve_u, "toy" if s["sleeve"] != "none" else "skin", "up")
            limb(el_u, wr_u, 0.076, sleeve_f, "toy" if s["sleeve"] == "long" else "skin", "up")
            part(ball, T(hand_u) @ Sc((0.118, 0.085, 0.142)), skin, "skin", "up")      # open mitten palm
            info["hand_local"] = hand_u.copy()
            info["hand_tip_local"] = tip_u
    if s["scarf"]:
        part(m_torus(0.15, 0.052, 20, 8), L @ T((0, by - 0.005, 0.535)) @ Sc((1.0, 0.92, 1.0)), accent, "cloth")
    # head
    hk = 1.1 if s["kid"] else 1.0
    hc = Vector((0, by - 0.012, 0.775 + (0.012 if s["kid"] else 0.0)))
    roll = s["head_roll_away"]
    if st in ("sunhat", "cowboy", "bucket", "tophat", "party", "crown"):
        roll = min(max(roll, 0.02), 0.07)            # tall and brimmed hats tip only a little: the neighbour's hand is near
    Mh = L @ T(hc) @ Rz(s["head_yaw"]) @ Rx(s["head_pitch"]) @ Ry(-raise_side * roll) @ Sc(hk)
    info["head_local"] = L @ hc

    def hp(me, loc, scl, col, mat="hair", rot=None):
        Ml = Mh @ T(loc)
        if rot is not None:
            Ml = Ml @ rot
        return part(me, Ml @ Sc(scl), col, mat)

    hp(ball, (0, 0, 0), (0.25, 0.245, 0.245), skin, "skin")
    for sg in (-1, 1):
        if s["eyes"] == "happy":      # closed, smiling eyes: two little arches
            hp(m_torus(0.036, 0.0125, 10, 6, -math.pi / 2, math.pi / 2), (sg * 0.088, -0.236, -0.004), 1.0, PAL["ink"], "toy",
               Rx(math.pi / 2))
        else:
            k = 1.24 if s["eyes"] == "big" else 1.0
            hp(m_sphere(12, 6), (sg * 0.088, -0.232, 0.012), (0.03 * k, 0.022, 0.037 * k), PAL["ink"], "toy")
        if s["cheeks"]:
            hp(ball, (sg * 0.152, -0.187, -0.058), (0.05, 0.018, 0.038), mixc(skin, PAL["pink"], 0.42), "skin")
    # mouth: each has their own while seated, and an open cheer when the hand goes up (hidden under a beard)
    if not s["beard"]:
        mouth_col = hexc("#7A1F2B")
        mk = s["mouth"]
        if mk == "grin":
            part(m_sphere(12, 6), Mh @ T((0, -0.234, -0.086)) @ Sc((0.056, 0.016, 0.023)), mouth_col, "toy", "down")
        elif mk == "o":
            part(m_sphere(12, 6), Mh @ T((0, -0.236, -0.088)) @ Sc((0.022, 0.016, 0.025)), mouth_col, "toy", "down")
        elif mk == "smirk":
            part(m_sphere(12, 6), Mh @ T((0.03, -0.233, -0.082)) @ Ry(0.32) @ Sc((0.036, 0.016, 0.013)), mouth_col, "toy", "down")
        else:
            part(m_sphere(12, 6), Mh @ T((0, -0.236, -0.082)) @ Sc((0.036, 0.016, 0.013)), mouth_col, "toy", "down")
        big = 1.22 if mk == "grin" else 1.0
        part(m_sphere(12, 6), Mh @ T((0, -0.232, -0.09)) @ Sc((0.04 * big, 0.02, 0.034 * big)), mouth_col, "toy", "up")
    if s["glasses"]:
        for sg in (-1, 1):
            hp(m_torus(0.062, 0.014, 16, 6), (sg * 0.088, -0.247, 0.012), 1.0, PAL["ink"], "toy", Rx(math.pi / 2))
        hp(m_box(0.06, 0.02, 0.02, 0.0), (0, -0.252, 0.02), 1.0, PAL["ink"], "toy")
    if s["beard"]:
        hp(ball, (0, -0.115, -0.125), (0.19, 0.125, 0.15), hair)
    short = lambda col=hair: hp(ball, (0, 0.047, 0.052), (0.262, 0.262, 0.252), col)
    if st == "short":
        short()
    elif st == "buzz":
        hp(ball, (0, 0.03, 0.036), (0.256, 0.256, 0.25), hair)
    elif st == "bob":
        hp(ball, (0, 0.062, 0.05), (0.285, 0.275, 0.28), hair)
    elif st == "long":
        hp(ball, (0, 0.062, 0.05), (0.285, 0.275, 0.28), hair)
        hp(ball, (0, 0.2, -0.2), (0.245, 0.14, 0.3), hair)
    elif st == "bun":
        short()
        hp(ball, (0, 0.06, 0.315), 0.108, hair)
    elif st == "buns2":
        short()
        for sg in (-1, 1):
            hp(ball, (sg * 0.2, 0.05, 0.225), 0.1, hair)
    elif st == "ponytail":
        short()
        hp(ball, (0, 0.275, 0.13), 0.085, accent, "cloth")
        hp(ball, (0, 0.335, -0.04), (0.075, 0.09, 0.2), hair)
    elif st == "afro":
        hp(ball, (0, 0.16, 0.13), 0.34, hair)
    elif st == "curly":
        short()
        for (cx, cy, cz) in [(0, 0.0, 0.25), (-0.15, -0.02, 0.2), (0.15, -0.02, 0.2), (-0.22, 0.09, 0.08), (0.22, 0.09, 0.08),
                             (0, 0.2, 0.15), (-0.14, 0.21, 0.0), (0.14, 0.21, 0.0), (0, 0.11, 0.25), (-0.2, 0.12, -0.08),
                             (0.2, 0.12, -0.08)]:
            hp(ball, (cx, cy, cz), 0.112 * r.uniform(0.9, 1.1), hair)
    elif st == "mohawk":
        hp(ball, (0, 0.03, 0.036), (0.254, 0.254, 0.248), scalec(skin, 0.82), "skin")
        hp(ball, (0, 0.04, 0.265), (0.048, 0.21, 0.125), HAIRS[r.choice(["pink", "cyan", "violet", "red", "black"])])
    elif st == "bald":
        pass
    elif st == "pigtails":
        short()
        for sg in (-1, 1):
            hp(ball, (sg * 0.27, 0.05, -0.1), (0.085, 0.085, 0.15), hair)
            hp(ball, (sg * 0.255, 0.05, 0.03), 0.045, accent, "cloth")
    elif st == "cap":
        hp(ball, (0, 0.06, -0.01), (0.26, 0.26, 0.25), hair)
        hp(ball, (0, 0.032, 0.078), (0.266, 0.266, 0.25), accent, "cloth")
        hp(ball, (0, -0.265, 0.092), (0.17, 0.17, 0.024), accent, "cloth", Rx(-0.12))
        hp(ball, (0, 0.03, 0.325), 0.03, PAL["white"], "toy")
    elif st == "beanie":
        hp(ball, (0, 0.06, -0.02), (0.258, 0.258, 0.25), hair)
        hp(ball, (0, 0.03, 0.09), (0.272, 0.272, 0.262), accent, "cloth")
        hp(m_torus(0.258, 0.042, 24, 8), (0, 0.03, 0.05), 1.0, mixc(accent, PAL["white"], 0.3), "cloth", Rx(0.1))
        hp(ball, (0, 0.03, 0.36), 0.078, PAL["white"], "cloth")
    elif st == "sunhat":
        hp(ball, (0, 0.062, 0.03), (0.28, 0.272, 0.27), hair)
        hp(m_lathe("hat_sun", HAT_SUN, 28), (-raise_side * 0.04, 0.03, 0.15), (0.9, 1.06, 1.0), mixc(PAL["gold"], PAL["white"], 0.55),
           "cloth", Rx(0.12) @ Ry(-raise_side * 0.12))
        hp(m_torus(0.172, 0.03, 24, 8), (-raise_side * 0.04, 0.03, 0.185), (0.9, 1.06, 1.0), accent, "cloth", Rx(0.12) @ Ry(-raise_side * 0.12))
    elif st == "hijab":
        hp(ball, (0, 0.055, 0.035), 0.283, accent, "cloth")
        hp(ball, (0, 0.03, -0.25), (0.265, 0.245, 0.2), accent, "cloth")
    elif st == "turban":
        hp(ball, (0, 0.045, 0.06), 0.268, accent, "cloth")
        hp(ball, (0, 0.035, 0.165), (0.3, 0.295, 0.19), accent, "cloth")
        hp(ball, (0, -0.19, 0.235), (0.07, 0.05, 0.07), PAL["gold"], "gold")
    elif st == "party":
        short()
        hp(m_lathe("hat_cone", HAT_CONE, 20), (0.03, 0.02, 0.2), 1.0, accent, "toy", Ry(0.18))
        hp(ball, (0.095, 0.02, 0.545), 0.045, PAL["white"], "cloth")
    elif st == "headphones":
        short()
        hp(m_torus(0.268, 0.024, 20, 8, -math.pi / 2, math.pi / 2), (0, 0.02, 0.0), 1.0, PAL["ink"], "toy", Rx(math.pi / 2) @ Rz(0.0))
        for sg in (-1, 1):
            hp(m_cyl(0.088, 0.088, 0.075, 16), (sg * 0.245, 0.02, -0.01), 1.0, accent, "toy", Ry(sg * math.pi / 2))
    elif st == "bucket":
        hp(ball, (0, 0.06, 0.0), (0.262, 0.262, 0.25), hair)
        hp(m_lathe("hat_bucket", HAT_BUCKET, 24), (-raise_side * 0.03, 0.025, 0.15), (0.94, 1.04, 1.0), accent, "cloth",
           Rx(0.06) @ Ry(-raise_side * 0.1))
    elif st == "bow":
        hp(ball, (0, 0.062, 0.05), (0.285, 0.275, 0.28), hair)
        for sg in (-1, 1):
            hp(ball, (sg * 0.09, 0.0, 0.31), (0.085, 0.045, 0.065), accent, "cloth", Ry(sg * 0.5))
        hp(ball, (0, -0.005, 0.305), 0.04, accent, "cloth")
    elif st == "headband":
        hp(ball, (0, 0.14, 0.12), 0.315, hair)
        hp(m_torus(0.262, 0.032, 24, 8), (0, 0.02, 0.1), 1.0, accent, "cloth", Rx(0.42))
    elif st == "crown":
        short()
        hp(m_lathe("crown", CROWN, 20, closed=True), (0, 0.03, 0.2), 1.0, PAL["gold"], "gold")
        for k in range(5):
            a = 2 * math.pi * k / 5
            hp(ball, (0.19 * math.sin(a), 0.03 + 0.19 * math.cos(a), 0.35), 0.042, PAL["gold"], "gold")
    elif st == "tophat":
        short()
        hp(m_lathe("hat_top", HAT_TOP, 24), (0, 0.03, 0.17), 1.0, PAL["ink"], "cloth", Rx(0.05))
        hp(m_torus(0.162, 0.026, 24, 8), (0, 0.03, 0.225), 1.0, PAL["gold"], "gold", Rx(0.05))
    elif st == "cowboy":
        short()
        hp(m_lathe("hat_sun", HAT_SUN, 28), (-raise_side * 0.04, 0.03, 0.15), (0.9, 1.1, 1.3), hexc("#9A6B3F"), "cloth",
           Rx(0.08) @ Ry(-raise_side * 0.12))
        hp(m_torus(0.172, 0.03, 24, 8), (-raise_side * 0.04, 0.03, 0.2), (0.9, 1.1, 1.0), PAL["crimson"], "cloth", Rx(0.08) @ Ry(-raise_side * 0.12))
    info["M"] = M
    info["g"] = g
    return info


# ----------------------------------------------------------------------------- seats
def seat_row(r, n, sgn):
    rp = R0 + r * D + SEAT_BACK
    z = Z1 + r * RISE + 0.5
    phi_c = (AISLE_W * 0.5 + 0.2) / rp
    K = 300
    pts = []
    for k in range(K + 1):
        ph = phi_c + (PHI_MAX - phi_c) * k / K
        p = Vector((sgn * rp * math.sin(ph), rp * math.cos(ph), z))
        a = px(p)
        b = px(p + Vector((0, 0, 1)))
        pts.append((ph, Vector((a[0], a[1])), math.hypot(b[0] - a[0], b[1] - a[1])))
    cum = [0.0]
    for k in range(K):
        cum.append(cum[-1] + ((pts[k + 1][1] - pts[k][1]).length / (0.5 * (pts[k][2] + pts[k + 1][2]))) ** SPACING_BLEND)
    out = []
    for i in range(n):
        t = cum[-1] * (i + 0.5) / n
        k = max(j for j in range(K) if cum[j] <= t)
        f = (t - cum[k]) / max(cum[k + 1] - cum[k], 1e-9)
        out.append(pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f)
    return out, cum[-1] / n


def build_people():
    seats = []
    for r in range(NR):
        n = ROWS_HALF[r]
        row = []
        for sgn in (-1, 1):
            phis, app = seat_row(r, n, sgn)
            for ph in phis:
                row.append(dict(row=r, side=sgn, phi=ph, sphi=sgn * ph))
            if sgn == 1:
                log("row %d: n=%d apparent spacing %.3f (x person height unit)" % (r, 2 * n, app))
        row.sort(key=lambda d: d["sphi"])
        for i, d in enumerate(row):
            d["col"] = i
            rf = R0 + r * D
            d["edge"] = Vector((rf * math.sin(d["sphi"]), rf * math.cos(d["sphi"]), Z1 + r * RISE + 0.035))
            seats.append(d)
    assert len(seats) == 100, len(seats)
    specs = plan_people(seats)
    rs = random.Random(ARGS.seed * 17 + 3)
    prev_side, prev_key = 0, None
    for i, (seat, s) in enumerate(zip(seats, specs)):
        # Away from the centre the arm nearer the camera goes up: it rises over the person's own silhouette
        # instead of leaning into the neighbour behind. Around the centre either arm works.
        if abs(seat["sphi"]) < math.radians(15.0):
            side = rs.choice((-1, 1))
            if (seat["row"], seat["side"]) == prev_key and prev_side == 1 and side == -1:
                side = 1                  # never two raised hands facing each other across a gap
        else:
            side = -1 if seat["sphi"] < 0 else 1
        prev_side, prev_key = side, (seat["row"], seat["side"])
        info = build_person(i + 1, seat, s, side)
        info.update(row=seat["row"], col=seat["col"], side=seat["side"], phi=seat["sphi"], raise_side=side, style=s["style"],
                    kid=s["kid"])
        PEOPLE.append(info)
    log("people built:", len(PEOPLE), "objects:", OBJ_COUNT[0])


def set_pose(pose):
    """down: everyone seated with hands down. up: every hand raised. mix: only --raise-first N of the shipped order."""
    raised = set()
    if pose == "mix":
        with open(os.path.join(ARGS.out, "crowd.json"), encoding="utf-8") as fh:      # written by pack_crowd.py
            raised = set(json.load(fh)["order"][:ARGS.raise_first])
        log("mix pose raises", len(raised), "people")
    for p in PEOPLE:
        up = pose == "up" or p["pid"] in raised
        for ob in p["down"]:
            ob.hide_render = up
            ob.hide_viewport = up
        for ob in p["up"]:
            ob.hide_render = not up
            ob.hide_viewport = not up


def write_layout():
    data = dict(width=W, height=H, people=[])
    for p in PEOPLE:
        M = p["M"]
        hand = px(M @ p["hand_local"])
        tip = px(M @ p["hand_tip_local"])
        head = px(M @ p["head_local"])
        seat = px(M @ Vector((0, SEAT_BACK, 0.1)))
        data["people"].append(dict(id=p["pid"], row=p["row"], col=p["col"], side=p["side"], phi=round(p["phi"], 5),
                                   raise_side=p["raise_side"], style=p["style"], kid=p["kid"],
                                   hand=[round(hand[0], 2), round(hand[1], 2)], tip=[round(tip[0], 2), round(tip[1], 2)],
                                   head=[round(head[0], 2), round(head[1], 2)], seat=[round(seat[0], 2), round(seat[1], 2)],
                                   depth=round(head[2], 3)))
    for key, pt in (("stage", (0, STAGE_Y, 0.25)), ("rim_top", (0, R_BACK + WALL_T * 0.5, Z_TOP + 0.2)), ("pitch_back", (0, R0, 0))):
        q = px(pt)
        data[key] = [round(q[0], 2), round(q[1], 2)]
    with open(os.path.join(ARGS.out, "layout%s.json" % ARGS.tag), "w") as fh:
        json.dump(data, fh, indent=1)
    xs = [d["head"][0] for d in data["people"]]
    ys = [d["tip"][1] for d in data["people"]]
    log("head x range %.1f..%.1f, hand tip y range %.1f..%.1f" % (min(xs), max(xs), min(ys), max(ys)))


def do_render(pose):
    set_pose(pose)
    r = scene.render
    base = os.path.join(ARGS.out, "%s%s" % (pose, ARGS.tag))
    ims = r.image_settings
    t = time.time()
    if ARGS.passes:
        ims.media_type = "MULTI_LAYER_IMAGE"
        ims.file_format = "OPEN_EXR_MULTILAYER"
        ims.color_depth = "32"
        ims.exr_codec = "ZIP"
        r.filepath = base + ".exr"
        bpy.ops.render.render(write_still=True)
        ims.media_type = "IMAGE"
        ims.file_format = "PNG"
        ims.color_mode = "RGB"
        ims.color_depth = "16"
        ims.compression = 30
        bpy.data.images["Render Result"].save_render(base + ".png", scene=scene)
    else:
        ims.media_type = "IMAGE"
        ims.file_format = "PNG"
        ims.color_mode = "RGB"
        ims.color_depth = "8"
        ims.compression = 30
        r.filepath = base + ".png"
        bpy.ops.render.render(write_still=True)
    log("rendered", pose, "in %.1fs ->" % (time.time() - t), base)


# ----------------------------------------------------------------------------- main
setup_render()
build_materials()
build_world()
setup_camera()
build_stadium()
build_ground()
build_flags()
for a_deg, top_px, sc, back in ((-43.0, 16.0, 1.0, 0.62), (43.0, 16.0, 1.0, 0.62), (-17.0, 20.0, 0.7, 3.6), (17.0, 20.0, 0.7, 3.6)):
    build_floodlight(math.radians(a_deg), top_px, sc, back)
build_clouds()
build_confetti()
build_people()
write_layout()
for nm, p in (("rim top", (0, R_BACK + WALL_T * 0.5, Z_TOP + 0.2)), ("row0 centre seat", (0, R0, Z1)), ("pitch back", (0, R0, 0)),
              ("stage", (0, STAGE_Y, 0.25)), ("pitch centre", (0, 0, 0)), ("wing foot R", (R0 * math.sin(PHI_E), R0 * math.cos(PHI_E), 0)),
              ("wing top R", ((R_BACK + WALL_T) * math.sin(PHI_E), (R_BACK + WALL_T) * math.cos(PHI_E), Z_TOP))):
    q = px(p)
    log("  %-18s -> x %.0f y %.0f" % (nm, q[0], q[1]))
if ARGS.blend:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ARGS.out, "stadium%s.blend" % ARGS.tag))
if not ARGS.norender:
    for pose in ARGS.poses.split(","):
        do_render(pose.strip())
log("done")
