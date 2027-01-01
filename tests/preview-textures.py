"""Geometry of the shipping preview sheets. Run with Python 3, Pillow and NumPy."""
import base64
from io import BytesIO
from pathlib import Path
import re

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
folder = root / 'assets' / 'games'


def read(source, dimensions):
    with Image.open(source) as image:
        assert image.size == dimensions, (source, image.size)
        return np.asarray(image.convert('RGBA'), dtype=np.int16)


def cells(texture, n):
    h, w = texture.shape[0] // n, texture.shape[1] // n
    for y in range(n):
        for x in range(n):
            yield texture[h*y:h*(y+1), w*x:w*(x+1)]


sheet = read(folder / 'balance.webp', (1024, 1024))
y, x = np.mgrid[0:256, 0:256]
cups, ducks, margins, bases = [], [], [], []
for tile in cells(sheet, 4):
    r, g, b, a = np.moveaxis(tile, -1, 0)
    row, col = np.nonzero(a > 64)
    margins.append(min(col.min(), 255-col.max(), row.min(), 255-row.max()))
    bases.append(a[204:, 87:169].tobytes())
    blue = (b > r+50) & (a > 205) & (x > 165)
    yellow = (r > 221) & (g > 154) & (b < 82) & (a > 200) & (x < 85) & (y > 65)
    assert blue.sum() > 400 and yellow.sum() > 150
    cups.append(y[blue].mean())
    ducks.append(y[yellow].mean())
assert len(set(bases)) == 1 and min(margins) >= 10
assert cups[2]-cups[0] > 10 and abs(ducks[2]-ducks[0]) < 1
assert cups[5]-cups[2] > 20 and ducks[2]-ducks[5] > 18
assert cups[6] > cups[-1]+3 and cups[9] < cups[-1]-1
assert max(cups[12:])-min(cups[12:]) < 1
print('Balance: fixed foot, falling cup, transfer, overshoot, recovery and', min(margins), 'px clearance')

inline = (root / 'src' / 'miniPreview.web.ts').read_text(encoding='utf-8')
data = base64.b64decode(re.search(r'base64,([^\']+)', inline)[1], validate=True)
small = read(BytesIO(data), (108, 108))
full = read(folder / 'miniatures.webp', (384, 384))
for backup, normal in zip(cells(small, 3), cells(full, 3)):
    assert (backup[..., 3] > 128).sum() > 130
    # Center of visible mass in each icon must survive separate packing.
    for axis in (0, 1):
        centers = [np.nonzero(cell[..., 3] > 128)[axis].mean()/len(cell) for cell in (backup, normal)]
        assert abs(centers[0]-centers[1]) < .04
read(folder / 'display-vault.webp', (494, 532))
shade = read(folder / 'contact.webp', (224, 64))[..., 3]
assert shade[32, 112] > 250 and not shade[:, [0, -1]].any() and not shade[[0, -1]].any()
print('Nine miniature pairs, display vault and soft contact passed')
