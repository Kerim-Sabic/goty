import {
  points,
  rng,
  seedFor,
  type Difficulty,
  type Locale,
  type Mode,
  type Plugin,
  type RoundInput,
} from './common.ts'

export type LineDifficultySpec = {
  rows: number
  cols: number
  waypoints: number
  walls: number
  parTimeMs: number
}

export const LINE_SPECS: Record<Difficulty, LineDifficultySpec> = {
  easy: { rows: 5, cols: 5, waypoints: 6, walls: 5, parTimeMs: 18000 },
  medium: { rows: 6, cols: 6, waypoints: 8, walls: 9, parTimeMs: 28000 },
  hard: { rows: 7, cols: 7, waypoints: 10, walls: 13, parTimeMs: 42000 },
}

export type LineWall = readonly [number, number]

export type LineRound = Readonly<{
  seed: number
  difficulty: Difficulty
  mode: Mode
  locale: Locale
  calm: boolean
  rows: number
  cols: number
  waypoints: readonly number[]
  walls: readonly LineWall[]
  parTimeMs: number
}>

export type LineMoves = {
  path: number[]
}

export type LineInput = RoundInput<LineRound, LineMoves>

export type ExtendResult = {
  path: number[]
  action: 'start' | 'advance' | 'backtrack' | 'blocked' | 'noop'
  added: number[]
  removed: number[]
  blockedReason?: 'wall' | 'order' | 'unreachable'
}

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const

function edgeKey(a: number, b: number, cols: number, rows: number): number {
  const lo = a < b ? a : b
  const hi = a < b ? b : a
  const stride = cols * rows
  return lo * stride + hi
}

export function isOrthogonalNeighbor(cols: number, rows: number, a: number, b: number): boolean {
  const n = cols * rows
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= n || b >= n || a === b) {
    return false
  }
  const ra = Math.floor(a / cols)
  const ca = a % cols
  const rb = Math.floor(b / cols)
  const cb = b % cols
  return Math.abs(ra - rb) + Math.abs(ca - cb) === 1
}

function wallSetFor(round: Pick<LineRound, 'rows' | 'cols' | 'walls'>): Set<number> {
  const set = new Set<number>()
  for (const w of round.walls) {
    set.add(edgeKey(w[0], w[1], round.cols, round.rows))
  }
  return set
}

export function hasWall(round: Pick<LineRound, 'rows' | 'cols' | 'walls'>, a: number, b: number): boolean {
  const lo = a < b ? a : b
  const hi = a < b ? b : a
  for (const w of round.walls) {
    if (w[0] === lo && w[1] === hi) return true
  }
  return false
}

function reverseRange(arr: number[], pos: number[], start: number, end: number): void {
  let l = start
  let r = end
  while (l < r) {
    const tmp = arr[l]
    arr[l] = arr[r]
    arr[r] = tmp
    pos[arr[l]] = l
    pos[arr[r]] = r
    l++
    r--
  }
}

function buildAdjacency(rows: number, cols: number, wallSet: Set<number>): number[][] {
  const n = rows * cols
  const adj: number[][] = Array.from({ length: n }, () => [])
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u = r * cols + c
      for (const [dr, dc] of DIRS) {
        const nr = r + dr
        const nc = c + dc
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue
        const v = nr * cols + nc
        if (!wallSet.has(edgeKey(u, v, cols, rows))) adj[u].push(v)
      }
    }
  }
  return adj
}

function buildRawAdjacency(rows: number, cols: number): number[][] {
  const n = rows * cols
  const adj: number[][] = Array.from({ length: n }, () => [])
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u = r * cols + c
      for (const [dr, dc] of DIRS) {
        const nr = r + dr
        const nc = c + dc
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) adj[u].push(nr * cols + nc)
      }
    }
  }
  return adj
}

