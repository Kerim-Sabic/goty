"""Lasso art: python art/lasso/build.py [--render]

  assets/lasso/sand.webp    1080 x 1350 opaque sand bed, rendered by sand.py in Blender
  assets/lasso/strand.webp  64 x 64 round piece of the rope in assets/games/rope.webp,
                            turned so the strand runs left to right, lit from above
  assets/lasso/shade.webp   64 x 64 soft shadow that sits under each piece of rope
  assets/lasso/ring.webp    the rope closed around one word tile
  assets/lasso/band.webp    the rope closed around a bundle of four tiles

The screen draws a rope by stamping strand.webp along the finger's path, and
ring.webp and band.webp are the same stamping done here, once, around a tile
and around a row. Nothing is drawn by hand or generated: the sand is a Cycles
render and every piece of rope is cut from the team's rope render.

Tile units, shared with src/Lasso.tsx: a tile is 100 x 80, tiles in a row are
7 apart, the rope is 12 thick and its outer edge lies 5 outside the tile.
"""
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
ROOT = HERE.parents[1]
ASSETS = ROOT / "assets" / "lasso"
BLENDER = os.environ.get("BLENDER") or shutil.which("blender") or r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe"
# The outer strand of the coil runs straight down past this point of rope.webp.
STRAND_AT = (43, 255)
STRAND_WIDTH = 28


def sand(render):
    page = CACHE / "sand.png"
    if render or not page.exists():
        CACHE.mkdir(exist_ok=True)
        subprocess.run([BLENDER, "-b", "--factory-startup", "-t", "4", "--python-exit-code", "1",
                        "--python", str(HERE / "sand.py"), "--", str(page), "96"], check=True)
    image = Image.open(page).convert("RGB")
    assert image.size == (1080, 1350), image.size
    image.save(ASSETS / "sand.webp", method=6, quality=86)


def strand():
    rope = Image.open(ROOT / "assets" / "games" / "rope.webp").convert("RGBA")
    half = STRAND_WIDTH // 2
    x, y = STRAND_AT
    piece = rope.crop((x - half, y - half, x + half, y + half))
    disc = Image.new("L", piece.size, 0)
    ImageDraw.Draw(disc).ellipse((0, 0, piece.width - 1, piece.height - 1), fill=255)
    inside = ImageChops.lighter(piece.getchannel("A"), ImageChops.invert(disc))
    assert inside.getextrema()[0] >= 250, ("the round cut must lie inside the rope", inside.getextrema())
    # Left edge of the coil faces the light. Turn it to the top.
    piece = piece.rotate(-90, expand=True).resize((56, 56), Image.Resampling.LANCZOS)
    mask = Image.new("L", (224, 224), 0)
    ImageDraw.Draw(mask).ellipse((2, 2, 221, 221), fill=255)
    piece.putalpha(mask.resize((56, 56), Image.Resampling.LANCZOS))
    out = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    out.alpha_composite(piece, (4, 4))
    out.save(ASSETS / "strand.webp", lossless=True, method=6, exact=True)


def shade():
    blob = Image.new("L", (256, 256), 0)
    ImageDraw.Draw(blob).ellipse((52, 52, 203, 203), fill=255)
    blob = blob.filter(ImageFilter.GaussianBlur(22)).resize((64, 64), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (64, 64), (58, 30, 6, 0))
    out.putalpha(ImageChops.multiply(blob, Image.new("L", (64, 64), 150)))
    out.save(ASSETS / "shade.webp", lossless=True, method=6, exact=True)


TILE = (100, 80)
GAP = 7
ROPE = 12
OUT = 5
MARGIN = 3  # room for the shadow below and right of the rope
PX = 2.4    # pixels per tile unit: the rope is then as sharp as the render it is cut from


def lit(angle):
    """The rope looks the same turned half round, its shading does not: keep the lit edge toward the upper left."""
    while angle >= 45:
        angle -= 180
    while angle < -135:
        angle += 180
    return angle


