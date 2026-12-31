"""The To Scale stage: a floating mint-meadow hex in a soft blue sky, built for two
objects standing side by side on one wide, short lawn.

1200 x 1300, opaque. Sprites stand on the baseline y = 1014 (78 %), in two slots left
and right of centre. Tall grass, flowers, rocks and bushes live only on the back and
side rims; clouds and far islands only at the edges and top, so the sky behind the
objects stays clean. One model unit is the cat's unit, and at the baseline the meadow
has the cat sprite's scale (517.3 px per unit).
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import sdf
import studio
from sdf import box, ellipsoid, extrude, plane, rot, sphere, sstep

W, H = 1200, 1300
HEX_R = 1.05
LAND = np.array([0.0, -0.40, 0.0])       # world point under the baseline centre
LAND_V = 0.78                            # its height in the frame
SLOT_PX = 215.0                          # the two slots sit this far left / right of centre
LENS = 120.0
PITCH = 16.5                             # camera pitch below horizontal, degrees
SPRITE_PX_PER_UNIT = 517.3               # the cat sprite's horizontal px per unit
S3 = math.sqrt(3.0)

MINT = "#17B890"
MINT_LIGHT = "#62DFB2"
MINT_DEEP = "#0C8F72"


# --------------------------------------------------------------------------- helpers
def hex_poly(R):
    return [(R * math.cos(math.radians(a)), R * math.sin(math.radians(a))) for a in range(0, 360, 60)]


def hex_edge(x, y, R=HEX_R):
    """Distance inside a hex with vertices on the X axis (positive inside)."""
    return np.minimum(S3 / 2 * R - np.abs(y), (S3 * (R - np.abs(x)) - np.abs(y)) / 2)


def hex_rim(theta, R=HEX_R):
    k = (theta % (math.pi / 3)) - math.pi / 6
    return R * math.cos(math.pi / 6) / math.cos(k)


def wob(p, f, seed=0.0):
    x, y, z = p[:, 0] * f, p[:, 1] * f, p[:, 2] * f
    return (np.sin(x + 1.7 * np.sin(y * 0.9 + seed) + seed) + np.sin(y * 1.3 + 1.5 * np.sin(z * 1.1 + 2 * seed))
            + np.sin(z * 0.8 + 1.9 * np.sin(x * 1.2 + 3 * seed))) / 3.0


def lerp_col(a, b, t):
    a, b = np.array(studio.lin(a) if isinstance(a, str) else a), np.array(studio.lin(b) if isinstance(b, str) else b)
    return a[None, :] + (b - a)[None, :] * np.asarray(t)[:, None]


def lawn_mask(x, y):
    """1 on the short lawn where the objects stand, 0 on the rims and the back meadow."""
    return sstep(0.05, 0.20, hex_edge(x, y)) * sstep(0.46, 0.20, y)


class Camera:
    def __init__(self, scene):
        p = math.radians(PITCH)
        self.f = np.array([0.0, math.cos(p), -math.sin(p)])
        self.up = np.array([0.0, math.sin(p), math.cos(p)])
        self.r = np.array([1.0, 0.0, 0.0])
        self.fpx = LENS / 36.0 * H
        self.D = self.fpx / SPRITE_PX_PER_UNIT
        yl = -(LAND_V - 0.5) * H / self.fpx * self.D
        self.C = LAND - self.D * self.f - yl * self.up
        cam = bpy.data.cameras.new("stage-cam")
        cam.lens, cam.sensor_width, cam.sensor_fit = LENS, 36.0, "AUTO"
        cam.clip_start, cam.clip_end = 0.5, 400.0
        self.ob = studio.link(bpy.data.objects.new("stage-cam", cam))
        self.ob.location = Vector(self.C)
        self.ob.rotation_euler = Vector(self.f).to_track_quat("-Z", "Y").to_euler()
        scene.camera = self.ob

    def place(self, u, v, depth):
        """World point seen at normalized screen (u, v from top-left) at a view depth."""
        return self.C + depth * (self.f + self.r * ((u - 0.5) * W / self.fpx) + self.up * ((0.5 - v) * H / self.fpx))

    def px(self, p):
        d = np.asarray(p, float) - self.C
        z = d @ self.f
        return (W / 2 + self.fpx * (d @ self.r) / z, H / 2 - self.fpx * (d @ self.up) / z)

    def size(self, px, depth):
        return px * depth / self.fpx


# --------------------------------------------------------------------------- materials
def leaf_mat(name="leaf", rough=0.55, sss=0.22):
    mat = bpy.data.materials.new(name)
    N = studio.Nodes(mat.node_tree)
    bsdf = N.principled(Base_Color=N.attr("c0", "Color"), Roughness=rough, Specular_IOR_Level=0.35,
                        Subsurface_Weight=sss, Subsurface_Radius=(0.35, 0.8, 0.35), Subsurface_Scale=0.02)
    N.surface(bsdf.outputs[0])
    return mat


def cloud_mat(name="cloud"):
    mat = bpy.data.materials.new(name)
    N = studio.Nodes(mat.node_tree)
    bsdf = N.principled(Base_Color=(0.97, 0.98, 1.0), Roughness=1.0, Specular_IOR_Level=0.1,
                        Subsurface_Weight=1.0, Subsurface_Radius=(1.0, 1.0, 1.0), Subsurface_Scale=0.25)
    N.put(bsdf.inputs["Emission Color"], (0.92, 0.96, 1.0))
    bsdf.inputs["Emission Strength"].default_value = 0.22
    N.surface(bsdf.outputs[0])
    return mat


def hazed(mat, color, fac):
    """Copy of a material faded towards the sky colour (aerial perspective)."""
    m = mat.copy()
    nt = m.node_tree
    out = next(n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial")
    src = out.inputs["Surface"].links[0].from_socket
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1.0)
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = fac
    nt.links.new(src, mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return m


def backdrop(scene, sun_uv=(0.02, -0.06)):
    """World: a painted sky gradient for the camera, the sprites' sky light for everything else."""
    w = bpy.data.worlds.new("stage-sky")
    scene.world = w
    N = studio.Nodes(w.node_tree)
    tc = N.new("ShaderNodeTexCoord")
    win = N.sep(tc.outputs["Window"])
    v = win[1]  # 0 bottom .. 1 top
    col = N.mix(N.sstep(0.0, 0.42, v), studio.lin("#DDF3FF"), studio.lin("#9AD3FA"))
    col = N.mix(N.sstep(0.38, 1.0, v), col, studio.lin("#4B9FEA"))
    # warm glow towards the sun, upper left
    dx = N.math("MULTIPLY", N.math("SUBTRACT", win[0], sun_uv[0]), W / H)
    dy = N.math("SUBTRACT", N.math("SUBTRACT", 1.0, v), sun_uv[1])
    dist = N.math("SQRT", N.math("ADD", N.math("MULTIPLY", dx, dx), N.math("MULTIPLY", dy, dy)))
    col = N.mix(N.math("MULTIPLY", N.sstep(0.95, 0.0, dist), 0.55), col, studio.lin("#FFF6DC"), "SCREEN")
    # light for the scene: same sky dome as the sprite rig
    z = N.sep(N.vmath("NORMALIZE", tc.outputs["Generated"]))[2]
    sky = N.mix(N.sstep(0.0, 0.85, z), (0.80, 0.90, 1.0), (0.26, 0.50, 1.0))
    sky = N.mix(N.sstep(0.0, 0.35, N.math("MULTIPLY", z, -1.0)), sky, (0.55, 0.72, 0.86))
    lp = N.new("ShaderNodeLightPath")
    bg = N.new("ShaderNodeBackground")
    N.put(bg.inputs["Color"], N.mix(lp.outputs["Is Camera Ray"], sky, col))
    N.put(bg.inputs["Strength"], N.mixf(lp.outputs["Is Camera Ray"], 0.8, 1.0))
    out = N.new("ShaderNodeOutputWorld")
    N.t.links.new(bg.outputs[0], out.inputs["Surface"])
    return w


