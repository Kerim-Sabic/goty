// The canal crossing of Petalreach: a brass rail of a stated length, and a gap to estimate in metres.
// Pure rules for the screen, the host and the tests. There is no player, clock or storage in here.
//
// Seed 0 is the crossing of the story: a 2 m rail, a 5 m gap. Every other seed is a different canal.
// Two crossings in a row (seed n, then n + 1) never look or answer alike: the gap and the number of
// rails that fit across each change by 15 % or more, and the rail by 0.2 m or more. Answering the
// last gap again scores 80 at most. No replay ever has the 5 m gap of the story again.
import {rng, seedFor, type Locale} from './common.ts'
import {scaleScore} from './scale.ts'

/** Whatever changes a geometry or a score changes this number. An invite pins it for the friend. */
export const CROSSING_REVISION = 1
/** Estimates are whole tenths of a metre, 1.0 to 8.5. The ruler starts at 3.0. */
export const GUESS_MIN = 1, GUESS_MAX = 8.5, GUESS_START = 3
/** The rail is a quarter to about two thirds of the gap, so both always fit the picture. */
export const RATIO_MIN = .25, RATIO_MAX = .65

export type Crossing = {seed: number, reference: number, span: number}
/** One locked estimate against the truth. delta is the signed error in metres: negative is too short. */
export type Estimate = {guess: number, score: number, delta: number}

// Everything below counts in tenths of a metre, so no result depends on how a fraction rounds.
type Tenths = {reference: number, span: number}
const FIRST: Tenths = {reference: 20, span: 50}
const SPANS = Array.from({length: 56}, (_, i) => 20 + i).filter(span => span !== FIRST.span)   // 2.0 to 7.5 m, never 5.0
const lowest = (span: number) => Math.ceil(span * 25 / 100), highest = (span: number) => Math.floor(span * 65 / 100)

function draw(seed: number, attempt: number): Tenths {
  const random = rng(seedFor('petalreach.crossing', CROSSING_REVISION, seed, attempt))
  const span = SPANS[Math.floor(random() * SPANS.length)], low = lowest(span)
  return {span, reference: low + Math.floor(random() * (highest(span) - low + 1))}
}
/** At least 15 % apart: answering a for b scores 80 at most. */
const apart = (a: number, b: number) => Math.max(a, b) * 100 >= Math.min(a, b) * 115
/** b is a new puzzle after a: another gap, another rail, and another number of rails across. */
function fresh(a: Tenths, b: Tenths) {
  return apart(a.span, b.span) && apart(a.span * b.reference, b.span * a.reference) && Math.abs(a.reference - b.reference) >= 2
}
// Even seeds are drawn freely. An odd seed sits between two of them and is drawn until it is fresh
// against both, so every pair of neighbours is fresh without any seed depending on a long history.
function tenths(seed: number): Tenths {
  if (seed === 0) return FIRST
  if (seed % 2 === 0) return draw(seed, 0)
  const before = seed === 1 ? FIRST : draw(seed - 1, 0), after = draw(seed + 1, 0)
  const fits = (c: Tenths) => fresh(before, c) && fresh(c, after)
  for (let attempt = 0; attempt < 96; attempt++) {
    const c = draw(seed, attempt)
    if (fits(c)) return c
  }
  // Not reached by any seed tried; a fresh canal exists between every two (tests/crossing.test.mjs).
  for (const span of SPANS) for (let reference = lowest(span); reference <= highest(span); reference++) {
    if (fits({span, reference})) return {span, reference}
  }
  return draw(seed, 0)
}

