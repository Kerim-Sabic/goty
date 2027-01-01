"""Exercise the installed credits against the actual external maps and pinned billing archive."""
import argparse
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import notices

APP = ROOT / "licenses/in-app"


class Notices(unittest.TestCase):
    def test_android_service_sources(self):
        services = json.loads((APP / "android-services.json").read_bytes())
        sources = json.loads((ROOT / "tools/android-components.json").read_bytes())["artifacts"]
        self.assertCountEqual([item["id"] for item in services], list(sources))
        self.assertEqual(len(services), len({item["title"] for item in services}))
        digests = {
            "badge": "602b8de1d19fab22e039e9db4c878ac54db82b60746f5fcb2cb4c301933da331",
            "store": "77e57f8a31eb21899940135b8f3acba2b0fc1825cc07db66e7b63b2f936f35ff",
            "storePay": "9faf71b90e66087e350718c8b2f9390589603eea7a32bb8dfe6ba19a6a9b8fb1",
        }
        import hashlib
        apache = next(item["body"] for item in json.loads((APP / "android.json").read_bytes())
                      if item["id"] == "fbjni-license")
        self.assertEqual(hashlib.sha256(apache.encode()).hexdigest(),
                         "f62d190c08e2b300b45780f0b3cabcacc78d0e373f7a0de79d31f82b084d35ea")
        for item in services:
            key = item["id"]
            group, name, version = sources[key]["source"][1:]
            self.assertEqual(item["coordinate"], ":".join([group, name, version]))
            self.assertTrue(item["title"].endswith(" " + version))
            self.assertEqual(item["apache"], key in {"fcm", "badge"})
            if key in digests:
                self.assertEqual(hashlib.sha256(item["body"].encode()).hexdigest(), digests[key])
            elif key in {"referrer", "amazon"}:
                license_name, address = item["body"].splitlines()
                self.assertIn(license_name, sources[key]["expected"]["pom"]["licenses"])
                self.assertEqual(address, {"referrer": "https://developer.android.com/studio/terms.html",
                                           "amazon": "https://developer.amazon.com/support/legal/pml"}[key])
            else:
                self.assertEqual(item["body"], "Apache License 2.0")

    def test_expected_platform_entries(self):
        # JS projection and native linking have independent inventories.
        app = json.loads((APP / "notices.json").read_text("utf8"))
        for os in ("web", "android", "ios"):
            exposed = {p["title"].split(" ")[0] for p in app["packages"] if os in p["platforms"]}
            self.assertIn("expo-splash-screen", exposed)
            self.assertEqual("canvaskit-wasm" in exposed, os == "web")
            self.assertEqual("CSSColorParser" in exposed, os != "web")
            self.assertEqual("expo-keep-awake" in exposed, os != "web")
            self.assertEqual("expo-modules-jsi" in exposed, os == "ios")
            self.assertNotIn("witlands-clip", exposed)
            self.assertNotIn("hermes-compiler", exposed)
        self.assertEqual(set(range(len(app["bodies"]))), {p["body"] for p in app["packages"]})
        self.assertTrue(all(b.strip() for b in app["bodies"]))

    def test_matches_metro_and_linked_modules(self):
        self.assertEqual((APP / "notices.json").read_text("utf8"), notices.catalogue(build))
        self.assertEqual((ROOT / "licenses/web-dependencies.txt").read_text("utf8"), notices.inventory(build)[1])

    def test_platform_split(self):
        for os in ("web", "android", "ios"):
            directory = build / "_expo/static/js" / os
            sources = {source.replace(chr(92), "/") for file in directory.glob("*.map")
                       for source in notices.sources(json.loads(file.read_text("utf8")))}
            # Metro inlines JSON without a source-map entry. Check the emitted string
            # table in Hermes bytecode and the concatenated web chunks directly.
            raw = b"".join(file.read_bytes() for file in directory.iterdir()
                           if file.suffix in {".js", ".hbc"})
            self.assertIn(b"Bricolage Grotesque Project Authors", raw)
            self.assertIn(b"CSSColorParser", raw)
            billing = json.loads((APP / "billing.json").read_text("utf8"))
            for title in billing["packages"]:
                self.assertEqual(title["title"].encode() in raw, os == "android", title["title"])
            native = json.loads((APP / "android.json").read_text("utf8"))
            for entry in native:
                self.assertEqual(entry["title"].encode() in raw, os == "android", entry["title"])
                if os == "android":
                    self.assertTrue(entry["body"].encode() in raw, entry["title"])
            for entry in json.loads((APP / "android-services.json").read_bytes()):
                for key in ("title", "coordinate"):
                    self.assertEqual(entry[key].encode() in raw, os == "android", entry["title"])
                if os == "android":
                    self.assertTrue(entry["body"].encode() in raw, entry["title"])
            self.assertEqual(any(s.endswith("src/billingCredits.android.ts") for s in sources), os == "android")

    def test_unmapped_chunk_and_wrong_platform(self):
        with TemporaryDirectory() as d:
            web = Path(d) / "_expo/static/js/web"
            web.mkdir(parents=True)
            (web / "a.js").touch()
            with self.assertRaisesRegex(ValueError, "Missing web"):
                notices.mapped_packages(Path(d), "web")
            (web / "a.js.map").write_text('{"sources":["/node_modules/react/index.js"]}')
            with self.assertRaisesRegex(ValueError, "complete web"):
                notices.mapped_packages(Path(d), "web")

    def test_unlocked_and_unknown(self):
        with patch.dict(notices.PACKAGES, {"node_modules/expo": {"version": "0.0.0"}}):
            with self.assertRaisesRegex(ValueError, "locked expo"):
                list(notices.records({"node_modules/expo"}))
        with TemporaryDirectory() as d:
            with self.assertRaisesRegex(ValueError, "missing notices"):
                notices.notice_paths(Path(d), "metro-runtime", "0.0.0")

    def test_android_bytes(self):
        text = (APP / "billing.json").read_text("utf8")
        self.assertEqual(text, notices.billing_notices(cache))
        data = json.loads(text)
        with ZipFile(cache / (data["source"] + ".aar")) as f:
            raw = f.read("third_party_licenses.txt")
            entries = json.loads(f.read("third_party_licenses.json"))
        self.assertEqual(len(entries), len(data["packages"]))
        for item in data["packages"]:
            entry = entries.pop(item["title"])
            a = entry["start"]
            self.assertEqual(data["bodies"][item["body"]].encode("utf8"), raw[a:a + entry["length"]])
        self.assertFalse(entries)
        with TemporaryDirectory() as d:
            (Path(d) / (data["source"] + ".aar")).write_bytes(b"altered")
            with self.assertRaisesRegex(ValueError, "differs"):
                notices.billing_notices(Path(d))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("build", type=Path)
    parser.add_argument("--android-cache", type=Path, default=ROOT / ".cache/android-inputs")
    args = parser.parse_args()
    build, cache = args.build, args.android_cache
    unittest.main(argv=[__file__])
