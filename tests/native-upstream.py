"""Offline checks for tools/native-upstream.py: the recorded cache verifies,
and deliberate fixture errors fail with a specific message. No network.

    NATIVE_UPSTREAM_CACHE=<cache from --fetch> python3 -B tests/native-upstream.py
"""
from copy import deepcopy
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import os
import shutil
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location("upstream", ROOT / "tools/native-upstream.py")
U = module_from_spec(spec)
spec.loader.exec_module(U)
MANIFEST = json.loads((ROOT / "tools/native-upstream.json").read_text("utf8"))
CACHE = Path(os.environ.get("NATIVE_UPSTREAM_CACHE", U.CACHE))
SCRATCH = ROOT / ".cache/quality/claude/upstream/tests"
HAVE = (CACHE / "hermes-license").is_file() and (ROOT / ".cache/android-inputs/fbjni-0.7.0.aar").is_file()


def errors(report):
    return [e for c in report for e in c["errors"]]


class Rules(unittest.TestCase):
    def test_manifest_separates_linked_from_candidate(self):
        notices = {n["id"]: n for c in MANIFEST["components"] for n in c["notices"]}
        linked = sorted(i for i, n in notices.items() if n["status"] == "linked")
        self.assertEqual(linked, ["double-conversion-license", "fbjni-license", "folly-license", "glog-copying",
                                  "hermes-license", "libcxx-license", "libcxxabi-license"])
        self.assertTrue(all(n["status"] == "candidate" for i, n in notices.items() if i.startswith(("skia", "lib", "expat",
                        "freetype", "harfbuzz", "wuffs", "zlib")) and i not in ("libcxx-license", "libcxxabi-license")))
        self.assertTrue(all(n.get("why") for n in notices.values() if n["status"] == "candidate"))
        self.assertTrue(all(n.get("sha256") and n.get("passage_sha256") for n in notices.values()))
        for n in notices.values():
            self.assertRegex(n["url"], r"/[0-9a-f]{40}/", "every text is fetched at an immutable commit")

    def test_fetch_refuses_other_hosts_and_plain_http(self):
        with self.assertRaises(ValueError):
            U.fetch("https://example.com/LICENSE")
        with self.assertRaises(ValueError):
            U.fetch("http://raw.githubusercontent.com/x/y/LICENSE")

    def test_full_android_texts_are_linked_and_match_their_reviewed_sources(self):
        entries = json.loads((ROOT / "licenses/in-app/android.json").read_text("utf8"))
        linked = {n["id"]: n for c in MANIFEST["components"] for n in c["notices"] if n["status"] == "linked"}
        self.assertEqual(sorted(e["id"] for e in entries), sorted(linked))
        for entry in entries:
            data = entry["body"].encode()
            n = linked[entry["id"]]
            self.assertEqual(U.ANDROID[entry["id"]], entry["title"])
            self.assertEqual(U.h256(data), n["sha256"])
            self.assertEqual(U.passage(data)[1], n["passage_sha256"])

    def test_attribution_lines(self):
        lines, _ = U.passage(b"MIT License\n\nCopyright (c) Example\nPermission is hereby granted\n")
        self.assertEqual(lines, ["Copyright (c) Example"])


