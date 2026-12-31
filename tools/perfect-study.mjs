// Practice-only Perfect study: changing per-deal targets. Offline, deterministic, not wired anywhere.
//   node tools/perfect-study.mjs [rounds=800] [outDir=.cache/quality/perfect-study] [heldOut=rounds] [holdSet=hold]
// Each round starts with the shipped Endless deal. The variant gives the clock a changing
// goal and the circle a visible guide. It also changes starting controls and colour tolerance.
// Blind learners never read a target; honest players are assumed error models, not human data.
import {mkdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {rng, seedFor, points} from '../packages/game-core/common.ts'
import {effectiveTests, evaluateCircle, evaluateStopwatch, evaluateTest, findHalfSplitLine, generate} from '../packages/game-core/perfect.ts'
import {canonicalCut, sliceOffset} from '../packages/game-core/slicePresentation.ts'

const digits = (n, p = 2) => +n.toFixed(p)
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1)
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
function gauss(r) { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
const grid = n => Array.from({length: n + 1}, (_, i) => i / n)

/** The variant's parameters. Guide limits keep a 0.16 minimum radius and a margin on a 288 px slate (320 px screen). */
// Defaults are the smallest set found that brings medium blind play near the 10% bar (docs/perfect-study.md).
export const STUDY = {goal: {lo: 2000, hi: 12000, step: 500}, guide: {centre: [.32, .68], radius: [.16, .3]}, fitK: .6, colourScale: .7, aggregate: 'mean', freshStarts: true}

/** Variant fields, from their own seed stream so the base deal is unchanged. */
export function variantOf(round) {
  const r = rng(seedFor('perfect-study-v1', round.seed, round.difficulty))
  const {lo, hi, step} = STUDY.goal, goalMs = lo + step * Math.floor(r() * ((hi - lo) / step + 1))
  const [c0, c1] = STUDY.guide.centre, [r0, r1] = STUDY.guide.radius
  const guide = {x: +(c0 + (c1 - c0) * r()).toFixed(3), y: +(c0 + (c1 - c0) * r()).toFixed(3), r: +(r0 + (r1 - r0) * r()).toFixed(3)}
  // Fresh starts: the dial and colour start where the variant stream says, independent of the target.
  const starts = {angle: Math.round(15 + 153 * r()), color: {h: Math.floor(360 * r()), s: Math.round(20 + 70 * r()), l: Math.round(24 + 54 * r())}}
  return {goalMs, guide, starts}
}
/** The test as the screen presents it: with fresh starts, the start fields are replaced (target untouched). */
export function shown(t, v, rule = 'live') {
  if (!STUDY.freshStarts || rule === 'live') return t
  if (t.kind === 'angle') return {...t, startDeg: v.starts.angle}
  if (t.kind === 'color') return {...t, start: v.starts.color}
  return t
}

/**
 * Scoring rules. 'live' = today's scores, which ignore both new fields (the baseline).
 * 'retain' keeps every existing formula and only feeds the stopwatch its goal and multiplies the circle by a fit.
 * 'scaled' also scales stopwatch tolerance with the goal (scalar timing); measured once, it changed nothing material.
 * 'strict' is 'retain' plus a tighter colour tolerance (STUDY.colourScale).
 */
export function scoreTest(rule, round, v, t, move) {
  if (rule !== 'live' && t.kind === 'stopwatch') {
    const goal = v.goalMs, adj = rule === 'scaled' ? 7000 / goal : 1
    const e = evaluateStopwatch({...t, targetMs: goal}, {kind: 'stopwatch', stoppedMs: goal + (move.stoppedMs - goal) * adj}, round.difficulty)
    return e.score
  }
  if (rule !== 'live' && t.kind === 'circle') {
    const e = evaluateCircle({...t, guideCenter: {x: v.guide.x, y: v.guide.y}, targetRadius: v.guide.r}, move, round.difficulty)
    const miss = Math.hypot(e.fitted.cx - v.guide.x, e.fitted.cy - v.guide.y) / v.guide.r + Math.abs(e.fitted.r - v.guide.r) / v.guide.r
    return points(e.score * clamp(1 - miss / STUDY.fitK, 0, 1))
  }
  if (rule === 'strict' && t.kind === 'color') {
    // Same formula, the medium tolerance tightened by STUDY.colourScale (easy and hard keep their ratio).
    const e = evaluateTest(t, move, round.difficulty)
    const maxDE = {easy: .44, medium: .39, hard: .34}[round.difficulty] * STUDY.colourScale
    return points(100 * Math.pow(clamp(1 - Math.max(0, e.deltaE - .006) / maxDE, 0, 1), 1.25))
  }
  return evaluateTest(t, move, round.difficulty).score
}

// ---- gestures in slate terms
function ring(cx, cy, r0, r = null, wobble = 0, gap = 0) {
  const pts = [], phase = r ? r() * 6.283 : 0
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * (2 * Math.PI - gap), rr = r0 * (1 + wobble * Math.sin(3 * a + phase) + (r ? wobble * .3 * gauss(r) : 0))
    pts.push({x: clamp(cx + rr * Math.cos(a), -.1, 1.1), y: clamp(cy + rr * Math.sin(a), -.1, 1.1)})
  }
  return {kind: 'circle', points: pts}
}
function stroke(deg, f) {
  const t = deg * Math.PI / 180, n = {x: -Math.sin(t), y: Math.cos(t)}, c = {x: .5 + (f - .5) * n.x, y: .5 + (f - .5) * n.y}, d = {x: Math.cos(t), y: Math.sin(t)}
  let lo = -2, hi = 2
  for (const k of ['x', 'y']) if (Math.abs(d[k]) > 1e-12) { const u = -c[k] / d[k], w = (1 - c[k]) / d[k]; lo = Math.max(lo, Math.min(u, w)); hi = Math.min(hi, Math.max(u, w)) }
  if (hi - lo < .06) { lo = -.03; hi = .03 }
  return [{x: c.x + lo * d.x, y: c.y + lo * d.y}, {x: c.x + hi * d.x, y: c.y + hi * d.y}]
}
const cut = (a, b, off) => canonicalCut(a, b, off) ?? {kind: 'slice', a: {x: .47, y: .5}, b: {x: .53, y: .5}}
const hsl = (h, s, l) => ({h: Math.round(clamp(h, 0, 360)), s: Math.round(clamp(s, 0, 100)), l: Math.round(clamp(l, 10, 92))})
const dial = d => Math.round(clamp(d, 1, 179))

