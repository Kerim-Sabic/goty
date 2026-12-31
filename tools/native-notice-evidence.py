"""Trace notices for prebuilt native inputs to exact local files.

Offline and read only. Every input is pinned by SHA-256. For each component the
check records which notice text exists locally and where it comes from, which
third-party code the binary itself shows by defined symbols, and what is still
missing. It never infers a license from a package field, a name or a version.

    python3 -B tools/native-notice-evidence.py               # report
    python3 -B tools/native-notice-evidence.py --json out.json
    python3 -B tools/native-notice-evidence.py --gate        # also fail on open notices

Exit 0: inputs match their pins. Exit 1: a pinned input changed or is missing,
or an unclaimed prebuilt binary appeared. Exit 3 (with --gate): inputs match,
but shipped code still lacks a traceable notice.
"""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import json
import re
import struct
import sys

ROOT = Path(__file__).resolve().parents[1]

# Combined digests of the npm-delivered binaries and sources this check reads.
# Recompute with --pins after a deliberate dependency update, then review.
PINS = {
    "skia-android": "7d2b2f74dd08ecc95a541105aa7290cfc2d1b5d3885b4f6efdbe5c32b2b04620",
    "skia-ios": "883a4b86a9e18dab3c35edd3f4bbe42b9a9fd26b917d25faff8164cc023458ae",
    "sqlite-source": "e7417ab34380d812850a4bf5ea2f569f08b6d2267eae74819e9a88ac3ea3c959",
    "expo-android": "7b2e6523f5c2cc5935b1c664b9e791c76e5e04ced7c919568deed05411b8d9d3",
    "expo-ios": "b30280a2354f5d5afc510c826af459fcc2a44e669811f06ce9327581d869550f",
    "sqlite-vec": "0904eae4fa46f21c8e6e663b54faff7a301a74745c4e8661e007b3c18ef537c9",
}

# Defined symbols that show third-party code compiled into a binary. A name
# only counts when the binary defines it; undefined references are ignored.
PROBES = {
    "FreeType": r"^FT_Init_FreeType$",
    "libpng": r"^png_create_read_struct$",
    "zlib": r"^(Cr_z_)?inflateInit2_$",
    "libjpeg-turbo": r"^jpeg_CreateDecompress$",
    "libwebp": r"^WebPDecode$",
    "Expat": r"^XML_ParserCreate$",
    "HarfBuzz": r"^hb_buffer_create$",
    "ICU": r"^ubrk_open(_\d+)?$",
    "libgrapheme": r"^grapheme_next_character_break",
    "Wuffs": r"^wuffs_gif__decoder__",
    "Folly": r"^_ZN\d*K?5folly",
    "glog": r"^_ZN6google10LogMessage",
    "fmt": r"^_ZN3fmt",
    "double-conversion": r"^_ZN17double_conversion",
    "Boost": r"^_ZN5boost",
    "LLVM support (llvh)": r"^_ZN4llvh",
    "fbjni": r"^_ZN8facebook3jni",
    "SQLite": r"^sqlite3_open_v2$",
    "SQLCipher": r"^sqlcipher_",
}


def digest(data):
    return sha256(data).hexdigest()


def file_digest(path):
    h = sha256()
    with path.open("rb") as f:
        for part in iter(lambda: f.read(1 << 20), b""):
            h.update(part)
    return h.hexdigest()


def set_digest(root, files):
    # Use case-sensitive component order on every OS. WindowsPath compares
    # names case-insensitively, placing _CodeSignature before Info.plist.
    ordered = sorted(files, key=lambda p: p.relative_to(root).parts)
    lines = "".join(f"{p.relative_to(root).as_posix()} {file_digest(p)}\n" for p in ordered)
    return digest(lines.encode())


# ---- symbol readers (stdlib only) ------------------------------------------

def thin(data):
    """First slice of a universal (fat) file; other data unchanged."""
    if data[:4] == bytes.fromhex("cafebabe"):
        count = int.from_bytes(data[4:8], "big")
        if 0 < count < 32:
            offset, size = struct.unpack_from(">II", data, 8 + 8)
            return data[offset:offset + size]
    return data


