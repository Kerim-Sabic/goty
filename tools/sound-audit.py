"""Read-only audit of the deployed Witlands SFX. No credentials or SDK required."""
import argparse
import base64
import hashlib
import json
import math
import re
import subprocess
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.signal import resample_poly, sosfilt

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".cache/quality/sound-desk"
BANK = ROOT / "assets/audio"
RATE = 48000
# ITU-R BS.1770 48 kHz prefilter and RLB high pass. Compare short cues using
# peak 50 ms K-weighted energy, never report gated LUFS on a 100 ms click.
K = [[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, .73248077421585],
     [1, -2, 1, 1, -1.99004745483398, .99007225036621]]


def db(a):
    return round(20 * math.log10(max(float(a), 1e-8)), 3)


def rms(x):
    return math.sqrt(np.mean(x*x))


def peak(x):
    return np.max(np.abs(x))


def files():
    specs = json.loads((ROOT / "sounds.json").read_text(encoding="utf8"))
    ts = (ROOT / "src/bank.ts").read_text(encoding="utf8")
    rows = re.findall(r"'([\w-]+)':\s*\[(.*?)\]", ts, re.S)
    groups = {k: re.findall(r"require\('\.\./assets/audio/([\w.-]+)'\)", s) for k, s in rows}
    if len(rows) != 46 or groups.keys() != specs.keys():
        raise ValueError("Missing or duplicate bank entries")
    names = [n for group in groups.values() for n in group]
    if len(set(names)) != 138 or set(names) != {p.name for p in BANK.iterdir() if p.is_file() and not p.name.startswith(".")}:
        raise ValueError("Unreferenced, reused or missing file")
    for cue, spec in specs.items():
        if len(groups[cue]) != 3:
            raise ValueError(cue)
        for i, name in enumerate(groups[cue]):
            if Path(name).stem != f"{cue}-{i}":
                raise ValueError(name)
            yield cue, spec, i, name


def decode(path):
    info = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "stream=sample_rate,channels,codec_name",
        "-of", "json", path]))["streams"]
    if len(info) != 1 or info[0]["channels"] != 1 or int(info[0]["sample_rate"]) != RATE:
        raise ValueError(f"{path} requires a new channel / rate audit: {info}")
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-xerror", "-nostdin", "-i", path,
                                   "-threads", "1", "-f", "f32le", "-"])
    x = np.frombuffer(raw, "<f4").astype(float)
    if len(x) < RATE*.05 or not np.isfinite(x).all() or peak(x) == 0:
        raise ValueError(f"Invalid audio {path}")
    return x, info[0]["codec_name"], hashlib.sha256(raw).hexdigest()


def edges(x, threshold):
    indices = np.flatnonzero(np.abs(x) >= threshold)
    if not len(indices):
        return len(x), len(x)
    return int(indices[0]), int(len(x) - indices[-1] - 1)


def ms(n):
    return round(n * 1000 / RATE, 3)


