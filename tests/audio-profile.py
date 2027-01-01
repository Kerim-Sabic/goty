"""Tests for tools/audio-profile.py against signals with known answers.

    py -3.12 -m unittest tests/audio-profile.py -v      (from the game root)

Synthetic files live only under .cache/quality/claude/audio-profile/test and
are rebuilt on every run. The last test checks discovery on the real tree.
"""
import importlib.util
import json
import math
import shutil
import unittest
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("audio_profile", ROOT / "tools/audio-profile.py")
ap = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ap)
RATE = 48000
SCRATCH = ROOT / ".cache/quality/claude/audio-profile/test"


def tone(seconds, amp=1.0, freq=997.0, phase=0.0):
    t = np.arange(int(seconds * RATE)) / RATE
    return amp * np.sin(2 * np.pi * freq * t + phase)


def lufs(x):
    x = x.reshape(-1, 1) if x.ndim == 1 else x
    return ap.integrated(ap.kweight(x, RATE), RATE)


def row_of(x, loop=False, name="t.wav"):
    x = x.reshape(-1, 1) if x.ndim == 1 else x
    info = dict(codec="pcm_f64", container="raw", rate=RATE, channels=x.shape[1], bitrate=0, probedMs=len(x) / RATE * 1000)
    path = SCRATCH / "rows" / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"x")
    row, fp = ap.measure("rows/" + name, info, x, str(hash(x.tobytes())), loop, None, root=SCRATCH)
    return row, fp


def write_wav(path, x):
    path.parent.mkdir(parents=True, exist_ok=True)
    x = x.reshape(-1, 1) if x.ndim == 1 else x
    with wave.open(str(path), "wb") as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


class Loudness(unittest.TestCase):
    def test_k_weighting_matches_published_48k_coefficients(self):
        (b1, a1), (b2, a2) = ap.biquad_shelf(48000)
        pub1 = [1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, .73248077421585]
        pub2 = [1, -2, 1, 1, -1.99004745483398, .99007225036621]
        np.testing.assert_allclose(b1 + a1, pub1, atol=1e-9)
        np.testing.assert_allclose(b2 + a2, pub2, atol=1e-9)

    def test_sine_reference_levels(self):
        # BS.1770: a 0 dBFS 997 Hz sine in one channel reads -3.01 LKFS.
        self.assertAlmostEqual(lufs(tone(10)), -3.01, delta=0.05)
        self.assertAlmostEqual(lufs(tone(10, 0.1)), -23.01, delta=0.05)
        # EBU Tech 3341: a -23 dBFS 1 kHz sine on both stereo channels reads -23.0 LUFS.
        s = tone(20, 10 ** (-23 / 20), 1000)
        self.assertAlmostEqual(lufs(np.c_[s, s]), -23.0, delta=0.1)

    def test_absolute_gate_ignores_silence(self):
        # Ungated this reads about -26 LUFS. Gated it stays within 0.1 LU of the
        # tone alone: the few 400 ms blocks that straddle the edge pass both gates.
        x = np.r_[tone(10, 0.1), np.zeros(10 * RATE)]
        self.assertAlmostEqual(lufs(x), -23.01, delta=0.1)
        self.assertEqual(lufs(np.zeros(RATE)), -math.inf)

    def test_loudness_range_tech_3342_case(self):
        a, b = tone(20, 10 ** (-20 / 20), 1000), tone(20, 10 ** (-30 / 20), 1000)
        x = np.r_[a, b]
        lra = ap.loudness_range(ap.kweight(np.c_[x, x], RATE), RATE)
        self.assertAlmostEqual(lra, 10.0, delta=1.0)

    def test_short_cue_is_marked_unsupported(self):
        row, _ = row_of(tone(.2, .5))
        self.assertIsNone(row["integratedLufs"])
        self.assertIn("integratedLufs", row["unsupported"])
        self.assertIn("shortTermMaxLufs", row["unsupported"])
        self.assertIsNotNone(row["k50Db"])


