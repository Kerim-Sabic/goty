"""A cheerful little coral hatchback with a cream roof, carved and painted like a
wooden toy: bug-eye headlights, a smiling grille, chunky tyres. Sculpted in metres
(3.6 m long, about 1.5 m tall), shown three-quarter like the cat."""
import math

import numpy as np

import sdf
import studio
from sdf import Frame, box, cone, ellipsoid, inter, plane, rot, sphere, sstep, torus

YAW = -30.0
U = 1.0 / 3.0                    # model units per metre
CORAL, CORAL_LIGHT, CREAM = "#FF5B4A", "#FF8468", "#FFF3DC"
GLASS, TYRE, HUB, CHROME, LAMP = "#1B3550", "#23262F", "#F2ECE0", "#D5DBE3", "#FFF6D8"
WS_P, WS_N = np.array([0.72, 0.0, 0.92]), np.array([0.80, 0.0, 0.60])      # windscreen plane
RW_P, RW_N = np.array([-1.12, 0.0, 0.97]), np.array([-0.92, 0.0, 0.39])    # rear window plane
WHEEL_X, WHEEL_Y, WHEEL_Z = 1.12, 0.71, 0.325


def rr(px, py, cx, cy, hw, hh, rad):
    """Signed distance to a 2D rounded rectangle (negative inside)."""
    qx, qy = np.abs(px - cx) - (hw - rad), np.abs(py - cy) - (hh - rad)
    return np.hypot(np.maximum(qx, 0.0), np.maximum(qy, 0.0)) + np.minimum(np.maximum(qx, qy), 0.0) - rad


