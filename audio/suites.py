"""Master the original long themes. Originals and generation metadata stay private."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

import numpy as np
from scipy.signal import butter, sosfiltfilt

ROOT = Path(__file__).resolve().parents[1]
RATE = 48000
# Times on the uncut master. Slow gain rides leave attacks and short swells alone.
SCORES = {
    "highwater": {
        "title": "Swallows at High Water",
        "source": "29491e2f2f1ecfd305d168d49657f3c9ff929f1b648eb3ff2097944e1ad2be9c",
        "seconds": 108, "span": (.46, 104.6),
        "rides": [(0, 2), (18, 2), (25, -.8), (30, -.8), (38, .3),
                  (45, 2.6), (63, 2.6), (70, -1.3), (89, -1.3), (97, 1.6), (108, 1.6)],
        "trim": 3.5,
    },
    "pocketbell": {
        "title": "Pilot's Pocket Bell",
        "source": "70d513e1e54743297c3ae7a31b0340c1c16f4c3b71c78e4e351b710f94c7f071",
        "seconds": 88, "span": (.10, 86), "join": (72.95, 75.4, .05),
        "rides": [(0, 0), (29, 0), (38, 2.4), (55, 2.4), (63, 0), (72, 0), (75, 2.8), (88, 2.8)],
        "trim": -1.5,
    },
    "skypost": {
        "title": "The Sky Post",
        "source": "8ce73e9d0d418515634bba11f5be0bef2afbb1d06e19f34043a306024fd1a3bf",
        "seconds": 126, "span": (.24, 120.8), "side": .58,
        "rides": [(0, 1), (5, 1), (9, 3.7), (14, .6), (21, .4),
                  (25, -2.2), (29, -2.2), (34, 2.2), (44, 3.2), (48, 2.6),
                  (53, .7), (57, 0), (62, .7), (67, 1.3), (72, -.5), (76, -.5),
                  (80, -1.9), (85, -1.9), (89, 0), (94, 0), (103, .9),
                  (106, -1.1), (110, -.8), (114, 3.1), (119, 3.1), (126, 1.5)],
        "trim": 8.55,
    },
    "watchmaker": {
        "title": "The Watchmaker’s Minute",
        "source": "9c83eebb4e386a2fccc3b9913f19af31b656e21617efa19b95eb2d62ee5addc8",
        "seconds": 128, "span": (0, 124.35), "side": .56,
        # The very quiet string bridge is a separate melody, followed at 64
        # by the full ensemble. Return to the dance gain before that attack.
        "rides": [(0, 3.8), (6, 3.8), (9, 1.9), (15, 1.9), (19, .3), (23, .3),
                  (26, -.6), (30, -.6), (32, -2.3), (35.9, -2.3), (37.7, 2.3),
                  (54.98, 2.3), (56.7, 20), (58.5, 22), (62.9, 22), (64, .3),
                  (67, .3), (72, -1), (79, -1.25), (89, -1.25), (90, 2),
                  (98, 2), (103, 2.7), (112, 2.7), (114, 5), (120, 5),
                  (121, 1), (121.8, 1), (122.22, 12), (123.1, 12), (125, 7), (128, 0)],
        "trim": 11.35,
    },
    "kilnsong": {
        "title": "The Potter’s Dragon",
        "source": "d54a1d2221d8f6dd5fee0e0c9f8a604886f0c43ef32d9dba55440ff3e04eeef4",
        "seconds": 118, "span": (0, 113.55), "side": 0.685,
        # Keep the clay drum below the horn. Bring the bowed section up before the dance.
        "rides": [(0, 9), (1.25, 9), (1.82, -3.5), (5.9, -3.5), (6.57, -2),
                  (7.28, 6), (7.97, -2.5), (13, -2.5), (14.2, -0.2), (18.4, -0.2),
                  (20.4, 1.4), (34.2, 1.4), (38.4, -1.3), (39.3, -3.7), (49.3, -3.7),
                  (53, 0), (54.9, 2), (57.15, 10), (59.7, 10), (60.8, 6),
                  (63, 5.5), (65, 6.5), (68.6, 10), (73.3, 11), (74.9, 9.5),
                  (75.9, -1), (81, -1), (86, 0.65), (91.2, 0.65), (93, -1.35),
                  (96, -2.8), (98.7, -2.8), (101, 1), (102.5, 1.6), (109, 1.6),
                  (111.2, 9), (118, 9)],
        "trim": 0.82,
    },
    "lanternice": {
        "title": "Lanterns Under the Ice",
        "source": "2ab7c883d8e5b49f8aa44191fcede1d5c64fffea5dc53f02a7af67d6ff5fdd2e",
        "seconds": 132, "span": (0, 130.6), "side": 0.755,
        # Retain the bow accents. Soften the high glass response and lift the last lantern.
        "rides": [(0, 0.75), (2.3, 0.75), (3.3, -0.8), (4.62, 0), (7.2, 0),
                  (8.1, 0.8), (10, 0.8), (11.18, -0.9), (12.75, -0.9), (14.6, 1.4),
                  (16.8, 1.4), (18.8, 1.7), (21.25, 1.7), (22.95, -0.85), (25, -0.85),
                  (26.23, 0.6), (37.92, 0.6), (40, 0), (43, 0), (45, 0.6),
                  (48.4, 0.6), (50, 1.15), (53, 1.15), (55, -0.8), (57.25, 0),
                  (59, 1.6), (60.8, -0.35), (69, -0.35), (73, -1.15), (75, -0.5),
                  (78, 0.5), (83.2, 0.5), (86, -1.5), (87.8, 0), (89.8, -1.8),
                  (93.7, -1.8), (96.5, 0.35), (97.8, -1.6), (100, 0), (103, 0.8),
                  (108, 0.8), (109.9, -1.85), (113, -1.85), (114.3, 1.1), (116.8, 4.2),
                  (120, 4.2), (121.5, 2.7), (132, 2.7)],
        "trim": 6.2,
    },
    "tidalkeys": {
        "title": "The Pearl Locksmith",
        "source": "d58409cffffa66cb04ff00fc8c62b38899c09b4f8c67ce76a096630e881b711f",
        "seconds": 139, "span": (0, 134.45), "side": 0.94,
        # Bring the middle strings forward a little. Ease the upper reed without losing the harp between calls.
        "rides": [(0, 2.85), (3.52, 2.85), (4.45, -1.4), (10.6, -1.4), (11.8, -2.1),
                  (15.72, -2.1), (17.85, 0.9), (24.4, 0.9), (25.85, 0.7), (33, 0.7),
                  (36, 0.05), (42, 0.15), (44.6, -2.55), (46.02, 2.3), (53.7, 2.3),
                  (55.12, -0.25), (57.4, -0.25), (59.6, 1.35), (62, 1), (64, 0.4),
                  (67, 1.4), (68.4, -2.5), (70.15, -2.5), (72.2, -1.3), (73.5, 1.1),
                  (75.2, -1.35), (78.6, -1.9), (79.61, -0.4), (81.2, -2), (83.32, -2.3),
                  (85.28, 0.65), (88.6, -0.75), (90.2, 0.65), (91.9, -1.5), (92.9, -1.5),
                  (94.17, 1.1), (104, 1.1), (107, 0.6), (109.8, -1.55), (113.43, -1.55),
                  (115, 0.6), (116.7, 0.6), (118.8, 1.1), (120, 1.1), (122.5, 2.05),
                  (127, 2.05), (128.9, 1.45), (139, 1.45)],
        "trim": -0.56,
    },
}


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def sample(t):
    return round(t * RATE)


def master(root, recipe):
    size = 44 + sample(recipe["seconds"]) * 4
    for f in root.glob("*.wav"):
        if f.stat().st_size == size and digest(f) == recipe["source"]:
            return f
    raise FileNotFoundError("Original missing or changed for " + recipe["title"])


def ff(*args, data=None):
    return subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-threads", "1", *args],
                          input=data, capture_output=True, check=True)


def decode(path):
    raw = ff("-i", path, "-f", "f32le", "-").stdout
    return np.frombuffer(raw, dtype="<f4").reshape(-1, 2)


def shape(x, recipe):
    if x.shape != (sample(recipe["seconds"]), 2):
        raise ValueError("Unexpected sample count")
    # Zero-phase subsonic cleanup before any edit, with matching stereo coefficients.
    filt = butter(2, 18, "highpass", fs=RATE, output="sos")
    y = sosfiltfilt(filt, x, axis=0, padlen=RATE * 2).astype("<f4")
    for (a, ga), (b, gb) in zip(recipe["rides"], recipe["rides"][1:]):
        section = y[sample(a):sample(b)]
        t = np.linspace(0, np.pi, len(section), endpoint=False)
        db = ga + (gb - ga) * .5 * (1 - np.cos(t)) + recipe["trim"]
        section *= (10 ** (db / 20))[:, None]
    start, end = map(sample, recipe["span"])
    if "join" in recipe:
        # Remove excess silence after the last accented beat. Both sides
        # of the join contain only room decay, before the closing bells.
        left, right, n = map(sample, recipe["join"])
        phase = np.linspace(0, np.pi / 2, n)[:, None]
        blend = y[left-n:left] * np.cos(phase) + y[right:right+n] * np.sin(phase)
        out = np.concatenate((y[start:left-n], blend.astype("<f4"), y[right+n:end]))
    else:
        out = y[start:end]
    for n, edge in [(sample(.035), out), (sample(1.05), out[::-1])]:
        edge[:n] *= np.sin(np.linspace(0, np.pi / 2, n))[:, None] ** 2
    if "side" in recipe:
        # Narrow the wide room without cancelling the centered wind melody.
        mid = out.mean(axis=1, keepdims=True)
        out = mid + recipe["side"] * (out - mid)
    return out


def measure(path):
    data = decode(path)
    log = ff("-i", path, "-af", "ebur128=peak=true", "-f", "null", "-").stderr.decode(errors="replace")
    summary = log.rsplit("Summary:", 1)[-1]
    def number(key):
        return float(re.search(key + r":\s+([-.\d]+)", summary)[1])
    power = np.mean(np.square(data, dtype=np.float64))
    fold = 10 * np.log10(np.mean(data.mean(axis=1)**2) / power)
    return dict(bytes=path.stat().st_size, sha256=digest(path), frames=len(data),
                lufs=number("I"), rangeLU=number("LRA"), peakDbTP=number("Peak"),
                foldDb=round(float(fold), 3), correlation=round(float(np.corrcoef(data.T)[0, 1]), 3),
                dc=round(float(np.max(np.abs(data.mean(axis=0, dtype=np.float64)))), 7))


def render(source, out):
    out = out.resolve()
    if not out.is_relative_to((ROOT / ".cache").resolve()):
        raise ValueError("Render to a fresh workspace under .cache")
    out.mkdir(parents=True, exist_ok=False)
    report = []
    for key, recipe in SCORES.items():
        audio = shape(decode(master(source, recipe)), recipe)
        path = out / (key + ".mp3")
        ff("-n", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-",
           "-map_metadata", "-1", "-codec:a", "libmp3lame", "-b:a", "160k", path, data=audio.tobytes())
        row = dict(key=key, title=recipe["title"], **measure(path))
        if len(audio) != row["frames"]:
            raise ValueError("Check encoder padding and gapless playback")
        report.append(row)
        print(row, flush=True)
    (out / "suites.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--render", type=Path, required=True)
    parser.add_argument("--source", type=Path, default=ROOT.parents[1] / "outputs" / "score")
    opts = parser.parse_args()
    render(opts.source, opts.render)
