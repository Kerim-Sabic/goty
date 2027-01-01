# Editorial calendar review

The two 90-day windows beginning 31 December 2026 and 1 January 2027 each produced 2,610 passing checks over eight games, no failures and 52 editorial items. The approval ledger remained empty. Before taking decisions, generate a private report for the intended play window. A queue number can mean something different after regeneration.

## Reproduce without changing the schedule

```powershell
node --no-warnings --test tests/calendar.test.mjs tests/calendar-review.test.mjs
node --no-warnings tests/calendar-review-play.mjs
$env:CALENDAR_START='2027-01-01'
node --no-warnings --test tests/calendar-review.test.mjs
node --no-warnings tests/calendar-review-play.mjs
```

The unit checks build in memory. The browser check leaves the private HTML and captures under `.cache/quality/amrudin/calendar/<startDay>/`. Keep them out of shared builds. Running the generator directly replaces the schedule files.

## Why the dates changed

The three Lockpick spelling cards previously showed the first date of the window, even when no digraph word was scheduled that day. The generator now records each actual date with its word, counts distinct words separately and keeps repeated plays in order. In both checks, nine distinct words across three locales appeared 13 times. Searching the final date in each group included the right card.

In Chromium, a click immediately after typing a search could be lost as the page replaced the pressed button on blur. Tabbing out first exposed another defect. A Lockpick follow-up wrote an unrelated quiz prompt into the answer ledger and the spelling card reopened on reload. The queue now saves marks under a digest of its exact window and items. Reopen returns an item to the open filter. The status download contains item numbers, game, category, language, dates and statuses with a queue identifier. It leaves answer text and player reports out. Player Disputes keeps its own append-only workflow.

Both browser engines passed at 390 and 1200 pixels in both windows. Disposable browser contexts verified a first click from search, reload, export, reopening, changed evidence under the same number and a storage failure. The page warns when local persistence fails. Existing approval entries are never rewritten by the queue.

## What remains for review

| Items | Evidence | Decision |
| ---: | --- | --- |
| 30 | 102 sampled names spanning four languages | Native speakers check the display forms |
| 3 | Nine digraph words in Bosnian, Croatian and Serbian | Native speakers check spelling |
| 11 | Local popularity data with English fallbacks | Review how the game explains estimates |
| 3 | Open-ended answer lists | Editors decide the boundaries of the accepted sets |
| 3 | Repeats in Nobody, Lockpick and To Scale | Evaluate the cadence |
| 2 | 40 close Top That comparisons and 11 dates with an older readership snapshot | Review margins and schedule a refresh |

The engine matched all 10,848 localized names across 37 prompts to their own answer IDs. No two IDs in the same prompt and language had the same normalized name. All 360 scheduled Lockpick entries in each window fit five dials on their locale keyboard. Spelling and editorial judgments remain open.
