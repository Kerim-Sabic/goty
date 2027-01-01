"""Limited Android dependency preflight for libraries outside the native-input check.

Pins the public AARs and POMs of five Android libraries plus one POM, and inspects what
their library manifests declare. It also confirms the Gradle lines and POM edges that
bring them into the app, and reads expo-notifications' own manifest separately. This is
not a merged release manifest, and it says nothing about what runs on a phone.

Offline by default. --fetch downloads only missing pinned objects into the cache.
"""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryFile
from shutil import copyfileobj
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, build_opener
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import json
import re

ROOT = Path(__file__).resolve().parents[1]
PINS = ROOT / "tools/android-components.json"
ANDROID = "{http://schemas.android.com/apk/res/android}"
POM = "{http://maven.apache.org/POM/4.0.0}"
HOSTS = {"https://dl.google.com/dl/android/maven2/", "https://repo.maven.apache.org/maven2/"}
LIMIT = 8 * 1024 * 1024


def require(ok, message):
    if not ok:
        raise ValueError(message)


class NoRedirect(HTTPRedirectHandler):
    # Enforce the repository selection before making any follow-up request.
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Pinned Maven artifact redirected")


def open_artifact(url, timeout):
    return build_opener(NoRedirect).open(url, timeout=timeout)


def load_pins(path=PINS):
    return json.loads(path.read_text(encoding="utf-8"))


def objects(pins):
    """The exact public objects this tool may read or fetch: (file name, URL, sha256)."""
    rows = []
    for key, entry in pins["artifacts"].items():
        base, group, artifact, version = entry["source"]
        require(base in HOSTS, f"{key}: source {base} is not an allowed repository")
        require(all(re.fullmatch(r"[A-Za-z0-9_-]+(?:[.][A-Za-z0-9_-]+)*", part)
                    for part in (group, artifact, version)), f"{key}: invalid Maven coordinate")
        require(set(entry["files"]) <= {"aar", "pom"} and "pom" in entry["files"], f"{key}: only aar and pom objects")
        for kind, stamp in sorted(entry["files"].items()):
            require(re.fullmatch(r"[0-9a-f]{64}", stamp), f"{key}: malformed {kind} hash")
            name = f"{artifact}-{version}.{kind}"
            rows.append((name, f"{base}{group.replace('.', '/')}/{artifact}/{version}/{name}", stamp))
    require(len({r[0] for r in rows}) == len(rows), "Duplicate object name")
    return rows


def digest(data):
    return sha256(data).hexdigest()


def fetch_one(cache, name, url, stamp, opener=open_artifact):
    host = urlsplit(url)
    with opener(url, timeout=120) as response, TemporaryFile() as pending:
        final = urlsplit(response.geturl())
        require(final == host, f"{name}: redirected off {host.netloc}")
        checksum = sha256()
        for chunk in iter(lambda: response.read(1024 * 1024), b""):
            pending.write(chunk)
            require(pending.tell() <= LIMIT, f"{name}: unexpected size")
            checksum.update(chunk)
        require(checksum.hexdigest() == stamp, f"Download mismatch for {name}")
        cache.mkdir(parents=True, exist_ok=True)
        pending.seek(0)
        with (cache / name).open("xb") as output:
            copyfileobj(pending, output)


def verified(cache, pins, fetch=False, opener=open_artifact):
    files = {}
    for name, url, stamp in objects(pins):
        path = cache / name
        if not path.exists():
            require(fetch, f"Missing {name} in {cache}. Populate the cache or pass --fetch.")
            print(f"Fetching {url}", flush=True)
            fetch_one(cache, name, url, stamp, opener)
        data = path.read_bytes()
        require(digest(data) == stamp, f"Cached file mismatch for {name}")
        files[name] = data
    return files


def manifest_summary(xml):
    root = ET.fromstring(xml)
    attr = lambda node, key: node.get(ANDROID + key)
    sdk = root.find("uses-sdk")
    components = []
    application = root.find("application")
    for node in list(application) if application is not None else []:
        if node.tag not in ("activity", "activity-alias", "service", "receiver", "provider"):
            continue
        actions = sorted(a.get(ANDROID + "name") for a in node.iter("action"))
        components.append({"kind": node.tag, "name": attr(node, "name"), "exported": attr(node, "exported"),
                           "permission": attr(node, "permission"), "actions": actions})
    return {"package": root.get("package"), "minSdk": attr(sdk, "minSdkVersion") if sdk is not None else None,
            "permissions": sorted(attr(n, "name") for n in root.findall("uses-permission")),
            "components": sorted(components, key=lambda c: (c["kind"], c["name"]))}


def aar_summary(data):
    archive = ZipFile(BytesIO(data))
    names = archive.namelist()
    require("AndroidManifest.xml" in names, "AAR without a manifest")
    summary = manifest_summary(archive.read("AndroidManifest.xml"))
    classes = 0
    if "classes.jar" in names:
        classes = sum(n.endswith(".class") for n in ZipFile(BytesIO(archive.read("classes.jar"))).namelist())
    summary["classes"] = classes
    summary["native"] = sorted(n for n in names if n.startswith("jni/") and n.endswith(".so"))
    keep = archive.read("proguard.txt").decode("utf-8").split() if "proguard.txt" in names else []
    summary["keepsAmazon"] = "com.amazon.**" in keep
    return summary


