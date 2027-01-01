"""Checks for tools/android-components.py.

Synthetic fixtures and the lockfile run from Git alone. The real pinned objects are checked when a
cache holds them (ANDROID_COMPONENTS_CACHE, default .cache/android-components), and the Gradle lines
when node_modules is installed. Nothing here touches the network.
"""
from copy import deepcopy
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json
import os
import runpy
import subprocess
import sys
import tempfile
import unittest
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
tool = runpy.run_path(str(ROOT / "tools/android-components.py"))
PINS = tool["load_pins"]()
LOCK = json.loads((ROOT / "package-lock.json").read_text(encoding="utf-8"))
CACHE = Path(os.environ.get("ANDROID_COMPONENTS_CACHE", ROOT / ".cache/android-components"))
NODE = ROOT / "node_modules"
BRIEF = {"fcm": ["https://dl.google.com/dl/android/maven2/", "com.google.firebase", "firebase-messaging", "25.0.1"],
         "referrer": ["https://dl.google.com/dl/android/maven2/", "com.android.installreferrer", "installreferrer", "2.2"],
         "badge": ["https://repo.maven.apache.org/maven2/", "me.leolin", "ShortcutBadger", "1.1.22"],
         "store": ["https://repo.maven.apache.org/maven2/", "com.revenuecat.purchases", "purchases-hybrid-common-store-amazon", "22.4.0"],
         "storePay": ["https://repo.maven.apache.org/maven2/", "com.revenuecat.purchases", "purchases-store-amazon", "11.11.1"],
         "amazon": ["https://repo.maven.apache.org/maven2/", "com.amazon.device", "amazon-appstore-sdk", "3.0.5"]}
MANIFEST = """<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="fixture.lib">
 <uses-sdk android:minSdkVersion="23"/>
 <uses-permission android:name="android.permission.WAKE_LOCK"/>
 <application>{extra}
  <receiver android:name="fixture.Receiver" android:exported="true" android:permission="fixture.SEND">
   <intent-filter><action android:name="fixture.RECEIVE"/></intent-filter></receiver>
 </application>
</manifest>"""
POM = """<project xmlns="http://maven.apache.org/POM/4.0.0"><groupId>{g}</groupId><artifactId>{a}</artifactId>
<version>{v}</version><packaging>aar</packaging><licenses><license><name>Fixture</name></license></licenses>
<dependencies>{deps}</dependencies></project>"""


def dep(g, a, v, scope):
    return f"<dependency><groupId>{g}</groupId><artifactId>{a}</artifactId><version>{v}</version><scope>{scope}</scope></dependency>"


def aar(manifest, keep=""):
    jar = BytesIO()
    with ZipFile(jar, "w") as z:
        z.writestr("fixture/A.class", b"\xca\xfe\xba\xbe")
    out = BytesIO()
    with ZipFile(out, "w") as z:
        z.writestr("AndroidManifest.xml", manifest)
        z.writestr("classes.jar", jar.getvalue())
        z.writestr("proguard.txt", keep)
    return out.getvalue()


def fixture(folder, manifest_extra="", second_deps=None):
    """Two artifacts: 'one' (AAR) depends on 'two' (POM only) at runtime."""
    files = {"one-1.0.aar": aar(MANIFEST.format(extra=manifest_extra)),
             "one-1.0.pom": POM.format(g="fixture.group", a="one", v="1.0",
                                       deps=dep("fixture.group", "two", "2.0", "runtime")).encode(),
             "two-2.0.pom": POM.format(g="fixture.group", a="two", v="2.0", deps=second_deps or "").encode()}
    for name, data in files.items():
        (folder / name).write_bytes(data)
    pins = {"artifacts": {
        "one": {"source": ["https://repo.maven.apache.org/maven2/", "fixture.group", "one", "1.0"],
                "files": {"aar": sha256(files["one-1.0.aar"]).hexdigest(), "pom": sha256(files["one-1.0.pom"]).hexdigest()}},
        "two": {"source": ["https://repo.maven.apache.org/maven2/", "fixture.group", "two", "2.0"],
                "files": {"pom": sha256(files["two-2.0.pom"]).hexdigest()}}},
        "pomEdges": [["one", "two", "runtime"]]}
    for key, entry in pins["artifacts"].items():
        _, _, artifact, version = entry["source"]
        expected = {"pom": tool["pom_summary"](files[f"{artifact}-{version}.pom"])}
        if "aar" in entry["files"]:
            expected["manifest"] = tool["aar_summary"](files[f"{artifact}-{version}.aar"])
        entry["expected"] = expected
    return pins, files


