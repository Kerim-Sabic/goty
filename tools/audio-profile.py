"""Read-only acoustic census of every audio file the Witlands app ships.

Run from the game root with a Python that has NumPy and SciPy:
    py -3.12 tools/audio-profile.py            # census, writes .cache/quality/claude/audio-profile/
    py -3.12 tools/audio-profile.py --check    # exit 1 when an actionable defect is found

Shipped means: referenced by a require() of an audio file anywhere under src/,
App.tsx or index.ts, resolved on disk. The set is rebuilt on every run, so new
assets are measured as soon as code references them. Audio under assets/ that
no code references is listed separately. Nothing is written outside the
scratch folder, no audio is modified, and no service is called. One worker.
"""
import argparse
import csv
import hashlib
import json
import math
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import lfilter, resample_poly, stft

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".cache/quality/claude/audio-profile"
AUDIO = ("mp3", "wav", "m4a", "aac", "ogg", "opus", "flac", "caf", "webm")
VERSION = "2027-01-01.2"
EPS = 1e-12

# Thresholds. Each defect rule cites one of these.
TRUE_PEAK_MAX = -1.0          # dBTP; lossy decoders add overs above this
CLIP = 32767 / 32768          # a decoded sample at or past full scale
DC_MAX = 0.001                # linear mean, about -60 dBFS
DC_HARD = 0.01                # a mean this large is a defect whatever its cause (-40 dBFS)
DC_LINE_DB = 10.0             # 0 Hz bin this far above the median 0-20 Hz continuum: a steady offset
DC_LINE_MIN_BINS = 3          # below this many bins in (0, 20] Hz the line test is unsupported
SUBSONIC_NOTE_PCT = 5.0       # share of non-DC energy below 20 Hz worth a review note
ONESHOT_LEAD_MAX_MS = 25.0    # silence before a one-shot reads as input lag
EDGE_REL_DB = -30.0           # last/first 5 ms this close to the active RMS: a hard cut
MONO_LOSS_MAX_DB = -3.0       # fold-down power change worse than this
DECLARED_TOLERANCE_MS = 25.0  # code-declared duration vs decoded
OUTLIER_Z = 3.5               # robust z (median / 1.4826 MAD) inside a family
SPREAD_MAX_DB = 3.0           # level spread between takes of one cue


def db(v):
    return 20 * math.log10(max(float(v), EPS))


def pdb(v):
    return 10 * math.log10(max(float(v), EPS))


def r(v, n=2):
    return None if v is None or (isinstance(v, float) and not math.isfinite(v)) else round(float(v), n)


# ---------------------------------------------------------------- discovery

def discover(root=ROOT):
    """Audio files required by app code, with the code files that reference them."""
    pattern = re.compile(r"require\(\s*['\"]([^'\"]+\.(?:%s))['\"]\s*\)" % "|".join(AUDIO), re.I)
    sources = [p for p in (root / "src").rglob("*") if p.suffix in (".ts", ".tsx", ".js", ".jsx")]
    sources += [p for p in (root / "App.tsx", root / "index.ts") if p.is_file()]
    refs, missing = {}, []
    for src in sorted(sources):
        text = src.read_text(encoding="utf8", errors="replace")
        for m in pattern.finditer(text):
            path = (src.parent / m.group(1)).resolve()
            rel = path.relative_to(root.resolve()).as_posix() if path.is_relative_to(root.resolve()) else str(path)
            if not path.is_file():
                missing.append([rel, src.relative_to(root).as_posix()])
                continue
            refs.setdefault(rel, set()).add(src.relative_to(root).as_posix())
    on_disk = {p.relative_to(root).as_posix() for p in (root / "assets").rglob("*")
               if p.is_file() and p.suffix.lstrip(".").lower() in AUDIO}
    unreferenced = sorted(on_disk - set(refs))
    return {k: sorted(v) for k, v in sorted(refs.items())}, sorted(missing), unreferenced


def family(rel):
    """(family, cue, take) from the shipped naming scheme."""
    parts = rel.split("/")
    folder, stem = parts[-2], Path(parts[-1]).stem
    if folder == "music":
        return "music", stem, 0
    m = re.match(r"^(.*?)-(\d+)$", stem)
    cue, take = (m.group(1), int(m.group(2))) if m else (stem, 0)
    if folder in ("harbor", "keeper", "kiln", "ridge", "station", "winter"):
        return "materials", folder, int(stem.split("-")[1]) * 2 + take
    if folder == "audio":
        return "bank", cue, take
    return folder, cue, take


# ---------------------------------------------------------- runtime context

