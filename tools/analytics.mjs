import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { rng, utcDate } from '../packages/game-core/common.ts'
import { seasonSku } from '../packages/game-core/seasons.ts'
import {
  CLIENT_EVENTS,
  DATASET_SCHEMA,
  DEFAULT_EXPERIMENTS,
  FIXTURE_SCHEMA,
  LOCAL_EXPORT_SCHEMA,
  assignLocalExperiment,
  computeAnalyticsReport,
  createCommerceLedger,
  ingestVerifiedCommerce,
  isClientEventName,
  sanitizeTrackDetails,
} from '../packages/game-core/analytics.ts'

const DAY_MS = 86_400_000
const COSMETIC_SKUS = [
  { sku: 'starter', grossMinor: 199, usdCents: 217 },
  { sku: 'divine-knight', grossMinor: 999, usdCents: 1089 },
  { sku: 'divine-mage', grossMinor: 999, usdCents: 1089 },
  { sku: 'divine-rogue', grossMinor: 999, usdCents: 1089 },
  { sku: 'divine-barbarian', grossMinor: 999, usdCents: 1089 },
  { sku: 'capital-sun', grossMinor: 1499, usdCents: 1634 },
  { sku: 'capital-moon', grossMinor: 1499, usdCents: 1634 },
]
const SUB_SKUS = [
  { sku: 'plus-month', grossMinor: 499, usdCents: 544, billingPeriod: 'P1M' },
  { sku: 'plus-year', grossMinor: 2999, usdCents: 3269, billingPeriod: 'P1Y' },
]
const ALL_GAMES = ['scale', 'nobody', 'lockpick', 'perfect', 'line', 'top', 'touchdown', 'lasso']

function addUtcDays(day, delta) {
  return utcDate(Date.parse(day + 'T00:00:00Z') + delta * DAY_MS)
}

function pickWeighted(rand, items) {
  const total = items.reduce((acc, item) => acc + item.w, 0)
  let x = rand() * total
  for (const item of items) {
    x -= item.w
    if (x <= 0) return item.v
  }
  return items[items.length - 1].v
}

