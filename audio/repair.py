"""Candidate mastering repairs for the 17 DC-offset and hard-start files of the audio census.

    py -3.12 audio/repair.py                       # all 17, writes .cache/quality/claude/repair/
    py -3.12 audio/repair.py --only frostveil      # one file (name without extension)
    py -3.12 audio/repair.py --input-root PATH     # another checkout with the same layout

Read only for everything outside the output folder, which must lie under
.cache/quality/claude/. Candidates keep each file's name, folder, format, sample
count and pitch. Each is rendered from the file's lossless source master when one
is found (and proven by re-encoding it to the byte-identical shipped file), otherwise
from the decoded shipped file (marked "transcode"). One ffmpeg process at a time.
Nothing is promoted: copying a candidate into assets/ is a separate, manual step.
Meridian is mastered separately and is not handled here.
"""
import argparse
import hashlib
import importlib.util
import json
import math
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt

ROOT = Path(__file__).resolve().parents[1]
RATE = 48000
VERSION = "2027-01-01.2"

# Class A: recommended. B: optional, low risk. C: risky, keep outside release unless a listen says otherwise.
REPAIRS = {
    # Hard starts: MP3 pre-echo puts the attack onto the first decoded sample. The masters
    # already start at 0.0 and rise smoothly, so the master is left untouched and only the
    # encode changes: 96 -> 128 kb/s, which keeps the pre-echo below -30 dB at sample 0.
    # Approved and integrated on 2027-01-01 (audio/build_bank.py pre-echo rule): the shipped
    # file is now the candidate, and "original" is the 96 kb/s release rebuilt from the master.
    "assets/audio/button-2.mp3": ("reencode", "A", {"fromKbps": 96, "kbps": 128}),
    "assets/audio/dial-locks-2.mp3": ("reencode", "A", {"fromKbps": 96, "kbps": 128}),
    "assets/audio/dial-turn-2.mp3": ("reencode", "A", {"fromKbps": 96, "kbps": 128}),
    "assets/audio/hand-raised-2.mp3": ("reencode", "A", {"fromKbps": 96, "kbps": 128}),
    "assets/audio/score-tick-0.mp3": ("reencode", "A", {"fromKbps": 96, "kbps": 128}),
    "assets/audio/score-tick-2.mp3": ("reencode", "A", {"fromKbps": 96, "kbps": 128}),
    "assets/audio/territory-ripple-1.mp3": ("reencode", "A", {"fromKbps": 96, "kbps": 128}),
    # A true, nearly constant offset in the master, raised 22.5 dB by the score render.
    # Integration into audio/score.mjs belongs to the music owner; both states are supported.
    "assets/music/frostveil.mp3": ("score-dc", "A", {"hz": 5.0}),
    # A steady offset in the master (0 Hz line > 20 dB, tools/audio-profile.py 2027-01-01.2), not
    # infrasonic programme. Built by audio/build_bank.py (_deliver_one_shot, OFFSET_FIX by master
    # hash): zero-phase 5 Hz high-pass, correction tapered over 10 ms, same 96 kb/s encode.
    "assets/audio/hex-under-attack-1.mp3": ("offset", "A", {"fromKbps": 96, "hz": 5.0}),
    "assets/audio/hex-under-attack-2.mp3": ("offset", "A", {"fromKbps": 96, "hz": 5.0}),
    # "DC" that is really a non-zero mean of infrasonic content; under 1 % of energy below 20 Hz.
    "assets/audio/camera-out-0.mp3": ("subsonic", "B", {"hz": 10.0}),
    "assets/audio/dial-locks-1.mp3": ("subsonic", "B", {"hz": 10.0}),
    "assets/audio/miss-2.mp3": ("subsonic", "B", {"hz": 10.0}),
    # Heavy infrasonic content (3-30 % of energy below 20 Hz): removing it changes the waveform.
    "assets/audio/camera-dive-0.mp3": ("subsonic", "C", {"hz": 10.0}),
    "assets/audio/camera-dive-1.mp3": ("subsonic", "C", {"hz": 10.0}),
    "assets/audio/rope-circle-0.wav": ("subsonic-loop", "C", {"hz": 10.0}),
    "assets/audio/rope-circle-2.wav": ("subsonic-loop", "C", {"hz": 10.0}),
}
CLASS_TEXT = {"A": "recommended", "B": "optional, low risk", "C": "risky: keep outside release unless a listen approves"}
TAPER_MS = 10.0          # the low-frequency correction fades in and out over this at one-shot edges
AUDITION_GAP = 0.6       # seconds between original and candidate
AUDITION_PAIR_GAP = 1.2  # seconds after each pair
MUSIC_EXCERPT = 10.0     # seconds of a score in the audition
LOOP_CYCLES = 3          # loop repetitions in the audition


