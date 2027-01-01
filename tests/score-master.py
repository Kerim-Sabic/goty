"""Release gate for six authored realm mixes. Requires FFmpeg and NumPy."""
import hashlib
import json
from pathlib import Path
import subprocess
import unittest
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
TRACKS = json.loads((ROOT / "audio/score.json").read_text(encoding="utf-8"))

def read(track):
    path = ROOT / "assets/music" / (track["key"]+".mp3")
    out = subprocess.check_output(["ffmpeg","-nostdin","-v","error","-i",str(path),
                                   "-c:a","pcm_f32le","-f","f32le","-"])
    return path, np.frombuffer(out, "<f4").astype(float).reshape(-1, 2)

class StereoTests(unittest.TestCase):
    def test_runtime_hash_and_fold(self):
        self.assertEqual(len(TRACKS), 6)
        for track in TRACKS:
            with self.subTest(key=track["key"]):
                path, x = read(track)
                self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), track["sha256"])
                self.assertEqual(x.shape, (round(track["length"]*48000),2))
                power = np.mean(x**2)
                mono = np.mean(x.mean(axis=1)**2)
                loss = 10*np.log10(mono/power)
                print(track["key"], "mono dB", round(loss,3), "correlation", round(np.corrcoef(x.T)[0,1],3))
                self.assertGreater(loss, -3)
                if track["key"]=="meridian":
                    self.assertGreater(loss, -1.2)
                    self.assertGreater(np.corrcoef(x.T)[0,1], .5)
                    # Keep the stereo space in the room and the low note pair.
                    self.assertLess(np.corrcoef(x.T)[0,1], .88)
                    self.assertEqual(track["treatment"],"symmetric-phase-108")
                if track["key"]=="frostveil":
                    self.assertLess(abs(x.mean(axis=0)).max(), 1e-5)
                    self.assertEqual(track["treatment"],"highpass-5hz")

if __name__ == "__main__":
    unittest.main()
