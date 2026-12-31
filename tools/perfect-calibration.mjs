// Perfect: how far play that ignores the stimulus gets past the 42 and 80 gates, offline and deterministic.
//   node tools/perfect-calibration.mjs [rounds=1500] [outDir=.cache/quality/claude/perfect] [seedSeries=perfect-cal]
// Real deals (perfect.generate), the UI's input transforms (slicePresentation, slider and dial ranges in
// src/Perfect.tsx) and the real validator and score. Fixed answers are learned on training seeds and
// measured on disjoint held-out seeds. "Estimate" players are an assumed error model, not human data.
import {mkdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {rng, seedFor} from '../packages/game-core/common.ts'
import {effectiveTests, evaluateTest, findHalfSplitLine, generate, validate, score} from '../packages/game-core/perfect.ts'
import {canonicalCut, sliceOffset} from '../packages/game-core/slicePresentation.ts'

const digits = (n, p = 2) => +n.toFixed(p)
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1)
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
function gauss(r) { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }

// Observed UI ranges (src/Perfect.tsx): hue 0-360, saturation 0-100, lightness 10-92 sliders; the dial
// rounds to whole degrees in 1-179; slice strokes are drawn on the slate and mapped back by canonicalCut.
export const UI = {h: [0, 360], s: [0, 100], l: [10, 92], angle: [1, 179]}
const color = (h, s, l) => ({h: Math.round(clamp(h, ...UI.h)), s: Math.round(clamp(s, ...UI.s)), l: Math.round(clamp(l, ...UI.l))})
const angle = d => Math.round(clamp(d, ...UI.angle))

/** Scenarios: ranked tickets (war attacks, duel rooms: medium, static slate) and practice (endless, moving slate). */
export const SCENARIOS = [
  {name: 'ranked war (attack)', mode: 'war', difficulty: 'medium'},
  {name: 'ranked duel (room)', mode: 'duel', difficulty: 'medium'},
  ...['easy', 'medium', 'hard'].flatMap(difficulty => [
    {name: 'endless ' + difficulty, mode: 'endless', difficulty},
    {name: 'endless calm ' + difficulty, mode: 'endless', difficulty, variant: 'calm'},
  ]),
]
const deal = (sc, set, i, series) => {
  const seed = seedFor(series, set, sc.mode, sc.difficulty, sc.variant ?? '', i) >>> 0 || 1
  return generate(seed, sc.difficulty, 'en', sc.mode, sc.variant)
}
// What the screen sees for a test: the slate offset applies only to plain endless (not archive/visit/target).
const offsetFor = (round, test, slateRule) => test.kind === 'slice' ? slateRule(test, {seed: round.seed, mode: round.mode}) : {x: 0, y: 0}

// ---- moves, built in screen terms and transformed as the UI does
function circlePoints(cx, cy, r0, wobble = 0, rand = null, gap = 0) {
  const pts = [], phase = rand ? rand() * 6.283 : 0, amp = rand ? wobble * (.5 + rand()) : wobble
  for (let i = 0; i <= 96; i++) {
    const t = (i / 96) * (2 * Math.PI - gap), r = r0 * (1 + amp * Math.sin(3 * t + phase) + (rand ? wobble * .3 * gauss(rand) : 0))
    pts.push({x: cx + r * Math.cos(t), y: cy + r * Math.sin(t)})
  }
  return pts
}
// A stroke canonicalCut rejects becomes the shortest legal stroke at the centre (it misses: score 0).
const cut = (a, b, off) => canonicalCut(a, b, off) ?? {kind: 'slice', a: {x: .47, y: .5}, b: {x: .53, y: .5}}
/** A full-slate stroke: angle in degrees, through the slate at fraction f along its normal. */
function stroke(deg, f) {
  const t = deg * Math.PI / 180, n = {x: -Math.sin(t), y: Math.cos(t)}, c = {x: .5 + (f - .5) * n.x, y: .5 + (f - .5) * n.y}
  const d = {x: Math.cos(t), y: Math.sin(t)}
  // Clip to the slate (0-1 on both axes): a finger cannot start or end outside it.
  let lo = -2, hi = 2
  for (const k of ['x', 'y']) {
    if (Math.abs(d[k]) < 1e-12) continue
    const u = (0 - c[k]) / d[k], w = (1 - c[k]) / d[k]
    lo = Math.max(lo, Math.min(u, w)); hi = Math.min(hi, Math.max(u, w))
  }
  if (hi - lo < .06) { lo = -.03; hi = .03 }
  return [{x: c.x + lo * d.x, y: c.y + lo * d.y}, {x: c.x + hi * d.x, y: c.y + hi * d.y}]
}

