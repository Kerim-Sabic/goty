"""48 kHz companion soundstage. Run from the repo root with Python, numpy and ffmpeg."""
import subprocess
import sys
import wave
from functools import lru_cache
from pathlib import Path

import numpy as np

if len(sys.argv) != 3:
    raise SystemExit("Usage: py -3.12 -B tools/companions-mix.py CONTACTS.wav MIX.wav")
source, output = map(Path, sys.argv[1:])
stem = output.with_name(output.stem + "-bed.wav")
ab = output.with_name(output.stem + "-AB.wav")
for dest in [output, stem, ab]:
    if dest.exists():
        raise SystemExit("Choose a new output name. Existing file: " + dest.as_posix())
R = 48000
N = 24 * R
with wave.open(str(source), "rb") as w:
    assert (w.getnframes(), w.getnchannels(), w.getsampwidth(), w.getframerate()) == (N, 1, 2, R)
    contact = np.frombuffer(w.readframes(N), "<i2").astype(np.int32)[:, None]
stage = np.zeros((N, 2))


@lru_cache(None)
def take(name):
    path = Path("assets") / (name + ".mp3")
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-threads", "1", "-filter_threads", "1",
           "-i", str(path), "-ac", "1", "-ar", str(R), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.check_output(cmd), "<f4")


def ease(n):
    return 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n))


def lay(name, at, db, pan, start=0, length=None, attack=.004, release=.009):
    i, a = round(at * R), round(start * R)
    n = len(take(name)) - a if length is None else round(length * R)
    x = take(name)[a:a+n].astype(float)
    assert i >= 0 and i + n <= N and len(x) == n
    u, v = round(attack * R), round(release * R)
    x[:u] *= ease(u)
    x[-v:] *= ease(v)[::-1]
    angle = (pan + 1) * np.pi / 4
    stage[i:i+n] += x[:, None] * (10 ** (db/20) * np.array([np.cos(angle), np.sin(angle)]))


# Two independent outdoor perspectives. A full take per side avoids loop seams.
lay("audio/night-1", 0, -5, -.61, 1, 24, .115, .90)
lay("audio/sky-1",   0, -6,  .61, .90, 24, .13, .94)
lay("audio/sky-2",   0, -6, -.29, 5.94, 3.45, .22, .89)
lay("places/cloudbreak-3", 1.815, -17.0, .39, release=.18)

# The six plinths arrive on video frames 8, 13, 18, 23, 28 and 33.
for i, (paw, db, cloth) in enumerate([(0,-13,1),(1,-14,0),(2,-16,2),(0,-14,2),(1,-13,1),(2,-15,0)]):
    t, p = (8+5*i)/30, (245+286*i)/960-1
    # Put the paw's strongest sample on the reveal, plus sleeve travel just ahead.
    name = f"contact/pip-paw-{paw}"
    lay(name, t - np.argmax(abs(take(name)))/R, db, p, attack=.001)
    rustle = [-23,-31,-27,-24,-30,-23][i]
    lay(f"audio/hand-raised-{cloth}", t-.112, rustle, p*.86, attack=.05, release=.024)

# Water, carriage, coals, snow and surf enter between the paired actions.
for name, at, db, pan in [
    ("places/petalreach-3", 5.61, -15, -.31),
    ("places/meridian-3", 8.82, -19, .26),
    ("places/emberfall-3", 11.88, -16, -.41),
    ("places/frostveil-3", 14.66, -15, .42),
    ("fields/sunken-crown-1", 17.36, -14, -.36),
]:
    lay(name, at, db, pan)

# All six return in one cut at frame 630. A single weight with two softer edges.
lay("contact/pip-paw-1", 20.989, -12, -.38, attack=.001)
lay("contact/pip-paw-2", 21.009, -15,  .50, attack=.001)
lay("audio/object-lands-2", 20.977, -22, -.06)
lay("audio/hand-raised-0", 20.893, -22, -.63, attack=.035)
lay("audio/hand-raised-1", 20.926, -22,  .61, attack=.045)
lay("fields/sunken-crown-0", 20.37, -16.5, -.25)
lay("audio/sky-0", 20.77, -3, .48, 12.93, 3.23, .49, .89)

lay("audio/night-0", 20.83, -18, -.51, 3.45, 3.17, .69, 1.15)

# Give each entire performance the same quiet floor, including the internal rests.
for i in range(6):
    a, b = round((3.6 + 3*i)*R), round((5.27 + 3*i)*R)
    u, v = round(.34*R), round(.41*R)
    quiet = 10**(-6.7/20)
    stage[a-u:b+v] *= np.r_[1-(1-quiet)*ease(u), np.full(b-a, quiet),
                            quiet+(1-quiet)*ease(v)][:, None]

# Quantize the bed first. No gain, fades, pan law, limiter or dither on the mono stem.
bed = np.rint(32768*stage).astype(np.int32)
mix = bed + contact
comparison = np.concatenate([np.repeat(contact, 2, axis=1), mix])
for name, data in [(stem, bed), (output, mix), (ab, comparison)]:
    if np.max(abs(data)) >= 32767:
        raise ValueError("insufficient headroom")
    with wave.open(str(name), "wb") as w:
        w.setparams((2, 2, R, len(data), "NONE", "NONE"))
        w.writeframes(data.astype("<i2").tobytes())
    print(name.as_posix(), len(data), "frames, sample peak %.2f dBFS" % (20*np.log10(np.max(abs(data))/32768)))
