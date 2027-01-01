"""Pack original RGBA renders and check at actual display sizes."""
from pathlib import Path
from PIL import Image
import sys

root = Path(__file__).resolve().parents[2]
stage = root / '.cache/quality/mesa/compass'
mode = sys.argv[1]
assert mode in ('study', 'proof', 'final')
n = 4 if mode == 'study' else 10
render = Image.open(stage / (mode+'.png')).convert('RGBA')
assert render.size == (n*(render.height//4), render.height)
size = render.height//4
atlas = Image.new('RGBA', (96*n, 384))
for y in range(4):
    for x in range(n):
        tile = render.crop((x*size, y*size, (x+1)*size, (y+1)*size))
        tile = tile.resize((96, 96), Image.Resampling.LANCZOS)
        # Trim filter ringing in clear gutters and flat interiors.
        tile.putalpha(tile.getchannel('A').point(lambda a: 0 if a < 6 else 255 if a > 249 else a))
        atlas.paste(tile, (96*x, 96*y))
if mode != 'study':
    target = stage / ('compass.webp' if mode == 'final' else 'proof.webp')
    atlas.save(target, quality=89, method=5)
    atlas = Image.open(target).convert('RGBA')
    print(target.name, target.stat().st_size, atlas.size)

def sprite(i, j, s):
    return atlas.crop((96*i, 96*j, 96*i+96, 96*j+96)).resize((s, s), Image.Resampling.LANCZOS)


bg = '#0D1C34'
sizes = (21, 26, 30, 34)
poses = Image.new('RGB', (4*76, 4*42*n), bg)
for i in range(n):
    for k, s in enumerate(sizes):
        for j in range(4):
            icon = sprite(i, j, s)
            poses.paste(icon, (j*76+38-s//2, (4*i+k)*42+21-s//2), icon)
if mode == 'study':
    poses.save(stage / 'directions.png')
else:
    motion = Image.new('RGB', (460, 4*4*45), bg)
    for k, s in enumerate(sizes):
        for j in range(4):
            for i in range(10):
                icon = sprite(i, j, s)
                motion.paste(icon, (46*i+23-s//2, (k*4+j)*45+22-s//2), icon)
    motion.save(stage / (mode+'-motion.png'))
    rail = Image.new('RGB', (320, 4*4*43), bg)
    for k, s in enumerate(sizes):
        for active in range(4):
            for j in range(4):
                icon = sprite(9 if j == active else 0, j, s)
                rail.paste(icon, (j*80+40-s//2, (k*4+active)*43+21-s//2), icon)
    rail.save(stage / (mode+'-poses.png'))
