"""Witlands contact effects. Synthesize locally, audition, then copy only the approved MP3s."""
import argparse
import foley
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess
import wave

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

ROOT = Path(__file__).resolve().parents[1]
BANK = ROOT / "assets/contact"
MANIFEST = ROOT / "audio/contact.json"
DESK = ROOT / ".cache/quality/amrudin/foley"
RATE = 48000

# Frames in milliseconds, loudest 50 ms K-weighted RMS target, playback gain before user settings.
CUES = {
    "nav-map": ((171, 163, 179), -16.3, .57),
    "nav-play": ((109, 116, 103), -14.8, .52),
    "nav-crew": ((181, 192, 176), -15.7, .52),
    "nav-hero": ((194, 202, 185), -16.2, .53),
    "pip-paw": ((84, 91, 87), -17.8, .34),
    "pip-curious": ((309, 332, 288), -17.0, .50),
    "bridge-seat": ((294, 284, 305), -15.7, .62),
    "water-step": ((93, 108, 101), -19.5, .29),
    "water-gate": ((243, 260, 232), -17.2, .43),
    "water-float": ((515, 555, 571), -17.9, .55),
    "rope-knot": ((143, 154, 139), -17.2, .46),
    "key-soft": ((85, 90, 92), -18.8, 0.45),
    "key-primary": ((132, 143, 136), -16.9, 0.53),
    "key-catch": ((131, 139, 133), -17.9, 0.51),
    "key-slip": ((157, 164, 160), -17.9, 0.51),
    "key-card": ((113, 117, 122), -17.9, 0.51),
    "key-mode": ((84, 86, 89), -18.6, 0.5),
    "key-info": ((176, 187, 184), -18, 0.49),
    "key-clasp": ((152, 153, 146), -17.4, 0.5),
    "key-plot": ((95, 93, 98), -18.4, 0.44),
    "key-review": ((148, 142, 151), -18.1, 0.49),
    "key-dismiss": ((124, 120, 126), -18.6, 0.47),
    "key-toggle": ((99, 104, 94), -18.1, 0.48),
    "key-social": ((158, 169, 160), -18.3, 0.5),
}
# Same BS.1770 filters as tools/sound-audit.py at 48 kHz.
K = [[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, .73248077421585],
     [1, -2, 1, 1, -1.99004745483398, .99007225036621]]


def db(x):
    return float(20*np.log10(max(x, 1e-10)))


def k50(x):
    e = np.cumsum(np.r_[0., sosfilt(K, x)**2])
    n = RATE//20
    return db(np.sqrt(np.max(e[n:]-e[:-n])/n))


def true_peak(x):
    return db(abs(resample_poly(x, 4, 1, window=("kaiser", 9))).max())


def curve(t, *points):
    return np.interp(t, *zip(*points))


def pulse(t, rise, decay):
    t = np.maximum(t, 0)
    return (1-np.exp(-t/rise))**2 * np.exp(-t/decay)


