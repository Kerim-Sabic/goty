"""A modern 55 inch television on two blade feet, 0.75 m tall with its stand, facing
the viewer. Model units are metres. Carved and painted like the rest of the set; the
picture is a glazed, hand-painted evening landscape that carries its own light (no words)."""
import math

import bpy
import numpy as np

import sdf
import studio
from sdf import Frame, box, cone, rot

YAW = -10.0                       # screen turned a little towards the key light
WIDTH, HEIGHT = 1.232, 0.750      # outer width, total height with the stand
DEPTH = 0.058
FOOT = 0.040                      # clearance under the panel
BEZEL, CHIN = 0.015, 0.026
POCKET = 0.010                    # how deep the glass sits in the frame
FRAME_COL, FOOT_COL = "#222D46", "#C7D0DB"

# hill lines: base, amplitude / frequency / phase of two sines (in picture units, Y = -1..1)
FAR = (-0.05, 0.13, 1.7, 0.5, 0.05, 4.3, 1.4)
MID = (-0.36, 0.16, 1.35, 2.3, 0.035, 5.1, 0.3)
NEAR = (-0.66, 0.11, 1.1, 4.6, 0.03, 6.0, 2.1)


def _crest(line, x):
    base, a1, f1, p1, a2, f2, p2 = line
    return base + a1 * math.sin(f1 * x + p1) + a2 * math.sin(f2 * x + p2)


