"""Tests for audio/repair.py and the one-shot delivery of audio/build_bank.py.

    python -B -m unittest tests/audio-repair.py -v      (from the game root)

Needs Python 3.12 with NumPy and SciPy, and FFmpeg with libmp3lame on PATH.

Two modes, chosen by what private material is present:
- git alone (a clean checkout): shipped hashes, the manifest, the filters and synthetic
  builds are checked; the comparisons against the private studio takes and the score
  master are skipped, and the skip reason gives the counts.
- with the private masters (.cache/audio-final/proc and ../../outputs/score): everything,
  including all 17 candidates rendered twice and the 96 one-shot rebuilds.
A partial or changed set of masters fails PrivateInputs and names what is missing or
different; it is never skipped.

Synthetic trees are written under .cache/quality/claude/repair-test/. The real-tree
test renders all 17 candidates twice into .cache/quality/claude/repair-test/run-*/
and checks them against the shipped files, which must be left byte-identical.
"""
import hashlib
import importlib.util
import json
import subprocess
import sys
import unittest
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("audio_repair", ROOT / "audio/repair.py")
rp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rp)
RATE = rp.RATE
SCRATCH = ROOT / ".cache/quality/claude/repair-test"
# The 7 approved pre-echo fixes (integrated 2027-01-01): 96 kb/s release -> 128 kb/s release.
INTEGRATED = {
    "button-2.mp3": ("cf3a6bda37fc8f0115dbc438a1e40777e833e38d478ec768286b5222cb825db7",
                     "1aff82c61f54d42feaa19a9e51d7d2f033856dd47e2421485d5b6c27b2b85eb4"),
    "dial-locks-2.mp3": ("659f836cfb44c202e08e206e233d84f77408f9860134925e48ff861a41062418",
                         "337df435e158a6da8f0e4511f2083a56688c98ad1f41d4b28bacaecf2e4f801d"),
    "dial-turn-2.mp3": ("528c2693d6800c788cb03c6912cea41493093320e66c2e7ccc29568904d0fd6e",
                        "407457356e96a1e0715e817a04de18f6d1a8d5995e7843e52e8ea845438d7fe2"),
    "hand-raised-2.mp3": ("9a765e19de3cbfa29d40ed3f864ebd20255edb6ecad69b8403465fd06f12161a",
                          "05ffc1bfb72c448c29382b60cc50e75c1c2aa9d66cab489dbcf770bd5084a092"),
    "score-tick-0.mp3": ("4a2c3d9790f7a5a2833658dc33f3db72cadde93ca0ae831c9201e1c0017f4241",
                         "5eac1d9b1edcdb1c5fb2f04d6fc1519fc68ca772d22a1fef7e546040079fad36"),
    "score-tick-2.mp3": ("1e2e8ba80baaadc7951826f0f44ebf50328e53eaaa12e516c958302b5e915ebe",
                         "484b5264298eae80bd452669141cb94ae7b1504322f3084ab41287f29f625f14"),
    "territory-ripple-1.mp3": ("fb32372bb69bce79ec955650f0cfef81e6cce88844584523000ce6d1f02a27cc",
                               "109c1c58cddacd08f798621aca719d2c4f29f8a8153a9eb13288f1e1c690651d"),
}
# The 2 steady-offset fixes (integrated 2027-01-01): 5 Hz zero-phase offset removal, same 96 kb/s encode.
OFFSET_FIXED = {
    "hex-under-attack-1.mp3": ("abd30398a6d6053b38ed742b127192824ad1e26074765db780ac3c7d6269a1eb",
                               "08dc82d5953ec103a5359f0e5edafaf81f8f578ae3418ba67267b133fee8a455"),
    "hex-under-attack-2.mp3": ("cfddc660edfe049f7e4f0a2fa23d16a083e0e25a15e63ac7ac91cd48208e8fc1",
                               "f0b371dee8b9a546420828487943f2a83cb4a46e248d0bd2b8174be7481c847e"),
}
# Frostveil before and after the music owner integrates the 5 Hz filter into audio/score.mjs.
FROSTVEIL_BEFORE = "be4dc3942730dfc356ed92f407ca64fd90363c9d662210a8a833f92a1783b209"
FROSTVEIL_AFTER = "a84d93f8ee80e4381a4c0ce6efa99373c4d4659b5f664a13524f1a88ec07b020"

