// Frontier fairness experiment for To Scale. Offline and deterministic: no tickets, users or writes.
//   node tools/frontier-experiment.mjs [rounds=6000] [days=365] > out.json
// Versions compared, all intact:
//   legacy   scale.ts as shipped              sight-1  scalePresentation.ts as shipped
//   sight-2u PROTOTYPE, local to this file: the unit is hidden. One absolute range in metres for every piece,
//            a 3-significant-digit lattice, and a start drawn from the seed alone. Scored by the real scaleScore.
// Boards of k distinct pieces score the rounded mean, so a k-piece board is one capture attempt.
// Gates and XP are the repository's: capture needs a score strictly above the defense (world.ts attack),
// frontier attacks are dealt at Medium (world.ts attackTicket), XP = 10 + ceil(0.6 * score) (progress.ts).
// Strategies come from tools/scale-calibration.mjs. Blind ones never see the piece's size.
// Honest players are modelled as a log-normal relative error, which is an assumption, not human evidence.
import {pathToFileURL} from 'node:url'
import {rng, seedFor} from '../packages/game-core/common.ts'
import {chain, meters, scale, scaleScore} from '../packages/game-core/scale.ts'
import {ASSUMPTIONS, GATES, RULES, STRATEGIES} from './scale-calibration.mjs'
import {band, tick} from '../packages/game-core/scalePresentation.ts'

const digits = (n, p = 2) => Number.isFinite(n) ? +n.toFixed(p) : null
const mean = a => { let s = 0; for (const x of a) s += x; return a.length ? s / a.length : 0 }
const xp = s => 10 + Math.ceil(.6 * s)
const DIFFICULTY = 'medium'

// sight-2u PROTOTYPE. Same absolute range for every piece, so the unit no longer narrows the answer.
export const ABSOLUTE = {lo: .05, hi: 6.4e6}
const snap3 = v => Math.min(ABSOLUTE.hi, Math.max(ABSOLUTE.lo, Number(Number(v).toPrecision(3))))
export const sight2u = {
  deal(seed, d) {
    const r = scale.generate(seed, d, 'en', 'endless')
    const p = .2 + .6 * rng(seedFor('scale-sight-2u', seed))()
    return {...r, start: snap3(ABSOLUTE.lo * (ABSOLUTE.hi / ABSOLUTE.lo) ** p)}
  },
  plugin: {
    validate: ({round, moves}) => !!chain[round?.piece] && Number.isFinite(moves?.guess) && snap3(moves.guess) === moves.guess,
    score: ({round, moves}) => scaleScore(moves.guess, meters(chain[round.piece])),
  },
  // Answers are entered in metres here; the display may choose cm, m or km from the entered length.
  track: round => ({lo: ABSOLUTE.lo, hi: ABSOLUTE.hi, start: round.start, unit: 'm',
    at: p => snap3(ABSOLUTE.lo * (ABSOLUTE.hi / ABSOLUTE.lo) ** p), snap: snap3}),
  hidesUnit: true,
}
// sight-2w PROTOTYPE: sight-2u plus a wider reference. Today a reference sits within 0.4-3.35x of the piece
// (scale.ts pairable), so the displayed reference alone predicts the answer. Here any other piece within
// WIDE x either way may be the reference. Honest error is modelled the same, though a far reference may be harder.
export const WIDE = 12
export const sight2w = {...sight2u, deal(seed, d) {
  const r = sight2u.deal(seed, d), m = meters(chain[r.piece])
  const options = chain.map((t, i) => i).filter(i => i !== r.piece && Math.max(meters(chain[i]) / m, m / meters(chain[i])) <= WIDE)
  // A piece with no other piece that close keeps today's reference: more content is the only fix there.
  if (!options.length) return {...r, narrow: true}
  return {...r, reference: options[Math.floor(rng(seedFor('scale-sight-2w-ref', seed))() * options.length)]}
}}
/** ABLATION: sight-1 (unit shown) with only the wider reference, to separate the two changes. */
export const sight1w = {...RULES['sight-1'], deal(seed, d) {
  const r = RULES['sight-1'].deal(seed, d), w = sight2w.deal(seed, d)
  return {...r, reference: w.reference}
}, plugin: {
  // The sight-1 lattice and score; only the pairing check is dropped, because the reference is now wide.
  validate: ({round, moves}) => { const t = chain[round?.piece]; if (!t || !Number.isFinite(moves?.guess)) return false
    const {lo, hi, step} = band(t.unit); return tick(moves.guess, lo, hi, step) === moves.guess },
  score: ({round, moves}) => scaleScore(moves.guess, chain[round.piece].truth)}}