def load_builder(root):
    """audio/build_bank.py of the input root (the one production recipe for bank one-shots)."""
    folder = Path(root) / "audio" if (Path(root) / "audio/build_bank.py").is_file() else ROOT / "audio"
    if str(folder) not in sys.path:
        sys.path.insert(0, str(folder))
    spec = importlib.util.spec_from_file_location("build_bank_for_repair", folder / "build_bank.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def load_profile(root):
    spec = importlib.util.spec_from_file_location("audio_profile", Path(root) / "tools/audio-profile.py")
    if spec is None or not spec.loader or not (Path(root) / "tools/audio-profile.py").is_file():
        spec = importlib.util.spec_from_file_location("audio_profile", ROOT / "tools/audio-profile.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# ------------------------------------------------------------------ io

def run(cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def decode(path, channels):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-nostdin", "-threads", "1", "-i", str(path),
                                   "-f", "f32le", "-acodec", "pcm_f32le", "-"])
    return np.frombuffer(raw, "<f4").astype(np.float64).reshape(-1, channels), hashlib.sha256(raw).hexdigest()


def probe(path):
    out = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
                                              "stream=codec_name,sample_rate,channels,bit_rate:format=duration,bit_rate,format_name",
                                              "-of", "json", str(path)]))
    s = out["streams"][0]
    return dict(codec=s["codec_name"], rate=int(s["sample_rate"]), channels=int(s["channels"]),
                bitrate=int(s.get("bit_rate") or out["format"].get("bit_rate") or 0),
                container=out["format"]["format_name"], probedMs=float(out["format"].get("duration", 0)) * 1000)


def read_wav(path):
    with wave.open(str(path)) as w:
        ch, sw, n = w.getnchannels(), w.getsampwidth(), w.getnframes()
        raw = w.readframes(n)
    if sw != 2:
        raise ValueError(f"{path}: expected 16-bit PCM")
    return np.frombuffer(raw, "<i2").reshape(-1, ch) / 32768.0


