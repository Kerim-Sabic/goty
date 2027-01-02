// The authoritative rules of every cloud feature, in pure TypeScript. The store, the clock,
// the dice and the games are passed in, so one engine runs in the Supabase Edge Function,
// in the local server and in the tests. A player sends moves. The server owns seeds, time,
// scores, banners and captures, and every change is one all-or-nothing batch.
import {dailySeed, ids, seedFor, utcDate, type Difficulty, type GameId, type Locale, type Mode} from '../packages/game-core/common.ts'
import {MAX_ANSWER, foldNobody, matchNobody, reviewedRoster, type NobodyRound, type NobodySnapshot} from '../packages/game-core/nobody.ts'
import {fallbackLook, readLook, type PublicLook} from '../packages/game-core/publicLook.ts'
import {SIEGE_MS, advanceWithBots, applySiege, createSiege, siegeOutcome, type SiegeState} from '../packages/game-core/siege.ts'
import {
  BOSS, DAY, HOUR, advance, attackTicket, build, buildings, createWorld, finishRound, inspectHex, joinCrew, nextSeason,
  phrases, quickChat, raid, recordSiege, scout, settleAttack, siegePairs, type World,
} from '../packages/game-core/world.ts'
import {LASSO_RECEIPT, isLassoBoard, lassoBoard, matchesLassoBoard} from '../packages/game-core/lassoReceipt.ts'
import {DIVE, FIRST_DIVE, isDive} from '../packages/game-core/fieldVariant.ts'
import {WIRE, type Capture, type DailyGame, type Duel, type Fault, type Feed, type Finish, type Match, type Me, type Realm, type Reply, type Report, type Seat, type Ticket} from './contract.ts'
import {lookResolver, type Looks} from './looks.ts'
import {answersOf, deal, dealsEdition, floorOf, offeredEdition, pluginOf, registry as standard, type Registry} from './registry.ts'
import {COUNT_PREFIX, discoveryReportKey, readDiscoveryReport, EDITION_GAME, NO_EDITIONS, clientSupportsEdition, editionOn, editionSchedule, overlapsNobodyDaily, parseClientEditions,
  type EditionSchedule, type PlayEdition} from '../packages/game-core/playEdition.ts'
import {OFF, clientSupports, parseClientRevs, scaleSchedule, stampScale, type IssueInput, type ScaleSchedule} from '../packages/game-core/scaleRevision.ts'
import {DAILY_REV_GAME, NO_DAILY_REVS, dailyClientSupports, dailyRevisionOn, dailyRevsOf, dailySchedule, knownDailyRev, parseClientDailyRevs,
  type DailySchedule} from '../packages/game-core/dailyRevision.ts'
import {withoutPlayer, type Batch, type Commit, type Doc, type ReportRow, type Store, type TicketRow} from './store.ts'
import {fairDay, fairView, lightLantern, LANTERN_GOLD} from '../packages/game-core/lanterns.ts'

export const LIMIT_MS = {daily: 15 * 60_000, endless: 15 * 60_000, duel: 10 * 60_000, war: 10 * 60_000, raid: 10 * 60_000}
// A round already on screen can submit a stale result for its scout. Never
// send a returning player into a fight that can no longer win the hex.
function canReopen(t: TicketRow, at: number) {
  return at <= t.expiresAt && (t.kind !== 'war' || utcDate(t.issuedAt) === utcDate(at))
}
export const COUNTDOWN_MS = 3000
/** A lobby seat is freed when its player has not asked for the match this long. */
export const LOBBY_SEAT_MS = 30_000
/** A crew lobby whose rival crew never sat down closes. */
export const LOBBY_CREW_MS = 120_000
export const DUEL_OPEN_MS = DAY
export const DUEL_SYNC_MS = 15 * 60_000
export const REPORTS_PER_DAY = 20
/** Captures a realm remembers for its crew pages. */
export const CAPTURES = 12
const TRIES = 8, HEARTBEAT_MS = 10_000, MAX = Number.MAX_SAFE_INTEGER
const locales: readonly Locale[] = ['en', 'bs', 'hr', 'sr']
const levels: readonly Difficulty[] = ['easy', 'medium', 'hard']
const PLAYER = /^[a-zA-Z0-9_.:@-]{1,128}$/
const UNSAFE_TEXT = /[\u0000-\u001f\u007f]|[^\p{L}\p{M}\p{N}\p{Zs}.'’ʻ–—\-&,()/]/u
const alphabet = '23456789abcdefghjkmnpqrstuvwxyz'

type Player = {
  realm: string | null, siege: string | null, duels: string[], war: string | null
  /** Banners that were left on the UTC day this player last walked out of a realm. */
  left?: {day: string, banners: number, lit?: true}
  /** The hero and outfit this player chose to show. A claim: what others see is decided when they look. */
  look?: PublicLook
}
/** A realm document: the world, and the last captures with what their captors wore. No player is named in captures. */
type RealmData = {world: World, captures?: unknown}
type DuelSeat = {user: string, locale: Locale, ready: boolean, key: string | null, due: number | null, done: boolean, score: number | null, ms: number | null, progress: number}
type DuelData = {
  attempt?: string
  code: string, game: GameId, seed: number, difficulty: Difficulty, variant: string | null, sync: boolean, cutoff: number | null
  createdAt: number, expiresAt: number, startAt: number | null, seats: DuelSeat[], over: boolean
  /** To Scale rules stamped at creation. Absent: legacy, forever. */
  scaleRev?: string
  /** Gameplay edition stamped at creation. Absent: legacy, forever. */
  edition?: string
}
type SiegeData = {
  size: 1 | 5, status: 'lobby' | 'live' | 'done', queue: string, createdAt: number, startAt: number | null
  seats: (string | null)[], wants: boolean[], seen: number[], bots: number[], state: SiegeState
  realm?: string, crews?: [number, number], recorded?: boolean, flagWinner?: number, exclusive?: boolean
}

class Refusal extends Error {
  fault: Fault
  extra: Record<string, unknown>
  constructor(fault: Fault, extra: Record<string, unknown> = {}) { super(fault); this.fault = fault; this.extra = extra }
}
/** A batch the store declined for a reason other than a lost race. */
class Outcome extends Error {
  done: Commit
  constructor(done: Commit) { super(done); this.done = done }
}
class Late extends Error {
  ticket: TicketRow
  constructor(ticket: TicketRow) { super('late'); this.ticket = ticket }
}
class Tx {
  batch: Batch = {}
  put(kind: string, id: string, data: unknown, tag: string | null, base: Doc | null) {
    (this.batch.docs ??= []).push({kind, id, v: base?.v ?? 0, tag, data})
  }
  drop(d: Doc) { (this.batch.drop ??= []).push({kind: d.kind, id: d.id, v: d.v}) }
  feed(users: Iterable<string>, type: Feed['type'], at: number, data: Record<string, unknown>) {
    for (const user of new Set(users)) if (user) (this.batch.feed ??= []).push({user, type, at, data})
  }
  cast(topic: string, event: string, payload: unknown) { (this.batch.cast ??= []).push({topic, event, payload}) }
}

function refuse(fault: Fault, extra: Record<string, unknown> = {}): never { throw new Refusal(fault, extra) }
function bad(): never { throw new Refusal('bad_request') }
function str(v: unknown, max = 128): string { return typeof v === 'string' && v.length > 0 && v.length <= max ? v : bad() }
function int(v: unknown, min: number, max: number): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : bad()
}
function oneOf<T>(v: unknown, list: readonly T[]): T { return list.includes(v as T) ? v as T : bad() }
function aliasOf(v: unknown) { return v === undefined ? undefined : typeof v === 'string' && /^[a-zA-Z0-9_.:@-]{1,32}$/.test(v) ? v : bad() }
/** A refusal of the shared rules becomes an answer, with the rule's own words. */
function rule<T>(fn: () => T): T {
  try { return fn() } catch (e) {
    if (e instanceof Refusal) throw e
    throw new Refusal('rule', {reason: e instanceof Error ? e.message : 'Refused'})
  }
}
function dice() {
  const crypto = (globalThis as {crypto?: {getRandomValues?: (a: Uint32Array) => Uint32Array}}).crypto
  return crypto?.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 : Math.random()
}

/** Current streak of daily play. Two missed UTC days keep it, as in progress.ts. */
export function streak(days: readonly string[], today: string) {
  const list = [...new Set(days)].sort()
  if (!list.length || (Date.parse(today) - Date.parse(list.at(-1)!)) / DAY > 3) return 0
  let run = 1
  for (let i = 1; i < list.length; i++) run = (Date.parse(list[i]) - Date.parse(list[i - 1])) / DAY <= 3 ? run + 1 : 1
  return run
}
/** The world at the server clock. A finished season rolls into the next one. */
export function step(w: World, at: number): World {
  const t = Math.max(at, w.now)
  return t >= w.end ? nextSeason(w, t) : advance(w, t)
}
const room = (w: World) => w.now < w.end && w.crews.some(c => c.members.length < w.limit) ? 'open' : null
/** Leaving a realm cannot renew banners or reset the daily lantern. */
function rested(w: World, user: string, left: Player['left']): World {
  const me = w.players[user]
  if (!left || !me || left.day !== utcDate(w.now)) return w
  return {...w, players: {...w.players, [user]: {...me, banners: Math.min(me.banners, left.banners),
    ...(left.lit ? {litDay: fairDay(w)} : {})}}}
}
const others = (w: World, crews: readonly (number | null)[], except: string) =>
  crews.flatMap(c => c === null ? [] : w.crews[c]?.members ?? []).filter(u => u !== except)