# Private inputs, never in Git. The studio takes are pinned as one digest over
# "<file name> <sha256>" lines in manifest order; the score master by its own digest.
SCORE_DIR = (ROOT / "../../outputs/score").resolve()
PINS = {"takes": 101,
        "takesDigest": "b9c9886f38ec149e8010f4b6f8972f38f84be005b07f30295c5591fd9dbbd9f3",
        "score": "568408af28782df2c0f260975a73cf5ca94ea5ac344d29c902952ef88617ee08"}


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def needed_takes(root, repairs=None):
    """Shipped bank files whose studio take the private tests read: every mp3 one-shot in the
    manifest and every bank repair listed there, in manifest order."""
    repairs = rp.REPAIRS if repairs is None else repairs
    rows = [(e, v) for e in json.loads((Path(root) / "audio/manifest.json").read_text(encoding="utf8"))["entries"]
            for v in e["selected"]]
    return [f"assets/audio/{v['file']}" for e, v in rows
            if (not e["loop"] and e["codec"] == "mp3") or f"assets/audio/{v['file']}" in repairs]


def private_inputs(root, score_master, pins, repairs=None):
    """Classify the private masters: absent, partial, drifted or complete, with counts and reasons."""
    need = needed_takes(root, repairs)
    found = rp.bank_masters(root)
    missing = [rel for rel in need if rel not in found]
    have_score = Path(score_master).is_file()
    have, total = len(need) - len(missing) + have_score, len(need) + 1
    info = dict(have=have, total=total, takes=len(need) - len(missing), takesNeeded=len(need),
                score=have_score, missing=missing + ([] if have_score else [Path(score_master).name]), reasons=[])
    if have == 0:
        return dict(info, state="absent")
    if missing or not have_score:
        return dict(info, state="partial", reasons=[f"missing {len(info['missing'])} of {total}: "
                                                     + ", ".join(info["missing"][:8])])
    digest = hashlib.sha256()
    for rel in need:
        digest.update(f"{found[rel].name} {sha(found[rel])}\n".encode())
    if len(need) != pins["takes"]:
        info["reasons"].append(f"{len(need)} takes needed, {pins['takes']} pinned")
    if digest.hexdigest() != pins["takesDigest"]:
        info["reasons"].append(f"studio takes digest {digest.hexdigest()[:12]} is not the pinned {pins['takesDigest'][:12]}")
    if sha(score_master) != pins["score"]:
        info["reasons"].append(f"score master {Path(score_master).name} is not the pinned {pins['score'][:12]}")
    return dict(info, state="drifted" if info["reasons"] else "complete")


INVENTORY = private_inputs(ROOT, SCORE_DIR / rp.score_recipe(ROOT, "frostveil")["take"], PINS)
# Only a genuinely absent set is skipped. Partial sets skip here but fail PrivateInputs;
# drifted sets run, so the rebuild tests name the files that changed.
NO_MASTERS = (f"private masters {INVENTORY['state']}: {INVENTORY['takes']} of {INVENTORY['takesNeeded']} studio takes"
              f" (.cache/audio-final/proc), {int(INVENTORY['score'])} of 1 score master (../../outputs/score)")
RUN_PRIVATE = INVENTORY["state"] in ("complete", "drifted")


def tone(sec, f, a=.3):
    t = np.arange(int(sec * RATE)) / RATE
    return a * np.sin(2 * np.pi * f * t)


def band_db(x, lo, hi):
    x = x.reshape(len(x), -1)
    X = np.abs(np.fft.rfft(x, axis=0)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / RATE)
    return 10 * np.log10(X[(f >= lo) & (f < hi)].sum() + 1e-30)


