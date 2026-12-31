# Witlands Private Conversion Analytics

Local-only opt-in funnel tracking, trusted-server commerce ingestion, privacy-thresholded metric computation, controlled local experiment assignment, and an offline HTML dashboard.

> **No live telemetry, no external SDKs, no network calls, and no credentials exist in this module.**

## Files

| Path | Responsibility |
| --- | --- |
| `packages/game-core/analytics.ts` | Pure TypeScript contracts, allowlists, identifier stripping, verified commerce ledger (`ingestVerifiedCommerce`, `revenueCatWebhookToCommerceInput`), retention/LTV/unit-economics math, primary + secondary privacy suppression, experiment validator/assigner, and SRM chi-squared check. |
| `src/analytics.ts` | Device-local opt-in client API (`getConsent`, `setConsent`, `track`, `readLocalEvents`, `clearLocalEvents`, `getLocalExperiment`, `exportLocalAnalytics`). |
| `tools/analytics.mjs` | CLI + library for deterministic synthetic mock fixtures, dataset/local-export analysis, and single-file offline HTML dashboard generation. |
| `tests/analytics.test.mjs` | Unit and invariant tests covering privacy, erasure, idempotency, environment split, exact arithmetic, suppression, experiments, and CSP/offline HTML guarantees. |
| `tests/analytics-dashboard.mjs` | Playwright verification (Chromium & WebKit) checking zero network requests, interactive tabs, mock-fixture labeling, offline local-export loading, privacy suppression badges, and responsive screenshots (`320×568` to `1366×900`). |

## Privacy & Consent Model

- **Default off:** `getConsent()` returns `false` unless the player explicitly toggles `witlands.insights.opt-in` to `'yes'` via Settings (`src/Shop.tsx`).
- **Full erasure on withdrawal:** Calling `setConsent(false)` deletes `witlands.insights.local` and `witlands.insights.exp-salt` first, verifies readback is `null`, and only then removes `witlands.insights.opt-in`. If any deletion fails, `setConsent(false)` returns `false` and the enabled consent flag survives intact so `Shop.tsx` warns the player to retry. It never touches `witlands.journey.2` or gameplay progress.
- **Storage-failure safe:** All storage reads/writes/removals are wrapped in `try/catch`; failures never throw or block play, and `setConsent(true)` returns `getConsent()` so the UI accurately reflects persistence failures.
- **Local-only:** `track()` stores at most 500 sanitized events on-device and sends zero network requests.
- **Zero raw identifiers:** UUIDs, emails, URLs, JWTs, long hex tokens, free text, and price fields are stripped from client events and rejected in commerce/experiment actor keys (`isPseudonymousActorKey`).

## Client Event Allowlist (12 Events)

Client `track(name, details)` accepts **only** these 12 events:

1. `first_round_completed`
2. `second_round_started`
3. `first_capture`
4. `first_chest_opened`
5. `cosmetic_previewed`
6. `shop_opened`
7. `offer_viewed`
8. `try_on_completed`
9. `checkout_started`
10. `account_connection_started`
11. `checkout_cancelled`
12. `cosmetic_equipped`

Commerce event names (`purchase_verified`, `purchase_refunded`, etc.) and unknown names are unconditionally rejected on the client. Allowed sanitized detail keys are `product`, `collection` (`forYou` normalizes to `for-you`), `mode`, `game`, `platform`, `locale`, `country`, `source`, `experiment`, and `variant`.

## Trusted-Server Commerce Integration

Provider integration in `supabase/functions/purchases/index.ts` (or a private server job) must call `packages/game-core/analytics.ts` **after** authenticated server verification:

- **Trusted sources only:** `revenuecat_server_lookup`, `revenuecat_verified_webhook`, `store_server_receipt`, `gift_server_ledger`.
- **Never trust client or `owned` snapshots:** Records lacking `verifiedByServer: true`, using untrusted sources, or shaped like `{ owned: [...] }` are rejected. Prices and refunds are **never** inferred from `catalog.ts` or missing inventory snapshots.
- **Dated season SKUs:** `kind: 'purchase'` rejects undated `'season'`; supply the exact 28-day UTC SKU (`season-YYYY-MM-DD`). Reports roll dated SKUs up to logical product `'season'`.
- **Idempotency & environment split:** Deduplication key is `${environment}:${kind}:${transactionId}`. `production` and `sandbox` are strictly isolated; `second_purchase_verified` fires at most once per `(environment, actorKey)` on the second distinct verified purchase and carries `null` revenue fields so totals are never double counted.
- **RevenueCat webhook mapping:** `revenueCatWebhookToCommerceInput(event, { actorKey, serverReconciled, cohortDay?, sourceChannel? })` requires `serverReconciled: true` and maps:
  - `INITIAL_PURCHASE` / `NON_RENEWING_PURCHASE` → `purchase` (`purchase_verified`)
  - `RENEWAL` → `renewal` (`subscription_renewed`)
  - `REFUND` or `CANCELLATION` with `cancel_reason: 'CUSTOMER_SUPPORT'` → `refund` (`purchase_refunded`)
  - Other `CANCELLATION` → `cancellation` (`subscription_cancelled`)
  - Missing price/currency remains `priceVerified: false`, `grossMinor: null`, `currency: null` (reported honestly under `integrity.unpricedTransactions`).
