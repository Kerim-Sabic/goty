"""Witlands · crowd · encode the shipped WebPs and prove the hand patches against the real render.

System Python + Pillow (no numpy needed).

  python art/crowd/encode_webp.py base   <down.png>  assets/crowd/stadium.webp [--quality 92]
  python art/crowd/encode_webp.py atlas  <scratch_dir> assets/crowd/hands.webp  [--quality 94]
  python art/crowd/encode_webp.py verify assets/crowd <up.png> [--out scratch_dir]

"verify" rebuilds the all-hands-up frame the way the app will (stadium.webp + every patch from
hands.webp at its crowd.json destination) and compares it with the true all-hands-up render.
"""
import argparse
import json
import os
import sys

from PIL import Image, ImageChops, ImageStat


def encode_base(src, dst, quality):
    im = Image.open(src).convert("RGB")
    assert im.size == (1200, 1080), im.size
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, "WEBP", quality=quality, method=6)
    print("base  ->", dst, im.size, "%.1f KB" % (os.path.getsize(dst) / 1024))


def encode_atlas(src, dst, quality, lossless):
    """src is the scratch folder: colour and alpha are read from atlas_rgb.png and atlas_a.png so the
    alpha is never pre-multiplied or guessed. exact=True keeps the real pixels stored under alpha 0
    around every patch, which is what stops 4:2:0 chroma from bleeding into patch edges."""
    im = Image.open(os.path.join(src, "atlas_rgb.png")).convert("RGB")
    im.putalpha(Image.open(os.path.join(src, "atlas_a.png")).convert("L"))
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if lossless:
        im.save(dst, "WEBP", lossless=True, quality=100, method=6, exact=True)
    else:
        im.save(dst, "WEBP", quality=quality, alpha_quality=100, method=6, exact=True)
    print("atlas ->", dst, im.size, "%.1f KB" % (os.path.getsize(dst) / 1024))


def compose(asset_dir, ids=None):
    meta = json.load(open(os.path.join(asset_dir, "crowd.json"), encoding="utf-8"))
    base = Image.open(os.path.join(asset_dir, meta["base"]["file"])).convert("RGBA")
    atlas = Image.open(os.path.join(asset_dir, meta["atlas"]["file"])).convert("RGBA")
    for p in meta["people"]:
        if ids is not None and p["id"] not in ids:
            continue
        x, y, w, h = p["atlas"]
        patch = atlas.crop((x, y, x + w, y + h))
        base.alpha_composite(patch, (p["x"], p["y"]))
    return base.convert("RGB"), meta


def verify(asset_dir, up_png, out_dir):
    truth = Image.open(up_png).convert("RGB")
    comp, meta = compose(asset_dir)
    diff = ImageChops.difference(comp, truth)
    st = ImageStat.Stat(diff)
    hist = diff.convert("L").histogram()
    total = sum(hist)
    over8 = sum(hist[9:])
    over16 = sum(hist[17:])
    over32 = sum(hist[33:])
    print("verify: people=%d  mean abs err per channel=%s  max per channel=%s" % (
        len(meta["people"]), ["%.3f" % m for m in st.mean], [e[1] for e in st.extrema]))
    print("verify: luma diff >8: %d px (%.4f%%)  >16: %d px  >32: %d px  of %d" % (
        over8, 100.0 * over8 / total, over16, over32, total))
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
        comp.save(os.path.join(out_dir, "verify_composite_all_up.png"))
        amp = diff.point(lambda v: min(255, v * 8))
        amp.save(os.path.join(out_dir, "verify_diff_x8.png"))
        order = meta["order"]
        for n in (1, 7, 23, 50, 77):
            c, _ = compose(asset_dir, set(order[:n]))
            c.save(os.path.join(out_dir, "verify_count_%03d.png" % n))
        print("verify: wrote composites to", out_dir)
    return over32


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["base", "atlas", "verify"])
    ap.add_argument("a")
    ap.add_argument("b")
    ap.add_argument("--quality", type=int, default=94)
    ap.add_argument("--lossless", action="store_true")
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    if args.mode == "base":
        encode_base(args.a, args.b, args.quality)
    elif args.mode == "atlas":
        encode_atlas(args.a, args.b, args.quality, args.lossless)
    else:
        bad = verify(args.a, args.b, args.out)
        sys.exit(0 if bad < 2000 else 2)


if __name__ == "__main__":
    main()