# --------------------------------------------------------------------------- island
def island_sculpt(voxel=0.007, seed=11):
    rng = np.random.default_rng(seed)
    R = HEX_R
    ops = []
    ops.append(("add", extrude(hex_poly(0.972 * R), 0.065, r=0.028, c=(0, 0, -0.090), tag="soil"), 0.0))
    ops.append(("add", extrude(hex_poly(R), 0.030, r=0.022, c=(0, 0, -0.030), tag="grass"), 0.012))
    # gentle swells at the back only, the lawn stays level
    for c, r in (((-0.58, 0.56, -0.030), (0.32, 0.24, 0.070)), ((0.62, 0.52, -0.030), (0.30, 0.22, 0.078)),
                 ((0.05, 0.80, -0.030), (0.36, 0.12, 0.055))):
        ops.append(("add", ellipsoid(c, r, tag="grass"), 0.05))
    # turf lip: soft scallops hanging over the soil
    n = 46
    for i in range(n):
        th = 2 * math.pi * (i + rng.uniform(-0.3, 0.3)) / n
        rr = hex_rim(th) * 0.985
        r = rng.uniform(0.028, 0.048)
        ops.append(("add", sphere((rr * math.cos(th), rr * math.sin(th), -0.040 - r * 0.45), r, tag="grass"), 0.022))
    # rock: a tapering core dressed with angular blocks
    ops.append(("add", ellipsoid((0, 0, -0.42), (0.84 * R, 0.84 * R, 0.34), tag="rock"), 0.03))
    ops.append(("add", ellipsoid((0.04, -0.02, -0.70), (0.56 * R, 0.54 * R, 0.30), tag="rock"), 0.05))
    ops.append(("add", ellipsoid((0.0, 0.03, -0.98), (0.30 * R, 0.30 * R, 0.27), tag="rock"), 0.05))
    for count, r0, r1, z0, z1, s0, s1 in ((10, 0.66, 0.76, -0.40, -0.30, 0.16, 0.24), (7, 0.30, 0.50, -0.80, -0.62, 0.14, 0.20)):
        for i in range(count):
            th = 2 * math.pi * (i + rng.uniform(-0.2, 0.2)) / count
            rad = R * rng.uniform(r0, r1)
            half = rng.uniform(s0, s1, 3) * np.array([1.0, 0.9, 0.85])
            Rm = rot(rx=rng.uniform(-22, 22), ry=rng.uniform(-22, 22), rz=math.degrees(th) + rng.uniform(-25, 25))
            ops.append(("add", box((rad * math.cos(th), rad * math.sin(th), rng.uniform(z0, z1)), half, r=0.045, R=Rm, tag="rock"), 0.025))
    # pale pebbles bedded in the soil band
    for i in range(18):
        th = rng.uniform(0, 2 * math.pi)
        rr = hex_rim(th) * 0.972 - rng.uniform(0.0, 0.010)
        rad3 = rng.uniform(0.016, 0.034, 3) * np.array([1.0, 1.0, 0.75])
        ops.append(("add", ellipsoid((rr * math.cos(th), rr * math.sin(th), rng.uniform(-0.135, -0.055)), rad3,
                                     R=rot(rz=math.degrees(th)), tag="pebble"), 0.006))
    lo = np.array([-R - 0.10, -S3 / 2 * R - 0.12, -1.32])
    hi = np.array([R + 0.10, S3 / 2 * R + 0.12, 0.13])
    S = sdf.Sculpt(lo, hi, voxel)
    for m, s, k in ops:
        getattr(S, m)(s, k)
    return S