/** The name one player reads for another in a realm: their own key for themselves, a per-realm alias for everybody else. */
export const namer = (w: World, user: string, as?: string) => (id: string) => id === user ? as ?? user : 'p' + seedFor(w.seed, id).toString(36)
/** The remembered captures of the running season, each checked again on its way out. */
function capturesOf(data: RealmData | undefined, w: World): Capture[] {
  const list: unknown[] = Array.isArray(data?.captures) ? data.captures : []
  return list.flatMap(item => {
    const c = item as {at?: unknown, hex?: unknown, crew?: unknown, look?: unknown} | null
    if (!c || typeof c.at !== 'number' || !Number.isSafeInteger(c.at) || c.at < w.start) return []
    if (typeof c.hex !== 'number' || !Number.isInteger(c.hex) || !w.tiles[c.hex]) return []
    if (typeof c.crew !== 'number' || !Number.isInteger(c.crew) || !w.crews[c.crew]) return []
    const look = readLook(c.look)
    return [{at: c.at, hex: c.hex, crew: c.crew, ...(look ? {look} : {})}]
  }).slice(-CAPTURES)
}
/** What one crew may know. Hidden hexes lose their game, strength and secrets, rival crews
 * their stores, other players their ids, and the seed is withheld, since it derives the map. */
export function mask(w: World, user: string, as?: string): {world: World, me: Me} {
  const p = w.players[user], crew = p.crew, mine = as ?? user
  const name = namer(w, user, as)
  const known = w.tiles.map(t => inspectHex(w, crew, t.id))
  const tiles = w.tiles.map((t, i) => known[i].game === null
    ? {...t, game: 'scale' as GameId, score: 0, decay: 0, feature: null, link: null}
    : known[i].visible ? t : {...t, feature: null, link: null})
  const crews = w.crews.map(c => c.id === crew ? {...c, members: c.members.map(name)}
    : {...c, members: c.members.map(name), gold: 0, fifths: 0, visible: [], relics: [], cleared: []})
  const players = Object.fromEntries(Object.entries(w.players).map(([id, v]) =>
    [name(id), id === user ? {crew: v.crew, banners: v.banners, scouts: v.scouts} : {crew: v.crew, banners: 0, scouts: 0}]))
  const world: World = {...w, seed: 0, tiles, crews, players,
    chat: w.chat.filter(m => m.crew === crew).map(m => ({...m, player: name(m.player)})),
    awards: w.awards.map(a => ({...a, members: a.members.map(name)})),
    events: w.events.map(e => known[e.id].game === null ? {...e, score: 0} : e)}
  delete world.lanterns
  return {world, me: {id: mine, crew, banners: p.banners, scouts: p.scouts}}
}

/** A dealt round that is not finished. A seat whose account is gone plays no more, and its round never counts. */
const playing = (s: DuelSeat) => !!s.user && !s.done && s.due !== null
const running = (d: DuelData) => d.seats.some(playing)
/** Over, with no round still being played. Only then is a result shown, and from then on it never changes. */
const decided = (d: DuelData) => d.over && !running(d)
function closeDuel(d: DuelData, at: number): DuelData {
  const late = (s: DuelSeat) => playing(s) && at > s.due!
  const now = d.seats.some(late) ? {...d, seats: d.seats.map(s => late(s) ? {...s, done: true, score: 0, ms: LIMIT_MS.duel} : s)} : d
  if (d.over) return now
  // The duel's own deadline is for getting a round started. It never cuts off a round that is still
  // inside its time, so nobody is shown a result that a rival who is still playing could change.
  const over = now.seats.length === 2 && now.seats.every(s => s.done) || at > d.expiresAt && !running(now)
  return over ? {...now, over} : now
}
function winner(d: DuelData): 0 | 1 | 'draw' | null {
  const [a, b] = d.seats
  if (!decided(d) || !a || !b || !a.done && !b.done) return null
  if (!a.done || !b.done) return a.done ? 0 : 1
  if (a.score !== b.score) return a.score! > b.score! ? 0 : 1
  return a.ms === b.ms ? 'draw' : a.ms! < b.ms! ? 0 : 1
}
function duelView(id: string, d: DuelData, user: string, looks?: Looks): Duel {
  const seat = d.seats.findIndex(s => s.user === user) as 0 | 1, rival = d.seats[1 - seat]
  // An open duel shows a finished score as the target. A synchronous one hides it until both are in.
  const open = d.over || !d.sync
  // A seat whose account is gone has no user, and so no look.
  const show = (s: DuelSeat, own: boolean): Seat => ({ready: s.ready, started: s.key !== null, done: s.done, progress: s.progress,
    score: s.done && (own || open) ? s.score : null, ms: s.done && (own || open) ? s.ms : null,
    ...(looks?.has(s.user) ? {look: looks.get(s.user)!} : {})})
  return {id, code: d.code, game: d.game, difficulty: d.difficulty, ...(d.variant ? {variant: d.variant} : {}), sync: d.sync,
    ...(d.scaleRev ? {scaleRev: d.scaleRev as Duel['scaleRev']} : {}),
    ...(d.edition ? {edition: d.edition as Duel['edition']} : {}),
    state: decided(d) ? 'done' : d.seats.length < 2 ? 'open' : d.sync && d.startAt === null ? 'ready' : 'live',
    startAt: d.startAt, expiresAt: d.expiresAt, seat, me: show(d.seats[seat], true), rival: rival ? show(rival, false) : null, winner: winner(d)}
}

const moved = (a: SiegeState, b: SiegeState) => a.ended !== b.ended || a.events.at(-1)?.id !== b.events.at(-1)?.id ||
  a.players.some((p, i) => p.seq !== b.players[i].seq)
/** Something a player can see changed: who sits, who agreed to bots, the phase, or the fight itself. */
const shows = (a: SiegeData, b: SiegeData) => a.status !== b.status ||
  JSON.stringify([a.seats, a.wants]) !== JSON.stringify([b.seats, b.wants]) || moved(a.state, b.state)
/** Worth storing: the above, the flag, or a waiting player's heartbeat. */
const differs = (a: SiegeData, b: SiegeData) => a !== b && (shows(a, b) || a.recorded !== b.recorded ||
  JSON.stringify(a.seen) !== JSON.stringify(b.seen))
function matchView(id: string, v: number, d: SiegeData, user: string, looks?: Looks): Match {
  const seat = d.seats.indexOf(user)
  return {id, size: d.size, v, status: d.status, startAt: d.startAt, seat, bots: d.bots, humans: d.seats.filter(Boolean).length,
    consent: d.wants.filter(Boolean).length, consented: seat >= 0 && d.wants[seat], state: {...d.state, seed: 0},
    outcome: d.status === 'done' ? siegeOutcome(d.state, seat) : null, ...(d.crews ? {crews: d.crews} : {}),
    ...(d.flagWinner !== undefined ? {flagWinner: d.flagWinner} : {}),
    // Once anybody at the table chose a look, every seated player has a face, chosen or not. An empty seat
    // and a bot have none. A table of players from before looks existed is sent exactly as it always was.
    ...(looks?.size ? {looks: d.seats.map((u, i) => u ? looks.get(u) ?? fallbackLook(i) : null)} : {})}
}

export type EngineOptions = {
  store: Store
  registry?: Registry
  now?: () => number
  /** Uniform in [0,1). The default uses the platform's secure source. */
  random?: () => number
  /** Size of new realms: small is 4 crews of 5, otherwise 6 crews of 12. */
  small?: boolean
  onError?: (error: unknown) => void
  /** How long a resolved look is remembered, in ms. The default suits a polled lobby. */
  lookTtl?: number
  /** When To Scale revisions apply (scaleRevision.ts). The host reads it with readScaleSchedule(env). Default: off. */
  scaleSchedule?: ScaleSchedule
  /** When Daily revisions apply (dailyRevision.ts). The host reads it with readDailySchedule(env). Default: off. */
  dailySchedule?: DailySchedule
  /** When gameplay editions apply to Daily, War and raids (playEdition.ts). The host reads it with readEditionSchedule(env). Default: off. */
  editionSchedule?: EditionSchedule
}

