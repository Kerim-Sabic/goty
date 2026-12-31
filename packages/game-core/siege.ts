import { ids, seedFor, rng, shuffle } from './common.ts'
import specimens from '../../art/benchmarks/sizes.json' with { type: 'json' }

export const SIEGE_MS = 60_000
export const VOLLEY_MS = 50_000
export const RELOAD_MS = 920
export const actions = ['light', 'heavy', 'shield'] as const
export type SiegeAction = typeof actions[number]
export type SiegeMove =
  | { type: 'choose'; seq: number; action: SiegeAction }
  | { type: 'answer'; seq: number; value: number | number[] }
export type SiegeOutcome = 'win' | 'loss' | 'draw'
type Side = 0 | 1
type Pair<T> = [T, T]
type Level = 0 | 1 | 2
export type Flash = { level: Level } & (
  | { kind: 'nobody' | 'lasso'; words: number[] }
  | { kind: 'lockpick'; digit: number; target: number }
  | { kind: 'scale'; item: string; cm: number[] }
  | { kind: 'touchdown'; target: number; tolerance: number }
  | { kind: 'line'; path: number[] }
  | { kind: 'perfect'; tolerance: number }
  | { kind: 'top'; terms: Pair<Pair<number>> }
)
export type SiegeRound = { action: SiegeAction; started: number; expires: number; flash: Flash }
type Player = { seq: number; streak: number; readyAt: number; round: SiegeRound | null }
export type SiegeEvent = {
  id: number; seat: number; at: number; action: SiegeAction; target: Side
  result: 'hit' | 'blocked' | 'shield' | 'miss' | 'timeout'; damage: number
}
export type SiegeState = {
  seed: number; size: 1 | 5; at: number; ended: boolean
  hp: Pair<number>; shields: Pair<boolean>; players: Player[]; events: SiegeEvent[]
}

const heights = specimens.filter(piece => piece.axis === 'height')
const heightCm = (id: string) => Math.round(100 * heights.find(piece => piece.id === id)!.meters)
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const levels = { light: 0, shield: 1, heavy: 2 } as const

/** Both teams see the same game order, with one deal of all eight per cycle.
 * Content is seat-specific and independent of language or time of receipt. */
export function flashFor(seed: number, seat: number, turn: number, action: SiegeAction): Flash {
  const kind = shuffle(ids, seedFor('siege', seed, Math.floor(turn / 8)))[turn % 8]
  const n = seedFor(seed, seat, turn, action)
  const random = rng(n)
  const pick = (bound: number) => Math.floor(random() * bound)
  const level = levels[action]
  switch (kind) {
    case 'nobody': {
      // Find the animal that occurs exactly once in this draw. No popularity claims.
      const [solo, ...pairs] = shuffle(range(12), n).slice(0, 3 + level)
      return { kind, level, words: shuffle([solo, ...pairs, ...pairs], n + 1) }
    }
    case 'lasso': {
      // Groups of six nouns from the shared screen lexicon.
      const [group, odd] = shuffle(range(5), n)
      const many = shuffle(range(6), n + 1).slice(0, 3 + level).map(i => group * 6 + i)
      return { kind, level, words: shuffle([...many, odd * 6 + pick(6)], n + 2) }
    }
    case 'lockpick': {
      const digit = pick(10)
      const offset = (1 + level + pick(2)) * (pick(2) ? 1 : -1)
      return { kind, level, digit, target: (digit + offset + 10) % 10 }
    }
    case 'scale': {
      const item = heights[pick(heights.length)].id
      const truth = heightCm(item)
      const step = Math.max(1, Math.round(truth * [0.65, 0.37, 0.21][level]))
      const choices = [truth, truth + step, truth - step, truth + 2 * step]
      if (level === 0 && pick(2)) choices[1] = truth - step
      return { kind, level, item, cm: shuffle(choices.slice(0, level + 2), n + 1) }
    }
    case 'touchdown':
      return { kind, level, target: 12 + pick(77), tolerance: [12, 7, 4][level] }
    case 'line': {
      const snake = pick(2) ? [0,1,2,5,4,3,6,7,8] : [0,1,2,5,8,7,6,3,4]
      if (pick(2)) snake.reverse()
      const turns = pick(4), flip = pick(2)
      const path = snake.slice(0, 7 - level).map(cell => {
        let x = cell % 3, y = Math.floor(cell / 3)
        if (flip) x = 2 - x
        for (let i = 0; i < turns; i++) [x, y] = [2 - y, x]
        return x + y * 3
      })
      return { kind, level, path }
    }
    case 'perfect':
      return { kind, level, tolerance: [400, 230, 130][level] }
    case 'top': {
      const a = 12 + pick(65), b = 5 + pick(14)
      const c = 2 + pick(8), d = 3 + pick(7)
      const delta = pick(2) ? 1 : -1
      const terms: Pair<Pair<number>> = level === 0 ? [[a, 0], [a + 2 + pick(19), 0]]
        : level === 1 ? [[a, b], [a + 4, b - 4 + delta]]
        : [[c, d], [c + 1, d - 1]]
      if (level === 2 && c + 1 === d) terms[1][1]++
      if (pick(2)) terms.reverse()
      return { kind, level, terms }
    }
  }
}