def inspect(folder, pins):
    found = tool["inspect_artifacts"](tool["verified"](folder, pins), pins)
    tool["check_edges"](found, pins)
    return found


class Response:
    def __init__(self, data, url):
        self.body, self.url = BytesIO(data), url

    def geturl(self):
        return self.url

    def read(self, size=-1):
        return self.body.read(size)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False


class Pins(unittest.TestCase):
    def test_exactly_the_eleven_public_objects(self):
        self.assertEqual({k: v["source"] for k, v in PINS["artifacts"].items()}, BRIEF)
        rows = tool["objects"](PINS)
        self.assertEqual(len(rows), 11)
        self.assertFalse([name for name, _, _ in rows if name.endswith(".jar")])
        self.assertEqual({"amazon-appstore-sdk-3.0.5.pom"}, {n for n, _, _ in rows if n.startswith("amazon")})
        for name, url, _ in rows:
            self.assertTrue(url.endswith("/" + name))
            self.assertTrue(any(url.startswith(h) for h in tool["HOSTS"]), url)

    def test_reject_redirects_before_retry(self):
        with self.assertRaisesRegex(ValueError, "redirected"):
            tool["NoRedirect"]().redirect_request(None, None, 302, "", {}, "https://example.invalid")

    def test_source_parts_are_coordinates(self):
        for index, value in [(1, "other..path"), (2, "libs/file"), (3, "1.0?source")]:
            pins = deepcopy(PINS)
            pins["artifacts"]["fcm"]["source"][index] = value
            with self.assertRaisesRegex(ValueError, "invalid Maven coordinate"):
                tool["objects"](pins)

    def test_paths_and_edges_are_declared(self):
        self.assertEqual(sorted(g["brings"] for g in PINS["gradle"]), ["badge", "fcm", "referrer", "store"])
        self.assertEqual(PINS["pomEdges"], [["store", "storePay", "compile"], ["storePay", "amazon", "runtime"]])
        keys = set(PINS["artifacts"])
        self.assertTrue(all(a in keys and b in keys for a, b, _ in PINS["pomEdges"]))

    def test_source_rows_may_not_leave_the_two_repositories(self):
        pins = deepcopy(PINS)
        pins["artifacts"]["fcm"]["source"][0] = "https://example.invalid/maven2/"
        with self.assertRaisesRegex(ValueError, "allowed repository"):
            tool["objects"](pins)
        pins = deepcopy(PINS)
        pins["artifacts"]["amazon"]["files"]["jar"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "only aar and pom"):
            tool["objects"](pins)


class Lock(unittest.TestCase):
    def test_current_lock(self):
        tool["check_lock"](LOCK, PINS)

    def test_lock_drift(self):
        cases = [("node_modules/expo-notifications", "version", "58.2.0", "not locked"),
                 ("node_modules/react-native-purchases", "version", "11.1.1", "not locked")]
        for path, field, value, message in cases:
            lock = deepcopy(LOCK)
            lock["packages"][path][field] = value
            with self.assertRaisesRegex(ValueError, message):
                tool["check_lock"](lock, PINS)
        lock = deepcopy(LOCK)
        del lock["packages"]["node_modules/expo-notifications"]["dependencies"]["expo-application"]
        with self.assertRaisesRegex(ValueError, "no longer comes through"):
            tool["check_lock"](lock, PINS)
        lock = deepcopy(LOCK)
        lock["packages"][""]["dependencies"]["react-native-purchases"] = "^12.5.2"
        with self.assertRaisesRegex(ValueError, "direct exact"):
            tool["check_lock"](lock, PINS)


