"""Original Blender 5.2 Cycles OptiX renders for Witlands store identity.

All geometry, shaders, lighting, and sky gradients are authored directly in
Blender 5.2 using original beveled meshes — zero AI imagery, zero vector world.

Usage:
  blender -b --factory-startup -t 4 --python-exit-code 1 \
      -P art/identity/render.py -- proposal-a
  blender -b --factory-startup -t 4 --python-exit-code 1 \
      -P art/identity/render.py -- final-icon --variant a

Jobs:
  proposal-a        512x512 opaque preview (Heroic 3/4 Float)
  proposal-b        512x512 opaque preview (Royal Emblem Crest)
  final-icon        1024x1024 opaque store icon master
  final-favicon     512x512 opaque tight-crop favicon master
  final-adaptive    1024x1024 transparent Android adaptive foreground
  final-feature-bg  1024x500 opaque wide sky-archipelago hero backdrop
"""

from __future__ import annotations

import sys
from math import cos, exp, pi, radians, sin, sqrt, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache" / "identity"


# ---------------------------------------------------------------------------
# CLI parsing
# ---------------------------------------------------------------------------
def parse_args() -> tuple[str, str]:
    argv = sys.argv
    if "--" not in argv:
        raise SystemExit(__doc__)
    args = argv[argv.index("--") + 1 :]
    if not args:
        raise SystemExit(__doc__)
    job = args[0]
    variant = "a"
    if "--variant" in args:
        idx = args.index("--variant")
        if idx + 1 < len(args):
            variant = args[idx + 1].lower()
    if variant not in ("a", "b"):
        raise SystemExit(f"Unsupported variant: {variant}")
    return job, variant


# ---------------------------------------------------------------------------
# Color & material helpers
# ---------------------------------------------------------------------------
def srgb_to_linear(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    vals = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255.0
        lin = c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        vals.append(lin)
    return (vals[0], vals[1], vals[2], 1.0)


def make_mat(
    name: str,
    color_hex: str,
    *,
    metal: float = 0.0,
    rough: float = 0.35,
    coat: float = 0.0,
    coat_rough: float = 0.16,
    sheen: float = 0.0,
    sheen_hex: str | None = None,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
    grain: tuple[float, float, str] | None = None,
    subsurf: float = 0.0,
) -> bpy.types.Material:
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bs = nt.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = srgb_to_linear(color_hex)
    bs.inputs["Metallic"].default_value = metal
    bs.inputs["Roughness"].default_value = rough
    if "Coat Weight" in bs.inputs:
        bs.inputs["Coat Weight"].default_value = coat
        bs.inputs["Coat Roughness"].default_value = coat_rough
    if sheen and "Sheen Weight" in bs.inputs:
        bs.inputs["Sheen Weight"].default_value = sheen
        bs.inputs["Sheen Roughness"].default_value = 0.55
        if sheen_hex:
            bs.inputs["Sheen Tint"].default_value = srgb_to_linear(sheen_hex)
    if subsurf and "Subsurface Weight" in bs.inputs:
        bs.inputs["Subsurface Weight"].default_value = subsurf
        bs.inputs["Subsurface Scale"].default_value = 0.05
    if emission_hex and emission_strength > 0:
        bs.inputs["Emission Color"].default_value = srgb_to_linear(emission_hex)
        bs.inputs["Emission Strength"].default_value = emission_strength
    if grain:
        scale, bump_dist, tint_hex = grain
        tc = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 3.0
        noise.inputs["Roughness"].default_value = 0.58
        nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.25
        ramp.color_ramp.elements[0].color = srgb_to_linear(color_hex)
        ramp.color_ramp.elements[1].position = 0.78
        ramp.color_ramp.elements[1].color = srgb_to_linear(tint_hex)
        nt.links.new(noise.outputs["Fac"], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], bs.inputs["Base Color"])
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.22
        bump.inputs["Distance"].default_value = bump_dist
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs[0], bs.inputs["Normal"])
    return mat


def palette() -> dict[str, bpy.types.Material]:
    return {
        "steel_white": make_mat(
            "SteelWhite",
            "#ECF4FD",
            metal=0.40,
            rough=0.22,
            coat=0.45,
            coat_rough=0.14,
            grain=(28.0, 0.002, "#FFFFFF"),
        ),
        "steel_wing": make_mat(
            "SteelWing",
            "#F6FAFF",
            metal=0.34,
            rough=0.20,
            coat=0.52,
            coat_rough=0.12,
            grain=(36.0, 0.0018, "#DCE9F8"),
        ),
        "steel_shade": make_mat(
            "SteelShade",
            "#C6DAF0",
            metal=0.46,
            rough=0.27,
            coat=0.30,
        ),
        "gold": make_mat(
            "HoneyGold",
            "#FFC21A",
            metal=0.78,
            rough=0.22,
            coat=0.36,
            coat_rough=0.14,
            grain=(42.0, 0.0015, "#FFE57F"),
        ),
        "gold_deep": make_mat(
            "GoldDeep",
            "#D99400",
            metal=0.76,
            rough=0.28,
            coat=0.26,
            grain=(35.0, 0.002, "#FFC832"),
        ),
        "plume_red": make_mat(
            "PlumeRed",
            "#DE1A36",
            metal=0.02,
            rough=0.38,
            sheen=0.65,
            sheen_hex="#FF8A7A",
            coat=0.22,
            coat_rough=0.28,
            grain=(24.0, 0.004, "#FF5244"),
            subsurf=0.12,
        ),
        "plume_tip": make_mat(
            "PlumeTip",
            "#FF4E42",
            metal=0.02,
            rough=0.36,
            sheen=0.70,
            sheen_hex="#FFB09A",
            coat=0.20,
            grain=(26.0, 0.003, "#FF7A5E"),
            subsurf=0.14,
        ),
        "skin": make_mat(
            "FriendlySkin",
            "#FFCFB0",
            metal=0.0,
            rough=0.46,
            subsurf=0.22,
            grain=(30.0, 0.001, "#FFE2CC"),
        ),
        "cheek": make_mat(
            "WarmCheek",
            "#FF9F8E",
            metal=0.0,
            rough=0.50,
            subsurf=0.18,
        ),
        "eye_ink": make_mat(
            "EyeInk",
            "#101A2B",
            metal=0.05,
            rough=0.08,
            coat=0.90,
            coat_rough=0.04,
        ),
        "eye_glint": make_mat(
            "EyeGlint",
            "#FFFFFF",
            rough=0.05,
            emission_hex="#FFFFFF",
            emission_strength=2.2,
        ),
        "inner_dark": make_mat(
            "HelmetInterior",
            "#1A2A46",
            metal=0.18,
            rough=0.62,
        ),
        "mint_top": make_mat(
            "MintTop",
            "#1CD4A2",
            metal=0.04,
            rough=0.36,
            coat=0.22,
            coat_rough=0.22,
            grain=(11.0, 0.005, "#42F0BE"),
            subsurf=0.08,
        ),
        "mint_rim": make_mat(
            "MintRim",
            "#10A07C",
            metal=0.06,
            rough=0.42,
            coat=0.15,
            grain=(16.0, 0.004, "#1FD6A4"),
        ),
        "island_rock": make_mat(
            "IslandRock",
            "#1E456B",
            metal=0.08,
            rough=0.64,
            grain=(9.0, 0.009, "#2E6A98"),
        ),
        "island_rock_dark": make_mat(
            "IslandRockDark",
            "#112945",
            metal=0.06,
            rough=0.72,
            grain=(12.0, 0.008, "#1F446E"),
        ),
        "cloud_white": make_mat(
            "CloudWhite",
            "#EAF6FF",
            metal=0.0,
            rough=0.88,
            sheen=0.35,
            sheen_hex="#FFFFFF",
            emission_hex="#7ACBF2",
            emission_strength=0.18,
        ),
    }


