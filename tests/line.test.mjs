import test from 'node:test'
import assert from 'node:assert/strict'
import { dailySeed } from '../packages/game-core/common.ts'
import {
  LINE_SPECS,
  clearPath,
  extendPathToCell,
  hasWall,
  isPathComplete,
  line,
  nextWaypointIndex,
  solveLine,
  stepDirection,
  undoStep,
} from '../packages/game-core/line.ts'

const LOCALES = ['en', 'bs', 'hr', 'sr']
const DIFFS = ['easy', 'medium', 'hard']
const MODES = ['daily', 'endless', 'duel', 'war']

test('daily seed determinism and language-independent geometry', () => {
  assert.equal(dailySeed('line', '2026-12-31'), dailySeed('line', '2026-12-31'))
  assert.notEqual(dailySeed('line', '2026-12-31'), dailySeed('line', '2027-01-01'))

  const base = line.generate(dailySeed('line', '2026-12-31'), 'medium', 'en', 'daily')
  for (const locale of LOCALES) {
    const other = line.generate(dailySeed('line', '2026-12-31'), 'medium', locale, 'daily')
    assert.equal(other.rows, base.rows)
    assert.equal(other.cols, base.cols)
    assert.deepEqual(other.waypoints, base.waypoints)
    assert.deepEqual(other.walls, base.walls)
    assert.equal(other.parTimeMs, base.parTimeMs)
    assert.equal(other.locale, locale)
  }
})

test('12,000 machine-checked solvable boards across all 4 locales, 3 difficulties, 4 modes', () => {
  const start = performance.now()
  let count = 0

  for (const locale of LOCALES) {
    for (let i = 0; i < 3000; i++) {
      const difficulty = DIFFS[i % 3]
      const mode = MODES[i % 4]
      const seed = i + (locale.charCodeAt(0) * 10000)
      const round = line.generate(seed, difficulty, locale, mode)
      const spec = LINE_SPECS[difficulty]

      assert.deepEqual(round, line.generate(seed, difficulty, locale, mode))
      assert.equal(round.rows, spec.rows)
      assert.equal(round.cols, spec.cols)
      assert.equal(round.calm, false)
      assert.equal(round.parTimeMs, spec.parTimeMs)
      assert.equal(round.waypoints.length, spec.waypoints)
      assert.ok(round.walls.length >= spec.walls && round.walls.length <= spec.walls + 4)

      // Waypoints are distinct & in bounds
      const wpSet = new Set(round.waypoints)
      assert.equal(wpSet.size, round.waypoints.length)
      for (const wp of round.waypoints) {
        assert.ok(Number.isInteger(wp) && wp >= 0 && wp < round.rows * round.cols)
      }

      // Independent machine solver solves from board definition alone
      const sol = solveLine(round, 40000)
      assert.ok(sol !== null, `solveLine failed on seed=${seed} diff=${difficulty} locale=${locale} mode=${mode}`)
      assert.equal(sol.length, round.rows * round.cols)
      assert.equal(line.validate({ round, moves: { path: sol }, elapsedMs: round.parTimeMs }), true)
      assert.equal(line.score({ round, moves: { path: sol }, elapsedMs: round.parTimeMs }), 100)
      count++
    }
  }

  const ms = Math.round(performance.now() - start)
  assert.equal(count, 12000)
  console.log(`Machine-solved ${count} One Line boards in ${ms}ms`)
})

test('scoring formula, cap, calm mode, and anti-cheat', () => {
  const round = line.generate(25, 'easy', 'en', 'daily')
  const sol = solveLine(round)
  assert.ok(sol)

  assert.equal(line.score({ round, moves: { path: sol }, elapsedMs: 0 }), 100)
  assert.equal(line.score({ round, moves: { path: sol }, elapsedMs: round.parTimeMs / 2 }), 100)
  assert.equal(line.score({ round, moves: { path: sol }, elapsedMs: round.parTimeMs }), 100)
  assert.equal(line.score({ round, moves: { path: sol }, elapsedMs: round.parTimeMs * 2 }), 50)
  assert.equal(line.score({ round, moves: { path: sol }, elapsedMs: round.parTimeMs * 4 }), 25)

  // Calm variant scores 100 without time pressure
  const calmRound = line.generate(25, 'medium', 'sr', 'endless', 'calm')
  assert.equal(calmRound.calm, true)
  const calmSol = solveLine(calmRound)
  assert.ok(calmSol)
  assert.equal(line.score({ round: calmRound, moves: { path: calmSol }, elapsedMs: 999999 }), 100)

  // Spoofed client score property is ignored
  const spoofed = { path: sol.slice(0, -1), score: 100 }
  assert.equal(line.validate({ round, moves: spoofed, elapsedMs: 1000 }), false)
  assert.equal(line.score({ round, moves: spoofed, elapsedMs: 1000 }), 0)

  // Size variants override grid dimensions cleanly
  assert.equal(line.generate(7, 'easy', 'en', 'endless', '7x7').rows, 7)
  assert.equal(line.generate(7, 'hard', 'en', 'endless', '5x5').rows, 5)
})

