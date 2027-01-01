# Current runway: five years of the local Daily schedule

`tools/current-runway.mjs` deals every UTC Daily from 2027-01-01 to 2031-12-31 (1826 days) in every locale (en, bs, hr, sr), using the current development schedule. The engine's `dealOf()` for a daily ticket is passed to `server/registry.ts` `deal()`, with:

- medium difficulty, no variant and no Daily revision. The opt-in almanac-1 experiment is not what players get, so it is left out.
- the edition that `localSchedule` (`packages/game-core/currentPlay.ts`) stamps: discovery-1, words-1, atlas-1, links-1, instinct-1, compare-1.
- To Scale under `sight-1` on 2027-01-01, then `ruler-1` from 2027-01-02. One Line keeps its original rules.

The tool is offline and pure. It makes no network calls, uses no store and writes nothing. Any write is a shell redirect.

```
node --no-warnings --max-old-space-size=256 --max-semi-space-size=2 tools/current-runway.mjs          # table and flags
node --no-warnings --max-old-space-size=256 --max-semi-space-size=2 tools/current-runway.mjs --json   # compact report, about 53 kB
node --no-warnings --max-old-space-size=256 --max-semi-space-size=2 --test --test-concurrency=1 tests/current-runway.test.mjs
```


## What is measured

Each day's round is reduced to three layers. The layers come from the round alone; nothing is scored and no player is simulated.

| game | content (what is shown) | semantic family | solution |
|---|---|---|---|
| Nobody discovery-1 | 5 prompt ids | card `family` | lowest-hands answer per prompt (priors; offline counts are empty) |
| Lockpick words-1 | the secret word | none in the bank (the letter pattern is kept as structure) | the word |
| To Scale | the piece | axis (height, length, diameter) | the piece's true size |
| Touchdown atlas-1 | the place | region | its coordinates |
| Lasso links-1 | the 4 group ids | domain | the 4 quartets of words |
| One Line legacy | board, folded over mirror, rotation and route reversal | none | route, folded the same way |
| Perfect instinct-1 | 5 instruments | discipline | exact target per trial (`attempt(t,'perfect')`) |
| Top compare-1 | 10 fact pairs | the day's 5 topics | left/right order of the 10 turns |

For each layer the report gives:
- distinct items and the effective number of items;
- the 7-day and 30-day return, meaning the share of slots whose item was shown in the previous 7 or 30 days;
- next-day repeats;
- the shortest, median and longest absence;
- same-day duplicates.

It reuses `measure()` from `tools/daily-exposure.mjs`.

For Nobody it also applies `knowledgeExposure()`'s own definitions (`tools/gameplay-calibration.mjs`). The test asserts exact equality with that function in every locale.

**Reachability.** Each finite bank is checked for full coverage:
- **Nobody and Lockpick** pick their Daily by day. The calendar covers the whole input space in the window, so an item that is never dealt is unreachable.
- **Seed-picked games:** items unseen after the calendar are swept with 20,000 more medium seeds.
- **compare-1** also gets an exact structural bound, derived from `compareEdition.generate`: openings are drawn from the 16–84% band of each topic's sorted pool, and the challenger band follows from it. Every fact actually dealt must fall inside this bound, or the tool throws. The test re-checks this on 1,500 seeds.

**Reproducibility.**
- Every game and locale gets a sha256 over the JSON of its 1826 rounds, and each locale a hash over its eight games.
- `inputs` fingerprints the exact static import graph of the tool: 88 files, relative paths, grouped by content folder.
- `inputsChangedDuringRun` lists the groups edited while the run was going. The full-run test fails if that list is not empty.
- The test checks that the measured round equals the round the real `createEngine` issues to a current client. It covers 4 days (first, leap day, middle, last) × 8 games × 4 locales.

## Reference run, 1 January 2027

The current client received 58,432 deals across 1,826 UTC days, eight games and four locales. The regional answer report update changed the rules fingerprint. All four ordered Daily sequences still matched the preceding build. The inputs were unchanged from start to finish. Rerun after changes to code, schedules or source banks.

