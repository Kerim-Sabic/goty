"""Checks for tools/ios-privacy.py on fixtures, mutations and, when present,
the real cached Apple pages and linked pods.

    IOS_PRIVACY_DOCS=<folder with Apple page JSON> python3 -B tests/ios-privacy.py
"""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import os
import plistlib
import shutil
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location("privacy", ROOT / "tools/ios-privacy.py")
P = module_from_spec(spec)
spec.loader.exec_module(P)
SCRATCH = ROOT / ".cache/ios-privacy"
DOCS = Path(os.environ.get("IOS_PRIVACY_DOCS", SCRATCH / "docs"))
HAVE_DOCS = (DOCS / P.TYPES_PAGE).is_file()

REASONS = {"NSPrivacyAccessedAPICategoryUserDefaults": ["CA92.1", "1C8F.1"],
           "NSPrivacyAccessedAPICategoryFileTimestamp": ["C617.1"],
           "NSPrivacyAccessedAPICategorySystemBootTime": ["35F9.1"],
           "NSPrivacyAccessedAPICategoryDiskSpace": ["E174.1"],
           "NSPrivacyAccessedAPICategoryActiveKeyboards": ["3EC4.1"]}


def docs_page(drop=None):
    values = []
    for category, codes in REASONS.items():
        names = [n for n in P.APIS[category] if n != drop]
        content = [{"type": "unorderedList", "items": [{"content": [{"inlineContent": [
            {"type": "reference", "identifier": f"doc://com.apple.documentation/documentation/X/{n}"}]}]} for n in names]},
            {"type": "termList", "items": [{"term": {"inlineContent": [{"type": "codeVoice", "code": c}]}} for c in codes]}]
        values.append({"name": category, "content": content})
    return {"primaryContentSections": [{"kind": "content"}, {"kind": "possibleValues", "values": values}]}


def manifest(apis, tracking=False, **extra):
    data = {"NSPrivacyTracking": tracking, "NSPrivacyCollectedDataTypes": [],
            "NSPrivacyAccessedAPITypes": [{"NSPrivacyAccessedAPIType": c, "NSPrivacyAccessedAPITypeReasons": r}
                                          for c, r in apis.items()], **extra}
    return plistlib.dumps(data)


class Base(unittest.TestCase):
    def setUp(self):
        SCRATCH.mkdir(parents=True, exist_ok=True)
        self.dir = Path(tempfile.mkdtemp(dir=SCRATCH))

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def put(self, rel, data):
        path = self.dir / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data if isinstance(data, bytes) else data.encode())
        return path


class Docs(Base):
    def test_fixture_page_parses_and_a_dropped_api_is_noticed(self):
        self.put(P.TYPES_PAGE, json.dumps(docs_page()))
        reasons, problems = P.load_docs(self.dir)
        self.assertEqual(problems, [])
        self.assertEqual(reasons["NSPrivacyAccessedAPICategoryUserDefaults"], ["1C8F.1", "CA92.1"])
        self.put(P.TYPES_PAGE, json.dumps(docs_page(drop="systemUptime")))
        _, problems = P.load_docs(self.dir)
        self.assertTrue(any("systemUptime" in p for p in problems))

    @unittest.skipUnless(HAVE_DOCS, "Apple pages not cached")
    def test_cached_apple_page(self):
        reasons, problems = P.load_docs(DOCS)
        self.assertEqual(problems, [])
        self.assertEqual(sorted(reasons), sorted(P.APIS))
        self.assertEqual(sum(len(v) for v in reasons.values()), 17)
        self.assertIn("C617.1", reasons["NSPrivacyAccessedAPICategoryFileTimestamp"])


