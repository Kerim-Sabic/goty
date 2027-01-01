# Edition skill lab

`tools/edition-skill.mjs` plays the rules a current client is dealt today with simulated players of graded knowledge, and cross-checks the scores. `tools/gameplay-audit.mjs` stays the legacy benchmark.

- **Rules:** the six stamped editions (`discovery-1`, `words-1`, `atlas-1`, `links-1`, `instinct-1`, `compare-1`, from `readyEditions` in `currentPlay.ts`), To Scale at the revision `revisionOn(localScaleSchedule, day)` names for each board's day, and Line, which has no edition. The preview schedule is sight-1 on 2027-01-01 and ruler-1 from 2027-01-02.
- **Path:** every board is dealt and scored through `server/registry.ts`: `deal`, then `floorOf`, then `pluginOf(...).validate/score`, in the order `server/engine.ts` uses to finish a round.
- **Refusals** are counted apart from scores, never as 0, with the engine's meanings:
  - an attempt past the ticket's time limit is `expired`. Across the 20,000 random Line attempts, 1,401 complete paths arrived too late. At the exact limit the server still scores a complete path.
  - missing and incompatible Lasso board receipts on current tickets return `upgrade` before move validation. The engine check uses the issued receipt.
  - a throw inside validate or score is `invalid_moves`;
  - a score outside 0–100 is `server`;
  - a throw before the rules run is `throws:<message>`, which the engine answers with a 500.
- **Unfinished attempts** are counted separately again. An incomplete Line path is one: the client never submits it.
- **Players:** models, not people. Nothing here measures enjoyment or satisfaction.

## Run

Serial and low memory. No network, and nothing is written except `--out`.

```
node --no-warnings --max-old-space-size=256 tools/edition-skill.mjs --boards 1000 --engine 6 --out <dir>
node --no-warnings --max-old-space-size=256 --test --test-concurrency=1 tests/edition-skill.test.mjs
```

| Option | Default | Meaning |
|---|---|---|
| `--boards` | 200 | Boards per game × route × locale, 1–5000. Daily stops at 1826 days (2027-01-01 to 2031-12-31) |
| `--games`, `--locales`, `--routes` | all | Comma lists. Locales are en, bs, hr, sr. Routes are endless-easy, daily-medium, duel-medium, war-medium, war-hard |
| `--engine` | 4 | Real Endless and Daily tickets per game × locale for the engine cross-check |
| `--budget-ms` | 600000 | Stops between boards and marks the result `truncated` |
| `--heap-mb` | 200 | Heap guard, checked every 25 boards; throws above the limit |

With 1000 boards the run took 182 s on the development machine, with a peak heap of 189 MB.

## Deals

- **Daily:** `dailySeed(game, day)` for consecutive UTC days from 2027-01-01, with `day` set as the engine's `dealOf` does.
- **Other routes:** seeds from `seedFor('edition-skill', game, route, i)`.
- **Stamps:** `freshEdition(game, day)`, and `revisionOn(localScaleSchedule, day)` for Scale. Non-Daily boards use the day 2027-01-31.
- **Per cell:** each cell reports `ruleCounts` and a `+`-joined `rules` list. When the schedule changes inside a cell, `byRules` splits the scores by rule set (Daily: `sight-1` for 1 board, `ruler-1` for 999).
- **Scale spread:** `pieces` (`pieceSpacing`) gives the specimen spread. On Daily, consecutive boards are consecutive days, so its gaps are in days.
- **Top challenge cards:** `challenge` covers the third card of each topic, the one that meets the carried winner:
  - `defendPct` is the share of challenge turns the carried card wins;
  - per tier, accuracy on opening turns and on challenge turns. The pick that ended a round counts as a miss on its leg.
- **Not modelled:** Endless seed spacing (`spaceEndless`), Nobody answer snapshots (boards are dealt without counts), variants (`four`, regions, `calm`, grid sizes) and rooms.

## Players

All players are deterministic. A player's belief error about an item (a fact's value, a place, a piece's size) is fixed per item and tier, so it is the same on every board.

- `blind-*` players never read the board's answer. `repeat` marks the same button, value or choice on every board.
- `blind-learned` is the best single value per unit (Scale) or per difficulty (Touchdown). It is fitted on 400 practice deals that are disjoint from the measured seeds, so it is knowledge of the distribution, not of the board.
- The timings are assumptions. They only matter for Lasso (speed bonus) and Line (par time over elapsed time).

