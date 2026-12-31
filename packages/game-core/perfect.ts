import {
  clamp,
  points,
  rng,
  seedFor,
  shuffle,
  type Difficulty,
  type Locale,
  type Mode,
  type Plugin,
  type RoundInput,
} from './common.ts'

export const TEST_KINDS = ['circle', 'stopwatch', 'slice', 'color', 'angle'] as const
export type TestKind = (typeof TEST_KINDS)[number]

export const NON_TIMER_KINDS = ['circle', 'slice', 'color', 'angle'] as const
export type NonTimerKind = (typeof NON_TIMER_KINDS)[number]

export const STOPWATCH_TARGET_MS = 7000
export const SLICE_MATERIALS = ['terracotta', 'jade', 'cobalt', 'amber', 'plum'] as const
export type SliceMaterial = (typeof SLICE_MATERIALS)[number]

export type Point = { x: number; y: number }
export type HslColor = { h: number; s: number; l: number }

export type CircleTest = {
  kind: 'circle'
  guideCenter: Point
  minRadius: number
  targetRadius: number
}

export type StopwatchTest = {
  kind: 'stopwatch'
  targetMs: typeof STOPWATCH_TARGET_MS
  hideAfterMs: number
}

export type SliceTest = {
  kind: 'slice'
  vertices: Point[]
  material: SliceMaterial
}

export type ColorTest = {
  kind: 'color'
  target: HslColor
  start: HslColor
  memorizeMs: number
}

export type AngleTest = {
  kind: 'angle'
  targetDeg: number
  startDeg: number
  referenceBaseDeg: number
  playerBaseDeg: number
}

export type NonTimerTest = CircleTest | SliceTest | ColorTest | AngleTest
export type PerfectTest = CircleTest | StopwatchTest | SliceTest | ColorTest | AngleTest

export type PerfectRound = {
  seed: number
  difficulty: Difficulty
  mode: Mode
  calm: boolean
  tests: [PerfectTest, PerfectTest, PerfectTest]
  calmReplacement?: NonTimerTest
}

export type CircleMove = { kind: 'circle'; points: Point[] }
export type StopwatchMove = { kind: 'stopwatch'; stoppedMs: number }
export type SliceMove = { kind: 'slice'; a: Point; b: Point }
export type ColorMove = { kind: 'color'; guess: HslColor }
export type AngleMove = { kind: 'angle'; angleDeg: number }
export type PerfectMove = CircleMove | StopwatchMove | SliceMove | ColorMove | AngleMove

export type PerfectMoves = {
  tests: [PerfectMove, PerfectMove, PerfectMove]
  calm?: boolean
}

export type PerfectInput = RoundInput<PerfectRound, PerfectMoves>

export type CircleFeedbackKey =
  | 'perfect'
  | 'small'
  | 'open'
  | 'incomplete'
  | 'overtraced'
  | 'wobbly'
  | 'close'
export type StopwatchFeedbackKey = 'exact' | 'early' | 'late'
export type SliceFeedbackKey = 'miss' | 'exact' | 'close' | 'off'
export type ColorFeedbackKey = 'exact' | 'hue' | 'light' | 'dark' | 'vivid' | 'muted'
export type AngleFeedbackKey = 'exact' | 'narrow' | 'wide'

export type CircleEvaluation = {
  kind: 'circle'
  score: number
  roundness: number
  coverage: number
  closure: number
  fitted: { cx: number; cy: number; r: number }
  gapRatio: number
  tooSmall: boolean
  feedbackKey: CircleFeedbackKey
}

export type StopwatchEvaluation = {
  kind: 'stopwatch'
  score: number
  stoppedMs: number
  targetMs: number
  diffMs: number
  feedbackKey: StopwatchFeedbackKey
}

export type SliceEvaluation = {
  kind: 'slice'
  score: number
  crossed: boolean
  ratioA: number
  ratioB: number
  polyA: Point[]
  polyB: Point[]
  centroidA: Point
  centroidB: Point
  idealLine: { a: Point; b: Point }
  feedbackKey: SliceFeedbackKey
}

export type ColorEvaluation = {
  kind: 'color'
  score: number
  deltaE: number
  dH: number
  dS: number
  dL: number
  feedbackKey: ColorFeedbackKey
}

export type AngleEvaluation = {
  kind: 'angle'
  score: number
  targetDeg: number
  guessDeg: number
  diffDeg: number
  feedbackKey: AngleFeedbackKey
}

export type TestEvaluation =
  | CircleEvaluation
  | StopwatchEvaluation
  | SliceEvaluation
  | ColorEvaluation
  | AngleEvaluation

export type RoundEvaluation = {
  valid: boolean
  score: number
  tests: TestEvaluation[]
}

const VALID_DIFFICULTIES = new Set<string>(['easy', 'medium', 'hard'])
const VALID_MODES = new Set<string>(['daily', 'endless', 'duel', 'war'])
const VALID_MATERIALS = new Set<string>(SLICE_MATERIALS)
const VALID_TEST_KINDS = new Set<string>(TEST_KINDS)

const DIFF_SCALE: Record<Difficulty, number> = {
  easy: 0.9,
  medium: 1.0,
  hard: 1.15,
}

export const calmSeed = (seed: number): number => seedFor('perfect-calm', seed)

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals
  return Math.round(value * f) / f
}

function isFiniteIn(n: unknown, min: number, max: number): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max
}

function isPointIn(p: unknown, min: number, max: number): p is Point {
  return (
    typeof p === 'object' &&
    p !== null &&
    isFiniteIn((p as Point).x, min, max) &&
    isFiniteIn((p as Point).y, min, max)
  )
}

