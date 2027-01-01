"""B01 shots 10–12. Run from the game root after the three takes and paced checks."""
import argparse
import csv
import hashlib
import json
import math
from pathlib import Path
import re
import subprocess
import wave
import zlib

import numpy as np
from PIL import Image

ROOT = Path(".cache/quality/nabke/inserts")
SHOTS = {"scale": 624, "line": 672, "lockpick": 720}
FPS, SAMPLES = 24, 2000
LENGTH = 48 * len(SHOTS)
ORIGIN = min(SHOTS.values())
FULL = (2160, 3840)
GATES = {"W_native": (2160, 1215), "W": (1920, 1080), "V": (1080, 1920)}
FF = ["ffmpeg", "-nostdin", "-v", "error", "-n", "-threads", "1", "-filter_threads", "1",
      "-filter_complex_threads", "1"]


def label(s):
    if not re.fullmatch("[a-z0-9][a-z0-9-]{0,40}", s):
        raise argparse.ArgumentTypeError("Choose a short local take name")
    return s


def spare():
    left = 1_950_000_000 - sum(p.stat().st_size for p in ROOT.rglob("*") if p.is_file())
    if left < 40_000_000:
        raise RuntimeError("Insufficient space in the local footage budget")
    return str(left - 10_000_000)


def window(game, f, row):
    # Single full-width crops, in the 5x capture, with no fractional offsets.
    if game == "scale":
        if f < 633:
            return 1150  # football and Pip
        return 2545 if row["cm"] else 2625  # controls, then the Grove footer
    if game == "line":
        if f < 754:
            return 1760  # active corner and both beads, through the horizontal exit
        return 830 if row["fill"] else 1675  # off-cut solve, then the score
    return 2580 if f < 736 else 920  # keyboard and Try, then the dial bank


def table(path):
    with path.open(encoding="utf8", newline="") as h:
        return list(csv.DictReader(h))