def ar_defined(data):
    """Defined global names from the archive symbol index (GNU or BSD)."""
    data = thin(data)
    if not data.startswith(b"!<arch>\n"):
        raise ValueError("not an ar archive")
    pos = 8
    while pos + 60 <= len(data):
        head = data[pos:pos + 60]
        name = head[:16].decode("ascii", "replace").strip()
        size = int(head[48:58])
        body = data[pos + 60:pos + 60 + size]
        if name in ("/", "/SYM64/"):
            width = 8 if name == "/SYM64/" else 4
            count = int.from_bytes(body[:width], "big")
            strings = body[width + count * width:]
            return {s.decode("utf8", "replace") for s in strings.split(b"\0")[:count]}
        if name.startswith("#1/"):
            n = int(name[3:])
            real = body[:n].rstrip(b"\0").decode("ascii", "replace")
            body = body[n:]
            if real.startswith("__.SYMDEF"):
                wide = "64" in real
                fmt, w = ("<Q", 8) if wide else ("<I", 4)
                ranlib = struct.unpack_from(fmt, body)[0]
                table = body[w:w + ranlib]
                strsize = struct.unpack_from(fmt, body, w + ranlib)[0]
                strtab = body[2 * w + ranlib:2 * w + ranlib + strsize]
                names = set()
                for i in range(0, ranlib, 2 * w):
                    off = struct.unpack_from(fmt, table, i)[0]
                    end = strtab.find(b"\0", off)
                    names.add(strtab[off:end].decode("utf8", "replace").removeprefix("_"))
                return names
        pos += 60 + size + (size & 1)
    raise ValueError("archive has no symbol index")


def elf_defined(data):
    """Defined names from the dynamic symbol table of a 64-bit little-endian ELF."""
    if data[:4] != b"\x7fELF" or data[4] != 2 or data[5] != 1:
        raise ValueError("not a 64-bit little-endian ELF")
    shoff, = struct.unpack_from("<Q", data, 0x28)
    shentsize, shnum = struct.unpack_from("<HH", data, 0x3A)
    sections = [struct.unpack_from("<IIQQQQIIQQ", data, shoff + i * shentsize) for i in range(shnum)]
    names = set()
    for s in sections:
        if s[1] != 11:  # SHT_DYNSYM
            continue
        strtab = sections[s[6]]
        strings = data[strtab[4]:strtab[4] + strtab[5]]
        for off in range(s[4], s[4] + s[5], 24):
            st_name, _, _, shndx = struct.unpack_from("<IBBH", data, off)
            if shndx:
                end = strings.find(b"\0", st_name)
                names.add(strings[st_name:end].decode("utf8", "replace"))
    return names


def found_code(names):
    return sorted(label for label, pattern in PROBES.items()
                  if any(re.search(pattern, n) for n in names))


# ---- evidence ----------------------------------------------------------------

class Report:
    def __init__(self):
        self.rows, self.integrity = [], []

    def fail(self, text):
        self.integrity.append(text)

    def add(self, component, platform, status, own, bundled, evidence, missing):
        self.rows.append(dict(component=component, platform=platform, status=status, own_notice=own,
                              bundled_code=bundled, evidence=evidence, missing=missing))


def package_notice(root, package, version):
    """A notice file in the installed package root whose version matches exactly."""
    folder = root / "node_modules" / package
    meta = folder / "package.json"
    if not meta.is_file() or json.loads(meta.read_text("utf8")).get("version") != version:
        return None
    files = sorted(p for p in folder.iterdir() if p.is_file() and
                   p.name.lower().startswith(("license", "licence", "notice", "copying")))
    return [f"{package}/{p.name} sha256:{file_digest(p)[:12]}" for p in files] or None