export function buildMockFixture({ seed = 20261231, asOf = Date.parse('2026-12-31T00:00:00Z') } = {}) {
  const rand = rng(seed)
  const asOfDay = utcDate(asOf)
  const cohortDaysCount = 42
  const startDay = addUtcDays(asOfDay, -cohortDaysCount)
  const exp = DEFAULT_EXPERIMENTS[0]
  const exp2 = DEFAULT_EXPERIMENTS[1]

  const actors = []
  const clientEvents = []
  const commerceInputs = []
  let txCounter = 1
  let actorCounter = 1

  const nextActorKey = (prefix = 'p') => `${prefix}_${String(actorCounter++).padStart(4, '0')}`
  const nextTxId = (env) => `${env === 'sandbox' ? 'sbx' : 'tx'}_${seed}_${String(txCounter++).padStart(5, '0')}`

  const countryWeights = [
    { v: 'BA', w: 28 },
    { v: 'HR', w: 22 },
    { v: 'RS', w: 18 },
    { v: 'DE', w: 14 },
    { v: 'US', w: 11 },
    { v: 'GB', w: 7 },
  ]
  const sourceWeights = [
    { v: 'organic', w: 38 },
    { v: 'challenge', w: 24 },
    { v: 'invite', w: 15 },
    { v: 'direct', w: 13 },
    { v: 'store', w: 10 },
  ]
  const platformWeights = [
    { v: 'web', w: 46 },
    { v: 'android', w: 30 },
    { v: 'ios', w: 24 },
  ]
  const modeWeights = [
    { v: 'daily', w: 34 },
    { v: 'endless', w: 31 },
    { v: 'duel', w: 16 },
    { v: 'war', w: 11 },
    { v: 'siege', w: 8 },
  ]
  const localeForCountry = {
    BA: 'bs',
    HR: 'hr',
    RS: 'sr',
    SI: 'hr',
    IS: 'en',
    DE: 'en',
    US: 'en',
    GB: 'en',
  }

  for (let d = 0; d < cohortDaysCount; d++) {
    const cohortDay = addUtcDays(startDay, d)
    const cohortStartMs = Date.parse(cohortDay + 'T00:00:00Z')
    const maxAge = Math.max(0, cohortDaysCount - d)
    // Two deliberately small cohorts show privacy suppression cleanly in the cohort table.
    const size = d === 5 ? 14 : d === 29 ? 16 : 22 + Math.floor(rand() * 7)

    for (let i = 0; i < size; i++) {
      const actorKey = nextActorKey('p')
      const firstSeenAt = cohortStartMs + Math.floor(rand() * 20 * 3_600_000)
      const country = pickWeighted(rand, countryWeights)
      const source = pickWeighted(rand, sourceWeights)
      const platform = pickWeighted(rand, platformWeights)
      const mode = pickWeighted(rand, modeWeights)
      const locale = localeForCountry[country] ?? 'en'
      const game = ALL_GAMES[Math.floor(rand() * ALL_GAMES.length)]

      const activeDays = [cohortDay]
      for (let age = 1; age <= maxAge; age++) {
        const day = addUtcDays(cohortDay, age)
        if (day > asOfDay) break
        const p = age === 1 ? 0.44 : age === 7 ? 0.23 : age === 30 ? 0.12 : Math.max(0.05, 0.36 * Math.pow(age, -0.45))
        if (rand() < p) activeDays.push(day)
      }

      const exp1Assign = assignLocalExperiment(exp, { consent: true, subjectKey: actorKey, now: firstSeenAt })
      const exp2Assign = assignLocalExperiment(exp2, { consent: true, subjectKey: actorKey, now: firstSeenAt })
      const experiments = {
        [exp.id]: exp1Assign.variantId,
        [exp2.id]: exp2Assign.variantId,
      }

      actors.push({
        actorKey,
        cohortDay,
        firstSeenAt,
        activeDays,
        country,
        source,
        platform,
        mode,
        locale,
        experiments,
      })

      const isTryBoost = exp1Assign.variantId === 'try-on-first'
      const pushEvent = (name, offsetMs, extra = {}) => {
        const at = Math.min(asOf - 1000, firstSeenAt + offsetMs)
        clientEvents.push({
          actorKey,
          at,
          name,
          ...sanitizeTrackDetails({ game, mode, platform, locale, country, source, ...extra }),
        })
      }

      if (rand() < 0.88) {
        pushEvent('first_round_completed', 90_000)
        if (rand() < 0.72) pushEvent('first_capture', 150_000)
        if (rand() < 0.56) pushEvent('second_round_started', 240_000)
        if (rand() < 0.39) pushEvent('first_chest_opened', 620_000)
      }

      const openedShop = rand() < 0.48
      if (openedShop) {
        const chosenCosmetic = COSMETIC_SKUS[Math.floor(rand() * COSMETIC_SKUS.length)]
        const browseProduct = pickWeighted(rand, [
          { v: chosenCosmetic.sku, w: 62 },
          { v: 'season', w: 18 },
          { v: 'plus-month', w: 13 },
          { v: 'plus-year', w: 7 },
        ])
        pushEvent('shop_opened', 900_000, { product: browseProduct })
        pushEvent('offer_viewed', 960_000, { product: browseProduct })
        if (rand() < (isTryBoost ? 0.62 : 0.44)) {
          pushEvent('cosmetic_previewed', 1_010_000, { product: chosenCosmetic.sku })
          if (rand() < (isTryBoost ? 0.78 : 0.66)) {
            pushEvent('try_on_completed', 1_080_000, { product: chosenCosmetic.sku })
          }
        }
        const checkoutRoll = rand()
        if (checkoutRoll < (isTryBoost ? 0.31 : 0.25)) {
          pushEvent('checkout_started', 1_260_000, { product: browseProduct })
          if (rand() < 0.52) pushEvent('account_connection_started', 1_310_000, { product: browseProduct })
          if (rand() < 0.38) {
            pushEvent('checkout_cancelled', 1_450_000, { product: browseProduct })
          } else {
            // Verified server purchase (separate from client events!)
            const delayMs = Math.floor((0.5 + rand() * Math.min(18, Math.max(1, maxAge * 0.8))) * DAY_MS)
            const buyAt = Math.min(asOf - 60_000, firstSeenAt + delayMs)
            const passSku = seasonSku(buyAt)
            let purchaseSpec
            if (browseProduct === 'season') {
              purchaseSpec = { sku: passSku, grossMinor: 599, usdCents: 653, billingPeriod: null }
            } else if (browseProduct === 'plus-month') {
              purchaseSpec = { sku: 'plus-month', grossMinor: 499, usdCents: 544, billingPeriod: 'P1M' }
            } else if (browseProduct === 'plus-year') {
              purchaseSpec = { sku: 'plus-year', grossMinor: 2999, usdCents: 3269, billingPeriod: 'P1Y' }
            } else {
              purchaseSpec = { ...chosenCosmetic, billingPeriod: null }
            }
            const txId = nextTxId('production')
            const grossMinor = purchaseSpec.grossMinor
            const netMinor = Math.round(grossMinor * 0.85)
            commerceInputs.push({
              transactionId: txId,
              actorKey,
              environment: 'production',
              source: 'revenuecat_server_lookup',
              verifiedByServer: true,
              kind: 'purchase',
              sku: purchaseSpec.sku,
              occurredAt: buyAt,
              grossMinor,
              netMinor,
              currency: 'EUR',
              usdCents: purchaseSpec.usdCents,
              billingPeriod: purchaseSpec.billingPeriod,
              platform,
              country,
              sourceChannel: source,
              mode,
              cohortDay,
            })

            // Cosmetic equip within 7 days for usage7d metric
            if (
              (purchaseSpec.sku === 'starter' ||
                purchaseSpec.sku.startsWith('divine-') ||
                purchaseSpec.sku.startsWith('capital-')) &&
              rand() < 0.78
            ) {
              const equipAt = Math.min(asOf - 1000, buyAt + Math.floor((0.1 + rand() * 4.5) * DAY_MS))
              clientEvents.push({
                actorKey,
                at: equipAt,
                name: 'cosmetic_equipped',
                ...sanitizeTrackDetails({ product: purchaseSpec.sku, mode, platform, locale, country, source }),
              })
            }

            // Refund ~6%
            if (rand() < 0.065) {
              const refundAt = Math.min(asOf - 500, buyAt + Math.floor((0.5 + rand() * 5) * DAY_MS))
              commerceInputs.push({
                transactionId: txId + ':refund',
                actorKey,
                environment: 'production',
                source: 'revenuecat_verified_webhook',
                verifiedByServer: true,
                kind: 'refund',
                sku: purchaseSpec.sku,
                occurredAt: refundAt,
                grossMinor,
                netMinor,
                currency: 'EUR',
                usdCents: purchaseSpec.usdCents,
                billingPeriod: purchaseSpec.billingPeriod,
                platform,
                country,
                sourceChannel: source,
                mode,
                cohortDay,
              })
            }

            // Monthly subscription renewal or cancellation if mature
            if (purchaseSpec.sku === 'plus-month' && buyAt + 30 * DAY_MS <= asOf) {
              if (rand() < 0.62) {
                commerceInputs.push({
                  transactionId: nextTxId('production') + ':ren',
                  actorKey,
                  environment: 'production',
                  source: 'revenuecat_verified_webhook',
                  verifiedByServer: true,
                  kind: 'renewal',
                  sku: 'plus-month',
                  occurredAt: buyAt + 30 * DAY_MS,
                  grossMinor: 499,
                  netMinor: Math.round(499 * 0.85),
                  currency: 'EUR',
                  usdCents: 544,
                  billingPeriod: 'P1M',
                  platform,
                  country,
                  sourceChannel: source,
                  mode,
                  cohortDay,
                })
              } else {
                commerceInputs.push({
                  transactionId: nextTxId('production') + ':can',
                  actorKey,
                  environment: 'production',
                  source: 'revenuecat_verified_webhook',
                  verifiedByServer: true,
                  kind: 'cancellation',
                  sku: 'plus-month',
                  occurredAt: buyAt + 19 * DAY_MS,
                  billingPeriod: 'P1M',
                  platform,
                  country,
                  sourceChannel: source,
                  mode,
                  cohortDay,
                })
              }
            }

            // Repeat purchase (~31%)
            if (rand() < 0.31) {
              const alt = COSMETIC_SKUS.find((c) => c.sku !== purchaseSpec.sku) ?? COSMETIC_SKUS[1]
              const secondAt = Math.min(asOf - 10_000, buyAt + Math.floor((1 + rand() * 8) * DAY_MS))
              commerceInputs.push({
                transactionId: nextTxId('production'),
                actorKey,
                environment: 'production',
                source: 'store_server_receipt',
                verifiedByServer: true,
                kind: 'purchase',
                sku: alt.sku,
                occurredAt: secondAt,
                grossMinor: alt.grossMinor,
                netMinor: Math.round(alt.grossMinor * 0.85),
                currency: 'EUR',
                usdCents: alt.usdCents,
                billingPeriod: null,
                platform,
                country,
                sourceChannel: source,
                mode,
                cohortDay,
              })
              if (rand() < 0.72) {
                clientEvents.push({
                  actorKey,
                  at: Math.min(asOf - 1000, secondAt + 4 * 3_600_000),
                  name: 'cosmetic_equipped',
                  ...sanitizeTrackDetails({ product: alt.sku, mode, platform, locale, country, source }),
                })
              }
            }
          }
        }
      }
    }
  }

  // Add 1 small suppressed country (IS: 7 players) + SI (24 players, next smallest -> secondary differencing guard!)
  for (const [country, count] of [
    ['IS', 7],
    ['SI', 24],
  ]) {
    const cohortDay = addUtcDays(asOfDay, -18)
    const firstSeenBase = Date.parse(cohortDay + 'T10:00:00Z')
    for (let i = 0; i < count; i++) {
      const actorKey = nextActorKey('reg')
      actors.push({
        actorKey,
        cohortDay,
        firstSeenAt: firstSeenBase + i * 3600_000,
        activeDays: [cohortDay, addUtcDays(cohortDay, 1), ...(rand() < 0.4 ? [addUtcDays(cohortDay, 7)] : [])],
        country,
        source: 'organic',
        platform: i % 2 === 0 ? 'web' : 'android',
        mode: 'daily',
        locale: country === 'SI' ? 'hr' : 'en',
      })
      clientEvents.push({
        actorKey,
        at: firstSeenBase + i * 3600_000 + 60_000,
        name: 'first_round_completed',
        game: 'scale',
        mode: 'daily',
        country,
      })
    }
  }

  // Add 6 verified gift_accepted ledger records
  for (let i = 0; i < 6; i++) {
    const receiver = actors[i * 15]
    const sender = actors[i * 15 + 1]
    commerceInputs.push({
      transactionId: `gift_${seed}_${i + 1}`,
      actorKey: receiver.actorKey,
      senderActorKey: sender.actorKey,
      environment: 'production',
      source: 'gift_server_ledger',
      verifiedByServer: true,
      kind: 'gift_accepted',
      sku: i % 2 === 0 ? 'starter' : 'divine-mage',
      occurredAt: Math.min(asOf - 5000, receiver.firstSeenAt + 2 * DAY_MS),
      platform: receiver.platform,
      country: receiver.country,
      sourceChannel: receiver.source,
      cohortDay: receiver.cohortDay,
    })
  }

  // Add 2 verified unpriced server records (explicitly proving zero catalog price guessing!)
  for (let i = 0; i < 2; i++) {
    const actor = actors[100 + i * 7]
    commerceInputs.push({
      transactionId: `unpriced_${seed}_${i + 1}`,
      actorKey: actor.actorKey,
      environment: 'production',
      source: 'revenuecat_server_lookup',
      verifiedByServer: true,
      kind: 'purchase',
      sku: 'starter',
      occurredAt: Math.min(asOf - 2 * DAY_MS, actor.firstSeenAt + DAY_MS),
      grossMinor: null,
      currency: null,
      platform: actor.platform,
      country: actor.country,
      sourceChannel: actor.source,
      cohortDay: actor.cohortDay,
    })
  }

  // Duplicate webhook deliveries to demonstrate idempotency deduplication
  if (commerceInputs.length >= 4) {
    commerceInputs.push(structuredClone(commerceInputs[0]))
    commerceInputs.push(structuredClone(commerceInputs[2]))
    commerceInputs.push(structuredClone(commerceInputs[3]))
  }

  // Untrusted client-claimed purchase (must be rejected cleanly by ingest!)
  commerceInputs.push({
    transactionId: 'spoofed_client_1',
    actorKey: actors[0].actorKey,
    environment: 'production',
    source: 'client_event',
    verifiedByServer: false,
    kind: 'purchase',
    sku: 'capital-sun',
    occurredAt: asOf - 86_400_000,
    grossMinor: 1499,
    currency: 'EUR',
  })
  commerceInputs.push({ owned: ['divine-mage', 'starter'] })

  // Isolated sandbox environment transactions (never mixed into production KPIs!)
  for (let i = 0; i < 16; i++) {
    const actor = actors[i % 8]
    const spec = i % 3 === 0 ? SUB_SKUS[0] : COSMETIC_SKUS[i % COSMETIC_SKUS.length]
    const buyAt = asOf - (2 + i) * DAY_MS
    commerceInputs.push({
      transactionId: nextTxId('sandbox'),
      actorKey: actor.actorKey,
      environment: 'sandbox',
      source: 'revenuecat_verified_webhook',
      verifiedByServer: true,
      kind: 'purchase',
      sku: spec.sku,
      occurredAt: buyAt,
      grossMinor: spec.grossMinor,
      netMinor: Math.round(spec.grossMinor * 0.85),
      currency: 'EUR',
      usdCents: spec.usdCents,
      billingPeriod: spec.billingPeriod ?? null,
      platform: 'ios',
      country: 'DE',
      sourceChannel: 'direct',
      cohortDay: actor.cohortDay,
    })
  }

  return {
    schema: FIXTURE_SCHEMA,
    dataOrigin: 'mock_fixture',
    isMockFixture: true,
    generatedAt: asOf,
    asOf,
    seed,
    note: 'Synthetic mock fixture for offline dashboard verification only. Contains zero live player data, zero telemetry and zero credentials.',
    actors,
    clientEvents,
    commerceInputs,
    experiments: DEFAULT_EXPERIMENTS,
  }
}

