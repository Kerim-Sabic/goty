"""Colour the stock UV islands, then pack the transparent Cycles passes without resampling."""
from pathlib import Path
import sys
sys.dont_write_bytecode = True

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = ROOT / '.cache/quality/mesa/petal'
WORK = CACHE / 'work'
OUT = ROOT / 'assets/petalreach'
RAMPS = [
    '0AB099 0A3951 D63537 F6B830 FFF1BE',
    '13CCD0 1240A0 D83274 FFB432 C7FFFF',
    'FC6912 A4280E 046477 FFC43E FFF1C8',
    '1495CD 103078 B9401B FBB83F FFF1A2',
    'FFF3CE 018463 C81036 FFBB32 FFFFEF',
    'B43491 4C124F FF5029 FFBC39 FFF1AC',
    'DB165A 690D46 14AFAF FFBE32 FFF4CD',
    'FF4A31 8A0635 0FB49F FFBD19 FFF3DE',
]


def paint(ids):
    sys.path.insert(0, str(HERE.parent / 'monthly'))
    import paint as palette
    palette.HERE = CACHE
    palette.RAMPS[:8] = RAMPS
    WORK.mkdir(parents=True, exist_ok=True)
    for i in ids:
        print(palette.swatches(i))


def pack(i, suffix):
    from PIL import Image, ImageChops
    tag = str(i) + suffix
    count = 12 if suffix == '-cheer' else 1
    size = 256 if suffix else 512
    dst = Image.new('RGBA', (4*size, 3*size) if count == 12 else (size, size))
    for j in range(count):
        with Image.open(WORK / f'{tag}-{j}.png') as cell:
            assert cell.mode == 'RGBA' and cell.size == (size,size)
            x, y, u, v = cell.getbbox()
            assert min(x, y, size-u, size-v) >= size//32, (tag,j,x,y,u,v)
            dst.paste(cell, (size*(j%4), size*(j//4)))
    path = OUT / (tag+'.webp')
    OUT.mkdir(exist_ok=True, parents=True)
    dst.save(path, quality=91 if count == 12 else 96, method=6, alpha_quality=100)
    assert not ImageChops.difference(dst.getchannel('A'), Image.open(path).getchannel('A')).getbbox()
    print('Packed', path.name, path.stat().st_size)


if __name__ == '__main__':
    task, *selection = sys.argv[1:]
    ids = list(map(int, selection or range(8)))
    if task == 'paint':
        paint(ids)
    else:
        for index in ids:
            for part in {'idle':['','-pet'], 'cheer':['-cheer'], 'all':['','-pet','-cheer']}[task]:
                pack(index, part)