def locked_inputs(root, cache, rep):
    pins = json.loads((root / "tools/android-inputs.json").read_text("utf8"))
    files = {}
    for key, stamp in pins["maven"].items():
        files[Path(key).name] = (cache / Path(key).name, stamp)
    for item in json.loads((root / "tools/android-clip-deps.json").read_text("utf8"))["artifacts"]:
        if item["name"] in ("fbjni", "react-android"):
            files[item["file"]] = (cache / item["file"], item["sha256"])
    sqlite = pins["sqlite"]
    repo = root / "node_modules/expo-sqlite/local-maven-repo"
    hits = list(repo.rglob(sqlite["file"])) if repo.is_dir() else []
    files[sqlite["file"]] = (hits[0] if hits else repo / sqlite["file"], sqlite["sha256"])
    ok = {}
    for name, (path, stamp) in files.items():
        if not path.is_file():
            rep.fail(f"missing pinned input {name}")
        elif file_digest(path) != stamp:
            rep.fail(f"changed pinned input {name}")
        else:
            ok[name] = path
    return ok


def aar_libs(path, abi="arm64-v8a"):
    with ZipFile(path) as z:
        entries = z.namelist()
        notices = [e for e in entries if re.search(r"(licen[cs]e|notice|copying)", e, re.I)]
        libs = {Path(e).name: z.read(e) for e in entries if e.startswith(f"jni/{abi}/") and e.endswith(".so")}
    return libs, notices


def android_prebuilts(root, inputs, rep):
    rn = json.loads((root / "node_modules/react-native/package.json").read_text("utf8"))["version"]
    yoga = sorted((root / "node_modules/react-native/ReactCommon/yoga").rglob("*.cpp"))
    referral = bool(yoga) and "LICENSE file in the root directory" in yoga[0].read_text("utf8")[:400]
    for name, label in ((f"react-android-{rn}-release.aar", "React Native Android release"),
                        ("fbjni-0.7.0.aar", "fbjni"),
                        ("hermes-android-260318099.0.5-release.aar", "Hermes Android")):
        if name not in inputs:
            continue
        libs, notices = aar_libs(inputs[name])
        evidence, missing, bundled = [], [], {}
        for lib, data in sorted(libs.items()):
            bundled[lib] = found_code(elf_defined(data))
        own = None
        if label.startswith("React Native"):
            own = package_notice(root, "react-native", rn)
            if own and referral:
                evidence.append("archive version equals the installed react-native package; "
                                "ReactCommon source headers refer to its root LICENSE")
        if notices:
            evidence.append("notice entries inside archive: " + ", ".join(notices))
        else:
            evidence.append("archive contains no notice entry")
        if not own:
            missing.append(f"notice for {label} itself")
        own_code = {"fbjni"} if label == "fbjni" else set()
        third = sorted({c for codes in bundled.values() for c in codes} - own_code - {"LLVM libc++"})
        missing += [f"notice for {c} (defined in shipped .so)" for c in third]
        if "libc++_shared.so" in libs:
            missing.append("NDK notice for libc++_shared.so (exact NDK unknown)")
        rep.add(label, "android", "evidenced" if not missing else ("partial" if own else "missing"),
                own, {k: v for k, v in bundled.items() if v}, evidence, sorted(set(missing)))


def sqlite_component(root, inputs, rep):
    name = next((n for n in inputs if n.startswith("expo.modules.sqlite-")), None)
    vendor = root / "node_modules/expo-sqlite/vendor"
    sources = [vendor / "sqlite3/sqlite3.c", vendor / "sqlite3/sqlite3.h"]
    if not all(p.is_file() for p in sources):
        rep.fail("missing vendored SQLite source")
        return
    if set_digest(root / "node_modules", sources) != PINS["sqlite-source"]:
        rep.fail("changed vendored SQLite source")
    version = re.search(r'#define SQLITE_VERSION\s+"([\d.]+)"', sources[1].read_text("utf8", "replace")).group(1)
    blessing = "The author disclaims copyright to this source code" in sources[0].read_text("utf8", "replace")[:200000]
    package = json.loads((root / "node_modules/expo-sqlite/package.json").read_text("utf8"))["version"]
    own = package_notice(root, "expo-sqlite", package)
    for platform in ("android", "ios"):
        evidence, missing, bundled = [], [], {}
        if platform == "android" and name in inputs:
            libs, _ = aar_libs(inputs[name])
            for lib, data in libs.items():
                bundled[lib] = found_code(elf_defined(data))
                if f"{version}".encode() in data:
                    evidence.append(f"{lib} contains SQLite version string {version}, matching vendored source")
                else:
                    missing.append(f"link between {lib} and vendored SQLite {version}")
            if any("SQLCipher" in v for v in bundled.values()):
                missing.append("SQLCipher notice")
        elif platform == "ios":
            evidence.append(f"iOS compiles vendored sqlite3 {version} from source (SQLCipher off by default)")
        else:
            missing.append("Android expo-sqlite input archive")
        if blessing:
            evidence.append("public-domain dedication in vendored sqlite3.c header")
        else:
            missing.append("SQLite dedication text")
        if not own:
            missing.append("expo-sqlite package notice")
        rep.add("Expo SQLite and SQLite", platform, "evidenced" if not missing else "partial",
                own, {k: v for k, v in bundled.items() if v}, evidence, missing)


