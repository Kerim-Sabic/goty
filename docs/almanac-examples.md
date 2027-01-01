# Five examples on a stamped Nobody Daily

A familiar answer stays worth exactly the same points. The five alternatives can teach a new name and show the difference between a common answer and a rare one. English promises “Five you missed”, BS and HR “Još pet odgovora”, SR “Још пет одговора”. None promises the five lowest estimates.

## Contract

In `nobodyResult`, only a dated Daily carrying `ALMANAC_VERSION` uses `almanacExamples(day, id, picks, pick)`. Pass the UTC ticket day, prompt ID, full hand-sorted unique panel and accepted pick or null. The helper returns a new array of original panel objects. Scoring, answer eligibility, the player's estimate and snapshot counts stay with Nobody. Legacy Daily, Endless, duel and war keep their original first five alternatives.

For ten or more answers, divide ranks into five slices at ceil(i × count / 5). Shuffle each slice separately with `seedFor('show-v1', day, id, i)` for zero-based i. Take its first entry unless it matches the accepted QID, then take its second. For smaller panels draw five from a single shuffle at slot 0. On a collision draw a replacement from the remaining panel at slot 6, or remove the collision if no spare exists. Show ascending estimates including ties. A pass displaces nothing.

Same day, prompt and ordered QIDs give the same initial draw across translations. Local estimates and frozen votes can change the ordering. A different submission can displace only its own QID. No dependence on typed spelling, local history, request order or wall clock. Keep the draw and panel order stable for replays of this edition.

## Measured effect

Run `node --max-old-space-size=256 --test tests/almanac-examples.test.mjs`. The regression deals the 44-card stamped schedule for 2031 UTC in each language, 365 days × 5 prompts. It compares actual integrated results with the previous first-five rule on the same panels. The annual sample uses starting estimates only. A separate leap-day test exercises frozen counts and serialized replay.

To isolate presentation, always submit the upper median answer by rank. In each language, distinct (prompt, QID) examples grew from **220 to 2,184**. Across 1,781 returns, 6,461 of 8,905 example positions represented names absent from the previous set, or 3.63 per return. On 764 returns at least one example was new to that question since January 1. Previously both measures were zero. A minimum-hand answer appeared on 494 EN, 525 BS, 530 HR and 530 SR panels out of 1,825, previously all 1,825. Tied minima count.

A separate bot starts at the upper median and retains the best answer it has seen per prompt, including its own. Cold starts January 2031. Warm includes all of 2030 for memory. Means use rounded five-answer Daily scores. Every simulation submission uses a canonical name and 1,000 ms. The test checks each measured round with `nobody.score`.

| Locale | Cold mean, previous → new | Cold optimal picks, previous → new | Warm mean, previous → new |
| --- | --- | --- | --- |
| EN | 96.45 → 95.77 | 1,781 → 1,431 | 97.63 → 97.58 |
| BS | 96.03 → 95.44 | 1,781 → 1,490 | 97.15 → 97.11 |
| HR | 96.16 → 95.56 | 1,781 → 1,534 | 97.28 → 97.25 |
| SR | 96.04 → 95.45 | 1,781 → 1,497 | 97.18 → 97.16 |

The fixed-answer run still repeated 94 entire sets per locale. Fifty were chess, where an accepted answer leaves exactly five alternatives. A stable best answer remains learnable. These simulations measure exposure and bot recall only. They do not establish human retention, UI fit or outcomes with changing votes.
