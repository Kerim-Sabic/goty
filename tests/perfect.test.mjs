import test from 'node:test'
import assert from 'node:assert/strict'
import { dailySeed } from '../packages/game-core/common.ts'
import {
  NON_TIMER_KINDS,
  STOPWATCH_TARGET_MS,
  TEST_KINDS,
  calmSeed,
  effectiveTests,
  evaluateAngle,
  evaluateCircle,
  evaluateColor,
  evaluateRound,
  evaluateSlice,
  evaluateStopwatch,
  findHalfSplitLine,
  isStrictlyConvexCCW,
  perfect,
  polygonArea,
  solveRound,
} from '../packages/game-core/perfect.ts'

function circlePoints(cx, cy, rx, ry, count, turns = 1, start = 0, wobble = 0) {
  const pts = []
  for (let i = 0; i <= count; i++) {
    const t = i / count
    const theta = start + t * turns * Math.PI * 2
    const wr = wobble ? 1 + wobble * Math.sin(theta * 5) : 1
    pts.push({
      x: cx + Math.cos(theta) * rx * wr,
      y: cy + Math.sin(theta) * ry * wr,
    })
  }
  return pts
}

test('daily seed determinism for perfect', () => {
  assert.equal(dailySeed('perfect', '2026-12-31'), dailySeed('perfect', '2026-12-31'))
  assert.notEqual(dailySeed('perfect', '2026-12-31'), dailySeed('perfect', '2027-01-01'))
  assert.notEqual(calmSeed(42), 42)
  assert.equal(calmSeed(42), calmSeed(42))
})

test('10,000 deterministic, solvable standard Perfect boards', () => {
  const difficulties = ['easy', 'medium', 'hard']
  const modes = ['daily', 'endless', 'duel', 'war']
  const seen = new Set()
  let stopwatchSeen = 0

  for (let i = 0; i < 10000; i++) {
    const diff = difficulties[i % 3]
    const mode = modes[i % 4]
    const round = perfect.generate(i, diff, 'en', mode)
    assert.deepEqual(round, perfect.generate(i, diff, 'en', mode))
    assert.equal(round.calm, false)
    assert.equal(round.tests.length, 3)

    const kinds = new Set()
    for (const t of round.tests) {
      assert.ok(!kinds.has(t.kind), `duplicate kind ${t.kind} on seed ${i}`)
      kinds.add(t.kind)
      seen.add(t.kind)
      if (t.kind === 'stopwatch') {
        stopwatchSeen++
        assert.equal(t.targetMs, STOPWATCH_TARGET_MS)
        assert.ok(round.calmReplacement && round.calmReplacement.kind !== 'stopwatch')
        assert.ok(!round.tests.some((x) => x.kind === round.calmReplacement.kind))
      }
      if (t.kind === 'slice') {
        assert.ok(t.vertices.length >= 5 && t.vertices.length <= 7)
        assert.ok(isStrictlyConvexCCW(t.vertices), `non-convex slice on seed ${i}`)
        assert.ok(polygonArea(t.vertices) >= 0.1, `small slice area on seed ${i}`)
        for (const v of t.vertices) {
          assert.ok(v.x >= 0.14 && v.x <= 0.86 && v.y >= 0.14 && v.y <= 0.86)
        }
      }
    }

    const moves = solveRound(round)
    const input = { round, moves, elapsedMs: 4200 }
    assert.equal(perfect.validate(input), true, `solveRound invalid on seed ${i}`)
    assert.equal(perfect.score(input), 100, `solveRound score != 100 on seed ${i}`)

    // Runtime calm fallback replaces stopwatch cleanly
    if (kinds.has('stopwatch')) {
      const calmMoves = solveRound(round, true)
      const active = effectiveTests(round, true)
      assert.ok(active.every((t) => t.kind !== 'stopwatch'))
      const calmInput = { round, moves: calmMoves, elapsedMs: 4200 }
      assert.equal(perfect.validate(calmInput), true, `runtime calm invalid on seed ${i}`)
      assert.equal(perfect.score(calmInput), 100, `runtime calm score != 100 on seed ${i}`)
    }
  }

  assert.equal(seen.size, TEST_KINDS.length)
  assert.ok(stopwatchSeen > 5000 && stopwatchSeen < 7000)
})