function generateHamiltonianPath(rows: number, cols: number, rand: () => number): number[] {
  const n = rows * cols
  const path = new Array<number>(n)
  const pos = new Array<number>(n)
  let idx = 0
  for (let r = 0; r < rows; r++) {
    if (r % 2 === 0) {
      for (let c = 0; c < cols; c++) {
        const cell = r * cols + c
        path[idx] = cell
        pos[cell] = idx
        idx++
      }
    } else {
      for (let c = cols - 1; c >= 0; c--) {
        const cell = r * cols + c
        path[idx] = cell
        pos[cell] = idx
        idx++
      }
    }
  }

  const rawAdj = buildRawAdjacency(rows, cols)
  const steps = n * 14
  for (let s = 0; s < steps; s++) {
    if (rand() < 0.5) {
      reverseRange(path, pos, 0, n - 1)
    }
    const tail = path[n - 1]
    const nbs = rawAdj[tail]
    const candidates: number[] = []
    for (let i = 0; i < nbs.length; i++) {
      const v = nbs[i]
      if (pos[v] < n - 2) candidates.push(v)
    }
    if (candidates.length === 0) continue
    const chosen = candidates[Math.floor(rand() * candidates.length)]
    reverseRange(path, pos, pos[chosen] + 1, n - 1)
  }

  const flipH = rand() < 0.5
  const flipV = rand() < 0.5
  const rev = rand() < 0.5
  const out = path.map((cell) => {
    const r = Math.floor(cell / cols)
    const c = cell % cols
    const nr = flipV ? rows - 1 - r : r
    const nc = flipH ? cols - 1 - c : c
    return nr * cols + nc
  })
  if (rev) out.reverse()
  return out
}

function isTurn(path: number[], cols: number, i: number): boolean {
  if (i <= 0 || i >= path.length - 1) return false
  const prev = path[i - 1]
  const curr = path[i]
  const next = path[i + 1]
  const dr1 = Math.floor(curr / cols) - Math.floor(prev / cols)
  const dc1 = (curr % cols) - (prev % cols)
  const dr2 = Math.floor(next / cols) - Math.floor(curr / cols)
  const dc2 = (next % cols) - (curr % cols)
  return dr1 !== dr2 || dc1 !== dc2
}

function pickWaypoints(path: number[], cols: number, count: number): number[] {
  const n = path.length
  const k = Math.max(2, Math.min(count, Math.floor((n - 1) / 2) + 1))
  const indices: number[] = [0]
  const offsets = [0, -1, 1, -2, 2]
  for (let i = 1; i < k - 1; i++) {
    const prev = indices[i - 1]
    const minPos = prev + 2
    const maxPos = n - 1 - 2 * (k - 1 - i)
    const ideal = Math.round((i * (n - 1)) / (k - 1))
    let chosen = Math.max(minPos, Math.min(maxPos, ideal))
    for (const d of offsets) {
      const cand = ideal + d
      if (cand >= minPos && cand <= maxPos && isTurn(path, cols, cand)) {
        chosen = cand
        break
      }
    }
    indices.push(chosen)
  }
  indices.push(n - 1)
  return indices.map((i) => path[i])
}

function buildWallPool(path: number[], rows: number, cols: number, rand: () => number): LineWall[] {
  const n = rows * cols
  const pos = new Array<number>(n)
  for (let i = 0; i < n; i++) pos[path[i]] = i

  const scored: Array<{ wall: [number, number]; weight: number }> = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * cols + c
      if (c + 1 < cols) {
        const b = a + 1
        const gap = Math.abs(pos[a] - pos[b])
        if (gap >= 2) scored.push({ wall: [a, b], weight: gap + rand() * 4 })
      }
      if (r + 1 < rows) {
        const b = a + cols
        const gap = Math.abs(pos[a] - pos[b])
        if (gap >= 2) scored.push({ wall: [a, b], weight: gap + rand() * 4 })
      }
    }
  }
  scored.sort((x, y) => y.weight - x.weight || x.wall[0] - y.wall[0] || x.wall[1] - y.wall[1])
  return scored.map((s) => s.wall)
}

function sortWalls(walls: LineWall[]): LineWall[] {
  return [...walls]
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([a, b]) => Object.freeze([a, b] as const))
}

