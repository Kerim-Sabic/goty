// Private practice. These tests and results never travel in a ticket or save.
import {clamp, points, rng, seedFor} from './common.ts'
import {
  generate, validate, evaluateTest, evaluateStopwatch,
  type CircleEvaluation, type CircleTest, type NonTimerTest,
  type PerfectMove, type PerfectMoves, type PerfectRound, type StopwatchDial, type TestEvaluation,
} from './perfect.ts'

export type PrecisionTest = NonTimerTest | StopwatchDial
export type PrecisionRound = {
  source: PerfectRound
  tests: [PrecisionTest, PrecisionTest, PrecisionTest]
}
export type PracticeEvaluation = TestEvaluation & { guideMiss?: number }

export function precisionTargets(seed: number) {
  const r = rng(seedFor('precision-1', seed))
  const goalMs = 2000 + 500 * Math.floor(21 * r())
  const radius = .20 + .09 * r()
  const pad = radius + .045
  const coordinate = () => pad + (1 - 2 * pad) * r()
  const guide = {x: coordinate(), y: coordinate(), r: radius}
  const angle = Math.round(15 + 153 * r())
  const color = {h: Math.floor(r() * 360), s: Math.round(20 + 70 * r()), l: Math.round(24 + 54 * r())}
  return {goalMs, guide, starts: {angle, color}}
}

export function generatePrecision(seed: number, calm: boolean): PrecisionRound {
  const source = generate(seed, 'medium', 'en', 'endless', calm ? 'calm' : undefined)
  const {goalMs, guide, starts} = precisionTargets(seed)
  const tests = source.tests.map((t): PrecisionTest => {
    switch (t.kind) {
      case 'circle': return {...t, guideCenter: {x: guide.x, y: guide.y}, targetRadius: guide.r}
      // Count the first second, then hide the hand and silence its tick before the shortest goal.
      case 'stopwatch': return {...t, targetMs: goalMs, hideAfterMs: 1250}
      case 'color': return {...t, start: starts.color}
      case 'angle': return {...t, startDeg: starts.angle}
      case 'slice': return t
    }
  })
  return {source, tests: tests as PrecisionRound['tests']}
}

export function guideError(test: CircleTest, e: CircleEvaluation) {
  const {x,y} = test.guideCenter
  return (Math.hypot(e.fitted.cx - x, e.fitted.cy - y) + Math.abs(e.fitted.r - test.targetRadius)) / test.targetRadius
}

export function circleFit(guideMiss: number) {
  return clamp(1 - (guideMiss / .46) ** 3, 0, 1)
}

// Soft near the target, then a fast drop. Keep a perfect mark for exact work.
export function precisionMark(e: TestEvaluation, guideMiss = 0) {
  let fraction = 0
  switch (e.kind) {
    case 'angle': fraction = Math.max(0, Math.abs(e.diffDeg) - .5) / 19; break
    case 'slice': fraction = e.crossed ? Math.abs(e.ratioA - .5) / .185 : 1; break
    case 'color': fraction = Math.max(0, e.deltaE - .006) / .181; break
    case 'stopwatch': fraction = Math.max(0, Math.abs(e.diffMs) - 15) / 1500; break
    case 'circle': return Math.min(e.score === 100 && guideMiss <= .025 ? 100 : 99,
      points(e.score * circleFit(guideMiss)))
  }
  return Math.min(e.score === 100 ? 100 : 99, points(100 * clamp(1 - fraction ** 3, 0, 1)))
}

export function precisionEvaluation(test: PrecisionTest, move: PerfectMove): PracticeEvaluation {
  if (test.kind !== move.kind) throw new Error('Wrong craft')
  const e = test.kind === 'stopwatch' && move.kind === 'stopwatch'
    ? evaluateStopwatch(test, move, 'medium')
    : test.kind !== 'stopwatch' ? evaluateTest(test, move, 'medium') : null
  if (!e) throw new Error('Missing craft')
  return gradePrecision(test, e)
}

export function gradePrecision(test: PrecisionTest, e: TestEvaluation): PracticeEvaluation {
  if (e.kind !== test.kind) throw new Error('Wrong craft')
  const guideMiss = test.kind === 'circle' && e.kind === 'circle' ? guideError(test, e) : undefined
  return {...e, score: precisionMark(e, guideMiss), ...(guideMiss === undefined ? {} : {guideMiss})}
}

// The lowest mark counts twice. A miss never wipes out the other two crafts.
export function precisionScore(a: number, b: number, c: number) {
  return points((a + b + c + Math.min(a,b,c)) / 4)
}
export function precisionReview(seed: number, calm: boolean, moves: PerfectMoves) {
  const {source, tests} = generatePrecision(seed, calm)
  if (Boolean(moves?.calm) !== calm || !validate({round: source, moves, elapsedMs: 0})) return null
  const marks = tests.map((t,i) => precisionEvaluation(t, moves.tests[i]))
  return {tests, marks, score: precisionScore(marks[0].score, marks[1].score, marks[2].score)}
}
