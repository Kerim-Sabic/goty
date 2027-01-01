import { deliverable, passWindow, products } from './catalog.ts'
import { ids as gameIds, seedFor, utcDate, type GameId, type Locale, type Mode } from './common.ts'

export const CLIENT_EVENTS = [
  'first_round_completed',
  'second_round_started',
  'second_round_adjusted',
  'bridge_completed',
  'crossing_chosen',
  'crossing_adjusted',
  'crossing_locked',
  'garden_watered',
  'market_opened',
  'crossing_invite_opened',
  'crossing_invite_completed',
  'crossing_rematch_started',
  'first_capture',
  'first_chest_opened',
  'cosmetic_previewed',
  'shop_opened',
  'offer_viewed',
  'try_on_completed',
  'checkout_started',
  'account_connection_started',
  'checkout_cancelled',
  'cosmetic_equipped',
] as const

export type ClientEventName = (typeof CLIENT_EVENTS)[number]

export const COMMERCE_EVENTS = [
  'purchase_verified',
  'second_purchase_verified',
  'subscription_renewed',
  'subscription_cancelled',
  'purchase_refunded',
  'gift_accepted',
] as const

export type CommerceEventName = (typeof COMMERCE_EVENTS)[number]

export const TRUSTED_COMMERCE_SOURCES = [
  'revenuecat_server_lookup',
  'revenuecat_verified_webhook',
  'store_server_receipt',
  'gift_server_ledger',
] as const

export type TrustedCommerceSource = (typeof TRUSTED_COMMERCE_SOURCES)[number]

export type AnalyticsEnvironment = 'production' | 'sandbox' | 'local'
export type CommerceEnvironment = 'production' | 'sandbox'
export type AnalyticsPlatform = 'web' | 'ios' | 'android'
export type AnalyticsMode = Mode | 'siege' | 'practice'
export type AnalyticsGame = GameId | 'siege'
export type AcquisitionSource = 'organic' | 'challenge' | 'invite' | 'direct' | 'store' | 'other'
export type DataOrigin = 'mock_fixture' | 'local_device_export' | 'private_dataset'
export type CommerceKind = 'purchase' | 'renewal' | 'cancellation' | 'refund' | 'gift_accepted'
export type BillingPeriod = 'P1M' | 'P1Y' | null

export const LOCAL_EXPORT_SCHEMA = 'witlands.analytics.local.v1'
export const DATASET_SCHEMA = 'witlands.analytics.dataset.v1'
export const FIXTURE_SCHEMA = 'witlands.analytics.fixture.v1'

export const DEFAULT_PRIVACY_THRESHOLD = 20
export const DEFAULT_PAYER_PRIVACY_THRESHOLD = 5
export const MIN_AGGREGATE_PRIVACY_THRESHOLD = 5

const DAY_MS = 86_400_000
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const CURRENCY_RE = /^[A-Z]{3}$/
const COUNTRY_RE = /^[A-Z]{2}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
const LONG_HEX_RE = /^[0-9a-f]{32,}$/i
const PSEUDO_KEY_RE = /^[a-z][a-z0-9_-]{3,47}$/i
const SLUG_RE = /^[a-z][a-z0-9_-]{1,35}$/
const TX_ID_RE = /^[A-Za-z0-9._:/-]{1,128}$/
const MONTHLY_RE = /^monthly-(?:[0-9]|1[01])$/

const CLIENT_EVENT_SET = new Set<string>(CLIENT_EVENTS)
const COMMERCE_EVENT_SET = new Set<string>(COMMERCE_EVENTS)
const TRUSTED_SOURCE_SET = new Set<string>(TRUSTED_COMMERCE_SOURCES)
const PRODUCT_ID_SET = new Set<string>(products.map((p) => p.id))
const ALLOWED_MODES = new Set<string>(['daily', 'endless', 'duel', 'war', 'siege', 'practice'])
const ALLOWED_GAMES = new Set<string>([...gameIds, 'siege'])
const ALLOWED_PLATFORMS = new Set<string>(['web', 'ios', 'android'])
const ALLOWED_LOCALES = new Set<string>(['en', 'bs', 'hr', 'sr'])
const ALLOWED_SOURCES = new Set<string>(['organic', 'challenge', 'invite', 'direct', 'store', 'other'])
const ALLOWED_COLLECTIONS = new Set<string>([
  'for-you',
  'featured',
  'heroes',
  'kingdom',
  'season',
  'crew',
  'saved',
  'first-flight',
  'celestial',
  'monthly',
  'plus',
  'starter',
])
const ALLOWED_COMMERCE_KINDS = new Set<string>(['purchase', 'renewal', 'cancellation', 'refund', 'gift_accepted'])
const ALLOWED_ENVIRONMENTS = new Set<string>(['production', 'sandbox'])

const FORBIDDEN_EXP_PARAM_KEY_RE =
  /price|cost|discount|currency|amount|billing|sku|euro|usd|gbp|off|bonus|score|attempt|banner|power|advantage|odds|loot|timer/i
const FORBIDDEN_EXP_PARAM_VALUE_RE =
  /[€$£¥]|\b(?:eur|usd|gbp|jpy)\b|\b\d+[.,]\d{2}\b|\b\d+%\s*off\b/i

export type TrackDetails = {
  product?: string
  collection?: string
  mode?: string
  game?: string
  platform?: string
  locale?: string
  country?: string
  source?: string
  experiment?: string
  variant?: string
}

export type SanitizedTrackDetails = {
  product?: string
  collection?: string
  mode?: AnalyticsMode
  game?: AnalyticsGame
  platform?: AnalyticsPlatform
  locale?: Locale
  country?: string
  source?: AcquisitionSource
  experiment?: string
  variant?: string
}

export type LocalAnalyticsEvent = {
  at: number
  name: ClientEventName
} & SanitizedTrackDetails

export type ClientActivityEvent = LocalAnalyticsEvent & {
  actorKey?: string
}

export type ActorProfile = {
  actorKey: string
  cohortDay: string
  firstSeenAt: number
  activeDays: string[]
  country?: string
  source?: AcquisitionSource
  platform?: AnalyticsPlatform
  mode?: AnalyticsMode
  locale?: Locale
  experiments?: Record<string, string>
}

export type CommerceTransactionInput = {
  transactionId: string
  actorKey: string
  senderActorKey?: string
  environment: CommerceEnvironment
  source: TrustedCommerceSource
  verifiedByServer: true
  kind: CommerceKind
  sku: string
  occurredAt: number
  grossMinor?: number | null
  netMinor?: number | null
  currency?: string | null
  usdCents?: number | null
  billingPeriod?: BillingPeriod
  platform?: AnalyticsPlatform
  country?: string
  sourceChannel?: AcquisitionSource
  mode?: AnalyticsMode
  cohortDay?: string
}

export type VerifiedCommerceEvent = {
  idempotencyKey: string
  event: CommerceEventName
  transactionId: string
  actorKey: string
  senderActorKey?: string
  environment: CommerceEnvironment
  source: TrustedCommerceSource
  sku: string
  logicalProduct: string
  collection: string
  occurredAt: number
  day: string
  grossMinor: number | null
  netMinor: number | null
  currency: string | null
  usdCents: number | null
  priceVerified: boolean
  billingPeriod: BillingPeriod
  platform?: AnalyticsPlatform
  country?: string
  sourceChannel?: AcquisitionSource
  mode?: AnalyticsMode
  cohortDay?: string
}

export type CommerceRejection = {
  index: number
  reason: string
  transactionId?: string
}

export type CommerceLedger = {
  seenKeys: Set<string>
  secondPurchaseEmitted: Set<string>
  verifiedPurchaseTxByActor: Map<string, Set<string>>
  events: VerifiedCommerceEvent[]
}

export type CommerceIngestResult = {
  accepted: VerifiedCommerceEvent[]
  duplicates: Array<{ index: number; idempotencyKey: string; transactionId: string }>
  rejected: CommerceRejection[]
  counts: {
    input: number
    accepted: number
    duplicates: number
    rejected: number
    byEnvironment: Record<CommerceEnvironment, number>
  }
}

export type RevenueCatWebhookEvent = {
  id?: string
  type?: string
  cancel_reason?: string | null
  product_id?: string
  transaction_id?: string
  original_transaction_id?: string
  environment?: string
  store?: string
  country_code?: string
  currency?: string | null
  price_in_purchased_currency?: number | null
  price?: number | null
  takehome_percentage?: number | null
  purchased_at_ms?: number
  event_timestamp_ms?: number
  period_type?: string
}

export type ExperimentVariant = {
  id: string
  label: string
  weightBps: number
  params: Record<string, string | number | boolean>
}

export type ExperimentDefinition = {
  id: string
  title: string
  hypothesis: string
  surface: 'shop' | 'fitting' | 'hero' | 'home'
  status: 'draft' | 'active' | 'paused' | 'ended'
  startAt: number
  endAt: number
  controlVariantId: string
  variants: ExperimentVariant[]
}

export type LocalExperimentResult = {
  enrolled: boolean
  experimentId: string
  variantId: string
  params: Record<string, string | number | boolean>
  reason: 'assigned' | 'consent_off' | 'missing_subject_key' | 'inactive' | 'invalid_definition'
  noUnquotedPriceVerified: boolean
}

export type LocalAnalyticsExport = {
  schema: typeof LOCAL_EXPORT_SCHEMA
  dataOrigin: 'local_device_export'
  isMockFixture: false
  environment: 'local'
  exportedAt: number
  consent: true
  eventCount: number
  events: LocalAnalyticsEvent[]
  experiments: LocalExperimentResult[]
}

export type RetentionMetric = {
  day: number
  retained: number | null
  eligible: number | null
  rate: number | null
  suppressed?: true
}

export type FunnelStep = {
  name: ClientEventName | CommerceEventName
  layer: 'client_opt_in' | 'verified_server'
  count: number
  distinctActors: number
  conversionFromPrev: number | null
  conversionFromStart: number | null
}