def write_wav(path, x, width=2):
    """Plain rounding to 16- or 24-bit PCM, deterministic (no random dither)."""
    x = x.reshape(len(x), -1)
    path.parent.mkdir(parents=True, exist_ok=True)
    full = 32768 if width == 2 else 8388608
    q = np.clip(np.round(x * full), -full, full - 1).astype("<i4")
    if width == 2:
        data = q.astype("<i2").tobytes()
    else:
        data = np.frombuffer(q.tobytes(), np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(str(path), "wb") as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(width)
        w.setframerate(RATE)
        w.writeframes(data)


def write_f32(path, x):
    x = x.reshape(len(x), -1)
    path.parent.mkdir(parents=True, exist_ok=True)
    # A WAVE_FORMAT_IEEE_FLOAT file, written directly.
    data = x.astype("<f4").tobytes()
    ch = x.shape[1]
    hdr = b"RIFF" + (36 + len(data)).to_bytes(4, "little") + b"WAVEfmt " + (16).to_bytes(4, "little")
    hdr += (3).to_bytes(2, "little") + ch.to_bytes(2, "little") + RATE.to_bytes(4, "little")
    hdr += (RATE * ch * 4).to_bytes(4, "little") + (ch * 4).to_bytes(2, "little") + (32).to_bytes(2, "little")
    path.write_bytes(hdr + b"data" + len(data).to_bytes(4, "little") + data)


def encode_mp3(src, dst, kbps, channels):
    # The exact recipe of audio/ffmpeg_ops.py encode_delivery (bank files).
    dst.parent.mkdir(parents=True, exist_ok=True)
    run(["ffmpeg", "-v", "error", "-y", "-nostdin", "-threads", "1", "-i", str(src), "-ar", str(RATE),
         "-ac", str(channels), "-c:a", "libmp3lame", "-b:a", f"{kbps}k", "-write_xing", "1", str(dst)])


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


# ------------------------------------------------------------- masters

def bank_masters(root):
    """{shipped rel: master path} from audio/manifest.json and the studio build's proc stage."""
    manifest = Path(root) / "audio/manifest.json"
    out = {}
    if not manifest.is_file():
        return out
    for entry in json.loads(manifest.read_text(encoding="utf8")).get("entries", []):
        for v in entry.get("selected", []):
            for stage in (".cache/audio-final/proc", ".cache/audio/proc"):
                p = Path(root) / stage / f"{entry['id']}-take{v['take_idx']}.wav"
                if p.is_file():
                    out[f"assets/audio/{v['file']}"] = p
                    break
    return out


def score_recipe(root, key):
    """Source take, gain and length of a score track, parsed from audio/score.mjs."""
    text = (Path(root) / "audio/score.mjs").read_text(encoding="utf8")
    m = re.search(r'"key":\s*"%s",\s*"length":\s*([\d.]+).*?"take":\s*"([^"]+)",\s*"gain":\s*([-\d.]+)' % re.escape(key), text, re.S)
    if not m:
        return None
    tail = re.search(r"t\.key==='%s'\?([\d.]+):([\d.]+)" % re.escape(key), text)
    fade_from_end = float(tail.group(1)) if tail else 1.1
    return dict(length=float(m.group(1)), take=m.group(2), gain=float(m.group(3)), fadeFromEnd=fade_from_end)


def score_render(src, dst, r):
    """The ffmpeg chain of audio/score.mjs, unchanged."""
    start = f"{r['length'] - r['fadeFromEnd']:.2f}"
    dur = f"{r['length'] - float(start) - .06:.2f}"
    dst.parent.mkdir(parents=True, exist_ok=True)
    run(["ffmpeg", "-v", "error", "-y", "-nostdin", "-threads", "1", "-i", str(src), "-af",
         f"volume={r['gain']}dB,afade=t=in:d=0.035,afade=t=out:st={start}:d={dur}",
         "-map_metadata", "-1", "-ar", "48000", "-codec:a", "libmp3lame", "-b:a", "160k", str(dst)])


# ----------------------------------------------------------- processing

def zero_phase_hp(x, hz, pad):
    """Second-order Butterworth high-pass run forward and back (zero phase)."""
    sos = butter(2, hz, "hp", fs=RATE, output="sos")
    if pad == "zeros":  # a one-shot is bounded by silence: padding with silence is its true continuation
        n = RATE
        z = np.zeros((n, x.shape[1]))
        return sosfiltfilt(sos, np.r_[z, x, z], axis=0, padtype=None)[n:-n]
    return sosfiltfilt(sos, x, axis=0, padtype="odd", padlen=min(len(x) - 1, 3 * RATE))


def circular_hp(x, hz, order=4):
    """Zero-phase high-pass on the loop as a circle, so the join is untouched by filter edges."""
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(len(x), 1 / RATE)
    h = 1 / np.sqrt(1 + (hz / np.maximum(f, 1e-9)) ** (2 * order))
    h[0] = 0
    return np.fft.irfft(X * h[:, None], len(x), axis=0)


def edge_taper(n, ms):
    k = min(n // 2, int(RATE * ms / 1000))
    t = np.ones(n)
    if k:
        ramp = np.sin(np.linspace(0, np.pi / 2, k, endpoint=False)) ** 2
        t[:k], t[n - k:] = ramp, ramp[::-1]
    return t


def subsonic_oneshot(x, hz):
    corr = zero_phase_hp(x, hz, "zeros") - x
    return x + corr * edge_taper(len(x), TAPER_MS)[:, None]


# ---------------------------------------------------------------- repair

def repair_one(rel, root, out, ap, score_dir):
    kind, klass, p = REPAIRS[rel]
    src = Path(root) / rel
    info = probe(src)
    ch = info["channels"]
    shipped, shipped_pcm = decode(src, ch)
    dst = out / rel
    work = out / "work"
    work.mkdir(parents=True, exist_ok=True)
    rec = dict(file=rel, kind=kind, klass=klass, klassText=CLASS_TEXT[klass], params=p, shippedSha256=sha(src), status="candidate")
    original_path, original_root = src, Path(root)
    target = None  # the signal the candidate is meant to carry, before the codec
    kbps = max(32, int(round(info["bitrate"] / 1000 / 16)) * 16) if info["codec"] == "mp3" else None

    if kind == "score-dc":
        r = score_recipe(root, Path(rel).stem)
        m = Path(score_dir) / r["take"] if r else None
        if not (m and m.is_file()):
            raise FileNotFoundError(f"{rel}: score master not found in {score_dir}")
        master = read_wav(m)
        rec.update(master=m.as_posix(), masterSha256=sha(m), recipe="audio/score.mjs", scoreGainDb=r["gain"])
        # The unfiltered render with the original chain: the release before the fix.
        before = out / "before" / rel
        write_f32(work / "identity.wav", master)
        score_render(work / "identity.wav", before, r)
        rec["masterDc"] = [round(float(v), 6) for v in master.mean(axis=0)]
        fixed = zero_phase_hp(master, p["hz"], "odd")
        write_f32(work / "candidate-master.wav", fixed)
        score_render(work / "candidate-master.wav", dst, r)
        target = None
    else:
        m = bank_masters(root).get(rel)
        if m is not None:
            master = read_wav(m)
            rec.update(master=Path(m).relative_to(root).as_posix() if Path(m).is_relative_to(root) else Path(m).as_posix(),
                       masterSha256=sha(m), recipe="audio/ffmpeg_ops.py encode_delivery")
            if info["codec"] == "mp3" and kind not in ("reencode", "offset"):
                encode_mp3(m, work / "identity.mp3", kbps, ch)
                rec["masterProof"] = "byte-identical" if sha(work / "identity.mp3") == rec["shippedSha256"] else "differs"
            elif info["codec"] != "mp3":
                rec["masterProof"] = "byte-identical" if np.array_equal(master, read_wav(src)) else "differs"
        else:
            master = shipped.copy()
            rec.update(master=None, masterProof="no master found: transcode of the decoded shipped file")
        if kind == "reencode":
            fixed = master
            out_kbps = p["kbps"]
        elif kind == "offset":
            if m is None:
                raise FileNotFoundError(f"{rel}: the offset repair needs its approved studio master")
            bb = load_builder(root)
            used, rule = bb._deliver_one_shot(str(m), str(dst), p["fromKbps"], str(work))
            rec["builderRule"] = rule
            fixed = read_wav(work / (Path(m).stem + ".offset.wav")) if rule and "offset" in rule else master
            out_kbps = used
        elif kind == "subsonic":
            fixed = subsonic_oneshot(master, p["hz"])
            out_kbps = kbps
        elif kind == "subsonic-loop":
            fixed = circular_hp(master, p["hz"])
            out_kbps = kbps
        else:
            raise ValueError(kind)
        target = fixed
        if kind == "offset":
            pass  # written by the builder above
        elif info["codec"] == "mp3":
            write_wav(work / "candidate-master.wav", fixed)
            encode_mp3(work / "candidate-master.wav", dst, out_kbps, ch)
        else:
            write_wav(dst, fixed)
        rec["kbps"] = [kbps, out_kbps] if kbps else None
        if kind in ("reencode", "offset"):
            rec["kbps"] = [p["fromKbps"], out_kbps]
            if m is not None:
                # The pre-fix release, rebuilt from the same master with the old recipe.
                before = out / "before" / rel
                encode_mp3(m, before, p["fromKbps"], ch)
    if kind in ("reencode", "offset", "score-dc") and (out / "before" / rel).is_file():
        # integrated: the shipped file is the candidate; pending: it is still the old release.
        before = out / "before" / rel
        if sha(dst) == rec["shippedSha256"]:
            rec["status"] = "integrated"
        elif sha(before) == rec["shippedSha256"]:
            rec["status"] = "pending"
        else:
            rec["status"] = "shipped file matches neither"
        rec["masterProof"] = "differs" if rec["status"].startswith("shipped") else "byte-identical"
        rec["beforeSha256"] = sha(before)
        original_path, original_root = before, out / "before"

    if original_path != src:
        info = probe(original_path)
        shipped, shipped_pcm = decode(original_path, ch)
    cand_info = probe(dst)
    cand, cand_pcm = decode(dst, ch)
    loop = kind == "subsonic-loop"
    rows = {}
    for label, x, inf_, h, path in (("original", shipped, info, shipped_pcm, src), ("candidate", cand, cand_info, cand_pcm, dst)):
        inf_ = dict(inf_)
        row, _ = ap.measure(rel, inf_, x, h, loop, None, root=original_root if label == "original" else out)
        rows[label] = row
    rec["samples"] = [len(shipped), len(cand)]
    rec["bytes"] = [original_path.stat().st_size, dst.stat().st_size]
    rec["candidateSha256"] = sha(dst)
    keys = ["dc", "firstSampleRelPeakDb", "lastSampleRelPeakDb", "samplePeakDb", "truePeakDb", "clippedSamples",
            "integratedLufs", "momentaryMaxLufs", "shortTermMaxLufs", "loudnessRangeLu", "k50Db", "crestDb", "centroidHz", "rolloff85Hz", "leadMs", "tailMs", "noiseFloorDb",
            "stereoCorrelation", "monoFoldLossDb", "seamRatio", "seamLevelDb", "seamDipDb"]
    rec["metrics"] = {k: [rows["original"].get(k), rows["candidate"].get(k)] for k in keys if k in rows["original"]}
    lvl = "integratedLufs" if rows["original"]["integratedLufs"] is not None and len(shipped) >= 1.5 * RATE else "k50Db"
    rec["levelMeasure"] = lvl
    rec["levelDeltaDb"] = round(rows["candidate"][lvl] - rows["original"][lvl], 3)
    # Fidelity: how far each decoded file is from what it is meant to carry.
    if target is not None and len(target) == len(shipped):
        rec["snrToMasterDb"] = dict(original=snr(master, shipped), candidate=snr(target, cand))
    diff = cand - shipped
    rec["nullDb"] = round(10 * math.log10(max(float(np.sum(diff ** 2)), 1e-30) / max(float(np.sum(shipped ** 2)), 1e-30)), 1)
    rec["rules"] = dict(original=census_rules(ap, rows["original"]), candidate=census_rules(ap, rows["candidate"]))
    # "No new clicks": the largest sample-to-sample step (any channel), and the edges against silence.
    step = lambda x: round(20 * math.log10(max(float(np.max(np.abs(np.diff(np.r_[np.zeros((1, ch)), x, np.zeros((1, ch))], axis=0)))), 1e-12)), 2)
    rec["maxStepDb"] = [step(shipped), step(cand)]
    rec["peakSampleDeltaDb"] = round(rows["candidate"]["samplePeakDb"] - rows["original"]["samplePeakDb"], 2)
    return rec, shipped, cand


def snr(ref, x):
    e = x - ref
    return round(10 * math.log10(max(float(np.sum(ref ** 2)), 1e-30) / max(float(np.sum(e ** 2)), 1e-30)), 1)


def census_rules(ap, row):
    """The file-level defect rules of tools/audio-profile.py applied to one measured row."""
    row = dict(row, fam=ap.family(row["file"])[0], cue=ap.family(row["file"])[1], take=0,
               effectiveLevel=row["k50Db"], fileLevel=row["k50Db"], runtimeGain=None)
    defects, notes, _, _ = ap.review([row], [np.ones(4) / 2], {})
    return sorted({d["kind"] for d in defects} | {n["kind"] + " (note)" for n in notes})


# -------------------------------------------------------------- audition

def audition(results, out):
    """One stereo 24-bit file: for each repair, original then candidate, level matched."""
    parts, cues, t = [], [], 0.0
    order = sorted(results, key=lambda r: ("ABC".index(r[0]["klass"]), r[0]["file"]))
    silence = lambda s: np.zeros((int(round(s * RATE)), 2))
    parts.append(silence(0.5))
    t = 0.5
    for rec, orig, cand in order:
        seg = []
        for label, x in (("original", orig), ("candidate", cand)):
            y = x if x.shape[1] == 2 else np.repeat(x, 2, axis=1)
            if rec["kind"] == "subsonic-loop":
                y = np.tile(y, (LOOP_CYCLES, 1))
            if rec["file"].startswith("assets/music/"):
                n = int(MUSIC_EXCERPT * RATE)
                y = y[:n].copy()
                y[-int(.05 * RATE):] *= np.linspace(1, 0, int(.05 * RATE))[:, None]
            seg.append((label, y))
        # Match the candidate to the original on the file's own level measure.
        gain_db = -rec["levelDeltaDb"]
        cands = []
        for label, y in seg:
            if label == "candidate":
                y = y * 10 ** (gain_db / 20)
            cands.append((label, y))
        for i, (label, y) in enumerate(cands):
            cues.append(dict(start=round(t, 3), sample=int(round(t * RATE)), seconds=round(len(y) / RATE, 3),
                             version=label, file=rec["file"], klass=rec["klass"],
                             auditionGainDb=round(gain_db if label == "candidate" else 0.0, 3)))
            parts.append(y)
            t += len(y) / RATE
            gap = AUDITION_GAP if i == 0 else AUDITION_PAIR_GAP
            parts.append(silence(gap))
            t += gap
    mix = np.concatenate(parts)
    peak = float(np.max(np.abs(mix)))
    if peak >= 1:
        raise ValueError("audition would clip")
    write_wav(out / "audition.wav", mix, width=3)
    lines = ["# Audition cue sheet", "", "`audition.wav`: 48 kHz stereo 24-bit. Each repair plays the original, then the candidate.",
             f"Candidates are gain-matched to the original's level measure (the gain is listed). Loops play {LOOP_CYCLES} cycles; "
             f"the score plays its first {MUSIC_EXCERPT:.0f} s with a 50 ms audition-only fade.", "",
             "| Start (s) | Sample | Length (s) | Version | File | Class | Audition gain (dB) |", "|---:|---:|---:|---|---|---|---:|"]
    for c in cues:
        lines.append(f"| {c['start']:.3f} | {c['sample']} | {c['seconds']:.3f} | {c['version']} | {c['file']} | {c['klass']} | {c['auditionGainDb']:+.3f} |")
    (out / "audition.md").write_text("\n".join(lines) + "\n", encoding="utf8")
    return dict(file="audition.wav", seconds=round(len(mix) / RATE, 3), peakDb=round(20 * math.log10(peak), 2), cues=cues)


# ------------------------------------------------------------------ main

def scratch_out(root, out):
    out = Path(out).resolve()
    allowed = (Path(root) / ".cache/quality/claude").resolve()
    if not out.is_relative_to(allowed):
        raise SystemExit(f"output must be under {allowed}")
    return out


def repair_all(root=ROOT, out=None, only=None, score_dir=None, with_audition=True):
    root = Path(root).resolve()
    out = scratch_out(root, out or root / ".cache/quality/claude/repair")
    score_dir = Path(score_dir) if score_dir else (root / "../../outputs/score").resolve()
    ap = load_profile(root)
    names = [rel for rel in REPAIRS if not only or Path(rel).stem in only]
    results, records = [], []
    for rel in names:
        if not (root / rel).is_file():
            records.append(dict(file=rel, skipped="not present in input root"))
            continue
        rec, orig, cand = repair_one(rel, root, out, ap, score_dir)
        results.append((rec, orig, cand))
        records.append(rec)
    # Intermediates stay in <out>/work (overwritten on every run, nothing is deleted).
    report = dict(version=VERSION, root=".", repairs=records)
    if with_audition and results:
        report["audition"] = audition(results, out)
    (out / "report.json").write_text(json.dumps(report, indent=1), encoding="utf8")
    return report


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--input-root", default=str(ROOT), help="checkout to read (default: this one)")
    a.add_argument("--out", help="output folder under .cache/quality/claude/ (default .../repair)")
    a.add_argument("--score-masters", help="folder of the original score WAVs (default ../../outputs/score)")
    a.add_argument("--only", nargs="*", help="file names without extension")
    a.add_argument("--no-audition", action="store_true")
    args = a.parse_args()
    rep = repair_all(args.input_root, args.out, args.only, args.score_masters, not args.no_audition)
    for r in rep["repairs"]:
        if "skipped" in r:
            print(r["file"], "skipped:", r["skipped"])
            continue
        m = r["metrics"]
        print(f"{r['klass']} {r['file']}: {r['kind']} ({r['status']}), master {r['masterProof']}; level {r['levelDeltaDb']:+.3f} dB; "
              f"dc {m['dc'][0]} -> {m['dc'][1]}; first {m['firstSampleRelPeakDb'][0]} -> {m['firstSampleRelPeakDb'][1]} dB; "
              f"rules {r['rules']['original']} -> {r['rules']['candidate']}")
    if "audition" in rep:
        print("audition", rep["audition"]["seconds"], "s, peak", rep["audition"]["peakDb"], "dBFS")


if __name__ == "__main__":
    sys.exit(main())
