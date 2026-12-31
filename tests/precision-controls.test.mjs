import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  evaluateAngle,
  evaluateCircle,
  evaluateColor,
  evaluateRound,
  evaluateSlice,
  evaluateStopwatch,
  perfect,
  solveRound,
} from '../packages/game-core/perfect.ts'
import {
  clearPath,
  extendPathToCell,
  line,
  solveLine,
  stepDirection,
  undoStep,
} from '../packages/game-core/line.ts'
import {
  DEG,
  EARTH_KM,
  greatCircleKm,
  touchdown,
  touchdownCards,
  touchdownPlace,
  touchdownPoints,
  unproject,
} from '../packages/game-core/touchdown.ts'
import {
  top,
  topCards,
  topTurns,
  topValue,
} from '../packages/game-core/top.ts'

test('perfect: hardened validation and imperfect input handling without formula drift', () => {
  const round = perfect.generate(42, 'medium', 'en', 'endless', 'circle')
  const moves = solveRound(round)

  // Rejects fractional seed, non-numeric elapsedMs, and malformed calm flag
  assert.equal(perfect.validate({ round: { ...round, seed: 1.5 }, moves, elapsedMs: 1000 }), false)
  assert.equal(perfect.score({ round: { ...round, seed: 1.5 }, moves, elapsedMs: 1000 }), 0)
  assert.equal(perfect.validate({ round, moves, elapsedMs: '1000' }), false)
  assert.equal(perfect.validate({ round: { ...round, calm: 'yes' }, moves, elapsedMs: 1000 }), false)
  assert.equal(perfect.validate({ round, moves: { ...moves, calm: 'yes' }, elapsedMs: 1000 }), false)

  // Imperfect valid circle: 8 identical points -> valid move, score 0
  const dotCircle = { kind: 'circle', points: Array.from({ length: 8 }, () => ({ x: 0.5, y: 0.5 })) }
  const dotEval = evaluateCircle(round.tests[0], dotCircle, 'medium')
  assert.equal(dotEval.score, 0)
  assert.equal(dotEval.feedbackKey, 'incomplete')
  assert.equal(perfect.validate({ round, moves: { tests: [dotCircle, moves.tests[1], moves.tests[2]] }, elapsedMs: 2500 }), true)

  // Collinear line -> valid move, score < 15
  const linePts = { kind: 'circle', points: Array.from({ length: 16 }, (_, i) => ({ x: 0.2 + i * 0.04, y: 0.5 })) }
  const lineEval = evaluateCircle(round.tests[0], linePts, 'medium')
  assert.ok(lineEval.score < 15, `expected <15, got ${lineEval.score}`)

  // Stopwatch boundary parity: exact 7000 -> 100, extremes 100ms & 20000ms -> valid 0
  const swTest = { kind: 'stopwatch', targetMs: 7000, hideAfterMs: 2500 }
  assert.equal(evaluateStopwatch(swTest, { kind: 'stopwatch', stoppedMs: 7000 }, 'medium').score, 100)
  assert.equal(evaluateStopwatch(swTest, { kind: 'stopwatch', stoppedMs: 100 }, 'medium').score, 0)
  assert.equal(evaluateStopwatch(swTest, { kind: 'stopwatch', stoppedMs: 20000 }, 'medium').score, 0)
  assert.equal(evaluateStopwatch(swTest, { kind: 'stopwatch', stoppedMs: 6500 }, 'medium').score,
    Math.round(100 * Math.pow(1 - (500 - 15) / 2100, 1.45)))

  // Slice miss returns 0 without throwing
  const sTest = {
    kind: 'slice',
    material: 'jade',
    vertices: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }],
  }
  assert.equal(evaluateSlice(sTest, { kind: 'slice', a: { x: 0.05, y: 0.05 }, b: { x: 0.95, y: 0.05 } }, 'medium').score, 0)

  // Boundary color HSL (h=360, s=0, l=100) & angle extremes (1°, 179°)
  const cTest = { kind: 'color', target: { h: 120, s: 60, l: 45 }, start: { h: 20, s: 40, l: 60 }, memorizeMs: 3000 }
  const cEv = evaluateColor(cTest, { kind: 'color', guess: { h: 360, s: 0, l: 100 } }, 'hard')
  assert.ok(Number.isInteger(cEv.score) && cEv.score >= 0 && cEv.score <= 100)

  const aTest = { kind: 'angle', targetDeg: 90, startDeg: 40, referenceBaseDeg: 0, playerBaseDeg: 90 }
  assert.equal(evaluateAngle(aTest, { kind: 'angle', angleDeg: 1 }, 'medium').score, 0)
  assert.equal(evaluateAngle(aTest, { kind: 'angle', angleDeg: 179 }, 'medium').score, 0)
  assert.equal(evaluateAngle(aTest, { kind: 'angle', angleDeg: 80 }, 'medium').score,
    Math.round(100 * Math.pow(1 - (10 - 0.5) / 32, 1.15)))

  // evaluateRound average parity
  const full = evaluateRound({ round, moves, elapsedMs: 3000 })
  assert.equal(full.valid, true)
  assert.equal(full.score, 100)
})

