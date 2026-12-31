"""Collect notices for exported Metro bundles and directly linked native packages."""
import argparse
from hashlib import sha256
from zipfile import ZipFile
import subprocess
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / "tools/notice-sources"
PACKAGES = json.loads((ROOT / "package-lock.json").read_text("utf8"))["packages"]
METRO = "https://github.com/facebook/metro/blob/v0.88.2/LICENSE"
HYBRID = "https://github.com/RevenueCat/purchases-hybrid-common/blob/22.4.0/LICENSE"


def sources(data):
    yield from data.get("sources", [])
    for part in data.get("sections", []):
        yield from sources(part["map"])


def notice_paths(folder, name, version):
    found = sorted(p for p in folder.iterdir() if p.is_file() and
                   p.name.lower().startswith(("license", "licence", "notice", "copying", "unlicense")))
    if found:
        return "", found
    if (name, version) in {("@react-native/js-polyfills", "0.88.2"),
                          ("@react-native/asset-utils", "0.88.2"),
                          ("@react-native/virtualized-lists", "0.88.2"),
                          ("@react-native/normalize-colors", "0.88.2"),
                          ("@react-native/normalize-colors", "0.74.89")}:
        return "React Native source headers refer to the root MIT license.", [ROOT / "node_modules/react-native/LICENSE"]
    if name in {"@revenuecat/purchases-js-hybrid-mappings", "@revenuecat/purchases-typescript-internal"} and version == "22.4.0":
        return HYBRID, [SOURCES / "revenuecat.txt"]
    if (name, version) == ("metro-runtime", "0.88.2"):
        return METRO, [SOURCES / "metro.txt"]
    if (name, version) == ("badgin", "1.2.3"):
        return ("Julian Hundeloh. The package and README declare MIT and credit Tinycon. "
                "The package includes no separate license file. The original Tinycon notice follows.\n"
                "https://github.com/tommoor/tinycon/blob/master/LICENSE"), [SOURCES / "tinycon.txt"]
    raise ValueError(f"Review missing notices for {name} {version}")


def mapped_packages(build, platform):
    # Pair every bundle, including dynamically imported chunks, with a map.
    folder = build / "_expo/static/js" / platform
    ext = ".js" if platform == "web" else ".hbc"
    bundles = {p.name for p in folder.glob("*" + ext)}
    maps = sorted(folder.glob("*" + ext + ".map"))
    if not bundles or {p.stem for p in maps} != bundles:
        raise ValueError(f"Missing {platform} bundles or maps. Export with --source-maps external")
    packages = set()
    for file in maps:
        entries = list(sources(json.loads(file.read_text("utf8"))))
        if not entries:
            raise ValueError(f"Empty map {file.name}")
        for source in entries:
            path = Path(source.lstrip("/"))
            if "node_modules" in path.parts:
                parent = next((p for p in path.parents if p.as_posix() in PACKAGES), None)
                if not parent or ".." in path.parts:
                    raise ValueError(source)
                packages.add(parent.as_posix())
    required = ({"react-native-web", "canvaskit-wasm"} if platform == "web" else {"react-native"}) | {"react", "expo"}
    if not {"node_modules/" + p for p in required} <= packages:
        raise ValueError(f"Pass a complete {platform} export generated with --source-maps external")
    return packages


def autolink(method, platform):
    cli = ROOT / "node_modules/expo-modules-autolinking/bin/expo-modules-autolinking.js"
    return json.loads(subprocess.check_output(
        ["node", str(cli), method, "--platform", platform, "--json"], cwd=ROOT))


def linked_packages(platform):
    apple = platform == "ios"
    modules = autolink("resolve", "apple" if apple else platform)["modules"]
    dependencies = autolink("react-native-config", platform)["dependencies"]
    result = set()

    def include(name, path, version=None):
        p = Path(path).resolve()
        if name == "witlands-clip" and (ROOT / "modules/witlands-clip").resolve() in (p, *p.parents):
            return
        rel = p.relative_to(ROOT)
        folder = next((q.as_posix() for q in (rel, *rel.parents) if q.as_posix() in PACKAGES), None)
        if not folder or folder.split("node_modules/")[-1] != name:
            raise ValueError(f"Missing locked module for {name}")
        if version and version != PACKAGES[folder]["version"]:
            raise ValueError(f"Autolinked version differs for {name}")
        result.add(folder)

    for module in modules:
        if module.get("debugOnly"):
            continue
        entries = module.get("pods" if apple else "projects", [])
        if not entries:
            raise ValueError("Check autolinking for " + module["packageName"])
        for entry in entries:
            include(module["packageName"], entry["podspecDir" if apple else "sourceDir"], module["packageVersion"])
    for key, dependency in dependencies.items():
        if dependency["platforms"].get(platform):
            include(key, dependency["root"])
    if not {"node_modules/expo-modules-core", "node_modules/@shopify/react-native-skia"} <= result:
        raise ValueError(f"Incomplete {platform} autolinking data")
    return result


