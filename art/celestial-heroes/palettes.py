"""Surgical Pillow 13 celestial swatch remapper for KayKit Adventurers 8x4 textures.

Leaves skin (0,0), hair/brows (1,0), eyes/black (2,0), and Mage hand skin (7,2)
untouched while repainting armor, robes, hoods, capes, leather, fur, boots, and
weapons into four ultra-legendary celestial themes:
  - knight    = Radiant Ivory (porcelain-ivory plate, sovereign gold, lapis-slate)
  - mage      = Ultramarine   (deep cobalt-ultramarine, star-gold, cyan starlight)
  - rogue     = Aurora        (nocturnal indigo-teal, emerald-cyan aurora, prism violet)
  - barbarian = Rose Sun      (rose-crimson war-cloth, rose-gold, incandescent amber)
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
TEX_SRC = (
    ROOT
    / ".cache/models/KayKit-Character-Pack-Adventures-1.0-main"
    / "addons/kaykit_character_pack_adventures/Textures"
)
TEX_OUT = ROOT / ".cache/celestial-heroes/textures"


def _hex(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _lerp_rgb(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return (
        int(round(a[0] + (b[0] - a[0]) * t)),
        int(round(a[1] + (b[1] - a[1]) * t)),
        int(round(a[2] + (b[2] - a[2]) * t)),
    )


def paint_cell(
    img: Image.Image,
    col: int,
    row: int,
    top_hex: str,
    bot_hex: str,
    stripe_hex: str | None = None,
) -> None:
    """Fill one 8x4 swatch cell with a vertical gradient and optional glossy highlight stripe."""
    cw = img.width // 8
    ch = img.height // 4
    x0, y0 = col * cw, row * ch
    x1, y1 = x0 + cw, y0 + ch
    top = _hex(top_hex)
    bot = _hex(bot_hex)
    px = img.load()
    for y in range(y0, y1):
        t = (y - y0) / max(1, (ch - 1))
        c = _lerp_rgb(top, bot, t)
        for x in range(x0, x1):
            px[x, y] = c
    if stripe_hex:
        st = _hex(stripe_hex)
        sx0 = x0 + int(cw * 0.82)
        sx1 = x0 + int(cw * 0.96)
        sy0 = y0 + int(ch * 0.12)
        sy1 = y0 + int(ch * 0.88)
        for y in range(sy0, sy1):
            t = (y - sy0) / max(1, (sy1 - sy0))
            c = _lerp_rgb(st, _lerp_rgb(top, bot, t), 0.30)
            for x in range(sx0, sx1):
                px[x, y] = c


def _apply_map(
    base_name: str,
    cells: dict[tuple[int, int], tuple[str, str, str | None]],
    out_name: str,
) -> Path:
    im = Image.open(TEX_SRC / base_name).convert("RGB")
    for (col, row), (top, bot, stripe) in cells.items():
        paint_cell(im, col, row, top, bot, stripe)
    TEX_OUT.mkdir(parents=True, exist_ok=True)
    out = TEX_OUT / out_name
    im.save(out, format="PNG")
    return out


# Never touch skin (0,0), hair (1,0), eyes (2,0), or Mage hands (7,2).
CELESTIAL_MAPS: dict[str, tuple[str, dict[tuple[int, int], tuple[str, str, str | None]]]] = {
    "knight": (
        "knight_texture.png",
        {
            # Radiant Ivory: porcelain-ivory plate, sovereign gold trim, royal lapis-slate undersuit/cape
            (3, 0): ("#FFF9F0", "#CFC0AE", "#FFFFFF"),
            (7, 0): ("#FFD44C", "#C48400", "#FFF6C2"),
            (4, 0): ("#2852C8", "#122364", "#72A2FF"),
            (7, 1): ("#2852C8", "#122364", "#72A2FF"),
            (6, 0): ("#9C6C3C", "#5A391C", "#D4A066"),
            (0, 1): ("#2852C8", "#122364", "#72A2FF"),
            (1, 1): ("#FFD44C", "#C48400", "#FFF6C2"),
            (2, 1): ("#FFF7E8", "#BFCBE6", "#FFFFFF"),
            (3, 1): ("#FFF7E8", "#BFCBE6", "#FFFFFF"),
            (5, 1): ("#FFD44C", "#C48400", "#FFF6C2"),
            (6, 1): ("#FFD44C", "#C48400", "#FFF6C2"),
            (2, 2): ("#FFD44C", "#C48400", "#FFF6C2"),
        },
    ),
    "mage": (
        "mage_texture.png",
        {
            # Ultramarine: deep cobalt-ultramarine robe & hat, star-gold trim, cyan starlight orb
            (0, 1): ("#224AE0", "#0C1B68", "#6BA4FF"),
            (1, 1): ("#224AE0", "#0C1B68", "#6BA4FF"),
            (2, 1): ("#1266E8", "#082470", "#64D6FF"),
            (3, 0): ("#FFD652", "#B87A00", "#FFF6B8"),
            (4, 0): ("#FFD652", "#B87A00", "#FFF6B8"),
            (5, 0): ("#283E7A", "#121E42", "#6282CC"),
            (7, 1): ("#101948", "#070B26", "#2B3C82"),
            (3, 2): ("#283E7A", "#121E42", "#6282CC"),
            (2, 2): ("#56E8FF", "#1886E8", "#E0FCFF"),
            (5, 1): ("#384A84", "#18224A", "#7892DE"),
            (3, 1): ("#FFD652", "#B87A00", "#FFF6B8"),
            (1, 2): ("#F4F0FF", "#B8BCE0", "#FFFFFF"),
            (6, 2): ("#56E8FF", "#1886E8", "#E0FCFF"),
        },
    ),
    "rogue": (
        "rogue_texture.png",
        {
            # Aurora: nocturnal indigo-teal, aurora mint-cyan trim, electric prism-violet accents, moon-silver blades
            (0, 1): ("#1C3B5C", "#0C1930", "#38E8C8"),
            (1, 1): ("#1C3B5C", "#0C1930", "#38E8C8"),
            (5, 2): ("#32F0C0", "#14849C", "#B8FFEE"),
            (5, 0): ("#8C5CFF", "#42209E", "#D8C6FF"),
            (6, 0): ("#8C5CFF", "#42209E", "#D8C6FF"),
            (3, 0): ("#D8F6FF", "#5EAAD8", "#FFFFFF"),
            (7, 1): ("#12223C", "#081122", "#355C8C"),
            (3, 2): ("#12223C", "#081122", "#355C8C"),
            (2, 1): ("#D8F6FF", "#5EAAD8", "#FFFFFF"),
            (3, 1): ("#D8F6FF", "#5EAAD8", "#FFFFFF"),
            (6, 1): ("#203456", "#101A32", "#4B76A8"),
            (5, 1): ("#32F0C0", "#14849C", "#B8FFEE"),
            (0, 2): ("#32F0C0", "#14849C", "#B8FFEE"),
            (6, 2): ("#8C5CFF", "#42209E", "#D8C6FF"),
        },
    ),
    "barbarian": (
        "barbarian_texture.png",
        {
            # Rose Sun: regal rose-crimson cloth, peach-ivory fur, rose-gold metal, incandescent rose-amber blade
            (0, 1): ("#F2547C", "#8F163E", "#FFA8BD"),
            (1, 1): ("#B82254", "#5A0E2A", "#F0709A"),
            (2, 1): ("#FFF1E6", "#D4B4A2", "#FFFFFF"),
            (7, 0): ("#F2547C", "#8F163E", "#FFA8BD"),
            (6, 0): ("#7D343E", "#3E161E", "#B85C68"),
            (7, 2): ("#FFF1E6", "#D4B4A2", "#FFFFFF"),
            (3, 0): ("#FFB49A", "#C46A46", "#FFE8D4"),
            (7, 1): ("#3E1A36", "#1C0B1A", "#703462"),
            (3, 2): ("#7D343E", "#3E161E", "#B85C68"),
            (2, 2): ("#FFCA6A", "#D9465E", "#FFF4B8"),
            (3, 1): ("#FFB49A", "#C46A46", "#FFE8D4"),
            (5, 1): ("#7D343E", "#3E161E", "#B85C68"),
            (4, 1): ("#E03E68", "#881436", "#FF9AB2"),
            (6, 1): ("#FFB49A", "#C46A46", "#FFE8D4"),
            (0, 2): ("#FFCA6A", "#D9465E", "#FFF4B8"),
        },
    ),
}


def generate_all() -> dict[str, Path]:
    paths: dict[str, Path] = {}
    for hero, (base_png, cells) in CELESTIAL_MAPS.items():
        paths[hero] = _apply_map(base_png, cells, f"{hero}-celestial.png")
    return paths


if __name__ == "__main__":
    out = generate_all()
    for hero, p in out.items():
        print(f"TEX {hero:10s} -> {p} ({p.stat().st_size:,} B)")
    print(f"Generated {len(out)} celestial palette textures in {TEX_OUT}")