def measure(item):
    cue, spec, variation, name = item
    path = BANK / name
    loop = bool(spec["loop"])
    x, codec, pcm = decode(path)
    p = peak(x)
    lead, tail = edges(x, .001)
    start, end = edges(x, p*.01)
    y = sosfilt(K, x)
    energy = np.cumsum(np.r_[0, y*y])
    n = RATE // 20
    loud = db(np.sqrt(np.max(energy[n:] - energy[:-n])/n))
    block = np.abs(x[:len(x)//48*48]).reshape(-1, 48).max(axis=1)
    quiet = np.flatnonzero(np.diff(np.r_[False, block < p*.01, False])).reshape(-1, 2)
    longest = max((int(b-a) for a, b in quiet if a and b < len(block)), default=0)
    true = db(peak(resample_poly(x, 4, 1, window=("kaiser", 9), padtype="wrap" if loop else "constant")))
    data = path.read_bytes()
    row = dict(cue=cue, take=variation, file=name, loop=loop, bytes=len(data), samples=len(x),
               rate=RATE, channels=1, phase="mono", codec=codec, sha256=hashlib.sha256(data).hexdigest(),
               pcmSha256=pcm, durationMs=ms(len(x)), peak=db(p), truePeak=true,
               clipped=int(np.count_nonzero(np.abs(x) >= 32767/32768)),
               dc=round(float(x.mean()), 9), rms=db(rms(x)), kRms=db(rms(y)), k50=loud,
               leadMs=ms(lead), tailMs=ms(tail), attackMs=ms(start), releaseMs=ms(end),
               quietInsideMs=longest, edge=db(max(abs(x[0]), abs(x[-1]))), flags=[])
    flags = row["flags"]
    if row["clipped"] or true > -1:
        flags.append("headroom")
    if abs(row["dc"]) > .001:
        flags.append("DC")
    if row["rms"] < -65:
        flags.append("low energy")
    if loop:
        # Context on each side of the join, plus the 10 ms centred on it.
        w = RATE // 20
        join = np.r_[x[-w:], x[:w]]
        jump = abs(x[0]-x[-1])
        near = np.abs(np.diff(join))
        ratio = jump / max(np.percentile(near, 99.9), 1e-8)
        delta = abs(db(rms(x[:w]))-db(rms(x[-w:])))
        dip = db(rms(join[w-240:w+240])) - db(rms(join))
        row.update(seamJump=round(float(jump), 8), seamRatio=round(float(ratio), 4),
                   seamLevel=round(delta, 3), seamDip=round(dip, 3), gapMs=ms(start+end),
                   sampleError=len(x)-round(spec["seconds"]*RATE))
        if abs(row["sampleError"]) > 1:
            flags.append("duration")
        if ratio > 1.5 or jump >= .08 or delta > 4 or dip < -10 or start+end > 480:
            flags.append("join")
    else:
        if row["attackMs"] > 25:
            flags.append("late attack")
        if row["edge"] > -45:
            flags.append("edge level")
    bars = np.maximum.reduceat(np.abs(x), np.linspace(0, len(x), 161, dtype=int)[:-1])
    row["wave"] = np.rint(100*bars/p).astype(int).tolist()
    return row


def reel(rows, folder):
    """Listening copies only. Never modify assets. Keep the two seam halves contiguous."""
    for i in range(0, len(rows), 12):
        batch = rows[i:i+12]
        label = f"listen-{i//12:02d}"
        timeline = []
        with wave.open(str(folder / (label + ".wav")), "wb") as out:
            out.setparams((1, 2, 16000, 0, "NONE", ""))
            for r in batch:
                x, _, _ = decode(BANK / r["file"])
                boost = min(.8/peak(x), 8) if r["loop"] else 1
                if r["loop"] and len(x) > 2*RATE:
                    full = folder / "full"
                    full.mkdir(exist_ok=True)
                    with wave.open(str(full / (r["file"] + ".wav")), "wb") as f:
                        f.setparams((1, 2, 16000, 0, "NONE", ""))
                        y = resample_poly(x*boost, 1, 3)
                        f.writeframes((np.clip(y, -1, 1)*32767).astype("<i2").tobytes())
                if r["loop"]:
                    cut = min(len(x), RATE)
                    x = np.r_[x[-cut:], x[:cut]]
                timeline.append([round(out.tell()/16000, 3), r["file"], round(float(boost), 3)])
                z = resample_poly(x*boost, 1, 3)
                out.writeframes((np.clip(z, -1, 1)*32767).astype("<i2").tobytes())
                out.writeframes(bytes(16000 if r["take"] == 2 else 5334))
        (folder / (label + ".json")).write_text(json.dumps(timeline))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reels", action="store_true")
    parser.add_argument("--measure-only", action="store_true")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(3) as pool:
        rows = list(pool.map(measure, files()))
    if len({r["pcmSha256"] for r in rows}) != 138:
        raise ValueError("Duplicate PCM")
    for i in range(0, len(rows), 3):
        group = rows[i:i+3]
        key = "kRms" if group[0]["loop"] else "k50"
        vals = [r[key] for r in group]
        for r in group:
            r["spread"] = round(max(vals)-min(vals), 3)
            if r["spread"] > 3:
                r["flags"].append("gain spread")
    (OUT / "measurements.json").write_text(json.dumps(rows, indent=1), encoding="utf8")
    print(f'{len(rows)} takes, {sum(r["loop"] for r in rows)} loops, {sum(r["clipped"] for r in rows)} rail samples, '
          f'max {max(r["truePeak"] for r in rows)} dBTP, {sum(bool(r["flags"]) for r in rows)} review flags')
    if not args.measure_only:
        template = Path(__file__).with_suffix(".html").read_text(encoding="utf8")
        for r in rows:
            r["audio"] = base64.b64encode((BANK / r["file"]).read_bytes()).decode()
        page = OUT / "sound-desk.html"
        page.write_text(template.replace("/*__TAKES__*/", json.dumps(rows, separators=(",", ":"))), encoding="utf8")
        print(page)
    if args.reels:
        reel(rows, OUT)


if __name__ == "__main__":
    main()