// Fixed candidates (whole-control fractions) and start-aware ones (offsets from what a control shows first).
export const FIXED = {
  circle: grid(6).flatMap(x => grid(6).flatMap(y => grid(10).map(f => (() => ring(.3 + .4 * x, .3 + .4 * y, .05 + .35 * f))))),
  stopwatch: grid(200).map(f => () => ({kind: 'stopwatch', stoppedMs: Math.round(100 + 19900 * f)})),
  slice: [0, 45, 90, 135].flatMap(deg => grid(20).map(f => (t, off) => { const [a, b] = stroke(deg, f); return cut(a, b, off) })),
  angle: grid(178).map(f => () => ({kind: 'angle', angleDeg: dial(1 + 178 * f)})),
  color: grid(12).flatMap(a => grid(10).flatMap(b => grid(10).map(c => () => ({kind: 'color', guess: hsl(360 * a, 100 * b, 10 + 82 * c)})))),
}
const START = {
  angle: [-1, 1].flatMap(s => grid(30).map(f => t => ({kind: 'angle', angleDeg: dial(t.startDeg + s * (28 + 120 * f))}))),
  color: grid(8).flatMap(a => [-1, 0, 1].flatMap(ds => [-1, 0, 1].map(dl => t => ({kind: 'color', guess: hsl(t.start.h + 70 + 220 * a, t.start.s + ds * 26, t.start.l + dl * 19)})))),
  // The watch is visible until hideAfterMs, which the deal does not tie to the goal: stop a learned factor after it.
  stopwatch: grid(40).map(f => t => ({kind: 'stopwatch', stoppedMs: Math.round(t.hideAfterMs * (1 + 4 * f))})),
}

