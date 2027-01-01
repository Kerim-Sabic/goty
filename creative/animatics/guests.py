"""B01 shots 09 and 13. Run from the game root with a fresh take name."""
import argparse
import csv
import hashlib
import io
import json
import math
import re
import subprocess
import wave
import zlib
from pathlib import Path

import numpy as np
from PIL import Image


ROOT = Path(".cache/quality/nabke/guests")
HANOI = Path(".cache/quality/claude/landing/hanoi01")
FAIR = Path(".cache/quality/amrudin/fair-8700-1798806523416")
CASE = Path(".cache/quality/amrudin/film/shell01/instrument.png")
W, V = (1920, 1080), (1080, 1920)
FPS, RATE = 24, 48000
SPF = RATE // FPS
LZ = Image.Resampling.LANCZOS
HANOI_BOX = (690, 60, 540, 960)
CLOSE_BOX = (600, 0, 720, 1080)
FAIR_BOX = {"W": (738, 60, 444, 960), "V": (96, 0, 888, 1920)}
FF = ["ffmpeg", "-nostdin", "-hide_banner", "-v", "error", "-xerror", "-n",
      "-threads", "1", "-filter_threads", "1", "-filter_complex_threads", "1"]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def csv_out(path, rows):
    with path.open("x", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)


def csv_in(path):
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def budget():
    # Allow for the final MOV index, PCM, manifests and small review sheets.
    available = 1_360_000_000 - sum(p.stat().st_size for p in ROOT.rglob("*") if p.is_file())
    if available < 20_000_000:
        raise RuntimeError("Insufficient room inside the guests scratch allowance")
    return str(available)


def stream_info(path):
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-threads", "1", "-show_streams", "-of", "json", path
    ]))["streams"]


def decode_hanoi(path, size):
    """Read just [576,624). Use RGBA to compare with the browser's original hashes."""
    v = stream_info(path)[0]
    assert float(v["start_time"]) == 0
    assert (v["width"], v["height"]) == size and v["pix_fmt"] == "gbrp"
    assert v["avg_frame_rate"] == "24/1" and int(v["nb_frames"]) == 120
    cmd = FF + ["-i", path, "-map", "0:v:0", "-vf", "trim=start_frame=24:end_frame=72",
                "-fps_mode", "passthrough", "-threads", "1", "-pix_fmt", "rgba", "-f", "rawvideo", "-"]
    length = math.prod(size) * 4
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as proc:
        for frame in range(576, 624):
            raw = proc.stdout.read(length)
            assert len(raw) == length, (path, frame)
            yield frame, raw
        assert not proc.stdout.read(1) and proc.wait() == 0


def encode(path, size, keys, spool):
    """One encoder at a time. Check every decoded RGB pixel and presentation timestamp."""
    width, height = size
    cmd = FF + ["-f", "rawvideo", "-video_size", f"{width}x{height}", "-pix_fmt", "rgb24",
                "-framerate", str(FPS), "-i", "-", "-an", "-c:v", "libx264rgb", "-crf", "0",
                "-preset", "veryfast", "-tune", "zerolatency", "-g", "24", "-sc_threshold", "0",
                "-threads", "1", "-pix_fmt", "rgb24", "-colorspace", "0", "-color_range", "pc",
                "-color_primaries", "bt709", "-color_trc", "iec61966-2-1",
                "-video_track_timescale", "24000", "-fs", budget(), path]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
        last = None
        for key in keys:
            if key != last:
                rgb = zlib.decompress(spool[key])
                assert len(rgb) == width * height * 3
                last = key
            proc.stdin.write(rgb)
        proc.stdin.close()
        assert proc.wait() == 0, path
    video, = stream_info(path)  # a single stream, no embedded sound
    assert video["codec_type"] == "video" and video["pix_fmt"] == "gbrp"
    assert (video["width"], video["height"]) == size and video["avg_frame_rate"] == "24/1"
    assert int(video["nb_frames"]) == len(keys) and float(video["start_time"]) == 0
    assert float(video["duration"]) == len(keys) / FPS and video["color_range"] == "pc"
    check = subprocess.check_output(FF + ["-i", path, "-map", "0:v:0", "-threads", "1",
                                         "-fps_mode", "passthrough", "-pix_fmt", "rgb24",
                                         "-f", "framehash", "-hash", "sha256", "-"], text=True)
    rows = [line.split(",") for line in check.splitlines() if line.startswith("0,")]
    assert "#tb 0: 1/24" in check and len(rows) == len(keys)
    assert [int(row[2]) for row in rows] == list(range(len(keys)))
    assert [row[-1].strip() for row in rows] == keys
    print(path.as_posix(), len(rows), "RGB frames verified", flush=True)
    return dict(size=size, frames=len(rows), distinct=len(set(keys)), sha256=digest(path))