def runtime(root=ROOT):
    """Declared loops, durations and default-mix gains, parsed from source literals.
    A literal that cannot be found leaves the value as None (reported unsupported)."""
    ctx = {"loops": {}, "declaredMs": {}, "gain": {}, "notes": []}
    specs = root / "sounds.json"
    if specs.is_file():
        for cue, spec in json.loads(specs.read_text(encoding="utf8")).items():
            ctx["loops"][cue] = bool(spec.get("loop"))
            if spec.get("loop") and spec.get("seconds"):
                ctx["declaredMs"][("bank", cue)] = float(spec["seconds"]) * 1000
    field = root / "src/fieldScore.ts"
    if field.is_file():
        text = field.read_text(encoding="utf8")
        for m in re.finditer(r"durationMs:\s*(\d+),\s*source:[^']*'\.\./(assets/(?:fields|places)/[\w.-]+)'", text):
            ctx["declaredMs"][m.group(2)] = float(m.group(1))
        for m in re.finditer(r"key:\s*'([\w-]+)',\s*level:\s*([\d.]+)", text):
            for family in ("fields", "places"):
                ctx["gain"][(family, m.group(1))] = float(m.group(2))
    sound = (root / "src/sound.ts").read_text(encoding="utf8") if (root / "src/sound.ts").is_file() else ""
    contact = (root / "src/contact.ts").read_text(encoding="utf8") if (root / "src/contact.ts").is_file() else ""
    # The music target has lived in score.ts and in scoreEnvelope.ts: read both.
    score = "".join((root / "src" / n).read_text(encoding="utf8") for n in ("score.ts", "scoreEnvelope.ts")
                    if (root / "src" / n).is_file())
    levels = {}
    m = re.search(r"contactGain:Record<string,number>=\{(.*?)\}", contact, re.S)
    if m:
        levels.update({k: float(v) for k, v in re.findall(r"'([\w-]+)':\s*([\d.]+)", m.group(1))})
    m = re.search(r"const levels:Record<string,number>=\{(.*?)\}", sound, re.S)
    if m:
        levels.update({k: float(v) for k, v in re.findall(r"'?([\w-]+)'?:\s*([\d.]+)", m.group(1).replace("...contactGain", ""))})
    eff = re.search(r"effectGain\s*=\s*([\d.]+)", sound)
    cheer = re.search(r"cheers\[name\]\?([\d.]+)", sound)
    default = re.search(r"\(loop\?([\d.]+):([\d.]+)\)", sound)
    music = re.search(r"quiet\?[\d.]+:([\d.]+)", score)
    if eff and default:
        e, loop_d, shot_d = float(eff.group(1)), float(default.group(1)), float(default.group(2))
        for cue, is_loop in ctx["loops"].items():
            base = levels.get(cue, loop_d if is_loop else shot_d)
            ctx["gain"][("bank", cue)] = base * (1 if is_loop else e)
        for cue, v in levels.items():
            if cue not in ctx["loops"]:
                ctx["gain"][("contact", cue)] = v * e
        if cheer:
            ctx["gain"]["materials"] = float(cheer.group(1)) * e
    else:
        ctx["notes"].append("sound.ts gain literals not found: runtime gain unsupported for effects")
    if music:
        ctx["gain"]["music"] = float(music.group(1))
    else:
        ctx["notes"].append("music target (quiet?a:b) not found in score.ts or scoreEnvelope.ts")
    ctx["notes"].append("Gains are default mix (effects 1, ambience 1, not ducked, not quiet), read from "
                        "source literals; random pitch and per-call strength are not modelled.")
    return ctx


def gain_for(ctx, fam, cue):
    g = ctx["gain"].get((fam, cue))
    if g is None and fam == "materials":
        g = ctx["gain"].get("materials")
    if g is None and fam == "music":
        g = ctx["gain"].get("music")
    return g


# ------------------------------------------------------------------- decode

def probe(path):
    out = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "stream=codec_name,sample_rate,channels,bit_rate,duration:format=duration,bit_rate,format_name",
        "-of", "json", str(path)]))
    if len(out.get("streams", [])) != 1:
        raise ValueError("expected exactly one audio stream")
    s = out["streams"][0]
    return dict(codec=s["codec_name"], rate=int(s["sample_rate"]), channels=int(s["channels"]),
                bitrate=int(s.get("bit_rate") or out["format"].get("bit_rate") or 0),
                container=out["format"]["format_name"], probedMs=float(out["format"].get("duration", 0)) * 1000)


def decode(path, rate, channels):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-xerror", "-nostdin", "-threads", "1",
                                   "-i", str(path), "-f", "f32le", "-acodec", "pcm_f32le", "-"])
    x = np.frombuffer(raw, "<f4").astype(np.float64)
    if len(x) % channels:
        raise ValueError("decoded length is not a whole number of frames")
    return x.reshape(-1, channels), hashlib.sha256(raw).hexdigest()


# ------------------------------------------------------------------ metrics

