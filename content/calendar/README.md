# Witlands 90-Day Editorial Calendar & Review Tool

Generates and audits 90 UTC daily rounds (`2026-12-31` → `2027-03-30`, `mode: daily`, `difficulty: medium`, locales `en`, `bs`, `hr`, `sr`) using `dailySeed()` from `packages/game-core/common.ts` and real game plugins directly. Zero external CDN/network dependencies and zero stubs.

## Files

- `manifest.json` — **Public, spoiler-safe** 90-day seed manifest (`schema: witlands.calendar.manifest.v1`). Contains only dates, seeds, module availability, and verification flags (zero prompts, answers, QIDs, words, secrets, or solutions).
- `review-report.json` — **Private editorial audit** (`schema: witlands.calendar.report.v1`). Holds code check counts, prioritized `reviewItems`, spoiler-guarded `dailyDetails`, and `nobodyRoster` for offline dispute validation.
- `approvals.json` — **Append-only approval ledger** (`schema: witlands.approvals.v1`). Initialized empty with zero invented decisions.
- `review.html` — **Self-contained offline local review UI** (works over `file://` and HTTP, light & dark modes, responsive down to `390px`).
- `tools/calendar.mjs` — Generator, code auditor, approval schema validator, and `review.html` builder.
- `tests/calendar.test.mjs` — Automated tests for 90-day generation, spoiler safety, `foldNobody` parity, `witlands.disputes.1` import/dedup, and approval governance.

## Regenerate

```powershell
node tools/calendar.mjs
```

`tools/calendar.mjs` dynamically imports `packages/game-core/{scale,nobody,lockpick,perfect,line,top,touchdown,lasso}.ts` when present. Re-run after `lasso.ts` lands to audit all 8 games (and preserve any existing validated append-only `approvals.json`).

## Approval Schema (`witlands.approvals.v1`) & Server Filtering

```json
{
  "schema": "witlands.approvals.v1",
  "appendOnly": true,
  "updatedAt": "2026-12-31T00:00:00.000Z",
  "entries": [
    {
      "id": "apr-20261231-0001",
      "game": "nobody",
      "prompt": "flightless",
      "locale": "en",
      "action": "approve_alias",
      "text": "common ostrich bird",
      "folded": "commonostrichbird",
      "targetQid": "Q17592",
      "effectiveFromUtc": "2027-01-01",
      "reviewedAt": "2026-12-31T09:00:00.000Z",
      "reviewer": "editor",
      "source": "dispute",
      "note": "Verified alias",
      "supersedesId": null
    }
  ]
}
```

- **Tomorrow+ rule:** `effectiveFromUtc` must be strictly greater than `reviewedAt.slice(0, 10)` (UTC), so approved player answers join starting the next UTC day.
- **Append-only:** Prior entries are never edited or deleted; undo an earlier approval by appending `action: "revoke"` with `supersedesId`.
- **Server filtering:** Call `filterActiveApprovals(doc, playDay)` to get `approve_alias`/`approve_new` entries with `effectiveFromUtc <= playDay` excluding entries revoked on or before `playDay`. Inject `folded -> targetQid` into `nobody.ts` exact lookup while rejecting cross-QID collisions and guarded tokens (`congo`, `kongo`, `korea`, `koreja`, `bush`, `adams`, `johnson`, `roosevelt`).
- **Disputes import:** In `review.html` → **Player Disputes**, click **Import from localStorage** (`witlands.disputes.1`, `[{ prompt, text, locale, time }]`), paste JSON, or upload a `.json` file. Click **Export Tomorrow+ Approvals** to download validated entries ready for server ingestion.

## Current Snapshot (2026-12-31)

- Span: `2026-12-31` .. `2027-03-30` (90 UTC days)
- Modules: **7 / 8 available** (`scale`, `nobody`, `lockpick`, `perfect`, `line`, `top` verified; `touchdown` generated dynamically; `lasso` pending module landing)
- Checks: **2,250 passed, 0 failed**
- Review queue: **55 items** including real blockers caught on disk:
  - Missing `assets/scale/whale.webp` (8 scheduled days) and `assets/scale/tower.webp` (7 scheduled days)
  - `packages/game-core/lasso.ts` pending landing
  - Curated open-ended prompts (`flightless`, `instruments`, `kitchen`), sparse traffic priors, adapted/editorial wording awaiting native-speaker review, lockpick digraph/repeat notes, and close `top` margins

## Verification

- `node tools/calendar.mjs` — exit `0`
- `npm.cmd run check` (`tsc --noEmit`) — exit `0`
- `npm.cmd test` (`node --test tests/*.test.mjs`) — exit `0` (`6/6` calendar tests pass)
- `.cache/calendar/verify-ui.mjs` (Playwright Chromium on `file://` `review.html`) — exit `0`, zero console/page errors, zero external requests, `witlands.disputes.1` import (`3 valid, 1 rejected`), same-day block verified, reload persistence verified, exported tomorrow+ JSON validated, mobile `390×844` overflow `0` with spoiler guard verified. Screenshots in `design-log/calendar/`.

## Caveats

- `lasso.ts` was not on disk during this run; re-run `node tools/calendar.mjs` once landed.
- `touchdown.ts` was checked for clean generation across 90×4 rounds; add a solver/validator call once its API settles.
- Native-speaker editorial checks (Bosnian/Croatian/Serbian adapted names) and server-side approval injection in `nobody.ts` remain open.