// ---- candidate families for fixed answers (whole-control fractions)
const grid = n => Array.from({length: n + 1}, (_, i) => i / n)
const FIXED = {
  circle: grid(20).map(f => ({f, move: () => ({kind: 'circle', points: circlePoints(.5, .5, .05 + .4 * f)})})),
  stopwatch: grid(200).map(f => ({f, move: () => ({kind: 'stopwatch', stoppedMs: Math.round(100 + 19900 * f)})})),
  slice: [0, 45, 90, 135].flatMap(deg => grid(20).map(f => ({f: [deg, f], move: (t, off) => { const [a, b] = stroke(deg, f); return cut(a, b, off) }}))),
  angle: grid(178).map(f => ({f, move: () => ({kind: 'angle', angleDeg: angle(1 + 178 * f)})})),
  color: grid(12).flatMap(a => grid(10).flatMap(b => grid(10).map(c => ({f: [a, b, c], move: () => ({kind: 'color', guess: color(360 * a, 100 * b, 10 + 82 * c)})})))),
}
// Start-aware: what a control shows before any interaction (angle and color starts). Tests leakage.
const START = {
  angle: [-1, 1].flatMap(s => grid(30).map(f => ({f: [s, f], move: t => ({kind: 'angle', angleDeg: angle(t.startDeg + s * (28 + 120 * f))})}))),
  color: grid(8).flatMap(a => [-1, 0, 1].flatMap(ds => [-1, 0, 1].map(dl => ({f: [a, ds, dl],
    move: t => ({kind: 'color', guess: color(t.start.h + 70 + 220 * a, t.start.s + ds * 26, t.start.l + dl * 19)})})))),
}

// Could a player who sees only the starting positions do better? Group
// by the initial dial sector, or by initial hue sector and lightness band.
// No target, seed, score or puzzle artwork enters the group selector.
export function groupOfStart(t) {
  if (t.kind === 'angle') return Math.floor(t.startDeg / 45)
  if (t.kind === 'color') return Math.floor(t.start.h / 60) * 2 + Number(t.start.l >= 50)
  return 0
}

function learn(rounds, slateRule, calm) {
  const byKind = {}
  for (const round of rounds) for (const t of effectiveTests(round, calm)) {
    const sample = {t, off: offsetFor(round, t, slateRule), difficulty: round.difficulty, group: groupOfStart(t)}
    const list = byKind[t.kind] ??= []
    list.push(sample)
  }
  const fixed = {}, start = {}, grouped = {}
  for (const [kind, candidates] of Object.entries(FIXED)) {
    if (calm && kind === 'stopwatch') continue
    const list = byKind[kind] ?? []
    const groups = new Map()
    let best = candidates[0], top = -1
    // Compare against the same fixed grid in each group. Maximizing totals
    // works here because every candidate is scored on the entire group.
    for (const c of candidates) {
      const totals = new Map()
      let sum = 0
      for (const {t, off, difficulty, group} of list) {
        const n = evaluateTest(t, c.move(t, off), difficulty).score
        sum += n
        if (START[kind]) totals.set(group, (totals.get(group) ?? 0) + n)
      }
      if (sum > top) { top = sum; best = c }
      for (const [id, total] of totals) {
        if (total > (groups.get(id)?.total ?? -1)) groups.set(id, {total, move: c.move})
      }
    }
    let offsetBest = best, offsetTop = top
    for (const c of START[kind] ?? []) {
      let sum = 0
      for (const {t, off, difficulty} of list) sum += evaluateTest(t, c.move(t, off), difficulty).score
      if (sum > offsetTop) { offsetTop = sum; offsetBest = c }
    }
    fixed[kind] = {f: best.f, trainMean: digits(top / Math.max(1, list.length)), move: best.move}
    start[kind] = offsetBest.move
    grouped[kind] = (t, off) => (groups.get(groupOfStart(t))?.move ?? best.move)(t, off)
  }
  return {fixed, start, grouped}
}