class Fixtures(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.dir = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def test_fixture_passes(self):
        pins, _ = fixture(self.dir)
        found = inspect(self.dir, pins)
        self.assertEqual(found["one"]["manifest"]["components"][0]["exported"], "true")

    def test_changed_bytes(self):
        pins, files = fixture(self.dir)
        (self.dir / "one-1.0.pom").write_bytes(files["one-1.0.pom"] + b" ")
        with self.assertRaisesRegex(ValueError, "Cached file mismatch"):
            inspect(self.dir, pins)

    def test_missing_offline(self):
        pins, _ = fixture(self.dir)
        (self.dir / "two-2.0.pom").unlink()
        with self.assertRaisesRegex(ValueError, "pass --fetch"):
            inspect(self.dir, pins)

    def _drift(self, **change):
        pins, _ = fixture(self.dir)
        other = self.dir / "other"
        other.mkdir()
        changed, _ = fixture(other, **change)
        for entry, new in zip(pins["artifacts"].values(), changed["artifacts"].values()):
            entry["files"] = new["files"]  # hashes follow the new bytes; the inspection pin does not
        with self.assertRaises(ValueError) as caught:
            inspect(other, pins)
        return str(caught.exception)

    def test_new_permission(self):
        extra = '</application><uses-permission android:name="android.permission.CAMERA"/><application>'
        self.assertIn("drifted", self._drift(manifest_extra=extra))

    def test_new_exported_component(self):
        extra = '<service android:name="fixture.Open" android:exported="true"/>'
        self.assertIn("drifted", self._drift(manifest_extra=extra))

    def test_new_pom_dependency(self):
        self.assertIn("drifted", self._drift(second_deps=dep("fixture.group", "three", "3.0", "compile")))

    def test_edge_scope_and_unpinned_edge(self):
        pins, _ = fixture(self.dir)
        pins["pomEdges"] = [["one", "two", "compile"]]
        with self.assertRaisesRegex(ValueError, "is missing"):
            inspect(self.dir, pins)
        pins["pomEdges"] = []
        with self.assertRaisesRegex(ValueError, "Unpinned POM edge"):
            inspect(self.dir, pins)

    def test_wrong_coordinates(self):
        pins, _ = fixture(self.dir)
        pins["artifacts"]["two"]["source"][1] = "fixture.elsewhere"
        with self.assertRaisesRegex(ValueError, "POM coordinates"):
            tool["inspect_artifacts"](tool["verified"](self.dir, pins), pins)

    def test_fetch_only_pinned_bytes_from_the_same_host(self):
        pins, files = fixture(self.dir)
        cache = self.dir / "cache"
        asked = []

        def good(url, timeout):
            asked.append(url)
            return Response(files[url.rsplit("/", 1)[1]], url)
        tool["verified"](cache, pins, fetch=True, opener=good)
        self.assertEqual(sorted(asked), sorted(url for _, url, _ in tool["objects"](pins)))
        self.assertEqual(sorted(p.name for p in cache.iterdir()), sorted(files))
        for name, opener, message in [
                ("bad", lambda url, timeout: Response(b"tampered", url), "Download mismatch"),
                ("moved", lambda url, timeout: Response(files[url.rsplit("/", 1)[1]], "https://example.invalid/x"), "redirected"),
                ("big", lambda url, timeout: Response(b"0" * (tool["LIMIT"] + 1), url), "unexpected size")]:
            target = self.dir / name
            with self.assertRaisesRegex(ValueError, message):
                tool["verified"](target, pins, fetch=True, opener=opener)
            self.assertFalse(target.exists() and any(target.iterdir()), name)

    def test_gradle_and_own_manifest(self):
        node = self.dir / "node"
        pins = deepcopy(PINS)
        for row in pins["gradle"]:
            folder = node / row["package"]
            (folder / "android").mkdir(parents=True, exist_ok=True)
            (folder / "package.json").write_text(json.dumps({"version": pins["npm"][row["package"]]["version"]}))
            gradle = folder / "android/build.gradle"
            lines = gradle.read_text().splitlines() if gradle.exists() else []
            lines += [""] * (row["line"] - 1 - len(lines)) + ["  " + row["declaration"]]
            gradle.write_text("\n".join(lines) + "\n")
        tool["check_gradle"](node, pins)
        moved = deepcopy(pins)
        moved["gradle"][0]["line"] += 1
        with self.assertRaisesRegex(ValueError, "found \\[43\\]"):
            tool["check_gradle"](node, moved)
        (node / "react-native-purchases/package.json").write_text(json.dumps({"version": "11.1.1"}))
        with self.assertRaisesRegex(ValueError, "installed version differs"):
            tool["check_gradle"](node, pins)
        own = node / "expo-notifications/android/src/main"
        own.mkdir(parents=True)
        (own / "AndroidManifest.xml").write_text("<manifest/>")
        with self.assertRaisesRegex(ValueError, "manifest changed"):
            tool["check_own_manifest"](node, pins)


@unittest.skipUnless(all((CACHE / n).is_file() for n, _, _ in tool["objects"](PINS)), f"pinned objects not in {CACHE}")
class RealObjects(unittest.TestCase):
    def test_pins_and_findings(self):
        report = tool["run"](CACHE, NODE if NODE.is_dir() else None)
        self.assertEqual(report["objects"], 11)
        exported = {(c["library"], c["name"], c["permission"]) for c in report["exportedComponents"]}
        self.assertEqual(exported, {
            ("fcm", "com.google.firebase.iid.FirebaseInstanceIdReceiver", "com.google.android.c2dm.permission.SEND"),
            ("storePay", "com.amazon.device.iap.ResponseReceiver", "com.amazon.inapp.purchasing.Permission.NOTIFY")})
        for permission in ["com.google.android.c2dm.permission.RECEIVE", "android.permission.WAKE_LOCK",
                           "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
                           "android.permission.READ_APP_BADGE"]:
            self.assertIn(permission, report["libraryPermissions"])
        manifests = {k: v["expected"].get("manifest") for k, v in PINS["artifacts"].items()}
        self.assertEqual(manifests["store"]["classes"], 0)
        self.assertTrue(manifests["storePay"]["keepsAmazon"])
        self.assertEqual([m["native"] for m in manifests.values() if m], [[]] * 5)

    @unittest.skipUnless(NODE.is_dir(), "node_modules not installed")
    def test_installed_paths(self):
        rows = tool["check_gradle"](NODE, PINS)
        self.assertEqual(len(rows), 4)
        own = tool["check_own_manifest"](NODE, PINS)
        self.assertIn("android.permission.POST_NOTIFICATIONS", own["permissions"])


A = "{http://schemas.android.com/apk/res/android}"
ET.register_namespace("android", A[1:-1])
LABEL = "SYNTHETIC TEST FIXTURE built from the pins by tests/android-components.py. Not release evidence."


def synthetic_merged(mutate=None, pins=PINS):
    """A labelled stand-in for a decoded merged manifest: every pinned declaration plus app-owned extras."""
    root = ET.Element("manifest", {"package": "game.witlands.app"})
    application = None
    permissions = {"android.permission.INTERNET", tool["BILLING"]}
    for source in tool["pinned_sources"](pins).values():
        permissions.update(source["permissions"])
    for name in sorted(permissions):
        ET.SubElement(root, "uses-permission", {A + "name": name})
    application = ET.SubElement(root, "application", {A + "name": ".MainApplication"})
    ET.SubElement(application, "meta-data", {A + "name": "com.google.android.play.billingclient.version", A + "value": "9.2.1"})
    activity = ET.SubElement(application, "activity", {A + "name": ".MainActivity", A + "exported": "true"})
    ET.SubElement(ET.SubElement(activity, "intent-filter"), "action", {A + "name": "android.intent.action.MAIN"})
    for source in tool["pinned_sources"](pins).values():
        for c in source["components"]:
            attributes = {A + "name": c["name"]}
            for key in ("exported", "permission"):
                if c[key] is not None:
                    attributes[A + key] = c[key]
            node = ET.SubElement(application, c["kind"], attributes)
            if c["actions"]:
                intent = ET.SubElement(node, "intent-filter")
                for action in c["actions"]:
                    ET.SubElement(intent, "action", {A + "name": action})
    if mutate:
        mutate(root, application)
    return ("<?xml version='1.0' encoding='utf-8'?>\n<!-- " + LABEL + " -->\n" + ET.tostring(root, encoding="unicode")).encode()


def component(application, name):
    return next(n for n in application if n.get(A + "name") == name)


FCM_RECEIVER = "com.google.firebase.iid.FirebaseInstanceIdReceiver"
AMAZON_RECEIVER = "com.amazon.device.iap.ResponseReceiver"
EXPO_SERVICE = "expo.modules.notifications.service.ExpoFirebaseMessagingService"
EXPO_RECEIVER = "expo.modules.notifications.service.NotificationsService"


class Merged(unittest.TestCase):
    compare = staticmethod(tool["compare_merged"])

    def result(self, mutate=None):
        return self.compare(synthetic_merged(mutate), PINS)

    def test_fixture_is_labelled_and_complete(self):
        data = synthetic_merged()
        self.assertIn(LABEL.encode(), data)
        report = self.compare(data, PINS)
        self.assertEqual(report["failures"], [])
        self.assertEqual(report["review"], ["unattributed activity game.witlands.app.MainActivity: exported, guard none"])
        for source in report["sources"].values():
            self.assertEqual(source["permissions"]["absent"], [])
            self.assertTrue(all(row["status"] == "observed" for row in source["components"]))
        self.assertEqual(sorted(report["sources"]), ["badge", "expoNotifications", "fcm", "referrer", "store", "storePay"])
        self.assertEqual(report["sources"]["store"], {"permissions": {"observed": [], "absent": []}, "components": []})
        self.assertEqual(report["unattributed"]["permissions"], sorted([tool["BILLING"], "android.permission.INTERNET"]))
        self.assertEqual(report["billing"]["version"], "9.2.1")
        self.assertIn("android.permission.POST_NOTIFICATIONS", report["sharedPermissions"])
        self.assertEqual(report["file"]["sha256"], sha256(data).hexdigest())

    def assert_failure(self, mutate, text):
        failures = self.result(mutate)["failures"]
        self.assertTrue(any(text in f for f in failures), failures)

    def test_lost_or_changed_guard(self):
        self.assert_failure(lambda r, a: component(a, FCM_RECEIVER).attrib.pop(A + "permission"), "without its guard")
        self.assert_failure(lambda r, a: component(a, AMAZON_RECEIVER).set(A + "permission", "fixture.OTHER"),
                            "without its guard com.amazon.inapp.purchasing.Permission.NOTIFY")

    def test_private_component_exported(self):
        self.assert_failure(lambda r, a: component(a, EXPO_SERVICE).set(A + "exported", "true"), "pinned as private")
        self.assert_failure(lambda r, a: component(a, "com.google.firebase.components.ComponentDiscoveryService")
                            .set(A + "exported", "true"), "pinned as private (guard none)")

    def test_intent_filter_without_explicit_export(self):
        self.assert_failure(lambda r, a: component(a, EXPO_RECEIVER).attrib.pop(A + "exported"), "without an explicit")

    def test_kind_and_duplicate(self):
        self.assert_failure(lambda r, a: setattr(component(a, EXPO_SERVICE), "tag", "receiver"), "merged as receiver")
        self.assert_failure(lambda r, a: a.append(deepcopy(component(a, FCM_RECEIVER))), "declared more than once")

    def test_removed_library_is_reported_absent_not_failed(self):
        def drop_fcm(root, application):
            names = {c["name"] for c in tool["pinned_sources"](PINS)["fcm"]["components"]}
            for node in [n for n in application if n.get(A + "name") in names]:
                application.remove(node)
            for node in [n for n in root.findall("uses-permission") if n.get(A + "name") in
                         {"android.permission.WAKE_LOCK", "com.google.android.c2dm.permission.RECEIVE"}]:
                root.remove(node)
        report = self.result(drop_fcm)
        self.assertEqual(report["failures"], [])
        fcm = report["sources"]["fcm"]
        self.assertEqual({r["status"] for r in fcm["components"]}, {"absent"})
        self.assertEqual(fcm["permissions"]["absent"], ["android.permission.WAKE_LOCK", "com.google.android.c2dm.permission.RECEIVE"])
        self.assertIn("android.permission.POST_NOTIFICATIONS", fcm["permissions"]["observed"])

    def test_review_items(self):
        review = self.result(lambda r, a: component(a, AMAZON_RECEIVER).set(A + "exported", "false"))["review"]
        self.assertTrue(any("no longer exported" in x for x in review), review)

        def extra_action(root, application):
            ET.SubElement(component(application, FCM_RECEIVER).find("intent-filter"), "action", {A + "name": "fixture.EXTRA"})
        review = self.result(extra_action)["review"]
        self.assertTrue(any("actions not in the pin ['fixture.EXTRA']" in x for x in review), review)

        def unknown(root, application):
            ET.SubElement(application, "receiver", {A + "name": "fixture.Open", A + "exported": "true"})
            node = ET.SubElement(application, "service", {A + "name": "fixture.Unclear"})
            ET.SubElement(ET.SubElement(node, "intent-filter"), "action", {A + "name": "fixture.GO"})
        report = self.result(unknown)
        self.assertEqual(report["failures"], [])
        self.assertTrue(any("fixture.Open: exported, guard none" in x for x in report["review"]))
        self.assertTrue(any("fixture.Unclear: intent filter without" in x for x in report["review"]))
        self.assertIn("fixture.Open", [c["name"] for c in report["unattributed"]["components"]])

    def test_relative_names_resolve_against_the_merged_package(self):
        self.assertEqual(tool["qualify"](".MainActivity", "game.witlands.app"), "game.witlands.app.MainActivity")
        self.assertEqual(tool["qualify"]("Main", "game.witlands.app"), "game.witlands.app.Main")
        self.assertEqual(tool["qualify"](FCM_RECEIVER, "game.witlands.app"), FCM_RECEIVER)

    def test_filter_without_actions_and_unresolved_export(self):
        def mutate(root, app):
            node = component(app, FCM_RECEIVER)
            node.attrib.pop(A + "exported")
            node.find("intent-filter").clear()
        self.assert_failure(mutate, "intent filter without an explicit")
        self.assert_failure(lambda r, a: component(a, EXPO_SERVICE).set(A + "exported", "@bool/show"),
                            "unresolved android:exported")

    def test_missing_names_are_reported(self):
        for mutate, reason in [
            (lambda r, a: r.attrib.pop("package"), "missing package"),
            (lambda r, a: ET.SubElement(r, "uses-permission"), "uses-permission missing android:name"),
            (lambda r, a: ET.SubElement(a, "service"), "service missing android:name"),
            (lambda r, a: a.find(".//action").attrib.pop(A + "name"), "action missing android:name"),
        ]:
            with self.subTest(reason=reason), self.assertRaisesRegex(ValueError, reason):
                self.result(mutate)

    def test_rejected_inputs(self):
        for data, text in [(b"\x03\x00\x08\x00" + b"\x00" * 32, "Binary"), (b"PK\x03\x04", "not XML text"),
                           (b"<manifest><application>", "well-formed"), (b"<resources/>", "<manifest>"),
                           (b"<manifest><application/><application/></manifest>", "2 <application>")]:
            with self.assertRaisesRegex(ValueError, text):
                self.compare(data, PINS)

    def test_namespace(self):
        with tempfile.TemporaryDirectory() as temp:
            gradle = Path(temp) / "expo-notifications/android/build.gradle"
            gradle.parent.mkdir(parents=True)
            gradle.write_text('android {\n  namespace "expo.modules.notifications"\n}\n')
            tool["check_namespace"](Path(temp))
            gradle.write_text('android {\n  namespace "expo.modules.other"\n}\n')
            with self.assertRaisesRegex(ValueError, "namespace"):
                tool["check_namespace"](Path(temp))
        if NODE.is_dir():
            tool["check_namespace"](NODE)


@unittest.skipUnless(all((CACHE / n).is_file() for n, _, _ in tool["objects"](PINS)), f"pinned objects not in {CACHE}")
class MergedCli(unittest.TestCase):
    def run_cli(self, data):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "merged.xml"
            path.write_bytes(data)
            return subprocess.run([sys.executable, "-B", str(ROOT / "tools/android-components.py"), "--cache", str(CACHE),
                                   "--no-node", "--merged", str(path)], capture_output=True, text=True, timeout=60)

    def test_exit_status(self):
        good = self.run_cli(synthetic_merged())
        self.assertEqual(good.returncode, 0, good.stderr)
        self.assertIn("REVIEW unattributed activity game.witlands.app.MainActivity", good.stdout)
        bad = self.run_cli(synthetic_merged(lambda r, a: component(a, FCM_RECEIVER).attrib.pop(A + "permission")))
        self.assertEqual(bad.returncode, 1)
        self.assertIn("FAIL merged manifest", bad.stderr)
        self.assertIn('"merged"', bad.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=1)
