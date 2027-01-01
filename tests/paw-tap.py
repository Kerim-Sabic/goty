"""Verify approved Play media and optionally compare an independent Blender build."""
import argparse
from hashlib import sha256
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

APPROVED = {
    'tap': '7193c01c6cdb9b62ecf1cabacb580bbb73d3d18bab32bf8088b9e0771759edc8',
    'start': '7073de27c9fcd5671bd37cdd9ad277133a6e5f58b53afc56acbb77f03d8e4e57',
    'rest': 'f6bf7d4939a87275f34ea927387900e2e0a9991935b78e4918a27c6fc853b2e1',
}


def inspect(folder, approved=False):
    poses = []
    for label, digest in APPROVED.items():
        path = folder / f'paw-{label}.webp'
        if approved:
            assert sha256(path.read_bytes()).hexdigest() == digest, path
        grid = 4 if label == 'tap' else 1
        with Image.open(path) as image:
            assert image.format == 'WEBP' and image.mode == 'RGBA' and image.n_frames == 1, path
            assert image.size == (384*grid, 256*grid), path
            for i in range(grid*grid):
                x, y = i % grid * 384, i // grid * 256
                poses.append(image.crop((x, y, x+384, y+256)))
        print(path.name, path.stat().st_size, 'bytes')

    assert (folder / 'paw-tap.webp').stat().st_size < 170_000
    masks = [im.getchannel('A') for im in poses]
    assert len({a.tobytes() for a in masks[:16]}) == 16
    for i, mask in enumerate(masks):
        l, t, r, b = mask.getbbox()
        assert min(l, t, 384-r, 256-b) >= 12, (i, 'clipped shadow or pose')
    for frame, still in [(0, 16), (15, 17)]:
        assert masks[frame].tobytes() == masks[still].tobytes(), (frame, 'still registration')
        diff = ImageChops.difference(poses[frame], poses[still])
        assert max(ImageStat.Stat(diff, masks[frame]).mean) < 6, (frame, 'still color')
    print('16 distinct cells, registered start and rest')
    return poses


def compare(original, rebuilt):
    alpha_changes = 0
    largest = 0
    for i, (a, b) in enumerate(zip(original, rebuilt)):
        assert a.getbbox() == b.getbbox(), (i, 'pose bounds')
        delta = ImageChops.difference(a, b)
        alpha = delta.getchannel('A')
        assert alpha.getextrema()[1] <= 2, (i, 'alpha')
        if i < 16:
            alpha_changes += 384*256 - alpha.histogram()[0]
        # Denoising and lossy WebP coding can change pixels between runs.
        mean = max(ImageStat.Stat(delta, a.getchannel('A')).mean)
        assert mean < 3, (i, 'color', mean)
        largest = max(largest, mean)
    print(f'Rebuild matched bounds. Changed atlas alpha pixels {alpha_changes}, peak channel mean {largest:.3f}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--assets', type=Path, default=Path(__file__).resolve().parents[1] / 'assets/games')
    parser.add_argument('--compare', type=Path)
    args = parser.parse_args()
    approved = inspect(args.assets, approved=True)
    if args.compare:
        compare(approved, inspect(args.compare))
