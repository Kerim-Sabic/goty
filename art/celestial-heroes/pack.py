"""Pure Pillow 13 packer, validator & proof-sheet builder for assets/divine/ (12 WebPs).

Deliverables under assets/divine/:
  - {knight,mage,rogue,barbarian}.webp        (512x512 RGBA transparent portraits)
  - {knight,mage,rogue,barbarian}-loop.webp   (1280x1280 RGBA = 4x4 of 320x320, 16-frame seamless idle)
  - {bravo,oops,wow,respect}.webp             (768x576 RGBA = 4x3 of 192x192, 12-frame @ 12 fps emotes)

Proof contact sheets under .cache/celestial-heroes/review/:
  - portraits-light.png
  - portraits-dark.png
  - celestial-64px.png
  - loops-strip.png
  - emotes-sheet.png
  - emotes-64px.png
"""

from __future__ import annotations

import argparse
from pathlib import Path
from statistics import median
from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache/celestial-heroes"
PORTRAITS_RAW = CACHE / "portraits"
LOOPS_RAW = CACHE / "loops"
EMOTES_RAW = CACHE / "emotes"
REVIEW = CACHE / "review"
OUT = ROOT / "assets/divine"

HEROES = ("knight", "mage", "rogue", "barbarian")
EMOTES = ("bravo", "oops", "wow", "respect")
LANCZOS = Image.Resampling.LANCZOS
NEAREST = Image.Resampling.NEAREST
LIGHT = "#EEF3FA"
DARK = "#101A2B"


def _load_rgba(path: Path, min_edge: int = 2) -> Image.Image:
    with Image.open(path) as im:
        assert im.mode == "RGBA", (path, im.mode)
        a = im.getchannel("A")
        bbox = a.getbbox()
        assert bbox and a.getextrema()[0] == 0 and a.getextrema()[1] >= 250, (path, a.getextrema())
        margin = min(bbox[0], bbox[1], im.width - bbox[2], im.height - bbox[3])
        assert margin >= min_edge, (path, bbox, f"margin={margin}<{min_edge}")
        return im.copy()


def _save_webp(img: Image.Image, path: Path, quality: int) -> Image.Image:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="WEBP", quality=quality, method=5, alpha_quality=100)
    saved = _load_rgba(path, min_edge=2)
    assert saved.size == img.size, (path, saved.size, img.size)
    assert ImageChops.difference(img.getchannel("A"), saved.getchannel("A")).getbbox() is None, (path, "alpha mismatch")
    return saved


def _frame_deltas(cells: list[Image.Image]) -> tuple[list[int], float]:
    deltas: list[int] = []
    for i, c in enumerate(cells):
        prev = cells[i - 1]
        d = ImageChops.difference(c.convert("RGBa"), prev.convert("RGBa")).convert("RGB")
        # Sum across R,G,B histograms for full-color delta sensitivity
        tot = 0
        hist = d.histogram()
        for ch in range(3):
            for k in range(256):
                tot += k * hist[ch * 256 + k]
        deltas.append(tot)
    med = median(deltas[1:]) if len(deltas) > 1 else deltas[0]
    seam_ratio = deltas[0] / max(1, med)
    return deltas, seam_ratio


