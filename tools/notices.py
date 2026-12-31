"""Generate notices from the modules actually included in a Metro web export."""
import json
from pathlib import Path
import sys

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


def inventory(build):
    packages = set()
    for file in build.rglob("*.js.map"):
        for source in sources(json.loads(file.read_text("utf8"))):
            path = Path(source.lstrip("/"))
            if "node_modules" in path.parts:
                parent = next((p for p in path.parents if p.as_posix() in PACKAGES), None)
                if not parent:
                    raise ValueError(source)
                packages.add(parent.as_posix())
    if not {"node_modules/react-native-web", "node_modules/canvaskit-wasm", "node_modules/react"} <= packages:
        raise ValueError("Pass a complete web export generated with --source-maps external")
    sections = {}
    for folder in sorted(packages):
        pkg = json.loads((ROOT / folder / "package.json").read_text("utf8"))
        name, version = pkg["name"], pkg["version"]
        if version != PACKAGES[folder]["version"]:
            raise ValueError(f"Reinstall the locked {name} version")
        extra, paths = notice_paths(ROOT / folder, name, version)
        label = f"{name} {version}" + ("\n" + extra if extra else "")
        notice = "\n\n".join(path.read_text("utf-8-sig").strip() for path in paths)
        sections.setdefault(notice, []).append(label)
    text = ["Witlands web playtest | Third-party notices"]
    for notice, labels in sections.items():
        text.extend(["=" * 72, "\n".join(sorted(labels)), notice])
    return len(packages), "\n".join(line.rstrip() for line in "\n\n".join(text).splitlines()) + "\n"


if __name__ == "__main__":
    count, content = inventory(ROOT / sys.argv[1])
    target = ROOT / "licenses/web-dependencies.txt"
    if "--check" in sys.argv:
        if target.read_text("utf8") != content:
            raise SystemExit("Regenerate the web dependency notices")
    else:
        target.write_text(content, encoding="utf8", newline="\n")
    print(count, "web packages checked")