def closed(width, height, radius, step):
    """Points and headings (degrees, clockwise on screen) round a rounded rectangle, from the top left."""
    straight = [(radius, 0, 0, width - 2 * radius), (width, radius, 90, height - 2 * radius),
                (width - radius, height, 180, width - 2 * radius), (0, height - radius, 270, height - 2 * radius)]
    centres = [(width - radius, radius), (width - radius, height - radius), (radius, height - radius), (radius, radius)]
    path = []
    for (x, y, heading, length), (cx, cy) in zip(straight, centres):
        turn = math.radians(heading)
        for i in range(max(1, round(length / step))):
            d = i * length / max(1, round(length / step))
            path.append((x + math.cos(turn) * d, y + math.sin(turn) * d, heading))
        arc = max(2, round(radius * math.pi / 2 / step))
        for i in range(arc):
            a = math.radians(heading - 90 + 90 * i / arc)
            path.append((cx + math.cos(a) * radius, cy + math.sin(a) * radius, heading + 90 * i / arc))
    return path


def loop(name, width, height, size):
    """The rope around a width x height plate in tile units, on a canvas that reaches OUT + MARGIN past it."""
    strand_piece = Image.open(ASSETS / "strand.webp").convert("RGBA")
    shadow_piece = Image.open(ASSETS / "shade.webp").convert("RGBA")
    thick = ROPE * PX
    disc = round(thick * 64 / 56)
    reach = OUT + MARGIN
    canvas = Image.new("RGBA", (round((width + 2 * reach) * PX), round((height + 2 * reach) * PX)), (0, 0, 0, 0))
    inset = (reach - OUT + ROPE / 2) * PX
    path = closed((width + 2 * OUT - ROPE) * PX, (height + 2 * OUT - ROPE) * PX, (14 + OUT - ROPE / 2) * PX, thick * 0.3)
    under = shadow_piece.resize((round(disc * 1.25), round(disc * 1.25)), Image.Resampling.LANCZOS)
    for x, y, _ in path[::2]:
        canvas.alpha_composite(under, (round(inset + x + thick * 0.1 - under.width / 2), round(inset + y + thick * 0.3 - under.height / 2)))
    turned = {}

    def piece(heading):
        angle = round(lit(heading) / 3) * 3
        if angle not in turned:
            turned[angle] = strand_piece.rotate(-angle, Image.Resampling.BICUBIC).resize((disc, disc), Image.Resampling.LANCZOS)
        return turned[angle]

    def place(x, y):
        return round(inset + x - disc / 2), round(inset + y - disc / 2)

    for x, y, heading in path:
        canvas.alpha_composite(piece(heading), place(x, y))
    # Every piece lies on the one before it. To close the lay, the first pieces go on
    # again over the last one, and are cut away where the piece after them covers them.
    again = 10
    lap = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    for x, y, heading in path[:again]:
        lap.alpha_composite(piece(heading), place(x, y))
    cover = Image.new("L", canvas.size, 0)
    x, y, heading = path[again]
    cover.paste(piece(heading).getchannel("A"), place(x, y))
    lap.putalpha(ImageChops.subtract(lap.getchannel("A"), cover))
    canvas.alpha_composite(lap)
    assert canvas.size == size, (name, canvas.size)
    canvas.save(ASSETS / (name + ".webp"), method=6, quality=88, alpha_quality=92)


def verify():
    sizes = {"sand": (1080, 1350), "strand": (64, 64), "shade": (64, 64), "ring": RING, "band": BAND}
    total = 0
    for name, size in sizes.items():
        path = ASSETS / (name + ".webp")
        image = Image.open(path)
        assert image.size == size, (name, image.size)
        total += path.stat().st_size
        print(name, *image.size, image.mode, path.stat().st_size, "bytes")
    assert total < 400_000, total


RING = (round((TILE[0] + 2 * (OUT + MARGIN)) * PX), round((TILE[1] + 2 * (OUT + MARGIN)) * PX))
BAND = (round((4 * TILE[0] + 3 * GAP + 2 * (OUT + MARGIN)) * PX), RING[1])


if __name__ == "__main__":
    ASSETS.mkdir(parents=True, exist_ok=True)
    sand("--render" in sys.argv)
    strand()
    shade()
    loop("ring", *TILE, RING)
    loop("band", 4 * TILE[0] + 3 * GAP, TILE[1], BAND)
    verify()
