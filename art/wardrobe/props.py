"""Original sculpted headgear, armor, weapon toppers, and companion pets for Witlands wardrobe.

Built exclusively from beveled primitives via art/realm/sculpt.py and attached to
exact KayKit Adventurers bones at Idle[0] so props animate seamlessly through Cheer.
"""

from __future__ import annotations

import math
from math import cos, pi, sin, tau
from pathlib import Path
import sys
import bpy
from mathutils import Matrix, Vector

REALM_DIR = Path(__file__).resolve().parents[1] / "realm"
if str(REALM_DIR) not in sys.path:
    sys.path.insert(0, str(REALM_DIR))

from sculpt import (  # noqa: E402
    CREAM,
    GOLD,
    INK,
    LIGHTWOOD,
    WOOD,
    ball,
    box,
    data,
    disc,
    finish,
    place,
    ring,
    rod,
    solid,
)

# Color shorthand prefixes understood by sculpt.material():
#   '*' metallic, '!' emissive glow, '=' glossy coated crystal/enamel, '~' subtle bump
BRASS = "*FFC21A"
BRONZE = "*D99400"
OBSIDIAN = "*2B2F3E"
STEEL = "*C8D8EA"
CRIMSON = "C81E3A"
CORAL = "FF5B4A"
EMBER = "!FF7A1A"
LAVA = "!FFB820"
ICE = "=52EEFF"
ICE_GLOW = "!3CE4FF"
AURORA = "!9C6BFF"
PLATINUM = "*E6F4FF"
TEAL = "14829C"
MINT = "17B890"
PEARL = "=FFF2E2"
NAVY = "163A5C"
SNOW = "F4FAFF"
BROWN = "8A4E2A"
DARK_BROWN = "4D2814"


def _attach_to_bone(objs: list[bpy.types.Object], rig: bpy.types.Object, bone_name: str) -> None:
    """Lock world-authored objects onto a pose bone using verified Blender 5.2 transform math."""
    if not objs:
        return
    if bone_name == "root":
        inv = rig.matrix_world.inverted()
        for obj in objs:
            obj.parent = rig
            obj.matrix_parent_inverse = inv
        return
    pb = rig.pose.bones[bone_name]
    bone_world_tail = rig.matrix_world @ Matrix.Translation(pb.tail - pb.head) @ pb.matrix
    inv = bone_world_tail.inverted()
    for obj in objs:
        obj.parent = rig
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        obj.matrix_parent_inverse = inv


def _build_group(sc: bpy.types.Scene, rig: bpy.types.Object, bone_name: str, visible: list[bpy.types.Object], fn) -> None:
    """Execute sculpt calls, flush via finish(), parent new objects to bone, and track visibility."""
    before = set(sc.objects)
    fn()
    finish()
    created = [o for o in sc.objects if o not in before]
    _attach_to_bone(created, rig, bone_name)
    visible.extend(created)


def _horn(color: str, start: tuple[float, float, float], ctrl: list[tuple[float, float, float]], r0: float, tip_r: float = 0.012) -> None:
    pts = [start] + ctrl
    steps = len(pts) - 1
    for i in range(steps):
        t0 = i / steps
        t1 = (i + 1) / steps
        ra = r0 * (1.0 - t0) + tip_r * t0
        rb = r0 * (1.0 - t1) + tip_r * t1
        rod(color, pts[i], pts[i + 1], ra, rb, n=10)
    ball(color, pts[-1][0], pts[-1][1], pts[-1][2], tip_r * 1.15)


def _curved_horn_pair(color: str, base_x: float, base_y: float, base_z: float, spread: float, rise: float, sweep_y: float, r0: float = 0.095, tip_col: str | None = None) -> None:
    for sign in (-1.0, 1.0):
        pts = []
        segs = 6
        for i in range(1, segs + 1):
            u = i / segs
            x = sign * (base_x + spread * (u ** 0.85) - 0.11 * (u ** 2.6))
            y = base_y + sweep_y * (u ** 1.3)
            z = base_z + rise * (u ** 1.45)
            pts.append((x, y, z))
        _horn(color, (sign * base_x, base_y, base_z), pts, r0, r0 * 0.16)
        if tip_col:
            ball(tip_col, pts[-1][0], pts[-1][1], pts[-1][2], r0 * 0.25)


def _pauldron(side: float, main_col: str, trim_col: str, spiked: bool = False, crystal_col: str | None = None) -> None:
    # Local around upperarm shoulder joint (~±0.26, 0.0, 1.13)
    cx = side * 0.31
    cz = 1.12
    cy = 0.0
    with place(cx, cy, cz, ry=side * -0.45):
        ball(main_col, 0, 0, 0, 0.20, 0.22, 0.14, detail=2)
        ring(trim_col, 0, 0, -0.04, 0.19, 0.028, n=20)
        ball(trim_col, side * 0.05, -0.04, 0.11, 0.055)
        if spiked:
            rod(trim_col, (0, 0, 0.08), (side * 0.14, -0.02, 0.32), 0.055, 0.012, n=8)
            rod(trim_col, (0, 0.09, 0.05), (side * 0.10, 0.18, 0.24), 0.042, 0.01, n=8)
        if crystal_col:
            rod(crystal_col, (0, 0, 0.06), (side * 0.12, -0.02, 0.33), 0.065, 0.01, n=6)
            rod(ICE, (-0.06 * side, 0.08, 0.04), (side * 0.04, 0.15, 0.25), 0.045, 0.008, n=6)


