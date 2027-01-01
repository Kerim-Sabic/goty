"""Check the released long-form score without any private takes."""
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "audio"))
import suites


class SuiteRelease(unittest.TestCase):
    def test_release(self):
        records = json.loads((ROOT / "audio/suites.json").read_text(encoding="utf-8"))
        runtime = (ROOT / "src/score.ts").read_text(encoding="utf-8")
        self.assertEqual([r["key"] for r in records], ["highwater", "pocketbell", "skypost", "watchmaker", "kilnsong", "lanternice", "tidalkeys"])
        lengths = {"highwater": 104.14, "pocketbell": 83.4, "skypost": 120.56, "watchmaker": 124.35, "kilnsong": 113.55, "lanternice": 130.6,
                   "tidalkeys": 134.45}
        for r in records:
            key = r["key"]
            with self.subTest(piece=key):
                file = ROOT / "assets/music" / (key + ".mp3")
                self.assertIn("require('../assets/music/" + key + ".mp3')", runtime)
                m = suites.measure(file)
                self.assertEqual(m["sha256"], r["sha256"])
                self.assertEqual(m["bytes"], r["bytes"])
                self.assertEqual(m["frames"], suites.sample(lengths[key]))
                self.assertAlmostEqual(m["lufs"], -21.6, delta=.4)
                self.assertLess(m["peakDbTP"], -3)
                self.assertLess(m["dc"], .0001)
                self.assertGreater(m["foldDb"], -1)
                self.assertGreater(m["correlation"], .5)
                self.assertLess(m["correlation"], .97)
                self.assertTrue(8 <= m["rangeLU"] <= 14)
                for name in ("lufs", "rangeLU", "peakDbTP"):
                    self.assertAlmostEqual(m[name], r[name], delta=.25)

    def test_quiet_answer(self):
        x = suites.decode(ROOT / "assets/music/watchmaker.mp3")

        def level(a, b):
            return float((x[suites.sample(a):suites.sample(b)] ** 2).mean())

        # The bow comes forward but the full ensemble still leads.
        self.assertGreater(level(57, 63), 15 * level(46.5, 47.7))
        self.assertLess(level(57, 63), .20 * level(65, 72))
        self.assertGreater(level(122.1, 122.7), 10 * level(123.9, 124.35))

    def test_kiln_dance(self):
        x = suites.decode(ROOT / "assets/music/kilnsong.mp3")

        def energy(a, b):
            return float((x[suites.sample(a):suites.sample(b)] ** 2).mean())

        # Two distinct resting places. The last quiet dulcimer pair should
        # remain audible beyond the closing low horn.
        self.assertLess(energy(56.8, 59.8), .1 * energy(61, 64))
        self.assertLess(energy(68, 74), .5 * energy(77, 82))
        self.assertGreater(energy(110, 111.5), 10 * energy(112.8, 113.55))

    def test_lanterns(self):
        x = suites.decode(ROOT / "assets/music/lanternice.mp3")

        def energy(a, b):
            return float((x[suites.sample(a):suites.sample(b)] ** 2).mean())

        # Leave the little breath before the second bow stroke, the
        # pause before the piano dance and the full, soft closing reply.
        self.assertLess(energy(6, 7.8), .02 * energy(8, 11))
        self.assertLess(energy(59, 60.9), .05 * energy(62, 71))
        self.assertGreater(energy(116, 119), 10 * energy(108, 110))
        self.assertGreater(energy(121.8, 125), 100 * energy(129.8, 130.6))

    def test_tidal_keys(self):
        x = suites.decode(ROOT / "assets/music/tidalkeys.mp3")

        def energy(a, b):
            return float((x[suites.sample(a):suites.sample(b)] ** 2).mean())

        # The plucked answer and the quiet bowed passage stay audible
        # between two distinct woodwind entrances. Retain the final decay.
        self.assertLess(energy(16.9, 17.7), .03 * energy(18.5, 24))
        self.assertLess(energy(60.7, 61.42), .01 * energy(46.7, 53))
        self.assertGreater(energy(46.7, 53), .18 * energy(55, 56.4))
        self.assertLess(energy(46.7, 53), .35 * energy(68.52, 71))
        self.assertGreater(energy(128, 130.5), 1000 * energy(133.8, 134.45))

    def test_coda(self):
        # The edit lies in the breath before the bells. Protect both the
        # short decay and an audible response after it.
        x = suites.decode(ROOT / "assets/music/pocketbell.mp3")
        def energy(a, b):
            return float((x[suites.sample(a):suites.sample(b)] ** 2).mean())
        self.assertLess(energy(72.72, 72.9), .00001)
        self.assertGreater(energy(74, 79), 20 * energy(72.72, 72.9))
        self.assertLess(energy(83.2, 83.4), .000001)


if __name__ == "__main__":
    unittest.main()
