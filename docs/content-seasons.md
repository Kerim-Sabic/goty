# Content decision · local replay

**Prioritize Nobody Said That.** Its 12 easy questions also repeat the same five timeout examples. In each language a simulated player timed out on first encounter, remembered only the first example, then reused it in three seconds. All 168 repeat submissions in 180 plays scored at least 95. Mean score including the 12 zeros was 91.7–91.8. At 30 plays it was only 59.0–59.1. Twelve alternative clocks with daily app restarts still produced 168 repeats and means of 91.7–92.1 at 180. These are validated offline moves under local priors. Online votes can change the ranking.

**Try one optional unscored follow-up.** Keep the question, display the previous answer and recap as already used, and invite one more answer outside them. Check canonical IDs after ordinary matching, including aliases. Leave the original result intact. Across 37 generated topics in each language, every round-tripping first label or timeout left at least six other matching labels. One alternative per case passed the existing scorer's input validator. This establishes vocabulary headroom only. A player might still memorize a sixth answer.

Spacing alone cannot accomplish this. A simulated twelve-topic shuffle reduced repeats within three plays from 37 to 4 at 180 but still allowed 168 remembered answers. Cycling all 37 topics across three tiers gave 30 fresh prompts at 30, then 143 repeats at 180. Even requiring a different accepted answer every visit allowed those 143 returns to use previously displayed examples. Changing tiers also changes difficulty.

## Where content repeats

Each specialist starts fresh local English Endless through Play. Columns count distinct mechanics or editorial units at 30 and 180 deals. Near counts deals sharing at least one unit with the preceding three deals of that game. Detail counts finer or complementary variation. Comparing percentages across different unit types would mislead.

| Game and unit | Distinct 30 → 180 | Near 30 → 180 | Detail 30 → 180 |
| --- | --- | --- | --- |
| Nobody prompt | 12 → 12 | 4 → 37 | 12 → 12 ordered timeout recaps |
| Lockpick answer | 25 → 50 | 0 → 11 | 1 → 1 repetition patterns |
| To Scale target | 16 → 22 | 4 → 21 | 25 → 99 target/reference pairs |
| Touchdown city | 20 → 32 | 4 → 17 | 27 → 96 city and relative start quadrants |
| Lasso category | 32 → 33 | 25 → 147 | 118/120 → 657/720 unordered word quartets |
| One Line board | 30 → 170 | 0 → 0 | 26 → 135 solver paths up to symmetry |
| Perfect craft trio | 10 → 10 | 4 → 38 | 82/90 → 450/540 distinct task definitions |
| Top That comparison | 283/300 → 1201/1800 | 2 → 14 | 187/330 → 321/1980 fact identities by category |

English easy Lockpick never used a repeated letter. Bosnian, Croatian and Serbian had 14, 21 and 6 such rounds at 180 using actual dial segmentation. Perfect had 13 stopwatch configurations in 102 appearances with a fixed seven-second goal. Lasso's frequent returning categories conceal considerable quartet variety. One Line keys normalize rotations, reflections and reversal of waypoint order with walls preserved. A solver path can recur across different boards. Touchdown uses signs of latitude and wrapped longitude differences. Top compares unordered pairs by category across the full winning path. A validated always-left policy actually saw 394 comparisons at 180, including 84 repeats, and won 50.6% of openings.

## Weekly mix and boundaries

The 15 published weeks starting 28 December 2026 featured eight distinct game pairs. Three repeated the pair from four weeks earlier. A mixed player makes five Weekly score-objective launches per week in published order, one attempt per requested win, followed by one Play launch in each other game and one more in the first featured game. Two deals per day for six days, one session per deal. Objective completion is not assumed.

| Game | All units previously seen / deals at 30 | At 180 |
| --- | ---: | ---: |
| Nobody | 0/5 | 10/21 |
| Lockpick | 0/5 | 4/23 |
| To Scale | 1/4 | 9/23 |
| Touchdown | 0/4 | 7/25 |
| Lasso | 0/4 | 7/21 |
| One Line | 0/2 | 1/21 |
| Perfect | 0/2 | 13/21 |
| Top That | 0/4 | 0/25 |

Weekly links launch easy Endless without fresh-Play spacing. The mixed history used 75 such starts and 105 Play starts. Nobody repeats were less frequent than in specialist play. Exact craft parameters still varied in Perfect.

`node --no-warnings --max-old-space-size=270 tests/content-seasons.mjs` uses the local time/nonce seed recipe with a retained app instance and synthetic UTC noon and 13:00 timestamps. The actual four-seed spacing queue applies to Lasso and Perfect only. Compared with those batches in source order, near repeats at 180 fell from 156 to 147 and 52 to 38 respectively. At 30 Lasso increased from 23 to 25 and Perfect stayed at four. Complete batches preserve the same seed multiset. Each cutoff includes a partial batch.

Sources are the local schedule, game-core generators, `src/Game.tsx`, `src/Arcade.tsx`, `src/Events.tsx` and `src/Nobody.tsx`. Deal histories are generated, not telemetry. Only the specified policy and path checks submit moves to local validators. This study makes no claim about human memory, connected play, or the effect on retention.