def synth(name, i):
    lengths, target, _ = CUES[name]
    rng = np.random.default_rng(90117 + 13*sum(name.encode()) + i)
    t = np.arange(lengths[i]*48) / 48  # ms
    u = t/lengths[i]
    tau = 2*np.pi

    def grain(lo, hi):
        x = sosfilt(butter(2, (lo, hi), btype="bandpass", fs=RATE, output="sos"),
                    rng.normal(size=len(t)))
        return x/np.std(x)

    def hit(at, f, life, modes, rise):
        # Short, independently damped inharmonic modes of the struck object.
        s = np.maximum(t-at, 0)
        return sum(gain*pulse(s, rise, life*decay) *
                   np.sin(tau*f*ratio*(s+.45*(1-np.exp(-s/3)))/1000 + rng.uniform(-.45, .45))
                   for ratio, gain, decay in modes)

    wood = [(1, 1, 1), (1.69, .61, .79), (2.76, .54, .66), (4.27, .28, .4), (6.19, .16, .28)]
    def bubble(at, hz, life, amount):
        # The air pocket shrinks as the neck of a drop closes. The pitch
        # curves upward rapidly, then the surface absorbs the resonance.
        age = np.maximum(t-at, 0)
        swept = hz * (1 - amount*np.exp(-age/(life*.68)))
        phase = tau*np.cumsum(swept)/RATE
        return pulse(age, 1.6, life) * (np.sin(phase) + .14*np.sin(phase*2.14))

    if name == "bridge-seat":
        f = [168, 184, 158][i]
        x = hit(0, f, 53, wood, 1.4) + .37*grain(153, 810)*pulse(t, 2, 32)
        for n, at in enumerate((19, 50, 94)):
            x += (.7**(n+1))*hit(at+i, f*rng.uniform(1.8, 2.6), 18, wood[:4], 1.8)
        x += .12*grain(510, 2440)*pulse(t-37, 7, 47)
        x += .15*hit(36, 1531+40*i, 46, [(1, 1, 1), (1.64, .42, .65)], 2)
    elif name == "water-step":
        x = .48*grain(530, 1640)*pulse(t, 2, 13)
        x += .6*bubble(1, [833, 752, 943][i], 12, .31)
        x += .2*bubble(8, 1620+i*130, 8, .46)
    elif name == "water-gate":
        x = hit(0, [488, 431, 458][i], 25, wood[:4], 2.5)
        x += .18*grain(620, 2840)*pulse(t, 8, 52)
        x += .38*bubble(31, 1080+120*i, 19, .31)
        x += .19*bubble(78+i*8, 1850-100*i, 14, .34)
    elif name == "water-float":
        x = .42*grain(138, 880)*pulse(t, 9, 62)
        x += .17*grain(640, 3520)*pulse(t-34, 27, 82)
        x += .55*bubble(8, 385+36*i, 33, .25)
        for n, at in enumerate((46, 75, 141, 222, 310)):
            x += .62**(n+1)*bubble(at+rng.uniform(-8, 8), rng.uniform(690, 1650), rng.uniform(15, 27), .24)
        for drop in rng.uniform(35, 241, 21):
            x += .12*bubble(drop, rng.uniform(1050, 3080), rng.uniform(5, 11), .18)
        x += .21*hit(108, [1333, 1697, 1505][i], 91, [(1, 1, 1), (2.14, .3, .71)], 6)
    elif name == "nav-map":
        # A small pocket of air moves across the palm. Slide the resonance down as it opens.
        wind = grain(140, 1850)
        hz = curve(u, (0, 690), (.21, [1290, 1480, 1180][i]), (.65, 590), (1, 280))
        phi = tau*np.cumsum(hz)/RATE
        def moving_band(a):
            return a*sosfilt(butter(2, 260, fs=RATE, output="sos"), a*wind)
        x = (moving_band(np.cos(phi)) + moving_band(np.sin(phi))) * pulse(t, 20, 38)
        x += .36*grain(1510, 4370)*pulse(t, 16, 40)
        x += .22*grain(246, 708)*pulse(t, 10, 47)
        x += .18*grain(560, 1370)*pulse(t-26, 17, 32)
    elif name == "nav-play":
        # A light latch bottoms out in a hardwood block.
        f = [596, 554, 634][i]
        x = hit(0, f, 19, wood, 1.1)
        x += grain(780, 4060)*pulse(t, .9, 6)*.32
        x += .30*hit([8, 11, 7][i], f*.716, 11, wood[:3], 1.6)
        x += .33*grain(320, 1180)*pulse(t, 1.9, 14)
        x += .49*hit(2.8, f*.425, 21, wood[:2], 1.5)
    elif name == "nav-crew":
        # Two weights against the same board, with a little variation in spacing.
        f = [329, 309, 346][i]
        x = np.zeros_like(t)
        for at, scale, weight in [(0, 1.04, .73), ([66, 72, 63][i], .96, 1)]:
            tap = hit(at, f*scale, 17, wood[:4], 1.9)
            tap += .39*grain(425, 2080)*pulse(t-at, 1, 9)
            tap += .11*grain(1700, 3940)*pulse(t-at, 1, 6)
            x += weight*tap
    elif name == "nav-hero":
        # Several threads brush past before the clasp seats against its leather backing.
        at = [77, 83, 70][i]
        x = .37*grain(370, 1580)*pulse(t, 7, 35)
        for fold in (0, 12, 32, 47):
            x += grain(990, 3900)*pulse(t-fold, 5, 14)*rng.uniform(.115, .205)
        for stitch in rng.uniform(1, at, 22):
            x += .085*grain(1200, 3300)*pulse(t-stitch, .4, 1.5)
        x += .49*hit(at, 410, 11, wood[:3], 1.5)
        clasp = [(1, .64, 1), (1.47, .47, .76), (2.51, .16, .61), (3.23, .09, .41)]
        f = [1678, 1785, 1598][i]
        x += .36*hit(at+2, f, 22, clasp, .8)
        x += .17*hit(at+[14, 11, 16][i], f*1.06, 13, clasp, 1.2)
        x += .13*grain(890, 3800)*pulse(t-at, 1, 8)
    elif name == "rope-knot":
        # A short loop of hemp slides over a painted word tile. As it comes
        # taut the strands bunch together and a corner knocks the sand.
        settle = [49, 56, 41][i]
        f = [354, 291, 409][i]
        x = grain(230, 1060)*pulse(t, 5, 21)*.55
        x += grain(905, 2870)*pulse(t, 3, 13)*.26
        x += grain(1330, 4780)*pulse(t-3, 4, 23)*.13
        for fraction in (.12, .35, .52, .69, .8, .89):
            age = t - settle*fraction - rng.uniform(-.7, .7)
            x += grain(720+fraction*500, 3960)*pulse(age, .45, 2.9)*rng.uniform(.20, .43)
        x += .57*hit(settle, f, 16, wood[:4], 1.4)
        x += .38*grain(155, 760)*pulse(t-settle, 1.35, 13)
        # The loose end falls against the bevel, damped by the first wrap.
        x += .26*hit(settle+[14, 9, 19][i], 1.25*f, 11, wood[:3], 1.1)
        x += .12*grain(290, 1600)*pulse(t-settle-9, 5, 18)
    elif name == "pip-paw":
        # Pad first, followed by toes damping the plank. No claw click.
        f = [273, 248, 295][i]
        x = .61*grain(160, 670)*pulse(t, 1.6, 11)
        x += .65*hit(1, f, 13, wood[:3], 2)
        x += .23*grain(580, 1660)*pulse(t-[7, 5, 8][i], 1.8, 9)
        x += .09*grain(1280, 2700)*pulse(t, 2, 10)
    else:
        # Pip's little closed-mouth 'mrrp?'. Jittered pulses, breath, changing resonances.
        top = [722, 675, 786][i]
        hz = curve(u, (0, 339), (.14, 446), (.23, 449), (.29, 421),
                   (.37, top*.76), (.46, top*.81), (.69, top), (.77, top*.96),
                   (.845, top*.92), (.87, top*.78), (1, 397))
        hz *= 1 + .009*grain(10, 54) + .023*np.sin(tau*(15+i)*t*.001)
        phi = tau*np.cumsum(hz)/RATE
        r1 = curve(u, (0, 474), (.25, 640), (.47, 1240), (.65, 1430), (.795, 805), (1, 670))
        r2 = curve(u, (0, 1270), (.4, 1970), (.55, 2600), (.72, 2010), (.8, 1820), (1, 1330))
        x = np.zeros_like(t)
        for n in range(1, 11):
            partial = hz*n
            weight = (.43 + 1.24*np.exp(-((partial-r1)/360)**2) +
                      .87*np.exp(-((partial-r2)/460)**2) + .32*np.exp(-((partial-3340)/630)**2))
            x += weight*np.sin(n*phi + .4*n**.71)/(n**1.13)
        trill = np.clip(1.2-2.35*u, 0, 1)*(.54*np.sin(tau*(28+i)*t/1000)+.36*np.sin(.5*phi))
        x *= (1+trill+.089*grain(30, 116))
        x += .072*grain(510, 3120)
        x *= curve(u, (0, 0), (.09, .22), (.18, .52), (.29, .36), (.47, .94), (.64, .92), (.76, .61), (.85, .22), (.97, 0))
        x += .23*grain(370, 2200)*(pulse(t, 3, 22) + pulse(t-lengths[i]*.79, 5, 14))

    # A short soft edge, then one constant gain per take. No hard limiter.
    x = sosfilt(butter(2, 115, btype="highpass", fs=RATE, output="sos"), x)
    x = sosfilt(butter(3, 6200, fs=RATE, output="sos"), x)
    x *= np.sin(np.minimum(t/1.65, 1)*np.pi/2)**2
    x *= np.sin(np.minimum(t[::-1]/min(26, lengths[i]*.21), 1)*np.pi/2)**2
    x = np.tanh(.80*x/np.quantile(abs(x), .997))
    x = sosfilt(butter(2, 67, btype="highpass", fs=RATE, output="sos"), x)
    # Protect the first contact from transform-coder pre-echo at sample zero.
    lead = 216 if name in ("nav-play", "nav-crew") else 120
    x = np.pad(x[:-lead], (lead, 0))
    x *= np.sin(np.minimum(t[::-1]/7, 1)*np.pi/2)**2
    return x * 10**((target-k50(x))/20)