export const VERSIONS = {legacy: RULES.legacy, 'sight-1': RULES['sight-1'], 'sight-1w': sight1w, 'sight-2u': sight2u, 'sight-2w': sight2w}
/** The t108 bar for a fair frontier: the best blind board beats 42 at most 10% and reaches 80 at most 2%. */
export const FAIR = {blindOver42: 10, blindAt80: 2}
export const fair = row => row.bestBlind.over42 <= FAIR.blindOver42 && row.bestBlind.at80 <= FAIR.blindAt80

/** Rounds from disjoint seed sets. Training and held-out never share a seed. */
function rounds(version, set, n) {
  const out = []
  for (let i = 0; i < n; i++) {
    const seed = seedFor('frontier', set, DIFFICULTY, i) >>> 0 || 1
    out.push({seed, round: VERSIONS[version].deal(seed, DIFFICULTY, 'endless')})
  }
  return out
}
function scoreOf(version, round, guess) {
  const input = {round, moves: {guess}, elapsedMs: ASSUMPTIONS.elapsedMs}, P = VERSIONS[version].plugin
  return P.validate(input) ? P.score(input) : 0
}
function play(version, rows, name, param, perUnit) {
  const S = STRATEGIES[name], V = VERSIONS[version]
  return rows.map(({seed, round}) => {
    const t = V.track(round), p = perUnit ? perUnit[t.unit] : param
    return scoreOf(version, round, S.guess(round, t, rng(seedFor('frontier-noise', seed, name, String(param))), p))
  })
}
/** Pick a blind strategy's parameter on training rows; per-unit only where the unit is shown. */
function fitBlind(version, name, train) {
  const S = STRATEGIES[name], V = VERSIONS[version]
  if (S.perUnit) {
    if (V.hidesUnit) return null
    const best = {}
    for (const u of ['cm', 'm', 'km']) {
      const rows = train.filter(r => V.track(r.round).unit === u)
      let top = -1
      for (const p of S.params) { const v = mean(play(version, rows, name, p)); if (v > top) { top = v; best[u] = p } }
      best[u] ??= .5
    }
    return {perUnit: best}
  }
  let top = -1, param = S.params[0]
  for (const p of S.params) { const v = mean(play(version, train, name, p)); if (v > top) { top = v; param = p } }
  return {param}
}
/** k distinct pieces per board, from consecutive held-out rows; a board scores the rounded mean. */
function boards(rows, scores, k, agg = 'mean') {
  const out = []
  let i = 0
  while (i + k <= rows.length) {
    const seen = new Set(), pick = []
    let j = i
    while (pick.length < k && j < rows.length) { const p = rows[j].round.piece; if (!seen.has(p)) { seen.add(p); pick.push(scores[j]) } j++ }
    if (pick.length < k) break
    out.push(agg === 'median' ? [...pick].sort((a, b) => a - b)[(k - 1) >> 1] : Math.round(mean(pick)))
    i = j
  }
  return out
}
function summary(s) {
  const n = s.length, above = g => s.filter(x => x > g).length * 100 / n
  return {n, mean: digits(mean(s)), xp: digits(mean(s.map(xp))), over42: digits(above(GATES.frontier)), over65: digits(above(GATES.boss)),
    at80: digits(above(GATES.eighty))}
}
/** Blind takes ties: an instant input finishes first (server/engine.ts winner). */
const duel = (a, b) => digits(100 * a.filter((x, i) => x >= b[i]).length / Math.min(a.length, b.length))