function isValidRound(round: LineRound): boolean {
  if (!round || typeof round !== 'object') return false
  const { seed, difficulty, mode, locale, calm, rows, cols, waypoints, walls, parTimeMs } = round
  if (
    !Number.isSafeInteger(seed) ||
    (difficulty !== 'easy' && difficulty !== 'medium' && difficulty !== 'hard') ||
    (mode !== 'daily' && mode !== 'endless' && mode !== 'duel' && mode !== 'war') ||
    (locale !== 'en' && locale !== 'bs' && locale !== 'hr' && locale !== 'sr') ||
    typeof calm !== 'boolean' ||
    !Number.isInteger(rows) ||
    !Number.isInteger(cols) ||
    rows < 3 ||
    cols < 3 ||
    rows > 10 ||
    cols > 10 ||
    !Number.isFinite(parTimeMs) ||
    parTimeMs <= 0 ||
    !Array.isArray(waypoints) ||
    waypoints.length < 2 ||
    !Array.isArray(walls)
  ) {
    return false
  }
  const n = rows * cols
  const wpSeen = new Set<number>()
  for (const wp of waypoints) {
    if (!Number.isInteger(wp) || wp < 0 || wp >= n || wpSeen.has(wp)) return false
    wpSeen.add(wp)
  }
  const seenEdges = new Set<number>()
  for (const w of walls) {
    if (!Array.isArray(w) || w.length !== 2) return false
    const [a, b] = w
    if (!Number.isInteger(a) || !Number.isInteger(b) || a >= b) return false
    if (!isOrthogonalNeighbor(cols, rows, a, b)) return false
    const key = edgeKey(a, b, cols, rows)
    if (seenEdges.has(key)) return false
    seenEdges.add(key)
  }
  return true
}

export function solveLine(round: LineRound, maxNodes = 40000): number[] | null {
  if (!isValidRound(round)) return null
  const { rows, cols, waypoints } = round
  const n = rows * cols
  const k = waypoints.length
  const startCell = waypoints[0]
  const endCell = waypoints[k - 1]
  const wallSet = wallSetFor(round)
  const adj = buildAdjacency(rows, cols, wallSet)

  const wpIdx = new Int8Array(n)
  wpIdx.fill(-1)
  for (let i = 0; i < k; i++) wpIdx[waypoints[i]] = i

  const visited = new Uint8Array(n)
  const deg = new Int8Array(n)
  for (let i = 0; i < n; i++) deg[i] = adj[i].length

  const path = new Array<number>(n)
  path[0] = startCell
  visited[startCell] = 1
  for (const nb of adj[startCell]) deg[nb]--

  let nodes = 0
  let solved = false

  function dfs(u: number, depth: number, nextWp: number): boolean {
    if (++nodes > maxNodes) return false
    if (depth === n - 2) {
      // Only one unvisited cell left; it must be endCell and adjacent to u.
      const nbs = adj[u]
      for (let i = 0; i < nbs.length; i++) {
        if (nbs[i] === endCell && !visited[endCell]) {
          path[n - 1] = endCell
          solved = true
          return true
        }
      }
      return false
    }

    const targetWpCell = waypoints[nextWp]
    const targetR = Math.floor(targetWpCell / cols)
    const targetC = targetWpCell % cols
    const uNbs = adj[u]

    let forced = -1
    let forcedCount = 0
    for (let i = 0; i < uNbs.length; i++) {
      const v = uNbs[i]
      if (visited[v]) continue
      if (v === endCell) continue
      if (deg[v] === 0) return false
      if (deg[v] === 1) {
        forced = v
        forcedCount++
        if (forcedCount > 1) return false
      }
    }

    let cands: number[]
    if (forcedCount === 1) {
      const w = wpIdx[forced]
      if (w !== -1 && w !== nextWp) return false
      cands = [forced]
    } else {
      cands = []
      for (let i = 0; i < uNbs.length; i++) {
        const v = uNbs[i]
        if (visited[v] || v === endCell) continue
        const w = wpIdx[v]
        if (w !== -1 && w !== nextWp) continue
        cands.push(v)
      }
      if (cands.length === 0) return false
      if (cands.length > 1) {
        cands.sort((a, b) => {
          const dDiff = deg[a] - deg[b]
          if (dDiff !== 0) return dDiff
          const da = Math.abs(Math.floor(a / cols) - targetR) + Math.abs((a % cols) - targetC)
          const db = Math.abs(Math.floor(b / cols) - targetR) + Math.abs((b % cols) - targetC)
          return da - db
        })
      }
    }

    for (let i = 0; i < cands.length; i++) {
      const v = cands[i]
      visited[v] = 1
      path[depth + 1] = v
      const vNbs = adj[v]
      let dead = false
      for (let j = 0; j < vNbs.length; j++) {
        const nb = vNbs[j]
        if (!visited[nb]) {
          deg[nb]--
          if (nb !== endCell) {
            if (deg[nb] === 0) dead = true
          } else if (depth + 1 < n - 2 && deg[nb] === 0) {
            dead = true
          }
        }
      }

      if (!dead) {
        // Check that no unvisited non-end cell has degree <= 1 unless adjacent to new head v.
        for (let c = 0; c < n; c++) {
          if (visited[c] || c === endCell) continue
          if (deg[c] === 0) {
            dead = true
            break
          }
          if (deg[c] === 1) {
            const cr = Math.floor(c / cols)
            const cc = c % cols
            const vr = Math.floor(v / cols)
            const vc = v % cols
            const isAdjToV = Math.abs(cr - vr) + Math.abs(cc - vc) === 1 && !wallSet.has(edgeKey(v, c, cols, rows))
            if (!isAdjToV) {
              dead = true
              break
            }
          }
        }
      }

      if (!dead) {
        const w = wpIdx[v]
        if (dfs(v, depth + 1, w === nextWp ? nextWp + 1 : nextWp)) return true
      }

      for (let j = 0; j < vNbs.length; j++) {
        const nb = vNbs[j]
        if (!visited[nb]) deg[nb]++
      }
      visited[v] = 0
      if (nodes > maxNodes) return false
    }

    return false
  }

  dfs(startCell, 0, 1)
  return solved ? [...path] : null
}

