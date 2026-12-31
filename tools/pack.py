"""Package a local test build from a clean Expo web export without npm dependencies."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json
import re
import sys

root = Path(__file__).resolve().parents[1]
web = (root / sys.argv[1]).resolve()
if not web.is_relative_to(root / ".cache") or not (web / "index.html").is_file():
    raise ValueError("Pass the relative path to a dedicated Expo web export under .cache")
out = root / "dist"
out.mkdir(exist_ok=True)
target = out / "Witlands-playtest.zip"
sources = [
    "tools/host.mjs", "store/PLAY.md", "store/OBSERVE.md", "art/benchmarks/sizes.json",
    "content/nobody/prompts.json", "content/nobody/rulings.json",
    "content/lockpick/words.json", "content/touchdown/places.json",
    "content/touchdown/LICENSE.md", "content/top/panels.json", "content/lasso/groups.json",
    "docs/credits.md", "content/events/schedule.json",
]
sources += [f"server/{name}.ts" for name in ("local", "contract", "engine", "store", "registry", "rooms", "looks", "gifts", "crossing", "supabase")]
sources += [f.relative_to(root).as_posix() for f in (root / "packages/game-core").glob("*.ts")]
sources += [f.relative_to(root).as_posix() for f in (root / "licenses").glob("*") if f.suffix in (".md",".txt")]
with ZipFile(target, "w", ZIP_DEFLATED, compresslevel=5) as z:
    z.writestr("package.json", json.dumps({"private":True,"type":"module","scripts":{"start":"node tools/host.mjs web auto"}}))
    z.writestr("Play Witlands.cmd", '@echo off\r\ncd /d "%~dp0"\r\nwhere node.exe >nul 2>nul || (echo Install Node.js 24 first. & pause & exit /b 1)\r\nnode.exe tools/host.mjs web auto\r\npause\r\n')
    for name in sorted(sources):
        assert (root/name).resolve().is_relative_to(root)
        if name == "store/PLAY.md":
            z.writestr("PLAY.md", (root/name).read_text("utf8").replace("../docs/credits.md", "docs/credits.md"))
        else:
            z.write(root/name, name.removeprefix("store/"))
    for f in sorted(web.rglob("*")):
        if not f.is_file():
            continue
        dest = f.relative_to(web)
        if not f.resolve().is_relative_to(web) or any(p.startswith(".") for p in dest.parts):
            raise ValueError(dest)
        if f.suffix not in {".wasm",".html",".ico",".json",".css",".mp3",".wav",".webp",".ttf",".js",".png",".woff2",".svg"}:
            raise ValueError(dest)
        if f.suffix==".js" and re.search(rb"https://[a-z0-9]{20}\.supabase\.co|sb_(?:publishable|secret)_[\w-]{12,}", f.read_bytes()):
            raise ValueError("Use an export without a live Supabase configuration")
        z.write(f, "web/"+dest.as_posix())
with ZipFile(target) as z:
    assert z.testzip() is None
    assert len(z.namelist())==len(set(z.namelist()))
    assert all(not n.startswith(("/",".")) and "/." not in n and ":" not in n for n in z.namelist())
    assert "web/canvaskit.wasm" in z.namelist()
    print(len(z.namelist()), "checked files")
digest = hashlib.sha256(target.read_bytes()).hexdigest()
target.with_suffix(".sha256").write_text(digest+"  "+target.name+"\n",encoding="ascii")
print(target.name,target.stat().st_size,digest)