function isHslColor(c: unknown): c is HslColor {
  return (
    typeof c === 'object' &&
    c !== null &&
    isFiniteIn((c as HslColor).h, 0, 360) &&
    isFiniteIn((c as HslColor).s, 0, 100) &&
    isFiniteIn((c as HslColor).l, 0, 100)
  )
}

function signedArea(poly: readonly Point[]): number {
  let sum = 0
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    sum += a.x * b.y - b.x * a.y
  }
  return sum * 0.5
}

export function polygonArea(poly: readonly Point[]): number {
  return poly.length < 3 ? 0 : Math.abs(signedArea(poly))
}

export function polygonCentroid(poly: readonly Point[]): Point {
  const n = poly.length
  if (n === 0) return { x: 0.5, y: 0.5 }
  if (n < 3) {
    let sx = 0
    let sy = 0
    for (const p of poly) {
      sx += p.x
      sy += p.y
    }
    return { x: sx / n, y: sy / n }
  }
  let twiceArea = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    const cross = a.x * b.y - b.x * a.y
    twiceArea += cross
    cx += (a.x + b.x) * cross
    cy += (a.y + b.y) * cross
  }
  if (Math.abs(twiceArea) < 1e-10) {
    let sx = 0
    let sy = 0
    for (const p of poly) {
      sx += p.x
      sy += p.y
    }
    return { x: sx / n, y: sy / n }
  }
  const f = 1 / (3 * twiceArea)
  return { x: cx * f, y: cy * f }
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
}

function convexHullCCW(pts: Point[]): Point[] {
  const sorted = [...pts].sort((a, b) => a.x - b.x || a.y - b.y)
  if (sorted.length < 3) return sorted
  const lower: Point[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-5) {
      lower.pop()
    }
    lower.push(p)
  }
  const upper: Point[] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-5) {
      upper.pop()
    }
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

export function isStrictlyConvexCCW(poly: readonly Point[]): boolean {
  const n = poly.length
  if (n < 3) return false
  if (signedArea(poly) <= 1e-6) return false
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    const c = poly[(i + 2) % n]
    if (cross(a, b, c) <= 1e-6) return false
  }
  return true
}

function generateSlicePolygon(r: () => number): Point[] {
  const targetSides = 5 + Math.floor(r() * 3) // 5, 6, or 7
  for (let attempt = 0; attempt < 20; attempt++) {
    const baseAngle = r() * Math.PI * 2
    const lobePhase = r() * Math.PI * 2
    const lobeFreq = 2 + Math.floor(r() * 2) // 2 or 3 for asymmetry
    const stretchX = 0.88 + r() * 0.24
    const stretchY = 0.88 + r() * 0.24
    const raw: Point[] = []
    for (let i = 0; i < targetSides; i++) {
      const jitter = (r() - 0.5) * (Math.PI * 0.42 / targetSides)
      const angle = baseAngle + (i * Math.PI * 2) / targetSides + jitter
      const rad = (0.25 + 0.08 * Math.sin(lobeFreq * angle + lobePhase) + (r() - 0.5) * 0.05)
      const x = clamp(0.5 + Math.cos(angle) * rad * stretchX, 0.145, 0.855)
      const y = clamp(0.5 + Math.sin(angle) * rad * stretchY, 0.145, 0.855)
      raw.push({ x: roundTo(x, 4), y: roundTo(y, 4) })
    }
    const hull = convexHullCCW(raw)
    if (hull.length >= 5 && hull.length <= 7 && isStrictlyConvexCCW(hull) && polygonArea(hull) >= 0.1) {
      return hull
    }
  }
  // Guaranteed strictly convex asymmetric pentagon fallback inside [0.14, 0.86]^2
  const shift = (r() - 0.5) * 0.06
  const fallback: Point[] = [
    { x: roundTo(0.24 + shift, 4), y: 0.22 },
    { x: 0.74, y: roundTo(0.18 - shift, 4) },
    { x: 0.82, y: 0.54 },
    { x: roundTo(0.58 - shift, 4), y: 0.82 },
    { x: 0.18, y: 0.66 },
  ]
  return fallback
}

function buildTest(kind: TestKind, r: () => number, difficulty: Difficulty): PerfectTest {
  switch (kind) {
    case 'circle': {
      const jx = roundTo((r() - 0.5) * 0.04, 3)
      const jy = roundTo((r() - 0.5) * 0.04, 3)
      return {
        kind: 'circle',
        guideCenter: { x: roundTo(0.5 + jx, 3), y: roundTo(0.5 + jy, 3) },
        minRadius: 0.14,
        targetRadius: roundTo(0.26 + r() * 0.08, 3),
      }
    }
    case 'stopwatch': {
      const range: [number, number] =
        difficulty === 'easy' ? [3200, 3800] : difficulty === 'medium' ? [2300, 3000] : [1600, 2200]
      const hideAfterMs = Math.round((range[0] + r() * (range[1] - range[0])) / 50) * 50
      return {
        kind: 'stopwatch',
        targetMs: STOPWATCH_TARGET_MS,
        hideAfterMs,
      }
    }
    case 'slice': {
      const vertices = generateSlicePolygon(r)
      const material = SLICE_MATERIALS[Math.floor(r() * SLICE_MATERIALS.length)]
      return { kind: 'slice', vertices, material }
    }
    case 'color': {
      const th = Math.floor(r() * 360)
      const ts = Math.round(28 + r() * 60)
      const tl = Math.round(28 + r() * 46)
      const offset = 70 + Math.floor(r() * 221) // 70..290 => shortest distance >= 70
      const sh = (th + offset) % 360
      const ss = Math.round(clamp(ts + (r() < 0.5 ? -1 : 1) * (15 + r() * 22), 20, 90))
      const sl = Math.round(clamp(tl + (r() < 0.5 ? -1 : 1) * (10 + r() * 18), 24, 78))
      const memorizeMs = difficulty === 'easy' ? 3600 : difficulty === 'medium' ? 3000 : 2400
      return {
        kind: 'color',
        target: { h: th, s: ts, l: tl },
        start: { h: sh, s: ss, l: sl },
        memorizeMs,
      }
    }
    case 'angle': {
      const targetDeg = Math.round(22 + r() * 140) // 22..162
      let startDeg = targetDeg
      for (let i = 0; i < 20; i++) {
        const candidate = Math.round(15 + r() * 153) // 15..168
        if (Math.abs(candidate - targetDeg) >= 28) {
          startDeg = candidate
          break
        }
      }
      if (Math.abs(startDeg - targetDeg) < 28) {
        startDeg = targetDeg > 90 ? targetDeg - 40 : targetDeg + 40
      }
      const playerBaseDeg = Math.round(r() * 360) % 360
      const rot = (r() < 0.5 ? -1 : 1) * Math.round(25 + r() * 120) // 25..145 away
      const referenceBaseDeg = (playerBaseDeg + rot + 360) % 360
      return {
        kind: 'angle',
        targetDeg,
        startDeg,
        referenceBaseDeg,
        playerBaseDeg,
      }
    }
  }
}