export function analyzeDataset(dataset, options = {}) {
  if (!dataset || typeof dataset !== 'object') {
    throw new Error('Dataset must be a JSON object')
  }

  if (dataset.schema === LOCAL_EXPORT_SCHEMA) {
    const events = Array.isArray(dataset.events)
      ? dataset.events
          .filter((e) => e && typeof e === 'object' && isClientEventName(e.name) && Number.isFinite(e.at))
          .map((e) => ({
            actorKey: 'local_device',
            at: Math.floor(e.at),
            name: e.name,
            ...sanitizeTrackDetails(e),
          }))
      : []
    const asOf = Number.isFinite(dataset.exportedAt) ? dataset.exportedAt : Date.now()
    const day = utcDate(asOf)
    const activeDays = [...new Set(events.map((e) => utcDate(e.at)))].sort()
    const firstAt = events.length ? Math.min(...events.map((e) => e.at)) : asOf
    const localReport = computeAnalyticsReport({
      environment: 'local',
      asOf,
      dataOrigin: 'local_device_export',
      isMockFixture: false,
      privacyThreshold: 1,
      payerPrivacyThreshold: 1,
      actors: [
        {
          actorKey: 'local_device',
          cohortDay: activeDays[0] ?? day,
          firstSeenAt: firstAt,
          activeDays: activeDays.length ? activeDays : [day],
        },
      ],
      clientEvents: events,
      commerceEvents: [],
      ingestSummary: { accepted: 0, duplicates: 0, rejected: 0, byEnvironment: { production: 0, sandbox: 0 } },
      experiments: DEFAULT_EXPERIMENTS,
    })
    return {
      meta: {
        schema: LOCAL_EXPORT_SCHEMA,
        dataOrigin: 'local_device_export',
        isMockFixture: false,
        asOf,
        note: 'Single-device opt-in local export. Commerce revenue, retention cohorts and multi-player ratios require trusted server aggregates.',
      },
      ingestSummary: { input: 0, accepted: 0, duplicates: 0, rejected: 0, byEnvironment: { production: 0, sandbox: 0 } },
      reports: {
        production: null,
        sandbox: null,
        local: localReport,
      },
    }
  }

  const isMock = dataset.schema === FIXTURE_SCHEMA || dataset.isMockFixture === true
  const dataOrigin = isMock ? 'mock_fixture' : 'private_dataset'
  const asOf = Number.isFinite(options.asOf) ? options.asOf : Number.isFinite(dataset.asOf) ? dataset.asOf : Date.now()
  const ledger = createCommerceLedger()
  const ingest = ingestVerifiedCommerce(ledger, Array.isArray(dataset.commerceInputs) ? dataset.commerceInputs : [])
  const shared = {
    asOf,
    dataOrigin,
    isMockFixture: isMock,
    privacyThreshold: options.privacyThreshold,
    payerPrivacyThreshold: options.payerPrivacyThreshold,
    actors: Array.isArray(dataset.actors) ? dataset.actors : [],
    clientEvents: Array.isArray(dataset.clientEvents) ? dataset.clientEvents : [],
    commerceEvents: ledger.events,
    ingestSummary: {
      accepted: ingest.counts.accepted,
      duplicates: ingest.counts.duplicates,
      rejected: ingest.counts.rejected,
      byEnvironment: ingest.counts.byEnvironment,
    },
    experiments: Array.isArray(dataset.experiments) ? dataset.experiments : DEFAULT_EXPERIMENTS,
  }

  return {
    meta: {
      schema: isMock ? FIXTURE_SCHEMA : DATASET_SCHEMA,
      dataOrigin,
      isMockFixture: isMock,
      asOf,
      note: dataset.note ?? (isMock ? 'Synthetic mock fixture.' : 'Private verified analytics dataset.'),
    },
    ingestSummary: ingest.counts,
    rejections: ingest.rejected,
    reports: {
      production: computeAnalyticsReport({ ...shared, environment: 'production' }),
      sandbox: computeAnalyticsReport({ ...shared, environment: 'sandbox' }),
      local: null,
    },
  }
}

function escapeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export function renderDashboardHtml(bundle) {
  const safePayload = escapeJsonForScript(bundle)
  const isMock = bundle?.meta?.isMockFixture === true
  const initialEnv = bundle?.reports?.production
    ? 'production'
    : bundle?.reports?.sandbox
      ? 'sandbox'
      : 'local'
  const bannerText = isMock
    ? 'MOCK FIXTURE · SYNTHETIC SAMPLE DATA — NOT LIVE TELEMETRY · ZERO NETWORK'
    : bundle?.meta?.dataOrigin === 'local_device_export'
      ? 'LOCAL DEVICE EXPORT · SINGLE DEVICE OPT-IN LOG — NO SERVER COMMERCE DATA'
      : 'PRIVATE VERIFIED DATASET · OFFLINE REPORT — ZERO NETWORK'

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:;">
<title>Witlands Private Analytics</title>
<style>
:root{
  --bg:#0C1C36;
  --bg-elev:#102546;
  --surface:#142E54;
  --surface-alt:#193A68;
  --border:#2B4E7A;
  --ink:#EFF5FC;
  --muted:#AFC8E4;
  --gold:#FFC21A;
  --gold-ink:#101A2B;
  --mint:#19C398;
  --coral:#FF6B5A;
  --sky:#63B3FF;
  --chip:#1D3E6E;
  --banner-bg:#FFC21A;
  --banner-ink:#101A2B;
  --banner-local-bg:#19C398;
  --banner-local-ink:#08211B;
  --shadow:0 8px 24px rgba(3,10,24,0.34);
}
html[data-theme="light"]{
  --bg:#F4F1EA;
  --bg-elev:#FFFFFF;
  --surface:#FFFFFF;
  --surface-alt:#ECE7DC;
  --border:#C8C0B0;
  --ink:#101A2B;
  --muted:#475B75;
  --gold:#9E6500;
  --gold-ink:#FFFFFF;
  --mint:#0B7A5E;
  --coral:#B83022;
  --sky:#155EA6;
  --chip:#EAE5D9;
  --banner-bg:#FFC21A;
  --banner-ink:#101A2B;
  --banner-local-bg:#0B7A5E;
  --banner-local-ink:#FFFFFF;
  --shadow:0 4px 16px rgba(16,26,43,0.08);
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:'Segoe UI',system-ui,-apple-system,BlinkMacSystemFont,sans-serif;line-height:1.45;font-size:15px;-webkit-text-size-adjust:100%}
body{overflow-x:hidden;min-height:100vh}
.num{font-variant-numeric:tabular-nums}
.banner{width:100%;padding:10px 14px;background:var(--banner-bg);color:var(--banner-ink);font-weight:800;font-size:0.82rem;letter-spacing:0.04em;text-align:center;border-bottom:2px solid rgba(16,26,43,0.22);word-break:break-word}
.banner.local{background:var(--banner-local-bg);color:var(--banner-local-ink)}
.banner.private{background:#1D4F8A;color:#FFFFFF}
main{max-width:1320px;margin:0 auto;padding:16px 14px 48px}
header.top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px}
.brand h1{margin:0;font-size:clamp(1.35rem,3vw,1.95rem);line-height:1.15;letter-spacing:-0.015em}
.brand p{margin:4px 0 0;color:var(--muted);font-size:0.9rem;max-width:65ch}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button,.file-label{appearance:none;cursor:pointer;border:1.5px solid var(--border);background:var(--surface);color:var(--ink);border-radius:10px;padding:8px 12px;font-weight:700;font-size:0.84rem;min-height:40px;display:inline-flex;align-items:center;justify-content:center;gap:6px}
@media(max-width:420px){button,.file-label{padding:7px 10px;font-size:0.8rem;min-height:38px}}
button:hover,.file-label:hover{background:var(--surface-alt);border-color:var(--sky)}
button:focus-visible,.file-label:focus-within{outline:3px solid var(--gold);outline-offset:2px}
button[aria-pressed="true"],button.active{background:var(--gold);color:var(--gold-ink);border-color:var(--gold)}
button:disabled{opacity:0.45;cursor:not-allowed}
.file-input{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.strip{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;padding:10px 12px;border-radius:12px;background:var(--surface);border:1px solid var(--border);font-size:0.82rem;color:var(--muted)}
.pill{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:var(--chip);border:1px solid var(--border);color:var(--ink);font-weight:700;font-size:0.77rem;white-space:nowrap}
.pill.ok{border-color:var(--mint);color:var(--mint)}
.pill.warn{border-color:var(--coral);color:var(--coral)}
.pill.gold{border-color:var(--gold);color:var(--gold)}
.kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:18px}
@media(max-width:1024px){.kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){.kpi-grid{grid-template-columns:minmax(0,1fr)}}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:14px;box-shadow:var(--shadow);min-width:0}
.kpi-label{font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted);margin-bottom:4px}
.kpi-value{font-size:clamp(1.35rem,2.4vw,1.75rem);font-weight:800;line-height:1.15;color:var(--ink)}
.kpi-sub{margin-top:5px;font-size:0.82rem;color:var(--muted)}
section{margin-bottom:20px}
section h2{margin:0 0 8px;font-size:1.15rem;letter-spacing:-0.01em}
.section-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}
.section-note{margin:0 0 10px;color:var(--muted);font-size:0.86rem}
.two-col{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:14px;margin-bottom:20px}
@media(max-width:960px){.two-col{grid-template-columns:minmax(0,1fr)}}
.table-wrap{width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;border-radius:10px;border:1px solid var(--border)}
table{width:100%;border-collapse:collapse;font-size:0.84rem;min-width:560px}
th,td{padding:8px 10px;text-align:left;border-bottom:1px solid var(--border);vertical-align:middle}
th{background:var(--bg-elev);color:var(--muted);font-weight:700;font-size:0.76rem;text-transform:uppercase;letter-spacing:0.04em;white-space:nowrap}
tr:last-child td{border-bottom:none}
td.r,th.r{text-align:right}
.muted{color:var(--muted)}
.tag-sup{display:inline-block;padding:2px 7px;border-radius:6px;background:rgba(255,107,90,0.14);color:var(--coral);border:1px solid rgba(255,107,90,0.4);font-size:0.74rem;font-weight:700}
.tag-pend{display:inline-block;padding:2px 7px;border-radius:6px;background:var(--chip);color:var(--muted);border:1px solid var(--border);font-size:0.74rem;font-weight:600}
.heat-cell{border-radius:6px;padding:3px 6px;display:inline-block;min-width:50px;text-align:right;font-weight:700}
.svg-wrap{width:100%;overflow-x:auto}
svg text{font-family:inherit}
.exp-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
@media(max-width:860px){.exp-grid{grid-template-columns:minmax(0,1fr)}}
.bar-row{display:grid;grid-template-columns:130px minmax(0,1fr) 74px;gap:8px;align-items:center;margin-bottom:7px;font-size:0.82rem}
@media(max-width:440px){.bar-row{grid-template-columns:96px minmax(0,1fr) 64px;gap:6px}}
.bar-track{height:12px;border-radius:999px;background:var(--chip);overflow:hidden;border:1px solid var(--border)}
.bar-fill{height:100%;border-radius:999px;background:var(--sky)}
.bar-fill.mint{background:var(--mint)}
.bar-fill.gold{background:var(--gold)}
.error-box{margin-top:8px;padding:10px 12px;border-radius:10px;border:1px solid var(--coral);background:rgba(255,107,90,0.12);color:var(--coral);font-size:0.84rem;display:none}
footer{margin-top:24px;padding-top:14px;border-top:1px solid var(--border);color:var(--muted);font-size:0.82rem}
</style>
</head>
<body>
<div id="origin-banner" class="banner${isMock ? '' : bundle?.meta?.dataOrigin === 'local_device_export' ? ' local' : ' private'}" role="status" aria-live="polite">${bannerText}</div>
<main>
  <header class="top">
    <div class="brand">
      <h1>Witlands Private Conversion Analytics</h1>
      <p id="subtitle">Offline read-only analysis. Opt-in client events and verified server commerce stay strictly separated.</p>
    </div>
    <div class="controls">
      <div class="tabs" id="env-tabs" role="group" aria-label="Environment" style="margin:0">
        <button type="button" id="env-production" data-env="production" aria-pressed="${initialEnv === 'production'}">Production</button>
        <button type="button" id="env-sandbox" data-env="sandbox" aria-pressed="${initialEnv === 'sandbox'}">Sandbox</button>
        <button type="button" id="env-local" data-env="local" aria-pressed="${initialEnv === 'local'}">Local Opt-in</button>
      </div>
      <button type="button" id="theme-toggle" aria-pressed="false">Light mode</button>
      <label class="file-label" tabindex="0">Load JSON<input class="file-input" id="file-loader" type="file" accept=".json,application/json"></label>
      <button type="button" id="download-json">Export JSON</button>
    </div>
  </header>
  <div id="load-error" class="error-box" role="alert"></div>
  <div id="integrity-strip" class="strip"></div>
  <div id="kpi-grid" class="kpi-grid"></div>

  <section class="card">
    <div class="section-head">
      <h2>12-Event Client Funnel &amp; Verified Server Commerce</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <span class="pill">Client opt-in (12)</span>
        <span class="pill ok">Trusted server only (verified)</span>
      </div>
    </div>
    <p class="section-note">Distinct players per step. Client events never prove revenue, price, or refunds.</p>
    <div id="funnel-chart" class="svg-wrap"></div>
  </section>

  <div class="two-col">
    <section class="card" style="margin:0">
      <div class="section-head">
        <h2>Collection Revenue Share</h2>
        <span class="pill gold" id="currency-pill">EUR</span>
      </div>
      <p class="section-note">Net verified receipts (gross minus verified refunds). Unpriced transactions stay excluded.</p>
      <div id="collection-bars"></div>
    </section>
    <section class="card" style="margin:0">
      <div class="section-head">
        <h2>Privacy-Guarded Breakdowns</h2>
      </div>
      <div class="tabs" role="tablist" aria-label="Breakdown dimension">
        <button type="button" role="tab" data-dim="country" aria-selected="true" class="active">Country</button>
        <button type="button" role="tab" data-dim="source" aria-selected="false">Source</button>
        <button type="button" role="tab" data-dim="platform" aria-selected="false">Platform</button>
        <button type="button" role="tab" data-dim="mode" aria-selected="false">Mode</button>
      </div>
      <div class="table-wrap" id="dimension-table"></div>
    </section>
  </div>

  <section class="card">
    <div class="section-head">
      <h2>Product Performance &amp; 7-Day Cosmetic Usage</h2>
    </div>
    <p class="section-note">7-day usage counts verified cosmetic buyers equipped within 7 days of purchase. Dated season SKUs roll up to <code>season</code>. Cross-SKU repeat buyers are counted in <code>second_purchase_verified</code>.</p>
    <div class="table-wrap" id="product-table"></div>
  </section>

  <section class="card">
    <div class="section-head">
      <h2>Retention &amp; Cohort LTV</h2>
    </div>
    <p class="section-note">Maturity-gated UTC cohorts. Cells show Pending before day N completes and Suppressed below k-anonymity thresholds.</p>
    <div class="table-wrap" id="cohort-table"></div>
  </section>

  <section class="card">
    <div class="section-head">
      <h2>Controlled Opt-in Local Experiments</h2>
      <span class="pill ok">No Unquoted Price Guard</span>
    </div>
    <p class="section-note">Assignments run locally only when consent is active, using an ephemeral salt deleted on withdrawal.</p>
    <div id="experiments-grid" class="exp-grid"></div>
  </section>

  <footer id="footer-notes"></footer>