const UNTOUCHED = {
  circle: () => ({kind: 'circle', points: Array(8).fill({x: .5, y: .5})}), stopwatch: () => ({kind: 'stopwatch', stoppedMs: 100}),
  slice: (t, off) => cut({x: .47, y: .5}, {x: .53, y: .5}, off), angle: t => ({kind: 'angle', angleDeg: t.startDeg}), color: t => ({kind: 'color', guess: {...t.start}}),
}
// Honest players see the stimulus. sd 1 = noisy small-screen play, .5 = skilled. Assumed, not measured.
// Match the control arm to the actual dial and slate. Drawing near the pin
// is just one example of skilled freehand play on the unscored original guide.
export const honest = (sd, rule) => ({
  circle: (t, off, v, r) => {
    const g = rule === 'live' ? {...t.guideCenter, r: t.targetRadius} : v.guide
    return ring(g.x + .025 * sd * gauss(r), g.y + .025 * sd * gauss(r), g.r * (1 + .08 * sd * gauss(r)), r, .05 * sd, .12 * sd)
  },
  stopwatch: (t, off, v, r) => ({kind: 'stopwatch', stoppedMs: Math.round(clamp((rule === 'live' ? t.targetMs : v.goalMs) * (1 + .08 * sd * gauss(r)), 100, 20000))}),
  slice: (t, off, v, r) => {
    const line = findHalfSplitLine(t.vertices, r() * Math.PI), d = {x: line.b.x - line.a.x, y: line.b.y - line.a.y}, L = Math.hypot(d.x, d.y), e = .035 * sd * gauss(r)
    const n = {x: -d.y / L * e, y: d.x / L * e}
    return cut({x: line.a.x + n.x + off.x, y: line.a.y + n.y + off.y}, {x: line.b.x + n.x + off.x, y: line.b.y + n.y + off.y}, off)
  },
  angle: (t, off, v, r) => ({kind: 'angle', angleDeg: dial(t.targetDeg + 7 * sd * gauss(r))}),
  color: (t, off, v, r) => ({kind: 'color', guess: hsl(t.target.h + 12 * sd * gauss(r), t.target.s + 9 * sd * gauss(r), t.target.l + 7 * sd * gauss(r))}),
})

const deal = (set, difficulty, calm, i) => generate(seedFor('perfect-study', set, difficulty, calm ? 'calm' : 'std', i) >>> 0 || 1, difficulty, 'en', 'endless', calm ? 'calm' : undefined)
export const offOf = (round, t) => t.kind === 'slice' ? sliceOffset(t, {seed: round.seed, mode: 'endless'}) : {x: 0, y: 0}
const testsOf = (round, calm, v, rule) => effectiveTests(round, calm).map(t => shown(t, v, rule))

