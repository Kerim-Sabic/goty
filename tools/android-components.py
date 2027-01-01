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


# ---- Optional comparison with a decoded, merged release manifest (--merged) ----
# expo-notifications' own manifest uses relative names; Gradle resolves them against this namespace.
NAMESPACES = {"expoNotifications": "expo.modules.notifications"}
COMPONENTS = ("activity", "activity-alias", "service", "receiver", "provider")
BILLING = "com.android.vending.BILLING"


def check_namespace(node):
    gradle = (node / "expo-notifications/android/build.gradle").read_text(encoding="utf-8")
    found = re.findall(r'^\s*namespace\s+["\']([\w.]+)["\']\s*$', gradle, re.M)
    require(found == [NAMESPACES["expoNotifications"]], f"expo-notifications namespace is {found}")


def qualify(name, package):
    if name and package and (name.startswith(".") or "." not in name):
        return package + ("" if name.startswith(".") else ".") + name
    return name


def merged_declarations(data):
    """Permissions and components of a decoded merged AndroidManifest.xml (text XML only)."""
    require(data[:4] != b"\x03\x00\x08\x00", "Binary AndroidManifest.xml. Decode it first (for example "
            "bundletool dump manifest or apktool) and pass the XML text.")
    text = data.decode("utf-8-sig").lstrip()
    require(text.startswith("<"), "Merged manifest is not XML text")
    try:
        root = ET.fromstring(text)
    except ET.ParseError as error:
        raise ValueError(f"Merged manifest is not well-formed XML: {error}")
    require(root.tag == "manifest", "Merged file has no <manifest> root")
    applications = root.findall("application")
    require(len(applications) == 1, f"Merged manifest has {len(applications)} <application> elements")
    package = root.get("package")
    require(package and package.strip(), "Merged manifest missing package")

    def declared_name(node):
        value = node.get(ANDROID + "name")
        require(value and value.strip(), f"Merged {node.tag} missing android:name")
        return value

    permissions = sorted({declared_name(n) for tag in ("uses-permission", "uses-permission-sdk-23")
                          for n in root.findall(tag)})
    components, duplicates = {}, []
    for node in applications[0]:
        if node.tag not in COMPONENTS:
            continue
        name = qualify(declared_name(node), package)
        if name in components:
            duplicates.append(name)
        components[name] = {"kind": node.tag, "exported": node.get(ANDROID + "exported"),
                            "permission": node.get(ANDROID + "permission"), "enabled": node.get(ANDROID + "enabled"),
                            "filtered": node.find("intent-filter") is not None,
                            "actions": sorted(declared_name(a) for a in node.findall("intent-filter/action"))}
    meta = {n.get(ANDROID + "name"): n.get(ANDROID + "value") for n in applications[0].findall("meta-data")}
    return {"package": package, "permissions": permissions, "components": components, "duplicates": duplicates,
            "billingVersion": meta.get("com.google.android.play.billingclient.version")}


def pinned_sources(pins):
    """Declarations attributable to each pinned library, with fully qualified component names."""
    sources = {}
    for key, entry in pins["artifacts"].items():
        manifest = entry["expected"].get("manifest")
        if manifest:
            sources[key] = {"permissions": manifest["permissions"],
                            "components": [{**c, "name": qualify(c["name"], manifest["package"])} for c in manifest["components"]]}
    own = pins["expoNotificationsManifest"]["expected"]
    sources["expoNotifications"] = {"permissions": own["permissions"], "components": [
        {**c, "name": qualify(c["name"], NAMESPACES["expoNotifications"])} for c in own["components"]]}
    return sources