def pom_summary(data):
    root = ET.fromstring(data)
    text = lambda node, key: (node.findtext(POM + key) or "").strip() or None
    return {"coordinates": [text(root, "groupId"), text(root, "artifactId"), text(root, "version")],
            "packaging": text(root, "packaging"),
            "licenses": sorted(text(n, "name") for n in root.iter(POM + "license")),
            "dependencies": sorted([text(d, "groupId"), text(d, "artifactId"), text(d, "version"), text(d, "scope") or "compile"]
                                   for d in root.iter(POM + "dependency"))}


def inspect_artifacts(files, pins):
    found = {}
    for key, entry in pins["artifacts"].items():
        _, group, artifact, version = entry["source"]
        pom = pom_summary(files[f"{artifact}-{version}.pom"])
        require(pom["coordinates"] == [group, artifact, version], f"{key}: POM coordinates {pom['coordinates']}")
        found[key] = {"pom": pom}
        if "aar" in entry["files"]:
            found[key]["manifest"] = aar_summary(files[f"{artifact}-{version}.aar"])
        require(found[key] == entry["expected"], f"{key}: inspection drifted from the pin:\n"
                + json.dumps({"found": found[key], "pinned": entry["expected"]}, indent=1))
    return found


def check_edges(found, pins):
    """Each declared path must exist in the pinned POMs, with the pinned scope."""
    index = {tuple(e["source"][1:]): key for key, e in pins["artifacts"].items()}
    for frm, to, scope in pins["pomEdges"]:
        deps = found[frm]["pom"]["dependencies"]
        target = pins["artifacts"][to]["source"][1:]
        require([*target, scope] in deps, f"POM edge {frm} -> {to} ({scope}) is missing")
    for key, entry in found.items():
        for group, artifact, version, scope in entry["pom"]["dependencies"]:
            other = index.get((group, artifact, version))
            if other:
                require([key, other, scope] in pins["pomEdges"], f"Unpinned POM edge {key} -> {other}")


def check_lock(lock, pins):
    packages = lock["packages"]
    for name, spec in pins["npm"].items():
        entry = packages.get("node_modules/" + name)
        require(entry and entry["version"] == spec["version"], f"{name} is not locked at {spec['version']}")
        if spec.get("via"):
            via = packages["node_modules/" + spec["via"]]
            require(name in via.get("dependencies", {}), f"{name} no longer comes through {spec['via']}")
        else:
            require(packages[""]["dependencies"].get(name) == spec["version"], f"{name} is not a direct exact dependency")


def check_gradle(node, pins):
    rows = []
    for line in pins["gradle"]:
        package = json.loads((node / line["package"] / "package.json").read_text(encoding="utf-8"))
        require(package["version"] == pins["npm"][line["package"]]["version"], f"{line['package']} installed version differs")
        lines = (node / line["package"] / "android/build.gradle").read_text(encoding="utf-8").splitlines()
        hits = [i + 1 for i, text in enumerate(lines) if text.strip() == line["declaration"]]
        require(hits == [line["line"]], f"{line['package']}: expected `{line['declaration']}` once at line {line['line']}, found {hits}")
        rows.append({**line})
    return rows


def check_own_manifest(node, pins):
    own = pins["expoNotificationsManifest"]
    path = node / "expo-notifications/android/src/main/AndroidManifest.xml"
    data = path.read_bytes()
    require(digest(data) == own["sha256"], "expo-notifications manifest changed")
    summary = manifest_summary(data)
    require(summary == own["expected"], "expo-notifications manifest inspection drifted:\n" + json.dumps(summary, indent=1))
    return summary


def run(cache, node, fetch=False, pins=None, lock=None):
    pins = pins or load_pins()
    files = verified(cache, pins, fetch)
    found = inspect_artifacts(files, pins)
    check_edges(found, pins)
    check_lock(lock or json.loads((ROOT / "package-lock.json").read_text(encoding="utf-8")), pins)
    gradle = check_gradle(node, pins) if node else None
    own = check_own_manifest(node, pins) if node else None
    added = sorted({p for f in found.values() for p in f.get("manifest", {}).get("permissions", [])})
    exported = [dict(library=k, **c) for k, f in found.items() for c in f.get("manifest", {}).get("components", [])
                if c["exported"] == "true"]
    return {"check": "Limited dependency preflight: pinned library manifests and POM edges only",
            "objects": len(files), "gradle": gradle, "pomEdges": pins["pomEdges"],
            "libraryPermissions": added, "exportedComponents": exported,
            "expoNotifications": own,
            "notCovered": pins["notCovered"]}


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache/android-components")
    parser.add_argument("--node", type=Path, default=ROOT / "node_modules",
                        help="Installed packages for the Gradle and expo-notifications checks")
    parser.add_argument("--no-node", action="store_true", help="Skip the installed-package checks")
    parser.add_argument("--fetch", action="store_true", help="Download missing pinned public objects only")
    parser.add_argument("--json", type=Path, help="Also write the report here (a new file)")
    args = parser.parse_args()
    try:
        report = run(args.cache.resolve(), None if args.no_node else args.node.resolve(), args.fetch)
    except (ValueError, OSError) as error:
        raise SystemExit(f"FAIL {error}")
    text = json.dumps(report, indent=1)
    print(text)
    if args.json:
        with args.json.open("x", encoding="utf-8") as output:
            output.write(text + "\n")