def cache(spool, image):
    data = image.tobytes()
    key = sha(data)
    if key not in spool:
        spool[key] = zlib.compress(data, 1)
        assert sum(map(len, spool.values())) < 350_000_000
    return key


def plate(image, base, box):
    x, y, w, h = box
    target = base.copy()
    # Opaque gameplay goes on last. No case pixel can cover the aperture.
    insert = image.resize((w, h), LZ)
    target.paste(insert, (x, y))
    assert target.crop((x, y, x+w, y+h)).tobytes() == insert.tobytes()
    return target


def housing():
    with Image.open(CASE) as image:
        assert image.mode == "RGBA" and image.size == W
        return image.copy()


def layers(shot, gate):
    size = V if gate == "V" else W
    base = Image.new("RGB", size, "#0A2346" if shot == "09" else "#101D34")
    shell = housing()
    if shot == "09":
        return base, shell
    brass = Image.new("RGBA", size)

    def portion(box, x, y, width, height):
        part = shell.crop(box)
        if part.size != (width, height):
            part = part.resize((width, height), LZ)
        brass.paste(part, (x, y))

    if gate == "W-close":
        for left, x in [(634, 544), (1230, 1320)]:
            portion((left, 60, left+56, 1020), x, 0, 56, 1080)
    elif gate == "W":
        # Shorten only the two straight beams between the corner and crest.
        # Corners, bindings, tick marks and the central flower stay at 1:1.
        for left, right, x, end in [(630, 738, 678, 786), (738, 930, 786, 930),
                                    (930, 990, 930, 990), (990, 1182, 990, 1134),
                                    (1182, 1290, 1134, 1242)]:
            portion((left, 0, right, 1080), x, 0, end-x, 1080)
    else:
        # Straight side members from the same case. Extend the plain sections
        # between the bindings and the gauge marks, leaving both motifs intact.
        for x, left in [(0, 634), (984, 1230)]:
            for top, bottom, y, end in [(60, 230, 0, 291), (230, 350, 291, 634),
                                        (350, 730, 634, 1286), (730, 850, 1286, 1629),
                                        (850, 1020, 1629, 1920)]:
                portion((left, top, left+56, bottom), x, y, 96, end-y)
    return base, brass


def stage(shot, gate):
    base, brass = layers(shot, gate)
    base.paste(brass, mask=brass.getchannel("A"))
    return base


def read_pcm(path, channels, width, count):
    with wave.open(str(path), "rb") as f:
        assert f.getparams()[:4] == (channels, width, RATE, count)
        raw = f.readframes(count)
        assert len(raw) == count*width*channels
        return raw


def cue(name, base, start, end, peak, gain, rate):
    return dict(name=name, cut_sample=start, cut_end_exclusive=end, b01_sample=base*SPF+start,
                frame_b01=base+start/SPF, peak_b01=base+peak/SPF, gain=gain, rate=rate)


def sound(out, pcm, events, length):
    assert len(pcm) == length * 6
    path = out / "contacts.wav"
    with wave.open(str(path), "wb") as f:
        f.setparams((2, 3, RATE, length, "NONE", "not compressed"))
        f.writeframes(pcm)
    assert read_pcm(path, 2, 3, length) == pcm
    packed = np.frombuffer(pcm, dtype=np.uint8).reshape(length, 2, 3)
    pcm32 = np.zeros((length, 2, 4), dtype=np.uint8)
    pcm32[:, :, 1:] = packed
    peak = np.abs(pcm32.view("<i4").astype(float)).max() / 2**31
    assert 0 < peak < 0.999
    outside = np.ones(length, dtype=bool)
    for e in events:
        p, q = e["cut_sample"], e["cut_end_exclusive"]
        assert 0 <= p < q <= length and packed[p:q].any()
        outside[p:q] = False
    assert not packed[outside].any(), "Unexpected samples beyond the logged contacts"
    csv_out(out / "cues.csv", events)
    return dict(samples=length, rate=RATE, bits=24, channels=2,
                peak_dbfs=round(20*math.log10(peak), 3), sha256=digest(path))


