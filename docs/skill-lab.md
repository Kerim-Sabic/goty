# Skill lab • 31 December 2026

**Prioritize To Scale before using these scores for competition.** Blindly selecting 48% of the current track scored at least 80 on every tested Daily and tied exact recall on 573 of 1,024 days. The second priority is Perfect's slice. A straight horizontal cut at half height scored at least 80 on 568 of 628 tiles. Both deserve another paired run before changing ranked rules.

## Reproduce locally

```sh
node --test tests/skill-lab.test.mjs
node tools/skill-lab.mjs 1024
```

Node 24.22.1, checkout 3597ce1. The game inputs were clean. Round versions were Lockpick and Lasso r1.2026-12-31.1, Nobody 2026-12-31.2 and Top 2026-12-31.1. [The runner](../tools/skill-lab.mjs) prints aggregate JSON to stdout. No player records, service requests, secrets or saved progress enter this run.

Use [Daily's seed and UTC date](../packages/game-core/common.ts) from 2026-12-31 through 2029-10-19 inclusive. These are simulated dates. Use medium, no variant, [server deal and minimum time](../server/registry.ts), and each plugin's validate and score as in [the server](../server/engine.ts). The three games with localized answer pools or word boards run each date in en, bs, hr and sr. The other five use en. This yields 17,408 boards and 121,856 main strategy attempts. Language repeats share dates. A paired difference describes these deals, without assuming independent players. The study does not run settlement or measure human skill, timing or touch accuracy.

## Points per attempted board

| Game | Random | Fixed | Novice | Improving | Informed | Expert | Supplied |
|---|---:|---:|---:|---:|---:|---:|---:|
| nobody | 4.51 | 0.76 | 19.07 | 54.42 | 58.70 | 58.70 | 98.21 |
| lockpick | 4.71 | 0.64 | 11.42 | 26.22 | 58.93 | 87.95 | 100.00 |
| scale | 55.82 | 95.63 | 40.88 | 71.06 | 92.37 | 100.00 | 100.00 |
| touchdown | 2.89 | 4.40 | 15.16 | 33.06 | 74.01 | 97.65 | 100.00 |
| lasso | 0.00 | 0.00 | 0.02 | 4.75 | 84.82 | 100.00 | 100.00 |
| line | 0.00 | 0.00 | 16.60 | 46.58 | 76.92 | 100.00 | 100.00 |
| perfect | 31.67 | 68.99 | 45.74 | 68.09 | 85.82 | 96.18 | 100.00 |
| top | 9.87 | 12.26 | 10.09 | 11.83 | 23.22 | 48.06 | 100.00 |

The last column supplies the current answers or solves the board directly. It is a ceiling check. Nobody can award less than 100 even for the least popular valid answer. The other columns represent scripted policies. Scores include zero for an unfinished Line search, which cannot be submitted as a completed round. The JSON separates unfinished counts, score percentiles, frequencies, language means and paired wins, ties and losses against fixed play.

### Information available to the policies

Random streams use `seedFor('play',game,seed,name)`. The four practice tiers use 4, 16, 64 or 512 separate medium Endless practice deals seeded by `seedFor('practice',game,i)` from i=0. Practice assumes perfect retention of the revealed material and can repeat evaluation content. Each tier then holds its memory fixed. Line and Perfect use independent difficulty models below. The time assumptions are part of the experiment.

- **Scale** selects a uniform fraction, always selects 48%, or recalls the object's dimension from practice. An unknown object gets the reference size clipped to the legal range. All shipped inputs snap to the current step. There were 22 targets across 167 ordered pairs. Exact practice memory saturated this pool.
- **Touchdown** samples the sphere uniformly, uses (0°, 0°), or remembers the target rounded to 20°, 10°, 5° or 1°. An unknown city keeps the starting view. Only 32 distinct targets appeared. Add more cities before interpreting a high repeat score as geography skill.
- **Lockpick** samples letters or repeats the first five alphabet entries, respecting locked dials. Practice tries remembered words in exposure order and eliminates candidates inconsistent with visible marks. Empty pools use random letters. Allow 3.5 seconds per try. Distinct Daily secrets were 50/69/67/69 in en/bs/hr/sr. Informed means ranged from 55.18 in sr to 64.13 in en. Compare multiple practice orders and word familiarity before pooling ranks.
- **Lasso** tries legal random groups or rows, then uses known four-word groups before random fallback in practice. The board generator removes solved rows. All languages showed 33 category IDs. Elapsed seconds are 90/90/90/65/45/25 for the first six policies. The speed award contributes to the gradient.
- **Line** takes random directions or repeatedly goes right until blocked. Practice runs the visible-board search with 40/100/400/40,000 nodes and 3/2/1.3/1 times par. Respectively 509/70/1/0 searches failed to complete. All 1,024 waypoint and wall layouts were distinct. Search budget and clock both change here.
- **Perfect** uses 30 seconds per board. Fixed uses a regular loop of radius .27, 7,000 ms, a middle cut, HSL (180,50,50) and 90°. Perfect geometry and timing are robotic repeatability tests. Random perturbs these with uniform signed noise up to .095 radius, 2,600 ms, .22 height, half the color ranges and 89°. Practice uses the visible polygon centroid, displayed color and reference angle with 65/32/14/4% of those errors. Fixed means were 100 on circles and stopwatch, 90.05 slice, 35.64 color and 20.03 angle. Vary tile placement while retaining a comfortable cutting area. Test a range of stated stopwatch goals if timing variety is wanted.
- **Top** guesses a side or always plays left. Practice remembers opening-pair values only, uses already revealed facts in the current run and guesses when either value is missing. Stop at first miss and allow 2.2 seconds per pick. There were 361 distinct facts and 1,024 sequences. Even expert lost to fixed on 69 days.
- **Nobody** draws randomly from remembered misses across 64 practice rounds without matching the question, repeats “Paris”, or recalls the first visible missed answer by prompt. Failures time out at 20 seconds and accepted responses take four seconds. Medium Endless shows only the medium opening pool. Daily includes easy prompts too. This explains the practice plateau.

### Ranked replay and unusual inputs

A separate Nobody strategy times out on each new prompt and later repeats the first usable answer shown among the five misses. Across 25 prompts with an empty frozen history, English averaged 41.86 in week one, 93.52 on days 8–28 and 98.32 thereafter. A **hypothetical sensitivity test** concentrates 200 earlier responses on each replayed answer. The same later attempts then average 49.23. Measure real frozen samples before adjusting the prior. Rotate prompts and retain the helpful reveal.

The English edge probes reject negative elapsed time everywhere. Six core validators accept a solved input at zero elapsed time, but **none** pass the registry time floor. Nobody permits zero per-prompt times at a long enough total duration. Treat individual times as unverified. Other rejected cases include repeated cells and pulls, off-step or infinite guesses, out-of-range latitude, extra or incomplete comparison sequences, a missing craft and an answer at the deadline. The antimeridian is valid. Repeating the same five identical letters on every try is legal and earned at most 10. Eight coincident circle points are structurally legal and earn zero for that craft. These are local contract observations only.

## Independent To Scale control study

| Policy | Shipped | Linear reference | Log reference | Unit band |
|---|---:|---:|---:|---:|
| Lower endpoint | 0.00 | 0.59 | 0.59 | 2.05 |
| Upper endpoint | 31.08 | 2.81 | 2.81 | 3.70 |
| 48% | 95.63 | 6.88 | 26.31 | 17.16 |
| 50% | 93.55 | 6.88 | 26.68 | 18.09 |
| No change | 56.36 | 26.68 | 26.68 | 18.09 |
| 62.5% each round | 76.58 | 6.56 | 29.40 | 15.99 |
| Previous 48% in metres | 28.05 | 6.21 | 13.16 | 12.83 |

Each column sees the same deals. Repetition in metres carries the preceding day's 48% value into today's bounds, starting at reset on day one. Shipped uses [the plugin](../packages/game-core/scale.ts) with the absolute ruler from [ScaleView](../src/ScaleView.tsx). The other columns are continuous metre-space proposals evaluated with the same scaleScore formula. They do not modify production validation.

- Reference anchor A is the visible reference in metres, multiplied by 10,000 only for the kilometre category to accommodate astronomical scale. Reset is A and limits are A/16 and 16A. Linear interpolation uses reference multiples. A repeated drag of +1 anchor averaged 29.40. The log version uses A × 2^(8p−4) at track fraction p. Target dimensions never enter the prototype control functions. The dealer still prefers similar-sized pairs.
- The unit-only control removes even that pairing cue. Logarithmic limits are 5–320 cm, 1–512 m or 100–6,400 km. Reset is the geometric midpoint. The exhaustive test reaches every target in all 169 legal ordered pairs under both bounds.
- At width 320, the 164 px track follows 320−128−28. A supplied exact centre plus two pixels scored 98.24 shipped, 75.29 linear reference and 90 log reference. A second fine drag at one octave per 164 px scored 99. Prototype **logarithmic coarse travel plus fine adjustment** and keep accessible nudges. Recheck with actual finger traces and display rounding. Neither the lowest blind score nor the simulated precision proves a usable control.
