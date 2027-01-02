// Wire contract v1 between the app and the authoritative server.
// One call shape for both backends:
//   cloud  POST /functions/v1/play  (client.functions.invoke('play',{body})), Authorization: Bearer <access token>
//   local  createLocal() from ./local.ts, an in-memory server with the same rules, labeled local
// Every reply carries the server clock. The client only ever sends moves, never a score or a time.
import type {Difficulty, GameId, Locale, Mode} from '../packages/game-core/common.ts'
import type {NobodySnapshot} from '../packages/game-core/nobody.ts'
import type {PublicLook} from '../packages/game-core/publicLook.ts'
import type {SiegeMove, SiegeOutcome, SiegeState} from '../packages/game-core/siege.ts'
import type {Building, Phrase, World} from '../packages/game-core/world.ts'

// Version 2 requires the same cross-list answer matcher on client and server.
// Public looks (op look.set and the look fields below) are optional on both sides, so the number stays.
// To Scale revisions (supports, scaleRev, 'upgrade') are optional too: an old client sends no supports and
// is refused only while a revision is scheduled. Daily revisions (supports.daily, dailyRev, dailySchedule) likewise.
// Gameplay editions (supports.editions, edition, editions, editionSchedule) likewise: without supports a client gets legacy.
export const WIRE = 2

/** The hero and outfit a player lets others see: {role, skin} and nothing else. A missing look means the
 * player never chose one (an older app): draw fallbackLook(seat) from packages/game-core/publicLook.ts.
 * A paid outfit is only ever sent while the shop's record proves it is owned. */
export type {PublicLook}

/** Assignable to the Ticket in src/Arcade.tsx: id is the game, key is the server's one-use round key. */
export type Ticket = {
  key: string
  kind: 'daily' | 'endless' | 'duel' | 'war' | 'raid'
  id: GameId
  mode: Mode
  seed: number
  difficulty: Difficulty
  locale: Locale
  variant?: string
  /** Score to beat: the defense of an attacked hex, 65 for a ruin, the rival's score in an open duel. */
  target?: number
  hex?: number
  duel?: string
  day?: string
  /** Server clock at issue. Elapsed time is measured from here to the receipt of round.finish. */
  issuedAt: number
  expiresAt: number
  /** Nobody Said That only: frozen answer counts. Pass to nobody.generate as its fifth argument. */
  snapshot?: NobodySnapshot
  /** Ordered board receipt for capable Lasso clients. Recompute from the actual
   * displayed board and send in moves.board alongside the four-position pulls. */
  lassoBoard?: string
  /** To Scale rules this round was stamped with at issue. Absent: legacy. Deal it with dealScale from
   * packages/game-core/scaleRevision.ts. A stamp the client does not know must not be played. */
  scaleRev?: import('../packages/game-core/scaleRevision.ts').ScaleRev
  /** Daily rules this Daily was stamped with at issue, from the UTC day of its board. Absent: legacy. Deal it
   * by this stamp alone, never by today's schedule. A stamp the client does not know must not be played. */
  dailyRev?: import('../packages/game-core/dailyRevision.ts').DailyRev
  /** Gameplay edition this round was stamped with at issue (a duel round: at the duel's creation). Absent: legacy.
   * Deal and draw it by this stamp alone (packages/game-core/playEdition.ts). A stamp the client does not know must not
   * be played. Never together with dailyRev or scaleRev. */
  edition?: import('../packages/game-core/playEdition.ts').PlayEdition
}

/** What a client build can play, sent on any ask. Capabilities only: the server alone picks the rules.
 * A To Scale ticket or duel stamped with a revision missing here is refused with 'upgrade'. */
export type Supports = {supports?: {scale?: string[], daily?: string[], lasso?: string,
  /** Gameplay editions this build deals and draws: CLIENT_EDITIONS from playEdition.ts. */
  editions?: string[]}}

export type Me = {id: string, crew: number, banners: number, scouts: number}
/** A capture as everybody in the realm may see it: the hex, the crew that took it, and what its captor wore
 * at that moment. It names nobody. Newest last, this season only, at most twelve. */
export type Capture = {at: number, hex: number, crew: number, look?: PublicLook}
/** A World safe for one crew: hidden hexes, rival stores and other player ids are masked. */
export type Realm = {
  /** Only the displayed landmark and this player's UTC turn leave the host. */
  fair?: import('../packages/game-core/lanterns.ts').FairView
  realm: string, v: number, world: World, me: Me
  /** Looks by the same names as world.players and crews[].members: your own key, aliases for everyone else. */
  looks?: Record<string, PublicLook>
  captures?: Capture[]
}

