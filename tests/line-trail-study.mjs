// One Line design study. Seeded, offline, no browser.
//   node --no-warnings tests/line-trail-study.mjs [boardsPerDifficulty=200]
// Measures, on real generated boards and with the real core:
//  1. solution multiplicity (is an "alternative route" usually there to show?)
//  2. decision points and traps along a solution (how deep a wrong choice runs)
//  3. the cost of a one-cell finger slip onto an earlier drawn cell
//     (extendPathToCell cuts the line back to any earlier cell it touches).
import { line, solveLine, extendPathToCell, clearPath } from '../packages/game-core/line.ts'

const PER = Number(process.argv[2] ?? 200)
const DIFFS = ['easy', 'medium', 'hard']

function setup(round) {
  const { rows, cols, waypoints, walls } = round
  const n = rows * cols
  const wall = new Set(walls.map(([a, b]) => a * n + b))
  const adj = Array.from({ length: n }, (_, u) => {
    const r = Math.floor(u / cols), c = u % cols, out = []
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr, nc = c + dc
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue
      const v = nr * cols + nc
      if (!wall.has(Math.min(u, v) * n + Math.max(u, v))) out.push(v)
    }
    return out
  })
  const wp = new Int8Array(n).fill(-1)
  waypoints.forEach((cell, i) => (wp[cell] = i))
  return { n, adj, wp, end: waypoints[waypoints.length - 1], k: waypoints.length }
}

function nextIndex(g, path) {
  let next = 0
  for (const cell of path) if (g.wp[cell] === next) next++
  return next
}

// Legal single steps from the head under the game's rules.
function legal(g, path, seen) {
  const head = path[path.length - 1]
  if (head === g.end) return []
  const next = nextIndex(g, path)
  return g.adj[head].filter((v) => {
    if (seen[v]) return false
    if (v === g.end) return path.length === g.n - 1
    return g.wp[v] === -1 || g.wp[v] === next
  })
}

// Counts completions of a prefix up to cap. Returns {count, exact}.
function completions(g, prefix, cap, budget = 400000) {
  const seen = new Uint8Array(g.n)
  for (const c of prefix) seen[c] = 1
  const path = [...prefix]
  let count = 0, nodes = 0, exact = true
  function connected() {
    const head = path[path.length - 1]
    const mark = new Uint8Array(g.n)
    const stack = [head]
    mark[head] = 1
    let reached = 0
    while (stack.length) {
      const u = stack.pop()
      for (const v of g.adj[u]) if (!seen[v] && !mark[v]) { mark[v] = 1; reached++; stack.push(v) }
    }
    return reached === g.n - path.length
  }
  function dead() {
    const head = path[path.length - 1]
    for (let c = 0; c < g.n; c++) {
      if (seen[c]) continue
      let d = 0
      for (const v of g.adj[c]) if (!seen[v] || v === head) d++
      if (c === g.end ? d < 1 : d < 2) return true
    }
    return !connected()
  }
  function dfs() {
    if (count >= cap) return
    if (++nodes > budget) { exact = false; return }
    if (path.length === g.n) { if (path[g.n - 1] === g.end && nextIndex(g, path) === g.k) count++; return }
    if (dead()) return
    for (const v of legal(g, path, seen)) {
      seen[v] = 1; path.push(v)
      dfs()
      path.pop(); seen[v] = 0
      if (count >= cap || !exact) return
    }
  }
  dfs()
  return { count, exact }
}

// A player who commits to a wrong step and keeps going with the classic
// "fewest onward exits first" habit until the game blocks them.
function trapDepth(g, prefix) {
  const seen = new Uint8Array(g.n)
  for (const c of prefix) seen[c] = 1
  const path = [...prefix]
  let steps = 0
  for (;;) {
    const opts = legal(g, path, seen)
    if (!opts.length) break
    const onward = (v) => { seen[v] = 1; path.push(v); const x = legal(g, path, seen).length; path.pop(); seen[v] = 0; return x }
    opts.sort((a, b) => onward(a) - onward(b) || a - b)
    const v = opts[0]
    seen[v] = 1; path.push(v); steps++
  }
  return steps
}

