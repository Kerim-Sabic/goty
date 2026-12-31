"""A cheerful little sunny-yellow car with a cream cabin, carved and painted like a
wooden toy: bug-eye headlights, a smiling nose, whitewall tyres, chrome bumpers.
Sculpted in metres (about 3.5 m long, 1.5 m tall), shown three-quarter like the cat."""
import math

import bpy
import numpy as np

import sdf
import studio
from sdf import Frame, box, cone, ellipsoid, inter, plane, rot, sphere, sstep, torus, tube

YAW = -35.0
U = 1.0 / 3.0                    # model units per metre
BODY, BODY_LIGHT, CREAM, SEAM, BUTTON = "#FFBB0A", "#FFD24A", "#FFF1D8", "#B5760A", "#FF5B4A"
GLASS, GLASS_SKY, GLINT = "#16304C", "#5F97C4", "#D9F0FF"
TYRE, HUB = "#23262F", "#F2ECE0"
CHROME = (0.82, 0.84, 0.88)
WS_P, WS_N = np.array([0.74, 0.0, 0.92]), np.array([0.80, 0.0, 0.60])       # windscreen plane
RW_P, RW_N = np.array([-1.22, 0.0, 0.95]), np.array([-0.88, 0.0, 0.47])     # rear window plane
WS_N, RW_N = WS_N / np.linalg.norm(WS_N), RW_N / np.linalg.norm(RW_N)
WHEEL_X, WHEEL_Y, WHEEL_Z = 1.10, 0.70, 0.325
LAMP, LAMP_R, LENS_DX = (1.50, 0.52, 0.76), 0.16, 0.105


def rr(px, py, cx, cy, hw, hh, rad):
    """Signed distance to a 2D rounded rectangle (negative inside)."""
    qx, qy = np.abs(px - cx) - (hw - rad), np.abs(py - cy) - (hh - rad)
    return np.hypot(np.maximum(qx, 0.0), np.maximum(qy, 0.0)) + np.minimum(np.maximum(qx, qy), 0.0) - rad


def glass(P, on_cabin):
    """Signed mask (metres, > 0 = glass) of the painted windows."""
    x, y, z = P.T
    d_ws = -((P - WS_P) @ WS_N)        # > 0 behind the windscreen plane
    d_rw = -((P - RW_P) @ RW_N)
    win = np.minimum(-rr(x, z, 0.16, 1.135, 0.36, 0.165, 0.07), d_ws - 0.13)                      # front door glass
    win = np.maximum(win, np.minimum(-rr(x, z, -0.66, 1.135, 0.36, 0.165, 0.07), d_rw - 0.13))    # rear side glass
    m_side = np.where(np.abs(y) > 0.58, win, -0.05)
    m_front = np.where(np.abs(d_ws) < 0.05, -rr(y, z, 0.0, 1.14, 0.56, 0.18, 0.08), -0.05)
    m_rear = np.where(np.abs(d_rw) < 0.05, -rr(y, z, 0.0, 1.14, 0.56, 0.17, 0.08), -0.05)
    return np.where(on_cabin, np.maximum.reduce([m_side, m_front, m_rear]), -0.05)


def lens_material():
    """Headlamp lens: warm glass with fine vertical flutes and a glowing heart."""
    mat = bpy.data.materials.new("car-lens")
    N = studio.Nodes(mat.node_tree)
    p = N.sep(N.new("ShaderNodeTexCoord").outputs["Object"])
    r = N.math("SQRT", N.math("ADD", N.math("MULTIPLY", p[1], p[1]), N.math("MULTIPLY", p[2], p[2])))
    col = N.mix(N.sstep(0.15, 0.95, r), studio.lin("#FFFDF4"), studio.lin("#FFE7A0"))
    flute = N.math("MULTIPLY", N.math("ADD", N.math("SINE", N.math("MULTIPLY", p[1], 40.0)), 1.0), 0.5)
    col = N.mix(N.math("MULTIPLY", flute, 0.22), col, studio.lin("#C99A45"), "MULTIPLY")
    bsdf = N.principled(Base_Color=col, Roughness=0.05, Coat_Weight=1.0, Coat_Roughness=0.02)
    N.put(bsdf.inputs["Emission Color"], col)
    N.put(bsdf.inputs["Emission Strength"], N.mixf(N.sstep(0.75, 0.10, r), 0.22, 0.85))
    N.surface(bsdf.outputs[0])
    return mat


def ring(R, r, nu=56, nv=14):
    """Torus around the X axis as (vertices, quads)."""
    u = np.linspace(0.0, 2.0 * math.pi, nu, endpoint=False)[:, None]
    v = np.linspace(0.0, 2.0 * math.pi, nv, endpoint=False)[None, :]
    rad = R + r * np.cos(v)
    verts = np.stack([np.broadcast_to(r * np.sin(v), (nu, nv)), rad * np.cos(u), rad * np.sin(u)], -1).reshape(-1, 3)
    faces = [(i * nv + j, ((i + 1) % nu) * nv + j, ((i + 1) % nu) * nv + (j + 1) % nv, i * nv + (j + 1) % nv)
             for i in range(nu) for j in range(nv)]
    return verts, faces