export function generate(
  seed: number,
  difficulty: Difficulty,
  _locale: Locale = 'en',
  mode: Mode = 'endless',
  variant?: string,
): PerfectRound {
  const isCalm = variant === 'calm'
  const streamSeed = isCalm
    ? seedFor('perfect', 'calm', calmSeed(seed), difficulty)
    : seedFor('perfect', 'std', seed, difficulty)
  const r = rng(streamSeed)

  let picked: [TestKind, TestKind, TestKind]
  let fallbackKind: NonTimerKind | undefined

  if (isCalm) {
    const order = shuffle(NON_TIMER_KINDS, seedFor(streamSeed, 'pick-calm'))
    picked = [order[0], order[1], order[2]]
  } else if (variant && VALID_TEST_KINDS.has(variant)) {
    const forced = variant as TestKind
    const rest = shuffle(
      TEST_KINDS.filter((k) => k !== forced),
      seedFor(streamSeed, 'pick-variant', forced),
    )
    picked = [forced, rest[0], rest[1]]
    fallbackKind = rest.find((k): k is NonTimerKind => k !== 'stopwatch' && !picked.includes(k))
  } else {
    const order = shuffle(TEST_KINDS, seedFor(streamSeed, 'pick'))
    picked = [order[0], order[1], order[2]]
    if (picked.includes('stopwatch')) {
      fallbackKind = order.slice(3).find((k): k is NonTimerKind => k !== 'stopwatch')
    }
  }

  const tests = [
    buildTest(picked[0], r, difficulty),
    buildTest(picked[1], r, difficulty),
    buildTest(picked[2], r, difficulty),
  ] as [PerfectTest, PerfectTest, PerfectTest]

  const round: PerfectRound = {
    seed,
    difficulty,
    mode,
    calm: isCalm,
    tests,
  }

  if (fallbackKind && !isCalm && picked.includes('stopwatch')) {
    round.calmReplacement = buildTest(fallbackKind, r, difficulty) as NonTimerTest
  }

  return round
}

export function effectiveTests(
  round: PerfectRound,
  calm?: boolean,
): [PerfectTest, PerfectTest, PerfectTest] {
  if (!calm || round.calm || !round.calmReplacement) return round.tests
  return round.tests.map((t) =>
    t.kind === 'stopwatch' ? round.calmReplacement! : t,
  ) as [PerfectTest, PerfectTest, PerfectTest]
}

// ---------- Circle Math ----------

function solve3x3(m: number[][], b: number[]): number[] | null {
  const a = [
    [m[0][0], m[0][1], m[0][2], b[0]],
    [m[1][0], m[1][1], m[1][2], b[1]],
    [m[2][0], m[2][1], m[2][2], b[2]],
  ]
  for (let col = 0; col < 3; col++) {
    let pivot = col
    for (let row = col + 1; row < 3; row++) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    }
    if (Math.abs(a[pivot][col]) < 1e-12) return null
    if (pivot !== col) {
      const tmp = a[col]
      a[col] = a[pivot]
      a[pivot] = tmp
    }
    const div = a[col][col]
    for (let j = col; j < 4; j++) a[col][j] /= div
    for (let row = 0; row < 3; row++) {
      if (row === col) continue
      const f = a[row][col]
      for (let j = col; j < 4; j++) a[row][j] -= f * a[col][j]
    }
  }
  return [a[0][3], a[1][3], a[2][3]]
}

