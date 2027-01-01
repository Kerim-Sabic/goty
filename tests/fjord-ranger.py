"""Check the installed Fjord Ranger or pack a scratch render with --stage."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import sys
from PIL import Image, ImageDraw, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.cache/quality/mesa'
STAGE = CACHE / 'fjord-ranger'
ART = ROOT / 'assets'
FAMILY = 'frostveil-wear'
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
    source = STAGE if args.stage else CACHE / 'frost/work'
    frames = list(cells(path))
    for j, frame in enumerate(frames):
        x, y, r, b = frame.getbbox()
        assert min(x, y, 256-r, 256-b) >= 11 and b == 241, (j, frame.getbbox())
        if args.stage or args.require_source:
            raw = source / f'{TAG}-{j}.png'
            assert frame.tobytes() == alpha(raw, 256).tobytes(), raw
            print(sha256(raw.read_bytes()).hexdigest(), raw.name)
    print(sha256(path.read_bytes()).hexdigest(), path.name)
    idle = alpha(ART / FAMILY / '0.webp', 512).resize((256, 256))
    cuts = [delta(idle, frames[j]) for j in (0, 11)]
    seam = delta(frames[0], frames[11])
    assert 0 < min(cuts) and max(cuts + [seam]) < .01
    # At the held pose a continuous silhouette joins chest, cloth and seal.
    # Exclude the ice base. By the towel cue on 8 they separate again.
    for j in (5, 6, 7, 8):
        band = frames[j].crop((85, 130, 256, 212)).point(lambda x: 255 if x >= 128 else 0)
        assert band.getpixel((2, 10)) == 255
        ImageDraw.floodfill(band, (2, 10), 128)
        reach = band.point(lambda x: 255 if x == 128 else 0).getbbox()[2]
        assert (reach >= 130 if j < 8 else reach < 80), (j, reach)
    print('Idle cuts and seam', *(round(n, 5) for n in cuts+[seam]))

    def signature(mask):
        return sha256(mask.point(lambda p: 255 if p >= 128 else 0).tobytes()).digest()

    new = set(map(signature, frames))
    assert len(new) == 12 and signature(idle) not in new
    count = 0
    frost = new.copy()
    for sheet in ART.glob('*/*-cheer.webp'):
        if sheet == ART / FAMILY / path.name:
            continue
        masks = set(map(signature, cells(sheet)))
        assert new.isdisjoint(masks), sheet
        count += 12
        if sheet.parent.name == FAMILY:
            frost.update(masks)
    assert len(frost) == 96 and count >= 948
    print('96 Frostveil silhouettes, no Ranger collisions with', count, 'other cells')


if __name__ == '__main__':
    main()
