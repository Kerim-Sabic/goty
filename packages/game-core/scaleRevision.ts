// Which To Scale rules a server-issued ticket is dealt and replayed with.
//
// A ticket carries its rules as a stamp, written once when it is issued and
// replayed from that stamp forever. No stamp means the legacy rules
// (scale.ts): every ticket, duel and result stored before a revision was
// scheduled. A stamp this build does not know is refused. It never falls back
// to legacy or to another revision.
//
// The server's schedule says from which whole UTC day each revision applies.
// It is configuration, never derived from when a process started. Each ticket
// is placed on the schedule by one instant every player shares:
//   daily        the board's day
//   duel         when the duel was created (the stamp is stored on the duel)
//   endless, war, raid   when the ticket is issued
// While a revision applies, a client must declare that it supports it.
// Otherwise it is refused 'upgrade', in every kind: a legacy round would be
// easier to play blind, so falling back would hand that client an advantage.
//
// The step ladder (variants step-0..6) is a separate mode and stays legacy.
// It is never stamped, and is not offered in duels while a revision applies.
// Offline, unkeyed Endless practice is not covered here: it keeps using
// scalePractice through usesScalePractice in scalePresentation.ts.
//
// No server imports: this file is shared by server and client.
import {utcDate, type Difficulty, type Locale, type Mode, type Plugin} from './common.ts'
import {chain, meters, newComparison, referenceFor, scale, scaleScore, type ScaleInput, type ScaleRound} from './scale.ts'
import {band, resetSize, tick} from './scalePresentation.ts'

export const SCALE_REVS = Object.freeze(['sight-1'] as const)
export type ScaleRev = typeof SCALE_REVS[number]
export type ScaleRules = 'legacy' | ScaleRev
export type TicketKind = 'daily' | 'endless' | 'duel' | 'war' | 'raid'

/** Revisions this client build can deal and draw. Send as `supports: {scale: CLIENT_SCALE_REVS}`. */
export const CLIENT_SCALE_REVS: readonly ScaleRev[] = SCALE_REVS

/** From each day on, a revision applies. Strictly increasing days. Empty: nothing is ever stamped. */
export type ScaleSchedule = readonly Readonly<{rev: ScaleRev, from: string}>[]
export const OFF: ScaleSchedule = Object.freeze([])

const known = (v: unknown): v is ScaleRev => typeof v === 'string' && (SCALE_REVS as readonly string[]).includes(v)

/** A real calendar day written as YYYY-MM-DD, or null. */
export function utcDay(v: unknown): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const ms = Date.parse(v + 'T00:00:00Z')
  return Number.isFinite(ms) && utcDate(ms) === v ? v : null
}

/** A schedule from entries, checked. Throws on anything malformed. */
export function scaleSchedule(entries: readonly {rev: unknown, from: unknown}[]): ScaleSchedule {
  if (!Array.isArray(entries) || entries.length > 16) throw new RangeError('scale schedule')
  const out = entries.map(e => {
    const from = utcDay(e?.from)
    if (!known(e?.rev) || !from) throw new RangeError('scale schedule entry')
    return Object.freeze({rev: e.rev, from})
  })
  for (let i = 1; i < out.length; i++) if (out[i].from <= out[i - 1].from) throw new RangeError('scale schedule order')
  return Object.freeze(out)
}

/** SCALE_REV_SCHEDULE written as `sight-1@2027-02-01`, comma separated. */
export function parseScaleSchedule(text: string): ScaleSchedule {
  if (typeof text !== 'string' || !text.trim()) throw new RangeError('scale schedule')
  return scaleSchedule(text.split(',').map(part => {
    const m = /^\s*([a-z0-9-]{1,32})@(\S+)\s*$/.exec(part)
    if (!m) throw new RangeError('scale schedule entry')
    return {rev: m[1], from: m[2]}
  }))
}

/**
 * The schedule from explicit configuration. Pass the environment object;
 * nothing is read from the process here. Unset or empty gives OFF. Set but
 * malformed throws, so a host with a typo refuses to start rather than quietly
 * dealing legacy rounds on a day that should be stamped.
 */
export function readScaleSchedule(env: Record<string, string | undefined> | undefined): ScaleSchedule {
  const text = env?.SCALE_REV_SCHEDULE
  return text === undefined || text === '' ? OFF : parseScaleSchedule(text)
}

/** The revision that applies on a day, or undefined for legacy. */
export function revisionOn(schedule: ScaleSchedule, day: string): ScaleRev | undefined {
  let rev: ScaleRev | undefined
  for (const e of schedule) if (e.from <= day) rev = e.rev
  return rev
}

/**
 * Entries whose first day has already begun at `now`. An operator check for
 * when a schedule is changed: adding one of these would split that day's
 * daily board, and that day's duels, between two rules. The engine never uses it.
 */
export function startedEntries(next: ScaleSchedule, current: ScaleSchedule, now: number) {
  const today = utcDate(now)
  return next.filter(e => e.from <= today && !current.some(c => c.rev === e.rev && c.from === e.from))
}

/**
 * The revisions a client declared, from `ask.supports?.scale`. This is a list
 * of capabilities, never a choice of rules: anything unknown or odd is
 * dropped, and a non-list counts as nothing declared.
 */
export function parseClientRevs(v: unknown): ScaleRev[] {
  if (!Array.isArray(v) || v.length > 8) return []
  return [...new Set(v.filter(known))]
}

/** Whether a client may be handed a ticket or duel with this stamp. Unstamped suits every client. */
export function clientSupports(declared: readonly string[] | undefined, rev: unknown): boolean {
  if (rev === undefined || rev === null) return true
  return known(rev) && !!declared?.includes(rev)
}

