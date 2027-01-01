"""Check the shipped Nobody hand-off and optionally a fresh packed render."""
import argparse
from hashlib import sha256
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / 'assets/games/secret.webp'
APPROVED = '88af887e69edfec942a20d08a81407b2d694365f0aeb7d21e2658503f58ca4f3'


def check(path):
    with Image.open(path) as src:
        assert (src.format, src.mode, src.size) == ('WEBP', 'RGBA', (288, 288))
        icon = src.copy()
    alpha = icon.getchannel('A')
    bounds = alpha.getbbox()
    assert bounds and all(abs(a-b) <= 1 for a, b in zip(bounds, (5, 42, 284, 263))), bounds
    assert 36000 <= sum(alpha.histogram()[128:]) <= 36800

    # Sample only the interior of the wax so the ivory folds cannot count as gold.
    for size in (50, 144):
        small = icon.resize((size, size), Image.Resampling.LANCZOS)
        wax = hand = 0
        for y in range(size):
            for x in range(size):
                if (x/size-0.48)**2 + (y/size-0.535)**2 >= 0.145**2:
                    continue
                r, g, b, a = small.getpixel((x, y))
                if a > 200 and r > 135 and r > 1.65*g and r > 1.5*b:
                    wax += 1
                if a > 200 and r > 143 and 94 < g < r and b < 112 and g > 1.5*b:
                    hand += 1
        print(f'{path.name} {size}px: {wax} coral, {hand} gold')
        assert wax >= 0.035 * size**2 and hand >= 0.016 * size**2
    return icon


def compare(reference, rebuilt):
    delta = ImageChops.difference(reference.getchannel('A'), rebuilt.getchannel('A'))
    assert delta.getextrema()[1] <= 3, delta.getextrema()
    for color in ('#071830', '#FEF7E7'):
        base = Image.new('RGBA', reference.size, color)
        a, b = [Image.alpha_composite(base, icon).convert('RGB') for icon in (reference, rebuilt)]
        for size in (288, 144, 50):
            pair = [im.resize((size, size), Image.Resampling.LANCZOS) for im in (a, b)]
            diff = ImageChops.difference(*pair)
            # Also check the stamp separately to catch a shifted or missing palm.
            stamp = diff.crop(tuple(round(size*v) for v in (0.32, 0.38, 0.65, 0.71)))
            error = max(ImageStat.Stat(diff).mean + ImageStat.Stat(stamp).mean)
            print(f'{color} {size}px: maximum channel mean error {error:.4f}')
            assert error <= 1.0, error


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compare', type=Path, help='Rebuilt secret.webp')
    args = parser.parse_args()
    reference = check(RELEASE)
    assert sha256(RELEASE.read_bytes()).hexdigest() == APPROVED
    if args.compare:
        compare(reference, check(args.compare))
