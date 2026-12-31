"""Check the two joins against the actual shipped canal and export a visual proof."""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'assets/canal-frame'
WORK = ROOT/'.cache/quality/amrudin/canal-frame'
BASE = ROOT/'assets/crossing'


def load(name):
    return Image.open(BASE/(name+'.webp'))


def verify(scene, base):
    assert scene.size == (1000, 1300) and scene.mode == 'RGB'
    assert base.size == (1500, 1020)
    pixels = np.asarray(scene, dtype=float)
    reference = np.asarray(base.convert('RGB').resize((1000, 680), Image.Resampling.LANCZOS), dtype=float)
    for y in (0, 660):
        error = np.abs(pixels[310+y:330+y]-reference[y:y+20])
        # Also test the actual splice in 5% width bins. A new cloud or a
        # shifted stream can break the outline despite a low overall mean.
        edge = error[-1 if y else 0].reshape(20, 50, 3).mean(axis=(1, 2))
        p95 = np.percentile(error, 95)
        print('top' if not y else 'bottom', 'join MAE %.2f, p95 %.1f, worst edge bin %.2f'
              % (error.mean(), p95, edge.max()))
        assert error.mean() < 6 and p95 < 20 and edge.max() < 24, edge
    for center in (287, 713):
        strip = pixels[987:1050, center-26:center+27]
        blue = (strip[..., 2]-strip[..., 0] > 55) & (strip[..., 1]-strip[..., 0] > 26)
        widths = blue.sum(axis=1)
        centers = (blue @ np.arange(-26, 27))/np.maximum(widths, 1)
        print('stream', center, widths.min(), widths.max(), np.abs(centers).max().round(2))
        assert widths.min() >= 25 and widths.max() <= 41 and np.abs(centers).max() < 5
        assert np.max(np.abs(np.diff(centers))) < 3


def proof(surround, panel, built):
    # Static scene using the renderer’s placement fractions. No UI mockup.
    image = surround.copy()
    image.paste(panel.resize((1000, 680), Image.Resampling.LANCZOS), (0, 310))

    def layer(name, x, y, w, h, cols=1, rows=1, cell=0):
        sprite = load(name).convert('RGBA')
        a, b = sprite.width//cols, sprite.height//rows
        left, top = (cell % cols)*a, (cell//cols)*b
        part = sprite.crop((left, top, left+a, top+b)).resize((w, h), Image.Resampling.LANCZOS)
        image.paste(part, (x, 310+y), part)

    if built:
        layer('dusk-water', 150, 218, 700, 280, 1, 3, 2)
        for x in (130, 330, 530):
            layer('lantern', x, 45, 300, 350, 4, 3, 11)
    layer('pip', 765 if built else 5, 159, 230, 190, 4, 3)
    layer('posts', 170, 230, 660, 140)
    layer('rail', 200, 448, 240, 56)
    return image


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    total = 0
    proofs = []
    for phase, plate in [('day', 'canal'), ('dusk', 'dusk')]:
        path = OUT/(phase+'.webp')
        total += path.stat().st_size
        scene, base = Image.open(path), load(plate)
        print(phase, path.stat().st_size, 'bytes')
        verify(scene, base)
        proofs.append(proof(scene, base, phase == 'dusk'))
    assert total < 400_000
    for width in (320, 390, 560):
        h = width*13//10
        pair = Image.new('RGB', (2*width, h))
        for i, plate in enumerate(proofs):
            pair.paste(plate.resize((width, h), Image.Resampling.LANCZOS), (i*width, 0))
        pair.save(WORK/f'pair-{width}.png')
    print('PASS', total, 'bytes, three widths')


if __name__ == '__main__':
    main()