def skia(root, rep):
    sets = {"android": ("react-native-skia-android", "libs/arm64-v8a", "skia-android"),
            "ios": ("react-native-skia-apple-ios", "libs", "skia-ios")}
    wrapper = root / "node_modules/@shopify/react-native-skia"
    for platform, (package, sub, pin) in sets.items():
        folder = root / "node_modules" / package
        if platform == "ios":
            libs = sorted(folder.glob("libs/*.xcframework/ios-arm64_arm64e/*.a"))
        else:
            libs = sorted((folder / sub).glob("*.a"))
        all_files = sorted(p for p in folder.rglob("*.a"))
        if not libs:
            rep.fail(f"missing Skia {platform} libraries")
            continue
        if set_digest(root / "node_modules", all_files) != PINS[pin]:
            rep.fail(f"changed Skia {platform} libraries")
        bundled = {}
        for lib in libs:
            codes = found_code(ar_defined(lib.read_bytes()))
            if codes:
                bundled[lib.name] = codes
        version = json.loads((folder / "package.json").read_text("utf8"))["version"]
        own = package_notice(root, package, version)
        evidence = [f"{package} {version}: package.json license field only, no notice file"]
        missing = ["Skia notice (BSD-style per headers; LICENSE file not shipped)"]
        missing += [f"notice for {c} (defined in Skia archive)" for c in sorted({c for v in bundled.values() for c in v})]
        if (wrapper / "LICENSE.md").is_file():
            evidence.append("@shopify/react-native-skia/LICENSE.md covers the wrapper, not Skia")
        rep.add(f"Skia m{version.split('.')[0]}", platform, "missing" if not own else "partial",
                own, bundled, evidence, missing)
    base64 = wrapper / "cpp/api/third_party/base64.h"
    if base64.is_file() and "found in the LICENSE file" in base64.read_text("utf8")[:600]:
        rep.add("Skia wrapper base64", "android, ios", "missing", None, {},
                ["header says BSD-style license found in the LICENSE file"],
                ["the referenced LICENSE file is not in the package"])


def expo_modules(root, rep):
    """Prebuilt Expo module archives: own package notice at the same version."""
    aars = sorted((root / "node_modules").glob("**/local-maven-repo/**/*.aar"))
    tars = sorted((root / "node_modules").glob("**/prebuilds/output/release/xcframeworks/*.tar.gz"))
    android = [p for p in aars if "expo.modules.sqlite" not in p.name]
    for files, platform, pin in ((android, "android", "expo-android"), (tars, "ios", "expo-ios")):
        if set_digest(root / "node_modules", files) != PINS[pin]:
            rep.fail(f"changed Expo {platform} prebuilt modules")
        missing, evidence = [], []
        for path in files:
            package_root = path.parents[[p.name for p in path.parents].index("local-maven-repo") + 1] \
                if platform == "android" else path.parents[4]
            package = package_root.relative_to(root / "node_modules").as_posix()
            if package.startswith("expo/node_modules/"):
                package = package.removeprefix("expo/node_modules/")
                package_root = root / "node_modules/expo/node_modules" / package
            version = json.loads((package_root / "package.json").read_text("utf8"))["version"]
            if platform == "android" and f"-{version}" not in path.name:
                missing.append(f"{path.name} version differs from {package} {version}")
                continue
            files_here = [p for p in package_root.iterdir() if p.is_file() and p.name.lower().startswith("licen")]
            if files_here:
                evidence.append(f"{package} {version}: {files_here[0].name}")
            else:
                missing.append(f"{package} notice")
        rep.add("Expo prebuilt modules", platform, "evidenced" if not missing else "partial",
                None, {}, evidence, missing)


