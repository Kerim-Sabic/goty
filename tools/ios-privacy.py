"""Offline check of iOS privacy manifests for the modules this app links.

    python3 -B tools/ios-privacy.py --docs <Apple docs JSON folder> [--ios <generated ios folder>]
    python3 -B tools/ios-privacy.py --docs <folder> --json report.json

Inputs are local files only: the installed packages, the app-owned modules,
an optional generated `ios` folder and Apple's documentation pages saved as
JSON. The categories, reason codes and API names come from those pages, so a
new Apple revision is noticed rather than assumed.

The report keeps three things apart:
  observed   manifests and podspec declarations present in local sources;
  projected  what React Native's Podfile aggregation would write into the app
             manifest from those sources (a projection, not the final bundle);
  unobserved pods fetched by CocoaPods, which are not local.
Source matches are review prompts. The tool writes no declaration and makes
no judgment about third-party purposes. It enforces the app clip cache's declared use.

Exit 0: inputs parsed and every manifest valid. Exit 1: a manifest is invalid,
a reason code is unknown to the docs, or the docs could not be parsed.
"""
from argparse import ArgumentParser
from pathlib import Path
import json
import plistlib
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
TYPES_PAGE = "nsprivacyaccessedapitype.json"
CODE = re.compile(r"^[0-9A-F]{4}\.\d$")
CATEGORY = re.compile(r"^NSPrivacyAccessedAPICategory[A-Za-z]+$")
TOP_KEYS = {"NSPrivacyTracking", "NSPrivacyTrackingDomains", "NSPrivacyCollectedDataTypes", "NSPrivacyAccessedAPITypes"}
SOURCES = (".swift", ".m", ".mm", ".h", ".c", ".cpp", ".cc")
SKIP_DIRS = {"Tests", "tests", "Example", "example", "__tests__", "android", "node_modules"}

# API names per category, matched as whole words in source. Each name must
# appear on Apple's page; a name Apple drops fails the docs check.
APIS = {
    "NSPrivacyAccessedAPICategoryFileTimestamp": ["creationDate", "modificationDate", "fileModificationDate",
                                                 "contentModificationDateKey", "creationDateKey", "getattrlist",
                                                 "getattrlistbulk", "fgetattrlist", "fstat", "fstatat", "lstat",
                                                 "getattrlistat"],
    "NSPrivacyAccessedAPICategorySystemBootTime": ["systemUptime", "mach_absolute_time"],
    "NSPrivacyAccessedAPICategoryDiskSpace": ["volumeAvailableCapacityKey", "volumeAvailableCapacityForImportantUsageKey",
                                              "volumeAvailableCapacityForOpportunisticUsageKey", "volumeTotalCapacityKey",
                                              "systemFreeSize", "systemSize", "statfs", "statvfs", "fstatfs", "fstatvfs"],
    "NSPrivacyAccessedAPICategoryActiveKeyboards": ["activeInputModes"],
    "NSPrivacyAccessedAPICategoryUserDefaults": ["UserDefaults"],
}
# Source spellings of the same APIs that Apple's page does not name separately.
ALIASES = {"NSPrivacyAccessedAPICategoryUserDefaults": ["NSUserDefaults"]}


def rel(path, root):
    try:
        return Path(path).resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return Path(path).name


# ---- Apple documentation ------------------------------------------------------

def strings(node, key):
    """Every string stored under `key` anywhere below node."""
    if isinstance(node, dict):
        for k, v in node.items():
            if k == key and isinstance(v, str):
                yield v
            else:
                yield from strings(v, key)
    elif isinstance(node, list):
        for item in node:
            yield from strings(item, key)