| Game | Blind | Intermediate | Near | Expert |
|---|---|---|---|---|
| Nobody | skip all; stock words (dog, red…) every prompt; random answers from any category | most common fitting answer | any fitting answer | rarest fitting answer |
| Lockpick | the same word every try; a fixed list of six; random letters (locked dials kept, as the rules require) | answer words, reads only locked dials | all known words, all feedback, any consistent word | `solveWordEdition` minimax |
| Scale | untouched start; log midpoint; learned constant; random | ±1 octave | ±0.35 octave | ±0.08 octave |
| Touchdown | untouched start; (0,0); learned pin; random on the sphere | continent centre | 100–500 km off | 0–60 km off |
| Lasso | rows first (the deal never lays a group in a row); random | knows 35% of bank categories | 70% | all; decoys are still possible |
| Line | always right; a direction cycle; trial and error: random untried directions with undo, no lookahead, at most 4000 presses, 250 ms a press or 3× par | search budget 200 nodes at 1.8× par | 5000 nodes at 1.25× par | full solve at par |
| Perfect | calibration `random`, `fixed`, `middle`, `initial` (the start position; not the client's untouched controls, because Split and Center need an explicit placement) | `approx` | `close` | `perfect` |
| Top | always left; always right; alternate; keep the carried card; random | ±1 octave (±60 years) | ±0.35 | ±0.1 |

In Nobody, a typed answer the matcher refuses is not submitted: the player skips that prompt instead.

`tools/gameplay-calibration.mjs` computes reference answers for some perception tasks. The blind players ignore those answers. For Circle they draw a stock or random loop without consulting the target.

## Results, 1000 boards per cell

The latest run covered 160,000 deals across eight games, five routes and four locales. There were zero independent formula disagreements and the engine matched all 384 issued tickets. Nobody Endless now requests `field-3`. On English Easy Endless, repeating stock answers averaged 2.61, the intermediate player averaged 48.11 and the expert averaged 85.06. These simulated players use the answer bank. [Spelling and usage checks](discovery-field.md) measure a separate problem.

Instinct Endless requests `range-2`. On the resulting three-trial rounds, the fixed player scored 18.01 on average, midpoint 19.51, intermediate 60.61 and near 93.97. The original shared calendar and duels retain twelve instruments. The first expanded draw still has fifteen. Individual daily challenges cover all sixteen. [Circle calibration](instinct-circle.md) uses a separate set of seeds.

The table gives the mean score for each route, read across the four locales. One value means all four locales agree within 1 point.

| Game | Best repeat, no knowledge | Random | Intermediate | Near | Expert |
|---|---|---|---|---|---|
| Nobody discovery-1 | stock words 1–3 | 3–4 | 48–50 | 66–67 | 83–85 |
| Lockpick words-1 | fixed list 7–14 | 4–6 | 49–53 | 69–80 | 77–87 |
| Scale sight-1 and ruler-1 | learned constant 27–29 | 14–17 | 46–51 | 78 | 96 |
| Touchdown atlas-1 | learned pin 14–19 | 2–3 | 28–33 | 82–84 | 98 |
| Lasso links-1 | rows 0 | 0 | 7–25 | 59–85 | 98 |
| Line (legacy) | never finishes a path | 10–16 on timely completions | 56 (hard: 14% unfinished) | 80 | 100 |
| Perfect instinct-1 | middle 20–23, fixed 18–21 | 13–15 | 60–61 | 94 | 100 |
| Top compare-1 | any rule 10–11 | 9–10 | 27–37 | 49–64 | 84–93 |

Cross-checks:

- **Independent formulas:** the formulas for Touchdown, Scale, Top, Lasso and Line were rewritten from the rules rather than imported. They match the plugins on every scored move: 0 mismatches.
- **Engine:** 384 real tickets were issued on an in-memory engine: 6 Endless and 6 Daily per game and locale, with the current client's `supports` and the local preview schedules. The stamps were checked.
  - Each ticket's settled score, or its refusal reason, equals the lab's replay.
  - A retry with the same or with different moves returns the stored result.
  - Duel and war tickets are not issued on the engine; those routes are replayed through the registry only.
  - A failed `round.start` is recorded as a disagreement rather than thrown.

## Scale ruler-1 and Top challenge cards (1,000 boards, January 1)

- **ruler-1 outside the 2027–31 Daily:**
  - The Endless, duel and war routes deal and score identically to sight-1: every tier's mean is unchanged to the hundredth.
  - A scratch probe covered 24,000 draws: 2000 seeds per mode and difficulty, with Daily mode on seeds that are not Daily seeds.
    - The 18,000 non-Daily draws are byte-identical to `sightScale`.
    - The 6,000 Daily-mode draws differ only by the `seed` field that every ruler-1 Daily now carries.
- **ruler-1 Daily (2027-01-02 to 2031-12-31):**
  - The minimum gap between two Dailies of the same specimen rises from 1 day to 11, and no specimen repeats within 7 days. sight-1 repeated a specimen on the next day 104 times in 1826 days.
  - The chain has only 22 specimens, so repeats within 30 days remain (924 in 1000 days). The spacing cannot remove them.
  - The minimum gap is 11 days in all four locales.
  - Scores barely move. The learned constant goes from 26.8 to 28.4, the intermediate player from 47.8 to 48.4, and the expert stays at 96.1. Scored on ruler-1 boards alone, the figures are the same to 0.05 point.
- **rulerScale validation:** every ruler-1 Daily board, inside or outside 2027–31, must carry its own seed and equal its own deal. `tests/edition-skill.test.mjs` refuses each of these:
  - a seedless board;
  - a board with another seed;
  - the sight-1 board for the same day.
- **Engine:** the Daily tickets issued on the engine are stamped ruler-1 and settle exactly as the lab replays them.
- **Top challenge cards:**
  - The carried card wins 49.34–50.14% of challenge turns. Keeping it gains nothing, and `blind-carry` plays exactly like `blind-left` wherever a challenge is reached.
  - Challenge cards are the harder leg for players who know something. Opening against challenge accuracy: intermediate 80–88% against 66–72%, near 91–96% against 78–85%, expert 99–100% against 91–96%.
- **Other games:** after the six new Discovery families, Nobody moved by at most 1.1 points (war-hard, sr, near: 67.2 to 66.2). Every other non-Scale cell is unchanged.

## Findings

1. **Three games reward a constant gesture. Each stays below the intermediate player.**
   - **Touchdown:** one learned pin averages 14–19, against 2–3 for random play. The best pin for hard, learned on practice deals, averages 19, against 33 for a player who knows the continent. The pin reaches 42 or more on 13–22% of boards; the continent centre does on 19–31% (English).
   - **Scale:** one value per unit averages 27–29, against 14–17 for random play and 17 for the untouched start. It reaches 42 or more on 31–33% of boards.
   - **Perfect:** the same fixed or middle gesture averages 18–23. Random play averages 13–15.
2. **A fixed sequence helps in Lockpick. The effect depends on the game.**
   - **Top:** always-left, always-right, alternating and keep-the-carry all score 10–11, the same as random play. The deal's 50% defend draw leaves no side bias.
   - **Nobody:** stock words earn 1–3. Skipping earns 0.
   - **Lasso:** rows and random pulls never solve a board.
   - **Lockpick:** a fixed list of six words that keeps locked letters earns 7–14. It beats random letters by 2.62–9.58 points across all 20 cells.
3. **Language matters in two games.**
   - **Lockpick:** English is harder than bs, hr and sr. The expert averages 77–79 in English against 82–87 in the others, and the near player 69–74 against 77–80.
   - **Lasso:** the locales spread widely: near 59–85, intermediate 7–25. Under this knowledge model the spread comes from how bank categories overlap (decoys) in each language. It is a property of the model and the bank, not a measured player effect.
   - Nobody, Scale, Touchdown, Perfect and Top agree across locales within 1–2 points.
4. **Difficulty gives a gradient where it should.** Top falls from 93 to 84 for the expert and from 37 to 27 for the intermediate player between endless-easy and war-hard. Nobody, Scale and Perfect show no difficulty gradient for these players.
5. **Nobody's ceiling is 83–85.** Even the rarest fitting answer scores 83–85 on average without crowd counts. A snapshot with counts changes this; it is not modelled here.
6. **Line is a speed test once the path is known.** Its scores follow the assumed times exactly: 100 at par, 80 at 1.25×, 56 at 1.8×.
   - Repeated arrows never finish a path.
   - Trial and error submitted a complete path in time on 87.6–88.6% of Easy Endless boards and 4.3–6.1% of Hard War boards. Mean scores for these completions were 12.35–12.52 and 13.19–16.36 respectively. The harder route excludes many more slow attempts.
   - Line has no edition.

Evidence from the development run is kept outside the repo, under `.cache/quality/`.
