// Who looks like what, to other players. One place asks the store for the look each player
// chose and for what the shop verified they own, and applies the shared rule. The answer is
// remembered for a few seconds, because a lobby is polled far more often than an outfit
// changes. A look is decoration: when it cannot be read, play goes on with the default.
import {publicLook, type PublicLook} from '../packages/game-core/publicLook.ts'

/** One player's stored choice and the shop's record: item ids and the time (ms) they were confirmed. */
export type LookRow = {look?: unknown, owned?: unknown, at?: unknown}
/** Players without a stored choice may be left out. */
export type LookSource = (users: string[]) => Promise<Record<string, LookRow> | null | undefined>
export type Looks = Map<string, PublicLook>

export const LOOK_TTL_MS = 10_000
/** After a failed read nobody is asked again this long. */
export const LOOK_RETRY_MS = 30_000

export function lookResolver(source: LookSource, o: {now?: () => number, ttl?: number, onError?: (error: unknown) => void} = {}) {
  const now = o.now ?? Date.now, ttl = o.ttl ?? LOOK_TTL_MS
  const kept = new Map<string, {look: PublicLook | undefined, until: number}>()
  let quiet = -Infinity
  /** The looks other players may see, for those of these players who have one. Never throws. */
  async function of(users: Iterable<string | null | undefined>): Promise<Looks> {
    const at = now(), asked = [...new Set([...users].filter((u): u is string => typeof u === 'string' && u.length > 0))]
    const out: Looks = new Map()
    const stale: string[] = []
    for (const user of asked) {
      const k = kept.get(user)
      if (!k || k.until <= at) stale.push(user)
      else if (k.look) out.set(user, k.look)
    }
    // A look that cannot be checked right now is not shown: better the default than an outfit nobody vouches for.
    if (!stale.length || at < quiet) return out
    try {
      const rows = await source(stale) ?? {}
      if (kept.size > 4096) kept.clear()
      for (const user of stale) {
        const row = Object.hasOwn(rows, user) ? rows[user] : undefined
        const look = row ? publicLook(row.look, {owned: Array.isArray(row.owned) ? row.owned : [], at: typeof row.at === 'number' ? row.at : NaN}, at) : undefined
        kept.set(user, {look, until: at + ttl})
        if (look) out.set(user, look)
      }
    } catch (e) {
      quiet = at + LOOK_RETRY_MS
      try { o.onError?.(e) } catch { /* a logger never breaks a reply */ }
    }
    return out
  }
  return {of, /** This player chose again: ask afresh next time. */ drop(user: string) { kept.delete(user) }}
}
export type LookResolver = ReturnType<typeof lookResolver>