| Locale | Ordered deals, SHA-256 |
|---|---|
| en | `274c419db241faf186a888b73e07499958bfdd9f6e62515ce4998c7d3730a6b1` |
| bs | `501415a288659db1525ac7cc548ab0a978bf8c10ce4c6bd7c6be4dda8ad9a9b7` |
| hr | `f7756e6cd34f3207398dac81fbf4fd37ceebdfd14c9768fb9b041b0c0a237d43` |
| sr | `4aa7505053fab157ca4dd22f65d679eafcf65760cf59d4f0776f5641c721c625` |

| Input | First 12 fingerprint characters | Files |
|---|---|---:|
| events | `dec6bf3abdc4` | 1 |
| lasso | `4af566587798` | 2 |
| lockpick | `f736403014fb` | 2 |
| nobody | `dd85fc54a8bb` | 12 |
| rules | `2f708196c432` | 61 |
| scale | `8fe110478aec` | 1 |
| top | `ef71ab9d97bd` | 7 |
| touchdown | `7d31c314219b` | 2 |

## What comes back

The English rows show all games. Separate rows cover the other languages wherever the deals differ. Returns count slots matching the preceding 7 or 30 UTC days. One Line shows a procedural layout. Top That counts observations in the bank and pairs for repeat rates.

| Game and locale | Bank seen / available | First full day | Return 7d | Return 30d | Family return 7d | Distinct solutions |
|---|---:|---:|---:|---:|---:|---:|
| nobody en | 66 / 66 | 18 | 4.567% | 98.949% | 53.122% | 66 |
| lockpick en | 101 / 101 | 101 | 0% | 0% | — | 101 |
| scale en | 22 / 22 | 22 | 0% | 92.662% | 90.033% | 22 |
| touchdown en | 52 / 52 | 52 | 0% | 2.081% | 73.604% | 52 |
| lasso en | 95 / 95 | 225 | 26.807% | 74.192% | 88.65% | 4489 |
| line en | procedural | — | 0.11% | 0.11% | — | 1725 |
| perfect en | 12 / 12 | 13 | 95.63% | 99.847% | 99.945% | 3940 |
| top en | 911 / 928 | — | 1.188% | 5.279% | 89.551% | 851 |
| lockpick bs | 95 / 95 | 95 | 0% | 0% | — | 95 |
| lasso bs | 94 / 94 | 157 | 28.656% | 74.973% | 88.801% | 4303 |
| lockpick hr | 95 / 95 | 95 | 0% | 0% | — | 95 |
| lasso hr | 94 / 94 | 163 | 29.176% | 74.904% | 88.91% | 4362 |
| lockpick sr | 96 / 96 | 96 | 0% | 0% | — | 96 |
| lasso sr | 94 / 94 | 194 | 29.148% | 74.754% | 89.061% | 4337 |

- **Nobody** reaches all 66 prompts by day 18. Family reuse is high, especially in the hard tier. No day repeats an eligible identity or a family within its own five prompts. The top answer assumes empty submission counts.
- **Lockpick** keeps at least thirty days clear between uses of a secret. **Touchdown** now keeps 25 days clear, compared with 30 immediate repeats under the initial unspaced candidate. Its longest absence fell from 383 to 100 days.
- **Lasso** removed 389 English adjacent-day group returns. Weekly returns still reach 27–29%. The incidence solver covers registered semantic overlaps.
- **To Scale** removed 104 consecutive-day repeats. The new schedule also removes all 81 cases where the reference gave away the next target. The 22-piece bank recurs frequently within a month.
- **One Line** repeats four exact layouts in five years. Folding symmetries together leaves 1822 distinct layouts. Instinct repeats disciplines on purpose and varies targets. Distinct solutions alone do not measure difficulty.
- **Top That** uses percentile windows by difficulty. The middle band excludes eight extreme facts and the 20,000-seed sweep missed a ninth, un-US. The structural bound treats draws as continuous. All 928 observations appeared in the separate cross-difficulty sweep. A fixed medium schedule cannot expose the entire library.

The thresholds in POLICY are editorial. A production host may advertise a different schedule. No production traffic or retention data was used.
