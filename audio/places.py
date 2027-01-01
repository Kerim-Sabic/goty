"""Build the twelve short, unlooped landmark recordings from private Foley.
Run without arguments to check the released audio without needing the masters.
"""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt

from fields import ROOT, RATE, db, energy, read, true_peak

RELEASE = ROOT/'assets/places'
CATALOGUE = ROOT/'audio/places.json'
INPUTS = ROOT/'.cache/eleven/2027-pass'
# Per take: master, candidate, edit in/out (ms), lay-in time, low and high
# cut (Hz), level of the loudest 200 ms relative to the foreground layer.
# Each pair is two different physical gestures. No retiming or transposition.
SCENES = {
    'cloudbreak': [
        ('Sail in a gust', 2270, [('pennant', 1, 0, 1540, 185, 335, 5650, 0)]),
        ('Axle and canvas', 2080, [('windmill', 2, 4290, 5940, 240, 126, 3500, -4),
                                 ('windmill', 1, 95, 1550, 8, 102, 3100, 0),
                                 ('pennant', 3, 0, 1650, 310, 350, 5000, -4)])],
    'petalreach': [
        ('Carp at the surface', 1920, [('lotus-carp', 3, 38, 980, 115, 165, 5120, 0),
                                        ('lotus-carp', 2, 1196, 1900, 858, 910, 4600, -14)]),
        ('Drips on a leaf', 2060, [('lotus-carp', 2, 284, 1960, 60, 1010, 6250, 0)])],
    'meridian': [
        ('Carriage lift', 1850, [('observatory', 4, 0, 1650, 130, 195, 3700, 0)]),
        ('Counterweight', 2290, [('counterweight', 3, 47, 2290, 0, 120, 3100, 0)])],
    'emberfall': [
        ('Settling embers', 1900, [('hearth', 3, 75, 968, 60, 190, 4900, 0),
                                   ('hearth', 1, 76, 837, 910, 160, 4500, -4)]),
        ('Charcoal', 1670, [('hearth', 1, 110, 765, 87, 180, 4700, -5),
                            ('hearth', 3, 481, 965, 731, 265, 3850, -8)])],
    'frostveil': [
        ('Powder shower', 1610, [('snow-eave', 1, 10, 990, 110, 143, 4850, 0)]),
        ('Snow from a roof', 2100, [('snow-eave', 4, 70, 1980, 85, 198, 3200, 0)])],
    'sunken-crown': [
        ('Boat at anchor', 2280, [('mooring', 3, 70, 2300, 0, 130, 5720, 0)]),
        ('Hull against timber', 2310, [('mooring', 1, 819, 2940, 0, 115, 2900, 0),
                                       ('mooring', 3, 1770, 2600, 25, 370, 3080, -14)])],
}
# Diffuse air, early reflection delays and damping for each site.
ROOMS = {
    'cloudbreak': ((150, 810), (56, 118), 2200),
    'petalreach': ((525, 2480), (21, 42), 4100),
    'meridian': ((149, 492), (30, 94), 2900),
    'emberfall': ((110, 590), (42, 71), 2400),
    'frostveil': ((110, 820), (17, 29), 1150),
    'sunken-crown': ((160, 660), (36, 71), 3100),
}


def filtered(x, band):
    return sosfiltfilt(butter(2, band, fs=RATE, btype='bandpass', output='sos'), x)


def scaled(x, gain):
    return x * 10**((gain-energy(x, 9600))/20)


def envelope(t, end, attack, release):
    return np.sin(np.pi*.5*np.minimum(np.clip(t/attack, 0, 1), np.clip((end-t)/release, 0, 1)))**2


HULL = 'sunken-crown-4.mp3'


def hull_gain(times_ms):
    # A single hard mooring strike reads as a second UI press. Preserve
    # the approaching wave and timber decay on both playback backends.
    return 10**(-5/20 * envelope(times_ms-700, 450, 80, 240))


