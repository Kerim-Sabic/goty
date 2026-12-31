"""The To Scale hero: a hand-carved, hand-painted orange tabby mid-step, tail up,
head turned to the viewer. Model units: ear tips sit near z = 1.0 (30 cm real)."""
import math

import numpy as np

import sdf
import studio
from sdf import Frame, cone, ellipsoid, inter, minus, plane, rot, sphere, sstep, tri, tube

REAL_EAR_HEIGHT_M = 0.30
EYE_OPEN = 0.054   # radius of the round eye opening
EYE_PROUD = 0.011  # how far the bead's centre is pushed out along the socket axis

ORANGE = "#F5902A"
ORANGE_LIGHT = "#FFBE62"
STRIPE = "#C25A14"
CREAM = "#FFF8EC"
RIM_BROWN = "#7A3A12"
EAR_PINK = "#FF9CAE"
NOSE_PINK = "#F0667C"


def _polyline_param(co, pts):
    """Distance to a polyline and arclength of the closest point."""
    best = np.full(len(co), 1e9)
    arc = np.zeros(len(co))
    acc = 0.0
    for i in range(len(pts) - 1):
        a, ba = pts[i], pts[i + 1] - pts[i]
        l2 = float(ba @ ba)
        t = np.clip(((co - a) @ ba) / l2, 0.0, 1.0)
        d = np.linalg.norm(co - a - t[:, None] * ba, axis=1)
        hit = d < best
        best = np.where(hit, d, best)
        arc = np.where(hit, acc + t * math.sqrt(l2), arc)
        acc += math.sqrt(l2)
    return best, arc, acc


