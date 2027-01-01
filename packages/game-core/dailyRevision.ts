// Which Daily rules a server-issued Daily ticket is dealt and replayed with.
//
// A Daily ticket carries its rules as a stamp, written once when it is issued
// and replayed from that stamp forever. No stamp means the legacy Daily: every
// ticket stored before a revision was scheduled, and every day outside one.
//
// The schedule is explicit configuration (DAILY_REV_SCHEDULE on the host). It
// is off unless set. Each entry applies from its first UTC day up to, but not
// including, its until day. A ticket is placed on it by the UTC day of its
// board, the day every player of that Daily shares.
//
// While a revision applies to a game's Daily, a client must declare that it
// can play it. Otherwise it is refused 'upgrade' before the day is consumed:
// dealing it the legacy board would split that day's Daily in two.
//
// A revision the server's registry cannot deal is never issued and a stored
// one is never scored (see server/engine.ts). Only Daily tickets are stamped:
// endless, duel, war, raid and rooms stay legacy.
//
// No server imports: this file is shared by server and client.
import {dailySeed, utcDate} from './common.ts'

export const DAILY_REVS = Object.freeze(['almanac-1'] as const)
export type DailyRev = typeof DAILY_REVS[number]
/** The game each revision belongs to. Only these games' Dailies are ever stamped. */
export const DAILY_REV_GAME: Readonly<Record<DailyRev, string>> = Object.freeze({'almanac-1': 'nobody'})

/** A revision applies on the UTC days from (inclusive) to until (exclusive). */
export type DailyEntry = Readonly<{rev: DailyRev, from: string, until: string}>
export type DailySchedule = readonly DailyEntry[]

/** The bounds any entry must fit in: [FIRST_DAY, LAST_DAY). */
export const FIRST_DAY = '2027-01-01'
export const LAST_DAY = '2032-01-01'

/** Revisions a client build that deals and draws them declares: `supports: {daily: CLIENT_DAILY_REVS}`.
 * Send it only from a build whose round dealing implements every listed revision. */
export const CLIENT_DAILY_REVS: readonly DailyRev[] = DAILY_REVS
/** Nothing: no capability declared, and the off schedule. */
export const NO_DAILY_REVS: readonly never[] = Object.freeze([])

export const knownDailyRev = (v: unknown): v is DailyRev => typeof v === 'string' && (DAILY_REVS as readonly string[]).includes(v)

/** A real calendar day written as YYYY-MM-DD, or null. */
function utcDay(v: unknown): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const ms = Date.parse(v + 'T00:00:00Z')
  return Number.isFinite(ms) && utcDate(ms) === v ? v : null
}

/** A schedule from entries, checked and frozen. Throws on anything malformed. */
export function dailySchedule(input: readonly unknown[]): DailySchedule {
  if (!Array.isArray(input) || input.length > 16) throw new RangeError('daily schedule')
  const out = input.map((e: any) => {
    if (!e || typeof e !== 'object' || Object.keys(e).some(k => k !== 'rev' && k !== 'from' && k !== 'until'))
      throw new RangeError('daily schedule entry')
    const from = utcDay(e.from), until = utcDay(e.until)
    if (!knownDailyRev(e.rev) || !from || !until || from >= until || from < FIRST_DAY || until > LAST_DAY)
      throw new RangeError('daily schedule entry')
    return Object.freeze({rev: e.rev, from, until})
  })
  for (let i = 1; i < out.length; i++) if (out[i].from < out[i - 1].until) throw new RangeError('daily schedule order')
  return Object.freeze(out)
}

/** DAILY_REV_SCHEDULE written as `almanac-1@2027-02-01/2027-03-01`, comma separated. */
export function parseDailySchedule(text: string): DailySchedule {
  if (typeof text !== 'string' || !text.trim()) throw new RangeError('daily schedule')
  return dailySchedule(text.split(',').map(part => {
    const m = /^\s*([a-z0-9-]{1,32})@(\S+?)\/(\S+)\s*$/.exec(part)
    if (!m) throw new RangeError('daily schedule entry')
    return {rev: m[1], from: m[2], until: m[3]}
  }))
}

/**
 * The schedule from explicit configuration. Pass the environment object;
 * nothing is read from the process here. Unset or empty: off. Set but
 * malformed throws, so a host with a typo refuses to start.
 */
export function readDailySchedule(env: Record<string, string | undefined> | undefined): DailySchedule {
  const text = env?.DAILY_REV_SCHEDULE
  return text === undefined || text === '' ? NO_DAILY_REVS : parseDailySchedule(text)
}

/** The revision that applies to this game's Daily on this UTC day, or undefined for legacy. */
export function dailyRevisionOn(schedule: DailySchedule, game: string, day: string): DailyRev | undefined {
  if (!utcDay(day)) throw new RangeError('day')
  for (const e of schedule) if (DAILY_REV_GAME[e.rev] === game && e.from <= day && day < e.until) return e.rev
  return undefined
}

/**
 * An operator check before the schedule is changed: the days of `current`
 * and `next` that have already begun at `now` and would get other rules.
 * Changing one splits that day's Daily between two rules. The engine never uses it.
 */
export function startedDailyEntries(next: DailySchedule, current: DailySchedule, now: number): string[] {
  const today = utcDate(now), games = [...new Set(Object.values(DAILY_REV_GAME))], out: string[] = []
  const first = [...next, ...current].reduce((d, e) => e.from < d ? e.from : d, today)
  for (let ms = Date.parse(first + 'T00:00:00Z'); utcDate(ms) <= today; ms += 86_400_000) {
    const day = utcDate(ms)
    for (const g of games) if (dailyRevisionOn(next, g, day) !== dailyRevisionOn(current, g, day)) out.push(g + '@' + day)
  }
  return out
}

/** The revisions a client declared, from `ask.supports?.daily`. Capabilities only: junk is dropped. */
export function parseClientDailyRevs(v: unknown): DailyRev[] {
  if (!Array.isArray(v) || v.length > 8) return []
  return [...new Set(v.filter(knownDailyRev))]
}

/** Whether a client may be handed a Daily with this stamp. Unstamped suits every client. */
export function dailyClientSupports(declared: readonly string[] | undefined, rev: unknown): boolean {
  if (rev === undefined || rev === null) return true
  return knownDailyRev(rev) && !!declared?.includes(rev)
}

/** The Daily revisions a registry entry declares it can deal and replay. None unless it says so. */
export function dailyRevsOf(entry: unknown): readonly DailyRev[] {
  const revs = (entry as {dailyRevs?: unknown} | null | undefined)?.dailyRevs
  return Array.isArray(revs) ? revs.filter(knownDailyRev) : NO_DAILY_REVS
}

// The board day is part of the question set. A seed alone cannot identify
// a dated edition. Use this same check on links, issued tickets and receipts.
type StampedDaily = {id:string, mode:string, kind?:string, difficulty:string, seed:number, day?:string|null,
  variant?:string|null, dailyRev?:string|null, scaleRev?:string|null}
export function playableDaily(t:StampedDaily):boolean {
  if (t.dailyRev === undefined) return true
  const day = utcDay(t.day)
  return t.dailyRev === 'almanac-1' && t.id === 'nobody' && t.mode === 'daily' &&
    (t.kind === undefined || t.kind === 'daily') && t.difficulty === 'medium' &&
    t.scaleRev === undefined && (t.variant == null || t.variant === 'day') &&
    !!day && day >= FIRST_DAY && day < LAST_DAY && t.seed === dailySeed('nobody', day)
}
