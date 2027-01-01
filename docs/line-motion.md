# One Line contact and completion

The mint nib marks the last accepted cell, including after release. The chalk fades over numbers so a held finger can move away without losing the checkpoint. A single ring expands there over 165 ms and restarts at the next accepted cell. Completion turns the path gold and stamps the final number over 320 ms within the existing hold. Calm and reduced motion keep the static treatment. The effect uses a shared animation value outside the input and scoring paths.

## Replay

From the project root, run one browser at a time.

```powershell
$env:GAME_URL='http://127.0.0.1:8606/'
node --no-warnings tests/line-motion.mjs --before
node --no-warnings tests/line-motion.mjs --before --webkit
$env:GAME_URL='http://127.0.0.1:8609/'
node --no-warnings tests/line-motion.mjs --strict
node --no-warnings tests/line-motion.mjs --strict --webkit
```

Seed 25, local Endless. Serbian large 320×568 hard (37.9 px cells), English 390×844 easy (63.8 px), then Serbian hard with reduced motion. The core solver supplies coordinates. Both browsers exercise taps, keyboard backtracking and extension, clear and restore. Chromium cancels a held stroke and resumes by dragging. WebKit continues with taps. The check compares progress with the accessible count, observes the ring expanding and fading, then validates the solution and compares the single saved score with core replay using the saved elapsed time.

## Observations

All 12 runs scored 100 as replayed. On 8609 both normal boards showed expansion and completion fade, and neither reduced run mounted a ring. Chromium captured checkpoint 3 under opaque chalk on 8606 and legible through it on 8609. On both builds WebKit could show the prior canvas stroke immediately after the final count. On 8609 both sizes showed the complete gold path in a second capture requested 110 ms after the first screenshot returned.

| Engine | Median pointer-down to progress, 8606 → 8609 | Full count to board exit, normal | Reduced |
| --- | --- | --- | --- |
| Chromium | 4.95 → 4.05 ms | 398 → 396 ms | 143 → 141 ms |
| WebKit | 6.5 → 8 ms | 438–442 → 439–452 ms | 180 → 181 ms |

Twelve normal taps per engine per build. Times measure a DOM mutation and the first animation sample without the board. Screenshot overhead, scheduling and sampling vary. These small runs cannot establish a speed change or physical touch-to-display latency. Native devices untested.

Evidence under `.cache/quality/mesa/line-motion/<port>/<engine>/` includes JSON and PNGs. Compare `320-hard-drag.png` in Chromium, then `320-hard-finish.png` and `320-hard-hold.png` in candidate WebKit. The second capture was added after the baseline runs.
