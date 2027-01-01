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
    # ZIP-only storage is an implementation detail of the local host.
    # Compare every packed file against the untouched Expo output, including
    # chunks a first visit does not execute.
    compare = """
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {brotliDecompressSync} from 'node:zlib'
import assert from 'node:assert/strict'
const [original, ...names] = process.argv.slice(1)
for(const name of names){
  const plain=readFileSync(join(original,name))
  const dest=join('web',name)
  const packed=name==='canvaskit.wasm'||plain.length>=65536
  const wire=readFileSync(dest+(packed?'.br':''))
  assert.equal(existsSync(dest+(packed?'':'.br')),false,'duplicate representation for '+name)
  assert.ok((packed?brotliDecompressSync(wire):wire).equals(plain),name)
}
"""
    raw = (root / export).resolve()
    scripts = sorted(f.relative_to(raw).as_posix() for f in (raw / "_expo").rglob("*.js"))
    assert scripts
    subprocess.run(["node", "--input-type=module", "-e", compare, str(raw), "canvaskit.wasm", *scripts],
                   cwd=game, check=True)
    # Resolve and load the host's entire static dependency graph without binding a port.
    probe = """import {coding} from './tools/webTransfer.mjs'
import {createLocal} from './server/local.ts'
import {createGifts} from './server/gifts.ts'
import {createCrossings} from './server/crossing.ts'
import {createRooms} from './server/rooms.ts'
import {registry,deal} from './server/registry.ts'
import {localSchedule,localScaleSchedule,readyEditions} from './packages/game-core/currentPlay.ts'
import {freshEdition} from './packages/game-core/currentPlay.ts'
import {revisionOn} from './packages/game-core/scaleRevision.ts'
import {dailySeed,ids} from './packages/game-core/common.ts'
import assert from 'node:assert/strict'
import {dealClue} from './packages/game-core/cluefall.ts'
import {knowledgeQuestions} from './packages/game-core/clueKnowledge.ts'
import {discoveryMatch} from './packages/game-core/rare.ts'
import {circleMove,circleRound} from './packages/game-core/circleTrial.ts'
import {instinctDeal,trialScore,instruments} from './packages/game-core/instinct.ts'
import {readFileSync as readGuide} from 'node:fs'
assert(readGuide('PLAY.md','utf8').includes('one of '+instruments.length+' Instinct trials'))
assert.equal(discoveryMatch('instruments','Шупељка','sr','field-2')?.qid,'wl:supeljka')
assert.equal(discoveryMatch('instruments','Шупељка','sr','field-1'),null)
assert.equal(discoveryMatch('workshop','multimeter','en','field-3')?.qid,'wl:multimeter')
assert.equal(discoveryMatch('workshop','multimeter','en','field-2'),null)
const drawing=Array.from({length:64},(_,i)=>instinctDeal(i,'easy','en','endless','range-2'))
 .flatMap(r=>r.trials).find(t=>t.kind==='circle')
assert(drawing)
const {center,radius}=circleRound(drawing.seed)
const ink=circleMove(Array.from({length:65},(_,i)=>({x:center.x+Math.cos(i*Math.PI/32)*radius,
 y:center.y+Math.sin(i*Math.PI/32)*radius})))
assert.equal(trialScore(drawing,ink),100)
const questions=knowledgeQuestions.map((_,i)=>dealClue(137,i,0,'knowledge').card.answer)
assert.equal(new Set(questions).size,knowledgeQuestions.length)
const local=createLocal({editionSchedule:localSchedule,scaleSchedule:localScaleSchedule})
const day='2028-02-29',active=new Set()
for(const game of ids){
  const edition=freshEdition(game,day)
  if(edition)active.add(edition)
  const ticket={game,edition,day,seed:dailySeed(game,day),difficulty:'medium',locale:'sr',
    mode:'daily',variant:null,scaleRev:game==='scale'?revisionOn(localScaleSchedule,day):undefined}
  assert(deal(registry[game],ticket))
}
assert.deepEqual(active,new Set(readyEditions))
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
    print("PASS deterministic archive, decoded renderer and scripts, isolated host imports and five rejected inputs")


if __name__ == "__main__":
    with TemporaryDirectory() as temporary:
        check(sys.argv[1], Path(temporary))