def _tricorne(base_col: str, trim_col: str, feather_col: str, x: float, y: float, z: float, scale: float = 1.0, crown: bool = False) -> None:
    with place(x, y, z, s=scale, rx=-0.06):
        # Sculpted tapered pirate crown with slight rounded top
        disc(base_col, 0, 0.0, -0.04, 0.42, 0.34, 0.33, n=14, edge=0.024)
        ball(base_col, 0, 0.0, 0.25, 0.33, 0.33, 0.12, detail=2)
        ring(trim_col, 0, 0.0, 0.03, 0.42, 0.036, n=24)
        # Wide rounded triangular upturned brim (sculpted torus-arc lip + inner rim)
        disc(base_col, 0, 0.0, -0.05, 0.68, 0.05, 0.64, n=18, edge=0.015)
        for ang, tilt in ((pi / 6, 0.66), (5 * pi / 6, 0.66), (3 * pi / 2, 0.56)):
            with place(cos(ang) * 0.42, sin(ang) * 0.42, 0.02, rz=ang + pi / 2, rx=tilt):
                ball(base_col, 0, 0.0, 0.10, 0.40, 0.068, 0.19, detail=2)
                ring(trim_col, 0, -0.01, 0.12, 0.29, 0.024, n=18)
        # Front badge / golden crown emblem
        if crown:
            with place(0, -0.45, 0.13):
                box(trim_col, 0, 0, 0, 0.28, 0.065, 0.12, edge=0.008)
                for px in (-0.10, 0.0, 0.10):
                    rod(trim_col, (px, -0.01, 0.10), (px, -0.01, 0.26), 0.036, 0.01, n=6)
                ball(CORAL, 0, -0.04, 0.07, 0.046)
        else:
            disc(trim_col, 0, -0.44, 0.12, 0.10, 0.04, 0.10, n=10, edge=0.008)
            ball(CORAL, 0, -0.48, 0.12, 0.048)
        # Sleek curved sweeping plume tucked behind brim
        for i in range(7):
            u = i / 6.0
            ball(
                feather_col,
                0.32 + 0.26 * u,
                0.08 + 0.30 * u,
                0.18 + 0.28 * sin(u * pi * 0.85),
                0.092 - 0.032 * u,
                0.135 - 0.04 * u,
                0.10 - 0.03 * u,
            )


def _coral_branch(base: tuple[float, float, float], direction: tuple[float, float, float], color: str, scale: float = 1.0) -> None:
    bx, by, bz = base
    dx, dy, dz = direction
    p1 = (bx + dx * 0.14 * scale, by + dy * 0.14 * scale, bz + dz * 0.14 * scale)
    p2 = (bx + dx * 0.28 * scale, by + dy * 0.28 * scale, bz + dz * 0.28 * scale)
    rod(color, base, p1, 0.042 * scale, 0.03 * scale, n=8)
    rod(color, p1, p2, 0.03 * scale, 0.018 * scale, n=8)
    ball(color, p2[0], p2[1], p2[2], 0.028 * scale)
    # Two little side forks
    for sx in (-1.0, 1.0):
        fork = (p1[0] + sx * 0.085 * scale, p1[1] - 0.02 * scale, p1[2] + 0.10 * scale)
        rod(color, p1, fork, 0.026 * scale, 0.014 * scale, n=8)
        ball(color, fork[0], fork[1], fork[2], 0.024 * scale)


# ---------------------------------------------------------------------------
# Companion Pets (sculpted Witlands storybook miniatures)
# ---------------------------------------------------------------------------

def _pet_songbird(x: float, y: float, z: float) -> None:
    with place(x, y, z, rz=-0.35):
        ball(BRASS, 0, 0, 0, 0.13, 0.17, 0.12)
        ball(BRASS, 0, -0.11, 0.11, 0.095)
        # Beak & tiny eyes
        rod(BRONZE, (0, -0.17, 0.11), (0, -0.27, 0.09), 0.03, 0.006, n=6)
        for s in (-1, 1):
            ball(INK, s * 0.055, -0.175, 0.135, 0.018)
            ball(CRIMSON, s * 0.115, 0.02, 0.01, 0.042, 0.10, 0.07)
        # Tail fan
        rod(CRIMSON, (0, 0.12, 0.02), (0, 0.28, 0.12), 0.05, 0.02, n=6)
        # Tiny top brass crest gear
        disc(GOLD, 0, -0.09, 0.20, 0.035, 0.018, 0.035, n=8, edge=0.003)