export function fitCircle(rawPoints: readonly Point[]): { cx: number; cy: number; r: number } {
  const n = rawPoints.length
  if (n === 0) return { cx: 0.5, cy: 0.5, r: 0.01 }

  const weights = new Array<number>(n).fill(0)
  for (let i = 1; i < n; i++) {
    const seg = Math.hypot(rawPoints[i].x - rawPoints[i - 1].x, rawPoints[i].y - rawPoints[i - 1].y)
    weights[i - 1] += seg * 0.5
    weights[i] += seg * 0.5
  }
  let wSum = 0
  let mx = 0
  let my = 0
  for (let i = 0; i < n; i++) {
    const w = weights[i] > 0 ? weights[i] : 1
    weights[i] = w
    wSum += w
    mx += rawPoints[i].x * w
    my += rawPoints[i].y * w
  }
  mx /= wSum
  my /= wSum

  let meanR = 0
  for (let i = 0; i < n; i++) {
    meanR += Math.hypot(rawPoints[i].x - mx, rawPoints[i].y - my) * weights[i]
  }
  meanR /= wSum

  // Centered Kåsa algebraic least-squares fit
  let sxx = 0
  let syy = 0
  let sxy = 0
  let sxxx = 0
  let syyy = 0
  let sxyy = 0
  let sxxy = 0
  for (let i = 0; i < n; i++) {
    const x = rawPoints[i].x - mx
    const y = rawPoints[i].y - my
    const w = weights[i]
    const x2 = x * x
    const y2 = y * y
    sxx += w * x2
    syy += w * y2
    sxy += w * x * y
    sxxx += w * x2 * x
    syyy += w * y2 * y
    sxyy += w * x * y2
    sxxy += w * x2 * y
  }

  let cx = mx
  let cy = my
  let rad = Math.max(0.02, meanR)

  const det = sxx * syy - sxy * sxy
  if (Math.abs(det) > 1e-10) {
    const rhs1 = 0.5 * (sxxx + sxyy)
    const rhs2 = 0.5 * (sxxy + syyy)
    const u = (rhs1 * syy - rhs2 * sxy) / det
    const v = (sxx * rhs2 - sxy * rhs1) / det
    const candR = Math.hypot(u, v) + 0
    // Correct radius from algebraic fit: mean squared distance to (u, v)
    let r2Sum = 0
    for (let i = 0; i < n; i++) {
      const dx = rawPoints[i].x - mx - u
      const dy = rawPoints[i].y - my - v
      r2Sum += weights[i] * (dx * dx + dy * dy)
    }
    const algebraicR = Math.sqrt(r2Sum / wSum)
    if (
      Number.isFinite(u) &&
      Number.isFinite(v) &&
      Number.isFinite(candR) &&
      algebraicR >= 0.02 &&
      algebraicR <= 0.72
    ) {
      cx = mx + u
      cy = my + v
      rad = algebraicR
    }
  }

  const radialCost = (x0: number, y0: number, r0: number): number => {
    let sum = 0
    for (let i = 0; i < n; i++) {
      const err = Math.hypot(rawPoints[i].x - x0, rawPoints[i].y - y0) - r0
      sum += weights[i] * err * err
    }
    return sum
  }

  // 4 damped Gauss-Newton geometric refinement steps
  let lambda = 1e-4
  let cost = radialCost(cx, cy, rad)
  for (let iter = 0; iter < 4; iter++) {
    const jtj = [
      [lambda, 0, 0],
      [0, lambda, 0],
      [0, 0, lambda],
    ]
    const jtr = [0, 0, 0]
    for (let i = 0; i < n; i++) {
      const dx = rawPoints[i].x - cx
      const dy = rawPoints[i].y - cy
      const d = Math.hypot(dx, dy)
      if (d < 1e-8) continue
      const w = weights[i]
      const res = d - rad
      const j0 = -dx / d
      const j1 = -dy / d
      const j2 = -1
      jtj[0][0] += w * j0 * j0
      jtj[0][1] += w * j0 * j1
      jtj[0][2] += w * j0 * j2
      jtj[1][1] += w * j1 * j1
      jtj[1][2] += w * j1 * j2
      jtj[2][2] += w * j2 * j2
      jtr[0] += w * j0 * res
      jtr[1] += w * j1 * res
      jtr[2] += w * j2 * res
    }
    jtj[1][0] = jtj[0][1]
    jtj[2][0] = jtj[0][2]
    jtj[2][1] = jtj[1][2]

    const delta = solve3x3(jtj, [-jtr[0], -jtr[1], -jtr[2]])
    if (!delta) break
    const ncx = cx + delta[0]
    const ncy = cy + delta[1]
    const nrad = rad + delta[2]
    if (
      Number.isFinite(ncx) &&
      Number.isFinite(ncy) &&
      Number.isFinite(nrad) &&
      nrad >= 0.02 &&
      nrad <= 0.72 &&
      ncx >= -0.5 &&
      ncx <= 1.5 &&
      ncy >= -0.5 &&
      ncy <= 1.5
    ) {
      const nextCost = radialCost(ncx, ncy, nrad)
      if (nextCost < cost) {
        cx = ncx
        cy = ncy
        rad = nrad
        cost = nextCost
        lambda *= 0.3
        continue
      }
    }
    lambda *= 5
  }

  return { cx, cy, r: rad }
}

function validateCircleMove(move: unknown): move is CircleMove {
  if (typeof move !== 'object' || move === null) return false
  const m = move as CircleMove
  if (m.kind !== 'circle' || !Array.isArray(m.points)) return false
  if (m.points.length < 8 || m.points.length > 1500) return false
  for (let i = 0; i < m.points.length; i++) {
    if (!isPointIn(m.points[i], -0.1, 1.1)) return false
  }
  return true
}

