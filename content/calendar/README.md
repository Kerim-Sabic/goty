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

The [review checks](../../docs/calendar-review.md) can build an isolated copy without replacing this schedule. Use Export queue status to keep a record of local marks. They apply to the exact set of items in the selected window. Only the separate dispute workflow records answer decisions.

```powershell
node tools/calendar.mjs
```

`tools/calendar.mjs` dynamically imports `packages/game-core/{scale,nobody,lockpick,perfect,line,top,touchdown,lasso}.ts` when present. Re-run after changing a generator or a content bank. Preserve the approval history.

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

## Build reviewed on 31 December 2026

All eight games are available for 90 dates and four languages. The auditor performed 2,610 checks with zero failures. To Scale shares its daily comparison across languages. Touchdown validates the exact destination and Lasso replays a solving sequence. Whale and tower assets are included.

The 52 remaining reviews cover topics such as curated lists, sparse local readership, adapted wording, digraphs and close comparisons. A person still needs to review them. The private report and offline page are generated locally.

## Publish reviewed forms into a build

Run `node tools/rulings.mjs` against the current ledger, or give it a reviewed, append-only export as the first argument. It writes just the approved public forms and validity windows to `content/nobody/rulings.json`. Keep the master review history separate from public releases. Include the compiled file in both the app and the server build. The shared game applies each ruling against the round day and checks for collisions. Re-run the calendar and tests before release.

The offline review UI was checked in Chromium at 390 × 844. The fixture imported three valid reports, rejected one invalid report, blocked same-day changes and retained changes across a reload. [Review screenshots](../../design-log/calendar/) show the workflow.
