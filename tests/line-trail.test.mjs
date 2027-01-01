import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { line, solveLine, extendPathToCell, clearPath, undoStep, isOrthogonalNeighbor } from '../packages/game-core/line.ts'
import {
  SLIP_CUT,
  beginStroke,
  canRestore,
  ghostTrail,
  restoreAfterClear,
  restoreAfterStroke,
  sameLine,
  trackStroke,
} from '../packages/game-core/lineTrail.ts'

const DIFFS = ['easy', 'medium', 'hard']
const SEEDS = 150

// Drive a stroke exactly as Line.tsx does: begin, apply core results, track, end.
function stroke(round, path, cells) {
  let s = beginStroke(path)
  let cur = path
  for (const cell of cells) {
    const res = extendPathToCell(round, cur, cell)
    if (res.action === 'blocked' || res.action === 'noop') continue
    cur = res.path
    s = trackStroke(s, cur)
  }
  return { end: cur, offer: restoreAfterStroke(s, cur) }
}

const replay = (round, cells) => cells.slice(1).reduce((p, c) => extendPathToCell(round, p, c).path, clearPath(round))

function slips(round, prefix) {
  const head = prefix[prefix.length - 1]
  const out = []
  for (let cell = 0; cell < round.rows * round.cols; cell++) {
    const idx = prefix.indexOf(cell)
    if (idx !== -1 && idx < prefix.length - 2 && isOrthogonalNeighbor(round.cols, round.rows, head, cell)) out.push(cell)
  }
  return out
}

// The first solution prefix at or after `from` squares whose head has a slip cell.
function slipAt(round, sol, from) {
  for (let len = from; len < sol.length; len++) {
    const prefix = sol.slice(0, len)
    const cell = slips(round, prefix)[0]
    if (cell !== undefined) return { prefix, slip: cell }
  }
  throw new Error('no slip on this board')
}

test('every one-cell slip on real boards is offered back exactly, and replays legally', () => {
  let checked = 0, continued = 0
  for (const difficulty of DIFFS) {
    for (let seed = 0; seed < SEEDS; seed++) {
      const round = line.generate(seed, difficulty, 'en', 'endless')
      const sol = solveLine(round)
      for (let i = 2; i < sol.length - 1; i++) {
        const prefix = sol.slice(0, i + 1)
        for (const slip of slips(round, prefix)) {
          // Draw the last two squares and slip in the same stroke.
          const { end, offer } = stroke(round, prefix.slice(0, -2), [prefix.at(-2), prefix.at(-1), slip])
          assert.ok(offer, `${difficulty}/${seed} step ${i} slip ${slip}`)
          assert.ok(offer.restored >= SLIP_CUT)
          assert.deepEqual([...offer.line], prefix)
          assert.equal(offer.dropped, 0)
          assert.ok(canRestore(offer, end))
          assert.deepEqual(replay(round, offer.line), prefix)
          // The finger keeps moving after the slip: still the same line comes back.
          const back = extendPathToCell(round, end, prefix.at(-1))
          if (back.action === 'advance') {
            const more = stroke(round, prefix.slice(0, -1), [prefix.at(-1), slip, prefix.at(-1)])
            if (more.offer) {
              assert.deepEqual([...more.offer.line], prefix)
              assert.equal(more.offer.dropped, more.end.length - more.offer.fork)
              continued++
            }
          }
          checked++
        }
      }
    }
  }
  assert.ok(checked > 9000, String(checked))
  assert.ok(continued > 0)
})

test('restoring and finishing scores exactly like an uninterrupted solve', () => {
  for (const difficulty of DIFFS) {
    for (let seed = 0; seed < 40; seed++) {
      const round = line.generate(seed, difficulty, 'en', 'daily')
      const sol = solveLine(round)
      const mid = Math.floor(sol.length * 0.6)
      const prefix = sol.slice(0, mid + 1)
      const slip = slips(round, prefix)[0]
      if (slip === undefined) continue
      const { end, offer } = stroke(round, prefix.slice(0, -1), [prefix.at(-1), slip])
      assert.ok(canRestore(offer, end))
      const finished = replay(round, [...offer.line, ...sol.slice(mid + 1)])
      for (const elapsedMs of [4000, 20000, 61000]) {
        const a = { round, moves: { path: finished }, elapsedMs }
        const b = { round, moves: { path: sol }, elapsedMs }
        assert.ok(line.validate(a))
        assert.equal(line.score(a), line.score(b))
      }
    }
  }
})