export const neighbors = (a: number, b: number) =>
  Math.abs(a % 3 - b % 3) + Math.abs(Math.floor(a / 3) - Math.floor(b / 3)) === 1

function winningIndex(f: Extract<Flash, { words: number[] } | { terms: Pair<Pair<number>> }>) {
  if ('terms' in f) {
    const [left, right] = f.terms.map(([a,b]) => f.level === 2 ? a * b : a + b)
    return left > right ? 0 : 1
  }
  const groups = f.words.map(word => f.kind === 'lasso' ? Math.floor(word / 6) : word)
  return groups.findIndex(g => groups.indexOf(g) === groups.lastIndexOf(g))
}

const integer = (v: unknown, max: number): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max

/** null means malformed. A legal wrong move consumes the shot and hits home.
 * Timing is always derived from two authoritative receive times. */
export function gradeFlash(f: Flash, value: unknown, elapsed: number): boolean | null {
  if (!integer(elapsed, SIEGE_MS) || elapsed < 100) return null
  if (f.kind === 'line') {
    if (!Array.isArray(value) || value.length !== 9 - f.path.length) return null
    const path = [...f.path, ...value]
    if (path.some(x => !integer(x, 8)) || new Set(path).size !== 9) return null
    return path.every((v, i) => i === 0 || neighbors(path[i - 1], v))
  }
  if (!integer(value, 1000)) return null
  switch (f.kind) {
    case 'nobody': case 'lasso': return value < f.words.length ? value === winningIndex(f) : null
    case 'top': return value < 2 ? value === winningIndex(f) : null
    case 'lockpick': return value < 10 ? value === f.target : null
    case 'scale': return f.cm.includes(value) ? value === heightCm(f.item) : null
    case 'touchdown': return value <= 100 ? Math.abs(value - f.target) <= f.tolerance : null
    case 'perfect': return value === 0 ? Math.abs(elapsed - 2000) <= f.tolerance : null
  }
}

export function createSiege(seed: number, size: 1 | 5): SiegeState {
  if (!Number.isSafeInteger(seed) || (size !== 1 && size !== 5)) throw new RangeError('Invalid Siege setup')
  const players = range(2 * size).map(() => ({ seq: 0, readyAt: 0, streak: 0, round: null }))
  return { seed, size, at: 0, ended: false, hp: [20 * size, 20 * size], shields: [false, false], players, events: [] }
}

const sideOf = (s: SiegeState, seat: number): Side => seat < s.size ? 0 : 1
const validTime = (s: SiegeState, at: number) => !s.ended && Number.isSafeInteger(at) && at >= s.at
export function siegeOutcome(s: SiegeState, seat: number): SiegeOutcome | null {
  if (!s.ended || !integer(seat, s.players.length - 1)) return null
  const side = sideOf(s, seat)
  return s.hp[0] === s.hp[1] ? 'draw' : s.hp[side] > s.hp[1 - side] ? 'win' : 'loss'
}

function resolve(s: SiegeState, seat: number, correct: boolean, timeout = false): SiegeState {
  const p = s.players[seat], action = p.round!.action, home = sideOf(s, seat)
  const hp: Pair<number> = [...s.hp], shields: Pair<boolean> = [...s.shields]
  const target: Side = !correct || action === 'shield' ? home : home === 0 ? 1 : 0
  let damage = 0, streak = p.streak, result: SiegeEvent['result']
  if (!correct) {
    result = timeout ? 'timeout' : 'miss'
    damage = 1
    streak = 0
  } else if (action === 'shield') {
    result = 'shield'
    shields[home] = true
  } else if (shields[target]) {
    shields[target] = false
    result = 'blocked'
  } else {
    result = 'hit'
    damage = (action === 'heavy' ? 3 : 1) + Number(streak === 3)
    streak = (streak + 1) % 4
  }
  damage = Math.min(damage, hp[target])
  hp[target] -= damage
  const players = s.players.slice()
  players[seat] = { seq: p.seq + 1, readyAt: s.at + RELOAD_MS, round: null, streak }
  const event = { id: (s.events.at(-1)?.id ?? 0) + 1, seat, at: s.at, action, result, damage, target }
  return { ...s, hp, shields, players, events: [...s.events.slice(-23), event], ended: hp.includes(0) }
}

/** at is elapsed integer milliseconds from match start. Deadlines are exclusive.
 * Settle simultaneous expiries together, even if the first already toppled a wall. */
