"""Check promoted deck identity and optionally compare a fresh Blender render."""
import argparse
from hashlib import sha256
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

ASSETS = Path(__file__).resolve().parents[1] / 'assets' / 'realm'
APPROVED = (
    'e8b3e5067655fa5e1a3a822116a62e23d6523b4cf1a2f7f9ce26e1b8084b68fc',
    'a16d067bd6955c7fcc7612986e867b2d22360e03582b6077eb9dd36fed9293c7',
    '5aa64cb78133f387ce43838e1bdaef6bd2be11b1704b53bd1eb2e620ac4e5d74',
    '3ae302ca095de37366bece0aa916b8816e7582b43c6250a403eb7d7af2e4f276',
    'f5bccd8d87ea4c90dfb47ff262de884b79dc89a58a77e7e99640beddb20e3a45',
    '8a9b62a88fd8292ded7f528ef610b0e12a46b5ba0676be87e2318d090d5ff6f1',
)


def deck(path):
    with Image.open(path) as image:
        assert image.format == 'WEBP' and image.n_frames == 1, path
        assert image.mode == 'RGBA' and image.size == (512, 512), path
        mask = image.getchannel('A')
        left, top, right, bottom = mask.getbbox()
        assert min(left, top, 512-right, 512-bottom) >= 11, (path, mask.getbbox())
        # Continuous support from the upper stage through the full vault baseline.
        # Includes the ball, paws and boots, without testing the decorative cliff.
        assert mask.crop((112, 265, 400, 337)).getextrema() == (255, 255), path
        return image.copy()


def check(staging):
    masks = set()
    total = 0
    for world, digest in enumerate(APPROVED):
        name = f'deck-{world}.webp'
        path = ASSETS / name
        released = deck(path)
        assert sha256(path.read_bytes()).hexdigest() == digest, f'{name} differs from approved art'
        alpha = released.getchannel('A')
        masks.add(alpha.tobytes())
        total += path.stat().st_size
        print(name, alpha.getbbox(), end=' ')
        if staging:
            fresh = deck(staging / name)
            assert fresh.getchannel('A').tobytes() == alpha.tobytes(), f'{name} silhouette'
            # Compare visible RGB explicitly. RGBA getbbox can hide RGB changes
            # when alpha matches. Allow small Cycles and lossy WebP variation.
            delta = ImageChops.difference(fresh.convert('RGB'), released.convert('RGB'))
            mean = max(ImageStat.Stat(delta, alpha).mean)
            peak = max(high for _, high in delta.getextrema())
            assert mean < 1 and peak <= 16, (name, mean, peak)
            print(f'alpha identical, max channel mean {mean:.3f}, peak {peak}', end=' ')
        print('OK')
    assert len(masks) == 6, 'Repeated silhouette'
    print(f'Six distinct decks, {total} approved bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compare', type=Path, help='directory of newly rendered decks')
    check(parser.parse_args().compare)
