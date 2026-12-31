// To Scale trials: an optional frontier trial (trial-1 three pieces, trial-2 five). Pure and deterministic. Not yet dealt by
// any ticket, host, registry or screen (see docs/scale-trial.md for how a screen can offer it).
//
// A board is three distinct pieces drawn from the seed. Each piece gets a reference: another piece
// within 12x of its size, never itself and never one of the board's own pieces, because a reference
// shows its size. The Moon is left out: with no km props it would need a range of its own, and no
// other piece is within 12x of it. A piece left with no comparator is never drawn. Board pieces are at
// least 2.25x apart in size, so one memorised answer cannot be right on two of them.
// Answers are entered in metres on one range for every piece (0.05 m to 512 m), so the unit no longer
// narrows the answer. Values have 3 significant digits. The board scores the median of the three real
// scaleScore results, so one lucky guess cannot carry it.
// Piece ids are the existing chain ids, so every language reuses the existing names.
//
// trial-2 (the default, generateStaffTrial) drops the piece reference: every board shows the same
// 1 m measuring staff, so nothing on screen depends on which pieces were drawn. With no comparator
// needed, every piece but the Moon may be drawn (21). A board has five pieces, still at least 2.25x
// apart, shuffled after the draw so no position favours a size, and scores the median of five. With
// three pieces the best blind answer per position still cleared 42 on 16% of boards, because sizes
// cluster near 0.3 m and 1 m (docs/scale-trial.md). trial-1 stays as it was, for comparison.
import {rng, seedFor, type Plugin} from './common.ts'
import {chain, meters, scaleScore} from './scale.ts'

export const TRIAL = 'trial-1' as const
export const STAFF_TRIAL = 'trial-2' as const
/** The measuring staff every trial-2 board shows, in metres. Never chosen from the pieces. */
export const STAFF = 1
export const RANGE = Object.freeze({lo: .05, hi: 512})
export const PIECES = 3
/** Pieces on a trial-2 board. The median of five needs three pieces within 1.5x. */
export const STAFF_PIECES = 5
export const NEAR = 12
/** Board pieces differ in size by at least this much. 2.25 = 1.5 squared: no single answer can score above 42
 * (within 1.5x) on two pieces of one board, so a memorised constant cannot carry a median. */
export const SPREAD = 2.25

/** A piece's size in metres, by chain index. */
export const size = (i: number) => meters(chain[i])
const ratio = (a: number, b: number) => Math.max(size(a) / size(b), size(b) / size(a))
const MOON = chain.findIndex(t => t.id === 'moon')

/** Chain indices that may be drawn or shown as references. */
/** A piece needs this many possible references, so a reference never nearly names the piece. */
export const MIN_COMPARATORS = 3
export const POOL: readonly number[] = Object.freeze(chain.map((_, i) => i).filter(i => i !== MOON &&
  size(i) >= RANGE.lo && size(i) <= RANGE.hi &&
  chain.filter((_, j) => j !== i && j !== MOON && ratio(i, j) <= NEAR).length >= MIN_COMPARATORS))

/** trial-2 pieces: every piece but the Moon inside the range. No comparator is needed. */
export const STAFF_POOL: readonly number[] = Object.freeze(chain.map((_, i) => i).filter(i => i !== MOON &&
  size(i) >= RANGE.lo && size(i) <= RANGE.hi))

/** Pieces a reference may be chosen from for piece i on a board. */
export function comparators(i: number, board: readonly number[]) {
  return POOL.filter(j => j !== i && !board.includes(j) && ratio(i, j) <= NEAR)
}

// ---------------------------------------------------------------- the input lattice

/** The nearest legal value: 3 significant digits, inside the range. */
export function snap(v: number) {
  if (!Number.isFinite(v)) return RANGE.lo
  return Math.min(RANGE.hi, Math.max(RANGE.lo, Number(Number(v).toPrecision(3))))
}
export const legal = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= RANGE.lo && v <= RANGE.hi && snap(v) === v

