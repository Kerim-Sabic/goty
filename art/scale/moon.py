"""The Moon as a carved, painted stone ball: warm grey highlands, cool grey seas laid
out as on the near side seen from Earth, bowl craters with raised rims and the bright
rays of Tycho. Model units: 1.0 across, resting on z = 0. Real mean diameter 3,474.8 km."""
import math

import numpy as np

import sdf
import studio
from sdf import Frame, smin, sphere, sstep, torus

DIAMETER_M = 3_474_800.0
R = 0.5
HIGH, HIGH_WARM, SEA, SEA_DARK, RAY = "#C2B9A4", "#D0C2A4", "#7C7C86", "#66666F", "#F4EEE2"
FLOOR, FLOOR_SHADE, FLOOR_LIT = "#A9A18F", "#766F5F", "#E9E2D1"

# seas as overlapping round patches: (u, v) on the disc in units of the radius, north up, and angular radius
SEAS = [(-0.28, 0.50, 0.30), (-0.62, 0.22, 0.24), (-0.68, -0.05, 0.22), (-0.50, 0.02, 0.18), (-0.74, 0.42, 0.14),
        (-0.30, -0.25, 0.14), (-0.20, -0.42, 0.16), (-0.56, -0.42, 0.10), (0.24, 0.44, 0.17), (0.44, 0.16, 0.19),
        (0.34, 0.04, 0.12), (0.66, -0.10, 0.14), (0.48, -0.30, 0.09), (0.78, 0.30, 0.10), (0.06, 0.22, 0.07),
        (-0.25, 0.86, 0.07), (0.0, 0.88, 0.07), (0.22, 0.86, 0.06)]
# craters: u, v, rim radius in model units, kind ("ray" bright ejecta, "dark" flooded floor, "peak" central peak)
CRATERS = [(-0.12, -0.72, 0.034, "ray peak"), (-0.33, 0.12, 0.036, "ray peak"), (-0.62, 0.14, 0.020, "ray"), (-0.70, 0.40, 0.019, "ray"),
           (-0.13, 0.80, 0.034, "dark"), (-0.06, -0.87, 0.046, ""), (-0.03, -0.15, 0.024, ""), (-0.05, -0.245, 0.019, ""),
           (-0.04, -0.33, 0.016, "peak"), (0.43, -0.20, 0.026, "peak"), (0.86, -0.15, 0.028, ""), (0.78, -0.42, 0.032, "peak"),
           (-0.07, 0.50, 0.022, "dark"), (0.20, 0.77, 0.023, ""), (0.20, 0.67, 0.018, ""), (0.47, 0.53, 0.022, ""),
           (-0.92, -0.09, 0.032, "dark"), (-0.60, -0.30, 0.026, ""), (0.05, -0.79, 0.032, ""), (-0.28, -0.78, 0.030, ""),
           (0.13, -0.64, 0.028, ""), (0.26, -0.66, 0.026, ""), (0.085, -0.095, 0.024, ""), (0.075, -0.20, 0.021, ""),
           (0.02, -0.52, 0.024, ""), (0.50, -0.48, 0.020, "peak"), (0.50, -0.36, 0.022, ""), (-0.62, -0.66, 0.036, "dark"),
           (-0.36, -0.35, 0.017, ""), (-0.19, 0.25, 0.017, ""), (0.50, 0.73, 0.021, ""), (0.75, 0.46, 0.024, ""),
           (0.36, -0.80, 0.030, ""), (0.62, -0.62, 0.026, ""), (-0.44, -0.56, 0.024, ""), (0.28, -0.44, 0.020, "")]
# Tycho's rays: azimuth (degrees, from north towards the left of the disc), length and half width (radians)
RAYS = [(-22.0, 1.05, 0.022), (38.0, 0.95, 0.018), (-78.0, 0.80, 0.016), (8.0, 0.60, 0.014), (72.0, 0.55, 0.014),
        (-48.0, 0.50, 0.012), (118.0, 0.34, 0.012), (-128.0, 0.32, 0.012), (165.0, 0.26, 0.010), (-165.0, 0.22, 0.010)]


