"""Build twice, inspect an isolated extraction and exercise the rejection boundary."""
import hashlib
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "tools"))
from pack import package


def sha(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check(export, out):
    archive = package(export, out)
    digest = sha(archive)
    assert archive.with_suffix(".sha256").read_text().split()[0] == digest
    assert sha(package(export, out)) == digest, "Non-reproducible package"
    game = out / "separate"
    with ZipFile(archive) as z:
        z.extractall(game)
    for path in [*game.rglob("*.ts"),game / "tools/host.mjs",game / "docs/credits.md",game / "web/privacy.html",
                 game / "web/delete-account.html",game / "web/notice.css"]:
        assert b"\r\n" not in path.read_bytes(), f"Checkout-specific line endings in {path}"
    for path in ("tools/host.mjs", "tools/webTransfer.mjs", "server/crossing.ts", "server/looks.ts", "server/rooms.ts",
                 "PLAY.md", "docs/credits.md", "web/privacy.html", "web/delete-account.html"):
        assert (game / path).is_file(), path
    assert not (game / "node_modules").exists()
    # Resolve and load the host's entire static dependency graph without binding a port.
    probe = """import {coding} from './tools/webTransfer.mjs'
import {createLocal} from './server/local.ts'
import {createGifts} from './server/gifts.ts'
import {createCrossings} from './server/crossing.ts'
import {createRooms} from './server/rooms.ts'
const local=createLocal()
createRooms({looks: local.looks})
createGifts({local})
createCrossings({local})"""
    subprocess.run(["node", "--no-warnings", "--input-type=module", "-e", probe], cwd=game, check=True)
    with TemporaryDirectory(dir=root / ".cache") as scratch:
        web = Path(scratch)
        (web / "_expo").mkdir()
        (web / "index.html").write_text("<html></html>")
        js = web / "_expo" / "player.js"
        (web / "canvaskit.wasm").write_bytes(b"")
        for data in ["https://sample-test.supabase.co", "test_fixture", "127.0.0.1:8188", "sb_secret_" + "0" * 36, ""]:
            js.write_text(data)
            if not data:
                js.rename(js.with_suffix(".map"))
            try:
                package(web, out)
            except ValueError:
                pass
            else:
                raise AssertionError("Accepted a test fixture, credential pattern or source map")
            assert sha(archive) == digest
            assert {p.name for p in out.iterdir()} == {"separate", archive.name, archive.with_suffix(".sha256").name}
    print("PASS deterministic archive, isolated host imports and five rejected inputs")


if __name__ == "__main__":
    with TemporaryDirectory() as temporary:
        check(sys.argv[1], Path(temporary))
