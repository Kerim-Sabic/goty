// Account erasure and RevenueCat lifecycle: a LOCAL MODEL with synthetic identities. No network, no
// accounts, no deletion. MODEL parts are labelled. RevenueCat behaviour follows its docs (docs/erasure-gate.md):
//   v1 GET /subscribers/{id} gets OR CREATES the customer; DELETE removes the customer and all its aliases,
//   404 confirms; TRANSFER events carry transferred_from/transferred_to, not app_user_id; failed deliveries
//   are retried 5 times. The real module checked here is server/commerce.ts reconciledSale.
import test from 'node:test'
import assert from 'node:assert/strict'
import {reconciledSale} from '../server/commerce.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b'
const ANON = '$RCAnonymousID:synthetic0001'

/** MODEL of RevenueCat v1 as documented. */
function revenueCat() {
  const customers = new Map()            // primary id -> {aliases:Set}
  const find = id => [...customers].find(([p, c]) => p === id || c.aliases.has(id))?.[0]
  const log = {gets: 0, created: 0}
  return {
    customers, log,
    get(id) { log.gets++; const p = find(id); if (p) return {status: 200}; customers.set(id, {aliases: new Set()}); log.created++; return {status: 201} },
    alias(anon, id) { this.get(id); customers.get(find(id)).aliases.add(anon) },
    remove(id, fail = false) { if (fail) return {status: 503}; const p = find(id); if (!p) return {status: 404}; customers.delete(p); return {status: 200} },
    has: id => !!find(id),
  }
}
/** MODEL of Supabase auth users with app_metadata. */
const auth = (...ids) => new Map(ids.map(id => [id, {id, app_metadata: {}}]))

/** MODEL of supabase/functions/purchases/index.ts at d1498ce (webhook branch), lines 28-47. */
function currentWebhook(users, rc, event) {
  const id = event?.app_user_id
  if (typeof id !== 'string' || !UUID.test(id)) return 400
  rc.get(id)                                     // :41 fetch /v1/subscribers/{id}
  return users.has(id) ? 200 : 503              // reconcile_wardrobe FK on auth.users fails for a deleted user
}
/** MODEL of supabase/functions/account-delete/index.ts at d1498ce, lines 12-16. */
function currentErase(users, token, body) {
  if (body?.confirm !== 'delete') return 400
  if (!users.has(token)) return 401
  if (body.user !== token) return 409
  users.delete(token)
  return 200
}

/** PROPOSED webhook gate: look the user up before any GET; never create or touch an absent or erasing user. */
function gatedWebhook(users, rc, event) {
  const ids = event?.type === 'TRANSFER'
    ? [...(event.transferred_to ?? []), ...(event.transferred_from ?? [])]
    : [event?.app_user_id]
  const live = [...new Set(ids)].filter(id => typeof id === 'string' && UUID.test(id) && users.has(id) && !users.get(id).app_metadata.erasing)
  for (const id of live) rc.get(id)              // reconcile each existing account from its full subscriber
  return 200                                     // acknowledged: anonymous, unknown and erased ids are dropped, not retried
}
/** PROPOSED opt-in erasure: flag, delete own RevenueCat customer (404 is done), then the auth user. */
function gatedErase(users, rc, token, body, {optIn, rcFails = false} = {}) {
  if (body?.confirm !== 'delete') return 400
  const user = users.get(token)
  if (!user) return 401
  if (body.user !== user.id) return 409          // the only id ever used is the authenticated one
  if (!optIn) { users.delete(user.id); return 200 }
  user.app_metadata.erasing = true               // admin.updateUserById: webhooks from here on are dropped
  const r = rc.remove(user.id, rcFails)
  if (r.status !== 200 && r.status !== 404) return 503   // auth user kept: the player can retry
  users.delete(user.id)
  return 200
}
/** MODEL of RevenueCat delivery: the first attempt plus 5 retries while the reply is not 2xx. */
function deliver(handler, event) {
  let attempts = 0, status
  do { status = handler(event); attempts++ } while (status >= 500 && attempts < 6)
  return {status, attempts}
}

test('historical model at d1498ce: deletion leaves the RevenueCat customer, and a late webhook recreates an erased one, failing all 6 deliveries', () => {
  const users = auth(A), rc = revenueCat()
  rc.get(A)
  assert.equal(currentErase(users, A, {confirm: 'delete', user: A}), 200)
  assert.equal(rc.has(A), true, 'RevenueCat still holds the account id')
  // Even if RevenueCat were deleted too, the subscription keeps renewing and its webhook arrives later.
  rc.remove(A)
  const late = deliver(e => currentWebhook(users, rc, e), {type: 'EXPIRATION', app_user_id: A})
  assert.deepEqual(late, {status: 503, attempts: 6})
  assert.equal(rc.has(A), true)
  assert.equal(rc.log.created, 2)
  // Anonymous ids and transfers are refused and retried until dropped.
  assert.equal(currentWebhook(users, rc, {type: 'INITIAL_PURCHASE', app_user_id: ANON}), 400)
  assert.equal(currentWebhook(users, rc, {type: 'TRANSFER', transferred_from: [A], transferred_to: [B]}), 400)
})