def edit(scene, take):
    _, ms, parts = SCENES[scene][take]
    space, delays, damping = ROOMS[scene]
    rng = np.random.default_rng(sum(scene.encode())*10+take)
    t = np.arange(ms*48)/48
    air = filtered(rng.normal(size=len(t)), space)
    # Room tone swells as the sound approaches, then settles independently.
    air *= envelope(t, ms, ms*.38, ms*.61) * (1+.27*np.sin(.011*t+take))
    bed = scaled(air, -29 if scene in ('cloudbreak','emberfall') else -38)
    y = np.zeros_like(t)
    masters = {}
    for name, n, first, last, at, lo, hi, gain in parts:
        master = INPUTS/name/f'{n}.mp3'
        masters[f'{name}/{n}'] = hashlib.sha256(master.read_bytes()).hexdigest()
        x = read(master)[0][48*first:48*last]
        x = filtered(x, (lo, hi))
        x *= envelope(t[:len(x)], last-first, 23, min(225, (last-first)*.23))
        y[at*48:at*48+len(x)] += scaled(x, gain-22)
    if scene == 'emberfall':
        # A small bed of coals. Small dry fractures persist after the rush.
        # Separate bright splinters from the darker body of each fire.
        crackles = np.zeros_like(t)
        for at in rng.uniform(65, ms-230, 43 if take else 27):
            age = np.maximum(0, t-at)
            width = rng.uniform(2.2, 11)
            grain = rng.normal(size=len(t))
            crackles += grain*age/width*np.exp(-age/width)*rng.uniform(.1, 1.5)
        y += scaled(filtered(crackles, (440, 3450)), -28 if take else -34)
        bed += scaled(filtered(rng.normal(size=len(t)), (760, 2380)), -38)*envelope(t, ms, 295, 840)
    tail = sosfilt(butter(2, damping, fs=RATE, output='sos'), y)
    for delay, amount in zip(delays, (.136, .068)):
        if scene == 'frostveil':
            amount *= .4
        y[delay*48:] += amount*tail[:-delay*48]
    # Round transients without a gain ride on the quiet ends.
    y += bed
    y = .42*np.tanh(y/.42)
    y = scaled(y*envelope(t, ms, 55, 230), -22)
    if true_peak(y)>-6.5:
        y = scaled(.31*np.tanh(y/.31), -22)
    if scene == 'sunken-crown' and take == 1:
        y *= hull_gain(t)
    return y, masters


def audit(path, duration):
    x = read(path)[0]
    raw = path.read_bytes()
    stats = dict(file=path.name, durationMs=duration, bytes=len(raw),
                 sha256=hashlib.sha256(raw).hexdigest(), k200Db=energy(x, 9600),
                 truePeakDb=true_peak(x), dc=round(float(x.mean()), 8),
                 edgeDb=db(max(abs(x[0]), abs(x[-1]))))
    # Undo the localized trim for the common mastering check, and verify
    # the level of the audible hit independently on the delivered file.
    reference = stats['k200Db']
    if path.name == HULL:
        reference = energy(x / hull_gain(np.arange(len(x))/48), 9600)
        stats['beforeTrimK200Db'] = reference
        if not -5.08 <= stats['k200Db'] - reference <= -4.88:
            raise ValueError(stats)
    print(path.name, stats['k200Db'], stats['truePeakDb'], stats['edgeDb'])
    if (len(x) != 48*duration or not np.isfinite(x).all() or abs(x.mean()) > .0003
            or stats['truePeakDb'] > -5 or abs(reference+22) > .85 or stats['edgeDb'] > -58):
        raise ValueError(stats)
    return stats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--render', type=Path, help='New listening folder. Requires the selected private masters.')
    args = parser.parse_args()
    folder = RELEASE if args.render is None else args.render.resolve()
    previous = json.loads(CATALOGUE.read_text(encoding='utf8')) if CATALOGUE.exists() else None
    if args.render:
        folder.mkdir(parents=True, exist_ok=False)
    elif previous is None:
        raise ValueError('Missing release catalogue')
    new = []
    for scene, pair in SCENES.items():
        for i, (name, ms, layers) in enumerate(pair):
            path = folder/f'{scene}-{i+3}.mp3'
            if args.render:
                y, hashes = edit(scene, i)
                subprocess.run(['ffmpeg','-n','-v','error','-f','f32le','-ar','48000','-ac','1','-i','-',
                                '-map_metadata','-1','-c:a','libmp3lame','-b:a','96k','-write_xing','1',path],
                               input=y.astype('<f4').tobytes(), check=True)
            else:
                hashes = previous['events'][len(new)]['sources']
            if set(hashes) != {f'{p[0]}/{p[1]}' for p in layers}:
                raise ValueError(name)
            new.append(dict(name=name, sources=hashes, **audit(path, ms)))
    data = dict(rate=RATE, channels=1, kbps=96, events=new, bytes=sum(e['bytes'] for e in new))
    if args.render:
        (folder/'places.json').write_text(json.dumps(data, indent=2)+'\n', encoding='utf8')
    elif previous != data or {p.name for p in folder.glob('*.mp3')} != {e['file'] for e in new}:
        raise ValueError('Audio and catalogue differ')
    print(len(new), 'landmarks,', data['bytes'], 'bytes')


if __name__ == '__main__':
    main()
