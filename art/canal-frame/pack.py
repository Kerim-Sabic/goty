"""Encode full-width Cycles PNGs. Keep all scenery intact behind the live scene."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / '.cache/quality/amrudin/canal-frame'
OUT = ROOT / 'assets/canal-frame'


def main():
    OUT.mkdir(exist_ok=True)
    for name in ('day', 'dusk'):
        with Image.open(WORK / ('reach-'+name+'.png')) as im:
            assert im.size == (1000, 1300)
            assert im.getchannel('A').getextrema() == (255, 255)
            file = OUT / (name+'.webp')
            im.convert('RGB').save(file, quality=88, method=6)
            print(name, file.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