def surface_height(S, xs, ys):
    """Top surface z of a sculpt at (x, y) columns."""
    ix = np.clip(np.round((xs - S.lo[0]) / S.voxel).astype(int), 0, S.n[0] - 1)
    iy = np.clip(np.round((ys - S.lo[1]) / S.voxel).astype(int), 0, S.n[1] - 1)
    col = S.D[ix, iy, :]
    inside = col < 0
    top = S.n[2] - 1 - np.argmax(inside[:, ::-1], axis=1)
    top = np.clip(top, 0, S.n[2] - 2)
    d0 = col[np.arange(len(ix)), top]
    d1 = col[np.arange(len(ix)), top + 1]
    frac = np.clip(d0 / np.minimum(d0 - d1, -1e-6), 0.0, 1.0)
    return S.lo[2] + S.voxel * (top + frac)


def island_object(S, name="island", parent=None):
    co, quads = S.mesh()
    e = sdf.quad_edges(quads, len(co))
    co = sdf.smooth(co, e, iters=2, lam=0.3)
    d_rock, d_soil, d_grass, d_peb = S.dist(co, "rock"), S.dist(co, "soil"), S.dist(co, "grass"), S.dist(co, "pebble")
    # the stone gets extra smoothing first: it irons out the meshing sawtooth along creases
    # so that the knife planes cut afterwards stay clean
    stone_w = ((d_rock < np.minimum(d_soil, d_grass)) & (d_peb > 0.01)).astype(float)
    co = sdf.smooth(co, e, iters=5, lam=0.42, weight=sdf.blur(stone_w, e, 2))
    no = sdf.normals(co, quads)
    is_top = sstep(0.55, 0.85, no[:, 2]) * (d_grass < 0.03)
    amount = np.clip(1.0 - 0.55 * (d_soil < d_rock) - 0.9 * (d_grass < np.minimum(d_rock, d_soil) + 0.004), 0.05, 1.0)
    amount = amount * (1.0 - is_top) * (d_peb > 0.01)
    # broad clean knife planes: chunky carved stone rather than crumpled foil
    co, cutd = sdf.whittle(co, no, spacing=0.17, depth=(0.012, 0.030), seed=5, amount=amount, tilt=0.24)
    co = sdf.smooth(co, e, iters=1, lam=0.15)
    no = sdf.normals(co, quads)
    curv = sdf.blur(sdf.curvature(co, e, no), e, 1)
    x, y, z = co.T
    # rock: warm sunlit stone under the soil, cooler and darker towards the root; faint strata
    strata = 0.5 + 0.5 * np.sin(z * 30.0 + 2.5 * wob(co, 3.0, 1.0))
    c0 = lerp_col("#A68D78", "#77655C", np.clip(sstep(-0.16, -0.62, z) + 0.22 * (strata - 0.5), 0, 1))
    c0 = c0 + (np.array(studio.lin("#4C4354")) - c0) * sstep(-0.55, -1.25, z)[:, None]
    # soil band
    m1 = np.minimum(0.014 - d_soil, z + 0.18)
    c1 = lerp_col("#CC7E45", "#A65A31", np.clip(sstep(-0.04, -0.15, z) + 0.25 * wob(co, 14.0, 4.0), 0, 1))
    # turf: bright where the objects stand
    m2 = 0.011 - d_grass
    patch = 0.5 + 0.5 * wob(co, 4.2, 2.0)
    tone = np.clip(0.38 * patch + 0.52 * lawn_mask(x, y) + 0.08, 0, 1)
    c2 = lerp_col(MINT, MINT_LIGHT, tone)
    c2 = np.where((no[:, 2] < 0.35)[:, None], lerp_col(MINT_DEEP, MINT, patch), c2)   # the lip a little deeper
    ob = studio.mesh_object(name, co, quads, parent=parent)
    studio.paint(ob, c0, [(c1, m1), (c2, m2), (studio.lin("#E6D2AE"), 0.005 - d_peb)], curv=curv)
    return ob