test('10,000 calm Perfect boards never contain stopwatch and use alternate seed', () => {
  const difficulties = ['easy', 'medium', 'hard']
  const seen = new Set()
  let differentOrderOrContent = 0

  for (let i = 0; i < 10000; i++) {
    const diff = difficulties[i % 3]
    const stdRound = perfect.generate(i, diff, 'en', 'endless')
    const round = perfect.generate(i, diff, 'en', 'endless', 'calm')
    assert.deepEqual(round, perfect.generate(i, diff, 'en', 'endless', 'calm'))
    assert.equal(round.calm, true)
    assert.equal(round.tests.length, 3)

    const kinds = new Set()
    for (const t of round.tests) {
      assert.notEqual(t.kind, 'stopwatch')
      assert.ok(NON_TIMER_KINDS.includes(t.kind))
      assert.ok(!kinds.has(t.kind))
      kinds.add(t.kind)
      seen.add(t.kind)
    }

    if (JSON.stringify(round.tests) !== JSON.stringify(stdRound.tests)) {
      differentOrderOrContent++
    }

    const moves = solveRound(round)
    const input = { round, moves, elapsedMs: 8000 }
    assert.equal(perfect.validate(input), true)
    assert.equal(perfect.score(input), 100)
  }

  assert.equal(seen.size, NON_TIMER_KINDS.length)
  assert.equal(differentOrderOrContent, 10000)
})

test('variant pinning selects requested first craft', () => {
  for (const kind of TEST_KINDS) {
    const round = perfect.generate(17, 'medium', 'en', 'endless', kind)
    assert.equal(round.tests[0].kind, kind)
    const moves = solveRound(round)
    assert.equal(perfect.score({ round, moves, elapsedMs: 1200 }), 100)
  }
})

test('circle scoring: roundness, angular coverage, closure, overtrace, size, and validation', () => {
  const cTest = { kind: 'circle', guideCenter: { x: 0.5, y: 0.5 }, minRadius: 0.14, targetRadius: 0.28 }

  const ideal = evaluateCircle(cTest, { kind: 'circle', points: circlePoints(0.5, 0.5, 0.28, 0.28, 96) }, 'medium')
  assert.equal(ideal.score, 100)
  assert.equal(ideal.roundness, 100)
  assert.equal(ideal.coverage, 100)
  assert.equal(ideal.closure, 100)

  const oval = evaluateCircle(cTest, { kind: 'circle', points: circlePoints(0.5, 0.5, 0.32, 0.19, 96) }, 'medium')
  assert.ok(oval.score < ideal.score)
  assert.ok(oval.roundness < 80)

  const half = evaluateCircle(cTest, { kind: 'circle', points: circlePoints(0.5, 0.5, 0.26, 0.26, 48, 0.5) }, 'medium')
  assert.ok(half.coverage <= 55)
  assert.equal(half.closure, 0)
  assert.equal(half.feedbackKey, 'incomplete')
  assert.ok(half.score < 55 && half.score < ideal.score - 45)

  const openGap = evaluateCircle(cTest, { kind: 'circle', points: circlePoints(0.5, 0.5, 0.26, 0.26, 80, 0.85) }, 'medium')
  assert.ok(openGap.closure < 75)
  assert.ok(openGap.score < ideal.score)

  const overtraced = evaluateCircle(cTest, { kind: 'circle', points: circlePoints(0.5, 0.5, 0.26, 0.26, 200, 2.5) }, 'medium')
  assert.ok(overtraced.coverage < 60)
  assert.ok(overtraced.score < ideal.score)

  const square = evaluateCircle(
    cTest,
    {
      kind: 'circle',
      points: [
        { x: 0.3, y: 0.3 },
        { x: 0.7, y: 0.3 },
        { x: 0.7, y: 0.7 },
        { x: 0.3, y: 0.7 },
        { x: 0.3, y: 0.3 },
        { x: 0.7, y: 0.3 },
        { x: 0.7, y: 0.7 },
        { x: 0.3, y: 0.7 },
      ],
    },
    'medium',
  )
  assert.ok(square.roundness < 80)

  const linePts = Array.from({ length: 16 }, (_, i) => ({ x: 0.2 + i * 0.04, y: 0.5 }))
  const lineEval = evaluateCircle(cTest, { kind: 'circle', points: linePts }, 'medium')
  assert.ok(lineEval.score < 15, `expected line < 15, got ${lineEval.score}`)

  const tiny = evaluateCircle(cTest, { kind: 'circle', points: circlePoints(0.5, 0.5, 0.04, 0.04, 32) }, 'medium')
  assert.ok(tiny.score < 10, `expected tiny < 10, got ${tiny.score}`)
  assert.equal(tiny.tooSmall, true)

  // Validation negatives
  const round = perfect.generate(1, 'medium', 'en', 'endless', 'circle')
  const baseMoves = solveRound(round)
  assert.equal(
    perfect.validate({ round, moves: { tests: [{ kind: 'circle', points: linePts.slice(0, 5) }, baseMoves.tests[1], baseMoves.tests[2]] }, elapsedMs: 1000 }),
    false,
  )
  assert.equal(
    perfect.validate({
      round,
      moves: {
        tests: [{ kind: 'circle', points: [{ x: NaN, y: 0.5 }, ...linePts.slice(1)] }, baseMoves.tests[1], baseMoves.tests[2]],
      },
      elapsedMs: 1000,
    }),
    false,
  )
  assert.equal(
    perfect.validate({
      round,
      moves: {
        tests: [{ kind: 'circle', points: [{ x: 1.5, y: 0.5 }, ...linePts.slice(1)] }, baseMoves.tests[1], baseMoves.tests[2]],
      },
      elapsedMs: 1000,
    }),
    false,
  )
})

