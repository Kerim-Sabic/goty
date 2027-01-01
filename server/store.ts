// Persistence port of the authoritative server, and its in-memory implementation for
// local play and tests. The Supabase implementation in ./supabase.ts keeps the same
// promises: a batch is all or nothing, a document write is a compare-and-swap on its
// version, a ticket settles once, and one daily ticket exists per player, game and day.
import type {Difficulty, GameId, Locale, Mode} from '../packages/game-core/common.ts'
import type {Feed} from './contract.ts'
import type {LookRow} from './looks.ts'

export type Doc<T = any> = {kind: string, id: string, v: number, tag: string | null, data: T}
/** What the shop verified a player owns, and when (ms). The memory store has no shop: a test may stand in for one. */
export type Rights = (user: string) => {owned: readonly string[], at: number} | null | undefined
export type TicketRow = {
  key: string, user: string, kind: 'daily' | 'endless' | 'duel' | 'war' | 'raid'
  game: GameId, mode: Mode, seed: number, difficulty: Difficulty, locale: Locale, variant: string | null
  day: string, issuedAt: number, expiresAt: number
  /** Cutoff of the frozen Nobody answer counts this round was dealt with. */
  cutoffMs: number | null
  /** The duel or realm this round belongs to. */
  ref: string | null
  meta: any
  settledAt: number | null, score: number | null, elapsedMs: number | null, result: any
  /** Identity of the ordered Lasso deal. Lives in the existing ticket JSON. */
  lassoBoard?: string
  /** To Scale rules stamped at issue (scaleRevision.ts). Absent: legacy, forever. */
  scaleRev?: string
  /** Daily rules stamped at issue (dailyRevision.ts), from the board's UTC day. Absent: legacy, forever. */
  dailyRev?: string
  /** Gameplay edition stamped at issue (playEdition.ts). Absent: legacy, forever. Lives in the existing ticket JSON. */
  edition?: string
}
export type ReportRow = {id: string, user: string, prompt: string, locale: Locale, text: string, folded: string, day: string, at: number}
export type Counts = Record<string, Record<string, number>>
export type Batch = {
  /** Compare-and-swap writes. v is the version that was read, 0 for a document that must not exist yet. */
  docs?: Doc[]
  drop?: {kind: string, id: string, v: number}[]
  issue?: TicketRow[]
  settle?: {key: string, at: number, score: number, elapsedMs: number, result: unknown}
  /** Only the first accepted answer of a player to a prompt in a language is kept. */
  answers?: {user: string, locale: Locale, prompt: string, qid: string, at: number}[]
  feed?: {user: string, type: Feed['type'], at: number, data: Record<string, unknown>}[]
  /** Realtime messages that are not stored. */
  cast?: {topic: string, event: string, payload: unknown}[]
  report?: ReportRow
}
export type Commit = 'ok' | 'conflict' | 'settled' | 'daily_used' | 'duplicate'
export interface Store {
  doc(kind: string, id: string): Promise<Doc | null>
  tagged(kind: string, tag: string, limit: number): Promise<Doc[]>
  ticket(key: string): Promise<TicketRow | null>
  /** One player's daily tickets of a UTC day. */
  dailies(user: string, day: string): Promise<TicketRow[]>
  /** Distinct UTC days with a settled daily, newest first. */
  dailyDays(user: string, limit: number): Promise<string[]>
  /** Answer counts per prompt and answer before the cutoff, frozen by the first call. */
  counts(locale: Locale, cutoffMs: number): Promise<Counts>
  feed(user: string, after: number, limit: number): Promise<Feed[]>
  feedHead(user: string): Promise<number>
  reports(user: string): Promise<ReportRow[]>
  /** The look each of these players chose (the look of their player document), with the shop's own record
   * of what they own. Players who never chose are left out. Only server/looks.ts decides what is shown. */
  looks(users: string[]): Promise<Record<string, LookRow>>
  commit(batch: Batch): Promise<Commit>
  /** Remove a player everywhere: their own rows, and their id in every shared document. */
  forget(user: string): Promise<void>
}

