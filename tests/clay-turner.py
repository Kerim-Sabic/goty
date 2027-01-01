"""Check the installed Clay Turner or pack a scratch render with --stage."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import sys
from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.cache/quality/mesa'
STAGE = CACHE / 'clay-turner'
ART = ROOT / 'assets'
FAMILY = 'emberfall-wear'
TAG = '3-cheer'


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
        pack.pack(3, '-cheer')
    path = (STAGE if args.stage else ART / FAMILY) / (TAG+'.webp')
    source = STAGE if args.stage else CACHE / 'ember/work'
    frames = list(cells(path))
    for j, frame in enumerate(frames):
        x, y, r, b = frame.getbbox()
        assert min(x, y, 256-r, 256-b) >= 8 and 238 <= b <= 242, (j, frame.getbbox())
        if args.stage or args.require_source:
            raw = source / f'{TAG}-{j}.png'
            assert frame.tobytes() == alpha(raw, 256).tobytes(), raw
            print(sha256(raw.read_bytes()).hexdigest(), raw.name)
    print(sha256(path.read_bytes()).hexdigest(), path.name)
    idle = alpha(ART / FAMILY / '3.webp', 512).resize((256, 256))
    cuts = [delta(idle, frames[j]) for j in (0, 11)]
    seam = delta(frames[0], frames[11])
    assert 0 < min(cuts) and max(cuts + [seam]) < .01
    assert delta(idle, frames[6]) > .12
    # The outer arc is occupied in flight and clears for the inward catch.
    arc = [ImageStat.Stat(f.crop((195, 75, 232, 155))).sum[0]/255 for f in frames]
    assert [j for j, area in enumerate(arc) if area > 500] == [4, 8, 9]
    print('Idle cuts and seam', *(round(n, 5) for n in cuts+[seam]))

    looks, poses, ember = set(), set(), set()
    signature = lambda mask: sha256(mask.point(lambda p: 255 if p >= 128 else 0).tobytes()).digest()
    new = set(map(signature, frames))
    assert len(new) == 12
    for family in ('petalreach', 'cloudbreak-wear', 'sunken-wear', 'frostveil-wear', 'meridian-wear', FAMILY):
        for i in range(8):
            folder = ART / family
            looks.add(signature(alpha(folder / f'{i}.webp', 512).resize((256, 256))))
            target = family == FAMILY and i == 3
            masks = new if target else set(map(signature, cells(folder / f'{i}-cheer.webp')))
            if not target:
                assert new.isdisjoint(masks), (family, i)
            poses.update(masks)
            if family == FAMILY:
                ember.update(masks)
    print('Unique silhouettes: idle', len(looks), 'cheer', len(poses), 'Emberfall', len(ember))
    assert len(looks) == 48 and len(ember) == 96 and new.isdisjoint(looks)


if __name__ == '__main__':
    main()
