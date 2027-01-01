"""Check the installed Buoy Warden or pack a scratch render with --stage."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import sys
from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.cache/quality/mesa'
STAGE = CACHE / 'warden-salute'
ART = ROOT / 'assets'
FAMILY = 'sunken-wear'
TAG = '0-cheer'


def alpha(path, size):
    with Image.open(path) as im:
        assert im.mode == 'RGBA' and im.size == (size, size), path
        return im.getchannel('A')


def cells(path):
    with Image.open(path) as sheet:
        assert sheet.mode == 'RGBA' and sheet.size == (1024, 768), path
        mask = sheet.getchannel('A')
        for j in range(12):
            x, y = j % 4 * 256, j // 4 * 256
            yield mask.crop((x, y, x+256, y+256))


def delta(a, b):
    return ImageStat.Stat(ImageChops.difference(a, b)).mean[0] / 255


def main():
    parser = ArgumentParser()
    parser.add_argument('--stage', action='store_true')
    parser.add_argument('--require-source', action='store_true')
    args = parser.parse_args()
    if args.stage:
        sys.dont_write_bytecode = True
        sys.path.insert(0, str(ROOT / 'art'))
        from petalreach import pack
        pack.WORK = pack.OUT = STAGE
        pack.pack(0, '-cheer')
    path = (STAGE if args.stage else ART / FAMILY) / (TAG+'.webp')
    source = STAGE if args.stage else ROOT / '.cache/quality/amrudin/sunken/work'
    frames = list(cells(path))
    for j, frame in enumerate(frames):
        x, y, r, b = frame.getbbox()
        assert min(x, y, 256-r, 256-b) >= 12 and b in (240, 241), (j, frame.getbbox())
        if args.stage or args.require_source:
            raw = source / f'{TAG}-{j}.png'
            assert frame.tobytes() == alpha(raw, 256).tobytes(), raw
            print(sha256(raw.read_bytes()).hexdigest(), raw.name)
    print(sha256(path.read_bytes()).hexdigest(), path.name)
    idle = alpha(ART / FAMILY / '0.webp', 512).resize((256, 256))
    cuts = [delta(idle, frames[j]) for j in (0, 11)]
    seam = delta(frames[0], frames[11])
    assert 0 < min(cuts) and max(cuts + [seam]) < .01
    # Check the dark glove at the temple and warm raised wing in the
    # held frame, then the lowered glove in the answering bow.
    with Image.open(path) as sheet:
        def patch(j, rect, test):
            x, y = j % 4 * 256, j // 4 * 256
            l, t, r, b = rect
            colors = sheet.crop((x+l, y+t, x+r, y+b)).getcolors(5000)
            return sum(n for n, (r, g, b, a) in colors if a > 180 and test(r, g, b))

        def glove(j):
            return patch(j, (43, 75, 78, 109), lambda r, g, b: g+15 < r < 185 and b > g+10)

        assert glove(6) > 250 and glove(9) < 60
        assert patch(6, (170, 52, 194, 82), lambda r, g, b: r > g+40 and g > b+8) > 80
    print('Idle cuts and seam', *(round(n, 5) for n in cuts+[seam]))

    def signature(mask):
        return sha256(mask.point(lambda p: 255 if p >= 128 else 0).tobytes()).digest()

    new = set(map(signature, frames))
    assert len(new) == 12 and signature(idle) not in new
    count = 0
    sunken = new.copy()
    for sheet in ART.glob('*/*-cheer.webp'):
        if sheet == ART / FAMILY / path.name:
            continue
        masks = set(map(signature, cells(sheet)))
        assert new.isdisjoint(masks), sheet
        count += 12
        if sheet.parent.name == FAMILY:
            sunken.update(masks)
    assert len(sunken) == 96 and count >= 948
    print('96 Sunken Crown silhouettes, no Warden collisions with', count, 'other cells')


if __name__ == '__main__':
    main()
