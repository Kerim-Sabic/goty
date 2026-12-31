"""Pack, validate, and generate visual review contact sheets for Witlands wardrobe WebPs.

Outputs (under assets/wardrobe/):
  - {knight,mage,rogue,barbarian}-{0,1,2,3}.webp        (512x512 RGBA transparent)
  - {knight,mage,rogue,barbarian}-{0,1,2,3}-cheer.webp  (1024x768, 4x3 256x256 RGBA)

Review contact sheets (under .cache/wardrobe/review/):
  - portraits-light.png   (#EEF3FA background)
  - portraits-dark.png    (#101A2B background)
  - portraits-160px.png   (160px split light/dark readability sheet)
  - cheers-sample.png     (frames 0, 3, 6, 9 across all 16 outfits)
"""

from __future__ import annotations

import argparse
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache/wardrobe"
PORTRAITS_RAW = CACHE / "portraits"
CHEERS_RAW = CACHE / "cheers"
REVIEW = CACHE / "review"
OUT = ROOT / "assets/wardrobe"

HEROES = ("knight", "mage", "rogue", "barbarian")
LANCZOS = Image.Resampling.LANCZOS


def _rgba(path: Path, min_edge: int = 2) -> Image.Image:
    with Image.open(path) as im:
        assert im.mode == "RGBA", (path, im.mode)
        a = im.getchannel("A")
        bbox = a.getbbox()
        assert bbox and a.getextrema() == (0, 255), (path, a.getextrema())
        margin = min(bbox[0], bbox[1], im.width - bbox[2], im.height - bbox[3])
        assert margin >= min_edge, (path, bbox, f"margin={margin}<{min_edge}")
        return im.copy()


def _save_webp(img: Image.Image, path: Path, quality: int = 94) -> Image.Image:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="WEBP", quality=quality, method=5, alpha_quality=100)
    saved = _rgba(path, min_edge=2)
    assert saved.size == img.size, (path, saved.size, img.size)
    assert ImageChops.difference(img.getchannel("A"), saved.getchannel("A")).getbbox() is None, (path, "alpha mismatch")
    return saved


def _make_grid(imgs: list[Image.Image], cols: int, cell: int, bg) -> Image.Image:
    rows = (len(imgs) + cols - 1) // cols
    canvas = Image.new("RGBA", (cols * cell, rows * cell), bg)
    for i, im in enumerate(imgs):
        resized = im if im.size == (cell, cell) else im.resize((cell, cell), LANCZOS)
        canvas.alpha_composite(resized, ((i % cols) * cell, (i // cols) * cell))
    return canvas


def _make_160_split(imgs: list[Image.Image]) -> Image.Image:
    cell = 160
    pad = 8
    cols = 4
    rows = 4
    w = cols * (cell * 2 + pad) + pad
    h = rows * (cell + pad) + pad
    canvas = Image.new("RGBA", (w, h), "#D0DCEB")
    draw = ImageDraw.Draw(canvas)
    for idx, im in enumerate(imgs):
        r, c = divmod(idx, cols)
        x0 = pad + c * (cell * 2 + pad)
        y0 = pad + r * (cell + pad)
        draw.rectangle((x0, y0, x0 + cell - 1, y0 + cell - 1), fill="#EEF3FA")
        draw.rectangle((x0 + cell, y0, x0 + cell * 2 - 1, y0 + cell - 1), fill="#101A2B")
        small = im.resize((cell, cell), LANCZOS)
        canvas.alpha_composite(small, (x0, y0))
        canvas.alpha_composite(small, (x0 + cell, y0))
    return canvas


def pack_portraits() -> list[Image.Image]:
    saved_imgs: list[Image.Image] = []
    for hero in HEROES:
        for v in range(4):
            tag = f"{hero}-{v}"
            im = _rgba(PORTRAITS_RAW / f"{tag}.png", min_edge=4)
            assert im.size == (512, 512), (tag, im.size)
            bbox = im.getchannel("A").getbbox()
            bw = bbox[2] - bbox[0]
            bh = bbox[3] - bbox[1]
            cx = (bbox[0] + bbox[2]) * 0.5
            cy = (bbox[1] + bbox[3]) * 0.5
            assert max(bw, bh) >= 400, (tag, f"too loosely framed: {bw}x{bh}")
            assert abs(cx - 256) <= 32 and abs(cy - 256) <= 32, (tag, f"off-center: ({cx:.1f},{cy:.1f})")
            out = OUT / f"{tag}.webp"
            saved = _save_webp(im, out, quality=94)
            saved_imgs.append(saved)
            print(f"PORTRAIT {tag:12s} {out.stat().st_size:7d} B  bbox={bbox}  center=({cx:.0f},{cy:.0f})")

    REVIEW.mkdir(parents=True, exist_ok=True)
    _make_grid(saved_imgs, 4, 256, "#EEF3FA").save(REVIEW / "portraits-light.png")
    _make_grid(saved_imgs, 4, 256, "#101A2B").save(REVIEW / "portraits-dark.png")
    _make_160_split(saved_imgs).save(REVIEW / "portraits-160px.png")
    return saved_imgs


def pack_cheers() -> None:
    strip_cells: list[Image.Image] = []
    for hero in HEROES:
        for v in range(4):
            tag = f"{hero}-{v}"
            frames = [_rgba(CHEERS_RAW / f"{tag}-{i}.png", min_edge=2) for i in range(12)]
            assert all(f.size == (256, 256) for f in frames), tag
            assert len({f.tobytes() for f in frames}) == 12, f"{tag}: duplicate frames!"
            atlas = Image.new("RGBA", (1024, 768), (0, 0, 0, 0))
            for i, fr in enumerate(frames):
                atlas.alpha_composite(fr, ((i % 4) * 256, (i // 4) * 256))
            out = OUT / f"{tag}-cheer.webp"
            saved = _save_webp(atlas, out, quality=88)
            # Check motion continuity across loop boundary & consecutive cells
            cells = [saved.crop(((i % 4) * 256, (i // 4) * 256, (i % 4 + 1) * 256, (i // 4 + 1) * 256)) for i in range(12)]
            deltas = []
            for i, c in enumerate(cells):
                d = ImageChops.difference(c.convert("RGBa"), cells[i - 1].convert("RGBa")).getchannel(0)
                deltas.append(sum(k * cnt for k, cnt in enumerate(d.histogram())))
            assert min(deltas) > 0, (tag, "static frame pair")
            print(f"CHEER    {tag:12s} {out.stat().st_size:7d} B  loop_delta={deltas[0]} max_delta={max(deltas[1:])}")
            for sample_i in (0, 3, 6, 9):
                strip_cells.append(cells[sample_i])

    REVIEW.mkdir(parents=True, exist_ok=True)
    # 8 cols (2 outfits per row x 4 sampled frames) -> crisp visual inspection of all 16 cheers
    _make_grid(strip_cells, 8, 128, "#D4E6F8").save(REVIEW / "cheers-sample.png")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--portraits-only", action="store_true")
    p.add_argument("--cheers-only", action="store_true")
    args = p.parse_args()

    if not args.cheers_only:
        pack_portraits()
    if not args.portraits_only:
        pack_cheers()

    exports = sorted(OUT.glob("*.webp"))
    total_b = sum(e.stat().st_size for e in exports)
    print(f"DONE: {len(exports)} wardrobe WebPs totaling {total_b:,} bytes ({total_b/(1024*1024):.2f} MB)")


if __name__ == "__main__":
    main()