export type Seat = {ready: boolean, started: boolean, done: boolean, progress: number, score: number | null, ms: number | null, look?: PublicLook}
export type Duel = {
  id: string, code: string, game: GameId, difficulty: Difficulty, variant?: string, sync: boolean
  /** To Scale rules stamped when the duel was created. Absent: legacy. Every seat's ticket carries the same. */
  scaleRev?: import('../packages/game-core/scaleRevision.ts').ScaleRev
  /** Gameplay edition stamped when the duel was created. Absent: legacy. Every seat's ticket carries the same;
   * a client that cannot play it is refused 'upgrade' on join, ready and start. */
  edition?: import('../packages/game-core/playEdition.ts').PlayEdition
  state: 'open' | 'ready' | 'live' | 'done'
  /** Synchronous duels only: both rounds are timed from this server instant. */
  startAt: number | null
  expiresAt: number
  seat: 0 | 1
  me: Seat
  rival: Seat | null
  winner: 0 | 1 | 'draw' | null
}

export type Match = {
  id: string, size: 1 | 5, v: number
  status: 'lobby' | 'live' | 'done'
  startAt: number | null
  seat: number
  /** Seats played by the server. Show them as bots. */
  bots: number[]
  humans: number
  /** Seated humans who asked to fill the empty seats with bots. The lobby starts when all of them have. */
  consent: number
  /** This seat's own consent. */
  consented: boolean
  /** Authoritative state at reply time. Its seed is withheld (0). */
  state: SiegeState
  outcome: SiegeOutcome | null
  crews?: [number, number]
  /** Set only after this match actually planted a flag in its shared realm. */
  flagWinner?: number
  /** By seat: the look of the player sitting there, null for an empty seat or a bot. Absent from an older server. */
  looks?: (PublicLook | null)[]
}

export type Feed = {id: number, at: number, type: 'war' | 'duel' | 'siege' | 'report', data: Record<string, unknown>}
export type Report = {id: string, prompt: string, locale: Locale, text: string, day: string, status: 'pending' | 'accepted',
  /** Set for a report about an edition's prompt. Absent: the legacy prompt. */
  edition?: import('../packages/game-core/playEdition.ts').PlayEdition, variant?: string}
export type DailyGame = {state: 'open' | 'started' | 'done', score?: number}

export type Ask = Supports & (
  | {op: 'hello'}
  | {op: 'sync', after: number}
  | {op: 'daily.status'}
  | {op: 'round.start', recent?: string[], game: GameId, mode: 'daily' | 'endless', locale: Locale, difficulty?: Difficulty, variant?: string}
  | {op: 'round.finish', key: string, moves: unknown, as?: string}
  /** edition: the report is about a prompt of that edition (only 'discovery-1'), judged by its own matcher. */
  | {op: 'round.report', prompt: string, text: string, locale: Locale, variant?: string, edition?: import('../packages/game-core/playEdition.ts').PlayEdition}
  | {op: 'reports.mine'}
  | {op: 'war.join', crew?: number, as?: string}
  | {op: 'war.state', v?: number, day?: string, hour?: number, as?: string}
  | {op: 'war.scout', hex: number, as?: string}
  | {op: 'war.build', building: Building, region: GameId, as?: string}
  | ({op: 'war.light', realm: string, owner: string, as?: string} & import('../packages/game-core/lanterns.ts').LightOffer)
  | {op: 'war.chat', code: Phrase, hex?: number | null, as?: string}
  | {op: 'war.attack', hex: number, locale?: Locale}
  | {op: 'war.raid', hex: number, locale?: Locale}
  | {op: 'war.leave'}
  | {op: 'duel.create', game: GameId, locale: Locale, difficulty?: Difficulty, variant?: string, sync?: boolean, attempt?: string}
  | {op: 'duel.join', code: string}
  | {op: 'duel.ready', duel: string}
  | {op: 'duel.start', duel: string, locale?: Locale}
  | {op: 'duel.progress', duel: string, count: number}
  | {op: 'duel.state', duel: string}
  /** Opponent is the rival crew index. Omit it for the original first eligible pairing. */
  | {op: 'siege.join', size: 1 | 5, bots?: boolean, crew?: boolean, opponent?: number}
  | {op: 'siege.state', match: string}
  | {op: 'siege.move', match: string, move: SiegeMove}
  | {op: 'siege.leave', match: string}
  | {op: 'look.set', look: PublicLook}
)

export type Finish = {
  score: number
  elapsedMs: number
  /** The same key was already settled. Nothing changed and this is the stored result. */
  repeat?: true
  daily?: {day: string, streak: number}
  duel?: Duel
  war?: Realm & {hex: number, captured: boolean, defense: number | null, stale: boolean}
  raid?: Realm & {hex: number, cleared: boolean}
}