def drop_sound(out):
    # Preserve the recorded sample offsets, even the 16 samples after f598.
    pcm = read_pcm(HANOI / "contacts.wav", 2, 3, 120*SPF)
    assert pcm == subprocess.check_output(FF + ["-i", HANOI / "source.mov", "-map", "0:a:0",
                                                "-c:a", "pcm_s24le", "-f", "s24le", "-"])
    a, b = 24*SPF, 72*SPF
    events = []
    for c in csv_in(HANOI / "contacts.csv"):
        p, q = int(c["first_sample"]), int(c["end_exclusive"])
        if q <= a or p >= b:
            continue
        events.append(cue(c["name"], 576, p-a, q-a, int(c["peak_sample"])-a,
                          float(c["gain"]), float(c["rate"])))
    assert [(e["name"], e["cut_sample"]) for e in events] == [
        ("key-primary-2", 44016), ("parachute-2", 44016)]
    return sound(out, pcm[a*6:b*6], events, b-a)


def light_sound(out, contacts):
    # Audit the original fair-stem.py sum from the observed buffers. Only use
    # the existing summed WAV as audio, never layer its component files again.
    length = 168*SPF
    mono = read_pcm(FAIR / "contacts.wav", 1, 2, length)
    samples = np.zeros(length)
    events = []
    assert [c["frame"] for c in contacts] == [33, 98, 98]
    for i, c in enumerate(contacts):
        raw = np.fromfile(FAIR / f"effect-{i}.f32", dtype="<f4")
        assert len(raw) == c["samples"] and c["channels"] == 1 and not c["args"]
        index = np.arange(0, len(raw), c["speed"] * c["rate"] / RATE)
        voice = np.interp(index, np.arange(len(raw)), raw) * c["amplitude"]
        start = c["frame"] * SPF
        samples[start:start+len(voice)] += voice
        name = ("review", "confirm", "koi")[i]
        events.append(cue(name, 768, start, start+len(voice), start+int(np.argmax(abs(voice))),
                          c["amplitude"], c["speed"]))
    assert np.rint(samples * 32767).astype("<i2").tobytes() == mono
    # Exact 16 to 24 bit extension. Both channels carry the same original level.
    pair = np.zeros((length, 2, 3), dtype=np.uint8)
    pair[:, :, 1:] = np.frombuffer(mono, dtype=np.uint8).reshape(length, 1, 2)
    assert all(pair[:, i, 1:].tobytes() == mono for i in (0, 1))
    return sound(out, pair.tobytes(), events, length)


def finish(out, rows, spool, movies, info):
    csv_out(out / "frames.csv", rows)
    info["movies"] = {}
    for name in movies:
        keys = [r[name] for r in rows]
        info["movies"][name] = encode(out / f"{name}.mov", V if name == "V" else W, keys, spool)
    info["fps"] = FPS
    info["case_sha256"] = digest(CASE)
    info["cut"] = [rows[0]["frame_b01"], rows[-1]["frame_b01"]+1]
    (out / "verified.json").write_text(json.dumps(info, indent=2)+"\n", encoding="utf-8")


