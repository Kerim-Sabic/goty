"""Witlands dry UI Foley edits. Reads only the private production takes.
Rendering and promotion are separate steps in contact.py.
"""
from functools import lru_cache
from pathlib import Path
import hashlib
import json
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt

SOURCES = Path(__file__).resolve().parents[1] / ".cache/eleven/2027-pass"
RATE = 48000
# For every variant, choose a different physical contact within the selected takes.
# Tuple members are take, attack landmark (ms), edge bandwidth (Hz).
CUTS = {
    "card": ("letter-slip", [(1, 5251, 3450), (2, 784, 3420), (4, 1630, 3020)]),
    "slip": ("letter-slip", [(1, 538, 3710), (1, 444, 3590), (4, 1442, 3620)]),
    "palm": ("letter-caught", [(4, 1026, 2680), (4, 1026, 2250), (4, 1026, 3060)]),
    "key": ("maple-key", [(3, 89, 4750), (1, 821, 4950), (3, 487, 4080)]),
    "china": ("enamel-seat", [(1, 64, 3950), (3, 47, 4240), (1, 1819, 3600)]),
    "cover": ("folio-fold", [(4, 853, 3750), (2, 205, 3230), (4, 937, 3540)]),
    "coat": ("cloak-catch", [(3, 188, 3970), (2, 354, 3450), (3, 363, 4180)]),
    "peg": ("walnut-stop", [(1, 943, 2200), (3, 734, 1800), (3, 1833, 1630)]),
}
# Each row adds a few selected physical layers to the original resonator.
# Anchor time (ms), weight at equal K50, tail damping (ms), source variation.
LAYERS = {
    "key-catch": (0, [("palm", 10, .38, 16, 0), ("card", 28, .73, 46, 0), ("peg", 16, .57, 49, 1)]),
    "key-slip": (0, [("slip", 45, .46, 43, 0), ("coat", 16, .18, 19, 1), ("peg", 10, .66, 29, 1)]),
    "nav-map": (.76, [("peg", 10, .42, 35, 1), ("cover", 50, .47, 68, 0)]),
    "nav-play": (.81, [("key", 6, .31, 20, 0), ("peg", 15, .46, 36, 0)]),
    "nav-crew": (.85, [("peg", 8, .52, 34, 1), ("china", 68, .41, 40, 0)]),
    "nav-hero": (.64, [("coat", 15, .53, 62, 0), ("key", 79, .23, 36, 2)]),
    "key-soft": (0, [("peg", 10, .75, 24, 0), ("key", 6, .34, 16, 2)]),
    "key-primary": (0, [("peg", 13, .93, 43, 0), ("china", 6, .48, 28, 1)]),
    "key-card": (0, [("coat", 6, .34, 26, 1), ("peg", 29, .80, 33, 1)]),
    "key-mode": (0, [("china", 6, .63, 19, 0), ("key", 20, .20, 13, 2)]),
    "key-info": (0, [("china", 7, .45, 38, 0), ("cover", 56, .78, 53, 1)]),
    "key-clasp": (0, [("coat", 11, .85, 56, 0), ("china", 52, .44, 36, 0)]),
    "key-plot": (0, [("peg", 11, .84, 23, 1), ("cover", 13, .28, 22, 2)]),
    "key-review": (0, [("key", 7, .42, 24, 1), ("cover", 40, .55, 40, 0)]),
    "key-dismiss": (0, [("coat", 9, .60, 32, 2), ("peg", 29, .84, 23, 0)]),
    "key-toggle": (0, [("key", 7, .35, 14, 1), ("china", 32, .80, 24, 0)]),
    "key-social": (0, [("peg", 10, .85, 36, 1), ("peg", 68, .62, 42, 2)]),
}


@lru_cache(None)
def load(name, take):
    file = SOURCES / name / f"{take}.mp3"
    checks = json.loads(Path(__file__).with_name("foley-sources.json").read_text())
    if hashlib.sha256(file.read_bytes()).hexdigest() != checks[name][str(take)]:
        raise ValueError(f"Source master differs for {name} take {take}")
    data = subprocess.check_output(["ffmpeg", "-v", "error", "-nostdin", "-i", file, "-ar", str(RATE),
                                    "-ac", "1", "-f", "f32le", "-"])
    return np.frombuffer(data, "<f4").astype(np.float64)


def layer(kind, variant, landmark, until, length):
    name, cuts = CUTS[kind]
    take, peak, cutoff = cuts[variant]
    raw = load(name, take)
    # Start just before the impact. Preserve more of the moving paper than
    # the isolated switch transients. Tail length follows the new material.
    ms = np.arange(length)/48
    lead = max(0, landmark - (60 if kind in {"cover", "slip"} else 17))
    start = (peak - landmark)*48
    if not 0 <= peak*48 < len(raw):
        raise ValueError((kind, take, peak))
    samples = np.zeros(length)
    lo, hi = max(0, -start), min(length, len(raw)-start)
    samples[lo:hi] = raw[start+lo:start+hi]
    samples *= np.sin(np.clip((ms-lead)/min(4, landmark), 0, 1)*np.pi/2)**2
    samples *= np.exp(-np.maximum(ms-landmark, 0)/until)
    samples = sosfilt(butter(3, [100, cutoff], "bandpass", fs=RATE, output="sos"), samples)
    # A soft knee prevents a single bright sample dominating the voice.
    soft = np.tanh(1.8*samples/np.max(abs(samples)))
    if kind == "peg" and variant != 0:
        # A common soundboard behind each softer click.
        return .51*soft+.69*layer(kind, 0, landmark, until, length)
    return soft


def render(name, variant, body, k50, target):
    weight, layers = LAYERS[name]
    wave = weight*body*10**(-k50(body)/20) if weight else np.zeros_like(body)
    for kind, delay, gain, damping, offset in layers:
        x = layer(kind, (variant+offset)%3, delay, damping, len(body))
        wave += gain*x*10**(-k50(x)/20)
    t = np.arange(len(wave))/48
    # Give the MP3 transform a guard at both ends, then DC block at 76 Hz.
    wave *= np.sin(np.clip((t-4.5)/1.5, 0, 1)*np.pi/2)**2
    wave = np.tanh(.32*wave)
    wave = sosfilt(butter(2, 76, "highpass", fs=RATE, output="sos"), wave)
    wave *= np.sin(np.minimum(t[::-1]/min(30, t[-1]*.23), 1)*np.pi/2)**2
    wave *= 10**((target-k50(wave))/20)
    # A 1 ms guard on these two attacks keeps transform pre-echo off sample 0.
    if variant == 1 and name in {"nav-play", "key-card"}:
        wave = np.pad(wave[:-48], (48, 0))
    return wave