export const isLadder = (variant: unknown) => typeof variant === 'string' && /^step-[0-6]$/.test(variant)

export type IssueInput = {
  game: string
  kind: TicketKind
  issuedAt: number
  /** Daily only: the board's day. Defaults to the UTC day of issuedAt. */
  day?: string
  /** Duel only: when the duel was created. Required. */
  createdAt?: number
  variant?: string | null
  /** From parseClientRevs. */
  client?: readonly string[]
}
export type Issue = {ok: true, scaleRev?: ScaleRev} | {ok: false, reason: 'upgrade', need: ScaleRev} | {ok: false, reason: 'ladder'}

/** The UTC day that places a ticket on the schedule. */
export function decidingDay(i: IssueInput): string {
  if (i.kind === 'duel') {
    if (!Number.isFinite(i.createdAt)) throw new TypeError('A duel is stamped by its createdAt')
    return utcDate(i.createdAt)
  }
  if (!Number.isFinite(i.issuedAt)) throw new TypeError('issuedAt')
  if (i.kind === 'daily' && i.day !== undefined) {
    const day = utcDay(i.day)
    if (!day) throw new TypeError('day')
    return day
  }
  return utcDate(i.issuedAt)
}

/** The stamp for a newly issued ticket or duel. ok without scaleRev means legacy. */
export function stampScale(i: IssueInput, schedule: ScaleSchedule = OFF): Issue {
  if (i.game !== 'scale') return {ok: true}
  const rev = revisionOn(schedule, decidingDay(i))
  if (!rev) return {ok: true}
  if (isLadder(i.variant)) return i.kind === 'endless' ? {ok: true} : {ok: false, reason: 'ladder'}
  return i.client?.includes(rev) ? {ok: true, scaleRev: rev} : {ok: false, reason: 'upgrade', need: rev}
}

export type Stamped = {game?: string, id?: string, scaleRev?: unknown, variant?: string | null}
export type Resolved = {ok: true, rules: ScaleRules} | {ok: false, reason: 'unknown_revision'}

/** The rules a stored ticket must be replayed with. */
export function resolveScale(t: Stamped): Resolved {
  const rev = t.scaleRev
  if (rev === undefined || rev === null) return {ok: true, rules: 'legacy'}
  if ((t.game ?? t.id) !== 'scale' || !known(rev) || t.variant) return {ok: false, reason: 'unknown_revision'}
  return {ok: true, rules: rev}
}

const modes: readonly string[] = ['daily', 'endless', 'duel', 'war']

function valid(input: ScaleInput) {
  const r = input?.round, t = chain[r?.piece], guess = input?.moves?.guess
  if (!t || !Number.isInteger(r.piece) || !Number.isInteger(r.reference) || !modes.includes(r.mode) || !Number.isFinite(guess)) return false
  const {lo, hi, step} = band(t.unit), ref = chain[r.reference]
  if (!ref || r.reference === r.piece || !Number.isFinite(input.elapsedMs) || input.elapsedMs < 0) return false
  const ratio = meters(t) / meters(ref)
  return (r.reference === referenceFor(r.piece) || ratio >= .4 && ratio <= 3.35) &&
    tick(guess, lo, hi, step) === guess && tick(r.start, lo, hi, step) === r.start
}

/** sight-1 for any mode. On Endless it deals and scores exactly like scalePractice. */
export const sightScale: Plugin<ScaleRound, {guess: number}> = {
  generate(seed, difficulty, locale = 'en', mode = 'endless') {
    if (!modes.includes(mode)) throw new RangeError('mode')
    const r = scale.generate(seed, difficulty, locale, mode)
    return {...r, start: resetSize(seed, chain[r.piece].unit)}
  },
  validate: valid,
  score: input => valid(input) ? scaleScore(input.moves.guess, chain[input.round.piece].truth) : 0,
}

export function scalePlugin(rules: ScaleRules): Plugin<ScaleRound, {guess: number}> {
  if (rules === 'legacy') return scale
  if (rules === 'sight-1') return sightScale
  throw new RangeError('unknown_revision')
}

/** The plugin for a stored ticket. Throws 'unknown_revision' rather than pick one. */
export function pluginForScale(t: Stamped): Plugin<ScaleRound, {guess: number}> {
  const r = resolveScale(t)
  if (!r.ok) throw new RangeError(r.reason)
  return scalePlugin(r.rules)
}

export type ScaleDeal = Stamped & {seed: number, difficulty: Difficulty, locale: Locale, mode: Mode, variant?: string | null}

/** The round for a ticket. Legacy equals the registry's scale round before revisions and the client's generateRound. */
export function dealScale(d: ScaleDeal): ScaleRound {
  const r = resolveScale(d)
  if (!r.ok) throw new RangeError(r.reason)
  if (r.rules === 'legacy') return d.variant ? newComparison(+d.variant.slice(-1), d.seed, d.difficulty, d.mode)
    : scale.generate(d.seed, d.difficulty, d.locale, d.mode)
  return sightScale.generate(d.seed, d.difficulty, d.locale, d.mode)
}

export type Replay = {ok: true, rules: ScaleRules, round: ScaleRound, score: number}
  | {ok: false, reason: 'unknown_revision' | 'invalid'}

/** Deal the ticket's own round, check the moves against its own rules and score them. */
export function replayScale(d: ScaleDeal, moves: {guess: number}, elapsedMs: number): Replay {
  const r = resolveScale(d)
  if (!r.ok) return r
  const round = dealScale(d), plugin = scalePlugin(r.rules), input = {round, moves, elapsedMs}
  return plugin.validate(input) ? {ok: true, rules: r.rules, round, score: plugin.score(input)} : {ok: false, reason: 'invalid'}
}