export const validSeed = (seed: unknown): seed is number => typeof seed === 'number' && Number.isSafeInteger(seed) && seed >= 0
/** The canal of a seed, in metres. A seed that is not a whole number from 0 up gives the story's crossing. */
export function crossing(seed: number): Crossing {
  const n = validSeed(seed) ? seed : 0, g = tenths(n)
  return {seed: n, reference: g.reference / 10, span: g.span / 10}
}
function guessTenths(guess: unknown) {
  if (typeof guess !== 'number' || !Number.isFinite(guess)) return undefined
  const t = Math.round(guess * 10)
  return Math.abs(guess * 10 - t) < 1e-6 && t >= GUESS_MIN * 10 && t <= GUESS_MAX * 10 ? t : undefined
}
/** 1.0 to 8.5 in steps of 0.1. */
export const validGuess = (guess: unknown): guess is number => guessTenths(guess) !== undefined
/** A locked estimate against the gap of this seed, or nothing for an estimate the ruler cannot give. */
export function estimate(seed: number, guess: number): Estimate | undefined {
  const t = guessTenths(guess)
  if (t === undefined) return undefined
  const {span} = tenths(validSeed(seed) ? seed : 0)
  return {guess: t / 10, score: scaleScore(t / 10, span / 10), delta: (t - span) / 10}
}
/** 0 to 100, as To Scale scores an estimate. 0 for an estimate the ruler cannot give. */
export const scoreCrossing = (seed: number, guess: number): number => estimate(seed, guess)?.score ?? 0
/** Who measured closer, by distance in metres. The same distance is a tie, also one short and one long. */
export function closer(mine: Estimate, theirs: Estimate): 'mine' | 'theirs' | 'tie' {
  const a = Math.round(Math.abs(mine.delta) * 10), b = Math.round(Math.abs(theirs.delta) * 10)
  return a === b ? 'tie' : a < b ? 'mine' : 'theirs'
}
const whole = (c: Crossing): Tenths => ({reference: Math.round(c.reference * 10), span: Math.round(c.span * 10)})
/** b is a new puzzle after a. crossing(n + 1) is always fresh after crossing(n). */
export const freshCrossing = (a: Crossing, b: Crossing) => fresh(whole(a), whole(b))

// ---------------------------------------------------------------- private invites
// One player has measured a canal and invites one friend, by a link nobody can guess. The friend
// measures the same canal and only then sees the other estimate. A rematch is a new canal for both.
// Unranked. An invite carries two estimates and nothing else about anybody: no name, no text.

export const CROSSING_LIFETIME = 7 * 24 * 60 * 60 * 1000
const TOKEN = /^[A-Za-z0-9_-]{22}$/, ATTEMPT = /^[A-Za-z0-9_-]{16,64}$/
const locales: readonly Locale[] = ['en', 'bs', 'hr', 'sr']
export const validToken = (value: unknown): value is string => typeof value === 'string' && TOKEN.test(value)
/** The invite in a pasted link or code, if there is one. */
export function crossingToken(input: unknown): string | undefined {
  if (typeof input !== 'string' || input.length > 2048) return undefined
  const text = input.trim(), found = /[?&#]crossing=([A-Za-z0-9_-]+)/.exec(text)
  const value = found ? found[1] : text
  return validToken(value) ? value : undefined
}

export type CrossingAsk =
  | {op: 'create', attempt: string, seed: number, guess: number, locale: Locale}
  | {op: 'state' | 'join' | 'rematch', token: string}
  | {op: 'lock', token: string, guess: number}
export type CrossingFault = 'login' | 'invalid' | 'missing' | 'expired' | 'full' | 'forbidden' | 'early' | 'limit' | 'stale' | 'revision' | 'offline'
export type CrossingRole = 'sender' | 'friend' | 'visitor'
export type CrossingView = {
  token: string, revision: number, locale: Locale, expires: number,
  /** 0 is the invite. Every rematch adds one. */
  round: number,
  /** sender made the first invite, friend took the second place, visitor holds the link and has not joined. */
  role: CrossingRole,
  /** Both places are taken. */
  joined: boolean,
  /** The canal to draw with crossing(seed), for the two players only. reference is the rail it must give. */
  seed?: number, reference?: number,
  /** The other player has locked an estimate. What it is stays hidden until this player locked too. */
  answered?: boolean,
  /** After this player's own lock, never before: the gap, the own estimate, and the other one once it exists. */
  span?: number, mine?: Estimate, theirs?: Estimate,
  /** The rematch, once one of the two asked for it. nextDone: this player's estimate is already in it. */
  next?: string, nextDone?: boolean,
}
export type CrossingReply = {ok: true, test: true, crossing: CrossingView} | {ok: false, error: CrossingFault}

const exactly = (a: Record<string, unknown>, ...keys: string[]) => Object.keys(a).length === keys.length && keys.every(k => Object.hasOwn(a, k))
/** A request as the host accepts it, or nothing. Any extra, missing or odd field is no request. */
export function parseCrossing(input: unknown): CrossingAsk | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const a = input as Record<string, unknown>
  if (a.op === 'create') {
    if (!exactly(a, 'op', 'attempt', 'seed', 'guess', 'locale') || typeof a.attempt !== 'string' || !ATTEMPT.test(a.attempt)) return undefined
    const guess = guessTenths(a.guess)
    if (!validSeed(a.seed) || guess === undefined || !locales.includes(a.locale as Locale)) return undefined
    return {op: 'create', attempt: a.attempt, seed: a.seed, guess: guess / 10, locale: a.locale as Locale}
  }
  if (!validToken(a.token)) return undefined
  if (a.op === 'lock') {
    const guess = guessTenths(a.guess)
    return exactly(a, 'op', 'token', 'guess') && guess !== undefined ? {op: 'lock', token: a.token, guess: guess / 10} : undefined
  }
  if ((a.op === 'state' || a.op === 'join' || a.op === 'rematch') && exactly(a, 'op', 'token')) return {op: a.op, token: a.token}
  return undefined
}