export function evaluateCircle(
  test: CircleTest,
  move: CircleMove,
  difficulty: Difficulty,
): CircleEvaluation {
  const dedup: Point[] = []
  for (const p of move.points) {
    if (dedup.length === 0) {
      dedup.push(p)
    } else {
      const prev = dedup[dedup.length - 1]
      if (Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-5) dedup.push(p)
    }
  }

  let arcLength = 0
  for (let i = 1; i < dedup.length; i++) {
    arcLength += Math.hypot(dedup[i].x - dedup[i - 1].x, dedup[i].y - dedup[i - 1].y)
  }

  if (dedup.length < 6 || arcLength < 0.15) {
    return {
      kind: 'circle',
      score: 0,
      roundness: 0,
      coverage: 0,
      closure: 0,
      fitted: { cx: test.guideCenter.x, cy: test.guideCenter.y, r: 0.01 },
      gapRatio: 1,
      tooSmall: true,
      feedbackKey: 'incomplete',
    }
  }

  const fitted = fitCircle(dedup)
  const { cx, cy, r } = fitted
  const diffScale = DIFF_SCALE[difficulty]

  // Arc-length weighted RMS evaluated at segment endpoints AND midpoints
  let weightedSq = 0
  let totalWeight = 0
  for (let i = 1; i < dedup.length; i++) {
    const a = dedup[i - 1]
    const b = dedup[i]
    const segLen = Math.hypot(b.x - a.x, b.y - a.y)
    if (segLen <= 0) continue
    const midX = (a.x + b.x) * 0.5
    const midY = (a.y + b.y) * 0.5
    const ea = (Math.hypot(a.x - cx, a.y - cy) - r) / r
    const em = (Math.hypot(midX - cx, midY - cy) - r) / r
    const eb = (Math.hypot(b.x - cx, b.y - cy) - r) / r
    weightedSq += segLen * ((ea * ea + 4 * em * em + eb * eb) / 6)
    totalWeight += segLen
  }
  const rmsRel = totalWeight > 0 ? Math.sqrt(weightedSq / totalWeight) : 1
  const effRms = Math.max(0, rmsRel - 0.002) * diffScale
  const roundness = clamp(100 * (1 - effRms / 0.3) * Math.exp(-1.2 * effRms), 0, 100)

  // Angular coverage across 72 bins (5° each)
  const BINS = 72
  const covered = new Uint8Array(BINS)
  const deltas: number[] = []
  let signedSum = 0
  let totalAbs = 0
  for (let i = 1; i < dedup.length; i++) {
    const a0 = Math.atan2(dedup[i - 1].y - cy, dedup[i - 1].x - cx)
    const a1 = Math.atan2(dedup[i].y - cy, dedup[i].x - cx)
    let dTheta = a1 - a0
    while (dTheta > Math.PI) dTheta -= Math.PI * 2
    while (dTheta < -Math.PI) dTheta += Math.PI * 2
    if (Math.abs(dTheta) < Math.PI * 0.5) {
      deltas.push(dTheta)
      signedSum += dTheta
      totalAbs += Math.abs(dTheta)
      const binStart = Math.floor((((a0 % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / BINS)) % BINS
      covered[binStart] = 1
      const steps = Math.max(1, Math.ceil((Math.abs(dTheta) / (Math.PI * 2)) * BINS * 2))
      for (let s = 1; s <= steps; s++) {
        const ang = a0 + (dTheta * s) / steps
        const norm = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
        const bin = Math.floor((norm / (Math.PI * 2)) * BINS) % BINS
        covered[bin] = 1
      }
    }
  }

  const dominantSign = signedSum >= 0 ? 1 : -1
  let backAngle = 0
  for (const d of deltas) {
    if (d * dominantSign < 0) backAngle += Math.abs(d)
  }

  let coveredCount = 0
  for (let i = 0; i < BINS; i++) coveredCount += covered[i]
  const binsRatio = coveredCount / BINS
  const turns = totalAbs / (Math.PI * 2)
  const overPenalty = Math.max(0, turns - 1.18) * 55
  const backPenalty = Math.max(0, backAngle / (Math.PI * 2) - 0.12) * 80
  const coverage = clamp(binsRatio * 100 - overPenalty - backPenalty, 0, 100)

  const gap = Math.hypot(dedup[dedup.length - 1].x - dedup[0].x, dedup[dedup.length - 1].y - dedup[0].y)
  const gapRatio = r > 0 ? gap / r : 1
  const closure = clamp(100 * (1 - Math.max(0, gapRatio * diffScale - 0.08) / 1.15), 0, 100)

  const coverageGate = clamp(binsRatio / 0.65, 0, 1)
  const sizeFactor = clamp((r - 0.05) / (test.minRadius - 0.05), 0, 1)
  const score = points((0.55 * roundness + 0.25 * coverage + 0.2 * closure) * coverageGate * sizeFactor)
  const tooSmall = r < test.minRadius

  let feedbackKey: CircleFeedbackKey
  if (score >= 95) feedbackKey = 'perfect'
  else if (tooSmall) feedbackKey = 'small'
  else if (binsRatio < 0.72) feedbackKey = 'incomplete'
  else if (turns > 1.25) feedbackKey = 'overtraced'
  else if (closure < 72) feedbackKey = 'open'
  else if (roundness < 72) feedbackKey = 'wobbly'
  else feedbackKey = 'close'

  return {
    kind: 'circle',
    score,
    roundness: points(roundness),
    coverage: points(coverage),
    closure: points(closure),
    fitted,
    gapRatio,
    tooSmall,
    feedbackKey,
  }
}

// ---------- Stopwatch Math ----------

function validateStopwatchMove(move: unknown): move is StopwatchMove {
  if (typeof move !== 'object' || move === null) return false
  const m = move as StopwatchMove
  return m.kind === 'stopwatch' && isFiniteIn(m.stoppedMs, 100, 20000)
}

// The practice dial can ask for a different time. Issued stopwatch tests
// still require the original literal target in the type and in isValidTest.
export type StopwatchDial = Omit<StopwatchTest, 'targetMs'> & { targetMs: number }

export function evaluateStopwatch(
  test: StopwatchDial,
  move: StopwatchMove,
  difficulty: Difficulty,
): StopwatchEvaluation {
  const diffMs = move.stoppedMs - test.targetMs
  const eff = Math.max(0, Math.abs(diffMs) - 15)
  const tol = difficulty === 'easy' ? 2400 : difficulty === 'medium' ? 2100 : 1800
  const score = points(100 * Math.pow(clamp(1 - eff / tol, 0, 1), 1.45))
  const feedbackKey: StopwatchFeedbackKey =
    Math.abs(diffMs) <= 40 ? 'exact' : diffMs < 0 ? 'early' : 'late'
  return {
    kind: 'stopwatch',
    score,
    stoppedMs: move.stoppedMs,
    targetMs: test.targetMs,
    diffMs,
    feedbackKey,
  }
}

// ---------- Slice Math ----------

function validateSliceMove(move: unknown): move is SliceMove {
  if (typeof move !== 'object' || move === null) return false
  const m = move as SliceMove
  if (m.kind !== 'slice') return false
  if (!isPointIn(m.a, -0.1, 1.1) || !isPointIn(m.b, -0.1, 1.1)) return false
  return Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y) >= 0.04
}

export function clipPolygonHalfPlane(poly: readonly Point[], a: Point, b: Point, keepLeft: boolean): Point[] {
  const n = poly.length
  if (n < 3) return []
  const sign = keepLeft ? 1 : -1
  const side = (p: Point) => sign * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))
  const out: Point[] = []
  for (let i = 0; i < n; i++) {
    const cur = poly[i]
    const nxt = poly[(i + 1) % n]
    const sCur = side(cur)
    const sNxt = side(nxt)
    const inCur = sCur >= 0
    const inNxt = sNxt >= 0
    if (inCur && inNxt) {
      out.push(nxt)
    } else if (inCur && !inNxt) {
      const denom = sCur - sNxt
      if (Math.abs(denom) > 1e-12) {
        const t = sCur / denom
        out.push({ x: cur.x + (nxt.x - cur.x) * t, y: cur.y + (nxt.y - cur.y) * t })
      }
    } else if (!inCur && inNxt) {
      const denom = sCur - sNxt
      if (Math.abs(denom) > 1e-12) {
        const t = sCur / denom
        out.push({ x: cur.x + (nxt.x - cur.x) * t, y: cur.y + (nxt.y - cur.y) * t })
      }
      out.push(nxt)
    }
  }
  return out
}