def load_docs(folder):
    """Categories, reason codes and API names from Apple's DocC page JSON."""
    page = json.loads((folder / TYPES_PAGE).read_text("utf8"))
    reasons, names = {}, {}
    for section in page.get("primaryContentSections", []):
        for value in section.get("values", []) if isinstance(section, dict) else []:
            category = value.get("name", "")
            if not CATEGORY.match(category):
                continue
            content = value.get("content", [])
            reasons[category] = {c for c in strings(content, "code") if CODE.match(c)}
            names[category] = {i.rstrip("/").split("/")[-1] for i in strings(content, "identifier")}
            names[category].update(strings(content, "code"))
    problems = []
    if set(reasons) != set(APIS):
        problems.append(f"docs categories differ from the checked list: {sorted(set(reasons) ^ set(APIS))}")
    for category, listed in APIS.items():
        missing = [n for n in listed if not any(n == w or w.startswith(n + "(") for w in names.get(category, ()))]
        if missing:
            problems.append(f"API names not listed by Apple under {category}: {missing}")
        if category in reasons and not reasons[category]:
            problems.append(f"no reason codes parsed for {category}")
    return {k: sorted(v) for k, v in reasons.items()}, problems


# ---- manifests -----------------------------------------------------------------

def read_manifest(path, reasons):
    """Parse one PrivacyInfo.xcprivacy and validate keys, types and codes."""
    errors = []
    try:
        data = plistlib.loads(path.read_bytes())
    except Exception as error:
        return None, [f"unreadable plist: {type(error).__name__}"]
    if not isinstance(data, dict):
        return None, ["root is not a dictionary"]
    for key in sorted(set(data) - TOP_KEYS):
        errors.append(f"unknown key {key}")
    if "NSPrivacyTracking" in data and not isinstance(data["NSPrivacyTracking"], bool):
        errors.append("NSPrivacyTracking is not a boolean")
    if data.get("NSPrivacyTracking") is True and not data.get("NSPrivacyTrackingDomains"):
        errors.append("tracking is true without tracking domains")
    for key in ("NSPrivacyTrackingDomains", "NSPrivacyCollectedDataTypes", "NSPrivacyAccessedAPITypes"):
        if key in data and not isinstance(data[key], list):
            errors.append(f"{key} is not an array")
            data[key] = []
    apis = {}
    for entry in data.get("NSPrivacyAccessedAPITypes", []) or []:
        category = entry.get("NSPrivacyAccessedAPIType") if isinstance(entry, dict) else None
        codes = entry.get("NSPrivacyAccessedAPITypeReasons", []) if isinstance(entry, dict) else []
        if not isinstance(category, str) or category not in reasons:
            errors.append(f"unknown category {category}")
            continue
        if not isinstance(codes, list) or not all(isinstance(code, str) for code in codes):
            errors.append(f"{category} reasons must be an array of strings")
            continue
        if not codes:
            errors.append(f"{category} has no reasons")
        for code in codes:
            if code not in reasons[category]:
                errors.append(f"reason {code} is not listed for {category}")
        apis.setdefault(category, set()).update(codes)
    summary = dict(tracking=data.get("NSPrivacyTracking"), tracking_domains=len(data.get("NSPrivacyTrackingDomains", []) or []),
                   collected_data_types=len(data.get("NSPrivacyCollectedDataTypes", []) or []),
                   accessed_apis={k: sorted(v) for k, v in sorted(apis.items())})
    return summary, errors


# ---- linked pods ---------------------------------------------------------------

def autolinked(root):
    cli = root / "node_modules/expo-modules-autolinking/bin/expo-modules-autolinking.js"
    run = lambda *a: json.loads(subprocess.check_output(["node", str(cli), *a, "--json"], cwd=root))
    pods = []
    for module in run("resolve", "--platform", "apple")["modules"]:
        if module.get("debugOnly"):
            continue
        for pod in module.get("pods", []):
            pods.append(dict(package=module["packageName"], pod=pod["podName"], dir=rel(pod["podspecDir"], root)))
    for name, dep in run("react-native-config", "--platform", "ios")["dependencies"].items():
        ios = (dep.get("platforms") or {}).get("ios")
        if ios and ios.get("podspecPath") and not any(p["package"] == name for p in pods):
            spec = Path(ios["podspecPath"])
            pods.append(dict(package=name, pod=spec.stem, dir=rel(spec.parent, root)))
    return pods


# React Native core pods that ship their own manifests, added by use_react_native!.
CORE = [("react-native", "React-Core", "node_modules/react-native"),
        ("react-native", "React-cxxreact", "node_modules/react-native/ReactCommon/cxxreact"),
        ("react-native", "React-timing", "node_modules/react-native/ReactCommon/react/timing"),
        ("react-native", "RCT-Folly", "node_modules/react-native/third-party-podspecs"),
        ("react-native", "boost", "node_modules/react-native/third-party-podspecs"),
        ("react-native", "glog", "node_modules/react-native/third-party-podspecs")]