export type ProductMetricRow = {
  product: string
  collection: string
  offerViews: number
  previews: number
  tryOns: number
  checkoutStarted: number
  checkoutCancelled: number
  verifiedPurchases: number | null
  repeatBuyers: number | null
  uniqueBuyers: number | null
  renewals: number | null
  cancellations: number | null
  refundCount: number | null
  grossMinor: number | null
  refundedMinor: number | null
  netRevenueMinor: number | null
  refundRateByCount: number | null
  usage7dEligible: number
  usage7dEquipped: number | null
  usage7dRate: number | null
  suppressed: boolean
  suppressionReason: string | null
}

export type CollectionMetricRow = {
  collection: string
  offerViews: number
  previews: number
  tryOns: number
  checkoutStarted: number
  verifiedPurchases: number | null
  uniqueBuyers: number | null
  refundCount: number | null
  grossMinor: number | null
  refundedMinor: number | null
  netRevenueMinor: number | null
  refundRateByCount: number | null
  suppressed: boolean
  suppressionReason: string | null
}

export type CohortRow = {
  cohortDay: string
  size: number | null
  suppressed: boolean
  suppressionReason: string | null
  d1: RetentionMetric | null
  d7: RetentionMetric | null
  d30: RetentionMetric | null
  d90: RetentionMetric | null
  payers: number | null
  revenueSuppressed: boolean
  ltvD1Minor: number | null
  ltvD7Minor: number | null
  ltvD30Minor: number | null
  ltvD90Minor: number | null
  hiddenRevenueDays: number[]
  ltvTotalMinor: number | null
}

export type DimensionSliceRow = {
  key: string
  actors: number | null
  payers: number | null
  repeatPayers: number | null
  d1Rate: number | null
  d7Rate: number | null
  firstConversionRate: number | null
  repeatConversionRate: number | null
  grossMinor: number | null
  refundedMinor: number | null
  netRevenueMinor: number | null
  arpdauNetMinor: number | null
  arppuNetMinor: number | null
  rpiNetMinor: number | null
  refundRateByCount: number | null
  suppressed: boolean
  revenueSuppressed: boolean
  suppressionReason: 'below_privacy_threshold' | 'secondary_differencing_guard' | 'payer_threshold' | null
}

export type SrmResult = {
  total: number
  chiSquared: number
  degreesOfFreedom: number
  pValue: number
  srmDetected: boolean
}

export type ExperimentReportRow = {
  id: string
  title: string
  hypothesis: string
  surface: string
  status: string
  valid: boolean
  errors: string[]
  noUnquotedPriceVerified: boolean
  privacySuppressed: boolean
  srm: SrmResult
  variants: Array<{
    id: string
    label: string
    expectedShare: number
    observedActors: number | null
    observedShare: number | null
    shopOpened: number | null
    tryOnCompleted: number | null
    checkoutStarted: number | null
    verifiedBuyers: number | null
    conversionRate: number | null
  }>
}

export type AnalyticsReportInput = {
  environment: AnalyticsEnvironment
  asOf?: number
  dataOrigin: DataOrigin
  isMockFixture: boolean
  privacyThreshold?: number
  payerPrivacyThreshold?: number
  actors?: readonly ActorProfile[]
  clientEvents?: readonly ClientActivityEvent[]
  commerceEvents?: readonly VerifiedCommerceEvent[]
  ingestSummary?: {
    accepted: number
    duplicates: number
    rejected: number
    byEnvironment?: Record<CommerceEnvironment, number>
  }
  experiments?: readonly ExperimentDefinition[]
}

export type AnalyticsReport = {
  meta: {
    schema: typeof DATASET_SCHEMA
    environment: AnalyticsEnvironment
    asOf: number
    asOfDay: string
    dataOrigin: DataOrigin
    isMockFixture: boolean
    privacyThreshold: number
    payerPrivacyThreshold: number
    currency: string | null
    mixedCurrencies: boolean
    currencyNote: string | null
  }
  integrity: {
    clientEventCount: number
    commerceEventCountInEnv: number
    commerceByEnvironment: Record<CommerceEnvironment, number>
    ingestAccepted: number
    ingestDuplicates: number
    ingestRejected: number
    pricedTransactions: number
    unpricedTransactions: number
    giftsAccepted: number
    giftLedgerGrossMinor: number | null
    neverAssumedCatalogPrices: true
    neverAssumedRefundsFromOwned: true
  }
  summary: {
    players: number
    activeDaysCount: number
    dauSum: number
    avgDau: number
    payers: number
    repeatPayers: number
    paidTransactions: number
    grossMinor: number | null
    refundedMinor: number | null
    netRevenueMinor: number | null
    proceedsMinor: number | null
    arpdauGrossMinor: number | null
    arpdauNetMinor: number | null
    arppuGrossMinor: number | null
    arppuNetMinor: number | null
    rpiGrossMinor: number | null
    rpiNetMinor: number | null
    firstConversion: { payers: number; players: number; rate: number | null }
    repeatConversion: { repeatPayers: number; payers: number; rate: number | null }
    timeToFirstConversionMs: {
      count: number
      medianMs: number | null
      p25Ms: number | null
      p75Ms: number | null
      meanMs: number | null
    }
    retention: {
      d1: RetentionMetric
      d7: RetentionMetric
      d30: RetentionMetric
      d90: RetentionMetric
    }
    renewal: {
      initialSubscriptions: number
      eligibleForRenewal: number
      renewed: number
      cancelled: number
      renewalRate: number | null
      cancelRate: number | null
    }
    refund: {
      refundCount: number
      paidTransactionCount: number
      refundRateByCount: number | null
      refundedMinor: number | null
      grossMinor: number | null
      refundRateByRevenue: number | null
    }
    usage7d: {
      eligibleBuyers: number
      equippedWithin7d: number
      rate: number | null
    }
  }
  funnel: FunnelStep[]
  cohorts: CohortRow[]
  products: ProductMetricRow[]
  collections: CollectionMetricRow[]
  breakdowns: {
    country: DimensionSliceRow[]
    source: DimensionSliceRow[]
    platform: DimensionSliceRow[]
    mode: DimensionSliceRow[]
  }
  experiments: ExperimentReportRow[]
}

export const DEFAULT_EXPERIMENTS: readonly ExperimentDefinition[] = [
  {
    id: 'shop-try-on-emphasis',
    title: 'Shop try-on button emphasis',
    hypothesis: 'Placing the live island try-on callout beside the primary card increases try_on_completed without affecting free play.',
    surface: 'shop',
    status: 'active',
    startAt: Date.parse('2026-11-01T00:00:00Z'),
    endAt: Date.parse('2027-12-31T23:59:59Z'),
    controlVariantId: 'control',
    variants: [
      { id: 'control', label: 'Standard preview button', weightBps: 5000, params: { emphasis: 'standard', showTryBadge: false } },
      { id: 'try-on-first', label: 'Highlighted live try-on', weightBps: 5000, params: { emphasis: 'highlight', showTryBadge: true } },
    ],
  },
  {
    id: 'collection-card-order',
    title: 'Hero wardrobe card framing',
    hypothesis: 'Showing owned vs preview state tags above the hero portrait clarifies what is free vs optional cosmetic.',
    surface: 'hero',
    status: 'active',
    startAt: Date.parse('2026-11-01T00:00:00Z'),
    endAt: Date.parse('2027-12-31T23:59:59Z'),
    controlVariantId: 'control',
    variants: [
      { id: 'control', label: 'Classic caption placement', weightBps: 5000, params: { captionPlacement: 'bottom' } },
      { id: 'top-label', label: 'Badge above portrait', weightBps: 5000, params: { captionPlacement: 'top' } },
    ],
  },
]

export function isClientEventName(name: unknown): name is ClientEventName {
  return typeof name === 'string' && CLIENT_EVENT_SET.has(name)
}

export function isCommerceEventName(name: unknown): name is CommerceEventName {
  return typeof name === 'string' && COMMERCE_EVENT_SET.has(name)
}

export function isRawIdentifier(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  return (
    UUID_RE.test(trimmed) ||
    trimmed.includes('@') ||
    trimmed.includes('://') ||
    JWT_RE.test(trimmed) ||
    LONG_HEX_RE.test(trimmed)
  )
}

export function isPseudonymousActorKey(value: unknown): value is string {
  if (typeof value !== 'string') return false
  if (value !== value.trim()) return false
  return PSEUDO_KEY_RE.test(value) && !isRawIdentifier(value)
}

export function isKnownProductTag(value: unknown): value is string {
  if (typeof value !== 'string') return false
  if (isRawIdentifier(value)) return false
  return PRODUCT_ID_SET.has(value) || !!passWindow(value) || MONTHLY_RE.test(value)
}

export function normalizeLogicalProduct(sku: string): string {
  return passWindow(sku) ? 'season' : sku
}

export function productCollection(sku: string): string {
  const logical = normalizeLogicalProduct(sku)
  if (logical === 'dominion') return 'celestial'
  if (logical === 'starter') return 'first-flight'
  if (logical.startsWith('divine-')) return 'heroes'
  if (logical.startsWith('capital-')) return 'kingdom'
  if (logical === 'season') return 'season'
  if (logical === 'plus-month' || logical === 'plus-year' || MONTHLY_RE.test(logical)) return 'plus'
  return 'catalog'
}

export function isCosmeticLogicalProduct(logical: string): boolean {
  return logical === 'dominion' || logical === 'starter' || logical.startsWith('divine-') || logical.startsWith('capital-')
}

