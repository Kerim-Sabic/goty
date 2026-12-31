# Studio V2

One offline page with three tabs, and the CSV files behind them:

- **Score lab.** What a player scores in To Scale by letting go of the ruler at the same spot every round, on the game's original ruler (A) and on a research ruler (B).
- **90-day calculator.** An editable sum of what 90 days leave over.
- **Review register.** 742 numbered things to review. Each starts Unreviewed. Record the build, method and supporting evidence for every decision. Distinguish automated checks from listening, visual inspection and physical device observations.

Nothing in the game changed. These tools read the repository and write only inside `.cache`. B is a study. It is not in the game.

## Run it

```
node tools/studio.mjs                 build into .cache/quality/claude/studio-v2
node tools/studio.mjs --serve 8334    build, then serve at http://127.0.0.1:8334/
node tools/studio.mjs --serve 8334 --keep   serve the build that is already there

node tools/studio.mjs --out <folder>  build into another folder under .cache
node tools/studio-proof.mjs           build, then check the page in Chromium and WebKit
node tools/studio-proof.mjs chromium,webkit,firefox   the same in three browsers
node --test tests/studio.test.mjs     the checks that need no browser
```

Open `.cache/quality/claude/studio-v2/index.html` straight from disk, or use the served address. Both work with the network off. The server answers this computer only and reads two folders: the build, and `assets/` for the art and sound previews in the register.

| File in the build | What it holds |
|---|---|
| `index.html` | The whole page: styles, script, fonts, data and the game's scoring code. No other file is needed. |
| `ruler-rounds-p48.csv`, `ruler-rounds-p50.csv` | All 20,000 rounds at the frozen spot and at the middle. One row per round with both rulers, both guesses and both scores. |
| `ruler-sweep.csv` | Totals for all 101 spots, both rulers, both sets of rounds. |
| `review-register.csv` | The 742 entries with empty review fields. |
| `review-diagnostics.csv` | The machine checks, in a file of their own. |
| `build.json` | Commits, file content IDs and the headline figures of this build. |

The page offers the same CSV files as downloads, written in the browser. The rounds file can be made for any spot.

## Score lab

**Question.** Can a player score well in To Scale without looking at the object?

**Answer.** On the original ruler, yes. Stopping at 48% of the ruler every time averages 95.57 out of 100 on rounds the spot was not chosen on.

### Method

1. **Rounds.** `generate(seed, 'hard')` from `packages/game-core/scale.ts`, seeds 1 to 20,000. The game has 22 objects.
2. **A, the original ruler, as `scale.ts` builds it.** The guess is `lo + p × (hi − lo)`, snapped to the ruler's own step and kept to two decimals. `scale.score()` scores it with 1,200 ms on the clock. That is the function the game calls, including its validity check.
3. **B, research ruler.** `rng(seedFor('scale-v2', seed))` gives two numbers, u and v. The true size sits at q = 0.2 + 0.6u of a ruler that is 1.75 + 0.75v octaves long. The guess is `truth × 2^(span × (p − q))`, snapped to the nearest step above zero and kept to two decimals. `scaleScore()` scores it.
4. **Freezing.** The best average of the 101 spots (0%, 1% … 100%) is picked on seeds 1 to 10,000. Seeds 10,001 to 20,000 are then played once with that spot. A tie goes to the lower spot.

### Result on the held-out rounds (seeds 10,001 to 20,000)

| Spot | Ruler | Average | Rounds at 90+ | Rounds at 100 |
|---|---|---|---|---|
| 48%, frozen for A | A | 95.5740 | 81.72% | 54.17% |
| 48% | B | 67.8670 | 16.87% | 2.17% |
| 51%, B's own best | B | 67.9375 | 16.61% | 2.13% |
| 50%, the middle | A | 93.8080 | 81.72% | 9.45% |
| 50% | B | 68.0015 | 16.83% | 2.17% |

On the training rounds A averages 95.5931 at 48%.

**Why A leaks.** Fourteen household objects get their ruler from one rule: it starts at `floor(truth × 0.47)` and ends at `ceil(truth × 1.58)`. The true size is then always about 48% of the way along. Across all 22 objects it sits between 39% and 59%, and within three points of 48% for 15 of them.

**How to read B.** 68 is what a player gets on B without looking. It is the floor that looking has to beat. It says nothing about how a real player would do on B, and B has not been played by anyone.

### How the page proves it

Node runs the real modules and keeps six whole-number totals for every spot and set of rounds: the sum of scores, the rounds at 90 or more and the rounds at exactly 100, for A and for B. That is 1,212 totals. The page carries `common.ts` and `scale.ts` with their types removed by Node (`module.stripTypeScriptTypes`), and the two imports of `scale.ts` replaced by what they import. On load it plays every round again and compares all 1,212 totals. The build stops if the packed code and the real module disagree.

### Limits

- Hard rounds only. Time on the clock does not enter the score.
- A is the ruler in `packages/game-core/scale.ts`, unchanged since commit `e0da634`. Local Endless practice now has a newer ruler, sight-1 (`docs/scale-presentation.md`). This lab does not measure sight-1, and B is not sight-1.
- B's two ranges are the ones in the brief. They were not tuned.
- `b_raw` in the rounds file is the guess before it snaps to the step, to nine significant digits.
- Node's documentation marks `module.stripTypeScriptTypes` "Stability: 1.2 - Release candidate", and v24.22.1 prints an experimental warning when it runs. So the build compares the packed code with the real module every time.

