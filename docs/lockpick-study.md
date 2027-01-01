# Lockpick opening study

**First move** is a short private exercise under Play → Lockpick → Endless. Two real five-dial probes offer different risks. One more often pins down an exact position and sometimes leaves a large branch. The other reduces the worst branch. Neither can be the current answer. The player commits one as the first of six tries and then uses ordinary Lockpick controls. There is little evidence here for a longer expert game. The bank-aware solver identified a unique answer by the second clue in 92.47% of paths.

## Three alternatives

1. **Carry a previous solution.** Exhaust all 48,449 ordered same-pool pairs, including repeats. The carry opened the next lock on 757 paths and left over 12 candidates on 15.32%. It also dictates the first move. Reject.
2. **Keep only seeds whose first clue leaves 3–9 candidates.** Use the strongest in-pool opening by mean survivors. This retained 363 of 757 targets, including only six of 50 English easy answers. Knowing the rule immediately excludes other answers. Changing the opening also breaks the intended guarantee. Reject.
3. **Offer a choice independent of the answer.** Test every target against both sides of eight pairs per locale and tier. All 96 pairs let each side leave fewer candidates on at least one target. Across 6,056 head-to-head comparisons, catch left fewer candidates 2,443 times, split 3,019 times and 594 tied. Catch finished sooner 1,449 times, split 1,398 times and 3,209 tied. No single opening word is available through an entire cycle.

Choosing uniformly from all other-tier words without curation left 7.43 candidates on average, 18.12% singletons, 40.08% with 3–9 and 20.09% with over 12. Curating traded a small increase in singletons for fewer very broad branches. The 3–9 window and over-12 cutoff are design hypotheses, with no human calibration.

## Whole paths

Counts are compatible targets after committed feedback. Bits are mean log2 of that count under a uniform prior within each tier. The last ambiguity column counts paths still having multiple candidates after two guesses, including earlier wins in the denominator. The 10–12 band is omitted from the table. These are solver results.

| Opening | Paths | Mean left | Bits | One | Two | 3–9 | Over 12 | Still ambiguous | Mean tries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Fixed in-tier | 757 | 3.28 | 1.32 | 29.85% | 22.19% | 47.95% | 0% | 2.64% | 2.482 |
| Wider search | 757 | 2.64 | 1.11 | 31.31% | 26.42% | 42.27% | 0% | 0.53% | 2.452 |
| Carry | 48,449 | 6.62 | 2.01 | 22.51% | 13.25% | 41.33% | 15.32% | 9.97% | 2.644 |
| Filtered | 363 | 5.29 | 2.29 | 0% | 0% | 100% | 0% | 5.51% | 2.807 |
| Catch | 6,056 | 5.84 | 1.97 | 23.51% | 10.24% | 45.82% | 10.70% | 8.87% | 2.652 |
| Split | 6,056 | 4.88 | 1.88 | 16.26% | 15.95% | 56.36% | 2.38% | 6.19% | 2.659 |
| Both equally | 12,112 | 5.36 | 1.92 | 19.89% | 13.09% | 51.09% | 6.54% | 7.53% | 2.655 |

With both sides weighted equally, actual finishes on tries 1 through 6 numbered 0, 4,650, 6,988, 472, 2 and 0. No simulated losses. Allowing extra arbitrary follow-up probes reduced ambiguity after two to 5.09% without materially changing mean tries. Knowing the unique remaining answer still requires entering it.

| Locale | Easy / medium / hard targets | Mean left by tier, paired | Mean tries by tier, paired |
| --- | --- | --- | --- |
| en | 50 / 50 / 50 | 4.75 / 4.45 / 4.50 | 2.63 / 2.59 / 2.61 |
| bs | 68 / 69 / 68 | 6.37 / 4.44 / 6.36 | 2.69 / 2.62 / 2.74 |
| hr | 66 / 67 / 66 | 6.30 / 4.34 / 6.02 | 2.68 / 2.58 / 2.71 |
| sr | 67 / 69 / 67 | 5.47 / 4.94 / 5.78 | 2.67 / 2.62 / 2.69 |

