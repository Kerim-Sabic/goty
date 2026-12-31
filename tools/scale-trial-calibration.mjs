// Held-out calibration of the To Scale trials (packages/game-core/scaleTrial.ts). Offline and deterministic.
//   node tools/scale-trial-calibration.mjs [boards=6000] > out.json
// trial-1: three pieces, each with a piece reference within 12x. trial-2: five shuffled pieces and the same 1 m staff.
// Strategies are scripts, not people. Blind ones never see a piece's size: they may use the start, the
// reference shown and its size, the position on the board, and anything learned from training boards.
// Honest players are a log-normal relative error (an assumption, not human evidence).
// A sim exposes leaks against the opponents tried; it cannot show fairness.
import {pathToFileURL} from 'node:url'
import {rng, seedFor} from '../packages/game-core/common.ts'
import {chain, scaleScore} from '../packages/game-core/scale.ts'
import {POOL, RANGE, STAFF, STAFF_POOL, comparators, generateStaffTrial, generateTrial, lattice, scaleTrial, size, snap} from '../packages/game-core/scaleTrial.ts'

const digits = (n, p = 2) => Number.isFinite(n) ? +n.toFixed(p) : null
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1)
const xp = s => 10 + Math.ceil(.6 * s)
const GATE = 42, BOSS = 65, EIGHTY = 79
function gauss(r) { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
const deal = {'trial-1': generateTrial, 'trial-2': generateStaffTrial}
const refSize = t => t.reference === undefined ? STAFF : size(t.reference)
const refKey = t => t.reference === undefined ? 'staff' : t.reference

/** Disjoint seed sets: training boards never share a seed with held-out boards. */
export const boards = (version, set, n) => Array.from({length: n}, (_, i) => deal[version](seedFor('scale-trial-cal', set, i) >>> 0 || 1))

// Answers a learner may settle on: every piece size (both pools) and a fine log grid over the range.
export const CANDIDATES = [...new Set([...STAFF_POOL.map(i => snap(size(i))),
  ...Array.from({length: 161}, (_, i) => snap(RANGE.lo * (RANGE.hi / RANGE.lo) ** (i / 160)))])].sort((a, b) => a - b)
const RATIOS = Array.from({length: 97}, (_, i) => 2 ** ((i - 48) / 12))
const score1 = (t, g) => scaleScore(g, size(t.piece))
const items = rows => rows.flatMap(b => b.items)
/** The option with the most pieces above the gate (ties: best mean). */
function learn(list, guessFor, options) {
  let best = options[0], top = [-1, -1]
  for (const o of options) {
    const s = list.map(t => score1(t, guessFor(t, o)))
    const v = [s.filter(x => x > GATE).length, mean(s)]
    if (v[0] > top[0] || v[0] === top[0] && v[1] > top[1]) { top = v; best = o }
  }
  return best
}
/**
 * One answer per board position, chosen together to clear the median on the most training boards.
 * Coordinate ascent from every single-answer start and from evenly spaced sets, so it can exploit the
 * spacing rule (pieces at least 2.25x apart) by spreading its own answers. For three positions,
 * exhaustive() checks that the ascent reached the true optimum.
 */
const slots = rows => rows[0].items.length
function hits(rows) {
  return [...Array(slots(rows)).keys()].map(k => CANDIDATES.map(c => Uint8Array.from(rows, b => +(score1(b.items[k], c) > GATE))))
}
function jointPositions(rows) {
  const C = CANDIDATES, n = rows.length, N = slots(rows), need = (N + 1) >> 1, hit = hits(rows)
  const count = t => { let w = 0; for (let i = 0; i < n; i++) { let h = 0; for (let k = 0; k < N; k++) h += hit[k][t[k]][i]; w += +(h >= need) } return w }
  const step = N > 3 ? 12 : 8, starts = C.map((_, i) => Array(N).fill(i))
  for (let i = 0; i < C.length; i += step) for (let j = i + step; j < C.length; j += step) starts.push(Array.from({length: N}, (_, k) => Math.min(C.length - 1, i + k * (j - i))))
  // Only boards one hit short without k can change the outcome. Group those
  // by specimen once per position, then evaluate all candidate sizes in order.
  // A strict gain keeps the original tie rule, including the initial answer.
  const scores = C.map(c => chain.map((_, piece) => +(score1({piece}, c) > GATE)))
  const freq = new Uint32Array(chain.length)
  const pieces = Array.from({length: N}, (_, k) => rows.map(b => b.items[k].piece))
  let best = starts[0], top = -1
  for (const s0 of starts) {
    let cur = [...s0], v = count(cur), moved = true
    for (let round = 0; moved && round < 8; round++) {
      moved = false
      for (let k = 0; k < N; k++) {
        freq.fill(0)
        let fixed = 0
        for (let i = 0; i < n; i++) {
          let h = 0
          for (let j = 0; j < N; j++) if (j !== k) h += hit[j][cur[j]][i]
          if (h >= need) fixed++
          else if (h === need - 1) freq[pieces[k][i]]++
        }
        for (let c = 0; c < C.length; c++) {
          if (c === cur[k]) continue
          let w = fixed
          for (let i = 0; i < freq.length; i++) w += freq[i] * scores[c][i]
          if (w > v) { v = w; cur[k] = c; moved = true }
        }
      }
    }
    if (v > top) { top = v; best = cur }
  }
  return best.map(i => C[i])
}
/** Every triple of answers, over the distinct hit patterns per position: the true training optimum. */
export function exhaustive(rows) {
  const n = rows.length, W = Math.ceil(n / 32), hit = hits(rows)
  if (hit.length !== 3) throw Error('three positions only')
  const sets = hit.map(per => { const seen = new Map()
    per.forEach((h, c) => { const b = new Uint32Array(W); h.forEach((x, i) => { if (x) b[i >> 5] |= 1 << (i & 31) }); const key = b.join(); if (!seen.has(key)) seen.set(key, [CANDIDATES[c], b]) })
    return [...seen.values()] })
  const pc = x => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24 }
  let top = -1, best
  for (const [a, A] of sets[0]) for (const [b, B] of sets[1]) for (const [c, C3] of sets[2]) {
    let v = 0; for (let w = 0; w < W; w++) v += pc((A[w] & B[w]) | (A[w] & C3[w]) | (B[w] & C3[w]))
    if (v > top) { top = v; best = [a, b, c] }
  }
  return {answers: best, trainOver42: digits(100 * top / n), classes: sets.map(x => x.length)}
}