const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0)
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0 }
const report = {}

for (const difficulty of DIFFS) {
  const t0 = performance.now()
  let unique = 0, multi = 0, unknown = 0
  const decisions = [], traps = [], depths = [], slipCuts = []
  let slipChances = 0, slipLong = 0, slipMismatch = 0, heads = 0, exposed = 0
  for (let seed = 0; seed < PER; seed++) {
    const round = line.generate(seed, difficulty, 'en', 'endless')
    const g = setup(round)
    const sol = solveLine(round)
    const sols = completions(g, [round.waypoints[0]], 2, 600000)
    if (!sols.exact && sols.count < 2) unknown++
    else if (sols.count >= 2) multi++
    else unique++

    let dBoard = 0, tBoard = 0
    const seen = new Uint8Array(g.n)
    for (let i = 0; i < sol.length - 1; i++) {
      const prefix = sol.slice(0, i + 1)
      seen[sol[i]] = 1
      const opts = legal(g, prefix, seen)
      if (opts.length >= 2) dBoard++
      for (const v of opts) {
        if (v === sol[i + 1]) continue
        const res = completions(g, [...prefix, v], 1, 60000)
        if (res.exact && res.count === 0) {
          tBoard++
          depths.push(1 + trapDepth(g, [...prefix, v]))
        }
      }
      // Slip: the finger brushes an orthogonal earlier cell other than the previous one.
      if (prefix.length >= 3) {
        heads++
        const before = slipChances
        const head = prefix[prefix.length - 1]
        const r = Math.floor(head / round.cols), c = head % round.cols
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = r + dr, nc = c + dc
          if (nr < 0 || nc < 0 || nr >= round.rows || nc >= round.cols) continue
          const cell = nr * round.cols + nc
          const idx = prefix.indexOf(cell)
          if (idx === -1 || idx === prefix.length - 2) continue
          const res = extendPathToCell(round, prefix, cell)
          const lost = prefix.length - res.path.length
          if (res.action !== 'backtrack' || lost !== prefix.length - 1 - idx) slipMismatch++
          slipChances++
          slipCuts.push(lost)
          if (lost >= 3) slipLong++
        }
        if (slipChances > before) exposed++
      }
    }
    decisions.push(dBoard)
    traps.push(tBoard)
  }
  const mean = (xs) => Math.round((10 * xs.reduce((a, b) => a + b, 0)) / Math.max(1, xs.length)) / 10
  report[difficulty] = {
    boards: PER,
    cells: LINE_CELLS(difficulty),
    uniqueSolution: unique, twoOrMoreSolutions: multi, undecided: unknown,
    decisionPointsPerBoard: { mean: mean(decisions), median: median(decisions) },
    trapsPerBoard: { mean: mean(traps), median: median(traps) },
    cellsDrawnIntoATrapBeforeBlocked: { mean: mean(depths), median: median(depths), max: Math.max(0, ...depths), atLeast5Pct: pct(depths.filter((d) => d >= 5).length, depths.length) },
    slip: { headPositions: heads, exposedPct: pct(exposed, heads), chances: slipChances, cutsMean: mean(slipCuts), cutsMedian: median(slipCuts), cutsMax: Math.max(0, ...slipCuts), atLeast3Pct: pct(slipLong, slipChances), coreMismatches: slipMismatch },
    seconds: Math.round((performance.now() - t0) / 100) / 10,
  }
  console.error(difficulty, 'done', report[difficulty].seconds, 's')
}

function LINE_CELLS(d) { const r = line.generate(0, d, 'en', 'endless'); return r.rows * r.cols }
// Sanity: clearPath is the Clear button's result; a Clear loses path.length - 1 cells.
void clearPath
console.log(JSON.stringify(report, null, 1))
