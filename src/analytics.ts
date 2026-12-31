import {
  CLIENT_EVENTS,
  DEFAULT_EXPERIMENTS,
  LOCAL_EXPORT_SCHEMA,
  assignLocalExperiment,
  isClientEventName,
  isPseudonymousActorKey,
  sanitizeTrackDetails,
  type ClientEventName,
  type ExperimentDefinition,
  type LocalAnalyticsEvent,
  type LocalAnalyticsExport,
  type LocalExperimentResult,
  type TrackDetails,
} from '../packages/game-core/analytics.ts'

export {
  CLIENT_EVENTS,
  DEFAULT_EXPERIMENTS,
  LOCAL_EXPORT_SCHEMA,
  type ClientEventName,
  type ExperimentDefinition,
  type LocalAnalyticsEvent,
  type LocalAnalyticsExport,
  type LocalExperimentResult,
  type TrackDetails,
}

export const CONSENT_KEY = 'witlands.insights.opt-in'
export const JOURNAL_KEY = 'witlands.insights.local'
export const EXP_SALT_KEY = 'witlands.insights.exp-salt'
const MAX_LOCAL_EVENTS = 500

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function safeStorage(): StorageLike | null {
  try {
    const store = (globalThis as { localStorage?: StorageLike }).localStorage
    if (!store || typeof store.getItem !== 'function' || typeof store.setItem !== 'function' || typeof store.removeItem !== 'function') {
      return null
    }
    return store
  } catch {
    return null
  }
}

function randomLocalSalt(): string {
  try {
    const cryptoApi = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto
    if (cryptoApi?.getRandomValues) {
      const bytes = new Uint8Array(8)
      cryptoApi.getRandomValues(bytes)
      return 'loc_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    }
  } catch {
    /* Fall through to non-cryptographic local fallback. */
  }
  const part = () => Math.floor(Math.random() * 0x1_0000_0000).toString(16).padStart(8, '0')
  return 'loc_' + part() + part()
}

function readRawRows(store: StorageLike): LocalAnalyticsEvent[] {
  try {
    const raw = store.getItem(JOURNAL_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const clean: LocalAnalyticsEvent[] = []
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue
      const row = item as Record<string, unknown>
      if (!isClientEventName(row.name)) continue
      if (typeof row.at !== 'number' || !Number.isFinite(row.at) || row.at <= 0) continue
      const tags = sanitizeTrackDetails(row as TrackDetails)
      clean.push({ at: Math.floor(row.at), name: row.name, ...tags })
    }
    return clean.slice(-MAX_LOCAL_EVENTS)
  } catch {
    return []
  }
}

/** Local-only opt-in consent state. Always defaults to false. */
export function getConsent(): boolean {
  const store = safeStorage()
  if (!store) return false
  try {
    return store.getItem(CONSENT_KEY) === 'yes'
  } catch {
    return false
  }
}

/**
 * Enable or withdraw local-only analytics consent.
 * Withdrawal erases the journal and experiment salt BEFORE removing consent,
 * so the enabled state survives a partial delete and false is returned on any
 * storage deletion or readback failure. Never touches game saves or throws.
 */
export function setConsent(enabled: boolean): boolean {
  const store = safeStorage()
  if (!store) return false
  if (enabled) {
    try {
      store.setItem(CONSENT_KEY, 'yes')
      return store.getItem(CONSENT_KEY) === 'yes'
    } catch {
      /* Storage restrictions must never prevent play. */
      return false
    }
  }
  let erasedData = true
  for (const key of [JOURNAL_KEY, EXP_SALT_KEY]) {
    try {
      store.removeItem(key)
      if (store.getItem(key) !== null) erasedData = false
    } catch {
      erasedData = false
    }
  }
  if (!erasedData) return false
  try {
    store.removeItem(CONSENT_KEY)
    return store.getItem(CONSENT_KEY) === null
  } catch {
    return false
  }
}

/**
 * Record an allowlisted client funnel event on this device only.
 * Rejects commerce/unknown events and strips identifiers/free text/prices.
 * Zero network calls; never throws.
 */
export function track(name: ClientEventName | (string & {}), details: TrackDetails = {}): boolean {
  if (!isClientEventName(name) || !getConsent()) return false
  const store = safeStorage()
  if (!store) return false
  try {
    const rows = readRawRows(store)
    const tags = sanitizeTrackDetails(details)
    rows.push({ at: Date.now(), name, ...tags })
    store.setItem(JOURNAL_KEY, JSON.stringify(rows.slice(-MAX_LOCAL_EVENTS)))
    return true
  } catch {
    return false
  }
}

/** Read sanitized local events when consent is active; returns [] otherwise. */
export function readLocalEvents(): LocalAnalyticsEvent[] {
  if (!getConsent()) return []
  const store = safeStorage()
  if (!store) return []
  return readRawRows(store)
}

/** Delete recorded local analytics events without changing consent. */
export function clearLocalEvents(): boolean {
  const store = safeStorage()
  if (!store) return false
  try {
    store.removeItem(JOURNAL_KEY)
    return store.getItem(JOURNAL_KEY) === null
  } catch {
    return false
  }
}

/**
 * Controlled opt-in local experiment assignment using an ephemeral salt that
 * is erased on consent withdrawal. Never assigns when consent is off and
 * rejects definitions that attempt unquoted price or gameplay changes.
 */
export function getLocalExperiment(definition: ExperimentDefinition, now = Date.now()): LocalExperimentResult {
  if (!getConsent()) {
    return assignLocalExperiment(definition, { consent: false, subjectKey: null, now })
  }
  const store = safeStorage()
  let salt: string | null = null
  if (store) {
    try {
      const existing = store.getItem(EXP_SALT_KEY)
      if (isPseudonymousActorKey(existing)) {
        salt = existing
      } else {
        salt = randomLocalSalt()
        store.setItem(EXP_SALT_KEY, salt)
      }
    } catch {
      salt = null
    }
  }
  return assignLocalExperiment(definition, { consent: true, subjectKey: salt, now })
}

/** Export the local device's opt-in log for offline dashboard inspection. */
export function exportLocalAnalytics(now = Date.now()): LocalAnalyticsExport | null {
  if (!getConsent()) return null
  const events = readLocalEvents()
  const experiments = DEFAULT_EXPERIMENTS.map((def) => getLocalExperiment(def, now))
  return {
    schema: LOCAL_EXPORT_SCHEMA,
    dataOrigin: 'local_device_export',
    isMockFixture: false,
    environment: 'local',
    exportedAt: now,
    consent: true,
    eventCount: events.length,
    events,
    experiments,
  }
}