def picture(half_h, aspect):
    """Evening over the Witlands: layered hills, a setting sun, round trees and a cottage,
    painted in the plane of the glass (object XZ) with brush mottling and a glass sheen."""
    mat = bpy.data.materials.new("tv-picture")
    N = studio.Nodes(mat.node_tree)
    L = studio.lin
    obj = N.new("ShaderNodeTexCoord").outputs["Object"]
    p = N.sep(obj)
    X = N.math("DIVIDE", p[0], half_h)      # aspect-true: Y runs -1..1, X about -1.8..1.8
    Y = N.math("DIVIDE", p[2], half_h)

    def dist(cx, cy):
        dx, dy = N.math("SUBTRACT", X, cx), N.math("SUBTRACT", Y, cy)
        return N.math("SQRT", N.math("ADD", N.math("MULTIPLY", dx, dx), N.math("MULTIPLY", dy, dy)))

    def disc(cx, cy, r, soft=0.012):
        return N.sstep(r + soft, r - soft, dist(cx, cy))

    def box2(cx, hw, y0, y1, soft=0.006):
        ax = N.math("ABSOLUTE", N.math("SUBTRACT", X, cx))
        return N.math("MULTIPLY", N.sstep(hw + soft, hw - soft, ax),
                      N.math("MULTIPLY", N.sstep(y0 - soft, y0 + soft, Y), N.sstep(y1 + soft, y1 - soft, Y)))

    def under(line):
        """Depth below a hill line (positive inside the hill)."""
        base, a1, f1, p1, a2, f2, p2 = line
        h = N.math("ADD", N.math("MULTIPLY", N.math("SINE", N.math("MULTIPLY_ADD", X, f1, p1)), a1),
                   N.math("MULTIPLY", N.math("SINE", N.math("MULTIPLY_ADD", X, f2, p2)), a2))
        return N.math("SUBTRACT", N.math("ADD", h, base), Y)

    def hill(col, line, light, dark, rim):
        d = under(line)
        hc = N.mix(N.sstep(0.0, 0.42, d), L(light), L(dark))
        hc = N.mix(N.math("MULTIPLY", N.sstep(0.075, 0.0, d), rim), hc, L("#FFF3B0"), "SCREEN")   # sunlit crest
        return N.mix(N.sstep(-0.010, 0.010, d), col, hc)

    # evening sky and a low sun
    col = N.mix(N.sstep(-0.25, 0.30, Y), L("#FFE08A"), L("#FF9A8B"))
    col = N.mix(N.sstep(0.20, 1.0, Y), col, L("#5B7BEA"))
    d_sun = dist(0.55, 0.11)
    col = N.mix(N.math("MULTIPLY", N.sstep(1.10, 0.15, d_sun), 0.65), col, L("#FFF0B8"), "SCREEN")
    col = N.mix(N.sstep(0.262, 0.238, d_sun), col, L("#FFD23A"))
    col = N.mix(N.math("MULTIPLY", N.sstep(0.22, 0.0, d_sun), 0.7), col, L("#FFF6C8"))
    for cx, cy, s in ((-1.30, 0.50, 1.25), (-0.42, 0.74, 0.85), (1.10, 0.66, 0.75)):
        puff = N.math("MAXIMUM", disc(cx, cy, 0.100 * s),
                      N.math("MAXIMUM", disc(cx + 0.135 * s, cy + 0.040 * s, 0.128 * s), disc(cx + 0.295 * s, cy, 0.095 * s)))
        puff = N.math("MULTIPLY", puff, N.sstep(cy - 0.062 * s, cy - 0.042 * s, Y))
        cc = N.mix(N.sstep(cy - 0.05 * s, cy + 0.11 * s, Y), L("#FFB3C1"), L("#FFF6EC"))
        col = N.mix(N.math("MULTIPLY", puff, 0.97), col, cc)
    col = hill(col, FAR, "#9B7DF0", "#6B4BD0", 0.35)
    col = hill(col, MID, "#2BCBA2", "#0C8F78", 0.30)
    # round trees on the middle hill
    for tx, r in ((-1.20, 0.055), (-1.05, 0.078), (-0.90, 0.060), (0.20, 0.066), (1.38, 0.058)):
        y0 = _crest(MID, tx)
        col = N.mix(box2(tx, 0.011, y0 - 0.03, y0 + 0.06 + r * 0.6), col, L("#5A3A2E"))
        cy = y0 + 0.05 + r
        col = N.mix(disc(tx, cy, r, 0.008), col, L("#0B7F69"))
        col = N.mix(disc(tx - 0.28 * r, cy + 0.28 * r, 0.58 * r, 0.010), col, L("#35D0A2"))
    col = hill(col, NEAR, "#B4E33A", "#5DAE26", 0.30)
    # a cottage on the near hill: cream wall, coral roof, violet door, a lit window
    hx = -0.46
    y0 = _crest(NEAR, hx)
    col = N.mix(box2(hx, 0.088, y0 - 0.04, y0 + 0.105), col, L("#FFF1D6"))
    roof = N.math("SUBTRACT", N.math("MULTIPLY", N.math("SUBTRACT", y0 + 0.225, Y), 1.0),
                  N.math("ABSOLUTE", N.math("SUBTRACT", X, hx)))
    roof = N.math("MULTIPLY", N.sstep(-0.006, 0.006, roof), N.sstep(y0 + 0.097, y0 + 0.109, Y))
    col = N.mix(roof, col, L("#FF5B4A"))
    col = N.mix(box2(hx - 0.030, 0.021, y0 - 0.04, y0 + 0.048), col, L("#6C4DF6"))
    col = N.mix(box2(hx + 0.040, 0.020, y0 + 0.030, y0 + 0.072), col, L("#FFD23A"))
    # brush mottling, canvas grain, a soft vignette
    mott = N.noise(obj, 13.0, 3.0, 0.55)
    col = N.mix(N.math("MULTIPLY", N.math("SUBTRACT", mott, 0.5), 0.40), col, (0.0, 0.0, 0.0), "MULTIPLY")
    col = N.mix(N.math("MULTIPLY", N.math("SUBTRACT", 0.5, mott), 0.24, clamp=True), col, (1.0, 1.0, 1.0), "SCREEN")
    grain = N.noise(obj, 95.0, 2.0, 0.6)
    col = N.mix(N.math("MULTIPLY", N.math("SUBTRACT", grain, 0.5), 0.18), col, (0.0, 0.0, 0.0), "MULTIPLY")
    edge = N.math("MAXIMUM", N.math("ABSOLUTE", N.math("DIVIDE", X, aspect)), N.math("ABSOLUTE", Y))
    col = N.mix(N.math("MULTIPLY", N.sstep(0.78, 1.02, edge), 0.24), col, (0.02, 0.03, 0.08))
    # glass: two soft diagonal streaks falling from the top left corner
    t = N.math("MULTIPLY_ADD", Y, 0.6, X)
    fade = N.sstep(-0.2, 0.9, Y)
    for a, b, w in ((-1.05, -0.70, 0.17), (-0.58, -0.48, 0.13)):
        band = N.math("MULTIPLY", N.sstep(a - 0.03, a, t), N.sstep(b + 0.03, b, t))
        col = N.mix(N.math("MULTIPLY", N.math("MULTIPLY", band, fade), w), col, (1.0, 1.0, 1.0))
    bsdf = N.principled(Base_Color=N.mix(0.70, col, (0.0, 0.0, 0.0)), Roughness=0.07, Coat_Weight=1.0,
                        Coat_Roughness=0.03, Specular_IOR_Level=0.5)
    N.put(bsdf.inputs["Emission Color"], col)
    bsdf.inputs["Emission Strength"].default_value = 0.85
    N.surface(bsdf.outputs[0])
    return mat


