"""Pack, composite typography/miniatures, verify, and emit proofs for Witlands identity.

Pure Python + Pillow (no numpy required).

Usage:
  python art/identity/pack.py compare
  python art/identity/pack.py build --variant a
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache" / "identity"
ASSETS_OUT = ROOT / "assets" / "identity"
LOG_OUT = ROOT / "design-log" / "identity"
FONT_BRICOLAGE = ROOT / "assets" / "fonts" / "Bricolage.ttf"
ADAPTIVE_BG = "#1369C4"
ADAPTIVE_SAFE_R = 1024.0 * (66.0 / 108.0) / 2.0  # 312.888... px


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_BRICOLAGE), size)


def rounded_mask(size: int, radius: int) -> Image.Image:
    scale = 4
    big = Image.new("L", (size * scale, size * scale), 0)
    d = ImageDraw.Draw(big)
    d.rounded_rectangle((0, 0, size * scale - 1, size * scale - 1), radius=radius * scale, fill=255)
    return big.resize((size, size), Image.Resampling.LANCZOS)


def circle_mask(size: int) -> Image.Image:
    scale = 4
    big = Image.new("L", (size * scale, size * scale), 0)
    d = ImageDraw.Draw(big)
    d.ellipse((0, 0, size * scale - 1, size * scale - 1), fill=255)
    return big.resize((size, size), Image.Resampling.LANCZOS)


def alpha_stats(im: Image.Image, thresh: int = 16) -> dict:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    a = rgba.getchannel("A")
    lo, hi = a.getextrema()
    px = a.load()
    min_x, min_y = w, h
    max_x, max_y = -1, -1
    cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
    max_r = 0.0
    for y in range(h):
        for x in range(w):
            if px[x, y] >= thresh:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y
                r = math.hypot(x - cx, y - cy)
                if r > max_r:
                    max_r = r
    if max_x < 0:
        raise ValueError("Image alpha is completely empty")
    return {
        "alpha_extrema": [lo, hi],
        "bbox": [min_x, min_y, max_x + 1, max_y + 1],
        "edge_margins": [min_x, min_y, w - (max_x + 1), h - (max_y + 1)],
        "max_radius": round(max_r, 2),
    }


def checkerboard(size: int, cell: int = 24) -> Image.Image:
    im = Image.new("RGBA", (size, size), (226, 232, 240, 255))
    d = ImageDraw.Draw(im)
    for y in range(0, size, cell):
        for x in range(0, size, cell):
            if ((x // cell) + (y // cell)) % 2:
                d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(195, 205, 218, 255))
    return im


def fit_adaptive_safe_zone(raw: Image.Image, target_r: float = 296.0) -> tuple[Image.Image, dict]:
    """Center and scale RGBA foreground so every pixel (alpha>=16) lies strictly inside Android 66/108."""
    src = raw.convert("RGBA")
    stats = alpha_stats(src, thresh=16)
    x0, y0, x1, y1 = stats["bbox"]
    cropped = src.crop((x0, y0, x1, y1))
    cw, ch = cropped.size

    # Find exact centered bounding circle radius after centering bbox midpoint
    ca = cropped.getchannel("A").load()
    mcx, mcy = (cw - 1) / 2.0, (ch - 1) / 2.0
    cur_r = 0.0
    for y in range(ch):
        for x in range(cw):
            if ca[x, y] >= 16:
                r = math.hypot(x - mcx, y - mcy)
                if r > cur_r:
                    cur_r = r

    # Scale smoothly only if needed to fit comfortably inside safe circle (target ~296px vs 312.89px limit)
    scale = min(1.0, target_r / cur_r) if cur_r > target_r else min(1.12, target_r / cur_r)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    px = (1024 - nw) // 2
    py = (1024 - nh) // 2
    canvas.alpha_composite(resized, (px, py))

    # Re-verify; trim tiny safety step if Lanczos overshoot pushed a pixel past 308 px
    out_stats = alpha_stats(canvas, thresh=16)
    if out_stats["max_radius"] > 306.0:
        shrink = 294.0 / out_stats["max_radius"]
        nw2 = max(1, int(round(nw * shrink)))
        nh2 = max(1, int(round(nh * shrink)))
        resized = cropped.resize((nw2, nh2), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
        canvas.alpha_composite(resized, ((1024 - nw2) // 2, (1024 - nh2) // 2))
        out_stats = alpha_stats(canvas, thresh=16)

    out_stats["applied_scale"] = round(scale, 4)
    out_stats["safe_limit_radius"] = round(ADAPTIVE_SAFE_R, 2)
    return canvas, out_stats


def place_miniature(
    base: Image.Image,
    rel_path: str,
    width: int,
    center_x: int,
    bottom_y: int,
    *,
    shadow_offset: tuple[int, int] = (4, 10),
    shadow_alpha: int = 120,
    shadow_blur: float = 9.0,
) -> None:
    src = Image.open(ROOT / rel_path).convert("RGBA")
    bbox = src.getbbox()
    if bbox:
        src = src.crop(bbox)
    ratio = width / src.width
    nh = max(1, int(round(src.height * ratio)))
    im = src.resize((width, nh), Image.Resampling.LANCZOS)
    pad = int(shadow_blur * 3 + 16)
    layer = Image.new("RGBA", (width + pad * 2, nh + pad * 2), (0, 0, 0, 0))
    # Build shadow on the already-padded canvas BEFORE blurring so edges fade cleanly to zero
    sh_mask = Image.new("L", layer.size, 0)
    sh_mask.paste(im.getchannel("A"), (pad + shadow_offset[0], pad + shadow_offset[1]))
    sh_mask = sh_mask.filter(ImageFilter.GaussianBlur(shadow_blur))
    sh_layer = Image.new("RGBA", layer.size, (6, 18, 42, 0))
    sh_layer.putalpha(sh_mask.point(lambda p: (p * shadow_alpha) // 255))
    layer.alpha_composite(sh_layer)
    layer.alpha_composite(im, (pad, pad))
    base.alpha_composite(layer, (center_x - width // 2 - pad, bottom_y - nh - pad))


def draw_text_with_shadow(
    canvas: Image.Image,
    xy: tuple[int, int],
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int, int],
    shadow: tuple[int, int, int, int] = (5, 16, 38, 175),
    offset: tuple[int, int] = (0, 4),
    blur: float = 6.0,
) -> tuple[int, int, int, int]:
    tmp = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    td = ImageDraw.Draw(tmp)
    td.text((xy[0] + offset[0], xy[1] + offset[1]), text, font=fnt, fill=shadow)
    tmp = tmp.filter(ImageFilter.GaussianBlur(blur))
    canvas.alpha_composite(tmp)
    d = ImageDraw.Draw(canvas)
    d.text(xy, text, font=fnt, fill=fill)
    return d.textbbox(xy, text, font=fnt)


def build_feature_graphic(bg_path: Path) -> tuple[Image.Image, dict]:
    """Compose Play feature.png (1024x500 RGB) from Blender hero backdrop + real miniatures + Bricolage."""
    bg = Image.open(bg_path).convert("RGBA")
    assert bg.size == (1024, 500), f"Unexpected feature-bg size: {bg.size}"

    # Subtle left-side scrim gradient for rock-solid Bricolage contrast without killing bright sky glow
    scrim = Image.new("RGBA", (1024, 500), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    for x in range(600):
        t = 1.0 - (x / 600.0)
        a = int(round(125 * (t ** 1.45)))
        sd.line([(x, 0), (x, 499)], fill=(5, 20, 46, a))
    bg.alpha_composite(scrim)

    # Actual shipped in-game Witlands Blender miniatures (zero fake app screens!)
    # Curated diorama ground framing our sculpted hero winged helmet hex cleanly —
    # clear of left typography (x=162..472) and dead-center Play overlay (512, 250).
    place_miniature(bg, "assets/realm/2.webp", 112, 498, 434, shadow_offset=(2, 6), shadow_alpha=90, shadow_blur=5)
    place_miniature(bg, "assets/wardrobe/knight-0.webp", 86, 568, 450, shadow_offset=(2, 6), shadow_alpha=110, shadow_blur=5)
    place_miniature(bg, "assets/realm/0.webp", 148, 888, 444, shadow_offset=(2, 7), shadow_alpha=105, shadow_blur=6)
    place_miniature(bg, "assets/wardrobe/mage-0.webp", 82, 780, 452, shadow_offset=(2, 6), shadow_alpha=110, shadow_blur=5)

    # Crisp Bricolage brand wordmark & tagline strictly inside Play safe zone (x in [154, 870], y in [75, 425])
    # Also stays cleanly LEFT of dead-center (512, 250) video play-button zone!
    title_f = font(74)
    sub_f = font(21)
    title_bbox = draw_text_with_shadow(
        bg,
        (164, 152),
        "Witlands",
        title_f,
        fill=(255, 255, 255, 255),
        shadow=(4, 15, 36, 195),
        offset=(0, 5),
        blur=7.0,
    )

    # Clean honey-gold sculpted bar accent under the wordmark
    bar_y = title_bbox[3] + 18
    d = ImageDraw.Draw(bg)
    d.rounded_rectangle((166, bar_y, 276, bar_y + 7), radius=4, fill=(255, 194, 26, 255))
    d.rounded_rectangle((284, bar_y + 1, 308, bar_y + 6), radius=3, fill=(28, 212, 162, 255))

    sub_bbox = draw_text_with_shadow(
        bg,
        (166, bar_y + 20),
        "Win the game. Take the land.",
        sub_f,
        fill=(235, 246, 255, 255),
        shadow=(4, 15, 36, 195),
        offset=(0, 3),
        blur=4.0,
    )

    # Strictly opaque 24-bit RGB PNG (no alpha channel allowed by Google Play)
    final = bg.convert("RGB")
    meta = {
        "title_bbox": list(title_bbox),
        "tagline_bbox": list(sub_bbox),
        "text_inside_15pct_safe": (
            title_bbox[0] >= 154
            and title_bbox[1] >= 75
            and sub_bbox[0] >= 154
            and sub_bbox[3] <= 425
            and max(title_bbox[2], sub_bbox[2]) <= 870
        ),
    }
    assert meta["text_inside_15pct_safe"], f"Feature typography left 15% safe zone: {meta}"
    return final, meta


# ---------------------------------------------------------------------------
# Proof sheets
# ---------------------------------------------------------------------------
def build_compare_sheet() -> None:
    LOG_OUT.mkdir(parents=True, exist_ok=True)
    pa = Image.open(CACHE / "proposals" / "proposal-a.png").convert("RGB")
    pb = Image.open(CACHE / "proposals" / "proposal-b.png").convert("RGB")

    sheet = Image.new("RGB", (1120, 790), (242, 246, 252))
    d = ImageDraw.Draw(sheet)
    d.text((34, 22), "Witlands Store Icon — Staging Proposals (40 px & 60 px Readability Gate)", font=font(24), fill=(16, 26, 43))

    for col, (label, sub, im) in enumerate([
        ("Proposal A — Heroic 3/4 Float", "3/4 helmet turn, sweeping plume, open hex deck", pa),
        ("Proposal B — Royal Emblem Crest", "Symmetric wide wings, tall crest, steep badge hex", pb),
    ]):
        ox = 34 + col * 542
        d.rounded_rectangle((ox, 68, ox + 510, 756), radius=18, fill=(255, 255, 255), outline=(212, 222, 236), width=2)
        d.text((ox + 22, 84), label, font=font(20), fill=(16, 26, 43))
        d.text((ox + 22, 112), sub, font=font(14), fill=(72, 88, 114))

        # Large full-bleed square
        sheet.paste(im.resize((320, 320), Image.Resampling.LANCZOS), (ox + 22, 144))

        # iOS squircle & Android circle crops
        ios_r = im.resize((128, 128), Image.Resampling.LANCZOS)
        sheet.paste(ios_r, (ox + 360, 144), rounded_mask(128, 29))
        d.text((ox + 360, 278), "iOS Squircle", font=font(12), fill=(72, 88, 114))

        and_r = im.resize((128, 128), Image.Resampling.LANCZOS)
        sheet.paste(and_r, (ox + 360, 304), circle_mask(128))
        d.text((ox + 360, 438), "Android Circle", font=font(12), fill=(72, 88, 114))

        # Light & dark strips with native 1:1 60px & 40px + 2x zoomed inspect
        for row, (bg_name, bg_col, fg_col) in enumerate([
            ("Light #EEF3FA", (238, 243, 250), (16, 26, 43)),
            ("Dark #101A2B", (16, 26, 43), (235, 244, 255)),
        ]):
            ry = 486 + row * 126
            d.rounded_rectangle((ox + 22, ry, ox + 488, ry + 110), radius=14, fill=bg_col)
            d.text((ox + 36, ry + 10), bg_name, font=font(13), fill=fg_col)

            # 60 px 1:1 native
            i60 = im.resize((60, 60), Image.Resampling.LANCZOS)
            sheet.paste(i60, (ox + 38, ry + 34), rounded_mask(60, 13))
            d.text((ox + 106, ry + 54), "60px", font=font(12), fill=fg_col)

            # 40 px 1:1 native
            i40 = im.resize((40, 40), Image.Resampling.LANCZOS)
            sheet.paste(i40, (ox + 158, ry + 44), rounded_mask(40, 9))
            d.text((ox + 206, ry + 54), "40px", font=font(12), fill=fg_col)

            # 40 px circle native
            sheet.paste(i40, (ox + 256, ry + 44), circle_mask(40))
            d.text((ox + 304, ry + 54), "40px\ncircle", font=font(11), fill=fg_col)

            # 2x magnified pixel check of 40px render
            i40_2x = i40.resize((80, 80), Image.Resampling.NEAREST)
            sheet.paste(i40_2x, (ox + 382, ry + 16), rounded_mask(80, 18))

    out = LOG_OUT / "proposals-compare.png"
    sheet.save(out, format="PNG", optimize=True)
    print(f"WROTE {out}")


def build_proof_sheets(
    app_icon: Image.Image,
    play_icon: Image.Image,
    adaptive: Image.Image,
    favicon: Image.Image,
    feature: Image.Image,
    adapt_stats: dict,
    variant: str,
) -> None:
    # 1. icon-proofs.png
    sheet = Image.new("RGB", (1120, 740), (242, 246, 252))
    d = ImageDraw.Draw(sheet)
    d.text((32, 22), f"Witlands Identity Export Proofs — Winner: Proposal {variant.upper()}", font=font(24), fill=(16, 26, 43))

    sheet.paste(app_icon.resize((256, 256), Image.Resampling.LANCZOS), (32, 72))
    d.text((32, 336), "app-icon.png (1024x1024 RGB, full bleed)", font=font(13), fill=(52, 66, 92))

    sheet.paste(play_icon.resize((200, 200), Image.Resampling.LANCZOS), (332, 100))
    d.text((332, 336), "play-icon.png (512x512 RGB)", font=font(13), fill=(52, 66, 92))

    # iOS squircle & Android adaptive circle previews
    sheet.paste(app_icon.resize((160, 160), Image.Resampling.LANCZOS), (580, 110), rounded_mask(160, 36))
    d.text((580, 282), "iOS Squircle Mask", font=font(13), fill=(52, 66, 92))

    adapt_on_blue = Image.new("RGBA", (1024, 1024), ADAPTIVE_BG)
    adapt_on_blue.alpha_composite(adaptive)
    ab_rgb = adapt_on_blue.convert("RGB")
    sheet.paste(ab_rgb.resize((160, 160), Image.Resampling.LANCZOS), (768, 110), circle_mask(160))
    d.text((768, 282), "Android Adaptive\nCircle (#1369C4)", font=font(13), fill=(52, 66, 92))

    sheet.paste(ab_rgb.resize((130, 130), Image.Resampling.LANCZOS), (956, 125), rounded_mask(130, 34))
    d.text((956, 282), "Adaptive\nRounded Sq", font=font(13), fill=(52, 66, 92))

    # Light & Dark small-size strips + favicon browser tab strip
    for row, (title, bg_col, fg_col) in enumerate([
        ("Light Surface #EEF3FA — 60px / 40px / Favicon 64, 32, 16px", (238, 243, 250), (16, 26, 43)),
        ("Dark Surface #101A2B — 60px / 40px / Favicon 64, 32, 16px", (16, 26, 43), (235, 244, 255)),
    ]):
        ry = 390 + row * 165
        d.rounded_rectangle((32, ry, 1088, ry + 142), radius=18, fill=bg_col)
        d.text((54, ry + 14), title, font=font(14), fill=fg_col)

        s60 = app_icon.resize((60, 60), Image.Resampling.LANCZOS)
        sheet.paste(s60, (54, ry + 54), rounded_mask(60, 13))
        d.text((124, ry + 74), "60px app", font=font(13), fill=fg_col)

        s40 = app_icon.resize((40, 40), Image.Resampling.LANCZOS)
        sheet.paste(s40, (226, ry + 64), rounded_mask(40, 9))
        d.text((276, ry + 74), "40px app", font=font(13), fill=fg_col)

        a40 = ab_rgb.resize((40, 40), Image.Resampling.LANCZOS)
        sheet.paste(a40, (378, ry + 64), circle_mask(40))
        d.text((428, ry + 74), "40px adaptive", font=font(13), fill=fg_col)

        sheet.paste(favicon, (582, ry + 52))
        d.text((656, ry + 74), "favicon 64px", font=font(13), fill=fg_col)

        f32 = favicon.resize((32, 32), Image.Resampling.LANCZOS)
        sheet.paste(f32, (790, ry + 68))
        d.text((832, ry + 74), "32px", font=font(13), fill=fg_col)

        f16 = favicon.resize((16, 16), Image.Resampling.LANCZOS)
        sheet.paste(f16, (900, ry + 76))
        d.text((926, ry + 74), "16px", font=font(13), fill=fg_col)

    sheet.save(LOG_OUT / "icon-proofs.png", format="PNG", optimize=True)

    # 2. adaptive-safezone.png
    az = Image.new("RGB", (1620, 620), (242, 246, 252))
    ad = ImageDraw.Draw(az)
    ad.text((28, 18), "Android Adaptive Foreground Safe-Zone Proof (1024x1024 RGBA on #1369C4)", font=font(22), fill=(16, 26, 43))

    # Left: raw alpha over checkerboard
    chk = checkerboard(1024, cell=40)
    chk.alpha_composite(adaptive)
    az.paste(chk.convert("RGB").resize((480, 480), Image.Resampling.LANCZOS), (28, 70))
    ad.text((28, 562), "Raw alpha over checkerboard", font=font(14), fill=(52, 66, 92))

    # Center: composited cleanly over #1369C4
    az.paste(ab_rgb.resize((480, 480), Image.Resampling.LANCZOS), (570, 70))
    ad.text((570, 562), "Composited on #1369C4 (no clipping)", font=font(14), fill=(52, 66, 92))

    # Right: exact 66/108 safe zone circle + 72/108 viewport + measured max_r ring
    overlay = adapt_on_blue.copy()
    od = ImageDraw.Draw(overlay)
    c = 511.5
    safe_r = ADAPTIVE_SAFE_R  # 312.89 px
    view_r = 1024.0 * (72.0 / 108.0) / 2.0  # 341.33 px
    meas_r = adapt_stats["max_radius"]
    od.ellipse((c - view_r, c - view_r, c + view_r, c + view_r), outline=(255, 194, 26, 255), width=6)
    od.ellipse((c - safe_r, c - safe_r, c + safe_r, c + safe_r), outline=(34, 232, 166, 255), width=7)
    od.ellipse((c - meas_r, c - meas_r, c + meas_r, c + meas_r), outline=(255, 91, 74, 255), width=4)
    bx0, by0, bx1, by1 = adapt_stats["bbox"]
    od.rectangle((bx0, by0, bx1, by1), outline=(255, 255, 255, 210), width=3)
    az.paste(overlay.convert("RGB").resize((480, 480), Image.Resampling.LANCZOS), (1112, 70))
    ad.text(
        (1112, 562),
        f"Green=66dp ({safe_r:.1f}px) | Gold=72dp | Red=max_r ({meas_r:.1f}px)",
        font=font(13),
        fill=(52, 66, 92),
    )
    az.save(LOG_OUT / "adaptive-safezone.png", format="PNG", optimize=True)

    # 3. feature-proof.png
    fp = Image.new("RGB", (1080, 1110), (242, 246, 252))
    fd = ImageDraw.Draw(fp)
    fd.text((28, 16), "Google Play Feature Graphic Proof (1024x500 RGB, zero alpha, no fake app UI)", font=font(20), fill=(16, 26, 43))
    fp.paste(feature, (28, 56))
    fd.text((28, 566), "Clean export: assets/identity/feature.png", font=font(13), fill=(52, 66, 92))

    guides = feature.copy().convert("RGBA")
    gd = ImageDraw.Draw(guides)
    # 15% outer bleed guide
    gd.rectangle((154, 75, 870, 425), outline=(34, 232, 166, 255), width=3)
    # Dead-center Play trailer button clearance (~84px diameter)
    gd.ellipse((512 - 44, 250 - 44, 512 + 44, 250 + 44), outline=(255, 194, 26, 255), width=4, fill=(255, 194, 26, 55))
    gd.text((472, 184), "Play overlay", font=font(12), fill=(255, 224, 128, 255))
    gd.text((160, 52), "Central 70% Safe Zone (15% bleed margins)", font=font(13), fill=(116, 248, 204, 255))
    fp.paste(guides.convert("RGB"), (28, 594))
    fp.save(LOG_OUT / "feature-proof.png", format="PNG", optimize=True)


def run_build(variant: str) -> None:
    ASSETS_OUT.mkdir(parents=True, exist_ok=True)
    LOG_OUT.mkdir(parents=True, exist_ok=True)

    # 1. app-icon.png (1024x1024 opaque RGB, full bleed, no pre-rounded corners)
    app_icon = Image.open(CACHE / "final" / "icon-opaque.png").convert("RGB")
    assert app_icon.size == (1024, 1024), app_icon.size
    app_icon_path = ASSETS_OUT / "app-icon.png"
    app_icon.save(app_icon_path, format="PNG", optimize=True)

    # Check corners are full-bleed dark cyan/blue sky (no white/black pre-rounded frame cutout)
    corners = [app_icon.getpixel((x, y)) for x, y in ((0, 0), (1023, 0), (0, 1023), (1023, 1023))]
    for r, g, b in corners:
        assert (r + g + b) < 320 and b >= r, f"Corner unexpected (possible pre-rounded frame): {(r, g, b)}"
    avg_b = sum(c[2] for c in corners) / 4.0
    assert max(abs(c[2] - avg_b) for c in corners) <= 28, f"Corners mismatched: {corners}"

    # 2. play-icon.png (512x512 opaque RGB <= 1 MB)
    play_icon = app_icon.resize((512, 512), Image.Resampling.LANCZOS).convert("RGB")
    play_icon_path = ASSETS_OUT / "play-icon.png"
    play_icon.save(play_icon_path, format="PNG", optimize=True)
    assert play_icon_path.stat().st_size <= 1_048_576, play_icon_path.stat().st_size

    # 3. adaptive.png (1024x1024 transparent RGBA strictly inside 66/108 safe zone)
    adapt_raw = Image.open(CACHE / "final" / "adaptive-raw.png").convert("RGBA")
    adaptive, adapt_stats = fit_adaptive_safe_zone(adapt_raw, target_r=296.0)
    adapt_path = ASSETS_OUT / "adaptive.png"
    adaptive.save(adapt_path, format="PNG", optimize=True)
    assert adaptive.mode == "RGBA" and adaptive.size == (1024, 1024)
    assert adapt_stats["alpha_extrema"] == [0, 255], adapt_stats
    assert min(adapt_stats["edge_margins"]) >= 180, adapt_stats
    assert adapt_stats["max_radius"] <= 310.0, f"Adaptive exceeds 66/108 safe zone: {adapt_stats}"

    # 4. favicon.png (64x64 opaque RGB crisp silhouette)
    fav_src = Image.open(CACHE / "final" / "favicon-raw.png").convert("RGB")
    favicon = fav_src.resize((64, 64), Image.Resampling.LANCZOS)
    favicon = ImageEnhance.Sharpness(favicon).enhance(1.14).convert("RGB")
    fav_path = ASSETS_OUT / "favicon.png"
    favicon.save(fav_path, format="PNG", optimize=True)
    assert favicon.size == (64, 64) and favicon.mode == "RGB"

    # 5. feature.png (1024x500 opaque RGB <= 15 MB)
    feature, feat_meta = build_feature_graphic(CACHE / "final" / "feature-bg.png")
    feat_path = ASSETS_OUT / "feature.png"
    feature.save(feat_path, format="PNG", optimize=True)
    assert feature.size == (1024, 500) and feature.mode == "RGB"
    assert feat_path.stat().st_size <= 15_728_640

    build_proof_sheets(app_icon, play_icon, adaptive, favicon, feature, adapt_stats, variant)

    report = {
        "variant": variant,
        "adaptive_bg": ADAPTIVE_BG,
        "files": {
            "app-icon.png": {
                "size": list(app_icon.size),
                "mode": app_icon.mode,
                "bytes": app_icon_path.stat().st_size,
                "corners_rgb": [list(c) for c in corners],
            },
            "play-icon.png": {
                "size": list(play_icon.size),
                "mode": play_icon.mode,
                "bytes": play_icon_path.stat().st_size,
            },
            "adaptive.png": {
                "size": list(adaptive.size),
                "mode": adaptive.mode,
                "bytes": adapt_path.stat().st_size,
                **adapt_stats,
            },
            "favicon.png": {
                "size": list(favicon.size),
                "mode": favicon.mode,
                "bytes": fav_path.stat().st_size,
            },
            "feature.png": {
                "size": list(feature.size),
                "mode": feature.mode,
                "bytes": feat_path.stat().st_size,
                **feat_meta,
            },
        },
    }
    ver_path = LOG_OUT / "verification.json"
    ver_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    print("ALL IDENTITY CHECKS PASSED.")


def main() -> None:
    args = sys.argv[1:]
    if not args:
        raise SystemExit(__doc__)
    cmd = args[0]
    if cmd == "compare":
        build_compare_sheet()
    elif cmd == "build":
        variant = "a"
        if "--variant" in args:
            variant = args[args.index("--variant") + 1].lower()
        run_build(variant)
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