test('early model: opt-in erasure deletes only the own customer, and late or out-of-order webhooks never recreate it', () => {
  const users = auth(A, B), rc = revenueCat()
  rc.alias(ANON, A); rc.alias('$RCAnonymousID:synthetic000b', B)
  assert.equal(gatedErase(users, rc, A, {confirm: 'delete', user: B}, {optIn: true}), 409)
  assert.equal(gatedErase(users, rc, A, {confirm: 'delete', user: A}, {optIn: true}), 200)
  assert.equal(rc.has(A) || rc.has(ANON), false, 'own customer and its own alias are gone')
  assert.equal(rc.has(B) && rc.has('$RCAnonymousID:synthetic000b'), true, 'another user and their alias are untouched')
  const gets = rc.log.gets
  for (const type of ['RENEWAL', 'EXPIRATION', 'CANCELLATION', 'REFUND'])
    assert.deepEqual(deliver(e => gatedWebhook(users, rc, e), {type, app_user_id: A}), {status: 200, attempts: 1})
  assert.equal(rc.log.gets, gets, 'no GET, so no recreation')
  assert.equal(rc.has(A), false)
  // A transfer naming the erased account and a live one reconciles only the live one.
  assert.equal(gatedWebhook(users, rc, {type: 'TRANSFER', transferred_from: [A, ANON], transferred_to: [B]}), 200)
  assert.equal(rc.has(A), false)
  assert.equal(rc.log.gets, gets + 1)
  assert.equal(gatedWebhook(users, rc, {type: 'INITIAL_PURCHASE', app_user_id: ANON}), 200)
})

test('early model: a failed RevenueCat delete keeps the account retryable and its webhooks dropped', () => {
  const users = auth(A), rc = revenueCat()
  rc.get(A)
  assert.equal(gatedErase(users, rc, A, {confirm: 'delete', user: A}, {optIn: true, rcFails: true}), 503)
  assert.equal(users.has(A) && users.get(A).app_metadata.erasing, true)
  const gets = rc.log.gets
  assert.equal(gatedWebhook(users, rc, {type: 'RENEWAL', app_user_id: A}), 200)
  assert.equal(rc.log.gets, gets)
  assert.equal(gatedErase(users, rc, A, {confirm: 'delete', user: A}, {optIn: true}), 200)
  assert.equal(users.has(A) || rc.has(A), false)
  // Done twice (a lost reply): RevenueCat answers 404, which also counts as erased.
  const again = auth(A)
  assert.equal(gatedErase(again, rc, A, {confirm: 'delete', user: A}, {optIn: true}), 200)
  // Off by default: exactly today's behaviour.
  const off = auth(B), rc2 = revenueCat(); rc2.get(B)
  assert.equal(gatedErase(off, rc2, B, {confirm: 'delete', user: B}), 200)
  assert.equal(rc2.has(B), true)
})

test('real server/commerce.ts: a verified refund is kept without the account id, so cascade deletion erases it', async () => {
  const secret = 'synthetic-ledger-key-0123456789abcdef'
  const at = Date.parse('2027-01-10T12:00:00Z')
  const subscriber = {subscriptions: {'plus-month': {purchase_date: new Date(at).toISOString(), is_sandbox: false,
    store_transaction_id: 'synthetic-tx-1', refunded_at: new Date(at + 3600_000).toISOString()}}}
  const event = {type: 'REFUND', id: 'synthetic-event', app_user_id: A, product_id: 'plus-month', transaction_id: 'synthetic-tx-1',
    store: 'APP_STORE', environment: 'PRODUCTION', purchased_at_ms: at, event_timestamp_ms: at + 3600_000,
    price: -4.99, price_in_purchased_currency: -4.99, currency: 'EUR', country_code: 'BA', period_type: 'NORMAL'}
  const record = await reconciledSale(event, A, subscriber, secret)
  assert.ok(record, 'the refund is recorded')
  assert.equal(record.kind, 'refund')
  const text = JSON.stringify(record)
  for (const raw of [A, 'synthetic-tx-1', 'synthetic-event']) assert.equal(text.includes(raw), false, raw)
  assert.match(record.actorKey, /^p_[0-9a-f]{40}$/)
  // A notification that does not match the fetched subscriber is never recorded.
  assert.equal(await reconciledSale({...event, transaction_id: 'other'}, A, subscriber, secret), undefined)
  assert.equal(await reconciledSale(event, B, {subscriptions: {}}, secret), undefined)
})
