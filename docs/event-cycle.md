# Event cycle after the last authored week

The local continuation in `packages/game-core/eventCycle.ts` supplies 247 weeks of stamp challenges once the authored weeks run out. The [guest journeys](event-board-play.md) exercise the real Events screen. `WEEKLY_CONTINUATION` in `src/eventBoard.ts` controls the additional weeks. The authored schedule and server contract are unchanged.

## The authored calendar on 1 January 2027

- **Authored schedule:** version `2026-12-31.1`, published through 2027-04-07. It holds:
  - 4 seasons (dragonfall, frost, clockwork, dragonfall, on the UTC 28-day boundaries);
  - 8 campaigns;
  - 17 Monday weeks from 2026-12-14 to 2027-04-12;
  - 12 distinctions.
- **Last claimable items:** the last campaign seal (`dist-dragonfall-2027-03-25`) and the last sovereign (`dist-sovereign-2027-03-11`) both end 2027-04-08.
- The last authored week runs until April 12. The continuation starts on that Monday and ends on January 5, 2032, at 00:00 UTC.
- A distinction has no claim deadline. Both the history and the [saved event progress](event-memory.md) count toward an unclaimed seal.
- **History limit:** `history` keeps the newest 512 rounds (`progress.ts`). Before the event memory (docs/event-memory.md), a seal left unclaimed through 512 later rounds fell back to locked, and weekly stamps were lost the same way.

## What the cycle adds

- **Weeks:** 247 generated UTC Monday weeks from 2027-04-12 up to 2032-01-05 (exclusive, the end of the week containing 2031-12-31).
  - Ids are `cycle-week-YYYY-MM-DD` and objectives `cyc-YYYY-MM-DD-oN`. They never collide with official ids.
  - The shipped `validateEventSchedule` accepts the official schedule with all 247 weeks appended, with no new errors or warnings.
- **Goals:** each week has 3 goals, of which 2 earn the stamp:
  1. the leading game, 2 rounds at 60+;
  2. 3 rounds at 50+ across both featured games;
  3. rotating: play on 2 UTC days, 180 points in the featured games, or play both featured games.
- **Variety:** every game leads once and partners once in each block of 8 weeks. Partner offsets run 1, 2, 3, 7, 6, 5, so the same pair returns after 17 weeks at the earliest, and 24 pairs appear over the cycle.
- **Season series:** a display-only marking per UTC season after 2027-04-08, such as `Frost · II` / `Мраз · II`.
  - It continues the official rotation (dragonfall, frost, clockwork).
  - It reuses the realm of the latest official season with the same arc.
  - The last marked season, `season-2031-12-11`, ends 2032-01-08, three days after the last week.
- **Not added:** distinctions, claims, spotlights, products, prices or new art. A cycle id written into `save.events` is dropped by `readEventRecord`.

**Strings:**
- Game and arc names are the exact words the official goals and campaign titles already use.
- "3 featured rounds" and "2 UTC days" are reused word for word.
- New, in English, Bosnian, Croatian and Serbian (Cyrillic):
  - "180 featured points" and "Play both featured games";
  - the "Weekly cycle" mark;
  - a spoken line per week ("Tjedni ciljevi: U mjerilu i Nitko. Završi 2 od 3 za pečat.");
  - a spoken line per season ("Сезона: Мраз, циклус 2"). The colon avoids the noun cases.

## Seam for the UI

`evaluateCycle(save, now, schedule?)` returns:

| Field | What it holds |
|---|---|
| `todayUtc` | Today's UTC day. |
| `source` | `official`, `cycle` or `beyond`. |
| `activeWeek` | The current week. |
| `priorWeeks` | At most 2, newest first. |
| `upcomingWeeks` | At most 3, soonest first. |
| `labels` | The visible mark and spoken line for every cycle week shown. |
| `series` | The season marking, or null while an official season runs. |
| `claimableCount`, `equippedDistinction` | The official values, unchanged. |

Week states come from the shipped `evaluateEventsCalendar`, run on the official schedule with its weeks replaced by at most 6 weeks around today. Official weeks win wherever they exist, so the fields match `WeeklyEventState` exactly and each call does a fixed amount of work. A non-finite `now` or an invalid day throws `RangeError`.

## When a week earns its stamp

`stampEarned` is computed on every call and never saved. It is true when at least 2 of the 3 goals are complete, counting rounds that:
- are among the newest 512, or were remembered by the event memory when they left history (docs/event-memory.md);
- have a known game and a mode of `daily`, `endless`, `war` or `duel`;
- have an integer score from 0 to 100 and a finite `ms` of 0 or more;
- have a real UTC `day` that is not after today;
- fall in the week: `startDay <= day < endDay`, Monday 00:00 to Monday 00:00 UTC.

The device timezone does not matter. The app stamps `day` with `utcDate`. A round at 23:30 UTC on Sunday counts for the ending week, even on a phone already showing Monday. A round at 00:30 UTC on Monday counts for the new week.

## Tests

`node --test --test-concurrency=1 tests/event-cycle.test.mjs` (10 tests). The saves are built with the real `progress.reward`. The tests cover:
- official output and file hash unchanged;
- validation;
- variety;
- four languages;
- no paid routes;
- season alignment;
- the timezone boundary;
- saved weekly progress after 509 and 510 rounds, with a control that removes the saved progress,
- a return after two years, the 2032-01-05 boundary, clock rollback and recovery;
- bounded output every week from 2027 to 2032, and the errors.

## Open checks

Screen readers, physical device behaviour and review by native speakers remain open. The extension adds no new paid claims or shared standings.