export function sanitizeTrackDetails(details?: TrackDetails | null): SanitizedTrackDetails {
  const out: SanitizedTrackDetails = {}
  if (!details || typeof details !== 'object' || Array.isArray(details)) return out

  if (typeof details.product === 'string' && isKnownProductTag(details.product)) {
    out.product = details.product
  }
  if (typeof details.collection === 'string') {
    const normalized = details.collection === 'forYou' ? 'for-you' : details.collection.toLowerCase()
    if (ALLOWED_COLLECTIONS.has(normalized)) out.collection = normalized
  }
  if (typeof details.mode === 'string' && ALLOWED_MODES.has(details.mode)) {
    out.mode = details.mode as AnalyticsMode
  }
  if (typeof details.game === 'string' && ALLOWED_GAMES.has(details.game)) {
    out.game = details.game as AnalyticsGame
  }
  if (typeof details.platform === 'string' && ALLOWED_PLATFORMS.has(details.platform)) {
    out.platform = details.platform as AnalyticsPlatform
  }
  if (typeof details.locale === 'string' && ALLOWED_LOCALES.has(details.locale)) {
    out.locale = details.locale as Locale
  }
  if (typeof details.country === 'string') {
    const upper = details.country.toUpperCase()
    if (COUNTRY_RE.test(upper)) out.country = upper
  }
  if (typeof details.source === 'string' && ALLOWED_SOURCES.has(details.source)) {
    out.source = details.source as AcquisitionSource
  }
  if (typeof details.experiment === 'string' && SLUG_RE.test(details.experiment) && !isRawIdentifier(details.experiment)) {
    out.experiment = details.experiment
  }
  if (typeof details.variant === 'string' && SLUG_RE.test(details.variant) && !isRawIdentifier(details.variant)) {
    out.variant = details.variant
  }
  return out
}