class Processing(unittest.TestCase):
    def test_subsonic_one_shot_keeps_edges_and_audible_band(self):
        n = int(.5 * RATE)
        env = np.sin(np.linspace(0, np.pi, n)) ** 2
        x = (env * (tone(.5, 440) + tone(.5, 3, .05) + .01))[:, None]
        x[0] = x[-1] = 0
        y = rp.subsonic_oneshot(x, 10.0)
        self.assertEqual(y.shape, x.shape)
        self.assertEqual(y[0, 0], x[0, 0])
        self.assertEqual(y[-1, 0], x[-1, 0])
        self.assertLess(abs(y.mean()), abs(x.mean()) / 5)
        self.assertAlmostEqual(band_db(y, 200, 20000), band_db(x, 200, 20000), delta=0.05)

    def test_circular_high_pass_is_seamless_and_removes_dc(self):
        x = (tone(1.5, 100) + tone(1.5, 2, .1) + .02)[:, None]   # a whole number of cycles
        y = rp.circular_hp(x, 10.0)
        self.assertAlmostEqual(float(y.mean()), 0.0, places=9)
        self.assertLess(abs(y[0, 0] - y[-1, 0]), np.max(np.abs(np.diff(y[:, 0]))) * 1.01)
        self.assertAlmostEqual(band_db(y, 60, 20000), band_db(x, 60, 20000), delta=0.05)

    def test_score_dc_high_pass_leaves_music_band(self):
        x = np.c_[tone(4, 220) + .003, tone(4, 330) - .002]
        y = rp.zero_phase_hp(x, 5.0, "odd")
        self.assertLess(np.max(np.abs(y.mean(axis=0))), 1e-4)
        self.assertAlmostEqual(band_db(y, 100, 20000), band_db(x, 100, 20000), delta=0.02)

    def test_output_must_stay_in_scratch(self):
        with self.assertRaises(SystemExit):
            rp.scratch_out(ROOT, ROOT / "assets/audio")
        self.assertTrue(str(rp.scratch_out(ROOT, ROOT / ".cache/quality/claude/x")).endswith("x"))

    def test_score_recipe_and_take_mapping_parse_from_the_real_tree(self):
        r = rp.score_recipe(ROOT, "frostveil")
        self.assertEqual((r["take"], r["gain"], r["length"], r["fadeFromEnd"]),
                         ("music-35.3s-07e85a03eab2.wav", 22.5, 35.3, 3.2))
        # The take number comes from the manifest, not the variation number.
        takes = {v["file"]: f"{e['id']}-take{v['take_idx']}.wav"
                 for e in json.loads((ROOT / "audio/manifest.json").read_text(encoding="utf8"))["entries"]
                 for v in e["selected"]}
        self.assertEqual((takes["button-2.mp3"], takes["dial-turn-2.mp3"]), ("button-take2.wav", "dial-turn-take1.wav"))
        self.assertEqual(len(needed_takes(ROOT)), PINS["takes"])

    def test_shipped_repairs_are_the_approved_release(self):
        # From Git alone: the integrated fixes are what ships, and the score table agrees.
        for name, (_, new) in {**INTEGRATED, **OFFSET_FIXED}.items():
            self.assertEqual(sha(ROOT / "assets/audio" / name), new, name)
        score = {t["key"]: t for t in json.loads((ROOT / "audio/score.json").read_text(encoding="utf8"))}
        self.assertEqual(sha(ROOT / "assets/music/frostveil.mp3"), score["frostveil"]["sha256"])
        self.assertIn(score["frostveil"]["sha256"], (FROSTVEIL_BEFORE, FROSTVEIL_AFTER))
        self.assertEqual(len(rp.REPAIRS), 17)
        self.assertTrue(all((ROOT / rel).is_file() for rel in rp.REPAIRS))


