"""Blender 5.2 OptiX GPU renderer for Witlands hero wardrobe.

Reuses art/realm/sculpt.py lighting/shaders and art/realm/heroes.py action sampling.
Writes raw PNGs into .cache/wardrobe/{portraits,cheers}/ only (never touches assets/).

Usage:
  blender --background --python art/wardrobe/render.py -- --portraits-only
  blender --background --python art/wardrobe/render.py -- --cheers-only
  blender --background --python art/wardrobe/render.py -- --only knight-1 --only mage-3
"""

from __future__ import annotations

import argparse
from math import cos, pi, sin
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

import props  # noqa: E402
from sculpt import CACHE, ROOT, materials, scene_setup  # noqa: E402

SOURCE = (
    ROOT
    / ".cache/models/KayKit-Character-Pack-Adventures-1.0-main"
    / "addons/kaykit_character_pack_adventures/Characters/gltf"
)
PORTRAITS_DIR = ROOT / ".cache/wardrobe/portraits"
CHEERS_DIR = ROOT / ".cache/wardrobe/cheers"
HEROES = ("knight", "mage", "rogue", "barbarian")


def _glb_for(hero: str, variant: int) -> Path:
    if hero == "rogue":
        return SOURCE / ("Rogue_Hooded.glb" if variant in (1, 2) else "Rogue.glb")
    return SOURCE / f"{hero.capitalize()}.glb"


def _pose(sc: bpy.types.Scene, rig: bpy.types.Object, action_name: str, i: int, frames: int = 12) -> None:
    action = bpy.data.actions[action_name]
    anim = rig.animation_data
    anim.use_nla = False
    anim.action = action
    anim.action_slot = action.slots[0]
    start, stop = action.frame_range
    # Half-open intervals avoid duplicating start/end pose across loop wrap.
    t = start + i * (stop - start) / frames
    sc.frame_set(int(t), subframe=t % 1)
    bpy.context.view_layer.update()


def _fit_camera(sc: bpy.types.Scene, rig: bpy.types.Object, visible: list[bpy.types.Object], action_frames: list[tuple[str, int]], fill_ratio: float) -> None:
    x_min = y_min = 9.0
    x_max = y_max = -9.0
    for act_name, idx in action_frames:
        _pose(sc, rig, act_name, idx)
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


def _setup_lighting(sc: bpy.types.Scene) -> None:
    # Keep sculpt.py's warm key upper-left + horizon + cool lake lights, add soft bounce + rim
    # so dark Emberfall armor pops cleanly on #101A2B dark backgrounds too.
    for name, loc, rot, energy, size, col in (
        ("Bounce", (0.0, -3.0, 1.2), (pi / 2, 0.0, 0.0), 95.0, 3.1, (0.86, 0.91, 1.0)),
        ("Rim", (2.4, 2.2, 2.6), None, 190.0, 2.2, (1.0, 0.92, 0.80)),
    ):
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.energy = energy
        lamp.shape = "DISK"
        lamp.size = size
        lamp.color = col
        obj = bpy.data.objects.new(name, lamp)
        obj.location = loc
        if rot is not None:
            obj.rotation_euler = rot
        else:
            obj.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(obj)


def _swap_texture(tex_path: Path, variant: int) -> None:
    img = bpy.data.images.load(str(tex_path), check_existing=False)
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        nt = m.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        for node in nt.nodes:
            if node.type == "TEX_IMAGE":
                node.image = img
        if bsdf:
            # Slightly punchier sheen on metallic/armored themes while keeping tactile toy-like matte.
            if variant in (1, 3):
                bsdf.inputs["Roughness"].default_value = 0.39
                bsdf.inputs["Specular IOR Level"].default_value = 0.38
            elif variant == 2:
                bsdf.inputs["Roughness"].default_value = 0.36
                bsdf.inputs["Specular IOR Level"].default_value = 0.36
            else:
                bsdf.inputs["Roughness"].default_value = 0.43
                bsdf.inputs["Specular IOR Level"].default_value = 0.33


