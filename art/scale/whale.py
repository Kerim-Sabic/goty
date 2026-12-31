"""A blue whale as a carved, painted wooden toy: chubby ocean-blue body, cream throat
with carved pleats, a long smile, bead eyes, raised flukes and a little porcelain spout.
Model units: about 1.7 long, resting on z = 0. Real length 25 m, snout to flukes."""
import math

import numpy as np
from mathutils import Matrix

import sdf
import studio
from sdf import FRONT, Frame, ellipsoid, extrude, plane, rot, sphere, sstep, tube

YAW = -32.0
LENGTH_M = 25.0
BLUE, BLUE_LIGHT, BLUE_DEEP, DAPPLE, BELLY, PLEAT = "#1D6FCB", "#4C9BE8", "#0F4E9A", "#86C3F6", "#FFF4DF", "#D3B98E"
EYE_R = 0.040
MOUTH_XZ = [(0.735, 0.232), (0.66, 0.215), (0.55, 0.205), (0.44, 0.210), (0.375, 0.232), (0.345, 0.268)]


def normal_at(S, p):
    h = S.voxel * 1.5
    g = np.array([S.sample((p + d)[None])[0] - S.sample((p - d)[None])[0] for d in np.eye(3) * h])
    return g / np.linalg.norm(g)


