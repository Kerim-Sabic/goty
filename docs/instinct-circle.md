# Circle in Instinct

From Play, open the game options, select **Choose a trial**, then **Circle**. The studio also opens from Instinct's Endless screen. Use Practice for fresh targets or Today for a personal daily target. The first mark for a particular solo board stays in recent history. The game is for entertainment.

Draw a single loop in either direction around the mint dot. The gold diamond sets the radius. The only clues before submission are the two marks, the player's ink and the edge of the work area. Redraw before locking, or switch to **Points** to construct the curve with taps. When using the keyboard, use the arrow keys to move, Shift for larger steps and Enter to place a point. Use at least 16 points for a smooth curve and return to the first one.

On reveal, the dashed ring shows the target. Four readings describe the largest opportunities to improve.

| Reading | What affects it |
|---|---|
| Shape | Uneven radius about the drawn center and excess travel, including repeated tracing |
| Center | Distance between the drawn center and the mint dot |
| Size | Difference between the mean drawn radius and the requested radius |
| Loop | The gap, incomplete turns and excess revolutions |

The tip identifies the largest error, with priority for major errors in the number of turns. The four figures show weighted accuracy for each component. They do not represent four scores to average. The [scorer](../packages/game-core/circleTrial.ts) takes the Euclidean norm of the losses before converting accuracy to [Instinct points](gameplay-editions.md). Decimal readings show small misses that would otherwise look perfect.

## Which rounds change

Fresh guest Endless and hosts advertising `instinctDraw` use the `range-2` mix or its Calm counterpart. It chooses three different skill groups, including a chance of Circle from the geometry group. Circle is always individually selectable. The previous `range-1` mix keeps its 15 instruments. The original combined Daily, War and duels retain their 12. Solo results and mixed rounds use the same scoring function. The server reconstructs the target from the issued seed and accepts only a bounded list of integer coordinates. It cannot prove that a particular human drew a recorded path.

## Gesture checks

The board uses a 1,000-unit square. A long trace is resampled by distance to at most 128 vertices including the release. Timing never supplies points. The analyzer ignores near-stationary samples below 2% of the requested radius and measures travel in steps of at least 6%, preserving endpoints. It measures shape at the first full revolution and forgives up to 20° of clean overlap. Extra turns, backtracking and scribbling can still reduce the score. This tolerance and the sampling steps were chosen in development before the new mix was distributed.

The test suite simulates a 3% wobble, 1.5 px input noise, a 250 ms pause with 0.4 px jitter and an 8° overlap. It repeats this on 300 seeds at each of four widths and four sample rates (30 to 240 Hz). Mean raw accuracy across these 16 setups initially ranged from 79.1 to 86.4. The revised range is 91.92 to 94.17, or 86.68 to 91.33 after scoring. These are synthetic measurements. A smaller physical dial can still be harder to use.

| Strategy in 3,000 seeded Endless deals | Circle mean when drawn | Mixed mean | Mixed at least 42 |
|---|---:|---:|---:|
| Random | 3.8 | 12.46 | 3.43% |
| Same stroke | 7.9 | 17.80 | 7.97% |
| Midpoint | 11.8 | 19.05 | 8.80% |
| Starting position | 13.3 | 13.40 | 3.73% |
| Approximate | 59.3 | 59.83 | 91.37% |
| Close | 94.9 | 93.83 | 100% |
| Exact | 100 | 100 | 100% |

The two repeat players draw a regular loop of fixed size at the center of the board. The informed models estimate center and size and add curvature errors. None of these players measures enjoyment. The [full lab](edition-skill.md) uses a different sample.

## Reproduce

```sh
node --max-old-space-size=256 --test --test-concurrency=1 tests/circle-trial.test.mjs tests/circle-ui.test.mjs tests/current-editions.test.mjs
node tests/instinct-play.mjs 8759 both circle
node tests/instinct-play.mjs 8759 both issuer
node tests/arcade-choices.mjs 8759 all menu chromium
```

Use the numeric port of the local test host. The browser scripts cover four languages, small portrait and landscape boards, point mode, scoring, saving and the next target. Chromium also covers a touch cancellation after a good stroke. WebKit uses a pointer drag and touch placement. Neither is a measurement on signed native apps.