type Roll = {players: Record<string, unknown>, crews: {members: string[]}[], chat: {player: string}[], awards: {members: string[]}[]}
/** A realm's world without this player. world.ts has no call for leaving. */
export function withoutPlayer<W extends Roll>(w: W, user: string): W {
  return {...w, players: Object.fromEntries(Object.entries(w.players).filter(([id]) => id !== user)),
    crews: w.crews.map(c => ({...c, members: c.members.filter(m => m !== user)})),
    chat: w.chat.filter(m => m.player !== user),
    awards: w.awards.map(a => ({...a, members: a.members.filter(m => m !== user)}))}
}
/** A shared document without this player, or undefined when they are not in it. play_forget in SQL does the same.
 * A realm gets room again, a duel ends with the seat vacated, a Siege seat is emptied. */
export function forgotten(d: Doc, user: string): {tag: string | null, data: unknown} | undefined {
  const data = d.data
  if (d.kind === 'realm') {
    const w: Roll = data.world
    const here = Object.hasOwn(w.players, user) || w.crews.some(c => c.members.includes(user)) ||
      w.chat.some(m => m.player === user) || w.awards.some(a => a.members.includes(user))
    return here ? {tag: 'open', data: {...data, world: withoutPlayer(w, user)}} : undefined
  }
  if (d.kind === 'duel' && data.seats.some((s: {user: string}) => s.user === user)) {
    return {tag: d.tag, data: {...data, over: true, seats: data.seats.map((s: {user: string}) => s.user === user ? {...s, user: ''} : s)}}
  }
  if (d.kind === 'siege' && data.seats.includes(user)) {
    return {tag: d.tag, data: {...data, seats: data.seats.map((u: string | null) => u === user ? null : u),
      wants: data.wants.map((w: boolean, i: number) => data.seats[i] !== user && w)}}
  }
  return undefined
}

const copy = <T>(value: T): T => value === undefined ? value : JSON.parse(JSON.stringify(value))
export type Listener = (topic: string, event: string, payload: unknown) => void

/** Everything lives in this object. Values are copied in and out as JSON, as a database would.
 * rights is for tests and development only: without it nobody owns anything, so no paid look is ever shown. */