function cyrusBeckChord(poly: readonly Point[], a: Point, b: Point): { tEnter: number; tExit: number } | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  let tEnter = -Infinity
  let tExit = Infinity
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % n]
    // Inward normal for positively oriented (signedArea > 0) polygon
    const nx = -(q.y - p.y)
    const ny = q.x - p.x
    const num = nx * (a.x - p.x) + ny * (a.y - p.y)
    const den = nx * dx + ny * dy
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return null
    } else if (den > 0) {
      tEnter = Math.max(tEnter, -num / den)
    } else {
      tExit = Math.min(tExit, -num / den)
    }
  }
  if (!(tEnter < tExit)) return null
  return { tEnter, tExit }
}

export function findHalfSplitLine(vertices: readonly Point[], angleRad: number): { a: Point; b: Point } {
  const dx = Math.cos(angleRad)
  const dy = Math.sin(angleRad)
  const nx = -dy
  const ny = dx
  let minN = Infinity
  let maxN = -Infinity
  let minD = Infinity
  let maxD = -Infinity
  for (const v of vertices) {
    const pn = v.x * nx + v.y * ny
    const pd = v.x * dx + v.y * dy
    if (pn < minN) minN = pn
    if (pn > maxN) maxN = pn
    if (pd < minD) minD = pd
    if (pd > maxD) maxD = pd
  }
  const total = polygonArea(vertices)
  let lo = minN
  let hi = maxN
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) * 0.5
    const la = { x: nx * mid + dx * (minD - 0.12), y: ny * mid + dy * (minD - 0.12) }
    const lb = { x: nx * mid + dx * (maxD + 0.12), y: ny * mid + dy * (maxD + 0.12) }
    const ratio = total > 0 ? polygonArea(clipPolygonHalfPlane(vertices, la, lb, true)) / total : 0
    if (ratio < 0.5) hi = mid
    else lo = mid
  }
  const best = (lo + hi) * 0.5
  return {
    a: { x: nx * best + dx * (minD - 0.08), y: ny * best + dy * (minD - 0.08) },
    b: { x: nx * best + dx * (maxD + 0.08), y: ny * best + dy * (maxD + 0.08) },
  }
}

export function evaluateSlice(
  test: SliceTest,
  move: SliceMove,
  difficulty: Difficulty,
): SliceEvaluation {
  const angleRad = Math.atan2(move.b.y - move.a.y, move.b.x - move.a.x)
  const idealLine = findHalfSplitLine(test.vertices, angleRad)
  const chord = cyrusBeckChord(test.vertices, move.a, move.b)
  const fullCentroid = polygonCentroid(test.vertices)

  if (!chord) {
    return {
      kind: 'slice',
      score: 0,
      crossed: false,
      ratioA: 0,
      ratioB: 1,
      polyA: [],
      polyB: test.vertices,
      centroidA: fullCentroid,
      centroidB: fullCentroid,
      idealLine,
      feedbackKey: 'miss',
    }
  }

  const chordLen = chord.tExit - chord.tEnter
  const overlapStart = Math.max(0, chord.tEnter)
  const overlapEnd = Math.min(1, chord.tExit)
  const chordCoverage = chordLen > 0 ? Math.max(0, overlapEnd - overlapStart) / chordLen : 0

  if (chordCoverage < 0.45) {
    return {
      kind: 'slice',
      score: 0,
      crossed: false,
      ratioA: 0,
      ratioB: 1,
      polyA: [],
      polyB: test.vertices,
      centroidA: fullCentroid,
      centroidB: fullCentroid,
      idealLine,
      feedbackKey: 'miss',
    }
  }

  const polyA = clipPolygonHalfPlane(test.vertices, move.a, move.b, true)
  const polyB = clipPolygonHalfPlane(test.vertices, move.a, move.b, false)
  const total = polygonArea(test.vertices)
  const areaA = polygonArea(polyA)
  const ratioA = total > 0 ? areaA / total : 0
  const ratioB = 1 - ratioA
  const err = Math.abs(ratioA - 0.5)
  const diffScale = DIFF_SCALE[difficulty]
  const score = points(100 * Math.pow(clamp(1 - (err * diffScale) / 0.28, 0, 1), 1.15))

  const feedbackKey: SliceFeedbackKey =
    err <= 0.01 ? 'exact' : err <= 0.05 ? 'close' : 'off'

  return {
    kind: 'slice',
    score,
    crossed: true,
    ratioA,
    ratioB,
    polyA,
    polyB,
    centroidA: polygonCentroid(polyA),
    centroidB: polygonCentroid(polyB),
    idealLine,
    feedbackKey,
  }
}

