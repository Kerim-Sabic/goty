"""Trace the iOS purchases dependency chain to pinned upstream privacy files.

    python3 -B tools/purchases-ios.py --fetch --cache <dir>   # read-only HTTPS, then verify
    python3 -B tools/purchases-ios.py --cache <dir> [--json report.json]

Offline, it checks that the installed react-native-purchases still pins the
locked PurchasesHybridCommon version, and that every cached upstream file
still matches its SHA-256. From the pinned files it derives the RevenueCat
version, where each privacy manifest ships in CocoaPods and SwiftPM, and what
the manifests declare. Observations such as the CocoaPods trunk index or
Apple's SDK list are rechecked only with --fetch.

This shows what the upstream sources declare. It does not show what a built
app contains, and it decides no declaration or policy.
Exit 0: consistent. Exit 1: drift, a changed or missing file, or a failed fetch.
"""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen
import json
import plistlib
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
LOCK = ROOT / "tools/purchases-ios.json"
HOSTS = {"raw.githubusercontent.com", "api.github.com", "cdn.cocoapods.org", "developer.apple.com"}
LIMIT = 4 << 20


def fetch(url):
    parts = urlparse(url)
    if parts.scheme != "https" or parts.hostname not in HOSTS:
        raise ValueError(f"host not allowed: {parts.hostname}")
    with urlopen(Request(url, headers={"User-Agent": "purchases-ios-check"}), timeout=60) as response:
        if urlparse(response.geturl()).hostname not in HOSTS:
            raise ValueError("redirect to a host that is not allowed")
        data = response.read(LIMIT + 1)
    if len(data) > LIMIT or b"\0" in data:
        raise ValueError("response too large or not text")
    return data


def manifest_summary(data):
    plist = plistlib.loads(data)
    apis = {e["NSPrivacyAccessedAPIType"]: sorted(e["NSPrivacyAccessedAPITypeReasons"])
            for e in plist.get("NSPrivacyAccessedAPITypes", [])}
    collected = [dict(type=c.get("NSPrivacyCollectedDataType"), linked=c.get("NSPrivacyCollectedDataTypeLinked"),
                      tracking=c.get("NSPrivacyCollectedDataTypeTracking"),
                      purposes=sorted(c.get("NSPrivacyCollectedDataTypePurposes", [])))
                 for c in plist.get("NSPrivacyCollectedDataTypes", [])]
    return dict(tracking=plist.get("NSPrivacyTracking"), apis=apis, collected=collected)


def swift_target(text, name):
    """Source of one .target(name: ...) call, with balanced parentheses."""
    match = re.search(r'\.target\(\s*name:\s*"' + re.escape(name) + '"', text)
    if not match:
        return None
    start = match.start()
    depth, i = 0, start
    while i < len(text):
        depth += {"(": 1, ")": -1}.get(text[i], 0)
        if depth == 0 and text[i] == ")":
            return text[start:i + 1]
        i += 1
    return None


def one(pattern, text, label, errors):
    found = re.findall(pattern, text)
    if len(found) != 1:
        errors.append(f"cannot read {label}")
        return None
    return found[0]


def check_local(lock, root, errors):
    local = lock["local"]
    result = {}
    package = root / local["package"]["file"]
    podspec = root / local["podspec"]["file"]
    swiftpm = root / local["swiftpm"]["file"]
    if not package.is_file() or not podspec.is_file():
        errors.append("react-native-purchases is not installed")
        return result
    version = json.loads(package.read_text("utf8")).get("version")
    if version != local["package"]["version"]:
        errors.append(f"react-native-purchases version changed: {version}")
    pin = one(r"dependency\s+\"PurchasesHybridCommon\",\s*'([^']+)'", podspec.read_text("utf8"), "podspec pin", errors)
    if pin and pin != local["podspec"]["version"]:
        errors.append(f"RNPurchases.podspec now pins PurchasesHybridCommon {pin}")
    spm = None
    if swiftpm.is_file():
        spm = one(r'purchases-hybrid-common",\s*exact:\s*"([^"]+)"', swiftpm.read_text("utf8"), "Package.swift pin", errors)
        if spm and spm != local["swiftpm"]["version"]:
            errors.append(f"Package.swift now pins purchases-hybrid-common {spm}")
    source = root / local["configure"]["file"]
    configured = source.is_file() and local["configure"]["call"] in source.read_text("utf8")
    result.update(react_native_purchases=version, cocoapods_pin=pin, swiftpm_pin=spm,
                  configure_sets_app_user_id=configured)
    return result


def check_cache(lock, cache, errors):
    texts = {}
    for f in lock["files"]:
        path = cache / f["id"]
        if not path.is_file():
            errors.append(f"missing cached file {f['id']}")
            continue
        data = path.read_bytes()
        if sha256(data).hexdigest() != f["sha256"]:
            errors.append(f"changed upstream file {f['id']}")
        texts[f["id"]] = data
    return texts