# ---------------------------------------------------------------------------
# Mesh builders
# ---------------------------------------------------------------------------
def link_obj(
    name: str,
    bm: bmesh.types.BMesh,
    mat: bpy.types.Material,
    parent: bpy.types.Object | None = None,
    *,
    smooth: bool = True,
    bevel: float = 0.0,
    bevel_segs: int = 2,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    scale=(1.0, 1.0, 1.0),
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth and len(mesh.polygons):
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    elif len(mesh.polygons):
        mesh.polygons.foreach_set("use_smooth", [False] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.location = location
    obj.rotation_euler = rotation
    obj.scale = scale
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = bevel_segs
        mod.limit_method = "ANGLE"
        mod.angle_limit = radians(28)
        mod.use_clamp_overlap = True
    if parent:
        obj.parent = parent
    return obj


def loft_tube(
    rings: list[list[Vector]],
    cap_start: bool = True,
    cap_end: bool = True,
) -> bmesh.types.BMesh:
    bm = bmesh.new()
    n = len(rings[0])
    vert_rings = [[bm.verts.new(p) for p in ring] for ring in rings]
    for r0, r1 in zip(vert_rings[:-1], vert_rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    if cap_start:
        c = sum(rings[0], Vector()) / n
        vc = bm.verts.new(c)
        for i in range(n):
            bm.faces.new((vert_rings[0][(i + 1) % n], vert_rings[0][i], vc))
    if cap_end:
        c = sum(rings[-1], Vector()) / n
        vc = bm.verts.new(c)
        for i in range(n):
            bm.faces.new((vert_rings[-1][i], vert_rings[-1][(i + 1) % n], vc))
    return bm


def make_sphere_bm(rx: float, ry: float, rz: float, segs: int = 36, rings: int = 24) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co.x *= rx
        v.co.y *= ry
        v.co.z *= rz
    return bm


def make_hex_prism(
    radius: float,
    z_bot: float,
    z_top: float,
    rot_z: float = 0.0,
    top_scale: float = 1.0,
    bot_scale: float = 1.0,
) -> bmesh.types.BMesh:
    """Pointy-top hexagon (matching Witlands art/realm/sculpt.py)."""
    bm = bmesh.new()
    bot_v = []
    top_v = []
    for i in range(6):
        a = pi / 6 + i * pi / 3 + rot_z
        bot_v.append(bm.verts.new((radius * bot_scale * cos(a), radius * bot_scale * sin(a), z_bot)))
        top_v.append(bm.verts.new((radius * top_scale * cos(a), radius * top_scale * sin(a), z_top)))
    bm.faces.new(bot_v[::-1])
    bm.faces.new(top_v)
    for i in range(6):
        j = (i + 1) % 6
        bm.faces.new((bot_v[i], bot_v[j], top_v[j], top_v[i]))
    return bm


def make_hex_ring(
    inner_r: float,
    outer_r: float,
    z_bot: float,
    z_top: float,
    rot_z: float = 0.0,
    chamfer: float = 0.0,
) -> bmesh.types.BMesh:
    bm = bmesh.new()
    rings = []
    if chamfer > 0:
        specs = [
            (outer_r - chamfer, z_bot),
            (outer_r, z_bot + chamfer),
            (outer_r, z_top - chamfer),
            (outer_r - chamfer, z_top),
            (inner_r + chamfer * 0.5, z_top),
            (inner_r, z_top - chamfer * 0.5),
            (inner_r, z_bot + chamfer * 0.5),
            (inner_r + chamfer * 0.5, z_bot),
        ]
    else:
        specs = [
            (outer_r, z_bot),
            (outer_r, z_top),
            (inner_r, z_top),
            (inner_r, z_bot),
        ]
    for r, z in specs:
        ring = []
        for i in range(6):
            a = pi / 6 + i * pi / 3 + rot_z
            ring.append(bm.verts.new((r * cos(a), r * sin(a), z)))
        rings.append(ring)
    nr = len(rings)
    for ri in range(nr):
        r0 = rings[ri]
        r1 = rings[(ri + 1) % nr]
        for i in range(6):
            j = (i + 1) % 6
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    return bm


def make_feather_blade(
    length: float,
    width: float,
    thickness: float,
    sweep_up: float,
    sweep_back: float,
    curl_tip: float,
    segments: int = 22,
    profile_n: int = 18,
) -> bmesh.types.BMesh:
    """Friendly carved airfoil feather blade extending along +X with a soft rounded tip."""
    rings = []
    for s in range(segments + 1):
        t = s / segments
        # Rounded toy-like feather silhouette: broad midsection, plump rounded tip (no needle spike!)
        if t < 0.85:
            u = t / 0.85
            w = width * (0.56 + 0.56 * sin(pi * (u ** 0.72)))
        else:
            u = (t - 0.85) / 0.15
            w = width * 0.56 * sqrt(max(0.02, 1.0 - u * u))
        th = thickness * (1.0 - 0.42 * (t ** 1.6)) * (0.35 + 0.65 * sqrt(max(0.03, 1.0 - max(0.0, t - 0.80) / 0.20)))
        x = t * length
        z = sweep_up * (t ** 1.48) + curl_tip * max(0.0, t - 0.55) ** 2 * 2.2
        y = sweep_back * (t ** 1.32)
        slope_z = sweep_up * 1.48 * max(t, 0.05) ** 0.48 / max(length, 0.01)
        angle_y = -0.32 * slope_z
        rot = Matrix.Rotation(angle_y, 3, "Y") @ Matrix.Rotation(radians(-14 + 16 * t), 3, "X")
        center = Vector((x, y, z))
        ring = []
        for k in range(profile_n):
            a = tau * k / profile_n
            py = th * sin(a) * (1.10 if sin(a) < 0 else 0.90)
            pz = w * cos(a) * (0.60 if cos(a) > 0 else 0.50)
            local = Vector((0.0, py, pz))
            ring.append(center + rot @ local)
        rings.append(ring)
    return loft_tube(rings, cap_start=True, cap_end=True)


def make_plume_lobe(
    pts: list[tuple[Vector, float, float]],
    ring_n: int = 18,
) -> bmesh.types.BMesh:
    """Smooth lofted feather crest segment along a 3D centerline."""
    rings = []
    count = len(pts)
    for i, (center, rx, rz) in enumerate(pts):
        if i == 0:
            tan = (pts[1][0] - pts[0][0]).normalized()
        elif i == count - 1:
            tan = (pts[-1][0] - pts[-2][0]).normalized()
        else:
            tan = (pts[i + 1][0] - pts[i - 1][0]).normalized()
        side = Vector((1.0, 0.0, 0.0))
        if abs(tan.dot(side)) > 0.9:
            side = Vector((0.0, 1.0, 0.0))
        up = tan.cross(side).normalized()
        side = up.cross(tan).normalized()
        ring = []
        for k in range(ring_n):
            a = tau * k / ring_n
            # Slight pinched keel ridge on top for sculpted comic-book feather crease
            ridge = 1.0 + 0.08 * cos(2 * a)
            offset = side * (rx * cos(a) * ridge) + up * (rz * sin(a) * ridge)
            ring.append(center + offset)
        rings.append(ring)
    return loft_tube(rings, cap_start=True, cap_end=True)


# ---------------------------------------------------------------------------
# Hero Witlands Miniature: Winged White-Steel Helmet + Red Plume + Hex Island
# ---------------------------------------------------------------------------
def build_winged_helmet(
    mats: dict[str, bpy.types.Material],
    *,
    wing_spread: float = 1.0,
    wing_lift: float = 1.0,
    plume_sweep_x: float = 0.22,
    plume_height: float = 1.0,
) -> bpy.types.Object:
    root = bpy.data.objects.new("HeroHelmet", None)
    bpy.context.scene.collection.objects.link(root)

    # 1. Helmet outer dome (clean rounded storybook helm with open front face recess)
    dome = make_sphere_bm(0.77, 0.77, 0.74, segs=48, rings=32)
    for v in dome.verts:
        if v.co.z < -0.22:
            t = min(1.0, (-0.22 - v.co.z) / 0.52)
            v.co.z = -0.22 - 0.26 * t
        # Carve wide open face bay so visor + chin guard cleanly frame the friendly face!
        if v.co.y < -0.10 and -0.44 < v.co.z < 0.24:
            frontness = max(0.0, (-v.co.y - 0.10) / 0.67)
            vert = 1.0 - abs((v.co.z + 0.10) / 0.34)
            v.co.y += 0.46 * frontness * max(0.0, vert)
    link_obj("HelmetDome", dome, mats["steel_white"], root, location=(0, 0.04, 0.64))

    # Dark recessed interior cavity behind face window for crisp storybook depth
    cavity = make_sphere_bm(0.66, 0.56, 0.56, segs=32, rings=20)
    link_obj("HelmetCavity", cavity, mats["inner_dark"], root, location=(0, 0.08, 0.44))

    # 2. Slim crisp lower chin-guard curving cleanly BELOW cheeks (z_top ~0.22 at front center!)
    chin_rings = []
    arc_steps = 32
    tube_n = 16
    for i in range(arc_steps + 1):
        t = i / arc_steps
        ang = radians(-96 + 192 * t)
        u = abs(ang) / radians(96)
        cx = 0.76 * sin(ang)
        cy = -0.70 * cos(ang) + 0.02
        cz = 0.13 + 0.24 * (u ** 1.55)
        rad_h = 0.098 + 0.032 * (u ** 1.4)
        rad_t = 0.095
        out = Vector((sin(ang), -cos(ang), -0.05)).normalized()
        up = Vector((0.0, -0.05, 1.0)).normalized()
        ring = []
        for k in range(tube_n):
            a = tau * k / tube_n
            # Slightly flattened shield bevel front face, smooth rounded edges
            px = rad_t * cos(a) * (0.95 if cos(a) > 0 else 0.90)
            pz = rad_h * sin(a)
            ring.append(Vector((cx, cy, cz)) + out * px + up * pz)
        chin_rings.append(ring)
    link_obj("ChinGuard", loft_tube(chin_rings), mats["steel_white"], root)

    # Honey-gold lower collar trim hugging base of chin-guard
    gold_chin_rings = []
    for i in range(arc_steps + 1):
        t = i / arc_steps
        ang = radians(-94 + 188 * t)
        u = abs(ang) / radians(94)
        cx = 0.765 * sin(ang)
        cy = -0.705 * cos(ang) + 0.02
        cz = 0.038 + 0.19 * (u ** 1.55)
        out = Vector((sin(ang), -cos(ang), 0.0)).normalized()
        up = Vector((0.0, 0.0, 1.0))
        gold_chin_rings.append([Vector((cx, cy, cz)) + out * (0.042 * cos(tau * k / 12)) + up * (0.042 * sin(tau * k / 12)) for k in range(12)])
    link_obj("GoldCollarRim", loft_tube(gold_chin_rings), mats["gold"], root)

    # 3. Generous friendly peeking face — crystal clear eyes & catchlights at 40 px!
    face = make_sphere_bm(0.60, 0.45, 0.46, segs=40, rings=26)
    link_obj("Face", face, mats["skin"], root, location=(0, -0.27, 0.40))

    # Soft friendly button nose
    nose = make_sphere_bm(0.088, 0.095, 0.068, segs=20, rings=14)
    link_obj("Nose", nose, mats["skin"], root, location=(0, -0.71, 0.355))

    # Rosy warm cheek puffs
    for sx in (-1, 1):
        ck = make_sphere_bm(0.105, 0.045, 0.062, segs=18, rings=12)
        link_obj(f"Cheek_{sx}", ck, mats["cheek"], root, location=(sx * 0.34, -0.60, 0.325))

    # Big cheerful glossy dark ink oval eyes + crisp white twin catchlights
    for sx in (-1, 1):
        eye = make_sphere_bm(0.095, 0.056, 0.128, segs=24, rings=16)
        # Warm sunlit eyes slightly lowered for extra adorable friendly proportions
        link_obj(
            f"Eye_{sx}",
            eye,
            mats["eye_ink"],
            root,
            location=(sx * 0.23, -0.665, 0.42),
            rotation=(radians(4), radians(-sx * 6), radians(sx * 14)),
        )
        gl1 = make_sphere_bm(0.036, 0.022, 0.038, segs=14, rings=10)
        link_obj(
            f"EyeGlintMain_{sx}",
            gl1,
            mats["eye_glint"],
            root,
            location=(sx * 0.23 - 0.030, -0.716, 0.467),
        )
        gl2 = make_sphere_bm(0.017, 0.012, 0.017, segs=10, rings=8)
        link_obj(
            f"EyeGlintSub_{sx}",
            gl2,
            mats["eye_glint"],
            root,
            location=(sx * 0.23 + 0.030, -0.713, 0.373),
        )

    # 4. Crisp angled shield visor plate (echoing knight-0.webp — flat chamfered brow, NOT a fat tube!)
    bm_v = bmesh.new()
    v_cols = 32
    front_top, front_bot, back_top, back_bot = [], [], [], []
    for i in range(v_cols + 1):
        t = i / v_cols
        ang = radians(-80 + 160 * t)
        u = abs(ang) / radians(80)  # 0 at center nose bridge, 1 at temples
        r_base = 0.805 + 0.04 * (1.0 - u)
        # Bottom edge arches high over eyes so face & catchlights stay wide open even from high camera!
        z_bot = 0.655 + 0.055 * (u ** 1.2) - 0.068 * (1.0 - u) ** 2.2
        # Top edge rises cleanly toward forehead crown shield point
        z_top = 0.945 + 0.085 * (1.0 - u) ** 1.4 - 0.095 * (u ** 1.6)
        thick = 0.075
        flare = 0.055 * (1.0 - u * 0.5)
        sx_a, cy_a = sin(ang), -cos(ang)
        front_bot.append(bm_v.verts.new(((r_base + flare) * sx_a, (r_base + flare) * cy_a, z_bot)))
        front_top.append(bm_v.verts.new((r_base * sx_a, r_base * cy_a, z_top)))
        back_bot.append(bm_v.verts.new(((r_base + flare - thick) * sx_a, (r_base + flare - thick) * cy_a, z_bot)))
        back_top.append(bm_v.verts.new(((r_base - thick) * sx_a, (r_base - thick) * cy_a, z_top)))
    for i in range(v_cols):
        bm_v.faces.new((front_bot[i], front_bot[i + 1], front_top[i + 1], front_top[i]))
        bm_v.faces.new((back_bot[i + 1], back_bot[i], back_top[i], back_top[i + 1]))
        bm_v.faces.new((front_top[i], front_top[i + 1], back_top[i + 1], back_top[i]))
        bm_v.faces.new((back_bot[i], back_bot[i + 1], front_bot[i + 1], front_bot[i]))
    bm_v.faces.new((back_bot[0], front_bot[0], front_top[0], back_top[0]))
    bm_v.faces.new((front_bot[-1], back_bot[-1], back_top[-1], front_top[-1]))
    link_obj("VisorPlate", bm_v, mats["steel_white"], root, smooth=True, bevel=0.018, bevel_segs=3)

    # Honey-gold brow edge tracing the crisp upper arch of the visor plate
    brow_rings = []
    for i in range(29):
        t = i / 28
        ang = radians(-80 + 160 * t)
        u = abs(ang) / radians(80)
        r_base = 0.808 + 0.04 * (1.0 - u)
        cz = 0.945 + 0.085 * (1.0 - u) ** 1.4 - 0.095 * (u ** 1.6)
        out = Vector((sin(ang), -cos(ang), 0.0)).normalized()
        up = Vector((0.0, 0.0, 1.0))
        brow_rings.append([Vector((r_base * sin(ang), -r_base * cos(ang), cz)) + out * (0.036 * cos(tau * k / 12)) + up * (0.036 * sin(tau * k / 12)) for k in range(12)])
    link_obj("GoldBrowBand", loft_tube(brow_rings), mats["gold"], root)

    # Three crisp sculpted vertical visor flutes proudly seated on the EXTERIOR visor face!
    for fx_deg, fz, fh in ((-21, 0.795, 0.11), (0, 0.805, 0.14), (21, 0.795, 0.11)):
        ang = radians(fx_deg)
        u = abs(ang) / radians(80)
        r_surf = 0.805 + 0.04 * (1.0 - u) + 0.038
        flute_bm = make_sphere_bm(0.034, 0.034, fh, segs=18, rings=14)
        link_obj(
            f"VisorFlute_{fx_deg}",
            flute_bm,
            mats["gold"],
            root,
            location=(r_surf * sin(ang), -r_surf * cos(ang), fz),
            rotation=(radians(-10), 0.0, ang),
        )

    # Honey-gold crown center ridge & flared socket (clean sculpted silhouette, no tiny needle fins!)
    ridge_pts = [
        (Vector((0.0, -0.45, 1.15)), 0.068, 0.072),
        (Vector((0.0, -0.18, 1.32)), 0.092, 0.105),
        (Vector((0.0, 0.10, 1.36)), 0.108, 0.120),
        (Vector((0.0, 0.40, 1.24)), 0.084, 0.096),
        (Vector((0.0, 0.65, 0.96)), 0.056, 0.066),
    ]
    link_obj("GoldCrownRidge", make_plume_lobe(ridge_pts, ring_n=22), mats["gold"], root)

    socket_bm = bmesh.new()
    bmesh.ops.create_cone(socket_bm, cap_ends=True, cap_tris=False, segments=28, radius1=0.195, radius2=0.14, depth=0.22)
    link_obj("PlumeSocket", socket_bm, mats["gold"], root, location=(0.0, -0.02, 1.34), bevel=0.025, bevel_segs=3)
    ring_bm = make_hex_ring(0.145, 0.23, -0.04, 0.04, chamfer=0.016)
    link_obj("PlumeSocketCollar", ring_bm, mats["gold_deep"], root, location=(0.0, -0.02, 1.26), smooth=True)

    # 5. Friendly sculpted white-steel helmet wings with soft rounded feather tips!
    for sx in (-1, 1):
        clasp = make_sphere_bm(0.135, 0.185, 0.185, segs=24, rings=16)
        link_obj(
            f"WingClasp_{sx}",
            clasp,
            mats["gold"],
            root,
            location=(sx * 0.785, -0.02, 0.64),
        )
        rivet = make_sphere_bm(0.068, 0.092, 0.092, segs=16, rings=12)
        link_obj(
            f"WingRivet_{sx}",
            rivet,
            mats["steel_white"],
            root,
            location=(sx * 0.885, -0.04, 0.64),
        )

        wing_root = bpy.data.objects.new(f"WingRoot_{sx}", None)
        bpy.context.scene.collection.objects.link(wing_root)
        wing_root.parent = root
        wing_root.location = (sx * 0.78, 0.04, 0.66)
        wing_root.scale = (sx * wing_spread, 1.0, wing_lift)
        # Constant Z rotation mirrors cleanly under sx scaling in X!
        wing_root.rotation_euler = (radians(-6), radians(-10), radians(14))

        feather_specs = [
            ("Top", 1.16, 0.36, 0.105, 0.74, 0.24, 0.12, (0.0, 0.0, 0.05), -14, "steel_wing"),
            ("Mid", 0.96, 0.31, 0.092, 0.40, 0.30, 0.05, (0.02, 0.08, -0.06), -2, "steel_white"),
            ("Low", 0.70, 0.26, 0.082, 0.14, 0.34, 0.02, (0.04, 0.14, -0.15), 11, "steel_shade"),
            ("GoldEdge", 0.56, 0.15, 0.090, 0.38, 0.14, 0.04, (-0.02, -0.07, 0.06), -14, "gold"),
        ]
        for fname, fl, fw, ft, su, sb, ct, off, ry, mkey in feather_specs:
            fbm = make_feather_blade(fl, fw, ft, su, sb, ct)
            link_obj(
                f"Wing_{sx}_{fname}",
                fbm,
                mats[mkey],
                wing_root,
                location=off,
                rotation=(0.0, radians(ry), 0.0),
            )

    # 6. Lush sweeping crimson plume — silky smooth curved crest (zero detached blobs!)
    sx_p = plume_sweep_x
    ph = plume_height
    plume_main = [
        (Vector((0.0, -0.02, 1.36)), 0.13, 0.13),
        (Vector((sx_p * 0.05, -0.06, 1.56 * (0.86 + 0.14 * ph))), 0.22, 0.21),
        (Vector((sx_p * 0.28, -0.02, 1.82 * (0.86 + 0.14 * ph))), 0.28, 0.26),
        (Vector((sx_p * 0.72, 0.16, 2.02 * (0.86 + 0.14 * ph))), 0.29, 0.26),
        (Vector((sx_p * 1.24, 0.42, 2.02 * (0.86 + 0.14 * ph))), 0.25, 0.23),
        (Vector((sx_p * 1.72, 0.68, 1.84 * (0.86 + 0.14 * ph))), 0.19, 0.17),
        (Vector((sx_p * 2.02, 0.88, 1.60 * (0.86 + 0.14 * ph))), 0.11, 0.10),
        (Vector((sx_p * 2.12, 0.98, 1.44 * (0.86 + 0.14 * ph))), 0.03, 0.03),
    ]
    plume_obj = link_obj("PlumeMain", make_plume_lobe(plume_main, ring_n=28), mats["plume_red"], root)
    sub = plume_obj.modifiers.new("SmoothSub", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 2

    # Seamless tucked sunlit coral upper crest ribbon flowing along the SAME spine
    plume_crest = [
        (Vector((sx_p * 0.08, -0.05, 1.64 * (0.86 + 0.14 * ph))), 0.13, 0.12),
        (Vector((sx_p * 0.34, 0.00, 1.92 * (0.86 + 0.14 * ph))), 0.21, 0.18),
        (Vector((sx_p * 0.84, 0.20, 2.12 * (0.86 + 0.14 * ph))), 0.22, 0.19),
        (Vector((sx_p * 1.40, 0.48, 2.08 * (0.86 + 0.14 * ph))), 0.16, 0.14),
        (Vector((sx_p * 1.82, 0.72, 1.88 * (0.86 + 0.14 * ph))), 0.09, 0.08),
        (Vector((sx_p * 1.98, 0.84, 1.72 * (0.86 + 0.14 * ph))), 0.02, 0.02),
    ]
    crest_obj = link_obj("PlumeCrest", make_plume_lobe(plume_crest, ring_n=24), mats["plume_tip"], root)
    sub2 = crest_obj.modifiers.new("SmoothSub", "SUBSURF")
    sub2.levels = 1
    sub2.render_levels = 2

    return root


def build_floating_hex(
    mats: dict[str, bpy.types.Material],
    *,
    radius: float = 1.62,
    thickness: float = 0.28,
    rock_depth: float = 0.72,
    rot_z: float = 0.0,
    location=(0.0, 0.0, 0.0),
    name: str = "FloatingHex",
) -> bpy.types.Object:
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    root.location = location

    # Mint top deck (bright saturated mint turf slab with crisp bevel)
    deck = make_hex_prism(radius * 0.90, -thickness * 0.52, 0.06, rot_z=rot_z, top_scale=0.985, bot_scale=1.0)
    link_obj(f"{name}_MintDeck", deck, mats["mint_top"], root, smooth=False, bevel=0.055, bevel_segs=3)

    # Secondary inner mint medallion step so subtle specular catches sunlight at 40 px!
    pad = make_hex_prism(radius * 0.70, 0.04, 0.095, rot_z=rot_z, top_scale=0.97, bot_scale=1.0)
    link_obj(f"{name}_MintPad", pad, mats["mint_rim"], root, smooth=False, bevel=0.025, bevel_segs=2)

    # Chunky honey-gold outer bezel wrapping the entire hex circumference!
    bezel = make_hex_ring(radius * 0.87, radius * 1.07, -thickness * 0.92, 0.10, rot_z=rot_z, chamfer=0.055)
    link_obj(f"{name}_GoldBezel", bezel, mats["gold"], root, smooth=False, bevel=0.022, bevel_segs=2)

    # Deep bronze collar skirt beneath gold bezel for rich value separation
    collar = make_hex_prism(radius * 1.01, -thickness * 1.32, -thickness * 0.80, rot_z=rot_z, top_scale=1.01, bot_scale=0.93)
    link_obj(f"{name}_GoldCollar", collar, mats["gold_deep"], root, smooth=False, bevel=0.022, bevel_segs=2)

    # Decorative gleaming honey-gold corner pins around the hex vertices
    for i in range(6):
        a = pi / 6 + i * pi / 3 + rot_z
        px = radius * 0.975 * cos(a)
        py = radius * 0.975 * sin(a)
        pin = make_sphere_bm(0.085, 0.085, 0.058, segs=16, rings=12)
        link_obj(f"{name}_Pin_{i}", pin, mats["gold"], root, location=(px, py, 0.105))

    # Faceted slate-ocean floating rock underside tapering cleanly to a storybook peak
    rock1 = make_hex_prism(radius * 0.91, -thickness * 1.32 - rock_depth * 0.56, -thickness * 1.24, rot_z=rot_z, top_scale=1.0, bot_scale=0.66)
    link_obj(f"{name}_RockUpper", rock1, mats["island_rock"], root, smooth=False, bevel=0.032, bevel_segs=2)

    rock2 = make_hex_prism(radius * 0.61, -thickness * 1.32 - rock_depth * 1.0, -thickness * 1.32 - rock_depth * 0.44, rot_z=rot_z + pi / 6, top_scale=1.0, bot_scale=0.22)
    link_obj(f"{name}_RockTip", rock2, mats["island_rock_dark"], root, smooth=False, bevel=0.028, bevel_segs=2)

    # Chunky side rock facets hugging upper rock rim for tactile carved charm
    for i in range(6):
        a = pi / 6 + i * pi / 3 + rot_z + 0.18
        r_off = radius * 0.68
        crag = bmesh.new()
        bmesh.ops.create_icosphere(crag, subdivisions=1, radius=radius * 0.19)
        for v in crag.verts:
            v.co.z *= 1.35
        link_obj(
            f"{name}_Crag_{i}",
            crag,
            mats["island_rock"] if i % 2 == 0 else mats["island_rock_dark"],
            root,
            smooth=False,
            location=(r_off * cos(a), r_off * sin(a), -thickness * 1.48 - rock_depth * 0.20),
            rotation=(radians(12 * (i % 3)), radians(-10), a),
        )

    return root


def build_cloud_puff(
    mats: dict[str, bpy.types.Material],
    location: tuple[float, float, float],
    scale: float = 1.0,
    name: str = "Cloud",
) -> None:
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    root.location = location
    root.scale = (scale, scale, scale)
    puffs = [
        ((0.0, 0.0, 0.0), (0.85, 0.46, 0.34)),
        ((-0.58, 0.05, -0.08), (0.54, 0.38, 0.28)),
        ((0.60, 0.02, -0.06), (0.58, 0.36, 0.30)),
        ((-0.24, -0.05, 0.22), (0.48, 0.34, 0.28)),
        ((0.26, -0.04, 0.18), (0.44, 0.32, 0.25)),
    ]
    for idx, (loc, (rx, ry, rz)) in enumerate(puffs):
        bm = make_sphere_bm(rx, ry, rz, segs=22, rings=14)
        link_obj(f"{name}_{idx}", bm, mats["cloud_white"], root, location=loc)


# ---------------------------------------------------------------------------
# Curved linear-light emissive sky dome (dark cyan/blue Witlands ground)
# ---------------------------------------------------------------------------
def build_sky_dome(
    *,
    width: float,
    height: float,
    depth_y: float,
    center_z: float,
    glow_xy: tuple[float, float],
    glow_radius: float,
    top_hex: str,
    mid_hex: str,
    bot_hex: str,
    glow_hex: str,
    warm_xy: tuple[float, float] | None = None,
    warm_hex: str = "#FFD078",
    warm_strength: float = 0.0,
    vignette_strength: float = 0.48,
    nx: int = 80,
    ny: int = 64,
) -> bpy.types.Object:
    top_c = srgb_to_linear(top_hex)[:3]
    mid_c = srgb_to_linear(mid_hex)[:3]
    bot_c = srgb_to_linear(bot_hex)[:3]
    glow_c = srgb_to_linear(glow_hex)[:3]
    warm_c = srgb_to_linear(warm_hex)[:3]

    def lerp(a, b, t):
        t = max(0.0, min(1.0, t))
        return tuple(x + (y - x) * t for x, y in zip(a, b))

    verts = []
    faces = []
    cols = []
    aspect = width / max(height, 1e-4)
    gx, gy = glow_xy

    for j in range(ny + 1):
        v = j / ny  # 0 bottom, 1 top
        if v < 0.5:
            base = lerp(bot_c, mid_c, (v * 2.0) ** 0.85)
        else:
            base = lerp(mid_c, top_c, ((v - 0.5) * 2.0) ** 1.05)
        for i in range(nx + 1):
            u = i / nx
            dx = (u - gx) * aspect
            dy = v - gy
            d = sqrt(dx * dx + dy * dy)
            glow = exp(-((d / glow_radius) ** 1.9))
            c = [base[k] + glow_c[k] * glow * 0.92 for k in range(3)]
            if warm_xy and warm_strength > 0:
                wx = (u - warm_xy[0]) * aspect
                wy = v - warm_xy[1]
                wd = sqrt(wx * wx + wy * wy)
                wg = exp(-((wd / 0.58) ** 2.0)) * warm_strength
                c = [c[k] + warm_c[k] * wg for k in range(3)]
            # Crisp vignette around outer corners so store icon frames confidently
            vx = (u - 0.5) * 2.0
            vy = (v - 0.5) * 2.0
            vig = 1.0 - vignette_strength * min(1.0, (vx * vx + vy * vy) * 0.52) ** 1.35
            c = [max(0.0, val * vig) for val in c]
            x = (u - 0.5) * width
            y = depth_y - 0.45 * (u - 0.5) ** 2
            z = center_z + (v - 0.5) * height
            verts.append((x, y, z))
            cols.extend([c[0], c[1], c[2], 1.0])
            if i and j:
                idx = len(verts) - 1
                faces.append((idx - nx - 2, idx - 1, idx, idx - nx - 1))

    mesh = bpy.data.meshes.new("SkyDome")
    mesh.from_pydata(verts, [], faces)
    attr = mesh.color_attributes.new(name="radiance", domain="POINT", type="FLOAT_COLOR")
    attr.data.foreach_set("color", cols)
    obj = bpy.data.objects.new("SkyDome", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.visible_diffuse = False
    obj.visible_glossy = False
    obj.visible_shadow = False

    mat = bpy.data.materials.new("SkyDomeMat")
    nt = mat.node_tree
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "radiance"
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 1.05
    nt.links.new(vcol.outputs[0], em.inputs["Color"])
    nt.links.new(em.outputs[0], nt.nodes["Material Output"].inputs[0])
    obj.data.materials.append(mat)
    return obj


# ---------------------------------------------------------------------------
# Scene & lighting setup
# ---------------------------------------------------------------------------
def setup_scene(width: int, height: int, samples: int, transparent: bool) -> bpy.types.Scene:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 4
    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    sc.render.image_settings.color_depth = "8"

    prefs = bpy.context.preferences.addons["cycles"].preferences
    sc.cycles.device = "CPU"
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        gpu_ok = False
        for d in prefs.devices:
            use = d.type == "OPTIX"
            d.use = use
            gpu_ok = gpu_ok or use
        if gpu_ok:
            sc.cycles.device = "GPU"
            print("Cycles device: OPTIX GPU")
    except Exception as exc:
        print(f"OptiX unavailable, using CPU: {exc}")

    sc.cycles.samples = samples
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 3
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = "OPENIMAGEDENOISE"
    sc.cycles.transparent_max_bounces = 4

    sc.view_settings.view_transform = "Khronos PBR Neutral"
    sc.view_settings.look = "None"
    sc.view_settings.exposure = -0.32

    world = bpy.data.worlds.new("StudioWorld")
    sc.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = srgb_to_linear("#3E86C8")
    bg.inputs["Strength"].default_value = 0.55 if transparent else 0.45
    return sc


def add_area_light(
    name: str,
    location: tuple[float, float, float],
    target: tuple[float, float, float],
    energy: float,
    size: float,
    color_hex: str,
) -> None:
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy = energy
    ld.shape = "DISK"
    ld.size = size
    ld.color = srgb_to_linear(color_hex)[:3]
    obj = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    direction = Vector(target) - Vector(location)
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def setup_camera(
    location: tuple[float, float, float],
    target: tuple[float, float, float],
    lens: float = 52.0,
) -> bpy.types.Object:
    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = lens
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100.0
    cam = bpy.data.objects.new("Camera", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    cam.location = location
    direction = Vector(target) - Vector(location)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam


# ---------------------------------------------------------------------------
# Stage builders
# ---------------------------------------------------------------------------
def build_icon_hero(
    variant: str,
    *,
    is_adaptive: bool = False,
    is_favicon: bool = False,
    width: int = 1024,
    height: int = 1024,
    samples: int = 96,
) -> bpy.types.Scene:
    sc = setup_scene(width, height, samples, transparent=is_adaptive)
    mats = palette()

    if variant == "a":
        # Proposal A: "Heroic 3/4 Float" — dynamic 3/4 turn, sweeping plume, floating gap over hex!
        helmet = build_winged_helmet(
            mats,
            wing_spread=1.08,
            wing_lift=1.05,
            plume_sweep_x=0.32,
            plume_height=1.06,
        )
        helmet.location = (-0.06, 0.0, 0.34)
        helmet.rotation_euler = (radians(4), radians(-5), radians(-19))
        helmet.scale = (1.02, 1.02, 1.02)

        build_floating_hex(
            mats,
            radius=1.66,
            thickness=0.28,
            rock_depth=0.76,
            rot_z=radians(-14),
            location=(0.0, 0.05, -0.02),
            name="HeroHex",
        )

        if is_adaptive:
            # Pull back smoothly so entire silhouette fits inside Android's 66/108 safe circle!
            setup_camera((0.0, -10.8, 3.35), (0.0, 0.0, 0.72), lens=50.0)
        elif is_favicon:
            setup_camera((0.0, -6.58, 2.15), (0.0, 0.0, 0.80), lens=50.0)
        else:
            setup_camera((0.0, -6.95, 2.28), (0.0, 0.0, 0.78), lens=50.0)

        if not is_adaptive:
            build_sky_dome(
                width=26.0,
                height=26.0,
                depth_y=7.6,
                center_z=0.35,
                glow_xy=(0.50, 0.52),
                glow_radius=0.30,
                top_hex="#020B20",
                mid_hex="#052452",
                bot_hex="#020C21",
                glow_hex="#007E9E",
                warm_xy=(0.32, 0.70),
                warm_hex="#2692B8",
                warm_strength=0.10,
                vignette_strength=0.60,
            )
            build_cloud_puff(mats, (-3.15, 4.0, -0.95), scale=0.76, name="CloudL")
            build_cloud_puff(mats, (3.25, 4.2, -0.82), scale=0.70, name="CloudR")
    else:
        # Proposal B: "Royal Emblem Crest" — bold symmetric crest, steep-tilted medallion hex!
        helmet = build_winged_helmet(
            mats,
            wing_spread=1.18,
            wing_lift=1.22,
            plume_sweep_x=0.16,
            plume_height=1.16,
        )
        helmet.location = (0.0, -0.02, 0.24)
        helmet.rotation_euler = (radians(2), radians(0), radians(-4))
        helmet.scale = (1.04, 1.04, 1.04)

        build_floating_hex(
            mats,
            radius=1.78,
            thickness=0.32,
            rock_depth=0.68,
            rot_z=0.0,
            location=(0.0, 0.08, -0.06),
            name="HeroHex",
        )

        if is_adaptive:
            setup_camera((0.0, -11.3, 4.40), (0.0, 0.0, 0.70), lens=50.0)
        elif is_favicon:
            setup_camera((0.0, -6.70, 2.85), (0.0, 0.0, 0.78), lens=50.0)
        else:
            setup_camera((0.0, -7.45, 3.10), (0.0, 0.0, 0.75), lens=50.0)

        if not is_adaptive:
            build_sky_dome(
                width=26.0,
                height=26.0,
                depth_y=7.6,
                center_z=0.25,
                glow_xy=(0.50, 0.53),
                glow_radius=0.32,
                top_hex="#04112A",
                mid_hex="#09346B",
                bot_hex="#031026",
                glow_hex="#00B0CC",
                warm_xy=(0.50, 0.60),
                warm_hex="#58E4FF",
                warm_strength=0.14,
                vignette_strength=0.55,
            )
            build_cloud_puff(mats, (-3.25, 4.2, -1.10), scale=0.76, name="CloudL")
            build_cloud_puff(mats, (3.25, 4.2, -1.10), scale=0.76, name="CloudR")

    # Warm sunlit upper-left key + cool cyan right fill + crisp golden rim backlight
    add_area_light("SunKey", (-4.8, -5.2, 6.6), (0.0, 0.0, 0.85), 1020.0, 3.1, "#FFEBCA")
    add_area_light("SkyFill", (4.8, -3.5, 2.6), (0.0, 0.0, 0.65), 360.0, 4.2, "#7ED0FF")
    add_area_light("GoldRim", (2.6, 4.4, 4.2), (0.0, 0.0, 1.05), 640.0, 2.8, "#FFD77D")
    add_area_light("WarmBounce", (0.0, -2.0, -2.2), (0.0, 0.0, 0.35), 95.0, 3.0, "#7CE4D8")
    return sc


def build_feature_backdrop(
    variant: str,
    samples: int = 96,
) -> bpy.types.Scene:
    """Wide 1024x500 sunlit 3D Witlands archipelago hero backdrop for Play feature.png."""
    sc = setup_scene(1024, 500, samples, transparent=False)
    mats = palette()

    # Hero winged helmet perched on right-center sky island — ENTIRE silhouette uncropped inside Play safe zone!
    helmet = build_winged_helmet(
        mats,
        wing_spread=1.08 if variant == "a" else 1.16,
        wing_lift=1.06 if variant == "a" else 1.18,
        plume_sweep_x=0.30 if variant == "a" else 0.16,
        plume_height=1.02 if variant == "a" else 1.14,
    )
    helmet.location = (2.15, 0.20, 0.42)
    helmet.rotation_euler = (radians(3), radians(-4), radians(-22 if variant == "a" else -12))
    helmet.scale = (0.76, 0.76, 0.76)

    build_floating_hex(
        mats,
        radius=1.24,
        thickness=0.22,
        rock_depth=0.54,
        rot_z=radians(-14),
        location=(2.18, 0.22, 0.18),
        name="FeatureHeroHex",
    )

    # Distant floating mint & gold mini stepping-stone islands for true 3D archipelago depth
    build_floating_hex(
        mats,
        radius=0.60,
        thickness=0.14,
        rock_depth=0.36,
        rot_z=radians(16),
        location=(-0.10, 4.40, 1.55),
        name="FarHexMid",
    )
    build_floating_hex(
        mats,
        radius=0.48,
        thickness=0.12,
        rock_depth=0.28,
        rot_z=radians(-20),
        location=(4.65, 3.60, 0.90),
        name="FarHexR",
    )
    build_floating_hex(
        mats,
        radius=0.42,
        thickness=0.10,
        rock_depth=0.24,
        rot_z=radians(10),
        location=(-4.20, 4.90, 1.65),
        name="FarHexL",
    )

    # Sculpted sunlit floating clouds hugging the lower horizon without colliding with hero or miniatures
    build_cloud_puff(mats, (-3.65, 3.6, -1.65), scale=1.18, name="CloudFL")
    build_cloud_puff(mats, (0.45, 4.6, -1.55), scale=1.08, name="CloudFM")
    build_cloud_puff(mats, (4.35, 3.9, -1.25), scale=1.06, name="CloudFR")
    build_cloud_puff(mats, (-1.85, 5.8, 2.05), scale=0.66, name="CloudBackL")
    build_cloud_puff(mats, (4.95, 5.6, 1.95), scale=0.64, name="CloudBackR")

    # Deep dark cyan/ocean sky with calm darker left zone for crisp Bricolage wordmark readability
    build_sky_dome(
        width=32.0,
        height=16.0,
        depth_y=8.2,
        center_z=0.55,
        glow_xy=(0.70, 0.56),
        glow_radius=0.34,
        top_hex="#020B20",
        mid_hex="#05275A",
        bot_hex="#020D22",
        glow_hex="#0088AA",
        warm_xy=(0.64, 0.68),
        warm_hex="#2AA8C8",
        warm_strength=0.14,
        vignette_strength=0.52,
    )

    setup_camera((0.0, -11.35, 2.75), (0.05, 0.0, 0.68), lens=42.0)

    add_area_light("SunKey", (-4.8, -5.8, 6.8), (1.8, 0.2, 0.85), 1450.0, 3.6, "#FFEBCA")
    add_area_light("SkyFill", (6.5, -4.2, 3.0), (1.8, 0.2, 0.72), 480.0, 4.6, "#7ED0FF")
    add_area_light("GoldRim", (4.4, 4.8, 4.6), (2.0, 0.2, 1.05), 880.0, 3.2, "#FFD77D")
    return sc


def main() -> None:
    job, variant = parse_args()
    mats = None
    out_path: Path

    if job == "proposal-a":
        CACHE.joinpath("proposals").mkdir(parents=True, exist_ok=True)
        sc = build_icon_hero("a", width=512, height=512, samples=48)
        out_path = CACHE / "proposals" / "proposal-a.png"
    elif job == "proposal-b":
        CACHE.joinpath("proposals").mkdir(parents=True, exist_ok=True)
        sc = build_icon_hero("b", width=512, height=512, samples=48)
        out_path = CACHE / "proposals" / "proposal-b.png"
    elif job == "final-icon":
        CACHE.joinpath("final").mkdir(parents=True, exist_ok=True)
        sc = build_icon_hero(variant, width=1024, height=1024, samples=96)
        out_path = CACHE / "final" / "icon-opaque.png"
    elif job == "final-favicon":
        CACHE.joinpath("final").mkdir(parents=True, exist_ok=True)
        sc = build_icon_hero(variant, is_favicon=True, width=512, height=512, samples=64)
        out_path = CACHE / "final" / "favicon-raw.png"
    elif job == "final-adaptive":
        CACHE.joinpath("final").mkdir(parents=True, exist_ok=True)
        sc = build_icon_hero(variant, is_adaptive=True, width=1024, height=1024, samples=96)
        out_path = CACHE / "final" / "adaptive-raw.png"
    elif job == "final-feature-bg":
        CACHE.joinpath("final").mkdir(parents=True, exist_ok=True)
        sc = build_feature_backdrop(variant, samples=96)
        out_path = CACHE / "final" / "feature-bg.png"
    else:
        raise SystemExit(f"Unknown job: {job}\n{__doc__}")

    sc.render.filepath = str(out_path)
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {job} (variant={variant}) -> {out_path}")


if __name__ == "__main__":
    main()