class PeaksAndShape(unittest.TestCase):
    def test_true_peak_finds_intersample_overs(self):
        x = tone(1, 1.0, RATE / 4, math.pi / 4)
        row, _ = row_of(x)
        self.assertAlmostEqual(row["samplePeakDb"], -3.01, delta=0.02)
        self.assertGreater(row["truePeakDb"], -0.3)

    def test_crest_dc_and_clipping(self):
        row, _ = row_of(tone(1, .5))
        self.assertAlmostEqual(row["crestDb"], 3.01, delta=0.05)
        row, _ = row_of(tone(1, .5) + 0.01)
        self.assertAlmostEqual(row["dc"][0], 0.01, delta=1e-4)
        row, _ = row_of(np.clip(tone(1, 1.5), -1, 1))
        self.assertGreater(row["clippedSamples"], 1000)

    def test_spectral_centroid_and_rolloff(self):
        row, _ = row_of(tone(2, .5, 1000))
        self.assertAlmostEqual(row["centroidHz"], 1000, delta=30)
        self.assertAlmostEqual(row["rolloff85Hz"], 1000, delta=30)

    def test_onset_density_on_a_click_train(self):
        x = np.zeros(4 * RATE)
        for k in range(16):
            i = int(k * .25 * RATE)
            x[i:i + 480] += np.hanning(480) * np.sin(np.arange(480) * .9)
        row, _ = row_of(x)
        self.assertAlmostEqual(row["onsetsPerSecond"], 4.0, delta=0.75)

    def test_noise_floor_and_lead(self):
        rng = np.random.default_rng(3)
        x = np.r_[np.zeros(int(.1 * RATE)), tone(1, .5), rng.normal(0, 10 ** (-60 / 20), RATE)]
        row, _ = row_of(x)
        self.assertAlmostEqual(row["leadMs"], 100, delta=1.5)
        self.assertAlmostEqual(row["noiseFloorDb"], -60, delta=2)


class Stereo(unittest.TestCase):
    def test_correlation_and_mono_fold(self):
        s = tone(2, .5)
        same, _ = row_of(np.c_[s, s])
        self.assertAlmostEqual(same["stereoCorrelation"], 1, delta=1e-3)
        self.assertAlmostEqual(same["monoFoldLossDb"], 0, delta=.01)
        flip, _ = row_of(np.c_[s, -s * .9])
        self.assertLess(flip["stereoCorrelation"], -.99)
        self.assertLess(flip["monoFoldLossDb"], -19)
        rng = np.random.default_rng(1)
        wide, _ = row_of(rng.normal(0, .1, (2 * RATE, 2)))
        self.assertAlmostEqual(wide["monoFoldLossDb"], -3.01, delta=.2)
        mono, _ = row_of(s)
        self.assertIsNone(mono["stereoCorrelation"])
        self.assertIn("monoFoldLossDb", mono["unsupported"])