// ---- strategies: each returns a move for a test as the screen presents it
const motor = { // stimulus-blind habits a person might fall into
  circle: (t, off, r) => ({kind: 'circle', points: circlePoints(.5, .5, .3, .04, r, .15)}),
  stopwatch: (t, off, r) => ({kind: 'stopwatch', stoppedMs: Math.round(clamp(7000 + 700 * gauss(r), 100, 20000))}),
  slice: (t, off, r) => { const [a, b] = stroke(r() < .5 ? 0 : 90, .5); return cut(a, b, off) },
  angle: () => ({kind: 'angle', angleDeg: 90}),
  color: t => ({kind: 'color', guess: color(t.start.h, t.start.s, t.start.l)}),
}
const untouched = { // submit what the control shows; a gesture never made is the smallest legal one
  circle: () => ({kind: 'circle', points: Array(8).fill({x: .5, y: .5})}),
  stopwatch: () => ({kind: 'stopwatch', stoppedMs: 100}),
  slice: (t, off) => cut({x: .47, y: .5}, {x: .53, y: .5}, off),
  angle: t => ({kind: 'angle', angleDeg: t.startDeg}),
  color: t => ({kind: 'color', guess: {...t.start}}),
}
// Assumed estimation error, sees the stimulus. Not human data.
const estimate = sd => ({
  circle: (t, off, r) => ({kind: 'circle', points: circlePoints(.5, .5, .3, .05 * sd, r, .1 * sd)}),
  stopwatch: (t, off, r) => ({kind: 'stopwatch', stoppedMs: Math.round(clamp(7000 + 450 * sd * gauss(r), 100, 20000))}),
  slice: (t, off, r) => {
    const line = findHalfSplitLine(t.vertices, r() * Math.PI), e = .03 * sd * gauss(r)
    const d = {x: line.b.x - line.a.x, y: line.b.y - line.a.y}, L = Math.hypot(d.x, d.y), n = {x: -d.y / L * e, y: d.x / L * e}
    return cut({x: line.a.x + n.x + off.x, y: line.a.y + n.y + off.y}, {x: line.b.x + n.x + off.x, y: line.b.y + n.y + off.y}, off)
  },
  angle: (t, off, r) => ({kind: 'angle', angleDeg: angle(t.targetDeg + 6 * sd * gauss(r))}),
  color: (t, off, r) => ({kind: 'color', guess: color(t.target.h + 10 * sd * gauss(r), t.target.s + 8 * sd * gauss(r), t.target.l + 6 * sd * gauss(r))}),
})

function play(rounds, pick, slateRule, calm, tag) {
  return rounds.map(round => {
    const r = rng(seedFor('perfect-cal-noise', round.seed, tag))
    const tests = effectiveTests(round, calm).map(t => pick[t.kind](t, offsetFor(round, t, slateRule), r))
    const input = {round, moves: {tests, ...(calm ? {calm: true} : {})}, elapsedMs: 30000}
    if (!validate(input)) throw Error('invalid move from ' + tag)
    return score(input)
  })
}
const summary = s => ({mean: digits(mean(s)), over42: digits(100 * s.filter(x => x > 42).length / s.length), at80: digits(100 * s.filter(x => x >= 80).length / s.length)})
const asPick = learned => Object.fromEntries(Object.entries(learned).map(([k, v]) => [k, (t, off) => v.move(t, off)]))