def write_table(path, rows):
    with path.open("x", encoding="utf8", newline="") as h:
        w = csv.DictWriter(h, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def validated(directory, game, paced):
    data = json.loads((directory / "verified.json").read_text(encoding="utf8"))
    f = SHOTS[game]
    assert data["cut"] == [f, f+48] and data["capture"][0] == f-24 and data["capture"][1] >= f+72
    assert data["game"] == game and data["live"] == paced and data["fps"] == FPS
    assert data["viewport"] == [432, 768] and data["sampleRate"] == 48000
    assert data["channels"] == 2 and data["bits"] == 24
    if not paced:
        assert tuple(data["dimensions"]) == FULL and (directory / "source.mov").is_file()
    return data


def gestures(path, first):
    return [tuple(e[k] for k in ("b01", "target", "action", "x", "y"))
            for e in table(path / "inputs.csv") if first-.5 <= float(e["b01"]) < first+47.5]


def images(takes, full):
    # Restore the lossless RGBA deltas from the game capture, one frame at a time.
    pixels = np.empty((FULL[1], FULL[0], 4), dtype=np.uint8)
    for game, directory in takes.items():
        cut = SHOTS[game]
        frames = table(directory / "frames.csv")
        end = cut-24+len(frames) if full else cut+48
        pixels.fill(0)
        for i, f in enumerate(range(cut-24, end)):
            path = directory / "pixels" / f"f{f}.bin"
            if path.exists():
                other = np.frombuffer(zlib.decompress(path.read_bytes()), np.uint8).reshape(pixels.shape)
                np.bitwise_xor(pixels, other, out=pixels)
                del other
            row = frames[i]
            assert int(row["b01"]) == f and int(row["source_index"]) == i
            assert sha(pixels) == row["rgba_sha256"], (directory, f)
            if full or f >= cut:
                yield f, game, row, Image.fromarray(pixels)


def painted(image, game):
    # Sample source pixels before the camera crop. This separates the Skia
    # path from the badge response, which can arrive on adjacent frames.
    def rgb(x, y):
        return image.getpixel((5*x+2, 5*y+2))[:3]

    result = dict(thumb_cm="", badge3="", stroke3="", badge4="", stroke4="", fifth_ink="")
    if game == "scale":
        span = [x for x in range(110, 260) if min(rgb(x, 602)) > 185]
        assert 18 <= len(span) <= 34, "Check the ruler framing"
        centre = (span[0]+span[-1]+1)/2
        result["thumb_cm"] = round(14 + 30*(centre-78)/276)
    elif game == "line":
        for k, x in ((3, 216), (4, 358)):
            r, g, b = rgb(x-14, 521)
            result[f"badge{k}"] = int(g > 130 and g-r > 50 and g > b)
            result[f"stroke{k}"] = int(min(rgb(x-33, 521)) > 200)
    else:
        result["fifth_ink"] = int(max(rgb(342, 272)) < 90)
    return result


def contacts(out, live):
    # A real-time pass lets Chromium release the pencil while the finger lifts.
    # Copy its post-gain samples including the natural decay of in-shot actions.
    mix = np.zeros((LENGTH*SAMPLES, 2), np.float64)
    events = []
    for game, cut in SHOTS.items():
        path = live[game]
        shots = np.zeros_like(mix)
        start = (cut-ORIGIN)*SAMPLES
        pcm = np.fromfile(path / "post-gain.f32", dtype="<f4").reshape((-1, 2))
        cursor = 0
        for event in table(path / "contacts.csv"):
            a = int(event["first_sample"])
            n = int(event["end_sample_exclusive"])-a
            assert n > 0
            raw = pcm[cursor:cursor+n]
            cursor += n
            if not 24*SAMPLES <= a < 72*SAMPLES:
                continue
            lag = float(event["rendered_b01"])-float(event["requested_b01"])
            assert abs(lag) < 1, f"{path} cue differs from the input clock by {lag} frames"
            at = start+a-24*SAMPLES
            assert abs(float(event["rendered_b01"])-(ORIGIN+at/SAMPLES)) < 1e-6
            assert at+n <= len(mix), "Last response needs a longer audio tail"
            shots[at:at+n] += raw
            events.append(dict(game=game, paced=path.name, cut_sample=at, cut_end_exclusive=at+n,
                               b01_sample=ORIGIN*SAMPLES+at, **event))
        assert cursor == len(pcm)
        # Confirm the complete 2 s in-point against the standalone captured WAV.
        with wave.open(str(path / "shot.wav")) as h:
            assert h.getparams()[:4] == (2, 3, 48000, 96000)
            assert h.readframes(96000) == packed(shots[start:start+96000])
        mix += shots
    write_table(out / "cues.csv", events)
    data = packed(mix)
    with wave.open(str(out / "contacts.wav"), "wb") as h:
        h.setparams((2, 3, 48000, 0, "NONE", "NONE"))
        h.writeframes(data)
    print("Paced contacts", len(events), "peak", round(20*math.log10(abs(mix).max()), 2), "dBFS")
    return sha(data)


def packed(mix):
    sample = np.floor(mix*8388608 + .5)
    assert sample.min() >= -8388608 and sample.max() <= 8388607
    return sample.astype("<i4").view(np.uint8).reshape((-1, 4))[:, :3].tobytes()


def verify(file, size, *, digest=None, audio=None, count=LENGTH):
    info = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", file])
    streams = json.loads(info)["streams"]
    assert len(streams) == 1 + int(audio is not None)
    video = streams[0]
    assert (video["width"], video["height"]) == size
    assert video["avg_frame_rate"] == "24/1" and int(video["nb_frames"]) == count
    assert all(float(s["start_time"]) == 0 and abs(float(s["duration"])-count/FPS) < 1e-6 for s in streams)
    if digest is not None:
        raw = subprocess.check_output(FF + ["-i", file, "-map", "0:v", "-threads", "1", "-pix_fmt", "rgb24",
                                           "-f", "framehash", "-hash", "sha256", "-"], text=True)
        got = [line.split(",")[-1].strip() for line in raw.splitlines() if line.startswith("0,")]
        assert len(got) == len(digest) == count
        for f, (encoded, original) in enumerate(zip(got, digest)):
            assert encoded == original, (file, f)
    if audio:
        assert streams[1]["sample_rate"] == "48000" and streams[1]["channels"] == 2
        decoded = subprocess.check_output(FF + ["-i", file, "-map", "0:a", "-c:a", "pcm_s24le",
                                               "-f", "s24le", "-"])
        assert sha(decoded) == audio
    print(file.name, size, count, "frames verified", round(file.stat().st_size / 1e6, 2), "MB", flush=True)


def render(out, takes, gate, log, full=False):
    w, h = GATES[gate]
    if full:
        (name,) = takes
        begin, end = validated(takes[name], name, False)["capture"]
        file = out / (name+"-W.mov")
    else:
        begin, end = ORIGIN, ORIGIN+LENGTH
        file = out / (gate+".mov")
    cmd = FF + ["-f", "rawvideo", "-video_size", f"{w}x{h}", "-pix_fmt", "rgb24",
                "-framerate", str(FPS), "-i", "-", "-an", "-c:v", "libx264rgb", "-crf", "0",
                "-preset", "veryfast", "-tune", "zerolatency", "-g", "48", "-sc_threshold", "0",
                "-threads", "1", "-pix_fmt", "rgb24", "-colorspace", "0", "-color_range", "pc",
                "-color_primaries", "bt709", "-color_trc", "iec61966-2-1", "-video_track_timescale", "24000",
                "-fs", spare(), file]
    hashes = []
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as ff:
        for f, game, row, image in images(takes, full):
            left, top = 0, window(game, f, row)
            if gate == "W_native":
                log[f] = dict(frame=f, local=f-begin, game=game, source=takes[game].name,
                              take_index=row["source_index"], x=left, y=top, w=w, h=h,
                              gesture=row["inputs"], cm=row["cm"], tally=row["tally"],
                              fill=row["fill"], hint=row["hint"], tries=row["tries"],
                              dials=row["dials"], status=row["status"], source_rgba=row["rgba_sha256"],
                              **({} if full else painted(image, game)))
            if gate != "V":
                image = image.crop((left, top, FULL[0], top+1215))
            image = image.convert("RGB")
            if gate != "W_native":
                image = image.resize((w, h), Image.Resampling.LANCZOS)
            assert image.size == (w, h)
            data = image.tobytes()
            hashes.append(sha(data))
            log[f][gate+"_rgb"] = hashes[-1]
            ff.stdin.write(data)
    assert ff.returncode == 0
    verify(file, (w, h), digest=hashes, count=end-begin)


def review(out, gate, audio):
    file = out / (gate + ".mp4")
    # FLAC keeps the 24-bit contacts sample-aligned, including the first transient.
    subprocess.run(FF + ["-i", out / (gate + ".mov"), "-i", out / "contacts.wav",
                      "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-crf", "12",
                      "-preset", "veryfast", "-threads", "1", "-pix_fmt", "yuv420p",
                      "-vf", "scale=iw:ih:out_color_matrix=bt709:flags=lanczos",
                      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1",
                      "-c:a", "flac", "-sample_fmt", "s32", "-strict", "experimental",
                      "-movflags", "+faststart", "-fs", spare(), file], check=True)
    verify(file, GATES[gate], audio=audio)


def wide_sources(edit, out):
    # Match each vertical take frame-for-frame, including the longer outcomes.
    summary = json.loads((edit / "verified.json").read_text(encoding="utf8"))
    rows = table(edit / "frames.csv")
    assert len(rows) == LENGTH and len(summary["takes"]) == len(SHOTS)
    out.mkdir()
    for game, name in zip(SHOTS, summary["takes"]):
        assert name.startswith(game+"-")
        label(name[len(game)+1:])
        log = {}
        render(out, {game: ROOT / name}, "W_native", log, full=True)
        for f in range(SHOTS[game], SHOTS[game]+48):
            ref = rows[f-ORIGIN]
            assert ref["source"] == name and log[f]["W_native_rgb"] == ref["W_native_rgb"]
        write_table(out / (game+"-W.csv"), list(log.values()))
    (out / "verified.json").write_text(json.dumps(dict(edit=edit.name, takes=summary["takes"],
        fps=FPS, dimensions=GATES["W_native"], matched=LENGTH), indent=2)+"\n", encoding="utf8")


def main():
    if not __debug__:
        raise SystemExit("Run without -O to keep verification on")
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("output", type=label)
    ap.add_argument("--sources-for", type=label, help="make full wide sources matching an existing edit")
    ap.add_argument("--take", type=label, default="take01")
    ap.add_argument("--paced", type=label, default="paced")
    for game in SHOTS:
        ap.add_argument("--" + game, type=label, help="use this native take for " + game)
        ap.add_argument("--paced-" + game, type=label, help="use this sound pass for " + game)
    args = ap.parse_args()
    out = ROOT / args.output
    if args.sources_for:
        return wide_sources(ROOT / args.sources_for, out)
    takes = {g: ROOT / (g+"-"+(getattr(args, g) or args.take)) for g in SHOTS}
    live = {g: ROOT / (g+"-"+(getattr(args, "paced_"+g) or args.paced)) for g in SHOTS}
    for g in SHOTS:
        a, b = validated(takes[g], g, False), validated(live[g], g, True)
        inputs = gestures(takes[g], SHOTS[g])
        assert inputs and inputs == gestures(live[g], SHOTS[g]), f"{g} touches differ"
        for field in ("bundle", "ticket", "seed", "progress", "cut"):
            assert a[field] == b[field], (g, field)
    spare()
    out.mkdir()
    audio = contacts(out, live)
    log = {}
    for gate in GATES:
        render(out, takes, gate, log)
    write_table(out / "frames.csv", list(log.values()))
    for gate in ("W", "V"):
        review(out, gate, audio)
    spare()
    (out / "verified.json").write_text(json.dumps(dict(
        frames=[ORIGIN, ORIGIN+LENGTH], fps=FPS, sizes=GATES, contacts_pcm_sha256=audio,
        takes=[v.name for v in takes.values()], paced=[v.name for v in live.values()]
    ), indent=2)+"\n", encoding="utf8")


if __name__ == "__main__":
    main()
