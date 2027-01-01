# Store coverage: a release check for dated passes and Plus

`tools/store-coverage.mjs` is an offline check to run before any purchase can enter a store release. It reads a sanitized RevenueCat entitlement export. It answers one question: will every dated Season Pass, and each Witlands Plus plan, still reach the player when they own several products at once?

It answers **PASS**, **FAIL** or **UNVERIFIED**. Only PASS clears a release. Missing, incomplete or unknown evidence is always UNVERIFIED, never PASS.

## Why it is needed

`rights()` (`packages/game-core/receipts.ts`) learns what a player owns only from each v1 entitlement's single `product_identifier`. It then checks that product's own store transactions.

RevenueCat allows several products in one entitlement: "a single product can unlock multiple entitlements, and multiple products may unlock the same entitlement" ([Entitlements](https://www.revenuecat.com/docs/getting-started/entitlements), read 2027-01-01).

So if two products share one entitlement and the player owns both, the entitlement names one of them, and the other vanishes from `rights()`.

- **Measured in this repo:** two passes behind one `season` entitlement give 1 right and 0 of 30 premium tiers for the older season. With one entitlement per pass, the same player gets 2 rights and 30 tiers (`tests/store-coverage.test.mjs`, "FAIL S1").
- **Plus:** the same happens to a monthly and a yearly plan behind one `plus` entitlement.

The check does not change `rights()`, checkout or any store setting. It refuses a layout that would lose rights.

## Run it

```
node tools/store-coverage.mjs --current export.json --from 2026-12-17 --until 2027-12-01 [--previous last-release.json] [--plans plus-month,plus-year|none] [--json]
```

| Exit | Verdict |
|---|---|
| 0 | PASS |
| 1 | FAIL |
| 2 | UNVERIFIED, including a missing argument, an unreadable file or invalid JSON |

Arguments:
- **`--current`**: this release's entitlements, from RevenueCat REST API v2 `GET /projects/{project_id}/entitlements` with `expand=items.product` ([API v2 Entitlement](https://www.revenuecat.com/docs/api-v2/entitlement), read 2027-01-01). Give either the list object, or a JSON array of its pages in order.
  - The last page must say `next_page: null`.
  - Every earlier page must point past its own last entitlement (`starting_after=<id>`).
  - Each entitlement's `products` must be expanded, with `next_page: null`.
- **`--from` / `--until`**: the date window, `YYYY-MM-DD`, with `until` exclusive. Every 28-day season that overlaps it must be covered. Set `from` to the first season ever sold, so older passes that players restore stay required. At most 160 seasons.
- **`--previous`** (optional): the last released export. Anything that had an entitlement of its own there must still have one now.
- **`--plans`**: the Plus plans this release sells. Default both. A plan that appears in either export is required whatever this says.

Producing the export is a separate, authorised step done by whoever holds the RevenueCat account. This tool never fetches anything. The export has no customer data. Remove anything else that is not listed below.

## What it requires

Required products are the union of:
- every season in the window;
- the selected Plus plans;
- every dated pass or Plus plan that appears anywhere in the current or previous export.

Extra passes outside the window are therefore still held to the same rule.

For each required product and each store app (`app_id`) that sells it, there must be at least one entitlement that:
- is `active`;
- was exported completely;
- has every attached product naming this one product.

That is one-to-one. The entitlement name can be anything. The iOS and Google Play products of the same SKU may share it. Extra shared entitlements (a `season` family, a `plus` group, a bundle) are allowed alongside.

**FAIL codes:**

| Code | Meaning |
|---|---|
| `shared-only` | The product reaches the player only through shared entitlements. This is the unsafe shared layout. |
| `historical-loss` | The product had an entitlement of its own in `--previous`, and it was deleted, detached or made inactive. |
| `no-independent-entitlement` / `not-configured` | Attached nowhere, or only where the entitlement or product is inactive. A season in the window, or a selected plan, with no product at all. |
| `pass-type` | A pass that is not a non-consumable (`non_consumable`, or `one_time` with `is_consumable: false`). A consumable, a non-renewing subscription or a subscription would expire or be consumed. RevenueCat: attached non-consumables "unlock that content forever". |
| `plan-type` / `plan-period` | A plan that is not a subscription, or bills a period other than the card (`plus-month` `P1M`, `plus-year` `P1Y`). |
| `unrecognised-identifier` | An active product that looks like a pass or plan but that `rights()` would never grant, so a player could pay for nothing. Examples: `season-2027-01-15` is not a season start; `plus-monthly`. |
| `rights-proof` | See below. |
| `refund-not-honoured`, `refund-overreach`, `restore-loss` | See below. |
| `unsanitized` | A value shaped like a key, token, JWT, private key or email address, or a field named like one. Such input is refused, and the value is never printed. |

**UNVERIFIED codes:**
- `export-absent`, `window`, `plans`
- `incomplete-export`, `page-chain`, `products-not-expanded`, `incomplete-products`, `duplicate-entitlement`
- `unknown-field`: any field not in the documented API v2 schema
- `state-unknown`, `type-unknown`, `app-unknown`
- a plan's or pass's kind not exported
- `play-base-plan` (below)

When the export is incomplete, findings based on absence are reported as UNVERIFIED, because the missing part could hold the entitlement.

## The rights() proof

For every required product, the tool builds the v1 subscriber a player could receive if they owned every product in the export, with each entitlement naming the attached product worst for that target. It then runs the shipped `rights()`. The shape follows the v1 reference ([Customers](https://www.revenuecat.com/reference/subscribers), read 2027-01-01).

It also checks two things:
- refunding the oldest pass removes exactly that pass;
- a restore three years later still grants every pass.

This ties the verdict to the implementation, not only to the layout rule. A scratch copy with a lax independence rule was still caught by this proof, and 6 of the 18 tests failed against it.

## Google Play base plans

Google Play subscriptions created after February 2023 are identified as `<subscription_id>:<base_plan_id>`. The v1 customer `subscriptions` key drops the suffix, and "purchases of different plans of the same product share a single entry" ([Google Play products](https://www.revenuecat.com/docs/getting-started/entitlements/android-products) and [webhook fields](https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields), both read 2027-01-01).

The tool therefore reads `plus-month:base` as `plus-month`. It reports such products as UNVERIFIED (`play-base-plan`), because neither page states whether a v1 entitlement's `product_identifier` carries the suffix. `rights()` compares it exactly with `plus-month`.

Confirm this in a RevenueCat sandbox, then review the rule. `plus-month` and `plus-year` as two base plans of one Play subscription fail on `plan-period`.

## What it does not prove

- **Which product an entitlement names** when several are owned. RevenueCat's docs do not state it. The proof assumes the worst, so a PASS does not depend on it.
- **Store behaviour:** purchase, refund, expiry, grace, restore and account switching still need the sandbox run listed in `NEEDED.md`.
- **That the export matches the live dashboard.** The tool checks only what it is given.
- **Cosmetic products:** `divine-*`, `capital-*`, `dominion` and `starter` are outside this check. They are treated as products a player may own, so shared entitlements with them are still caught.

Tests: `node --test --test-concurrency=1 tests/store-coverage.test.mjs`. All fixtures are synthetic and contain no real identifiers from any store account.
