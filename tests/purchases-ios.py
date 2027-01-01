"""Offline checks for tools/purchases-ios.py with adverse fixtures. No network.

    PURCHASES_IOS_CACHE=<cache from --fetch> python3 -B tests/purchases-ios.py
"""
from copy import deepcopy
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import os
import shutil
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location("purchases", ROOT / "tools/purchases-ios.py")
P = module_from_spec(spec)
spec.loader.exec_module(P)
LOCK = json.loads((ROOT / "tools/purchases-ios.json").read_text("utf8"))
CACHE = Path(os.environ.get("PURCHASES_IOS_CACHE", ROOT / ".cache/quality/claude/purchases-ios/cache"))
SCRATCH = ROOT / ".cache/quality/claude/purchases-ios/tests"
HAVE = all((CACHE / f["id"]).is_file() for f in LOCK["files"])


class Helpers(unittest.TestCase):
    def test_fetch_refuses_other_hosts(self):
        for url in ("https://example.com/x", "http://raw.githubusercontent.com/x"):
            with self.assertRaises(ValueError):
                P.fetch(url)

    def test_swift_target_is_balanced(self):
        text = 'targets: [.target(name: "A", resources: [.copy("x")]), .target(name: "B", path: "b")]'
        self.assertEqual(P.swift_target(text, "A"), '.target(name: "A", resources: [.copy("x")])')
        self.assertNotIn("resources", P.swift_target(text, "B"))

    def test_lock_pins_commits(self):
        for f in LOCK["files"]:
            self.assertRegex(f["url"], r"/[0-9a-f]{40}/")
            self.assertRegex(f["sha256"], r"^[0-9a-f]{64}$")


@unittest.skipUnless(HAVE, "fetched cache not present")
class Adverse(unittest.TestCase):
    def setUp(self):
        SCRATCH.mkdir(parents=True, exist_ok=True)
        self.dir = Path(tempfile.mkdtemp(dir=SCRATCH))
        self.cache = self.dir / "cache"
        shutil.copytree(CACHE, self.cache)

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def edit(self, name, old, new, rehash=None):
        path = self.cache / name
        data = path.read_bytes()
        self.assertIn(old, data)
        path.write_bytes(data.replace(old, new, 1))
        if rehash is not None:  # simulate a reviewed lock update, so the derived checks speak
            for f in rehash["files"]:
                if f["id"] == name:
                    f["sha256"] = sha256(path.read_bytes()).hexdigest()

    def test_real_cache_and_checkout_are_consistent(self):
        report = P.run(LOCK, ROOT, self.cache)
        self.assertEqual(report["errors"], [])
        self.assertEqual(report["upstream"]["phc_requires_revenuecat"], "5.115.1")
        self.assertFalse(report["upstream"]["phc_swiftpm_resources"])
        self.assertTrue(report["upstream"]["rc_swiftpm_copies_manifest"])
        self.assertTrue(report["local"]["configure_sets_app_user_id"])
        self.assertNotIn(str(ROOT), json.dumps(report))

    def test_changed_manifest_is_caught_twice(self):
        lock = deepcopy(LOCK)
        self.edit("rc-manifest", b"<key>NSPrivacyCollectedDataTypeLinked</key>\n\t\t\t<false/>",
                  b"<key>NSPrivacyCollectedDataTypeLinked</key>\n\t\t\t<true/>", rehash=lock)
        errors = P.run(lock, ROOT, self.cache)["errors"]
        self.assertIn("manifest content differs from lock: rc-manifest", errors)
        errors = P.run(LOCK, ROOT, self.cache)["errors"]
        self.assertIn("changed upstream file rc-manifest", errors)

    def test_revenuecat_version_drift(self):
        lock = deepcopy(LOCK)
        self.edit("phc-podspec", b"'RevenueCat', '5.115.1'", b"'RevenueCat', '5.116.0'", rehash=lock)
        errors = P.run(lock, ROOT, self.cache)["errors"]
        self.assertIn("phc_requires_revenuecat is '5.116.0', lock says '5.115.1'", errors)
        self.assertIn("CocoaPods and SwiftPM require different RevenueCat versions: 5.116.0 and 5.115.1", errors)
        self.assertIn("RevenueCat podspec is 5.115.1, not the required version", errors)

    def test_swiftpm_resources_change_and_missing_file(self):
        lock = deepcopy(LOCK)
        self.edit("phc-package", b'path: "ios/PurchasesHybridCommon/PurchasesHybridCommon")',
                  b'path: "ios/PurchasesHybridCommon/PurchasesHybridCommon", resources: [.copy("PrivacyInfo.xcprivacy")])', rehash=lock)
        (self.cache / "rc-license").unlink()
        errors = P.run(lock, ROOT, self.cache)["errors"]
        self.assertIn("phc_swiftpm_resources is True, lock says False", errors)
        self.assertIn("missing cached file rc-license", errors)

    def test_local_pin_drift_in_fixture_root(self):
        root = self.dir / "root"
        pkg = root / "node_modules/react-native-purchases"
        pkg.mkdir(parents=True)
        source = ROOT / "node_modules/react-native-purchases"
        shutil.copy(source / "package.json", pkg / "package.json")
        (pkg / "RNPurchases.podspec").write_text(
            (source / "RNPurchases.podspec").read_text("utf8").replace("'22.4.0'", "'22.5.0'"), encoding="utf8")
        (pkg / "Package.swift").write_text(
            (source / "Package.swift").read_text("utf8").replace('exact: "22.4.0"', 'exact: "22.5.0"'), encoding="utf8")
        report = P.run(LOCK, root, self.cache)
        self.assertIn("RNPurchases.podspec now pins PurchasesHybridCommon 22.5.0", report["errors"])
        self.assertIn("Package.swift now pins purchases-hybrid-common 22.5.0", report["errors"])
        self.assertFalse(report["local"]["configure_sets_app_user_id"])
        shutil.rmtree(pkg)
        self.assertIn("react-native-purchases is not installed", P.run(LOCK, root, self.cache)["errors"])


if __name__ == "__main__":
    unittest.main(verbosity=1)
