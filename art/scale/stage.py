"""The To Scale stage: a floating mint-meadow hex island in a soft blue sky.

1200 x 1300, opaque. One model unit is the cat's unit (ear tip ~1.09), and the
camera is set so the meadow at the landing point has exactly the sprites' scale:
a 768 px sprite drawn at 768 px on the 1200 px stage stands true to the grass.
Landing point (where a sprite's groundCenter goes) projects to (600, 1014) = 78 %.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import sdf
import studio
from sdf import cone, ellipsoid, extrude, plane, rot, sphere, sstep

W, H = 1200, 1300
LAND = np.array([0.0, -0.38, 0.0])       # world point where sprites stand
LAND_V = 0.78                            # its height in the frame
LENS = 120.0
PITCH = 12.2                             # camera pitch below horizontal, degrees
SPRITE_PX_PER_UNIT = 517.3               # the cat sprite's horizontal px per unit
S3 = math.sqrt(3.0)

MINT = "#17B890"
MINT_LIGHT = "#5BDCAE"
MINT_DEEP = "#0C8F72"


# --------------------------------------------------------------------------- helpers
def hex_poly(R):
    return [(R * math.cos(math.radians(a)), R * math.sin(math.radians(a))) for a in range(0, 360, 60)]


def hex_edge(x, y, R=1.0):
    """Distance inside a hex with vertices on the X axis (positive inside)."""
    return np.minimum(S3 / 2 * R - np.abs(y), (S3 * (R - np.abs(x)) - np.abs(y)) / 2)


def hex_rim(theta, R=1.0):
    k = (theta % (math.pi / 3)) - math.pi / 6
    return R * math.cos(math.pi / 6) / math.cos(k)


def wob(p, f, seed=0.0):
    x, y, z = p[:, 0] * f, p[:, 1] * f, p[:, 2] * f
    return (np.sin(x + 1.7 * np.sin(y * 0.9 + seed) + seed) + np.sin(y * 1.3 + 1.5 * np.sin(z * 1.1 + 2 * seed))
            + np.sin(z * 0.8 + 1.9 * np.sin(x * 1.2 + 3 * seed))) / 3.0


def lerp_col(a, b, t):
    a, b = np.array(studio.lin(a) if isinstance(a, str) else a), np.array(studio.lin(b) if isinstance(b, str) else b)
    return a[None, :] + (b - a)[None, :] * np.asarray(t)[:, None]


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
    ops = []
    ops.append(("add", extrude(hex_poly(0.972), 0.075, r=0.03, c=(0, 0, -0.100), tag="soil"), 0.0))
    ops.append(("add", extrude(hex_poly(1.0), 0.030, r=0.022, c=(0, 0, -0.030), tag="grass"), 0.012))
    # gentle swells at the back and sides, landing stays level
    for c, r in (((-0.55, 0.50, -0.030), (0.30, 0.24, 0.070)), ((0.60, 0.46, -0.030), (0.28, 0.22, 0.078)),
                 ((-0.82, -0.04, -0.025), (0.14, 0.17, 0.050)), ((0.05, 0.74, -0.030), (0.34, 0.12, 0.055))):
        ops.append(("add", ellipsoid(c, r, tag="grass"), 0.05))
    # turf lip: soft scallops hanging over the soil
    n = 40
    for i in range(n):
        th = 2 * math.pi * (i + rng.uniform(-0.3, 0.3)) / n
        rr = hex_rim(th) * 0.985
        r = rng.uniform(0.030, 0.052)
        ops.append(("add", sphere((rr * math.cos(th), rr * math.sin(th), -0.040 - r * 0.45), r, tag="grass"), 0.022))
    # rock underside
    ops.append(("add", ellipsoid((0, 0, -0.40), (0.86, 0.86, 0.33), tag="rock"), 0.03))
    ops.append(("add", ellipsoid((0.04, -0.02, -0.67), (0.56, 0.54, 0.30), tag="rock"), 0.05))
    ops.append(("add", ellipsoid((0.0, 0.03, -0.95), (0.30, 0.30, 0.27), tag="rock"), 0.05))
    for i in range(12):
        th = 2 * math.pi * (i + rng.uniform(-0.25, 0.25)) / 12
        rad = rng.uniform(0.60, 0.80)
        ops.append(("add", sphere((rad * math.cos(th), rad * math.sin(th), rng.uniform(-0.36, -0.26)), rng.uniform(0.15, 0.23), tag="rock"), 0.035))
    for i in range(8):
        th = 2 * math.pi * (i + rng.uniform(-0.25, 0.25)) / 8
        rad = rng.uniform(0.30, 0.50)
        ops.append(("add", sphere((rad * math.cos(th), rad * math.sin(th), rng.uniform(-0.76, -0.60)), rng.uniform(0.14, 0.20), tag="rock"), 0.035))
    lo = np.array([-1.14, -1.02, -1.30])
    hi = np.array([1.14, 1.02, 0.13])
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


def island_object(S, name="island", parent=None, detail=1.0):
    co, quads = S.mesh()
    e = sdf.quad_edges(quads, len(co))
    co = sdf.smooth(co, e, iters=2, lam=0.3)
    no = sdf.normals(co, quads)
    d_rock, d_soil, d_grass = S.dist(co, "rock"), S.dist(co, "soil"), S.dist(co, "grass")
    is_top = sstep(0.55, 0.85, no[:, 2]) * (d_grass < 0.03)
    amount = np.clip(1.0 - 0.55 * (d_soil < d_rock) - 0.9 * (d_grass < np.minimum(d_rock, d_soil) + 0.004), 0.05, 1.0)
    amount = amount * (1.0 - is_top)
    co, cutd = sdf.whittle(co, no, spacing=0.115, depth=(0.012, 0.028), seed=5, amount=amount, tilt=0.16)
    co = sdf.smooth(co, e, iters=1, lam=0.2)
    no = sdf.normals(co, quads)
    curv = sdf.blur(sdf.curvature(co, e, no), e, 1)
    x, y, z = co.T
    # rock: warm brown darkening downwards, faint strata
    t = sstep(-0.20, -1.15, z)
    strata = 0.5 + 0.5 * np.sin(z * 46.0 + 3.0 * wob(co, 3.0, 1.0))
    c0 = lerp_col("#8C5A3D", "#553629", np.clip(t + 0.16 * (strata - 0.5), 0, 1))
    # soil band
    m1 = np.minimum(0.014 - d_soil, z + 0.20)
    c1 = lerp_col("#C2713F", "#A4572F", sstep(-0.05, -0.17, z))
    # turf
    m2 = 0.011 - d_grass
    patch = 0.5 + 0.5 * wob(co, 4.2, 2.0)
    dl = np.sqrt(((x - LAND[0]) / 0.62) ** 2 + ((y - LAND[1]) / 0.36) ** 2)
    sun_spot = sstep(1.5, 0.2, dl)
    tone = np.clip(0.42 * patch + 0.50 * sun_spot + 0.08, 0, 1)
    c2 = lerp_col(MINT, MINT_LIGHT, tone)
    c2 = np.where((no[:, 2] < 0.35)[:, None], lerp_col(MINT_DEEP, MINT, patch), c2)   # lip sides a little deeper
    ob = studio.mesh_object(name, co, quads, parent=parent)
    studio.paint(ob, c0, [(c1, m1), (c2, m2)], curv=curv)
    return ob


# --------------------------------------------------------------------------- decor: stones and bushes
STONES = [
    ((-0.50, 0.60, 0.070), (0.150, 0.120, 0.112), 25), ((-0.33, 0.70, 0.040), (0.090, 0.080, 0.070), -15),
    ((-0.64, 0.46, 0.026), (0.050, 0.046, 0.042), 40),
    ((0.50, 0.62, 0.062), (0.132, 0.110, 0.100), -30), ((0.67, 0.45, 0.034), (0.072, 0.064, 0.056), 10),
    ((0.35, 0.73, 0.020), (0.040, 0.036, 0.032), 0),
    ((0.845, 0.02, 0.046), (0.084, 0.100, 0.072), 20), ((0.78, -0.15, 0.016), (0.032, 0.028, 0.026), 0),
    ((0.885, 0.15, 0.014), (0.026, 0.024, 0.022), 0),
    ((-0.855, -0.03, 0.050), (0.080, 0.092, 0.076), -25), ((-0.79, 0.12, 0.016), (0.030, 0.027, 0.025), 0),
    ((-0.52, -0.765, 0.020), (0.072, 0.052, 0.036), 35), ((-0.40, -0.815, 0.011), (0.022, 0.020, 0.018), 0),
    ((0.50, -0.780, 0.018), (0.062, 0.046, 0.032), -20), ((0.61, -0.70, 0.011), (0.023, 0.021, 0.019), 0),
    ((0.04, 0.83, 0.016), (0.034, 0.030, 0.026), 0),
]
BUSHES = [
    ((-0.71, 0.28), (0.105, 0.082, 0.070)), ((0.73, 0.25), (0.112, 0.088, 0.070)),
    ((-0.17, 0.80), (0.074, 0.058)), ((0.22, 0.81), (0.064, 0.052)), ((-0.36, -0.79), (0.040, 0.034)),
    ((0.40, -0.80), (0.036,)),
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
            ops.append(("add", sphere((bx + off * math.cos(ang), by + off * math.sin(ang), zc + r * 0.72), r, tag="bush"), 0.02 if i else 0.0))
            for j in range(3):  # leafy knuckles
                a2, e2 = rng.uniform(0, 2 * math.pi), rng.uniform(0.3, 1.2)
                d = np.array([math.cos(a2) * math.cos(e2), math.sin(a2) * math.cos(e2), math.sin(e2)])
                ops.append(("add", sphere(np.array([bx + off * math.cos(ang), by + off * math.sin(ang), zc + r * 0.72]) + d * r * 0.72, r * 0.46, tag="bush"), 0.018))
    lo = np.array([-1.05, -0.95, -0.06])
    hi = np.array([1.05, 0.98, 0.34])
    S = sdf.Sculpt(lo, hi, voxel)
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
    ground = surface_height(island, co[:, 0], co[:, 1])
    hgt = co[:, 2] - ground
    n1 = 0.5 + 0.5 * wob(co, 9.0, 3.0)
    c_stone = lerp_col("#8F8A86", "#D9D1C4", np.clip(0.25 + 4.5 * hgt + 0.3 * (n1 - 0.5), 0, 1))
    c_bush = lerp_col("#0A7F66", "#49D3A0", np.clip(0.10 + 5.0 * hgt * (0.6 + 0.4 * no[:, 2]) + 0.25 * (n1 - 0.5), 0, 1))
    c0 = np.where(stone[:, None], c_stone, c_bush)
    # moss creeping over the stone tops
    m1 = np.where(stone, (no[:, 2] - 0.72) * 0.03 + 0.012 * wob(co, 22.0, 5.0) - 0.004, -1.0)
    ob = studio.mesh_object("stage-decor", co, quads, parent=parent)
    studio.paint(ob, c0, [(studio.lin("#2FBE93"), m1)], curv=curv)
    return ob


# --------------------------------------------------------------------------- batched small meshes
class Batch:
    def __init__(self):
        self.v, self.f, self.c, self.n = [], [], [], 0

    def add(self, verts, faces, color):
        verts = np.asarray(verts, float)
        self.v.append(verts)
        col = np.asarray(color, float)
        self.c.append(np.broadcast_to(col, (len(verts), 3)) if col.ndim == 1 else col)
        self.f.extend([tuple(int(i) + self.n for i in face) for face in faces])
        self.n += len(verts)

    def object(self, name, material, parent=None):
        ob = studio.mesh_object(name, np.concatenate(self.v, 0), self.f, parent=parent, subsurf=0)
        studio.set_color(ob, "c0", np.concatenate(self.c, 0))
        ob.data.materials.append(material)
        return ob


def _ico():
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    v = np.array([p.co[:] for p in bm.verts])
    f = [tuple(q.index for q in face.verts) for face in bm.faces]
    bm.free()
    return v, f


def grass_object(island, parent=None, count=30000, seed=2):
    """Carved little blades: short lawn at the landing, longer and thicker to the rim."""
    rng = np.random.default_rng(seed)
    x = rng.uniform(-1.0, 1.0, count * 3)
    y = rng.uniform(-0.9, 0.9, count * 3)
    edge = hex_edge(x, y, 0.985)
    dl = np.sqrt(((x - LAND[0]) / 0.56) ** 2 + ((y - LAND[1]) / 0.33) ** 2)
    far = sstep(0.85, 2.1, dl)
    keep = (edge > 0.004) & (rng.uniform(0, 1, len(x)) < 0.22 + 0.78 * far)
    x, y, edge, far = x[keep][:count], y[keep][:count], edge[keep][:count], far[keep][:count]
    n = len(x)
    z = surface_height(island, x, y) - 0.004
    h = (0.016 + 0.078 * far * rng.uniform(0.45, 1.0, n) + 0.034 * sstep(0.16, 0.01, edge)) * rng.uniform(0.8, 1.2, n)
    w = h * rng.uniform(0.20, 0.32, n) + 0.004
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
    # colour: deep at the root, sunny at the tip, patches across the meadow
    P = np.stack([x, y, z], 1)
    patch = 0.5 + 0.5 * wob(P, 4.2, 2.0)
    tip = lerp_col(MINT, "#8CEBC0", np.clip(0.30 + 0.5 * patch + rng.uniform(-0.15, 0.15, n), 0, 1))
    tip = tip + (np.array(studio.lin("#D9F27A")) - tip) * (rng.uniform(0, 1, n) < 0.10)[:, None] * 0.45
    root = lerp_col(MINT_DEEP, MINT, patch) * 0.80
    col = np.zeros((n, 13, 3))
    for i, t in enumerate(ts):
        col[:, i * 4:(i + 1) * 4, :] = (root + (tip - root) * t)[:, None, :]
    col[:, 12, :] = tip
    ob = studio.mesh_object("stage-grass", verts.reshape(-1, 3), faces, parent=parent, subsurf=0)
    studio.set_color(ob, "c0", col.reshape(-1, 3))
    ob.data.materials.append(leaf_mat("grass", rough=0.5, sss=0.25))
    return ob


FLOWER_SPOTS = [  # (x, y, radius of patch, count, palette index)
    (-0.62, 0.36, 0.10, 7, 0), (-0.40, 0.58, 0.07, 4, 1), (0.60, 0.33, 0.10, 7, 2), (0.42, 0.74, 0.06, 4, 0),
    (0.80, -0.10, 0.06, 4, 1), (-0.82, -0.14, 0.06, 5, 2), (-0.58, -0.66, 0.08, 6, 0), (0.56, -0.64, 0.08, 6, 1),
    (-0.02, 0.70, 0.12, 6, 2), (-0.30, 0.34, 0.09, 3, 1), (0.30, 0.42, 0.09, 3, 0), (-0.74, 0.60, 0.05, 3, 2),
    (0.70, -0.38, 0.07, 3, 0), (-0.70, -0.42, 0.07, 3, 1),
]
PETALS = [("#FFFFFF", "#FFC21A"), ("#FF8FB8", "#FFE08A"), ("#B9A6FF", "#FFD25E")]


def flowers_object(island, parent=None, seed=6):
    rng = np.random.default_rng(seed)
    iv, ifc = _ico()
    B = Batch()
    for sx, sy, rad, cnt, pal in FLOWER_SPOTS:
        petal_c, eye_c = np.array(studio.lin(PETALS[pal][0])), np.array(studio.lin(PETALS[pal][1]))
        for _ in range(cnt):
            a, d = rng.uniform(0, 2 * math.pi), rad * math.sqrt(rng.uniform(0, 1))
            x, y = sx + d * math.cos(a), sy + d * math.sin(a)
            if hex_edge(np.array([x]), np.array([y]), 0.96)[0] < 0:
                continue
            z = float(surface_height(island, np.array([x]), np.array([y]))[0])
            hgt = rng.uniform(0.045, 0.085)
            size = rng.uniform(0.018, 0.027)
            tilt = np.array([rng.uniform(-0.25, 0.25), rng.uniform(-0.45, -0.05), 1.0])   # face the viewer a little
            tilt /= np.linalg.norm(tilt)
            head = np.array([x, y, z + hgt]) + tilt * 0.0
            # stem
            u = np.cross(tilt, (1.0, 0.0, 0.0))
            u /= np.linalg.norm(u)
            v = np.cross(tilt, u)
            ring0 = [np.array([x, y, z - 0.005]) + 0.0032 * (math.cos(t) * u + math.sin(t) * v) for t in np.linspace(0, 2 * math.pi, 5)[:-1]]
            ring1 = [head + 0.0026 * (math.cos(t) * u + math.sin(t) * v) for t in np.linspace(0, 2 * math.pi, 5)[:-1]]
            B.add(ring0 + ring1, [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], studio.lin("#2FA77F"))
            # petals around the eye, lying in the plane facing `tilt`
            for k in range(5):
                ang = 2 * math.pi * k / 5 + rng.uniform(-0.1, 0.1)
                dirv = math.cos(ang) * u + math.sin(ang) * v
                M = np.stack([dirv * size * 0.62, np.cross(tilt, dirv) * size * 0.40, tilt * size * 0.16], 1)
                B.add(iv @ M.T + head + dirv * size * 0.62 + tilt * size * 0.05, ifc, petal_c * rng.uniform(0.94, 1.0))
            B.add(iv * (size * 0.34) * np.array([1, 1, 0.8]) @ np.stack([u, v, tilt], 1).T + head + tilt * size * 0.14, ifc, eye_c)
    return B.object("stage-flowers", leaf_mat("petal", rough=0.45, sss=0.15), parent=parent)


# --------------------------------------------------------------------------- clouds and far islands
def cloud_object(name, centre, width, seed, puffs=7, parent=None, material=None, flat=0.55):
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
    co[:, 2] *= flat + 0.45
    ob = studio.mesh_object(name, co, quads, parent=parent)
    ob.location = Vector(centre)
    ob.data.materials.append(material)
    return ob


def tiny_trees(island, B, rng, count=7, scale=1.0):
    iv, ifc = _ico()
    for _ in range(count):
        a, d = rng.uniform(0, 2 * math.pi), 0.70 * math.sqrt(rng.uniform(0.05, 1))
        x, y = d * math.cos(a), d * math.sin(a)
        z = float(surface_height(island, np.array([x]), np.array([y]))[0])
        hgt = rng.uniform(0.22, 0.40) * scale
        r = hgt * rng.uniform(0.40, 0.52)
        B.add(iv * np.array([0.022, 0.022, hgt * 0.5]) * scale + np.array([x, y, z + hgt * 0.4]), ifc, studio.lin("#7A4A30"))
        B.add(iv * np.array([r, r, r * 1.15]) + np.array([x, y, z + hgt]), ifc, np.array(studio.lin("#16A27C")) * rng.uniform(0.85, 1.15))
        B.add(iv * np.array([r * 0.7, r * 0.7, r * 0.8]) + np.array([x + r * 0.2, y - r * 0.3, z + hgt + r * 0.6]), ifc, studio.lin("#3FCB9A"))


# --------------------------------------------------------------------------- scene
def build(scene, preview=False):
    cam = Camera(scene)
    backdrop(scene)
    studio.sun()
    sky_col = studio.lin("#A9D8F8")
    root = studio.empty("stage")
    wood = studio.painted_wood("stage-paint", edge=0.004, wobble=0.010, wear=0.38, detail_scale=0.55, rough=0.6, coat=0.10)
    S = island_sculpt(voxel=0.010 if preview else 0.007)
    isl = island_object(S, parent=root)
    isl.data.materials.append(wood)
    dec = decor_object(S, voxel=0.008 if preview else 0.0055, parent=root)
    dec.data.materials.append(wood)
    grass_object(S, parent=root, count=12000 if preview else 30000)
    flowers_object(S, parent=root)
    # fill and rim to match the sprite rig
    c = Vector((0.0, 0.0, 0.3))
    studio.area("rim", c + Vector((2.6, 3.4, 2.2)), c, 260.0, (0.72, 0.85, 1.0), 2.2)
    # distant islands: the same carving, small and hazy, with tiny trees
    far_specs = [(0.118, 0.455, 22.0, 200, 0.42, 30.0, 3), (0.905, 0.335, 31.0, 150, 0.56, -20.0, 5),
                 (0.945, 0.600, 19.0, 110, 0.36, 75.0, 8)]
    for i, (u, v, depth, wpx, haze, yawd, seed) in enumerate(far_specs):
        s = cam.size(wpx, depth) / 2.0
        p = cam.place(u, v, depth)
        ob = bpy.data.objects.new("far-island-%d" % i, isl.data)
        studio.link(ob)
        m = ob.modifiers.new("subsurf", "SUBSURF")
        m.levels = m.render_levels = 0
        ob.location, ob.scale, ob.rotation_euler = Vector(p), (s, s, s), (0.0, 0.0, math.radians(yawd))
        ob.material_slots[0].link = "OBJECT"
        ob.material_slots[0].material = hazed(wood, sky_col, haze)
        B = Batch()
        tiny_trees(S, B, np.random.default_rng(seed), count=6)
        t = B.object("far-trees-%d" % i, hazed(leaf_mat("far-leaf-%d" % i), sky_col, haze))
        t.location, t.scale, t.rotation_euler = Vector(p), (s, s, s), (0.0, 0.0, math.radians(yawd))
    # clouds: (u, v, depth, width px, haze, seed)
    cm = cloud_mat()
    clouds = [(0.065, 0.955, 6.3, 470, 0.0, 1), (0.955, 0.975, 6.6, 420, 0.0, 2), (0.50, 1.045, 7.0, 520, 0.0, 3),
              (0.14, 0.630, 17.0, 300, 0.30, 4), (0.87, 0.505, 21.0, 330, 0.36, 5), (0.30, 0.215, 30.0, 210, 0.50, 6),
              (0.735, 0.130, 34.0, 250, 0.55, 7), (0.050, 0.270, 27.0, 190, 0.46, 8), (0.60, 0.415, 44.0, 150, 0.66, 9)]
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
    corners = [cam.px((x, y, 0.0)) for x, y in hex_poly(1.0)]
    lx, ly = cam.px(LAND)
    front = cam.px((0.0, -S3 / 2, 0.0))
    back = cam.px((0.0, S3 / 2, 0.0))
    return {
        "file": os.path.basename(out_path), "size": [W, H],
        "landing": [round(lx, 1), round(ly, 1)], "landingPercentY": round(ly / H * 100, 2),
        "pxPerUnitAtLanding": round(cam.fpx / cam.D, 2),
        "spriteScale": "draw a 768 px sprite at 768 px on the 1200 px stage (64 % of stage width) for true scale",
        "hexTopCorners": [[round(a, 1), round(b, 1)] for a, b in corners],
        "frontEdgeY": round(front[1], 1), "backEdgeY": round(back[1], 1),
        "viewElevationAtLandingDeg": round(PITCH + math.degrees(math.atan((LAND_V - 0.5) * H / cam.fpx)), 2),
        "lensMm": LENS,
    }