class Manifests(Base):
    def test_valid_and_mutated_manifests(self):
        ok = self.put("ok.xcprivacy", manifest({"NSPrivacyAccessedAPICategoryUserDefaults": ["CA92.1"]}))
        summary, errors = P.read_manifest(ok, REASONS)
        self.assertEqual(errors, [])
        self.assertEqual(summary["accessed_apis"], {"NSPrivacyAccessedAPICategoryUserDefaults": ["CA92.1"]})
        cases = {
            "code": (manifest({"NSPrivacyAccessedAPICategoryUserDefaults": ["C617.1"]}), "reason C617.1 is not listed"),
            "category": (manifest({"NSPrivacyAccessedAPICategoryCamera": ["X"]}), "unknown category"),
            "tracking": (manifest({}, tracking=True), "tracking is true without tracking domains"),
            "key": (manifest({}, NSPrivacyExtra=1), "unknown key NSPrivacyExtra"),
            "empty": (manifest({"NSPrivacyAccessedAPICategoryDiskSpace": []}), "has no reasons"),
            "integer": (manifest({"NSPrivacyAccessedAPICategoryDiskSpace": 2}), "array of strings"),
            "element": (manifest({"NSPrivacyAccessedAPICategoryDiskSpace": [["E174.1"]]}), "array of strings"),
            "type": (manifest({}, NSPrivacyAccessedAPITypes=1), "is not an array"),
            "broken": (b"<plist><dict><key>x", "unreadable plist"),
        }
        for name, (data, expected) in cases.items():
            _, errors = P.read_manifest(self.put(f"{name}.xcprivacy", data), REASONS)
            self.assertTrue(any(expected in e for e in errors), (name, errors))

    def test_podspec_bundle_and_remote_dependencies(self):
        text = "s.resource_bundles = {'Foo_privacy' => ['PrivacyInfo.xcprivacy']}\ns.dependency 'Remote'\ns.dependency 'Foo/common'"
        self.assertEqual(P.podspec_manifest(text, Path("x")), Path("x/PrivacyInfo.xcprivacy"))
        self.assertIsNone(P.podspec_manifest("s.resources = ['PrivacyInfo.xcprivacy']", Path("x")))
        self.assertEqual(P.remote_dependencies(text, self.dir), ["Remote"])