def _pet_ember_drake(x: float, y: float, z: float) -> None:
    with place(x, y, z, rz=-0.42):
        # Round baby dragon torso + tail + head with attached tapered wings
        ball(CRIMSON, 0, 0, 0, 0.175, 0.20, 0.165)
        ball(LAVA, 0, -0.09, -0.03, 0.115, 0.10, 0.105)  # glowing belly
        ball(CRIMSON, 0, -0.10, 0.19, 0.14)
        rod(CRIMSON, (0, -0.18, 0.17), (0, -0.32, 0.15), 0.072, 0.044, n=8)
        for s in (-1, 1):
            ball(LAVA, s * 0.072, -0.20, 0.23, 0.03)
            ball(INK, s * 0.08, -0.225, 0.23, 0.015)
            _horn(BRASS, (s * 0.07, -0.07, 0.29), [(s * 0.13, -0.01, 0.40)], 0.034, 0.008)
            # Swept sculpted wings attached cleanly at shoulders
            rod(BRONZE, (s * 0.12, 0.03, 0.08), (s * 0.30, 0.12, 0.24), 0.048, 0.018, n=8)
            rod(EMBER, (s * 0.11, 0.05, 0.04), (s * 0.25, 0.15, 0.14), 0.052, 0.022, n=8)
        # Curled tail with glowing flame tip
        rod(CRIMSON, (0, 0.14, -0.02), (0, 0.30, 0.08), 0.058, 0.024, n=8)
        ball(EMBER, 0, 0.32, 0.12, 0.064)
        ball(LAVA, 0, 0.32, 0.16, 0.04)


def _pet_cinder_sprite(x: float, y: float, z: float) -> None:
    with place(x, y, z):
        ball(EMBER, 0, 0, 0, 0.16)
        ball(LAVA, 0, -0.04, -0.01, 0.11)
        # Swirling flame crown wisps
        for ang, h in ((0.0, 0.26), (2.1, 0.22), (4.2, 0.24)):
            rod(EMBER, (cos(ang) * 0.06, sin(ang) * 0.06, 0.08), (cos(ang) * 0.02, sin(ang) * 0.02, h), 0.06, 0.012, n=8)
        for s in (-1, 1):
            ball(INK, s * 0.058, -0.145, 0.02, 0.024)
            ball(SNOW, s * 0.065, -0.162, 0.032, 0.01)


def _pet_snow_owl(x: float, y: float, z: float) -> None:
    with place(x, y, z, rz=-0.35):
        ball(SNOW, 0, 0, 0, 0.17, 0.16, 0.20)
        ball("CBDDF0", 0, -0.10, -0.02, 0.11, 0.09, 0.12)
        ball(SNOW, 0, -0.04, 0.20, 0.145, 0.13, 0.125)
        for s in (-1, 1):
            ball(ICE_GLOW, s * 0.068, -0.15, 0.22, 0.035)
            ball(INK, s * 0.072, -0.175, 0.22, 0.017)
            # Ear tufts
            rod("6B4DF6", (s * 0.08, -0.03, 0.28), (s * 0.15, 0.0, 0.38), 0.036, 0.008, n=6)
            # Folded / gliding wings
            ball("B2CBE8", s * 0.16, 0.02, 0.04, 0.07, 0.14, 0.12)
        rod(GOLD, (0, -0.15, 0.18), (0, -0.24, 0.15), 0.03, 0.008, n=6)


def _pet_frost_puff(x: float, y: float, z: float) -> None:
    # Adorable seated snow-fox / frost-puff beside boots
    with place(x, y, z, rz=0.35):
        ball(SNOW, 0, 0, 0.18, 0.20, 0.22, 0.18)
        ball(SNOW, 0, -0.06, 0.36, 0.17, 0.16, 0.14)
        for s in (-1, 1):
            rod(SNOW, (s * 0.09, -0.04, 0.45), (s * 0.13, -0.01, 0.62), 0.055, 0.012, n=6)
            rod(ICE, (s * 0.09, -0.06, 0.46), (s * 0.12, -0.03, 0.57), 0.032, 0.008, n=6)
            ball(INK, s * 0.07, -0.19, 0.39, 0.024)
            ball(SNOW, s * 0.078, -0.206, 0.40, 0.009)
        ball("6B4DF6", 0, -0.21, 0.35, 0.026)  # nose
        # Fluffy curved tail
        ball(SNOW, 0.08, 0.22, 0.24, 0.11, 0.14, 0.10)
        ball(ICE, 0.11, 0.29, 0.30, 0.072)


def _pet_crown_octopus(x: float, y: float, z: float) -> None:
    # Witlands signature mini blue octopus with golden crown
    with place(x, y, z, rz=-0.32):
        ball("18A8F8", 0, 0, 0.08, 0.19, 0.19, 0.18)
        for i in range(6):
            ang = i * tau / 6.0 + 0.3
            tx, ty = cos(ang) * 0.18, sin(ang) * 0.18
            rod("1488D8", (cos(ang) * 0.09, sin(ang) * 0.09, -0.02), (tx, ty, -0.11), 0.055, 0.024, n=8)
            ball("48C8FF", tx, ty, -0.12, 0.032)
        for s in (-1, 1):
            ball(SNOW, s * 0.078, -0.175, 0.08, 0.042)
            ball(INK, s * 0.082, -0.206, 0.08, 0.022)
        # Tiny golden crown
        disc(BRASS, 0, 0, 0.23, 0.095, 0.06, 0.105, n=8, edge=0.006)
        for i in range(4):
            a = i * tau / 4.0 + pi / 4.0
            rod(BRASS, (cos(a) * 0.085, sin(a) * 0.085, 0.28), (cos(a) * 0.10, sin(a) * 0.10, 0.36), 0.026, 0.008, n=6)
        ball(CORAL, 0, -0.095, 0.26, 0.022)


