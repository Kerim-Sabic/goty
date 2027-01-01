# Event memory: earned event goals survive history turnover

`save.history` keeps the newest 512 rounds (`packages/game-core/progress.ts`). Event goals were computed only from that history. So a player who completed a week, or earned a seal and left it unclaimed, lost it once 512 later rounds pushed those rounds out.

Measured before this change, with the real `reward()`:
- 3 Top That rounds at 70 earn the `week-2027-01-04` stamp; after 512 later rounds the stamp is gone.
- Playing every game at 100 for the 14 days of the first campaign makes its seal and the season sovereign claimable; after 512 later rounds both are back to `locked`.

Claimed distinctions were never affected: they are stored in `save.events`.

## Seam

- `progress.reward()` calls `rememberEvicted()` from `packages/game-core/eventMemory.ts`, and only when an entry actually leaves history.
- `events.ts` reads the result inside the same evaluation it always ran. Public signatures are unchanged.
- **Imports, with no runtime cycle:** `progress → eventMemory → events, eventCycle`. `events.ts` imports `progress` for types only.
  - `roles` now lives in the leaf module `roles.ts`, which `catalog.ts` and `events.ts` import. `progress.ts` re-exports `roles` and `Role`, so every other consumer is unchanged.
  - A test loads each module first in a fresh process.
- `src/eventBoard.ts` and `src/Events.tsx` now wire the cycle weeks as a local continuation. The app is not yet released. Cycle weeks are remembered like authored weeks, through `cycleWeekAt`.

## Data: `save.eventMemory` (optional)

```
{v:1,
 live:{windowId:{day:{game:[rounds, points, xp, rounds at or above each threshold]}}},
 done:{windowId:objectiveMask}}
```

**`live`** holds exact per-day aggregates of evicted rounds for windows still collecting progress. This includes a short grace period while recent rounds still belong to the window.
- The thresholds are the window's own `minScore` values, in order.
- There are at most 8 such windows, each with at most (days × 8 games) cells.

**`done`** records the result once a window has lost a round and the eight most recent round dates are all past its end. A brief forward jump of the device clock leaves the daily totals intact. It is one pass over history plus the remembered cells, and bit *i* means objective *i* was complete.
- A value of `0` means settled with nothing complete, so the window is never evaluated again.
- There is at most one value per authored season, campaign and week, and per cycle week through 2032 (276 in all).

The tally continues after the player claims a crest, so the progress card and the goals after the cap still count those rounds. Entries with an unknown game or mode, bad score or time, or an invalid day fail the usual history check.

**Cost:** each eviction looks up at most 3 windows (measured for every day from 2026-12-14 to 2032-01-09). Measured mean of `reward()` over 1,500 rounds: 0.031 ms with eviction, against 0.010 ms below 512 entries.

## Preconditions and time rules

A remembered round counts exactly as a history round would:
- it must lie inside the window (`startDay <= day < endDay`);
- it counts only while its `day <= today` (UTC), so a future-dated round stays hidden until its day;
- the thresholds and targets are the originals.

A settled `done` result applies only from the window's end. If the clock is set back inside a settled window, only history and live cells count until the window ends again. This is conservative: it can show less progress during the rollback, but never more.

Saves that already had 512 entries start remembering at their first eviction after this change. Rounds that left history before it cannot be recovered.

## Trust

- `readEventMemory` drops unknown window ids, malformed cells and out-of-range masks. A cell must be internally consistent: counts no larger than rounds, points and XP within what those rounds can give.
- `publicBackup` and `restoreBackup` carry only the sanitized copy.
- Like `history`, the memory is device-trusted. It opens cosmetic event seals and stamps only, and never affects XP, stats, scouts, rank, ranked play or server settlement. The test compares `reward()` output with and without memory.

## Tests

`node --test --test-concurrency=1 tests/event-memory.test.mjs` runs 13 tests, including the following cases.
- the fixed week, seal and sovereign losses;
- exact live progress against unlimited history for 700 rounds inside one season;
- settled results equal to unlimited history over 3,000 seeded rounds, with memory under 4 KB;
- cycle weeks, old saves, future-dated and set-back clocks;
- 17 malformed shapes, backup, bounds and cost.

The cycle test checks both sides of the 510-round boundary. Removing the memory reproduces the missing stamp. The short clock jump and the 600 additional rounds after a claim each have a regression test. A longer jump can still settle a window. A return inside a settled window cannot reconstruct its daily totals.