@unittest.skipUnless(HAVE, "fetched cache or pinned Android inputs not present")
class Cache(unittest.TestCase):
    def setUp(self):
        SCRATCH.mkdir(parents=True, exist_ok=True)
        self.dir = Path(tempfile.mkdtemp(dir=SCRATCH))
        self.cache = self.dir / "cache"
        shutil.copytree(CACHE, self.cache)

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def run_on(self, manifest=MANIFEST, root=ROOT):
        return U.verify(deepcopy(manifest), root, self.cache)

    def edit(self, name, old, new):
        path = self.cache / name
        data = path.read_bytes()
        self.assertIn(old, data)
        path.write_bytes(data.replace(old, new, 1))

    def test_recorded_cache_verifies_with_relative_paths(self):
        report = self.run_on()
        self.assertEqual(errors(report), [])
        skia = next(c for c in report if c["id"] == "skia")
        self.assertEqual(skia["header_files_matched"], 98)
        text = json.dumps(report)
        for marker in (str(ROOT), str(self.dir), "/home/", "/mnt/", ":\\\\"):
            self.assertNotIn(marker, text)
        self.assertTrue(all(not n["cache"].startswith("/") for c in report for n in c["notices"]))

    def test_changed_text_and_changed_attribution(self):
        self.edit("folly-license", b"Apache License", b"Apache Licence")
        self.edit("glog-copying", b"Copyright", b"Copyleft")
        found = errors(self.run_on())
        self.assertIn("changed text folly-license", found)
        self.assertNotIn("changed attribution folly-license", found)
        self.assertIn("changed text glog-copying", found)
        self.assertIn("changed attribution glog-copying", found)

    def test_android_generation_requires_the_reviewed_set_and_unchanged_cache(self):
        report = self.run_on()
        self.assertEqual(U.android_texts(report, self.cache),
                         json.loads((ROOT / "licenses/in-app/android.json").read_text("utf8")))
        candidate = next(n for c in report for n in c["notices"] if n["status"] == "candidate")
        candidate["status"] = "linked"
        with self.assertRaisesRegex(ValueError, "inventory changed"):
            U.android_texts(report, self.cache)
        candidate["status"] = "candidate"
        self.edit("glog-copying", b"Copyright", b"Copyleft")
        with self.assertRaisesRegex(ValueError, "after verification"):
            U.android_texts(report, self.cache)
        with self.assertRaisesRegex(ValueError, "unverified"):
            U.android_texts(self.run_on(), self.cache)

    def test_moved_tag_changed_checksum_and_dropped_pin(self):
        self.edit("hermes-tag", b"9a115f15785851f4ff2747ebb090ddd066fc8ad2", b"0" * 40)
        self.edit("fbjni-aar-sha1", b"582cf77f", b"00000000")
        self.edit("skia-deps", b"libpng.git@d5515b5b", b"libpng.git@00000000")
        found = errors(self.run_on())
        self.assertIn("upstream moved: hermes-tag no longer resolves to 9a115f157858", found)
        self.assertIn("published checksum differs: fbjni-aar-sha1", found)
        self.assertIn("changed metadata skia-deps", found)
        self.assertIn("skia-deps no longer pins libpng.git@d5515b5b8be3901aac04e5bd8bd5c89f287bcd33", found)

    def test_missing_cached_text(self):
        (self.cache / "libcxx-license").unlink()
        self.assertIn("missing cached text libcxx-license", errors(self.run_on()))

    def test_local_version_drift_in_fixture_root(self):
        root = self.dir / "root"
        toml = root / "node_modules/react-native/gradle/libs.versions.toml"
        toml.parent.mkdir(parents=True)
        source = (ROOT / "node_modules/react-native/gradle/libs.versions.toml").read_text("utf8")
        toml.write_text(source.replace('folly="2024.11.18.00"', 'folly="2025.01.01.00"'), encoding="utf8")
        headers = root / "node_modules/@shopify/react-native-skia/cpp/skia/include/core"
        shutil.copytree(ROOT / "node_modules/@shopify/react-native-skia/cpp/skia/include/core", headers)
        (headers / "SkMilestone.h").write_text("#define SK_MILESTONE 155\n", encoding="utf8")
        manifest = {"components": [c for c in MANIFEST["components"] if c["id"] in ("rn-deps", "skia")]}
        found = errors(self.run_on(manifest, root))
        self.assertIn("local input differs: toml node_modules/react-native/gradle/libs.versions.toml folly", found)
        self.assertNotIn("local input differs: toml node_modules/react-native/gradle/libs.versions.toml glog", found)
        self.assertIn("missing local input: sha1 .cache/android-inputs/react-android-0.88.2-release.aar", found)
        self.assertIn("local input differs: text node_modules/@shopify/react-native-skia/cpp/skia/include/core/SkMilestone.h", found)
        self.assertIn("local input differs: blobs node_modules/@shopify/react-native-skia/cpp/skia/include/core", found)


if __name__ == "__main__":
    unittest.main(verbosity=1)
