"""Validate the decoded navigation sheet and the miniature poses on navy."""
from pathlib import Path
import sys
from PIL import Image, ImageChops, ImageStat

root = Path(__file__).resolve().parents[1]
atlas_path = (Path(sys.argv[1]) if len(sys.argv)>1 else
              root / 'assets/interface/compass.webp')
atlas = Image.open(atlas_path)
atlas.load()
assert atlas.format == 'WEBP' and atlas.mode == 'RGBA'
assert atlas.size == (960, 384) and atlas.n_frames == 1
assert atlas_path.stat().st_size < 128*1024
navy = '#0D1C34'
margin = 96


def on_rail(tile, size):
    icon = tile.resize((size, size), Image.Resampling.LANCZOS)
    bg = Image.new('RGB', icon.size, navy)
    bg.paste(icon, (0, 0), icon)
    return bg


for j, name in enumerate(('Map', 'Play', 'Crew', 'Hero')):
    frames = []
    bounds = []
    for i in range(10):
        tile = atlas.crop((96*i, 96*j, 96*(i+1), 96*(j+1)))
        alpha = tile.getchannel('A')
        box = alpha.getbbox()
        assert box, (name, i, 'empty')
        x, y, right, bottom = box
        margin = min(margin, x, y, 96-right, 96-bottom)
        assert margin >= 4, (name, i, box)
        assert alpha.histogram()[255] > 1200, (name, i, 'too little opaque area')
        frames.append(tile)
        bounds.append(box)
    for size in (21, 26, 30, 34):
        samples = [on_rail(f, size) for f in frames]
        for sample in samples:
            # A visible body at icon scale, even in the cool inactive palette.
            assert sum(sample.convert('L').histogram()[110:]) > size*size*.10, (name, size)
        rest, active = samples[0], samples[-1]
        delta = ImageChops.difference(rest, active)
        assert max(ImageStat.Stat(delta).mean) > 9, (name, size, 'selection')
        diffs = [ImageChops.difference(a, b).convert('L') for a, b in zip(samples[1:], samples[2:])]
        assert all(d.getbbox() for d in diffs), (name, size, 'duplicate cel')
        assert max(sum(d.histogram()[32:]) for d in diffs) > size*size*.04, (name, size, 'motion')
    if name == 'Map':
        assert bounds[9][2]-bounds[9][0] >= bounds[0][2]-bounds[0][0]+8
    if name == 'Play':
        assert bounds[2][1] >= bounds[5][1]+5
    if name == 'Crew':
        assert bounds[4][0] < bounds[0][0]-3
    if name == 'Hero':
        def eyes(i):
            return sum(frames[i].crop((28, 48, 68, 68)).convert('L').histogram()[165:])
        assert eyes(3) < eyes(9)*.55, (eyes(3), eyes(9))
    print(name, 'inactive / active', bounds[0], bounds[9])
print('40 cells at 4 sizes, minimum gutter', margin, 'px, bytes', atlas_path.stat().st_size)