function validate(input: LineInput): boolean {
  if (!input || !isValidRound(input.round)) return false
  if (!Number.isFinite(input.elapsedMs) || input.elapsedMs < 0) return false
  if (!input.moves || !Array.isArray(input.moves.path)) return false

  const { round, moves } = input
  const { rows, cols, waypoints } = round
  const n = rows * cols
  const { path } = moves
  if (path.length !== n) return false
  if (path[0] !== waypoints[0] || path[n - 1] !== waypoints[waypoints.length - 1]) return false

  const wallSet = wallSetFor(round)
  const wpIdx = new Int8Array(n)
  wpIdx.fill(-1)
  for (let i = 0; i < waypoints.length; i++) wpIdx[waypoints[i]] = i

  const seen = new Uint8Array(n)
  seen[path[0]] = 1
  let nextWp = 1

  for (let i = 1; i < n; i++) {
    const prev = path[i - 1]
    const curr = path[i]
    if (!Number.isInteger(curr) || curr < 0 || curr >= n) return false
    if (seen[curr]) return false
    if (!isOrthogonalNeighbor(cols, rows, prev, curr)) return false
    if (wallSet.has(edgeKey(prev, curr, cols, rows))) return false
    const w = wpIdx[curr]
    if (w !== -1) {
      if (w !== nextWp) return false
      nextWp++
    }
    seen[curr] = 1
  }
  return nextWp === waypoints.length
}

function score(input: LineInput): number {
  if (!validate(input)) return 0
  if (input.round.calm) return 100
  if (input.elapsedMs <= 0) return 100
  return points((100 * input.round.parTimeMs) / input.elapsedMs)
}

function resolveSpec(difficulty: Difficulty, variant?: string): LineDifficultySpec {
  const base = LINE_SPECS[difficulty] ?? LINE_SPECS.easy
  if (variant === '5x5') return LINE_SPECS.easy
  if (variant === '6x6') return LINE_SPECS.medium
  if (variant === '7x7') return LINE_SPECS.hard
  return base
}