class PrivateInputs(unittest.TestCase):
    """The private masters are all present and unchanged, or all absent. Never partly."""

    def test_inventory_is_complete_or_absent(self):
        print(f"\n{NO_MASTERS}", file=sys.stderr)
        self.assertIn(INVENTORY["state"], ("absent", "complete"), "; ".join(INVENTORY["reasons"]))

    def tree(self, name, takes, score):
        tree = SCRATCH / "inventory" / name
        (tree / "audio").mkdir(parents=True, exist_ok=True)
        (tree / "audio/manifest.json").write_text(json.dumps({"entries": [
            {"id": "tick", "loop": False, "codec": "mp3", "selected": [
                {"file": "tick-0.mp3", "take_idx": 0}, {"file": "tick-1.mp3", "take_idx": 3}]},
            {"id": "hum", "loop": True, "codec": "wav", "selected": [{"file": "hum-0.wav", "take_idx": 0}]}]}),
            encoding="utf8")
        for k in takes:
            rp.write_wav(tree / f".cache/audio-final/proc/tick-take{k}.wav", tone(.05, 400 + k)[:, None])
        master = tree / "score/music.wav"
        if score:
            rp.write_wav(master, np.c_[tone(.1, 220), tone(.1, 330)])
        return tree, master

    def test_classifier_absent_partial_complete_and_drifted(self):
        tree, master = self.tree("absent", [], False)
        got = private_inputs(tree, master, PINS, repairs={})
        self.assertEqual((got["state"], got["have"], got["total"]), ("absent", 0, 3))   # loops are not needed

        tree, master = self.tree("partial", [3], False)
        got = private_inputs(tree, master, PINS, repairs={})
        self.assertEqual((got["state"], got["have"], got["missing"]), ("partial", 1, ["assets/audio/tick-0.mp3", "music.wav"]))
        self.assertIn("missing 2 of 3", got["reasons"][0])

        tree, master = self.tree("score-only", [], True)
        self.assertEqual(private_inputs(tree, master, PINS, repairs={})["state"], "partial")

        tree, master = self.tree("complete", [0, 3], True)
        d = hashlib.sha256()
        for k in (0, 3):
            d.update(f"tick-take{k}.wav {sha(tree / f'.cache/audio-final/proc/tick-take{k}.wav')}\n".encode())
        pins = {"takes": 2, "takesDigest": d.hexdigest(), "score": sha(master)}
        got = private_inputs(tree, master, pins, repairs={})
        self.assertEqual((got["state"], got["have"], got["reasons"]), ("complete", 3, []))

        rp.write_wav(tree / ".cache/audio-final/proc/tick-take3.wav", tone(.05, 999)[:, None])   # a changed take
        got = private_inputs(tree, master, pins, repairs={})
        self.assertEqual(got["state"], "drifted")
        self.assertIn("studio takes digest", got["reasons"][0])
        self.assertEqual(private_inputs(tree, master, dict(pins, takesDigest=d.hexdigest(), score="0" * 64),
                                        repairs={})["state"], "drifted")
        # A bank repair that the manifest lists as a loop still needs its take.
        self.assertEqual(needed_takes(tree, repairs={"assets/audio/hum-0.wav": None})[-1], "assets/audio/hum-0.wav")