def render(name, take, folder):
    path = folder/f"{name}-{take}.mp3"
    lengths, target, _ = CUES[name]
    x = np.zeros(lengths[take]*48) if name.startswith("key-") else synth(name, take)
    if name in foley.LAYERS:
        x = foley.render(name, take, x, k50, target)
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-f", "f32le", "-ar", str(RATE),
                    "-ac", "1", "-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "96k",
                    "-write_xing", "1", path], input=x.astype("<f4").tobytes(), check=True)
    return path


def measure(path):
    data = path.read_bytes()
    info = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
        "stream=codec_name,sample_rate,channels,bit_rate", "-of", "json", path]))["streams"]
    if info != [dict(codec_name="mp3", sample_rate=str(RATE), channels=1, bit_rate="96000")]:
        raise ValueError((path, info))
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-nostdin", "-xerror", "-i", path, "-f", "f32le", "-"])
    x = np.frombuffer(raw, "<f4").astype(float)
    lead = np.flatnonzero(abs(x) >= .01*abs(x).max())[0]
    item = dict(file=path.name, bytes=len(data), sha256=hashlib.sha256(data).hexdigest(),
                samples=len(x), ms=len(x)/48, onsetMs=round(float(lead/48), 3),
                peakDb=round(db(abs(x).max()), 3), truePeakDb=round(true_peak(x), 3),
                k50Db=round(k50(x), 3), rmsDb=round(db(np.mean(x*x)**.5), 3),
                dc=round(float(x.mean()), 8), edgeDb=round(db(max(abs(x[0]), abs(x[-1]))), 3))
    return x, item


