// Which gameplay edition a server-issued round is dealt and replayed with.
//
// Each of six games has exactly one opt-in revised edition. A round carries
// its edition as a stamp, written once when it is issued (a duel: when it is
// created) and replayed from that stamp forever. No stamp means the game's
// legacy rules: every ticket, duel and result stored before editions existed,
// and every round dealt to a client that cannot play the edition. A stamp
// this build does not know is refused, never replayed under other rules.
//
// Where the server deals an edition (its registry entry declares one):
//   endless, duel      automatic for a client that declares support, legacy
//                      otherwise. Both seats of a duel play its creator's
//                      stamp; a joiner who cannot is refused before joining.
//   daily, war, raid   only on the UTC days of the server's schedule, which
//                      is off unless configured (PLAY_EDITION_SCHEDULE). On
//                      those days a client that cannot play it is refused
//                      'upgrade' before anything is consumed, so one day's
//                      board or one realm's day never splits between rules.
//                      A Daily is placed by its board day, war and raid by
//                      the UTC day of issue.
//   rooms              never stamped (server/rooms.ts deals legacy).
// To Scale keeps its own scaleRev, One Line is unchanged, and Nobody's Daily
// almanac revision (dailyRevision.ts) may not share a day with discovery-1.
//
// Links and shared challenges may carry the edition tag, never a Nobody
// snapshot: answer counts only ever arrive inside a server ticket.
//
// No server imports: this file is shared by server and client.
import {utcDate, type GameId} from './common.ts'

export const EDITION_OF = Object.freeze({
  nobody: 'discovery-1',
  perfect: 'instinct-1',
  lockpick: 'words-1',
  lasso: 'links-1',
  touchdown: 'atlas-1',
  top: 'compare-1',
} as const)
type Editioned = keyof typeof EDITION_OF
export type PlayEdition = typeof EDITION_OF[Editioned]
export const PLAY_EDITIONS: readonly PlayEdition[] = Object.freeze(Object.values(EDITION_OF))
/** Crowd answers of an edition's rounds are stored and counted under their own prompt keys, never mixed with legacy counts. */
export const COUNT_PREFIX: Readonly<Partial<Record<PlayEdition, string>>> = Object.freeze({'discovery-1': 'd1.'})
/** Reports keep the vocabulary the player saw. Answer counts still share d1.<prompt>.
 * The existing store deduplicates on prompt and exports it without the other stamps. */
export function discoveryReportKey(prompt: string, variant?: string) {
  return COUNT_PREFIX['discovery-1']! + (variant ? variant + '.' : '') + prompt
}

export function readDiscoveryReport(key: string) {
  const prefix = COUNT_PREFIX['discovery-1']!
  if (!key.startsWith(prefix)) return null
  const body = key.slice(prefix.length), separator = body.indexOf('.')
  if (separator === -1) return {prompt: body}
  return {variant: body.slice(0, separator), prompt: body.slice(separator + 1)}
}

/** The game each edition belongs to. */
export const EDITION_GAME: Readonly<Record<PlayEdition, Editioned>> =
  Object.freeze(Object.fromEntries(Object.entries(EDITION_OF).map(([g, e]) => [e, g])) as Record<PlayEdition, Editioned>)

/** Editions a client build that deals and draws them declares: `supports: {editions: CLIENT_EDITIONS}`.
 * Send it only from a build whose round dealing implements every listed edition. */
export const CLIENT_EDITIONS: readonly PlayEdition[] = PLAY_EDITIONS

const isEdition = (v: unknown): v is PlayEdition => typeof v === 'string' && (PLAY_EDITIONS as readonly string[]).includes(v)

/** The one edition of a game, or undefined (scale, line, anything unknown). */
export function playEdition(game: GameId): PlayEdition | undefined {
  return Object.hasOwn(EDITION_OF, game) ? EDITION_OF[game as Editioned] : undefined
}
/** Whether this value is exactly the edition of this game. */
export function knownEdition(game: GameId, edition: unknown): edition is PlayEdition {
  return isEdition(edition) && playEdition(game) === edition
}

/** The editions a client declared, from `ask.supports?.editions`. Capabilities only: junk is dropped. */
export function parseClientEditions(v: unknown): PlayEdition[] {
  if (!Array.isArray(v) || v.length > 16) return []
  return [...new Set(v.filter(isEdition))]
}
/** Whether a client may be handed a round or duel with this stamp. Unstamped suits every client. */
export function clientSupportsEdition(declared: readonly string[] | undefined, edition: unknown): boolean {
  if (edition === undefined || edition === null) return true
  return isEdition(edition) && !!declared?.includes(edition)
}