# --------------------------------------------------------------------------- decor: stones and bushes
STONES = [  # centre (x, y, lift), radii, yaw; everything stays on the rims
    ((-0.52, 0.64, 0.074), (0.160, 0.128, 0.118), 25), ((-0.31, 0.76, 0.042), (0.092, 0.082, 0.072), -15),
    ((-0.68, 0.48, 0.026), (0.052, 0.046, 0.042), 40),
    ((0.54, 0.66, 0.064), (0.140, 0.114, 0.104), -30), ((0.72, 0.47, 0.034), (0.074, 0.064, 0.056), 10),
    ((0.37, 0.79, 0.020), (0.040, 0.036, 0.032), 0),
    ((0.905, 0.03, 0.046), (0.084, 0.100, 0.072), 20), ((0.84, -0.15, 0.015), (0.030, 0.027, 0.025), 0),
    ((0.93, 0.17, 0.014), (0.026, 0.024, 0.022), 0),
    ((-0.915, -0.02, 0.050), (0.080, 0.092, 0.076), -25), ((-0.85, 0.13, 0.016), (0.030, 0.027, 0.025), 0),
    ((-0.57, -0.815, 0.016), (0.074, 0.052, 0.034), 35), ((-0.44, -0.855, 0.010), (0.022, 0.020, 0.018), 0),
    ((0.55, -0.825, 0.015), (0.064, 0.046, 0.030), -20), ((0.67, -0.74, 0.010), (0.023, 0.021, 0.019), 0),
    ((0.05, 0.865, 0.016), (0.034, 0.030, 0.026), 0),
]
BUSHES = [
    ((-0.78, 0.31), (0.105, 0.082, 0.070)), ((0.80, 0.28), (0.112, 0.088, 0.070)),
    ((-0.16, 0.845), (0.074, 0.058)), ((0.23, 0.855), (0.064, 0.052)),
    ((-0.71, -0.60), (0.040, 0.034)), ((0.74, -0.57), (0.038,)),
]


def decor_object(island, voxel=0.0055, seed=4, parent=None):
    rng = np.random.default_rng(seed)
    ops = []
    for c, r, a in STONES:
        zc = float(surface_height(island, np.array([c[0]]), np.array([c[1]]))[0])
        ops.append(("add", ellipsoid((c[0], c[1], zc + c[2]), r, R=rot(rx=rng.uniform(-12, 12), ry=rng.uniform(-12, 12), rz=a), tag="stone"), 0.0))
    for (bx, by), radii in BUSHES:
        zc = float(surface_height(island, np.array([bx]), np.array([by]))[0])
        for i, r in enumerate(radii):
            ang = rng.uniform(0, 2 * math.pi)
            off = 0.0 if i == 0 else r * 1.05
            cb = np.array([bx + off * math.cos(ang), by + off * math.sin(ang), zc + r * 0.72])
            ops.append(("add", sphere(cb, r, tag="bush"), 0.02 if i else 0.0))
            for j in range(3):  # leafy knuckles
                a2, e2 = rng.uniform(0, 2 * math.pi), rng.uniform(0.3, 1.2)
                d = np.array([math.cos(a2) * math.cos(e2), math.sin(a2) * math.cos(e2), math.sin(e2)])
                ops.append(("add", sphere(cb + d * r * 0.72, r * 0.46, tag="bush"), 0.018))
    S = sdf.Sculpt(np.array([-1.12, -1.00, -0.06]), np.array([1.12, 1.03, 0.36]), voxel)
    for m, s, k in ops:
        getattr(S, m)(s, k)
    co, quads = S.mesh()
    e = sdf.quad_edges(quads, len(co))
    co = sdf.smooth(co, e, iters=1, lam=0.3)
    no = sdf.normals(co, quads)
    d_stone, d_bush = S.dist(co, "stone"), S.dist(co, "bush")
    stone = d_stone < d_bush
    co, _ = sdf.whittle(co, no, spacing=0.040, depth=(0.004, 0.010), seed=9, amount=np.where(stone, 1.0, 0.7), tilt=0.20)
    co = sdf.smooth(co, e, iters=1, lam=0.15)
    no = sdf.normals(co, quads)
    curv = sdf.blur(sdf.curvature(co, e, no), e, 1)
    hgt = co[:, 2] - surface_height(island, co[:, 0], co[:, 1])
    n1 = 0.5 + 0.5 * wob(co, 9.0, 3.0)
    c_stone = lerp_col("#8F8A86", "#DCD4C6", np.clip(0.25 + 4.5 * hgt + 0.3 * (n1 - 0.5), 0, 1))
    c_bush = lerp_col("#0A7F66", "#49D3A0", np.clip(0.10 + 5.0 * hgt * (0.6 + 0.4 * no[:, 2]) + 0.25 * (n1 - 0.5), 0, 1))
    c0 = np.where(stone[:, None], c_stone, c_bush)
    # moss creeping over the stone tops
    m1 = np.where(stone, (no[:, 2] - 0.72) * 0.03 + 0.012 * wob(co, 22.0, 5.0) - 0.004, -1.0)
    ob = studio.mesh_object("stage-decor", co, quads, parent=parent)
    studio.paint(ob, c0, [(studio.lin("#2FBE93"), m1)], curv=curv)
    return ob, S