## 90-day calculator

| Line | Starting figures | Amount |
|---|---|---|
| Sales | 10,000 players × 3% who pay × 2 purchases × €6 | €3,600 |
| Deductions | 25% of sales | −€900 |
| Variable costs | 10,000 × €0.05 | −€500 |
| Acquisition | 10,000 × €0.12 blended | −€1,200 |
| Fixed costs | | −€500 |
| **Result** | | **€500** |

- **Ceiling per player, €0.17.** The most a player may cost to bring in before the result turns negative: (sales after deductions − variable costs − fixed costs) ÷ players.
- **Break-even paying share, 2.44%.** The share of paying players at which the result is zero. This figure is an addition to the brief.

Every figure can be changed. The page keeps what was typed in this browser. These are planning assumptions, not measurements. Where the brief was short it was read this way: "×2" is purchases per paying player, "blended" is acquisition cost spread over all players, and "deductions" is the share of sales that never arrives.

## Review register

| IDs | Entries | Where they come from |
|---|---|---|
| 001–211 | 211 controls | `docs/studio/v2-input.json`. It equals a line scan of `src/*.tsx` at commit `e0da634`, files in alphabetical order, then line order. |
| 212–526 | 315 art keys | `src/art.ts` at `e0da634`, in file order. |
| 527–664 | 138 sound takes | `src/bank.ts` at `e0da634`: 46 sounds, three takes each. |
| 665–712 | 48 looks | `docs/studio/v2-input.json`, four to a set, twelve sets in the order given. |
| 713–742 | 30 briefs | Six islands, each with Dawn, Noon, Golden, Night and Score (Music). |

The line scan looks for the opening of these elements: `Tap`, `CTA`, `Option`, `TextInput`, `Pressable`, `Back`, `GestureDetector`, `Action`, `Control`, `Switch`, `Button`. A control is named by the words a player can see. Where the code has no fixed words it is named by its component and what it is given, for example `Tabs() · tab`.

**Review fields.** Status (Unreviewed, Needs work, Approved, Retired), owner, reviewer, build, device, steps, before, after, notes, decision. Entries filter by type, by status and by any words in the name, file, ID, owner or reviewer.

**Machine checks are kept apart.** Each entry shows what a scan of today's working tree found: whether the control's code is still on its line, whether the art or sound file is unchanged since `e0da634`, whether a look is in today's catalogue. A check never sets a status, sits in its own box on the page and in its own file. It is as old as the build, so build again before relying on it.

**Where reviews live.** In the browser's local storage, per address. The page opened from disk and the page at `http://127.0.0.1:8334/` keep separate stores. Export the CSV to move or share reviews, and reopen it to carry on. Reopening matches rows by ID and says what it could not use: unknown IDs, repeated IDs, unknown statuses and missing columns.

### CSV safety

OWASP's CSV Injection guidance (read 31 December 2026) says no cell may begin with `=`, `+`, `-`, `@`, a tab, a carriage return, a line feed or the full-width forms of the first four. Every text cell is quoted, with quotes doubled. A cell whose first character after any leading white space is one of those gets one apostrophe in front, and so does a cell that already starts with an apostrophe, so reopening gives back exactly what was typed. Numbers the tool worked out itself stay bare.

OWASP also notes that no rule is safe for every spreadsheet, and that Excel may drop the protection when it saves the file again. Treat a file that came back from someone else as untrusted. The page only ever reads such a file as text.

## Checks

- `node --test tests/studio.test.mjs`: the study figures, the packed scoring code, every row of the rounds file scored again from its own columns, the register's order and counts, the CSV rules and the calculator.
- `node tools/studio-proof.mjs`: drives the page in real browsers. It moves the ruler by mouse, keys and touch, compares the downloaded CSV files with the generator's byte for byte, edits and exports the register with formula-like text, clears it and reopens the export, checks 320 and 430 pixel widths with enlarged text, and tries to read files the server must not give out. Results and screenshots go to `.cache/quality/claude/studio-v2-proof`.

### Last run, 31 December 2026

On the build made at 13:12 UTC from the working tree at commit `dcfe97e`, with Node v24.22.1 and Playwright 1.66.1 on Windows 11:

| Check | Result |
|---|---|
| `node --test tests/studio.test.mjs` | 11 passed, 0 failed, 0 skipped |
| Chromium 161.0.8219.4 | 105 of 105 held |
| WebKit 27.2 | 105 of 105 held |
| Firefox 162.0.1 | 105 of 105 held |
| Files, scored again from their own columns | 10 of 10 held |
| Server | 5 of 5 held |
| All | 330 of 330 held, 60 screenshots |

On load the page replayed all 20,000 rounds in 1.2 to 1.7 seconds in the three browsers. The page was driven at 1280, 430 and 320 pixels wide, and at 320 pixels also with text at 130% and 200%. Screenshots cover light and dark. The generator and checks were developed together. A separate run of all three browser suites passed 330 checks.

## What is not done

- The initial register deliberately carries no approvals. Its 742 entries keep their original numbers.
- The 30 briefs carry names only. No brief text was supplied.
- The page is in English only.
- Which island each look set belongs to is not stated anywhere in the register.