def _pet_sea_parrot(x: float, y: float, z: float) -> None:
    with place(x, y, z, rz=-0.3):
        ball(CORAL, 0, 0, 0, 0.13, 0.15, 0.16)
        ball(CORAL, 0, -0.05, 0.16, 0.105)
        # Curved golden parrot beak
        rod(GOLD, (0, -0.14, 0.16), (0, -0.25, 0.13), 0.042, 0.015, n=8)
        rod(DARK_BROWN, (0, -0.24, 0.13), (0, -0.26, 0.08), 0.02, 0.006, n=6)
        for s in (-1, 1):
            ball(SNOW, s * 0.055, -0.13, 0.185, 0.028)
            ball(INK, s * 0.062, -0.15, 0.185, 0.014)
            ball(MINT, s * 0.125, 0.02, 0.02, 0.045, 0.10, 0.09)
        rod(TEAL, (0, 0.11, -0.02), (0, 0.28, -0.14), 0.048, 0.018, n=6)
        rod(GOLD, (0, -0.02, 0.24), (0, 0.06, 0.34), 0.024, 0.01, n=6)


def _pet_hermit_crab(x: float, y: float, z: float) -> None:
    with place(x, y, z, rz=0.3):
        # Spiral coral shell with gold crown rim
        ball(CORAL, 0, 0.05, 0.18, 0.20, 0.22, 0.18)
        ring(BRASS, 0, 0.05, 0.18, 0.20, 0.025, n=18)
        ball(PEARL, 0, 0.16, 0.30, 0.10)
        # Little crab claws + eyestalks
        for s in (-1, 1):
            rod(CORAL, (s * 0.11, -0.10, 0.10), (s * 0.22, -0.24, 0.11), 0.05, 0.075, n=8)
            rod("FF826E", (s * 0.07, -0.12, 0.18), (s * 0.08, -0.18, 0.32), 0.018, 0.016, n=6)
            ball(INK, s * 0.08, -0.19, 0.33, 0.026)
        disc(BRASS, 0, 0.02, 0.35, 0.085, 0.055, 0.095, n=8, edge=0.005)


# ---------------------------------------------------------------------------
# Outfit Builders (hero x variant)
# ---------------------------------------------------------------------------

def _show_meshes(hero: str, keep: set[str], sc: bpy.types.Scene) -> list[bpy.types.Object]:
    prefix = hero.capitalize() + "_"
    visible: list[bpy.types.Object] = []
    for obj in sc.objects:
        if obj.type != "MESH":
            continue
        if obj.name == "Icosphere":
            obj.hide_render = True
            continue
        show = obj.name in keep or (
            obj.name.startswith(prefix)
            and obj.name not in (f"{prefix}Helmet", f"{prefix}Hat")
        )
        # Let explicit keep set override Knight_Helmet/Mage_Hat/Barbarian_Hat cleanly.
        if obj.name in keep:
            show = True
        obj.hide_render = not show
        if show:
            visible.append(obj)
    return visible