export function createCommerceLedger(): CommerceLedger {
  return {
    seenKeys: new Set(),
    secondPurchaseEmitted: new Set(),
    verifiedPurchaseTxByActor: new Map(),
    events: [],
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isValidDayString(day: unknown): day is string {
  if (typeof day !== 'string' || !DAY_RE.test(day)) return false
  const ms = Date.parse(day + 'T00:00:00Z')
  return Number.isFinite(ms) && utcDate(ms) === day
}

function addDays(day: string, offset: number): string {
  return utcDate(Date.parse(day + 'T00:00:00Z') + offset * DAY_MS)
}

function dayDiff(fromDay: string, toDay: string): number {
  return Math.round((Date.parse(toDay + 'T00:00:00Z') - Date.parse(fromDay + 'T00:00:00Z')) / DAY_MS)
}

function kindToEventName(kind: CommerceKind): CommerceEventName {
  switch (kind) {
    case 'purchase':
      return 'purchase_verified'
    case 'renewal':
      return 'subscription_renewed'
    case 'cancellation':
      return 'subscription_cancelled'
    case 'refund':
      return 'purchase_refunded'
    case 'gift_accepted':
      return 'gift_accepted'
  }
}

export function ingestVerifiedCommerce(
  ledger: CommerceLedger,
  inputs: readonly unknown[],
): CommerceIngestResult {
  const accepted: VerifiedCommerceEvent[] = []
  const duplicates: Array<{ index: number; idempotencyKey: string; transactionId: string }> = []
  const rejected: CommerceRejection[] = []
  const byEnvironment: Record<CommerceEnvironment, number> = { production: 0, sandbox: 0 }

  if (!Array.isArray(inputs)) {
    return {
      accepted,
      duplicates,
      rejected: [{ index: -1, reason: 'expected_array' }],
      counts: { input: 0, accepted: 0, duplicates: 0, rejected: 1, byEnvironment },
    }
  }

  for (let index = 0; index < inputs.length; index++) {
    const raw = inputs[index]
    if (!isPlainObject(raw)) {
      rejected.push({ index, reason: 'invalid_record' })
      continue
    }
    if ('owned' in raw && Array.isArray(raw.owned) && !('transactionId' in raw)) {
      rejected.push({ index, reason: 'owned_snapshot_not_allowed' })
      continue
    }
    const txId = typeof raw.transactionId === 'string' ? raw.transactionId : undefined
    if (raw.verifiedByServer !== true) {
      rejected.push({ index, reason: 'unverified_source', transactionId: txId })
      continue
    }
    if (typeof raw.source !== 'string' || !TRUSTED_SOURCE_SET.has(raw.source)) {
      rejected.push({ index, reason: 'untrusted_source', transactionId: txId })
      continue
    }
    if (typeof raw.environment !== 'string' || !ALLOWED_ENVIRONMENTS.has(raw.environment)) {
      rejected.push({ index, reason: 'invalid_environment', transactionId: txId })
      continue
    }
    if (typeof raw.kind !== 'string' || !ALLOWED_COMMERCE_KINDS.has(raw.kind)) {
      rejected.push({ index, reason: 'invalid_kind', transactionId: txId })
      continue
    }
    if (!txId || !TX_ID_RE.test(txId)) {
      rejected.push({ index, reason: 'invalid_transaction_id' })
      continue
    }
    if (!isPseudonymousActorKey(raw.actorKey)) {
      rejected.push({ index, reason: 'raw_identifier_forbidden', transactionId: txId })
      continue
    }
    if (raw.senderActorKey !== undefined && !isPseudonymousActorKey(raw.senderActorKey)) {
      rejected.push({ index, reason: 'invalid_sender_actor_key', transactionId: txId })
      continue
    }
    if (typeof raw.sku !== 'string' || !deliverable(raw.sku)) {
      rejected.push({ index, reason: 'non_deliverable_sku', transactionId: txId })
      continue
    }
    if (raw.kind === 'purchase' && raw.sku === 'season') {
      rejected.push({ index, reason: 'undated_season_sku_forbidden', transactionId: txId })
      continue
    }
    if (typeof raw.occurredAt !== 'number' || !Number.isSafeInteger(raw.occurredAt) || raw.occurredAt <= 0) {
      rejected.push({ index, reason: 'invalid_timestamp', transactionId: txId })
      continue
    }

    const environment = raw.environment as CommerceEnvironment
    const kind = raw.kind as CommerceKind
    const source = raw.source as TrustedCommerceSource
    const hasGross = raw.grossMinor !== undefined && raw.grossMinor !== null
    const hasNet = raw.netMinor !== undefined && raw.netMinor !== null
    let grossMinor: number | null = null
    let netMinor: number | null = null
    let currency: string | null = null
    let usdCents: number | null = null
    let priceVerified = false

    if (hasGross || hasNet) {
      if (typeof raw.currency !== 'string' || !CURRENCY_RE.test(raw.currency.toUpperCase())) {
        rejected.push({ index, reason: 'invalid_currency', transactionId: txId })
        continue
      }
      if (!Number.isSafeInteger(raw.grossMinor) || (raw.grossMinor as number) < 0) {
        rejected.push({ index, reason: 'invalid_gross_amount', transactionId: txId })
        continue
      }
      grossMinor = raw.grossMinor as number
      currency = raw.currency.toUpperCase()
      if (hasNet) {
        if (!Number.isSafeInteger(raw.netMinor) || (raw.netMinor as number) < 0 || (raw.netMinor as number) > grossMinor) {
          rejected.push({ index, reason: 'invalid_net_amount', transactionId: txId })
          continue
        }
        netMinor = raw.netMinor as number
      }
      if (raw.usdCents !== undefined && raw.usdCents !== null) {
        if (!Number.isSafeInteger(raw.usdCents) || (raw.usdCents as number) < 0) {
          rejected.push({ index, reason: 'invalid_usd_amount', transactionId: txId })
          continue
        }
        usdCents = raw.usdCents as number
      }
      priceVerified = true
    } else if (raw.usdCents !== undefined && raw.usdCents !== null) {
      rejected.push({ index, reason: 'usd_without_gross', transactionId: txId })
      continue
    }

    const idempotencyKey = `${environment}:${kind}:${txId}`
    if (ledger.seenKeys.has(idempotencyKey)) {
      duplicates.push({ index, idempotencyKey, transactionId: txId })
      continue
    }

    ledger.seenKeys.add(idempotencyKey)
    const logicalProduct = normalizeLogicalProduct(raw.sku)
    const billingPeriod: BillingPeriod =
      raw.billingPeriod === 'P1M' || raw.billingPeriod === 'P1Y'
        ? raw.billingPeriod
        : raw.sku === 'plus-month'
          ? 'P1M'
          : raw.sku === 'plus-year'
            ? 'P1Y'
            : null

    const record: VerifiedCommerceEvent = {
      idempotencyKey,
      event: kindToEventName(kind),
      transactionId: txId,
      actorKey: raw.actorKey,
      ...(typeof raw.senderActorKey === 'string' ? { senderActorKey: raw.senderActorKey } : {}),
      environment,
      source,
      sku: raw.sku,
      logicalProduct,
      collection: productCollection(raw.sku),
      occurredAt: raw.occurredAt,
      day: utcDate(raw.occurredAt),
      grossMinor,
      netMinor,
      currency,
      usdCents,
      priceVerified,
      billingPeriod,
      ...(typeof raw.platform === 'string' && ALLOWED_PLATFORMS.has(raw.platform)
        ? { platform: raw.platform as AnalyticsPlatform }
        : {}),
      ...(typeof raw.country === 'string' && COUNTRY_RE.test(raw.country.toUpperCase())
        ? { country: raw.country.toUpperCase() }
        : {}),
      ...(typeof raw.sourceChannel === 'string' && ALLOWED_SOURCES.has(raw.sourceChannel)
        ? { sourceChannel: raw.sourceChannel as AcquisitionSource }
        : {}),
      ...(typeof raw.mode === 'string' && ALLOWED_MODES.has(raw.mode)
        ? { mode: raw.mode as AnalyticsMode }
        : {}),
      ...(isValidDayString(raw.cohortDay) ? { cohortDay: raw.cohortDay } : {}),
    }

    ledger.events.push(record)
    accepted.push(record)
    byEnvironment[environment] += 1

    if (kind === 'purchase') {
      const actorEnvKey = `${environment}:${record.actorKey}`
      let txSet = ledger.verifiedPurchaseTxByActor.get(actorEnvKey)
      if (!txSet) {
        txSet = new Set()
        ledger.verifiedPurchaseTxByActor.set(actorEnvKey, txSet)
      }
      txSet.add(txId)
      if (txSet.size >= 2 && !ledger.secondPurchaseEmitted.has(actorEnvKey)) {
        ledger.secondPurchaseEmitted.add(actorEnvKey)
        const secondKey = `${environment}:second_purchase_verified:${record.actorKey}`
        ledger.seenKeys.add(secondKey)
        const derived: VerifiedCommerceEvent = {
          ...record,
          idempotencyKey: secondKey,
          event: 'second_purchase_verified',
          // Derived conversion milestone never carries monetary amounts, preventing revenue double counting.
          grossMinor: null,
          netMinor: null,
          currency: null,
          usdCents: null,
          priceVerified: false,
        }
        ledger.events.push(derived)
        accepted.push(derived)
        byEnvironment[environment] += 1
      }
    }
  }

  return {
    accepted,
    duplicates,
    rejected,
    counts: {
      input: inputs.length,
      accepted: accepted.length,
      duplicates: duplicates.length,
      rejected: rejected.length,
      byEnvironment,
    },
  }
}

function storeToPlatform(store: unknown): AnalyticsPlatform | undefined {
  if (typeof store !== 'string') return undefined
  const s = store.toUpperCase()
  if (s === 'APP_STORE' || s === 'MAC_APP_STORE') return 'ios'
  if (s === 'PLAY_STORE' || s === 'AMAZON') return 'android'
  if (s === 'STRIPE' || s === 'RC_BILLING') return 'web'
  return undefined
}

export function revenueCatWebhookToCommerceInput(
  event: RevenueCatWebhookEvent | null | undefined,
  context: {
    actorKey: string
    serverReconciled: boolean
    cohortDay?: string
    sourceChannel?: AcquisitionSource
  },
): { ok: true; record: CommerceTransactionInput } | { ok: false; reason: string } {
  if (!context || context.serverReconciled !== true) {
    return { ok: false, reason: 'server_reconciliation_required' }
  }
  if (!isPseudonymousActorKey(context.actorKey)) {
    return { ok: false, reason: 'raw_identifier_forbidden' }
  }
  if (!event || typeof event !== 'object') {
    return { ok: false, reason: 'invalid_event' }
  }

  const envUpper = typeof event.environment === 'string' ? event.environment.toUpperCase() : ''
  const environment: CommerceEnvironment | null =
    envUpper === 'PRODUCTION' ? 'production' : envUpper === 'SANDBOX' ? 'sandbox' : null
  if (!environment) return { ok: false, reason: 'invalid_environment' }

  const type = typeof event.type === 'string' ? event.type.toUpperCase() : ''
  let kind: CommerceKind | null = null
  if (type === 'INITIAL_PURCHASE' || type === 'NON_RENEWING_PURCHASE') kind = 'purchase'
  else if (type === 'RENEWAL') kind = 'renewal'
  else if (type === 'REFUND') kind = 'refund'
  else if (type === 'CANCELLATION') {
    kind = event.cancel_reason === 'CUSTOMER_SUPPORT' ? 'refund' : 'cancellation'
  }
  if (!kind) return { ok: false, reason: 'ignored_event_type' }

  const sku = typeof event.product_id === 'string' ? event.product_id : ''
  if (!deliverable(sku)) return { ok: false, reason: 'non_deliverable_sku' }
  if (kind === 'purchase' && sku === 'season') return { ok: false, reason: 'undated_season_sku_forbidden' }

  const baseTxId = event.transaction_id || event.original_transaction_id || event.id || ''
  if (!TX_ID_RE.test(baseTxId)) return { ok: false, reason: 'invalid_transaction_id' }
  const transactionId =
    kind === 'refund' && event.id && TX_ID_RE.test(event.id) && event.type === 'CANCELLATION'
      ? `${baseTxId}:refund:${event.id}`
      : baseTxId

  const occurredAtRaw =
    kind === 'purchase' || kind === 'renewal'
      ? event.purchased_at_ms ?? event.event_timestamp_ms
      : event.event_timestamp_ms ?? event.purchased_at_ms
  if (typeof occurredAtRaw !== 'number' || !Number.isSafeInteger(occurredAtRaw) || occurredAtRaw <= 0) {
    return { ok: false, reason: 'invalid_timestamp' }
  }

  const currency = typeof event.currency === 'string' ? event.currency.toUpperCase() : ''
  const rawPrice = event.price_in_purchased_currency
  let grossMinor: number | null = null
  let netMinor: number | null = null
  let usdCents: number | null = null
  let verifiedCurrency: string | null = null

  if (typeof rawPrice === 'number' && Number.isFinite(rawPrice) && CURRENCY_RE.test(currency)) {
    const decimals = new Intl.NumberFormat('en', {style:'currency', currency}).resolvedOptions().maximumFractionDigits ?? 2
    grossMinor = Math.round(Math.abs(rawPrice) * 10 ** decimals)
    verifiedCurrency = currency
    if (
      typeof event.takehome_percentage === 'number' &&
      Number.isFinite(event.takehome_percentage) &&
      event.takehome_percentage > 0 &&
      event.takehome_percentage <= 1
    ) {
      netMinor = Math.min(grossMinor, Math.round(grossMinor * event.takehome_percentage))
    }
    if (typeof event.price === 'number' && Number.isFinite(event.price)) {
      usdCents = Math.round(Math.abs(event.price) * 100)
    }
  }

  const platform = storeToPlatform(event.store)
  const country = typeof event.country_code === 'string' && COUNTRY_RE.test(event.country_code.toUpperCase())
    ? event.country_code.toUpperCase()
    : undefined

  return {
    ok: true,
    record: {
      transactionId,
      actorKey: context.actorKey,
      environment,
      source: 'revenuecat_verified_webhook',
      verifiedByServer: true,
      kind,
      sku,
      occurredAt: occurredAtRaw,
      grossMinor,
      netMinor,
      currency: verifiedCurrency,
      usdCents,
      billingPeriod: sku === 'plus-month' ? 'P1M' : sku === 'plus-year' ? 'P1Y' : null,
      ...(platform ? { platform } : {}),
      ...(country ? { country } : {}),
      ...(context.sourceChannel && ALLOWED_SOURCES.has(context.sourceChannel)
        ? { sourceChannel: context.sourceChannel }
        : {}),
      ...(isValidDayString(context.cohortDay) ? { cohortDay: context.cohortDay } : {}),
    },
  }
}

export function validateExperimentDefinition(def: ExperimentDefinition | null | undefined): {
  valid: boolean
  errors: string[]
} {
  const errors: string[] = []
  if (!def || typeof def !== 'object') return { valid: false, errors: ['Experiment must be an object'] }
  if (typeof def.id !== 'string' || !SLUG_RE.test(def.id) || isRawIdentifier(def.id)) {
    errors.push('Invalid experiment id')
  }
  if (!['shop', 'fitting', 'hero', 'home'].includes(def.surface)) errors.push('Invalid experiment surface')
  if (!['draft', 'active', 'paused', 'ended'].includes(def.status)) errors.push('Invalid experiment status')
  if (!Number.isFinite(def.startAt) || !Number.isFinite(def.endAt) || def.startAt >= def.endAt) {
    errors.push('startAt must be earlier than endAt')
  }
  if (!Array.isArray(def.variants) || def.variants.length < 2) {
    errors.push('Experiment requires at least two variants')
    return { valid: false, errors }
  }
  const seen = new Set<string>()
  let totalBps = 0
  for (const variant of def.variants) {
    if (!variant || typeof variant !== 'object') {
      errors.push('Variant must be an object')
      continue
    }
    if (typeof variant.id !== 'string' || !SLUG_RE.test(variant.id) || isRawIdentifier(variant.id)) {
      errors.push(`Invalid variant id: ${String(variant.id)}`)
    } else if (seen.has(variant.id)) {
      errors.push(`Duplicate variant id: ${variant.id}`)
    } else {
      seen.add(variant.id)
    }
    if (!Number.isInteger(variant.weightBps) || variant.weightBps <= 0) {
      errors.push(`Variant ${String(variant.id)} requires positive integer weightBps`)
    } else {
      totalBps += variant.weightBps
    }
    if (!isPlainObject(variant.params)) {
      errors.push(`Variant ${String(variant.id)} params must be an object`)
      continue
    }
    for (const [k, v] of Object.entries(variant.params)) {
      if (FORBIDDEN_EXP_PARAM_KEY_RE.test(k)) {
        errors.push(`Forbidden price or gameplay param key "${k}" in variant ${String(variant.id)}`)
      }
      if (typeof v === 'string' && FORBIDDEN_EXP_PARAM_VALUE_RE.test(v)) {
        errors.push(`Forbidden price-like value in param "${k}" of variant ${String(variant.id)}`)
      }
    }
  }
  if (totalBps !== 10_000) errors.push(`Variant weightBps must sum to 10000 (got ${totalBps})`)
  if (!seen.has(def.controlVariantId)) errors.push('controlVariantId must match a defined variant')
  return { valid: errors.length === 0, errors }
}

export function assignLocalExperiment(
  def: ExperimentDefinition,
  opts: { consent: boolean; subjectKey: string | null; now?: number },
): LocalExperimentResult {
  const validation = validateExperimentDefinition(def)
  const control =
    def?.variants?.find((v) => v.id === def.controlVariantId) ?? def?.variants?.[0] ?? {
      id: 'control',
      label: 'Control',
      weightBps: 10_000,
      params: {},
    }
  if (!validation.valid) {
    return {
      enrolled: false,
      experimentId: def?.id ?? 'unknown',
      variantId: control.id,
      params: { ...control.params },
      reason: 'invalid_definition',
      noUnquotedPriceVerified: false,
    }
  }
  if (!opts.consent) {
    return {
      enrolled: false,
      experimentId: def.id,
      variantId: control.id,
      params: { ...control.params },
      reason: 'consent_off',
      noUnquotedPriceVerified: true,
    }
  }
  if (!isPseudonymousActorKey(opts.subjectKey)) {
    return {
      enrolled: false,
      experimentId: def.id,
      variantId: control.id,
      params: { ...control.params },
      reason: 'missing_subject_key',
      noUnquotedPriceVerified: true,
    }
  }
  const now = opts.now ?? Date.now()
  if (def.status !== 'active' || now < def.startAt || now >= def.endAt) {
    return {
      enrolled: false,
      experimentId: def.id,
      variantId: control.id,
      params: { ...control.params },
      reason: 'inactive',
      noUnquotedPriceVerified: true,
    }
  }
  const bucket = seedFor('witlands.exp.v1', def.id, opts.subjectKey) % 10_000
  let cursor = 0
  let chosen = control
  for (const variant of def.variants) {
    cursor += variant.weightBps
    if (bucket < cursor) {
      chosen = variant
      break
    }
  }
  return {
    enrolled: true,
    experimentId: def.id,
    variantId: chosen.id,
    params: { ...chosen.params },
    reason: 'assigned',
    noUnquotedPriceVerified: true,
  }
}

function erfc(x: number): number {
  const z = Math.abs(x)
  const t = 1 / (1 + 0.5 * z)
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    )
  return x >= 0 ? ans : 2 - ans
}

function normalCdf(z: number): number {
  return 0.5 * erfc(-z / Math.SQRT2)
}

function logGamma(z: number): number {
  const g = 7
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ]
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z)
  z -= 1
  let x = p[0]
  for (let i = 1; i < g + 2; i++) x += p[i] / (z + i)
  const t = z + g + 0.5
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x)
}