Repeated-dial targets contributed 3,712 paired paths, with 9.64% still ambiguous after two. The 800 paths with a Latin digraph or Serbian equivalent averaged 6.02 candidates after one and 7.88% ambiguous after two. Categories overlap. The bank contained 15 lj, 18 nj, one dž, nine њ and seven љ dials. There was no џ target in this sample. Difficulty labels do not order solver uncertainty consistently.

## Reproduction and boundaries

Run `node --no-warnings --max-old-space-size=150 tests/lockpick-study.mjs`. The script finds the first generated single-lock Endless seed for each target. Each target is weighted equally, except that carry weights every ordered pair equally and filtered counts only retained targets. It uses lockpickLetters and native feedback for every opening. Every subsequent viable answer preserves fixed positions, so its single-guess mark pattern also applies with those positions already locked. Each actual path checks that equivalence, move legality, validation and final score through game-core.

The solver selects the in-tier opening minimizing mean bucket size. Later it minimizes sum of squared bucket sizes, subtracting one for an immediate solution, breaking ties by bank order. Wider search adds both other tiers and 96 seeded five-letter permutations sampled from the ten most common dials, then up to eight generated probes per later decision. This is a bounded greedy search with full vocabulary knowledge. It cannot establish optimal play, enjoyment or player solve rates.

The test rebuilds the pair indices from the pinned corpus. Catch must average at least 0.1 more exact dials and four percentage points more singletons. Split must leave at least 0.5 fewer candidates on average, a smaller worst branch and no higher over-12 share. It must introduce two distinct letters. Rank by the weaker 3–9 share plus a quarter of both shares minus half of both over-12 shares. Greedily keep eight pairs without word reuse. Catch averaged 0.634 locked dials against 0.447 for split. The set is tuned and tested on the same finite bank. Other-tier words may become familiar in later play.

The unregistered helper in `packages/game-core/lockpickStudy.ts` exposes `lockpickOpenings(locale, difficulty, session, index)`. Use a separate integer session salt independent of all target seeds and a zero-based play index. Each aligned eight-play block uses every pair once with shuffled sides and no adjacent pair repeat across blocks. The helper takes no answer, deals no round and returns only the two styles and dial arrays. The measured warm-process loop created 12,000 offers in 45 ms on this host. Peak study RSS was 283 MiB in that run.

## Private play

`src/LockpickStudy.tsx` uses independent hand and target seeds. The entry defaults to medium. The player chooses between two actual rows, with average tendencies stated before commitment. An automatic starter would remove that decision. Previewing the other row during play would reveal a free clue. Instead the selected row goes through the submission path in `src/Lockpick.tsx`. There is no score display, ticket, clock, grant or server submission. Ordinary validation checks legal guesses and cannot enforce a separate opening rule.

Compare becomes available on a win or exhausted sixth guess. Only then does `openingReview` validate the completed replay, evaluate each opening separately on an empty lock and count pool words producing the same ordered marks. These counts refer to the difficulty pool, not every dictionary word. New lock advances the independent hand index and target seed. Consecutive targets can coincide.

The study checked 12,112 completed reviews against the original feedback partitions, including wins and exhausted tries. It rejected incomplete and daily inputs. There were 4,889 cases each favoring the chosen or other row without conflicting gold evidence, 698 multiword ties, 490 one-word ties and 1,146 cases where the row with more gold left more possibilities. This last comparison is worth retaining because it shows why a gold dial alone does not measure information.

## Browser evidence

Set `GAME_URL` to the numeric loopback export URL with its trailing slash. Run `node --no-warnings tests/lockpick-study-play.mjs`. Serial Chromium on port 8612 solved sr, en, bs and hr in 2, 2, 3 and 2 tries and exhausted six tries in each second round. The test used visible dial labels, then checked all 16 review rows and counts against independent opening replays. It compared guest saves before and after, observed no game submissions, closed an active turn, and checked the ordinary score counter separately. Network writes were blocked.

English used a keyboard at 1280×800. Touch runs used 390×844 and 360×640 with large text, plus Serbian Calm and reduced motion at 320×568 rotated to 568×234. The reviewed captures showed both compact rows and the revised higher-contrast letters. Port 8611 had treated a one-word tie like any tie. The revised study exercises that distinct outcome. No physical device, screen reader or human learning evaluation was performed.
