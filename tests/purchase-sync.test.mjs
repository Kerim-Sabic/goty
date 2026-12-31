// The purchases function's real handler (server/purchaseSync.ts) with injected Supabase and RevenueCat
// calls. Identities are synthetic; no request leaves the process.
import test from 'node:test'
import assert from 'node:assert/strict'
import {rights} from '../packages/game-core/receipts.ts'
import {TRANSFER_LIMIT, accountState, createPurchaseSync, sameSecret, transferAccounts} from '../server/purchaseSync.ts'

const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b', C = '00000000-0000-4000-8000-00000000000c'
const ANON = '$RCAnonymousID:0123456789abcdef'
const HOOK = 'synthetic-webhook-secret-0123456789'
const NOW = Date.parse('2027-01-10T12:00:00Z')
const plain = {request_date_ms: NOW, subscriber: {entitlements: {}, subscriptions: {}, non_subscriptions: {}}}

function rig({states = {}, token = {}, snapshots = {}, reconcile = true, record = true, ledgerKey = ''} = {}) {
  const log = {account: [], subscriber: [], reconcile: [], sales: []}
  const handle = createPurchaseSync({
    webhookSecret: HOOK, configured: true, sandbox: false, ledgerKey, now: () => NOW,
    userFromToken: async t => token[t] ?? null,
    account: async id => { log.account.push(id); const s = states[id] ?? 'absent'; if (s === 'throw') throw Error('x'); return s },
    subscriber: async id => { log.subscriber.push(id); return id in snapshots ? snapshots[id] : plain },
    reconcile: async args => { log.reconcile.push(args); return reconcile ? {owned: ['skin-1']} : null },
    recordSale: async (player, entry) => { log.sales.push({player, entry}); return record },
  })
  const call = async (body, auth = HOOK) => {
    const res = await handle(new Request('https://local.invalid/purchases', {method: 'POST', headers: {authorization: auth}, body: JSON.stringify(body)}))
    return {status: res.status, body: await res.json()}
  }
  return {log, call, handle}
}
const hook = event => ({event})

test('account state: definite absence, erasure and unavailability are told apart', () => {
  assert.equal(accountState({data: {user: null}, error: {status: 404, code: 'user_not_found'}}), 'absent')
  assert.equal(accountState({error: {code: 'user_not_found'}}), 'absent')
  assert.equal(accountState({error: {status: 500, code: 'user_not_found'}}), 'unavailable')
  assert.equal(accountState({error: {status: 404, code: 'not_found'}}), 'unavailable')
  assert.equal(accountState({error: {status: 503}}), 'unavailable')
  assert.equal(accountState({data: {user: null}, error: null}), 'unavailable')
  assert.equal(accountState(undefined), 'unavailable')
  assert.equal(accountState({data: {user: {app_metadata: {erasing: true}}}, error: null}), 'erasing')
  assert.equal(accountState({data: {user: {app_metadata: {erasing: 'true'}}}, error: null}), 'live')
  assert.equal(accountState({data: {user: {app_metadata: {}}}, error: null}), 'live')
})

test('webhook: the account is checked before any subscriber lookup', async () => {
  const r = rig({states: {[A]: 'absent', [B]: 'erasing', [C]: 'unavailable'}})
  assert.deepEqual(await r.call(hook({type: 'RENEWAL', app_user_id: A})), {status: 200, body: {}})
  assert.deepEqual(await r.call(hook({type: 'RENEWAL', app_user_id: B})), {status: 503, body: {}})
  assert.deepEqual(await r.call(hook({type: 'RENEWAL', app_user_id: C})), {status: 503, body: {}})
  assert.deepEqual(r.log.subscriber, [], 'no lookup could recreate a customer')
  assert.deepEqual(await r.call(hook({type: 'INITIAL_PURCHASE', app_user_id: ANON})), {status: 200, body: {}})
  assert.deepEqual((await r.call(hook({type: 'RENEWAL', app_user_id: 'not-an-id'}))).status, 400)
  assert.deepEqual((await r.call({nothing: true})).status, 400)
  assert.deepEqual(r.log.account, [A, B, C])
  const t = rig({states: {[A]: 'throw'}})
  assert.equal((await t.call(hook({type: 'RENEWAL', app_user_id: A}))).status, 502)
})