export function memoryStore(options: {rights?: Rights} = {}) {
  const docs = new Map<string, Doc>(), tickets = new Map<string, TicketRow>()
  const answers = new Map<string, {locale: Locale, prompt: string, qid: string, at: number}>()
  const frozen = new Map<string, Counts>()
  const feed: (Feed & {user: string})[] = [], reports: ReportRow[] = [], listeners = new Set<Listener>()
  const name = (kind: string, id: string) => kind + '/' + id
  const emit = (topic: string, event: string, payload: unknown) => {
    for (const fn of listeners) try { fn(topic, event, copy(payload)) } catch { /* a listener never breaks a commit */ }
  }
  const store: Store = {
    async doc(kind, id) { return copy(docs.get(name(kind, id)) ?? null) },
    async tagged(kind, tag, limit) {
      return copy([...docs.values()].filter(d => d.kind === kind && d.tag === tag).slice(0, limit))
    },
    async ticket(key) { return copy(tickets.get(key) ?? null) },
    async dailies(user, day) {
      return copy([...tickets.values()].filter(t => t.user === user && t.kind === 'daily' && t.day === day))
    },
    async dailyDays(user, limit) {
      const days = new Set<string>()
      for (const t of tickets.values()) if (t.user === user && t.kind === 'daily' && t.settledAt !== null) days.add(t.day)
      return [...days].sort().reverse().slice(0, limit)
    },
    async counts(locale, cutoffMs) {
      const id = locale + '|' + cutoffMs
      if (!frozen.has(id)) {
        const counts: Counts = {}
        for (const a of answers.values()) {
          if (a.locale !== locale || a.at >= cutoffMs) continue
          const row = counts[a.prompt] ??= {}
          row[a.qid] = (row[a.qid] ?? 0) + 1
        }
        frozen.set(id, counts)
      }
      return copy(frozen.get(id)!)
    },
    async feed(user, after, limit) {
      return copy(feed.filter(f => f.user === user && f.id > after).slice(0, limit).map(({user: _, ...item}) => item))
    },
    async feedHead(user) { return feed.reduce((top, f) => f.user === user ? f.id : top, 0) },
    async reports(user) { return copy(reports.filter(r => r.user === user)) },
    async looks(users) {
      const out: Record<string, LookRow> = {}
      for (const user of users) {
        const look = docs.get(name('player', user))?.data?.look
        if (look === undefined) continue
        const proof = options.rights?.(user)
        out[user] = copy({look, ...(proof ? {owned: [...proof.owned], at: proof.at} : {})})
      }
      return out
    },
    async commit(batch) {
      for (const d of batch.docs ?? []) if ((docs.get(name(d.kind, d.id))?.v ?? 0) !== d.v) return 'conflict'
      for (const d of batch.drop ?? []) if ((docs.get(name(d.kind, d.id))?.v ?? 0) !== d.v) return 'conflict'
      // Match play_one_siege_queue. Two first arrivals may both have read an
      // empty queue. Losing the insert retries the whole join against the winner.
      const queues = new Set<string>()
      for (const d of batch.docs ?? []) {
        if (d.kind !== 'siege' || d.tag === null || d.data.exclusive !== true) continue
        if (queues.has(d.tag)) return 'conflict'
        for (const seen of docs.values()) {
          if (seen.kind === 'siege' && seen.id !== d.id && seen.tag === d.tag && seen.data.exclusive === true) return 'conflict'
        }
        queues.add(d.tag)
      }
      for (const t of batch.issue ?? []) {
        if (tickets.has(t.key)) return 'conflict'
        if (t.kind === 'daily' && [...tickets.values()].some(o => o.kind === 'daily' && o.user === t.user && o.day === t.day && o.game === t.game)) return 'daily_used'
      }
      if (batch.settle) {
        const t = tickets.get(batch.settle.key)
        if (!t || t.settledAt !== null) return 'settled'
      }
      const r = batch.report
      if (r && reports.some(o => o.user === r.user && o.prompt === r.prompt && o.locale === r.locale && o.folded === r.folded)) return 'duplicate'
      // Every check passed. Nothing below can fail.
      for (const d of batch.docs ?? []) docs.set(name(d.kind, d.id), copy({...d, v: d.v + 1}))
      for (const d of batch.drop ?? []) docs.delete(name(d.kind, d.id))
      for (const t of batch.issue ?? []) tickets.set(t.key, copy(t))
      if (batch.settle) {
        const {key, at, score, elapsedMs, result} = batch.settle
        tickets.set(key, {...tickets.get(key)!, settledAt: at, score, elapsedMs, result: copy(result)})
      }
      for (const a of batch.answers ?? []) {
        const id = [a.locale, a.prompt, a.user].join('|')
        if (!answers.has(id)) answers.set(id, {locale: a.locale, prompt: a.prompt, qid: a.qid, at: a.at})
      }
      if (r) reports.push(copy(r))
      for (const f of batch.feed ?? []) {
        const item = {id: (feed.at(-1)?.id ?? 0) + 1, at: f.at, type: f.type, data: copy(f.data), user: f.user}
        feed.push(item)
        emit('user:' + f.user, f.type, {id: item.id, at: item.at, type: item.type, data: item.data})
      }
      for (const c of batch.cast ?? []) emit(c.topic, c.event, c.payload)
      return 'ok'
    },
    async forget(user) {
      for (const [key, d] of docs) {
        const next = forgotten(d, user)
        if (d.kind === 'player' && d.id === user) docs.delete(key)
        else if (next) docs.set(key, copy({...d, v: d.v + 1, ...next}))
      }
      for (const [key, t] of tickets) if (t.user === user) tickets.delete(key)
      for (const [key] of answers) if (key.endsWith('|' + user)) answers.delete(key)
      for (let i = feed.length - 1; i >= 0; i--) if (feed[i].user === user) feed.splice(i, 1)
      for (let i = reports.length - 1; i >= 0; i--) if (reports[i].user === user) reports.splice(i, 1)
    },
  }
  return {...store, listen(fn: Listener) { listeners.add(fn); return () => { listeners.delete(fn) } }, size: () => docs.size}
}
