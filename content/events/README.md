# Witlands Events Schedule

Data-driven, auditable UTC release calendar consumed by [`packages/game-core/events.ts`](../../packages/game-core/events.ts) and [`src/Events.tsx`](../../src/Events.tsx).

## Files

- `schedule.json` — single source of truth (`schema: "witlands.events.schedule.v1"`) containing:
  - **4 seasons (28 UTC days each):** aligned 1:1 with `seasonDates()` and `seasonSku()` in `packages/game-core/seasons.ts`, each with 3 free seasonal goals, 3 post-cap mastery goals beyond Tier 40 (`2,400 XP`), cosmetic spotlights, and a permanent Season Sovereign Crest.
  - **8 themed campaigns (14 UTC days each):** contiguous arcs across Dragonfall (`Emberfall`), Frost (`Frostveil`), and Clockwork (`Meridian`), each with 3 missed-day-friendly objectives and a permanent Campaign Hex Seal.
  - **17 weekly trials (7 UTC days, Monday–Sunday):** contiguous rotation covering all 8 arcade games (`requiredObjectives: 2` for the weekly stamp).
  - **12 earned cosmetic distinctions:** rendered with existing Blender assets (`icons/seal`, `icons/crown`, `realm/flight/{emberfall,frostveil,meridian}`).

## Design & Integrity Rules

1. **Zero paid advantage:** Objective progress uses verified local `save.history` entries only. Ownership (`save.owned`), passes, and outfits never alter goals, XP, or scores.
2. **Missed-day-friendly pacing:** Every `active_days` goal requires at most `floor(windowDays * 0.4)` UTC days (2/7 weekly, 3/14 campaign, 5/28 seasonal). Calm mode hides countdown labels while preserving UTC date spans.
3. **Real cosmetics & no hardcoded prices:** Shop spotlights reference only deliverable product IDs from `packages/game-core/catalog.ts` (`deliverable()`), `monthly` (`0..11`), or the free `treasure` chest. Storefront prices are always fetched separately from the store provider.
4. **Honest calendar bounds:** Beyond `publishedThroughUtc`, the UI reports that no further events are scheduled instead of looping fake countdowns.
5. **Four locales:** Every user-facing string supplies `en`, `bs`, `hr`, and `sr` (Cyrillic ekavica).

## Offline Operator Validation

Validate the schedule, asset keys, disk WebP files, catalog deliverables, UTC alignment, 4-locale coverage, and runway:

```powershell
node tools/events.mjs --now 2026-12-31 --strict
```

Emit a machine-readable JSON audit and a single-file offline HTML report (strict CSP, zero external requests):

```powershell
node tools/events.mjs --now 2026-12-31 --json --html .cache/gemini-commerce/events-report.html
```

Options:
- `--file <path>` — audit an alternate schedule JSON file.
- `--now <YYYY-MM-DD|ISO>` — evaluate runway and active window at a specific UTC date.
- `--min-runway <days>` — minimum future UTC days required before warning (default `14`).
- `--strict` — fail with exit code `1` on warnings as well as errors.
