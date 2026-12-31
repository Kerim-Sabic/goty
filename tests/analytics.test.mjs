import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { seasonSku } from '../packages/game-core/seasons.ts'
import {
  CLIENT_EVENTS,
  COMMERCE_EVENTS,
  DEFAULT_EXPERIMENTS,
  FIXTURE_SCHEMA,
  LOCAL_EXPORT_SCHEMA,
  assignLocalExperiment,
  checkSampleRatioMismatch,
  computeAnalyticsReport,
  createCommerceLedger,
  ingestVerifiedCommerce,
  revenueCatWebhookToCommerceInput,
  sanitizeTrackDetails,
  validateExperimentDefinition,
} from '../packages/game-core/analytics.ts'
import {
  CONSENT_KEY,
  EXP_SALT_KEY,
  JOURNAL_KEY,
  clearLocalEvents,
  exportLocalAnalytics,
  getConsent,
  getLocalExperiment,
  readLocalEvents,
  setConsent,
  track,
} from '../src/analytics.ts'
import { analyzeDataset, buildMockFixture, renderDashboardHtml } from '../tools/analytics.mjs'

function makeMemoryStorage() {
  const map = new Map()
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
  }
}

const origStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
const origFetchDesc = Object.getOwnPropertyDescriptor(globalThis, 'fetch')

afterEach(() => {
  if (origStorageDesc) Object.defineProperty(globalThis, 'localStorage', origStorageDesc)
  else delete globalThis.localStorage
  if (origFetchDesc) Object.defineProperty(globalThis, 'fetch', origFetchDesc)
  else delete globalThis.fetch
})

test('opt-in default off, records every listed client event, rejects commerce and unknown events, zero network', () => {
  const store = makeMemoryStorage()
  store.setItem('witlands.journey.2', '{"save":{"rounds":3}}')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store })
  Object.defineProperty(globalThis, 'fetch', {
    configurable: true,
    value: () => { throw new Error('Network call forbidden') },
  })

  assert.equal(getConsent(), false)
  assert.equal(track('first_round_completed', { game: 'scale', mode: 'endless' }), false)
  assert.deepEqual(readLocalEvents(), [])
  assert.equal(exportLocalAnalytics(), null)

  assert.equal(setConsent(true), true)
  assert.equal(getConsent(), true)

  for (const name of CLIENT_EVENTS) {
    assert.equal(track(name, { product: 'starter', collection: 'forYou', game: 'scale', mode: 'daily' }), true)
  }
  for (const bad of [...COMMERCE_EVENTS, 'unknown_event', '']) {
    assert.equal(track(bad, { product: 'starter' }), false)
  }

  const events = readLocalEvents()
  assert.equal(events.length, CLIENT_EVENTS.length)
  assert.deepEqual(events.map(e=>e.name), [...CLIENT_EVENTS])
  assert.equal(events[0].collection, 'for-you')

  // Verify exact {at, name, product} shape for shop events
  clearLocalEvents()
  for (const shopEvent of ['shop_opened', 'offer_viewed', 'cosmetic_previewed']) {
    assert.equal(track(shopEvent, { product: 'starter' }), true)
  }
  const shopRows = JSON.parse(store.getItem(JOURNAL_KEY))
  assert.equal(shopRows.length, 3)
  for (const [i, shopEvent] of ['shop_opened', 'offer_viewed', 'cosmetic_previewed'].entries()) {
    assert.deepEqual(Object.keys(shopRows[i]).sort(), ['at', 'name', 'product'])
    assert.equal(shopRows[i].name, shopEvent)
    assert.equal(shopRows[i].product, 'starter')
    assert.equal(typeof shopRows[i].at, 'number')
  }

  // Export contains clean local log without raw identifiers
  const exported = exportLocalAnalytics(1798675200000)
  assert.equal(exported.schema, LOCAL_EXPORT_SCHEMA)
  assert.equal(exported.dataOrigin, 'local_device_export')
  assert.equal(exported.isMockFixture, false)
  assert.equal(exported.eventCount, 3)

  // Consent withdrawal erases all witlands.insights.* keys without touching game save
  assert.equal(store.map.has(CONSENT_KEY), true)
  assert.equal(store.map.has(JOURNAL_KEY), true)
  getLocalExperiment(DEFAULT_EXPERIMENTS[0])
  assert.equal(store.map.has(EXP_SALT_KEY), true)

  assert.equal(setConsent(false), true)
  assert.equal(getConsent(), false)
  assert.equal(store.map.has(CONSENT_KEY), false)
  assert.equal(store.map.has(JOURNAL_KEY), false)
  assert.equal(store.map.has(EXP_SALT_KEY), false)
  assert.equal(store.getItem('witlands.journey.2'), '{"save":{"rounds":3}}')
})