function regularizedGammaQ(a: number, x: number): number {
  if (x <= 0) return 1
  if (x < a + 1) {
    let sum = 1 / a
    let term = sum
    for (let n = 1; n < 200; n++) {
      term *= x / (a + n)
      sum += term
      if (Math.abs(term) < Math.abs(sum) * 1e-12) break
    }
    const p = sum * Math.exp(-x + a * Math.log(x) - logGamma(a))
    return Math.max(0, Math.min(1, 1 - p))
  }
  let b = x + 1 - a
  let c = 1 / 1e-30
  let d = 1 / b
  let h = d
  for (let i = 1; i < 200; i++) {
    const an = -i * (i - a)
    b += 2
    d = an * d + b
    if (Math.abs(d) < 1e-30) d = 1e-30
    c = b + an / c
    if (Math.abs(c) < 1e-30) c = 1e-30
    d = 1 / d
    const delta = d * c
    h *= delta
    if (Math.abs(delta - 1) < 1e-12) break
  }
  return Math.max(0, Math.min(1, Math.exp(-x + a * Math.log(x) - logGamma(a)) * h))
}

function chiSquaredPValue(chi2: number, df: number): number {
  if (df <= 0 || !Number.isFinite(chi2) || chi2 <= 0) return 1
  if (df === 1) return Math.max(0, Math.min(1, erfc(Math.sqrt(chi2 / 2))))
  if (df === 2) return Math.max(0, Math.min(1, Math.exp(-chi2 / 2)))
  if (chi2 > 100 && df > 2) {
    // Wilson-Hilferty tail check prevents precision loss far in the tail.
    const z = (Math.cbrt(chi2 / df) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df))
    return Math.max(0, Math.min(1, 1 - normalCdf(z)))
  }
  return regularizedGammaQ(df / 2, chi2 / 2)
}

export function checkSampleRatioMismatch(
  observed: Record<string, number>,
  expectedWeightsBps: Record<string, number>,
): SrmResult {
  const keys = Object.keys(expectedWeightsBps)
  const weightSum = keys.reduce((acc, k) => acc + Math.max(0, expectedWeightsBps[k] ?? 0), 0)
  const total = keys.reduce((acc, k) => acc + Math.max(0, observed[k] ?? 0), 0)
  const df = Math.max(0, keys.length - 1)
  if (total === 0 || weightSum === 0 || df === 0) {
    return { total, chiSquared: 0, degreesOfFreedom: df, pValue: 1, srmDetected: false }
  }
  let chi2 = 0
  for (const key of keys) {
    const expected = total * ((expectedWeightsBps[key] ?? 0) / weightSum)
    if (expected <= 0) continue
    const diff = (observed[key] ?? 0) - expected
    chi2 += (diff * diff) / expected
  }
  const pValue = chiSquaredPValue(chi2, df)
  return {
    total,
    chiSquared: Math.round(chi2 * 10000) / 10000,
    degreesOfFreedom: df,
    pValue: Math.round(pValue * 1_000_000) / 1_000_000,
    srmDetected: total >= 100 && pValue < 0.01,
  }
}

function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null
  if (sorted.length === 1) return sorted[0]
  const pos = (sorted.length - 1) * p
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  if (lo === hi) return sorted[lo]
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo))
}

function roundRatio(num: number, den: number): number | null {
  if (!den || den <= 0) return null
  return Math.round((num / den) * 10_000) / 10_000
}

function roundUnit(num: number, den: number): number | null {
  if (!den || den <= 0) return null
  return Math.round((num / den) * 100) / 100
}

type CurrencyResolver = {
  currency: string | null
  mixedCurrencies: boolean
  currencyNote: string | null
  valueOf: (e: VerifiedCommerceEvent) => number | null
}

function resolveCurrency(events: VerifiedCommerceEvent[]): CurrencyResolver {
  const priced = events.filter(
    (e) =>
      e.priceVerified &&
      (e.event === 'purchase_verified' ||
        e.event === 'subscription_renewed' ||
        e.event === 'purchase_refunded') &&
      e.grossMinor !== null &&
      e.currency !== null,
  )
  const currencies = [...new Set(priced.map((e) => e.currency!))]
  if (currencies.length === 0) {
    return {
      currency: null,
      mixedCurrencies: false,
      currencyNote: null,
      valueOf: () => null,
    }
  }
  if (currencies.length === 1) {
    return {
      currency: currencies[0],
      mixedCurrencies: false,
      currencyNote: null,
      valueOf: (e) => (e.priceVerified ? e.grossMinor : null),
    }
  }
  if (priced.every((e) => e.usdCents !== null)) {
    return {
      currency: 'USD',
      mixedCurrencies: true,
      currencyNote: `Mixed transaction currencies (${currencies.join(', ')}) normalized using verified provider usdCents.`,
      valueOf: (e) => (e.priceVerified ? e.usdCents : null),
    }
  }
  return {
    currency: 'MIXED',
    mixedCurrencies: true,
    currencyNote: `Mixed currencies (${currencies.join(', ')}) without provider USD equivalents; aggregate revenue suppressed to avoid guessing FX rates.`,
    valueOf: () => null,
  }
}