def _frame_z(d):
    """Rotation whose local Z is the unit vector d."""
    d = np.asarray(d, float) / np.linalg.norm(d)
    x = np.cross(d, (0.0, 0.0, 1.0) if abs(d[2]) < 0.9 else (1.0, 0.0, 0.0))
    x /= np.linalg.norm(x)
    return np.stack([x, np.cross(d, x), d], 1)


def fbm(p, seed, freq=5.0, octaves=3):
    """Cheap smooth noise in about -1..1: a few octaves of randomly oriented waves."""
    rng = np.random.default_rng(seed)
    out, amp, total = np.zeros(len(p)), 1.0, 0.0
    for _ in range(octaves):
        for _ in range(5):
            w = rng.normal(0.0, 1.0, 3)
            out += amp * 0.45 * np.sin(p @ (w * freq / np.linalg.norm(w)) + rng.uniform(0.0, 2.0 * math.pi))
        total += amp
        amp *= 0.5
        freq *= 2.1
    return out / total


def build(voxel=0.0036):
    root = studio.empty("moon")
    centre = np.array([0.0, 0.0, R])
    rng = np.random.default_rng(12)
    e = math.radians(studio.SPRITE_ELEV)
    to_cam, right, up = np.array([0.0, -math.cos(e), math.sin(e)]), np.array([1.0, 0.0, 0.0]), np.array([0.0, math.sin(e), math.cos(e)])

    def aim(u, v):
        """Unit direction seen at (u, v) on the disc, in units of the radius."""
        w = math.sqrt(max(0.0, 1.0 - u * u - v * v))
        return u * right + v * up + w * to_cam

    seas = [(aim(u, v), a) for u, v, a in SEAS]
    craters = []
    for u, v, rho, kind in CRATERS:      # neighbours may touch but never overlap
        d = aim(u, v)
        for c in craters:
            rho = min(rho, math.acos(float(np.clip(d @ c[0], -1, 1))) * R - c[1] - 0.004)
        if rho >= 0.012:
            craters.append((d, rho, 0.007 + 0.18 * rho, kind))
    for _ in range(400):                 # small craters sprinkled over the near-side highlands
        if len(craters) >= len(CRATERS) + 34:
            break
        d = rng.normal(0, 1, 3)
        d /= np.linalg.norm(d)
        rho = rng.uniform(0.012, 0.024)
        if d @ to_cam < 0.12 or any(math.acos(float(np.clip(d @ s, -1, 1))) < a + 0.03 for s, a in seas):
            continue
        if all(math.acos(float(np.clip(d @ c[0], -1, 1))) * R > rho + c[1] + 0.012 for c in craters):
            craters.append((d, rho, 0.005 + 0.14 * rho, ""))
    S = sdf.Sculpt((-R - 0.03, -R - 0.03, -0.03), (R + 0.03, R + 0.03, 2 * R + 0.03), voxel)
    S.add(sphere(centre, R, tag="moon"))
    for d, rho, dep, kind in craters:   # raised rim first, then the bowl, then a peak
        S.add(torus((0, 0, 0), rho * 1.02, max(rho * 0.13, 0.0042), frame=Frame(_frame_z(d), t=centre + d * (R - rho * 0.05)), tag="rim"), rho * 0.16)
    for d, rho, dep, kind in craters:
        rc = (rho * rho + dep * dep) / (2 * dep)
        S.cut(sphere(centre + d * (R + rc - dep), rc, tag="bowl"), rho * 0.08)
    for d, rho, dep, kind in craters:
        if "peak" in kind:
            S.add(sphere(centre + d * (R - dep), rho * 0.20, tag="peak"), rho * 0.20)
    co, quads, no, curv = sdf.carve(S, facets=dict(spacing=0.09, depth=(0.0006, 0.0014), seed=8, tilt=0.06))

    ph = co - centre
    ph /= np.linalg.norm(ph, axis=1, keepdims=True)

    def ang(d):
        return np.arccos(np.clip(ph @ d, -1.0, 1.0))

    # layer 1: the seas, patches melted together, with a wandering shoreline
    m_sea = np.full(len(co), -1.0)
    for d, a in seas:
        m_sea = -smin(-m_sea, -(a - ang(d)) * R, 0.02)
    m_sea += 0.016 * fbm(co, 3, 6.0) + 0.007 * fbm(co, 4, 19.0, 2)
    sea, sea_dark = np.array(studio.lin(SEA)), np.array(studio.lin(SEA_DARK))
    c_sea = sea[None, :] + (sea_dark - sea)[None, :] * np.clip(0.5 + 0.9 * fbm(co, 5, 4.0), 0.0, 1.0)[:, None]
    # layer 2: crater floors a shade deeper; flooded ones take the colour of the seas
    d_bowl = S.dist(co, "bowl", mode="cut")
    m_bowl = np.where(d_bowl < 0.004, 0.004 - d_bowl, -0.01)
    c_floor = np.empty((len(co), 3))
    c_floor[:] = studio.lin(FLOOR)
    for d, rho, dep, kind in craters:
        if "dark" in kind:
            c_floor[ang(d) * R < rho * 1.15] = studio.lin(SEA_DARK)
    # painted relief inside each bowl: the wall under the sun falls into shade, the far wall catches it
    key = np.array(studio.KEY_DIR) / np.linalg.norm(studio.KEY_DIR)
    tilt = no @ key - ph @ key
    c_floor = c_floor + (np.array(studio.lin(FLOOR_SHADE))[None, :] - c_floor) * (0.85 * sstep(0.0, -0.30, tilt))[:, None]
    c_floor = c_floor + (np.array(studio.lin(FLOOR_LIT))[None, :] - c_floor) * (0.70 * sstep(0.02, 0.30, tilt))[:, None]
    # layer 3: Tycho's rays, crisp pale strokes
    dT = craters[0][0]
    e1 = up - dT * (up @ dT)
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(dT, e1)
    aT, az = ang(dT), np.arctan2(ph @ e2, ph @ e1)
    m_ray = np.full(len(co), -0.01)
    for az_k, length, width in RAYS:
        lateral = np.abs((az - math.radians(az_k) + math.pi) % (2.0 * math.pi) - math.pi) * np.sin(aT)
        half = width * np.clip(1.0 - aT / length, 0.0, 1.0) ** 0.45
        half = np.where(half >= 0.006, half, -1.0)      # a stroke ends blunt: a hairline tip breaks into dots
        m_ray = np.maximum(m_ray, np.minimum(half - lateral, aT - 1.5 * craters[0][1] / R) * R)
    m_ray = np.where(m_bowl > 0, -0.01, m_ray)
    # highlands: a little warmer in broad patches, paler round the young bright craters
    high, warm, ray = np.array(studio.lin(HIGH)), np.array(studio.lin(HIGH_WARM)), np.array(studio.lin(RAY))
    c0 = high[None, :] + (warm - high)[None, :] * np.clip(0.5 + 0.9 * fbm(co, 6, 3.5), 0.0, 1.0)[:, None]
    halo = np.zeros(len(co))
    for d, rho, dep, kind in craters:
        if "ray" in kind:
            halo = np.maximum(halo, sstep(2.5 * rho, 0.9 * rho, ang(d) * R))
    c0 = c0 + (ray[None, :] - c0) * (0.60 * halo)[:, None]
    c_sea = c_sea + (ray[None, :] - c_sea) * (0.40 * halo)[:, None]

    moon = studio.mesh_object("moon-rock", co, quads, parent=root)
    studio.paint(moon, c0, [(c_sea, m_sea), (c_floor, m_bowl), (studio.lin(RAY), m_ray)], gloss=np.full(len(co), 0.08), curv=curv)
    moon.data.materials.append(studio.painted_wood("moon-paint", wobble=0.005, rough=0.62, coat=0.08, wear=0.25, wood="#F6F1E6"))

    refs = {"top": (0.0, 0.0, 2 * R), "groundCenter": (0.0, 0.0, 0.0), "center": centre}
    real = {"heightM": DIAMETER_M, "widthM": DIAMETER_M, "metersPerUnit": DIAMETER_M / (2 * R),
            "reference": "mean diameter = 3474.8 km"}
    # pale stone shows every tint: under the mint lawn's bounce it turned green, so it stands on warm grey
    return {"objects": [moon], "refs": refs, "real": real, "root": root, "ground": (0.60, 0.57, 0.52), "shoot": {"shadow_margin": .32}}
