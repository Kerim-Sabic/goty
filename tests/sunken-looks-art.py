"""Inspect actual alpha planes, pose bounds and visual continuity at wardrobe sizes."""
from pathlib import Path
import sys
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT/'.cache/quality/amrudin/sunken'
CACHE.mkdir(exist_ok=True, parents=True)
BANK = ROOT/'assets/sunken-wear'
raw = '--raw' in sys.argv
match = '--require-source' in sys.argv
study = '--study' in sys.argv
poses = set()
verified = 0
margins = []
rest = []
steps = []
dark, light = '#102342', '#EEF3FA'


def cell(tag, n, size, count, atlas):
    global verified
    path = CACHE/('study' if study else 'work')/f'{tag}-{n}.png'
    if raw or study:
        im = Image.open(path)
    else:
        x, y = n%4*size, n//4*size
        im = atlas.crop((x, y, x+size, y+size))
        if match or path.exists():
            with Image.open(path) as source:
                assert not ImageChops.difference(source.getchannel('A'), im.getchannel('A')).getbbox(), path
                verified += 1
    assert im.size == (size, size) and im.mode == 'RGBA', tag
    alpha = im.getchannel('A')
    x, y, r, b = alpha.getbbox()
    margin = min(x, y, size-r, size-b)
    assert margin >= size//32 and max(r-x, b-y) > size*.64, (tag, n, margin, im.getbbox())
    margins.append(margin/size)
    if count == 12:
        steps.append(b-1)
        poses.add(alpha.tobytes())
    elif size == 512:
        rest.append(b-1)
    return im


def frames(tag, size, count=1):
    atlas = None
    if not (raw or study):
        atlas = Image.open(BANK/(tag+'.webp'))
        assert atlas.format == 'WEBP' and atlas.mode == 'RGBA' and atlas.n_frames == 1
        assert atlas.size == ((4*size, 3*size) if count == 12 else (size, size))
    indices = [3, 6, 8] if study and count==12 else range(count)
    return [cell(tag, j, size, count, atlas) for j in indices]


def put(canvas, im, x, y, size, bg=None):
    if bg:
        canvas.paste(bg, (x, y, x+size, y+size))
    im = im.resize((size, size), Image.Resampling.LANCZOS)
    canvas.paste(im, (x, y), im)


sheet = Image.new('RGB', (6*176, 8*176), dark)
strip = Image.new('RGB', (8*108, 324), dark)
grid = Image.new('RGB', (12*118, 8*118), dark)
reel = [Image.new('RGB', (4*185, 2*185), dark) for n in range(12)]
for i in range(8):
    still, = frames(str(i), 512)
    pet, = frames(f'{i}-pet', 256)
    cheer = frames(f'{i}-cheer', 256, 12)
    middle = cheer if study else [cheer[3], cheer[6], cheer[8]]
    for j, im in enumerate((still, pet, *middle, still)):
        put(sheet, im, j*176, i*176, 176, light if j in (1, 5) else dark)
    for j, size in enumerate((44, 60, 60, 72, 72)):
        put(strip, pet if j>2 else still, 108*i+(108-size)//2, (0, 50, 112, 176, 250)[j],
            size, light if j in (2, 4) else dark)
    for j, im in enumerate(cheer):
        put(grid, im, j*118, i*118, 118, light if i%2 else dark)
        put(reel[j], im, i%4*185, i//4*185, 185)

tag = 'v1-' if study else 'raw-' if raw else 'final-'
sheet.save(CACHE/(tag+'cast.png'))
strip.save(CACHE/(tag+'tabs.png'))
if not study:
    grid.save(CACHE/(tag+'poses.png'))
    times = [round(n*1670/12) for n in range(13)]
    duration = [b-a for a, b in zip(times, times[1:])]
    reel[0].save(CACHE/(tag+'motion.webp'), save_all=True, append_images=reel[1:],
                 duration=duration, loop=0, quality=91)
    with Image.open(CACHE/(tag+'motion.webp')) as clip:
        assert clip.n_frames == 12
        for j in range(12):
            clip.seek(j)
            clip.load()
            assert clip.info['duration'] == duration[j]
    print('idle last rows', rest, 'cheer last rows', min(steps), max(steps))
    print(len(poses), 'distinct cheer poses,', verified, 'source alpha matches,',
          round(min(margins)*100, 2), '% minimum margin')
    assert len(poses) == 96
    assert all(abs(y-480)<=1 for y in rest)
    for i in range(8):
        rows = steps[i*12:(i+1)*12]
        if i == 6:  # The pilot leaves the floor, then returns before the portrait.
            assert rows[0] == rows[-1] == 240 and 221 <= min(rows) <= 230
            assert rows.index(min(rows)) in (6, 7)
        else:
            assert all(abs(y-240)<=1 for y in rows), (i, rows)
    if not raw:
        assert verified in (0, 112) and (not match or verified == 112)
        files = list(BANK.glob('*.webp'))
        total = sum(f.stat().st_size for f in files)
        assert len(files) == 24 and total <= 2_500_000
        print(len(files), 'WebPs,', total, 'bytes, proof animation 1670 ms')