# --------------------------------------------------------------------------- grass, flowers, mushrooms
def grass_object(island, avoid=None, parent=None, count=44000, seed=2):
    """Carved little blades: a short dense lawn where the objects stand, longer on the rims."""
    rng = np.random.default_rng(seed)
    R = HEX_R
    x = rng.uniform(-R, R, count * 2)
    y = rng.uniform(-S3 / 2 * R, S3 / 2 * R, count * 2)
    edge = hex_edge(x, y, 0.985 * R)
    keep = edge > 0.004
    x, y, edge = x[keep][:count], y[keep][:count], edge[keep][:count]
    z = surface_height(island, x, y) - 0.004
    if avoid is not None:  # nothing grows through the stones and bushes
        free = avoid.sample(np.stack([x, y, z + 0.016], 1)) > 0.004
        x, y, z, edge = x[free], y[free], z[free], edge[free]
    n = len(x)
    lawn = lawn_mask(x, y)
    front = sstep(-0.45, -0.75, y)                          # the fringe towards the viewer stays low
    tall = (0.050 + 0.055 * rng.uniform(0.0, 1.0, n)) * (1.0 - 0.45 * front) + 0.030 * sstep(0.10, 0.01, edge)
    h = (0.015 + 0.010 * rng.uniform(0.0, 1.0, n)) * lawn + tall * (1.0 - lawn)
    w = h * rng.uniform(0.20, 0.32, n) + 0.0042
    yaw = rng.uniform(0, 2 * math.pi, n)
    bend = h * rng.uniform(0.15, 0.55, n)
    lean = rng.uniform(-0.25, 0.25, n)
    ts = np.array([0.0, 0.34, 0.68])
    ring = np.array([[1, 0], [0, 0.36], [-1, 0], [0, -0.36]], float)   # diamond section (local x, y)
    cy, sy = np.cos(yaw), np.sin(yaw)
    verts = np.zeros((n, 13, 3))
    for i, t in enumerate(ts):
        wt = w * (1.0 - 0.72 * t ** 1.4)
        for j in range(4):
            lx = ring[j, 0] * wt
            ly = ring[j, 1] * wt + bend * t * t + lean * h * t
            verts[:, i * 4 + j, 0] = x + lx * cy - ly * sy
            verts[:, i * 4 + j, 1] = y + lx * sy + ly * cy
            verts[:, i * 4 + j, 2] = z + h * t
    ly = bend + lean * h
    verts[:, 12, 0] = x - ly * sy
    verts[:, 12, 1] = y + ly * cy
    verts[:, 12, 2] = z + h
    base = (np.arange(n) * 13)[:, None]
    quads = []
    for i in range(2):
        for j in range(4):
            k = (j + 1) % 4
            quads.append(base + np.array([i * 4 + j, i * 4 + k, (i + 1) * 4 + k, (i + 1) * 4 + j]))
    tris = [base + np.array([8 + j, 8 + (j + 1) % 4, 12]) for j in range(4)]
    faces = np.concatenate(quads, 0).tolist() + np.concatenate(tris, 0).tolist()
    # colour: deep at the root, sunny at the tip, soft patches across the meadow, a few warm blades
    P = np.stack([x, y, z], 1)
    patch = 0.5 + 0.5 * wob(P, 4.2, 2.0)
    fine = 0.5 + 0.5 * wob(P, 17.0, 6.0)
    sunny = np.clip(0.5 - 0.22 * x - 0.10 * y, 0.0, 1.0)                 # a touch brighter towards the sun
    tip = lerp_col("#2FCB9C", "#94F1C6", np.clip(0.18 + 0.30 * patch + 0.18 * fine + 0.24 * lawn + 0.16 * sunny
                                                  + rng.uniform(-0.12, 0.12, n), 0, 1))
    warm = (rng.uniform(0, 1, n) < 0.22)[:, None]
    tip = tip + (np.array(studio.lin("#DDF28A")) - tip) * warm * 0.60
    root = lerp_col(MINT_DEEP, MINT, np.clip(patch + 0.3 * lawn, 0, 1)) * 0.82
    col = np.zeros((n, 13, 3))
    for i, t in enumerate(ts):
        col[:, i * 4:(i + 1) * 4, :] = (root + (tip - root) * t)[:, None, :]
    col[:, 12, :] = tip
    ob = studio.mesh_object("stage-grass", verts.reshape(-1, 3), faces, parent=parent, subsurf=0)
    studio.set_color(ob, "c0", col.reshape(-1, 3))
    ob.data.materials.append(leaf_mat("grass", rough=0.5, sss=0.25))
    return ob


