// The Store on Supabase Postgres. Every call is one SQL function from
// supabase/migrations/20261231100000_play_authority.sql, so the rules that need a
// transaction (all-or-nothing batches, version checks, settle once, one daily) are
// enforced by the database and not by this file. Player ids must be auth user ids.
import type {Locale} from '../packages/game-core/common.ts'
import type {Feed} from './contract.ts'
import type {Batch, Commit, Counts, Doc, ReportRow, Store, TicketRow} from './store.ts'

/** Calls a SQL function with named arguments and returns its jsonb result. Throws on failure. */
export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<unknown>

export function sqlStore(rpc: Rpc): Store {
  const ask = <T>(fn: string, args: Record<string, unknown>) => rpc(fn, args) as Promise<T>
  return {
    doc: (kind, id) => ask<Doc | null>('play_doc', {kind, id}),
    tagged: (kind, tag, limit) => ask<Doc[]>('play_tagged', {kind, tag, n: limit}),
    ticket: key => ask<TicketRow | null>('play_ticket', {key}),
    dailies: (user, day) => ask<TicketRow[]>('play_dailies', {player: user, day}),
    dailyDays: (user, limit) => ask<string[]>('play_daily_days', {player: user, n: limit}),
    counts: (locale: Locale, cutoffMs) => ask<Counts>('play_counts', {locale, cutoff: cutoffMs}),
    feed: (user, after, limit) => ask<Feed[]>('play_feed_after', {player: user, after, n: limit}),
    feedHead: user => ask<number>('play_feed_head', {player: user}),
    reports: user => ask<ReportRow[]>('play_reports', {player: user}),
    commit: (batch: Batch) => ask<Commit>('play_commit', {batch}),
    forget: async user => { await rpc('play_forget', {player: user}) },
  }
}

type Client = {rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{data: unknown, error: {message: string, code?: string} | null}>}
/** An Rpc over a supabase-js client created with the secret (service role) key. */
export function viaSupabase(client: Client): Rpc {
  return async (fn, args) => {
    const {data, error} = await client.rpc(fn, args)
    if (error) throw new Error(fn + ': ' + (error.code ?? '') + ' ' + error.message)
    return data
  }
}
