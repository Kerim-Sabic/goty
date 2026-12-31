"""Original one-shot ambience. Local synthesis, decoded QC and optional private listening reels."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess
import wave

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets/fields"
MANIFEST = ROOT / "audio/fields.json"
DESK = ROOT / ".cache/quality/amrudin/fields"
RATE = 48000
# Duration in milliseconds and nominal level before the ambience slider.
FIELDS = {
    "cloudbreak": ((2090, 1840, 1960), .17),
    "petalreach": ((1830, 1640, 2010), .23),
    "meridian": ((1710, 1910, 1570), .18),
    "emberfall": ((2040, 1790, 1890), .20),
    "frostveil": ((1990, 1740, 2120), .19),
    "sunken-crown": ((2150, 1770, 1920), .23),
}
# Same K-weighting at 48 kHz as the bank's tools/sound-audit.py.
K = [[1.53512485958697,-2.69169618940638,1.19839281085285,1,-1.69065929318241,.73248077421585],
     [1,-2,1,1,-1.99004745483398,.99007225036621]]


def db(v):
    return round(float(20*np.log10(max(float(v), 1.e-10))), 3)


def energy(x, window=0):
    if window:
        s = np.cumsum(np.r_[0., sosfilt(K, x)**2])
        return db(np.sqrt(np.max(s[window:]-s[:-window])/window))
    return db(np.sqrt(np.mean(x*x)))


def true_peak(x):
    return db(np.max(abs(resample_poly(x, 4, 1, window=("kaiser", 9)))))


def arc(t, at, width):
    return np.sin(np.pi*np.clip((t-at)/width, 0, 1))**2


def decay(t, rise, fall):
    t = np.maximum(t, 0.)
    return (1-np.exp(-t/rise))**2*np.exp(-t/fall)


def sculpt(key, take):
    rng = np.random.default_rng(34561+sum(key.encode())*31+take)
    rand = rng.uniform
    ms = FIELDS[key][0][take]
    t = np.arange(ms*48)/48
    out = np.zeros_like(t)
    rad = 2*np.pi/1000

    def noise(low, high, order=2):
        x = sosfilt(butter(order, [low, high], fs=RATE, btype="bandpass", output="sos"), rng.normal(size=len(t)))
        return x/np.std(x)

    def air(lo, hi, start, width, gain, flutter=8):
        # Correlated gusts, independently moving high and low bands.
        env = arc(t, start, width)**.7
        out[:] += gain*noise(lo, hi)*env*(1+.19*np.tanh(noise(2, flutter)))

    def body(start, freq, life, gain, modes, rise=4., bend=-.04):
        # Distributed material resonances with unequal decay times. No tuned chords.
        a = int(start*48)
        s = t[:min(len(t)-a, int(life*6*48))]
        for j, ratio in enumerate(modes):
            time = (s+bend*life*(1-np.exp(-s/life)))
            out[a:a+len(s)] += (gain/(1+.49*j) * decay(s, rise, life/(1+.41*j))
                               * np.sin(freq*ratio*rad*time+rand(0, 6.28)))

    def drops(start, width, count, low, high, gain):
        # A rising bubble resonance as the air pocket collapses. Scatter size and release.
        for _ in range(count):
            f = np.exp(rand(np.log(low), np.log(high)))
            a = int((start+width*rand())*48)
            life = rand(8, 24)*(590/f)**.52
            s = t[:min(len(t)-a, int(life*6*48))]
            p = rad*f*(s-rand(.11, .27)*life*(1-np.exp(-s/life)))
            out[a:a+len(s)] += gain*rand(.35, 1)*decay(s, rand(1, 3), life)*(np.sin(p)+.2*np.sin(2.04*p))

    def flakes(at, width, count, gain, base):
        # Microfractures release filtered grit with only a weak rigid resonance.
        grains = noise(base*.65, base*2.6, 1)
        for _ in range(count):
            start = at+rand()*width
            a = int(start*48)
            life = rand(4, 16)
            s = t[:min(len(t)-a, int(life*6*48))]
            strength = gain*rand(.11, .77)
            out[a:a+len(s)] += grains[a:a+len(s)]*decay(s, rand(.6, 2.6), life)*strength*.66
            body(start, base*rand(.75, 1.41), life, strength*.23, [1, 1.59, 2.17], 1.4, rand(-.03, .03))

    if key == "cloudbreak":
        air(150, 550, -110, ms*.88, .39)
        air(680, 1760, 15, ms*.71, .22)
        if take == 0:
            # A distant bird turns away, leaving a fainter companion call.
            for at, width, f, gain in [(391, 195, 2060, .29), (663, 97, 2210, .20), (1425, 242, 1820, .16)]:
                u = (t-at)/width
                freq = f*np.interp(u, [0,.29,.64,1], [.8,1.12,1.17,.73])
                phi = np.cumsum(freq*(1+.009*noise(8, 40)))*rad/48
                out += gain*arc(t, at, width)**.53*(np.sin(phi)+.12*np.sin(2.06*phi))
        else:
            # Grass swept in patches or husks catching on a closing eddy.
            for _ in range(15 if take == 1 else 8):
                air(1100, rand(1800, 3900), rand(0, ms*.8), rand(100, 380), rand(.045, .13), 41)
            if take == 2:
                air(300, 416, 610, 1210, .26)
                flakes(1050, 470, 28, .32, 1380)
    elif key == "petalreach":
        air(310, 990, -50, ms, .18)
        air(1450, 4350, 180, ms*.8, .11)
        if take == 0:  # broad spillway and a change in water depth
            drops(130, 1220, 330, 380, 2100, .31)
            drops(810, 660, 94, 180, 750, .47)
        elif take == 1:  # water running through hollow bamboo
            drops(140, 540, 93, 418, 1790, .32)
            body(597, 361, 68, .77, [1, 2.39, 3.8, 5.67], 9)
            body(629, 269, 57, .49, [1, 1.75, 3.38], 12)
            drops(758, 533, 24, 511, 1800, .42)
        else:
            for at, gain in [(223, 1.12), (694, .72), (847, .89), (1521, .73)]:
                drops(at, 31, 4, 544, 1830, gain)
                air(870, 3450, at-34, 190, .15)
    elif key == "meridian":
        # Strain and release in a weight housing. Irregular slack avoids clock-like signalling.
        air(142, 353, -130, ms, .31)
        air(520, 1270, 140, ms*.74, .13)
        seat = [1060, 1230, 793][take]
        body(117, [174, 246, 211][take], 226, .47, [1, 1.64, 2.82, 4.13], 60, -.055)
        flakes(143, seat-155, [38, 20, 51][take], .6, 764)
        for a in np.sort(rand(160, seat, [13, 6, 21][take])):
            body(a, rand(820, 880), rand(18, 83), rand(.14, .33), [1, 1.48, 2.56, 4.17], 5, -.007)
        body(seat, 153, 73, .83, [1, 1.74, 2.8, 5.1], 9)
        body(seat+17, 786+take*44, 93, .28, [1, 1.52, 2.51], 8, -.004)
        flakes(seat-37, 165, 31, .53, 482)
        if take == 1:
            flakes(945, 488, 24, .53, 670)
    elif key == "emberfall":
        air(112, 335, -113, ms, .54)
        air(445, 914, 140, ms*.74, .17)
        if take == 0:  # heated rock breathing out through a fissure
            air(940, 2300, 310, 1170, .23, 17)
            flakes(411, 847, 44, .87, 533)
        elif take == 1:
            for start, f in [(140, 219), (580, 164), (705, 249), (1120, 185)]:
                body(start, f, 74, rand(.57, .86), [1, 1.76, 2.48, 3.84], 10, -.08)
                flakes(start, 184, 9, .65, 474)
        else:
            air(650, 1775, 50, 835, .18, 27)
            flakes(160, 793, 112, .395, 688)
            air(1130, 2700, 779, 975, .18, 18)
            flakes(1060, 354, 11, .36, 766)
    elif key == "frostveil":
        air(177, 481, -93, ms, .29)
        air(785, 1540, 241, ms*.86, .14)
        if take == 1:  # uneven billows of thick sailcloth
            for a, d in [(74, 412), (328, 221), (412, 707), (1097, 489)]:
                air(480, 2700, a, d, .25, 30)
                body(a+47, rand(163, 233), 56, .77, [1, 2.41, 3.65], 14)
        else:
            start = [390, 0, 725][take]
            body(start-270, 188, 351, .52, [1, 1.9, 3.13], 89, .23 if take else -.11)
            for i in range(3 if take else 2):
                at = start+i*rand(182, 352)
                body(at, rand(850, 1100), rand(73, 133), .31, [1, 1.71, 2.67], 9, -.062)
                flakes(at, 209, 21, .45, 1380)
                flakes(at+48, 94, 8, .54, 694)
            if take == 2:
                air(310, 735, 1000, 898, .28)
    else:  # Sunken Crown
        air(108, 473, -53, ms, .32)
        air(720, 1990, 231, ms*.8, .12)
        if take == 0:
            air(990, 3820, 27, 1641, .17, 16)
            drops(550, 1060, 224, 380, 2500, .22)
            flakes(1150, 723, 76, .29, 1200)
        elif take == 1:
            drops(181, 817, 78, 146, 591, .62)
            drops(798, 613, 94, 457, 1740, .37)
        else:
            air(320, 1326, 31, 999, .32)
            flakes(409, 776, 101, .41, 734)
            drops(814, 744, 105, 320, 1514, .32)

    # Diffuse short tails against the surrounding stone. All time shifts are causal.
    wet = out.copy()
    for _ in range(24):
        lag = int(rand(17, 202)*48)
        wet[lag:] += out[:-lag]*rand(-.14, .14)*np.exp(-lag/(48*135))
    x = sosfilt(butter(3, [106, 4680], fs=RATE, btype="bandpass", output="sos"), wet)
    x *= np.sin(np.minimum(1, t/76)*np.pi/2)**2 * np.sin(np.minimum(1, t[::-1]/164)*np.pi/2)**2
    return x * 10**((-21.6-energy(x, 9600))/20)

def read(path, channels=1):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-xerror", "-nostdin", "-i", path,
                                   "-ar", "48000", "-ac", str(channels), "-f", "f32le", "-"])
    return np.frombuffer(raw, "<f4").astype(float).reshape((-1, channels)).T


def item(folder, key, i, render):
    path = folder / f"{key}-{i}.mp3"
    if render:
        src = sculpt(key, i)
        if np.max(abs(src)) > .86:
            raise ValueError(f"source peak {path}")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", "48000", "-ac", "1", "-i", "-",
                        "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "96k", "-write_xing", "1", path],
                       input=src.astype("<f4").tobytes(), check=True)
    info = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
        "stream=codec_name,sample_rate,channels,bit_rate", "-of", "json", path]))["streams"]
    if info != [dict(codec_name="mp3", sample_rate="48000", channels=1, bit_rate="96000")]:
        raise ValueError(path)
    x = read(path)[0]
    data = path.read_bytes()
    stats = dict(file=path.name, bytes=len(data), durationMs=len(x)/48,
                 sha256=hashlib.sha256(data).hexdigest(), dc=round(float(x.mean()), 8),
                 rmsDb=energy(x), k200Db=energy(x, 9600), edgeDb=db(max(abs(x[0]), abs(x[-1]))),
                 truePeakDb=true_peak(x))
    if (len(x) != 48*FIELDS[key][0][i] or not np.isfinite(x).all() or stats["truePeakDb"] > -5
            or abs(x.mean()) > .0003 or stats["edgeDb"] > -58 or abs(stats["k200Db"]+22) > .85):
        raise ValueError(stats)
    return x, stats


def montage(takes):
    # Three fixed slots. Compress scheduling gaps for review only.
    out = np.zeros(3*120000)
    for i, x in enumerate(takes):
        start = 120000*i + 7680
        out[start:start+len(x)] = x
    return out


def context(key, night, fields):
    # Audition local map assets in memory. No music or ambience is written to the releases.
    idx = list(FIELDS).index(key)
    offset = (4+idx*2)*RATE
    n = fields.size
    bed = read(ROOT / "assets/audio" / (("night" if night else "sky")+f"-{idx%3}.mp3"))[0, offset:offset+n]
    music = read(ROOT / "assets/music" / (key+".mp3"), 2)[:, offset:offset+n]
    level = FIELDS[key][1]*(.62 if night else 1)
    base = music*(.225 if night else .39)+bed*.56*.68
    return base, base+fields*level*.68


def audit(folder, render, reels):
    jobs = [(key,i) for key in FIELDS for i in range(3)]
    if render:
        folder.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(3) as pool:
        decoded = dict(zip(jobs, pool.map(lambda p: item(folder,*p,render), jobs)))
    if set(folder.glob("*.mp3")) != {folder/r["file"] for x,r in decoded.values()}:
        raise ValueError("unexpected file")
    total = sum(r["bytes"] for x,r in decoded.values())
    if total >= 500000 or len({r["sha256"] for x,r in decoded.values()}) != 18:
        raise ValueError("size or duplicate")
    report = dict(rate=RATE, channels=1, kbps=96, bytes=total, nightMultiplier=.62, realms={})
    for key, (_,level) in FIELDS.items():
        sounds, rows = zip(*(decoded[key,i] for i in range(3)))
        fields = montage(sounds)
        if reels:
            DESK.mkdir(parents=True, exist_ok=True)
            with wave.open(str(DESK/(key+".wav")), "wb") as output:
                output.setparams((1,2,RATE,0,"NONE",""))
                output.writeframes(np.rint(fields*32767).astype("<i2").tobytes())
        if np.ptp([r["k200Db"] for r in rows]) > .75:
            raise ValueError(key+" gain mismatch")
        result = dict(level=level, takes=rows)
        report["realms"][key] = result
        for light in ["day","night"]:
            base, mix = context(key, light=="night", fields)
            peak = max(map(true_peak, mix))
            if peak > -3:
                raise ValueError(key+" mix headroom")
            result[light] = dict(truePeakDb=peak, baseRmsDb=energy(base), mixRmsDb=energy(mix))
        print(key, [r["rmsDb"] for r in rows], "mix day/night TP", result["day"]["truePeakDb"],result["night"]["truePeakDb"])
    print(total, "bytes")
    return json.dumps(report, indent=2)+"\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--render", action="store_true", help="Build privately for review")
    mode.add_argument("--write", action="store_true", help="Copy reviewed local MP3s and manifest")
    parser.add_argument("--reels", action="store_true", help="Make a dry WAV for each realm in scratch")
    args = parser.parse_args()
    stage = DESK / "renders"
    folder = stage if args.render or args.write else OUTPUT
    report = audit(folder, args.render, args.reels)
    preview = DESK / "audit.json"
    if args.render:
        preview.write_text(report, encoding="utf8")
    elif args.write:
        if report != preview.read_text(encoding="utf8"):
            raise ValueError("stage changed")
        OUTPUT.mkdir(parents=True, exist_ok=True)
        for path in stage.glob("*.mp3"):
            (OUTPUT/path.name).write_bytes(path.read_bytes())
        MANIFEST.write_text(report, encoding="utf8")
    elif report != MANIFEST.read_text(encoding="utf8"):
        raise ValueError("manifest drift")
    print("PASS 18 distinct MP3s, six realms, twelve mix checks")


if __name__ == "__main__":
    main()