test('stopwatch scoring: target 7.00s, symmetry, monotonic decay, and validation', () => {
  const swTest = { kind: 'stopwatch', targetMs: 7000, hideAfterMs: 2500 }
  assert.equal(evaluateStopwatch(swTest, { kind: 'stopwatch', stoppedMs: 7000 }, 'medium').score, 100)
  assert.equal(evaluateStopwatch(swTest, { kind: 'stopwatch', stoppedMs: 6990 }, 'medium').score, 100)
  assert.equal(evaluateStopwatch(swTest, { kind: 'stopwatch', stoppedMs: 7010 }, 'medium').score, 100)

  let prev = 100
  for (const d of [50, 150, 300, 600, 1200, 2100]) {
    const early = evaluateStopwatch(swTest, { kind: 'stopwatch', stoppedMs: 7000 - d }, 'medium').score
    const late = evaluateStopwatch(swTest, { kind: 'stopwatch', stoppedMs: 7000 + d }, 'medium').score
    assert.equal(early, late, `asymmetric stopwatch score at delta ${d}`)
    assert.ok(late <= prev, `non-monotonic stopwatch decay at delta ${d}`)
    prev = late
  }
  assert.equal(prev, 0)

  const round = perfect.generate(2, 'medium', 'en', 'endless', 'stopwatch')
  const baseMoves = solveRound(round)
  for (const bad of [0, -1, NaN, Infinity, 25000]) {
    assert.equal(
      perfect.validate({ round, moves: { tests: [{ kind: 'stopwatch', stoppedMs: bad }, baseMoves.tests[1], baseMoves.tests[2]] }, elapsedMs: 7000 }),
      false,
    )
  }
})

test('slice scoring: 50/50 split, monotonic decay, misses, and validation', () => {
  const sTest = {
    kind: 'slice',
    material: 'terracotta',
    vertices: [
      { x: 0.2, y: 0.2 },
      { x: 0.8, y: 0.2 },
      { x: 0.8, y: 0.8 },
      { x: 0.2, y: 0.8 },
    ],
  }
  const ideal = findHalfSplitLine(sTest.vertices, 0)
  const exact = evaluateSlice(sTest, { kind: 'slice', a: ideal.a, b: ideal.b }, 'medium')
  assert.equal(exact.score, 100)
  assert.equal(exact.crossed, true)
  assert.ok(Math.abs(exact.ratioA - 0.5) < 0.001)

  let prev = 100
  for (const offset of [0.03, 0.08, 0.14, 0.22]) {
    const res = evaluateSlice(
      sTest,
      { kind: 'slice', a: { x: 0.1, y: 0.5 + offset }, b: { x: 0.9, y: 0.5 + offset } },
      'medium',
    )
    assert.ok(res.score < prev)
    prev = res.score
  }

  // Misses completely
  const miss = evaluateSlice(sTest, { kind: 'slice', a: { x: 0.05, y: 0.05 }, b: { x: 0.95, y: 0.05 } }, 'medium')
  assert.equal(miss.crossed, false)
  assert.equal(miss.score, 0)

  // Tiny stub entering polygon (< 45% chord coverage)
  const stub = evaluateSlice(sTest, { kind: 'slice', a: { x: 0.05, y: 0.5 }, b: { x: 0.35, y: 0.5 } }, 'medium')
  assert.equal(stub.crossed, false)
  assert.equal(stub.score, 0)

  const round = perfect.generate(3, 'medium', 'en', 'endless', 'slice')
  const baseMoves = solveRound(round)
  for (const bad of [
    { kind: 'slice', a: { x: 0.5, y: 0.5 }, b: { x: 0.5, y: 0.5 } },
    { kind: 'slice', a: { x: NaN, y: 0.2 }, b: { x: 0.8, y: 0.8 } },
    { kind: 'slice', a: { x: -0.5, y: 0.5 }, b: { x: 0.5, y: 0.5 } },
  ]) {
    assert.equal(
      perfect.validate({ round, moves: { tests: [bad, baseMoves.tests[1], baseMoves.tests[2]] }, elapsedMs: 1000 }),
      false,
    )
  }
})