test('negative validation catches every illegal path and tampered round', () => {
  const round = line.generate(17, 'easy', 'en', 'endless')
  const sol = solveLine(round)
  assert.ok(sol)

  // Incomplete path
  assert.equal(line.validate({ round, moves: { path: sol.slice(0, -1) }, elapsedMs: 1000 }), false)
  // Duplicate cell
  const dup = [...sol]
  dup[2] = dup[1]
  assert.equal(line.validate({ round, moves: { path: dup }, elapsedMs: 1000 }), false)
  // Out of bounds / NaN / float
  for (const bad of [-1, 25, 1.5, NaN]) {
    const mutated = [...sol]
    mutated[3] = bad
    assert.equal(line.validate({ round, moves: { path: mutated }, elapsedMs: 1000 }), false)
  }
  // Wrong start / wrong end
  const rev = [...sol].reverse()
  assert.equal(line.validate({ round, moves: { path: rev }, elapsedMs: 1000 }), false)

  // Swap two interior cells (breaks adjacency)
  const swapped = [...sol]
  ;[swapped[1], swapped[4]] = [swapped[4], swapped[1]]
  assert.equal(line.validate({ round, moves: { path: swapped }, elapsedMs: 1000 }), false)

  // Wall crossing rejected
  const [wa, wb] = round.walls[0]
  assert.equal(hasWall(round, wa, wb), true)
  assert.equal(hasWall(round, wb, wa), true)
  const wallBoard = { ...round, walls: [[sol[0], sol[1]]] }
  assert.equal(line.validate({ round: wallBoard, moves: { path: sol }, elapsedMs: 1000 }), false)

  // Out-of-order waypoints rejected
  const swappedWp = [...round.waypoints]
  ;[swappedWp[1], swappedWp[2]] = [swappedWp[2], swappedWp[1]]
  const badOrderRound = { ...round, waypoints: swappedWp }
  assert.equal(line.validate({ round: badOrderRound, moves: { path: sol }, elapsedMs: 1000 }), false)

  // Bad elapsedMs rejected
  for (const badTime of [-1, NaN, Infinity]) {
    assert.equal(line.validate({ round, moves: { path: sol }, elapsedMs: badTime }), false)
  }

  // Tampered round (non-canonical wall) rejected
  const badWallRound = { ...round, walls: [[wb, wa]] }
  assert.equal(line.validate({ round: badWallRound, moves: { path: sol }, elapsedMs: 1000 }), false)
})

test('tactile drag bridging, wall/order blocking, backtrack, keyboard, undo, and clear', () => {
  const round = line.generate(25, 'easy', 'en', 'daily')
  const sol = solveLine(round)
  assert.ok(sol)

  // Start at waypoint #1
  let path = clearPath(round)
  assert.deepEqual(path, [round.waypoints[0]])
  assert.equal(nextWaypointIndex(round, path), 1)

  // Single step advance
  const r1 = extendPathToCell(round, path, sol[1])
  assert.equal(r1.action, 'advance')
  assert.deepEqual(r1.added, [sol[1]])
  path = r1.path

  // Fast-move bridging across 3 cells skipping intermediates
  const jumpTarget = sol[Math.min(4, sol.length - 2)]
  const rJump = extendPathToCell(round, path, jumpTarget)
  assert.equal(rJump.action, 'advance')
  assert.equal(rJump.path.at(-1), jumpTarget)
  assert.ok(rJump.added.length >= 2)
  path = rJump.path

  // Multi-cell backtrack onto sol[1]
  const rBack = extendPathToCell(round, path, sol[1])
  assert.equal(rBack.action, 'backtrack')
  assert.deepEqual(rBack.path, [sol[0], sol[1]])
  assert.ok(rBack.removed.length >= 2)
  path = rBack.path

  // Keyboard stepDirection advance and reverse-to-backtrack
  const dR = Math.floor(sol[2] / round.cols) - Math.floor(sol[1] / round.cols)
  const dC = (sol[2] % round.cols) - (sol[1] % round.cols)
  const rKey = stepDirection(round, path, dR, dC)
  assert.equal(rKey.action, 'advance')
  assert.equal(rKey.path.at(-1), sol[2])
  const rKeyBack = stepDirection(round, rKey.path, -dR, -dC)
  assert.equal(rKeyBack.action, 'backtrack')
  assert.deepEqual(rKeyBack.path, [sol[0], sol[1]])

  // Undo and clear
  assert.deepEqual(undoStep(round, rKey.path), [sol[0], sol[1]])
  assert.deepEqual(undoStep(round, [sol[0]]), [sol[0]])
  assert.deepEqual(clearPath(round), [sol[0]])

  // Wall blocking check on a deterministic miniature 3x3 board
  const mini = {
    seed: 1,
    difficulty: 'easy',
    mode: 'endless',
    locale: 'en',
    calm: false,
    rows: 3,
    cols: 3,
    waypoints: [0, 2, 8],
    walls: [[0, 1]],
    parTimeMs: 10000,
  }
  const blockedWall = extendPathToCell(mini, [0], 1)
  assert.equal(blockedWall.action, 'blocked')
  assert.equal(blockedWall.blockedReason, 'wall')

  // Order blocking check (stepping directly onto #3 before #2)
  const miniOrder = {
    ...mini,
    waypoints: [0, 2, 1],
    walls: [],
  }
  const blockedOrder = extendPathToCell(miniOrder, [0], 1)
  assert.equal(blockedOrder.action, 'blocked')
  assert.equal(blockedOrder.blockedReason, 'order')

  // Complete full path step by step
  let full = clearPath(round)
  for (let i = 1; i < sol.length; i++) {
    const res = extendPathToCell(round, full, sol[i])
    assert.equal(res.action, 'advance')
    full = res.path
  }
  assert.equal(isPathComplete(round, full), true)
})
