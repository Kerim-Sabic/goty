"""Witlands · crowd · cut one raised-hand patch per person and write the atlas + metadata.

Runs inside Blender's bundled Python (numpy + OpenImageIO), no scene needed:

  blender -b --factory-startup --python art/crowd/pack_crowd.py -- [--src .cache/crowd] [--tag ""] [--mix-count N]
                                                                    [--new-order]

Inputs  (from build_stadium.py --poses down,up --passes):  down.png/.exr, up.png/.exr, layout.json
Outputs (scratch):  base.png, up8.png, atlas_rgb.png, atlas_a.png, crowd.json, check_*.png

Nothing is written to assets/ here. "encode_webp.py publish" encodes the two WebPs, checks them
against the renders and only then moves the WebPs and crowd.json into assets/crowd together, so
the three shipped files can never be out of step with each other.

With --mix-count N it also reads mix.png, a true render in which only the first N people of the
shipped order raise a hand, and checks that base + those N patches reproduces it.

How a patch is defined: every part of person N renders with object index N. The patch for N is the
"up" frame inside the union of N's pixels in both poses, grown by a few pixels so every
anti-aliased edge is inside it, with a short feather where up == down anyway. Because no two people
touch on screen (checked below), base + any subset of patches reproduces the true render.
"""
import argparse
import json
import math
import os
import random
import sys

import numpy as np
import OpenImageIO as oiio

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--src", default=os.path.join(REPO, ".cache", "crowd"))
ap.add_argument("--tag", default="")
ap.add_argument("--dst", default="", help="folder for crowd.json (default: the scratch folder)")
ap.add_argument("--atlas-width", type=int, default=1024)
ap.add_argument("--new-order", action="store_true", help="recompute the raise order instead of using the frozen one")
ap.add_argument("--mix-count", type=int, default=0,
                help="also prove a partial count against mix.png (build_stadium.py --poses mix --raise-first N)")
ARGS = ap.parse_args(argv)
ARGS.src = os.path.abspath(ARGS.src)
ARGS.dst = os.path.abspath(ARGS.dst) if ARGS.dst else ARGS.src

OPAQUE_R = 3      # px grown around the index mask that must be fully opaque (covers AA + index jitter)
FEATHER = (0.66, 0.33)   # two more 1 px rings
KEEP_OFF = 2      # px around another person's pixels that a patch may not touch
PAD = 4           # padding around every atlas cell, filled with real pixels at alpha 0 so chroma never bleeds
N_PEOPLE = 100
MIN_GAP = 6       # px that must stay free between any two people in both poses: opaque core 3 + keep-off 2 + 1
# The order in which hands go up as the count grows. Frozen: the app reveals "the first N of this
# list", so re-rendering the art must never change who raises a hand for a given count. It was made
# by farthest-point sampling over the head positions (--new-order recomputes it that way).
RAISE_ORDER = [32, 100, 12, 82, 92, 1, 37, 88, 43, 60, 76, 6, 65, 8, 70, 52, 15, 24, 95, 79, 42, 73, 50, 27, 46,
               62, 55, 20, 85, 97, 90, 19, 71, 34, 22, 4, 39, 68, 48, 35, 57, 13, 26, 30, 17, 10, 89, 86, 94, 53,
               84, 93, 98, 83, 18, 91, 87, 38, 64, 69, 36, 67, 33, 7, 29, 96, 47, 56, 49, 75, 9, 51, 3, 23, 81,
               99, 63, 72, 41, 58, 77, 11, 74, 31, 40, 45, 66, 21, 54, 2, 5, 59, 16, 78, 14, 25, 61, 80, 28, 44]


def P(name):
    return os.path.join(ARGS.src, name)


def read_rgb8(path):
    buf = oiio.ImageBuf(path)
    arr = buf.get_pixels(oiio.UINT8)
    return np.ascontiguousarray(arr[:, :, :3])


def read_index(path):
    inp = oiio.ImageInput.open(path)
    if inp is None:
        raise RuntimeError("cannot open %s: %s" % (path, oiio.geterror()))
    sub, found = 0, None
    while inp.seek_subimage(sub, 0):
        spec = inp.spec()
        for ci, nm in enumerate(spec.channelnames):
            if "IndexOB" in nm or "Object Index" in nm:      # pass name differs between Blender versions
                found = inp.read_image(sub, 0, ci, ci + 1, oiio.FLOAT)
        sub += 1
    inp.close()
    if found is None:
        raise RuntimeError("no object index pass in " + path)
    return np.rint(np.asarray(found)[:, :, 0]).astype(np.int32)