test('line: hardened metadata validation and control/bridging edge cases', () => {
  const round = line.generate(25, 'easy', 'en', 'daily')
  const sol = solveLine(round)
  assert.ok(sol)

  // Hardened round metadata rejects forged calm flag, float seed, bad difficulty/mode/locale
  for (const badRound of [
    { ...round, calm: 'yes' },
    { ...round, calm: 1 },
    { ...round, seed: 25.5 },
    { ...round, difficulty: 'extreme' },
    { ...round, mode: 'blitz' },
    { ...round, locale: 'fr' },
  ]) {
    assert.equal(line.validate({ round: badRound, moves: { path: sol }, elapsedMs: 999999 }), false)
    assert.equal(line.score({ round: badRound, moves: { path: sol }, elapsedMs: 999999 }), 0)
  }

  // Malformed moves rejected
  for (const badMoves of [null, {}, { path: null }, { path: sol.map(String) }]) {
    assert.equal(line.validate({ round, moves: badMoves, elapsedMs: round.parTimeMs }), false)
  }

  // Formula parity: 100 at par or faster, 50 at 2x par, 100 in calm regardless of elapsed
  assert.equal(line.score({ round, moves: { path: sol }, elapsedMs: round.parTimeMs * 0.5 }), 100)
  assert.equal(line.score({ round, moves: { path: sol }, elapsedMs: round.parTimeMs }), 100)
  assert.equal(line.score({ round, moves: { path: sol }, elapsedMs: round.parTimeMs * 2 }), 50)
  const calmRound = line.generate(25, 'easy', 'sr', 'endless', 'calm')
  const calmSol = solveLine(calmRound)
  assert.ok(calmSol)
  assert.equal(line.score({ round: calmRound, moves: { path: calmSol }, elapsedMs: 600_000 }), 100)

  // Backtrack, undo-at-start noop, and fast-move bridging around walls
  const start = clearPath(round)
  assert.deepEqual(undoStep(round, start), start)
  const outOfBoundsStep = stepDirection(round, [0], -1, 0)
  assert.equal(outOfBoundsStep.action, 'blocked')

  const walled = {
    seed: 9,
    difficulty: 'easy',
    mode: 'endless',
    locale: 'en',
    calm: false,
    rows: 3,
    cols: 3,
    waypoints: [0, 8],
    walls: [[0, 1]],
    parTimeMs: 10000,
  }
  const direct = extendPathToCell(walled, [0], 1)
  assert.equal(direct.action, 'blocked')
  assert.equal(direct.blockedReason, 'wall')
  // Fast drag to 2 skips past blocked (0,1) via BFS around (0 -> 3 -> 4 -> 1 -> 2)
  const detour = extendPathToCell(walled, [0], 2)
  assert.equal(detour.action, 'advance')
  assert.equal(detour.path.at(-1), 2)
  // Backtracking to start resets cleanly
  const back = extendPathToCell(walled, detour.path, 0)
  assert.equal(back.action, 'backtrack')
  assert.deepEqual(back.path, [0])
})

test('touchdown: geography edge cases, validation and exact formula parity', () => {
  const round = touchdown.generate(25, 'hard', 'sr', 'endless')
  const place = touchdownPlace(round)

  // Dateline wrap & poles & antipode
  assert.ok(Math.abs(greatCircleKm({ lat: 0, lon: 179.9 }, { lat: 0, lon: -179.9 }) - 0.2 * DEG * EARTH_KM) < 1e-6)
  assert.ok(Math.abs(greatCircleKm({ lat: 90, lon: 0 }, { lat: -90, lon: 180 }) - Math.PI * EARTH_KM) < 1e-6)
  assert.ok(greatCircleKm({ lat: 90, lon: -45 }, { lat: 90, lon: 135 }) < 1e-9)

  // Exact scoring formula parity
  for (const km of [0, 250, 1500, 4500]) {
    assert.equal(touchdownPoints(km), Math.round(100 * Math.exp(-km / 1500)))
  }
  const exact = unproject(round.start, 0, 0)
  assert.ok(exact)
  assert.equal(touchdown.score({ round, moves: place.lat === exact.lat && place.lon === exact.lon ? exact : { lat: place.lat, lon: place.lon }, elapsedMs: 1200 }), 100)

  // Extra-key move and fractional elapsedMs rejected
  assert.equal(touchdown.validate({ round, moves: { lat: 10, lon: 20, extra: 1 }, elapsedMs: 1200 }), false)
  assert.equal(touchdown.validate({ round, moves: { lat: 10, lon: 20 }, elapsedMs: 12.5 }), false)
  assert.deepEqual(touchdownCards(round, { lat: 95, lon: 0 }), [])
})

test('top: early miss termination, elapsedMs floor, value formatting and Atlas scoping', () => {
  const round = top.generate(27, 'hard', 'sr', 'endless')
  const turns = topTurns(round)
  const correctPicks = turns.map((t) => t.winner)

  // Perfect 10-pick run
  assert.equal(top.validate({ round, moves: { picks: correctPicks }, elapsedMs: 600 }), true)
  assert.equal(top.score({ round, moves: { picks: correctPicks }, elapsedMs: 600 }), 100)
  // Below 60ms per pick rejected
  assert.equal(top.validate({ round, moves: { picks: correctPicks }, elapsedMs: 599 }), false)
  assert.equal(top.score({ round, moves: { picks: correctPicks }, elapsedMs: 599 }), 0)

  // Imperfect early miss at pick 3 -> score 30, 5 cards (sequence[0..4])
  const missAt3 = [...correctPicks.slice(0, 3), 1 - correctPicks[3]]
  assert.equal(top.validate({ round, moves: { picks: missAt3 }, elapsedMs: 1000 }), true)
  assert.equal(top.score({ round, moves: { picks: missAt3 }, elapsedMs: 1000 }), 30)
  const cards = topCards(round, { picks: missAt3 })
  assert.equal(cards.length, 5)
  assert.ok(cards.every((c) => c.id.startsWith('top-views-')))

  // Value formatting parity
  assert.equal(topValue('birth', 1961), '1961')
  assert.equal(topValue('area', 123456), '123\u2009456 km²')
  assert.equal(topValue('mass', 12), '≈12 Da')
})