</main>
<script type="application/json" id="analytics-data">${safePayload}</script>
<script>
(function(){
  'use strict';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var data = JSON.parse(document.getElementById('analytics-data').textContent);
  var state = { env: '${initialEnv}', dim: 'country', theme: 'dark' };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function(k) {
        if (k === 'className') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (attrs[k] !== undefined && attrs[k] !== null) node.setAttribute(k, String(attrs[k]));
      });
    }
    if (children) {
      children.forEach(function(c) {
        if (c === null || c === undefined) return;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return node;
  }
  function svgEl(tag, attrs, text) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function(k) {
        if (attrs[k] !== undefined && attrs[k] !== null) node.setAttribute(k, String(attrs[k]));
      });
    }
    if (text !== undefined) node.textContent = String(text);
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function fmtPct(v) { return v === null || v === undefined ? '—' : (v * 100).toFixed(1) + '%'; }
  function fmtInt(v) { return v === null || v === undefined ? '—' : Math.round(v).toLocaleString('en-US'); }
  function fmtMoney(minor, currency) {
    if (minor === null || minor === undefined) return '—';
    var sign = minor < 0 ? '-' : '';
    var digits = /^[A-Z]{3}$/.test(currency) ? new Intl.NumberFormat('en', {style:'currency', currency:currency}).resolvedOptions().maximumFractionDigits : 2;
    var abs = Math.abs(minor) / Math.pow(10, digits);
    var sym = currency === 'EUR' ? '€' : currency === 'USD' ? '$' : currency === 'GBP' ? '£' : (currency ? currency + ' ' : '');
    return sign + sym + abs.toFixed(digits);
  }
  function fmtDuration(ms) {
    if (ms === null || ms === undefined) return '—';
    var mins = ms / 60000;
    if (mins < 60) return Math.round(mins) + 'm';
    var hrs = mins / 60;
    if (hrs < 48) return hrs.toFixed(1) + 'h';
    return (hrs / 24).toFixed(1) + 'd';
  }
  function activeReport() {
    var r = data.reports && data.reports[state.env];
    if (r) return r;
    if (data.reports && data.reports.production) { state.env = 'production'; return data.reports.production; }
    if (data.reports && data.reports.sandbox) { state.env = 'sandbox'; return data.reports.sandbox; }
    if (data.reports && data.reports.local) { state.env = 'local'; return data.reports.local; }
    return null;
  }

  function renderBanner() {
    var b = document.getElementById('origin-banner');
    var m = data.meta || {};
    if (m.isMockFixture) {
      b.className = 'banner';
      b.textContent = 'MOCK FIXTURE · SYNTHETIC SAMPLE DATA — NOT LIVE TELEMETRY · ZERO NETWORK';
    } else if (m.dataOrigin === 'local_device_export') {
      b.className = 'banner local';
      b.textContent = 'LOCAL DEVICE EXPORT · SINGLE DEVICE OPT-IN LOG — NO SERVER COMMERCE DATA';
    } else {
      b.className = 'banner private';
      b.textContent = 'PRIVATE VERIFIED DATASET · OFFLINE REPORT — ZERO NETWORK';
    }
    ['production', 'sandbox', 'local'].forEach(function(env) {
      var btn = document.getElementById('env-' + env);
      var exists = !!(data.reports && data.reports[env]);
      btn.disabled = !exists;
      btn.setAttribute('aria-pressed', state.env === env ? 'true' : 'false');
    });
  }

  function renderIntegrity(r) {
    var wrap = document.getElementById('integrity-strip');
    clear(wrap);
    var ig = r.integrity;
    wrap.appendChild(el('span', { className: 'pill gold', text: 'Env: ' + r.meta.environment }));
    wrap.appendChild(el('span', { className: 'pill', text: 'As of: ' + r.meta.asOfDay + ' UTC' }));
    wrap.appendChild(el('span', { className: 'pill', text: 'Privacy k=' + r.meta.privacyThreshold + ' / payers=' + r.meta.payerPrivacyThreshold }));
    wrap.appendChild(el('span', { className: 'pill ok', text: 'Accepted: ' + fmtInt(ig.ingestAccepted) }));
    wrap.appendChild(el('span', { className: 'pill', text: 'Idempotent dupes skipped: ' + fmtInt(ig.ingestDuplicates) }));
    wrap.appendChild(el('span', { className: ig.ingestRejected > 0 ? 'pill warn' : 'pill', text: 'Untrusted rejected: ' + fmtInt(ig.ingestRejected) }));
    wrap.appendChild(el('span', { className: ig.unpricedTransactions > 0 ? 'pill warn' : 'pill', text: 'Unpriced (no guessing): ' + fmtInt(ig.unpricedTransactions) }));
    wrap.appendChild(el('span', { className: 'pill', text: 'Split prod=' + ig.commerceByEnvironment.production + ' / sbx=' + ig.commerceByEnvironment.sandbox }));
    if (ig.giftsAccepted > 0) wrap.appendChild(el('span', { className: 'pill ok', text: 'Gifts accepted: ' + ig.giftsAccepted }));
    document.getElementById('currency-pill').textContent = r.meta.currency || 'N/A';
  }

  function renderKpis(r) {
    var grid = document.getElementById('kpi-grid');
    clear(grid);
    var s = r.summary;
    var cur = r.meta.currency;
    var retentionDays = [1,7,30,90].map(function(n){ return s.retention['d'+n]; });
    var cards = [
      ['Players & Avg DAU', fmtInt(s.players), 'Avg DAU ' + s.avgDau.toFixed(1) + ' across ' + s.activeDaysCount + ' days'],
      ['Retention D1 / D7 / D30 / D90',
        retentionDays.map(function(m){ return !m || m.suppressed ? '—' : fmtPct(m.rate); }).join(' / '),
        'Eligible ' + retentionDays.map(function(m){ return !m || m.suppressed ? '—' : m.eligible; }).join(' / ')],
      ['First Conversion', fmtPct(s.firstConversion.rate), fmtInt(s.firstConversion.payers) + ' payers · Median ' + fmtDuration(s.timeToFirstConversionMs.medianMs)],
      ['Repeat Conversion', fmtPct(s.repeatConversion.rate), fmtInt(s.repeatConversion.repeatPayers) + ' second_purchase_verified'],
      ['Net Verified Revenue', fmtMoney(s.netRevenueMinor, cur), 'Gross ' + fmtMoney(s.grossMinor, cur) + ' · Refunded ' + fmtMoney(s.refundedMinor, cur)],
      ['ARPDAU / ARPPU / RPI', fmtMoney(s.arpdauNetMinor, cur) + ' · ' + fmtMoney(s.arppuNetMinor, cur) + ' · ' + fmtMoney(s.rpiNetMinor, cur), 'Net per active day · payer · player'],
      ['Subscription Renewal', fmtPct(s.renewal.renewalRate), s.renewal.renewed + '/' + s.renewal.eligibleForRenewal + ' eligible · ' + s.renewal.cancelled + ' cancelled'],
      ['Refunds & 7d Usage', fmtPct(s.refund.refundRateByCount) + ' / ' + fmtPct(s.usage7d.rate), s.refund.refundCount + ' refunds · ' + s.usage7d.equippedWithin7d + '/' + s.usage7d.eligibleBuyers + ' equipped 7d'],
    ];
    cards.forEach(function(item) {
      grid.appendChild(el('div', { className: 'card' }, [
        el('div', { className: 'kpi-label', text: item[0] }),
        el('div', { className: 'kpi-value num', text: item[1] }),
        el('div', { className: 'kpi-sub num', text: item[2] }),
      ]));
    });
  }

  function renderFunnel(r) {
    var wrap = document.getElementById('funnel-chart');
    clear(wrap);
    var steps = r.funnel || [];
    if (!steps.length) { wrap.appendChild(el('p', { className: 'muted', text: 'No events recorded.' })); return; }
    var maxVal = Math.max(1, Math.max.apply(null, steps.map(function(s) { return s.distinctActors || s.count; })));
    var rowH = 26, padTop = 10, labelW = 198, rightW = 112, barMaxW = 360, width = labelW + barMaxW + rightW;
    var height = padTop + steps.length * rowH + 22;
    var svg = svgEl('svg', { viewBox: '0 0 ' + width + ' ' + height, width: '100%', style: 'max-width:960px;min-width:520px;display:block;height:auto', role: 'img', 'aria-label': 'Conversion funnel chart' });
    var divided = false;
    steps.forEach(function(step, i) {
      var y = padTop + i * rowH + (divided ? 14 : 0);
      if (step.layer === 'verified_server' && !divided) {
        divided = true;
        var sepY = padTop + i * rowH + 4;
        svg.appendChild(svgEl('line', { x1: 0, x2: width, y1: sepY, y2: sepY, stroke: '#19C398', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
        y = padTop + i * rowH + 14;
      }
      var val = step.distinctActors > 0 ? step.distinctActors : step.count;
      var bw = Math.max(val > 0 ? 3 : 0, Math.round((val / maxVal) * barMaxW));
      var fill = step.layer === 'verified_server' ? 'var(--mint)' : 'var(--sky)';
      svg.appendChild(svgEl('text', { x: labelW - 10, y: y + 15, 'text-anchor': 'end', fill: 'var(--ink)', 'font-size': 11.5, 'font-weight': 600 }, step.name));
      svg.appendChild(svgEl('rect', { x: labelW, y: y + 3, width: barMaxW, height: 15, rx: 4, fill: 'var(--chip)' }));
      svg.appendChild(svgEl('rect', { x: labelW, y: y + 3, width: bw, height: 15, rx: 4, fill: fill }));
      var summary = val + ' (' + fmtPct(step.conversionFromStart) + ')';
      svg.appendChild(svgEl('text', { x: labelW + barMaxW + 8, y: y + 15, fill: 'var(--muted)', 'font-size': 11.5, 'font-weight': 700 }, summary));
    });
    wrap.appendChild(svg);
  }

  function renderCollections(r) {
    var wrap = document.getElementById('collection-bars');
    clear(wrap);
    var cols = (r.collections || []).slice().sort(function(a, b) { return (b.netRevenueMinor || 0) - (a.netRevenueMinor || 0); });
    var maxRev = Math.max(1, Math.max.apply(null, cols.map(function(c) { return Math.max(0, c.netRevenueMinor || 0); })));
    if (!cols.length) { wrap.appendChild(el('p', { className: 'muted', text: 'No collection rows.' })); return; }
    cols.forEach(function(c, i) {
      var pct = c.netRevenueMinor !== null && c.netRevenueMinor > 0 ? Math.round((c.netRevenueMinor / maxRev) * 100) : 0;
      var barClass = i === 0 ? 'bar-fill gold' : i === 1 ? 'bar-fill mint' : 'bar-fill';
      var valNode = c.suppressed
        ? el('span', { className: 'tag-sup', text: 'Suppressed' })
        : el('span', { className: 'num', style: 'text-align:right;font-weight:700', text: fmtMoney(c.netRevenueMinor, r.meta.currency) });
      wrap.appendChild(el('div', { className: 'bar-row' }, [
        el('span', { text: c.collection, style: 'font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }),
        el('div', { className: 'bar-track' }, [el('div', { className: barClass, style: 'width:' + pct + '%' })]),
        valNode,
      ]));
    });
    if (r.meta.currencyNote) wrap.appendChild(el('p', { className: 'section-note', style: 'margin-top:8px', text: r.meta.currencyNote }));
  }

  function renderDimensionTable(r) {
    var wrap = document.getElementById('dimension-table');
    clear(wrap);
    var rows = (r.breakdowns && r.breakdowns[state.dim]) || [];
    if (!rows.length) {
      wrap.appendChild(el('p', { className: 'muted', style: 'padding:12px;margin:0', text: 'No multi-player breakdown rows in this dataset.' }));
      return;
    }
    var table = el('table');
    table.appendChild(el('thead', null, [el('tr', null, [
      el('th', { text: state.dim }),
      el('th', { className: 'r', text: 'Players' }),
      el('th', { className: 'r', text: 'D1' }),
      el('th', { className: 'r', text: 'Conv' }),
      el('th', { className: 'r', text: 'Net Rev' }),
      el('th', { text: 'Privacy' }),
    ])]));
    var tbody = el('tbody');
    rows.forEach(function(row) {
      var badge = row.suppressed
        ? el('span', { className: 'tag-sup', text: row.suppressionReason === 'secondary_differencing_guard' ? 'Secondary guard' : 'Hidden (<' + r.meta.privacyThreshold + ')' })
        : row.revenueSuppressed
          ? el('span', { className: 'tag-sup', text: 'Payer guard' })
          : el('span', { className: 'pill ok', text: 'OK' });
      tbody.appendChild(el('tr', null, [
        el('td', { text: row.key, style: 'font-weight:700' }),
        el('td', { className: 'r num', text: row.suppressed ? '—' : fmtInt(row.actors) }),
        el('td', { className: 'r num', text: row.suppressed ? '—' : fmtPct(row.d1Rate) }),
        el('td', { className: 'r num', text: row.revenueSuppressed ? '—' : fmtPct(row.firstConversionRate) }),
        el('td', { className: 'r num', text: row.revenueSuppressed ? '—' : fmtMoney(row.netRevenueMinor, r.meta.currency) }),
        el('td', null, [badge]),
      ]));
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function renderProducts(r) {
    var wrap = document.getElementById('product-table');
    clear(wrap);
    var rows = r.products || [];
    if (!rows.length) {
      wrap.appendChild(el('p', { className: 'muted', style: 'padding:12px;margin:0', text: 'No verified product transactions in this dataset.' }));
      return;
    }
    var table = el('table');
    table.appendChild(el('thead', null, [el('tr', null, [
      el('th', { text: 'Product' }),
      el('th', { text: 'Collection' }),
      el('th', { className: 'r', text: 'Views' }),
      el('th', { className: 'r', text: 'Try-ons' }),
      el('th', { className: 'r', text: 'Verified Buys' }),
      el('th', { className: 'r', text: 'Same-SKU Rep' }),
      el('th', { className: 'r', text: 'Net Rev' }),
      el('th', { className: 'r', text: 'Refund %' }),
      el('th', { className: 'r', text: '7d Usage' }),
    ])]));
    var tbody = el('tbody');
    rows.forEach(function(p) {
      tbody.appendChild(el('tr', null, [
        el('td', { text: p.product, style: 'font-weight:700' }),
        el('td', { className: 'muted', text: p.collection }),
        el('td', { className: 'r num', text: fmtInt(p.offerViews) }),
        el('td', { className: 'r num', text: fmtInt(p.tryOns) }),
        el('td', { className: 'r num', text: p.suppressed ? 'Hidden' : fmtInt(p.verifiedPurchases) }),
        el('td', { className: 'r num', text: p.suppressed ? '—' : fmtInt(p.repeatBuyers) }),
        el('td', { className: 'r num', text: p.suppressed ? '—' : fmtMoney(p.netRevenueMinor, r.meta.currency) }),
        el('td', { className: 'r num', text: p.suppressed ? '—' : fmtPct(p.refundRateByCount) }),
        el('td', { className: 'r num', text: p.suppressed ? '—' : fmtPct(p.usage7dRate) }),
      ]));
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function heatColor(rate) {
    if (rate === null || rate === undefined) return '';
    var alpha = Math.max(0.12, Math.min(0.65, rate * 1.15));
    return 'background:rgba(25,195,152,' + alpha.toFixed(2) + ')';
  }

  function renderCohorts(r) {
    var wrap = document.getElementById('cohort-table');
    clear(wrap);
    var rows = (r.cohorts || []).slice().reverse().slice(0, 18);
    if (!rows.length) {
      wrap.appendChild(el('p', { className: 'muted', style: 'padding:12px;margin:0', text: 'No multi-player retention cohorts in this dataset.' }));
      return;
    }
    var table = el('table');
    table.appendChild(el('thead', null, [el('tr', null, [
      el('th', { text: 'Cohort (UTC)' }),
      el('th', { className: 'r', text: 'Size' }),
      el('th', { className: 'r', text: 'D1' }),
      el('th', { className: 'r', text: 'D7' }),
      el('th', { className: 'r', text: 'D30' }),
      el('th', { className: 'r', text: 'D90' }),
      el('th', { className: 'r', text: 'LTV D1' }),
      el('th', { className: 'r', text: 'LTV D7' }),
      el('th', { className: 'r', text: 'LTV D30' }),
      el('th', { className: 'r', text: 'LTV D90' }),
      el('th', { className: 'r', text: 'Total LTV' }),
    ])]));
    var tbody = el('tbody');
    function retCell(metric, suppressed) {
      if (suppressed) return el('td', { className: 'r' }, [el('span', { className: 'tag-sup', text: 'Suppressed' })]);
      if (!metric) return el('td', { className: 'r' }, [el('span', { className: 'tag-pend', text: 'Pending' })]);
      return el('td', { className: 'r' }, [el('span', { className: 'heat-cell num', style: heatColor(metric.rate), text: fmtPct(metric.rate) })]);
    }
    rows.forEach(function(c) {
      tbody.appendChild(el('tr', null, [
        el('td', { className: 'num', style: 'font-weight:700', text: c.cohortDay }),
        el('td', { className: 'r num', text: c.suppressed ? '(<' + r.meta.privacyThreshold + ')' : fmtInt(c.size) }),
        retCell(c.d1, c.suppressed),
        retCell(c.d7, c.suppressed),
        retCell(c.d30, c.suppressed),
        retCell(c.d90, c.suppressed),
        ...[1,7,30,90].map(function(n){
          var hidden = c.suppressed || c.revenueSuppressed || (c.hiddenRevenueDays || []).indexOf(n) >= 0;
          var amount = c['ltvD' + n + 'Minor'];
          return el('td', { className: 'r num', text: hidden ? '—' : !c['d' + n] ? 'Pending' : fmtMoney(amount, r.meta.currency) });
        }),
        el('td', { className: 'r num', text: c.suppressed || c.revenueSuppressed ? '—' : fmtMoney(c.ltvTotalMinor, r.meta.currency) }),
      ]));
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function renderExperiments(r) {
    var wrap = document.getElementById('experiments-grid');
    clear(wrap);
    (r.experiments || []).forEach(function(exp) {
      var card = el('div', { className: 'card', style: 'background:var(--bg-elev)' }, [
        el('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px' }, [
          el('strong', { text: exp.title }),
          el('span', { className: exp.noUnquotedPriceVerified ? 'pill ok' : 'pill warn', text: exp.noUnquotedPriceVerified ? 'No unquoted price' : 'Guard failed' }),
        ]),
        el('p', { className: 'muted', style: 'margin:0 0 8px;font-size:0.82rem', text: exp.hypothesis }),
        el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px' }, [
          el('span', { className: 'pill', text: 'Surface: ' + exp.surface }),
          el('span', { className: exp.srm.total < 100 ? 'pill' : exp.srm.srmDetected ? 'pill warn' : 'pill ok', text: exp.srm.total < 100 ? 'SRM: Pending (n=' + exp.srm.total + '<100)' : 'SRM: ' + (exp.srm.srmDetected ? 'Mismatch' : 'Balanced') + ' (p=' + exp.srm.pValue.toFixed(3) + ')' }),
        ]),
      ]);
      exp.variants.forEach(function(v) {
        var obsPct = v.observedShare === null ? 0 : Math.round(v.observedShare * 100);
        card.appendChild(el('div', { style: 'margin-bottom:8px;font-size:0.82rem' }, [
          el('div', { style: 'display:flex;justify-content:space-between;gap:8px;margin-bottom:3px' }, [
            el('span', { text: v.label + ' (' + v.id + ')' }),
            el('span', { className: 'num muted', text: v.observedActors === null ? 'Suppressed' : v.observedActors + ' (' + fmtPct(v.observedShare) + ' vs ' + fmtPct(v.expectedShare) + ') · Conv ' + fmtPct(v.conversionRate) }),
          ]),
          el('div', { className: 'bar-track' }, [el('div', { className: v.id === 'control' ? 'bar-fill' : 'bar-fill mint', style: 'width:' + obsPct + '%' })]),
        ]));
      });
      wrap.appendChild(card);
    });
  }

  function renderFooter(r) {
    var f = document.getElementById('footer-notes');
    clear(f);
    f.appendChild(el('p', { style: 'margin:0 0 4px', text: (data.meta && data.meta.note) || 'Offline analytics report.' }));
    f.appendChild(el('p', { style: 'margin:0', text: 'Guarantees: strict opt-in local storage (default off, erased on withdrawal), zero network requests, never assumes prices from catalog or refunds from client owned snapshots. Unpriced transactions: ' + r.integrity.unpricedTransactions + '.' }));
  }

  function render() {
    var r = activeReport();
    renderBanner();
    if (!r) return;
    renderIntegrity(r);
    renderKpis(r);
    renderFunnel(r);
    renderCollections(r);
    renderDimensionTable(r);
    renderProducts(r);
    renderCohorts(r);
    renderExperiments(r);
    renderFooter(r);
  }

  function parseLoadedJson(obj) {
    if (obj && obj.reports && obj.meta) return obj;
    if (obj && obj.schema === '${LOCAL_EXPORT_SCHEMA}') {
      var events = Array.isArray(obj.events) ? obj.events : [];
      var days = {};
      events.forEach(function(e) { if (e && e.at) days[new Date(e.at).toISOString().slice(0, 10)] = true; });
      var activeDays = Object.keys(days).sort();
      var asOf = Number.isFinite(obj.exportedAt) ? obj.exportedAt : Date.now();
      var asOfDay = new Date(asOf).toISOString().slice(0, 10);
      var clientNames = ${JSON.stringify(CLIENT_EVENTS)};
      var funnel = clientNames.map(function(name, idx) {
        var count = events.filter(function(e) { return e && e.name === name; }).length;
        return { name: name, layer: 'client_opt_in', count: count, distinctActors: count > 0 ? 1 : 0, conversionFromPrev: idx === 0 ? 1 : null, conversionFromStart: count > 0 ? 1 : 0 };
      });
      funnel.push({ name: 'purchase_verified', layer: 'verified_server', count: 0, distinctActors: 0, conversionFromPrev: null, conversionFromStart: 0 });
      funnel.push({ name: 'second_purchase_verified', layer: 'verified_server', count: 0, distinctActors: 0, conversionFromPrev: null, conversionFromStart: 0 });
      var localReport = {
        meta: { schema: '${DATASET_SCHEMA}', environment: 'local', asOf: asOf, asOfDay: asOfDay, dataOrigin: 'local_device_export', isMockFixture: false, privacyThreshold: 1, payerPrivacyThreshold: 1, currency: null, mixedCurrencies: false, currencyNote: 'Local device exports contain zero verified server commerce records.' },
        integrity: { clientEventCount: events.length, commerceEventCountInEnv: 0, commerceByEnvironment: { production: 0, sandbox: 0 }, ingestAccepted: 0, ingestDuplicates: 0, ingestRejected: 0, pricedTransactions: 0, unpricedTransactions: 0, giftsAccepted: 0, giftLedgerGrossMinor: null, neverAssumedCatalogPrices: true, neverAssumedRefundsFromOwned: true },
        summary: {
          players: 1, activeDaysCount: activeDays.length || 1, dauSum: activeDays.length || 1, avgDau: 1, payers: 0, repeatPayers: 0, paidTransactions: 0,
          grossMinor: null, refundedMinor: null, netRevenueMinor: null, proceedsMinor: null, arpdauGrossMinor: null, arpdauNetMinor: null, arppuGrossMinor: null, arppuNetMinor: null, rpiGrossMinor: null, rpiNetMinor: null,
          firstConversion: { payers: 0, players: 1, rate: null }, repeatConversion: { repeatPayers: 0, payers: 0, rate: null },
          timeToFirstConversionMs: { count: 0, medianMs: null, p25Ms: null, p75Ms: null, meanMs: null },
          retention: { d1: { day: 1, retained: 0, eligible: 0, rate: null }, d7: { day: 7, retained: 0, eligible: 0, rate: null }, d30: { day: 30, retained: 0, eligible: 0, rate: null }, d90: { day: 90, retained: 0, eligible: 0, rate: null } },
          renewal: { initialSubscriptions: 0, eligibleForRenewal: 0, renewed: 0, cancelled: 0, renewalRate: null, cancelRate: null },
          refund: { refundCount: 0, paidTransactionCount: 0, refundRateByCount: null, refundedMinor: null, grossMinor: null, refundRateByRevenue: null },
          usage7d: { eligibleBuyers: 0, equippedWithin7d: 0, rate: null }
        },
        funnel: funnel, cohorts: [], products: [], collections: [],
        breakdowns: { country: [], source: [], platform: [], mode: [] },
        experiments: (Array.isArray(obj.experiments) ? obj.experiments : []).map(function(x) {
          return { id: x.experimentId || 'local', title: x.experimentId || 'Local experiment', hypothesis: 'Local opt-in assignment snapshot (reason: ' + (x.reason || 'unknown') + ').', surface: 'shop', status: x.enrolled ? 'active' : 'off', valid: true, errors: [], noUnquotedPriceVerified: !!x.noUnquotedPriceVerified, privacySuppressed: false, srm: { total: x.enrolled ? 1 : 0, chiSquared: 0, degreesOfFreedom: 1, pValue: 1, srmDetected: false }, variants: [{ id: x.variantId || 'control', label: x.variantId || 'control', expectedShare: 0.5, observedActors: x.enrolled ? 1 : 0, observedShare: x.enrolled ? 1 : 0, shopOpened: null, tryOnCompleted: null, checkoutStarted: null, verifiedBuyers: null, conversionRate: null }] };
        })
      };
      return {
        meta: { schema: '${LOCAL_EXPORT_SCHEMA}', dataOrigin: 'local_device_export', isMockFixture: false, asOf: asOf, note: 'Loaded offline from local opt-in device export. No server revenue, retention or refunds are assumed.' },
        ingestSummary: { input: 0, accepted: 0, duplicates: 0, rejected: 0, byEnvironment: { production: 0, sandbox: 0 } },
        reports: { production: null, sandbox: null, local: localReport }
      };
    }
    throw new Error('Expected a Witlands analytics bundle or ${LOCAL_EXPORT_SCHEMA} JSON file.');
  }

  ['production', 'sandbox', 'local'].forEach(function(env) {
    document.getElementById('env-' + env).addEventListener('click', function() {
      if (!data.reports || !data.reports[env]) return;
      state.env = env;
      render();
    });
  });
  document.querySelectorAll('[data-dim]').forEach(function(btn) {
    btn.addEventListener('click', function() {
      state.dim = btn.getAttribute('data-dim');
      document.querySelectorAll('[data-dim]').forEach(function(b) {
        var on = b === btn;
        b.className = on ? 'active' : '';
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      var r = activeReport();
      if (r) renderDimensionTable(r);
    });
  });
  document.getElementById('theme-toggle').addEventListener('click', function() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    this.textContent = state.theme === 'dark' ? 'Light mode' : 'Dark mode';
    this.setAttribute('aria-pressed', state.theme === 'light' ? 'true' : 'false');
  });
  document.getElementById('download-json').addEventListener('click', function() {
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'witlands-analytics-' + state.env + '.json';
    a.click();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
  });
  document.getElementById('file-loader').addEventListener('change', function(ev) {
    var errBox = document.getElementById('load-error');
    errBox.style.display = 'none';
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function() {
      try {
        var parsed = JSON.parse(String(reader.result));
        data = parseLoadedJson(parsed);
        state.env = data.reports.production ? 'production' : data.reports.sandbox ? 'sandbox' : 'local';
        render();
      } catch (err) {
        errBox.textContent = 'Could not load JSON: ' + (err && err.message ? err.message : String(err));
        errBox.style.display = 'block';
      }
    };
    reader.onerror = function() {
      errBox.textContent = 'Could not read the selected file.';
      errBox.style.display = 'block';
    };
    reader.readAsText(file);
  });

  render();
})();
</script>
</body>
</html>
`
}

function getArg(args, flag) {
  const i = args.indexOf(flag)
  return i >= 0 && i + 1 < args.length ? args[i + 1] : undefined
}

async function runCli(argv) {
  const [command = 'dashboard', ...rest] = argv
  const out = getArg(rest, '--out')
  const input = getArg(rest, '--input')
  const env = getArg(rest, '--env') ?? 'production'
  const seedArg = getArg(rest, '--seed')
  const seed = seedArg ? Number(seedArg) : 20261231

  async function writeOut(content, fallbackMsg) {
    if (out) {
      await mkdir(path.dirname(path.resolve(out)), { recursive: true })
      await writeFile(path.resolve(out), content, 'utf8')
      console.log(`Wrote ${path.resolve(out)}`)
    } else {
      process.stdout.write(content)
      if (fallbackMsg) console.error(fallbackMsg)
    }
  }

  if (command === 'mock-fixture') {
    const fixture = buildMockFixture({ seed })
    await writeOut(JSON.stringify(fixture, null, 2))
    return
  }

  let dataset
  if (input) {
    dataset = JSON.parse(await readFile(path.resolve(input), 'utf8'))
  } else if (rest.includes('--mock') || command === 'dashboard') {
    dataset = buildMockFixture({ seed })
  } else {
    throw new Error('Provide --input <path> or --mock')
  }

  const bundle = analyzeDataset(dataset)
  if (command === 'report') {
    const target = bundle.reports[env] ?? bundle.reports.local ?? bundle.reports.production
    if (!target) throw new Error(`No report available for environment "${env}"`)
    await writeOut(JSON.stringify(target, null, 2))
    return
  }
  if (command === 'dashboard') {
    await writeOut(renderDashboardHtml(bundle))
    return
  }
  throw new Error(`Unknown command "${command}". Expected mock-fixture, report, or dashboard.`)
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  runCli(process.argv.slice(2)).catch((err) => {
    console.error(err?.message ?? err)
    process.exitCode = 1
  })
}