test('webhook: acknowledged only after the refresh succeeded, from the fetched subscriber alone', async () => {
  const ok = rig({states: {[A]: 'live'}})
  const event = {type: 'NON_RENEWING_PURCHASE', app_user_id: A, entitlement_ids: ['plus'], product_id: 'skin-gold'}
  assert.deepEqual(await ok.call(hook(event)), {status: 200, body: {}})
  assert.deepEqual(ok.log.subscriber, [A])
  assert.deepEqual(ok.log.reconcile[0].items, rights(plain.subscriber, NOW, false), 'items come from the subscriber, not the event')
  assert.deepEqual(ok.log.reconcile[0].items, [])
  assert.equal(ok.log.reconcile[0].as_of, NOW)
  for (const fail of [{snapshots: {[A]: null}}, {snapshots: {[A]: {subscriber: {}}}}, {snapshots: {[A]: {request_date_ms: NOW, subscriber: {}}}}, {reconcile: false}]) {
    const r = rig({states: {[A]: 'live'}, ...fail})
    assert.deepEqual(await r.call(hook(event)), {status: 503, body: {}}, JSON.stringify(fail))
  }
})

test('transfer: both lists, destination first, deduplicated, anonymous ids tolerated, work capped', async () => {
  assert.deepEqual(transferAccounts({transferred_to: [ANON, B], transferred_from: [A, A.toUpperCase(), ANON, B]}), [B, A])
  assert.deepEqual(transferAccounts({transferred_to: [ANON]}), [])
  assert.equal(transferAccounts({}), 'malformed')
  assert.equal(transferAccounts({transferred_to: 'x'}), 'malformed')
  const many = Array.from({length: TRANSFER_LIMIT + 1}, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
  assert.equal(transferAccounts({transferred_to: many}), 'too_many')
  assert.equal(transferAccounts({transferred_to: Array(65).fill(ANON)}), 'too_many')

  const move = {type: 'TRANSFER', transferred_to: [ANON, B], transferred_from: [A, A.toUpperCase(), ANON]}
  const r = rig({states: {[A]: 'absent', [B]: 'live'}})
  assert.deepEqual(await r.call(hook(move)), {status: 200, body: {}})
  assert.deepEqual(r.log.account, [B, A])
  assert.deepEqual(r.log.subscriber, [B], 'the deleted source is never looked up')
  assert.deepEqual(r.log.sales, [], 'a transfer records no sale')

  const both = rig({states: {[A]: 'live', [B]: 'live'}})
  assert.equal((await both.call(hook(move))).status, 200)
  assert.deepEqual(both.log.subscriber, [B, A])
  // Not acknowledged while any named account is unavailable, erasing or failed to refresh.
  for (const states of [{[A]: 'live', [B]: 'unavailable'}, {[A]: 'erasing', [B]: 'live'}]) {
    const x = rig({states})
    assert.deepEqual(await x.call(hook(move)), {status: 503, body: {}})
    assert.equal(x.log.subscriber.length, 1)
  }
  const failed = rig({states: {[A]: 'live', [B]: 'live'}, snapshots: {[B]: null}})
  assert.equal((await failed.call(hook(move))).status, 503)
  assert.deepEqual(failed.log.subscriber, [B, A], 'the other account is still refreshed')
  const capped = rig({states: Object.fromEntries(many.map(id => [id, 'live']))})
  assert.equal((await capped.call(hook({type: 'TRANSFER', transferred_to: many}))).status, 400)
  assert.deepEqual(capped.log.account, [])
  assert.deepEqual(await rig().call(hook({type: 'TRANSFER', transferred_to: [ANON], transferred_from: [ANON]})), {status: 200, body: {}})
})

test('signed-in refresh: checked the same way, and answers only what the player owns', async () => {
  const token = {good: {id: A}, gone: {id: B}, erasing: {id: C}, down: 'unavailable'}
  const r = rig({token, states: {[A]: 'live', [B]: 'absent', [C]: 'erasing'}})
  assert.deepEqual(await r.call({}, 'Bearer good'), {status: 200, body: {owned: ['skin-1']}})
  assert.deepEqual(await r.call({}, 'Bearer gone'), {status: 401, body: {}})
  assert.deepEqual(await r.call({}, 'Bearer erasing'), {status: 403, body: {}})
  assert.deepEqual(await r.call({}, 'Bearer down'), {status: 503, body: {}})
  assert.deepEqual(await r.call({}, 'Bearer nobody'), {status: 401, body: {}})
  assert.deepEqual(r.log.subscriber, [A])
  const month = new Date(NOW).getUTCMonth()
  assert.deepEqual(await r.call({claimMonth: month}, 'Bearer good'), {status: 200, body: {owned: ['skin-1']}})
  assert.equal(r.log.reconcile.at(-1).claim_month, month)
  assert.equal((await r.call({claimMonth: month + 1}, 'Bearer good')).status, 400)
  // A near miss of the webhook secret is just a bad token.
  assert.equal((await r.call(hook({type: 'RENEWAL', app_user_id: A}), HOOK + 'x')).status, 401)
  assert.equal(await sameSecret(HOOK, HOOK), true)
  assert.equal(await sameSecret(HOOK.slice(0, -1), HOOK), false)
  assert.equal(await sameSecret(HOOK, ''), false)
  const off = createPurchaseSync({webhookSecret: '', configured: false, sandbox: false, ledgerKey: '', now: () => NOW,
    userFromToken: async () => ({id: A}), account: async () => 'live', subscriber: async () => plain, reconcile: async () => ({owned: []}), recordSale: async () => true})
  assert.equal((await off(new Request('https://local.invalid', {method: 'POST', headers: {authorization: 'Bearer good'}}))).status, 401)
})

test('sales: a verified refund is recorded after the refresh, with the existing reconciliation rules', async () => {
  const key = 'synthetic-ledger-key-0123456789abcdef'
  const at = Date.parse('2027-01-09T12:00:00Z')
  const subscriber = {entitlements: {}, non_subscriptions: {}, subscriptions: {'plus-month': {purchase_date: new Date(at).toISOString(),
    is_sandbox: false, store_transaction_id: 'synthetic-tx-1', refunded_at: new Date(at + 3600_000).toISOString()}}}
  const event = {type: 'REFUND', id: 'synthetic-event', app_user_id: A, product_id: 'plus-month', transaction_id: 'synthetic-tx-1',
    store: 'APP_STORE', environment: 'PRODUCTION', purchased_at_ms: at, event_timestamp_ms: at + 3600_000,
    price: -4.99, price_in_purchased_currency: -4.99, currency: 'EUR', country_code: 'BA', period_type: 'NORMAL'}
  const snap = {[A]: {request_date_ms: NOW, subscriber}}
  const r = rig({states: {[A]: 'live'}, snapshots: snap, ledgerKey: key})
  assert.deepEqual(await r.call(hook(event)), {status: 200, body: {}})
  assert.equal(r.log.sales.length, 1)
  assert.equal(r.log.sales[0].entry.kind, 'refund')
  for (const raw of [A, 'synthetic-tx-1', 'synthetic-event']) assert.equal(JSON.stringify(r.log.sales[0].entry).includes(raw), false)
  assert.equal((await rig({states: {[A]: 'live'}, snapshots: snap, ledgerKey: key, record: false}).call(hook(event))).status, 503)
  assert.equal((await rig({states: {[A]: 'live'}, snapshots: snap, ledgerKey: 'short'}).call(hook(event))).status, 503)
  // A notification the fetched subscriber does not confirm is refreshed but never recorded.
  const other = rig({states: {[A]: 'live'}, snapshots: snap, ledgerKey: key})
  assert.equal((await other.call(hook({...event, transaction_id: 'other'}))).status, 200)
  assert.deepEqual(other.log.sales, [])
})