def derive(lock, texts, errors):
    expect = lock["expect"]
    out = {}
    text = lambda key: texts.get(key, b"").decode("utf8", "replace")
    if "phc-podspec" in texts:
        rc = one(r"s\.dependency\s+'RevenueCat',\s*'([^']+)'", text("phc-podspec"), "RevenueCat pin", errors)
        bundle = re.findall(r"resource_bundles\s*=\s*\{[^}]*?'([^']*PrivacyInfo\.xcprivacy)'", text("phc-podspec"))
        out["phc_requires_revenuecat"] = rc
        out["phc_podspec_bundle"] = bundle[0] if bundle else None
    if "phc-package" in texts:
        spm_rc = one(r'purchases-ios-spm",\s*exact:\s*"([^"]+)"', text("phc-package"), "SwiftPM RevenueCat pin", errors)
        if spm_rc and spm_rc != out.get("phc_requires_revenuecat"):
            errors.append(f"CocoaPods and SwiftPM require different RevenueCat versions: {out.get('phc_requires_revenuecat')} and {spm_rc}")
        target = swift_target(text("phc-package"), "PurchasesHybridCommon")
        if target is None:
            errors.append("cannot find the PurchasesHybridCommon SwiftPM target")
        out["phc_swiftpm_resources"] = "resources:" in (target or "")
    if "rc-podspec" in texts:
        version = one(r's\.version\s*=\s*"([^"]+)"', text("rc-podspec"), "RevenueCat podspec version", errors)
        if version and version != out.get("phc_requires_revenuecat"):
            errors.append(f"RevenueCat podspec is {version}, not the required version")
        bundle = re.findall(r"resource_bundles\s*=\s*\{[^}]*?'([^']*PrivacyInfo\.xcprivacy)'", text("rc-podspec"))
        out["rc_podspec_bundle"] = bundle[0] if bundle else None
    if "rc-spm-package" in texts:
        target = swift_target(text("rc-spm-package"), "RevenueCat")
        if target is None:
            errors.append("cannot find the RevenueCat SwiftPM target")
        out["rc_swiftpm_copies_manifest"] = bool(re.search(r'\.copy\("[^"]*PrivacyInfo\.xcprivacy"\)', target or ""))
    for key in ("phc-manifest", "rc-manifest"):
        if key in texts:
            try:
                out[key] = manifest_summary(texts[key])
            except Exception as error:
                errors.append(f"unreadable manifest {key}: {type(error).__name__}")
    for key, value in expect.items():
        if key == "manifests":
            for m, summary in value.items():
                if m in out and out[m] != summary:
                    errors.append(f"manifest content differs from lock: {m}")
        elif key in out and out[key] != value:
            errors.append(f"{key} is {out[key]!r}, lock says {value!r}")
    return out


def refresh(lock, cache, errors):
    """Fetch pinned files and recheck tags and observations (network, read-only)."""
    cache.mkdir(parents=True, exist_ok=True)
    notes = []
    for f in lock["files"]:
        try:
            (cache / f["id"]).write_bytes(fetch(f["url"]))
        except Exception as error:
            errors.append(f"fetch failed {f['id']}: {error}")
    for t in lock["tags"]:
        try:
            ref = json.loads(fetch(f"https://api.github.com/repos/{t['repo']}/git/ref/tags/{t['tag']}"))["object"]
            if ref["type"] == "tag":
                ref = json.loads(fetch(ref["url"]))["object"]
            if ref["sha"] != t["commit"]:
                errors.append(f"tag moved: {t['repo']} {t['tag']}")
        except Exception as error:
            errors.append(f"fetch failed {t['id']}: {error}")
    for o in lock["observations"]:
        try:
            text = fetch(o["url"]).decode("utf8", "replace")
        except Exception as error:
            errors.append(f"fetch failed {o['id']}: {error}")
            continue
        if "pod" in o:
            line = next((l for l in text.splitlines() if l.startswith(o["pod"] + "/")), "")
            listed = o["version"] in line.split("/")[1:]
        else:
            listed = any(n.lower() in text.lower() for n in o["names"])
        if listed != o["listed"]:
            notes.append(f"observation changed: {o['id']} listed={listed}")
        (cache / o["id"]).write_text(json.dumps(dict(listed=listed)), encoding="utf8")
    return notes


def run(lock, root, cache, fetch_first=False):
    errors = []
    notes = refresh(lock, cache, errors) if fetch_first else []
    local = check_local(lock, root, errors)
    texts = check_cache(lock, cache, errors)
    derived = derive(lock, texts, errors)
    return dict(local=local, upstream=derived, observations=lock["observations"], observation_changes=notes,
                tags=lock["tags"], errors=errors)


def main(argv=None):
    parser = ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--lock", type=Path, default=LOCK)
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache/purchases-ios")
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("--json", type=Path)
    args = parser.parse_args(argv)
    report = run(json.loads(args.lock.read_text("utf8")), args.root.resolve(), args.cache, args.fetch)
    print(json.dumps({k: report[k] for k in ("local", "upstream", "observation_changes", "errors")}, indent=1))
    if args.json:
        args.json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
    return 1 if report["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