function generate(
  seed: number,
  difficulty: Difficulty,
  locale: Locale = 'en',
  mode: Mode = 'endless',
  variant?: string,
): LineRound {
  const spec = resolveSpec(difficulty, variant)
  const calm = variant === 'calm'
  const normVariant = variant === '5x5' || variant === '6x6' || variant === '7x7' ? variant : ''

  for (let attempt = 0; attempt < 8; attempt++) {
    const rand = rng(seedFor('line-v1', seed >>> 0, difficulty, mode, normVariant, attempt))
    const planted = generateHamiltonianPath(spec.rows, spec.cols, rand)
    const waypoints = pickWaypoints(planted, spec.cols, spec.waypoints)
    const wallPool = buildWallPool(planted, spec.rows, spec.cols, rand)

    // Try spec wall count first; add up to 4 extra non-path walls only if solver budget needs help.
    for (let extra = 0; extra <= 4; extra++) {
      const wallCount = Math.min(wallPool.length, spec.walls + extra)
      const round: LineRound = Object.freeze({
        seed: seed >>> 0,
        difficulty,
        mode,
        locale,
        calm,
        rows: spec.rows,
        cols: spec.cols,
        waypoints: Object.freeze([...waypoints]),
        walls: Object.freeze(sortWalls(wallPool.slice(0, wallCount))),
        parTimeMs: spec.parTimeMs,
      })
      if (!validate({ round, moves: { path: planted }, elapsedMs: round.parTimeMs })) {
        throw new Error('One Line generator produced an invalid planted path')
      }
      if (solveLine(round, 15000)) return round
    }
  }

  throw new Error(`One Line generator failed to produce a solver-verified board for seed ${seed}`)
}

export function nextWaypointIndex(round: LineRound, path: readonly number[]): number {
  let next = 0
  for (let i = 0; i < path.length && next < round.waypoints.length; i++) {
    if (path[i] === round.waypoints[next]) next++
  }
  return next
}

export function isPathComplete(round: LineRound, path: readonly number[]): boolean {
  return validate({ round, moves: { path: [...path] }, elapsedMs: 0 })
}

export function clearPath(round: LineRound): number[] {
  return [round.waypoints[0]]
}

export function undoStep(round: LineRound, path: readonly number[]): number[] {
  if (path.length <= 1) return [round.waypoints[0]]
  return path.slice(0, -1)
}

function tryStraightBridge(
  round: LineRound,
  basePath: readonly number[],
  visited: Set<number>,
  wallSet: Set<number>,
  wpIdx: Map<number, number>,
  nextWp: number,
  targetCell: number,
): number[] | null {
  const { cols, rows, waypoints } = round
  const n = rows * cols
  const endCell = waypoints[waypoints.length - 1]
  const head = basePath[basePath.length - 1]
  const hr = Math.floor(head / cols)
  const hc = head % cols
  const tr = Math.floor(targetCell / cols)
  const tc = targetCell % cols
  if (hr !== tr && hc !== tc) return null

  const dr = Math.sign(tr - hr)
  const dc = Math.sign(tc - hc)
  const dist = Math.abs(tr - hr) + Math.abs(tc - hc)
  if (dist < 2 || dist > Math.max(rows, cols)) return null

  const added: number[] = []
  let prev = head
  let expected = nextWp
  for (let step = 1; step <= dist; step++) {
    const curr = (hr + dr * step) * cols + (hc + dc * step)
    if (visited.has(curr)) return null
    if (wallSet.has(edgeKey(prev, curr, cols, rows))) return null
    if (curr === endCell && basePath.length + step < n) return null
    const w = wpIdx.get(curr)
    if (w !== undefined) {
      if (w !== expected) return null
      expected++
    }
    added.push(curr)
    prev = curr
  }
  return added
}

function tryBfsBridge(
  round: LineRound,
  basePath: readonly number[],
  visited: Set<number>,
  wallSet: Set<number>,
  wpIdx: Map<number, number>,
  nextWp: number,
  targetCell: number,
  maxDepth = 6,
): number[] | null {
  const { cols, rows, waypoints } = round
  const n = rows * cols
  const endCell = waypoints[waypoints.length - 1]
  const head = basePath[basePath.length - 1]

  type Node = { cell: number; steps: number[]; expected: number }
  const queue: Node[] = [{ cell: head, steps: [], expected: nextWp }]
  const seen = new Set<string>([`${head}:${nextWp}`])
  let explored = 0

  while (queue.length > 0 && explored < 200) {
    const cur = queue.shift()!
    explored++
    if (cur.steps.length >= maxDepth) continue
    const r = Math.floor(cur.cell / cols)
    const c = cur.cell % cols

    for (const [dr, dc] of DIRS) {
      const nr = r + dr
      const nc = c + dc
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue
      const next = nr * cols + nc
      if (visited.has(next) || cur.steps.includes(next)) continue
      if (wallSet.has(edgeKey(cur.cell, next, cols, rows))) continue
      if (next === endCell && basePath.length + cur.steps.length + 1 < n) continue
      const w = wpIdx.get(next)
      let nextExpected = cur.expected
      if (w !== undefined) {
        if (w !== cur.expected) continue
        nextExpected++
      }
      const nextSteps = [...cur.steps, next]
      if (next === targetCell) return nextSteps
      const key = `${next}:${nextExpected}`
      if (!seen.has(key)) {
        seen.add(key)
        queue.push({ cell: next, steps: nextSteps, expected: nextExpected })
      }
    }
  }
  return null
}

