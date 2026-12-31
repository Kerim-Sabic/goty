"""Package a local test build from a clean Expo web export without npm dependencies."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from tempfile import TemporaryDirectory
import hashlib
import json
import re
import sys

root = Path(__file__).resolve().parents[1]

def member(z, name, data):
    entry = ZipInfo(name)
    entry.create_system = 3
    entry.external_attr = 0o100644 << 16
    z.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=5)

def check_client(data):
    if re.search(rb"https?://[A-Za-z0-9.-]+\.supabase\.co|sb_(?:publishable|secret)_[\w-]{12,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----|playtest-local-fixture|test_fixture|127\.0\.0\.1:8188|(?:appl|goog|rcb|test)_[a-zA-Z0-9]{20,}", data):
        raise ValueError("Build with a clean environment. Connected clients and test fixtures must stay out of the portable archive.")

sources = [
    "tools/host.mjs", "tools/webTransfer.mjs", "store/PLAY.md", "store/OBSERVE.md", "art/benchmarks/sizes.json",
    "content/nobody/prompts.json", "content/nobody/rulings.json",
    "content/lockpick/words.json", "content/touchdown/places.json",
    "content/touchdown/LICENSE.md", "content/top/panels.json", "content/lasso/groups.json",
    "docs/credits.md", "content/events/schedule.json",
]
sources += [f"server/{name}.ts" for name in ("local", "contract", "engine", "store", "registry", "rooms", "looks", "gifts", "crossing", "supabase")]
sources += [f.relative_to(root).as_posix() for f in (root / "packages/game-core").glob("*.ts")]
sources += [f.relative_to(root).as_posix() for f in (root / "licenses").glob("*") if f.suffix in (".md",".txt")]
def package(folder, out=root/"dist"):
    web = (root / folder).resolve()
    if not web.is_relative_to(root / ".cache") or not (web / "index.html").is_file():
        raise ValueError("Pass the relative path to a dedicated Expo web export under .cache")
    out.mkdir(exist_ok=True)
    target = out / "Witlands-playtest.zip"
    # Check the complete candidate before replacing any known working build.
    with TemporaryDirectory(dir=out) as staging:
        pending = Path(staging) / target.name
        with ZipFile(pending, "w") as z:
            member(z, "package.json", json.dumps({"private":True,"type":"module","scripts":{"start":"node tools/host.mjs web auto"}}))
            member(z, "Play Witlands.cmd", '@echo off\r\ncd /d "%~dp0"\r\nwhere node.exe >nul 2>nul || (echo Install Node.js 24 first. & pause & exit /b 1)\r\nnode.exe tools/host.mjs web auto\r\npause\r\n')
            for name in sorted(sources):
                if not (root/name).resolve().is_relative_to(root):
                    raise ValueError(name)
                if name == "store/PLAY.md":
                    member(z, "PLAY.md", (root/name).read_text("utf8").replace("../docs/credits.md", "docs/credits.md"))
                else:
                    # These are all text sources. A second Windows checkout may use
                    # different autocrlf settings from the files used for development.
                    member(z, name.removeprefix("store/"), (root/name).read_bytes().replace(b"\r\n", b"\n"))
            for f in sorted(web.rglob("*")):
                if not f.is_file():
                    continue
                dest = f.relative_to(web)
                if not f.resolve().is_relative_to(web) or any(p.startswith(".") for p in dest.parts):
                    raise ValueError(dest)
                if f.suffix not in {".wasm",".html",".ico",".json",".css",".mp3",".wav",".webp",".ttf",".js",".png",".woff2",".svg"}:
                    raise ValueError(dest)
                data = f.read_bytes()
                # Public notices are copied by Expo directly from the checkout.
                if dest.as_posix() in ("index.html", "privacy.html", "delete-account.html", "notice.css"):
                    data = data.replace(b"\r\n", b"\n")
                if f.suffix in {".js", ".html", ".json"}:
                    check_client(data)
                member(z, "web/"+dest.as_posix(), data)
        with ZipFile(pending) as z:
            files = z.namelist()
            if z.testzip() is not None or len(files) != len(set(n.casefold() for n in files)):
                raise ValueError("Corrupt archive or ambiguous filename")
            if any(n.startswith(("/", ".")) or "/." in n or ":" in n or "\\" in n for n in files):
                raise ValueError("Expected only relative, visible archive paths")
            if "web/canvaskit.wasm" not in files or not any(n.endswith(".js") and n.startswith("web/_expo/") for n in files):
                raise ValueError("Incomplete Expo game export")
            print(len(files), "checked files")
        with pending.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        pending.replace(target)
    target.with_suffix(".sha256").write_text(digest+"  "+target.name+"\n",encoding="ascii")
    print(target.name,target.stat().st_size,digest)
    return target

if __name__ == "__main__":
    package(sys.argv[1])