def hanoi(out):
    out.mkdir()
    take = json.loads((HANOI / "capture.json").read_text(encoding="utf-8"))
    assert (take["in"], take["end"], take["cut"], take["fps"]) == (552, 672, [576, 624], FPS)
    assert not take["errors"] and not take["status"]["errors"] and len(take["cuts"]) == 120
    assert take["base"] == "http://127.0.0.1:8700/" and not take["blocked"]["external"]
    assert not take["blocked"]["write"] and take["observations"]["layout"]["wide"] == [0, 893, 2160, 1215]
    data = csv_in(HANOI / "frames.csv")
    assert [int(r["frame_b01"]) for r in data] == list(range(552, 672))
    assert all(r["city"] == "Hanoi" for r in data[24:72])
    assert data[45]["inputs"] == "touchdown-action pointerdown"
    assert "pointerup" in data[46]["inputs"] and data[46]["phase"] == "air"
    assert data[73]["cue_starts"] == "pin-lands-2"
    assert next(r["frame_b01"] for r in data if r["distance"] == "263 km" and r["score"] == "84 pts") == "646"

    rows, spool = [], {}
    base = stage("09", "W")
    for f, rgba in decode_hanoi(HANOI / "source.mov", (2160, 3840)):
        i = f-552
        assert sha(rgba) == take["cuts"][i], f
        image = Image.frombytes("RGBA", (2160, 3840), rgba).convert("RGB")
        crop = memoryview(rgba)[893*2160*4:2108*2160*4]
        row = dict(frame_b01=f, source_frame=i, phase=data[i]["phase"], inputs=data[i]["inputs"],
                   coords=data[i]["coords"], W_source="source.mov" if f < 598 else "wide.mov",
                   native_rgba=take["cuts"][i], crop_rgba=sha(crop),
                   V=cache(spool, image.resize(V, LZ)), W=None)
        if f < 598:
            row["W"] = cache(spool, plate(image, base, HANOI_BOX))
        rows.append(row)
    for f, rgba in decode_hanoi(HANOI / "wide.mov", (2160, 1215)):
        row = rows[f-576]
        assert sha(rgba) == row["crop_rgba"], f
        if f >= 598:
            image = Image.frombytes("RGBA", (2160, 1215), rgba).convert("RGB")
            row["W"] = cache(spool, image.resize(W, LZ))
    assert len(rows) == 48 and all(r["W"] for r in rows)
    finish(out, rows, spool, ("W", "V"), dict(
        source=HANOI.as_posix(), origin=552, source_frames=[24, 72],
        handles_b01=[[552, 576], [624, 672]], native_wide_xywh=[0, 893, 2160, 1215],
        input_sha256={name: digest(HANOI / name) for name in ("source.mov", "wide.mov", "contacts.wav")},
        contacts=drop_sound(out)))


def fair(out):
    out.mkdir()
    take = json.loads((FAIR / "take.json").read_text(encoding="utf-8"))
    assert (take["frames"], take["fps"], take["origin"]) == (168, FPS, "http://127.0.0.1:8700/")
    assert not take["errors"] and not take["proof"]
    assert take["log"][-1] == {"seat": 0, "light": 7, "stage": 5, "from": 312, "to": 262}
    assert [(p["name"], p["frame"], p["down"]) for p in take["points"]] == [
        ("fair-review", 30, True), ("fair-review", 33, False),
        ("fair-confirm", 95, True), ("fair-confirm", 98, False)]
    events = {p["frame"]: p["name"] + (" down" if p["down"] else " up") for p in take["points"]}
    movies = ("W", "V", "W-close")
    bases = {k: stage("13", k) for k in movies}
    rows, spool, changes = [], {}, []
    previous = None
    sequence = hashlib.sha256()
    for i in range(168):
        data = (FAIR / f"{i:03d}.png").read_bytes()
        key = sha(data)
        sequence.update(bytes.fromhex(key))
        # Only reuse a resize when the corresponding source PNG is identical.
        if previous != key:
            changes.append(i)
            previous = key
            with Image.open(io.BytesIO(data)) as image:
                assert image.size == (1170, 2532) and image.mode == "RGB"
                pictures = {k: cache(spool, plate(image, bases[k], box)) for k, box in FAIR_BOX.items()}
                if i < 98:
                    # 1170 x 1755, exactly 2:3. The whole modal incl. Cancel stays inside.
                    crop = image.crop((0, 388, 1170, 2143))
                    framed = plate(crop, bases["W-close"], CLOSE_BOX)
                    pictures["W-close"] = cache(spool, framed)
                else:
                    pictures["W-close"] = pictures["W"]
        rows.append(dict(frame_b01=768+i, source_frame=i, inputs=events.get(i, ""),
                         png=key, **pictures))
    assert changes == [0, 1, 30, 31, 33, 42, 95, 96, 98]
    # Lock the original ordered PNG sequence, including the unmodified receipt hold.
    assert sequence.hexdigest() == (
        "8bd369c52ff6117a5a23dad8a52d7cecb312c0e55d86731f7b48ef82f82c6fb2")
    assert all(r["W-close"] == r["W"] for r in rows[98:])
    stud = {k: [x + w*585/1170, y + h*1123.5/2532] for k, (x, y, w, h) in FAIR_BOX.items()}
    finish(out, rows, spool, movies, dict(
        source=FAIR.as_posix(), origin=768, source_frames=[0, 168], handles_b01=[],
        png_sequence_sha256=sequence.hexdigest(), change_frames_b01=[768+i for i in changes],
        apertures_xywh=FAIR_BOX, f935_stud_xy=stud,
        close_source_xywh=[0, 388, 1170, 1755], close_return_b01=866,
        contacts=light_sound(out, take["contacts"]), layout="dual mono from fair-stem contacts.wav"))


