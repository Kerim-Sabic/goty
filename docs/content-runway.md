# Content runway

`tools/content-runway.mjs` is an editorial health check for the daily catalogue. It reads the output of `tools/daily-exposure.mjs`, re-deals part of it to prove the file still matches the current selector and content, and then says where the finite banks run out, what never gets shown, and how much material a no-repeat window would need.

The check runs locally. It does not alter the schedule, content or saves.

## Rerun

Run `node tools/content-runway.mjs --fresh` from the project root for both complete schedules in all four languages. Add `--json` for the report as data. A fresh run simulates both editions independently. An exit code of 1 flags real inventory limits.

To keep the inputs for comparison, use a UTF-8 shell as follows.

```sh
mkdir -p .cache/quality/runway
node --no-warnings tools/daily-exposure.mjs --json > .cache/quality/runway/baseline.json
node --no-warnings tools/daily-exposure.mjs --almanac --json > .cache/quality/runway/almanac.json
node --no-warnings tools/content-runway.mjs --baseline .cache/quality/runway/baseline.json --almanac .cache/quality/runway/almanac.json
```

Add `--json` for the machine-readable result. The thresholds are options: `--recheck-days N` (0 turns the recheck off and is reported), `--absence-days`, `--priors-age-days` and `--almanac-notice-days`. Their defaults (365, 365 and 180 days) are tool policy, not editorial facts.

Tests: `node --test --test-concurrency=1 tests/content-runway.test.mjs`. The test deals five years from the current registry in memory. It invokes the same fresh CLI path used for a release check.

## Verdicts and exit codes

| Verdict | Exit | Meaning |
|---|---|---|
| ok | 0 | Full-length inputs, rechecked, and no P1 warning |
| attention | 1 | Inputs are sound, and at least one P1 warning needs an editor |
| partial | 2 | The almanac input is absent, the horizon is shorter than five years, or the recheck was skipped |
| stale | 3 | A re-dealt window or a bank size differs from the file: regenerate it |
| bad-input | 3 | The file is missing, unreadable or not JSON; an entry is missing, duplicated or unknown; a report is in the wrong slot; or the dates disagree |

An input that is missing, short, stale or wrong never prints ok. The text output starts with the problems found, then what was rechecked, then the warnings by priority, and then one row per game, locale and source.

## What each row measures

- **Full date and day-90 date:** the first day every item in a finite bank had been shown, and the first day 90% had been. Both come straight from the input's `coverage`.
- **Never reached:** bank size minus the items seen in five years.
- **Rolling 7 and 30:** repeat share within a week, and the minimum, median and maximum distinct items per 30-day window.
- **Longest absence:** the longest gap between two showings of one item.
- **Renewal, by item and by family:** the least number of distinct items, or semantic families, needed so nothing repeats within 7 or 30 days: ceil(slots per day × (window + 1)). This is a capacity minimum, not a forecast.
  - Families are taken from the exposure layers: Nobody legacy `topic`, almanac-1 `family`, Lasso `domain`, Top `category` and Scale `dimension`.
  - They are audit labels. A repeat family is a nearby theme, not a repeated puzzle.

## Findings on 2027-01-01 (current tree, 2027-01-01 to 2031-12-31, all four locales)

The run gave **attention (exit 1)** with no stale or input problems. It took about 1 s and 115 MB RSS.

- **P1:**
  - The almanac-1 window ends on 2032-01-01, one day after the horizon.
  - The Nobody legacy prompts are all shown by 2027-01-23. At five slots a day, no repeat within a week needs 40 prompts, and 25 exist.
  - All 44 almanac-1 cards are shown by 2027-01-15.
- **P2:**
  - By the end of the horizon the Nobody popularity priors are 1,826 days old; their data ends on 2026-12-28.
  - Family repeats: Lasso 6 domains (99.2%), Nobody legacy 5 topics (98.8%), almanac-1 18 families (79.1%), Scale 3 dimensions (91.4%) and Top 4 categories (100%).
  - No 30-day slack: Lasso needs 124 groups and has 33, almanac-1 needs 155 cards and has 44, Scale needs 31 items and has 22.
- **P3:**
  - Line and Top are procedural, so their capacity is not known. Top's longest absence is 1,729 days.
  - The Perfect mechanic repeats by design.
- No item is never reached.
- Full dates:
  - Lockpick: EN 2027-08-06, BS 2027-12-04, HR 2027-11-08, SR 2028-04-02.
  - Lasso: EN 2027-02-01, BS 2027-02-21, HR 2027-01-31, SR 2027-03-04.
  - Touchdown 2027-06-03, Scale 2027-03-12, Perfect 2027-01-02.

What to act on first: new Nobody material (both modes), then Lasso groups, then a decision on the almanac-1 window and the age of the priors.

## Bounds and caveats

- **Procedural spaces** (Line, Top) have no finite bank. The tool reports what was seen and never a full date or a shortage.
- **Long absence** is flagged only for factual games (Nobody, Top, Touchdown, Scale), where a fact can change while it is unseen. Word and pattern games are not flagged.
- **Expiry** is reported only where the content carries a date: the almanac-1 window (`LAST_DAY` in `packages/game-core/dailyRevision.ts`) and the retrieval date of `content/nobody/evidence.json`. No card has its own expiry date, so the tool does not claim any are out of date.
- **Bank size:** the legacy Nobody bank is not re-counted independently; the recheck covers it instead.
- **The recheck** re-deals only the first 30 days (7 when shorter) of every entry. Changes later in the horizon are not caught; a new full run is needed after any content or selector change.
- **No retention or player-behaviour projection** is made. Renewal numbers are lower bounds on distinct material, not a schedule.