def train(takes, gap, count=6):
    step = round(gap*48)
    x = np.zeros(max(len(takes[n%len(takes)])+n*step for n in range(count)))
    for n in range(count):
        a = takes[n%len(takes)]
        x[n*step:n*step+len(a)] += a
    return x


def reel(file, sounds, gap):
    with wave.open(str(file), "wb") as out:
        out.setparams((1, 2, RATE, 0, "NONE", ""))
        for x in sounds:
            if abs(x).max() >= 1:
                raise ValueError("Reel clips")
            out.writeframes(np.rint(x*32767).astype("<i2").tobytes())
            out.writeframes(bytes(gap*48*2))


def audit(folder, reels):
    paths = [folder/f"{name}-{i}.mp3" for name in CUES for i in range(3)]
    # Survey detents have a separate source and calibration audit.
    rail = {folder/f"rail-tick-{i}.mp3" for i in range(3)} if folder == BANK else set()
    if set(paths) | rail != set(folder.glob("*.mp3")):
        raise ValueError("Unexpected contact inventory")
    with ThreadPoolExecutor(3) as workers:
        decoded = dict(zip(paths, workers.map(measure, paths)))
    report = dict(rate=RATE, channels=1, kbps=96, effects={})
    solo, rush, mixed = [], [], []
    problems = []
    for name, (lengths, target, gain) in CUES.items():
        files = [decoded[folder/f"{name}-{i}.mp3"] for i in range(3)]
        sounds, rows = zip(*files)
        solo.extend(sounds)
        scaled = [x*gain for x in sounds]
        gap = {"pip-paw":125, "pip-curious":400}.get(name, 105)
        rush.append(train(scaled, gap))
        mixed.append(scaled)
        # Retrigger stress beyond the suggested cadence, including consecutive identical samples.
        stress = max(true_peak(train(seq, 80)) for seq in (scaled, *[[x] for x in scaled]))
        report["effects"][name] = dict(level=gain, trainGapMs=gap, trainTruePeakDb=round(true_peak(rush[-1]), 3),
                                       stress80TruePeakDb=round(stress, 3), takes=rows)
        spread = np.ptp([r["k50Db"] for r in rows])
        print(name, lengths, "K50", [r["k50Db"] for r in rows], "TP", [r["truePeakDb"] for r in rows],
              "train", round(true_peak(rush[-1]), 2), "stress", round(stress, 2))
        if spread > .8 or stress > -3:
            problems.append(name)
        for ms, r in zip(lengths, rows):
            if (r["ms"] != ms or abs(r["dc"]) > .0005 or r["edgeDb"] > -48 or r["onsetMs"] > 7
                    or abs(r["k50Db"]-target) > .85 or r["truePeakDb"] > -2.5):
                problems.append(r["file"])
    if len({row["sha256"] for x, row in decoded.values()}) != 3*len(CUES):
        problems.append("duplicate")
    tabs = train([mixed[n][i] for i in range(3) for n in range(4)], 95, 12)
    walk = train(mixed[4], 125, 20)
    scene = np.zeros(len(walk)+len(mixed[5][1])+2400)
    scene[:len(walk)] += walk
    scene[-len(mixed[5][1]):] += mixed[5][1]
    # Overlap all four tabs with the last paw strikes and inquiry at full effects gain.
    overlap = scene.copy()
    overlap[-len(tabs):] += tabs
    report.update(bytes=sum(r["bytes"] for x, r in decoded.values()),
                  tabs95TruePeakDb=round(true_peak(tabs), 3), walkTruePeakDb=round(true_peak(scene), 3),
                  overlapTruePeakDb=round(true_peak(overlap), 3))
    if max(true_peak(tabs), true_peak(scene), true_peak(overlap)) > -3:
        problems.append("sequence clips or lacks headroom")
    if reels:
        DESK.mkdir(parents=True, exist_ok=True)
        reel(DESK/"solo.wav", solo, 265)
        reel(DESK/"trains.wav", rush, 320)
        reel(DESK/"sequence.wav", [tabs, scene, overlap], 360)
        reel(DESK/"stress.wav", [train(takes, 80) for takes in mixed], 370)
    print("Bytes", report["bytes"], "tabs", report["tabs95TruePeakDb"],
          "walk", report["walkTruePeakDb"], "overlap", report["overlapTruePeakDb"])
    if problems:
        raise ValueError(problems)
    return json.dumps(report, ensure_ascii=False, indent=2)+"\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--render", action="store_true", help="Render to the private listening folder")
    mode.add_argument("--write", action="store_true", help="Copy checked private renders into the local project")
    parser.add_argument("--reels", action="store_true", help="Write private 48 kHz audition WAVs")
    args = parser.parse_args()
    stage = DESK/"renders"
    if args.render:
        stage.mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(3) as workers:
            list(workers.map(lambda pair: render(*pair, stage), [(c,i) for c in CUES for i in range(3)]))
    text = audit(stage if args.render or args.write else BANK, args.reels)
    if args.render:
        (DESK/"review.json").write_text(text, encoding="utf8")
    elif args.write:
        if text != (DESK/"review.json").read_text(encoding="utf8"):
            raise ValueError("Staged files changed after rendering")
        BANK.mkdir(parents=True, exist_ok=True)
        for path in stage.glob("*.mp3"):
            (BANK/path.name).write_bytes(path.read_bytes())
        MANIFEST.write_text(text, encoding="utf8")
    elif text != MANIFEST.read_text(encoding="utf8"):
        raise ValueError("Deployed measurements or hashes differ from audio/contact.json")
    print(f"PASS {len(CUES)} cues, {len(CUES)*3} unique MP3s")


if __name__ == "__main__":
    main()