def records(packages):
    for folder in sorted(packages):
        pkg = json.loads((ROOT / folder / "package.json").read_text("utf8"))
        name, version = pkg["name"], pkg["version"]
        if version != PACKAGES[folder]["version"] or name != folder.split("node_modules/")[-1]:
            raise ValueError(f"Reinstall the locked {name} version")
        extra, paths = notice_paths(ROOT / folder, name, version)
        notice = "\n\n".join(path.read_text("utf-8-sig").strip() for path in paths)
        if not notice.strip():
            raise ValueError(f"Empty notice for {name}")
        yield folder, f"{name} {version}", extra, notice


def inventory(build):
    packages = mapped_packages(build, "web")
    sections = {}
    for _, title, extra, notice in records(packages):
        label = title + ("\n" + extra if extra else "")
        sections.setdefault(notice, []).append(label)
    text = ["Witlands web playtest | Third-party notices"]
    for notice, labels in sections.items():
        text.extend(["=" * 72, "\n".join(sorted(labels)), notice])
    return len(packages), "\n".join(line.rstrip() for line in "\n\n".join(text).splitlines()) + "\n"


def billing_notices(cache):
    """Use Google's UTF-8 byte ranges, never character offsets."""
    locked = json.loads((ROOT / "tools/android-inputs.json").read_text("utf8"))["maven"]
    (pin,) = [p for p in locked if "/billing/" in p and p.endswith(".aar")]
    path = cache / Path(pin).name
    if sha256(path.read_bytes()).hexdigest() != locked[pin]:
        raise ValueError("Billing input differs from the Android input lock")
    with ZipFile(path) as archive:
        text = archive.read("third_party_licenses.txt")
        index = json.loads(archive.read("third_party_licenses.json"))
    bodies, packages, covered = [], [], bytearray(len(text))
    for name, section in sorted(index.items(), key=lambda item: item[0].casefold()):
        start, length = section["start"], section["length"]
        end = start + length
        if start < 0 or end > len(text) or length < 1:
            raise ValueError(f"Invalid billing range for {name}")
        covered[start:end] = b"1" * length
        notice = text[start:end].decode("utf8")
        if notice not in bodies:
            bodies.append(notice)
        packages.append(dict(title=name, body=bodies.index(notice)))
    if not packages or not all(covered):
        raise ValueError("Missing component in billing index")
    print(path.name, len(packages), "components,", len(bodies), "notice bodies")
    return json.dumps({"source": path.stem, "packages": packages, "bodies": bodies},
                      ensure_ascii=False, indent=2) + "\n"


def css_parser_notice():
    path = ROOT / "node_modules/@shopify/react-native-skia/cpp/api/third_party/CSSColorParser.h"
    header = path.read_text("utf8").split("#pragma once")[0].strip()
    if "Dean McNamee" not in header or "IN THE SOFTWARE." not in header:
        raise ValueError("Review Skia CSSColorParser credit")
    return "\n".join(line.removeprefix("//").removeprefix(" ") for line in header.splitlines())


def catalogue(build):
    """Group identical notice bodies without losing platform or package identity."""
    platforms = {}
    for os in ("web", "ios", "android"):
        js = mapped_packages(build, os)
        native = linked_packages(os) if os != "web" else set()
        platforms[os] = js | native
        print(os, len(js), "mapped,", len(native), "linked,", len(js | native), "unique")
    bodies, packages = [], []
    for folder, title, extra, notice in records(set.union(*platforms.values())):
        if notice not in bodies:
            bodies.append(notice)
        packages.append(dict(title=title, note=extra, body=bodies.index(notice),
                             platforms=[p for p, present in platforms.items() if folder in present]))
    packages.append(dict(title="CSSColorParser", note="", body=len(bodies), platforms=["ios", "android"]))
    bodies.append(css_parser_notice())
    assets = {}
    for title, path in (("Bricolage Grotesque", "bricolagegrotesque-OFL.txt"),
                        ("Onest", "onest-OFL.txt"), ("KayKit Adventurers", "pack-adventurers.txt"),
                        ("KayKit Medieval Hexagon", "pack-hexagon.txt")):
        text = (ROOT / "licenses" / path).read_text("utf-8-sig").strip()
        assets[title] = text
    return json.dumps({"assets": assets, "packages": sorted(packages, key=lambda p: p["title"].casefold()),
                       "bodies": bodies}, indent=2, ensure_ascii=False) + "\n"


def check_or_write(target, content, check):
    if check:
        if not target.is_file() or target.read_text("utf8") != content:
            raise ValueError(f"Regenerate {target.name} from a fresh mapped export")
    else:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf8", newline="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("build", type=Path)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--all", action="store_true", help="Also verify the in-game multi-platform catalogue")
    parser.add_argument("--android-cache", type=Path, default=Path(".cache/android-inputs"))
    args = parser.parse_args()
    build = ROOT / args.build
    count, content = inventory(build)
    app = catalogue(build) if args.all else None
    billing = billing_notices(ROOT / args.android_cache) if args.all else None
    check_or_write(ROOT / "licenses/web-dependencies.txt", content, args.check)
    if app and billing:
        check_or_write(ROOT / "licenses/in-app/billing.json", billing, args.check)
        check_or_write(ROOT / "licenses/in-app/notices.json", app, args.check)
    print(count, "web packages checked")