def build_outfit(hero: str, variant: int, rig: bpy.types.Object, sc: bpy.types.Scene) -> list[bpy.types.Object]:
    """Select base KayKit meshes/weapons and author original sculpted outfit props & pets."""
    data.clear()

    if hero == "knight":
        shield = ("Badge_Shield", "Spike_Shield", "Rectangle_Shield", "Round_Shield")[variant]
        visible = _show_meshes(hero, {"Knight_Helmet", "1H_Sword", shield}, sc)
        if variant == 0:  # Cloudbreak: Brass & Crimson
            def head_fn():
                disc(GOLD, 0, 0.008, 2.372, 0.115, 0.118, 0.085, 12, 0.012)
                ring(GOLD, 0, 0.008, 2.478, 0.08, 0.018)
                for i in range(7):
                    a = i / 6.0
                    ball(("ED1A34", "F7393E", "DC1B35")[i % 3], 0, 0.015 + 0.48 * a, 2.49 + 0.195 * sin(a * pi * 0.98), 0.084 + 0.044 * sin(pi * a), 0.158, 0.145 - 0.072 * a)
                for s in (-1, 1):
                    ball(GOLD, 0.497 * s, -0.259, 1.872, 0.064)
            _build_group(sc, rig, "head", visible, head_fn)
            _build_group(sc, rig, "upperarm.l", visible, lambda: _pauldron(1.0, STEEL, BRASS))
            _build_group(sc, rig, "upperarm.r", visible, lambda: _pauldron(-1.0, STEEL, BRASS))

        elif variant == 1:  # Emberfall: Dragon Forge
            def head_fn():
                _curved_horn_pair(OBSIDIAN, 0.28, -0.02, 2.28, 0.44, 0.56, 0.16, r0=0.11, tip_col=EMBER)
                for i in range(5):
                    a = i / 4.0
                    rod(EMBER if i % 2 == 0 else LAVA, (0, -0.05 + 0.52 * a, 2.38 + 0.16 * sin(a * pi)), (0, 0.02 + 0.58 * a, 2.66 + 0.18 * sin(a * pi)), 0.062, 0.014, n=6)
                for s in (-1, 1):
                    ball(EMBER, 0.50 * s, -0.25, 1.87, 0.062)
            _build_group(sc, rig, "head", visible, head_fn)
            _build_group(sc, rig, "upperarm.l", visible, lambda: _pauldron(1.0, OBSIDIAN, BRONZE, spiked=True))
            _build_group(sc, rig, "upperarm.r", visible, lambda: _pauldron(-1.0, OBSIDIAN, BRONZE, spiked=True))
            _build_group(sc, rig, "handslot.r", visible, lambda: rod(EMBER, (-0.56, -0.58, 0.64), (-0.56, -1.44, 0.64), 0.044, 0.018, n=6))
            _build_group(sc, rig, "chest", visible, lambda: _pet_ember_drake(0.84, -0.14, 1.92))

        elif variant == 2:  # Frostveil: Ice Aurora
            def head_fn():
                # Crystalline ice antlers + glowing aurora prism crown
                for s in (-1, 1):
                    _horn(ICE, (s * 0.25, -0.02, 2.28), [(s * 0.52, -0.04, 2.52), (s * 0.64, 0.04, 2.86)], 0.085, 0.018)
                    rod(ICE_GLOW, (s * 0.45, -0.03, 2.46), (s * 0.72, -0.10, 2.66), 0.048, 0.012, n=6)
                    rod(AURORA, (s * 0.54, 0.01, 2.64), (s * 0.42, 0.06, 2.94), 0.042, 0.012, n=6)
                with place(0, -0.18, 2.42):
                    rod(AURORA, (0, 0, -0.08), (0, 0, 0.28), 0.10, 0.02, n=6)
                    ball(ICE_GLOW, 0, -0.05, 0.10, 0.075, detail=1, smooth=False)
                for s in (-1, 1):
                    ball(ICE_GLOW, 0.50 * s, -0.25, 1.87, 0.062)
            _build_group(sc, rig, "head", visible, head_fn)
            _build_group(sc, rig, "upperarm.l", visible, lambda: _pauldron(1.0, PLATINUM, ICE, crystal_col=ICE_GLOW))
            _build_group(sc, rig, "upperarm.r", visible, lambda: _pauldron(-1.0, PLATINUM, ICE, crystal_col=AURORA))

        else:  # Sunken Crown: Pirate Coral
            def head_fn():
                _tricorne(NAVY, BRASS, CORAL, 0.0, 0.02, 2.42, scale=0.92, crown=True)
            _build_group(sc, rig, "head", visible, head_fn)
            _build_group(sc, rig, "upperarm.l", visible, lambda: (_pauldron(1.0, TEAL, BRASS), _coral_branch((0.40, 0.02, 1.22), (0.6, -0.1, 1.0), CORAL, 0.72)))
            _build_group(sc, rig, "upperarm.r", visible, lambda: _pauldron(-1.0, TEAL, BRASS))
            _build_group(sc, rig, "handslot.l", visible, lambda: ball(PEARL, 0.87, 0.04, 0.64, 0.095))
            _build_group(sc, rig, "handslot.r", visible, lambda: ring(BRASS, -0.56, -0.22, 0.64, 0.14, 0.026, n=16))

    elif hero == "mage":
        staff = "1H_Wand" if variant == 2 else "2H_Staff"
        # Use closed chunky Spellbook across all 4 variants so open pages don't read as a blank white slab.
        book = "Spellbook"
        visible = _show_meshes(hero, {"Mage_Hat", staff, book}, sc)
        if variant == 0:  # Cloudbreak: Brass & Crimson
            def head_fn():
                with place(0.011, -0.424, 2.175, rx=1.303):
                    disc(GOLD, 0, 0, -0.034, 0.185, 0.068, 0.18, 8, 0.01, pi / 8)
                    disc(ICE, 0, 0, 0.028, 0.13, 0.06, 0.048, 8, 0.009, pi / 8)
                ball(GOLD, -0.009, 0.339, 2.715, 0.072)
                rod(GOLD, (-0.009, 0.34, 2.69), (0.20, 0.34, 2.55), 0.016)
                ball(ICE_GLOW, 0.205, 0.34, 2.525, 0.088, detail=2, smooth=False)
            _build_group(sc, rig, "head", visible, head_fn)
            def staff_fn():
                ring(BRASS, -0.55, -1.24, 0.72, 0.18, 0.028, n=20)
                ball(ICE_GLOW, -0.55, -1.24, 0.72, 0.115, detail=2, smooth=False)
            _build_group(sc, rig, "handslot.r", visible, staff_fn)

        elif variant == 1:  # Emberfall: Dragon Forge
            def head_fn():
                _curved_horn_pair(BRASS, 0.34, -0.10, 2.08, 0.36, 0.42, 0.12, r0=0.076, tip_col=EMBER)
                with place(0.0, -0.42, 2.18, rx=1.303):
                    disc(BRONZE, 0, 0, -0.03, 0.175, 0.065, 0.165, 6, 0.01)
                    ball(EMBER, 0, 0, 0.04, 0.11, detail=1, smooth=False)
                # Floating magma crystal tucked neatly above hat tip so scale matches sibling mages
                rod(EMBER, (0.0, 0.32, 2.78), (0.0, 0.32, 2.98), 0.082, 0.018, n=6)
                rod(LAVA, (0.0, 0.32, 2.78), (0.0, 0.32, 2.68), 0.082, 0.018, n=6)
            _build_group(sc, rig, "head", visible, head_fn)
            def staff_fn():
                # Brazier cage + molten orb
                ring(BRONZE, -0.55, -1.22, 0.72, 0.21, 0.03, n=18)
                for i in range(4):
                    a = i * tau / 4.0
                    rod(BRONZE, (-0.55 + cos(a) * 0.20, -1.22, 0.72 + sin(a) * 0.20), (-0.55, -1.46, 0.72), 0.022, 0.012, n=6)
                ball(LAVA, -0.55, -1.25, 0.72, 0.13)
                ball(EMBER, -0.55, -1.32, 0.74, 0.09)
            _build_group(sc, rig, "handslot.r", visible, staff_fn)

        elif variant == 2:  # Frostveil: Ice Aurora
            def head_fn():
                # Orbiting aurora ice crystal halo around hat crown
                for i in range(6):
                    a = i * tau / 6.0
                    cx = cos(a) * 0.56
                    cy = 0.05 + sin(a) * 0.48
                    cz = 2.42 + 0.08 * sin(a * 2.0)
                    col = ICE_GLOW if i % 2 == 0 else AURORA
                    rod(col, (cx, cy, cz - 0.11), (cx, cy, cz + 0.11), 0.055, 0.015, n=6)
                    rod(col, (cx, cy, cz - 0.11), (cx, cy, cz - 0.20), 0.055, 0.015, n=6)
                with place(0, -0.42, 2.18, rx=1.303):
                    disc(PLATINUM, 0, 0, -0.03, 0.18, 0.06, 0.16, 8, 0.01)
                    ball(ICE_GLOW, 0, 0, 0.05, 0.10, detail=1, smooth=False)
            _build_group(sc, rig, "head", visible, head_fn)
            def wand_fn():
                # 8-point ice-star crystal topping the wand
                for i in range(4):
                    a = i * pi / 4.0
                    rod(ICE_GLOW if i % 2 == 0 else AURORA, (-0.55, -1.04 - cos(a) * 0.18, 0.68 - sin(a) * 0.18), (-0.55, -1.04 + cos(a) * 0.18, 0.68 + sin(a) * 0.18), 0.03, 0.03, n=6)
                ball(PEARL, -0.55, -1.04, 0.68, 0.085)
            _build_group(sc, rig, "handslot.r", visible, wand_fn)
            # Clear the 1.05-radius hat brim completely!
            _build_group(sc, rig, "chest", visible, lambda: _pet_snow_owl(1.04, -0.22, 2.02))

        else:  # Sunken Crown: Pirate Coral
            def head_fn():
                _coral_branch((-0.26, -0.28, 2.10), (-0.7, -0.2, 1.0), CORAL, 1.05)
                _coral_branch((0.26, -0.24, 2.10), (0.7, -0.2, 1.0), "FF7E68", 0.95)
                with place(0.0, -0.42, 2.18, rx=1.303):
                    disc(BRASS, 0, 0, -0.03, 0.18, 0.06, 0.17, 10, 0.01)
                    ball(PEARL, 0, 0, 0.045, 0.105)
                ball(CORAL, 0.0, 0.34, 2.74, 0.075)
            _build_group(sc, rig, "head", visible, head_fn)
            def trident_fn():
                # Golden 3-prong Neptune Trident topper at staff tip
                rod(BRASS, (-0.55, -1.16, 0.72), (-0.55, -1.36, 0.72), 0.045, 0.038, n=8)
                rod(BRASS, (-0.55, -1.32, 0.50), (-0.55, -1.32, 0.94), 0.036, 0.036, n=8)
                for dz, L in ((-0.20, 0.30), (0.0, 0.42), (0.20, 0.30)):
                    rod(GOLD, (-0.55, -1.32, 0.72 + dz), (-0.55, -1.32 - L, 0.72 + dz), 0.035, 0.008, n=8)
                ball(PEARL, -0.55, -1.25, 0.72, 0.078)
            _build_group(sc, rig, "handslot.r", visible, trident_fn)
            # Clear the wide hat brim completely so the crowned octopus reads crisp at 160 px!
            _build_group(sc, rig, "chest", visible, lambda: _pet_crown_octopus(1.06, -0.22, 2.08))

    elif hero == "rogue":
        if variant in (0, 3):
            head_mesh = "Rogue_Head"
        else:
            head_mesh = "Rogue_Head_Hooded"
        if variant == 2:
            weapons = {"1H_Crossbow", "Knife_Offhand"}
        else:
            weapons = {"Knife", "Knife_Offhand"}
        visible = _show_meshes(hero, {head_mesh, *weapons}, sc)

        if variant == 0:  # Cloudbreak: Brass aviator goggles + sculpted curved plume + clockwork songbird
            def head_fn():
                # Brass forehead strap + twin cyan lens aviator goggles
                ring(DARK_BROWN, 0, 0.02, 1.88, 0.48, 0.035, n=28)
                for s in (-1, 1):
                    with place(s * 0.19, -0.46, 1.92, rx=pi / 2):
                        disc(BRASS, 0, 0, -0.04, 0.145, 0.09, 0.14, 16, 0.012)
                        disc(ICE, 0, 0, 0.04, 0.105, 0.028, 0.095, 16, 0.005)
                rod(BRASS, (-0.07, -0.47, 1.92), (0.07, -0.47, 1.92), 0.035, 0.035, n=8)
                # Sleek curved crimson feather plume arcing back over hair (brass socket pin)
                disc(GOLD, 0.36, -0.04, 1.96, 0.055, 0.055, 0.042, 8, 0.008)
                for i in range(6):
                    u = i / 5.0
                    ball(
                        ("ED1A34", "FF5B4A", "C81E3A")[i % 3],
                        0.38 + 0.22 * u,
                        -0.02 + 0.30 * u,
                        2.02 + 0.20 * sin(u * pi * 0.85),
                        0.078 - 0.026 * u,
                        0.125 - 0.03 * u,
                        0.088 - 0.028 * u,
                    )
            _build_group(sc, rig, "head", visible, head_fn)
            _build_group(sc, rig, "chest", visible, lambda: _pet_songbird(0.46, -0.04, 1.24))

        elif variant == 1:  # Emberfall: Hooded dragon-fang brow crest + ember blades + cinder-sprite
            def head_fn():
                with place(0, -0.42, 2.06):
                    rod(BRONZE, (0, 0, -0.06), (0, -0.08, 0.24), 0.08, 0.015, n=6)
                    for s in (-1, 1):
                        rod(BRASS, (s * 0.10, 0.02, 0.0), (s * 0.28, -0.05, 0.22), 0.055, 0.012, n=6)
                    ball(EMBER, 0, -0.05, 0.05, 0.06)
            _build_group(sc, rig, "head", visible, head_fn)
            _build_group(sc, rig, "upperarm.l", visible, lambda: _pauldron(1.0, OBSIDIAN, BRONZE, spiked=True))
            _build_group(sc, rig, "handslot.r", visible, lambda: rod(EMBER, (-0.54, -0.35, 0.65), (-0.54, -0.92, 0.65), 0.034, 0.012, n=6))
            _build_group(sc, rig, "handslot.l", visible, lambda: rod(EMBER, (0.54, -0.25, 0.65), (0.54, -0.82, 0.65), 0.034, 0.012, n=6))
            _build_group(sc, rig, "chest", visible, lambda: _pet_cinder_sprite(0.72, -0.08, 1.66))

        elif variant == 2:  # Frostveil: Smooth snow-fur hood-ruff + twin crystal pin + ice crossbow glow
            def head_fn():
                # Tight smooth fur collar framing lower hood opening
                for i in range(11):
                    u = i / 10.0
                    ang = -0.58 * pi + (1.16 * pi) * u - pi / 2
                    cx = cos(ang) * 0.45
                    cy = -0.34 + abs(sin(ang)) * 0.10
                    cz = 1.42 + 0.30 * sin(u * pi)
                    ball(SNOW, cx, cy, cz, 0.078)
                # Twin crystalline aurora frost brow star
                with place(0, -0.45, 2.08):
                    rod(ICE_GLOW, (0, 0, -0.04), (0, -0.05, 0.24), 0.065, 0.012, n=6)
                    for s in (-1, 1):
                        rod(AURORA, (s * 0.04, 0, 0.02), (s * 0.18, -0.03, 0.16), 0.04, 0.01, n=6)
                    ball(SNOW, 0, -0.04, 0.02, 0.045)
            _build_group(sc, rig, "head", visible, head_fn)
            _build_group(sc, rig, "handslot.r", visible, lambda: rod(ICE_GLOW, (-0.75, -0.22, 0.64), (-0.28, -0.22, 0.64), 0.036, 0.02, n=6))
            _build_group(sc, rig, "handslot.l", visible, lambda: rod(ICE_GLOW, (0.54, -0.26, 0.65), (0.54, -0.78, 0.65), 0.03, 0.01, n=6))

        else:  # Sunken Crown: Corsair pirate tricorne + coral sea-parrot pet
            _build_group(sc, rig, "head", visible, lambda: _tricorne(TEAL, BRASS, MINT, 0.0, 0.01, 2.12, scale=0.95, crown=False))
            _build_group(sc, rig, "chest", visible, lambda: _pet_sea_parrot(0.49, -0.02, 1.24))

    elif hero == "barbarian":
        if variant == 1:
            weapons = {"1H_Axe", "1H_Axe_Offhand"}
        elif variant == 2:
            weapons = {"2H_Axe"}
        else:
            weapons = {"1H_Axe", "Barbarian_Round_Shield"}
        visible = _show_meshes(hero, {"Barbarian_Hat", *weapons}, sc)

        if variant == 0:  # Cloudbreak: Bold chunky brass sweeping horns + crimson/brass shield
            def head_fn():
                _curved_horn_pair(BRASS, 0.42, -0.04, 2.02, 0.46, 0.48, -0.04, r0=0.118, tip_col=GOLD)
                ring(BRASS, 0, -0.04, 1.98, 0.48, 0.038, n=26)
                ball(CRIMSON, 0, -0.52, 1.98, 0.078)
            _build_group(sc, rig, "head", visible, head_fn)

        elif variant == 1:  # Emberfall: Obsidian dragon horns + dual forge axes + spiked pauldrons
            def head_fn():
                _curved_horn_pair(OBSIDIAN, 0.42, -0.04, 2.02, 0.54, 0.60, 0.08, r0=0.13, tip_col=EMBER)
                ring(BRONZE, 0, -0.04, 1.98, 0.49, 0.04, n=26)
                ball(LAVA, 0, -0.53, 1.99, 0.09, detail=1, smooth=False)
            _build_group(sc, rig, "head", visible, head_fn)
            _build_group(sc, rig, "upperarm.l", visible, lambda: _pauldron(1.0, OBSIDIAN, BRONZE, spiked=True))
            _build_group(sc, rig, "upperarm.r", visible, lambda: _pauldron(-1.0, OBSIDIAN, BRONZE, spiked=True))
            _build_group(sc, rig, "handslot.r", visible, lambda: ball(EMBER, -0.56, -0.82, 0.48, 0.095))
            _build_group(sc, rig, "handslot.l", visible, lambda: ball(EMBER, 0.58, -0.74, 0.48, 0.095))

        elif variant == 2:  # Frostveil: Bold icicle horns + snow-fur mantle + glacier 2H axe + frost-puff pet
            def head_fn():
                _curved_horn_pair(ICE, 0.42, -0.04, 2.02, 0.48, 0.52, -0.02, r0=0.122, tip_col=ICE_GLOW)
                ring(PLATINUM, 0, -0.04, 1.98, 0.49, 0.038, n=26)
                ball(AURORA, 0, -0.52, 1.99, 0.084, detail=1, smooth=False)
            _build_group(sc, rig, "head", visible, head_fn)
            def fur_pelt():
                for i in range(10):
                    a = i * tau / 10.0
                    ball(SNOW, cos(a) * 0.40, sin(a) * 0.30, 1.24, 0.14, 0.13, 0.11)
            _build_group(sc, rig, "chest", visible, fur_pelt)
            _build_group(sc, rig, "handslot.r", visible, lambda: rod(ICE_GLOW, (-0.58, -1.06, 0.54), (-0.58, -1.36, 0.90), 0.075, 0.015, n=6))
            _build_group(sc, rig, "root", visible, lambda: _pet_frost_puff(0.92, -0.14, 0.0))

        else:  # Sunken Crown: Gold sunken coral crown + brass diving pauldron + anchor-axe + hermit crab
            def head_fn():
                with place(0, -0.02, 2.18):
                    disc(BRASS, 0, 0, 0, 0.40, 0.16, 0.44, 10, 0.015)
                    for i in range(5):
                        a = i * tau / 5.0 - pi / 2
                        rod(GOLD, (cos(a) * 0.39, sin(a) * 0.39, 0.14), (cos(a) * 0.43, sin(a) * 0.43, 0.38), 0.068, 0.016, n=6)
                    ball(CORAL, 0, -0.42, 0.10, 0.07)
                _coral_branch((0.30, 0.0, 2.28), (0.8, 0.1, 1.0), CORAL, 0.95)
                _coral_branch((-0.30, 0.0, 2.28), (-0.8, 0.1, 1.0), "FF7E68", 0.85)
            _build_group(sc, rig, "head", visible, head_fn)
            _build_group(sc, rig, "upperarm.r", visible, lambda: _pauldron(-1.0, BRASS, TEAL))
            def anchor_fx():
                ring(GOLD, -0.56, -0.82, 0.48, 0.14, 0.028, n=16)
                rod(GOLD, (-0.56, -0.82, 0.28), (-0.56, -0.82, 0.68), 0.032, 0.032, n=8)
            _build_group(sc, rig, "handslot.r", visible, anchor_fx)
            _build_group(sc, rig, "root", visible, lambda: _pet_hermit_crab(0.90, -0.14, 0.0))

    return visible
