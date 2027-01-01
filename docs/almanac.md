# Nobody Daily initial 37-question study

For the integrated 44-question edition, see [Daily exposure](daily-exposure.md) and the [revision contract](daily-revision.md). These figures preserve the original selector experiment so that changes to the pool can be compared on the same dates.

**Recommendation.** Use this as a versioned candidate and test the next editorial batch before activation. It removes same-day family and answer collisions and cuts all-recent boards from 542 to 28. It cannot keep 37 prompts unfamiliar for five years. The next useful investment is easy and medium questions in genuinely different families, especially outside geography and awards.

## Interface and edition boundaries

[The selector](../packages/game-core/almanac.ts) exports `almanac(day: string): readonly string[]`, `almanacCards`, `AlmanacCard` and `createAlmanac(cards)`. Valid dates are canonical UTC days from 2027-01-01 through 2031-12-31 inclusive. Invalid dates and out-of-range dates throw RangeError. Each result is a frozen array of five prompt IDs. No locale input is required. All four languages use the same IDs and the same canonical roster of answer QIDs.

An added card consists of its existing prompt ID, a reviewed tier (easy, medium or hard), a broad topic, a narrower family and its answers with stable QIDs. Keep labels consistent across editions. For example, geography spans the countries, capitals and subdivisions families. The film award categories share one family even where the answer lists do not intersect. Use the original multilingual prompt objects and supply their editorial labels. No answer names or prior estimates are needed for selection.

```ts
const nextEdition = createAlmanac([...almanacCards, ...reviewedAdditions])
const ids = nextEdition(day)
```

Compile once per edition. The base explicitly names 37 IDs, so appending to the JSON bank does not expand the base. Input order is normalized by ID and compiled metadata is independent of later mutations. Changing existing answer memberships, labels, selection logic or seed behavior can change mappings. Preserve all these inputs with each published version. The baseline sequence fingerprint in the tests covers the full ordered calendar. A separate caller owns activation, date and ticket checks, historical replays, scoring, snapshots and rollback. Nothing in this candidate changes the ordinary generator.

## Selection and bounds

- Each day has two easy, two medium and one hard slot. Hard never opens. Six drafting orders compete before an independent shuffle of the winning row. A proposal cannot reuse an ID from yesterday, combine a family twice, share even one roster QID, or contain more than two of a broad topic. US states and state capitals, and EU countries and EU capitals, are also explicit exclusions.
- Rank by time since last appearance, count in this block and deterministic jitter. Penalize two-day returns heavily, avoid synchronizing everything to exactly eight days, discourage previously paired cards for 14 days, and penalize shared QIDs over the past week. The overlap weight uses the smaller roster as denominator. Penalize family runs beyond three days. These are preferences. The observed maximum run is not a permanent hard cap.
- A cold read drafts one 48-day block plus the first three independent days of the next block as a boundary guard. The next prefix can be recreated exactly because those opening days do not consult the following block. The guard keeps tomorrow's IDs out of the last day and discourages short recurrences. Counts, pair penalties and streaks restart at each boundary. One block is cached. There is no saved cursor or five-year startup pass.
- Compiling a catalog compares pairs of QID sets. Storage includes the rosters and quadratic card-pair tables. Greedy drafting is bounded and can reject a constrained catalog even if another solution exists. Validation rejects duplicate IDs and malformed rosters. Run the entire calendar before accepting any edition, including new cards with real overlaps. The algorithm does not infer semantic similarity from text or account for later answer rulings.

## Five-year replay

The [serial test](../tests/almanac.test.mjs) compares the ordinary medium Daily generator and its real UTC seeds against 1,826 candidate rows including 2028-02-29. Rates count a slot once if its ID occurred on any of the previous seven dates. No same-day history, warm-up history, player records or server calls. Weeks near the start use only earlier dates in the window.