/** Each strategy learns on training boards; guess(item, position, learned). */
export const STRATEGIES = {
  untouched: {blind: true, train: () => null, guess: t => t.start},
  constant: {blind: true, train: rows => learn(items(rows), (_, v) => v, CANDIDATES), guess: (_, k, v) => v},
  referenceAware: {blind: true, train: rows => learn(items(rows), (t, f) => snap(refSize(t) * f), RATIOS), guess: (t, k, f) => snap(refSize(t) * f)},
  perReference: {blind: true, train(rows) {
    const table = {}
    for (const key of new Set(items(rows).map(refKey))) table[key] = learn(items(rows).filter(t => refKey(t) === key), (_, v) => v, CANDIDATES)
    return table
  }, guess: (t, k, table) => table[refKey(t)] ?? snap(refSize(t))},
  perPosition: {blind: true, train: jointPositions, guess: (t, k, three) => three[k]},
  skilled: {blind: false, sd: .15}, typical: {blind: false, sd: .3}, rough: {blind: false, sd: .6}, expert: {blind: false, sd: 0},
}
function play(name, rows, learned) {
  const S = STRATEGIES[name]
  return rows.map(b => {
    const r = rng(seedFor('scale-trial-noise', b.seed, name))
    const guesses = b.items.map((t, k) => S.blind ? S.guess(t, k, learned) : snap(size(t.piece) * 2 ** (S.sd * gauss(r))))
    const input = {round: b, moves: {guesses}, elapsedMs: 5000}
    if (!scaleTrial.validate(input)) throw Error('illegal move from ' + name)
    return scaleTrial.score(input)
  })
}
function summary(s) {
  const n = s.length, above = g => digits(100 * s.filter(x => x > g).length / n)
  return {n, mean: digits(mean(s)), xp: digits(mean(s.map(xp))), over42: above(GATE), over65: above(BOSS), at80: above(EIGHTY)}
}
const duel = (a, b) => digits(100 * a.filter((x, i) => x >= b[i]).length / a.length)

/** How many pieces each trial-1 reference leaves possible. One or two means the reference nearly gives the answer away. */
export function ambiguity() {
  return Object.fromEntries(POOL.map(ref => [chain[ref].id, POOL.filter(i => i !== ref && comparators(i, []).includes(ref)).map(i => chain[i].id)]))
}

export function calibrate(n = 6000, versions = ['trial-1', 'trial-2']) {
  const out = {boards: n, legalValues: lattice().length, versions: {}}
  for (const version of versions) {
    const train = boards(version, 'train', n), hold = boards(version, 'hold', n)
    const row = {pool: version === 'trial-2' ? STAFF_POOL.length : POOL.length, pieces: train[0].items.length, strategies: {}, learned: {}}
    const typical = play('typical', hold), skilled = play('skilled', hold)
    for (const [name, S] of Object.entries(STRATEGIES)) {
      const learned = S.blind ? S.train(train) : null, s = play(name, hold, learned)
      if (name === 'constant' || name === 'perPosition' || name === 'referenceAware') row.learned[name] = learned
      row.strategies[name] = {blind: S.blind, ...summary(s), ...(S.blind ? {beatsTypical: duel(s, typical), beatsSkilled: duel(s, skilled)} : {})}
    }
    if (train[0].items.length === 3) { const e = exhaustive(train); row.exhaustiveTriple = {...e, holdOver42: summary(play('perPosition', hold, e.answers)).over42} }
    const blind = Object.entries(row.strategies).filter(([, v]) => v.blind).sort((a, b) => b[1].over42 - a[1].over42 || b[1].mean - a[1].mean)
    row.strongestBlind = blind[0][0]
    // Per piece: how often the strongest learner clears 42 on that piece. High rows show what leaks.
    const S = STRATEGIES[row.strongestBlind], learned = S.train(train), perPiece = {}
    for (const b of hold) b.items.forEach((t, k) => {
      const e = perPiece[t.id] ??= {n: 0, over42: 0}
      e.n++; if (score1(t, S.guess(t, k, learned)) > GATE) e.over42++
    })
    row.strongestLeakByPiece = Object.fromEntries(Object.entries(perPiece).map(([k, v]) => [k, digits(100 * v.over42 / v.n)]).sort((a, b) => b[1] - a[1]))
    out.versions[version] = row
  }
  out.ambiguity = ambiguity()
  return out
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(calibrate(Number(process.argv[2] ?? 6000)), null, 1))