export type Answers = {
  'hello': {
    scaleSchedule?: import('../packages/game-core/scaleRevision.ts').ScaleSchedule
    /** Daily revisions this host deals, when they apply (until is exclusive). Absent while none is scheduled. */
    dailySchedule?: import('../packages/game-core/dailyRevision.ts').DailySchedule
    /** Editions this host deals in new Endless rounds and duels for a client that declared them. Absent while none. */
    editions?: import('../packages/game-core/playEdition.ts').PlayEdition[]
    /** Current three-discipline Endless draw. Unadvertised hosts retain their existing pool. */
    instinctRange?: 'range-1'
    instinctDraw?: 'range-2'
    /** Optional regional additions for newly issued unranked prompts. */
    discoveryField?: 'field-1'
    discoveryInstruments?: 'field-2'
    discoveryLocal?: 'field-3'
    /** Opt-in five-prompt Endless dive (one answer each, field-3 vocabulary). Issued only when a start asks for it.
     * The stamp for fresh dives: 'dive-2' scores each find's fixed metres, an older host still says 'dive-1'.
     * A host that says 'dive-2' also deals and settles 'dive-1' for a client that asks for it by name. */
    discoveryDive?: 'dive-1' | 'dive-2'
    /** When editions apply to Daily, War and raids (until is exclusive), only those this host deals. Absent while none. */
    editionSchedule?: import('../packages/game-core/playEdition.ts').EditionSchedule
    user: string, day: string, realm: string | null, siege: string | null, duels: string[], feed: number, wire: number
    /** A completed seat for up to a day, until siege.leave or the next match. */
    siegeResult?: string
    /** This player's own unfinished attack or ruin round in the current realm, while it can still be finished.
     * Ask war.attack or war.raid for the same hex to get its ticket back. Absent otherwise. */
    war?: {hex: number, kind: 'war' | 'raid', expiresAt: number}
  }
  'sync': {items: Feed[]}
  'daily.status': {day: string, resetAt: number, streak: number, games: Partial<Record<GameId, DailyGame>>}
  'round.start': {ticket: Ticket}
  'round.finish': Finish
  'round.report': {report: Report}
  'reports.mine': {reports: Report[]}
  'war.join': Realm
  'war.state': Realm | {realm: string, v: number, same: true}
  'war.scout': Realm
  'war.build': Realm
  'war.light': Realm
  'war.chat': Realm
  'war.attack': {ticket: Ticket}
  'war.raid': {ticket: Ticket}
  'war.leave': {}
  'duel.create': {duel: Duel}
  'duel.join': {duel: Duel}
  'duel.ready': {duel: Duel}
  'duel.start': {duel: Duel, ticket: Ticket}
  'duel.progress': {}
  'duel.state': {duel: Duel}
  'siege.join': {match: Match}
  'siege.state': {match: Match}
  'siege.move': {match: Match, accepted: boolean}
  'siege.leave': {}
  /** The look as other players see it right now: a paid outfit without proof comes back as outfit 0. */
  'look.set': {look: PublicLook}
}

/** HTTP 200 unless noted. A refusal changes nothing on the server. */
export const errors = [
  'auth',          // 401 no valid session
  'bad_request',   // 400 malformed body or argument
  'unknown_op',    // 400
  'server',        // 500
  'conflict',      // too much contention, ask again
  'game',          // this game has no server plugin yet
  'daily_used',    // today's daily for this game is already settled
  'ticket',        // unknown key, or not yours
  'expired',       // finished after expiresAt
  'too_fast',      // faster than the game can be played
  'invalid_moves', // the replay did not validate
  'busy',          // another war round is still open
  'rule',          // refused by world.ts or the duel and Siege rules, see reason
  'no_realm',      // join a realm first
  'wait',          // synchronous duel has not started, see startAt
  'duel',          // unknown, full or finished duel
  'match',         // unknown match, or not seated in it
  'limit',         // daily report allowance used
  'upgrade',       // this build cannot play the rules this round needs, see need (for example 'scale:sight-1', 'daily:almanac-1' or 'edition:words-1')
] as const
export type Fault = typeof errors[number]

export type Reply<T = unknown> =
  | ({ok: true, now: number} & T)
  | {ok: false, now: number, error: Fault, reason?: string, startAt?: number, need?: string,
     /** The same masked view as war.state when a capital offer has gone stale. */
     current?: Realm}
export type Call = <A extends Ask>(ask: A) => Promise<Reply<Answers[A['op']]>>

/** Private Realtime Broadcast topics, cloud only. Call client.realtime.setAuth() first. */
export const topics = {
  /** event = Feed.type, payload = Feed. Catch up with op sync, or Broadcast replay. */
  user: (id: string) => 'user:' + id,
  /** event 'state', payload = Pick<Match,'v'|'status'|'startAt'|'bots'|'humans'|'consent'|'state'>, sent when
   * the match visibly changes. Seated players only. Use it to skip polls, not instead of them: bots and
   * timeouts advance only when someone asks (siege.state or siege.move). */
  siege: (match: string) => 'siege:' + match,
}
