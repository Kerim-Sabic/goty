// Loopback-only host for private crossing invites, beside tools/host.mjs:
//   const crossings = createCrossings({local});  await crossings.call(user, body)     // under /_crossings
// In memory and unranked. Nothing here grants, ranks or sells anything, and all it keeps about a
// player is the estimates they locked. The cloud function must never instantiate this.
//
// One player has measured a canal and makes an invite: a link nobody can guess. The first other
// player to join takes the second place and measures the same canal. Nobody is told the gap or the
// other estimate before their own estimate is locked, and a locked estimate never changes. A rematch
// is a new canal for the same two, which both measure blind.
import {CROSSING_LIFETIME, CROSSING_REVISION, crossing, estimate, freshCrossing, parseCrossing,
  type Crossing, type CrossingAsk, type CrossingFault, type CrossingReply, type CrossingView} from '../packages/game-core/crossing.ts'
import type {Locale} from '../packages/game-core/common.ts'

export type CrossingLimits = {
  /** Invites and rematches of one player that still wait for an estimate. */
  active: number,
  /** Invites and rematches one player may make in 24 hours. */
  daily: number,
  /** Requests a minute by one player for a link that is unknown or not theirs. */
  misses: number,
  /** Requests a minute by one player, of any kind. */
  calls: number,
  /** Challenges kept in memory, everybody's together. */
  total: number,
  /** Rematches in one chain. */
  rounds: number,
}
export const crossingLimits: CrossingLimits = {active: 8, daily: 40, misses: 12, calls: 240, total: 20000, rounds: 50}
/** An expired invite still says so for a day; after that it is gone. */
const GRACE = 24 * 60 * 60 * 1000, DAY = 24 * 60 * 60 * 1000
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

type Options = {
  now?: () => number,
  /** Random bytes. Tests may pass their own. */
  bytes?: (n: number) => Uint8Array,
  limits?: Partial<CrossingLimits>,
  /** The rule set new invites are pinned to. Only a test of an outdated invite passes another. */
  revision?: number,
  /** Accepted so the host is made like the others. Crossings read nothing from it. */
  local?: unknown,
}
type Challenge = {
  token: string, revision: number, locale: Locale, pinned: Crossing, round: number, expires: number, by: string,
  seats: [string, string | undefined], guesses: [number | undefined, number | undefined], next?: string, attempt?: string,
}
type Player = {minute: number, calls: number, misses: number, made: number[], attempts: Map<string, string>}
const fail = (error: CrossingFault): CrossingReply => ({ok: false, error})