class SyntheticTree(unittest.TestCase):
    """A miniature checkout: a master, its manifest and the shipped mp3 built by the studio recipe."""

    def test_end_to_end_on_a_small_tree(self):
        tree = SCRATCH / "tree"
        master = tree / ".cache/audio-final/proc/miss-take0.wav"
        n = int(.3 * RATE)
        x = np.sin(np.linspace(0, np.pi, n)) ** 2 * (tone(.3, 500) + tone(.3, 4, .02) + .02)
        x[0] = x[-1] = 0
        rp.write_wav(master, x[:, None])
        (tree / "audio").mkdir(parents=True, exist_ok=True)
        (tree / "audio/manifest.json").write_text(json.dumps({"entries": [
            {"id": "miss", "selected": [{"variation": 2, "take_idx": 0, "file": "miss-2.mp3"}]}]}), encoding="utf8")
        rp.encode_mp3(master, tree / "assets/audio/miss-2.mp3", 96, 1)
        before = sha(tree / "assets/audio/miss-2.mp3")
        a = rp.repair_all(tree, tree / ".cache/quality/claude/repair-a", only=["miss-2"])
        b = rp.repair_all(tree, tree / ".cache/quality/claude/repair-b", only=["miss-2"])
        rec = a["repairs"][0]
        self.assertEqual(rec["masterProof"], "byte-identical")
        self.assertEqual(rec["samples"][0], rec["samples"][1])
        self.assertTrue((tree / ".cache/quality/claude/repair-a/assets/audio/miss-2.mp3").is_file())
        self.assertEqual(rec["candidateSha256"], b["repairs"][0]["candidateSha256"])   # deterministic
        self.assertIn("DC offset", rec["rules"]["original"])
        self.assertNotIn("DC offset", rec["rules"]["candidate"])
        self.assertEqual(sha(tree / "assets/audio/miss-2.mp3"), before)                 # input untouched
        cues = a["audition"]["cues"]
        self.assertEqual([c["version"] for c in cues], ["original", "candidate"])
        self.assertLess(cues[0]["start"] + cues[0]["seconds"], cues[1]["start"])
        self.assertTrue((tree / ".cache/quality/claude/repair-a/audition.md").is_file())

    def test_missing_master_falls_back_to_a_marked_transcode(self):
        tree = SCRATCH / "bare"
        (tree / "assets/audio").mkdir(parents=True, exist_ok=True)
        tmp = SCRATCH / "bare-src.wav"
        n = int(.3 * RATE)
        rp.write_wav(tmp, (np.sin(np.linspace(0, np.pi, n)) ** 2 * (tone(.3, 700) + .02))[:, None])
        rp.encode_mp3(tmp, tree / "assets/audio/miss-2.mp3", 96, 1)
        rec = rp.repair_all(tree, tree / ".cache/quality/claude/repair", only=["miss-2"], with_audition=False)["repairs"][0]
        self.assertTrue(rec["masterProof"].startswith("no master found"))
        self.assertEqual(rec["samples"][0], rec["samples"][1])