test('sanitization blocks UUIDs, emails, free text, unknown keys, prices and caps storage safely', () => {
  const cleaned = sanitizeTrackDetails({
    product: '123e4567-e89b-12d3-a456-426614174000',
    collection: 'heroes',
    mode: 'duel',
    game: 'nobody',
    country: 'ba',
    locale: 'sr',
    platform: 'ios',
    source: 'challenge',
    experiment: 'alice@example.com',
    variant: 'try-on-first',
    freeText: 'hello world',
    price: '€9.99',
    email: 'bob@example.com',
  })
  assert.deepEqual(cleaned, {
    collection: 'heroes',
    mode: 'duel',
    game: 'nobody',
    country: 'BA',
    locale: 'sr',
    platform: 'ios',
    source: 'challenge',
    variant: 'try-on-first',
  })

  // Season dated SKU and monthly claim allowed; invalid SKU dropped
  const decSeason = seasonSku(Date.parse('2026-12-31T00:00:00Z'))
  assert.equal(sanitizeTrackDetails({ product: decSeason }).product, decSeason)
  assert.equal(sanitizeTrackDetails({ product: 'season-2026-12-31' }).product, undefined)
  assert.equal(sanitizeTrackDetails({ product: 'season-2026-04-31' }).product, undefined)
  assert.equal(sanitizeTrackDetails({ product: 'monthly-11' }).product, 'monthly-11')
  assert.equal(sanitizeTrackDetails({ product: 'monthly-12' }).product, undefined)

  // Clear local events preserves consent
  const store = makeMemoryStorage()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store })
  setConsent(true)
  track('shop_opened', { product: 'starter' })
  assert.equal(readLocalEvents().length, 1)
  assert.equal(clearLocalEvents(), true)
  assert.equal(readLocalEvents().length, 0)
  assert.equal(getConsent(), true)
})