export function createCrossings(o: Options = {}) {
  const now = o.now ?? Date.now, limits = {...crossingLimits, ...o.limits}, revision = o.revision ?? CROSSING_REVISION
  const bytes = o.bytes ?? ((n: number) => crypto.getRandomValues(new Uint8Array(n)))
  const challenges = new Map<string, Challenge>(), players = new Map<string, Player>()
  let swept = -Infinity

  function player(user: string, at: number) {
    let p = players.get(user)
    if (!p) { p = {minute: -1, calls: 0, misses: 0, made: [], attempts: new Map()}; players.set(user, p) }
    const minute = Math.floor(at / 60000)
    if (p.minute !== minute) { p.minute = minute; p.calls = 0; p.misses = 0 }
    return p
  }
  /** 132 random bits. A source that keeps giving a link already in use makes no invite at all. */
  function mint() {
    for (let i = 0; i < 4; i++) {
      const token = Array.from(bytes(22), b => ALPHABET[b & 63]).join('')
      if (token.length === 22 && !challenges.has(token)) return token
    }
    throw Error('token')
  }
  function sweep(at: number, force = false) {
    if (!force && at - swept < 60000) return
    swept = at
    for (const [token, c] of challenges) if (c.expires + GRACE <= at) {
      challenges.delete(token)
      if (c.attempt) players.get(c.by)?.attempts.delete(c.attempt)
    }
    const minute = Math.floor(at / 60000)
    for (const [user, p] of players) if (!p.attempts.size && minute - p.minute > 1440) players.delete(user)
  }
  const done = (c: Challenge) => c.guesses[0] !== undefined && c.guesses[1] !== undefined
  /** The canal an invite was made for is still the canal these rules give for its seed. */
  const current = (c: Challenge) => {
    const g = crossing(c.pinned.seed)
    return c.revision === CROSSING_REVISION && g.reference === c.pinned.reference && g.span === c.pinned.span
  }
  function view(c: Challenge, user: string): CrossingView {
    const seat = c.seats.indexOf(user)
    const base = {token: c.token, revision: c.revision, locale: c.locale, expires: c.expires, round: c.round, joined: !!c.seats[1]}
    if (seat < 0) return {...base, role: 'visitor'}
    const own = c.guesses[seat], other = c.guesses[1 - seat], next = c.next ? challenges.get(c.next) : undefined
    const mine = own === undefined ? undefined : estimate(c.pinned.seed, own)
    const theirs = mine && other !== undefined ? estimate(c.pinned.seed, other) : undefined
    return {
      ...base, role: seat ? 'friend' : 'sender', seed: c.pinned.seed, reference: c.pinned.reference, answered: other !== undefined,
      ...(mine ? {span: c.pinned.span, mine} : {}), ...(theirs ? {theirs} : {}),
      ...(next ? {next: next.token, ...(next.guesses[seat] !== undefined ? {nextDone: true} : {})} : {}),
    }
  }
  const ok = (c: Challenge, user: string): CrossingReply => ({ok: true, test: true, crossing: view(c, user)})

  /** Why this player may not make another challenge now, if so. */
  function refused(user: string, me: Player, at: number): CrossingFault | undefined {
    me.made = me.made.filter(t => t > at - DAY)
    if (me.made.length >= limits.daily) return 'limit'
    let open = 0
    for (const c of challenges.values()) if (c.by === user && c.expires > at && !done(c)) open++
    if (open >= limits.active) return 'limit'
    if (challenges.size >= limits.total) sweep(at, true)
    return challenges.size >= limits.total ? 'limit' : undefined
  }
  function make(by: string, me: Player, at: number, pinned: Crossing, locale: Locale, round: number,
    seats: Challenge['seats'], guesses: Challenge['guesses'], attempt?: string) {
    const c: Challenge = {token: mint(), revision, locale, pinned, round, expires: at + CROSSING_LIFETIME, by, seats, guesses, attempt}
    challenges.set(c.token, c)
    me.made.push(at)
    if (attempt) me.attempts.set(attempt, c.token)
    return c
  }
  /** A canal neither player met in their own replays (those count up from 0), fresh after the last one. */
  function freshSeed(after: Crossing) {
    for (let i = 0; i < 64; i++) {
      const seed = 2 ** 32 + bytes(6).reduce((n, b) => n * 256 + b, 0)
      if (freshCrossing(after, crossing(seed))) return seed
    }
    for (let seed = 2 ** 32; ; seed++) if (freshCrossing(after, crossing(seed))) return seed
  }

  function change(user: string, a: CrossingAsk, at: number): CrossingReply {
    const me = player(user, at)
    if (++me.calls > limits.calls) return fail('limit')
    sweep(at)
    if (a.op === 'create') {
      // The same attempt again is the same invite: a reply lost on the way is asked for once more.
      const known = me.attempts.get(a.attempt), old = known ? challenges.get(known) : undefined
      if (old && old.expires > at) {
        return old.pinned.seed === a.seed && old.guesses[0] === a.guess && old.locale === a.locale ? ok(old, user) : fail('stale')
      }
      const no = refused(user, me, at)
      if (no) return fail(no)
      return ok(make(user, me, at, crossing(a.seed), a.locale, 0, [user, undefined], [a.guess, undefined], a.attempt), user)
    }
    const c = challenges.get(a.token), seat = c ? c.seats.indexOf(user) : -1
    if (seat < 0 && ++me.misses > limits.misses) return fail('limit')
    if (!c) return fail('missing')
    if (c.expires <= at) return fail('expired')
    if (!current(c)) return fail('revision')
    if (a.op === 'state') return seat >= 0 || !c.seats[1] ? ok(c, user) : fail('full')
    if (a.op === 'join') {
      if (seat < 0) {
        if (c.seats[1]) return fail('full')
        c.seats[1] = user
      }
      return ok(c, user)
    }
    if (seat < 0) return fail(c.seats[1] ? 'full' : 'forbidden')
    if (a.op === 'lock') {
      c.guesses[seat] ??= a.guess         // the first estimate stands; asking again answers the same
      return ok(c, user)
    }
    if (!done(c)) return fail('early')
    let next = c.next ? challenges.get(c.next) : undefined
    if (!next) {
      if (c.round >= limits.rounds) return fail('limit')
      const no = refused(user, me, at)
      if (no) return fail(no)
      next = make(user, me, at, crossing(freshSeed(c.pinned)), c.locale, c.round + 1, [c.seats[0], c.seats[1]], [undefined, undefined])
      c.next = next.token
    }
    return ok(next, user)
  }

  /** Never throws. One request is one step: nothing waits in the middle of a change. */
  function call(user: string | null, ask: unknown): Promise<CrossingReply> {
    if (typeof user !== 'string' || !user || user.length > 128) return Promise.resolve(fail('login'))
    const a = parseCrossing(ask)
    if (!a) return Promise.resolve(fail('invalid'))
    try { return Promise.resolve(change(user, a, now())) } catch { return Promise.resolve(fail('offline')) }
  }
  return {call, /** Challenges in memory, for tests. */ size: () => challenges.size}
}