def render_one(
    hero: str,
    variant: int,
    *,
    do_portrait: bool,
    do_cheer: bool,
    samples: int,
    cheer_samples: int,
) -> None:
    t0 = time.perf_counter()
    materials.clear()
    sc = scene_setup(samples)
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 4
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.exposure = -0.35
    _setup_lighting(sc)

    sc.camera.rotation_euler = (pi / 2 - 0.22, 0.0, 0.0)
    sc.camera.location = (0.0, -6.2 * cos(0.22), 6.2 * sin(0.22))

    glb = _glb_for(hero, variant)
    bpy.ops.import_scene.gltf(filepath=str(glb))
    rig = next(o for o in sc.objects if o.type == "ARMATURE")
    rig.rotation_mode = "XYZ"
    rig.rotation_euler.z = 0.0

    # Swap to themed 8x4 palette texture generated by `python art/wardrobe/palettes.py`.
    tex_path = ROOT / ".cache/wardrobe/textures" / f"{hero}-{variant}.png"
    if not tex_path.exists():
        raise FileNotFoundError(f"Missing palette texture {tex_path}; run `python art/wardrobe/palettes.py` first.")
    _swap_texture(tex_path, variant)

    _pose(sc, rig, "Idle", 0)
    visible = props.build_outfit(hero, variant, rig, sc)

    # Rotate hero slightly to display shield/weapon, face, and shoulder pet together.
    if hero in ("knight", "barbarian"):
        rig.rotation_euler.z = 0.34
    else:
        rig.rotation_euler.z = -0.28
    bpy.context.view_layer.update()

    tag = f"{hero}-{variant}"
    sc.render.use_persistent_data = True

    if do_portrait:
        PORTRAITS_DIR.mkdir(parents=True, exist_ok=True)
        sc.render.resolution_x = sc.render.resolution_y = 512
        sc.cycles.samples = samples
        _fit_camera(sc, rig, visible, [("Idle", 0)], fill_ratio=0.90)
        _pose(sc, rig, "Idle", 0)
        sc.render.filepath = str(PORTRAITS_DIR / f"{tag}.png")
        bpy.ops.render.render(write_still=True)

    if do_cheer:
        CHEERS_DIR.mkdir(parents=True, exist_ok=True)
        sc.render.resolution_x = sc.render.resolution_y = 256
        sc.cycles.samples = cheer_samples
        cheer_frames = [("Cheer", i) for i in range(12)]
        _fit_camera(sc, rig, visible, cheer_frames, fill_ratio=0.90)
        for i in range(12):
            _pose(sc, rig, "Cheer", i, frames=12)
            sc.render.filepath = str(CHEERS_DIR / f"{tag}-{i}.png")
            bpy.ops.render.render(write_still=True)

    print(f"RENDERED {tag} (portrait={do_portrait}, cheer={do_cheer}) in {time.perf_counter()-t0:.1f}s device={sc.cycles.device}", flush=True)


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--portraits-only", action="store_true")
    p.add_argument("--cheers-only", action="store_true")
    p.add_argument("--only", action="append", default=None, help="Specific <hero>-<n> tag(s) to render.")
    p.add_argument("--samples", type=int, default=36)
    p.add_argument("--cheer-samples", type=int, default=18)
    args = p.parse_args(argv)

    do_portrait = not args.cheers_only
    do_cheer = not args.portraits_only

    if args.only:
        targets = []
        for t in args.only:
            h, v = t.split("-")
            targets.append((h, int(v)))
    else:
        targets = [(h, v) for h in HEROES for v in range(4)]

    for hero, variant in targets:
        render_one(
            hero,
            variant,
            do_portrait=do_portrait,
            do_cheer=do_cheer,
            samples=args.samples,
            cheer_samples=args.cheer_samples,
        )


if __name__ == "__main__":
    main()