/** Leakage before interaction: start-aware learner minus the best start-free fixed answer, per kind, held-out. */
function perKind(rounds, pick, slateRule, calm) {
  const by = {}
  for (const round of rounds) for (const t of effectiveTests(round, calm)) (by[t.kind] ??= []).push(evaluateTest(t, pick[t.kind](t, offsetFor(round, t, slateRule), rng(round.seed)), round.difficulty).score)
  return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, digits(mean(v))]))
}

export function calibrate(n = 1500, slateRule = sliceOffset, only = null, series = 'perfect-cal') {
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('Expected a positive integer number of rounds')
  const out = {rounds: n, gates: [42, 80], scenarios: {}}
  for (const sc of SCENARIOS.filter(x => !only || only.includes(x.name))) {
    const calm = sc.variant === 'calm', train = Array.from({length: n}, (_, i) => deal(sc, 'train', i, series)), hold = Array.from({length: n}, (_, i) => deal(sc, 'hold', i, series))
    const trainingSeeds = new Set(train.map(r => r.seed))
    if (trainingSeeds.size !== n || new Set(hold.map(r => r.seed)).size !== n || hold.some(r => trainingSeeds.has(r.seed)))
      throw new Error('Calibration needs distinct training and held-out seeds')
    const {fixed, start: startPick, grouped} = learn(train, slateRule, calm)
    const row = {
      untouched: summary(play(hold, untouched, slateRule, calm, 'untouched')),
      fixedFractions: summary(play(hold, asPick(fixed), slateRule, calm, 'fixed')),
      startAware: summary(play(hold, startPick, slateRule, calm, 'start')),
      groupedStarts: summary(play(hold, grouped, slateRule, calm, 'grouped')),
      groupedByKind: perKind(hold, grouped, slateRule, calm),
      motorHabits: summary(play(hold, motor, slateRule, calm, 'motor')),
      estimateGood: summary(play(hold, estimate(1), slateRule, calm, 'est1')),
      estimateRough: summary(play(hold, estimate(2), slateRule, calm, 'est2')),
      fixedByKind: perKind(hold, asPick(fixed), slateRule, calm),
      startAwareByKind: perKind(hold, startPick, slateRule, calm),
      learned: Object.fromEntries(Object.entries(fixed).map(([k, v]) => [k, {f: v.f, trainMean: v.trainMean}])),
    }
    out.scenarios[sc.name] = row
  }
  return out
}

/** Prototype only, never activated: the shipped moving slate applied to every mode, same seed stream. */
export const slateEverywhere = (test, context) => sliceOffset(test, {...context, mode: 'endless'})

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] ?? 1500), dir = process.argv[3] ?? '.cache/quality/claude/perfect'
  mkdirSync(dir, {recursive: true})
  const live = calibrate(n, sliceOffset, null, process.argv[4])
  const ranked = SCENARIOS.filter(s => s.mode !== 'endless').map(s => s.name)
  const forced = calibrate(n, slateEverywhere, ranked, process.argv[4])
  const proto = {...live, scenarios: {...live.scenarios, ...forced.scenarios}}
  writeFileSync(join(dir, 'perfect-calibration.json'), JSON.stringify({live, prototypeSlateEverywhere: proto}, null, 1))
  for (const [k, v] of Object.entries(live.scenarios)) console.log(k.padEnd(22), JSON.stringify({u: v.untouched.over42, fixed: [v.fixedFractions.over42, v.fixedFractions.at80], start: v.startAware.over42, grouped: v.groupedStarts.over42, motor: [v.motorHabits.over42, v.motorHabits.at80], est: [v.estimateGood.over42, v.estimateRough.over42], proto: [proto.scenarios[k].fixedFractions.over42, proto.scenarios[k].motorHabits.over42]}), JSON.stringify(v.fixedByKind), JSON.stringify(v.startAwareByKind))
}