let built: number[] | undefined
/** Every legal value, ascending. 3,613 of them. */
export function lattice(): readonly number[] {
  if (built) return built
  const out: number[] = []
  for (let e = -2; e <= 2; e++) for (let m = 100; m <= 999; m++) {
    const v = Number((e < 0 ? m / 10 ** (2 - e) : m * 10 ** e / 100).toPrecision(3))
    if (v >= RANGE.lo && v <= RANGE.hi) out.push(v)
  }
  return built = Object.freeze([...new Set(out)].sort((a, b) => a - b)) as number[]
}
const index = (v: number) => {
  const all = lattice(), x = snap(v)
  let lo = 0, hi = all.length - 1
  while (lo < hi) { const mid = (lo + hi) >> 1; if (all[mid] < x) lo = mid + 1; else hi = mid }
  return lo
}
/** Control position in [0, 1] for a value: logarithmic, so every size gets the same room. */
export const positionOf = (v: number) => Math.log(snap(v) / RANGE.lo) / Math.log(RANGE.hi / RANGE.lo)
/** The legal value at a control position. valueAt(positionOf(v)) === v for every legal v. */
export function valueAt(p: number) {
  const q = Math.min(1, Math.max(0, Number.isFinite(p) ? p : 0))
  const raw = RANGE.lo * (RANGE.hi / RANGE.lo) ** q, all = lattice()
  const i = index(raw), below = all[Math.max(0, i - 1)], here = all[i]
  // Nearest in log space, so the inverse lands back on the same value.
  return Math.abs(Math.log(below / raw)) < Math.abs(Math.log(here / raw)) ? below : here
}
/** One legal step (fine) or a quarter octave (coarse) up or down. Small screens nudge instead of dragging. */
export function nudge(v: number, direction: 1 | -1, fine = true) {
  const all = lattice(), i = index(v)
  if (fine) return all[Math.min(all.length - 1, Math.max(0, i + direction))]
  const target = snap(all[i] * 2 ** (direction / 4))
  return target === all[i] ? all[Math.min(all.length - 1, Math.max(0, i + direction))] : target
}
/** How to show a value: the unit chosen from the entered length, keeping its 3 digits. */
export function display(v: number): {amount: number, unit: 'cm' | 'm'} {
  const x = snap(v)
  return x < 1 ? {amount: Number((x * 100).toPrecision(3)), unit: 'cm'} : {amount: x, unit: 'm'}
}
/** The amount with the locale's decimal mark. Names of pieces come from the existing copy by id. */
export function amountText(v: number, locale: string) {
  const {amount} = display(v), text = String(amount)
  return locale === 'en' ? text : text.replace('.', ',')
}

// ---------------------------------------------------------------- rounds

export type TrialItem = {piece: number, id: string, reference: number, referenceId: string, start: number}
export type TrialRound = {version: typeof TRIAL, seed: number, items: TrialItem[]}
export type StaffItem = {piece: number, id: string, start: number}
export type StaffRound = {version: typeof STAFF_TRIAL, seed: number, staff: typeof STAFF, items: StaffItem[]}
export type AnyTrial = TrialRound | StaffRound
export type TrialMoves = {guesses: number[]}

/** Three distinct pieces, each with its own comparator and a start drawn from the seed alone. */
export function generateTrial(seed: number): TrialRound {
  if (!Number.isSafeInteger(seed)) throw new RangeError('seed')
  const r = rng(seedFor('scale-trial-1', seed))
  for (let attempt = 0; attempt < 64; attempt++) {
    const bag = [...POOL], board: number[] = []
    while (board.length < PIECES && bag.length) {
      const next = bag.splice(Math.floor(r() * bag.length), 1)[0]
      if (board.every(i => ratio(i, next) >= SPREAD)) board.push(next)
    }
    if (board.length < PIECES) continue
    const refs = board.map(i => comparators(i, board))
    if (refs.some(list => !list.length)) continue
    const items = board.map((piece, k) => {
      const reference = refs[k][Math.floor(r() * refs[k].length)]
      return {piece, id: chain[piece].id, reference, referenceId: chain[reference].id, start: valueAt(.15 + .7 * r())}
    })
    return {version: TRIAL, seed, items}
  }
  throw new Error('No trial board')
}