def biquad_shelf(rate):
    # ITU-R BS.1770-4 K-weighting, computed for any rate (equal to the
    # published 48 kHz coefficients at 48 kHz).
    f0, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = math.tan(math.pi * f0 / rate)
    vh = 10 ** (g / 20)
    vb = vh ** 0.4996667741545416
    a0 = 1 + k / q + k * k
    b = [(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0]
    a = [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]
    f1, q1 = 38.13547087602444, 0.5003270373238773
    k1 = math.tan(math.pi * f1 / rate)
    a1 = [1, 2 * (k1 * k1 - 1) / (1 + k1 / q1 + k1 * k1), (1 - k1 / q1 + k1 * k1) / (1 + k1 / q1 + k1 * k1)]
    return (b, a), ([1, -2, 1], a1)


def kweight(x, rate):
    (b1, a1), (b2, a2) = biquad_shelf(rate)
    return lfilter(b2, a2, lfilter(b1, a1, x, axis=0), axis=0)


def block_loudness(y, rate, seconds, hop):
    """Per-block loudness (LUFS) of K-weighted frames, summing channel power (weights 1)."""
    n, step = int(round(seconds * rate)), int(round(hop * rate))
    if len(y) < n:
        return np.array([])
    power = np.cumsum(np.r_[np.zeros((1, y.shape[1])), y * y], axis=0)
    starts = np.arange(0, len(y) - n + 1, step)
    z = (power[starts + n] - power[starts]) / n
    return -0.691 + 10 * np.log10(np.maximum(z.sum(axis=1), EPS))


def integrated(y, rate):
    blocks = block_loudness(y, rate, .4, .1)
    if not len(blocks):
        return None
    gated = blocks[blocks > -70]
    if not len(gated):
        return -math.inf
    power = 10 ** ((gated + .691) / 10)
    rel = -0.691 + 10 * math.log10(power.mean()) - 10
    final = gated[gated > rel]
    return -0.691 + 10 * math.log10((10 ** ((final + .691) / 10)).mean())


def loudness_range(y, rate):
    st = block_loudness(y, rate, 3.0, .1)
    if len(st) < 2:
        return None
    st = st[st > -70]
    if not len(st):
        return None
    rel = -0.691 + 10 * math.log10((10 ** ((st + .691) / 10)).mean()) - 20
    st = st[st > rel]
    return float(np.percentile(st, 95) - np.percentile(st, 10)) if len(st) > 1 else 0.0


def true_peak(x, loop):
    # BS.1770-4 Annex 2 style: 4x oversampling with a long windowed sinc.
    up = resample_poly(x, 4, 1, axis=0, window=("kaiser", 9), padtype="wrap" if loop else "constant")
    return db(np.max(np.abs(up)))


def spectrum(mono, rate):
    if len(mono) < 2048:
        mono = np.r_[mono, np.zeros(2048 - len(mono))]
    f, _, z = stft(mono, rate, window="hann", nperseg=2048, noverlap=1536, boundary=None, padded=False)
    p = np.abs(z) ** 2
    frame = p.sum(axis=0)
    keep = frame > frame.max() * 1e-4 if frame.max() > 0 else frame > 0
    if not keep.any():
        return None, None, None, None
    spec = p[:, keep].sum(axis=1)
    cum = np.cumsum(spec) / spec.sum()
    centroid = float((f * spec).sum() / spec.sum())
    return centroid, float(f[np.searchsorted(cum, .85)]), float(f[np.searchsorted(cum, .99)]), (f, p)


def onsets(spec, rate, seconds):
    """Spectral-flux onsets per second (heuristic; 512-sample hop, 50 ms refractory)."""
    if spec is None or seconds < 1.0:
        return None
    f, p = spec
    mag = np.log1p(1000 * np.sqrt(p))
    flux = np.maximum(np.diff(mag, axis=1), 0).sum(axis=0)
    if not len(flux) or flux.max() <= 0:
        return 0.0
    hop = 512 / rate
    w = max(3, int(round(.15 / hop)))
    med = np.array([np.median(flux[max(0, i - w):i + w + 1]) for i in range(len(flux))])
    thr = med + 1.5 * np.median(np.abs(flux - np.median(flux))) + .05 * flux.max()
    count, last = 0, -1e9
    for i in range(1, len(flux) - 1):
        if flux[i] > thr[i] and flux[i] >= flux[i - 1] and flux[i] >= flux[i + 1] and (i - last) * hop >= .05:
            count, last = count + 1, i
    return count / seconds


def dc_line(x, rate, fmax=20.0):
    """Per channel: (0 Hz line over the median (0, fmax] Hz bin, in dB or None; % of non-DC energy in (0, fmax] Hz).

    A steady offset is a spectral line at 0 Hz, far above the neighbouring bins. A file mean
    that comes from infrasonic programme (a swell, a whoosh) sits inside a continuum of low
    bins. Unwindowed periodogram over the whole file, bins at multiples of 1/duration."""
    f = np.fft.rfftfreq(len(x), 1 / rate)
    k = np.flatnonzero((f > 0) & (f <= fmax))
    lines, shares = [], []
    for c in range(x.shape[1]):
        p = np.abs(np.fft.rfft(x[:, c])) ** 2
        rest = float(p[1:].sum())
        shares.append(r(100 * float(p[k].sum()) / rest, 3) if rest > 0 else None)
        if len(k) < DC_LINE_MIN_BINS:
            lines.append(None)
        else:
            lines.append(r(10 * math.log10(max(float(p[0]), EPS) / max(float(np.median(p[k])), EPS)), 1))
    return lines, shares


def frame_rms(mono, rate, ms=20):
    n = max(1, int(rate * ms / 1000))
    usable = len(mono) // n * n
    if usable == 0:
        return np.array([])
    return np.sqrt((mono[:usable].reshape(-1, n) ** 2).mean(axis=1))


def edges(mono, rate, level):
    idx = np.flatnonzero(np.abs(mono) >= level)
    if not len(idx):
        return None, None
    return idx[0] * 1000 / rate, (len(mono) - 1 - idx[-1]) * 1000 / rate


def seam(x, rate):
    """Loop join measures on the wrapped signal: last 50 ms followed by first 50 ms."""
    w = int(rate * .05)
    mono = x.mean(axis=1)
    join = np.r_[mono[-w:], mono[:w]]
    jump = abs(mono[0] - mono[-1])
    typical = np.percentile(np.abs(np.diff(join)), 99.9)
    level = abs(db(np.sqrt(np.mean(mono[:w] ** 2))) - db(np.sqrt(np.mean(mono[-w:] ** 2))))
    around = db(np.sqrt(np.mean(join[w - rate // 200:w + rate // 200] ** 2))) - db(np.sqrt(np.mean(join ** 2)))
    a = np.abs(np.fft.rfft(mono[-w:] * np.hanning(w)))
    b = np.abs(np.fft.rfft(mono[:w] * np.hanning(w)))
    tilt = float(np.dot(a, b) / max(np.linalg.norm(a) * np.linalg.norm(b), EPS))
    # The same level step measured at 64 interior points: a loop that moves
    # a lot inside should not be blamed for moving as much at its join.
    inner = []
    for k in np.linspace(w, len(mono) - w, 66).astype(int)[1:-1]:
        inner.append(abs(db(np.sqrt(np.mean(mono[k:k + w] ** 2))) - db(np.sqrt(np.mean(mono[k - w:k] ** 2)))))
    p95 = float(np.percentile(inner, 95)) if inner else None
    return dict(seamJump=r(jump, 5), seamRatio=r(jump / max(typical, EPS), 3), seamLevelDb=r(level),
                seamInteriorP95Db=r(p95), seamDipDb=r(around), seamSpectralSimilarity=r(tilt, 3))


def fingerprint(mono, rate):
    """32 log bands x 48 time slices, normalised: near-duplicate detection only."""
    f, _, z = stft(mono if len(mono) >= 1024 else np.r_[mono, np.zeros(1024 - len(mono))],
                   rate, nperseg=1024, noverlap=512, boundary=None, padded=False)
    p = np.abs(z) ** 2
    edges_hz = np.geomspace(60, min(16000, rate / 2), 33)
    bands = np.array([p[(f >= lo) & (f < hi)].sum(axis=0) for lo, hi in zip(edges_hz[:-1], edges_hz[1:])])
    t = np.linspace(0, bands.shape[1], 49).astype(int)
    grid = np.array([bands[:, a:max(a + 1, b)].mean(axis=1) for a, b in zip(t[:-1], t[1:])]).T
    g = np.log10(grid + 1e-10)
    # Remove each band's average so a shared spectral tilt alone cannot match.
    g = g - g.mean(axis=1, keepdims=True)
    v = g.ravel()
    return v / max(np.linalg.norm(v), EPS)


def measure(rel, info, x, pcm_hash, loop, declared, root=ROOT):
    rate, ch = info["rate"], info["channels"]
    mono = x.mean(axis=1)
    n = len(x)
    seconds = n / rate
    row = dict(file=rel, codec=info["codec"], container=info["container"], rate=rate, channels=ch,
               bitrate=info["bitrate"], bytes=(root / rel).stat().st_size, samples=n,
               durationMs=r(seconds * 1000, 1), probedMs=r(info["probedMs"], 1), loop=loop,
               pcmSha256=pcm_hash, unsupported={})
    un = row["unsupported"]
    peak = float(np.max(np.abs(x))) if n else 0.0
    row["samplePeakDb"] = r(db(peak))
    row["truePeakDb"] = r(true_peak(x, loop)) if n else None
    row["clippedSamples"] = int(np.count_nonzero(np.abs(x) >= CLIP))
    row["dc"] = [r(v, 6) for v in x.mean(axis=0)]  # raw per-channel mean, always kept
    row["dcLineDb"], row["subsonicPct"] = dc_line(x, rate) if n else ([None] * ch, [None] * ch)
    if any(v is None for v in row["dcLineDb"]):
        un["dcLineDb"] = "fewer than %d bins in (0, 20] Hz (shorter than %.0f ms): the raw mean rule applies" % (
            DC_LINE_MIN_BINS, 1000 * DC_LINE_MIN_BINS / 20)
    rms = math.sqrt(float(np.mean(x * x))) if n else 0.0
    row["rmsDb"] = r(db(rms))
    fr = frame_rms(mono, rate)
    active = fr[fr > peak * 10 ** (-40 / 20)] if len(fr) else fr
    arms = math.sqrt(float(np.mean(active ** 2))) if len(active) else rms
    row["activeRmsDb"] = r(db(arms))
    row["crestDb"] = r(db(peak) - db(arms))
    y = kweight(x, rate)
    lufs = integrated(y, rate)
    row["integratedLufs"] = r(lufs) if lufs is not None else None
    if lufs is None:
        un["integratedLufs"] = "shorter than one 400 ms gating block"
    mom = block_loudness(y, rate, .4, .1)
    row["momentaryMaxLufs"] = r(mom.max()) if len(mom) else None
    if not len(mom):
        un["momentaryMaxLufs"] = "shorter than 400 ms"
    st = block_loudness(y, rate, 3.0, .1)
    row["shortTermMaxLufs"] = r(st.max()) if len(st) else None
    if not len(st):
        un["shortTermMaxLufs"] = "shorter than 3 s"
    lra = loudness_range(y, rate)
    row["loudnessRangeLu"] = r(lra) if lra is not None else None
    if lra is None:
        un["loudnessRangeLu"] = "needs more than 3 s of programme"
    # Short cues: peak 50 ms K-weighted energy (same measure as tools/sound-audit.py).
    w50 = max(1, rate // 20)
    e = np.cumsum(np.r_[0, (y * y).sum(axis=1)])
    row["k50Db"] = r(pdb(np.max(e[w50:] - e[:-w50]) / w50)) if n > w50 else r(pdb(e[-1] / max(n, 1)))
    centroid, r85, r99, spec = spectrum(mono, rate)
    row["centroidHz"], row["rolloff85Hz"], row["rolloff99Hz"] = r(centroid, 0), r(r85, 0), r(r99, 0)
    dens = onsets(spec, rate, seconds)
    row["onsetsPerSecond"] = r(dens)
    if dens is None:
        un["onsetsPerSecond"] = "needs at least 1 s"
    # Noise floor: 10th percentile of 20 ms frame RMS among frames above digital silence.
    live = fr[fr > 1e-6] if len(fr) else fr
    row["digitalSilencePct"] = r(100 * (1 - len(live) / max(len(fr), 1)), 1)
    if len(live) >= 10:
        row["noiseFloorDb"] = r(db(np.percentile(live, 10)))  # p10 frame level: a noise floor only where the file pauses
        row["floorToActiveDb"] = r(db(arms) - db(np.percentile(live, 10)))
    else:
        row["noiseFloorDb"] = row["floorToActiveDb"] = None
        un["noiseFloorDb"] = "fewer than 10 non-silent 20 ms frames"
    lead, tail = edges(mono, rate, 10 ** (-60 / 20))
    row["leadMs"], row["tailMs"] = r(lead, 1), r(tail, 1)
    lead_rel, tail_rel = edges(mono, rate, peak * 10 ** (-40 / 20)) if peak else (None, None)
    row["attackMs"], row["releaseMs"] = r(lead_rel, 1), r(tail_rel, 1)
    w5 = max(1, rate // 200)
    row["headRelDb"] = r(db(np.sqrt(np.mean(mono[:w5] ** 2))) - db(arms))
    row["endRelDb"] = r(db(np.sqrt(np.mean(mono[-w5:] ** 2))) - db(arms))
    row["edgeSampleDb"] = r(db(max(abs(mono[0]), abs(mono[-1]))))
    row["firstSampleRelPeakDb"] = r(db(abs(mono[0])) - db(peak)) if peak else None
    row["lastSampleRelPeakDb"] = r(db(abs(mono[-1])) - db(peak)) if peak else None
    if ch == 2:
        L, R = x[:, 0], x[:, 1]
        corr = float(np.dot(L, R) / max(math.sqrt(np.dot(L, L) * np.dot(R, R)), EPS))
        side, mid = (L - R) / 2, (L + R) / 2
        row["stereoCorrelation"] = r(corr, 3)
        row["sideToMidDb"] = r(pdb(np.mean(side ** 2)) - pdb(np.mean(mid ** 2)))
        row["monoFoldLossDb"] = r(pdb(np.mean(mid ** 2)) - pdb((np.mean(L * L) + np.mean(R * R)) / 2))
        row["channelBalanceDb"] = r(pdb(np.mean(L * L)) - pdb(np.mean(R * R)))
        # Fraction of 20 ms frames with negative L/R correlation.
        k = rate // 50
        m = len(L) // k * k
        if m:
            a, b = L[:m].reshape(-1, k), R[:m].reshape(-1, k)
            num = (a * b).sum(axis=1)
            den = np.sqrt((a * a).sum(axis=1) * (b * b).sum(axis=1))
            ok = den > 1e-9
            row["antiphaseFramesPct"] = r(100 * float(np.mean(num[ok] / den[ok] < 0)) if ok.any() else 0, 1)
    else:
        for key in ("stereoCorrelation", "sideToMidDb", "monoFoldLossDb", "channelBalanceDb", "antiphaseFramesPct"):
            row[key] = None
            un[key] = "mono file: single channel"
    if loop:
        row.update(seam(x, rate))
    else:
        un["seam"] = "not played as a loop"
    row["declaredMs"] = r(declared, 1) if declared is not None else None
    return row, fingerprint(mono, rate)


# ----------------------------------------------------------- family review

def robust(values):
    v = np.array([x for x in values if x is not None and math.isfinite(x)], dtype=float)
    if len(v) < 4:
        return None
    med = float(np.median(v))
    mad = float(np.median(np.abs(v - med))) * 1.4826
    return med, max(mad, 1e-6)


OUTLIER_KEYS = {
    "level": "effectiveLevel",
    "truePeakDb": "truePeakDb",
    "centroidHz": "centroidHz",
    "noiseFloorDb": "noiseFloorDb",
    "crestDb": "crestDb",
    "leadMs": "leadMs",
    "loudnessRange": "loudnessRangeLu",
    "shortTermMax": "shortTermMaxLufs",
}
MATERIAL = {"level": 3, "truePeakDb": 2, "centroidHz": 400, "noiseFloorDb": 6, "crestDb": 4, "leadMs": 15,
            "loudnessRange": 4, "shortTermMax": 3}
# The bank mixes 46 different sounds on purpose: compare only technical
# measures there. Timbre and level are compared inside like-for-like families.
FAMILY_KEYS = {"bank": ("noiseFloorDb", "leadMs"),
               "contact": ("level", "truePeakDb", "noiseFloorDb", "leadMs")}


def review(rows, fingerprints, ctx):
    defects, notes = [], []

    major = {"clipping", "true peak", "mono compatibility", "loop seam", "declared duration", "duplicate audio", "late start"}

    def add(kind, file, evidence, rule, severity="defect"):
        if severity == "defect":
            defects.append(dict(kind=kind, severity="major" if kind in major else "minor", file=file, evidence=evidence, rule=rule))
        else:
            notes.append(dict(kind=kind, file=file, evidence=evidence, rule=rule))

    for row in rows:
        f = row["file"]
        if row["clippedSamples"]:
            add("clipping", f, f"{row['clippedSamples']} decoded samples at or past full scale",
                "any decoded sample >= 32767/32768")
        if row["truePeakDb"] is not None and row["truePeakDb"] > TRUE_PEAK_MAX:
            add("true peak", f, f"{row['truePeakDb']} dBTP", f"> {TRUE_PEAK_MAX} dBTP")
        # DC: the raw mean must exceed DC_MAX. It is a defect when it is a steady offset (a 0 Hz
        # line), when the line test is unsupported, or when it exceeds DC_HARD. Otherwise the
        # mean comes from infrasonic programme and is reported for review with its raw numbers.
        offsets, infrasonic = [], []
        for c, v in enumerate(row["dc"]):
            if abs(v) <= DC_MAX:
                continue
            line = row["dcLineDb"][c]
            (offsets if abs(v) > DC_HARD or line is None or line >= DC_LINE_DB else infrasonic).append(c)
        if offsets:
            c = max(offsets, key=lambda i: abs(row["dc"][i]))
            line = row["dcLineDb"][c]
            add("DC offset", f, f"mean {row['dc'][c]} (channel {c}), 0 Hz line "
                + (f"{line} dB over the 0-20 Hz continuum" if line is not None else "test unsupported (file too short)"),
                f"|mean| > {DC_MAX} and (0 Hz line >= {DC_LINE_DB} dB, line test unsupported, or |mean| > {DC_HARD})")
        elif infrasonic:
            c = max(infrasonic, key=lambda i: abs(row["dc"][i]))
            add("mean from infrasonic content", f, f"mean {row['dc'][c]} (channel {c}), 0 Hz line only "
                f"{row['dcLineDb'][c]} dB over the 0-20 Hz continuum, {row['subsonicPct'][c]} % of energy below 20 Hz",
                f"|mean| > {DC_MAX} but no 0 Hz line (< {DC_LINE_DB} dB) and |mean| <= {DC_HARD}", "note")
        sub = max((v for v in row["subsonicPct"] if v is not None), default=None)
        if sub is not None and sub > SUBSONIC_NOTE_PCT:
            add("subsonic energy", f, f"{sub} % of non-DC energy below 20 Hz", f"> {SUBSONIC_NOTE_PCT} %", "note")
        if row["monoFoldLossDb"] is not None and row["monoFoldLossDb"] < MONO_LOSS_MAX_DB:
            add("mono compatibility", f, f"fold-down {row['monoFoldLossDb']} dB, correlation {row['stereoCorrelation']}",
                f"power change < {MONO_LOSS_MAX_DB} dB")
        if not row["loop"]:
            # Material cheers are placed on animation pose times by audio/<realm>.py: their lead is intended.
            if row["leadMs"] is not None and row["leadMs"] > ONESHOT_LEAD_MAX_MS and row["fam"] not in ("music", "fields", "places", "materials"):
                add("late start", f, f"{row['leadMs']} ms before -60 dBFS", f"> {ONESHOT_LEAD_MAX_MS} ms for a one-shot")
            if row["lastSampleRelPeakDb"] is not None and row["lastSampleRelPeakDb"] > EDGE_REL_DB:
                add("hard end", f, f"last sample {row['lastSampleRelPeakDb']} dB below peak; last 5 ms {row['endRelDb']} dB vs active RMS",
                    f"last sample within {-EDGE_REL_DB:.0f} dB of the peak: a step to silence")
            elif row["endRelDb"] is not None and row["endRelDb"] > EDGE_REL_DB:
                add("abrupt release", f, f"last 5 ms at {row['endRelDb']} dB vs active RMS, last sample {row['lastSampleRelPeakDb']} dB below peak",
                    f"last 5 ms > {EDGE_REL_DB} dB vs active RMS", "note")
            if row["firstSampleRelPeakDb"] is not None and row["firstSampleRelPeakDb"] > EDGE_REL_DB:
                add("hard start", f, f"first sample {row['firstSampleRelPeakDb']} dB below peak",
                    f"first sample within {-EDGE_REL_DB:.0f} dB of the peak: a step from silence")
        else:
            p95 = row.get("seamInteriorP95Db")
            step = row.get("seamLevelDb") is not None and row["seamLevelDb"] > 4 and (p95 is None or row["seamLevelDb"] > p95 + 1)
            if row.get("seamRatio") is not None and (row["seamRatio"] > 1.5 or step or row["seamDipDb"] < -10):
                add("loop seam", f, f"jump ratio {row['seamRatio']}, level step {row['seamLevelDb']} dB "
                    f"(interior p95 {p95} dB), dip {row['seamDipDb']} dB",
                    "ratio > 1.5, dip < -10 dB, or a step > 4 dB that exceeds the loop's own interior p95 by 1 dB")
            elif row.get("seamLevelDb") is not None and row["seamLevelDb"] > 4:
                add("loop seam within range", f, f"level step {row['seamLevelDb']} dB at the join, interior p95 {p95} dB",
                    "step > 4 dB but no larger than steps inside the loop", "note")
        if row["declaredMs"] is not None and abs(row["durationMs"] - row["declaredMs"]) > DECLARED_TOLERANCE_MS:
            add("declared duration", f, f"decoded {row['durationMs']} ms, code declares {row['declaredMs']} ms",
                f"difference > {DECLARED_TOLERANCE_MS} ms")
        if row["probedMs"] and abs(row["probedMs"] - row["durationMs"]) > 30:
            add("container duration", f, f"container reports {row['probedMs']} ms, decodes to {row['durationMs']} ms",
                "difference > 30 ms", "note")

    # Exact and near duplicates.
    by_hash = {}
    for row in rows:
        by_hash.setdefault(row["pcmSha256"], []).append(row["file"])
    for files in by_hash.values():
        if len(files) > 1:
            add("duplicate audio", files[0], "identical decoded PCM: " + ", ".join(files), "same PCM hash")
    names = [row["file"] for row in rows]
    fp = np.array(fingerprints)
    sims = fp @ fp.T
    near = []
    for i in range(len(rows)):
        for j in range(i + 1, len(rows)):
            di, dj = rows[i]["durationMs"], rows[j]["durationMs"]
            if rows[i]["pcmSha256"] != rows[j]["pcmSha256"] and sims[i, j] > .985 and abs(di - dj) <= .03 * max(di, dj):
                near.append([names[i], names[j], r(sims[i, j], 4)])
    for a, b, s in near:
        add("near duplicate", a, f"{b}: fingerprint similarity {s}", "similarity > 0.985, duration within 3%", "note")

    # Family consistency and outliers.
    fams = {}
    for row in rows:
        fams.setdefault(row["fam"], []).append(row)
    summary = {}
    for fam, members in sorted(fams.items()):
        groups = {}
        for row in members:
            groups.setdefault("loops" if row["loop"] else "one-shots", []).append(row)
        formats = sorted({(m["codec"], m["rate"], m["channels"], m["bitrate"]) for m in members})
        if len(formats) > 1:
            add("mixed formats", fam, "; ".join(f"{c} {ra} Hz {chn} ch {b // 1000} kb/s" for c, ra, chn, b in formats),
                "one format per family", "note")
        summary[fam] = {"files": len(members), "formats": [list(x) for x in formats]}
        for sub, rs in groups.items():
            stats = {}
            for label, key in OUTLIER_KEYS.items():
                if label not in FAMILY_KEYS.get(fam, OUTLIER_KEYS):
                    continue
                # In a dense loop the quietest 20 ms is programme, not noise.
                if label == "noiseFloor" or (label == "noiseFloorDb" and sub == "loops"):
                    continue
                fit = robust([m.get(key) for m in rs])
                if not fit:
                    continue
                med, mad = fit
                stats[label] = [r(med), r(mad)]
                for m in rs:
                    v = m.get(key)
                    if v is None:
                        continue
                    z = (v - med) / mad
                    if abs(z) > OUTLIER_Z and abs(v - med) > MATERIAL[label]:
                        m.setdefault("outliers", []).append(f"{label} {v} vs median {r(med)} (z {r(z, 1)})")
                        add("family outlier", m["file"], f"{fam}/{sub}: {label} {v} vs median {r(med)} (robust z {r(z, 1)})",
                            f"|z| > {OUTLIER_Z} and a material difference", "note")
            summary[fam][sub] = {"files": len(rs), "median/MAD": stats}
        # Level spread between the takes of one cue.
        cues = {}
        for m in members:
            cues.setdefault(m["cue"], []).append(m)
        for cue, takes in cues.items():
            vals = [t["effectiveLevel"] for t in takes if t.get("effectiveLevel") is not None]
            if len(vals) > 1 and max(vals) - min(vals) > SPREAD_MAX_DB and fam != "music":
                add("take spread", f"{fam}/{cue}", f"{r(max(vals) - min(vals))} dB across {len(vals)} takes",
                    f"> {SPREAD_MAX_DB} dB between variations of one cue", "note")
    return defects, notes, summary, near


def effective(row, ctx):
    """File level on the measure that suits its length, plus the default-mix gain."""
    level = row["integratedLufs"] if row["integratedLufs"] is not None and row["durationMs"] >= 1500 else row["k50Db"]
    row["levelMeasure"] = "integrated LUFS" if level is row["integratedLufs"] else "peak 50 ms K-weighted dB"
    g = gain_for(ctx, row["fam"], row["cue"])
    row["runtimeGain"] = r(g, 4) if g is not None else None
    if g is None:
        row["unsupported"]["runtimeGain"] = "no gain literal found for this cue"
    row["fileLevel"] = r(level)
    row["effectiveLevel"] = r(level + db(g)) if g is not None and level is not None else r(level)


# --------------------------------------------------------------------- main

def census(root=ROOT, out=OUT, limit=None):
    refs, missing, unreferenced = discover(root)
    ctx = runtime(root)
    rows, fps = [], []
    items = list(refs.items())[:limit] if limit else list(refs.items())
    for rel, users in items:
        fam, cue, take = family(rel)
        info = probe(root / rel)
        x, h = decode(root / rel, info["rate"], info["channels"])
        loop = fam == "bank" and ctx["loops"].get(cue, False)
        declared = ctx["declaredMs"].get(rel, ctx["declaredMs"].get((fam, cue)))
        row, fp = measure(rel, info, x, h, loop, declared, root)
        row.update(fam=fam, cue=cue, take=take, usedBy=users)
        effective(row, ctx)
        rows.append(row)
        fps.append(fp)
    defects, notes, summary, near = review(rows, fps, ctx)
    formats = {}
    for row in rows:
        k = f"{row['codec']} {row['rate']} Hz {row['channels']} ch"
        formats[k] = formats.get(k, 0) + 1
    result = dict(version=VERSION, shipped=len(rows), formats=formats,
                  extensions={e: sum(r_["file"].lower().endswith("." + e) for r_ in rows) for e in AUDIO
                              if any(r_["file"].lower().endswith("." + e) for r_ in rows)},
                  families={k: v["files"] for k, v in summary.items()}, missingReferences=missing,
                  unreferencedOnDisk=unreferenced, runtimeNotes=ctx["notes"], defects=defects, notes=notes,
                  familySummary=summary, rows=rows)
    out.mkdir(parents=True, exist_ok=True)
    (out / "census.json").write_text(json.dumps(result, indent=1), encoding="utf8")
    cols = ["file", "fam", "cue", "take", "codec", "rate", "channels", "bitrate", "durationMs", "loop", "integratedLufs",
            "momentaryMaxLufs", "shortTermMaxLufs", "loudnessRangeLu", "k50Db", "runtimeGain", "effectiveLevel",
            "samplePeakDb", "truePeakDb", "clippedSamples", "crestDb", "centroidHz", "rolloff85Hz", "rolloff99Hz",
            "onsetsPerSecond", "subsonicPct", "dcLineDb", "noiseFloorDb", "digitalSilencePct", "leadMs", "tailMs", "headRelDb", "endRelDb",
            "stereoCorrelation", "monoFoldLossDb", "sideToMidDb", "seamRatio", "seamLevelDb", "seamDipDb"]
    with open(out / "census.csv", "w", newline="", encoding="utf8") as fh:
        w = csv.writer(fh)
        w.writerow(cols + ["dc"])
        for row in rows:
            w.writerow([";".join(map(str, v)) if isinstance(v, list) else v for v in (row.get(c) for c in cols)]
                     + [";".join(str(v) for v in row["dc"])])
    return result


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="exit 1 when an actionable defect is found")
    ap.add_argument("--limit", type=int, help="measure only the first N files (smoke runs)")
    args = ap.parse_args()
    res = census(limit=args.limit)
    kinds = {}
    for d in res["defects"]:
        kinds[d["kind"]] = kinds.get(d["kind"], 0) + 1
    note_kinds = {}
    for d in res["notes"]:
        note_kinds[d["kind"]] = note_kinds.get(d["kind"], 0) + 1
    print(json.dumps(dict(shipped=res["shipped"], formats=res["formats"], families=res["families"],
                          missing=len(res["missingReferences"]), unreferenced=len(res["unreferencedOnDisk"]),
                          defects=kinds, notes=note_kinds, out=OUT.relative_to(ROOT).as_posix()), indent=1))
    if args.check and res["defects"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