FLOWER_SPOTS = [  # (x, y, radius of patch, count, palette index): rims and back only
    (-0.68, 0.42, 0.10, 7, 0), (-0.43, 0.63, 0.07, 4, 1), (0.66, 0.40, 0.10, 7, 2), (0.45, 0.79, 0.06, 4, 0),
    (0.87, -0.09, 0.06, 4, 1), (-0.88, -0.13, 0.06, 5, 2), (-0.64, -0.71, 0.07, 5, 0), (0.62, -0.71, 0.07, 5, 1),
    (-0.02, 0.75, 0.14, 7, 2), (-0.32, 0.52, 0.10, 4, 1), (0.31, 0.56, 0.10, 4, 0),
    (-0.30, -0.85, 0.05, 3, 1), (0.28, -0.86, 0.05, 3, 2), (0.0, -0.87, 0.04, 2, 0),
]
PETALS = [("#FFFFFF", "#FFC21A"), ("#FF8FB8", "#FFE08A"), ("#B9A6FF", "#FFD25E")]
MUSHROOMS = [(-0.470, -0.790, 0.046), (-0.395, -0.842, 0.032), (-0.528, -0.862, 0.026), (0.800, -0.330, 0.040), (0.862, -0.285, 0.027)]


def _flower(B, ico, rng, p, hgt, size, pal):
    iv, ifc = ico
    petal_c, eye_c = np.array(studio.lin(PETALS[pal][0])), np.array(studio.lin(PETALS[pal][1]))
    tilt = np.array([rng.uniform(-0.25, 0.25), rng.uniform(-0.45, -0.05), 1.0])   # face the viewer a little
    tilt /= np.linalg.norm(tilt)
    head = np.asarray(p, float) + np.array([0.0, 0.0, hgt])
    u = np.cross(tilt, (1.0, 0.0, 0.0))
    u /= np.linalg.norm(u)
    v = np.cross(tilt, u)
    foot = np.asarray(p, float) - np.array([0.0, 0.0, 0.005])
    ang4 = np.linspace(0, 2 * math.pi, 5)[:-1]
    stem = [foot + 0.0032 * (math.cos(t) * u + math.sin(t) * v) for t in ang4] + [head + 0.0026 * (math.cos(t) * u + math.sin(t) * v) for t in ang4]
    B.add(stem, [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], studio.lin("#2FA77F"))
    for k in range(5):
        ang = 2 * math.pi * k / 5 + rng.uniform(-0.1, 0.1)
        dirv = math.cos(ang) * u + math.sin(ang) * v
        M = np.stack([dirv * size * 0.62, np.cross(tilt, dirv) * size * 0.40, tilt * size * 0.16], 1)
        B.add(iv @ M.T + head + dirv * size * 0.62 + tilt * size * 0.05, ifc, petal_c * rng.uniform(0.94, 1.0))
    B.add((iv * (size * 0.34) * np.array([1, 1, 0.8])) @ np.stack([u, v, tilt], 1).T + head + tilt * size * 0.14, ifc, eye_c)