- **Gifts:** `gift_accepted` is counted separately from direct gross purchase revenue to avoid double-counting sender purchase and recipient redemption.

## Metrics & Privacy Thresholds

- **Retention D1 / D7 / D30:** UTC cohort-day matching, maturity-gated (`cohortDay + N <= asOfDay`). Immature cohorts display `Pending`.
- **First & Repeat Conversion:** Distinct verified buyers / total players; `second_purchase_verified` actors / distinct verified buyers. Time to first conversion reports `count`, `p25`, `median`, `p75`, and `mean`.
- **ARPDAU / ARPPU / RPI:** Computed in verified minor units (or verified `usdCents` when mixed currencies all provide USD equivalents; otherwise suppressed as `MIXED` to avoid FX guessing): `total / dauSum`, `total / payers`, `total / players`.
- **Renewal Rate:** Eligible subscriptions (`plus-month` after 30d, `plus-year` after 365d, or already renewed/cancelled) that emitted `subscription_renewed`.
- **Cohort LTV:** Cumulative net verified revenue (D1 / D7 / D30 / Total) per cohort member, maturity-gated.
- **Refund Rate:** Both count (`refunds / paidTransactions`) and revenue (`refundedMinor / grossMinor`).
- **7-Day Cosmetic Usage:** Share of verified cosmetic buyers (`starter`, `divine-*`, `capital-*`) with `cosmetic_equipped` inside `[purchaseAt, purchaseAt + 7d]`.
- **Privacy Thresholds (k-anonymity + differencing guard):**
  - Default `privacyThreshold = 20` players and `payerPrivacyThreshold = 5` buyers (hard floor `5` for aggregate datasets; `1` only for a player's own `local_device_export`).
  - Slices with `0 < actors < privacyThreshold` are primary-suppressed (`below_privacy_threshold`).
  - If exactly one slice is primary-suppressed in a dimension (`country`, `source`, `platform`, `mode`), the next-smallest visible slice is also suppressed (`secondary_differencing_guard`) so totals cannot reveal the hidden cell.
  - Same payer-level primary + secondary guard protects small buyer counts even in larger player slices.

## Controlled Opt-in Local Experiments

- `getLocalExperiment(def)` returns the control variant with `enrolled: false, reason: 'consent_off'` whenever consent is off (without creating `witlands.insights.exp-salt`).
- When consent is active, assignment uses deterministic FNV-1a bucketing over an ephemeral salt (`loc_<hex>`) deleted on withdrawal.
- `validateExperimentDefinition()` blocks any parameter key or string value referencing prices, discounts, currencies, billing SKUs, odds, timers, scores, or gameplay advantages (**No Unquoted Price Guard**).
- `checkSampleRatioMismatch()` runs Pearson chi-squared SRM detection (flagged when `total >= 100 && pValue < 0.01`).

## CLI Usage

```powershell
# Generate a deterministic synthetic mock fixture
node tools/analytics.mjs mock-fixture --out .cache/gemini-commerce/mock-fixture.json

# Print a JSON report for production or sandbox
node tools/analytics.mjs report --input .cache/gemini-commerce/mock-fixture.json --env production

# Generate the single-file offline HTML dashboard (clearly marked MOCK FIXTURE)
node tools/analytics.mjs dashboard --mock --out .cache/gemini-commerce/dashboard.html

# Inspect a real private dataset or a player's local export offline
node tools/analytics.mjs dashboard --input path/to/export.json --out .cache/gemini-commerce/local-dashboard.html
```

The generated HTML sets `Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:;` and supports loading a `witlands.analytics.local.v1` JSON file offline via `FileReader` without sending any request.

## Unverified / Out of Scope

- Live RevenueCat REST/webhook ingestion in production Supabase Edge Functions.
- Real player telemetry storage, retention schedules, or production dashboards.
- Native iOS/Android physical-device `localStorage` / SQLite backing verification.
- Multi-currency FX conversion (intentionally omitted rather than guessed).
