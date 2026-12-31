"""Verify Android native inputs and the billing dependency chain before a device build."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from shutil import copyfileobj
from tempfile import TemporaryFile
from urllib.request import urlopen
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import json
import re

from android_alignment import inspect_archive, require

ROOT = Path(__file__).resolve().parents[1]
NODE = ROOT / "node_modules"
ANDROID = "{http://schemas.android.com/apk/res/android}"
SOURCES = ("https://repo.maven.apache.org/maven2/", "https://dl.google.com/dl/android/maven2/")


def read(path):
    return path.read_text(encoding="utf-8")


def digest(path):
    result = sha256()
    with path.open("rb") as source:
        for part in iter(lambda: source.read(1024 * 1024), b""):
            result.update(part)
    return result.hexdigest()


def verified(cache, coordinates, expected, fetch):
    path = cache / Path(coordinates).name
    if not path.exists():
        require(fetch, f"Missing {path.name}. Populate the cache or use --fetch.")
        base = SOURCES[1] if coordinates.startswith("com/android/") else SOURCES[0]
        print(f"Fetching {path.name}")
        if coordinates.startswith("com/facebook/react/"):
            # Same Google mirror and pinned archive as android-clip-check.
            base = "https://maven-central.storage-download.googleapis.com/maven2/"
        with urlopen(base + coordinates, timeout=120) as response, TemporaryFile() as pending:
            checksum = sha256()
            for chunk in iter(lambda: response.read(1024 * 1024), b""):
                pending.write(chunk)
                require(pending.tell() <= 192 * 1024 * 1024, "Unexpected download size")
                checksum.update(chunk)
            require(checksum.hexdigest() == expected, f"Download mismatch for {path.name}")
            cache.mkdir(parents=True, exist_ok=True)
            pending.seek(0)
            with path.open("xb") as output:
                copyfileobj(pending, output)
    require(digest(path) == expected, f"Cached file mismatch for {path.name}")
    return path


def modules(cache, fetch):
    pins = json.loads(read(ROOT / "tools/android-inputs.json"))
    files = {Path(key).name: verified(cache, key, stamp, fetch) for key, stamp in pins["maven"].items()}
    previous = json.loads(read(ROOT / "tools/android-clip-deps.json"))
    for item in previous["artifacts"]:
        if item["name"] in ("fbjni", "react-android"):
            key = "/".join([item["group"].replace(".", "/"), item["name"], item["version"], item["file"]])
            files[item["file"]] = verified(cache, key, item["sha256"], fetch)
    sqlite = pins["sqlite"]
    libs = list((NODE / "expo-sqlite/local-maven-repo").rglob("*.aar"))
    require(len(libs) == 1 and libs[0].name == sqlite["file"] and digest(libs[0]) == sqlite["sha256"],
            "Expo SQLite prebuilt library changed")
    return {**files, sqlite["file"]: libs[0]}


def one(pattern, text):
    found = re.findall(pattern, text, re.MULTILINE)
    require(len(found) == 1, f"Expected one match for {pattern}")
    return found[0]


def declared(files, group, name, version, dependency=None):
    root = ET.parse(files[f"{name}-{version}.pom"]).getroot()
    def value(entry, field):
        return entry.findtext("{*}" + field)
    require(tuple(value(root, k) for k in ("groupId", "artifactId", "version")) == (group, name, version),
            f"Unexpected coordinates for {name}")
    if dependency:
        match = [e for e in root.findall("{*}dependencies/{*}dependency")
                 if (value(e, "groupId"), value(e, "artifactId")) == dependency]
        require(len(match) == 1 and value(match[0], "scope") in (None, "compile", "runtime")
                and value(match[0], "optional") != "true", f"Missing {dependency[1]} dependency")
        return value(match[0], "version")


def billing_manifest(xml, version):
    manifest = ET.fromstring(xml)
    keys = [item.get(ANDROID + "value") for item in manifest.findall("application/meta-data")
            if item.get(ANDROID + "name") == "com.google.android.play.billingclient.version"]
    require(keys == [version], "Billing version missing or different in manifest")
    require(any(p.get(ANDROID + "name") == "com.android.vending.BILLING"
                for p in manifest.findall("uses-permission")), "Missing billing permission")


def check_billing(files, merged):
    group, billing = "com.revenuecat.purchases", "com.android.billingclient"
    gradle = read(NODE / "react-native-purchases/android/build.gradle")
    hybrid = one(r"implementation ['\"]com\.revenuecat\.purchases:purchases-hybrid-common:([\d.]+)['\"]", gradle)
    rc = declared(files, group, "purchases-hybrid-common", hybrid, (group, "purchases"))
    version = declared(files, group, "purchases", rc, (billing, "billing"))
    declared(files, billing, "billing", version)
    with ZipFile(files[f"billing-{version}.aar"]) as archive:
        billing_manifest(archive.read("AndroidManifest.xml"), version)
    print(f"Declared chain: purchases-hybrid-common {hybrid} -> purchases {rc} -> billing {version}")
    if merged:
        billing_manifest(merged.read_bytes(), version)
        print("Provided merged XML retains the billing permission and version.")
    else:
        print("Checked library manifest only. Verify the merged release XML with --merged.")


def check_native(files):
    rn = NODE / "react-native"
    version = json.loads(read(rn / "package.json"))["version"]
    fbjni = one(r'^fbjni\s*=\s*"([\d.]+)"', read(rn / "gradle/libs.versions.toml"))
    hermes = one(r"^HERMES_VERSION_NAME=([\d.]+)$", read(rn / "sdks/hermes-engine/version.properties"))
    sqlite = json.loads(read(NODE / "expo-sqlite/package.json"))["version"]
    expected = [f"react-android-{version}-release.aar", f"fbjni-{fbjni}.aar",
                f"hermes-android-{hermes}-release.aar", f"expo.modules.sqlite-{sqlite}.aar"]
    shared, entries = {}, 0
    for name in expected:
        libs, _, _ = inspect_archive(files[name])
        entries += len(libs)
        print(name, len(libs), "64-bit inputs")
        for lib, checksum in libs.items():
            require(shared.setdefault(lib, checksum) == checksum, f"Conflicting libraries at {lib}")
    for abi in ("arm64-v8a", "x86_64"):
        for lib in ("reactnative", "hermesvm", "expo-sqlite", "fbjni", "jsi", "c++_shared"):
            require(f"jni/{abi}/lib{lib}.so" in shared, f"Missing {abi}/{lib}")
    print(f"16 KB ELF checks passed for {entries} input entries at {len(shared)} distinct paths.")
    for module in ("@shopify/react-native-skia", "react-native-gesture-handler", "expo-modules-core",
                   "react-native-worklets", "react-native-reanimated", "@react-native/gradle-plugin"):
        if module == "@react-native/gradle-plugin":
            source = NODE / module / "react-native-gradle-plugin/src/main/kotlin/com/facebook/react/utils/NdkConfiguratorUtils.kt"
        else:
            source, = (NODE / module / "android").glob("build.gradle*")
        require("-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON" in read(source), f"Check native build flags for {module}")
    print("Six source settings found. Check every final APK and test on a 16 KB device.")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Fetch missing pinned artifacts from Maven Central and Google Maven.")
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache/android-inputs")
    parser.add_argument("--merged", type=Path, help="Also check a decoded, merged release AndroidManifest.xml.")
    options = parser.parse_args()
    inputs = modules(options.cache, options.fetch)
    check_billing(inputs, options.merged)
    check_native(inputs)