// ---------- Color Math (Oklab perceptual Delta E) ----------

export function hslToRgb(hsl: HslColor): { r: number; g: number; b: number } {
  const h = ((hsl.h % 360) + 360) % 360
  const s = clamp(hsl.s, 0, 100) / 100
  const l = clamp(hsl.l, 0, 100) / 100
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r1 = 0
  let g1 = 0
  let b1 = 0
  if (h < 60) [r1, g1, b1] = [c, x, 0]
  else if (h < 120) [r1, g1, b1] = [x, c, 0]
  else if (h < 180) [r1, g1, b1] = [0, c, x]
  else if (h < 240) [r1, g1, b1] = [0, x, c]
  else if (h < 300) [r1, g1, b1] = [x, 0, c]
  else [r1, g1, b1] = [c, 0, x]
  return { r: r1 + m, g: g1 + m, b: b1 + m }
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

export function rgbToOklab(rgb: { r: number; g: number; b: number }): { L: number; a: number; b: number } {
  const r = srgbToLinear(rgb.r)
  const g = srgbToLinear(rgb.g)
  const b = srgbToLinear(rgb.b)
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
  const l_ = Math.cbrt(l)
  const m_ = Math.cbrt(m)
  const s_ = Math.cbrt(s)
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  }
}

export function oklabDeltaE(c1: HslColor, c2: HslColor): number {
  const lab1 = rgbToOklab(hslToRgb(c1))
  const lab2 = rgbToOklab(hslToRgb(c2))
  return Math.hypot(lab1.L - lab2.L, lab1.a - lab2.a, lab1.b - lab2.b)
}

function validateColorMove(move: unknown): move is ColorMove {
  if (typeof move !== 'object' || move === null) return false
  const m = move as ColorMove
  return m.kind === 'color' && isHslColor(m.guess)
}

export function evaluateColor(
  test: ColorTest,
  move: ColorMove,
  difficulty: Difficulty,
): ColorEvaluation {
  const deltaE = oklabDeltaE(test.target, move.guess)
  const maxDE = difficulty === 'easy' ? 0.44 : difficulty === 'medium' ? 0.39 : 0.34
  const score = points(100 * Math.pow(clamp(1 - Math.max(0, deltaE - 0.006) / maxDE, 0, 1), 1.25))
  const dH = ((move.guess.h - test.target.h + 540) % 360) - 180
  const dS = move.guess.s - test.target.s
  const dL = move.guess.l - test.target.l

  let feedbackKey: ColorFeedbackKey
  if (score >= 95) feedbackKey = 'exact'
  else if (Math.abs(dL) >= 10 && Math.abs(dL) >= Math.abs(dS) * 0.75) feedbackKey = dL > 0 ? 'light' : 'dark'
  else if (Math.abs(dS) >= 14) feedbackKey = dS > 0 ? 'vivid' : 'muted'
  else feedbackKey = 'hue'

  return { kind: 'color', score, deltaE, dH, dS, dL, feedbackKey }
}

// ---------- Angle Math ----------

function validateAngleMove(move: unknown): move is AngleMove {
  if (typeof move !== 'object' || move === null) return false
  const m = move as AngleMove
  return m.kind === 'angle' && isFiniteIn(m.angleDeg, 1, 179)
}

export function evaluateAngle(
  test: AngleTest,
  move: AngleMove,
  difficulty: Difficulty,
): AngleEvaluation {
  const diffDeg = move.angleDeg - test.targetDeg
  const eff = Math.max(0, Math.abs(diffDeg) - 0.5)
  const maxErr = difficulty === 'easy' ? 38 : difficulty === 'medium' ? 32 : 26
  const score = points(100 * Math.pow(clamp(1 - eff / maxErr, 0, 1), 1.15))
  const feedbackKey: AngleFeedbackKey =
    Math.abs(diffDeg) <= 1.5 ? 'exact' : diffDeg < 0 ? 'narrow' : 'wide'
  return {
    kind: 'angle',
    score,
    targetDeg: test.targetDeg,
    guessDeg: move.angleDeg,
    diffDeg,
    feedbackKey,
  }
}

// ---------- Structural Round & Move Validation ----------