def build(voxel=0.011):
    root = studio.empty("car")
    root.rotation_euler = (0.0, 0.0, math.radians(YAW))
    Rroot = rot(rz=YAW)
    cabin = inter(inter(box((-0.20, 0, 1.06), (0.92, 0.70, 0.42), r=0.20), plane(WS_P, WS_N), 0.06),
                  plane(RW_P, RW_N), 0.06, tag="cabin")
    ops = [("add", ellipsoid((0.0, 0, 0.60), (1.80, 0.83, 0.36), tag="body"), 0.0),
           ("add", box((0.0, 0, 0.52), (1.60, 0.80, 0.26), r=0.18, tag="body"), 0.10),
           ("add", box((0.95, 0, 0.66), (0.62, 0.74, 0.20), r=0.16, tag="body"), 0.10),      # bonnet
           ("add", cabin, 0.09)]
    for s in (-1, 1):
        ops.append(("add", ellipsoid((0.46, s * 0.86, 1.00), (0.075, 0.050, 0.060), tag="body"), 0.03))      # mirror
        ops.append(("add", sphere((1.46, s * 0.50, 0.70), 0.150, tag="lamp"), 0.012))                        # bug-eye lamp
        for x in (-WHEEL_X, WHEEL_X):
            ops.append(("cut", cone((x, s * 0.97, WHEEL_Z + 0.01), (x, s * 0.50, WHEEL_Z + 0.01), 0.415, 0.415, tag="arch"), 0.02))
    for s in (-1, 1):
        for x in (-WHEEL_X, WHEEL_X):
            ops.append(("add", torus((0, 0, 0), 0.215, 0.110, frame=Frame(rot(rx=90.0), t=(x, s * WHEEL_Y, WHEEL_Z)), tag="tyre"), 0.0))
            ops.append(("add", cone((x, s * 0.64, WHEEL_Z), (x, s * 0.805, WHEEL_Z), 0.185, 0.160, tag="hub"), 0.008))
    for x in (1.76, -1.76):
        ops.append(("add", cone((x, -0.66, 0.40), (x, 0.66, 0.40), 0.085, 0.085, tag="chrome"), 0.02))
    S = sdf.sculpt_of(ops, voxel, margin=0.04)

    def amount(co, no):
        P = co / U
        soft = np.minimum.reduce([S.dist(P, "tyre"), S.dist(P, "hub"), S.dist(P, "lamp"), S.dist(P, "chrome")])
        return np.clip(soft / 0.05, 0.0, 1.0)

    co, quads, no, curv = sdf.carve(S, scale=U, facets=dict(spacing=0.085, depth=(0.0008, 0.0019), seed=4, tilt=0.05), amount=amount)
    P = co / U
    x, y, z = P.T
    tags = ("body", "cabin", "tyre", "hub", "chrome", "lamp")
    D = np.stack([S.dist(P, t) for t in tags], 1)
    part = D.argmin(1)
    is_ = {t: part == i for i, t in enumerate(tags)}

    # base colours per part; the coral lightens on the sunny upper surfaces
    c0 = np.empty((len(co), 3))
    coral = np.array(studio.lin(CORAL))[None, :] + (np.array(studio.lin(CORAL_LIGHT)) - np.array(studio.lin(CORAL)))[None, :] * (
        0.8 * sstep(0.45, 1.0, z) * sstep(0.1, 0.8, no[:, 2]))[:, None]
    c0[:] = coral
    for t, col in (("tyre", TYRE), ("hub", HUB), ("chrome", CHROME), ("lamp", LAMP)):
        c0[is_[t]] = studio.lin(col)
    # the hub cap gets a coral button in the middle
    hub_r = np.hypot(np.abs(x) - WHEEL_X, z - WHEEL_Z)
    c0[is_["hub"] & (hub_r < 0.065)] = studio.lin(CORAL)

    # layer 1: cream roof above the belt line
    on_cabin = D[:, 1] < 0.03
    m1 = np.where(on_cabin, z - 0.935, -0.05)
    # layer 2: glass
    d_ws = -((P - WS_P) @ (WS_N / np.linalg.norm(WS_N)))        # > 0 behind the windscreen plane
    d_rw = -((P - RW_P) @ (RW_N / np.linalg.norm(RW_N)))
    side = np.abs(no[:, 1]) > 0.45
    win = np.minimum(-rr(x, z, 0.14, 1.125, 0.36, 0.165, 0.07), d_ws - 0.13)                       # front door glass
    win = np.maximum(win, np.minimum(-rr(x, z, -0.58, 1.125, 0.30, 0.165, 0.07), d_rw - 0.12))     # rear side glass
    m_side = np.where(side & on_cabin, win, -0.05)
    front = (no @ (WS_N / np.linalg.norm(WS_N)) > 0.75) & on_cabin
    rear = (no @ (RW_N / np.linalg.norm(RW_N)) > 0.75) & on_cabin
    m_ws = np.where(front | rear, -rr(y, z, 0.0, 1.135, 0.56, 0.175, 0.08), -0.05)
    m2 = np.maximum(m_side, m_ws)
    # layer 3: crisp lines: door seams, a smiling grille
    seam = np.maximum(0.011 - np.abs(x - 0.52), 0.011 - np.abs(x + 0.62))
    seam = np.minimum(seam, np.minimum(z - 0.36, 0.925 - z))
    m_seam = np.where(side & is_["body"] & (np.abs(y) > 0.6), seam, -0.05)
    smile = 0.555 - 0.055 * (1.0 - np.clip(y / 0.38, -1, 1) ** 2)
    m_smile = np.where((no[:, 0] > 0.45) & (x > 1.2) & is_["body"], np.minimum(0.017 - np.abs(z - smile), 0.38 - np.abs(y)), -0.05)
    m3 = np.maximum(m_seam, m_smile)
    c3 = np.where((m_smile > m_seam)[:, None], np.array(studio.lin("ink")), np.array(studio.lin("#9C2A20")))

    gloss = np.full(len(co), 0.60)
    gloss[is_["tyre"]] = 0.04
    gloss[is_["hub"]] = 0.75
    gloss[is_["chrome"]] = 0.92
    gloss[is_["lamp"]] = 1.0
    gloss[m2 > 0] = 1.0
    car = studio.mesh_object("car-body", co, quads, parent=root)
    studio.paint(car, c0, [(studio.lin(CREAM), m1 * U), (studio.lin(GLASS), m2 * U), (c3, m3 * U)], gloss=gloss, curv=curv)
    car.data.materials.append(studio.painted_wood("car-paint", wobble=0.003, rough=0.45, coat=0.30, wear=0.35))

    def W_(p):
        return (np.asarray(p, float) * U) @ Rroot.T

    top = P[np.argmax(z)]
    refs = {"top": W_(top), "groundCenter": W_((0, 0, 0)), "roofCenter": W_((-0.25, 0, float(z.max())))}
    real = {"heightM": round(float(z.max()), 2), "lengthM": round(float(x.max() - x.min()), 2),
            "widthM": round(float(y.max() - y.min()), 2), "metersPerUnit": 1.0 / U,
            "reference": "bumper to bumper = %.2f m" % float(x.max() - x.min())}
    return {"objects": [car], "refs": refs, "real": real, "root": root}