export function extendPathToCell(round: LineRound, path: readonly number[], targetCell: number): ExtendResult {
  const { rows, cols, waypoints } = round
  const n = rows * cols
  const startCell = waypoints[0]
  const endCell = waypoints[waypoints.length - 1]

  if (!Number.isInteger(targetCell) || targetCell < 0 || targetCell >= n) {
    return { path: [...path], action: 'noop', added: [], removed: [] }
  }

  if (path.length === 0) {
    if (targetCell === startCell) {
      return { path: [startCell], action: 'start', added: [startCell], removed: [] }
    }
    return { path: [startCell], action: 'blocked', added: [], removed: [], blockedReason: 'order' }
  }

  const head = path[path.length - 1]
  if (targetCell === head) {
    return { path: [...path], action: 'noop', added: [], removed: [] }
  }

  // Backtrack smoothly when dragging back onto any earlier cell in the drawn path.
  const existingIdx = path.indexOf(targetCell)
  if (existingIdx !== -1) {
    return {
      path: path.slice(0, existingIdx + 1),
      action: 'backtrack',
      added: [],
      removed: path.slice(existingIdx + 1),
    }
  }

  // Parked on final waypoint with unvisited squares left: must backtrack first.
  if (head === endCell && path.length < n) {
    return { path: [...path], action: 'blocked', added: [], removed: [], blockedReason: 'order' }
  }

  const wallSet = wallSetFor(round)
  const wpIdx = new Map<number, number>()
  for (let i = 0; i < waypoints.length; i++) wpIdx.set(waypoints[i], i)
  const nextWp = nextWaypointIndex(round, path)

  if (isOrthogonalNeighbor(cols, rows, head, targetCell)) {
    if (wallSet.has(edgeKey(head, targetCell, cols, rows))) {
      return { path: [...path], action: 'blocked', added: [], removed: [], blockedReason: 'wall' }
    }
    const w = wpIdx.get(targetCell)
    if (w !== undefined && w !== nextWp) {
      return { path: [...path], action: 'blocked', added: [], removed: [], blockedReason: 'order' }
    }
    return {
      path: [...path, targetCell],
      action: 'advance',
      added: [targetCell],
      removed: [],
    }
  }

  // Fast-move bridging for rapid drags that skip intermediate cells.
  const visited = new Set(path)
  const straight = tryStraightBridge(round, path, visited, wallSet, wpIdx, nextWp, targetCell)
  if (straight) {
    return {
      path: [...path, ...straight],
      action: 'advance',
      added: straight,
      removed: [],
    }
  }
  const bridged = tryBfsBridge(round, path, visited, wallSet, wpIdx, nextWp, targetCell)
  if (bridged) {
    return {
      path: [...path, ...bridged],
      action: 'advance',
      added: bridged,
      removed: [],
    }
  }

  return { path: [...path], action: 'blocked', added: [], removed: [], blockedReason: 'unreachable' }
}

export function stepDirection(round: LineRound, path: readonly number[], dr: number, dc: number): ExtendResult {
  const active = path.length > 0 ? path : [round.waypoints[0]]
  const head = active[active.length - 1]
  const r = Math.floor(head / round.cols) + dr
  const c = head % round.cols + dc
  if (r < 0 || r >= round.rows || c < 0 || c >= round.cols) {
    return { path: [...active], action: 'blocked', added: [], removed: [], blockedReason: 'unreachable' }
  }
  return extendPathToCell(round, active, r * round.cols + c)
}

export const line: Plugin<LineRound, LineMoves> & {
  generate: (
    seed: number,
    difficulty: Difficulty,
    locale?: Locale,
    mode?: Mode,
    variant?: string,
  ) => LineRound
} = {
  generate,
  validate,
  score,
}
