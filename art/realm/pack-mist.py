"""Pack 512px Blender renders without cropping, re-anchoring or writing to assets."""
from pathlib import Path
from PIL import Image

stage = Path(__file__).resolve().parents[2] / '.cache/quality/mesa/mist'
sheet = Image.new('RGBA', (1024, 512))
for i in range(8):
    with Image.open(stage / f'{i}.png') as shot:
        assert shot.mode == 'RGBA' and shot.size == (512, 512)
        left, top, right, bottom = shot.getchannel('A').getbbox()
        assert min(left, top, 512-right, 512-bottom) >= 8
        sheet.paste(shot.resize((256, 256), Image.Resampling.LANCZOS),
                    (256*(i%4), 256*(i//4)))
target = stage / 'mist.webp'
sheet.save(target, quality=93, method=6)
print(target.name, target.stat().st_size, 'bytes')