| Measurement | Legacy | Candidate |
|---|---:|---:|
| Distinct prompts | 25 | 37 |
| Prompt slots seen in the prior week | 7,214 / 9,130 (79.01%) | 4,344 / 9,130 (47.58%) |
| First 30 days, recent slots | 108 / 150 | 57 / 150 |
| Yesterday's prompts repeated | 1,807 | 0 |
| Days with any / all recent slots | 1,824 / 542 | 1,796 / 28 |
| Distinct unordered sets / ordered rows | 1,791 / 1,825 | 1,699 / 1,822 |
| Shortest to longest exposure count per ID | 280–451 | 103–480 |
| Longest absence including window edges | 45 days | 34 days |
| Geography slots / days above two | 4,405 / 846 | 3,255 / 0 |
| Awards slots | 2,130 | 2,711 |
| Easy / medium / hard | 3,637 / 5,493 / 0 | 3,652 / 3,652 / 1,826 |
| Same-day excess family occurrences | 1,353 | 0 |
| Longest consecutive subdivision run | 23 days | 6 days |
| Prior-week family slots | 8,430 (92.33%) | 8,522 (93.34%) |
| Unique QIDs / excess same-day memberships | 1,442 / 5,618 | 2,568 / 0 |
| Prior-week QID memberships | 454,456 / 560,943 (81.02%) | 307,761 / 654,195 (47.04%) |
| Equal-prompt mean fraction of answers recently eligible | 82.13% | 55.60% |
| Same fraction restricted to prompts absent for a week | 14.82% | 15.30% |

A QID membership means an answer could have been submitted, regardless of whether anyone saw it. The pooled measure weights long lists more heavily. The equal-prompt measure first divides each slot's shared QIDs by its own roster size. Neither measures memory or score. New-to-the-week prompts still overlap other rosters. Of 4,786 such slots, 2,284 shared at least one eligible answer with the week. The 12 hard cards expand existing families only. The seven-day family rate actually rises, and the number of distinct sets falls. All hard questions are geographic or award-related. There is no evidence here that players find the new mix easier.

**Cadence.** The first balanced draft with no family streak cost reached 44.80% recent prompts but included 49 straight days with a subdivision. The final tuning accepts more repeats to cut that streak. Only three prompts returned after exactly two days. The most common short return gaps were three and eight days (2,050 and 1,848 nearest returns). Comparing sets at fixed lags of 1–28 days, the largest count of days sharing four or more IDs was 11 at lag 18. Hard questions appeared 451, 486, 455 and 434 times in positions two through five. These diagnostics do not exclude every recognizable pattern.

## Replenishment forecast

All 37 questions appear by day 17. Of 1,797 rolling 30-day windows, 1,784 cover all 37 and the other 13 cover 36. The base improves spacing while leaving little monthly discovery. For zero reuse in the preceding week, eight days require at least **16 easy, 16 medium and 8 hard** cards, with at least 24 non-geographic cards given the topic cap. These are necessary bounds. Same-day conflicts and family concentration can make that inventory insufficient.

The following capacity tests use synthetic IDs only in tests, with disjoint answers and families and four additional topic labels. They model favorable additions and do not create questions or prove a particular editorial batch will reach these rates.

| Catalog | Additional easy / medium / hard | Prior-week slot reuse | First complete coverage | Unique in rolling 30 days |
|---|---|---:|---:|---:|
| 37 | 0 / 0 / 0 | 47.58% | Day 17 | 36–37 |
| 44 | 4 / 3 / 0 | 20.56% | Day 17 | 44 |
| 52 | 8 / 7 / 0 | 5.82% | Day 15 | 51–52 |
| 70 | 16 / 15 / 2 | 4.05% | Day 19 | 68–70 |
| 100 | 28 / 27 / 8 | 2.74% | Day 23 | 89–100 |

**First target** is 52 with varied families. Recheck the actual QIDs, topics, difficulty, repeat gaps and score transfer before choosing an edition. Even the 100-card fixture has a cadence warning, with 60 four-or-more-ID recurrences at its strongest fixed lag. Full monthly novelty would require at least 150 distinct questions for a single 30-day block. Sustained discovery needs ongoing editorial supply.

## Verification

```sh
node --expose-gc --max-old-space-size=96 --no-warnings tests/almanac.test.mjs
node node_modules/typescript/bin/tsc --ignoreConfig --noEmit --module preserve --target es2022 --strict --skipLibCheck --resolveJsonModule --allowImportingTsExtensions packages/game-core/almanac.ts
```

Seven checks passed under Node 24.22.1 with the explicit GC flag. Without it the heap smoke check skips. Tests cover exact UTC bounds, reversed catalog order, random reads, immutable results, all days, candidate versus legacy exposure, expanded fixtures, additional QID collisions, retained heap and invalid inputs. One local Node sample compiled the base in 5.08 ms. Across 39 block misses the median was 1.69 ms, 90th percentile 3.35 ms and maximum 6.75 ms. Post-GC heap after a traversal and after 300 additional random reads was 10,753,048 and 10,757,144 bytes in that sample. These are process observations, not mobile performance guarantees. Browser, native, account, crowd, service and competitive integration work are outside this audit.