def podspec_manifest(spec_text, spec_dir):
    """The PrivacyInfo.xcprivacy a podspec puts in a resource bundle, if any."""
    for match in re.finditer(r"resource_bundles\s*=\s*\{(.*?)\}", spec_text, re.S):
        for path in re.findall(r"['\"]([^'\"]*PrivacyInfo\.xcprivacy)['\"]", match.group(1)):
            return spec_dir / path
    return None


def remote_dependencies(spec_text, root):
    found = []
    for name in re.findall(r"\.dependency\s+['\"]([^'\"]+)['\"]", spec_text):
        if "/" in name:  # a subspec of a pod that is resolved elsewhere
            continue
        local = any((root / "node_modules").glob(f"**/{name}.podspec")) if not name.startswith(("React", "Expo", "EX", "RCT", "hermes", "Yoga")) else True
        if not local:
            found.append(name)
    return found


def scan_sources(folder):
    hits = {}
    pattern = {c: re.compile(r"\b(" + "|".join(map(re.escape, names + ALIASES.get(c, []))) + r")\b") for c, names in APIS.items()}
    for path in sorted(folder.rglob("*")):
        if path.suffix not in SOURCES or not path.is_file() or SKIP_DIRS & set(path.relative_to(folder).parts):
            continue
        text = path.read_text("utf8", "replace")
        for category, rx in pattern.items():
            names = sorted(set(rx.findall(text)))
            if names:
                hits.setdefault(category, []).append(dict(file=path.relative_to(folder).as_posix(), names=names))
    return hits


def core_accessed_apis(root):
    """React Native's built-in list added during aggregation."""
    text = (root / "node_modules/react-native/scripts/cocoapods/privacy_manifest_utils.rb").read_text("utf8")
    body = text.split("def self.get_core_accessed_apis", 1)[1].split("\n    end", 1)[0]
    result = {}
    for category, codes in re.findall(r'"NSPrivacyAccessedAPIType"\s*=>\s*"([^"]+)",\s*"NSPrivacyAccessedAPITypeReasons"\s*=>\s*\[([^\]]*)\]', body):
        result.setdefault(category, set()).update(re.findall(r'"([^"]+)"', codes))
    return result


# ---- generated project --------------------------------------------------------

def generated_project(ios):
    if not ios:
        return None
    podfile = (ios / "Podfile").read_text("utf8") if (ios / "Podfile").is_file() else ""
    props = json.loads((ios / "Podfile.properties.json").read_text("utf8")) if (ios / "Podfile.properties.json").is_file() else {}
    projects = list(ios.glob("*.xcodeproj/project.pbxproj"))
    pbx = projects[0].read_text("utf8") if projects else ""
    manifests = [rel(p, ios) for p in ios.rglob("PrivacyInfo.xcprivacy") if "Pods" not in p.parts]
    return dict(aggregation_hook="privacy_file_aggregation_enabled" in podfile,
                aggregation_disabled=props.get("apple.privacyManifestAggregationEnabled") == "false",
                app_manifest_files=manifests,
                app_manifest_in_project="PrivacyInfo.xcprivacy" in pbx,
                pods_installed=(ios / "Pods").is_dir(), podfile_lock=(ios / "Podfile.lock").is_file())


# ---- report ----------------------------------------------------------------------