def build(yaw=-30.0, voxel=0.0045, view_dir=None):
    """Returns dict(objects, refs, real). view_dir: unit vector from the cat to the camera (world)."""
    root = studio.empty("cat")
    root.rotation_euler = (0.0, 0.0, math.radians(yaw))
    Rroot = rot(rz=yaw)
    if view_dir is None:
        e = math.radians(studio.SPRITE_ELEV)
        view_dir = np.array([0.0, -math.cos(e), math.sin(e)])
    view_local = np.asarray(view_dir, float) @ Rroot  # world -> cat frame

    # ------------------------------------------------------------------ shapes
    hf = Frame(rot(rx=-7.0, ry=-9.0, rz=-37.0), t=(0.385, -0.012, 0.712))  # head: turned to the viewer, chin up, tilt
    ops = []

    def add(shape, k=0.0):
        ops.append(("add", shape, k))

    def cut(shape, k=0.0):
        ops.append(("cut", shape, k))

    # torso
    add(ellipsoid((0.165, 0, 0.432), (0.205, 0.188, 0.200), tag="body"))
    add(ellipsoid((-0.030, 0, 0.425), (0.265, 0.182, 0.176), tag="body"), 0.08)
    add(ellipsoid((-0.225, 0, 0.432), (0.200, 0.192, 0.198), tag="body"), 0.08)
    add(sphere((0.300, 0, 0.415), 0.118, tag="body"), 0.06)                      # proud chest
    add(cone((0.235, 0, 0.500), (0.350, -0.008, 0.655), 0.142, 0.128, tag="body"), 0.07)  # neck
    # legs: near side (y < 0) front forward and hind back, far side opposite (a walking step)
    legs = {
        "fr": dict(top=(0.215, -0.100, 0.365), low=(0.272, -0.100, 0.088), paw=(0.300, -0.100, 0.047), r=(0.068, 0.053)),
        "fl": dict(top=(0.195, 0.100, 0.365), low=(0.168, 0.100, 0.088), paw=(0.196, 0.100, 0.047), r=(0.068, 0.053)),
        "hr": dict(top=(-0.300, -0.128, 0.215), low=(-0.318, -0.128, 0.088), paw=(-0.288, -0.128, 0.047), r=(0.058, 0.050),
                   thigh=((-0.228, -0.128, 0.338), (0.132, 0.086, 0.166), 14.0)),
        "hl": dict(top=(-0.212, 0.128, 0.215), low=(-0.184, 0.128, 0.088), paw=(-0.152, 0.128, 0.047), r=(0.058, 0.050),
                   thigh=((-0.186, 0.128, 0.338), (0.132, 0.086, 0.166), -8.0)),
    }
    for name, L in legs.items():
        if "thigh" in L:
            c, r, ang = L["thigh"]
            add(ellipsoid(c, r, R=rot(ry=ang), tag="leg"), 0.05)
        add(cone(L["top"], L["low"], L["r"][0], L["r"][1], tag="leg"), 0.045)
        px, py, pz = L["paw"]
        hind = name.startswith("h")
        add(ellipsoid(L["paw"], (0.090 if hind else 0.083, 0.067, 0.047), tag="leg"), 0.030)
        for s in (-1, 1):  # toe grooves
            cut(cone((px + 0.052, py + s * 0.021, -0.01), (px + 0.082, py + s * 0.024, 0.052), 0.0075, 0.0075), 0.004)
    # tail: up and over in a question-mark hook
    tail_ctrl = [(-0.395, 0.000, 0.500), (-0.500, -0.005, 0.600), (-0.578, -0.020, 0.760), (-0.566, -0.045, 0.900),
                 (-0.490, -0.070, 0.982), (-0.402, -0.086, 0.972), (-0.366, -0.092, 0.912)]
    tail_pts = sdf.spline(tail_ctrl, 30)
    tail_r = np.interp(np.linspace(0, 1, 30), [0, 0.15, 0.6, 0.93, 1.0], [0.062, 0.054, 0.047, 0.051, 0.049])
    add(tube(tail_pts, tail_r, tag="tail"), 0.05)

    # head (local frame hf)
    add(ellipsoid((0, 0, 0), (0.205, 0.236, 0.192), frame=hf, tag="head"), 0.06)
    pads = {}
    for s, pn in ((1, "padL"), (-1, "padR")):
        add(sphere((0.074, s * 0.130, -0.070), 0.108, frame=hf, tag="head"), 0.07)          # cheek
        add(cone((0.020, s * 0.185, -0.100), (-0.012, s * 0.238, -0.122), 0.050, 0.018, frame=hf, tag="head"), 0.045)  # cheek fluff
    add(ellipsoid((0.128, 0, -0.016), (0.080, 0.052, 0.044), frame=hf, tag="head"), 0.05)  # nose bridge
    for s, pn in ((1, "padL"), (-1, "padR")):
        pads[pn] = sphere((0.176, s * 0.045, -0.072), 0.060, frame=hf, tag=pn)
        add(pads[pn], 0.030)
    chin = sphere((0.158, 0, -0.128), 0.047, frame=hf, tag="chin")
    add(chin, 0.022)
    eye_r = 0.100   # radius of the bead's dome
    eye_c = {s: np.array([0.086, s * 0.101, 0.010]) for s in (1, -1)}
    ear_n = {}
    ear_tip = {}
    for s in (1, -1):
        # ear: flattened cone with a scooped front
        B = np.array([-0.035, s * 0.128, 0.132])
        T = np.array([-0.062, s * 0.208, 0.352])
        n_e = np.array([0.86, s * 0.46, 0.14])
        n_e /= np.linalg.norm(n_e)
        ear = inter(cone(B, T, 0.094, 0.021, frame=hf), plane(B + n_e * 0.034, n_e, frame=hf), 0.012)
        ear = inter(ear, plane(B - n_e * 0.034, -n_e, frame=hf), 0.012, tag="ear")
        ear.lo, ear.hi = cone(B, T, 0.094, 0.021, frame=hf).lo, cone(B, T, 0.094, 0.021, frame=hf).hi
        add(ear, 0.030)
        axis = (T - B) / np.linalg.norm(T - B)
        scoop = cone(B + n_e * 0.060 + axis * 0.040, T + n_e * 0.034 - axis * 0.040, 0.060, 0.010, frame=hf, tag="earscoop")
        cut(scoop, 0.008)
        ear_tip[s] = hf.world(T + axis * 0.021)
        ear_n[s] = (B, T, n_e, axis)
    # eyes: a round hole bored square to the skull so the bead shows through a clean carved rim
    skull = np.array([0.205, 0.236, 0.192])
    eye_axis, eye_hole = {}, {}
    for s in (1, -1):
        ec = eye_c[s]
        a_ = (ec + np.array([0.099, 0.0, 0.0])) / skull ** 2
        a_ /= np.linalg.norm(a_)
        eye_axis[s] = a_
        eye_hole[s] = cone(ec + a_ * 0.060, ec + a_ * 0.300, EYE_OPEN, EYE_OPEN * 1.30, frame=hf, tag="eyehole")
        ops.append(("cut", eye_hole[s], 0.0045))
        # the faintest upper lid keeps the round eye soft rather than startled
        lid = inter(cone(ec + a_ * 0.020, ec + a_ * 0.050, EYE_OPEN + 0.004, EYE_OPEN + 0.004, frame=hf),
                    plane(ec + np.array([0, 0, EYE_OPEN * 0.80]), (0.0, s * 0.10, -1.0), frame=hf), 0.004, tag="lid")
        add(lid, 0.006)
    ops.append(("keep", plane((0, 0, 0.0), (0, 0, -1.0)), 0.004))

    lo = np.min([s.lo for m, s, k in ops if m == "add"], 0) - 0.03
    hi = np.max([s.hi for m, s, k in ops if m == "add"], 0) + 0.03
    S = sdf.Sculpt(lo, hi, voxel)
    for m, s, k in ops:
        getattr(S, m)(s, k)
    co, quads = S.mesh()
    e = sdf.quad_edges(quads, len(co))
    co = sdf.smooth(co, e, iters=2, lam=0.30)
    no = sdf.normals(co, quads)

    # ------------------------------------------------------------------ part weights
    hl = hf.local(co)
    head_tags = ("head", "padL", "padR", "chin", "lid")
    dist = {
        "head": S.dist(co, head_tags), "ear": S.dist(co, "ear"), "body": S.dist(co, "body"),
        "tail": S.dist(co, "tail"), "leg": S.dist(co, "leg"),
    }
    names = list(dist)
    D = np.stack([dist[n] for n in names], 1)
    W = np.exp(-(D - D.min(1, keepdims=True)) / 0.012)
    W /= W.sum(1, keepdims=True)
    w = {n: W[:, i] for i, n in enumerate(names)}

    # ------------------------------------------------------------------ carve
    # knife facets: broad and clean on the body, gentler on small forms, nearly none on the face
    low = sstep(0.16, 0.05, co[:, 2])
    amount = 1.0 - 0.80 * w["head"] - 0.55 * w["ear"] - 0.45 * w["leg"] * (1.0 - low) - 0.35 * w["tail"]
    amount = np.clip(amount - 0.75 * low, 0.08, 1.0)
    co, cutd = sdf.whittle(co, no, spacing=0.080, depth=(0.0040, 0.0075), seed=7, amount=amount, tilt=0.06)
    co = sdf.smooth(co, e, iters=1, lam=0.25)
    no = sdf.normals(co, quads)
    curv = sdf.blur(sdf.curvature(co, e, no), e, 1)
    hl = hf.local(co)
    x, y, z = co.T
    hx, hy, hz = hl.T

    # ------------------------------------------------------------------ paint
    # layer 1: tabby stripes
    th = np.arctan2(np.abs(y), z - 0.425)
    sp = 0.104
    wid = 0.45 * sstep(1.95, 0.85, th)
    m_body = (wid - tri((x + 0.060 * th) / sp + 0.18)) * sp * 0.5
    m_body = np.maximum(m_body, 0.026 - 0.19 * th)                       # dorsal line
    td, ts, tlen = _polyline_param(co, tail_pts)
    m_tail = (0.47 - tri(ts / 0.083 + 0.30)) * 0.083 * 0.5
    m_leg = (0.36 - tri((z - 0.03) / 0.074)) * 0.074 * 0.5
    m_leg = np.minimum(m_leg, np.minimum(z - 0.128, 0.40 - z))
    hr = np.maximum(np.linalg.norm(hl, axis=1), 1e-6)
    alpha = np.degrees(np.arctan2(hy, hz))
    beta = np.degrees(np.arccos(np.clip(hx / hr, -1, 1)))
    # forehead "M": lines fanning back from just above the eyes, over the crown
    wid_h = 0.40 * sstep(56, 34, np.abs(alpha)) * sstep(36, 47, beta) * sstep(168, 138, beta)
    m_head = (wid_h - tri(alpha / 17.0 + 0.5)) * (math.radians(17.0) * 0.2 * np.sin(np.radians(np.clip(beta, 30, 150)))) * 0.5
    # cheek stripes sweeping back from the outer eye corner
    ca = np.degrees(np.arctan2(hz + 0.03, -hx + 0.12))
    wid_c = 0.30 * sstep(0.150, 0.185, np.abs(hy)) * sstep(100, 118, beta) * sstep(170, 150, beta) * sstep(-42, -30, ca) * sstep(14, 4, ca)
    m_cheek = (wid_c - tri(ca / 19.0 + 0.15)) * (math.radians(19.0) * 0.2) * 0.5
    m_head = np.maximum(m_head, m_cheek)
    m1 = w["body"] * m_body + w["tail"] * m_tail + w["leg"] * m_leg + w["head"] * m_head - 0.02 * w["ear"]

    # layer 2: cream muzzle, bib, belly, socks, tail tip
    def gate(m, wt):
        return m * wt - 0.03 * (1.0 - wt)

    q = np.linalg.norm((hl - np.array([0.165, 0.0, -0.092])) / np.array([0.108, 0.128, 0.084]), axis=1)
    m_muz = gate((1.0 - q) * 0.09, w["head"])
    q = np.linalg.norm((co - np.array([0.330, 0.0, 0.395])) / np.array([0.145, 0.150, 0.195]), axis=1)
    m_bib = gate((1.0 - q) * 0.12, w["body"])
    m_belly = gate(np.minimum(0.292 - z, 0.16 - np.abs(y)), w["body"])
    sock = 0.118 + 0.022 * np.sin(9.0 * x + 2.0) * (y < 0)
    m_sock = gate(sock - z, w["leg"])
    m_tip = gate(ts - (tlen - 0.105), w["tail"])
    m2 = np.maximum.reduce([m_muz, m_bib, m_belly, m_sock, m_tip])

    # layer 3: pink inner ears, ink mouth, lash line and whisker dots
    hn = no @ hf.R  # normals in the head frame
    m_pink = np.full(len(co), -0.01)
    for s in (1, -1):
        B, T, n_e, axis = ear_n[s]
        rel = hl - B
        along = rel @ axis
        length = float(np.linalg.norm(T - B))
        side = np.cross(axis, n_e)
        half = 0.070 * (1.0 - along / (length * 0.98))            # triangle narrowing to the tip
        inset = np.minimum(half - np.abs(rel @ side), np.minimum(along - 0.035, length * 0.90 - along))
        m_pink = np.maximum(m_pink, np.minimum(inset - 0.010, (hn @ n_e) - 0.15))
    m_pink = gate(m_pink, w["ear"])
    # mouth: a painted smile projected along the head's forward axis
    mouth = [np.array(p) for p in ((0.0, -0.060), (0.0, -0.089))]
    arc = [(0.0, -0.089), (0.012, -0.0995), (0.027, -0.1025), (0.042, -0.0985), (0.053, -0.0895), (0.058, -0.0800)]
    m_mouth = np.full(len(co), -0.01)
    yz = np.stack([hy, hz], 1)

    def seg2(a, b):
        ba = b - a
        t = np.clip(((yz - a) @ ba) / float(ba @ ba), 0.0, 1.0)
        return np.linalg.norm(yz - a - t[:, None] * ba, axis=1)

    m_mouth = np.maximum(m_mouth, 0.0042 - seg2(mouth[0], mouth[1]))
    for sgn in (1.0, -1.0):
        pts2 = [np.array([sgn * p[0], p[1]]) for p in arc]
        for i in range(len(pts2) - 1):
            taper = 0.0044 - 0.0012 * i / (len(pts2) - 2)
            m_mouth = np.maximum(m_mouth, taper - seg2(pts2[i], pts2[i + 1]))
    m_mouth = np.where((hx > 0.150) & (hn[:, 0] > 0.15), m_mouth, -0.01)
    m_rim = np.full(len(co), -0.01)
    m_dot = np.full(len(co), -0.01)
    P32 = co.astype(np.float32)
    for s, pn in ((1, "padL"), (-1, "padR")):
        dh = eye_hole[s](P32).astype(float)                      # distance to the bored hole
        near = np.linalg.norm(hl - eye_c[s], axis=1) < eye_r + 0.03
        m_rim = np.maximum(m_rim, np.where(near, 0.0042 - np.abs(dh - 0.0006), -0.01))
        pc = np.array([0.176, s * 0.045, -0.072])
        for dv in ((0.74, s * 0.60, 0.26), (0.70, s * 0.71, -0.04), (0.63, s * 0.72, -0.32)):
            dv = np.array(dv) / np.linalg.norm(dv)
            m_dot = np.maximum(m_dot, 0.0062 - np.linalg.norm(hl - (pc + 0.061 * dv), axis=1))
    m_ink = gate(np.maximum.reduce([m_mouth, m_rim, m_dot]), w["head"])
    m3 = np.maximum(m_pink, m_ink)
    c3 = np.where((w["ear"] > 0.5)[:, None], np.array(studio.lin(EAR_PINK)), np.array(studio.lin("ink")))
    c3 = np.where((m_rim > -0.004)[:, None] & (w["ear"] <= 0.5)[:, None], np.array(studio.lin(RIM_BROWN)), c3)

    lighten = np.maximum(w["body"] * sstep(0.52, 0.27, z), w["head"] * sstep(0.03, -0.14, hz))
    lighten = np.maximum(lighten, w["leg"] * 0.35)
    c0 = np.array(studio.lin(ORANGE)) + (np.array(studio.lin(ORANGE_LIGHT)) - np.array(studio.lin(ORANGE))) * (0.7 * lighten)[:, None]

    body = studio.mesh_object("cat-body", co, quads, parent=root)
    studio.paint(body, c0, [(studio.lin(STRIPE), m1), (studio.lin(CREAM), m2), (c3, m3)], curv=curv)
    body.data.materials.append(studio.painted_wood("cat-paint"))
    objects = [body]

    # ------------------------------------------------------------------ eyes
    g_view = view_local / np.linalg.norm(view_local)
    eye_mat = studio.glass_eye(cap=EYE_OPEN / eye_r)
    from mathutils import Matrix
    skull = np.array([0.205, 0.236, 0.192])
    for s in (1, -1):
        # each bead sits square in its socket (the skull normal there), then eases towards the viewer
        surf = eye_c[s] + np.array([0.099, 0.0, 0.0])
        fwd = hf.dir(surf / skull ** 2)
        fwd /= np.linalg.norm(fwd)
        ang = math.acos(float(np.clip(fwd @ g_view, -1, 1)))
        lim = math.radians(7.0)
        g = g_view
        if ang > lim:
            t = lim / ang
            g = math.sin((1 - t) * ang) / math.sin(ang) * fwd + math.sin(t * ang) / math.sin(ang) * g_view
        zx = g / np.linalg.norm(g)
        xx = np.cross(hf.dir((0, 0, 1)), zx)
        xx /= np.linalg.norm(xx)
        yx = np.cross(zx, xx)
        # a dome fitted to the bored hole: gently proud of the rim, never poking through the skull
        eye = studio.dome("cat-eye-%s" % ("l" if s > 0 else "r"), math.asin(min(1.0, (EYE_OPEN + 0.007) / eye_r)), parent=root)
        c = hf.world(eye_c[s] + eye_axis[s] * EYE_PROUD)
        M = np.eye(4)
        M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = xx * eye_r, yx * eye_r, zx * eye_r, c
        eye.matrix_local = Matrix(M.tolist())
        eye.data.materials.append(eye_mat)
        objects.append(eye)

    # ------------------------------------------------------------------ nose
    NS = sdf.Sculpt((0.190, -0.045, -0.075), (0.250, 0.045, -0.010), 0.0011)
    NS.add(ellipsoid((0.2265, 0, -0.0385), (0.0150, 0.0255, 0.0150)))
    NS.add(sphere((0.2245, 0, -0.0510), 0.0098), 0.008)
    nco, nq = NS.mesh()
    nco = sdf.smooth(nco, sdf.quad_edges(nq, len(nco)), 2, lam=0.3)
    nose = studio.mesh_object("cat-nose", nco, nq, parent=root, subsurf=1)
    M = np.eye(4)
    M[:3, :3], M[:3, 3] = hf.R, hf.t
    nose.matrix_local = Matrix(M.tolist())
    nose.data.materials.append(studio.enamel("cat-nose", NOSE_PINK, rough=0.22, coat=0.8))
    objects.append(nose)

    # ------------------------------------------------------------------ whiskers
    wpts, wfaces = [], []
    rng = np.random.default_rng(3)
    for s in (1, -1):
        pc = np.array([0.176, s * 0.045, -0.072])
        for dv, ln, droop in (((0.52, s * 0.82, 0.24), 0.200, 0.020), ((0.46, s * 0.88, -0.02), 0.215, 0.034),
                              ((0.40, s * 0.86, -0.30), 0.185, 0.050)):
            dv = np.array(dv) / np.linalg.norm(dv)
            start = pc + 0.056 * dv
            out = np.array([0.25, s * 1.0, 0.05])
            out /= np.linalg.norm(out)
            n = 10
            for i in range(n):
                t = i / (n - 1)
                p = start + out * ln * t + np.array([0.02 * t * t, 0, -droop * t * t + 0.012 * t])
                r = 0.0032 * (1.0 - 0.75 * t)
                base = len(wpts)
                for a in range(5):
                    th_ = 2 * math.pi * a / 5
                    u = np.cross(out, (0, 0, 1.0))
                    u /= np.linalg.norm(u)
                    v = np.cross(out, u)
                    wpts.append(p + r * (math.cos(th_) * u + math.sin(th_) * v))
                if i:
                    for a in range(5):
                        b = (a + 1) % 5
                        wfaces.append((base - 5 + a, base - 5 + b, base + b, base + a))
    whisk = studio.mesh_object("cat-whiskers", np.array(wpts), wfaces, parent=root, subsurf=0)
    whisk.matrix_local = Matrix(M.tolist())
    whisk.data.materials.append(studio.enamel("cat-whisker", "#FFF8EA", rough=0.35, coat=0.3))
    objects.append(whisk)

    # ------------------------------------------------------------------ anchors
    def W_(p):
        return np.asarray(p, float) @ Rroot.T

    top_ear = max(ear_tip.values(), key=lambda p: p[2])
    paws = np.array([L["paw"] for L in legs.values()])
    ground_c = np.array([paws[:, 0].mean(), paws[:, 1].mean(), 0.0])
    refs = {
        "earTip": W_(top_ear), "groundCenter": W_(ground_c),
        "eyeL": W_(hf.world(eye_c[1])), "eyeR": W_(hf.world(eye_c[-1])),
        "tailTop": W_(tail_pts[np.argmax(tail_pts[:, 2])] + np.array([0, 0, 0.05])),
    }
    real = {"metersPerUnit": REAL_EAR_HEIGHT_M / float(top_ear[2]), "reference": "ground to ear tip = 0.30 m",
            "earTipUnits": float(top_ear[2])}
    return {"objects": objects, "refs": refs, "real": real, "root": root}
