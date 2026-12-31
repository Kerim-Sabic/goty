"""Build UV ramps, export the real Blender images, then test each decoded WebP."""
from pathlib import Path
import sys
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = ROOT/'.cache/amrudin-commerce'
WORK = CACHE/'work'
OUT = ROOT/'assets/first-flight'
ROLES = ('knight', 'mage', 'rogue', 'barbarian')
WORK.mkdir(exist_ok=True, parents=True)


def paint():
    sys.path.insert(0, str(HERE.parent/'monthly'))
    import paint as monthly
    monthly.HERE = CACHE
    monthly.RAMPS[:4] = [
        '259AFE 0D2773 E6223D FFBB21 FFF9DD',
        '3355CC 20124F D82545 FFBC2A FFFEEC',
        '18CECD 084763 D61C35 FFAD12 FFF7D6',
        '179FE8 143473 DA192A FFB322 FFF1D5',
    ]
    for i in range(4):
        print(monthly.swatches(i))


def pack(name, size, count=1, quality=92):
    from PIL import Image, ImageChops
    result = Image.new('RGBA', (4*size, 3*size) if count==12 else (size, size))
    for i in range(count):
        src = Image.open(WORK/f'{name}-{i}.png')
        assert src.size==(size, size) and src.mode=='RGBA'
        result.paste(src, (i%4*size, i//4*size))
    path = OUT/(name+'.webp')
    OUT.mkdir(exist_ok=True, parents=True)
    result.save(path, quality=quality, method=5, alpha_quality=100)
    assert not ImageChops.difference(Image.open(path).getchannel('A'), result.getchannel('A')).getbbox()
    print('Packed', name, path.stat().st_size)


if __name__=='__main__':
    task, *roles = sys.argv[1:]
    if task=='paint':
        paint()
    elif task in ('idle','cheer'):
        for role in roles or ROLES:
            if task=='idle':
                pack(role, 512, quality=95)
            else:
                pack(role+'-cheer', 256, 12, 90)
    elif task=='effects':
        pack('frame', 512, quality=97)
        pack('flag', 160, 12)
        pack('burst', 256, 12)