const faults: readonly CrossingFault[] = ['login', 'invalid', 'missing', 'expired', 'full', 'forbidden', 'early', 'limit', 'stale', 'revision', 'offline']
const count = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max
function readEstimate(seed: number, value: unknown): Estimate | undefined {
  const guess = (value as {guess?: unknown} | null)?.guess
  return validGuess(guess) ? estimate(seed, guess) : undefined
}
/** What a host answered, read as numbers and known words only; anything else is 'offline'. The screen
 * shows nothing a host wrote: scores and differences are worked out again here from the two estimates. */
export function readCrossingReply(value: unknown): CrossingReply {
  const offline: CrossingReply = {ok: false, error: 'offline'}
  if (!value || typeof value !== 'object') return offline
  const r = value as {ok?: unknown, test?: unknown, error?: unknown, crossing?: unknown}
  if (r.ok === false) return faults.includes(r.error as CrossingFault) ? {ok: false, error: r.error as CrossingFault} : offline
  const c = r.crossing as Record<string, unknown> | null | undefined
  if (r.ok !== true || r.test !== true || !c || typeof c !== 'object') return offline
  if (!validToken(c.token) || !count(c.revision, 1e6) || !locales.includes(c.locale as Locale) || !count(c.expires, 8.64e15) || !count(c.round, 1e4)) return offline
  if (c.role !== 'sender' && c.role !== 'friend' && c.role !== 'visitor' || typeof c.joined !== 'boolean') return offline
  const view: CrossingView = {token: c.token, revision: c.revision, locale: c.locale as Locale, expires: c.expires, round: c.round, role: c.role, joined: c.joined}
  if (c.role === 'visitor') return {ok: true, test: true, crossing: view}
  if (!validSeed(c.seed) || typeof c.reference !== 'number') return offline
  view.seed = c.seed
  view.reference = c.reference
  view.answered = c.answered === true
  if (validToken(c.next)) {
    view.next = c.next
    if (c.nextDone === true) view.nextDone = true
  }
  if (c.revision !== CROSSING_REVISION || crossing(c.seed).reference !== c.reference) return {ok: true, test: true, crossing: view}   // another rule set: nothing to compare
  const mine = c.mine === undefined ? undefined : readEstimate(c.seed, c.mine)
  if (mine) {
    view.mine = mine
    view.span = crossing(c.seed).span
    const theirs = c.theirs === undefined ? undefined : readEstimate(c.seed, c.theirs)
    if (theirs) view.theirs = theirs
  }
  return {ok: true, test: true, crossing: view}
}
