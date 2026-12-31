# To Scale practice trials · 2026-12-31

This experiment runs locally and awards no territory, rank or inventory. `scaleTrial.generate` deals **trial-2**. trial-1 is kept so the two can be compared.

All tested blind strategies stayed below the simulated thresholds for trial-2. The optimiser supplies a lower bound on achievable blind play. Human results remain unknown.

## trial-2 rules (`packages/game-core/scaleTrial.ts`)
- **Staff instead of a piece reference:** every board shows the same 1 m measuring staff (`STAFF`). The reference and available units reveal no information about the draw.
- **Pool:** the 21 pieces other than the Moon, the tower (300 m) and whale (25 m) included (`STAFF_POOL`). The Moon (3,475 km) lies outside the input range.
- **Board:** 5 distinct pieces (`STAFF_PIECES`) from `seedFor('scale-trial-2', seed)`. Every two are at least 2.25× apart (`SPREAD`; 1.5², so one answer can score above 42 on at most one piece). The board is shuffled after the draw so no position favours a size.
- **Score:** the median of the five real `scaleScore(guess, size)` results. A board clears 42 only if three answers are within about 1.5×. Score points are unchanged.
- **Input, display, names:** the same as trial-1 (one 0.05–512 m range, 3 significant digits, 3,613 legal values, `valueAt`/`positionOf`/`nudge`/`display`/`amountText`, names from `words.ts objects` by chain id).
- **Validation:** a round must have exactly `version, seed, staff, items`; each item exactly `piece, id, start`. It must have a staff of 1, 5 distinct pool pieces at the spread, ids that match, legal starts, and 5 legal guesses. The five item IDs, order and starts must match regeneration from the seed. Malformed rounds and sparse moves score 0.

## Why five pieces and a staff
With a fixed staff and starts drawn apart from the pieces, a blind player knows only the board position. The best blind strategy is therefore one answer per position, optimised jointly (`perPosition`). For three positions an exhaustive search over every hit pattern matched the coordinate ascent. Results, held-out:

| Board tried | Joint per-position answers above 42 |
|---|---|
| trial-1: 3 pieces, piece references | 26.4% |
| staff, 3 pieces, draw order | 18.4% |
| staff, 3 pieces, shuffled | 15.9% |
| staff, 3 pieces, shuffled, draw weighted by 1/(neighbours within 1.5×) | 9.6% (10.8% on training) |
| staff, 3 pieces, shuffled, other weightings | 10.5–11.8% |
| **staff, 5 pieces, shuffled, uniform draw (trial-2)** | **4.6%** |
| staff, 5 pieces, shuffled, weighted | 4.6–5.5% |

Three pieces leak because sizes cluster near 0.3 m and 0.8–1.8 m. Weighting only reaches the bar, and it does so by dealing the tower up to 20% of the time. The rows marked weighted, or staff with 3 pieces, come from 4,000-board runs of `.cache/quality/claude/t127-proto.mjs` (scratch).

Selectable 10 cm / 1 m / 10 m rulers were not built. The player's own choice carries no information about the piece, so for blind play they equal the fixed staff. Any benefit to honest players is not modelled.

## Held-out calibration (`node tools/scale-trial-calibration.mjs 6000`, about 2 min)
There are 6,000 training and 6,000 held-out boards per version, on disjoint seeds. Blind learners see the start, what is shown and the position, never a piece's size. The honest model is a log-normal error, an assumption. Output: `.cache/quality/claude/t127-trial.json`.

| Strategy (trial-2) | Above 42 | Above 65 | 80+ | Beats typical |
|---|---|---|---|---|
| untouched start | 0.27% | 0.07% | 0.03% | 0.07% |
| one constant / staff × factor / per reference | 0% | 0% | 0% | 0% |
| **joint per-position answers** (strongest) | **4.63%** | 0.18% | **0.05%** | 0.08% |
| typical honest (σ .3 octave) | 99.85% | 89.95% | 50.22% | — |
| skilled (σ .15) / rough (σ .6) | 100% / 77.97% | 100% / 37.35% | 95.85% / 12.5% | — |

The bar from t108 is: best blind above 42 on at most 10% of boards, and 80+ on at most 2%.
- **trial-2 meets it against every opponent tried.**
- trial-1 does not. Its joint per-position answers clear 42 on 26.4% (exhaustive check: 27.4% on training), and per reference clears it on 22.8%.

Costs and limits:
- five estimates per trial instead of three;
- opponents that use outside knowledge, such as memorising sizes, are honest play here;
- coordinate ascent for five positions is a lower bound, not a proof;
- no human data.

The t123 headline (sight-2w, median of 3: 7.4%) is superseded: it did not include these learners.

## Calling the local practice rules
- Deal with `generateStaffTrial(seed)` (or `scaleTrial.generate`).
- Show the 1 m staff (`round.staff`). For each item, show its art and name by `id`, and start the control at `start`.
- Keep five guesses. Move with `valueAt(p)` on drag and `nudge` on buttons; label with `display`/`amountText`.
- Score `{guesses}` with `scaleTrial.score({round, moves, elapsedMs})`; `trialScores` gives per-piece results.
- Offline it is practice only. Ranked use would need a `scaleRev` such as `trial-2` stamped through `scaleRevision.ts`. Legacy and sight-1 stay unchanged.
