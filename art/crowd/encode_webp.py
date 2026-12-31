"""Witlands · crowd · encode the shipped WebPs, prove the hand patches against real renders, publish.

System Python + Pillow (no numpy needed).

  python art/crowd/encode_webp.py publish .cache/crowd assets/crowd [--count N] [--quality 94]
  python art/crowd/encode_webp.py verify  assets/crowd .cache/crowd [--count N] [--out scratch_dir]

"publish" is the only step that writes to assets/crowd. From the scratch folder left by
pack_crowd.py it encodes stadium.webp (base.png) and hands.webp (atlas_rgb.png + atlas_a.png),
stamps their sizes and SHA-256 into crowd.json, verifies the staged set and only then replaces the
three shipped files together, so they can never be out of step with each other.

"verify" rebuilds frames the way the app will (stadium.webp, then the atlas rect of each raised
person from hands.webp at that person's x,y from crowd.json) and compares them with true renders
in the scratch folder: up8.png (every hand up) and, with --count N, mix8.png (only the first N
people of "order" up, from build_stadium.py --poses mix --raise-first N). Errors are reported
separately for the pixels a patch covers, the feathered patch edges and everything else, next to
the error stadium.webp has against its own source under the same pixels. That last number is plain
compression error; a seam or a misplaced patch would stand out above it.
"""
import argparse
import hashlib
import json
import os
import sys

from PIL import Image, ImageChops

BASE_SIZE = (1200, 1080)


def sha256(path):
    with open(path, "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()


def encode_base(src_png, dst, quality):
    im = Image.open(src_png).convert("RGB")
    assert im.size == BASE_SIZE, im.size
    im.save(dst, "WEBP", quality=quality, method=6)
    print("base  ->", dst, im.size, "q%d" % quality, "%.1f KB" % (os.path.getsize(dst) / 1024))


def encode_atlas(scratch, dst, quality):
    """Colour and alpha are read from atlas_rgb.png and atlas_a.png so the alpha is never
    pre-multiplied or guessed. exact=True keeps the real pixels stored under alpha 0 around every
    patch, which is what stops 4:2:0 chroma from bleeding into patch edges."""
    im = Image.open(os.path.join(scratch, "atlas_rgb.png")).convert("RGB")
    im.putalpha(Image.open(os.path.join(scratch, "atlas_a.png")).convert("L"))
    im.save(dst, "WEBP", quality=quality, alpha_quality=100, method=6, exact=True)
    back = Image.open(dst)
    assert back.mode == "RGBA" and back.size == im.size, (back.mode, back.size)
    assert back.getchannel("A").tobytes() == im.getchannel("A").tobytes(), "alpha did not survive the encode exactly"
    print("atlas ->", dst, im.size, "q%d" % quality, "%.1f KB" % (os.path.getsize(dst) / 1024), "(alpha identical after decode)")


def write_meta(meta, path):
    """One person per line, so a diff of crowd.json stays readable."""
    text = json.dumps(meta, separators=(",", ":"))
    text = text.replace('{"id"', '\n{"id"').replace('],"order"', '],\n"order"').replace(',"people"', ',\n"people"')
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text + "\n")


def load(asset_dir):
    meta = json.load(open(os.path.join(asset_dir, "crowd.json"), encoding="utf-8"))
    for key in ("base", "atlas"):
        path = os.path.join(asset_dir, meta[key]["file"])
        assert os.path.getsize(path) == meta[key]["bytes"] and sha256(path) == meta[key]["sha256"], \
            "%s is not the file crowd.json was published with" % meta[key]["file"]
    base = Image.open(os.path.join(asset_dir, meta["base"]["file"])).convert("RGBA")
    atlas = Image.open(os.path.join(asset_dir, meta["atlas"]["file"])).convert("RGBA")
    assert base.size == (meta["base"]["width"], meta["base"]["height"]) == BASE_SIZE, base.size
    assert atlas.size == (meta["atlas"]["width"], meta["atlas"]["height"]), atlas.size
    return meta, base, atlas


def compose(meta, base, atlas, ids=None):
    """Returns the composite plus two masks: pixels any drawn patch covers, and its feathered edge."""
    out = base.copy()
    cover = Image.new("L", base.size, 0)
    edge = Image.new("L", base.size, 0)
    for p in meta["people"]:
        if ids is not None and p["id"] not in ids:
            continue
        x, y, w, h = p["atlas"]
        patch = atlas.crop((x, y, x + w, y + h))
        out.alpha_composite(patch, (p["x"], p["y"]))
        a = patch.getchannel("A")
        any_a = a.point(lambda v: 255 if v else 0)
        soft = a.point(lambda v: 255 if 0 < v < 255 else 0)
        cover.paste(any_a, (p["x"], p["y"]), any_a)
        edge.paste(soft, (p["x"], p["y"]), soft)
    return out.convert("RGB"), cover, edge


def compare(label, comp, truth, cover, edge):
    assert comp.size == truth.size, (comp.size, truth.size)
    r, g, b = ImageChops.difference(comp, truth).split()
    worst = ImageChops.lighter(ImageChops.lighter(r, g), b)        # largest channel error per pixel
    rows = []
    for name, mask in (("patch pixels", cover), ("patch edges", edge), ("rest of frame", ImageChops.invert(cover))):
        hist = worst.histogram(mask)
        n = sum(hist)
        if not n:
            rows.append((name, 0, 0.0, 0, 0))
            continue
        mean = sum(i * c for i, c in enumerate(hist)) / n
        acc, p99 = 0, 0
        for i, c in enumerate(hist):
            acc += c
            if acc >= 0.99 * n:
                p99 = i
                break
        rows.append((name, n, mean, p99, max(i for i, c in enumerate(hist) if c)))
    for name, n, mean, p99, mx in rows:
        print("verify %-9s %-13s px %7d  mean %.2f  p99 %3d  max %3d" % (label, name, n, mean, p99, mx))
    return worst, rows