export function computeAnalyticsReport(input: AnalyticsReportInput): AnalyticsReport {
  const asOf = input.asOf ?? Date.now()
  const asOfDay = utcDate(asOf)
  const threshold = (value: number | undefined, fallback: number) => {
    const local = input.dataOrigin === 'local_device_export'
    const floor = local ? 1 : MIN_AGGREGATE_PRIVACY_THRESHOLD
    return Math.max(floor, Number.isFinite(value) ? Math.floor(value!) : (local ? 1 : fallback))
  }
  const privacyThreshold = threshold(input.privacyThreshold, DEFAULT_PRIVACY_THRESHOLD)
  const payerPrivacyThreshold = threshold(input.payerPrivacyThreshold, DEFAULT_PAYER_PRIVACY_THRESHOLD)

  const allCommerce = input.commerceEvents ?? []
  const commerceByEnvironment: Record<CommerceEnvironment, number> = { production: 0, sandbox: 0 }
  for (const e of allCommerce) {
    if (e.environment === 'production' || e.environment === 'sandbox') commerceByEnvironment[e.environment] += 1
  }
  const envCommerce =
    input.environment === 'local'
      ? []
      : allCommerce.filter((e) => e.environment === input.environment && e.occurredAt <= asOf)

  const clientEvents = (input.clientEvents ?? []).filter((e) => e.at <= asOf)

  // Map actor profiles strictly by pseudonymous key.
  const actorMap = new Map<string, ActorProfile>()
  for (const a of input.actors ?? []) {
    if (!isPseudonymousActorKey(a.actorKey) || !isValidDayString(a.cohortDay) || a.cohortDay > asOfDay || a.firstSeenAt > asOf) continue
    const cleanDays = [...new Set((a.activeDays ?? []).filter((d) => isValidDayString(d) && d >= a.cohortDay && d <= asOfDay))].sort()
    actorMap.set(a.actorKey, { ...a, activeDays: cleanDays })
  }
  // Ensure buyers appearing in verified commerce are accounted for if actor profile was supplied separately.
  const players = actorMap.size
  const activeDayActors = new Map<string, Set<string>>()
  for (const actor of actorMap.values()) {
    for (const day of actor.activeDays) {
      let set = activeDayActors.get(day)
      if (!set) {
        set = new Set()
        activeDayActors.set(day, set)
      }
      set.add(actor.actorKey)
    }
  }
  let dauSum = 0
  for (const set of activeDayActors.values()) dauSum += set.size
  const activeDaysCount = activeDayActors.size
  const avgDau = activeDaysCount > 0 ? Math.round((dauSum / activeDaysCount) * 100) / 100 : 0

  const resolver = resolveCurrency(envCommerce)
  const paidEvents = envCommerce.filter((e) => e.event === 'purchase_verified' || e.event === 'subscription_renewed')
  const purchaseEvents = envCommerce.filter((e) => e.event === 'purchase_verified')
  const secondEvents = envCommerce.filter((e) => e.event === 'second_purchase_verified')
  const renewalEvents = envCommerce.filter((e) => e.event === 'subscription_renewed')
  const cancelEvents = envCommerce.filter((e) => e.event === 'subscription_cancelled')
  const refundEvents = envCommerce.filter((e) => e.event === 'purchase_refunded')
  const giftEvents = envCommerce.filter((e) => e.event === 'gift_accepted')

  let pricedTransactions = 0
  let unpricedTransactions = 0
  let grossTotal = 0
  let grossAny = false
  let refundedTotal = 0
  let refundAny = false
  let proceedsTotal = 0
  let proceedsComplete = false
  let proceedsCount = 0

  for (const e of [...paidEvents, ...refundEvents]) {
    if (e.priceVerified) pricedTransactions += 1
    else unpricedTransactions += 1
  }
  for (const e of paidEvents) {
    const val = resolver.valueOf(e)
    if (val !== null) {
      grossTotal += val
      grossAny = true
    }
    if (e.priceVerified && !resolver.mixedCurrencies && e.netMinor !== null) {
      proceedsTotal += e.netMinor
      proceedsCount += 1
      proceedsComplete = true
    }
  }
  for (const e of refundEvents) {
    const val = resolver.valueOf(e)
    if (val !== null) {
      refundedTotal += val
      refundAny = true
    }
  }
  const grossMinor = resolver.currency === 'MIXED' ? null : grossAny ? grossTotal : pricedTransactions === 0 && input.environment !== 'local' ? 0 : null
  const refundedMinor = resolver.currency === 'MIXED' ? null : refundAny ? refundedTotal : refundEvents.length === 0 && grossMinor !== null ? 0 : null
  const netRevenueMinor = grossMinor !== null && refundedMinor !== null ? grossMinor - refundedMinor : null
  const proceedsMinor = proceedsComplete && proceedsCount > 0 ? proceedsTotal : null

  let giftLedgerGrossMinor: number | null = null
  for (const g of giftEvents) {
    const val = resolver.valueOf(g)
    if (val !== null) giftLedgerGrossMinor = (giftLedgerGrossMinor ?? 0) + val
  }

  // Buyer sets & first conversion times
  const firstPurchaseAt = new Map<string, number>()
  const purchaseTxByActor = new Map<string, Set<string>>()
  for (const e of purchaseEvents) {
    const prev = firstPurchaseAt.get(e.actorKey)
    if (prev === undefined || e.occurredAt < prev) firstPurchaseAt.set(e.actorKey, e.occurredAt)
    let txs = purchaseTxByActor.get(e.actorKey)
    if (!txs) {
      txs = new Set()
      purchaseTxByActor.set(e.actorKey, txs)
    }
    txs.add(e.transactionId)
  }
  const repeatBuyerSet = new Set<string>()
  for (const e of secondEvents) repeatBuyerSet.add(e.actorKey)
  for (const [actor, txs] of purchaseTxByActor.entries()) {
    if (txs.size >= 2) repeatBuyerSet.add(actor)
  }
  const payers = firstPurchaseAt.size
  const repeatPayers = repeatBuyerSet.size

  const convTimes: number[] = []
  for (const [actorKey, purchaseMs] of firstPurchaseAt.entries()) {
    const profile = actorMap.get(actorKey)
    if (profile && purchaseMs >= profile.firstSeenAt) convTimes.push(purchaseMs - profile.firstSeenAt)
  }
  convTimes.sort((a, b) => a - b)
  const timeToFirstConversionMs = {
    count: convTimes.length,
    medianMs: percentile(convTimes, 0.5),
    p25Ms: percentile(convTimes, 0.25),
    p75Ms: percentile(convTimes, 0.75),
    meanMs: convTimes.length ? Math.round(convTimes.reduce((a, b) => a + b, 0) / convTimes.length) : null,
  }

  // Only actors who have reached this UTC day can appear in its denominator.
  function computeRetention(actors: Iterable<ActorProfile>, day: number): RetentionMetric {
    let eligible = 0
    let retained = 0
    for (const actor of actors) {
      if (dayDiff(actor.cohortDay, asOfDay) < day) continue
      eligible += 1
      if (actor.activeDays.includes(addDays(actor.cohortDay, day))) retained += 1
    }
    if (eligible > 0 && eligible < privacyThreshold) {
      return { day, retained: null, eligible: null, rate: null, suppressed: true }
    }
    return { day, retained, eligible, rate: roundRatio(retained, eligible) }
  }
  const retention = {
    d1: computeRetention(actorMap.values(), 1),
    d7: computeRetention(actorMap.values(), 7),
    d30: computeRetention(actorMap.values(), 30),
    d90: computeRetention(actorMap.values(), 90),
  }

  // Subscription renewal & cancellation
  const initialSubs = purchaseEvents.filter((e) => e.billingPeriod === 'P1M' || e.billingPeriod === 'P1Y')
  const renewedSubKeys = new Set(renewalEvents.map((e) => `${e.actorKey}:${e.logicalProduct}`))
  const cancelledSubKeys = new Set(cancelEvents.map((e) => `${e.actorKey}:${e.logicalProduct}`))
  let eligibleForRenewal = 0
  let renewed = 0
  let cancelled = 0
  for (const sub of initialSubs) {
    const subKey = `${sub.actorKey}:${sub.logicalProduct}`
    const cycleMs = (sub.billingPeriod === 'P1Y' ? 365 : 30) * DAY_MS
    const mature = sub.occurredAt + cycleMs <= asOf
    const didRenew = renewedSubKeys.has(subKey)
    const didCancel = cancelledSubKeys.has(subKey)
    if (mature || didRenew || didCancel) {
      eligibleForRenewal += 1
      if (didRenew) renewed += 1
      if (didCancel) cancelled += 1
    }
  }

  // 7-day cosmetic usage after verified purchase
  const equipsByActorProduct = new Map<string, number[]>()
  for (const ev of clientEvents) {
    if (ev.name !== 'cosmetic_equipped' || !ev.actorKey || !ev.product) continue
    const logical = normalizeLogicalProduct(ev.product)
    const key = `${ev.actorKey}:${logical}`
    let list = equipsByActorProduct.get(key)
    if (!list) {
      list = []
      equipsByActorProduct.set(key, list)
    }
    list.push(ev.at)
  }
  const firstCosmeticBuy = new Map<string, { actorKey: string; product: string; at: number }>()
  for (const e of purchaseEvents) {
    if (!isCosmeticLogicalProduct(e.logicalProduct)) continue
    const key = `${e.actorKey}:${e.logicalProduct}`
    const prev = firstCosmeticBuy.get(key)
    if (!prev || e.occurredAt < prev.at) {
      firstCosmeticBuy.set(key, { actorKey: e.actorKey, product: e.logicalProduct, at: e.occurredAt })
    }
  }
  let usageEligible = 0
  let usageEquipped = 0
  const usageByProduct = new Map<string, { eligible: number; equipped: number }>()
  for (const [key, item] of firstCosmeticBuy.entries()) {
    if (item.at + 7 * DAY_MS > asOf) continue
    usageEligible += 1
    const bucket = usageByProduct.get(item.product) ?? { eligible: 0, equipped: 0 }
    bucket.eligible += 1
    const times = equipsByActorProduct.get(key) ?? []
    if (times.some((t) => t >= item.at && t <= item.at + 7 * DAY_MS)) {
      usageEquipped += 1
      bucket.equipped += 1
    }
    usageByProduct.set(item.product, bucket)
  }

  // Funnel (12 client events + verified commerce milestones)
  const funnelCounts = new Map<string, { count: number; actors: Set<string> }>()
  for (const name of CLIENT_EVENTS) funnelCounts.set(name, { count: 0, actors: new Set() })
  for (const ev of clientEvents) {
    const slot = funnelCounts.get(ev.name)
    if (!slot) continue
    slot.count += 1
    if (ev.actorKey) slot.actors.add(ev.actorKey)
  }
  const funnel: FunnelStep[] = []
  let prevBasis = 0
  let startBasis = 0
  for (const name of CLIENT_EVENTS) {
    const slot = funnelCounts.get(name)!
    const basis = slot.actors.size > 0 ? slot.actors.size : slot.count
    if (funnel.length === 0) startBasis = basis
    funnel.push({
      name,
      layer: 'client_opt_in',
      count: slot.count,
      distinctActors: slot.actors.size,
      conversionFromPrev: funnel.length === 0 ? 1 : roundRatio(basis, prevBasis),
      conversionFromStart: roundRatio(basis, startBasis),
    })
    prevBasis = basis
  }
  for (const name of ['purchase_verified', 'second_purchase_verified'] as const) {
    const list = name === 'purchase_verified' ? purchaseEvents : secondEvents
    const actors = new Set(list.map((e) => e.actorKey))
    funnel.push({
      name,
      layer: 'verified_server',
      count: list.length,
      distinctActors: actors.size,
      conversionFromPrev: roundRatio(actors.size, prevBasis),
      conversionFromStart: roundRatio(actors.size, startBasis),
    })
    prevBasis = actors.size
  }

  // Cohort table (grouped by cohortDay)
  const actorsByCohort = new Map<string, ActorProfile[]>()
  for (const actor of actorMap.values()) {
    const list = actorsByCohort.get(actor.cohortDay) ?? []
    list.push(actor)
    actorsByCohort.set(actor.cohortDay, list)
  }
  // Index transactions once. Only count activity from a player's own cohort day onward.
  const cohortEvents = new Map<string, VerifiedCommerceEvent[]>()
  for (const e of [...paidEvents, ...refundEvents]) {
    const cohortDay = actorMap.get(e.actorKey)?.cohortDay
    if (!cohortDay || e.day < cohortDay) continue
    let events = cohortEvents.get(cohortDay)
    if (!events) {
      events = []
      cohortEvents.set(cohortDay, events)
    }
    events.push(e)
  }
  const rawCohorts = [...actorsByCohort.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  const cohorts: CohortRow[] = rawCohorts.map(([cohortDay, list]) => {
    const size = list.length
    const suppressed = size > 0 && size < privacyThreshold
    const matureAge = dayDiff(cohortDay, asOfDay)
    const events = cohortEvents.get(cohortDay) ?? []
    const cohortPayers = new Set(
      events.filter((e) => e.event === 'purchase_verified').map((e) => e.actorKey),
    ).size
    const revenueSuppressed = !suppressed && cohortPayers > 0 && cohortPayers < payerPrivacyThreshold
    if (suppressed) {
      return {
        cohortDay,
        size: null,
        suppressed: true,
        suppressionReason: `Suppressed (<${privacyThreshold} players)`,
        d1: null,
        d7: null,
        d30: null,
        d90: null,
        payers: null,
        revenueSuppressed: true,
        ltvD1Minor: null,
        ltvD7Minor: null,
        ltvD30Minor: null,
        ltvD90Minor: null,
        hiddenRevenueDays: [],
        ltvTotalMinor: null,
      }
    }
    const hiddenRevenueDays: number[] = []
    const ltv = (age: number | null) => {
      if (revenueSuppressed) return null
      if (age !== null && matureAge < age) return null
      if (resolver.currency === 'MIXED') return null
      const pricedBuyers = new Set<string>()
      let total = 0
      let hasActivity = false
      for (const e of events) {
        if (age !== null && dayDiff(cohortDay, e.day) > age) continue
        hasActivity = true
        const value = resolver.valueOf(e)
        if (value === null) continue
        if (e.event === 'purchase_refunded') total -= value
        else {
          total += value
          pricedBuyers.add(e.actorKey)
        }
      }
      // Neither later payments nor unpriced transactions can unmask an earlier buyer.
      // A refund alone is sensitive too. Keep genuine zero-activity windows at zero.
      if (hasActivity && pricedBuyers.size < payerPrivacyThreshold) {
        if (age !== null) hiddenRevenueDays.push(age)
        return null
      }
      return roundUnit(total, size)
    }
    return {
      cohortDay,
      size,
      suppressed: false,
      suppressionReason: null,
      d1: matureAge >= 1 ? computeRetention(list, 1) : null,
      d7: matureAge >= 7 ? computeRetention(list, 7) : null,
      d30: matureAge >= 30 ? computeRetention(list, 30) : null,
      d90: matureAge >= 90 ? computeRetention(list, 90) : null,
      payers: revenueSuppressed ? null : cohortPayers,
      revenueSuppressed,
      ltvD1Minor: ltv(1),
      ltvD7Minor: ltv(7),
      ltvD30Minor: ltv(30),
      ltvD90Minor: ltv(90),
      hiddenRevenueDays,
      ltvTotalMinor: ltv(null),
    }
  })

  // Product & Collection tables
  const productOrder = products
    .filter((p) => p.id === 'dominion' || p.id === 'starter' || p.id === 'season' || p.id === 'plus-month' || p.id === 'plus-year' || !!p.animation)
    .map((p) => p.id)
  const productSet = new Set(productOrder)
  for (const e of envCommerce) productSet.add(e.logicalProduct)
  for (const ev of clientEvents) if (ev.product) productSet.add(normalizeLogicalProduct(ev.product))

  const productRows: ProductMetricRow[] = [...productSet].map((product) => {
    const collection = productCollection(product)
    const pClient = clientEvents.filter((e) => e.product && normalizeLogicalProduct(e.product) === product)
    const offerViews = pClient.filter((e) => e.name === 'offer_viewed').length
    const previews = pClient.filter((e) => e.name === 'cosmetic_previewed').length
    const tryOns = pClient.filter((e) => e.name === 'try_on_completed').length
    const checkoutStarted = pClient.filter((e) => e.name === 'checkout_started').length
    const checkoutCancelled = pClient.filter((e) => e.name === 'checkout_cancelled').length

    const pBuys = purchaseEvents.filter((e) => e.logicalProduct === product)
    const pRenew = renewalEvents.filter((e) => e.logicalProduct === product)
    const pCancel = cancelEvents.filter((e) => e.logicalProduct === product)
    const pRefund = refundEvents.filter((e) => e.logicalProduct === product)
    const buyerCounts = new Map<string, number>()
    for (const b of pBuys) buyerCounts.set(b.actorKey, (buyerCounts.get(b.actorKey) ?? 0) + 1)
    const uniqueBuyers = buyerCounts.size
    const repeatBuyers = [...buyerCounts.values()].filter((n) => n >= 2).length
    const paidCount = pBuys.length + pRenew.length

    let pGross = 0
    let pRefunded = 0
    for (const e of [...pBuys, ...pRenew]) {
      const val = resolver.valueOf(e)
      if (val !== null) pGross += val
    }
    for (const e of pRefund) {
      const val = resolver.valueOf(e)
      if (val !== null) pRefunded += val
    }
    const usage = usageByProduct.get(product) ?? { eligible: 0, equipped: 0 }
    const suppressed = uniqueBuyers > 0 && uniqueBuyers < payerPrivacyThreshold
    const pGrossMinor = resolver.currency === 'MIXED' || suppressed ? null : pGross
    const pRefundMinor = resolver.currency === 'MIXED' || suppressed ? null : pRefunded
    return {
      product,
      collection,
      offerViews,
      previews,
      tryOns,
      checkoutStarted,
      checkoutCancelled,
      verifiedPurchases: suppressed ? null : pBuys.length,
      repeatBuyers: suppressed ? null : repeatBuyers,
      uniqueBuyers: suppressed ? null : uniqueBuyers,
      renewals: suppressed ? null : pRenew.length,
      cancellations: suppressed ? null : pCancel.length,
      refundCount: suppressed ? null : pRefund.length,
      grossMinor: pGrossMinor,
      refundedMinor: pRefundMinor,
      netRevenueMinor: pGrossMinor !== null && pRefundMinor !== null ? pGrossMinor - pRefundMinor : null,
      refundRateByCount: suppressed ? null : roundRatio(pRefund.length, paidCount),
      usage7dEligible: usage.eligible,
      usage7dEquipped: suppressed ? null : usage.equipped,
      usage7dRate: suppressed ? null : roundRatio(usage.equipped, usage.eligible),
      suppressed,
      suppressionReason: suppressed ? `Revenue redacted (<${payerPrivacyThreshold} buyers)` : null,
    }
  })

  const collectionOrder = ['first-flight', 'heroes', 'kingdom', 'season', 'plus']
  const collectionSet = new Set(collectionOrder)
  for (const r of productRows) collectionSet.add(r.collection)
  const collectionRows: CollectionMetricRow[] = [...collectionSet].map((col) => {
    const pClient = clientEvents.filter((e) => (e.product ? productCollection(e.product) : e.collection) === col)
    const cBuys = purchaseEvents.filter((e) => e.collection === col)
    const cRenew = renewalEvents.filter((e) => e.collection === col)
    const cRefund = refundEvents.filter((e) => e.collection === col)
    const buyers = new Set(cBuys.map((e) => e.actorKey)).size
    const suppressed = buyers > 0 && buyers < payerPrivacyThreshold
    let cGross = 0
    let cRefunded = 0
    for (const e of [...cBuys, ...cRenew]) {
      const val = resolver.valueOf(e)
      if (val !== null) cGross += val
    }
    for (const e of cRefund) {
      const val = resolver.valueOf(e)
      if (val !== null) cRefunded += val
    }
    const cGrossMinor = resolver.currency === 'MIXED' || suppressed ? null : cGross
    const cRefundMinor = resolver.currency === 'MIXED' || suppressed ? null : cRefunded
    return {
      collection: col,
      offerViews: pClient.filter((e) => e.name === 'offer_viewed').length,
      previews: pClient.filter((e) => e.name === 'cosmetic_previewed').length,
      tryOns: pClient.filter((e) => e.name === 'try_on_completed').length,
      checkoutStarted: pClient.filter((e) => e.name === 'checkout_started').length,
      verifiedPurchases: suppressed ? null : cBuys.length,
      uniqueBuyers: suppressed ? null : buyers,
      refundCount: suppressed ? null : cRefund.length,
      grossMinor: cGrossMinor,
      refundedMinor: cRefundMinor,
      netRevenueMinor: cGrossMinor !== null && cRefundMinor !== null ? cGrossMinor - cRefundMinor : null,
      refundRateByCount: suppressed ? null : roundRatio(cRefund.length, cBuys.length + cRenew.length),
      suppressed,
      suppressionReason: suppressed ? `Revenue redacted (<${payerPrivacyThreshold} buyers)` : null,
    }
  })

  // Dimension breakdowns with primary + secondary privacy suppression
  function buildDimension(keyFn: (a: ActorProfile) => string | undefined): DimensionSliceRow[] {
    const groups = new Map<string, ActorProfile[]>()
    for (const actor of actorMap.values()) {
      const key = keyFn(actor) ?? 'unknown'
      const list = groups.get(key) ?? []
      list.push(actor)
      groups.set(key, list)
    }
    const rows = [...groups.entries()].map(([key, list]) => {
      const actorSet = new Set(list.map((a) => a.actorKey))
      const sliceBuys = purchaseEvents.filter((e) => actorSet.has(e.actorKey))
      const sliceRenew = renewalEvents.filter((e) => actorSet.has(e.actorKey))
      const sliceRefund = refundEvents.filter((e) => actorSet.has(e.actorKey))
      const slicePayers = new Set(sliceBuys.map((e) => e.actorKey))
      const sliceRepeat = new Set(secondEvents.filter((e) => actorSet.has(e.actorKey)).map((e) => e.actorKey))
      for (const actorKey of slicePayers) {
        if (sliceBuys.filter((e) => e.actorKey === actorKey).length >= 2) sliceRepeat.add(actorKey)
      }
      let sliceDau = 0
      for (const actor of list) sliceDau += actor.activeDays.length
      let g = 0
      let r = 0
      for (const e of [...sliceBuys, ...sliceRenew]) {
        const val = resolver.valueOf(e)
        if (val !== null) g += val
      }
      for (const e of sliceRefund) {
        const val = resolver.valueOf(e)
        if (val !== null) r += val
      }
      const d1 = computeRetention(list, 1)
      const d7 = computeRetention(list, 7)
      const rawGross = resolver.currency === 'MIXED' ? null : g
      const rawRefund = resolver.currency === 'MIXED' ? null : r
      const rawNet = rawGross !== null && rawRefund !== null ? rawGross - rawRefund : null
      return {
        rawActors: list.length,
        rawPayers: slicePayers.size,
        row: {
          key,
          actors: list.length,
          payers: slicePayers.size,
          repeatPayers: sliceRepeat.size,
          d1Rate: d1.rate,
          d7Rate: d7.rate,
          firstConversionRate: roundRatio(slicePayers.size, list.length),
          repeatConversionRate: roundRatio(sliceRepeat.size, slicePayers.size),
          grossMinor: rawGross,
          refundedMinor: rawRefund,
          netRevenueMinor: rawNet,
          arpdauNetMinor: rawNet === null ? null : roundUnit(rawNet, sliceDau),
          arppuNetMinor: rawNet === null ? null : roundUnit(rawNet, slicePayers.size),
          rpiNetMinor: rawNet === null ? null : roundUnit(rawNet, list.length),
          refundRateByCount: roundRatio(sliceRefund.length, sliceBuys.length + sliceRenew.length),
          suppressed: false,
          revenueSuppressed: false,
          suppressionReason: null,
        } as DimensionSliceRow,
      }
    })

    const redactAll = (entry: (typeof rows)[number], reason: 'below_privacy_threshold' | 'secondary_differencing_guard') => {
      entry.row.actors = null
      entry.row.payers = null
      entry.row.repeatPayers = null
      entry.row.d1Rate = null
      entry.row.d7Rate = null
      entry.row.firstConversionRate = null
      entry.row.repeatConversionRate = null
      entry.row.grossMinor = null
      entry.row.refundedMinor = null
      entry.row.netRevenueMinor = null
      entry.row.arpdauNetMinor = null
      entry.row.arppuNetMinor = null
      entry.row.rpiNetMinor = null
      entry.row.refundRateByCount = null
      entry.row.suppressed = true
      entry.row.revenueSuppressed = true
      entry.row.suppressionReason = reason
    }
    const redactRevenue = (entry: (typeof rows)[number]) => {
      entry.row.payers = null
      entry.row.repeatPayers = null
      entry.row.firstConversionRate = null
      entry.row.repeatConversionRate = null
      entry.row.grossMinor = null
      entry.row.refundedMinor = null
      entry.row.netRevenueMinor = null
      entry.row.arpdauNetMinor = null
      entry.row.arppuNetMinor = null
      entry.row.rpiNetMinor = null
      entry.row.refundRateByCount = null
      entry.row.revenueSuppressed = true
      if (!entry.row.suppressionReason) entry.row.suppressionReason = 'payer_threshold'
    }

    // Primary actor suppression
    const primaryActorSuppressed = rows.filter((r) => r.rawActors > 0 && r.rawActors < privacyThreshold)
    for (const entry of primaryActorSuppressed) redactAll(entry, 'below_privacy_threshold')
    // Secondary differencing guard: prevent recovering a single hidden slice by subtracting from the total.
    if (primaryActorSuppressed.length === 1) {
      const candidate = rows
        .filter((r) => !r.row.suppressed && r.rawActors > 0)
        .sort((a, b) => a.rawActors - b.rawActors || a.row.key.localeCompare(b.row.key))[0]
      if (candidate) redactAll(candidate, 'secondary_differencing_guard')
    }

    // Payer-level suppression for non-suppressed slices with tiny payer counts
    const primaryPayerSuppressed = rows.filter(
      (r) => !r.row.suppressed && r.rawPayers > 0 && r.rawPayers < payerPrivacyThreshold,
    )
    for (const entry of primaryPayerSuppressed) redactRevenue(entry)
    if (primaryPayerSuppressed.length === 1) {
      const candidate = rows
        .filter((r) => !r.row.suppressed && !r.row.revenueSuppressed && r.rawPayers > 0)
        .sort((a, b) => a.rawPayers - b.rawPayers || a.row.key.localeCompare(b.row.key))[0]
      if (candidate) redactRevenue(candidate)
    }

    return rows
      .sort((a, b) => b.rawActors - a.rawActors || a.row.key.localeCompare(b.row.key))
      .map((r) => r.row)
  }

  // Experiments readout
  const experiments: ExperimentReportRow[] = (input.experiments ?? DEFAULT_EXPERIMENTS).map((def) => {
    const validation = validateExperimentDefinition(def)
    const noUnquotedPriceVerified =
      validation.valid ||
      !validation.errors.some((e) => e.includes('Forbidden price'))
    const observedCounts: Record<string, number> = {}
    const expectedWeights: Record<string, number> = {}
    for (const v of def.variants) {
      observedCounts[v.id] = 0
      expectedWeights[v.id] = v.weightBps
    }
    const actorsByVariant = new Map<string, Set<string>>()
    for (const v of def.variants) actorsByVariant.set(v.id, new Set())
    for (const actor of actorMap.values()) {
      const assigned = actor.experiments?.[def.id]
      if (assigned && actorsByVariant.has(assigned)) {
        actorsByVariant.get(assigned)!.add(actor.actorKey)
      }
    }
    for (const v of def.variants) observedCounts[v.id] = actorsByVariant.get(v.id)!.size
    const srm = checkSampleRatioMismatch(observedCounts, expectedWeights)
    const privacySuppressed = def.variants.some((v) => {
      const c = observedCounts[v.id]
      return c > 0 && c < privacyThreshold
    })
    return {
      id: def.id,
      title: def.title,
      hypothesis: def.hypothesis,
      surface: def.surface,
      status: def.status,
      valid: validation.valid,
      errors: validation.errors,
      noUnquotedPriceVerified,
      privacySuppressed,
      srm,
      variants: def.variants.map((v) => {
        const set = actorsByVariant.get(v.id)!
        const n = set.size
        const shopOpened = new Set(
          clientEvents.filter((e) => e.name === 'shop_opened' && e.actorKey && set.has(e.actorKey)).map((e) => e.actorKey!),
        ).size
        const tryOnCompleted = new Set(
          clientEvents
            .filter((e) => e.name === 'try_on_completed' && e.actorKey && set.has(e.actorKey))
            .map((e) => e.actorKey!),
        ).size
        const checkoutStarted = new Set(
          clientEvents
            .filter((e) => e.name === 'checkout_started' && e.actorKey && set.has(e.actorKey))
            .map((e) => e.actorKey!),
        ).size
        const buyers = new Set(purchaseEvents.filter((e) => set.has(e.actorKey)).map((e) => e.actorKey)).size
        const hideBuyers = privacySuppressed || (buyers > 0 && buyers < payerPrivacyThreshold)
        return {
          id: v.id,
          label: v.label,
          expectedShare: Math.round((v.weightBps / 10_000) * 10_000) / 10_000,
          observedActors: privacySuppressed ? null : n,
          observedShare: privacySuppressed ? null : roundRatio(n, srm.total),
          shopOpened: privacySuppressed ? null : shopOpened,
          tryOnCompleted: privacySuppressed ? null : tryOnCompleted,
          checkoutStarted: privacySuppressed ? null : checkoutStarted,
          verifiedBuyers: hideBuyers ? null : buyers,
          conversionRate: hideBuyers ? null : roundRatio(buyers, n),
        }
      }),
    }
  })

  const ingest = input.ingestSummary ?? {
    accepted: envCommerce.length,
    duplicates: 0,
    rejected: 0,
  }

  return {
    meta: {
      schema: DATASET_SCHEMA,
      environment: input.environment,
      asOf,
      asOfDay,
      dataOrigin: input.dataOrigin,
      isMockFixture: input.isMockFixture,
      privacyThreshold,
      payerPrivacyThreshold,
      currency: resolver.currency,
      mixedCurrencies: resolver.mixedCurrencies,
      currencyNote: resolver.currencyNote,
    },
    integrity: {
      clientEventCount: clientEvents.length,
      commerceEventCountInEnv: envCommerce.length,
      commerceByEnvironment: ingest.byEnvironment ?? commerceByEnvironment,
      ingestAccepted: ingest.accepted,
      ingestDuplicates: ingest.duplicates,
      ingestRejected: ingest.rejected,
      pricedTransactions,
      unpricedTransactions,
      giftsAccepted: giftEvents.length,
      giftLedgerGrossMinor,
      neverAssumedCatalogPrices: true,
      neverAssumedRefundsFromOwned: true,
    },
    summary: {
      players,
      activeDaysCount,
      dauSum,
      avgDau,
      payers,
      repeatPayers,
      paidTransactions: paidEvents.length,
      grossMinor,
      refundedMinor,
      netRevenueMinor,
      proceedsMinor,
      arpdauGrossMinor: grossMinor === null ? null : roundUnit(grossMinor, dauSum),
      arpdauNetMinor: netRevenueMinor === null ? null : roundUnit(netRevenueMinor, dauSum),
      arppuGrossMinor: grossMinor === null ? null : roundUnit(grossMinor, payers),
      arppuNetMinor: netRevenueMinor === null ? null : roundUnit(netRevenueMinor, payers),
      rpiGrossMinor: grossMinor === null ? null : roundUnit(grossMinor, players),
      rpiNetMinor: netRevenueMinor === null ? null : roundUnit(netRevenueMinor, players),
      firstConversion: { payers, players, rate: roundRatio(payers, players) },
      repeatConversion: { repeatPayers, payers, rate: roundRatio(repeatPayers, payers) },
      timeToFirstConversionMs,
      retention,
      renewal: {
        initialSubscriptions: initialSubs.length,
        eligibleForRenewal,
        renewed,
        cancelled,
        renewalRate: roundRatio(renewed, eligibleForRenewal),
        cancelRate: roundRatio(cancelled, eligibleForRenewal),
      },
      refund: {
        refundCount: refundEvents.length,
        paidTransactionCount: paidEvents.length,
        refundRateByCount: roundRatio(refundEvents.length, paidEvents.length),
        refundedMinor,
        grossMinor,
        refundRateByRevenue:
          grossMinor !== null && refundedMinor !== null ? roundRatio(refundedMinor, grossMinor) : null,
      },
      usage7d: {
        eligibleBuyers: usageEligible,
        equippedWithin7d: usageEquipped,
        rate: roundRatio(usageEquipped, usageEligible),
      },
    },
    funnel,
    cohorts,
    products: productRows,
    collections: collectionRows,
    breakdowns: {
      country: buildDimension((a) => a.country),
      source: buildDimension((a) => a.source),
      platform: buildDimension((a) => a.platform),
      mode: buildDimension((a) => a.mode),
    },
    experiments,
  }
}