/** The edition of a link or challenge parameter, or undefined. A wrong value for this game is dropped. */
export function editionParam(game: GameId, v: unknown): PlayEdition | undefined {
  return knownEdition(game, v) ? v : undefined
}

// ---------------------------------------------------------------- ranked schedule

/** An edition applies to ranked play (Daily, War, raid) on the UTC days from (inclusive) to until (exclusive). */
export type EditionEntry = Readonly<{edition: PlayEdition, from: string, until: string}>
export type EditionSchedule = readonly EditionEntry[]
export const NO_EDITIONS: readonly never[] = Object.freeze([])
export const FIRST_DAY = '2027-01-01'
export const LAST_DAY = '2032-01-01'

function utcDay(v: unknown): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const ms = Date.parse(v + 'T00:00:00Z')
  return Number.isFinite(ms) && utcDate(ms) === v ? v : null
}

/** A schedule from entries, checked and frozen. Entries of one game may not overlap. Throws on anything malformed. */
export function editionSchedule(input: readonly unknown[]): EditionSchedule {
  if (!Array.isArray(input) || input.length > 32) throw new RangeError('edition schedule')
  const out = input.map((e: any) => {
    if (!e || typeof e !== 'object' || Object.keys(e).some(k => k !== 'edition' && k !== 'from' && k !== 'until'))
      throw new RangeError('edition schedule entry')
    const from = utcDay(e.from), until = utcDay(e.until)
    if (!isEdition(e.edition) || !from || !until || from >= until || from < FIRST_DAY || until > LAST_DAY)
      throw new RangeError('edition schedule entry')
    return Object.freeze({edition: e.edition, from, until})
  })
  for (const a of out) for (const b of out) {
    if (a !== b && a.edition === b.edition && a.from < b.until && b.from < a.until) throw new RangeError('edition schedule overlap')
  }
  return Object.freeze(out)
}

/** PLAY_EDITION_SCHEDULE written as `words-1@2027-02-01/2027-03-01`, comma separated. */
export function parseEditionSchedule(text: string): EditionSchedule {
  if (typeof text !== 'string' || !text.trim()) throw new RangeError('edition schedule')
  return editionSchedule(text.split(',').map(part => {
    const m = /^\s*([a-z0-9-]{1,32})@(\S+?)\/(\S+)\s*$/.exec(part)
    if (!m) throw new RangeError('edition schedule entry')
    return {edition: m[1], from: m[2], until: m[3]}
  }))
}

/** The schedule from explicit configuration. Unset or empty: off. Set but malformed throws, so the host refuses to start. */
export function readEditionSchedule(env: Record<string, string | undefined> | undefined): EditionSchedule {
  const text = env?.PLAY_EDITION_SCHEDULE
  return text === undefined || text === '' ? NO_EDITIONS : parseEditionSchedule(text)
}

/** The edition that applies to this game's ranked play on this UTC day, or undefined for legacy. */
export function editionOn(schedule: EditionSchedule, game: GameId, day: string): PlayEdition | undefined {
  if (!utcDay(day)) throw new RangeError('day')
  for (const e of schedule) if (EDITION_GAME[e.edition] === game && e.from <= day && day < e.until) return e.edition
  return undefined
}

/** Days on which a Nobody edition entry and a Daily revision entry for Nobody would both apply: must be none. */
export function overlapsNobodyDaily(schedule: EditionSchedule, daily: readonly {from: string, until: string}[]): boolean {
  return schedule.some(e => EDITION_GAME[e.edition] === 'nobody' && daily.some(d => e.from < d.until && d.from < e.until))
}

/**
 * An operator check before the schedule is changed: entries of `next` that
 * differ from `current` on a UTC day that has already begun at `now`. Adding
 * one would split that day's board between two rules. The engine never uses it.
 */
export function startedEditionDays(next: EditionSchedule, current: EditionSchedule, now: number): string[] {
  const today = utcDate(now), out: string[] = []
  const first = [...next, ...current].reduce((d, e) => e.from < d ? e.from : d, today)
  for (let ms = Date.parse(first + 'T00:00:00Z'); utcDate(ms) <= today; ms += 86_400_000) {
    const day = utcDate(ms)
    for (const game of Object.keys(EDITION_OF) as Editioned[]) {
      if (editionOn(next, game, day) !== editionOn(current, game, day)) out.push(game + '@' + day)
    }
  }
  return out
}
