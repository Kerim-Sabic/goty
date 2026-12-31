"""Asset-only regression for the six stills. No Blender session or local cache needed."""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/lantern-fair'
NAVY = '#10213A'


def frame(im, size):
    tile = Image.new('RGB', size, NAVY)
    stamp = im.copy()
    stamp.thumbnail(size, Image.Resampling.LANCZOS)
    tile.paste(stamp, ((size[0]-stamp.width)//2, (size[1]-stamp.height)//2), stamp)
    return np.asarray(tile, dtype=np.int16)


def main():
    paths = [OUT / f'{i}.webp' for i in range(6)]
    assert set(OUT.glob('*.webp')) == set(paths)
    total = sum(p.stat().st_size for p in paths)
    assert total < 1_600_000, total
    images, extents, margins = [], [], []
    for p in paths:
        with Image.open(p) as im:
            assert im.format == 'WEBP' and im.mode == 'RGBA' and not im.is_animated, p
            assert im.size == (1024, 576), p
            a = im.getchannel('A')
            x, y, right, bottom = a.getbbox()
            mx, my = min(x, 1024-right), min(y, 576-bottom)
            assert mx >= 41 and my >= 24, (p, mx, my)
            margins.append((mx, my))
            # Threshold past bloom to measure the physical base in isolation.
            solid = a.point(lambda v: 255 if v >= 192 else 0)
            extents.append(solid.getbbox())
            images.append(im.copy())

    feet = [b[3] for b in extents]
    assert max(feet)-min(feet) <= 1
    for b in extents:
        assert abs(b[0]+b[2]-1024) <= 3, b
    # Silhouette grows upward or outward each time.
    for old,new in zip(extents, extents[1:]):
        assert old[1]-new[1] >= 30 or new[2]-old[2] >= 60, (old, new)

    print('bytes', total, 'clear edges (x,y)', tuple(map(min,zip(*margins))))
    print('solid bounds', extents)
    for size in ((280,154),(162,90)):
        frames = [frame(im, size) for im in images]
        fresh, change = [], []
        for a,b in zip(frames,frames[1:]):
            # Count pixels emerging above dark background and strong RGB changes.
            fresh.append(int(np.sum((a.max(axis=2)<80)&(b.max(axis=2)>132))))
            change.append(int(np.sum(np.max(abs(a-b),axis=2)>50)))
        assert min(fresh) > size[0]*size[1]*.003, fresh
        assert min(change) > size[0]*size[1]*.01, change
        print(size,'new bright pixels',fresh,'changed',change)


if __name__ == '__main__':
    main()