class FixtureProject(Base):
    def test_clip_module_bundle(self):
        ios = ROOT / "modules/witlands-clip/ios"
        spec = (ios / "WitlandsClip.podspec").read_text("utf8")
        self.assertIn("'WitlandsClip_privacy'", spec)
        path = P.podspec_manifest(spec, ios)
        self.assertEqual(path, ios / "PrivacyInfo.xcprivacy")
        data, errors = P.read_manifest(path, REASONS)
        self.assertEqual(errors, [])
        self.assertEqual(data["accessed_apis"], {"NSPrivacyAccessedAPICategoryFileTimestamp": ["C617.1"]})
        self.assertIs(data["tracking"], False)
        self.assertEqual(data["tracking_domains"], 0)
        self.assertEqual(data["collected_data_types"], 0)
        self.assertEqual(set(P.scan_sources(ios)), set(data["accessed_apis"]))

    def test_clip_missing_unlinked_or_changed(self):
        self.put(P.TYPES_PAGE, json.dumps(docs_page()))
        self.put("node_modules/react-native/scripts/cocoapods/privacy_manifest_utils.rb",
                 "def self.get_core_accessed_apis()\n    end\n")
        folder = "modules/witlands-clip/ios"
        self.put(folder+"/WitlandsClip.podspec", "s.resource_bundles = {'WitlandsClip_privacy' => ['PrivacyInfo.xcprivacy']}")
        pod = dict(package="witlands-clip", pod="WitlandsClip", dir=folder)
        def failures(pods):
            return [e for e in P.check(self.dir, self.dir, pods=pods)["errors"] if e.startswith("WitlandsClip:")]
        self.assertTrue(failures([]))
        self.assertTrue(failures([pod]))
        self.put(folder+"/PrivacyInfo.xcprivacy", manifest({"NSPrivacyAccessedAPICategoryUserDefaults": ["CA92.1"]}))
        self.assertTrue(failures([pod]))
        self.put(folder+"/PrivacyInfo.xcprivacy", manifest({"NSPrivacyAccessedAPICategoryFileTimestamp": ["C617.1"]}))
        self.assertEqual(failures([pod]), [])
        self.put(folder+"/New.swift", "let d = UserDefaults.standard")
        self.assertTrue(failures([pod]))

    def test_linked_pods_projection_and_generated_project(self):
        self.put(P.TYPES_PAGE, json.dumps(docs_page()))
        self.put("node_modules/react-native/scripts/cocoapods/privacy_manifest_utils.rb",
                 'def self.get_core_accessed_apis()\n  [{"NSPrivacyAccessedAPIType" => "NSPrivacyAccessedAPICategorySystemBootTime",'
                 ' "NSPrivacyAccessedAPITypeReasons" => ["35F9.1"]}]\n    end\n')
        self.put("modules/app-mod/ios/AppMod.podspec", "s.name = 'AppMod'\n")
        self.put("modules/app-mod/ios/Store.swift", "let d = UserDefaults.standard\n")
        self.put("node_modules/sdk/ios/Sdk.podspec", "s.resource_bundles = {'Sdk_privacy' => ['PrivacyInfo.xcprivacy']}\n")
        self.put("node_modules/sdk/ios/PrivacyInfo.xcprivacy", manifest({"NSPrivacyAccessedAPICategoryFileTimestamp": ["C617.1", "ZZZZ.9"]}))
        self.put("node_modules/sdk/ios/Clock.m", "uint64_t t = mach_absolute_time();\n")
        self.put("ios/Podfile", ":privacy_file_aggregation_enabled => podfile_properties['apple.privacyManifestAggregationEnabled'] != 'false',\n")
        self.put("ios/Podfile.properties.json", '{"apple.privacyManifestAggregationEnabled": "false"}')
        self.put("ios/App.xcodeproj/project.pbxproj", "/* no manifest */")
        pods = [dict(package="app-mod", pod="AppMod", dir="modules/app-mod/ios"),
                dict(package="sdk", pod="Sdk", dir="node_modules/sdk/ios")]
        saved = P.CORE
        P.CORE = []
        try:
            report = P.check(self.dir, self.dir, self.dir / "ios", pods)
        finally:
            P.CORE = saved
        rows = {r["pod"]: r for r in report["pods"]}
        self.assertEqual(rows["AppMod"]["undeclared"], ["NSPrivacyAccessedAPICategoryUserDefaults"])
        self.assertIsNone(rows["AppMod"]["manifest"])
        self.assertEqual(rows["Sdk"]["undeclared"], ["NSPrivacyAccessedAPICategorySystemBootTime"])
        self.assertIn("Sdk: reason ZZZZ.9 is not listed for NSPrivacyAccessedAPICategoryFileTimestamp", report["errors"])
        self.assertEqual(report["projected_app_manifest"]["accessed_apis"],
                         {"NSPrivacyAccessedAPICategoryFileTimestamp": ["C617.1", "ZZZZ.9"],
                          "NSPrivacyAccessedAPICategorySystemBootTime": ["35F9.1"]})
        project = report["generated_project"]
        self.assertTrue(project["aggregation_hook"] and project["aggregation_disabled"])
        self.assertFalse(project["app_manifest_in_project"] or project["pods_installed"])


@unittest.skipUnless(HAVE_DOCS, "Apple API page not cached")
class RealInputs(unittest.TestCase):
    def test_installed_manifests_and_app_module(self):
        report = P.check(ROOT, DOCS)
        self.assertEqual(report["errors"], [])
        rows = {r["pod"]: r for r in report["pods"]}
        self.assertEqual(sum(1 for r in rows.values() if r["manifest"]), 13)
        clip = rows["WitlandsClip"]
        self.assertEqual(clip["bundled_manifest"], "modules/witlands-clip/ios/PrivacyInfo.xcprivacy")
        self.assertEqual(clip["undeclared"], [])
        self.assertEqual({m["file"] for m in clip["source_matches"]["NSPrivacyAccessedAPICategoryFileTimestamp"]},
                         {"ClipFiles.swift", "WitlandsClipModule.swift"})
        self.assertEqual(report["unobserved_pods"], ["PurchasesHybridCommon"])
        text = json.dumps(report)
        for marker in (str(ROOT), "/home/", "/mnt/", ":\\\\"):
            self.assertNotIn(marker, text)


if __name__ == "__main__":
    unittest.main(verbosity=1)