def piece(shape, voxel):
    """A small smooth part sculpted on its own (metres in, model units out)."""
    co, quads, _, _ = sdf.carve(sdf.sculpt_of([("add", shape, 0.0)], voxel, margin=0.03), iters=3, lam=0.4, scale=U)
    return co, quads


def build(voxel=0.011):
    root = studio.empty("car")
    root.rotation_euler = (0.0, 0.0, math.radians(YAW))
    Rroot = rot(rz=YAW)
    cabin = inter(inter(box((-0.24, 0, 1.07), (0.98, 0.70, 0.42), r=0.22), plane(WS_P, WS_N), 0.06),
                  plane(RW_P, RW_N), 0.06, tag="cabin")
    ops = [("add", ellipsoid((0.0, 0, 0.58), (1.70, 0.84, 0.34), tag="body"), 0.0),
           ("add", box((0.0, 0, 0.50), (1.62, 0.80, 0.25), r=0.17, tag="body"), 0.10),
           ("add", box((0.98, 0, 0.66), (0.60, 0.74, 0.19), r=0.16, tag="body"), 0.10),       # bonnet
           ("add", box((-1.25, 0, 0.66), (0.36, 0.74, 0.19), r=0.16, tag="body"), 0.10),      # boot
           ("add", cabin, 0.09)]
    for s in (-1, 1):
        ops.append(("add", cone((0.50, s * 0.70, 1.00), (0.50, s * 0.84, 1.02), 0.030, 0.034, tag="mirror"), 0.02))
        ops.append(("add", ellipsoid((0.50, s * 0.87, 1.03), (0.045, 0.060, 0.070), tag="mirror"), 0.02))
        ops.append(("add", sphere((LAMP[0], s * LAMP[1], LAMP[2]), LAMP_R, tag="body"), 0.035))             # bug-eye pod
        for x in (-WHEEL_X, WHEEL_X):
            ops.append(("add", ellipsoid((x, s * 0.76, 0.50), (0.56, 0.13, 0.42), tag="body"), 0.05))       # arch flare
    for s in (-1, 1):
        for x in (-WHEEL_X, WHEEL_X):
            ops.append(("cut", cone((x, s * 1.00, WHEEL_Z + 0.01), (x, s * 0.50, WHEEL_Z + 0.01), 0.40, 0.40, tag="arch"), 0.02))
    for s in (-1, 1):
        for x in (-WHEEL_X, WHEEL_X):
            ops.append(("add", torus((0, 0, 0), 0.205, 0.118, frame=Frame(rot(rx=90.0), t=(x, s * WHEEL_Y, WHEEL_Z)), tag="tyre"), 0.0))
            ops.append(("add", ellipsoid((x, s * 0.715, WHEEL_Z), (0.160, 0.110, 0.160), tag="hub"), 0.006))
            ops.append(("add", ellipsoid((x, s * 0.812, WHEEL_Z), (0.066, 0.034, 0.066), tag="button"), 0.004))
    S = sdf.sculpt_of(ops, voxel, margin=0.04)

    def amount(co, no):
        P = co / U
        soft = np.minimum.reduce([S.dist(P, t) for t in ("tyre", "hub", "button", "mirror")])
        g = glass(P, S.dist(P, "cabin") < 0.03)
        return np.clip(soft / 0.05, 0.0, 1.0) * (1.0 - sstep(-0.04, 0.0, g))

    co, quads, no, curv = sdf.carve(S, scale=U, facets=dict(spacing=0.10, depth=(0.0004, 0.0010), seed=4, tilt=0.04),
                                    amount=amount, gate=amount)
    P = co / U
    x, y, z = P.T
    tags = ("body", "cabin", "tyre", "hub", "button", "mirror")
    D = np.stack([S.dist(P, t) for t in tags], 1)
    D[:, 0] = np.maximum(D[:, 0], -S.dist(P, "arch", mode="cut"))      # the wheel arches are cut out of the body
    part = D.argmin(1)
    is_ = {t: part == i for i, t in enumerate(tags)}
    on_cabin = D[:, 1] < 0.03

    # base colours per part; the yellow lightens on the sunny upper surfaces
    body, light = np.array(studio.lin(BODY)), np.array(studio.lin(BODY_LIGHT))
    c0 = body[None, :] + (light - body)[None, :] * (0.55 * sstep(0.45, 0.95, z) * sstep(0.1, 0.8, no[:, 2]))[:, None]
    for t, col in (("tyre", TYRE), ("hub", HUB), ("button", BUTTON)):
        c0[is_[t]] = studio.lin(col)

    # layer 1 (cream): the whole cabin from its foot upwards, and a whitewall ring on each tyre
    m1 = np.where(on_cabin, D[:, 0] - 0.05, -0.05)
    tyre_r = np.hypot(np.abs(x) - WHEEL_X, z - WHEEL_Z)
    m1 = np.maximum(m1, np.where(is_["tyre"] & (np.abs(y) > 0.735), np.minimum(tyre_r - 0.205, 0.247 - tyre_r), -0.05))
    # layer 2: glass, bluer towards the sky, with painted glints
    m2 = glass(P, on_cabin)
    dark, sky, glint = (np.array(studio.lin(c)) for c in (GLASS, GLASS_SKY, GLINT))
    c2 = dark[None, :] + (sky - dark)[None, :] * (0.8 * sstep(0.95, 1.33, z))[:, None]
    g_side = ((x - 0.6 * (z - 1.135) - 0.30 + 0.41) % 0.82) - 0.41          # same slanted stroke on both side windows
    g_front = y + 0.45 * (z - 1.14) + 0.20
    stroke = np.where(np.abs(y) > 0.58,
                      np.maximum(sstep(0.040, 0.022, np.abs(g_side)), sstep(0.016, 0.006, np.abs(g_side + 0.10))),
                      np.maximum(sstep(0.050, 0.028, np.abs(g_front)), sstep(0.018, 0.007, np.abs(g_front - 0.12))))
    c2 = c2 + (glint[None, :] - c2) * (0.55 * stroke)[:, None]
    # layer 3: crisp lines: door seams and a smile under the nose
    seam = np.maximum(0.008 - np.abs(x - 0.56), 0.008 - np.abs(x + 0.52))
    seam = np.minimum(seam, np.minimum(z - 0.33, 0.86 - z))
    m_seam = np.where(is_["body"] & (np.abs(y) > 0.6), seam, -0.05)
    smile = 0.545 - 0.06 * (1.0 - np.clip(y / 0.36, -1, 1) ** 2)
    m_smile = np.where((no[:, 0] > 0.45) & (x > 1.2) & is_["body"], np.minimum(0.016 - np.abs(z - smile), 0.36 - np.abs(y)), -0.05)
    m3 = np.maximum(m_seam, m_smile)
    c3 = np.where((m_smile > m_seam)[:, None], np.array(studio.lin("ink")), np.array(studio.lin(SEAM)))

    gloss = np.full(len(co), 0.52)
    gloss[is_["tyre"]] = 0.04
    gloss[is_["hub"]] = 0.70
    gloss[is_["button"]] = 0.85
    gloss[m2 > 0] = 1.0
    curv = np.where(m2 > -0.02, 0.0, curv)      # no worn edges on the glass
    car = studio.mesh_object("car-body", co, quads, parent=root)
    studio.paint(car, c0, [(studio.lin(CREAM), m1 * U), (c2, m2 * U), (c3, m3 * U)], gloss=gloss, curv=curv)
    car.data.materials.append(studio.painted_wood("car-paint", wobble=0.002, rough=0.45, coat=0.30, wear=0.20))

    # chrome: wrap-around bumpers, headlamp rims, door handles
    chrome = studio.Batch()
    for sx in (1, -1):
        path = sdf.spline([(sx * 1.50, -0.86, 0.40), (sx * 1.60, -0.80, 0.40), (sx * 1.672, -0.63, 0.40), (sx * 1.675, -0.30, 0.40),
                           (sx * 1.675, 0.30, 0.40), (sx * 1.672, 0.63, 0.40), (sx * 1.60, 0.80, 0.40), (sx * 1.50, 0.86, 0.40)], n=40)
        chrome.add(*piece(tube(path, 0.062), 0.009), CHROME)
    rv, rf = ring(0.1207, 0.021)
    for s in (-1, 1):
        chrome.add((rv + np.array([LAMP[0] + LENS_DX, s * LAMP[1], LAMP[2]])) * U, rf, CHROME)
        hpt = S.hit((0.30, s * 1.3, 0.70), (0.0, -s, 0.0), 1.0)
        if hpt is not None:
            yy = float(hpt[1]) + s * 0.012
            chrome.add(*piece(cone((0.22, yy, 0.70), (0.38, yy, 0.70), 0.019, 0.019), 0.005), CHROME)
    chrome_ob = chrome.object("car-chrome", studio.metal("car-chrome", rough=0.14), parent=root)

    lens_mat = lens_material()
    lenses = []
    for s in (-1, 1):
        ob = studio.uv_sphere("car-lens", 1.0, 48, 24, parent=root)
        ob.location = (U * (LAMP[0] + LENS_DX), U * s * LAMP[1], U * LAMP[2])
        ob.scale = (U * 0.060, U * 0.112, U * 0.112)
        ob.data.materials.append(lens_mat)
        lenses.append(ob)

    def W_(p):
        return (np.asarray(p, float) * U) @ Rroot.T

    top = P[np.argmax(z)]
    length = 2.0 * (1.675 + 0.062)
    refs = {"top": W_(top), "groundCenter": W_((0, 0, 0)), "roofCenter": W_((-0.25, 0, float(z.max())))}
    real = {"heightM": round(float(z.max()), 2), "lengthM": round(length, 2),
            "widthM": round(float(y.max() - y.min()), 2), "metersPerUnit": 1.0 / U,
            "reference": "bumper to bumper = %.2f m" % length}
    return {"objects": [car, chrome_ob] + lenses, "refs": refs, "real": real, "root": root}