@unittest.skipUnless(RUN_PRIVATE, NO_MASTERS)
class RealTree(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.shipped = {rel: sha(ROOT / rel) for rel in rp.REPAIRS}
        cls.a = rp.repair_all(ROOT, SCRATCH / "run-a")
        cls.b = rp.repair_all(ROOT, SCRATCH / "run-b", with_audition=False)
        cls.recs = {r["file"]: r for r in cls.a["repairs"]}

    def test_shipped_files_untouched(self):
        self.assertEqual({rel: sha(ROOT / rel) for rel in rp.REPAIRS}, self.shipped)

    def test_all_17_from_proven_masters_and_deterministic(self):
        self.assertEqual(len(self.recs), 17)
        self.assertNotIn("assets/music/meridian.mp3", self.recs)
        for r in self.a["repairs"]:
            self.assertEqual(r["masterProof"], "byte-identical", r["file"])
        self.assertEqual([r["candidateSha256"] for r in self.a["repairs"]],
                         [r["candidateSha256"] for r in self.b["repairs"]])

    def test_names_formats_duration_level(self):
        for rel, r in self.recs.items():
            out = SCRATCH / "run-a" / rel
            self.assertTrue(out.is_file(), rel)
            self.assertEqual(r["samples"][0], r["samples"][1], rel)
            info = rp.probe(out)
            self.assertEqual((info["rate"], info["channels"]), (48000, 2 if "music" in rel else 1), rel)
            self.assertLessEqual(abs(r["levelDeltaDb"]), 0.25, rel)
            if r["klass"] == "B" or r["kind"] == "offset":
                self.assertLessEqual(abs(r["levelDeltaDb"]), 0.05, rel)

    def test_each_defect_is_cleared_without_new_rules(self):
        for rel, r in self.recs.items():
            orig, cand = set(r["rules"]["original"]), set(r["rules"]["candidate"])
            self.assertFalse({"hard start", "DC offset"} & cand, rel)
            if r["klass"] in "AB":
                self.assertTrue(cand <= orig, f"{rel}: new {cand - orig}")
        # The measured risk of class C, kept visible rather than hidden.
        self.assertIn("true peak", self.recs["assets/audio/rope-circle-0.wav"]["rules"]["candidate"])
        self.assertGreater(self.recs["assets/audio/rope-circle-2.wav"]["metrics"]["firstSampleRelPeakDb"][1], -30)

    def test_integrated_fixes_are_the_approved_candidates(self):
        for name, (old, new) in INTEGRATED.items():
            r = self.recs["assets/audio/" + name]
            self.assertEqual(r["status"], "integrated", name)
            self.assertEqual((r["beforeSha256"], r["shippedSha256"], r["candidateSha256"]), (old, new, new), name)
            self.assertIn("hard start", r["rules"]["original"], name)
        for name, (old, new) in OFFSET_FIXED.items():
            r = self.recs["assets/audio/" + name]
            self.assertEqual(r["status"], "integrated", name)
            self.assertEqual((r["beforeSha256"], r["shippedSha256"], r["candidateSha256"]), (old, new, new), name)
            self.assertEqual(r["builderRule"], "offset removal 5 Hz", name)
            self.assertIn("DC offset", r["rules"]["original"], name)
        others = [r for r in self.a["repairs"] if r["kind"] not in ("reencode", "offset", "score-dc")]
        self.assertTrue(others and all(r["status"] == "candidate" for r in others))

    def test_frostveil_before_or_after_integration(self):
        r = self.recs["assets/music/frostveil.mp3"]
        self.assertEqual((r["beforeSha256"], r["candidateSha256"]), (FROSTVEIL_BEFORE, FROSTVEIL_AFTER))
        expected = {FROSTVEIL_BEFORE: "pending", FROSTVEIL_AFTER: "integrated"}
        self.assertIn(r["shippedSha256"], expected, "shipped frostveil is neither the old release nor the approved fix")
        self.assertEqual(r["status"], expected[r["shippedSha256"]])
        self.assertIn("DC offset", r["rules"]["original"])
        self.assertNotIn("DC offset", r["rules"]["candidate"])

    def test_frostveil_integrated_state_is_recognised(self):
        # A tree whose shipped frostveil is the approved filtered render, as after integration.
        tree = SCRATCH / "frostveil-integrated"
        (tree / "audio").mkdir(parents=True, exist_ok=True)
        (tree / "audio/score.mjs").write_text((ROOT / "audio/score.mjs").read_text(encoding="utf8"), encoding="utf8")
        (tree / "assets/music").mkdir(parents=True, exist_ok=True)
        (tree / "assets/music/frostveil.mp3").write_bytes((SCRATCH / "run-a/assets/music/frostveil.mp3").read_bytes())
        rec = rp.repair_all(tree, tree / ".cache/quality/claude/repair", only=["frostveil"],
                            score_dir=(ROOT / "../../outputs/score").resolve(), with_audition=False)["repairs"][0]
        self.assertEqual((rec["status"], rec["shippedSha256"], rec["beforeSha256"]), ("integrated", FROSTVEIL_AFTER, FROSTVEIL_BEFORE))
        self.assertIn("DC offset", rec["rules"]["original"])
        self.assertNotIn("DC offset", rec["rules"]["candidate"])
        self.assertLessEqual(abs(rec["levelDeltaDb"]), 0.05)

    def test_offset_removal_keeps_the_impact(self):
        for name in OFFSET_FIXED:
            r = self.recs["assets/audio/" + name]
            m = r["metrics"]
            self.assertLess(max(abs(v) for v in m["dc"][1]), 1e-4, name)
            self.assertEqual(r["samples"][0], r["samples"][1])
            self.assertEqual(r["kbps"], [96, 96])
            self.assertEqual(r["bytes"][0], r["bytes"][1])
            self.assertLessEqual(abs(m["integratedLufs"][1] - m["integratedLufs"][0]), 0.02, name)
            self.assertLessEqual(abs(m["k50Db"][1] - m["k50Db"][0]), 0.02, name)
            self.assertLessEqual(abs(m["truePeakDb"][1] - m["truePeakDb"][0]), 0.6, name)
            self.assertLessEqual(abs(m["centroidHz"][1] - m["centroidHz"][0]), 5, name)
            # What changed is below 20 Hz: the filtered master against the master, above 20 Hz.
            master = rp.read_wav(ROOT / r["master"])[:, 0]
            fixed = rp.read_wav(SCRATCH / "run-a/work" / (Path(r["master"]).stem + ".offset.wav"))[:, 0]
            self.assertEqual(len(fixed), len(master))
            self.assertEqual((fixed[0], fixed[-1]), (master[0], master[-1]))
            hp = lambda x: rp.zero_phase_hp(x[:, None], 20.0, "zeros")[:, 0]
            change = 10 * np.log10(np.sum((hp(fixed) - hp(master)) ** 2) / np.sum(hp(master) ** 2))
            self.assertLess(change, -60, name)
            self.assertEqual(int(np.argmax(np.abs(hp(fixed)))), int(np.argmax(np.abs(hp(master)))), name)

    def test_hard_start_candidates_are_closer_to_their_masters(self):
        for rel, r in self.recs.items():
            if r["kind"] == "reencode":
                self.assertGreater(r["snrToMasterDb"]["candidate"], r["snrToMasterDb"]["original"], rel)
                self.assertLess(r["metrics"]["firstSampleRelPeakDb"][1], -30, rel)

    def test_frostveil_only_loses_its_offset(self):
        r = self.recs["assets/music/frostveil.mp3"]
        m = r["metrics"]
        self.assertLess(max(abs(v) for v in m["dc"][1]), 1e-4)
        self.assertLessEqual(abs(m["integratedLufs"][1] - m["integratedLufs"][0]), 0.05)
        self.assertLessEqual(abs(m["loudnessRangeLu"][1] - m["loudnessRangeLu"][0]), 0.05)
        self.assertLessEqual(abs(m["truePeakDb"][1] - m["truePeakDb"][0]), 0.1)

    def test_audition_alternates_and_is_level_matched(self):
        cues = self.a["audition"]["cues"]
        self.assertEqual(len(cues), 34)
        self.assertEqual([c["version"] for c in cues], ["original", "candidate"] * 17)
        for o, c in zip(cues[::2], cues[1::2]):
            self.assertEqual(o["file"], c["file"])
            self.assertAlmostEqual(c["auditionGainDb"], -self.recs[c["file"]]["levelDeltaDb"], places=3)
            self.assertLess(o["start"] + o["seconds"], c["start"])
        with wave.open(str(SCRATCH / "run-a/audition.wav")) as w:
            self.assertEqual((w.getframerate(), w.getnchannels(), w.getsampwidth()), (48000, 2, 3))
            self.assertAlmostEqual(w.getnframes() / RATE, self.a["audition"]["seconds"], places=2)
        self.assertLess(self.a["audition"]["peakDb"], 0)



def load_build_bank():
    sys.path.insert(0, str(ROOT / "audio"))
    import build_bank
    return build_bank


@unittest.skipUnless(RUN_PRIVATE, NO_MASTERS)
class BankRebuild(unittest.TestCase):
    """The one-shot delivery of audio/build_bank.py (approved offset removal, then the pre-echo
    guard), run on every bank one-shot master."""

    @classmethod
    def setUpClass(cls):
        cls.bb = load_build_bank()
        cls.manifest = json.loads((ROOT / "audio/manifest.json").read_text(encoding="utf8"))

    def test_rules_fire_on_exactly_the_approved_files_and_reproduce_the_release(self):
        masters = rp.bank_masters(ROOT)
        out = SCRATCH / "builder"
        out.mkdir(parents=True, exist_ok=True)
        fired, identical, checked, differs = {}, 0, 0, []
        for e in self.manifest["entries"]:
            if e["loop"] or e["codec"] != "mp3":
                continue
            for v in e["selected"]:
                dst = out / v["file"]
                used, rule = self.bb._deliver_one_shot(str(masters["assets/audio/" + v["file"]]), str(dst), 96, str(out))
                if rule:
                    fired[v["file"]] = (used, rule)
                if e["id"] == "cloud-clears":
                    continue  # rebuilt from a separate take set (docs/audio-audit.md), not .cache/audio-final
                checked += 1
                if sha(dst) == sha(ROOT / "assets/audio" / v["file"]):
                    identical += 1
                else:
                    differs.append(v["file"])
        expected = {f: (128, "pre-echo 96->128 kb/s") for f in INTEGRATED}
        expected.update({f: (96, "offset removal 5 Hz") for f in OFFSET_FIXED})
        self.assertEqual(fired, expected)
        self.assertEqual((checked, identical), (96, 96), "not reproduced: " + ", ".join(differs))


class BankBuilder(unittest.TestCase):
    """What of audio/build_bank.py is checkable from Git alone: its filter and the manifest."""

    @classmethod
    def setUpClass(cls):
        cls.bb = load_build_bank()
        cls.manifest = json.loads((ROOT / "audio/manifest.json").read_text(encoding="utf8"))

    def test_offset_rule_is_keyed_to_the_two_approved_masters(self):
        self.assertEqual(sorted(self.bb.OFFSET_FIX.values()), [5.0, 5.0])
        self.assertEqual(len(self.bb.OFFSET_FIX), len(OFFSET_FIXED))

    def test_offset_filter_matches_scipy(self):
        from scipy.signal import butter, sosfiltfilt
        x = np.r_[np.zeros(100), np.sin(np.linspace(0, np.pi, 24000)) ** 2 * (tone(.5, 300) + .01), np.zeros(100)]
        y = np.array(self.bb._remove_offset(list(x), 5.0))
        ref = sosfiltfilt(butter(2, 5.0, "hp", fs=RATE, output="sos"), np.r_[np.zeros(RATE), x, np.zeros(RATE)], padtype=None)[RATE:-RATE]
        k = int(RATE * self.bb.OFFSET_TAPER_MS / 1000)
        t = np.ones(len(x))
        t[:k] = np.sin(np.pi / 2 * np.arange(k) / k) ** 2
        t[-k:] = t[:k][::-1]
        self.assertLess(np.max(np.abs(y - (x + (ref - x) * t))), 1e-9)
        self.assertEqual((y[0], y[-1]), (x[0], x[-1]))
        self.assertLess(abs(y[100:-100].mean()), abs(x[100:-100].mean()) / 20)

    def test_manifest_matches_the_release(self):
        m = self.manifest
        rows = [v for e in m["entries"] for v in e["selected"]]
        self.assertEqual(len(rows), 138)
        self.assertEqual(m["total_bytes"], sum(v["bytes"] for v in rows))
        for v in rows:
            data = (ROOT / "assets/audio" / v["file"]).read_bytes()
            self.assertEqual(v["bytes"], len(data), v["file"])
            if v["file"] in INTEGRATED:
                self.assertEqual((v["bitrate_kbps"], v.get("encode_rule")), (128, "pre-echo 96->128 kb/s"), v["file"])
                self.assertEqual(sha(ROOT / "assets/audio" / v["file"]), INTEGRATED[v["file"]][1])
            elif v["file"] in OFFSET_FIXED:
                self.assertEqual((v["bitrate_kbps"], v.get("encode_rule")), (96, "offset removal 5 Hz"), v["file"])
                self.assertEqual(sha(ROOT / "assets/audio" / v["file"]), OFFSET_FIXED[v["file"]][1])
            else:
                self.assertNotIn("encode_rule", v, v["file"])
        for name in list(INTEGRATED) + list(OFFSET_FIXED):
            info = rp.probe(ROOT / "assets/audio" / name)
            x, _ = rp.decode(ROOT / "assets/audio" / name, 1)
            v = next(v for v in rows if v["file"] == name)
            self.assertEqual(len(x), v["metrics"]["samples"], name)
            self.assertEqual((info["rate"], info["channels"], info["codec"]), (48000, 1, "mp3"))


if __name__ == "__main__":
    unittest.main()