def check(root, docs, ios=None, pods=None):
    reasons, doc_problems = load_docs(docs)
    errors = list(doc_problems)
    pods = autolinked(root) if pods is None else pods
    rows, projected, unobserved = [], {}, set()
    entries = [dict(package=p, pod=n, dir=d, core=True) for p, n, d in CORE] + pods
    for pod in entries:
        folder = root / pod["dir"]
        spec = folder / f"{pod['pod']}.podspec"
        spec_text = spec.read_text("utf8") if spec.is_file() else ""
        bundled = podspec_manifest(spec_text, folder) if spec_text else None
        loose = sorted(p for p in folder.rglob("PrivacyInfo.xcprivacy") if "node_modules" not in p.relative_to(folder).parts) \
            if not pod.get("core") and folder.is_dir() else []
        row = dict(package=pod["package"], pod=pod["pod"], podspec=rel(spec, root) if spec_text else None,
                   bundled_manifest=rel(bundled, root) if bundled else None, manifest=None, manifest_errors=[],
                   unbundled_manifests=[rel(p, root) for p in loose if p != bundled], source_matches={}, undeclared=[])
        if not spec_text:
            errors.append(f"podspec not found for {pod['pod']}")
        if bundled:
            if bundled.is_file():
                summary, problems = read_manifest(bundled, reasons)
                row["manifest"], row["manifest_errors"] = summary, problems
                errors += [f"{pod['pod']}: {p}" for p in problems]
                for category, codes in (summary or {}).get("accessed_apis", {}).items():
                    projected.setdefault(category, set()).update(codes)
            else:
                errors.append(f"{pod['pod']}: podspec names a missing manifest")
        if not pod.get("core") and folder.is_dir():
            row["source_matches"] = scan_sources(folder)
            declared = set((row["manifest"] or {}).get("accessed_apis", {}))
            row["undeclared"] = sorted(set(row["source_matches"]) - declared)
            unobserved.update(remote_dependencies(spec_text, root))
        rows.append(row)
    if (root / "modules/witlands-clip/ios").is_dir():
        clip = [r for r in rows if r["pod"] == "WitlandsClip"]
        if len(clip) != 1 or clip[0]["bundled_manifest"] != "modules/witlands-clip/ios/PrivacyInfo.xcprivacy":
            errors.append("WitlandsClip: expected one linked clip privacy bundle")
        else:
            uses = (clip[0]["manifest"] or {}).get("accessed_apis", {})
            if uses != {"NSPrivacyAccessedAPICategoryFileTimestamp": ["C617.1"]} or clip[0]["undeclared"]:
                errors.append("WitlandsClip: review file cache declaration and source matches")
    for category, codes in core_accessed_apis(root).items():
        if category not in reasons:
            errors.append(f"aggregation core list uses unknown category {category}")
        projected.setdefault(category, set()).update(codes)
    project = generated_project(ios)
    report = dict(
        linked=pods,
        docs=dict(categories={k: v for k, v in sorted(reasons.items())}),
        pods=rows,
        projected_app_manifest=dict(
            note="Projection of React Native's aggregation from local sources; collected data types and tracking are not aggregated.",
            accessed_apis={k: sorted(v) for k, v in sorted(projected.items())}),
        unobserved_pods=sorted(unobserved),
        generated_project=project,
        errors=errors)
    return report


def main(argv=None):
    parser = ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--docs", type=Path, required=True, help="folder with Apple's page JSON")
    parser.add_argument("--ios", type=Path, help="generated ios folder (read only)")
    parser.add_argument("--pods", type=Path, help="JSON list of linked pods instead of running autolinking")
    parser.add_argument("--json", type=Path)
    parser.add_argument("--save-pods", type=Path, help="write the autolinked pod list for later --pods runs")
    args = parser.parse_args(argv)
    root = args.root.resolve()
    pods = json.loads(args.pods.read_text("utf8")) if args.pods else None
    report = check(root, args.docs, args.ios, pods)
    if args.save_pods:
        args.save_pods.write_text(json.dumps(report["linked"], indent=1) + "\n", encoding="utf8")
    for row in report["pods"]:
        mark = "manifest" if row["manifest"] else "no manifest"
        extra = f"; source matches {', '.join(c.removeprefix('NSPrivacyAccessedAPICategory') for c in row['undeclared'])} not declared" if row["undeclared"] else ""
        print(f"{row['pod']}: {mark}{extra}")
    print("projected app manifest:", json.dumps(report["projected_app_manifest"]["accessed_apis"]))
    if report["unobserved_pods"]:
        print("not local:", ", ".join(report["unobserved_pods"]))
    if report["generated_project"]:
        print("generated project:", json.dumps(report["generated_project"]))
    for error in report["errors"]:
        print("error:", error)
    if args.json:
        args.json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
    return 1 if report["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
