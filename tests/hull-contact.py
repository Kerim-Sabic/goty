"""Guard the mooring edit against moving the impact or turning down the wave."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audio"))
import places


class HullContact(unittest.TestCase):
    def test_contour(self):
        # Check every sample against the auditioned raised cosine in dB.
        t = np.arange(2310 * 48) / 48
        db = np.zeros_like(t)
        fall = (700 < t) & (t < 780)
        rise = (910 < t) & (t < 1150)
        db[fall] = -2.5 * (1 - np.cos(np.pi * (t[fall] - 700) / 80))
        db[(780 <= t) & (t <= 910)] = -5
        db[rise] = -2.5 * (1 + np.cos(np.pi * (t[rise] - 910) / 240))
        np.testing.assert_allclose(20 * np.log10(places.hull_gain(t)), db,
                                   rtol=0, atol=1e-11)

    def test_shipped_audio(self):
        samples = places.read(places.ROOT / "assets" / "places" / places.HULL)[0]
        self.assertEqual(len(samples), 2310 * 48)
        self.assertEqual(int(np.argmax(np.abs(samples))), 38493)
        self.assertAlmostEqual(places.true_peak(samples), -13.962, delta=.01)
        # RMS before this edit, measured from the previous shipped MP3.
        for start, stop, original, change in [(0, 695, -38.697, 0),
                                               (780, 910, -20.898, -5),
                                               (1155, 2310, -43.385, 0)]:
            with self.subTest(ms=(start, stop)):
                level = places.energy(samples[start * 48:stop * 48])
                self.assertAlmostEqual(level, original + change, delta=.01)


if __name__ == "__main__":
    unittest.main()