test('color scoring: Oklab perceptual delta, hue/saturation sensitivity, and validation', () => {
  const cTest = {
    kind: 'color',
    target: { h: 20, s: 80, l: 50 },
    start: { h: 200, s: 40, l: 40 },
    memorizeMs: 3000,
  }
  assert.equal(evaluateColor(cTest, { kind: 'color', guess: { h: 20, s: 80, l: 50 } }, 'medium').score, 100)
  const comp = evaluateColor(cTest, { kind: 'color', guess: { h: 200, s: 80, l: 50 } }, 'medium')
  assert.ok(comp.score <= 15)

  // Oklab perceptual check: same hue shift hurts less at low saturation than high saturation
  const lowS = evaluateColor(
    { ...cTest, target: { h: 120, s: 15, l: 50 } },
    { kind: 'color', guess: { h: 165, s: 15, l: 50 } },
    'medium',
  )
  const highS = evaluateColor(
    { ...cTest, target: { h: 120, s: 85, l: 50 } },
    { kind: 'color', guess: { h: 165, s: 85, l: 50 } },
    'medium',
  )
  assert.ok(lowS.score > highS.score, `expected lowS (${lowS.score}) > highS (${highS.score})`)

  const round = perfect.generate(4, 'medium', 'en', 'endless', 'color')
  const baseMoves = solveRound(round)
  for (const bad of [
    { h: -1, s: 50, l: 50 },
    { h: 361, s: 50, l: 50 },
    { h: 100, s: 105, l: 50 },
    { h: 100, s: 50, l: NaN },
  ]) {
    assert.equal(
      perfect.validate({ round, moves: { tests: [{ kind: 'color', guess: bad }, baseMoves.tests[1], baseMoves.tests[2]] }, elapsedMs: 1000 }),
      false,
    )
  }
})

test('angle scoring: exact, symmetric ±d, monotonic decay, and validation', () => {
  const aTest = { kind: 'angle', targetDeg: 75, startDeg: 130, referenceBaseDeg: 20, playerBaseDeg: 110 }
  assert.equal(evaluateAngle(aTest, { kind: 'angle', angleDeg: 75 }, 'medium').score, 100)

  let prev = 100
  for (const d of [3, 8, 16, 24, 34]) {
    const narrow = evaluateAngle(aTest, { kind: 'angle', angleDeg: 75 - d }, 'medium').score
    const wide = evaluateAngle(aTest, { kind: 'angle', angleDeg: 75 + d }, 'medium').score
    assert.equal(narrow, wide, `asymmetric angle score at delta ${d}`)
    assert.ok(wide <= prev)
    prev = wide
  }
  assert.equal(prev, 0)

  const round = perfect.generate(5, 'medium', 'en', 'endless', 'angle')
  const baseMoves = solveRound(round)
  for (const bad of [0, 180, -10, NaN]) {
    assert.equal(
      perfect.validate({ round, moves: { tests: [{ kind: 'angle', angleDeg: bad }, baseMoves.tests[1], baseMoves.tests[2]] }, elapsedMs: 1000 }),
      false,
    )
  }
})

test('anti-cheat: ignores fake client scores and rejects tampered rounds', () => {
  const round = perfect.generate(99, 'medium', 'en', 'endless', 'angle')
  const worst = {
    tests: [
      { kind: 'angle', angleDeg: round.tests[0].targetDeg > 90 ? 1 : 179, score: 100 },
      solveRound(round).tests[1],
      solveRound(round).tests[2],
    ],
    score: 100,
  }
  const res = evaluateRound({ round, moves: worst, elapsedMs: 5000 })
  assert.equal(res.valid, true)
  assert.ok(res.score < 70, `fake client score should be ignored, got ${res.score}`)
  assert.equal(perfect.score({ round, moves: worst, elapsedMs: 5000 }), res.score)

  // Calm round injected with stopwatch must fail validation
  const calmRound = perfect.generate(12, 'easy', 'en', 'endless', 'calm')
  const tampered = {
    ...calmRound,
    tests: [{ kind: 'stopwatch', targetMs: 7000, hideAfterMs: 2500 }, calmRound.tests[1], calmRound.tests[2]],
  }
  assert.equal(perfect.validate({ round: tampered, moves: solveRound(calmRound), elapsedMs: 2000 }), false)

  // Duplicate test kind rejected
  const dupRound = { ...round, tests: [round.tests[0], round.tests[0], round.tests[2]] }
  assert.equal(perfect.validate({ round: dupRound, moves: solveRound(round), elapsedMs: 2000 }), false)

  // Negative elapsedMs rejected
  assert.equal(perfect.validate({ round, moves: solveRound(round), elapsedMs: -5 }), false)
})
