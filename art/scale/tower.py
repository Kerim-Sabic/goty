"""A storybook observation tower, 300 m tall: a cream fluted shaft with a spiral of
little windows, a saucer pod with a lit window band under a coral roof, a striped mast
with a gold ball, on a round arcade and a small plaza ringed with tiny trees that give
away its size. Model units: 1.0 tall, standing on z = 0. An original design, not a real
landmark."""
import math

import numpy as np

import sdf
import studio
from sdf import lathe, sphere, sstep, tri, tube

HEIGHT_M = 300.0
CREAM, STONE, PAVING, CORAL, TEAL, GOLD, WHITE, MINT = "#F7F1E4", "#EFE3CC", "#DDD5C6", "#FF5B4A", "#12506B", "#FFC21A", "#FFFFFF", "#22BF94"
SHAFT_Z = np.array([0.012, 0.030, 0.070, 0.140, 0.300, 0.520, 0.622])
SHAFT_R = np.array([0.086, 0.074, 0.056, 0.043, 0.034, 0.0285, 0.0275])
BAND = (0.6495, 0.6755)          # the pod's window band
N_WIN = 22                       # lit windows round the pod
DOOR_TH = -math.pi / 2           # the door faces the viewer


def wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


def build(voxel=0.0019):
    root = studio.empty("tower")
    shaft = [(0.0, SHAFT_Z[0])] + list(zip(SHAFT_R, SHAFT_Z)) + [(0.0, SHAFT_Z[-1])]
    pod = [(0.0, 0.606), (0.030, 0.606), (0.074, 0.628), (0.094, 0.648), (0.094, 0.676), (0.086, 0.686), (0.0, 0.686)]
    roof = [(0.0, 0.684), (0.090, 0.684), (0.072, 0.704), (0.046, 0.716), (0.042, 0.734), (0.024, 0.748), (0.0, 0.748)]
    mast = [(0.0, 0.744), (0.0170, 0.744), (0.0150, 0.800), (0.0105, 0.880), (0.0072, 0.960), (0.0064, 0.985), (0.0, 0.985)]
    plaza = [(0.0, 0.0), (0.170, 0.0), (0.170, 0.010), (0.160, 0.016), (0.0, 0.016)]
    arcade = [(0.0, 0.014), (0.108, 0.014), (0.108, 0.034), (0.102, 0.040), (0.0, 0.040)]     # a low round hall at the foot
    canopy = [(0.0, 0.038), (0.114, 0.038), (0.116, 0.043), (0.080, 0.058), (0.0, 0.058)]     # its coral roof
    collar = [(0.0, 0.586), (0.045, 0.586), (0.050, 0.593), (0.045, 0.600), (0.0, 0.600)]     # a ring under the pod
    ops = [("add", lathe(plaza, tag="plaza"), 0.0), ("add", lathe(shaft, tag="shaft"), 0.004),
           ("add", lathe(arcade, tag="arcade"), 0.002), ("add", lathe(canopy, tag="canopy"), 0.002),
           ("add", lathe(collar, tag="collar"), 0.003),
           ("add", lathe(pod, tag="pod"), 0.004), ("add", lathe(roof, tag="roof"), 0.002),
           ("add", lathe(mast, tag="mast"), 0.003), ("add", sphere((0, 0, 0.9895), 0.0105, tag="ball"), 0.002)]
    # carved flutes running up the shaft
    zs = np.linspace(0.085, 0.572, 14)
    rs = np.interp(zs, SHAFT_Z, SHAFT_R) + 0.0024
    for i in range(10):
        th = 2 * math.pi * (i + 0.5) / 10
        pts = np.stack([rs * math.cos(th), rs * math.sin(th), zs], 1)
        ops.append(("cut", tube(pts, 0.0068, tag="flute"), 0.002))
    S = sdf.sculpt_of(ops, voxel, margin=0.012)
    co, quads, no, curv = sdf.carve(S, iters=2, lam=0.25)
    x, y, z = co.T
    rad = np.hypot(x, y)
    th = np.arctan2(y, x)
    tags = ("plaza", "shaft", "pod", "roof", "mast", "ball", "arcade", "canopy", "collar")
    D = np.stack([S.dist(co, t) for t in tags], 1)
    part = D.argmin(1)
    is_ = {t: part == i for i, t in enumerate(tags)}

    c0 = np.empty((len(co), 3))
    c0[:] = studio.lin(CREAM)
    c0[is_["plaza"]] = studio.lin(PAVING)
    c0[is_["arcade"]] = studio.lin(STONE)
    c0[is_["mast"]] = studio.lin(WHITE)
    c0[is_["ball"]] = studio.lin(GOLD)
    # the shaft warms towards its foot
    foot = (sstep(0.30, 0.04, z) * is_["shaft"])[:, None]
    c0 = c0 + (np.array(studio.lin(STONE)) - c0) * foot * 0.8
    # layer 1: a ring of lawn on the plaza, open where the path meets the door
    door_arc = np.abs(wrap(th - DOOR_TH)) * rad
    m1 = np.where(is_["plaza"] & (no[:, 2] > 0.5), np.minimum(np.minimum(rad - 0.121, 0.158 - rad), door_arc - 0.012), -0.02)
    # layer 2: coral roofs and mast stripes
    stripes = (tri((z - 0.744) / 0.052 + 0.25) - 0.5) * 0.026
    m2 = np.where(is_["roof"] | is_["canopy"], 0.02, np.where(is_["mast"] & (z > 0.752), stripes, -0.02))
    # layer 3: the lit window band, the spiral of shaft windows, the arches of the hall
    band = np.minimum(z - BAND[0], BAND[1] - z)
    m_band = np.where(is_["pod"] & (rad > 0.085), band, -0.02)
    step = 2 * math.pi / N_WIN
    lit = (np.abs((th / step) % 1.0 - 0.5) < 0.30) & (band > 0.0045)
    m3 = m_band.copy()
    c3 = np.where(lit[:, None], np.array(studio.lin("#FFD76A")), np.array(studio.lin(TEAL)))
    r_at = np.interp(z, SHAFT_Z, SHAFT_R)
    for k in range(13):
        zk, thk = 0.100 + 0.038 * k, math.radians(-90.0 + 47.0 * k)
        arc = np.abs(wrap(th - thk)) * r_at
        m3 = np.maximum(m3, np.where(is_["shaft"], 0.0052 - np.hypot(arc, (z - zk) / 1.8), -0.02))
    for k in range(12):
        arc = np.abs(wrap(th - DOOR_TH - k * math.pi / 6)) * rad
        half, top = (0.0085, 0.0335) if k == 0 else (0.0058, 0.0310)
        arch = np.minimum(half - arc, np.minimum(z - 0.0175, top - z - 0.7 * arc))
        m3 = np.maximum(m3, np.where(is_["arcade"] & (rad > 0.100), arch, -0.02))

    gloss = np.full(len(co), 0.25)
    gloss[is_["roof"] | is_["canopy"]] = 0.55
    gloss[is_["ball"]] = 1.0
    gloss[m_band > 0] = 1.0
    tower = studio.mesh_object("tower-body", co, quads, parent=root)
    studio.paint(tower, c0, [(studio.lin(MINT), m1), (studio.lin(CORAL), m2), (c3, m3)], gloss=gloss, curv=curv)
    tower.data.materials.append(studio.painted_wood("tower-paint", edge=0.0010, wobble=0.0016, rough=0.5, coat=0.18, wear=0.30,
                                                   detail_scale=1.6))

    # tiny round trees on the lawn ring: each about five storeys tall
    iv, ifc = studio.ico(2)
    B = studio.Batch()
    rng = np.random.default_rng(2)
    for i in range(14):
        a = 2 * math.pi * (i + rng.uniform(-0.25, 0.25)) / 14
        if abs(wrap(a - DOOR_TH)) < 0.30:
            continue                                               # keep the path to the door open
        r = rng.uniform(0.130, 0.150)
        s = rng.uniform(0.011, 0.017)
        p = np.array([r * math.cos(a), r * math.sin(a), 0.016])
        B.add(iv * np.array([0.0022, 0.0022, s * 0.8]) + p + np.array([0, 0, s * 0.7]), ifc, studio.lin("#7A4A30"))
        B.add(iv * np.array([s, s, s * 1.15]) + p + np.array([0, 0, s * 2.0]), ifc, np.array(studio.lin("#16A27C")) * rng.uniform(0.85, 1.15))
        B.add(iv * (s * 0.62) + p + np.array([s * 0.25, -s * 0.3, s * 2.55]), ifc, studio.lin("#45CFA0"))
    trees = B.object("tower-trees", studio.color_mat("tower-leaf", rough=0.6), parent=root)

    refs = {"top": (0.0, 0.0, float(z.max())), "groundCenter": (0.0, 0.0, 0.0), "podCenter": (0.0, 0.0, 0.662)}
    real = {"heightM": HEIGHT_M, "widthM": round(0.34 * HEIGHT_M / float(z.max()), 1), "metersPerUnit": HEIGHT_M / float(z.max()),
            "reference": "ground to the gold ball = 300 m"}
    return {"objects": [tower, trees], "refs": refs, "real": real, "root": root}