def verify(asset_dir, scratch, count, out_dir):
    meta, base, atlas = load(asset_dir)
    people, order = meta["people"], meta["order"]
    assert sorted(p["id"] for p in people) == list(range(1, 101)) and sorted(order) == list(range(1, 101)), "need exactly ids 1..100"
    assert all(order[p["rank"]] == p["id"] for p in people), "rank does not match order"
    assert meta["count"] == 100 and sum(meta["rows"]) == 100
    for p in people:
        x, y, w, h = p["atlas"]
        assert (w, h) == (p["w"], p["h"]) and x >= 0 and y >= 0 and x + w <= atlas.size[0] and y + h <= atlas.size[1], p["id"]
        assert p["x"] >= 0 and p["y"] >= 0 and p["x"] + w <= base.size[0] and p["y"] + h <= base.size[1], p["id"]
        for key in ("hand", "fist", "head", "seat"):
            assert p["x"] <= p[key][0] < p["x"] + w and p["y"] <= p[key][1] < p["y"] + h, (key, "anchor outside patch", p["id"])
    seen = Image.new("L", atlas.size, 0)            # no atlas cell may share a pixel with another one
    for p in people:
        x, y, w, h = p["atlas"]
        assert seen.crop((x, y, x + w, y + h)).getbbox() is None, ("atlas cells overlap", p["id"])
        seen.paste(255, (x, y, x + w, y + h))
    print("verify: files match crowd.json hashes, 100 people, atlas cells disjoint, patches inside the frame, anchors inside patches")

    comp, cover, edge = compose(meta, base, atlas)
    worst, rows = compare("all up", comp, Image.open(os.path.join(scratch, "up8.png")).convert("RGB"), cover, edge)
    results = [rows]
    _, ref_rows = compare("base own", base.convert("RGB"), Image.open(os.path.join(scratch, "base.png")).convert("RGB"), cover, edge)
    ref = ref_rows[0][2]
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
        comp.save(os.path.join(out_dir, "verify_composite_all_up.png"))
        worst.point(lambda v: min(255, v * 8)).save(os.path.join(out_dir, "verify_diff_x8.png"))
        for n in (1, 7, 23, 50, 77):
            c, _, _ = compose(meta, base, atlas, set(order[:n]))
            c.save(os.path.join(out_dir, "verify_count_%03d.png" % n))
    if count:
        comp_m, cover_m, edge_m = compose(meta, base, atlas, set(order[:count]))
        worst_m, rows_m = compare("first %d" % count, comp_m, Image.open(os.path.join(scratch, "mix8.png")).convert("RGB"), cover_m, edge_m)
        results.append(rows_m)
        if out_dir:
            comp_m.save(os.path.join(out_dir, "verify_composite_mix.png"))
            worst_m.point(lambda v: min(255, v * 8)).save(os.path.join(out_dir, "verify_diff_mix_x8.png"))
    limit = 1.25 * ref + 0.5
    ok = all(rows[0][2] <= limit and rows[1][2] <= limit for rows in results)
    print("verify:", "PASS" if ok else "FAIL", "(mean patch and edge error must stay under 1.25x the base's own "
          "compression error under the same pixels + 0.5 = %.2f)" % limit)
    return ok


def publish(scratch, asset_dir, count, quality):
    stage = os.path.join(scratch, "stage")
    os.makedirs(stage, exist_ok=True)
    meta = json.load(open(os.path.join(scratch, "crowd.json"), encoding="utf-8"))
    encode_base(os.path.join(scratch, "base.png"), os.path.join(stage, meta["base"]["file"]), quality)
    encode_atlas(scratch, os.path.join(stage, meta["atlas"]["file"]), quality)
    for key in ("base", "atlas"):
        path = os.path.join(stage, meta[key]["file"])
        meta[key]["bytes"] = os.path.getsize(path)
        meta[key]["sha256"] = sha256(path)
    write_meta(meta, os.path.join(stage, "crowd.json"))
    if not verify(stage, scratch, count, os.path.join(scratch, "verify")):
        print("publish: verification failed, assets/crowd left untouched")
        return False
    os.makedirs(asset_dir, exist_ok=True)
    names = [meta["base"]["file"], meta["atlas"]["file"], "crowd.json"]
    for name in names:                                  # copy next to the targets first, then swap all three
        with open(os.path.join(stage, name), "rb") as src, open(os.path.join(asset_dir, name + ".new"), "wb") as dst:
            dst.write(src.read())
    for name in names:
        os.replace(os.path.join(asset_dir, name + ".new"), os.path.join(asset_dir, name))
    print("publish: replaced", ", ".join(names), "in", asset_dir)
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["publish", "verify"])
    ap.add_argument("a", help="publish: scratch folder · verify: asset folder")
    ap.add_argument("b", help="publish: asset folder · verify: scratch folder")
    ap.add_argument("--quality", type=int, default=94)
    ap.add_argument("--count", type=int, default=0, help="also check mix8.png, rendered with the first N people raised")
    ap.add_argument("--out", default="", help="verify: folder for the composites it builds")
    args = ap.parse_args()
    if args.mode == "publish":
        ok = publish(args.a, args.b, args.count, args.quality)
    else:
        ok = verify(args.a, args.b, args.count, args.out)
    sys.exit(0 if ok else 2)


if __name__ == "__main__":
    main()