def billing(root, inputs, rep):
    name = next((n for n in inputs if n.startswith("billing-") and n.endswith(".aar")), None)
    if not name:
        return
    with ZipFile(inputs[name]) as z:
        index = json.loads(z.read("third_party_licenses.json"))
    rep.add("Google Play Billing", "android", "evidenced", None, {},
            [f"{name}: third_party_licenses.txt with {len(index)} indexed components"],
            ["check bundled classes against the index after Gradle resolution"])
    pom = next((n for n in inputs if n.startswith("purchases-") and n.endswith(".pom") and "hybrid" not in n), None)
    if pom:
        tree = ET.parse(inputs[pom]).getroot()
        deps = []
        for d in tree.findall("{*}dependencies/{*}dependency"):
            scope = d.findtext("{*}scope")
            if scope in (None, "compile", "runtime") and d.findtext("{*}optional") != "true":
                deps.append(f"{d.findtext('{*}groupId')}:{d.findtext('{*}artifactId')}:{d.findtext('{*}version')}")
        local = [d for d in deps if any(n.startswith(d.split(':')[1] + "-") for n in inputs)]
        rep.add("RevenueCat Android dependencies", "android", "missing input", None, {},
                [f"{pom} declares {len(deps)} runtime dependencies"],
                [f"input not present: {d}" for d in deps if d not in local])


def ios_downloads(root, rep):
    rn = root / "node_modules/react-native"
    declared = []
    if (rn / "sdks/hermes-engine/hermes-engine.podspec").is_file():
        declared.append("Hermes iOS framework (hermes-engine podspec downloads it)")
    if (rn / "scripts/cocoapods/rndependencies.rb").is_file():
        declared.append("ReactNativeDependencies prebuilt (Folly, glog, Boost, fmt, double-conversion, fast_float)")
    pods = (root / "ios/Pods").is_dir() and (root / "ios/Podfile.lock").is_file()
    rep.add("iOS CocoaPods inputs", "ios", "missing input" if not pods else "unchecked", None, {},
            ["declared by local podspecs and scripts in react-native"],
            [f"not verified: {d}" for d in declared] + (["ios/Pods and Podfile.lock"] if not pods else ["review resolved Pod notices"]))


def conditional(root, rep):
    """The vector extension ships only when the app enables it."""
    files = sorted((root / "node_modules/expo-sqlite/android/vec").rglob("*.so")) + \
        sorted((root / "node_modules/expo-sqlite/ios/vec.xcframework").rglob("*"))
    files = [p for p in files if p.is_file()]
    if set_digest(root / "node_modules", files) != PINS["sqlite-vec"]:
        rep.fail("changed SQLite vector extension binaries")
    if not (root / "app.json").is_file():
        rep.fail("missing app.json")
        return
    plugins = json.loads((root / "app.json").read_text("utf8"))["expo"].get("plugins", [])
    enabled = set()
    for plugin in plugins:
        if isinstance(plugin, list) and len(plugin) > 1 and plugin[0] == "expo-sqlite":
            options = plugin[1]
            for os in ("android", "ios"):
                flag = options.get(os, {}).get("withSQLiteVecExtension", options.get("withSQLiteVecExtension", False))
                if not isinstance(flag, bool):
                    rep.fail(f"invalid sqlite-vec flag for {os}")
                if flag:
                    enabled.add(os)
    rep.add("SQLite vector extension", "android, ios", "missing" if enabled else "not shipped", None, {},
            ["expo-sqlite adds it only when expo.sqlite.withSQLiteVecExtension is true",
             "app.json " + ("enables it on " + ", ".join(sorted(enabled)) if enabled else "does not enable it")],
            ["notice for sqlite-vec"] if enabled else [])