/** count distinct pieces at least SPREAD apart from a pool, then shuffled so draw order leaves no trace. */
function draw(r: () => number, pool: readonly number[], count: number) {
  const bag = [...pool], board: number[] = []
  while (board.length < count && bag.length) {
    const next = bag.splice(Math.floor(r() * bag.length), 1)[0]
    if (board.every(i => ratio(i, next) >= SPREAD)) board.push(next)
  }
  if (board.length < count) return null
  for (let k = count - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [board[k], board[j]] = [board[j], board[k]] }
  return board
}
/** trial-2: five spread pieces in shuffled order, the shared 1 m staff, and starts drawn from the seed alone. */
export function generateStaffTrial(seed: number): StaffRound {
  if (!Number.isSafeInteger(seed)) throw new RangeError('seed')
  const r = rng(seedFor('scale-trial-2', seed))
  for (let attempt = 0; attempt < 64; attempt++) {
    const board = draw(r, STAFF_POOL, STAFF_PIECES)
    if (!board) continue
    return {version: STAFF_TRIAL, seed, staff: STAFF, items: board.map(piece => ({piece, id: chain[piece].id, start: valueAt(.15 + .7 * r())}))}
  }
  throw new Error('No trial board')
}

const median = (a: number[]) => [...a].sort((x, y) => x - y)[(a.length - 1) >> 1]

/** The round is well formed and every guess is a legal value. */
export function validTrial(input: {round: AnyTrial, moves: TrialMoves, elapsedMs: number}) {
  const round = input?.round, guesses = input?.moves?.guesses
  if (round?.version === STAFF_TRIAL) return validStaff(round, guesses, input.elapsedMs)
  if (!round || round.version !== TRIAL || !Array.isArray(round.items) || round.items.length !== PIECES) return false
  if (!Array.isArray(guesses) || guesses.length !== PIECES || !Array.from(guesses).every(legal)) return false
  if (!Number.isFinite(input.elapsedMs) || input.elapsedMs < 0) return false
  const board = Array.from(round.items, t => t?.piece)
  if (new Set(board).size !== PIECES || !board.every(i => POOL.includes(i))) return false
  if (board.some((i, a) => board.some((j, b) => a < b && ratio(i, j) < SPREAD))) return false
  return round.items.every(t => chain[t.piece].id === t.id && chain[t.reference]?.id === t.referenceId &&
    comparators(t.piece, board).includes(t.reference) && legal(t.start))
}
function validStaff(round: StaffRound, guesses: unknown, elapsedMs: number) {
  if (Object.keys(round).sort().join() !== 'items,seed,staff,version' || !Number.isSafeInteger(round.seed)) return false
  if (round.staff !== STAFF || !Array.isArray(round.items) || round.items.length !== STAFF_PIECES) return false
  if (!Array.isArray(guesses) || guesses.length !== STAFF_PIECES || !Array.from(guesses).every(legal)) return false
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return false
  const board = Array.from(round.items, t => t?.piece)
  if (new Set(board).size !== STAFF_PIECES || !board.every(i => STAFF_POOL.includes(i))) return false
  if (board.some((i, a) => board.some((j, b) => a < b && ratio(i, j) < SPREAD))) return false
  const original = generateStaffTrial(round.seed)
  return round.items.every((t, i) => t.piece === original.items[i].piece && t.id === original.items[i].id &&
    t.start === original.items[i].start && Object.keys(t).sort().join() === 'id,piece,start')
}
/** Each piece's real scaleScore, in board order. */
export const trialScores = (round: AnyTrial, guesses: number[]) => round.items.map((t, k) => scaleScore(guesses[k], size(t.piece)))

/** Deals trial-2 (staff). Validates and scores trial-1 boards too. */
export const scaleTrial: Plugin<AnyTrial, TrialMoves> = {
  generate: seed => generateStaffTrial(seed),
  validate: validTrial,
  score: input => validTrial(input) ? median(trialScores(input.round, input.moves.guesses)) : 0,
}
