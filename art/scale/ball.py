"""A hand-stitched football, 22 cm across: carved panels, deep seams and waxed-thread
stitches. Model units: the ball is 1.0 across and rests on z = 0."""
import math

import numpy as np

import sdf
import studio
from sdf import sphere, tube

DIAMETER_M = 0.22
R = 0.5
GROOVE_R, GROOVE_K = 0.0085, 0.014
WHITE, INK, SEAM, THREAD = "#FBF5E9", "#141D30", "#2A2F3D", "#E3A84C"


def _frame(z, xhint):
    z = np.asarray(z, float) / np.linalg.norm(z)
    x = np.asarray(xhint, float) - (np.asarray(xhint, float) @ z) * z
    x /= np.linalg.norm(x)
    return np.stack([x, np.cross(z, x), z], 1)


def _arc(a, b, n):
    w = math.acos(float(np.clip(a @ b, -1.0, 1.0)))
    t = np.linspace(0.0, 1.0, n + 1)
    return (np.sin((1 - t) * w)[:, None] * a + np.sin(t * w)[:, None] * b) / math.sin(w)


def _pattern():
    """Truncated icosahedron on the unit sphere, turned so one pentagon looks at the
    viewer a little left of and above centre, one corner up. Returns the pentagon
    centres, their corner loops, and every seam as a pair of unit vectors."""
    p = (1 + 5 ** 0.5) / 2
    v = np.array([q for a in (-1, 1) for b in (-p, p) for q in ((0, a, b), (a, b, 0), (b, 0, a))], float)
    v /= np.linalg.norm(v, axis=1, keepdims=True)
    near = [[j for j in range(12) if j != i and v[i] @ v[j] > 0.4] for i in range(12)]
    e = math.radians(studio.SPRITE_ELEV)
    to_cam, right, up = np.array([0.0, -math.cos(e), math.sin(e)]), np.array([1.0, 0.0, 0.0]), np.array([0.0, math.sin(e), math.cos(e)])
    roll = math.radians(9.0)
    A = _frame(v[0], v[near[0][0]])
    B = _frame(to_cam - 0.24 * right + 0.20 * up, up * math.cos(roll) + right * math.sin(roll))
    v = v @ (B @ A.T).T

    def P(i, j):
        q = 2 * v[i] + v[j]
        return q / np.linalg.norm(q)

    pent, seams = [], []
    for i in range(12):
        F = _frame(v[i], v[near[i][0]])
        order = sorted(near[i], key=lambda j: math.atan2(v[j] @ F[:, 1], v[j] @ F[:, 0]))
        loop = [P(i, j) for j in order]
        pent.append(loop)
        seams += [(loop[k], loop[(k + 1) % 5]) for k in range(5)]
        seams += [(P(i, j), P(j, i)) for j in near[i] if j > i]
    return v, pent, seams


def build(voxel=0.0035):
    root = studio.empty("ball")
    centre = np.array([0.0, 0.0, R])
    v, pent, seams = _pattern()
    S = sdf.Sculpt((-R - 0.02, -R - 0.02, -0.02), (R + 0.02, R + 0.02, 2 * R + 0.02), voxel)
    S.add(sphere(centre, R, tag="ball"))
    for a, b in seams:
        S.cut(tube(_arc(a, b, 4) * R + centre, GROOVE_R, tag="seam"), GROOVE_K)
    # the faintest knife marks: a ball has to stay round
    co, quads, no, curv = sdf.carve(S, facets=dict(spacing=0.10, depth=(0.0004, 0.0009), seed=3, tilt=0.04))

    # paint: ink pentagons on warm white, a dark line at the bottom of every seam
    ph = co - centre
    ph /= np.linalg.norm(ph, axis=1, keepdims=True)
    m_pent = np.full(len(co), -1.0)
    for c, loop in zip(v, pent):
        inside = np.full(len(co), 1.0)
        for k in range(5):
            n = np.cross(loop[k], loop[(k + 1) % 5])
            n /= np.linalg.norm(n)
            if n @ c < 0:
                n = -n
            inside = np.minimum(inside, ph @ n)
        m_pent = np.maximum(m_pent, inside)
    m_pent *= R
    # distance along the surface to the nearest seam line (the plane of each great arc)
    lat = np.full(len(co), 1.0)
    for a, b in seams:
        n = np.cross(a, b)
        n /= np.linalg.norm(n)
        h = ph @ n
        u = ph - h[:, None] * n
        u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9)
        cw = float(a @ b) - 0.002
        on = (u @ a >= cw) & (u @ b >= cw)
        lat = np.where(on, np.minimum(lat, np.abs(h)), lat)
    d_seam = lat * R
    n_v = len(co)
    # the white warms a touch towards the ground, as if it had rolled through the meadow
    low = sdf.sstep(0.30, 0.02, co[:, 2])
    c0 = np.array(studio.lin(WHITE))[None, :] * (1.0 - 0.10 * low)[:, None]
    ball = studio.mesh_object("ball-leather", co, quads, parent=root)
    studio.paint(ball, c0, [(studio.lin(INK), m_pent), (studio.lin(INK), np.full(n_v, -1.0)),
                            (studio.lin(SEAM), 0.0032 - d_seam)], gloss=np.full(n_v, 0.32), curv=curv)
    ball.data.materials.append(studio.painted_wood("ball-paint", wobble=0.003, rough=0.42, coat=0.35, wear=0.28))

    # stitches: short waxed threads bridging every seam
    iv, ifc = studio.ico(2)
    B = studio.Batch()
    rng = np.random.default_rng(5)
    thread = np.array(studio.lin(THREAD))
    for a, b in seams:
        for t in (0.20, 0.35, 0.50, 0.65, 0.80):
            q = a * (1 - t) + b * t
            q /= np.linalg.norm(q)
            tau = (b - a) - ((b - a) @ q) * q
            tau /= np.linalg.norm(tau)
            chi = np.cross(q, tau)
            ang = rng.normal(0.0, 0.10)
            x = math.cos(ang) * chi + math.sin(ang) * tau
            y = np.cross(q, x)
            L = 0.0175 * rng.uniform(0.9, 1.1)
            M = np.stack([x * L, y * 0.0031, q * 0.0030], 1)
            B.add(iv @ M.T + centre + q * (R - 0.0035), ifc, thread * rng.uniform(0.9, 1.05))
    stitches = B.object("ball-stitches", studio.enamel("ball-thread", THREAD, rough=0.55, coat=0.10), parent=root)

    refs = {"top": (0.0, 0.0, 2 * R), "groundCenter": (0.0, 0.0, 0.0), "center": centre}
    real = {"heightM": DIAMETER_M, "widthM": DIAMETER_M, "metersPerUnit": DIAMETER_M / (2 * R),
            "reference": "ball diameter = 0.22 m"}
    return {"objects": [ball, stitches], "refs": refs, "real": real, "root": root}