def flowers_object(island, parent=None, seed=6):
    rng = np.random.default_rng(seed)
    ico = studio.ico(2)
    iv, ifc = ico
    B = studio.Batch()
    for sx, sy, rad, cnt, pal in FLOWER_SPOTS:
        for _ in range(cnt):
            a, d = rng.uniform(0, 2 * math.pi), rad * math.sqrt(rng.uniform(0, 1))
            x, y = sx + d * math.cos(a), sy + d * math.sin(a)
            if hex_edge(np.array([x]), np.array([y]), 0.955 * HEX_R)[0] < 0:
                continue
            z = float(surface_height(island, np.array([x]), np.array([y]))[0])
            low = y < -0.6
            _flower(B, ico, rng, (x, y, z), rng.uniform(0.030, 0.050) if low else rng.uniform(0.045, 0.085),
                    rng.uniform(0.014, 0.019) if low else rng.uniform(0.018, 0.027), pal)
    # tiny daisies scattered through the lawn
    for _ in range(30):
        x, y = rng.uniform(-0.80, 0.80), rng.uniform(-0.74, 0.20)
        if lawn_mask(np.array([x]), np.array([y]))[0] < 0.9:
            continue
        z = float(surface_height(island, np.array([x]), np.array([y]))[0])
        _flower(B, ico, rng, (x, y, z), rng.uniform(0.020, 0.028), rng.uniform(0.009, 0.012), 0)
    # red-capped mushrooms by the rocks
    cream, coral, white = studio.lin("#FFF3DC"), studio.lin("#FF5B4A"), (1.0, 1.0, 1.0)
    for mx, my, r in MUSHROOMS:
        z = float(surface_height(island, np.array([mx]), np.array([my]))[0])
        B.add(iv * np.array([0.36 * r, 0.36 * r, 0.80 * r]) + np.array([mx, my, z + 0.55 * r]), ifc, cream)
        capc = np.array([mx, my, z + 1.15 * r])
        caps = np.array([r, r, 0.66 * r])
        B.add(iv * caps + capc, ifc, coral)
        for _ in range(6):
            a, e = rng.uniform(0, 2 * math.pi), rng.uniform(0.35, 1.35)
            d = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)])
            B.add(iv * (0.15 * r) * np.array([1, 1, 0.5]) + capc + d * caps * 0.985, ifc, white)
    return B.object("stage-flowers", leaf_mat("petal", rough=0.45, sss=0.15), parent=parent)