test('storage failures, partial delete failure, and corrupted JSON never throw and keep honest consent reporting', () => {
  delete globalThis.localStorage
  assert.equal(getConsent(), false)
  assert.equal(setConsent(true), false)
  assert.equal(setConsent(false), false)
  assert.equal(track('shop_opened', { product: 'starter' }), false)
  assert.deepEqual(readLocalEvents(), [])

  const throwing = {
    getItem: () => { throw new Error('denied') },
    setItem: () => { throw new Error('quota') },
    removeItem: () => { throw new Error('denied') },
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: throwing })
  assert.equal(getConsent(), false)
  assert.equal(setConsent(true), false)
  assert.equal(setConsent(false), false)
  assert.equal(track('shop_opened', { product: 'starter' }), false)
  assert.equal(clearLocalEvents(), false)
  assert.equal(getLocalExperiment(DEFAULT_EXPERIMENTS[0]).reason, 'consent_off')

  // Partial delete: journal removeItem throws -> returns false AND consent stays enabled
  const partialThrow = makeMemoryStorage()
  const origRemove = partialThrow.removeItem
  partialThrow.removeItem = (k) => {
    if (k === JOURNAL_KEY) throw new Error('journal locked')
    origRemove(k)
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: partialThrow })
  assert.equal(setConsent(true), true)
  assert.equal(track('shop_opened', { product: 'starter' }), true)
  assert.equal(setConsent(false), false)
  assert.equal(getConsent(), true)
  assert.notEqual(partialThrow.getItem(JOURNAL_KEY), null)

  // Partial delete: silent no-op removeItem on journal -> returns false AND consent stays enabled
  const silentFail = makeMemoryStorage()
  const origRemove2 = silentFail.removeItem
  silentFail.removeItem = (k) => {
    if (k === JOURNAL_KEY) return
    origRemove2(k)
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: silentFail })
  assert.equal(setConsent(true), true)
  assert.equal(track('offer_viewed', { product: 'starter' }), true)
  assert.equal(setConsent(false), false)
  assert.equal(getConsent(), true)

  // Partial delete: salt removal fails -> returns false AND consent stays enabled
  const saltFail = makeMemoryStorage()
  const origRemove3 = saltFail.removeItem
  saltFail.removeItem = (k) => {
    if (k === EXP_SALT_KEY) throw new Error('salt locked')
    origRemove3(k)
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: saltFail })
  assert.equal(setConsent(true), true)
  getLocalExperiment(DEFAULT_EXPERIMENTS[0])
  assert.equal(setConsent(false), false)
  assert.equal(getConsent(), true)

  const corrupt = makeMemoryStorage()
  corrupt.setItem(CONSENT_KEY, 'yes')
  corrupt.setItem(JOURNAL_KEY, '{not-json')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: corrupt })
  assert.deepEqual(readLocalEvents(), [])
  assert.equal(track('shop_opened', { product: 'starter' }), true)
  assert.equal(readLocalEvents().length, 1)
})