test('deliberate short steps back, forward strokes and overtaking strokes offer nothing', () => {
  const round = line.generate(25, 'easy', 'en', 'endless')
  const sol = solveLine(round)
  const prefix = sol.slice(0, 12)
  assert.equal(stroke(round, prefix, [sol[12], sol[13], sol[14]]).offer, null)
  assert.equal(stroke(round, prefix, [prefix.at(-2)]).offer, null)
  assert.equal(stroke(round, prefix, [prefix.at(-2), prefix.at(-3)]).offer, null)
  // A third step back is a real cut of 3.
  assert.equal(stroke(round, prefix, [prefix.at(-2), prefix.at(-3), prefix.at(-4)]).offer?.restored, 3)
  // A stroke that cuts and then draws past its own longest line leaves nothing to restore.
  const cut = stroke(round, prefix, [prefix[5], ...sol.slice(6, 16)])
  assert.equal(cut.offer, null)
  assert.deepEqual(cut.end, sol.slice(0, 16))
  // The single-step undo in the core is untouched.
  assert.deepEqual(undoStep(round, prefix), prefix.slice(0, -1))
})

test('Clear can be restored once it removes three or more squares', () => {
  const round = line.generate(25, 'easy', 'en', 'endless')
  const sol = solveLine(round)
  assert.equal(restoreAfterClear(sol.slice(0, 3), clearPath(round)), null)
  const offer = restoreAfterClear(sol.slice(0, 11), clearPath(round))
  assert.deepEqual([...offer.line], sol.slice(0, 11))
  assert.equal(offer.restored, 10)
  assert.equal(offer.fork, 1)
  assert.ok(canRestore(offer, clearPath(round)))
  assert.ok(!canRestore(offer, sol.slice(0, 2)))
  assert.deepEqual(ghostTrail(offer), sol.slice(0, 11))
})

test('the offer lapses as soon as the board shows a different line', () => {
  const round = line.generate(7, 'medium', 'en', 'endless')
  const sol = solveLine(round)
  const { prefix, slip } = slipAt(round, sol, 20)
  const { end, offer } = stroke(round, prefix, [slip])
  assert.ok(canRestore(offer, end))
  assert.ok(!canRestore(offer, [...end, 999]))
  assert.ok(!canRestore(offer, end.slice(0, -1)))
  assert.ok(!canRestore(null, end))
  assert.ok(sameLine([...end], end))
})

test('the ghost starts where the lines part and follows real grid steps', () => {
  for (let seed = 0; seed < 60; seed++) {
    const round = line.generate(seed, 'hard', 'en', 'war')
    const sol = solveLine(round)
    const prefix = sol.slice(0, 35)
    const slip = slips(round, prefix)[0]
    if (slip === undefined) continue
    const { offer } = stroke(round, prefix, [slip])
    const ghost = ghostTrail(offer)
    assert.equal(ghost[0], offer.line[offer.fork - 1])
    assert.equal(ghost.at(-1), prefix.at(-1))
    assert.equal(ghost.length, offer.restored + 1)
    for (let i = 1; i < ghost.length; i++) assert.ok(isOrthogonalNeighbor(round.cols, round.rows, ghost[i - 1], ghost[i]))
  }
})

test('the helper only remembers drawn lines: no solver, no board search, frozen results', () => {
  const src = readFileSync(new URL('../packages/game-core/lineTrail.ts', import.meta.url), 'utf8')
  assert.ok(!/^\s*import\b/m.test(src), 'lineTrail.ts imports nothing')
  assert.ok(!/solve|waypoint|wall/i.test(src.replace(/\/\/.*$/gm, '')), 'no board knowledge in code')
  const round = line.generate(3, 'easy', 'en', 'endless')
  const sol = solveLine(round)
  const { prefix, slip } = slipAt(round, sol, 12)
  const a = stroke(round, prefix, [slip])
  const b = stroke(round, prefix, [slip])
  assert.deepEqual(a.offer, b.offer)
  assert.ok(Object.isFrozen(a.offer) && Object.isFrozen(a.offer.line))
})