def build(voxel=0.004):
    root = studio.empty("whale")
    root.rotation_euler = (0.0, 0.0, math.radians(YAW))
    Rroot = rot(rz=YAW)
    e = math.radians(studio.SPRITE_ELEV)
    to_cam = np.array([0.0, -math.cos(e), math.sin(e)]) @ Rroot      # direction to the camera, in model space

    S = sdf.Sculpt((-1.04, -0.42, -0.02), (0.78, 0.42, 0.74), voxel)
    S.add(ellipsoid((0.05, 0, 0.262), (0.52, 0.250, 0.257), tag="body"))
    S.add(ellipsoid((0.40, 0, 0.262), (0.34, 0.232, 0.232), tag="body"), 0.08)
    S.add(ellipsoid((0.36, 0, 0.200), (0.36, 0.240, 0.185), tag="body"), 0.06)          # throat pouch
    tail = sdf.spline([(-0.22, 0, 0.265), (-0.48, 0, 0.27), (-0.68, 0, 0.325), (-0.82, 0, 0.435), (-0.885, 0, 0.555)], n=18)
    S.add(tube(tail, np.interp(np.linspace(0, 1, 18), [0, 0.35, 0.65, 0.85, 1.0], [0.220, 0.160, 0.105, 0.070, 0.050]), tag="body"), 0.10)

    # everything carved into the bare body comes first, so the fins added later cannot catch a groove
    zt = float(S.hit((0.25, 0.0, 0.9), (0.0, 0.0, -1.0), 0.9)[2])          # blowhole
    S.add(ellipsoid((0.25, 0, zt - 0.002), (0.046, 0.036, 0.016), tag="body"), 0.02)
    S.cut(ellipsoid((0.255, 0, zt + 0.017), (0.020, 0.012, 0.010), tag="blow"), 0.004)
    eyes = {}
    for s in (-1, 1):
        h = S.hit((0.47, s * 0.6, 0.302), (0.0, -s, 0.0), 0.62)
        n = normal_at(S, h)
        eyes[s] = (h - n * (0.45 * EYE_R), n)
    # throat pleats fanning back from the chin
    xs = np.linspace(0.66, -0.12, 16)
    for ang in np.radians(np.linspace(-62.0, 62.0, 11)):
        pts = []
        for xv in xs:
            a = ang * (0.75 + 0.25 * sstep(0.66, 0.2, xv))
            d = np.array([0.0, math.sin(a), -math.cos(a)])
            h = S.hit(np.array([xv, 0.0, 0.21]) + d * 0.6, -d, 0.6)
            if h is not None:
                pts.append(h)
        if len(pts) >= 2:
            S.cut(tube(np.array(pts), 0.0075, tag="pleat"), 0.004)
    # the smile: a carved line from the snout round to behind each eye
    mouth_xz = sdf.spline([(x, 0.0, z) for x, z in MOUTH_XZ], n=22)[:, [0, 2]]
    for s in (-1, 1):
        pts = [S.hit((xv, s * 0.6, zv), (0.0, -s, 0.0), 0.62) for xv, zv in mouth_xz]
        pts = np.array([p for p in pts if p is not None])
        S.cut(tube(pts, 0.0085, tag="mouth"), 0.004)

    # flukes: a flat two-lobed paddle carrying on from the raised tail
    t_dir = tail[-1] - tail[-3]
    t_dir /= np.linalg.norm(t_dir)
    y_dir = np.array([0.0, 1.0, 0.0])
    half = [(-0.05, 0.030), (0.000, 0.078), (0.032, 0.140), (0.066, 0.200), (0.100, 0.240), (0.126, 0.232), (0.128, 0.175),
            (0.118, 0.110), (0.106, 0.050), (0.090, 0.0)]
    poly = half + [(u, -v) for u, v in reversed(half[:-1])]
    S.add(extrude(poly, 0.019, r=0.016, frame=Frame(np.stack([t_dir, y_dir, np.cross(t_dir, y_dir)], 1), t=tail[-1]), tag="fluke"), 0.03)
    # pectoral flippers sweep back, out and down to the ground
    for s in (-1, 1):
        f = np.array([-0.72, s * 0.58, -0.38])
        f /= np.linalg.norm(f)
        n = np.array([0.0, s * 0.45, 0.89])
        n -= f * (n @ f)
        n /= np.linalg.norm(n)
        S.add(ellipsoid(np.array([0.30, s * 0.205, 0.135]) + f * 0.125, (0.165, 0.058, 0.022), R=np.stack([f, np.cross(n, f), n], 1), tag="fin"), 0.03)
    # a small hooked dorsal fin far back
    S.add(extrude([(-0.33, 0.415), (-0.47, 0.405), (-0.515, 0.487), (-0.47, 0.468), (-0.41, 0.452)], 0.013, r=0.011, frame=FRONT, tag="fin"), 0.02)
    for s in (-1, 1):
        S.cut(sphere(eyes[s][0], EYE_R, tag="socket"), 0.004)
    S.keep(plane((0.0, 0.0, 0.010), (0.0, 0.0, -1.0)), 0.015)     # it sits on a small flat

    def amount(co, no):
        d = np.minimum.reduce([S.dist(co, "pleat", "cut"), S.dist(co, "mouth", "cut"), S.dist(co, "socket", "cut"),
                               S.dist(co, "blow", "cut")])
        thin = np.minimum(S.dist(co, "fluke"), S.dist(co, "fin"))
        slim = 0.35 + 0.65 * sstep(-0.55, -0.25, co[:, 0])           # gentler on the slender tail
        return sstep(0.0, 0.03, d) * (0.45 + 0.55 * sstep(0.0, 0.04, thin)) * slim

    co, quads, no, curv = sdf.carve(S, facets=dict(spacing=0.10, depth=(0.0008, 0.0018), seed=9, tilt=0.06), amount=amount, gate=amount)
    x, y, z = co.T
    tags = ("body", "fluke", "fin")
    part = np.stack([S.dist(co, t) for t in tags], 1).argmin(1)
    is_body = part == 0

    blue, light, deep = (np.array(studio.lin(c)) for c in (BLUE, BLUE_LIGHT, BLUE_DEEP))
    c0 = blue[None, :] + (light - blue)[None, :] * (0.65 * sstep(0.0, 0.9, no[:, 2]) * sstep(0.18, 0.50, z))[:, None]
    c0 = c0 + (deep[None, :] - c0) * (0.6 * sstep(0.15, -0.6, no[:, 2]))[:, None]
    # layer 1: cream lower jaw and belly, up to the mouth line
    order = np.argsort(mouth_xz[:, 0])
    zb = np.where(x > 0.40, np.minimum(np.interp(x, mouth_xz[order, 0], mouth_xz[order, 1]), 0.216),
                  np.interp(x, [-0.62, -0.45, -0.10, 0.40], [-0.06, 0.05, 0.15, 0.216]))
    m1 = np.where(is_body, zb - z, -0.05)
    # layer 2: pale dapples scattered over the back
    rng = np.random.default_rng(5)
    upper = is_body & (z > zb + 0.035)
    m2 = np.full(len(co), -0.05)
    for i in rng.choice(np.nonzero(upper & (no[:, 2] > -0.2))[0], 80, replace=False):
        m2 = np.maximum(m2, rng.uniform(0.005, 0.014) - np.linalg.norm(co - co[i], axis=1))
    m2 = np.where(upper, m2, -0.05)
    # layer 3: ink smile and blowhole, soft lines in the pleats
    m_ink = np.maximum(0.003 - S.dist(co, "mouth", "cut"), 0.002 - S.dist(co, "blow", "cut"))
    m_pleat = 0.0012 - S.dist(co, "pleat", "cut")
    m3 = np.maximum(m_ink, m_pleat)
    c3 = np.where((m_ink > m_pleat)[:, None], np.array(studio.lin("ink")), np.array(studio.lin(PLEAT)))

    whale = studio.mesh_object("whale-body", co, quads, parent=root)
    studio.paint(whale, c0, [(studio.lin(BELLY), m1), (studio.lin(DAPPLE), m2), (c3, m3)], gloss=np.full(len(co), 0.38), curv=curv)
    whale.data.materials.append(studio.painted_wood("whale-paint", wobble=0.004, rough=0.45, coat=0.30, wear=0.35))
    objects = [whale]

    # bead eyes, turned a little towards the viewer
    eye_mat = studio.glass_eye("whale-eye", inner="#C98F4E", mid="#8A5527", outer="#4A2A14", rim="#1A0F0A",
                               cap=0.893, pupil=(0.68, 0.72))
    for s in (-1, 1):
        c, n = eyes[s]
        zx = n + 0.25 * to_cam
        zx /= np.linalg.norm(zx)
        xx = np.cross((0.0, 0.0, 1.0), zx)
        xx /= np.linalg.norm(xx)
        yx = np.cross(zx, xx)
        eye = studio.dome("whale-eye-%s" % ("l" if s > 0 else "r"), math.radians(80.0), parent=root)
        M = np.eye(4)
        r = EYE_R * 0.985
        M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = xx * r, yx * r, zx * r, c
        eye.matrix_local = Matrix(M.tolist())
        eye.data.materials.append(eye_mat)
        objects.append(eye)

    # the spout: two curling jets and a few drops, glazed like porcelain
    def jet(points, radii):
        p = sdf.spline(points, n=20)
        return tube(p, np.interp(np.linspace(0, 1, 20), np.linspace(0, 1, len(radii)), radii))

    b = np.array([0.25, 0.0, zt])
    ops = [("add", tube(b + np.array([(0, 0, -0.010), (0, 0, 0.060), (0, 0, 0.105)]), [0.022, 0.018, 0.017]), 0.0),
           ("add", jet(b + np.array([(0, 0, 0.100), (0.025, -0.012, 0.165), (0.080, -0.028, 0.195), (0.135, -0.040, 0.170), (0.155, -0.045, 0.130)]),
                       [0.017, 0.016, 0.018, 0.022, 0.026]), 0.014),
           ("add", jet(b + np.array([(0, 0, 0.100), (-0.022, 0.012, 0.170), (-0.075, 0.026, 0.210), (-0.132, 0.036, 0.190), (-0.155, 0.040, 0.150)]),
                       [0.017, 0.016, 0.018, 0.023, 0.027]), 0.014)]
    for p, r in (((0.185, -0.052, 0.068), 0.014), ((-0.180, 0.046, 0.086), 0.015), ((0.0, 0.0, 0.245), 0.016), ((0.060, -0.022, 0.268), 0.010)):
        ops.append(("add", sphere(b + np.array(p), r), 0.0))
    sco, sq, _, _ = sdf.carve(sdf.sculpt_of(ops, 0.0030, margin=0.02), iters=3, lam=0.4)
    spout = studio.mesh_object("whale-spout", sco, sq, parent=root)
    spout.data.materials.append(studio.enamel("whale-spout", "#D6F3FF", rough=0.08, coat=1.0, emit=0.18))
    objects.append(spout)

    def W_(p):
        return np.asarray(p, float) @ Rroot.T

    body_top = float(z[is_body & (x > -0.5)].max())
    length = float(x.max() - x.min())
    mpu = LENGTH_M / length
    refs = {"top": W_((0.05, 0.0, body_top)), "groundCenter": W_((0.0, 0.0, 0.0)), "eye": W_(eyes[-1][0] + eyes[-1][1] * EYE_R),
            "snout": W_((float(x.max()), 0.0, 0.232)), "flukeTop": W_(co[np.argmax(np.where(part == 1, z, -1.0))]),
            "spoutTop": W_(sco[np.argmax(sco[:, 2])])}
    real = {"lengthM": LENGTH_M, "heightM": round(body_top * mpu, 1), "widthM": round(float(y.max() - y.min()) * mpu, 1),
            "metersPerUnit": mpu, "reference": "snout to tail flukes = 25 m (toy proportions: the body is stouter than a real whale)"}
    return {"objects": objects, "refs": refs, "real": real, "root": root}
