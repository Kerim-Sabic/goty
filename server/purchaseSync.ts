// The purchases function's rules, with every outside call injected so tests can run them unchanged.
// supabase/functions/purchases/index.ts supplies the real Supabase and RevenueCat calls.
//
// Ownership is only ever read from RevenueCat's full subscriber, fetched by the server. A webhook
// body says which account to refresh, never what it owns.
// The account is checked before any subscriber lookup. RevenueCat's v1 GET creates a customer that
// does not exist, so a lookup for a deleted or erasing account would bring its customer back.
// A webhook is acknowledged (200) only after every named live account was refreshed, or when an
// account is proven gone for good. Anything unavailable or still being erased answers 503, so
// RevenueCat retries it later.
import type {RevenueCatWebhookEvent} from '../packages/game-core/analytics.ts'
import {planTerms, rights, type Subscriber} from '../packages/game-core/receipts.ts'
import {reconciledSale} from './commerce.ts'

/** live: refresh it. absent: deleted, and an id is never reused. erasing: deletion under way. unavailable: ask again later. */
export type AccountState = 'live' | 'absent' | 'erasing' | 'unavailable'
export type Snapshot = {request_date_ms: number, subscriber: Subscriber}
export type Reconcile = {player: string, items: string[], as_of: number, claim_month: number | null, terms: unknown, allow_test: boolean}
export type PurchaseDeps = {
  /** REVENUECAT_WEBHOOK_AUTH. Empty turns the webhook off. */
  webhookSecret: string
  /** Whether a RevenueCat REST key is configured. Without it nothing is served. */
  configured: boolean
  sandbox: boolean
  /** COMMERCE_LEDGER_KEY. Empty skips the sale ledger. */
  ledgerKey: string
  now: () => number
  /** The signed-in user for a bearer token. null: not signed in. 'unavailable': could not tell. */
  userFromToken: (token: string) => Promise<{id: string} | null | 'unavailable'>
  account: (id: string) => Promise<AccountState>
  /** The full subscriber from RevenueCat, or null when it could not be fetched. */
  subscriber: (id: string) => Promise<Snapshot | null>
  reconcile: (args: Reconcile) => Promise<{owned: unknown} | null>
  recordSale: (player: string, entry: unknown) => Promise<boolean>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Most distinct accounts one transfer may name. A real transfer names a handful of ids. */
export const TRANSFER_LIMIT = 8
export const headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store'}
const reply = (body: object, status = 200) => Response.json(body, {status, headers})

/** The state of an account from the result of supabase auth.admin.getUserById. */
export function accountState(result: {data?: {user?: {app_metadata?: Record<string, unknown>} | null} | null, error?: {status?: number, code?: string} | null}): AccountState {
  const {data, error} = result ?? {}
  if (error) return error.code === 'user_not_found' && (error.status === undefined || error.status === 404) ? 'absent' : 'unavailable'
  const user = data?.user
  if (!user) return 'unavailable'
  return user.app_metadata?.erasing === true ? 'erasing' : 'live'
}

/** Compares two secrets without stopping at the first difference. */
export async function sameSecret(a: string, b: string) {
  if (typeof a !== 'string' || typeof b !== 'string' || !b) return false
  const codec = new TextEncoder()
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', codec.encode(s))))
  const p = new Uint8Array(x), q = new Uint8Array(y)
  let diff = 0
  for (let i = 0; i < p.length; i++) diff |= p[i] ^ q[i]
  return diff === 0
}

/**
 * The accounts a TRANSFER names: both lists, destination first, without duplicates. Anonymous and
 * other non-account ids are skipped: this app always identifies RevenueCat by the account id.
 */
export function transferAccounts(event: unknown): string[] | 'too_many' | 'malformed' {
  const e = event as {transferred_to?: unknown, transferred_from?: unknown}
  const lists = [e?.transferred_to, e?.transferred_from]
  if (lists.some(l => l !== undefined && !Array.isArray(l)) || lists.every(l => l === undefined)) return 'malformed'
  const all = lists.flatMap(l => (l as unknown[] | undefined) ?? [])
  if (all.length > 64) return 'too_many'
  const ids = [...new Set(all.filter((id): id is string => typeof id === 'string' && UUID.test(id)).map(id => id.toLowerCase()))]
  return ids.length > TRANSFER_LIMIT ? 'too_many' : ids
}

export function createPurchaseSync(deps: PurchaseDeps) {
  /** Fetch the subscriber, reconcile the wardrobe, then record a verified sale. null: try again later. */
  async function refresh(id: string, claim: number | null, notification?: RevenueCatWebhookEvent) {
    const body = await deps.subscriber(id)
    if (!body || !Number.isSafeInteger(body.request_date_ms)) return null
    let items: string[], terms: unknown
    try {
      items = rights(body.subscriber, deps.now(), deps.sandbox)
      terms = planTerms(body.subscriber, deps.sandbox)
    } catch { return null }
    const done = await deps.reconcile({player: id, items, as_of: body.request_date_ms, claim_month: claim, terms, allow_test: deps.sandbox})
    if (!done) return null
    if (notification && deps.ledgerKey) {
      if (deps.ledgerKey.length < 32) return null
      const entry = await reconciledSale(notification, id, body.subscriber, deps.ledgerKey, deps.sandbox)
      if (entry && !await deps.recordSale(id, entry)) return null
    }
    return done
  }

  async function webhook(req: Request) {
    const event = (await req.json().catch(() => null))?.event as RevenueCatWebhookEvent | undefined
    if (!event || typeof event !== 'object') return reply({}, 400)
    if ((event as {type?: string}).type === 'TRANSFER') {
      const ids = transferAccounts(event)
      if (ids === 'too_many' || ids === 'malformed') return reply({}, 400)
      let pending = false
      for (const id of ids) {
        const state = await deps.account(id)
        if (state === 'absent') continue
        if (state !== 'live' || !await refresh(id, null)) pending = true
      }
      return reply({}, pending ? 503 : 200)
    }
    const id = (event as {app_user_id?: unknown}).app_user_id
    if (typeof id === 'string' && id.startsWith('$RCAnonymousID:')) return reply({})
    if (typeof id !== 'string' || !UUID.test(id)) return reply({}, 400)
    const state = await deps.account(id)
    if (state === 'absent') return reply({})
    if (state !== 'live') return reply({}, 503)
    return reply({}, await refresh(id, null, event) ? 200 : 503)
  }

  async function player(req: Request, token: string) {
    const user = await deps.userFromToken(token)
    if (user === 'unavailable') return reply({}, 503)
    if (!user || typeof user.id !== 'string' || !UUID.test(user.id)) return reply({}, 401)
    let claim: number | null = null
    const requested = (await req.json().catch(() => null))?.claimMonth
    if (requested != null) {
      if (!Number.isInteger(requested) || requested !== new Date(deps.now()).getUTCMonth()) return reply({}, 400)
      claim = requested
    }
    const state = await deps.account(user.id)
    if (state === 'absent') return reply({}, 401)
    if (state === 'erasing') return reply({}, 403)
    if (state !== 'live') return reply({}, 503)
    const done = await refresh(user.id, claim)
    return done ? reply({owned: done.owned}) : reply({}, 503)
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, {headers})
    if (req.method !== 'POST') return reply({}, 405)
    const auth = req.headers.get('authorization') ?? ''
    if (!auth || !deps.configured) return reply({}, 401)
    try {
      if (deps.webhookSecret && await sameSecret(auth, deps.webhookSecret)) return await webhook(req)
      return await player(req, auth.replace(/^Bearer /i, ''))
    } catch { return reply({}, 502) }
  }
}