def export_layers(out):
    """Static straight-alpha art and two mattes. Verify against the delivered frames."""
    for shot in ("09", "13"):
        folder = out / shot
        target = folder / "layers"
        info = json.loads((folder / "verified.json").read_text(encoding="utf-8"))
        assert digest(CASE) == info["case_sha256"]
        target.mkdir()
        layouts = {"W": (HANOI_BOX, [576, 598])} if shot == "09" else {
            "W": (FAIR_BOX["W"], [768, 936]), "W-close": (CLOSE_BOX, [768, 866])}
        frames = csv_in(folder / "frames.csv")
        manifest = {}
        for gate, (box, span) in layouts.items():
            x, y, w, h = box
            rect = (x, y, x+w, y+h)
            navy, brass = layers(shot, gate)
            brass.paste((0, 0, 0, 0), rect)
            aperture = Image.new("L", W)
            aperture.paste(255, rect)
            matte = brass.getchannel("A").point(lambda a: 255-a)
            matte.paste(0, rect)
            files = {}
            for name, layer in (("base", navy), ("brass", brass), ("picture", aperture), ("matte", matte)):
                file = target / f"{gate}-{name}.png"
                layer.save(file)
                files[name] = file.name
            # Re-open the delivered layers. Replacing the backing and putting the
            # original back must recover every pixel, including fractional edges.
            with Image.open(target / files["base"]) as base, Image.open(target / files["brass"]) as rail:
                backing = base.copy()
                alpha = np.array(rail.getchannel("A"), dtype=np.int16)
                backing.paste(rail, mask=rail.getchannel("A"))
            with Image.open(target / files["picture"]) as picture, Image.open(target / files["matte"]) as replace:
                assert picture.getbbox() == rect and replace.crop(rect).getbbox() is None
                assert np.all(alpha + np.asarray(picture) + np.asarray(replace) == 255)
                count = span[1] - span[0]
                cmd = FF + ["-i", folder / f"{gate}.mov", "-map", "0:v:0", "-frames:v", str(count),
                            "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"]
                with subprocess.Popen(cmd, stdout=subprocess.PIPE) as proc:
                    previous = None
                    assert [int(r["frame_b01"]) for r in frames[:count]] == list(range(*span))
                    for r in frames[:count]:
                        raw = proc.stdout.read(math.prod(W)*3)
                        assert sha(raw) == r[gate]
                        if r[gate] != previous:
                            frame = Image.frombytes("RGB", W, raw)
                            assert Image.composite(frame, backing, picture).tobytes() == raw
                            previous = r[gate]
                    assert not proc.stdout.read(1) and proc.wait() == 0
            manifest[gate] = dict(use_b01=span, aperture_xywh=box, files=files, verified=count)
        (target / "layout.json").write_text(json.dumps(manifest, indent=2)+"\n", encoding="utf-8")
        print(target.as_posix(), "verified", flush=True)


def main():
    if not __debug__:
        raise RuntimeError("Run without -O so all checks are active")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("take", help="unused name below the guests scratch directory")
    parser.add_argument("--layers-only", action="store_true", help="add layers to a verified take")
    args = parser.parse_args()
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,47}", args.take):
        parser.error("Use one simple directory name")
    out = ROOT / args.take
    budget()
    if args.layers_only:
        for shot in ("09", "13"):
            folder = out / shot
            if folder.resolve().parent != out.resolve() or out.resolve().parent != ROOT.resolve():
                parser.error("Expected local take and shot folders")
            if not (folder / "verified.json").is_file() or (folder / "layers").exists():
                parser.error("Both verified shots must exist without layers")
    else:
        out.mkdir(parents=True, exist_ok=False)
        hanoi(out / "09")
        fair(out / "13")
    export_layers(out)
    budget()


if __name__ == "__main__":
    main()