CLAIMED = (r"^react-native-skia-(android|apple-ios)/libs/", r"^react-native-skia-apple-(macos|tvos)/",
           r"/local-maven-repo/", r"/prebuilds/output/", r"^expo-sqlite/(android/vec|ios/vec\.xcframework)(/|$)",
           r"gradle-wrapper\.jar$", r"^expo/template\.tgz$")


def unclaimed(root, rep):
    """Any new prebuilt native file in node_modules must be classified here first."""
    base = root / "node_modules"
    for path in base.rglob("*"):
        if path.suffix not in (".so", ".a", ".aar", ".dylib", ".framework", ".xcframework"):
            continue
        if any(part in ("__tests__", "test", "tests") for part in path.relative_to(base).parts[:-1]):
            continue
        name = path.relative_to(base).as_posix()
        if not any(re.search(p, name) for p in CLAIMED):
            rep.fail(f"unclaimed prebuilt binary: {name}")


def pins(root):
    nm = root / "node_modules"
    vendor = nm / "expo-sqlite/vendor/sqlite3"
    vec = [p for p in sorted((nm / "expo-sqlite/android/vec").rglob("*.so")) +
           sorted((nm / "expo-sqlite/ios/vec.xcframework").rglob("*")) if p.is_file()]
    return {
        "skia-android": set_digest(nm, (nm / "react-native-skia-android").rglob("*.a")),
        "skia-ios": set_digest(nm, (nm / "react-native-skia-apple-ios").rglob("*.a")),
        "sqlite-source": set_digest(nm, [vendor / "sqlite3.c", vendor / "sqlite3.h"]),
        "expo-android": set_digest(nm, [p for p in nm.glob("**/local-maven-repo/**/*.aar")
                                        if "expo.modules.sqlite" not in p.name]),
        "expo-ios": set_digest(nm, nm.glob("**/prebuilds/output/release/xcframeworks/*.tar.gz")),
        "sqlite-vec": set_digest(nm, vec),
    }


def run(root=ROOT, cache=None):
    rep = Report()
    cache = cache or root / ".cache/android-inputs"
    inputs = locked_inputs(root, cache, rep)
    android_prebuilts(root, inputs, rep)
    sqlite_component(root, inputs, rep)
    skia(root, rep)
    billing(root, inputs, rep)
    expo_modules(root, rep)
    ios_downloads(root, rep)
    conditional(root, rep)
    unclaimed(root, rep)
    return rep


def main(argv=None):
    parser = ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--cache", type=Path, help="Android input cache (default .cache/android-inputs)")
    parser.add_argument("--json", type=Path, help="write the report as JSON")
    parser.add_argument("--gate", action="store_true", help="exit 3 while shipped code lacks a traceable notice")
    parser.add_argument("--pins", action="store_true", help="print current combined digests and exit")
    args = parser.parse_args(argv)
    root = args.root.resolve()
    if args.pins:
        print(json.dumps(pins(root), indent=2))
        return 0
    rep = run(root, args.cache.resolve() if args.cache else None)
    for row in rep.rows:
        print(f"[{row['status']}] {row['component']} ({row['platform']})")
        for line in row["evidence"]:
            print("   evidence:", line)
        for lib, codes in row["bundled_code"].items():
            print(f"   defines: {lib}: {', '.join(codes)}")
        for line in row["missing"]:
            print("   open:", line)
    for line in rep.integrity:
        print("INPUT:", line)
    open_rows = [r for r in rep.rows if r["status"] not in ("evidenced", "not shipped") or r["missing"]]
    print(f"{len(rep.rows)} components, {len(open_rows)} open, {len(rep.integrity)} input problems")
    if args.json:
        args.json.write_text(json.dumps(dict(components=rep.rows, input_problems=rep.integrity), indent=2) + "\n",
                             encoding="utf8")
    if rep.integrity:
        return 1
    return 3 if args.gate and open_rows else 0


if __name__ == "__main__":
    sys.exit(main())