def build(voxel=0.003):
    root = studio.empty("tv")
    root.rotation_euler = (0.0, 0.0, math.radians(YAW))
    Rroot = rot(rz=YAW)
    ph = HEIGHT - FOOT                                   # panel height
    zc = FOOT + ph / 2
    y0, y1 = -DEPTH / 2, DEPTH / 2
    sw, sh = WIDTH / 2 - BEZEL, (ph - BEZEL - CHIN) / 2  # picture half size
    sz = FOOT + CHIN + sh                                # picture centre height
    ops = [("add", sdf.plate(0, zc, WIDTH / 2, ph / 2, y0, y1, rad=0.020, r=0.009, tag="frame"), 0.0),
           ("cut", sdf.plate(0, sz, sw, sh, y0 - 0.02, y0 + POCKET, rad=0.008, tag="pocket"), 0.0)]
    for s in (-1, 1):  # blade feet, toes out
        fr = Frame(rot(rz=s * 20.0), t=(s * 0.415, 0.0, 0.0))
        ops.append(("add", box((0, -0.012, 0.012), (0.014, 0.140, 0.012), r=0.007, frame=fr, tag="foot"), 0.0))
        ops.append(("add", cone((0, 0.004, 0.014), (0, 0.004, FOOT + 0.016), 0.0185, 0.0150, frame=fr, tag="foot"), 0.010))
    S = sdf.sculpt_of(ops, voxel)
    co, quads, no, curv = sdf.carve(S, iters=2, lam=0.25)

    d_foot, d_frame = S.dist(co, "foot"), S.dist(co, "frame")
    tv = studio.mesh_object("tv-frame", co, quads, parent=root)
    studio.paint(tv, studio.lin(FRAME_COL), [(studio.lin(FOOT_COL), np.clip(d_frame - d_foot, -0.01, 0.01))],
                 gloss=np.where(d_foot < d_frame, 0.75, 0.30), curv=curv)
    tv.data.materials.append(studio.painted_wood("tv-paint", wobble=0.0015, rough=0.46, coat=0.22, wear=0.22))

    # the glass: a plate a touch larger than the opening, sitting just proud of the pocket floor
    hw, hh = sw + 0.004, sh + 0.004
    scr = studio.mesh_object("tv-screen", [(-hw, 0, -hh), (hw, 0, -hh), (hw, 0, hh), (-hw, 0, hh)], [(0, 1, 2, 3)],
                             parent=root, subsurf=0, smooth=False)
    scr.location = (0.0, y0 + POCKET - 0.0015, sz)
    scr.data.materials.append(picture(sh, sw / sh))
    scr.visible_diffuse = False      # a display, not a lamp: it does not light the scene
    iv, ifc = studio.ico(2)
    led = studio.mesh_object("tv-led", iv * 0.0046, ifc, parent=root, subsurf=0)
    led.location = (WIDTH / 2 - 0.085, y0 - 0.0008, FOOT + CHIN / 2)
    led.data.materials.append(studio.enamel("tv-led", "#35F0B4", rough=0.2, coat=0.5, emit=3.0))

    def W_(p):
        return np.asarray(p, float) @ Rroot.T

    refs = {"top": W_((0, 0, HEIGHT)), "groundCenter": W_((0, 0, 0)), "screenCenter": W_((0, y0, sz))}
    real = {"heightM": HEIGHT, "widthM": WIDTH, "metersPerUnit": 1.0,
            "screenDiagonalInch": round(math.hypot(2 * sw, 2 * sh) / 0.0254, 1),
            "reference": "ground to top edge = 0.75 m incl. stand"}
    return {"objects": [tv, scr, led], "refs": refs, "real": real, "root": root}
