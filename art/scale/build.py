"""Build the To Scale art.

  blender -b --factory-startup -t 8 --python art/scale/build.py -- cat ball tv car whale tower moon stage

Options (after the asset names): --res 768 --ss 2 --samples 224 --out assets/scale
--tmp <scratch dir for render passes> --preview (fast, noisy) --voxel <override>.
Sprites are written as <out>/<name>.webp and their measured anchors are merged into
art/scale/anchors.json. Render passes are scratch files and never belong in the repo.
"""
import argparse
import importlib
import json
import os
import sys
import tempfile
import time

sys.dont_write_bytecode = True  # keep __pycache__ out of the repo
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
import numpy as np  # noqa: E402

import studio  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))


def jsonable(v):
    if isinstance(v, dict):
        return {k: jsonable(x) for k, x in v.items()}
    if isinstance(v, (list, tuple, np.ndarray)):
        return [jsonable(x) for x in v]
    if isinstance(v, (np.floating, float)):
        return round(float(v), 5) if abs(v) >= 1.0 else float("%.6g" % v)
    if isinstance(v, np.integer):
        return int(v)
    return v


def px_per_meter(info):
    """Orthographic scale in real units: the number to compare two sprites by."""
    v = info["pxPerUnitX"] / info["real"]["metersPerUnit"]
    return round(v, 2) if v >= 1.0 else float("%.6g" % v)       # the Moon is far below one pixel per metre


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("assets", nargs="+")
    ap.add_argument("--res", type=int, default=768)
    ap.add_argument("--ss", type=int, default=2)
    ap.add_argument("--samples", type=int, default=224)
    ap.add_argument("--out", default=os.path.join(ROOT, "assets", "scale"))
    ap.add_argument("--tmp", default=os.path.join(tempfile.gettempdir(), "witlands-scale"))
    ap.add_argument("--preview", action="store_true")
    ap.add_argument("--voxel", type=float, default=None)
    ap.add_argument("--no-anchors", action="store_true")
    a = ap.parse_args(argv)
    os.makedirs(a.out, exist_ok=True)
    os.makedirs(a.tmp, exist_ok=True)
    anchor_path = os.path.join(HERE, "anchors.json")
    anchors = {}
    if os.path.exists(anchor_path):
        with open(anchor_path, "r", encoding="utf-8") as f:
            anchors = json.load(f)
    for name in a.assets:
        t0 = time.time()
        scene = studio.new_scene()
        mod = importlib.import_module(name)
        kw = {} if a.voxel is None else {"voxel": a.voxel}
        if hasattr(mod, "render"):  # full scenes (the stage) drive their own camera and export
            info = mod.render(scene, os.path.join(a.out, name + ".webp"), a.tmp, samples=a.samples, preview=a.preview,
                              ss=1 if a.preview else a.ss, **kw)
        else:
            studio.setup_render(scene, a.res * a.ss, a.res * a.ss, a.samples, preview=a.preview)
            rig = studio.sprite_rig(scene)
            asset = mod.build(**kw)
            if "ground" in asset:  # a pale subject may ask for a quieter bounce than the mint lawn
                rig["ground"].data.materials[0] = studio.matte("ground-" + name, asset["ground"], 1.0)
            print("[build] %s geometry %.1fs" % (name, time.time() - t0))
            info = studio.shoot_sprite(scene, name, asset["objects"], os.path.join(a.out, name + ".webp"), a.tmp,
                                       res=a.res, ss=a.ss, samples=a.samples, refs=asset.get("refs"), rig=rig,
                                       **asset.get("shoot", {}))
            info["real"] = dict(asset.get("real", {}))
        real = info.get("real", {})
        if "metersPerUnit" in real and "pxPerUnitX" in info:
            real["pxPerMeter"] = px_per_meter(info)
        anchors[name] = jsonable(info)
        print("[build] %s done %.1fs" % (name, time.time() - t0))
        print("[anchors] %s %s" % (name, json.dumps(anchors[name])))
    for info in anchors.values():  # entries written before pxPerMeter existed
        real = info.get("real", {})
        if "metersPerUnit" in real and "pxPerUnitX" in info and "pxPerMeter" not in real:
            real["pxPerMeter"] = px_per_meter(info)
    if not a.no_anchors:
        with open(anchor_path, "w", encoding="utf-8") as f:
            json.dump(anchors, f, indent=2)
            f.write("\n")


if __name__ == "__main__":
    main()