export function experiment({n = 6000, ks = [1, 2, 3, 4, 5]} = {}) {
  const out = {difficulty: DIFFICULTY, heldOutRounds: n, assumptions: ASSUMPTIONS.label, versions: {}}
  for (const version of Object.keys(VERSIONS)) {
    const train = rounds(version, 'train', n), hold = rounds(version, 'hold', n)
    const blind = {}
    for (const [name, S] of Object.entries(STRATEGIES)) {
      if (!S.blind) continue
      const fit = fitBlind(version, name, train)
      if (fit) blind[name] = {fit, scores: play(version, hold, name, fit.param, fit.perUnit)}
    }
    const honest = {skilled: play(version, hold, 'logEstimate', .15), typical: play(version, hold, 'logEstimate', .3),
      rough: play(version, hold, 'logEstimate', .6), expert: play(version, hold, 'expert', 0)}
    const row = {}
    for (const k of ks) {
      const b = Object.fromEntries(Object.entries(blind).map(([name, v]) => [name, boards(hold, v.scores, k)]))
      const h = Object.fromEntries(Object.entries(honest).map(([name, v]) => [name, boards(hold, v, k)]))
      // The best blind strategy is the one with the most frontier captures on these held-out boards.
      const [bestName, best] = Object.entries(b).sort((x, y) => summary(y[1]).over42 - summary(x[1]).over42 || summary(y[1]).mean - summary(x[1]).mean)[0]
      row[k] = {boards: best.length, bestBlind: {strategy: bestName, ...summary(best),
        beatsSkilled: duel(best, h.skilled), beatsTypical: duel(best, h.typical)},
        blind: Object.fromEntries(Object.entries(b).map(([name, s]) => [name, summary(s)])),
        honest: Object.fromEntries(Object.entries(h).map(([name, s]) => [name, summary(s)])),
        xpGapTypicalMinusBlind: digits(summary(h.typical).xp - summary(best).xp)}
    }
    // Median boards: the middle piece's score, so most pieces must be right. Odd sizes only.
    for (const k of ks.filter(k => k % 2 && k > 1)) {
      const b = Object.entries(blind).map(([name, v]) => [name, boards(hold, v.scores, k, 'median')])
      const typical = boards(hold, honest.typical, k, 'median'), skilled = boards(hold, honest.skilled, k, 'median')
      const [name, best] = b.sort((x, y) => summary(y[1]).over42 - summary(x[1]).over42 || summary(y[1]).mean - summary(x[1]).mean)[0]
      row['median' + k] = {boards: best.length, bestBlind: {strategy: name, ...summary(best), beatsSkilled: duel(best, skilled), beatsTypical: duel(best, typical)},
        honest: {typical: summary(typical), skilled: summary(skilled), rough: summary(boards(hold, honest.rough, k, 'median'))}}
    }
    out.versions[version] = row
    out.minimumFairBoard ??= {}
    out.minimumFairBoard[version] = {mean: ks.find(k => fair(row[k])) ?? null, median: ks.filter(k => k % 2 && k > 1).find(k => fair(row['median' + k])) ?? null}
  }
  // Content: distinct true sizes per displayed unit. One size in a unit lets a blind player learn it exactly.
  const sizes = {}
  for (const t of chain) (sizes[t.unit] ??= new Set()).add(meters(t))
  const lonely = chain.filter((t, i) => !chain.some((u, j) => j !== i && Math.max(meters(u) / meters(t), meters(t) / meters(u)) <= WIDE)).map(t => t.id)
  out.content = {lonelyWithin12x: lonely, sizesPerUnit: Object.fromEntries(Object.entries(sizes).map(([u, s]) => [u, s.size])), pieces: chain.length}
  return out
}

/** Other games at the same gates, from tools/skill-lab.mjs (quantiles only: it does not return raw scores). */
export async function otherGames(days = 365) {
  const {study} = await import('./skill-lab.mjs')
  const r = study(days), out = {}
  for (const [game, g] of Object.entries(r.games)) {
    out[game] = Object.fromEntries(['random', 'fixed', 'novice', 'expert'].map(l => {
      const s = g.scores[l]
      return [l, s && {mean: s.mean, p10: s.p10, median: s.median, p90: s.p90,
        over42: s.p10 > GATES.frontier ? '>=90%' : s.median > GATES.frontier ? '50-90%' : s.p90 > GATES.frontier ? '10-50%' : '<=10%'}]
    }))
  }
  return {days, note: 'over42 is bracketed from p10/median/p90 of daily Medium boards', games: out}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] ?? 6000), days = Number(process.argv[3] ?? 365)
  const result = experiment({n})
  result.otherGames = await otherGames(days)
  console.log(JSON.stringify(result, null, 1))
}