export function createEngine(o: EngineOptions) {
  const store = o.store, registry = o.registry ?? standard, now = o.now ?? Date.now, random = o.random ?? dice
  const schedule = o.scaleSchedule ? scaleSchedule(o.scaleSchedule) : OFF
  /** The stamp for a new ticket or duel, from the schedule and what the client declared it supports. */
  const stamp = (i: Omit<IssueInput, 'client'>, ask: any): {scaleRev?: string} => {
    const s = stampScale({...i, client: parseClientRevs(ask?.supports?.scale)}, schedule)
    if (s.ok) return s.scaleRev ? {scaleRev: s.scaleRev} : {}
    return s.reason === 'upgrade' ? refuse('upgrade', {need: 'scale:' + s.need}) : refuse('rule', {reason: 'The size ladder is not played against others'})
  }
  /** A stamped round or duel goes only to a client that declared support for its stamp. */
  const handOver = (stamped: {game: GameId, scaleRev?: string, dailyRev?: string, lassoBoard?: string, edition?: string}, ask: any) => {
    // A stamp this host no longer deals is never handed out, and never quietly replaced by legacy.
    if (stamped.edition !== undefined && !dealsEdition(registry[stamped.game], stamped.game, stamped.edition)) refuse('game', {reason: 'Edition unavailable'})
    if (!clientSupportsEdition(parseClientEditions(ask?.supports?.editions), stamped.edition)) refuse('upgrade', {need: 'edition:' + stamped.edition})
    if (stamped.lassoBoard !== undefined && (!isLassoBoard(stamped.lassoBoard) || ask?.supports?.lasso !== LASSO_RECEIPT)) {
      refuse('upgrade', {need: 'lasso:' + LASSO_RECEIPT})
    }
    if (!clientSupports(parseClientRevs(ask?.supports?.scale), stamped.scaleRev)) refuse('upgrade', {need: 'scale:' + stamped.scaleRev})
    if (!dailyClientSupports(parseClientDailyRevs(ask?.supports?.daily), stamped.dailyRev)) refuse('upgrade', {need: 'daily:' + stamped.dailyRev})
  }
  // Daily revisions. A revision is only ever issued, handed over or scored when this registry's entry declares it.
  const days = o.dailySchedule ? dailySchedule(o.dailySchedule) : NO_DAILY_REVS
  const dealsDaily = (game: GameId, rev: unknown) => knownDailyRev(rev) && dailyRevsOf(registry[game]).includes(rev)
  /** The schedule as this host can honour it, announced in hello. Other entries are refused on their days, never dealt legacy. */
  const offered: DailySchedule = Object.freeze(days.filter(e => dealsDaily(DAILY_REV_GAME[e.rev] as GameId, e.rev)))
  if (offered.length < days.length) o.onError?.(new Error('Daily revision scheduled that the registry cannot deal: ' +
    days.filter(e => !offered.includes(e)).map(e => e.rev + '@' + e.from + '/' + e.until).join(',')))
  /** The Daily stamp for a new board of this game and UTC day. Refuses before anything is written. */
  const stampDaily = (game: GameId, day: string, ask: any): {dailyRev?: string} => {
    const rev = dailyRevisionOn(days, game, day)
    if (!rev) return {}
    if (!dealsDaily(game, rev)) refuse('game', {reason: 'Daily revision unavailable'})
    if (!dailyClientSupports(parseClientDailyRevs(ask?.supports?.daily), rev)) refuse('upgrade', {need: 'daily:' + rev})
    return {dailyRev: rev}
  }
  // Gameplay editions. Casual kinds follow the registry and the client; ranked kinds only the configured schedule.
  const editionDays = o.editionSchedule ? editionSchedule(o.editionSchedule) : NO_EDITIONS
  if (overlapsNobodyDaily(editionDays, days)) throw new RangeError('edition schedule overlaps the Nobody Daily revision')
  const rankedEditions: EditionSchedule = Object.freeze(editionDays.filter(e =>
    dealsEdition(registry[EDITION_GAME[e.edition]], EDITION_GAME[e.edition], e.edition)))
  if (rankedEditions.length < editionDays.length) o.onError?.(new Error('Edition scheduled that the registry cannot deal: ' +
    editionDays.filter(e => !rankedEditions.includes(e)).map(e => e.edition + '@' + e.from + '/' + e.until).join(',')))
  /** Endless and duels: the edition for a client that can play it, legacy for one that cannot. Never a refusal. */
  const casualEdition = (game: GameId, variant: string | null, ask: any): {edition?: PlayEdition} => {
    const entry = registry[game], edition = offeredEdition(entry, game)
    if (!edition || variant !== null && !entry?.editionVariants?.test(variant)) return {}
    return clientSupportsEdition(parseClientEditions(ask?.supports?.editions), edition) ? {edition} : {}
  }
  /** Daily (by board day), War and raids (by day of issue): the scheduled edition, refused before anything is written. */
  const rankedEdition = (game: GameId, day: string, ask: any): {edition?: PlayEdition} => {
    const edition = editionOn(editionDays, game, day)
    if (!edition) return {}
    if (!dealsEdition(registry[game], game, edition)) refuse('game', {reason: 'Edition unavailable'})
    if (!clientSupportsEdition(parseClientEditions(ask?.supports?.editions), edition)) refuse('upgrade', {need: 'edition:' + edition})
    return {edition}
  }
  /** What the registry deals and replays a ticket from: its own stamps and, for a Daily, its board day. */
  const dealOf = (t: TicketRow) => ({...t, day: t.kind === 'daily' ? t.day : null, dailyRev: t.dailyRev ?? null, edition: t.edition ?? null})
  const id = (n: number) => Array.from({length: n}, () => alphabet[Math.floor(random() * alphabet.length)]).join('')
  const seed32 = () => Math.floor(random() * 4294967296) >>> 0

  async function atomically<T>(work: (tx: Tx) => Promise<T>, tries = TRIES): Promise<T> {
    for (let i = 0; i < tries; i++) {
      const tx = new Tx(), out = await work(tx)
      if (!Object.keys(tx.batch).length) return out
      const done = await store.commit(tx.batch)
      if (done === 'ok') return out
      if (done !== 'conflict') throw new Outcome(done)
    }
    return refuse('conflict')
  }
  async function playerOf(user: string) {
    const doc = await store.doc('player', user)
    return {doc, data: (doc?.data as Player | undefined) ?? {realm: null, siege: null, duels: [], war: null}}
  }

  // ---------------------------------------------------------------- looks
  // Views name nobody. A look reaches another player only through these three, already checked against the
  // shop's record at this moment, and only as {role, skin}.
  const looks = lookResolver(users => typeof store.looks === 'function' ? store.looks(users) : Promise.resolve({}),
    {now, ttl: o.lookTtl, onError: o.onError})
  const showDuel = async (did: string, d: DuelData, user: string) => duelView(did, d, user, await looks.of(d.seats.map(s => s.user)))
  const showMatch = async (mid: string, v: number, d: SiegeData, user: string) => matchView(mid, v, d, user, await looks.of(d.seats))
  /** A realm as one player may see it: the masked world, with the looks and the captures that go with it. */
  async function showRealm(rid: string, v: number, w: World, data: RealmData | undefined, user: string, as?: string): Promise<Realm> {
    const name = namer(w, user, as), worn: Record<string, PublicLook> = {}
    for (const [id, look] of await looks.of(Object.keys(w.players))) worn[name(id)] = look
    const captures = capturesOf(data, w)
    return {realm: rid, v, fair: fairView(w, user), ...mask(w, user, as), ...(Object.keys(worn).length ? {looks: worn} : {}), ...(captures.length ? {captures} : {})}
  }
  /** Remember the look this player wants to show. Only the two fields are kept. Whether a paid outfit is
   * really shown is decided each time somebody looks, from the shop's record, never from this request. */
  async function lookSet(user: string, ask: any) {
    const look = readLook(ask.look)
    if (!look || Object.keys(ask).some(k => k !== 'op' && k !== 'look')) return bad()
    await atomically(async tx => {
      const {doc, data: player} = await playerOf(user)
      if (player.look?.role === look.role && player.look.skin === look.skin) return
      tx.put('player', user, {...player, look}, null, doc)
    })
    looks.drop(user)
    return {look: (await looks.of([user])).get(user) ?? {role: look.role, skin: 0}}
  }

  // ---------------------------------------------------------------- rounds
  function variantOf(game: GameId, mode: Mode, v: unknown, ask: unknown): string | null {
    if (v === undefined || v === null) return null
    if (typeof v !== 'string' || (!registry[game]?.variants?.test(v) && !casualEdition(game, v, ask).edition)) bad()
    // A dive stamp the rules do not know is refused here, whatever a registry lists: never dealt under other rules.
    if (game === 'nobody' && v.startsWith('dive-') && !isDive(v)) bad()
    // Field vocabularies and the five-prompt dive are fresh Endless only: never a duel, Daily, War or raid.
    if (game === 'nobody' && (v.startsWith('field-') || v.startsWith('dive-')) && mode !== 'endless') bad()
    if (game === 'perfect' && v.startsWith('range-') && mode !== 'endless') bad()
    return v === 'calm' && mode !== 'endless' ? null : v     // untimed play is never ranked
  }
  function row(ask: any, user: string, kind: TicketRow['kind'], game: GameId, mode: Mode, seed: number, difficulty: Difficulty,
    locale: Locale, variant: string | null, at: number, more: Partial<TicketRow> = {}): TicketRow {
    const ticket: TicketRow = {key: id(26), user, kind, game, mode, seed, difficulty, locale, variant, day: utcDate(at), issuedAt: at,
      expiresAt: at + LIMIT_MS[kind], cutoffMs: registry[game]?.snapshot ? Date.parse(utcDate(at)) : null, ref: null, meta: null,
      settledAt: null, score: null, elapsedMs: null, result: null, ...more}
    if (game === 'lasso' && ask?.supports?.lasso === LASSO_RECEIPT) {
      const entry = registry[game]
      if (!entry) return refuse('game')
      ticket.lassoBoard = lassoBoard(deal(entry, dealOf(ticket)))
    }
    return ticket
  }
  /** Frozen counts of earlier accepted answers, the same for everyone dealt with this cutoff. An edition counts only
   * its own answers, stored under its prefix and checked against its own roster; legacy never sees them. */
  async function snapshotFor(locale: Locale, cutoffMs: number, edition?: string, variant?: string | null): Promise<NobodySnapshot> {
    const raw = await store.counts(locale, cutoffMs), day = utcDate(cutoffMs)
    const prefix = edition === undefined ? undefined : COUNT_PREFIX[edition as PlayEdition]
    if (edition !== undefined && (!prefix || !dealsEdition(registry.nobody, 'nobody', edition) || !registry.nobody?.editionRoster))
      throw new RangeError('unknown_edition')
    const counts: Record<string, Record<string, number>> = {}
    for (const [key, tally] of Object.entries(raw)) {
      let roster: Set<string>, prompt = key
      const own = Object.values(COUNT_PREFIX).some(p => key.startsWith(p!))
      if (prefix ? !key.startsWith(prefix) : own) continue
      if (prefix) prompt = key.slice(prefix.length)
      try { roster = new Set((prefix ? registry.nobody!.editionRoster!(prompt,variant) : reviewedRoster(prompt, locale, day)).map(a => a.qid)) } catch { continue }
      const kept = Object.entries(tally).filter(([qid, n]) => roster.has(qid) && Number.isSafeInteger(n) && n > 0)
      if (kept.length) counts[prompt] = Object.fromEntries(kept)
    }
    return {locale, cutoffMs, counts}
  }
  async function ticketFor(t: TicketRow): Promise<Ticket> {
    const entry = registry[t.game]
    let snapshot: NobodySnapshot | undefined
    if (entry?.snapshot && t.cutoffMs !== null) snapshot = (deal(entry, dealOf(t), await snapshotFor(t.locale, t.cutoffMs, t.edition, t.variant)) as NobodyRound).snapshot
    return {key: t.key, kind: t.kind, id: t.game, mode: t.mode, seed: t.seed, difficulty: t.difficulty, locale: t.locale,
      ...(t.variant ? {variant: t.variant} : {}), ...(typeof t.meta?.target === 'number' ? {target: t.meta.target} : {}),
      ...(typeof t.meta?.hex === 'number' ? {hex: t.meta.hex} : {}), ...(t.kind === 'duel' && t.ref ? {duel: t.ref} : {}),
      ...(t.kind === 'daily' ? {day: t.day} : {}), issuedAt: t.issuedAt, expiresAt: t.expiresAt, ...(snapshot ? {snapshot} : {}),
      ...(t.lassoBoard !== undefined ? {lassoBoard: t.lassoBoard} : {}),
      ...(t.scaleRev ? {scaleRev: t.scaleRev as Ticket['scaleRev']} : {}),
      ...(t.dailyRev !== undefined ? {dailyRev: t.dailyRev as Ticket['dailyRev']} : {}),
      ...(t.edition !== undefined ? {edition: t.edition as Ticket['edition']} : {})}
  }
  async function start(user: string, ask: any) {
    const game = oneOf(ask.game, ids), mode = oneOf(ask.mode, ['daily', 'endless'] as const), locale = oneOf(ask.locale, locales)
    if (!registry[game]) refuse('game')
    const at = now()
    if (mode === 'endless') {
      const level = ask.difficulty === undefined ? 'easy' : oneOf(ask.difficulty, levels)
      const variant = variantOf(game, mode, ask.variant, ask)
      const edition = casualEdition(game, variant, ask)
      const revision = stamp({game, kind: 'endless', issuedAt: at, variant}, ask)
      const space = (edition.edition || revision.scaleRev !== undefined) && registry[game]?.spaceEndless
      const seed = seed32()
      const t = row(ask, user, 'endless', game, mode, space ? space(seed, level, locale, ask.recent, variant) : seed, level, locale, variant, at,
        {...revision, ...edition})
      if (await store.commit({issue: [t]}) !== 'ok') refuse('conflict')
      return {ticket: await ticketFor(t)}
    }
    // One daily per game and UTC day. It locks when it is dealt: asking again returns the same
    // running ticket, and an unfinished one is spent when its time is up.
    const day = utcDate(at)
    for (let i = 0; i < 2; i++) {
      const dealt = (await store.dailies(user, day)).find(t => t.game === game)
      if (dealt && (dealt.settledAt !== null || at > dealt.expiresAt)) return refuse('daily_used')
      if (dealt) {
        if (dealt.dailyRev !== undefined && !dealsDaily(game, dealt.dailyRev)) refuse('game', {reason: 'Daily revision unavailable'})
        handOver(dealt, ask)
        return {ticket: await ticketFor(dealt)}
      }
      const t = row(ask, user, 'daily', game, mode, dailySeed(game, day), 'medium', locale, null, at,
        {...stamp({game, kind: 'daily', day, issuedAt: at}, ask), ...stampDaily(game, day, ask), ...rankedEdition(game, day, ask)})
      const done = await store.commit({issue: [t]})
      if (done === 'ok') return {ticket: await ticketFor(t)}
      if (done !== 'daily_used') refuse('conflict')
    }
    return refuse('daily_used')
  }
  async function daily(user: string) {
    const at = now(), day = utcDate(at), dealt = await store.dailies(user, day), games: Partial<Record<GameId, DailyGame>> = {}
    for (const game of ids) {
      if (!registry[game]) continue
      const t = dealt.find(x => x.game === game)
      games[game] = !t ? {state: 'open'} : t.settledAt !== null ? {state: 'done', score: t.score ?? 0}
        : at > t.expiresAt ? {state: 'done'} : {state: 'started'}
    }
    return {day, resetAt: Date.parse(day) + DAY, streak: streak(await store.dailyDays(user, 400), day), games}
  }
  async function realmView(user: string, rid: string, as?: string): Promise<Realm | null> {
    const rdoc = await store.doc('realm', rid)
    const w = rdoc && step(rdoc.data.world as World, now())
    return rdoc && w && w.players[user] ? showRealm(rdoc.id, rdoc.v, w, rdoc.data, user, as) : null
  }
  /** The stored result of a settled key. Nothing is played or paid twice. */
  async function again(t: TicketRow, user: string, as?: string): Promise<Finish> {
    const kept = (t.result ?? {}) as Record<string, any>
    if (kept.expired) refuse('expired')
    const out: Finish = {score: t.score ?? 0, elapsedMs: t.elapsedMs ?? 0, repeat: true}
    if (kept.daily) out.daily = kept.daily
    const realm = (kept.war || kept.raid) && t.ref ? await realmView(user, t.ref, as) : null
    if (realm && kept.war) out.war = {...realm, ...kept.war}
    if (realm && kept.raid) out.raid = {...realm, ...kept.raid}
    const ddoc = t.kind === 'duel' && t.ref ? await store.doc('duel', t.ref) : null
    if (ddoc) out.duel = await showDuel(ddoc.id, closeDuel(ddoc.data, now()), user)
    return out
  }
  /** A war round that ran out of time is a lost attack: the banner is spent, as for any legal attempt. */
  async function burn(t: TicketRow) {
    try {
      await atomically(async tx => {
        const fresh = await store.ticket(t.key)
        if (!fresh || fresh.settledAt !== null) return
        const at = now(), {doc: pdoc, data: player} = await playerOf(t.user)
        const rdoc = t.kind === 'war' && t.ref ? await store.doc('realm', t.ref) : null
        if (rdoc) {
          try {
            const w = settleAttack(step(rdoc.data.world as World, at), t.meta.issued, 0, Math.max(at, rdoc.data.world.now))
            tx.put('realm', rdoc.id, {...rdoc.data, world: w}, room(w), rdoc)
          } catch { /* the hex changed hands or the day turned: nothing is owed */ }
        }
        if (player.war === t.key) tx.put('player', t.user, {...player, war: null}, null, pdoc)
        tx.batch.settle = {key: t.key, at, score: 0, elapsedMs: at - t.issuedAt, result: {expired: true}}
      })
    } catch (e) { if (!(e instanceof Outcome)) throw e }
  }
  async function finish(user: string, ask: any): Promise<Finish> {
    const key = str(ask.key, 64), moves = ask.moves, as = aliasOf(ask.as)
    try {
      return await atomically(async tx => {
        const t = await store.ticket(key)
        if (!t || t.user !== user) return refuse('ticket')
        if (t.settledAt !== null) return again(t, user, as)
        const at = now(), entry = registry[t.game]
        if (!entry) return refuse('game')
        if (at > t.expiresAt) throw new Late(t)
        // Time is the server's: from the instant the round was dealt to the receipt of these moves.
        const elapsedMs = at - t.issuedAt
        // An edition stamp this registry does not deal throws before any rule reads the moves: a 500, logged, never scored.
        if (t.edition !== undefined && !dealsEdition(entry, t.game, t.edition)) throw new RangeError('unknown_edition')
        if (elapsedMs < 0 || elapsedMs < floorOf(entry, dealOf(t), moves)) refuse('too_fast')
        const snapshot = entry.snapshot && t.cutoffMs !== null ? await snapshotFor(t.locale, t.cutoffMs, t.edition, t.variant) : undefined
        // The ticket's own stamped rules, forever. A stamp this build does not know throws here: a 500, logged, never scored.
        // The same for a Daily stamp: a stamp this registry does not declare throws, never scored under other rules.
        if (t.dailyRev !== undefined && !dealsDaily(t.game, t.dailyRev)) throw new RangeError('unknown_revision')
        const issued = dealOf(t), plugin = pluginOf(entry, issued)
        const input = {round: deal(entry, issued, snapshot), moves, elapsedMs}
        // An incompatible deal can make a perfect pull look like a legal miss.
        // Return a retriable fault before writing a settlement or consuming a move.
        if (t.game === 'lasso' && !matchesLassoBoard(input.round, t.lassoBoard, moves?.board)) {
          return refuse('upgrade', {need: 'lasso:' + LASSO_RECEIPT})
        }
        let score = -1
        try { if (plugin.validate(input)) score = plugin.score(input) } catch { /* malformed moves are invalid moves */ }
        if (score === -1) refuse('invalid_moves')
        if (!Number.isInteger(score) || score < 0 || score > 100) refuse('server')
        const out: Finish = {score, elapsedMs}, kept: Record<string, unknown> = {}
        const said = answersOf(entry, issued, input.round, moves), prefix = t.edition === undefined ? '' : COUNT_PREFIX[t.edition as PlayEdition] ?? ''
        if (said.length) tx.batch.answers = said.map(a => ({user, locale: t.locale, prompt: prefix + a.prompt, qid: a.qid, at}))
        const {doc: pdoc, data: player} = await playerOf(user)
        let next = player.war === key ? {...player, war: null} : player     // only this round is closed, not a newer one
        const rdoc = player.realm ? await store.doc('realm', player.realm) : null
        let w = rdoc ? step(rdoc.data.world as World, at) : null
        if (rdoc && w && w.players[user]) {
          let captures: Capture[] | undefined
          const crew = w.players[user].crew, hex = t.meta?.hex as number
          w = finishRound(w, user, w.now)     // one scout per verified round, War included
          if (t.kind === 'war' && t.ref === rdoc.id) {
            const owner = w.tiles[hex].owner, defense = inspectHex(w, crew, hex).score
            let stale = false
            try { w = settleAttack(w, t.meta.issued, score, w.now) } catch { stale = true }
            const captured = !stale && owner !== crew && w.tiles[hex].owner === crew
            if (captured) tx.feed(others(w, [crew, owner], user), 'war', at, {realm: rdoc.id, kind: 'flip', hex, from: owner, to: crew})
            // The crew page shows who took what by their outfit alone: the look is kept, the player is not.
            if (captured) {
              const worn = (await looks.of([user])).get(user)
              captures = [...capturesOf(rdoc.data, w), {at, hex, crew, ...(worn ? {look: worn} : {})}].slice(-CAPTURES)
            }
            kept.war = {hex, captured, defense, stale}
          }
          if (t.kind === 'raid' && t.ref === rdoc.id) {
            const before = w.crews[crew].cleared.includes(hex)
            try { w = raid(w, user, hex, score, w.now) } catch { /* another member cleared it first */ }
            kept.raid = {hex, cleared: !before && w.crews[crew].cleared.includes(hex)}
          }
          const data: RealmData = {...rdoc.data, world: w, ...(captures ? {captures} : {})}
          tx.put('realm', rdoc.id, data, room(w), rdoc)
          const realm = await showRealm(rdoc.id, rdoc.v + 1, w, data, user, as)
          if (kept.war) out.war = {...realm, ...kept.war as {hex: number, captured: boolean, defense: number | null, stale: boolean}}
          if (kept.raid) out.raid = {...realm, ...kept.raid as {hex: number, cleared: boolean}}
        }
        const ddoc = t.kind === 'duel' && t.ref ? await store.doc('duel', t.ref) : null
        if (ddoc) {
          const d = ddoc.data as DuelData
          if (d.seats.some(s => s.user === user && !s.done)) {
            const played = closeDuel({...d, seats: d.seats.map(s => s.user === user ? {...s, done: true, score, ms: elapsedMs} : s)}, at)
            tx.put('duel', ddoc.id, played, ddoc.tag, ddoc)
            tx.feed(played.seats.filter(s => s.user !== user).map(s => s.user), 'duel', at, {duel: ddoc.id, kind: played.over ? 'done' : 'played'})
            out.duel = await showDuel(ddoc.id, played, user)
            if (played.over) next = {...next, duels: next.duels.filter(x => x !== ddoc.id)}
          }
        }
        if (t.kind === 'daily') kept.daily = out.daily = {day: t.day, streak: streak([...await store.dailyDays(user, 400), t.day], t.day)}
        if (next !== player) tx.put('player', user, next, null, pdoc)
        tx.batch.settle = {key, at, score, elapsedMs, result: kept}
        return out
      })
    } catch (e) {
      if (e instanceof Late) {
        // Only a war round has something to pay when it runs out. Any other late round simply does not count.
        if (e.ticket.kind === 'war' || e.ticket.kind === 'raid') await burn(e.ticket)
        return refuse('expired')
      }
      const t = e instanceof Outcome && e.done === 'settled' ? await store.ticket(key) : null
      if (t) return again(t, user, as)
      throw e
    }
  }

  // ---------------------------------------------------------------- reports
  /** The edition's matcher, when this host deals it. */
  const discovery = () => dealsEdition(registry.nobody, 'nobody', 'discovery-1') && registry.nobody?.editionMatch && registry.nobody.editionRoster
    ? {match: registry.nobody.editionMatch, roster: registry.nobody.editionRoster} : null
  function shown(r: ReportRow, today: string): Report {
    const ref = readDiscoveryReport(r.prompt)
    if (!ref) return {id: r.id, prompt: r.prompt, locale: r.locale, text: r.text, day: r.day,
      status: matchNobody(r.prompt, r.text, r.locale, today) ? 'accepted' : 'pending'}
    const {prompt, variant} = ref, d = discovery()
    let hit = false
    try {
      if (variant === undefined || registry.nobody?.editionVariants?.test(variant))
        hit = !!d?.match(prompt, r.text, r.locale, variant)
    } catch { /* an edition prompt this host no longer knows stays pending */ }
    return {id: r.id, ...ref, locale: r.locale, text: r.text, day: r.day, status: hit ? 'accepted' : 'pending', edition: 'discovery-1'}
  }
  /** "My answer should count." Collected for the editors, who rule on a finished day the next day. */
  async function report(user: string, ask: any) {
    const base = str(ask.prompt, 64), locale = oneOf(ask.locale, locales), at = now(), day = utcDate(at)
    const text = typeof ask.text === 'string' ? ask.text.trim() : bad()
    const edition = ask.edition === undefined ? undefined : ask.edition === 'discovery-1' ? 'discovery-1' : bad()
    const d = edition ? discovery() : null
    if (edition && !d) refuse('game', {reason: 'Edition unavailable'})
    const variant = ask.variant === undefined ? undefined : str(ask.variant, 32)
    if (variant !== undefined && (!d || !registry.nobody?.editionVariants?.test(variant))) bad()
    if (variant?.startsWith('dive-') && !isDive(variant)) bad()
    if (base.includes('.')) bad()
    try { d ? d.roster(base, variant) : reviewedRoster(base, locale, day) } catch { bad() }
    const folded = foldNobody(text)
    if (!folded || text.length > MAX_ANSWER || UNSAFE_TEXT.test(text)) bad()
    if (d ? d.match(base, text, locale, variant) : matchNobody(base, text, locale, day)) refuse('rule', {reason: 'Already accepted'})
    // Edition reports are kept under the edition's prompt key, so a legacy prompt of the same name never shares them.
    const prompt = d ? discoveryReportKey(base, variant) : base
    const mine = await store.reports(user)
    const matches = (r: ReportRow) => r.prompt === prompt && r.locale === locale && r.folded === folded
    const same = mine.find(matches)
    if (same) return {report: shown(same, day)}
    if (mine.filter(r => r.day === day).length >= REPORTS_PER_DAY) refuse('limit')
    const r: ReportRow = {id: id(16), user, prompt, locale, text, folded, day, at}
    const done = await store.commit({report: r})
    if (done === 'duplicate') {
      const saved = (await store.reports(user)).find(matches)
      if (saved) return {report: shown(saved, day)}
    }
    if (done !== 'ok') refuse('conflict')
    return {report: shown(r, day)}
  }

  // ---------------------------------------------------------------- war
  async function inRealm(user: string, as: string | undefined, change: (w: World, tx: Tx, rid: string, at: number) => World,
                         refreshOffer = false): Promise<Realm> {
    return atomically(async tx => {
      const at = now(), {data: player} = await playerOf(user)
      const rdoc = player.realm ? await store.doc('realm', player.realm) : null
      if (!rdoc) return refuse('no_realm')
      const w = step(rdoc.data.world as World, at)
      if (!w.players[user]) return refuse('no_realm')
      let next: World
      try {
        next = rule(() => change(w, tx, rdoc.id, at))
        if (next === w) return showRealm(rdoc.id, rdoc.v, w, rdoc.data, user, as)
      } catch (error) {
        if (!refreshOffer || !(error instanceof Refusal) || error.fault !== 'rule') throw error
        // Return the caller's view of the version that rejected the offer.
        // No debit, feed post or second write goes through this branch.
        const current = await showRealm(rdoc.id, rdoc.v, w, rdoc.data, user, as)
        return refuse('rule', {...error.extra, current})
      }
      tx.put('realm', rdoc.id, {...rdoc.data, world: next}, room(next), rdoc)
      return showRealm(rdoc.id, rdoc.v + 1, next, rdoc.data, user, as)
    })
  }
  function pick(w: World, want: number | null) {
    const free = w.crews.filter(c => c.members.length < w.limit)
    if (want !== null && free.some(c => c.id === want)) return want
    return free.sort((a, b) => a.members.length - b.members.length || a.id - b.id)[0]?.id ?? null
  }
  async function join(user: string, ask: any): Promise<Realm> {
    const want = ask.crew === undefined ? null : int(ask.crew, 0, 5), as = aliasOf(ask.as)
    return atomically(async tx => {
      const at = now(), {doc: pdoc, data: player} = await playerOf(user)
      const here = player.realm ? await realmView(user, player.realm, as) : null
      if (here) return here
      for (const rdoc of await store.tagged('realm', 'open', 4)) {
        const w = step(rdoc.data.world as World, at), crew = w.players[user]?.crew ?? pick(w, want)
        if (crew === null) continue
        const next = w.players[user] ? w : rested(rule(() => joinCrew(w, user, crew, w.now)), user, player.left)
        if (next !== w) tx.feed(others(next, [crew], user), 'war', at, {realm: rdoc.id, kind: 'join', crew})
        tx.put('realm', rdoc.id, {...rdoc.data, world: next}, room(next), rdoc)
        tx.put('player', user, {...player, realm: rdoc.id}, null, pdoc)
        return showRealm(rdoc.id, rdoc.v + 1, next, rdoc.data, user, as)
      }
      const fresh = createWorld(seed32(), o.small ?? true, at), rid = id(12)
      const next = rested(rule(() => joinCrew(fresh, user, pick(fresh, want) ?? 0, at)), user, player.left)
      tx.put('realm', rid, {world: next}, room(next), null)
      tx.put('player', user, {...player, realm: rid}, null, pdoc)
      return showRealm(rid, 1, next, undefined, user, as)
    })
  }
  async function state(user: string, ask: any) {
    const as = aliasOf(ask.as), {data: player} = await playerOf(user)
    const rdoc = player.realm ? await store.doc('realm', player.realm) : null
    if (!rdoc) return refuse('no_realm')
    // Income changes every UTC hour without a write. Older clients may
    // still check only the version or the day of their snapshot.
    const at = now()
    if (ask.v !== undefined && int(ask.v, 0, MAX) === rdoc.v &&
        (ask.day === undefined || ask.day === utcDate(at)) &&
        (ask.hour === undefined || int(ask.hour, 0, MAX) === Math.floor(at/HOUR))) {
      return {realm: rdoc.id, v: rdoc.v, same: true as const}
    }
    const w = step(rdoc.data.world as World, at)
    return w.players[user] ? showRealm(rdoc.id, rdoc.v, w, rdoc.data, user, as) : refuse('no_realm')
  }
  /** Deal the round for an attack or a ruin. One war round is open at a time. */
  async function attack(user: string, ask: any, kind: 'war' | 'raid') {
    const hex = int(ask.hex, 0, 9999), locale = ask.locale === undefined ? 'en' : oneOf(ask.locale, locales)
    for (let i = 0; i < 2; i++) {
      try {
        return await atomically(async tx => {
          const at = now(), {doc: pdoc, data: player} = await playerOf(user)
          const rdoc = player.realm ? await store.doc('realm', player.realm) : null
          if (!rdoc) return refuse('no_realm')
          const open = player.war ? await store.ticket(player.war) : null
          if (open && open.settledAt === null) {
            if (!canReopen(open, at)) throw new Late(open)
            if (open.kind !== kind || open.meta.hex !== hex) return refuse('busy')
            handOver(open, ask)
            return {ticket: await ticketFor(open)}
          }
          const w = step(rdoc.data.world as World, at)
          if (!w.players[user]) return refuse('no_realm')
          let t: TicketRow
          if (kind === 'war') {
            const issued = rule(() => attackTicket(w, user, hex, w.now))
            const target = inspectHex(w, w.players[user].crew, hex).score
            t = row(ask, user, kind, issued.game, 'war', issued.seed, issued.difficulty, locale, null, at,
              {ref: rdoc.id, meta: {hex, issued, target}, ...stamp({game: issued.game, kind, issuedAt: at}, ask), ...rankedEdition(issued.game, utcDate(at), ask)})
          } else {
            rule(() => raid(w, user, hex, 0, w.now))      // refuses unless this is a scouted, standing ruin
            t = row(ask, user, kind, w.tiles[hex].game, 'war', seed32(), 'hard', locale, null, at,
              {ref: rdoc.id, meta: {hex, target: BOSS}, ...stamp({game: w.tiles[hex].game, kind, issuedAt: at}, ask), ...rankedEdition(w.tiles[hex].game, utcDate(at), ask)})
          }
          if (!registry[t.game]) return refuse('game')
          tx.batch.issue = [t]
          tx.put('player', user, {...player, war: t.key}, null, pdoc)
          return {ticket: await ticketFor(t)}
        })
      } catch (e) {
        if (!(e instanceof Late)) throw e
        await burn(e.ticket)
      }
    }
    return refuse('conflict')
  }
  async function leave(user: string) {
    for (let i = 0; i < 3; i++) {
      try {
        return await atomically(async tx => {
          const {doc: pdoc, data: player} = await playerOf(user)
          // Walking away from a dealt attack loses it, like letting it run out. One dealt at this very
          // moment changes the player, so this batch is refused and the round is found the next time round.
          const open = player.war ? await store.ticket(player.war) : null
          if (open && open.settledAt === null) throw new Late(open)
          const rdoc = player.realm ? await store.doc('realm', player.realm) : null
          let left = player.left
          if (rdoc) {
            const w = step(rdoc.data.world as World, now()), me = w.players[user]
            if (me) left = {day: utcDate(w.now), banners: me.banners, ...(me.litDay === fairDay(w) ? {lit: true as const} : {})}
            const gone = withoutPlayer(w, user)
            tx.put('realm', rdoc.id, {...rdoc.data, world: gone}, room(gone), rdoc)
          }
          if (player.realm || player.war) tx.put('player', user, {...player, realm: null, war: null, ...(left ? {left} : {})}, null, pdoc)
          return {}
        })
      } catch (e) {
        if (!(e instanceof Late)) throw e
        await burn(e.ticket)
      }
    }
    return refuse('conflict')
  }

  // ---------------------------------------------------------------- duels
  const seatFor = (user: string, locale: Locale): DuelSeat =>
    ({user, locale, ready: false, key: null, due: null, done: false, score: null, ms: null, progress: 0})
  async function duelOf(user: string, ask: any) {
    const ddoc = await store.doc('duel', str(ask.duel, 32))
    if (!ddoc || !(ddoc.data as DuelData).seats.some(s => s.user === user)) return refuse('duel')
    return {ddoc, d: closeDuel(ddoc.data as DuelData, now())}
  }
  async function duelCreate(user: string, ask: any) {
    const game = oneOf(ask.game, ids), locale = oneOf(ask.locale, locales), sync = ask.sync === true
    const attempt = ask.attempt === undefined ? undefined : str(ask.attempt, 64)
    if (attempt && !/^[a-zA-Z0-9_-]{12,64}$/.test(attempt)) return bad()
    if (!registry[game]) refuse('game')
    const level = ask.difficulty === undefined ? 'medium' : oneOf(ask.difficulty, levels), variant = variantOf(game, 'duel', ask.variant, ask)
    return atomically(async tx => {
      const at = now(), {doc: pdoc, data: player} = await playerOf(user), live: string[] = []
      for (const did of player.duels) {
        const doc = await store.doc('duel', did)
        if (doc && attempt && doc.data.attempt === attempt && doc.data.seats[0]?.user === user) {
          const old = closeDuel(doc.data, at)
          if (old.game !== game || old.sync !== sync || old.difficulty !== level || old.variant !== variant ||
              old.seats[0].locale !== locale) return bad()
          handOver(old, ask)
          return {duel: await showDuel(did, old, user)}
        }
        if (doc && !decided(closeDuel(doc.data, at))) live.push(did)
      }
      if (live.length >= 8) return refuse('limit')
      let code = id(6).toUpperCase()
      while ((await store.tagged('duel', 'code:' + code, 1)).length) code = id(6).toUpperCase()
      const d: DuelData = {code, game, seed: seed32(), difficulty: level, variant, sync,
        ...(attempt ? {attempt} : {}),
        cutoff: registry[game]?.snapshot ? Date.parse(utcDate(at)) : null, createdAt: at,
        // Stamped once, here. Seats joining or starting later keep it whatever the schedule says by then.
        ...stamp({game, kind: 'duel', issuedAt: at, createdAt: at, variant}, ask), ...casualEdition(game, variant, ask),
        expiresAt: at + (sync ? DUEL_SYNC_MS : DUEL_OPEN_MS), startAt: null, seats: [seatFor(user, locale)], over: false}
      const did = id(12)
      tx.put('duel', did, d, 'code:' + code, null)
      tx.put('player', user, {...player, duels: [...live, did]}, null, pdoc)
      return {duel: await showDuel(did, d, user)}
    })
  }
  async function duelJoin(user: string, ask: any) {
    const code = str(ask.code, 12).toUpperCase()
    return atomically(async tx => {
      const at = now(), [ddoc] = await store.tagged('duel', 'code:' + code, 1)
      if (!ddoc) return refuse('duel')
      const d = closeDuel(ddoc.data as DuelData, at)
      if (d.seats.some(s => s.user === user)) return {duel: await showDuel(ddoc.id, d, user)}
      if (d.over || d.seats.length > 1 || at > d.expiresAt) return refuse('duel')
      handOver(d, ask)
      const {doc: pdoc, data: player} = await playerOf(user)
      const joined = {...d, seats: [...d.seats, seatFor(user, d.seats[0].locale)]}
      tx.put('duel', ddoc.id, joined, ddoc.tag, ddoc)
      tx.put('player', user, {...player, duels: [...player.duels.slice(-7), ddoc.id]}, null, pdoc)
      tx.feed([d.seats[0].user], 'duel', at, {duel: ddoc.id, kind: 'joined'})
      return {duel: await showDuel(ddoc.id, joined, user)}
    })
  }
  /** Both ready: the server names the instant from which both rounds are timed. */
  async function duelReady(user: string, ask: any) {
    return atomically(async tx => {
      const {ddoc, d} = await duelOf(user, ask), at = now()
      if (!d.sync || d.over) return refuse('duel')
      // A second tap, or a request sent again after a lost reply, changes nothing and tells nobody.
      if (d.seats.some(s => s.user === user && s.ready)) return {duel: await showDuel(ddoc.id, d, user)}
      handOver(d, ask)
      let seats = d.seats.map(s => s.user === user ? {...s, ready: true} : s), startAt = d.startAt
      if (startAt === null && seats.length === 2 && seats.every(s => s.ready)) {
        startAt = at + COUNTDOWN_MS
        seats = seats.map(s => ({...s, due: startAt! + LIMIT_MS.duel}))
        tx.feed(seats.map(s => s.user), 'duel', at, {duel: ddoc.id, kind: 'start', startAt})
      } else tx.feed(seats.filter(s => s.user !== user).map(s => s.user), 'duel', at, {duel: ddoc.id, kind: 'ready'})
      const next = {...d, seats, startAt}
      tx.put('duel', ddoc.id, next, ddoc.tag, ddoc)
      return {duel: await showDuel(ddoc.id, next, user)}
    })
  }
  async function duelStart(user: string, ask: any) {
    return atomically(async tx => {
      const {ddoc, d} = await duelOf(user, ask), at = now(), seat = d.seats.find(s => s.user === user)!
      const dealt = seat.key ? await store.ticket(seat.key) : null
      if (dealt) { handOver(dealt, ask); return {duel: await showDuel(ddoc.id, d, user), ticket: await ticketFor(dealt)} }
      // No round is dealt once the duel is over, this seat let its round run out, or the time to get going has passed.
      if (d.over || seat.done || at > d.expiresAt && seat.due === null) return refuse('duel')
      if (d.sync && (d.startAt === null || at < d.startAt)) return refuse('wait', d.startAt === null ? {} : {startAt: d.startAt})
      handOver(d, ask)
      const locale = ask.locale === undefined ? seat.locale : oneOf(ask.locale, locales), rival = d.seats.find(s => s.user !== user)
      const t = row(ask, user, 'duel', d.game, 'duel', d.seed, d.difficulty, locale, d.variant, d.sync ? d.startAt! : at,
        {ref: ddoc.id, cutoffMs: d.cutoff, meta: !d.sync && rival?.done ? {target: rival.score} : null, ...(d.scaleRev ? {scaleRev: d.scaleRev} : {}),
          ...(d.edition ? {edition: d.edition} : {})})
      const next = {...d, seats: d.seats.map(s => s.user === user ? {...s, locale, key: t.key, due: t.expiresAt} : s)}
      tx.batch.issue = [t]
      tx.put('duel', ddoc.id, next, ddoc.tag, ddoc)
      return {duel: await showDuel(ddoc.id, next, user), ticket: await ticketFor(t)}
    })
  }
  async function duelProgress(user: string, ask: any) {
    const count = int(ask.count, 0, 9999)
    return atomically(async tx => {
      const {ddoc, d} = await duelOf(user, ask), at = now(), seat = d.seats.find(s => s.user === user)!
      if (d.over || seat.done || seat.progress === count) return {}
      tx.put('duel', ddoc.id, {...d, seats: d.seats.map(s => s === seat ? {...s, progress: count} : s)}, ddoc.tag, ddoc)
      for (const s of d.seats) if (s !== seat && s.user) tx.cast('user:' + s.user, 'duel', {id: 0, at, type: 'duel', data: {duel: ddoc.id, kind: 'progress', count}})
      return {}
    })
  }
  async function duelState(user: string, ask: any) {
    const {ddoc, d} = await duelOf(user, ask)
    if (d !== ddoc.data) await store.commit({docs: [{...ddoc, data: d}]})     // record a forfeit or the end; a lost race is fine
    return {duel: await showDuel(ddoc.id, d, user)}
  }

  // ---------------------------------------------------------------- Siege
  /** The match at the server clock: free silent lobby seats, start, play the bots, end. */
  function tick(d: SiegeData, at: number): SiegeData {
    if (d.status === 'lobby') {
      if (d.crews && utcDate(d.createdAt) !== utcDate(at)) return {...d, status: 'done'}
      const silent = d.seats.map((u, i) => !!u && at - d.seen[i] > LOBBY_SEAT_MS)
      const s = silent.some(Boolean) ? {...d, seats: d.seats.map((u, i) => silent[i] ? null : u), wants: d.wants.map((w, i) => !silent[i] && w)} : d
      const humans = s.seats.flatMap((u, i) => u ? [i] : [])
      const both = [0, 1].every(side => humans.some(i => Math.floor(i / s.size) === side))
      if (!humans.length || s.crews && !both && at - s.createdAt > LOBBY_CREW_MS) return {...s, status: 'done'}
      // Humans only, unless every seated player asked for bots. Bots never stand in for a whole crew.
      const agreed = humans.every(i => s.wants[i]) && (!s.crews || both)
      if (humans.length < s.seats.length && !agreed) return s
      return {...s, status: 'live', startAt: at + COUNTDOWN_MS, bots: s.seats.flatMap((u, i) => u ? [] : [i]), state: createSiege(seed32(), s.size)}
    }
    if (d.status !== 'live' || at < d.startAt!) return d
    const next = advanceWithBots(d.state, d.bots, Math.min(at - d.startAt!, SIEGE_MS))
    return next === d.state ? d : {...d, state: next, status: next.ended ? 'done' : 'live'}
  }
  /** A decided crew Siege plants its flag in the realm, in the same batch that ends the match. */
  async function flag(tx: Tx, mid: string, d: SiegeData, at: number): Promise<SiegeData> {
    if (d.status !== 'done' || !d.state.ended || !d.crews || !d.realm || d.recorded) return d
    // A result that nobody came back for on the day of the match plants nothing on a later Saturday.
    const [a, b] = d.state.hp, today = utcDate(d.startAt! + d.state.at) === utcDate(at)
    const rdoc = a === b || !today ? null : await store.doc('realm', d.realm)
    if (rdoc) {
      const win = d.crews[a > b ? 0 : 1], lose = d.crews[a > b ? 1 : 0]
      try {
        const w = step(rdoc.data.world as World, at), next = recordSiege(w, win, lose, w.now)
        tx.put('realm', rdoc.id, {...rdoc.data, world: next}, room(next), rdoc)
        tx.feed(others(next, d.crews, ''), 'siege', at, {match: mid, kind: 'flag', winner: win, loser: lose})
        return {...d, recorded: true, flagWinner: win}
      } catch { /* no longer a Saturday pair */ }
    }
    return {...d, recorded: true}
  }
  /** Stage the match if it changed. Returns the version this reply describes. */
  function keep(tx: Tx, doc: Doc, d: SiegeData, at: number): number {
    if (!differs(doc.data, d)) return doc.v
    if (d.status === 'done' && !d.state.ended && !d.seats.some(Boolean)) { tx.drop(doc); return doc.v + 1 }
    const holdsQueue = d.status === 'lobby' || (d.status === 'live' && d.crews && d.exclusive)
    tx.put('siege', doc.id, d, holdsQueue && d.queue ? d.queue : null, doc)
    if (shows(doc.data, d)) {
      tx.cast('siege:' + doc.id, 'state', {v: doc.v + 1, status: d.status, startAt: d.startAt, bots: d.bots,
        humans: d.seats.filter(Boolean).length, consent: d.wants.filter(Boolean).length, state: {...d.state, seed: 0}})
    }
    if (doc.data.status === 'lobby' && d.status === 'live') {
      tx.feed(d.seats.filter((u): u is string => !!u), 'siege', at, {match: doc.id, kind: 'start', startAt: d.startAt})
    }
    return doc.v + 1
  }
  /** A lobby without one of its players. */
  const vacated = (d: SiegeData, seat: number): SiegeData =>
    ({...d, seats: d.seats.map((u, i) => i === seat ? null : u), wants: d.wants.map((w, i) => i !== seat && w)})
  /** A match that ran out while none of its players was asking still gets its result, and its crews their flag. */
  async function settled(user: string, doc: Doc | null, at: number): Promise<SiegeData | undefined> {
    const d = doc?.data as SiegeData | undefined
    if (!doc || !d || !d.seats.includes(user)) return
    const terminal = tick(d, at)
    if (terminal.status !== 'done') return
    if (d.status === 'live') try { await siegeState(user, {match: doc.id}) } catch (e) { if (!(e instanceof Refusal)) throw e }
    return terminal
  }
  async function siegeJoin(user: string, ask: any) {
    const size = oneOf(ask.size, [1, 5] as const), bots = ask.bots === true, crew = ask.crew === true
    const opponent = ask.opponent === undefined ? undefined : int(ask.opponent, 0, 5)
    if (opponent !== undefined && !crew) return bad()
    const {data: before} = await playerOf(user)
    if (before.siege) await settled(user, await store.doc('siege', before.siege), now())
    async function join(tx: Tx) {
      const at = now(), {doc: pdoc, data: player} = await playerOf(user)
      const sit = (d: SiegeData, seat: number): SiegeData => ({...d, seats: d.seats.map((u, i) => i === seat ? user : u),
        wants: d.wants.map((w, i) => i === seat ? bots : w), seen: d.seen.map((t, i) => i === seat ? at : t)})
      // Seated already: a reconnect, or this player's consent to bots.
      const mine = player.siege ? await store.doc('siege', player.siege) : null
      const seat = mine ? (mine.data as SiegeData).seats.indexOf(user) : -1
      if (mine && seat >= 0) {
        const d = mine.data as SiegeData
        if (d.status === 'lobby' && d.crews && opponent !== undefined && d.crews[seat < d.size ? 1 : 0] !== opponent)
          return refuse('busy')
        if (d.status === 'lobby' && (d.size !== size || !!d.crews !== crew)) {
          // A lobby of another kind is a seat this player walked away from. It is given up, not handed back.
          keep(tx, mine, tick(vacated(d, seat), at), at)
        } else {
          const now1 = tick(d.status === 'lobby' ? {...d, wants: d.wants.map((w, i) => i === seat ? w || bots : w), seen: d.seen.map((t, i) => i === seat ? at : t)} : d, at)
          if (now1.status !== 'done') return {match: await showMatch(mine.id, keep(tx, mine, now1, at), now1, user)}
        }
      }
      let queue = bots ? '' : 'lobby:' + size, extra: Partial<SiegeData> = {}, side: number | null = null
      if (crew) {
        const rdoc = player.realm ? await store.doc('realm', player.realm) : null
        if (!rdoc) return refuse('no_realm')
        const w = step(rdoc.data.world as World, at), own = w.players[user]?.crew
        const pair = own === undefined ? undefined : siegePairs(w).find(p => p.includes(own) &&
          (opponent === undefined || (opponent !== own && p.includes(opponent))))
        if (size !== 5 || !pair) return refuse('rule', {reason: 'No Saturday match'})
        queue = ['crew', rdoc.id, pair.join('-'), utcDate(at)].join(':')
        extra = {realm: rdoc.id, crews: pair}
        side = pair.indexOf(own!)
      }
      const free = (d: SiegeData) => {
        const sides = side === null ? [0, 1].sort((a, b) => d.seats.filter((u, i) => u && Math.floor(i / size) === a).length -
          d.seats.filter((u, i) => u && Math.floor(i / size) === b).length || a - b) : [side]
        for (const s of sides) for (let i = s * size; i < (s + 1) * size; i++) if (!d.seats[i]) return i
        return -1
      }
      for (const doc of queue ? await store.tagged('siege', queue, 4) : []) {
        const d = tick(doc.data as SiegeData, at)
        if (d.status === 'done') {
          // Release a stale queue first. The next pass re-reads the realm and
          // checks whether this battle planted the pair's last eligible flag.
          if (d.state.ended) keep(tx, doc, await flag(tx, doc.id, d, at), at)
          else tx.drop(doc)
          return null
        }
        if (d.status === 'live') return refuse('busy', {reason: 'Crew match underway'})
        const at1 = free(d)
        if (at1 < 0) {
          if (crew) return refuse('busy', {reason: 'Crew seats full'})
          continue
        }
        const seated = tick(sit(d, at1), at)
        tx.put('player', user, {...player, siege: doc.id}, null, pdoc)
        return {match: await showMatch(doc.id, keep(tx, doc, seated, at), seated, user)}
      }
      const seats: (string | null)[] = Array.from({length: 2 * size}, () => null)
      const lobby: SiegeData = {size, status: 'lobby', queue, createdAt: at, startAt: null, seats, wants: seats.map(() => false),
        seen: seats.map(() => at), bots: [], state: createSiege(0, size), exclusive: true, ...extra}
      const seated = tick(sit(lobby, side === null ? 0 : side * size), at), mid = id(12)
      tx.put('siege', mid, seated, seated.status === 'lobby' && queue ? queue : null, null)
      tx.put('player', user, {...player, siege: mid}, null, pdoc)
      return {match: await showMatch(mid, 1, seated, user)}
    }
    // Ten simultaneous seats can require nine lost writes before the last
    // caller sees its place. Older builds could leave several stale queues.
    for (let pass = 0; pass < 5; pass++) {
      const result = await atomically(join, Math.max(TRIES, 2 * size + 2))
      if (result) return result
    }
    return refuse('conflict')
  }
  async function siegeState(user: string, ask: any) {
    const mid = str(ask.match, 32)
    for (let i = 0; ; i++) {
      const doc = await store.doc('siege', mid), at = now(), tx = new Tx()
      const seat = doc ? (doc.data as SiegeData).seats.indexOf(user) : -1
      if (!doc || seat < 0) return refuse('match')
      const d0 = doc.data as SiegeData
      // A waiting player's poll is their heartbeat. It is stored at most every ten seconds.
      const beat = d0.status === 'lobby' && at - d0.seen[seat] > HEARTBEAT_MS ? {...d0, seen: d0.seen.map((t, k) => k === seat ? at : t)} : d0
      const d = i < 2 ? await flag(tx, mid, tick(beat, at), at) : tick(d0, at)
      // A local prediction cannot tell either crew that it won the flag.
      // If the terminal batch lost two races, ask again for committed state.
      if (i >= 2 && d.crews && d.state.ended && !d.recorded) return refuse('conflict')
      const v = i < 2 ? keep(tx, doc, d, at) : doc.v
      // Polls race with moves. After two lost races answer from what is stored, without writing.
      if (!Object.keys(tx.batch).length || await store.commit(tx.batch) === 'ok') return {match: await showMatch(mid, v, d, user)}
    }
  }
  async function siegeMove(user: string, ask: any) {
    const mid = str(ask.match, 32)
    return atomically(async tx => {
      const doc = await store.doc('siege', mid), at = now()
      const seat = doc ? (doc.data as SiegeData).seats.indexOf(user) : -1
      if (!doc || seat < 0) return refuse('match')
      let d = tick(doc.data as SiegeData, at), accepted = false
      if (d.status === 'live' && at >= d.startAt!) {
        // The seat comes from the session and the time from the server clock. The move is only a wish.
        const next = applySiege(d.state, seat, ask.move, Math.min(at - d.startAt!, SIEGE_MS))
        accepted = next !== d.state
        if (accepted) d = {...d, state: next, status: next.ended ? 'done' : 'live'}
      }
      d = await flag(tx, mid, d, at)
      return {match: await showMatch(mid, keep(tx, doc, d, at), d, user), accepted}
    })
  }
  async function siegeLeave(user: string, ask: any) {
    const mid = str(ask.match, 32)
    return atomically(async tx => {
      const doc = await store.doc('siege', mid), {doc: pdoc, data: player} = await playerOf(user)
      const seat = doc ? (doc.data as SiegeData).seats.indexOf(user) : -1
      if (doc && seat >= 0) {
        const d = doc.data as SiegeData, at = now()
        if (d.status === 'live') return refuse('rule', {reason: 'Match is live'})
        if (d.status === 'lobby') keep(tx, doc, tick(vacated(d, seat), at), at)
      }
      if (player.siege === mid) tx.put('player', user, {...player, siege: null}, null, pdoc)
      return {}
    })
  }

  // ---------------------------------------------------------------- session
  const casualOffer: PlayEdition[] = ids.flatMap(g => { const e = offeredEdition(registry[g], g); return e ? [e] : [] })
  // Offer the newest stamp that the registry can deal. A named replay stays pinned.
  const diveOffer = ([DIVE, FIRST_DIVE] as const).find(v => registry.nobody?.editionVariants?.test(v))
  async function hello(user: string) {
    const at = now(), {data: player} = await playerOf(user), duels: string[] = []
    const match = player.siege ? await store.doc('siege', player.siege) : null
    // Opening the app after a match ran out records its result, also when nobody watched it end.
    const terminal = await settled(user, match, at)
    const seated = !!match && !terminal && (match.data as SiegeData).seats.includes(user)
    // A dropped final poll leaves a completed seat. Keep it separate from
    // active play. Reading hello or revisiting the result is not an acknowledgement.
    const verdict = terminal?.state.ended && terminal.startAt !== null &&
      at < terminal.startAt + terminal.state.at + DAY ? match?.id : undefined
    for (const did of player.duels) {
      const doc = await store.doc('duel', did)
      if (doc && !decided(closeDuel(doc.data, at))) duels.push(did)
    }
    // Where an unfinished war round is waiting, so the app can lead the player back to it. Never the round itself.
    const open = player.war && player.realm ? await store.ticket(player.war) : null
    const war = open && open.user === user && open.settledAt === null && canReopen(open, at) && open.ref === player.realm &&
      (open.kind === 'war' || open.kind === 'raid') && typeof open.meta?.hex === 'number'
      ? {hex: open.meta.hex as number, kind: open.kind, expiresAt: open.expiresAt} : null
    return {user, day: utcDate(at), realm: player.realm, siege: seated ? match!.id : null, duels, feed: await store.feedHead(user), wire: WIRE,
      ...(schedule.length ? {scaleSchedule:schedule} : {}),
      ...(offered.length ? {dailySchedule: offered} : {}),
      ...(casualOffer.length ? {editions: casualOffer} : {}),
      ...(casualOffer.includes('discovery-1') && registry.nobody?.editionVariants?.test('field-1') ? {discoveryField:'field-1' as const} : {}),
      ...(casualOffer.includes('discovery-1') && registry.nobody?.editionVariants?.test('field-2') ? {discoveryInstruments:'field-2' as const} : {}),
      ...(casualOffer.includes('discovery-1') && registry.nobody?.editionVariants?.test('field-3') ? {discoveryLocal:'field-3' as const} : {}),
      // Opt-in only: advertised so a client can offer it, never chosen for a player who did not ask for it.
      ...(casualOffer.includes('discovery-1') && diveOffer ? {discoveryDive: diveOffer} : {}),
      ...(casualOffer.includes('instinct-1') && registry.perfect?.editionVariants?.test('range-1') ? {instinctRange:'range-1' as const} : {}),
      ...(casualOffer.includes('instinct-1') && registry.perfect?.editionVariants?.test('range-2') ? {instinctDraw:'range-2' as const} : {}),
      ...(rankedEditions.length ? {editionSchedule: rankedEditions} : {}),
      ...(verdict ? {siegeResult: verdict} : {}),
      ...(war ? {war} : {})}
  }

  const ops: Record<string, (user: string, ask: any) => Promise<object>> = {
    'hello': hello,
    'sync': async (user, ask) => ({items: await store.feed(user, int(ask.after, 0, MAX), 100)}),
    'daily.status': daily,
    'round.start': start,
    'round.finish': finish,
    'round.report': report,
    'reports.mine': async user => ({reports: (await store.reports(user)).map(r => shown(r, utcDate(now())))}),
    'war.join': join,
    'war.state': state,
    'war.scout': (user, ask) => { const hex = int(ask.hex, 0, 9999); return inRealm(user, aliasOf(ask.as), w => scout(w, user, hex, w.now)) },
    'war.build': (user, ask) => {
      const building = oneOf(ask.building, buildings), region = oneOf(ask.region, ids)
      return inRealm(user, aliasOf(ask.as), (w, tx, rid, at) => {
        const crew = w.players[user].crew, next = build(w, crew, building, region, w.now)
        tx.feed(others(next, [crew], user), 'war', at, {realm: rid, kind: 'build', building})
        return next
      }, true)
    },
    'war.light': (user, ask) => {
      const realm = str(ask.realm), crew = int(ask.crew, 0, 5), day = int(ask.day, 0, MAX)
      if (str(ask.owner) !== user || ask.cost !== LANTERN_GOLD) return bad()
      return inRealm(user, aliasOf(ask.as), (w, _tx, rid) => {
        if (realm !== rid) throw Error('Offer expired')
        return lightLantern(w, user, {crew, day, cost: LANTERN_GOLD}, 'shared')
      }, true)
    },
    'war.chat': (user, ask) => {
      const code = oneOf(ask.code, phrases), hex = ask.hex === undefined || ask.hex === null ? null : int(ask.hex, 0, 9999)
      return inRealm(user, aliasOf(ask.as), (w, tx, rid, at) => {
        const next = quickChat(w, user, code, hex, w.now)
        tx.feed(others(next, [w.players[user].crew], user), 'war', at, {realm: rid, kind: 'chat', code, hex})
        return next
      })
    },
    'war.attack': (user, ask) => attack(user, ask, 'war'),
    'war.raid': (user, ask) => attack(user, ask, 'raid'),
    'war.leave': leave,
    'duel.create': duelCreate,
    'duel.join': duelJoin,
    'duel.ready': duelReady,
    'duel.start': duelStart,
    'duel.progress': duelProgress,
    'duel.state': duelState,
    'siege.join': siegeJoin,
    'siege.state': siegeState,
    'siege.move': siegeMove,
    'siege.leave': siegeLeave,
    'look.set': lookSet,
  }

  /** user is the verified player id, or null without a session. Never throws. */
  async function handle(user: string | null, ask: unknown): Promise<{status: number, body: Reply}> {
    const fail = (status: number, error: Fault, extra: Record<string, unknown> = {}) =>
      ({status, body: {ok: false as const, now: now(), error, ...extra}})
    if (typeof user !== 'string' || !PLAYER.test(user) || Object.hasOwn(Object.prototype, user)) return fail(401, 'auth')
    const op = ask && typeof ask === 'object' && !Array.isArray(ask) ? (ask as {op?: unknown}).op : undefined
    if (typeof op !== 'string') return fail(400, 'bad_request')
    if (!Object.hasOwn(ops, op)) return fail(400, 'unknown_op')
    try {
      const answer = await ops[op](user, ask)
      return {status: 200, body: {ok: true, now: now(), ...answer}}
    } catch (e) {
      if (e instanceof Refusal) return fail(e.fault === 'bad_request' ? 400 : 200, e.fault, e.extra)
      if (e instanceof Outcome) return fail(200, 'conflict')
      o.onError?.(e)
      return fail(500, 'server')
    }
  }
  return {handle, /** For the rooms beside this server: the same looks, by player. */ looks: looks.of}
}
export type Engine = ReturnType<typeof createEngine>