# --------------------------------------------------------------------------- clouds and far islands
def cloud_object(name, centre, width, seed, puffs=7, parent=None, material=None, flat=0.92):
    rng = np.random.default_rng(seed)
    r0 = width * 0.19
    ops = []
    for i in range(puffs):
        t = (i + 0.5) / puffs - 0.5
        r = r0 * (1.0 - 1.5 * t * t) * rng.uniform(0.75, 1.15)
        c = np.array([t * width * 0.82, rng.uniform(-0.25, 0.25) * r0, r * 0.62 + rng.uniform(-0.05, 0.12) * r0])
        ops.append(sphere(c, r))
    for i in range(puffs // 2):
        t = rng.uniform(-0.25, 0.25)
        r = r0 * rng.uniform(0.75, 1.05)
        ops.append(sphere((t * width, rng.uniform(-0.2, 0.2) * r0, r0 * 0.95 + r * 0.35), r))
    lo = np.array([-width * 0.62, -r0 * 1.6, -r0 * 0.2])
    hi = np.array([width * 0.62, r0 * 1.6, r0 * 2.6])
    S = sdf.Sculpt(lo, hi, width / 150.0)
    S.KPAD = r0 * 0.6
    for s in ops:
        S.add(s, r0 * 0.28)
    S.keep(plane((0, 0, 0.0), (0, 0, -1.0)), r0 * 0.10)
    co, quads = S.mesh()
    co = sdf.smooth(co, sdf.quad_edges(quads, len(co)), 3, lam=0.4)
    co[:, 2] *= flat
    ob = studio.mesh_object(name, co, quads, parent=parent)
    ob.location = Vector(centre)
    ob.data.materials.append(material)
    return ob


def tiny_trees(island, B, rng, count=7):
    iv, ifc = studio.ico(2)
    for _ in range(count):
        a, d = rng.uniform(0, 2 * math.pi), 0.70 * math.sqrt(rng.uniform(0.05, 1))
        x, y = d * math.cos(a), d * math.sin(a)
        z = float(surface_height(island, np.array([x]), np.array([y]))[0])
        hgt = rng.uniform(0.22, 0.40)
        r = hgt * rng.uniform(0.40, 0.52)
        B.add(iv * np.array([0.022, 0.022, hgt * 0.5]) + np.array([x, y, z + hgt * 0.4]), ifc, studio.lin("#7A4A30"))
        B.add(iv * np.array([r, r, r * 1.15]) + np.array([x, y, z + hgt]), ifc, np.array(studio.lin("#16A27C")) * rng.uniform(0.85, 1.15))
        B.add(iv * np.array([r * 0.7, r * 0.7, r * 0.8]) + np.array([x + r * 0.2, y - r * 0.3, z + hgt + r * 0.6]), ifc, studio.lin("#3FCB9A"))


# --------------------------------------------------------------------------- scene
def build(scene, preview=False):
    cam = Camera(scene)
    backdrop(scene)
    studio.sun()
    sky_col = studio.lin("#A9D8F8")
    root = studio.empty("stage")
    wood = studio.painted_wood("stage-paint", edge=0.004, wobble=0.010, wear=0.42, detail_scale=0.55, rough=0.6, coat=0.10)
    S = island_sculpt(voxel=0.010 if preview else 0.007)
    isl = island_object(S, parent=root)
    isl.data.materials.append(wood)
    dec, Sdec = decor_object(S, voxel=0.008 if preview else 0.0055, parent=root)
    dec.data.materials.append(wood)
    grass_object(S, avoid=Sdec, parent=root, count=20000 if preview else 44000)
    flowers_object(S, parent=root)
    # cool rim from the back right, as on the sprites
    c = Vector((0.0, 0.0, 0.3))
    studio.area("rim", c + Vector((2.6, 3.4, 2.2)), c, 260.0, (0.72, 0.85, 1.0), 2.2)
    # distant islands: the same carving, small and hazy, with tiny trees
    far_specs = [(0.110, 0.440, 22.0, 190, 0.42, 30.0, 3), (0.915, 0.300, 31.0, 140, 0.56, -20.0, 5),
                 (0.955, 0.630, 19.0, 100, 0.36, 75.0, 8)]
    for i, (u, v, depth, wpx, haze, yawd, seed) in enumerate(far_specs):
        s = cam.size(wpx, depth) / (2.0 * HEX_R)
        p = cam.place(u, v, depth)
        ob = studio.link(bpy.data.objects.new("far-island-%d" % i, isl.data))
        ob.location, ob.scale, ob.rotation_euler = Vector(p), (s, s, s), (0.0, 0.0, math.radians(yawd))
        ob.material_slots[0].link = "OBJECT"
        ob.material_slots[0].material = hazed(wood, sky_col, haze)
        B = studio.Batch()
        tiny_trees(S, B, np.random.default_rng(seed), count=6)
        t = B.object("far-trees-%d" % i, hazed(leaf_mat("far-leaf-%d" % i), sky_col, haze))
        t.location, t.scale, t.rotation_euler = Vector(p), (s, s, s), (0.0, 0.0, math.radians(yawd))
    # clouds (u, v, depth, width px, haze, seed): near ones hug the bottom corners, two peek
    # from behind the rock, the rest stay high or at the sides so the centre is clean sky
    cm = cloud_mat()
    clouds = [(0.035, 0.985, 6.2, 440, 0.0, 1), (0.972, 1.000, 6.5, 410, 0.0, 2),
              (0.165, 0.930, 10.6, 300, 0.10, 3), (0.850, 0.950, 11.4, 320, 0.12, 4),
              (0.935, 0.470, 22.0, 230, 0.40, 5), (0.270, 0.160, 30.0, 230, 0.48, 6),
              (0.740, 0.100, 34.0, 270, 0.52, 7), (0.045, 0.295, 27.0, 190, 0.46, 8), (0.520, 0.045, 44.0, 160, 0.62, 9)]
    for i, (u, v, depth, wpx, haze, seed) in enumerate(clouds):
        cloud_object("cloud-%d" % i, cam.place(u, v, depth), cam.size(wpx, depth), seed,
                     material=cm if haze == 0 else hazed(cm, sky_col, haze))
    return cam, S


def render(scene, out_path, tmp, samples=200, preview=False, ss=None, **_):
    ss = (1 if preview else 2) if ss is None else ss
    studio.setup_render(scene, W * ss, H * ss, samples, transparent=False, preview=preview)
    cam, S = build(scene, preview)
    png = os.path.join(tmp, "stage.png")
    studio.render_png(scene, png, samples)
    img = studio.downsample(studio.load_rgba(png), ss)
    studio.save_webp(img, out_path, quality=90, alpha=False)
    corners = [cam.px((x, y, 0.0)) for x, y in hex_poly(HEX_R)]
    lx, ly = cam.px(LAND)
    front = cam.px((0.0, -S3 / 2 * HEX_R, 0.0))
    back = cam.px((0.0, S3 / 2 * HEX_R, 0.0))
    half = HEX_R - abs(LAND[1]) / S3 - 0.16                  # lawn half width on the baseline (rim grass excluded)
    return {
        "file": os.path.basename(out_path), "size": [W, H],
        "baselineY": round(ly, 1), "baselinePercentY": round(ly / H * 100, 2), "centerX": round(lx, 1),
        "slots": [[round(lx - SLOT_PX, 1), round(ly, 1)], [round(lx + SLOT_PX, 1), round(ly, 1)]],
        "landing": [round(lx, 1), round(ly, 1)],
        "lawnXAtBaseline": [round(cam.px(LAND + np.array([-half, 0, 0]))[0], 1), round(cam.px(LAND + np.array([half, 0, 0]))[0], 1)],
        "pxPerUnitAtBaseline": round(cam.fpx / cam.D, 2),
        "hexTopCorners": [[round(a, 1), round(b, 1)] for a, b in corners],
        "frontEdgeY": round(front[1], 1), "backEdgeY": round(back[1], 1),
        "cleanSky": [150, 360, 1050, round(back[1], 1)],
        "viewElevationAtBaselineDeg": round(PITCH + math.degrees(math.atan((LAND_V - 0.5) * H / cam.fpx)), 2),
        "lensMm": LENS,
        "use": "put each sprite's bottom-centre (bbox centerX, feetY) on a slot and scale about that point",
    }
