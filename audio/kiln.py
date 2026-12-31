"""Kiln Workshop. Also provides the shared, offline Winter Survey foley bench."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt
from contact import ROOT, RATE, pulse, k50, true_peak, measure, reel, train

GAIN = .33
MS = 1670
TIMES = np.arange(RATE * MS // 1000) / 48
TAU = 2 * np.pi
NAMES = ('Glaze Keeper', 'Smoke Calligrapher', 'Coal Sparrow', 'Clay Turner')
# Zero-based cell, action. Use the middle of each pose, leaving headroom
# for the different idle-to-cheer latencies of the web and native players.
MARKS = (
    ((2, 'clay'), (5, 'cup'), (7, 'glaze'), (10, 'nest')),
    ((2, 'moth'), (4, 'ink'), (6, 'curl'), (8, 'leaf')),
    ((2, 'fan'), (3, 'peck'), (5, 'split'), (7, 'finch')),
    ((1, 'mitt'), (4, 'wobble'), (7, 'correct'), (10, 'set')),
)


def center(frame):
    return round((frame + .46) * MS / 12)


class Foley:
    def __init__(self, seed):
        self.x = np.zeros_like(TIMES)
        self.rng = np.random.default_rng(seed)

    def band(self, lo, hi):
        sos = butter(2, (lo, hi), btype='bandpass', fs=RATE, output='sos')
        y = sosfilt(sos, self.rng.standard_normal(len(self.x)))
        return y / y.std()

    def rub(self, at, size, lo, hi, volume, texture=0):
        # Asymmetric contact pressure. Slow, irregular fluctuations in drag.
        t = (TIMES - at) / size
        grain = self.band(lo, hi)
        if texture:
            grain *= np.clip(1 + texture * self.band(16, 78), .15, 2)
        self.x += volume * grain * np.exp(-np.where(t < 0, 1.6, 1.) * t*t)

    def knock(self, at, body, life, volume, hard=False):
        # Inharmonic modes die out independently, the rim faster than the body.
        t = TIMES - at
        modes = [(1, 1, 1), (1.59, .43, .8), (2.48, .21, .45), (4.07, .1, .24)]
        if hard:
            modes = [(1, .71, .54), (2.18, .86, 1), (3.77, .34, .46), (5.31, .21, .31)]
        for ratio, amp, decay in modes:
            phase = TAU * body * ratio * self.rng.uniform(.985, 1.015) * t / 1000
            self.x += volume * amp * pulse(t, 1.25 if hard else 2.6, life * decay) * np.sin(phase)
        self.rub(at+4, 7 if hard else 14, 390, 4100 if hard else 2050, volume*.13)

    def flick(self, at, size, hz, volume, breath=.09):
        # A curved noisy squeak with a soft attack and pinched release.
        t = (TIMES - at) / size
        f = np.interp(t, np.linspace(-1, 1, len(hz)), hz)
        phase = TAU * np.cumsum(f * (1 + .022*self.band(19, 65))) / RATE
        grain = self.band(480, 2700)
        env = np.cos(np.clip(t, -1, 1) * np.pi / 2)**2
        self.x += volume * env * (np.sin(phase) + .21*np.sin(phase*2.03) + breath*grain)

    def scatter(self, at, size, body, count, volume):
        for _ in range(count):
            self.knock(at + self.rng.uniform(-size, size), body * self.rng.uniform(.73, 1.45),
                       self.rng.uniform(7, 18), volume * self.rng.uniform(.36, 1))

    def finish(self):
        x = sosfilt(butter(3, (115, 5250), fs=RATE, btype='bandpass', output='sos'), self.x)
        x = np.tanh(x * 10**((-10 - k50(x))/20))
        x = sosfilt(butter(2, 85, fs=RATE, btype='highpass', output='sos'), x)
        x *= np.interp(TIMES, [0, 25, 1580, 1656], [0, 1, 1, 0])
        return x * 10**((-17.85 - k50(x))/20)


def perform(i, j):
    s = Foley(34081 + 17*i + j)
    a, b, c, d = (center(f) for f, _ in MARKS[i])
    if i == 0:
        # Tortoise shell against an apron. The cup rings at hand height.
        s.rub(202, 103, 240, 1390, .051, .35)
        s.knock(a, 353-34*j, 39, .52)
        s.knock(a+52, 462, 21, .18 if j else .29)
        s.rub(b-71, 88, 415, 1900, .045)
        s.knock(b, 542+26*j, 96-15*j, .43, True)
        if j:
            s.knock(b+67, 568, 55, .17, True)
        s.scatter(c, 28, 1220, 4+j, .137)
        s.knock(c, 922, 38, .122, True)
        if not j:
            s.scatter(c+53, 24, 1440, 4, .091)
        s.rub(d-50, 65, 180, 860, .09)
        s.knock(d, 287+18*j, 32, .41)
    elif i == 1:
        # Wing beats widen into a textured brush stroke. A single leaf snaps open.
        for k, t in enumerate([-155, -75, 0, 67, 130] if j else [-171, -89, 0, 91]):
            s.rub(a+t, 24+j*4, 290, 1340+61*k, .118-.012*abs(k-2), .36)
        s.rub(b-54, 111, 540, 3720, .05, .75)
        s.rub(b, 68, 750, 1510, .128, .36)
        s.rub((b+c)/2, 125, 350, 955, .091, .22)
        s.flick(c, 126-j*25, (345, 489+74*j, 618, 480), .048, .35)
        s.rub(c, 73, 780, 2030, .084, .51)
        if j:
            s.rub(c+86, 67, 422, 1270, .078, .41)
        s.rub(d, 26, 670, 2870, .124, .54)
        s.knock(d, 681, 25, .21)
        for off in ([53, 122, 192] if j else [62, 148]):
            s.rub(d+off, 25, 340, 1580, .068, .3)
    elif i == 2:
        # Tail opens, beak hits coal. Brittle grit gives way to the finch's answer.
        s.rub(a-43, 72, 460, 2260, .049, .55)
        s.scatter(a, 25, 482, 5+j, .23)
        s.knock(b, 449+47*j, 28, .72)
        s.knock(b+12, 895, 14, .26, True)
        if j:
            s.knock(b+72, 477, 23, .38)
        s.rub(c-52, 73, 490, 2250, .054, .65)
        s.scatter(c, 36, 990, 7, .228)
        s.knock(c, 744-43*j, 65, .234, True)
        s.flick(d, 76+j*16, (938, 1470, 1530-200*j, 1140, 1755), .212, .1)
        if not j:
            s.flick(d+109, 42, (1250, 1577, 916), .102)
        s.rub(1360, 54, 340, 1610, .05, .34)
    else:
        # Clay rubbing on a turntable. The pot tips twice in opposite directions.
        s.knock(a, 286, 42, .6)
        s.rub(a, 51, 285, 1110, .14, .25)
        t = TIMES / (MS/12) - .5
        wobble = np.sin(TAU*t/6)
        s.x += (.038 + .016*wobble)*s.band(168, 505)*np.interp(t, [1,3,8,10], [0,1,1,0])
        for n in range(18):
            s.knock(a+72+n*63+j*8, 334+22*np.sin(n), 12, .097+.048*np.cos(n*.94))
        for k, at in enumerate([b,c]):
            s.rub(at, 72, 290, 987, .072, .41)
            s.knock(at, 335+29*k, 44, .49)
            s.knock(at+23, 551+33*j, 33, .144, True)
            s.flick(at+31, 89+13*j, (242, 342+45*j, 605-108*k, 326), .207, .17)
            if k == j:
                s.knock(at+109, 294, 26, .49)
        s.rub(d-57, 72, 255, 1070, .099)
        s.knock(d, 251-23*j, 44, .64)
    return s.finish()


def run(bank, names, marks, synth):
    desk = ROOT/'.cache/quality/amrudin'/bank
    stage = desk/'renders'
    assets = ROOT/'assets'/bank
    manifest = ROOT/'audio'/f'{bank}.json'
    keys = [(i, j) for i in range(4) for j in range(2)]
    parser = argparse.ArgumentParser(description=bank + ' manual gestures')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--render', action='store_true')
    mode.add_argument('--write', action='store_true')
    parser.add_argument('--preview', action='store_true')
    args = parser.parse_args()

    def file(i, j):
        return f'{bank}-{i}-{j}.mp3'

    def encode(key):
        x = synth(*key)
        subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-f', 'f32le', '-ar', str(RATE),
                        '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame',
                        '-b:a', '96k', '-write_xing', '1', stage/file(*key)],
                       input=x.astype('<f4').tobytes(), check=True)

    if args.render:
        stage.mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(2) as pool:
            list(pool.map(encode, keys))
    source = stage if args.render or args.write else assets
    rows, sounds = [], []
    for i, j in keys:
        x, row = measure(source/file(i, j))
        assert row['ms'] == MS and row['edgeDb'] < -68 and abs(row['dc']) < .0002, row
        assert row['truePeakDb'] < -5 and -19 < row['k50Db'] < -17, row
        row.update(look=i, take=j, atDefaultK50Db=round(k50(x*GAIN*.78), 2), accents=[])
        for frame, action in marks[i]:
            a, b = frame*len(x)//12, (frame+1)*len(x)//12
            part = x[a:b]
            peak = round((a+int(np.argmax(abs(part))))/48, 2)
            assert abs(peak - center(frame)) <= 36, (row['file'], action, peak)
            row['accents'].append(dict(frame=frame, action=action, atMs=center(frame),
                                       peakMs=peak, k50Db=round(k50(part), 2)))
            assert k50(part) > -37, (row['file'], action, k50(part))
        print(row['file'], row['truePeakDb'], row['k50Db'], row['atDefaultK50Db'],
              [round(a['peakMs']-a['atMs']) for a in row['accents']])
        rows.append(row)
        sounds.append(x)
    assert len({r['sha256'] for r in rows}) == 8
    for x, y in zip(sounds[::2], sounds[1::2]):
        assert abs(np.corrcoef(x, y)[0, 1]) < .65 and abs(k50(x) - k50(y)) < .65
    overlap = [train(sounds[i:i+2], 237, 5)*GAIN for i in range(0, 8, 2)]
    worst = round(max(map(true_peak, overlap)), 3)
    assert worst < -6
    result = dict(rate=RATE, kbps=96, channels=1, timelineMs=MS, level=GAIN, names=names,
                  bytes=sum(r['bytes'] for r in rows), overlapPeakDb=worst, takes=rows)
    text = json.dumps(result, indent=2) + '\n'
    if args.preview:
        desk.mkdir(parents=True, exist_ok=True)
        reel(desk/'dry.wav', sounds, 160)
        reel(desk/'overlap.wav', overlap, 255)
    draft = desk/'review.json'
    if args.render:
        draft.write_text(text, encoding='utf8')
    elif args.write:
        if draft.read_text(encoding='utf8') != text:
            raise ValueError('Staged audio changed since review')
        assets.mkdir(parents=True, exist_ok=True)
        for i, j in keys:
            name = file(i, j)
            (assets/name).write_bytes((stage/name).read_bytes())
        manifest.write_text(text, encoding='utf8')
    elif manifest.read_text(encoding='utf8') != text:
        raise ValueError('Deployed audio and manifest disagree')
    print(bank, result['bytes'], 'bytes, overlap peak', worst, 'dBFS')


if __name__ == '__main__':
    run('kiln', NAMES, MARKS, perform)