class Review(unittest.TestCase):
    def rows(self, items):
        out, fps = [], []
        for name, x, loop, fam, cue in items:
            row, fp = row_of(x, loop, name)
            row.update(fam=fam, cue=cue, take=0, runtimeGain=None, effectiveLevel=row["k50Db"], fileLevel=row["k50Db"])
            out.append(row)
            fps.append(fp)
        return ap.review(out, fps, {})

    def test_loop_seam_discontinuity_and_clean_loop(self):
        clean = tone(1, .5, 1000)                      # a whole number of cycles
        broken = np.r_[tone(.5, .5, 1000), tone(.5, .05, 1000, 1.3)]
        defects, notes, _, _ = self.rows([("clean.wav", clean, True, "bank", "a"), ("broken.wav", broken, True, "bank", "b")])
        flagged = {d["file"] for d in defects if d["kind"] == "loop seam"}
        self.assertEqual(flagged, {"rows/broken.wav"})

    def test_hard_edges_and_faded_edges(self):
        fade = np.r_[np.linspace(0, 1, 480), np.ones(RATE // 5 - 960), np.linspace(1, 0, 480)]
        cut = tone(.2, .8, 700, math.pi / 2)
        defects, _, _, _ = self.rows([("cut.wav", cut, False, "bank", "a"), ("soft.wav", tone(.2, .8, 700)[:len(fade)] * fade, False, "bank", "b")])
        kinds = {(d["file"], d["kind"]) for d in defects}
        self.assertIn(("rows/cut.wav", "hard start"), kinds)
        self.assertIn(("rows/cut.wav", "hard end"), kinds)
        self.assertFalse(any(f == "rows/soft.wav" for f, _ in kinds))

    def test_duplicates(self):
        x = tone(1, .3, 440)
        a, _ = row_of(x, name="a.wav")
        b, _ = row_of(x, name="b.wav")
        self.assertEqual(a["pcmSha256"], b["pcmSha256"])
        defects, _, _, _ = self.rows([("a.wav", x, False, "bank", "a"), ("b.wav", x, False, "bank", "b")])
        self.assertTrue(any(d["kind"] == "duplicate audio" for d in defects))

    def test_mono_compatibility_defect(self):
        s = tone(2, .5)
        defects, _, _, _ = self.rows([("flip.wav", np.c_[s, -s], False, "music", "x")])
        self.assertTrue(any(d["kind"] == "mono compatibility" and d["severity"] == "major" for d in defects))


class EndToEnd(unittest.TestCase):
    def test_census_through_ffmpeg_on_a_small_tree(self):
        tree = SCRATCH / "tree"
        shutil.rmtree(tree, ignore_errors=True)
        (tree / "src").mkdir(parents=True)
        write_wav(tree / "assets/audio/ping-0.wav", np.r_[np.zeros(int(.05 * RATE)), tone(.3, .4, 880)])
        s = tone(3, .3, 330)
        write_wav(tree / "assets/music/theme.wav", np.c_[s, -s])
        write_wav(tree / "assets/audio/orphan-0.wav", tone(.2, .2))
        (tree / "src/bank.ts").write_text("a=require('../assets/audio/ping-0.wav')\nb=require('../assets/music/theme.wav')\n"
                                          "c=require('../assets/audio/gone-0.mp3')\n", encoding="utf8")
        res = ap.census(root=tree, out=tree / "out")
        self.assertEqual(res["shipped"], 2)
        self.assertEqual(res["unreferencedOnDisk"], ["assets/audio/orphan-0.wav"])
        self.assertEqual(res["missingReferences"], [["assets/audio/gone-0.mp3", "src/bank.ts"]])
        rows = {r["file"]: r for r in res["rows"]}
        self.assertAlmostEqual(rows["assets/audio/ping-0.wav"]["leadMs"], 50, delta=1.5)
        self.assertEqual(rows["assets/music/theme.wav"]["channels"], 2)
        kinds = {(d["file"], d["kind"]) for d in res["defects"]}
        self.assertIn(("assets/audio/ping-0.wav", "late start"), kinds)
        self.assertIn(("assets/music/theme.wav", "mono compatibility"), kinds)
        self.assertTrue((tree / "out/census.json").is_file() and (tree / "out/census.csv").is_file())
        json.loads((tree / "out/census.json").read_text(encoding="utf8"))


class RealTree(unittest.TestCase):
    def test_discovery_matches_every_audio_require_in_src(self):
        refs, missing, unreferenced = ap.discover()
        self.assertEqual(missing, [])
        self.assertGreaterEqual(len(refs), 248)
        self.assertTrue(all((ROOT / f).is_file() for f in refs))
        fams = {ap.family(f)[0] for f in refs}
        self.assertTrue({"bank", "contact", "fields", "materials", "music"} <= fams)
        music = sorted(Path(f).stem for f in refs if ap.family(f)[0] == "music")
        self.assertEqual(len(music), 8)

    def test_runtime_gains_parse_from_source(self):
        ctx = ap.runtime()
        self.assertTrue(ctx["loops"]["land-line"])
        self.assertIsNotNone(ap.gain_for(ctx, "music", "cloudbreak"))
        self.assertIsNotNone(ap.gain_for(ctx, "materials", "harbor"))
        self.assertIsNotNone(ap.gain_for(ctx, "contact", "rail-tick"))
        self.assertIsNotNone(ap.gain_for(ctx, "fields", "petalreach"))


if __name__ == "__main__":
    unittest.main()