def write_png(path, arr):
    arr = np.ascontiguousarray(arr)
    if arr.ndim == 2:
        arr = arr[:, :, None]
    h, w, c = arr.shape
    spec = oiio.ImageSpec(w, h, c, oiio.UINT8)
    out = oiio.ImageBuf(spec)
    out.set_pixels(oiio.ROI(0, w, 0, h), arr)
    if not out.write(path):
        raise RuntimeError(out.geterror())


def disk(r):
    return [(dy, dx) for dy in range(-r, r + 1) for dx in range(-r, r + 1) if dy * dy + dx * dx <= r * r + 0.5 * r]


def dilate(mask, r):
    if r <= 0:
        return mask.copy()
    h, w = mask.shape
    pad = np.pad(mask, r)
    out = np.zeros_like(mask)
    for dy, dx in disk(r):
        out |= pad[r + dy:r + dy + h, r + dx:r + dx + w]
    return out


def main():
    t = ARGS.tag
    A = read_rgb8(P("down%s.png" % t))
    B = read_rgb8(P("up%s.png" % t))
    ia = read_index(P("down%s.exr" % t))
    ib = read_index(P("up%s.exr" % t))
    layout = json.load(open(P("layout%s.json" % t)))
    H, W = A.shape[:2]
    assert (W, H) == (1200, 1080), (W, H)
    assert ia.shape == (H, W) and ib.shape == (H, W)

    # ---- exactly 100 people, all fully inside the frame, in both poses
    ids_a = sorted(set(np.unique(ia).tolist()) - {0})
    ids_b = sorted(set(np.unique(ib).tolist()) - {0})
    print("people ids in down frame: %d, in up frame: %d" % (len(ids_a), len(ids_b)))
    assert ids_a == list(range(1, N_PEOPLE + 1)), "down frame does not hold exactly ids 1..100"
    assert ids_b == list(range(1, N_PEOPLE + 1)), "up frame does not hold exactly ids 1..100"

    both = (ia > 0) & (ib > 0) & (ia != ib)
    print("pixels owned by different people in the two poses:", int(both.sum()))
    owner = np.where(ia > 0, ia, ib)

    people = []
    worst_gap = []
    margin = OPAQUE_R + len(FEATHER) + KEEP_OFF + 2
    total_conflict = 0
    for pid in range(1, N_PEOPLE + 1):
        m_full = (ia == pid) | (ib == pid)
        ys, xs = np.nonzero(m_full)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        if x0 <= 1 or y0 <= 1 or x1 >= W - 1 or y1 >= H - 1:
            raise RuntimeError("person %d touches the frame edge" % pid)
        cy0, cy1, cx0, cx1 = max(0, y0 - margin), min(H, y1 + margin), max(0, x0 - margin), min(W, x1 + margin)
        m = m_full[cy0:cy1, cx0:cx1]
        own = owner[cy0:cy1, cx0:cx1]
        other = (own != 0) & (own != pid)
        near_other = dilate(other, KEEP_OFF)
        core = dilate(m, OPAQUE_R)
        alpha = np.zeros(m.shape, np.float32)
        for k in range(len(FEATHER), 0, -1):
            alpha[dilate(m, OPAQUE_R + k)] = FEATHER[k - 1]
        alpha[core] = 1.0
        conflict = int((core & near_other).sum())
        total_conflict += conflict
        alpha[near_other] = 0.0
        # gap to the nearest other person (px), for the report
        gap = 99
        for r in range(1, 13):
            if (dilate(m, r) & other).any():
                gap = r
                break
        near_ids = sorted(set(own[dilate(m, 6) & other].tolist()))
        worst_gap.append((gap, pid, near_ids))
        ys2, xs2 = np.nonzero(alpha > 0)
        py0, py1, px0, px1 = ys2.min(), ys2.max() + 1, xs2.min(), xs2.max() + 1
        a8 = np.rint(alpha[py0:py1, px0:px1] * 255).astype(np.uint8)
        rgb = B[cy0 + py0:cy0 + py1, cx0 + px0:cx0 + px1].copy()
        seated = (ia == pid)
        sy, sx = np.nonzero(seated)
        people.append(dict(id=pid, x=int(cx0 + px0), y=int(cy0 + py0), w=int(px1 - px0), h=int(py1 - py0), rgb=rgb, a=a8,
                           px_down=int(seated.sum()), px_up=int((ib == pid).sum()), conflict=conflict,
                           body=[int(sx.min()), int(sy.min()), int(sx.max() + 1 - sx.min()), int(sy.max() + 1 - sy.min())]))
    worst_gap.sort()
    print("gaps under %d px (gap, id, neighbours within 6 px):" % (MIN_GAP + 2), [g for g in worst_gap if g[0] < MIN_GAP + 2][:40])
    print("smallest gap: %d px" % worst_gap[0][0])
    tight = sorted({pid for g, pid, _ in worst_gap if g < MIN_GAP})
    assert not tight, "people closer than %d px to a neighbour, add them to CALM in build_stadium.py: %s" % (MIN_GAP, tight)
    print("opaque-core pixels that sit within %d px of another person: %d" % (KEEP_OFF, total_conflict))
    print("patch size: w %d..%d  h %d..%d" % (min(p["w"] for p in people), max(p["w"] for p in people),
                                              min(p["h"] for p in people), max(p["h"] for p in people)))
    print("smallest person: %d px seated" % min(p["px_down"] for p in people))

    # ---- shelf pack, tallest first
    aw = ARGS.atlas_width
    order_h = sorted(people, key=lambda p: (-p["h"], -p["w"]))
    x = y = PAD
    shelf_h = 0
    for p in order_h:
        if x + p["w"] + PAD > aw:
            x = PAD
            y += shelf_h + 2 * PAD
            shelf_h = 0
        p["ax"], p["ay"] = x, y
        x += p["w"] + 2 * PAD
        shelf_h = max(shelf_h, p["h"])
    ah_used = y + shelf_h + PAD
    ah = 1 << (ah_used - 1).bit_length()
    if ah > 1024 and ah_used <= 1024 + 0:
        ah = 1024
    ah = max(ah_used, 16) if ah_used > 1024 else ah
    atlas_rgb = np.zeros((ah, aw, 3), np.uint8)
    atlas_a = np.zeros((ah, aw), np.uint8)
    for p in people:
        # colour: the up frame for the cell plus its padding ring; alpha: the patch only
        sx0, sy0 = p["x"] - PAD, p["y"] - PAD
        sx1, sy1 = p["x"] + p["w"] + PAD, p["y"] + p["h"] + PAD
        assert sx0 >= 0 and sy0 >= 0 and sx1 <= W and sy1 <= H
        atlas_rgb[p["ay"] - PAD:p["ay"] + p["h"] + PAD, p["ax"] - PAD:p["ax"] + p["w"] + PAD] = B[sy0:sy1, sx0:sx1]
        atlas_a[p["ay"]:p["ay"] + p["h"], p["ax"]:p["ax"] + p["w"]] = p["a"]
    print("atlas %dx%d (used height %d)" % (aw, ah, ah_used))

    # ---- raise order: progressive blue noise so every count 0..100 looks evenly spread
    lay = {d["id"]: d for d in layout["people"]}
    pts = np.array([lay[i]["head"] for i in range(1, N_PEOPLE + 1)], np.float64)
    if ARGS.new_order:
        rnd = random.Random(20261231)
        start = int(np.argmin(((pts - np.array([452.0, 585.0])) ** 2).sum(1)))
        chosen = [start]
        mind = np.sqrt(((pts - pts[start]) ** 2).sum(1))
        while len(chosen) < N_PEOPLE:
            score = mind * np.array([1.0 + 0.22 * rnd.random() for _ in range(N_PEOPLE)])
            score[chosen] = -1
            nxt = int(np.argmax(score))
            chosen.append(nxt)
            mind = np.minimum(mind, np.sqrt(((pts - pts[nxt]) ** 2).sum(1)))
        order = [c + 1 for c in chosen]
        print("new raise order (paste into RAISE_ORDER to keep it):", order)
    else:
        order = list(RAISE_ORDER)
    assert sorted(order) == list(range(1, N_PEOPLE + 1)), "raise order must name every person once"
    rank = {pid: k for k, pid in enumerate(order)}
    spread = []
    for n in (5, 10, 25, 50, 100):
        q = pts[[i - 1 for i in order[:n]]]
        dd = np.sqrt(((q[:, None, :] - q[None, :, :]) ** 2).sum(2)) + np.eye(n) * 1e9
        spread.append("%d: %.0f px" % (n, dd.min()))
    print("closest pair of raised heads for the first N of the order ->", ", ".join(spread))

    meta = dict(
        version=1,
        about="Nobody Said That stadium. Draw base, then for a count N draw the atlas rect of each of the first N ids in "
              "'order' at that person's x,y (same pixel scale as the base). Patches never overlap, so draw order is free.",
        base=dict(file="stadium.webp", width=W, height=H),
        atlas=dict(file="hands.webp", width=aw, height=ah, padding=PAD),
        display=dict(width=390, height=351, scale=round(390.0 / W, 6)),
        count=N_PEOPLE,
        rows=[sum(1 for d in layout["people"] if d["row"] == r) for r in range(6)],
        anchors=dict(stage=[int(round(layout["stage"][0])), int(round(layout["stage"][1]))],
                     rimTop=[int(round(layout["rim_top"][0])), int(round(layout["rim_top"][1]))],
                     pitchBack=[int(round(layout["pitch_back"][0])), int(round(layout["pitch_back"][1]))]),
        crowdBox=[min(p["x"] for p in people), min(p["y"] for p in people),
                  max(p["x"] + p["w"] for p in people), max(p["y"] + p["h"] for p in people)],
        order=order,
        people=[],
    )
    for p in people:
        d = lay[p["id"]]
        meta["people"].append(dict(
            id=p["id"], row=d["row"], col=d["col"], side="L" if d["side"] < 0 else "R",
            x=p["x"], y=p["y"], w=p["w"], h=p["h"], atlas=[p["ax"], p["ay"], p["w"], p["h"]],
            hand=[int(round(d["tip"][0])), int(round(d["tip"][1]))],
            fist=[int(round(d["hand"][0])), int(round(d["hand"][1]))],
            head=[int(round(d["head"][0])), int(round(d["head"][1]))],
            seat=[int(round(d["seat"][0])), int(round(d["seat"][1]))],
            body=p["body"], arm="L" if d["raise_side"] < 0 else "R", rank=rank[p["id"]]))
    dst = ARGS.dst
    os.makedirs(dst, exist_ok=True)
    with open(os.path.join(dst, "crowd.json"), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(meta, fh, separators=(",", ":"))
    print("wrote", os.path.join(dst, "crowd.json"))

    write_png(P("base.png"), A)
    write_png(P("up8.png"), B)
    write_png(P("atlas_rgb.png"), atlas_rgb)
    write_png(P("atlas_a.png"), atlas_a)

    # ---- lossless self check: base + all patches must equal the up frame
    comp = A.astype(np.float32).copy()
    for p in people:
        a = (p["a"].astype(np.float32) / 255.0)[:, :, None]
        reg = comp[p["y"]:p["y"] + p["h"], p["x"]:p["x"] + p["w"]]
        reg[:] = reg * (1 - a) + p["rgb"].astype(np.float32) * a
    err = np.abs(comp - B.astype(np.float32)).max(axis=2)
    print("lossless composite vs true up frame: mean %.4f, >4: %d px, >8: %d px, >16: %d px, max %.0f" % (
        err.mean(), int((err > 4).sum()), int((err > 8).sum()), int((err > 16).sum()), err.max()))
    write_png(P("check_residual_x8.png"), np.clip(err * 8, 0, 255).astype(np.uint8))
    assert err.max() <= 8, "base + all patches does not reproduce the all-hands-up render"
    if ARGS.mix_count:
        Mx = read_rgb8(P("mix%s.png" % t))
        im = read_index(P("mix%s.exr" % t))
        first = set(order[:ARGS.mix_count])
        comp = A.astype(np.float32).copy()
        for p in people:
            if p["id"] in first:
                a = (p["a"].astype(np.float32) / 255.0)[:, :, None]
                reg = comp[p["y"]:p["y"] + p["h"], p["x"]:p["x"] + p["w"]]
                reg[:] = reg * (1 - a) + p["rgb"].astype(np.float32) * a
        errm = np.abs(comp - Mx.astype(np.float32)).max(axis=2)
        # the mix frame must really be "first N up, the rest down": compare its index pass with both poses
        want = np.where(np.isin(owner, list(first)), ib, ia)
        print("mix frame index pass differs from 'first %d up, rest down' in %d px" % (ARGS.mix_count, int((im != want).sum())))
        print("lossless composite of first %d vs true mix frame: mean %.4f, >4: %d px, >8: %d px, max %.0f" % (
            ARGS.mix_count, errm.mean(), int((errm > 4).sum()), int((errm > 8).sum()), errm.max()))
        write_png(P("mix8.png"), Mx)
        write_png(P("check_residual_mix_x8.png"), np.clip(errm * 8, 0, 255).astype(np.uint8))
        assert errm.max() <= 8, "base + first N patches does not reproduce the mixed render"
    # atlas on a checkerboard + patch rectangles drawn on the base, for eyeballing
    yy, xx = np.mgrid[0:ah, 0:aw]
    chk = (((yy // 16) + (xx // 16)) % 2 * 40 + 150).astype(np.float32)[:, :, None]
    aa = (atlas_a.astype(np.float32) / 255.0)[:, :, None]
    write_png(P("check_atlas.png"), np.clip(chk * (1 - aa) + atlas_rgb.astype(np.float32) * aa, 0, 255).astype(np.uint8))
    box = B.copy()
    for p in people:
        x0, y0, x1, y1 = p["x"], p["y"], p["x"] + p["w"] - 1, p["y"] + p["h"] - 1
        box[y0, x0:x1 + 1] = (255, 255, 255)
        box[y1, x0:x1 + 1] = (255, 255, 255)
        box[y0:y1 + 1, x0] = (255, 255, 255)
        box[y0:y1 + 1, x1] = (255, 255, 255)
    write_png(P("check_boxes.png"), box)
    print("done")


main()