export function advanceSiege(state: SiegeState, at: number): SiegeState {
  if (!validTime(state, at)) return state
  const end = Math.min(at, SIEGE_MS)
  let s = state
  while (!s.ended) {
    let next = Infinity
    for (const p of s.players) if (p.round) next = Math.min(next, p.round.expires)
    if (next > end) return end === s.at ? s : { ...s, at: end, ended: end === SIEGE_MS }
    s = { ...s, at: next }
    for (const [seat, p] of s.players.entries()) {
      if (p.round?.expires === next) s = resolve(s, seat, false, true)
    }
    if (next === SIEGE_MS) return { ...s, ended: true }
  }
  return s
}

/** Use a trusted seat and clock. Stale, forged or malformed input returns the
 * same state reference. An expiry due at receipt is still authoritative. */
export function applySiege(state: SiegeState, seat: number, move: unknown, at: number): SiegeState {
  if (!validTime(state, at) || !integer(seat, state.players.length - 1) ||
    !move || typeof move !== 'object' || Array.isArray(move)) return state
  const m = move as Record<string, unknown>
  const keys = Object.keys(m)
  if (keys.length !== 3 || !keys.includes('seq') || !keys.includes('type') ||
    m.seq !== state.players[seat].seq) return state
  const s = advanceSiege(state, at)
  const p = s.players[seat]
  if (s.ended || p.seq !== m.seq) return s
  if (m.type === 'choose' && keys.includes('action') && !p.round && at >= p.readyAt &&
    actions.includes(m.action as SiegeAction)) {
    const action = m.action as SiegeAction
    const budget = [4600, 5200, 6000][levels[action]]
    const expires = at + Math.round(budget / (at >= VOLLEY_MS ? 1.15 : 1))
    let flash = flashFor(s.seed, seat, p.seq / 2, action)
    // Do not offer a two-second target with less than two seconds left.
    if (flash.kind === 'perfect' && SIEGE_MS - at < 2300)
      flash = { kind: 'top', level: flash.level, terms: flash.level === 0 ? [[27, 0], [31, 0]] : [[8, 3], [5, 4]] }
    const players = s.players.slice()
    players[seat] = { ...p, seq: p.seq + 1, round: { started: at, expires, action, flash } }
    return { ...s, players }
  }
  if (m.type !== 'answer' || !keys.includes('value') || !p.round) return state
  const grade = gradeFlash(p.round.flash, m.value, at - p.round.started)
  return grade === null ? state : resolve(s, seat, grade)
}

function finishLine(path: number[]): number[] | null {
  if (path.length === 9) return []
  for (let cell = 0; cell < 9; cell++) {
    if (path.includes(cell) || !neighbors(cell, path[path.length - 1])) continue
    const tail = finishLine([...path, cell])
    if (tail) return [cell, ...tail]
  }
  return null
}

// Bots submit ordinary input. A timing mistake must be made on the clock.
function botAnswer(f: Flash, success: boolean): number | number[] {
  switch (f.kind) {
    case 'perfect': return 0
    case 'touchdown': return success ? f.target : f.target > 50 ? 0 : 100
    case 'lockpick': return success ? f.target : f.digit
    case 'scale': return f.cm.find(n => (n === heightCm(f.item)) === success)!
    case 'line': {
      const cells = finishLine(f.path)!
      if (!success) [cells[0], cells[1]] = [cells[1], cells[0]]
      return cells
    }
    case 'nobody': case 'lasso': case 'top':
      return (winningIndex(f) + Number(!success)) % (f.kind === 'top' ? 2 : f.words.length)
  }
}

/** Fixed per-seat due times keep bots identical at 10 Hz, 60 Hz, or one long tick. */
export function advanceWithBots(state: SiegeState, bots: readonly number[], at: number): SiegeState {
  if (!validTime(state, at)) return state
  const seats = [...new Set(bots)].filter(i => integer(i, state.players.length - 1)).sort((a,b) => a - b)
  let s = state
  while (!s.ended) {
    let next = Math.min(at, SIEGE_MS) + 1, seat = -1
    let planned: SiegeMove | undefined
    for (const i of seats) {
      const { round, seq, readyAt } = s.players[i]
      const rand = rng(seedFor('bot', s.seed, i, seq))
      if (!round) {
        const due = Math.max(s.at, readyAt + 550 + Math.floor(rand() * 1150))
        if (due >= next) continue
        const roll = rand()
        next = due
        seat = i
        planned = { type: 'choose', seq, action: roll < .48 ? 'light' : roll < .84 ? 'heavy' : 'shield' }
      } else {
        const f = round.flash
        const success = rand() < [.89, .75, .62][f.level]
        const think = f.kind === 'perfect' ? 2000 + Math.floor(rand() * 170) - 85 + (success ? 0 : 600)
          : 1580 + 410 * f.level + Math.floor(rand() * 1240)
        const due = Math.max(s.at, round.started + think)
        if (due >= next) continue
        next = due
        seat = i
        planned = { type: 'answer', seq, value: botAnswer(f, success) }
      }
    }
    if (!planned) break
    const updated = applySiege(s, seat, planned, next)
    if (updated === s) throw Error('Invalid simulated move')
    s = updated
  }
  return advanceSiege(s, at)
}
