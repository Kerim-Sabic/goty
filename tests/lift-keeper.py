"""Lift Keeper. Only --stage writes, using the existing transparent sheet packer."""
import argparse
from hashlib import sha256
from pathlib import Path
import sys

from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/meridian-wear'
STAGE = ROOT / '.cache/quality/mesa/lift-keeper'


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def check(folder):
    assert digest(ART/'3.webp') == 'ca4a5bca99238ce25f2a92280db2de565e159c78c4677c76bfe5e0550340a7c8'
    assert digest(ART/'3-pet.webp') == 'fc98b6909429132ad44c9c825d564ee11ff46334fa354c74bfe9976a262cd033'
    path = folder/'3-cheer.webp'
    sheet = Image.open(path)
    assert sheet.format == 'WEBP' and sheet.size == (1024, 768)
    assert sheet.mode == 'RGBA' and sheet.n_frames == 1
    idle = Image.open(ART/'3.webp').convert('RGBA').resize((256, 256))
    frames, raised, pads = [], [], []
    for j in range(12):
        x, y = 256*(j%4), 256*(j//4)
        cell = sheet.crop((x, y, x+256, y+256))
        alpha = cell.getchannel('A')
        left, top, right, bottom = alpha.getbbox()
        pads.append(min(left, top, 256-right, 256-bottom))
        if folder == STAGE:
            with Image.open(folder/f'3-cheer-{j}.png') as raw:
                assert raw.mode == 'RGBA' and raw.size == cell.size
                assert raw.getchannel('A').tobytes() == alpha.tobytes(), j
        if j in (0, 11):
            error = ImageChops.difference(alpha, idle.getchannel('A'))
            assert ImageStat.Stat(error).mean[0] < 1, j
            for channel in ('R', 'G', 'B'):
                diff = ImageChops.difference(cell.getchannel(channel), idle.getchannel(channel))
                assert ImageStat.Stat(diff, alpha).mean[0] < 14, j
        if j in (5, 6):
            # Screen-space silhouette only. Blender checks the posed mesh gap.
            assert all(alpha.crop((u, 84, u+1, 115)).getextrema()[1] >= 100
                       for u in range(145, 205)), j
        raised.append(sum(alpha.crop((184, 19, 243, 163)).histogram()[129:]))
        frames.append(alpha.tobytes())
    assert min(pads) >= 10 and len(set(frames)) == 12
    # Only the mouse can settle in the last pose. The stage, rig and
    # feet must keep the same silhouette as the opening.
    delta = ImageChops.difference(*(Image.frombytes('L', (256, 256), frames[j]) for j in (0, 11)))
    x, y, right, bottom = delta.getbbox()
    assert x >= 162 and y >= 172 and right <= 248 and bottom <= 239, (x, y, right, bottom)
    assert sum(delta.histogram()[128:]) >= 30
    assert max(raised[:3]+raised[10:]) < 100
    assert raised[2] < raised[3] < raised[4] < raised[5]
    assert min(raised[5:9]) > 2500 and raised[8] > raised[9] > raised[10]
    print('PASS', path.name, '12 cells, minimum padding', min(pads), 'bytes', path.stat().st_size, digest(path))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--stage', action='store_true')
    stage = parser.parse_args().stage
    if stage:
        sys.dont_write_bytecode = True
        sys.path.insert(0, str(ROOT/'art'))
        from petalreach import pack
        pack.WORK = pack.OUT = STAGE
        pack.pack(3, '-cheer')
    check(STAGE if stage else ART)