function isValidTest(test: unknown): test is PerfectTest {
  if (typeof test !== 'object' || test === null) return false
  const t = test as PerfectTest
  switch (t.kind) {
    case 'circle':
      return (
        isPointIn(t.guideCenter, 0.1, 0.9) &&
        isFiniteIn(t.minRadius, 0.06, 0.4) &&
        isFiniteIn(t.targetRadius, t.minRadius, 0.48)
      )
    case 'stopwatch':
      return t.targetMs === STOPWATCH_TARGET_MS && isFiniteIn(t.hideAfterMs, 500, 6500)
    case 'slice':
      return (
        VALID_MATERIALS.has(t.material) &&
        Array.isArray(t.vertices) &&
        t.vertices.length >= 3 &&
        t.vertices.length <= 12 &&
        t.vertices.every((v) => isPointIn(v, 0.05, 0.95)) &&
        isStrictlyConvexCCW(t.vertices) &&
        polygonArea(t.vertices) >= 0.05
      )
    case 'color':
      return isHslColor(t.target) && isHslColor(t.start) && isFiniteIn(t.memorizeMs, 500, 10000)
    case 'angle':
      return (
        isFiniteIn(t.targetDeg, 1, 179) &&
        isFiniteIn(t.startDeg, 1, 179) &&
        isFiniteIn(t.referenceBaseDeg, 0, 360) &&
        isFiniteIn(t.playerBaseDeg, 0, 360)
      )
    default:
      return false
  }
}

function isValidMoveForTest(test: PerfectTest, move: unknown): move is PerfectMove {
  switch (test.kind) {
    case 'circle':
      return validateCircleMove(move)
    case 'stopwatch':
      return validateStopwatchMove(move)
    case 'slice':
      return validateSliceMove(move)
    case 'color':
      return validateColorMove(move)
    case 'angle':
      return validateAngleMove(move)
  }
}

export function evaluateTest(
  test: PerfectTest,
  move: PerfectMove,
  difficulty: Difficulty,
): TestEvaluation {
  switch (test.kind) {
    case 'circle':
      return evaluateCircle(test, move as CircleMove, difficulty)
    case 'stopwatch':
      return evaluateStopwatch(test, move as StopwatchMove, difficulty)
    case 'slice':
      return evaluateSlice(test, move as SliceMove, difficulty)
    case 'color':
      return evaluateColor(test, move as ColorMove, difficulty)
    case 'angle':
      return evaluateAngle(test, move as AngleMove, difficulty)
  }
}

export function validate(input: PerfectInput): boolean {
  if (typeof input !== 'object' || input === null) return false
  const { round, moves, elapsedMs } = input
  if (typeof round !== 'object' || round === null) return false
  if (typeof moves !== 'object' || moves === null) return false
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return false
  if (typeof round.seed !== 'number' || !Number.isSafeInteger(round.seed)) return false
  if (!VALID_DIFFICULTIES.has(round.difficulty)) return false
  if (!VALID_MODES.has(round.mode)) return false
  if (typeof round.calm !== 'boolean') return false
  if (!Array.isArray(round.tests) || round.tests.length !== 3) return false
  if (!Array.isArray(moves.tests) || moves.tests.length !== 3) return false
  if (moves.calm !== undefined && typeof moves.calm !== 'boolean') return false

  if (round.calm && round.tests.some((t) => t?.kind === 'stopwatch')) return false
  if (!round.tests.every((t) => isValidTest(t))) return false

  if (round.calmReplacement !== undefined) {
    const rep = round.calmReplacement as PerfectTest
    if (!isValidTest(rep) || rep.kind === 'stopwatch') {
      return false
    }
    if (round.tests.some((t) => t.kind === rep.kind)) return false
  }

  const active = effectiveTests(round, moves.calm === true)
  const kinds = new Set<string>()
  for (let i = 0; i < 3; i++) {
    const test = active[i]
    if (kinds.has(test.kind)) return false
    kinds.add(test.kind)
    if (!isValidMoveForTest(test, moves.tests[i])) return false
  }
  return true
}

export function evaluateRound(input: PerfectInput): RoundEvaluation {
  if (!validate(input)) return { valid: false, score: 0, tests: [] }
  const active = effectiveTests(input.round, input.moves.calm === true)
  const evals = active.map((test, i) => evaluateTest(test, input.moves.tests[i], input.round.difficulty))
  const avg = (evals[0].score + evals[1].score + evals[2].score) / 3
  return { valid: true, score: points(avg), tests: evals }
}

export function score(input: PerfectInput): number {
  return evaluateRound(input).score
}

export function solveTest(test: PerfectTest): PerfectMove {
  switch (test.kind) {
    case 'circle': {
      const pts: Point[] = []
      const count = 96
      for (let i = 0; i <= count; i++) {
        const theta = (i * Math.PI * 2) / count
        pts.push({
          x: test.guideCenter.x + Math.cos(theta) * test.targetRadius,
          y: test.guideCenter.y + Math.sin(theta) * test.targetRadius,
        })
      }
      return { kind: 'circle', points: pts }
    }
    case 'stopwatch':
      return { kind: 'stopwatch', stoppedMs: test.targetMs }
    case 'slice': {
      const line = findHalfSplitLine(test.vertices, 0.35)
      return { kind: 'slice', a: line.a, b: line.b }
    }
    case 'color':
      return { kind: 'color', guess: { ...test.target } }
    case 'angle':
      return { kind: 'angle', angleDeg: test.targetDeg }
  }
}

export function solveRound(round: PerfectRound, calm?: boolean): PerfectMoves {
  const active = effectiveTests(round, calm)
  return {
    tests: [solveTest(active[0]), solveTest(active[1]), solveTest(active[2])],
    ...(calm ? { calm: true } : {}),
  }
}

export const perfect: Plugin<PerfectRound, PerfectMoves> & {
  generate: typeof generate
  validate: typeof validate
  score: typeof score
} = {
  generate,
  validate,
  score,
}