def pack_portraits() -> list[Image.Image]:
    imgs: list[Image.Image] = []
    for hero in HEROES:
        im = _load_rgba(PORTRAITS_RAW / f"{hero}.png", min_edge=4)
        assert im.size == (512, 512), (hero, im.size)
        bbox = im.getchannel("A").getbbox()
        bw, bh = bbox[2] - bbox[0], bbox[3] - bbox[1]
        cx, cy = (bbox[0] + bbox[2]) * 0.5, (bbox[1] + bbox[3]) * 0.5
        assert max(bw, bh) >= 380, (hero, f"too small: {bw}x{bh}")
        assert abs(cx - 256) <= 36 and abs(cy - 256) <= 36, (hero, f"off-center: ({cx:.1f},{cy:.1f})")
        out = OUT / f"{hero}.webp"
        saved = _save_webp(im, out, quality=94)
        imgs.append(saved)
        print(f"PORTRAIT {hero:10s} {out.stat().st_size:7d} B  bbox={bbox}  center=({cx:.0f},{cy:.0f})")

    REVIEW.mkdir(parents=True, exist_ok=True)
    for tag, bg in (("portraits-light.png", LIGHT), ("portraits-dark.png", DARK)):
        c = Image.new("RGBA", (1024, 1024), bg)
        for i, im in enumerate(imgs):
            c.alpha_composite(im, ((i % 2) * 512, (i // 2) * 512))
        c.save(REVIEW / tag)

    # 64px exact + 2x nearest zoomed split light/dark sheet
    s64 = Image.new("RGBA", (4 * (64 * 2 + 12) + 12, 64 + 128 + 36), "#C8D6E8")
    d = ImageDraw.Draw(s64)
    for i, im in enumerate(imgs):
        x0 = 12 + i * (128 + 12)
        small = im.resize((64, 64), LANCZOS)
        big = small.resize((128, 128), NEAREST)
        d.rectangle((x0, 12, x0 + 63, 75), fill=LIGHT)
        d.rectangle((x0 + 64, 12, x0 + 127, 75), fill=DARK)
        s64.alpha_composite(small, (x0, 12))
        s64.alpha_composite(small, (x0 + 64, 12))
        d.rectangle((x0, 92, x0 + 127, 219), fill=LIGHT if i % 2 == 0 else DARK)
        # Split zoomed bottom half so each hero shows both backgrounds at 2x
        d.rectangle((x0, 92, x0 + 63, 219), fill=LIGHT)
        d.rectangle((x0 + 64, 92, x0 + 127, 219), fill=DARK)
        s64.alpha_composite(big, (x0, 92))
    s64.save(REVIEW / "celestial-64px.png")
    return imgs


def pack_loops() -> None:
    strip_rows = []
    sample_idx = (0, 4, 8, 12, 15)
    for hero in HEROES:
        frames = [_load_rgba(LOOPS_RAW / f"{hero}-{f:02d}.png", min_edge=2) for f in range(16)]
        assert all(f.size == (320, 320) for f in frames), hero
        assert len({f.tobytes() for f in frames}) == 16, f"{hero}: duplicate loop frames!"
        atlas = Image.new("RGBA", (1280, 1280), (0, 0, 0, 0))
        for f, fr in enumerate(frames):
            atlas.alpha_composite(fr, ((f % 4) * 320, (f // 4) * 320))
        out = OUT / f"{hero}-loop.webp"
        saved = _save_webp(atlas, out, quality=88)
        cells = [saved.crop(((f % 4) * 320, (f // 4) * 320, (f % 4 + 1) * 320, (f // 4 + 1) * 320)) for f in range(16)]
        deltas, seam = _frame_deltas(cells)
        assert min(deltas) > 0, (hero, "static loop pair")
        flag = " [WARN: SEAM>2.2]" if seam > 2.2 else ""
        print(f"LOOP     {hero:10s} {out.stat().st_size:7d} B  loop_delta={deltas[0]:,} med={int(median(deltas[1:])):,} seam={seam:.2f}{flag}")
        strip_rows.append([cells[i] for i in sample_idx])

    REVIEW.mkdir(parents=True, exist_ok=True)
    cell = 160
    sheet = Image.new("RGBA", (len(sample_idx) * cell, len(HEROES) * cell * 2), "#C8D6E8")
    draw = ImageDraw.Draw(sheet)
    for r, row in enumerate(strip_rows):
        for c, im in enumerate(row):
            sm = im.resize((cell, cell), LANCZOS)
            y_l = r * cell * 2
            y_d = y_l + cell
            draw.rectangle((c * cell, y_l, (c + 1) * cell - 1, y_l + cell - 1), fill=LIGHT)
            draw.rectangle((c * cell, y_d, (c + 1) * cell - 1, y_d + cell - 1), fill=DARK)
            sheet.alpha_composite(sm, (c * cell, y_l))
            sheet.alpha_composite(sm, (c * cell, y_d))
    sheet.save(REVIEW / "loops-strip.png")


def pack_emotes() -> None:
    sample_idx = (0, 3, 6, 9)
    rows = []
    for em in EMOTES:
        frames = [_load_rgba(EMOTES_RAW / f"{em}-{f:02d}.png", min_edge=2) for f in range(12)]
        assert all(f.size == (192, 192) for f in frames), em
        assert len({f.tobytes() for f in frames}) == 12, f"{em}: duplicate emote frames!"
        atlas = Image.new("RGBA", (768, 576), (0, 0, 0, 0))
        for f, fr in enumerate(frames):
            atlas.alpha_composite(fr, ((f % 4) * 192, (f // 4) * 192))
        out = OUT / f"{em}.webp"
        saved = _save_webp(atlas, out, quality=90)
        cells = [saved.crop(((f % 4) * 192, (f // 4) * 192, (f % 4 + 1) * 192, (f // 4 + 1) * 192)) for f in range(12)]
        deltas, seam = _frame_deltas(cells)
        assert min(deltas) > 0, (em, "static emote pair")
        flag = " [WARN: SEAM>2.2]" if seam > 2.2 else ""
        print(f"EMOTE    {em:10s} {out.stat().st_size:7d} B  loop_delta={deltas[0]:,} med={int(median(deltas[1:])):,} seam={seam:.2f}{flag}")
        rows.append([cells[i] for i in sample_idx])

    REVIEW.mkdir(parents=True, exist_ok=True)
    # Full 192px light/dark sheet
    sh = Image.new("RGBA", (len(sample_idx) * 192 * 2 + 16, len(EMOTES) * 192), "#C8D6E8")
    dr = ImageDraw.Draw(sh)
    for r, row in enumerate(rows):
        for c, im in enumerate(row):
            x_l = c * 192
            x_d = len(sample_idx) * 192 + 16 + c * 192
            dr.rectangle((x_l, r * 192, x_l + 191, (r + 1) * 192 - 1), fill=LIGHT)
            dr.rectangle((x_d, r * 192, x_d + 191, (r + 1) * 192 - 1), fill=DARK)
            sh.alpha_composite(im, (x_l, r * 192))
            sh.alpha_composite(im, (x_d, r * 192))
    sh.save(REVIEW / "emotes-sheet.png")

    # 64px exact + 2x zoomed sheet on light & dark
    e64 = Image.new("RGBA", (len(sample_idx) * 136 + 12, len(EMOTES) * (64 + 128 + 20) + 12), "#C8D6E8")
    dr64 = ImageDraw.Draw(e64)
    for r, row in enumerate(rows):
        y0 = 12 + r * (64 + 128 + 20)
        for c, im in enumerate(row):
            x0 = 12 + c * 136
            sm = im.resize((64, 64), LANCZOS)
            bg2 = sm.resize((128, 128), NEAREST)
            dr64.rectangle((x0, y0, x0 + 63, y0 + 63), fill=LIGHT)
            dr64.rectangle((x0 + 64, y0, x0 + 127, y0 + 63), fill=DARK)
            e64.alpha_composite(sm, (x0, y0))
            e64.alpha_composite(sm, (x0 + 64, y0))
            dr64.rectangle((x0, y0 + 68, x0 + 63, y0 + 195), fill=LIGHT)
            dr64.rectangle((x0 + 64, y0 + 68, x0 + 127, y0 + 195), fill=DARK)
            e64.alpha_composite(bg2, (x0, y0 + 68))
    e64.save(REVIEW / "emotes-64px.png")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--portraits-only", action="store_true")
    p.add_argument("--loops-only", action="store_true")
    p.add_argument("--emotes-only", action="store_true")
    args = p.parse_args()
    any_f = args.portraits_only or args.loops_only or args.emotes_only
    if args.portraits_only or not any_f:
        pack_portraits()
    if args.loops_only or not any_f:
        pack_loops()
    if args.emotes_only or not any_f:
        pack_emotes()
    exports = sorted(OUT.glob("*.webp"))
    tot = sum(e.stat().st_size for e in exports)
    print(f"DONE: {len(exports)} divine WebPs totaling {tot:,} bytes ({tot / (1024 * 1024):.2f} MB)")


if __name__ == "__main__":
    main()
