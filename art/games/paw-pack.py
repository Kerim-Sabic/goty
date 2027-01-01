"""Pack the 16 lobby poses and matching endpoint stills into a new staging folder."""
import argparse
from pathlib import Path
import subprocess

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CROP = 'crop=384:256:72:96'


def pack(frames, out):
    if ROOT / '.cache' not in out.parents:
        raise ValueError('Use a new output folder inside .cache')
    for i in range(16):
        with Image.open(frames / f'{i:02}.png') as frame:
            if frame.mode != 'RGBA' or frame.size != (512, 512):
                raise ValueError(f'Unexpected frame format at {i}')
            left, top, right, bottom = frame.getchannel('A').getbbox()
            if min(left - 72, top - 96, 456 - right, 352 - bottom) < 12:
                raise ValueError(f'Pose {i} too close to crop')
    out.mkdir(parents=True, exist_ok=False)

    for name, source, filters, quality in [
        ('tap', '%02d.png', CROP + ',tile=4x4', 78),
        ('start', '00.png', CROP, 94),
        ('rest', '15.png', CROP, 94),
    ]:
        path = out / f'paw-{name}.webp'
        subprocess.run([
            'ffmpeg', '-n', '-loglevel', 'error', '-threads', '3', '-filter_threads', '3',
            '-i', str(frames / source), '-vf', filters, '-frames:v', '1', '-c:v', 'libwebp',
            '-quality', str(quality), '-compression_level', '6', '-threads', '3', str(path)
        ], check=True)
        print(path.name, path.stat().st_size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('frames', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    pack(args.frames.resolve(), args.out.resolve())
