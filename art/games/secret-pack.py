"""Pack a staged seal.png beside its source without replacing any file."""
import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

CACHE = Path(__file__).resolve().parents[2] / '.cache'
SIZE = 288


def pack(folder):
    folder = folder.resolve()
    if CACHE not in folder.parents:
        raise ValueError('Pass a render directory under .cache')
    with Image.open(folder / 'seal.png') as source:
        if source.mode != 'RGBA' or source.size != (512, 512):
            raise ValueError('Expected a transparent 512 px RGBA render')
        icon = source.resize((SIZE, SIZE), Image.Resampling.LANCZOS)

    # Bake one contact shadow for both midnight and ivory surfaces.
    shadow = Image.new('RGBA', icon.size, (4, 12, 37, 0))
    blur = icon.getchannel('A').filter(ImageFilter.GaussianBlur(SIZE * 0.019))
    shadow.putalpha(blur.point(lambda a: a * 0.37))
    result = Image.new('RGBA', icon.size)
    result.alpha_composite(shadow, (0, round(SIZE * 0.032)))
    result.alpha_composite(icon)
    ImageDraw.Draw(result).rectangle((0, 0, SIZE-1, SIZE-1), outline=(0, 0, 0, 0))
    with (folder / 'secret.webp').open('xb') as out:
        result.save(out, 'WEBP', lossless=True, exact=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    pack(parser.parse_args().folder)