test('verified commerce ingest enforces trusted server source, rejects raw IDs/owned snapshots, deduplicates and splits envs', () => {
  const ledger = createCommerceLedger()
  const baseAt = Date.parse('2026-12-10T12:00:00Z')
  const res = ingestVerifiedCommerce(ledger, [
    // Valid production purchase 1
    {
      transactionId: 'tx_1', actorKey: 'p_alpha', environment: 'production',
      source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase',
      sku: 'starter', occurredAt: baseAt, grossMinor: 199, netMinor: 169, currency: 'EUR', usdCents: 217,
    },
    // Exact duplicate must be skipped
    {
      transactionId: 'tx_1', actorKey: 'p_alpha', environment: 'production',
      source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase',
      sku: 'starter', occurredAt: baseAt, grossMinor: 199, netMinor: 169, currency: 'EUR', usdCents: 217,
    },
    // Sandbox purchase with SAME tx id & actor must NOT collide or trigger prod second_purchase_verified
    {
      transactionId: 'tx_1', actorKey: 'p_alpha', environment: 'sandbox',
      source: 'revenuecat_verified_webhook', verifiedByServer: true, kind: 'purchase',
      sku: 'divine-mage', occurredAt: baseAt + 1000, grossMinor: 999, currency: 'EUR',
    },
    // Valid production purchase 2 -> triggers derived second_purchase_verified with null revenue
    {
      transactionId: 'tx_2', actorKey: 'p_alpha', environment: 'production',
      source: 'store_server_receipt', verifiedByServer: true, kind: 'purchase',
      sku: seasonSku(baseAt + 86_400_000), occurredAt: baseAt + 86_400_000, grossMinor: 599, currency: 'EUR',
    },
    // Unpriced verified lookup stays unpriced (no catalog guessing!)
    {
      transactionId: 'tx_3', actorKey: 'p_beta', environment: 'production',
      source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase',
      sku: 'capital-sun', occurredAt: baseAt + 2000, grossMinor: null, currency: null,
    },
    // Rejections:
    { owned: ['starter', 'divine-mage'] },
    { transactionId: 'bad_1', actorKey: 'p_alpha', environment: 'production', source: 'client_event', verifiedByServer: true, kind: 'purchase', sku: 'starter', occurredAt: baseAt },
    { transactionId: 'bad_2', actorKey: 'p_alpha', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: false, kind: 'purchase', sku: 'starter', occurredAt: baseAt },
    { transactionId: 'bad_3', actorKey: '123e4567-e89b-12d3-a456-426614174000', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase', sku: 'starter', occurredAt: baseAt },
    { transactionId: 'bad_4', actorKey: 'alice@example.com', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase', sku: 'starter', occurredAt: baseAt },
    { transactionId: 'bad_5', actorKey: 'p_alpha', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase', sku: 'season', occurredAt: baseAt },
    { transactionId: 'bad_6', actorKey: 'p_alpha', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase', sku: 'deluxe', occurredAt: baseAt },
    { transactionId: 'bad_7', actorKey: 'p_alpha', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase', sku: 'starter', occurredAt: baseAt, grossMinor: 199 },
    // Valid gift accepted
    {
      transactionId: 'gift_1', actorKey: 'p_gamma', senderActorKey: 'p_alpha', environment: 'production',
      source: 'gift_server_ledger', verifiedByServer: true, kind: 'gift_accepted',
      sku: 'starter', occurredAt: baseAt + 3000,
    },
  ])

  assert.equal(res.counts.duplicates, 1)
  assert.equal(res.counts.rejected, 8)
  assert.equal(res.counts.byEnvironment.production, 5) // tx_1, tx_2, second_purchase_verified, tx_3, gift_1
  assert.equal(res.counts.byEnvironment.sandbox, 1) // tx_1

  const second = ledger.events.find((e) => e.event === 'second_purchase_verified')
  assert.ok(second)
  assert.equal(second.environment, 'production')
  assert.equal(second.grossMinor, null)
  assert.equal(second.priceVerified, false)
  assert.equal(second.logicalProduct, 'season')

  const unpriced = ledger.events.find((e) => e.transactionId === 'tx_3')
  assert.equal(unpriced.priceVerified, false)
  assert.equal(unpriced.grossMinor, null)
  assert.equal(unpriced.currency, null)
})

test('revenueCatWebhookToCommerceInput requires serverReconciled and maps refund vs cancellation vs ignored', () => {
  const ts = Date.parse('2026-12-15T12:00:00Z')
  assert.equal(
    revenueCatWebhookToCommerceInput({ type: 'INITIAL_PURCHASE' }, { actorKey: 'p_one', serverReconciled: false }).ok,
    false,
  )
  const refund = revenueCatWebhookToCommerceInput(
    {
      id: 'evt_ref_1', type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT',
      product_id: 'divine-mage', transaction_id: 'rc_tx_9', environment: 'PRODUCTION',
      store: 'APP_STORE', country_code: 'BA', currency: 'EUR',
      price_in_purchased_currency: -9.99, price: -10.89, takehome_percentage: 0.85,
      event_timestamp_ms: ts,
    },
    { actorKey: 'p_one', serverReconciled: true },
  )
  assert.equal(refund.ok, true)
  assert.equal(refund.record.kind, 'refund')
  assert.equal(refund.record.grossMinor, 999)
  assert.equal(refund.record.netMinor, 849)
  assert.equal(refund.record.platform, 'ios')

  const cancel = revenueCatWebhookToCommerceInput(
    {
      id: 'evt_can_1', type: 'CANCELLATION', cancel_reason: 'UNSUBSCRIBE',
      product_id: 'plus-month', transaction_id: 'rc_sub_1', environment: 'SANDBOX',
      store: 'PLAY_STORE', event_timestamp_ms: ts,
    },
    { actorKey: 'p_one', serverReconciled: true },
  )
  assert.equal(cancel.ok, true)
  assert.equal(cancel.record.kind, 'cancellation')
  assert.equal(cancel.record.environment, 'sandbox')
  assert.equal(cancel.record.grossMinor, null)
  assert.equal(cancel.record.platform, 'android')

  const ignored = revenueCatWebhookToCommerceInput(
    { id: 'evt_exp', type: 'EXPIRATION', product_id: 'plus-month', environment: 'PRODUCTION', event_timestamp_ms: ts },
    { actorKey: 'p_one', serverReconciled: true },
  )
  assert.equal(ignored.ok, false)
  assert.equal(ignored.reason, 'ignored_event_type')
})

test('exact hand-checked metrics arithmetic and primary + secondary privacy suppression', () => {
  const asOf = Date.parse('2026-12-31T00:00:00Z')
  const d0 = Date.parse('2026-12-01T00:00:00Z') // mature for D1, D7, D30
  const d29 = Date.parse('2026-12-30T00:00:00Z') // mature for D1 ONLY

  // Cohort 2026-12-01: 20 players in BA (not suppressed). Cohort 2026-12-30: 10 players (suppressed).
  const actors = []
  for (let i = 0; i < 20; i++) {
    const activeDays = ['2026-12-01']
    if (i < 10) activeDays.push('2026-12-02') // D1: 10/20 = 0.5
    if (i < 5) activeDays.push('2026-12-08') // D7: 5/20 = 0.25
    if (i < 2) activeDays.push('2026-12-31') // D30: 2/20 = 0.1
    actors.push({
      actorKey: `p_main_${String(i).padStart(2, '0')}`,
      cohortDay: '2026-12-01',
      firstSeenAt: d0,
      activeDays,
      country: i < 15 ? 'BA' : 'HR', // BA: 15 (below k=20 -> primary), wait use k=5 to inspect BA/HR/IS cleanly!
      source: 'organic',
      platform: 'web',
      mode: 'daily',
    })
  }
  // Wait: let's keep 20 in BA, 4 in IS (sole <5 -> primary), and 6 in SI (next smallest >=5 -> secondary guard!)
  for (let i = 0; i < 20; i++) actors[i].country = 'BA'
  for (let i = 0; i < 4; i++) {
    actors.push({
      actorKey: `p_is_${i}`, cohortDay: '2026-12-01', firstSeenAt: d0,
      activeDays: ['2026-12-01'], country: 'IS', source: 'organic', platform: 'web', mode: 'daily',
    })
  }
  for (let i = 0; i < 6; i++) {
    actors.push({
      actorKey: `p_si_${i}`, cohortDay: '2026-12-01', firstSeenAt: d0,
      activeDays: ['2026-12-01'], country: 'SI', source: 'organic', platform: 'web', mode: 'daily',
    })
  }
  // Immature cohort on 2026-12-30 (5 actors, only D1 mature)
  for (let i = 0; i < 5; i++) {
    actors.push({
      actorKey: `p_new_${i}`, cohortDay: '2026-12-30', firstSeenAt: d29,
      activeDays: ['2026-12-30', ...(i < 2 ? ['2026-12-31'] : [])],
      country: 'BA', source: 'organic', platform: 'web', mode: 'daily',
    })
  }

  const ledger = createCommerceLedger()
  ingestVerifiedCommerce(ledger, [
    // Buyer 0: starter (200) at +1h, second buy divine-mage (1000) at +3d, equipped starter at +2d
    { transactionId: 'h1', actorKey: 'p_main_00', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase', sku: 'starter', occurredAt: d0 + 3_600_000, grossMinor: 200, netMinor: 170, currency: 'EUR' },
    { transactionId: 'h2', actorKey: 'p_main_00', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase', sku: 'divine-mage', occurredAt: d0 + 3 * 86_400_000, grossMinor: 1000, netMinor: 850, currency: 'EUR' },
    // Buyer 1: plus-month (500) at d0, renewed (500) at +30d, refunded (500) at +30d
    { transactionId: 'h3', actorKey: 'p_main_01', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase', sku: 'plus-month', occurredAt: d0 + 7_200_000, grossMinor: 500, netMinor: 425, currency: 'EUR', billingPeriod: 'P1M' },
    { transactionId: 'h4', actorKey: 'p_main_01', environment: 'production', source: 'revenuecat_verified_webhook', verifiedByServer: true, kind: 'renewal', sku: 'plus-month', occurredAt: d0 + 30 * 86_400_000, grossMinor: 500, netMinor: 425, currency: 'EUR', billingPeriod: 'P1M' },
    { transactionId: 'h5', actorKey: 'p_main_01', environment: 'production', source: 'revenuecat_verified_webhook', verifiedByServer: true, kind: 'refund', sku: 'plus-month', occurredAt: d0 + 30 * 86_400_000, grossMinor: 500, netMinor: 425, currency: 'EUR', billingPeriod: 'P1M' },
    // Buyer 2: starter (200) at +3h, NOT equipped within 7d
    { transactionId: 'h6', actorKey: 'p_main_02', environment: 'production', source: 'revenuecat_server_lookup', verifiedByServer: true, kind: 'purchase', sku: 'starter', occurredAt: d0 + 10_800_000, grossMinor: 200, netMinor: 170, currency: 'EUR' },
  ])

  const report = computeAnalyticsReport({
    environment: 'production',
    asOf,
    dataOrigin: 'private_dataset',
    isMockFixture: false,
    privacyThreshold: 5,
    payerPrivacyThreshold: 5,
    actors,
    clientEvents: [
      { actorKey: 'p_main_00', at: d0 + 2 * 86_400_000, name: 'cosmetic_equipped', product: 'starter' },
      { actorKey: 'p_main_00', at: d0 + 10 * 86_400_000, name: 'cosmetic_equipped', product: 'divine-mage' }, // outside 7d window of h2? wait h2 is +3d, +3+7=+10d inclusive!
    ],
    commerceEvents: ledger.events,
  })

  // Total actors = 35. Retention eligible D1 = 35 (all <= Dec 30). Retained D1: 10 (main) + 2 (new) = 12/35.
  assert.equal(report.summary.players, 35)
  assert.equal(report.summary.retention.d1.eligible, 35)
  assert.equal(report.summary.retention.d1.retained, 12)
  assert.equal(report.summary.retention.d7.eligible, 30)
  assert.equal(report.summary.retention.d7.retained, 5)
  assert.equal(report.summary.retention.d30.eligible, 30)
  assert.equal(report.summary.retention.d30.retained, 2)

  // Revenue: gross = 200+1000+500+500+200 = 2400; refunded = 500; net = 1900; payers = 3; repeat = 1
  assert.equal(report.summary.grossMinor, 2400)
  assert.equal(report.summary.refundedMinor, 500)
  assert.equal(report.summary.netRevenueMinor, 1900)
  assert.equal(report.summary.payers, 3)
  assert.equal(report.summary.repeatPayers, 1)
  assert.equal(report.summary.repeatConversion.rate, Math.round((1 / 3) * 10000) / 10000)
  assert.equal(report.summary.arppuGrossMinor, 800)
  assert.equal(report.summary.timeToFirstConversionMs.medianMs, 7_200_000) // sorted [1h, 2h, 3h] -> 2h
  assert.equal(report.summary.renewal.renewalRate, 1)
  assert.equal(report.summary.refund.refundCount, 1)
  assert.equal(report.summary.refund.paidTransactionCount, 5)
  assert.equal(report.summary.refund.refundRateByCount, 0.2)
  // Cosmetic usage7d: p_main_00 starter (equipped +2d), p_main_00 divine-mage (equipped +7d exact boundary), p_main_02 starter (no) -> 2/3
  assert.equal(report.summary.usage7d.eligibleBuyers, 3)
  assert.equal(report.summary.usage7d.equippedWithin7d, 2)

  // Privacy suppression on country: IS (4) primary suppressed, SI (6) secondary differencing guard!
  const isRow = report.breakdowns.country.find((r) => r.key === 'IS')
  const siRow = report.breakdowns.country.find((r) => r.key === 'SI')
  const baRow = report.breakdowns.country.find((r) => r.key === 'BA')
  assert.equal(isRow.suppressed, true)
  assert.equal(isRow.suppressionReason, 'below_privacy_threshold')
  assert.equal(isRow.actors, null)
  assert.equal(siRow.suppressed, true)
  assert.equal(siRow.suppressionReason, 'secondary_differencing_guard')
  assert.equal(siRow.actors, null)
  // BA has 25 actors (>=5) but only 3 payers (<5) -> payer_threshold redacts revenue only
  assert.equal(baRow.suppressed, false)
  assert.equal(baRow.revenueSuppressed, true)
  assert.equal(baRow.netRevenueMinor, null)

  // Immature cohort 2026-12-30 has D1 populated, D7/D30 pending (null)
  const newCohort = report.cohorts.find((c) => c.cohortDay === '2026-12-30')
  assert.ok(newCohort.d1)
  assert.equal(newCohort.d7, null)
  assert.equal(newCohort.d30, null)
  assert.equal(newCohort.ltvD7Minor, null)
})

test('controlled local experiments block unquoted prices/advantages and SRM detects skew', () => {
  const validExp = DEFAULT_EXPERIMENTS[0]
  assert.equal(validateExperimentDefinition(validExp).valid, true)

  const priceExp = {
    ...validExp,
    id: 'bad-price-test',
    variants: [
      { id: 'control', label: 'A', weightBps: 5000, params: { badge: 'Save €2.00' } },
      { id: 'test', label: 'B', weightBps: 5000, params: { discountPct: 20 } },
    ],
  }
  const check = validateExperimentDefinition(priceExp)
  assert.equal(check.valid, false)
  assert.ok(check.errors.length >= 2)
  assert.equal(assignLocalExperiment(priceExp, { consent: true, subjectKey: 'loc_1234abcd' }).reason, 'invalid_definition')

  // Deterministic assignment when consent is ON, control when OFF
  const off = assignLocalExperiment(validExp, { consent: false, subjectKey: 'loc_1234abcd', now: Date.parse('2026-12-31T00:00:00Z') })
  assert.equal(off.enrolled, false)
  assert.equal(off.reason, 'consent_off')
  const a = assignLocalExperiment(validExp, { consent: true, subjectKey: 'loc_1234abcd', now: Date.parse('2026-12-31T00:00:00Z') })
  const b = assignLocalExperiment(validExp, { consent: true, subjectKey: 'loc_1234abcd', now: Date.parse('2026-12-31T00:00:00Z') })
  assert.equal(a.enrolled, true)
  assert.equal(a.variantId, b.variantId)

  // SRM balanced vs skewed
  const okSrm = checkSampleRatioMismatch({ control: 502, treatment: 498 }, { control: 5000, treatment: 5000 })
  assert.equal(okSrm.srmDetected, false)
  const badSrm = checkSampleRatioMismatch({ control: 620, treatment: 380 }, { control: 5000, treatment: 5000 })
  assert.equal(badSrm.srmDetected, true)
})

test('mock fixture and offline HTML dashboard enforce CSP, explicit mock banner and zero external URLs', () => {
  const fixture = buildMockFixture({ seed: 20261231 })
  assert.equal(fixture.schema, FIXTURE_SCHEMA)
  assert.equal(fixture.isMockFixture, true)

  const bundle = analyzeDataset(fixture)
  assert.ok(bundle.ingestSummary.duplicates >= 3)
  assert.ok(bundle.ingestSummary.rejected >= 2)
  assert.ok(bundle.reports.production.integrity.unpricedTransactions >= 2)
  assert.ok(bundle.reports.production.integrity.commerceByEnvironment.sandbox > 0)
  assert.equal(bundle.reports.sandbox.meta.environment, 'sandbox')
  assert.notEqual(bundle.reports.production.summary.grossMinor, bundle.reports.sandbox.summary.grossMinor)

  // Country IS primary suppressed, SI secondary differencing guard
  const isSlice = bundle.reports.production.breakdowns.country.find((r) => r.key === 'IS')
  const siSlice = bundle.reports.production.breakdowns.country.find((r) => r.key === 'SI')
  assert.equal(isSlice.suppressionReason, 'below_privacy_threshold')
  assert.equal(siSlice.suppressionReason, 'secondary_differencing_guard')

  const html = renderDashboardHtml(bundle)
  assert.ok(html.includes("default-src 'none'"))
  assert.ok(html.includes('MOCK FIXTURE'))
  assert.equal(/https?:\/\//i.test(html.replaceAll('http://www.w3.org/2000/svg', '')), false)
})
