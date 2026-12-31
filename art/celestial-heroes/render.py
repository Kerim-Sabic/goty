"""Blender 5.2 OptiX GPU renderer for Witlands celestial hero sets and base reaction emotes.

Reuses art/realm/sculpt.py lighting/scene setup (read-only). Writes raw PNGs under
.cache/celestial-heroes/{portraits,loops,emotes}/ only (never touches assets/).

Usage:
  blender --background --python-exit-code 1 --python art/celestial-heroes/render.py -- --portraits-only
  blender --background --python-exit-code 1 --python art/celestial-heroes/render.py -- --loops-only
  blender --background --python-exit-code 1 --python art/celestial-heroes/render.py -- --emotes-only
  blender --background --python-exit-code 1 --python art/celestial-heroes/render.py -- --only knight --only bravo
"""

from __future__ import annotations

import argparse
from math import cos, pi, sin, tau
from pathlib import Path
import sys
import time
import bpy
from mathutils import Vector

THIS_DIR = Path(__file__).resolve().parent
REALM_DIR = THIS_DIR.parent / "realm"
for p in (str(THIS_DIR), str(REALM_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

import celestial  # noqa: E402
import emotes  # noqa: E402
from materials import setup_compositor_bloom  # noqa: E402
from sculpt import ROOT, materials, scene_setup  # noqa: E402

GLB_SRC = (
    ROOT
    / ".cache/models/KayKit-Character-Pack-Adventures-1.0-main"
    / "addons/kaykit_character_pack_adventures/Characters/gltf"
)
TEX_DIR = ROOT / ".cache/celestial-heroes/textures"
PORTRAITS_DIR = ROOT / ".cache/celestial-heroes/portraits"
LOOPS_DIR = ROOT / ".cache/celestial-heroes/loops"
EMOTES_DIR = ROOT / ".cache/celestial-heroes/emotes"

HEROES = ("knight", "mage", "rogue", "barbarian")
EMOTES = ("bravo", "oops", "wow", "respect")
EMOTE_HERO = {"bravo": "barbarian", "oops": "rogue", "wow": "mage", "respect": "knight"}


def _pose_idle(sc: bpy.types.Scene, rig: bpy.types.Object, frame_idx: int, total: int = 16) -> None:
    act = bpy.data.actions["Idle"]
    anim = rig.animation_data
    anim.use_nla = False
    anim.action = act
    anim.action_slot = act.slots[0]
    start, stop = act.frame_range
    t = start + frame_idx * (stop - start) / total
    sc.frame_set(int(t), subframe=t % 1)
    bpy.context.view_layer.update()


def _setup_lighting(sc: bpy.types.Scene, is_emote: bool = False) -> None:
    lights = (
        [
            ("Bounce", (0.0, -3.2, 1.3), (pi / 2, 0.0, 0.0), 115.0, 3.2, (0.90, 0.94, 1.0)),
            ("RimWarm", (2.6, 2.2, 2.6), None, 200.0, 2.4, (1.0, 0.91, 0.78)),
            ("RimCool", (-2.6, 2.0, 2.8), None, 150.0, 2.4, (0.72, 0.88, 1.0)),
        ]
        if not is_emote
        else [
            ("Bounce", (0.0, -3.2, 1.4), (pi / 2, 0.0, 0.0), 130.0, 3.2, (0.92, 0.95, 1.0)),
            ("Rim", (2.4, 2.2, 2.6), None, 180.0, 2.2, (1.0, 0.92, 0.80)),
        ]
    )
    for name, loc, rot, energy, size, col in lights:
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.energy = energy
        lamp.shape = "DISK"
        lamp.size = size
        lamp.color = col
        obj = bpy.data.objects.new(name, lamp)
        obj.location = loc
        obj.rotation_euler = rot if rot is not None else (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(obj)


def _swap_celestial_texture(hero: str) -> None:
    tex_path = TEX_DIR / f"{hero}-celestial.png"
    if not tex_path.exists():
        raise FileNotFoundError(f"Missing {tex_path}; run `python art/celestial-heroes/palettes.py` first.")
    img = bpy.data.images.load(str(tex_path), check_existing=False)
    for m in bpy.data.materials:
        if not m.node_tree:
            continue
        nt = m.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        is_hero_mat = False
        for node in nt.nodes:
            if node.type == "TEX_IMAGE":
                node.image = img
                is_hero_mat = True
        if is_hero_mat and bsdf:
            bsdf.inputs["Roughness"].default_value = 0.30 if hero in ("knight", "barbarian") else 0.32
            bsdf.inputs["Specular IOR Level"].default_value = 0.44
            bsdf.inputs["Coat Weight"].default_value = 0.38 if hero == "knight" else 0.25


def _fit_camera(
    sc: bpy.types.Scene,
    visible: list[bpy.types.Object],
    step_fn,
    indices: list[int],
    fill_ratio: float,
) -> float:
    x_min = y_min = 9.0
    x_max = y_max = -9.0
    for idx in indices:
        step_fn(idx)
        deps = bpy.context.evaluated_depsgraph_get()
        inv_cam = sc.camera.matrix_world.inverted()
        for obj in visible:
            if obj.hide_render or obj.type != "MESH" or not obj.data.vertices:
                continue
            eo = obj.evaluated_get(deps)
            tf = inv_cam @ eo.matrix_world
            for v in eo.data.vertices:
                p = tf @ v.co
                if p.x < x_min:
                    x_min = p.x
                if p.x > x_max:
                    x_max = p.x
                if p.y < y_min:
                    y_min = p.y
                if p.y > y_max:
                    y_max = p.y
    span = max(x_max - x_min, y_max - y_min) / fill_ratio
    sc.camera.data.ortho_scale = span
    sc.camera.data.shift_x = (x_max + x_min) * 0.5 / span
    sc.camera.data.shift_y = (y_max + y_min) * 0.5 / span
    print(f"  bounds x=[{x_min:.2f},{x_max:.2f}] y=[{y_min:.2f},{y_max:.2f}] span={span:.3f}", flush=True)
    return span


def render_celestial(
    hero: str,
    *,
    do_portrait: bool,
    do_loop: bool,
    samples: int,
    loop_samples: int,
    use_bloom: bool,
) -> None:
    t0 = time.perf_counter()
    materials.clear()
    sc = scene_setup(samples)
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 4
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.exposure = -0.40
    _setup_lighting(sc, is_emote=False)
    if use_bloom:
        setup_compositor_bloom(sc, strength=0.22, threshold=1.55, size=0.20, alpha_boost=0.38)

    sc.camera.rotation_euler = (pi / 2 - 0.20, 0.0, 0.0)
    sc.camera.location = (0.0, -7.2 * cos(0.20), 7.2 * sin(0.20))

    glb = GLB_SRC / ("Rogue_Hooded.glb" if hero == "rogue" else f"{hero.capitalize()}.glb")
    bpy.ops.import_scene.gltf(filepath=str(glb))
    rig = next(o for o in sc.objects if o.type == "ARMATURE")
    rig.rotation_mode = "XYZ"
    rig.rotation_euler.z = 0.0
    _swap_celestial_texture(hero)

    _pose_idle(sc, rig, 0, total=16)
    visible, anim = celestial.build_celestial_hero(hero, rig, sc)
    base_z = rig.location.z
    base_yaw = 0.24 if hero in ("knight", "barbarian") else -0.22
    rig.rotation_euler.z = base_yaw

    max_def_overall = 0.0

    def step_celestial(f: int) -> None:
        nonlocal max_def_overall
        phase = tau * (f / 16.0)
        _pose_idle(sc, rig, f, total=16)
        rig.location.z = base_z + 0.16 + 0.08 * sin(phase)
        rig.rotation_euler.z = base_yaw + 0.045 * sin(phase)
        rig.rotation_euler.x = 0.025 * cos(phase)
        d = anim.update(f, total_frames=16)
        if d > max_def_overall:
            max_def_overall = d
        bpy.context.view_layer.update()

    sc.render.use_persistent_data = True
    if do_portrait:
        PORTRAITS_DIR.mkdir(parents=True, exist_ok=True)
        sc.render.resolution_x = sc.render.resolution_y = 512
        sc.cycles.samples = samples
        _fit_camera(sc, visible, step_celestial, [4], fill_ratio=0.86)
        step_celestial(4)
        sc.render.filepath = str(PORTRAITS_DIR / f"{hero}.png")
        bpy.ops.render.render(write_still=True)

    if do_loop:
        LOOPS_DIR.mkdir(parents=True, exist_ok=True)
        sc.render.resolution_x = sc.render.resolution_y = 320
        sc.cycles.samples = loop_samples
        # Keep bloom halos >= 8 px inside every 320x320 loop frame
        _fit_camera(sc, visible, step_celestial, list(range(16)), fill_ratio=0.74)
        for f in range(16):
            step_celestial(f)
            sc.render.filepath = str(LOOPS_DIR / f"{hero}-{f:02d}.png")
            bpy.ops.render.render(write_still=True)

    print(
        f"CELESTIAL {hero:10s} (portrait={do_portrait}, loop={do_loop}, bloom={use_bloom}) "
        f"max_3d_deform={max_def_overall:.3f}u in {time.perf_counter()-t0:.1f}s device={sc.cycles.device}",
        flush=True,
    )


def render_emote(emote: str, *, samples: int, use_bloom: bool) -> None:
    t0 = time.perf_counter()
    materials.clear()
    sc = scene_setup(samples)
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 4
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.exposure = -0.32
    _setup_lighting(sc, is_emote=True)
    if use_bloom:
        setup_compositor_bloom(sc, strength=0.10, threshold=1.80, size=0.14, alpha_boost=0.25)

    sc.camera.rotation_euler = (pi / 2 - 0.12, 0.0, 0.0)
    sc.camera.location = (0.0, -5.8 * cos(0.12), 5.8 * sin(0.12))

    hero = EMOTE_HERO[emote]
    bpy.ops.import_scene.gltf(filepath=str(GLB_SRC / f"{hero.capitalize()}.glb"))
    rig = next(o for o in sc.objects if o.type == "ARMATURE")
    rig.rotation_mode = "XYZ"
    rig.rotation_euler.z = 0.0
    # Base KayKit tactile matte sheen
    for m in bpy.data.materials:
        if m.node_tree and (bs := m.node_tree.nodes.get("Principled BSDF")):
            bs.inputs["Roughness"].default_value = 0.42
            bs.inputs["Specular IOR Level"].default_value = 0.34

    visible, ctrl = emotes.build_emote(emote, rig, sc)
    rig.rotation_euler.z = 0.12 if emote in ("respect", "wow") else -0.08
    bpy.context.view_layer.update()

    def step_emote(f: int) -> None:
        ctrl.update_fn(tau * (f / 12.0))

    EMOTES_DIR.mkdir(parents=True, exist_ok=True)
    sc.render.resolution_x = sc.render.resolution_y = 192
    sc.cycles.samples = samples
    sc.render.use_persistent_data = True
    _fit_camera(sc, visible, step_emote, list(range(12)), fill_ratio=0.86)
    for f in range(12):
        step_emote(f)
        sc.render.filepath = str(EMOTES_DIR / f"{emote}-{f:02d}.png")
        bpy.ops.render.render(write_still=True)

    print(f"EMOTE     {emote:10s} (hero={hero}) in {time.perf_counter()-t0:.1f}s device={sc.cycles.device}", flush=True)


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--portraits-only", action="store_true")
    p.add_argument("--loops-only", action="store_true")
    p.add_argument("--emotes-only", action="store_true")
    p.add_argument("--only", action="append", default=None)
    p.add_argument("--samples", type=int, default=48)
    p.add_argument("--loop-samples", type=int, default=28)
    p.add_argument("--emote-samples", type=int, default=32)
    p.add_argument("--no-bloom", action="store_true")
    args = p.parse_args(argv)

    use_bloom = not args.no_bloom
    only = set(args.only) if args.only else None

    any_flag = args.portraits_only or args.loops_only or args.emotes_only
    do_portraits = args.portraits_only or not any_flag
    do_loops = args.loops_only or not any_flag
    do_emotes = args.emotes_only or not any_flag

    if do_portraits or do_loops:
        for h in HEROES:
            if only and h not in only:
                continue
            render_celestial(
                h,
                do_portrait=do_portraits,
                do_loop=do_loops,
                samples=args.samples,
                loop_samples=args.loop_samples,
                use_bloom=use_bloom,
            )

    if do_emotes:
        for em in EMOTES:
            if only and em not in only:
                continue
            render_emote(em, samples=args.emote_samples, use_bloom=use_bloom)


if __name__ == "__main__":
    main()