// Learns on at most CAP training tests per kind (the first ones dealt), to bound CPU.
export const CAP = 360
function learn(rule, rows, calm, families, seed = null) {
  const byKind = {}
  for (const round of rows) { const v = variantOf(round); for (const t of testsOf(round, calm, v, rule)) { const l = byKind[t.kind] ??= []; if (l.length < CAP) l.push([round, v, t]) } }
  const out = {}
  for (const [kind, list] of Object.entries(byKind)) {
    let best = seed?.[kind]?.c ?? null, top = seed?.[kind]?.top ?? -1
    for (const c of seed ? (families[kind] ?? []) : FIXED[kind]) {
      const m = mean(list.map(([round, v, t]) => scoreTest(rule, round, v, t, c(t, offOf(round, t)))))
      if (m > top) { top = m; best = c }
    }
    out[kind] = {c: best, top}
  }
  return out
}
// Grouped by what a control shows first: one learned fixed answer per start sector (angle: 45 degrees; colour:
// six hue sectors x two lightness bands). This is the strongest start-aware opponent in the original calibration.
const GROUP = {angle: t => Math.floor(t.startDeg / 45), color: t => Math.floor(t.start.h / 60) * 2 + (t.start.l >= 50 ? 1 : 0)}
function learnGrouped(rule, rows, calm, base) {
  const out = picks(base)
  for (const kind of Object.keys(GROUP)) {
    const groups = {}
    for (const round of rows) { const v = variantOf(round); for (const t of testsOf(round, calm, v, rule)) if (t.kind === kind) (groups[GROUP[kind](t)] ??= []).push([round, v, t]) }
    const table = {}
    for (const [g, list] of Object.entries(groups)) {
      let best = out[kind], top = -1
      for (const c of FIXED[kind]) { const m = mean(list.slice(0, CAP).map(([round, v, t]) => scoreTest(rule, round, v, t, c(t)))); if (m > top) { top = m; best = c } }
      table[g] = best
    }
    const fallback = out[kind]
    out[kind] = (t, off, v, r) => (table[GROUP[kind](t)] ?? fallback)(t, off, v, r)
  }
  return out
}
const picks = learned => Object.fromEntries(Object.entries(learned).map(([k, v]) => [k, v.c]))
function byKind(rule, rows, calm, pick) {
  const by = {}
  for (const round of rows) { const v = variantOf(round), r = rng(round.seed); for (const t of testsOf(round, calm, v, rule)) (by[t.kind] ??= []).push(scoreTest(rule, round, v, t, pick[t.kind](t, offOf(round, t), v, r))) }
  return Object.fromEntries(Object.entries(by).map(([k, a]) => [k, digits(mean(a))]))
}
function play(rule, rows, calm, pick, tag) {
  return rows.map(round => {
    const v = variantOf(round), r = rng(seedFor('perfect-study-noise', round.seed, tag))
    const s = testsOf(round, calm, v, rule).map(t => scoreTest(rule, round, v, t, pick[t.kind](t, offOf(round, t), v, r)))
    return points(STUDY.aggregate === 'median' ? [...s].sort((a, b) => a - b)[1] : mean(s))
  })
}
const summary = s => ({mean: digits(mean(s)), over42: digits(100 * s.filter(x => x > 42).length / s.length), at80: digits(100 * s.filter(x => x >= 80).length / s.length)})

export function study(n = 800, rules = ['live', 'strict'], difficulties = ['easy', 'medium', 'hard'], heldOut = n, holdSet = 'hold') {
  if (![n, heldOut].every(k => Number.isSafeInteger(k) && k > 0) || holdSet === 'train') throw new Error('Separate, nonempty training and test sets required')
  const out = {rounds: heldOut, training: n, holdSet, bar: {over42: 10, at80: 2}, study: STUDY, results: {}}
  for (const difficulty of difficulties) for (const calm of [false, true]) {
    const train = Array.from({length: n}, (_, i) => deal('train', difficulty, calm, i)), hold = Array.from({length: heldOut}, (_, i) => deal(holdSet, difficulty, calm, i))
    for (const rule of rules) {
      const learned = learn(rule, train, calm, {}), fixed = picks(learned), start = picks(learn(rule, train, calm, START, learned))
      out.results[`${difficulty}${calm ? ' calm' : ''} / ${rule}`] = {
        fixed: summary(play(rule, hold, calm, fixed, 'fixed')),
        startAware: summary(play(rule, hold, calm, start, 'start')),
        grouped: summary(play(rule, hold, calm, learnGrouped(rule, train, calm, learned), 'grouped')),
        untouched: summary(play(rule, hold, calm, UNTOUCHED, 'untouched')),
        fixedByKind: byKind(rule, hold, calm, fixed),
        noisy: summary(play(rule, hold, calm, honest(1, rule), 'noisy')),
        skilled: summary(play(rule, hold, calm, honest(.5, rule), 'skilled')),
      }
    }
  }
  return out
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] ?? 800), dir = process.argv[3] ?? '.cache/quality/perfect-study'
  const r = study(n, undefined, undefined, Number(process.argv[4] ?? n), process.argv[5] || 'hold')
  mkdirSync(dir, {recursive: true})
  writeFileSync(join(dir, 'perfect-study.json'), JSON.stringify(r, null, 1))
  for (const [k, v] of Object.entries(r.results)) console.log(k.padEnd(22), Object.entries(v).filter(([, x]) => x.over42 !== undefined).map(([s, x]) => `${s} ${x.over42}/${x.at80}/${x.mean}`).join('  '))
}