def compare_merged(data, pins):
    merged = merged_declarations(data)
    failures, review = [], []
    for name in merged["duplicates"]:
        failures.append(f"{name}: declared more than once")
    sources, claimed_permissions, claimed_components = {}, set(), set()
    for source, declared in pinned_sources(pins).items():
        present = [p for p in declared["permissions"] if p in merged["permissions"]]
        rows = []
        for pinned in declared["components"]:
            name = pinned["name"]
            claimed_components.add(name)
            found = merged["components"].get(name)
            row = {"name": name, "kind": pinned["kind"], "status": "observed" if found else "absent",
                   "pinned": {k: pinned[k] for k in ("exported", "permission", "actions")}}
            if found:
                row["merged"] = {k: found[k] for k in ("exported", "permission", "enabled", "filtered", "actions")}
                label = f"{source} {name}"
                if found["kind"] != pinned["kind"]:
                    failures.append(f"{label}: merged as {found['kind']}, pinned as {pinned['kind']}")
                if found["exported"] not in ("true", "false", None):
                    failures.append(f"{label}: unresolved android:exported {found['exported']}")
                if found["exported"] is None and found["filtered"]:
                    failures.append(f"{label}: intent filter without an explicit android:exported")
                if pinned["exported"] == "true" and pinned["permission"]:
                    if found["exported"] == "true" and found["permission"] != pinned["permission"]:
                        failures.append(f"{label}: exported without its guard {pinned['permission']} "
                                        f"(merged permission {found['permission']})")
                    elif found["exported"] != "true":
                        review.append(f"{label}: no longer exported; its pinned guard was {pinned['permission']}")
                if pinned["exported"] != "true" and found["exported"] == "true":
                    failures.append(f"{label}: exported in the merged manifest, pinned as private "
                                    f"(guard {found['permission'] or 'none'})")
                missing = sorted(set(pinned["actions"]) - set(found["actions"]))
                extra = sorted(set(found["actions"]) - set(pinned["actions"]))
                if missing:
                    review.append(f"{label}: pinned actions absent {missing}")
                if extra:
                    review.append(f"{label}: actions not in the pin {extra}")
                if found["enabled"] == "false":
                    review.append(f"{label}: disabled in the merged manifest")
            rows.append(row)
        claimed_permissions.update(declared["permissions"])
        sources[source] = {"permissions": {"observed": present,
                                           "absent": [p for p in declared["permissions"] if p not in present]},
                           "components": rows}
    shared = sorted(p for p in claimed_permissions
                    if sum(p in d["permissions"] for d in pinned_sources(pins).values()) > 1)
    unattributed_permissions = [p for p in merged["permissions"] if p not in claimed_permissions]
    unattributed = []
    for name, found in sorted(merged["components"].items()):
        if name in claimed_components:
            continue
        unattributed.append({"name": name, **found})
        if found["exported"] == "true":
            review.append(f"unattributed {found['kind']} {name}: exported, guard {found['permission'] or 'none'}")
        elif found["exported"] is None and found["filtered"]:
            review.append(f"unattributed {found['kind']} {name}: intent filter without an explicit android:exported")
    billing = {"permission": BILLING in merged["permissions"], "version": merged["billingVersion"],
               "check": "python3 -B tools/android-inputs.py --merged <same XML> verifies the pinned billing chain"}
    return {"scope": "Only declarations attributable to the pinned libraries are judged. Everything else is listed "
                     "for review and is not assumed to match any pin.",
            "file": {"sha256": digest(data), "bytes": len(data), "package": merged["package"]},
            "sources": sources, "sharedPermissions": shared,
            "unattributed": {"permissions": unattributed_permissions, "components": unattributed},
            "billing": billing, "failures": failures, "review": review}


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache/android-components")
    parser.add_argument("--node", type=Path, default=ROOT / "node_modules",
                        help="Installed packages for the Gradle and expo-notifications checks")
    parser.add_argument("--no-node", action="store_true", help="Skip the installed-package checks")
    parser.add_argument("--fetch", action="store_true", help="Download missing pinned public objects only")
    parser.add_argument("--json", type=Path, help="Also write the report here (a new file)")
    parser.add_argument("--merged", type=Path,
                        help="Also compare a decoded, merged release AndroidManifest.xml from an APK or AAB (offline)")
    args = parser.parse_args()
    try:
        node = None if args.no_node else args.node.resolve()
        report = run(args.cache.resolve(), node, args.fetch)
        if node:
            check_namespace(node)
        if args.merged:
            report["merged"] = compare_merged(args.merged.read_bytes(), load_pins())
    except (ValueError, OSError) as error:
        raise SystemExit(f"FAIL {error}")
    text = json.dumps(report, indent=1)
    print(text)
    if args.json:
        with args.json.open("x", encoding="utf-8") as output:
            output.write(text + "\n")
    if args.merged:
        merged = report["merged"]
        for item in merged["review"]:
            print("REVIEW", item)
        if merged["failures"]:
            raise SystemExit("FAIL merged manifest:\n" + "\n".join(merged["failures"]))
        print("Merged manifest: no failures among pinned declarations. Review items above are not judged.")
